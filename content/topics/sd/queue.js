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
            cells: ["Dùng để làm gì", "Chia việc cho worker pool và đệm traffic đột biến."],
            why: "Worker rảnh thì kéo việc, nên tự cân tải. Vào 10.000 request/s mà xử lý 2.000/s thì backlog tăng rồi xả dần, không rơi request.",
          },
          {
            cells: ["Message ordering", "FIFO chỉ đảm bảo thứ tự trong một partition hoặc message group."],
            why: "Partition key quyết định nhóm message nào giữ thứ tự với nhau, nên event cùng order phải chung partition key hoặc message group id. Xem Message Ordering.",
          },
          {
            cells: ["Partition", "P partition cho tối đa P consumer cùng group chạy song song."],
            why: "Mỗi partition giữ thứ tự riêng và chỉ giao cho một consumer trong group, nên consumer thứ P+1 ngồi chờ. Xem Kafka chuyên sâu.",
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
            cells: ["Retry", "Thử lại bằng exponential backoff; consumer phải idempotent."],
            why: "Lỗi thường tạm thời, retry ngay chỉ dồn thêm tải, nên chờ tăng dần 1s, 2s, 4s… Đã ghi DB mà chưa ack thì message xử lý 2 lần, nên check `message_id`.",
          },
          {
            cells: ["Dead Letter Queue", "Message lỗi quá số lần retry sang DLQ, không chặn hàng."],
            why: "Poison message lỗi mãi, chiếm worker và chặn FIFO phía sau. DLQ giữ lại để debug và replay sau khi fix. Dead letter exchange và delivery-limit trên RabbitMQ: xem RabbitMQ chuyên sâu.",
          },
          {
            cells: ["Backpressure", "Khi consumer chậm hơn producer: giới hạn queue, làm chậm producer hoặc autoscale consumer."],
            why: "Ghi 5.000 msg/s, xử lý 3.000 msg/s thì queue tăng 2.000 msg/s tới hết đĩa hoặc trễ hàng giờ. Producer có thể bị từ chối hẳn. Scale theo **lag**: số message tồn và tuổi message cũ nhất (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-available-cloudwatch-metrics.html).",
          },
        ],
      },
    },
    {
      title: "Semantics giao nhận",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["At-least-once", "Giao ít nhất một lần, phổ biến nhất; exactly-once đắt, phạm vi hẹp."],
            why: "Ack và xử lý không atomic trên mạng. Mất dữ liệu tệ hơn trùng, mà trùng thì sửa được bằng idempotency (xem Idempotency).",
          },
        ],
      },
    },
    {
      title: "Chọn broker nào",
      intro: "Năm hệ hay gặp khác nhau ở chỗ message nằm đâu sau khi đọc, ai nhận nó và đọc lại được không.",
      table: {
        head: ["Hệ", "Lưu message", "Giao cho consumer", "Replay", "Thứ tự", "Chọn khi"],
        rows: [
          {
            cells: [
              "RabbitMQ",
              "Queue giữ message tới khi consumer ack.",
              "Exchange route vào queue theo binding, broker push cho consumer.",
              "Không với queue; stream đọc lại được.",
              "FIFO trong một queue; redelivery hoặc priority có thể đảo.",
              "Cần route linh hoạt theo key hoặc header.",
            ],
            why: "Broker chỉ xoá hẳn message khỏi queue khi nhận ack. Nack có requeue hoặc channel đóng khi còn message chưa ack làm message giao lại và đổi thứ tự (https://www.rabbitmq.com/docs/queues). Classic và quorum queue tiêu thụ kiểu huỷ; stream là log append-only, consumer gắn vào offset bất kỳ (https://www.rabbitmq.com/docs/streams). Xem RabbitMQ chuyên sâu.",
          },
          {
            cells: [
              "Kafka",
              "Log theo partition, giữ theo retention dù đã đọc.",
              "Mỗi partition giao cho một consumer trong mỗi group.",
              "Có: consumer lùi offset để đọc lại.",
              "Chỉ trong một partition; cùng key vào cùng partition.",
              "Nhiều hệ đọc cùng luồng event và cần đọc lại.",
            ],
            why: "Event không bị xoá sau khi đọc; thời gian giữ đặt theo topic, event cùng key vào cùng partition (https://kafka.apache.org/44/getting-started/introduction/). Consumer tự giữ vị trí đọc nên lùi lại để xử lý lại được (https://kafka.apache.org/44/design/design/). Xem Kafka chuyên sâu.",
          },
          {
            cells: [
              "BullMQ",
              "Job nằm trong Redis (hoặc Valkey, Dragonfly) hoặc PostgreSQL.",
              "Worker lấy job, chạy song song theo `concurrency`.",
              "Không; job xong nằm trong tập completed hoặc failed.",
              "FIFO hoặc LIFO; priority và delay đổi thứ tự.",
              "Background job cần retry, chạy trễ, priority, rate limit.",
            ],
            why: "BullMQ là thư viện job queue chạy trên Redis 6.2 trở lên, Valkey, Dragonfly hoặc PostgreSQL, không phải broker riêng (https://docs.bullmq.io/). Job xong được giữ trong tập completed hoặc failed tới khi `removeOnComplete` hay `removeOnFail` dọn. Chưa có topic riêng; cơ chế chính ở mục BullMQ bên dưới.",
          },
          {
            cells: [
              "Amazon SQS",
              "Giữ tới khi consumer xoá; mặc định 4 ngày, tối đa 14.",
              "Consumer poll, xử lý xong gọi `DeleteMessage`.",
              "Không; message đã xoá là mất.",
              "Standard best-effort; FIFO giữ thứ tự trong message group.",
              "Task queue managed trên AWS.",
            ],
            why: "Standard giao at-least-once và có thể trùng; FIFO xử lý exactly-once nhờ `MessageDeduplicationId` hoặc dedup theo nội dung. FIFO chạy song song giữa các message group nhưng tuần tự trong một group (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-queue-types.html). Retention đặt từ 60 giây tới 14 ngày (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/quotas-messages.html). Xem Amazon SQS & SNS chuyên sâu.",
          },
          {
            cells: [
              "Amazon SNS",
              "Chỉ giữ để retry giao; hết retry thì bỏ hoặc sang DLQ.",
              "Push bản sao tới mọi subscriber của topic.",
              "Chỉ FIFO topic A2A bật archive, giữ 1 tới 365 ngày.",
              "Thứ tự chặt cần FIFO topic kèm SQS FIFO queue.",
              "Fan-out một event ra nhiều hệ.",
            ],
            why: "Subscriber có thể là SQS, Lambda, HTTP(S), email, SMS. Ghép SNS→SQS để mỗi hệ nhận bản sao trong queue riêng và xử lý theo nhịp mình (https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html). Hết delivery policy thì SNS bỏ message, trừ khi subscription có DLQ (https://docs.aws.amazon.com/sns/latest/dg/sns-message-delivery-retries.html). Archive và replay chỉ có ở FIFO topic A2A (https://docs.aws.amazon.com/sns/latest/dg/message-archiving-and-replay-topic-owner.html). Xem Amazon SQS & SNS chuyên sâu.",
          },
        ],
      },
    },
    {
      title: "BullMQ: job queue trên Redis",
      points: [
        {
          t: "**Retry**: đặt `attempts` và `backoff` kiểu `fixed` hoặc `exponential`.",
          why: "Không đặt `attempts` thì job lỗi không được thử lại. Exponential chờ `2 ^ (attempts - 1) * delay` ms giữa các lần (https://docs.bullmq.io/guide/retrying-failing-jobs).",
        },
        {
          t: "**Priority và rate limit**: số `priority` nhỏ chạy trước; `limiter` giới hạn chung cho mọi worker của queue.",
          why: "Priority từ 1 tới 2.097.151; job không có priority chạy trước job có priority, cùng priority thì FIFO (https://docs.bullmq.io/guide/jobs/prioritized). `limiter: { max: 10, duration: 1000 }` cho 10 job mỗi giây dù có 10 worker (https://docs.bullmq.io/guide/rate-limiting).",
        },
      ],
    },
  ],
  cards: [
    [
      "Visibility timeout ngắn hơn thời gian xử lý thì sao?",
      "Message hiện lại khi worker đầu chưa xong, worker khác nhận và xử lý trùng. Gia hạn bằng `ChangeMessageVisibility`.",
    ],
    [
      "Queue giữ thứ tự thế nào khi scale?",
      "Chỉ trong cùng partition; chọn partition key (ví dụ order_id) để message liên quan vào cùng partition.",
    ],
    [
      "Vì sao consumer vẫn phải idempotent khi đã có queue?",
      "Queue giao at-least-once: worker chết sau khi xử lý mà chưa ack thì message được giao lại. Kiểm `message_id` trước khi làm.",
    ],
  ],
});
