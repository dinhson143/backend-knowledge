BK.topic({
  id: "message-ordering",
  track: "sd",
  section: "sd-core",
  title: "Message Ordering",
  goal: "Giữ thứ tự message theo key từ producer tới consumer và xử lý message tới sai thứ tự",
  needs: ["queue", "kafka"],
  tldr: {
    t: "Broker chỉ giữ thứ tự **trong một partition hoặc message group**. Thứ tự theo key phải giữ ở cả producer, broker và consumer; khúc nào chạy song song hoặc retry riêng là mất.",
    why: "Kafka đảm bảo consumer đọc một partition đúng thứ tự đã ghi, và event cùng key vào cùng partition (https://kafka.apache.org/44/getting-started/introduction/). Hai partition là hai log riêng nên không có thứ tự chung. Lời hứa này dừng ở broker: code consumer vẫn có thể đảo thứ tự.",
  },
  story: {
    problem: "`OrderShipped` được xử lý trước `OrderPaid`, nên bảng đơn hàng quay lại trạng thái đã thanh toán.",
    idea: "Chọn key là đơn vị cần thứ tự, giữ key đó tuần tự ở mọi khúc, và cho bên nhận bỏ bản cũ.",
    tradeoff: "Mỗi key chỉ chạy tuần tự: một message lỗi chặn cả key, key nóng thành nút cổ chai.",
  },
  diagrams: [
    {
      src: "content/svg/message-ordering-path.svg",
      caption: "Ba event cùng key `order-42` đi qua producer, partition, consumer, bước xử lý và bảng đích; chữ đỏ là chỗ thứ tự hay gãy, khớp sáu bước của mục kế tiếp.",
      source: "https://kafka.apache.org/42/configuration/producer-configs/",
    },
  ],
  sections: [
    {
      title: "Thứ tự gãy ở đâu trên đường đi",
      intro: "Sáu khúc một message đi qua. Thứ tự theo key chỉ còn khi mọi khúc đều giữ nó.",
      flow: true,
      points: [
        {
          t: "**Producer gửi** — retry khi nhiều request đang bay có thể ghi batch sau trước batch trước.",
          why: "Kafka cảnh báo `max.in.flight.requests.per.connection` > 1 mà tắt `enable.idempotence` thì retry có thể đảo thứ tự. Bật idempotence (mặc định `true`) hoặc tắt retry thì thứ tự được giữ (https://kafka.apache.org/42/configuration/producer-configs/).",
        },
        {
          t: "**Chọn partition theo key** — producer gửi message cùng key vào cùng partition hoặc cùng message group.",
          why: "Partitioner của Kafka producer hash key để chọn partition; producer SQS FIFO đặt `MessageGroupId`, và SQS xếp theo `MessageGroupId` và không cho gửi message thiếu group id (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-understanding-logic.html). Tăng số partition làm key đổi chỗ, xem Kafka chuyên sâu.",
        },
        {
          t: "**Consumer nhận** — mỗi partition hoặc group chỉ giao cho một consumer tại một thời điểm.",
          why: "SQS FIFO không trả thêm message cùng group tới khi message đang xử lý bị xoá hoặc hết visibility timeout (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-understanding-logic.html). Kafka giao một partition cho một consumer trong group.",
        },
        {
          t: "**Consumer xử lý** — thread pool xử lý song song các message của một partition là mất thứ tự.",
          why: "Broker giao đúng thứ tự nhưng thread chạy nhanh chậm khác nhau. Muốn song song mà giữ thứ tự thì chia việc theo key: cùng key vào cùng một hàng đợi nội bộ, khác key mới chạy song song.",
        },
        {
          t: "**Retry và DLQ** — chuyển message lỗi sang retry topic hay DLQ thì message sau cùng key chạy trước nó.",
          why: "Pub/Sub ghi rõ thứ tự có thể mất khi message vào dead-letter topic (https://docs.cloud.google.com/pubsub/docs/ordering). Cần thứ tự chặt thì giữ message lỗi lại và chặn cả key, hoặc đánh dấu key bị chặn để các message sau cùng vào chỗ chờ.",
        },
        {
          t: "**Ghi vào đích** — bên nhận vẫn phải chịu được message cũ tới sau message mới.",
          why: "Redelivery và replay là bình thường với at-least-once. Pub/Sub còn giao lại mọi message sau của cùng key khi một message được giao lại, kể cả message đã ack (https://docs.cloud.google.com/pubsub/docs/ordering).",
        },
      ],
    },
    {
      title: "Đơn vị thứ tự của từng broker",
      table: {
        head: ["Broker", "Thứ tự trong", "Song song bằng"],
        rows: [
          {
            cells: ["Kafka", "Một partition; cùng key thì cùng partition.", "Nhiều partition, mỗi partition một consumer."],
            why: "Consumer đọc partition đúng thứ tự đã ghi (https://kafka.apache.org/44/getting-started/introduction/). Số consumer có việc bị giới hạn bởi số partition.",
          },
          {
            cells: ["SQS FIFO", "Một `MessageGroupId`.", "Nhiều group id cho các luồng độc lập."],
            why: "Message khác group có thể tới hoặc xử lý lệch nhau; cần thứ tự toàn queue thì dùng một group id duy nhất (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/FIFO-queues-understanding-logic.html).",
          },
          {
            cells: ["Google Pub/Sub", "Một ordering key, publish cùng region.", "Nhiều ordering key."],
            why: "Mỗi ordering key publish tối đa 1 MBps; message không có key thì không có thứ tự (https://docs.cloud.google.com/pubsub/docs/ordering).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Chọn key theo entity** — `order_id` hay `account_id`, không chọn key chung cho cả hệ.",
      why: "Một key chung cho mọi message buộc toàn hệ chạy tuần tự trên một partition. Key theo entity giữ thứ tự nơi cần và để entity khác chạy song song.",
    },
    {
      t: "**Bỏ message cũ bằng version** — chỉ ghi khi `version` trong message lớn hơn version đang lưu.",
      why: "Producer gắn version hoặc sequence tăng dần cho mỗi entity. Consumer chạy `UPDATE … WHERE version < :v`; 0 dòng nghĩa là đã có bản mới hơn, bỏ qua và ack.",
    },
    {
      t: "**Resequencer** — bộ lọc có state giữ message tới sớm trong buffer tới khi đủ chuỗi rồi mới phát.",
      why: "Enterprise Integration Patterns mô tả resequencer gom và sắp lại message, rồi phát ra kênh giữ thứ tự (https://www.enterpriseintegrationpatterns.com/patterns/messaging/Resequencer.html). Suy ra: cần sequence liên tục, trần buffer và timeout, nếu không buffer chờ mãi.",
    },
    {
      t: "**Thứ tự giữa hai entity** — broker không giữ; `PaymentCaptured` và `OrderCreated` khác key có thể đảo nhau.",
      why: "Hai key nằm ở hai partition hoặc hai group nên không có thứ tự chung. Cho consumer chờ hoặc tạo bản ghi tạm khi thấy event phụ thuộc tới trước event gốc.",
    },
    {
      t: "**Message lỗi chặn cả key** — đó là giá của thứ tự chặt; cần cảnh báo key bị kẹt.",
      why: "Pub/Sub khuyên ack kịp thời vì message chưa ack của một key có thể làm chậm key khác (https://docs.cloud.google.com/pubsub/docs/ordering). Đo tuổi message cũ nhất theo partition hoặc group để thấy key kẹt.",
    },
  ],
  tips: [
    "Bị hỏi giữ thứ tự: nói key là gì, ai giữ thứ tự ở từng khúc, và consumer bỏ bản cũ bằng version.",
  ],
  cards: [
    [
      "Kafka producer tắt idempotence, để `max.in.flight.requests.per.connection=5`. Thứ tự có giữ không?",
      "Không chắc: một batch lỗi được retry có thể ghi sau batch gửi sau nó.",
    ],
    [
      "Consumer dùng thread pool 16 thread cho một partition. Hỏng gì?",
      "Message cùng key chạy song song và xong lệch thứ tự; phải chia thread theo key.",
    ],
    [
      "Đã giữ thứ tự ở broker, vì sao consumer vẫn cần kiểm version?",
      "Redelivery, replay và DLQ đưa message cũ tới sau message mới; kiểm version thì bản cũ không ghi đè.",
    ],
  ],
  related: ["kafka-group", "queue"],
});
