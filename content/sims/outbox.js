BK.sim({
  id: "outbox",
  title: "Dual write và Transactional Outbox",
  topics: ["outbox-cdc"],
  scenario: "Order service tạo đơn, phải báo Inventory qua Kafka, và process chết đúng giữa hai việc.",
  context: "Order service ghi `orders` rồi phát `OrderCreated` lên Kafka mà không transaction nào bao cả hai (**dual write**). Theo dõi dưới Database (đơn, outbox) và dưới Inventory (có biết đơn không); variant 2 thêm bảng `outbox` và relay **CDC** đọc WAL.",
  nodes: [
    { id: "svc", x: 100, y: 90, label: "Order service" },
    { id: "db", x: 340, y: 90, label: "Database", w: 160, s: "orders: —" },
    { id: "cdc", x: 200, y: 230, label: "CDC relay", s: "đọc WAL" },
    { id: "kafka", x: 600, y: 230, label: "Kafka" },
    { id: "inv", x: 600, y: 90, label: "Inventory", s: "chưa biết đơn" },
  ],
  h: 300,
  variants: [
    {
      name: "Dual write",
      nodes: [
        { id: "svc", x: 100, y: 130, label: "Order service" },
        { id: "db", x: 340, y: 60, label: "Database", w: 160, s: "orders: —" },
        { id: "kafka", x: 340, y: 210, label: "Kafka" },
        { id: "inv", x: 600, y: 210, label: "Inventory", s: "chưa biết đơn" },
      ],
      steps: [
        {
          note: "Order service `INSERT orders` và COMMIT.",
          msgs: [["svc", "db", "INSERT order#42; COMMIT"], ["db", "svc", "ok", "ok"]],
          set: { db: "orders: #42 ✓" },
          detail: "Đơn #42 đã bền trong DB. Lệnh publish còn lại chỉ nằm trong RAM, ở dòng code kế tiếp.",
        },
        {
          note: "Process **chết** trước khi kịp publish.",
          set: { svc: "💥 OOM / deploy" },
          bad: ["svc"],
          detail: "OOM, rolling deploy hay node bị thu hồi đều giết process trước dòng `publish()`. Retry hay `finally` cũng nằm trong process vừa chết nên vô ích.",
        },
        {
          note: "DB có đơn, Kafka không có event nên Inventory **không bao giờ** biết.",
          set: { svc: "process mới", inv: "không biết #42 ❌" },
          bad: ["inv"],
          lesson: "Dual write: không transaction nào bao cả DB và broker, crash ở giữa làm hai bên lệch nhau vĩnh viễn.",
          detail: "Không ai giữ hàng, không email, không log lỗi; chỉ đối soát mới phát hiện. Publish trước, commit sau thì hỏng theo chiều ngược: commit lỗi mà event đã đi.",
        },
      ],
    },
    {
      name: "Outbox + CDC",
      steps: [
        {
          note: "Một transaction ghi **cả** `orders` lẫn `outbox`.",
          msgs: [["svc", "db", "BEGIN; INSERT order#42; INSERT outbox(id=e1, key=42); COMMIT"], ["db", "svc", "ok", "ok"]],
          set: { db: "orders: #42 · outbox: e1" },
          detail: "Event `e1` (`aggregateid` = 42) vào `outbox` **cùng transaction** với đơn: có cả hai hoặc không có gì. Service không gọi Kafka.",
        },
        {
          note: "Process chết ngay sau commit, **không sao** vì event đã nằm trong DB.",
          set: { svc: "💥 crash" },
          bad: ["svc"],
          detail: "Không còn gì nằm trong RAM: dòng `INSERT outbox` đã nằm trong WAL.",
        },
        {
          note: "CDC relay đọc WAL qua replication slot và publish lên Kafka với key = 42.",
          msgs: [["db", "cdc", "WAL: INSERT outbox e1"], ["cdc", "kafka", "OrderCreated e1 · key=42"]],
          set: { cdc: "đã gửi e1" },
          detail: "Relay (ví dụ Debezium) dùng logical decoding và gửi lên topic theo `aggregatetype`. Key = `aggregateid` nên mọi event của đơn 42 vào cùng partition, giữ thứ tự.",
        },
        {
          note: "Relay crash trước khi lưu vị trí đọc, khởi động lại thì **gửi lại** e1.",
          msgs: [["cdc", "kafka", "OrderCreated e1 (lại)", "warn"]],
          set: { cdc: "đọc lại từ offset cũ" },
          detail: "Kafka Connect chỉ lưu offset đã đọc theo chu kỳ, nên relay crash giữa hai lần lưu thì đọc lại từ offset cũ và gửi lại e1. PostgreSQL cũng nói vị trí replication slot chỉ lưu bền ở checkpoint, server crash thì có thể gửi lại thay đổi gần đây, và client phải tự xử lý trùng (https://www.postgresql.org/docs/current/logicaldecoding-explanation.html). Outbox đảm bảo **không mất**, không đảm bảo **không trùng**.",
        },
        {
          note: "Inventory dedupe theo `id` của event: nhận e1 hai lần, xử lý một lần.",
          msgs: [["kafka", "inv", "e1"], ["kafka", "inv", "e1 (trùng)", "warn"]],
          set: { inv: "giữ hàng #42 ✓ (bỏ qua e1 lần 2)" },
          good: ["inv", "db"],
          lesson: "Outbox biến dual write thành một lần ghi có transaction; relay giao at-least-once nên consumer dedupe theo event id.",
          detail: "Inventory ghi `e1` vào `processed_events` cùng transaction giữ hàng, lần sau thấy có thì bỏ qua. DB và Inventory khớp dù cả service lẫn relay đều crash.",
        },
      ],
    },
  ],
});
