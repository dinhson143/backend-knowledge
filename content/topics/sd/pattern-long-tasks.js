BK.topic({
  id: "pattern-long-tasks",
  track: "sd",
  section: "sd-patterns",
  title: "Long-Running Tasks",
  goal: "Tách việc chạy lâu khỏi request: 202 + job id, worker, báo tiến độ, retry và huỷ",
  needs: ["queue", "resilience", "idempotency"],
  tldr: {
    t: "Việc lâu hơn timeout của request thì API trả **202 + job id** ngay, đẩy job vào queue cho **worker**, client theo dõi trạng thái qua job id.",
    why: "LB, gateway và trình duyệt đều cắt request treo lâu. Tách ra thì API nhanh, worker scale và retry riêng.",
  },
  story: {
    problem: "Xuất báo cáo một triệu dòng mất vài phút, request treo rồi timeout và user bấm lại sinh job trùng.",
    idea: "Nhận việc, ghi job, trả id ngay; worker làm nền và cập nhật trạng thái cho client hỏi hoặc nhận đẩy.",
    tradeoff: "Thêm queue, bảng job, worker và đường báo kết quả; job có thể chạy hơn một lần.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-long-tasks-async-job.svg",
      caption: "API trả 202 kèm Location rồi đẩy job vào queue; worker heartbeat, ghi tiến độ vào bảng job, client hỏi trạng thái và nhận 303 sang kết quả khi xong.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/async-request-reply",
    },
  ],
  table: {
    head: ["Khúc", "Làm gì", "Chi tiết"],
    rows: [
      {
        cells: ["Nhận việc", "Validate, ghi job, trả `202`", "Header `Location` trỏ endpoint trạng thái"],
        why: "Request sai thì trả `400` ngay, không đưa vào queue. `Retry-After` gợi ý client hỏi lại sau bao lâu (https://learn.microsoft.com/en-us/azure/architecture/patterns/async-request-reply).",
      },
      {
        cells: ["Queue", "Giữ job tới khi worker rảnh", "Xem Message Queue"],
        why: "Queue hấp thụ đỉnh và cho thêm worker khi backlog dài, không đụng tới API.",
      },
      {
        cells: ["Worker", "Làm việc, ghi tiến độ, xoá message", "Heartbeat gia hạn visibility timeout"],
        why: "SQS mặc định ẩn message 30 giây; chưa xoá kịp thì message hiện lại cho worker khác. Gia hạn bằng `ChangeMessageVisibility`, tối đa 12 giờ (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
      },
      {
        cells: ["Báo trạng thái", "Poll, SSE hoặc webhook", "Xong thì `303` sang kết quả"],
        why: "`303` bắt client đổi sang `GET`, còn `302` có client gửi lại `POST` và tạo job trùng (https://learn.microsoft.com/en-us/azure/architecture/patterns/async-request-reply).",
      },
      {
        cells: ["Lỗi", "Retry có giới hạn rồi sang DLQ", "`maxReceiveCount` của redrive policy"],
        why: "Message nhận quá `maxReceiveCount` lần mà chưa xoá thì chuyển sang DLQ để debug (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html).",
      },
    ],
  },
  points: [
    {
      t: "Nhận **Idempotency-Key** khi tạo job: key trùng thì trả job cũ, không enqueue lần hai (xem Idempotency).",
      why: "Client không phân biệt được response mất với request chưa tới, nên luôn có lúc gửi lại `POST`.",
    },
    {
      t: "Worker phải idempotent: job có thể chạy **hơn một lần** dù đã có visibility timeout.",
      why: "SQS giao at-least-once; worker chết sau khi làm xong nhưng trước khi xoá message thì job chạy lại.",
    },
    {
      t: "Visibility timeout ngắn quá thì job chạy song song hai lần; dài quá thì job của worker chết lâu mới chạy lại.",
      why: "Heartbeat gia hạn định kỳ giải cả hai: đặt timeout ngắn, worker còn sống thì cứ gia hạn.",
    },
    {
      t: "Bảng job lưu `status`, `percentComplete`, `lastUpdatedAt`, `error`. `lastUpdatedAt` đứng yên lâu nghĩa là job treo.",
      why: "Client phân biệt được job đang chạy với job đã chết, và có việc dọn job quá hạn.",
    },
    {
      t: "**Huỷ**: `DELETE` trên endpoint trạng thái đặt cờ huỷ; worker kiểm tra cờ giữa các bước rồi dừng và ghi `Canceled`.",
      why: "Dừng ở điểm kiểm tra thì job không bỏ dở giữa một bước. Bước đã có tác dụng phụ thì cần bước bù.",
    },
    {
      t: "Job nhiều bước, chờ lâu hay cần bù thì chuyển sang workflow engine (xem Durable Execution và Map, Chunk & Batch lớn).",
      why: "Một worker giữ cả quy trình thì chết giữa chừng phải làm lại từ đầu. Engine lưu trạng thái từng bước.",
    },
  ],
  table2Title: "Báo trạng thái cho client",
  table2: {
    head: ["Cách", "Hợp khi", "Trả giá"],
    rows: [
      ["Poll `GET /jobs/{id}`", "Mặc định, client nào cũng làm được", "Request thừa, trễ bằng chu kỳ poll"],
      ["SSE hoặc WebSocket", "User đang mở trang, muốn tiến độ mượt", "Giữ kết nối (xem Realtime Updates)"],
      ["Webhook", "Client là server khác", "Phải ký, retry, client mở endpoint"],
    ],
  },
  tips: [
    "Vẽ API, bảng job, queue, worker, kho kết quả, rồi chỉ ra chỗ job chạy trùng và cách chặn.",
    "Được hỏi worker chết giữa chừng: message hiện lại sau visibility timeout, worker khác làm lại, nên phải idempotent.",
  ],
  cards: [
    ["Vì sao xong job trả 303 thay vì 302?", "303 bắt client đổi sang GET để lấy kết quả. 302 có client gửi lại POST, tạo job trùng."],
    ["Heartbeat trong worker để làm gì?", "Gia hạn visibility timeout khi job còn chạy, để message không hiện lại cho worker khác giữa chừng."],
    ["Khi nào job vào DLQ?", "Khi bị nhận quá maxReceiveCount lần mà chưa xoá, tức là retry nhiều lần vẫn lỗi."],
  ],
  related: ["long-task", "queue", "idem-retry"],
});
