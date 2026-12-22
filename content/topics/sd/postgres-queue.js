BK.topic({
  id: "postgres-queue",
  track: "sd",
  section: "sd-patterns",
  title: "Postgres làm Message Queue",
  goal: "Dựng job queue trên PostgreSQL và biết lúc nào nên chuyển sang broker riêng",
  needs: ["queue", "postgresql", "db-mvcc"],
  tldr: {
    t: "Job là một dòng trong bảng. Worker lấy job bằng `FOR UPDATE SKIP LOCKED`, ẩn job bằng cột `locked_until`, xong thì `DELETE`. Lợi ích lớn nhất là enqueue chung transaction với dữ liệu nghiệp vụ.",
    why: "`SKIP LOCKED` bỏ qua dòng đang bị khoá nên nhiều worker không phải chờ nhau; tài liệu PostgreSQL nói rõ nó dành cho bảng kiểu queue, không dành cho truy vấn thường (https://www.postgresql.org/docs/current/sql-select.html). Đổi lại, mỗi job để lại dead tuple cho VACUUM dọn, và thông lượng bị giới hạn bởi primary.",
  },
  story: {
    problem: "Lưu đơn vào PostgreSQL rồi đẩy job email sang Redis: server chết giữa hai bước thì đơn có mà email không bao giờ đi.",
    idea: "Đặt bảng job ngay trong database đó, để đơn hàng và job cùng được commit hoặc cùng bị huỷ trong một transaction.",
    tradeoff: "Queue dùng chung tài nguyên với dữ liệu nghiệp vụ, và mỗi lần claim hay ack đều để lại dead tuple cho VACUUM dọn.",
  },
  diagrams: [
    {
      src: "content/svg/postgres-queue.svg",
      caption: "Vòng đời một job trên PostgreSQL: enqueue cùng transaction, NOTIFY lúc commit, claim bằng SKIP LOCKED và locked_until, xử lý, DELETE hoặc archive, và job hiện lại khi worker chết.",
      source: "https://www.postgresql.org/docs/current/sql-select.html",
    },
  ],
  sections: [
    {
      title: "Vòng đời một job",
      intro: "Sáu bước khớp với số trên sơ đồ. Bước 1, 2 thuộc phía ghi; bước 3 đến 6 thuộc phía worker, và bước 6 chỉ xảy ra khi worker chết.",
      flow: true,
      points: [
        {
          t: "**Enqueue trong transaction nghiệp vụ** — app `INSERT` dữ liệu và `INSERT` job trong cùng một transaction. Rollback thì job cũng biến mất.",
          why: "Job chỉ hiện ra với worker sau khi transaction commit, nên worker luôn thấy được dữ liệu mà job cần (https://riverqueue.com/docs/transactional-enqueueing). Nếu job nằm ở hệ khác, server chết sau commit thì job mất, còn đẩy job trước commit thì worker có thể đọc dữ liệu chưa tồn tại. Cách này chỉ đúng khi bảng job nằm cùng database: Solid Queue mặc định đặt queue ở database riêng và cảnh báo đừng dựa logic vào việc chung transaction (https://github.com/rails/solid_queue).",
        },
        {
          t: "**NOTIFY đánh thức worker lúc commit** — app gọi `NOTIFY jobs` (hoặc `pg_notify`) trong transaction; worker đang `LISTEN jobs` nhận tín hiệu ngay sau commit.",
          why: "PostgreSQL chỉ gửi thông báo khi transaction commit; rollback thì không gửi gì (https://www.postgresql.org/docs/current/sql-notify.html). Vì vậy worker không bị đánh thức cho một job mà nó chưa thấy được. Thông báo chỉ là chuông báo, không chứa job; giới hạn của nó nằm ở mục LISTEN/NOTIFY bên dưới.",
        },
        {
          t: "**Claim bằng `SKIP LOCKED`** — worker chọn vài job sẵn sàng với `FOR UPDATE SKIP LOCKED`, đặt `locked_until = now() + 30s`, rồi commit ngay.",
          why: "Không có `SKIP LOCKED` thì mười worker cùng `LIMIT 1 FOR UPDATE` sẽ xếp hàng chờ đúng một dòng. Có nó, mỗi worker bỏ qua dòng đã bị worker khác khoá và lấy dòng kế tiếp (https://www.postgresql.org/docs/current/sql-select.html). Cột `locked_until` giữ job ẩn sau khi transaction claim đã commit và row lock đã nhả; đây chính là visibility timeout của pgmq (https://github.com/pgmq/pgmq).",
        },
        {
          t: "**Xử lý ngoài transaction** — worker gọi email, PSP hay API khác khi không còn giữ transaction hay row lock nào. Handler phải idempotent.",
          why: "Giữ transaction trong lúc gọi dịch vụ ngoài sẽ chiếm một connection và giữ snapshot cũ, khiến VACUUM không dọn được dead tuple (xem MVCC & Snapshot). Handler phải chịu được chạy lại vì bước 6 có thể giao job lần nữa; cách làm nằm ở bài Idempotency.",
        },
        {
          t: "**Ack bằng `DELETE` hoặc archive** — xong việc thì xoá dòng, hoặc chuyển nó sang bảng archive để tra cứu sau.",
          why: "pgmq có cả hai: `delete` xoá message, `archive` chuyển message sang bảng `a_<tên queue>` (https://github.com/pgmq/pgmq). Câu `DELETE` nên kèm điều kiện về lần claim, ví dụ `AND attempts = $2`. Nếu job đã hết hạn và worker khác vừa claim lại, worker chậm sẽ xoá 0 dòng chứ không xoá nhầm job của người khác.",
        },
        {
          t: "**Hết `locked_until` thì job hiện lại** — worker chết hay treo quá hạn thì worker khác claim lại job như ở bước 3.",
          why: "pgmq ghi rõ: message không được xoá hoặc archive trong visibility timeout sẽ hiện lại cho consumer khác đọc (https://github.com/pgmq/pgmq). Vì thế timeout phải dài hơn thời gian xử lý thường gặp, và mỗi lần claim tăng `attempts`. Quá số lần cho phép thì chuyển job sang bảng lỗi, giống DLQ trong bài Message Queue.",
        },
      ],
    },
    {
      title: "SQL tối thiểu",
      intro: "Một bảng, một câu claim và một câu ack là đủ chạy. Thư viện như pgmq, River, Solid Queue đóng gói mô hình này kèm retry và giám sát.",
      code: {
        lang: "sql",
        lines: [
          "CREATE TABLE jobs (",
          "  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,",
          "  payload      jsonb NOT NULL,",
          ["  run_at       timestamptz NOT NULL DEFAULT now(),", "Đặt giờ tương lai để chạy trễ."],
          ["  locked_until timestamptz,", "NULL hoặc đã qua thì job sẵn sàng."],
          "  attempts     int NOT NULL DEFAULT 0",
          ");",
          "CREATE INDEX ON jobs (run_at);",
          "",
          ["-- Claim tối đa 10 job, một transaction ngắn", "Bước 3."],
          "WITH picked AS (",
          "  SELECT id FROM jobs",
          "  WHERE run_at <= now()",
          "    AND (locked_until IS NULL OR locked_until < now())",
          "  ORDER BY run_at",
          "  LIMIT 10",
          ["  FOR UPDATE SKIP LOCKED", "Bỏ qua dòng worker khác đang khoá."],
          ")",
          "UPDATE jobs j",
          "SET locked_until = now() + interval '30 seconds',",
          "    attempts = j.attempts + 1",
          "FROM picked WHERE j.id = picked.id",
          "RETURNING j.id, j.payload, j.attempts;",
          "",
          ["-- Ack sau khi xử lý xong", "Bước 5."],
          ["DELETE FROM jobs WHERE id = $1 AND attempts = $2;", "0 dòng: job đã bị claim lại."],
        ],
      },
    },
    {
      title: "Giữ row lock hay dùng locked_until",
      intro: "Có hai cách giữ job trong lúc xử lý. Sơ đồ và đoạn SQL ở trên dùng cách thứ hai.",
      table: {
        head: ["", "Giữ transaction tới khi xong", "`locked_until` (visibility timeout)"],
        rows: [
          {
            cells: ["Cơ chế", "Transaction mở từ lúc claim tới lúc `DELETE`; row lock giữ job.", "Claim là transaction ngắn; cột thời gian giữ job ẩn."],
            why: "Ở cách thứ nhất, lock là trạng thái duy nhất; ở cách thứ hai, trạng thái nằm trong dữ liệu nên vẫn còn sau khi transaction claim commit.",
          },
          {
            cells: ["Worker chết", "Connection đứt, transaction rollback, lock nhả, job hiện lại ngay.", "Job chỉ hiện lại khi `locked_until` đã qua."],
            why: "Cách thứ nhất phục hồi nhanh hơn nhưng phụ thuộc vào việc PostgreSQL phát hiện connection đã chết.",
          },
          {
            cells: ["Cái giá", "Mỗi job đang chạy chiếm một connection và một transaction mở.", "Timeout ngắn hơn thời gian xử lý thì job có thể chạy hai lần."],
            why: "Transaction mở lâu giữ snapshot cũ nên VACUUM không dọn được dead tuple của cả database, không riêng bảng queue (xem MVCC & Snapshot).",
          },
          ["Hợp khi", "Job ngắn vài giây và ít worker.", "Job dài, nhiều worker; đây là mô hình của pgmq."],
        ],
      },
    },
    {
      title: "LISTEN/NOTIFY: chuông báo, không phải queue",
      intro: "NOTIFY giúp worker khỏi phải poll dày, nhưng nó không lưu bền và có giới hạn riêng. Bảng `jobs` vẫn là nguồn sự thật.",
      points: [
        {
          t: "**Chỉ phiên đang LISTEN mới nhận** — worker restart hay mất kết nối thì bỏ lỡ thông báo, nên vẫn phải poll định kỳ làm dự phòng.",
          why: "`NOTIFY` gửi tới mọi phiên đang lắng nghe kênh, không giữ lại cho phiên đến sau (https://www.postgresql.org/docs/current/sql-listen.html). Tài liệu khuyên: chạy và commit `LISTEN` trước, rồi đọc trạng thái trong database, sau đó mới dựa vào thông báo cho các thay đổi tiếp theo.",
        },
        {
          t: "**Payload dưới 8000 byte** (cấu hình mặc định) — chỉ gửi tên kênh hoặc id, không gửi nội dung job.",
          why: "Tài liệu khuyên dữ liệu lớn thì ghi vào bảng và chỉ gửi khoá của bản ghi (https://www.postgresql.org/docs/current/sql-notify.html). Cùng kênh và cùng payload gửi nhiều lần trong một transaction thì chỉ tới listener một lần.",
        },
        {
          t: "**Queue thông báo khoảng 8 GB** — đầy thì transaction gọi `NOTIFY` lỗi lúc commit, tức chính transaction enqueue cũng thất bại.",
          why: "Queue này chỉ được dọn khi mọi phiên đang lắng nghe đã xử lý xong; một phiên đã `LISTEN` mà ngồi trong transaction rất lâu sẽ chặn việc dọn (https://www.postgresql.org/docs/current/sql-notify.html). Khi queue đầy một nửa, log có cảnh báo chỉ ra phiên gây chặn; `pg_notification_queue_usage()` trả về tỉ lệ đang dùng.",
        },
        {
          t: "**LISTEN cần session pooling** — PgBouncer ở transaction pooling không hỗ trợ `LISTEN`, nên worker lắng nghe qua session pooling hoặc nối thẳng vào PostgreSQL.",
          why: "Bảng tính năng của PgBouncer ghi `LISTEN` được hỗ trợ ở session pooling nhưng không bao giờ ở transaction pooling, còn `NOTIFY` thì chạy ở cả hai (https://www.pgbouncer.org/features.html). Lý do là đăng ký lắng nghe gắn với phiên, mà transaction pooling trả connection về pool sau mỗi transaction.",
        },
      ],
    },
    {
      title: "Cái giá của MVCC",
      intro: "Mỗi job đi qua ít nhất một `INSERT`, một `UPDATE` khi claim và một `DELETE` khi ack. Dưới MVCC, hai thao tác sau đều để lại bản dòng cũ.",
      points: [
        {
          t: "**Claim và ack sinh dead tuple** — bảng queue ít dòng sống nhưng phình nhanh nếu autovacuum không theo kịp.",
          why: "`UPDATE` và `DELETE` không xoá ngay bản dòng cũ; `VACUUM` phải dọn để chỗ đó được dùng lại (https://www.postgresql.org/docs/current/routine-vacuuming.html). Theo tài liệu, có hệ thống cập nhật rất dày vacuum bảng bận nhất vài phút một lần. Cách đặt ngưỡng autovacuum riêng cho bảng nóng có ở bài PostgreSQL Deep Dive.",
        },
        {
          t: "**Transaction dài làm claim chậm dần** — một báo cáo chạy hàng giờ ở bảng khác cũng giữ lại dead tuple của bảng queue.",
          why: "VACUUM chỉ dọn bản dòng mà không snapshot nào còn cần, nên snapshot cũ nhất của cả database quyết định rác nào được dọn (xem MVCC & Snapshot). Câu claim phải quét qua những dead tuple đó trước khi gặp job sống, nên chậm dần dù số job không đổi.",
        },
        {
          t: "**Partition theo thời gian** — bảng archive hoặc bảng job lớn chia theo ngày, hết hạn thì bỏ cả partition.",
          why: "`DROP TABLE` hay `DETACH PARTITION` một partition nhanh hơn nhiều so với `DELETE` hàng loạt và tránh hẳn chi phí VACUUM mà `DELETE` gây ra (https://www.postgresql.org/docs/current/ddl-partitioning.html). pgmq có `create_partitioned` cho queue partition, dùng extension pg_partman (https://pgmq.github.io/pgmq/latest/api/sql/functions/).",
        },
      ],
    },
    {
      title: "Khi nào chuyển sang broker riêng",
      intro: "Postgres làm queue hợp khi job ít và đi kèm dữ liệu nghiệp vụ. Cách chọn giữa các broker có ở mục \"Chọn broker nào\" của bài Message Queue.",
      table: {
        head: ["Tín hiệu", "Vì sao bảng queue khó đáp ứng", "Hướng đi"],
        rows: [
          {
            cells: ["Job chiếm phần lớn lượt ghi của primary", "Claim và ack tranh CPU, I/O, WAL và connection với dữ liệu nghiệp vụ.", "Tách queue sang database riêng, hoặc chuyển sang SQS hay RabbitMQ."],
            why: "Chỉ có một primary nhận ghi, nên queue và nghiệp vụ chịu chung một trần ghi (xem PostgreSQL Deep Dive). Tách database thì mất lợi thế enqueue chung transaction, lúc đó cần Outbox & CDC.",
          },
          {
            cells: ["Nhiều nhóm consumer cần đọc cùng sự kiện, hoặc đọc lại từ quá khứ", "Job bị xoá khi xử lý xong; không có offset riêng cho từng nhóm.", "Kafka hoặc một log khác (xem Kafka chuyên sâu)."],
            why: "Mô hình bảng queue là \"một job, một worker\". Muốn mỗi nhóm đọc riêng và replay thì cần log giữ dữ liệu sau khi đọc.",
          },
          ["Routing theo topic hay header tới nhiều queue", "Phải tự viết logic định tuyến bằng bảng và trigger.", "RabbitMQ exchange (xem Pub/Sub & Message Routing)."],
          ["Consumer thuộc team hay hệ thống khác", "Họ phải có quyền vào database chính chỉ để lấy việc.", "Broker có API và phân quyền theo từng queue."],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Khi bị hỏi \"sao không dùng Kafka\", hãy nêu lợi thế enqueue chung transaction trước, rồi nói ngưỡng bạn sẽ tách queue ra.",
      why: "Câu trả lời cho thấy bạn biết đánh đổi: bớt một hệ thống phải vận hành và bỏ được outbox, đổi lại queue chịu chung trần ghi với primary.",
    },
    "Theo dõi ba số: tuổi của job cũ nhất đang chờ, số dead tuple của bảng `jobs` trong `pg_stat_user_tables`, và `pg_notification_queue_usage()`.",
  ],
  cards: [
    ["Vì sao không dùng `SKIP LOCKED` cho truy vấn báo cáo?", "Nó bỏ qua dòng đang bị khoá nên kết quả thiếu dữ liệu. Tài liệu PostgreSQL chỉ khuyên dùng nó cho bảng kiểu queue có nhiều consumer."],
    ["Worker nhận NOTIFY rồi mới chạy `SELECT`, liệu có thấy job chưa?", "Có. NOTIFY chỉ được gửi sau khi transaction enqueue commit, nên dòng job đã thấy được với phiên khác."],
    ["Worker A xử lý quá `locked_until`, worker B claim lại job. Làm sao để A không xoá nhầm?", "Cho `DELETE` kèm điều kiện lần claim, như `attempts` hoặc một token. A nhận 0 dòng nên biết job đã thuộc về B."],
  ],
});
