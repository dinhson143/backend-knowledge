BK.topic({
  id: "outbox-cdc",
  track: "sd",
  section: "sd-patterns",
  title: "Outbox & CDC",
  goal: "Ghi DB và phát event mà không mất hay lệch nhau",
  needs: ["kafka"],
  tldr: {
    t: "Ghi DB rồi publish là **dual write**: crash ở giữa làm hai bên lệch mãi. **Outbox** ghi event vào bảng `outbox` cùng transaction; relay (polling hoặc CDC) đẩy ra broker.",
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
      t: "**Bảng outbox** (mặc định Debezium) gồm `id`, `aggregatetype`, `aggregateid`, `type`, `payload`; `aggregateid` làm **message key**.",
      why: "`aggregatetype` chọn topic (`outbox.event.<aggregatetype>`), `id` vào header để dedupe. Mọi event của một đơn cùng key nên vào cùng partition. Thiếu key thì \"đã huỷ\" có thể tới trước \"đã tạo\" (https://debezium.io/documentation/reference/stable/transformations/outbox-event-router.html).",
    },
    {
      t: "**Relay bằng polling**: `SELECT … FROM outbox WHERE sent = false ORDER BY id LIMIT 100 FOR UPDATE SKIP LOCKED`, publish, rồi đánh dấu hoặc xoá.",
      why: "`SKIP LOCKED` cho mỗi worker một lô khác nhau (https://www.postgresql.org/docs/current/sql-select.html). Đổi lại thêm tải quét lên DB, nhiều worker thì mất thứ tự giữa các lô.",
    },
    {
      t: "**Giữ thứ tự theo key**: gửi vào FIFO queue với message group theo `aggregateid`, hoặc Kafka key; relay chạy role và pool riêng.",
      why: "Thứ tự chỉ đảm bảo trong một key (SQS FIFO `MessageGroupId`, https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/using-messagegroupid-property.html). Role riêng chỉ cần `SELECT`, `UPDATE`/`DELETE` trên outbox, không đụng bảng nghiệp vụ. Loại event tải khác nhau thì tách bảng outbox riêng để một loại chậm không chặn loại khác.",
    },
    {
      t: "**Relay bằng CDC**: PostgreSQL logical decoding giải mã WAL qua **replication slot**; Debezium đọc slot, ghi Kafka.",
      why: "Cần `wal_level = logical`; từ PostgreSQL 19, `replica` cũng đủ vì server tự nâng mức WAL khi có logical slot (https://www.postgresql.org/docs/current/runtime-config-wal.html). WAL đã có mọi thay đổi theo thứ tự commit, nên trễ thấp, không quét bảng (https://www.postgresql.org/docs/current/logicaldecoding-explanation.html). Cái giá là Kafka Connect và slot phải theo dõi.",
    },
    {
      t: "**Slot giữ WAL** tới khi được đọc; mặc định `max_slot_wal_keep_size = -1` là không giới hạn.",
      why: "Connector dừng vài giờ thì WAL dồn tới đầy đĩa và primary dừng ghi. Cảnh báo theo lag của slot hoặc đặt giới hạn (https://www.postgresql.org/docs/current/runtime-config-replication.html).",
    },
    {
      t: "**Relay nào cũng at-least-once** — polling chết trước khi đánh dấu thì gửi lại; CDC sau crash có thể lùi về LSN cũ và gửi lại.",
      why: "Luôn có khe giữa \"đã gửi\" và \"đã ghi nhận đã gửi\". Consumer dedupe theo `id` (bảng `processed_events` hoặc upsert). Xem Inbox Pattern & Consumer Dedup.",
    },
    {
      t: "**CDC thẳng bảng nghiệp vụ** nhanh và không sửa code, nhưng biến schema nội bộ thành **hợp đồng** với consumer.",
      why: "Cách này hợp với đồng bộ search index hay warehouse. Đổi tên cột là vỡ consumer service khác. Outbox tách `payload` thành hợp đồng riêng, mang nghĩa nghiệp vụ (`OrderPaid`).",
    },
  ],
  sections: [
    {
      title: "CDC chạy lần đầu: snapshot rồi stream",
      intro: "WAL không giữ lịch sử từ đầu, nên connector CDC mới phải chụp trạng thái hiện có rồi nối sang luồng thay đổi, qua ba bước.",
      flow: true,
      points: [
        {
          t: "**Ghi mốc WAL** — connector mở một transaction đọc nhất quán và ghi lại vị trí hiện tại trong WAL trước khi đọc bảng.",
          why: "Mốc này là chỗ nối giữa ảnh chụp và luồng thay đổi, nên thay đổi xảy ra trong lúc chụp không bị lọt. Với `snapshot.mode = initial` (mặc định), Debezium chỉ chụp khi chưa có offset; `when_needed` chụp lại khi vị trí đã lưu không còn trong WAL (https://debezium.io/documentation/reference/stable/connectors/postgresql.html).",
        },
        {
          t: "**Chụp ảnh bảng** — connector quét từng bảng và phát mỗi dòng thành một event `READ` (`op: \"r\"`) vào topic của bảng.",
          why: "Consumer mới, như search index, cần cả dữ liệu đã có chứ không chỉ thay đổi từ nay. Event `READ` khác event tạo (`c`), nên consumer xử lý mọi event theo kiểu upsert để snapshot và stream cùng áp được.",
        },
        {
          t: "**Commit rồi stream từ mốc** — connector commit transaction, lưu offset \"đã chụp xong\", rồi đọc WAL từ mốc ở bước đầu.",
          why: "Một dòng bị sửa trong lúc chụp có thể tới hai lần: một `READ` rồi một update, nên upsert là cần. Connector dừng giữa lúc chụp thì lần sau chụp lại từ đầu. Bảng lớn nên dùng **incremental snapshot**: gửi tín hiệu `execute-snapshot`, Debezium đọc theo từng chunk khoá chính (mặc định 1024 dòng), chạy song song với stream và đọc tiếp được sau restart (https://debezium.io/documentation/reference/stable/connectors/postgresql.html).",
        },
      ],
    },
    {
      title: "Nguồn CDC theo từng DB",
      intro: "Mỗi DB ghi thay đổi vào log riêng và thường chỉ giữ log có hạn. Câu cần hỏi: connector dừng lâu hơn mức giữ đó thì chuyện gì xảy ra?",
      table: {
        head: ["Nguồn", "Mốc đọc tiếp", "Log giữ bao lâu", "Connector dừng quá lâu"],
        rows: [
          {
            cells: ["PostgreSQL: WAL qua replication slot", "LSN (vị trí trong WAL) mà slot đã xác nhận", "Slot giữ WAL tới khi được đọc", "Đĩa primary đầy. Nếu đặt `max_slot_wal_keep_size`, slot bị huỷ và connector phải snapshot lại"],
            why: "Ngược với ba nguồn dưới: PostgreSQL không bỏ log mà giữ lại, nên bên chịu hậu quả là primary chứ không phải connector (xem các ý về slot ở trên).",
          },
          {
            cells: ["MySQL: binlog", "File và vị trí binlog, hoặc tập GTID", "`binlog_expire_logs_seconds`, mặc định 30 ngày", "Binlog cần đọc đã bị xoá, connector báo lỗi và phải snapshot lại"],
            why: "Debezium yêu cầu `binlog_format = ROW` và `binlog_row_image = FULL` để mỗi event mang đủ giá trị các cột. Bật GTID (`gtid_mode = ON`), tức id toàn cục của mỗi transaction, thì connector theo được thay đổi khi chuyển sang replica đã bắt kịp sau failover. Với `snapshot.mode = when_needed`, connector tự snapshot lại khi vị trí đã lưu không còn trên server (https://debezium.io/documentation/reference/stable/connectors/mysql.html). Công cụ migrate cũng đọc binlog theo cách này, xem Migrate dữ liệu sang kho mới.",
          },
          {
            cells: ["MongoDB: change streams", "Resume token (`resumeAfter`, `startAfter`)", "Cửa sổ của oplog, tức log replication có kích thước giới hạn", "Token đã trôi khỏi oplog thì không resume được, phải đồng bộ lại từ đầu"],
            why: "Change streams chỉ có trên replica set và sharded cluster. Muốn resume, oplog phải còn thao tác gắn với token; nếu không, phải mở change stream mới và đồng bộ lại toàn bộ dữ liệu. Resume phải dùng đúng pipeline và option như lúc tạo token, nếu không thì kết quả khó đoán, dữ liệu có thể sai lệch hoặc stream không resume được (https://www.mongodb.com/docs/manual/changeStreams/).",
          },
          {
            cells: ["DynamoDB Streams", "Shard iterator trỏ tới sequence number của record", "24 giờ, không cấu hình được", "Record quá 24 giờ có thể bị xoá, thay đổi đó mất khỏi stream"],
            why: "Record quá 24 giờ có thể bị xoá bất cứ lúc nào. Mỗi record xuất hiện đúng một lần, thứ tự chỉ được đảm bảo trong từng item. Shard cha phải đọc xong trước shard con (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/Streams.html). Cách dùng làm CDC xem DynamoDB Deep Dive.",
          },
        ],
      },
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
      "Polling relay chạy nhiều worker với `SKIP LOCKED` thì mất gì?",
      "Thứ tự giữa các lô: hai event của cùng một đơn có thể bị gửi đảo. Muốn giữ thứ tự thì mỗi key chỉ do một worker gửi.",
    ],
    [
      "Connector CDC dừng 6 tiếng thì DB bị gì?",
      "Slot giữ WAL chưa đọc, có thể đầy đĩa primary. Cảnh báo lag của slot hoặc đặt `max_slot_wal_keep_size`.",
    ],
  ],
  related: ["saga", "cache-write", "kafka-delivery"],
});
