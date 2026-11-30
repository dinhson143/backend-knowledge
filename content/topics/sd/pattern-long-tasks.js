BK.topic({
  id: "pattern-long-tasks",
  track: "sd",
  section: "sd-patterns",
  title: "Long-Running Tasks",
  goal: "Tách việc chạy lâu khỏi request: 202 + job id, worker, báo tiến độ, retry và huỷ",
  needs: ["resilience", "idempotency"],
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
  sections: [
    {
      title: "Đường đi của một job",
      intro: "Năm khúc nối tiếp từ lúc nhận việc tới lúc báo kết quả hoặc đẩy vào DLQ.",
      flow: true,
      as: "flow",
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
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Idempotency-Key khi tạo job** — key trùng thì trả job cũ, không enqueue lần hai.",
          why: "Xem Idempotency. Client không phân biệt được response mất với request chưa tới, nên luôn có lúc gửi lại `POST`.",
        },
        {
          t: "**Worker idempotent** — job có thể chạy hơn một lần dù đã có visibility timeout.",
          why: "SQS giao at-least-once; worker chết sau khi làm xong nhưng trước khi xoá message thì job chạy lại.",
        },
        {
          t: "**Chỉnh visibility timeout** — ngắn quá thì job chạy trùng, dài quá thì job của worker chết chạy lại chậm.",
          why: "Heartbeat gia hạn định kỳ giải cả hai: đặt timeout ngắn, worker còn sống thì cứ gia hạn.",
        },
        {
          t: "**Bảng job** — lưu `status`, `percentComplete`, `lastUpdatedAt`, `error`.",
          why: "`lastUpdatedAt` đứng yên lâu nghĩa là job treo. Client phân biệt được job đang chạy với job đã chết, và có việc dọn job quá hạn.",
        },
        {
          t: "**Huỷ job** — `DELETE` đặt cờ huỷ; worker kiểm tra cờ giữa các bước rồi ghi `Canceled`.",
          why: "Dừng ở điểm kiểm tra thì job không bỏ dở giữa một bước. Bước đã có tác dụng phụ thì cần bước bù.",
        },
        {
          t: "**Workflow engine** — job nhiều bước, chờ lâu hay cần bù thì chuyển sang engine.",
          why: "Xem Durable Execution và Map, Chunk & Batch lớn. Một worker giữ cả quy trình thì chết giữa chừng phải làm lại từ đầu; engine lưu trạng thái từng bước.",
        },
      ],
    },
    {
      title: "Báo trạng thái cho client",
      table: {
        head: ["Cách", "Hợp khi", "Trả giá"],
        rows: [
          ["Poll `GET /jobs/{id}`", "Mặc định, client nào cũng làm được", "Request thừa, trễ bằng chu kỳ poll"],
          ["SSE hoặc WebSocket", "User đang mở trang, muốn tiến độ mượt", "Giữ kết nối (xem Realtime Updates)"],
          ["Webhook", "Client là server khác", "Phải ký, retry, client mở endpoint"],
        ],
      },
    },
  ],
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
