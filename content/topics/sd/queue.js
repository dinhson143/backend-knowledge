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
  sections: [
    {
      title: "Khái niệm cốt lõi",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Usage", "Chia việc cho worker pool và đệm traffic đột biến."],
            why: "Worker rảnh thì kéo việc, nên tự cân tải. Vào 10.000 request/s mà xử lý 2.000/s thì backlog tăng rồi xả dần, không rơi request.",
          },
          {
            cells: ["Message ordering", "FIFO chỉ đảm bảo thứ tự trong một partition hoặc message group."],
            why: "Partition key quyết định nhóm message nào giữ thứ tự với nhau, nên event cùng order phải chung partition key hoặc message group id.",
          },
          {
            cells: ["Partition", "P partition thì có P consumer chạy song song."],
            why: "Mỗi partition giữ thứ tự riêng và chỉ giao cho một consumer, nên số partition chặn trên mức song song.",
          },
        ],
      },
    },
    {
      title: "Xử lý lỗi và quá tải",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["SQS visibility timeout", "Message đã nhận bị ẩn; hết hạn mà chưa xoá thì hiện lại."],
            why: "Mặc định 30s. Việc dài thì gọi `ChangeMessageVisibility` gia hạn theo nhịp, tối đa 12 giờ. Đặt quá ngắn thì message bị xử lý trùng (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
          },
          {
            cells: ["Retry", "Thử lại bằng exponential backoff (1s, 2s, 4s…); consumer phải idempotent."],
            why: "Lỗi thường tạm thời, retry ngay chỉ dồn thêm tải. Đã ghi DB mà chưa ack thì message xử lý 2 lần, nên check `message_id`.",
          },
          {
            cells: ["Dead Letter Queue", "Message lỗi quá số lần retry sang DLQ, không chặn hàng."],
            why: "Poison message lỗi mãi, chiếm worker và chặn FIFO phía sau. DLQ giữ lại để debug và replay sau khi fix.",
          },
          {
            cells: ["Backpressure", "Khi consumer chậm hơn producer: giới hạn queue, làm chậm producer hoặc autoscale consumer."],
            why: "Ghi 5.000 msg/s, xử lý 3.000 msg/s thì queue tăng 2.000 msg/s tới hết đĩa hoặc trễ hàng giờ. Producer có thể bị từ chối hẳn. Scale theo **lag**: số message tồn và tuổi message cũ nhất (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
          },
        ],
      },
    },
    {
      title: "Công nghệ và semantics",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          { cells: ["SQS, RabbitMQ", "Xoá message khi consumer ack."] },
          { cells: ["Kafka", "Giữ log nên replay được."] },
          {
            cells: ["At-least-once", "Giao ít nhất một lần, phổ biến nhất; exactly-once đắt, phạm vi hẹp."],
            why: "Ack và xử lý không atomic trên mạng. Mất dữ liệu tệ hơn trùng, mà trùng thì sửa được bằng idempotency.",
          },
        ],
      },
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
