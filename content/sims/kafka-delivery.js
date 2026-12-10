BK.sim({
  id: "kafka-delivery",
  title: "Commit offset: at-most-once, at-least-once, idempotent",
  topics: ["kafka"],
  scenario: "Consumer đọc message “charge $5” rồi crash: thời điểm commit offset quyết định message mất hay bị xử lý hai lần.",
  context: "Consumer mới đọc tiếp từ offset đã commit, mà offset commit là message **kế tiếp** cần đọc (commit 101 nghĩa là \"đã xong 100\"). Theo dõi `committed = …` dưới `__consumer_offsets` và dòng chữ dưới Database.",
  nodes: [
    { id: "kafka", x: 75, y: 120, label: "Partition", w: 120, s: "offset 100, 101, 102" },
    { id: "consumer", x: 360, y: 120, label: "Consumer", w: 120 },
    { id: "offsets", x: 360, y: 250, label: "__consumer_offsets", w: 170, s: "committed = 100" },
    { id: "db", x: 712, y: 120, label: "Database", w: 120, s: "—" },
  ],
  h: 300,
  variants: [
    {
      name: "At-most-once",
      steps: [
        {
          note: "Consumer poll message offset 100.",
          msgs: [["kafka", "consumer", "msg@100 charge $5"]],
          detail: "Message mới nằm trong bộ nhớ consumer, Database chưa có gì, offset đã commit vẫn là 100.",
        },
        {
          note: "**Commit offset trước** khi xử lý.",
          msgs: [["consumer", "offsets", "commit 101"]],
          set: { offsets: "committed = 101" },
          detail: "Commit 101 tức tuyên bố \"100 đã xong\" khi chưa làm gì. Hay xảy ra vô tình khi bật `enable.auto.commit=true` mà xử lý ở thread khác: lần `poll()` sau tự commit.",
        },
        {
          note: "Crash khi đang xử lý.",
          set: { consumer: "💥 crash" },
          bad: ["consumer"],
          detail: "Charge $5 chưa tới Database, nhưng với Kafka message 100 đã xong. Sau `session.timeout.ms` (mặc định 45 giây; với `group.protocol=consumer` thì broker dùng `group.consumer.session.timeout.ms`), coordinator rebalance và giao partition cho consumer khác (https://kafka.apache.org/41/configuration/consumer-configs/).",
        },
        {
          note: "Consumer mới đọc từ 101, message 100 **mất**.",
          set: { consumer: "consumer mới" },
          msgs: [["kafka", "consumer", "msg@101"]],
          bad: ["db"],
          lesson: "At-most-once không trùng nhưng có thể mất, chỉ hợp metrics hay log không quan trọng.",
          detail: "Message 100 vẫn nằm trong log nhưng không ai xử lý nữa. Lỗi **im lặng**: không exception, không lag, chỉ lộ ra khi đối soát sổ sách.",
        },
      ],
    },
    {
      name: "At-least-once",
      steps: [
        {
          note: "Consumer poll message offset 100.",
          msgs: [["kafka", "consumer", "msg@100 charge $5"]],
          detail: "Lần này consumer **xử lý trước, commit sau**, thứ tự chuẩn khi commit thủ công.",
        },
        {
          note: "Xử lý xong: ghi DB.",
          msgs: [["consumer", "db", "INSERT charge $5"]],
          set: { db: "charge $5 (1 lần)" },
          detail: "Charge $5 đã tồn tại nhưng `__consumer_offsets` vẫn ghi `committed = 100`. Ghi vào hai hệ thống (DB và Kafka) để lại một khe hở giữa hai lần ghi, trừ khi lưu offset ngay trong DB cùng transaction với dữ liệu.",
        },
        {
          note: "Crash **trước khi commit** offset.",
          set: { consumer: "💥 crash" },
          bad: ["consumer"],
          detail: "Consumer chết đúng trong khe hở: DB có charge, Kafka vẫn nghĩ 100 chưa xong. Với auto commit, khe hở dài tới `auto.commit.interval.ms` (mặc định 5s).",
        },
        {
          note: "Consumer mới đọc lại từ 100 và xử lý **lần hai**.",
          set: { consumer: "consumer mới", db: "charge $5 × 2 ❌" },
          msgs: [["kafka", "consumer", "msg@100 (lại)", "warn"], ["consumer", "db", "INSERT charge $5", "err"]],
          bad: ["db"],
          lesson: "At-least-once (mặc định) không mất nhưng có thể trùng.",
          detail: "Database có **2 lần charge $5**: khách bị trừ tiền hai lần. Trùng lặp chắc chắn xảy ra khi crash, rebalance, deploy, nên bước xử lý phải chịu được chạy lặp.",
        },
      ],
    },
    {
      name: "At-least-once + idempotent",
      steps: [
        {
          note: "Consumer poll message offset 100.",
          msgs: [["kafka", "consumer", "msg@100 charge $5"]],
          detail: "Vẫn xử lý trước, commit sau, nhưng bước ghi DB phải **idempotent**: chạy 1 lần hay 10 lần đều cho cùng kết quả.",
        },
        {
          note: "Ghi DB kèm **message id** làm unique key.",
          msgs: [["consumer", "db", "INSERT … ON CONFLICT DO NOTHING"]],
          set: { db: "msg 100 ✓" },
          detail: "`INSERT … ON CONFLICT DO NOTHING` với unique key là id nghiệp vụ hoặc `topic-partition-offset`. Unique constraint chặn bản trùng một cách atomic, không cần lock và tránh được race của kiểu đọc kiểm tra rồi mới INSERT.",
        },
        {
          note: "Crash **trước khi commit** offset.",
          set: { consumer: "💥 crash" },
          bad: ["consumer"],
          detail: "Cùng khe hở như variant trước, Kafka sẽ giao lại message 100, nhưng lần này giao lại **không còn nguy hiểm**.",
        },
        {
          note: "Đọc lại 100, DB thấy msg id đã có nên **bỏ qua**, rồi commit tiếp.",
          set: { consumer: "consumer mới", offsets: "committed = 101" },
          msgs: [
            ["kafka", "consumer", "msg@100 (lại)", "warn"],
            ["consumer", "db", "INSERT … ON CONFLICT"],
            ["db", "consumer", "0 row (đã có)", "ok"],
            ["consumer", "offsets", "commit 101", "ok"],
          ],
          good: ["db"],
          lesson: "Exactly-once trong thực tế là at-least-once cộng consumer idempotent.",
          detail: "DB trả **0 row**, consumer commit 101: kết quả **effectively-once**. Gọi API thanh toán ngoài thì truyền idempotency key; Kafka transaction (`transactional.id`, `read_committed`) chỉ cho exactly-once khi cả đầu vào lẫn đầu ra là topic Kafka.",
        },
      ],
    },
  ],
});
