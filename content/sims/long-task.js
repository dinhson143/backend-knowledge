BK.sim({
  id: "long-task",
  title: "Long-running task: 202 + job queue",
  topics: ["pattern-long-tasks", "patterns", "queue"],
  scenario: "User xuất báo cáo Excel 1 triệu dòng — mất vài phút.",
  context: "Xuất 1 triệu dòng mất vài phút, lâu hơn timeout của LB, gateway và browser (thường 30–60 giây), nên API trả `202` + `jobId` và để **worker** chạy nền. Theo dõi trạng thái job dưới API (QUEUED → RUNNING → DONE), tiến độ dưới Worker và file dưới S3.",
  nodes: [
    { id: "client", x: 90, y: 150, label: "Client" },
    { id: "api", x: 330, y: 65, label: "API", s: "—" },
    { id: "queue", x: 330, y: 235, label: "Queue" },
    { id: "worker", x: 600, y: 235, label: "Worker", s: "rảnh" },
    { id: "s3", x: 600, y: 65, label: "S3", s: "—" },
  ],
  steps: [
    {
      note: "User yêu cầu xuất báo cáo.",
      msgs: [["client", "api", "POST /reports"]],
      detail: "Xử lý ngay trong request thì vượt timeout LB (ALB mặc định 60s): user nhận 504 trong khi server vẫn tốn CPU. Vài user cùng bấm là thread pool cạn, kéo chết các API khác.",
    },
    {
      note: "API **không xử lý tại chỗ**: đẩy job vào queue, trả `202` + jobId ngay.",
      msgs: [["api", "queue", "enqueue job#7"], ["api", "client", "202 {jobId:7}", "ok"]],
      set: { api: "job#7 QUEUED", queue: "job#7" },
      detail: "API chỉ kiểm quyền, lưu `job#7` **QUEUED**, đẩy message rồi trả trong vài chục ms; `202` nghĩa là \"đã nhận, chưa xong\". Dùng idempotency key cho `POST` để bấm hai lần không tạo hai job.",
    },
    {
      note: "Worker nhận job và chạy vài phút.",
      msgs: [["queue", "worker", "job#7"]],
      set: { worker: "đang chạy 40%", api: "job#7 RUNNING", queue: "" },
      detail: "Message trên SQS/RabbitMQ chỉ bị ẩn chứ chưa xoá: worker crash thì message quay lại queue, nên job phải chạy lại được an toàn. Số worker quyết định bao nhiêu báo cáo chạy song song.",
    },
    {
      note: "Client poll trạng thái (hoặc nhận SSE / webhook).",
      msgs: [["client", "api", "GET /jobs/7"], ["api", "client", "RUNNING 40%", "warn"]],
      detail: "`GET /jobs/7` là request nhẹ, trả `RUNNING 40%` để UI vẽ thanh tiến độ. Thay polling bằng SSE/WebSocket, hoặc **webhook** khi xong (hợp API B2B).",
    },
    {
      note: "Worker xong, upload file lên S3 và cập nhật trạng thái.",
      msgs: [["worker", "s3", "report7.xlsx"], ["worker", "api", "DONE", "ok"]],
      set: { worker: "rảnh", s3: "report7.xlsx", api: "job#7 DONE" },
      detail: "Upload thành công **trước**, đánh dấu DONE **sau**, nếu không client nhận link tới file chưa tồn tại. Lúc này worker mới ack message và lấy job kế tiếp.",
    },
    {
      note: "Client nhận link tải (presigned URL) và tải thẳng từ S3.",
      msgs: [
        ["client", "api", "GET /jobs/7"],
        ["api", "client", "DONE + URL", "ok"],
        ["client", "s3", "GET report7.xlsx", "ok"],
      ],
      good: ["s3"],
      lesson: "Việc nặng chạy async: trả 202 + jobId, queue + worker xử lý, client poll hoặc nhận push trạng thái.",
      detail: "**Presigned URL** chỉ hợp lệ ngắn (ví dụ 15 phút), file vài trăm MB không đi qua API server. Đặt lifecycle rule để S3 tự xoá file sau vài ngày.",
    },
  ],
});
