BK.topic({
  id: "queue",
  track: "sd",
  section: "sd-tech",
  title: "Message Queue",
  goal: "Tách producer/consumer, xử lý retry, DLQ và backpressure",
  needs: ["api-design"],
  tldr: {
    t: "Queue tách producer và consumer để xử lý **async**: chia việc cho worker, hấp thụ traffic đột biến. Nắm 5 chủ đề: ordering, retry, DLQ, partition, backpressure.",
    why: "Queue lưu message bền, nên spike chỉ làm queue dài ra thay vì sập worker. Năm chủ đề kia là những gì phát sinh khi tách rời.",
  },
  story: {
    problem: "API gọi đồng bộ vào service chậm (email, transcode), spike 10x làm nó quá tải và timeout dây chuyền lên user.",
    idea: "Producer ghi vào queue rồi trả lời ngay, consumer kéo việc theo tốc độ của mình.",
    tradeoff: "User không có kết quả ngay, phải chịu message trùng, sai thứ tự giữa partition, và thêm thành phần vận hành.",
  },
  points: [
    {
      t: "**Usage** — chia việc cho worker pool; buffer cho bursty traffic.",
      why: "Worker rảnh thì kéo việc, nên tự cân tải. Vào 10.000 request/s mà xử lý 2.000/s thì backlog tăng rồi xả dần, không rơi request.",
    },
    {
      t: "**Message ordering** — FIFO chỉ đảm bảo trong một partition / message group. **Partition**: P partition thì P consumer chạy song song.",
      why: "Partition key quyết định nhóm message nào giữ thứ tự với nhau, nên event cùng order phải chung partition key hoặc message group id.",
    },
    {
      t: "+ **SQS visibility timeout** — message đã nhận bị ẩn với consumer khác; hết hạn (mặc định 30s) mà chưa xoá thì hiện lại.",
      why: "Việc dài thì gọi `ChangeMessageVisibility` gia hạn theo nhịp, tối đa 12 giờ. Đặt quá ngắn thì message bị xử lý trùng (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
    },
    {
      t: "**Retry** — exponential backoff (1s, 2s, 4s…); consumer phải idempotent.",
      why: "Lỗi thường tạm thời, retry ngay chỉ dồn thêm tải. Đã ghi DB mà chưa ack thì message xử lý 2 lần, nên check `message_id`.",
    },
    {
      t: "**Dead Letter Queue** — message lỗi quá số lần retry sang DLQ, không chặn hàng.",
      why: "Poison message lỗi mãi, chiếm worker và chặn FIFO phía sau. DLQ giữ lại để debug và replay sau khi fix.",
    },
    {
      t: "**Backpressure** — consumer chậm hơn producer: giới hạn queue, từ chối hoặc làm chậm producer, autoscale consumer.",
      why: "Ghi 5.000 msg/s, xử lý 3.000 msg/s thì queue tăng 2.000 msg/s tới hết đĩa hoặc trễ hàng giờ. Scale theo **lag**: số message tồn và tuổi message cũ nhất (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
    },
    {
      t: "+ **Công nghệ và semantics**: SQS, RabbitMQ xoá khi ack; Kafka giữ log, replay được. **At-least-once** phổ biến nhất; exactly-once đắt, phạm vi hẹp.",
      why: "Ack và xử lý không atomic trên mạng. Mất dữ liệu tệ hơn trùng, mà trùng thì sửa được bằng idempotency.",
    },
  ],
  cards: [
    [
      "Dead Letter Queue dùng để làm gì?",
      "Chứa message lỗi quá số lần retry, tránh poison message chặn queue, cho phép điều tra và xử lý lại.",
    ],
    [
      "Queue giữ thứ tự thế nào khi scale?",
      "Chỉ trong cùng partition; chọn partition key (ví dụ order_id) để message liên quan vào cùng partition.",
    ],
    [
      "Backpressure là gì?",
      "Báo producer chậm lại khi consumer không theo kịp: giới hạn queue, reject, rate limit, hoặc autoscale consumer.",
    ],
  ],
});
