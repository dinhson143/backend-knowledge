BK.topic({
  id: "outbox-cdc",
  track: "sd",
  section: "sd-patterns",
  title: "Outbox & CDC",
  goal: "Ghi DB và phát event mà không mất hay lệch nhau",
  needs: ["core-db", "kafka"],
  tldr: {
    t: "Ghi DB rồi publish là **dual write**: crash ở giữa làm hai bên lệch mãi. **Outbox** ghi event vào bảng `outbox` cùng transaction; relay (polling hoặc **CDC**) đẩy ra broker.",
    why: "Transaction DB chỉ bao những gì trong DB, nên đưa event vào DB biến hai lần ghi thành một. Relay retry vô hạn được; consumer phải idempotent.",
  },
  story: {
    problem: "Process chết sau commit `orders`, trước `publish(OrderCreated)`: đơn tồn tại nhưng kho, email, search không bao giờ biết.",
    idea: "Ghi event vào bảng `outbox` cùng transaction, relay đọc rồi publish, consumer dedupe theo id event.",
    tradeoff: "Thêm bảng và relay (hoặc hạ tầng CDC) phải vận hành; event trễ hơn chút và có thể trùng.",
  },
  diagrams: [
    {
      src: "content/svg/outbox-cdc-pipeline.svg",
      caption: "Debezium đọc WAL qua replication slot, Outbox Event Router chọn topic theo aggregatetype và key theo aggregateid.",
      source: "https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html",
    },
  ],
  table: {
    head: ["Thứ tự ghi", "Crash ở giữa thì sao", "Kết quả"],
    rows: [
      {
        cells: ["Commit DB → publish", "Có đơn, event không bao giờ gửi", "Service khác không biết đơn"],
        why: "Sau commit, việc \"còn phải publish\" chỉ nằm trong RAM. Retry trong code không cứu được vì chính process giữ vòng retry đã chết.",
      },
      {
        cells: ["Publish → commit DB", "Event đã đi, DB rollback", "Xử lý một đơn không tồn tại"],
        why: "Commit lỗi (constraint, deadlock, crash) thì không thu hồi được event đã đọc.",
      },
      {
        cells: ["Publish trong transaction, trước commit", "Publish xong, commit lỗi", "Vẫn ra event \"ma\""],
        why: "Gọi broker giữa transaction không kéo broker vào transaction, lại giữ lock lâu hơn.",
      },
      {
        cells: ["**Outbox**: `INSERT orders` + `INSERT outbox` cùng transaction", "Cả hai cùng có hoặc cùng không", "Relay publish sau, retry tới khi được"],
        why: "Relay chết thì lần sau đọc lại outbox và gửi tiếp. Tệ nhất là trùng, không bao giờ mất.",
      },
    ],
  },
  points: [
    {
      t: "**Bảng outbox** (mặc định Debezium): `id`, `aggregatetype`, `aggregateid`, `type`, `payload`. `aggregatetype` chọn topic (`outbox.event.<aggregatetype>`), `aggregateid` làm **message key**, `id` vào header để dedupe.",
      why: "Mọi event của một đơn cùng key nên vào cùng partition. Thiếu key thì \"đã huỷ\" có thể tới trước \"đã tạo\" (https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html).",
    },
    {
      t: "**Relay bằng polling**: `SELECT … FROM outbox WHERE sent = false ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED`, publish, rồi đánh dấu hoặc xoá.",
      why: "`SKIP LOCKED` cho mỗi worker một lô khác nhau (https://www.postgresql.org/docs/current/sql-select.html). Đổi lại thêm tải quét lên DB, nhiều worker thì mất thứ tự giữa các lô.",
    },
    {
      t: "**Relay bằng CDC**: PostgreSQL **logical decoding** giải mã WAL, cần `wal_level = logical` (hoặc `replica` kèm logical slot) và một **replication slot**. Debezium đọc slot rồi ghi Kafka.",
      why: "WAL đã có mọi thay đổi theo thứ tự commit, nên trễ thấp, không quét bảng (https://www.postgresql.org/docs/current/logicaldecoding-explanation.html). Cái giá là Kafka Connect và slot phải theo dõi.",
    },
    {
      t: "**Slot giữ WAL** tới khi được đọc; mặc định `max_slot_wal_keep_size = -1`, không giới hạn (https://www.postgresql.org/docs/current/runtime-config-replication.html).",
      why: "Connector dừng vài giờ thì WAL dồn tới đầy đĩa và primary dừng ghi. Cảnh báo theo độ trễ slot hoặc đặt giới hạn.",
    },
    {
      t: "**At-least-once ở cả hai kiểu relay.** Polling chết trước khi đánh dấu thì gửi lại; CDC sau crash có thể lùi slot về LSN cũ và **gửi lại**.",
      why: "Luôn có khe giữa \"đã gửi\" và \"đã ghi nhận đã gửi\". Consumer dedupe theo `id` (bảng `processed_events` hoặc upsert).",
    },
    {
      t: "**CDC thẳng bảng nghiệp vụ**: nhanh, không sửa code, hợp đồng bộ search index hay warehouse. Nhưng schema bảng nội bộ thành **hợp đồng** với consumer.",
      why: "Đổi tên cột là vỡ consumer service khác. Outbox tách `payload` thành hợp đồng riêng, mang nghĩa nghiệp vụ (`OrderPaid`).",
    },
    {
      t: "**Dọn outbox**: polling xoá hoặc đánh dấu sau khi gửi. CDC xoá ngay sau insert được: Debezium Quarkus có `remove-after-insert` (mặc định `true`); Event Router bỏ qua `DELETE`.",
      why: "CDC đọc log, không đọc bảng (https://debezium.io/documentation/reference/stable/integrations/outbox.html). Polling xoá trước khi gửi là mất event.",
    },
  ],
  tips: [
    "Vẽ \"ghi DB rồi bắn event vào Kafka\" thì tự hỏi \"crash giữa hai bước thì sao?\" và trả lời bằng **outbox**.",
    "Nói rõ relay: **polling** cho hệ nhỏ, ít hạ tầng; **CDC** (Debezium) khi đã có Kafka Connect và cần trễ thấp.",
  ],
  cards: [
    [
      "Vì sao \"ghi DB rồi publish trong `finally`\" vẫn mất event?",
      "`finally` chạy trong chính process đó. Process chết sau commit thì `finally` không chạy.",
    ],
    [
      "Relay crash sau publish, trước khi đánh dấu đã gửi thì sao?",
      "Lần sau gửi lại event đó: trùng, không mất. Consumer dedupe theo `id`.",
    ],
    [
      "Connector CDC dừng 6 tiếng thì DB bị gì?",
      "Slot giữ WAL chưa đọc, có thể đầy đĩa primary. Cảnh báo độ trễ slot hoặc đặt `max_slot_wal_keep_size`.",
    ],
  ],
  related: ["saga", "cache-write", "kafka-delivery"],
});
