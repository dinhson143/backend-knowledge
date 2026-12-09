BK.problem({
  id: "bulk-import-pipeline",
  level: 2,
  title: "Pipeline import hàng loạt (CSV lớn) có resume và báo cáo kết quả",
  summary: "Quản trị viên upload file hàng trăm nghìn dòng; hệ thống validate, chia lô, xử lý song song, chạy tiếp từ chỗ dở khi lỗi và trả báo cáo từng dòng mà không làm nghẽn hệ thống chính.",
  topics: ["pattern-long-tasks", "queue", "idempotency", "pattern-blobs", "pattern-multi-step", "rate-limiting"],
  fr: [
    "Quản trị viên upload file CSV lớn (thiết bị, người dùng...) và nhận ngay một operation id",
    "Validate file và từng dòng; dòng sai không làm hỏng cả file",
    "Xử lý song song theo lô; lỗi giữa chừng thì chạy tiếp từ lô chưa xong, không làm lại từ đầu",
    "Retry không tạo bản ghi trùng",
    "Xem tiến độ và tải báo cáo từng dòng thành công hoặc thất bại kèm lý do",
  ],
  nfr: [
    {
      t: "Không làm nghẽn hệ thống chính",
      why: "Import ghi hàng trăm nghìn dòng vào cùng DB mà người dùng khác đang dùng. Nếu không giới hạn tốc độ ghi thì một file lớn làm chậm toàn bộ API, nên import phải chạy nền với mức song song có trần.",
    },
    {
      t: "Resume được: crash giữa chừng chỉ mất công của lô đang chạy",
      why: "Xử lý file vài phút tới vài chục phút nên worker chết là chuyện thường. Trạng thái lưu theo lô trong DB nên tiến độ không nằm trong bộ nhớ worker.",
    },
    {
      t: "Idempotent: chạy lại một lô hay cả file không tạo dòng trùng",
      why: "Queue giao at-least-once, nên cùng một lô có thể tới worker hai lần. Ghi theo khoá tự nhiên với upsert làm lần chạy thứ hai không đổi kết quả.",
    },
    {
      t: "Báo cáo đầy đủ từng dòng, không mất lỗi",
      why: "Quản trị viên cần sửa đúng dòng sai rồi nhập lại. Báo cáo chỉ có tổng số buộc họ dò cả file bằng tay.",
    },
  ],
  capacity: "Giả định file 500.000 dòng, mỗi dòng ~200 byte: file ~100 MB. Chia lô 1.000 dòng được 500 lô. Mỗi lô ghi ~2 s; 10 worker song song thì cả file xong sau 500 × 2 / 10 = 100 s. Ghi vào DB chính ~5.000 dòng/s, nên trần song song là 10 để chừa chỗ cho tải thường. Bảng kết quả 500.000 dòng × ~100 byte ≈ 50 MB mỗi lần import.",
  entities: ["ImportOperation (id, fileVersion, status, totals)", "Batch (operationId, index, status, attempts)", "RowResult (operationId, row, status, error)", "Target record (khoá tự nhiên)"],
  api: [
    "POST /imports { filename, size } → 201 { operationId, uploadUrl (presigned) }",
    "POST /imports/{id}/start → 202 (gọi sau khi upload xong)",
    "GET /imports/{id} → { status, batchesDone, batchesTotal, ok, failed }",
    "GET /imports/{id}/report?status=failed&cursor= → trang kết quả từng dòng",
  ],
  hldWhy: [
    "**Object storage + presigned URL** nhận file thẳng từ client để API không phải gánh 100 MB mỗi lần upload.",
    "**Start queue** và worker đọc file đã pin `VersionId`, validate rồi chia thành các lô nhỏ ghi vào bảng Batch.",
    "**Work queue** giao từng lô cho worker; visibility timeout dài hơn thời gian xử lý một lô, lô hỏng nhiều lần vào **DLQ**.",
    "**Operation DB** giữ trạng thái từng lô và kết quả từng dòng nên resume và báo cáo đọc từ đây, không từ bộ nhớ worker.",
    "**Worker pool có trần song song** ghi theo khoá tự nhiên bằng upsert, để retry an toàn và DB chính không bị chiếm hết.",
  ],
  hld: {
    id: "hld-bulk-import-pipeline",
    title: "HLD — Pipeline import hàng loạt",
    h: 400,
    scenario: "Upload thẳng object storage, tách lô, xử lý song song theo work queue, ghi trạng thái theo operation.",
    context: "Theo dõi ô Operation DB: số lô xong tăng dần, lô hỏng đi tới DLQ chứ không chặn cả file.",
    nodes: [
      { id: "admin", x: 70, y: 70, label: "Quản trị viên" },
      { id: "api", x: 280, y: 70, label: "Import API", w: 130 },
      { id: "store", x: 500, y: 70, label: "Object storage", s: "file versioned", w: 150 },
      { id: "split", x: 500, y: 190, label: "Splitter", s: "start queue", w: 150 },
      { id: "db", x: 280, y: 300, label: "Operation DB", s: "lô · dòng", w: 150 },
      { id: "wq", x: 500, y: 300, label: "Work queue", s: "1 lô / message", w: 150 },
      { id: "worker", x: 730, y: 190, label: "Worker pool", s: "trần 10", w: 130 },
      { id: "main", x: 730, y: 300, label: "DB chính" },
      { id: "dlq", x: 730, y: 70, label: "DLQ" },
    ],
    links: [
      ["admin", "api"],
      ["admin", "store"],
      ["api", "db"],
      ["api", "split"],
      ["split", "store"],
      ["split", "db"],
      ["split", "wq"],
      ["wq", "worker"],
      ["worker", "main"],
      ["worker", "db"],
      ["wq", "dlq"],
    ],
    variants: [
      {
        name: "Từ upload tới báo cáo",
        steps: [
          {
            note: "API cấp **presigned URL** và tạo operation; file đi thẳng lên storage.",
            msgs: [
              ["admin", "api", "POST /imports"],
              ["api", "db", "INSERT operation", "ok"],
              ["api", "admin", "operationId + URL", "ok"],
              ["admin", "store", "PUT file 100 MB"],
            ],
            set: { db: "op PENDING", store: "file v1" },
            lesson: "API chỉ xử lý metadata; byte của file không đi qua backend.",
            detail: "Presigned URL cho phép đúng một thao tác trong thời hạn ngắn mà client không cần khoá storage. Bật versioning để mỗi lần upload có `VersionId` bất biến.",
          },
          {
            note: "Start: **Splitter** đọc đúng version file, validate và chia lô.",
            msgs: [
              ["admin", "api", "POST start"],
              ["api", "split", "start message"],
              ["split", "store", "GET file @ VersionId"],
              ["split", "db", "INSERT 500 batch", "ok"],
              ["split", "wq", "500 message (opId, batch)"],
            ],
            set: { db: "500 lô PENDING", wq: "500 chờ" },
            detail: "Pin `VersionId` để upload đè giữa chừng không đổi nội dung đang xử lý. Splitter ghi bảng Batch trước rồi mới gửi message, nên resume luôn biết lô nào còn thiếu.",
          },
          {
            note: "Worker nhận lô, **upsert theo khoá tự nhiên**, ghi kết quả từng dòng.",
            msgs: [
              ["wq", "worker", "batch 17"],
              ["worker", "main", "UPSERT 1.000 dòng"],
              ["worker", "db", "RowResult + batch DONE", "ok"],
            ],
            set: { db: "lô xong 17/500" },
            detail: "Dòng sai validate chỉ ghi RowResult lỗi, lô vẫn chạy tiếp. Xoá message khỏi queue chỉ sau khi trạng thái lô đã ghi.",
          },
          {
            note: "Hết lô: operation chuyển **DONE**, báo cáo đọc từ Operation DB.",
            msgs: [
              ["admin", "api", "GET /imports/id"],
              ["api", "db", "tổng hợp"],
              ["api", "admin", "498 ok · 2 lỗi", "ok"],
            ],
            set: { db: "op DONE" },
            lesson: "Báo cáo là dữ liệu bền theo operation, mở lại lúc nào cũng được.",
          },
        ],
      },
      {
        name: "Worker chết và lô hỏng",
        steps: [
          {
            note: "Worker **chết** khi đang xử lý lô 42, chưa xoá message.",
            msgs: [["wq", "worker", "batch 42", "err"]],
            bad: ["worker"],
            set: { worker: "💥 crash" },
            detail: "Message vẫn ở trạng thái in-flight cho tới khi hết visibility timeout, nên chưa worker nào khác nhận được.",
          },
          {
            note: "Hết **visibility timeout**, lô 42 tới worker khác và chạy lại an toàn.",
            msgs: [
              ["wq", "worker", "batch 42 (lần 2)", "warn"],
              ["worker", "main", "UPSERT (không trùng)", "ok"],
            ],
            set: { worker: "worker khác" },
            good: ["worker"],
            lesson: "At-least-once cộng upsert theo khoá tự nhiên cho kết quả như chạy một lần.",
            detail: "Những dòng đã ghi ở lần 1 bị upsert đè bằng cùng dữ liệu nên không sinh bản ghi thứ hai.",
          },
          {
            note: "Lô 99 có dữ liệu làm worker lỗi liên tục: sau N lần vào **DLQ**.",
            msgs: [
              ["wq", "dlq", "sau maxReceiveCount", "err"],
              ["worker", "db", "lô 99 FAILED", "warn"],
            ],
            set: { db: "99 → DLQ" },
            bad: ["dlq"],
            detail: "Một lô độc không chặn 499 lô còn lại. Operation kết thúc ở PARTIAL và báo cáo chỉ rõ lô nào cần xử lý lại sau khi sửa.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Worker chết giữa chừng thì chạy tiếp thế nào?",
      bad: "Chạy lại cả file từ đầu.",
      good: "Một worker chạy tuần tự, cứ N dòng ghi checkpoint vào DB.",
      great: "Trạng thái theo lô trong DB, visibility timeout giao lại lô chưa xong.",
      why: {
        bad: "File 500.000 dòng chạy lại từ đầu tốn gấp đôi thời gian và tải DB, và nếu ghi không idempotent thì sinh dòng trùng.",
        good: "Checkpoint nằm ngoài tiến trình nên crash chỉ làm lại đoạn sau checkpoint cuối, đoạn đó vẫn cần ghi idempotent. Nhưng một worker tuần tự quá chậm cho file lớn, và không chia việc song song được.",
        great: "Splitter ghi bảng Batch rồi mỗi lô là một message; message chưa xoá sẽ hiện lại khi hết visibility timeout (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). Đặt timeout lớn hơn thời gian xử lý lô dài nhất, nếu không lô bị giao hai lần khi vẫn đang chạy.",
      },
    },
    {
      q: "Retry có tạo bản ghi trùng không?",
      bad: "INSERT từng dòng.",
      good: "Kiểm tra tồn tại rồi mới INSERT.",
      great: "Upsert theo khoá tự nhiên, kèm khoá (operation, batch) cho kết quả.",
      why: {
        bad: "Queue giao at-least-once nên lô có thể tới hai lần; INSERT thuần sinh bản ghi trùng hoặc lỗi unique làm lô hỏng oan.",
        good: "Hai worker cùng kiểm rồi cùng INSERT vẫn trùng vì kiểm và ghi không atomic.",
        great: "`INSERT ... ON CONFLICT (khoá) DO UPDATE` là một câu atomic (https://www.postgresql.org/docs/current/sql-insert.html#SQL-ON-CONFLICT). Khoá tự nhiên như mã thiết bị bền hơn id sinh mới, vì cùng dòng luôn ra cùng khoá. Kết quả dòng ghi theo (operation, row) nên chạy lại chỉ ghi đè.",
      },
    },
    {
      q: "Làm sao import không làm chậm hệ thống chính?",
      bad: "Cho worker chạy hết tốc độ.",
      good: "Giảm số worker cố định.",
      great: "Trần song song, rate limit ghi theo DB, backpressure khi DB chậm.",
      why: {
        bad: "Hàng trăm lô cùng ghi làm cạn connection pool và I/O, nên người dùng thường thấy timeout trong lúc có file lớn.",
        good: "Giảm tải nhưng cố định thì lúc DB rảnh vẫn chậm, lúc DB bận vẫn có thể quá tải.",
        great: "Giới hạn số lô chạy đồng thời và tốc độ ghi bằng token bucket; worker giãn nhịp hoặc thu hẹp song song khi độ trễ DB vượt ngưỡng. Queue làm bộ đệm nên import chậm lại thay vì làm sập. Nếu consumer là Lambda đọc SQS, đặt maximum concurrency cho event source mapping (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html).",
      },
    },
    {
      q: "Báo cáo từng dòng lưu và trả thế nào?",
      bad: "Giữ danh sách lỗi trong bộ nhớ rồi trả một lần.",
      good: "Ghi file log lỗi cuối cùng.",
      great: "Ghi RowResult theo lô, phân trang theo cursor, chỉ lưu dòng lỗi chi tiết.",
      why: {
        bad: "Worker chết thì mất toàn bộ lỗi đã gom, và trả hàng trăm nghìn dòng một lần làm response khổng lồ.",
        good: "File chỉ có khi mọi thứ kết thúc và không truy vấn được theo trạng thái; operation lỗi giữa chừng không có báo cáo.",
        great: "Ghi kết quả cùng lúc với đánh dấu lô DONE nên báo cáo luôn khớp tiến độ. Phân trang bằng cursor (khoá cuối) ổn định hơn offset khi dữ liệu đang ghi. Với dòng thành công chỉ cần đếm, giữ chi tiết cho dòng lỗi để bảng nhỏ; đặt thời hạn xoá kết quả cũ.",
      },
    },
  ],
  sims: ["presigned", "long-task", "queue", "idem-retry"],
  tiers: [
    {
      title: "Import một file nhỏ chạy đúng",
      angle: "Thiết kế tối thiểu: file vài nghìn dòng, một worker, chưa lo lỗi giữa chừng.",
      points: [
        {
          t: "Upload thẳng storage bằng presigned URL, API trả `operationId` ngay.",
          why: "Backend không gánh byte của file và request không bị treo cả phút. Client theo dõi bằng operation id thay vì chờ response.",
        },
        "Validate từng dòng; dòng sai ghi lỗi chứ không dừng cả file.",
        "Worker đọc file, ghi từng dòng, lưu kết quả theo operation để xem lại sau.",
      ],
    },
    {
      title: "Hàng trăm nghìn dòng song song",
      angle: "File lớn gấp trăm lần: một worker quá chậm nhưng ghi hết tốc độ lại chiếm DB chính.",
      points: [
        {
          t: "Start queue đọc và chia lô; work queue xử lý từng lô song song.",
          why: "Hai queue tách bước đọc tuần tự khỏi bước ghi song song. Lô cỡ một nghìn dòng đủ nhỏ để thử lại rẻ, đủ lớn để không tốn chi phí message.",
        },
        {
          t: "Trần song song và rate limit ghi vào DB chính.",
          why: "Tốc độ import bị giới hạn bởi sức DB chứ không phải số worker, nên thêm worker quá trần chỉ làm DB chính chậm.",
        },
        "Pin `VersionId` của file khi bắt đầu để nội dung đầu vào không đổi giữa chừng.",
      ],
    },
    {
      title: "Worker chết, lô hỏng, retry",
      angle: "Giờ hỏi điều gì xảy ra khi quá trình hỏng giữa chừng và message tới nhiều lần.",
      points: [
        {
          t: "Trạng thái theo lô trong DB, resume chỉ chạy lô chưa DONE.",
          why: "Bảng Batch được ghi trước khi gửi message nên không lô nào bị bỏ sót.",
        },
        {
          t: "Visibility timeout dài hơn lô chậm nhất và DLQ sau N lần nhận.",
          why: "Thiếu DLQ thì lô độc quay vòng mãi. SQS chuyển message sang DLQ khi số lần nhận vượt `maxReceiveCount` (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html). Operation kết thúc PARTIAL khi còn lô trong DLQ.",
        },
        "Upsert theo khoá tự nhiên, kết quả dòng ghi theo (operation, row).",
      ],
    },
    {
      title: "Import đúng người, quan sát được",
      angle: "Từ đúng và bền sang an toàn với dữ liệu không tin cậy và nhiều tenant dùng chung.",
      points: [
        {
          t: "Tên object và presigned URL gắn tenant, hạn ngắn, giới hạn kích thước và content-type.",
          why: "Chặn tenant ghi đè file của nhau hoặc đẩy file khổng lồ. URL chỉ cho đúng một đường dẫn và đúng thao tác.",
        },
        {
          t: "Coi nội dung CSV là input không tin cậy: giới hạn độ dài, kiểu, chống CSV injection khi xuất báo cáo.",
          why: "Ô bắt đầu bằng `=` hoặc `+` có thể thành công thức khi mở báo cáo trong bảng tính. OWASP khuyên thêm dấu nháy đơn trước ô bắt đầu bằng ký tự nguy hiểm khi xuất (https://community.owasp.org/attacks/CSV_Injection).",
        },
        "Giới hạn số import đồng thời mỗi tenant để một tenant không chiếm hết worker.",
        "Metric: tuổi lô chờ lâu nhất, tỉ lệ dòng lỗi, số message trong DLQ; audit ai import file nào, lúc nào.",
      ],
    },
    {
      title: "Chi phí và đổi cách làm",
      angle: "Hệ thống đã chạy: file lớn hơn, nhiều loại import hơn, và dữ liệu kết quả phình ra.",
      points: [
        {
          t: "Lifecycle rule xoá file gốc và kết quả sau N ngày.",
          why: "Báo cáo chỉ cần trong vài tuần; giữ mãi tốn lưu trữ và dữ liệu nhạy cảm tồn tại lâu hơn cần thiết.",
        },
        {
          t: "Tách pipeline dùng chung, mỗi loại import chỉ khai báo schema, khoá tự nhiên và hàm ghi.",
          why: "Khung chia lô, resume, DLQ và báo cáo giống nhau cho mọi loại dữ liệu nên thêm loại mới không viết lại phần khó.",
        },
        {
          t: "Đổi kích thước lô theo số đo thực: thời gian mỗi lô, tỉ lệ lô phải retry.",
          why: "Lô nhỏ tốn chi phí message và ghi trạng thái; lô lớn tốn công khi retry và dễ vượt visibility timeout. Chỉnh theo số đo, không đoán.",
        },
      ],
    },
  ],
});
