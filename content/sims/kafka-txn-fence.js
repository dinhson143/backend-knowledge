BK.sim({
  id: "kafka-txn-fence",
  title: "Kafka transaction: consume-transform-produce và fencing zombie theo epoch",
  topics: ["kafka-transactions"],
  scenario: "Instance v1 xử lý đơn từ topic `orders` sang `invoices` thì bị GC pause; instance v2 cùng `transactional.id` lên thay, xem v1 bị chặn ra sao.",
  context: "Một transaction gom output và offset input vào một khối: `beginTransaction`, `send`, `sendOffsetsToTransaction`, `commitTransaction`. Consumer `read_committed` chỉ thấy record của transaction đã commit. Producer mới cùng `transactional.id` gọi `initTransactions()` thì **epoch tăng**, producer epoch cũ bị từ chối (https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging).",
  nodes: [
    { id: "v1", x: 90, y: 70, label: "App v1", s: "txn-id=inv-0 · epoch 5" },
    { id: "v2", x: 90, y: 240, label: "App v2", s: "chưa chạy" },
    { id: "coord", x: 480, y: 70, label: "Txn coordinator", w: 160, s: "inv-0: epoch 5" },
    { id: "out", x: 400, y: 240, label: "invoices", s: "partition 0" },
    { id: "cons", x: 680, y: 240, label: "Consumer", s: "read_committed" },
  ],
  h: 300,
  variants: [
    {
      name: "Một transaction bình thường (giao thức cổ điển, transaction.version=1)",
      steps: [
        {
          note: "v1 `beginTransaction()`, đọc đơn #42 rồi `send()` hoá đơn vào `invoices`.",
          msgs: [["v1", "coord", "AddPartitions invoices-0"], ["v1", "out", "invoice#42 (txn mở)"]],
          set: { out: "invoice#42 · chưa commit" },
          detail: "Record đã nằm trên partition nhưng consumer `read_committed` chỉ đọc tới last stable offset, tức trước transaction mở đầu tiên. Với `transaction.version=2` (KIP-890, từ Kafka 4.0) và producer client từ 4.0, không còn request `AddPartitionsToTxn` riêng: broker tự thêm partition ở produce request đầu tiên (https://cwiki.apache.org/confluence/display/KAFKA/KIP-890%3A+Transactions+Server-Side+Defense).",
        },
        {
          note: "v1 `sendOffsetsToTransaction`: offset `orders` = 43 đi vào **cùng** transaction.",
          msgs: [["v1", "coord", "offset orders=43 (trong txn)"]],
          detail: "Producer gửi `AddOffsetsToTxn` tới transaction coordinator, rồi gửi `TxnOffsetCommit` tới group coordinator của consumer group; offset này chỉ có hiệu lực khi transaction commit (https://cwiki.apache.org/confluence/display/KAFKA/KIP-98+-+Exactly+Once+Delivery+and+Transactional+Messaging). Không gọi `commitSync()` của consumer riêng, vì như vậy offset tách khỏi output và crash ở giữa sẽ gây xử lý trùng hoặc mất.",
        },
        {
          note: "v1 `commitTransaction()`: coordinator ghi PREPARE_COMMIT, ghi marker vào partition, rồi ghi COMMITTED.",
          msgs: [["v1", "coord", "EndTxn commit"], ["coord", "out", "COMMIT marker"], ["out", "cons", "invoice#42", "ok"]],
          set: { out: "invoice#42 · committed", cons: "đọc invoice#42" },
          good: ["out", "cons"],
          detail: "Marker là control message: client xử lý nhưng không trả cho ứng dụng. Output và offset cùng hiện ra, hoặc cùng bị bỏ.",
          lesson: "Offset input và output cùng commit trong một transaction, nên vòng consume-transform-produce không xử lý trùng khi crash.",
        },
      ],
    },
    {
      name: "Zombie bị fence (giao thức cổ điển, transaction.version=1)",
      steps: [
        {
          note: "v1 mở transaction, gửi `invoice#50` rồi bị **GC pause** dài; group coi v1 đã chết.",
          msgs: [["v1", "out", "invoice#50 (txn mở)"]],
          set: { v1: "⏸ GC pause · epoch 5", out: "invoice#50 · chưa commit" },
          bad: ["v1"],
          detail: "v1 chưa chết thật: hết pause nó sẽ chạy tiếp như không có gì xảy ra. Đây là **zombie**.",
        },
        {
          note: "v2 lên với cùng `transactional.id=inv-0` và gọi `initTransactions()`: epoch tăng lên 6, transaction dở của v1 bị abort.",
          msgs: [["v2", "coord", "InitProducerId inv-0"], ["coord", "out", "ABORT marker (invoice#50)", "warn"], ["coord", "v2", "epoch 6", "ok"]],
          set: { coord: "inv-0: epoch 6", v2: "epoch 6", out: "invoice#50 · aborted" },
          detail: "`initTransactions()` đảm bảo transaction của instance trước cùng `transactional.id` đã hoàn tất. Consumer `read_committed` không bao giờ thấy `invoice#50` của v1.",
        },
        {
          note: "v2 xử lý lại đơn #50 và commit bình thường với epoch 6.",
          msgs: [["v2", "out", "invoice#50"], ["v2", "coord", "EndTxn commit · epoch 6"], ["out", "cons", "invoice#50", "ok"]],
          set: { out: "invoice#50 · committed (v2)", cons: "đọc invoice#50 một lần" },
          good: ["v2", "cons"],
          detail: "Bản cổ điển giữ epoch 6 sau commit. Với `transaction.version=2` và producer client từ 4.0, coordinator tăng epoch ở mỗi commit/abort, nên sau bước này v2 mang epoch 7; v1 với epoch 5 vẫn bị chặn như dưới (https://kafka.apache.org/42/operations/transaction-protocol/).",
        },
        {
          note: "v1 tỉnh dậy, cố commit với **epoch 5**: coordinator trả `ProducerFencedException`.",
          msgs: [["v1", "coord", "EndTxn commit · epoch 5"], ["coord", "v1", "ProducerFenced", "err"]],
          set: { v1: "fenced → đóng producer, thoát" },
          bad: ["v1"],
          detail: "`ProducerFencedException` là lỗi fatal: chỉ còn cách đóng producer. Không có fencing thì v1 và v2 cùng ghi hoá đơn cho đơn #50.",
          lesson: "Epoch gắn với `transactional.id` biến \"instance mới lên\" thành \"instance cũ mất quyền ghi\", nên zombie không phá được exactly-once.",
        },
      ],
    },
  ],
});
