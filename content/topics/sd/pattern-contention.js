BK.topic({
  id: "pattern-contention",
  track: "sd",
  section: "sd-patterns",
  title: "Dealing with Contention",
  goal: "Chọn cách giữ dữ liệu đúng khi nhiều request cùng tranh một tài nguyên",
  needs: ["db-locking", "dist-lock", "queue"],
  tldr: {
    t: "**Contention** (nhiều request tranh một tài nguyên): ưu tiên **atomic update** trong DB, rồi mới tới lock, queue. Tài nguyên quá nóng thì chia nhỏ hoặc giữ chỗ có TTL.",
    why: "Mỗi bậc thêm một thành phần phải vận hành và thêm cách hỏng. Bậc thấp nhất còn giữ đúng dữ liệu là bậc rẻ nhất.",
  },
  story: {
    problem: "Hai người cùng đặt ghế cuối: cả hai đọc thấy còn trống, cả hai ghi, ghế bán hai lần.",
    idea: "Gộp bước kiểm tra và bước ghi thành một thao tác không chen ngang được, đặt gần dữ liệu nhất.",
    tradeoff: "Chặn càng chặt thì càng ít request chạy đồng thời: lock và queue đổi throughput lấy tính đúng.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-contention-ladder.svg",
      caption: "Thang chọn: bắt đầu bằng atomic update, chỉ lên lock, distributed lock hay queue khi bậc dưới không đủ, và chốt cuối vẫn là câu UPDATE có điều kiện.",
      source: "https://www.postgresql.org/docs/current/transaction-iso.html",
    },
  ],
  table: {
    head: ["Kỹ thuật", "Cơ chế", "Hợp khi", "Giá phải trả"],
    rows: [
      {
        cells: ["Atomic update", "`UPDATE … WHERE` kèm điều kiện, một câu", "Một dòng, điều kiện đơn giản", "Không bao được nhiều bước"],
        why: "Ở Read Committed, PostgreSQL chờ transaction kia xong rồi **đánh giá lại `WHERE`** trên bản mới; không còn khớp thì bỏ qua dòng (https://www.postgresql.org/docs/current/transaction-iso.html).",
      },
      {
        cells: ["Optimistic lock", "Cột `version`, ghi kèm điều kiện version", "Xung đột hiếm", "Retry nhiều khi xung đột dày"],
        why: "Lệch version nghĩa là có người ghi trước, nên lần ghi thất bại; đọc lại rồi thử lại (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/DynamoDBMapper.OptimisticLocking.html).",
      },
      {
        cells: ["Pessimistic lock", "`SELECT … FOR UPDATE` khoá dòng", "Nhiều bước, xung đột dày", "Chờ lock, có thể deadlock"],
        why: "Request sau đứng chờ thay vì làm xong rồi bị huỷ, nên đỡ phí công khi xung đột dày. `SELECT FOR UPDATE` làm transaction khác chờ tới khi transaction hiện tại kết thúc; PostgreSQL tự phát hiện deadlock và huỷ một bên (https://www.postgresql.org/docs/current/explicit-locking.html). Chi tiết ở Database Locking.",
      },
      {
        cells: ["Isolation level cao", "`SERIALIZABLE`, DB tự phát hiện xung đột", "Quy tắc trải trên nhiều dòng", "Lỗi `40001`, retry cả transaction"],
        why: "PostgreSQL yêu cầu ứng dụng ở Repeatable Read và Serializable **sẵn sàng retry** khi gặp lỗi serialization (https://www.postgresql.org/docs/current/transaction-iso.html).",
      },
      {
        cells: ["Distributed lock + fencing", "Lock có TTL, kèm token tăng dần", "Tài nguyên nằm ngoài một DB", "Thêm hệ thống, TTL hết giữa chừng"],
        why: "TTL có thể hết khi process vẫn chạy; fencing token cho tài nguyên từ chối người giữ lock cũ (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/). Xem Distributed Lock.",
      },
      {
        cells: ["Serialize qua queue", "Mọi ghi của một key vào một partition", "Một key cực nóng, chấp nhận async", "Trễ, partition đó thành cổ chai"],
        why: "Kafka ghi event cùng key vào cùng partition, consumer đọc đúng thứ tự đã ghi (https://kafka.apache.org/42/getting-started/introduction/). Một consumer xử lý tuần tự nên hết contention.",
      },
      {
        cells: ["Giữ chỗ có TTL", "Đánh dấu đang giữ kèm hạn", "Người dùng cần vài phút để xong", "Phải chốt lại khi xác nhận"],
        why: "Redis `SET key value NX EX ttl` chỉ ghi khi key chưa có và tự xoá khi hết hạn (https://redis.io/docs/latest/commands/set/).",
      },
      {
        cells: ["Chia nhỏ tài nguyên nóng", "Một counter thành N counter con", "Đếm like, tồn kho lớn", "Đọc phải gộp N phần"],
        why: "Thêm hậu tố vào partition key rải ghi ra nhiều partition; đổi lại, đọc phải query mọi hậu tố rồi gộp (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html).",
      },
    ],
  },
  table2Title: "Chọn cái nào",
  table2: {
    head: ["Tình huống", "Chọn"],
    rows: [
      ["Kiểm tra và ghi trong một câu SQL", "Atomic update"],
      ["Đọc rồi ghi nhiều bước, ít xung đột", "Optimistic lock"],
      ["Đọc rồi ghi nhiều bước, xung đột dày", "Pessimistic lock"],
      ["Tài nguyên trải qua nhiều service hoặc kho", "Distributed lock + fencing, chốt bằng atomic update"],
      ["Người dùng cần giữ vài phút", "Giữ chỗ có TTL, chốt bằng atomic update"],
      ["Một key nhận ghi vượt sức một dòng", "Chia nhỏ counter, hoặc serialize qua queue"],
    ],
  },
  points: [
    {
      t: "Luôn giữ **chốt cuối trong DB**: lock Redis hay giữ chỗ chỉ lọc bớt, `UPDATE … WHERE status = 'AVAILABLE'` mới quyết định ai thắng.",
      why: "Lock ngoài DB có thể hết hạn, hoặc mất khi Redis failover vì replication bất đồng bộ (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/). Điều kiện trong câu `UPDATE` vẫn chỉ cho một transaction thành công.",
    },
    {
      t: "Mở đầu bằng câu hỏi: tài nguyên nằm trong **một database** không? Có thì dùng transaction và lock của DB, chưa cần distributed lock.",
      why: "Distributed lock thêm một hệ thống phải sống và phải chọn TTL đúng. DB đã có lock và isolation level sẵn.",
    },
    {
      t: "Optimistic hay pessimistic tuỳ **tỉ lệ xung đột**: ít thì optimistic, dày thì pessimistic.",
      why: "Optimistic không chờ nhưng mỗi xung đột là một lần làm lại. Xung đột dày thì phần làm lại tốn hơn thời gian chờ lock.",
    },
    "Giữ chỗ có TTL tách hai bước: **giữ** (tự nhả khi hết hạn) và **xác nhận** (atomic update khi đã thanh toán).",
    {
      t: "Serialize qua queue biến contention thành **xử lý tuần tự**: partition theo id tài nguyên, mỗi partition một consumer.",
      why: "Không còn hai bên ghi cùng lúc nên khỏi lock. Đổi lại client nhận kết quả async và consumer phải chịu được message trùng (xem Idempotency).",
    },
    {
      t: "Chia nhỏ hợp khi phép ghi **cộng dồn được** (đếm, trừ tồn kho theo lô); không hợp khi cần giá trị chính xác tức thời.",
      why: "Mỗi counter con nhận một phần ghi nên hết hot key. Đọc tổng phải gộp N phần nên tốn hơn và có thể lệch trong chốc lát.",
    },
    "Mọi lock cần ba thứ: **TTL hoặc timeout**, thứ tự lấy lock cố định, và đường xử lý khi lấy lock thất bại.",
  ],
  tips: [
    {
      t: "Gặp đề đặt vé, đấu giá, ghép tài xế: nói atomic update trước, chỉ thêm lock khi người phỏng vấn đẩy quy mô.",
      why: "Atomic update rẻ nhất và không giữ khoá lâu. Lock hay giữ chỗ chỉ cần thêm khi người phỏng vấn đẩy quy mô hoặc thời gian giữ lên cao, vì lúc đó atomic update đơn lẻ không đủ.",
    },
    "Nhắc distributed lock thì nói luôn TTL và fencing token, vì thiếu hai thứ đó lock không an toàn khi process bị pause.",
  ],
  cards: [
    ["Đã có lock Redis, vì sao vẫn cần `UPDATE … WHERE`?", "Lock Redis có thể hết TTL hoặc mất khi failover. Điều kiện trong câu ghi là chốt cuối, chỉ một transaction thắng."],
    ["Khi nào chọn optimistic thay vì pessimistic lock?", "Khi xung đột hiếm: không phải chờ lock, chỉ thỉnh thoảng retry. Xung đột dày thì retry tốn hơn chờ."],
    ["Chia nhỏ counter đổi lấy gì?", "Ghi rải ra N key nên hết hot spot; đọc phải gộp N phần và có thể lệch trong chốc lát."],
  ],
  related: ["seat", "redis-atomic", "redlock", "isolation"],
});
