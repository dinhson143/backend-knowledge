BK.topic({
  id: "pubsub-routing",
  track: "sd",
  section: "sd-core",
  title: "Pub/Sub & Message Routing",
  goal: "Chọn point-to-point hay pub/sub và route message tới đúng subscriber ngay trong broker",
  needs: ["queue"],
  tldr: {
    t: "**Point-to-point**: mỗi message chỉ một consumer xử lý. **Pub/sub**: mỗi subscriber nhận một bản riêng. **Routing** quyết định subscriber nào nhận, theo routing key, header hoặc filter policy.",
    why: "Enterprise Integration Patterns mô tả publish-subscribe channel là một kênh vào tách thành nhiều kênh ra, mỗi subscriber một kênh và nhận đúng một bản (https://www.enterpriseintegrationpatterns.com/patterns/messaging/PublishSubscribeChannel.html). Point-to-point chia việc; pub/sub phát một sự kiện cho nhiều bên.",
  },
  story: {
    problem: "Order service gọi lần lượt kho, email, analytics; thêm một bên nghe là phải sửa và deploy lại order service.",
    idea: "Order service publish một event lên topic; mỗi bên tự đăng ký một queue riêng và chọn message mình cần.",
    tradeoff: "Producer không biết ai nghe, nên khó lần theo luồng và khó đổi schema event.",
  },
  diagrams: [
    {
      src: "content/svg/pubsub-routing-topic-exchange.svg",
      caption: "RabbitMQ topic exchange: Order service publish một lần, exchange so routing key với binding và gửi một bản vào mỗi queue khớp; queue không khớp không nhận gì.",
      source: "https://www.rabbitmq.com/tutorials/amqp-concepts",
    },
  ],
  table: {
    head: ["", "Point-to-point", "Pub/sub"],
    rows: [
      ["Một message tới", "Đúng một consumer trong nhóm worker.", "Mỗi subscriber một bản."],
      ["Dùng khi", "Chia việc cho worker: resize ảnh, gửi email.", "Báo sự kiện cho nhiều service: `OrderPlaced`."],
      {
        cells: ["Thêm bên nhận", "Thêm worker thì chia tải, không nhân bản.", "Thêm subscriber, producer không đổi."],
        why: "Với RabbitMQ, nhiều consumer trên một queue nhận lần lượt từng message theo vòng (https://www.rabbitmq.com/tutorials/tutorial-two-python), còn mỗi queue bind vào fanout exchange nhận một bản (https://www.rabbitmq.com/tutorials/amqp-concepts).",
      },
    ],
  },
  sections: [
    {
      title: "Một message đi qua topic exchange",
      flow: true,
      points: [
        {
          t: "**Publish một lần** — Order service gửi `OrderPlaced` với routing key `order.placed.vn` lên exchange `orders`.",
          why: "Producer chỉ biết exchange, không biết queue nào đang nghe. Nếu producer tự gửi vào từng queue thì thêm bên nghe là phải sửa producer, và crash giữa chừng làm queue có queue không.",
        },
        {
          t: "**So binding** — exchange so routing key với mẫu binding của từng queue.",
          why: "Topic exchange tách key theo dấu chấm; `*` thay đúng một từ, `#` thay không hoặc nhiều từ (https://www.rabbitmq.com/tutorials/tutorial-five-python). `order.placed.*`, `order.#`, `order.*.vn` đều khớp `order.placed.vn`; `order.refunded.*` thì không.",
        },
        {
          t: "**Nhân bản** — mỗi queue khớp nhận một bản riêng và giữ nó tới khi consumer của queue đó ack.",
          why: "Mỗi subscriber có queue bền riêng nên analytics chậm không làm inventory chậm theo. Queue refund không khớp nên không nhận bản nào.",
        },
        {
          t: "**Chia việc trong queue** — các worker của cùng queue chia nhau message, không ai nhận trùng.",
          why: "Trong một queue là point-to-point: muốn hai worker cùng nhận mọi message thì phải cho mỗi worker một queue riêng. Consumer chết khi chưa ack thì broker giao lại message cho consumer khác (https://www.rabbitmq.com/tutorials/amqp-concepts).",
        },
      ],
    },
    {
      title: "Broker hiện thực pub/sub thế nào",
      table: {
        head: ["Broker", "Mỗi subscriber là", "Trong một subscriber"],
        rows: [
          {
            cells: ["Kafka", "Một consumer group đọc toàn bộ topic.", "Partition chia cho các consumer của group."],
            why: "Topic Kafka cho phép nhiều producer và nhiều subscriber, và event không bị xoá sau khi đọc (https://kafka.apache.org/44/getting-started/introduction/). Mỗi group giữ offset riêng nên group mới đọc lại được từ đầu.",
          },
          {
            cells: ["SNS + SQS", "Một SQS queue đăng ký vào SNS topic.", "Worker kéo message từ queue đó."],
            why: "SNS đẩy message tới mọi subscription; SQS giữ message lại để ứng dụng xử lý sau theo tốc độ riêng (https://docs.aws.amazon.com/sns/latest/dg/sns-sqs-as-subscriber.html).",
          },
          {
            cells: ["RabbitMQ", "Một queue bind vào exchange.", "Các consumer của queue chia message."],
            why: "Fanout exchange gửi một bản tới mọi queue được bind; consumer chết mà chưa ack thì broker giao lại cho consumer khác (https://www.rabbitmq.com/tutorials/amqp-concepts).",
          },
        ],
      },
    },
    {
      title: "RabbitMQ exchange: route theo gì",
      table: {
        head: ["Exchange", "Chọn queue theo"],
        rows: [
          {
            cells: ["Direct", "Binding key trùng đúng routing key của message."],
            why: "Nhiều queue bind cùng key thì mỗi queue nhận một bản (https://www.rabbitmq.com/tutorials/amqp-concepts).",
          },
          {
            cells: ["Fanout", "Bỏ qua routing key, gửi mọi queue đã bind."],
            why: "Hợp khi mọi subscriber cần mọi message, như broadcast cấu hình.",
          },
          {
            cells: ["Topic", "Mẫu binding có wildcard khớp routing key nhiều từ."],
            why: "Routing key là các từ nối bằng dấu chấm, tối đa 255 byte; `*` thay đúng một từ, `#` thay không hoặc nhiều từ. Bind `#` nhận mọi message như fanout (https://www.rabbitmq.com/tutorials/tutorial-five-python).",
          },
          {
            cells: ["Headers", "Header của message; `x-match` chọn khớp mọi header hay một header."],
            why: "`all` đòi mọi header khớp, `any` chỉ cần một; `all-with-x`, `any-with-x` xét cả header bắt đầu bằng `x-`. Dùng khi điều kiện route có nhiều thuộc tính khó gói thành một routing key (https://www.rabbitmq.com/tutorials/amqp-concepts).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Mỗi subscriber một queue bền** — subscriber tắt hay chậm thì message vẫn chờ trong queue của nó.",
      why: "Pub/sub không có queue riêng chỉ đẩy tới ai đang nghe, nên subscriber đang deploy sẽ mất message. Queue riêng còn tách tốc độ: analytics chậm không làm kho chậm theo.",
    },
    {
      t: "**Lọc ở broker** — subscriber khai báo điều kiện để không nhận rồi bỏ message không cần.",
      why: "Subscription SNS không có filter policy thì nhận mọi message. Filter policy so trên message attribute hoặc body JSON, không khớp thì SNS không gửi (https://docs.aws.amazon.com/sns/latest/dg/sns-message-filtering.html).",
    },
    {
      t: "**Content-based router** — một thành phần đọc nội dung message để chọn kênh đích.",
      why: "Router chọn đích theo field có mặt hay giá trị field, và có thể thành chỗ phải sửa thường xuyên (https://www.enterpriseintegrationpatterns.com/patterns/messaging/ContentBasedRouter.html). Suy ra: để subscriber tự lọc thì thêm bên nhận không phải sửa router.",
    },
    {
      t: "**Producer publish một lần** — không tự gửi vào từng queue của từng subscriber.",
      why: "Gửi lần lượt vào nhiều queue là dual write: crash giữa chừng thì bên có bên không. Một lần publish lên topic rồi để broker nhân bản thì mọi subscription nhận cùng một message. Ghi DB rồi publish an toàn xem Outbox & CDC.",
    },
    {
      t: "**Message không khớp route nào** — bị bỏ hoặc trả về producer, tuỳ thuộc tính khi publish.",
      why: "RabbitMQ ghi rằng message không route được sẽ bị drop hoặc trả lại publisher theo thuộc tính publisher đặt (https://www.rabbitmq.com/tutorials/amqp-concepts). Đặt sai binding là mất message lặng lẽ, nên cần đo số message không route được.",
    },
  ],
  tips: [
    "Vẽ fan-out: một topic, mỗi service một queue riêng có DLQ riêng, lọc bằng filter policy hoặc routing key.",
  ],
  cards: [
    [
      "Ba worker cùng đọc một queue, mỗi worker nhận mọi message không?",
      "Không. Point-to-point chia message giữa các worker; muốn mỗi bên một bản thì mỗi bên một queue hoặc một group.",
    ],
    [
      "Kafka làm pub/sub thế nào khi không có exchange?",
      "Mỗi subscriber là một consumer group riêng, đọc toàn topic theo offset của nó.",
    ],
    [
      "Vì sao producer không nên tự gửi vào năm queue?",
      "Crash giữa chừng thì một số queue thiếu message; publish một lần để broker nhân bản.",
    ],
  ],
  related: ["queue", "kafka-group"],
});
