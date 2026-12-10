// Ranh giới: mô hình pub/sub chung nằm ở pubsub-routing; chọn giữa Kafka, Kinesis, Pulsar nằm ở kafka-kinesis-pulsar;
// write deadline của NATS khi đẩy realtime nằm ở realtime-gateway-scale.
// Bài này: Core NATS (subject, queue group, request-reply) và JetStream (stream, consumer, ack, Raft, KV, Object Store).
// Nguồn: docs.nats.io sau đợt tái cấu trúc 2026 (URL cũ /nats-concepts/... chuyển hướng về /learn/... và /concepts/...).
BK.topic({
  id: "nats-jetstream",
  track: "sd",
  section: "sd-deep",
  title: "NATS & JetStream",
  goal: "Chọn giữa Core NATS và JetStream, đặt retention, consumer và ack cho đúng",
  needs: ["pubsub-routing", "streams", "queue"],
  tldr: {
    t: "**Core NATS** định tuyến theo subject, giao at-most-once (nhiều nhất một lần) và không lưu. **JetStream** thêm stream lưu message và consumer có ack, nên giao at-least-once (ít nhất một lần).",
    why: "Core NATS chỉ giao cho subscriber đang kết nối lúc publish; server không giữ message cho ai tới sau (https://docs.nats.io/learn/core-nats/). JetStream là tầng lưu trữ đặt trên core NATS: message còn sau khi server restart và consumer đọc lại (replay) được (https://docs.nats.io/concepts/jetstream). NATS là dự án CNCF, lên mức Graduated ngày 2/11/2026 (https://www.cncf.io/projects/nats/).",
  },
  story: {
    problem: "Dịch vụ vừa cần gọi nhau kiểu request-reply, vừa cần hàng việc không được mất message, nên thường phải chạy hai hệ thống.",
    idea: "Một server NATS lo cả hai việc: subject dùng để định tuyến và request-reply, stream dùng cho message cần lưu.",
    tradeoff: "Core NATS bỏ message khi không ai nghe; muốn bền phải cấu hình stream, replica và ack.",
  },
  diagrams: [
    {
      src: "content/svg/nats-jetstream.svg",
      caption: "Publisher gửi `orders.eu.placed` kèm `Nats-Msg-Id`; leader của stream ORDERS lọc trùng, chép sang hai follower và trả PubAck khi đa số đã lưu; ba worker dùng chung consumer `shipping`, mỗi message tới đúng một worker.",
      source: "https://docs.nats.io/learn/jetstream",
    },
  ],
  sections: [
    {
      title: "Core NATS: định tuyến không lưu",
      intro: "Bốn khái niệm của core NATS. Tất cả chạy trong bộ nhớ server và không cần cấu hình trước.",
      table: {
        head: ["Khái niệm", "Là gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Subject", "Tên phân cấp bằng dấu chấm, ví dụ `orders.eu.placed`.", "`*` khớp đúng một token; `>` khớp một hoặc nhiều token, chỉ đứng cuối."],
            why: "Token là phần nằm giữa hai dấu chấm. Subject phân biệt hoa thường; subject bắt đầu bằng `$` như `$SYS`, `$JS`, `$KV` dành cho hệ thống, và `_INBOX` dành cho subject trả lời. Tài liệu khuyên dưới khoảng 16 token và dưới 256 ký tự (https://docs.nats.io/concepts/subjects).",
          },
          {
            cells: ["Queue group", "Các subscriber cùng tên nhóm chia nhau message của một subject.", "Mỗi message tới đúng một thành viên, chọn ngẫu nhiên."],
            why: "Server giữ danh sách thành viên và chọn một chỉ số ngẫu nhiên cho mỗi message, không round-robin. Ứng dụng đặt tên nhóm lúc subscribe, server không cần cấu hình; subscriber thường cùng subject vẫn nhận mọi message (https://docs.nats.io/learn/core-nats/queue-groups). Worker chết giữa chừng thì message mất, vì core NATS không giao lại.",
          },
          {
            cells: ["Request-reply", "Client gửi request kèm subject trả lời riêng gọi là inbox.", "Nếu không ai subscribe subject đó, server trả ngay status `503`."],
            why: "Inbox nằm dưới tiền tố `_INBOX.`; mỗi request có inbox riêng nên hai request đang chờ không nhận nhầm reply. `request()` thường chỉ lấy reply đầu tiên và bỏ các reply sau; hết timeout thì trả lỗi (https://docs.nats.io/learn/core-nats/request-reply).",
          },
          {
            cells: ["Slow consumer", "Subscriber xử lý chậm hơn tốc độ message tới.", "Client bỏ message khi buffer đầy; server cắt kết nối khi quá write deadline."],
            why: "Buffer chờ của client Go mặc định 500.000 message và 64 MB; khi tràn, đa số client bỏ message, báo lỗi slow consumer qua callback và vẫn giữ subscription (https://docs.nats.io/learn/resilient-clients/slow-consumers). Cách server xử lý write deadline xem bài Realtime Gateway Ở Quy Mô Lớn.",
          },
        ],
      },
    },
    {
      title: "Một message đi qua JetStream",
      intro: "Sáu bước theo đúng số trên sơ đồ: ba bước ghi vào stream, ba bước giao cho worker.",
      flow: true,
      points: [
        {
          t: "**Publish kèm Nats-Msg-Id** — publisher gửi lên subject mà stream đã đăng ký, gắn cho message một ID không đổi giữa các lần gửi.",
          why: "Stream lưu message của một hoặc nhiều mẫu subject, ví dụ `orders.>`; hai stream không được có subject chồng nhau (https://docs.nats.io/learn/jetstream/your-first-stream). ID lấy từ nghiệp vụ, ví dụ mã đơn, để lần gửi lại mang đúng ID cũ (https://docs.nats.io/learn/jetstream/advanced-publishing).",
        },
        {
          t: "**Leader lọc trùng và gán sequence** — leader bỏ bản trùng, đánh số thứ tự (sequence) cho message rồi chép sang các follower.",
          why: "Trong duplicate window, mặc định 2 phút, server từ chối message thứ hai mang cùng `Nats-Msg-Id` (https://docs.nats.io/learn/jetstream/your-first-stream). Mọi lần ghi đi qua leader; các replica thống nhất thứ tự message bằng bầu đa số theo Raft (https://docs.nats.io/learn/jetstream/surviving-node-loss). Cơ chế bầu xem Consensus & Leader Election.",
        },
        {
          t: "**Đa số lưu thì trả PubAck** — publisher không nhận PubAck thì coi là lỗi và gửi lại.",
          why: "Leader trả PubAck khi đa số replica đã có message; message đang gửi dở lúc leader chết thì mất và publisher không nhận được PubAck (https://docs.nats.io/learn/jetstream/surviving-node-loss). Gửi lại an toàn vì bước lọc trùng bắt được bản lặp, miễn là gửi lại trong duplicate window.",
        },
        {
          t: "**Worker pull** — worker hỏi consumer xin message khi sẵn sàng.",
          why: "Pull là kiểu mặc định cho consumer mới; kiểu push ra đời trước và vẫn dùng được (https://docs.nats.io/learn/jetstream/reading-back). `fetch` hợp khi code muốn kiểm soát từng lượt; `consume` hợp với worker chạy lâu và là cách đa số dịch vụ dùng (https://docs.nats.io/learn/jetstream/pull-consumers).",
        },
        {
          t: "**Giao cho đúng một worker** — các worker dùng chung một consumer bền thì chia nhau message.",
          why: "Vị trí đọc thuộc về consumer chứ không thuộc từng worker, nên thêm worker thì xử lý được nhiều message song song hơn (https://docs.nats.io/learn/jetstream/worker-pool). MaxAckPending, mặc định 1000, chặn số message đã giao mà chưa ack; nên đặt lớn hơn hoặc bằng batch size (https://docs.nats.io/learn/jetstream/pull-consumers).",
        },
        {
          t: "**Ack hoặc giao lại** — không có ack trước AckWait thì server giao lại message.",
          why: "AckWait mặc định 30 giây và MaxDeliver mặc định `-1`, tức giao lại không giới hạn (https://docs.nats.io/learn/jetstream/acknowledgment). Bản giao lại có thể tới sau message có sequence lớn hơn (https://docs.nats.io/learn/jetstream/delivery-and-acknowledgment). Lần giao lại có thể tới worker khác, nên handler cần idempotent; xem Idempotency.",
        },
      ],
    },
    {
      title: "Bốn phản hồi ack",
      table: {
        head: ["Phản hồi", "Nghĩa", "Server làm gì"],
        rows: [
          ["ack", "Xử lý xong.", "Bỏ message khỏi danh sách chờ, không giao lại."],
          {
            cells: ["nak", "Chưa xử lý được, muốn thử lại.", "Giao lại ngay, hoặc sau độ trễ client yêu cầu."],
            why: "Message quay về consumer chứ không về worker đã nak, nên có thể tới worker khác trong pool; mỗi nak phát một advisory `MSG_NAKED` (https://docs.nats.io/learn/jetstream/acknowledgment).",
          },
          {
            cells: ["term", "Message không bao giờ xử lý được.", "Không giao lại cho ai và phát advisory `MSG_TERMINATED`."],
            why: "Advisory mang sequence, số lần giao và lý do tuỳ chọn, nên subscribe nó để message bị bỏ không biến mất không dấu vết (https://docs.nats.io/learn/jetstream/acknowledgment).",
          },
          {
            cells: ["in-progress", "Vẫn đang làm, chưa phải câu trả lời cuối.", "Đặt lại đồng hồ AckWait."],
            why: "Việc lâu hơn AckWait mà không gửi in-progress thì server giao lại khi message vẫn đang được xử lý, khiến hai worker cùng làm một đơn (https://docs.nats.io/learn/jetstream/acknowledgment).",
          },
        ],
      },
    },
    {
      title: "Chọn retention",
      intro: "Retention quyết định khi nào stream xoá message. Ba chính sách dưới đây đặt khi tạo stream.",
      table: {
        head: ["Retention", "Xoá message khi", "Hợp với"],
        rows: [
          {
            cells: ["Limits (mặc định)", "Chạm giới hạn số message, dung lượng hoặc tuổi.", "Log sự kiện nhiều consumer đọc lại."],
            why: "Ack của consumer không ảnh hưởng tới những gì stream giữ (https://docs.nats.io/learn/jetstream/retention-policies). Khi chạm giới hạn, discard policy `old` (mặc định) xoá message cũ nhất, còn `new` từ chối message mới (https://docs.nats.io/reference/jetstream/api/stream/create).",
          },
          {
            cells: ["Interest", "Mọi consumer có filter khớp đã ack.", "Fan-out tới vài consumer cố định."],
            why: "Không consumer nào quan tâm subject đó thì message bị xoá ngay (https://docs.nats.io/learn/jetstream/retention-policies). Consumer tạo sau lúc publish sẽ không bao giờ thấy những message đó.",
          },
          {
            cells: ["WorkQueue", "Consumer ack message lần đầu.", "Hàng việc, mỗi việc làm một lần."],
            why: "Server từ chối consumer có filter chồng nhau, nên mỗi message thuộc đúng một consumer; nhiều worker thì dùng chung một consumer (https://docs.nats.io/learn/jetstream/retention-policies).",
          },
        ],
      },
    },
    {
      title: "Key-Value và Object Store",
      intro: "Hai API dựng trên stream: mọi thứ ở trên (replica, giới hạn, consumer) cũng áp dụng cho chúng.",
      table: {
        head: ["API", "Nằm ở đâu", "Dùng cho"],
        rows: [
          {
            cells: ["Key-Value", "Stream `KV_<bucket>` với subject `$KV.<bucket>.>`.", "Cấu hình, cờ, trạng thái nhỏ cần watch."],
            why: "Watch trả về giá trị hiện tại của các key rồi tiếp tục đẩy từng thay đổi; mỗi key có thể đặt TTL riêng (https://docs.nats.io/learn/key-value). `create` chỉ ghi khi key chưa có; `update` kèm revision sai thì bị từ chối; đây chính là compare-and-swap (chỉ ghi khi giá trị chưa bị ai đổi). Mỗi key giữ tối đa 64 bản lịch sử (https://docs.nats.io/learn/key-value/history-and-revisions).",
          },
          {
            cells: ["Object Store", "Stream `OBJ_<bucket>`, object cắt thành chunk.", "File lớn hơn một message, kèm metadata."],
            why: "Mỗi `put` ghi các chunk và một message metadata mô tả cả object; store tính và kiểm SHA-256 để byte đọc ra khớp byte ghi vào (https://docs.nats.io/learn/object-store).",
          },
        ],
      },
    },
    {
      title: "NATS, Kafka hay RabbitMQ?",
      table: {
        head: ["Tiêu chí", "NATS JetStream", "Kafka", "RabbitMQ"],
        rows: [
          {
            cells: ["Định tuyến", "Theo subject phân cấp có wildcard.", "Theo topic, chia thành partition.", "Exchange chuyển tới queue qua binding."],
            why: "Kafka chia topic thành partition nằm trên các broker khác nhau (https://kafka.apache.org/intro). RabbitMQ có bốn loại exchange: direct, fanout, topic, headers (https://www.rabbitmq.com/tutorials/amqp-concepts). Chi tiết xem Kafka, Kinesis hay Pulsar? và RabbitMQ chuyên sâu.",
          },
          {
            cells: ["Thứ tự", "Một sequence chung cho cả stream.", "Trong từng partition.", "Trong từng queue."],
            why: "Stream gán sequence cho mỗi message (https://docs.nats.io/concepts/jetstream). Consumer của một partition Kafka luôn đọc theo đúng thứ tự đã ghi (https://kafka.apache.org/intro). Thứ tự gãy ở đâu xem Message Ordering.",
          },
          {
            cells: ["Giữ message sau khi đọc", "Tuỳ retention: Limits giữ, WorkQueue xoá.", "Giữ theo thời hạn cấu hình cho từng topic.", "Xoá khi consumer ack."],
            why: "Kafka không xoá event sau khi đọc (https://kafka.apache.org/intro). RabbitMQ chỉ xoá hẳn message khỏi queue khi nhận ack (https://www.rabbitmq.com/tutorials/amqp-concepts).",
          },
          {
            cells: ["Chọn khi", "Cần request-reply, nhiều subject và hàng việc trên một server.", "Log sự kiện lớn, nhiều nhóm đọc lại.", "Định tuyến phức tạp theo exchange."],
            why: "NATS có request-reply và queue group sẵn trong core, không cần cấu hình server (https://docs.nats.io/learn/core-nats/queue-groups). Replica của JetStream tăng độ bền chứ không tăng throughput; muốn tăng throughput thì thêm worker hoặc chia subject qua nhiều stream (https://docs.nats.io/learn/jetstream/surviving-node-loss).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Production dùng R=3**, tức ba replica, chịu được mất một server; R=5 là mức tối đa và chịu được mất hai.",
      why: "Mất đa số replica thì không bầu được leader và stream ngừng nhận ghi thay vì ghi khi không an toàn. Số replica nên lẻ vì số chẵn tốn thêm mà không chịu lỗi thêm (https://docs.nats.io/learn/jetstream/surviving-node-loss).",
    },
    {
      t: "**PubAck chưa chắc đã xuống đĩa**: file storage không sync ngay mỗi lần ghi.",
      why: "Ghi có thể đã được ack nhưng chưa sync, nên hệ điều hành sập có thể làm mất nó (https://docs.nats.io/learn/jetstream/surviving-node-loss). Đây là lý do thêm để dùng R=3: bản sao trên server khác vẫn còn.",
    },
    {
      t: "**JetStream không có DLQ sẵn**: hết MaxDeliver thì message bị bỏ khỏi consumer.",
      why: "Message vẫn nằm trong stream nhưng consumer không giao nữa; server phát advisory trên `$JS.EVENT.ADVISORY.CONSUMER.MAX_DELIVERIES.<stream>.<consumer>`. Subscribe advisory này rồi tự chuyển message sang nơi xử lý tay (https://docs.nats.io/learn/jetstream/acknowledgment).",
    },
    {
      t: "**Ack policy `all` dễ mất message**: với ack policy `all`, ack message 10 cũng xoá mọi message trước nó.",
      why: "Bản giao lại tới sau message mới hơn, nên ack 10 có thể xoá luôn message 7 đang chờ giao lại. `explicit` là mặc định đúng cho việc không được mất; `none` coi message xong ngay khi giao (https://docs.nats.io/learn/jetstream/acknowledgment).",
    },
    {
      t: "**Consumer ephemeral không giữ vị trí**: bị xoá sau một thời gian không hoạt động, kết nối lại phải tạo consumer mới.",
      why: "Chỉ hợp để đọc một lần; việc cần đọc tiếp từ chỗ dừng sau gián đoạn phải dùng consumer durable có tên cố định (https://docs.nats.io/learn/jetstream/reading-back). Ordered consumer đọc stream theo thứ tự, không ack, tự tạo lại khi phát hiện sequence bị nhảy cóc (thiếu message) (https://docs.nats.io/learn/jetstream/ordered-consumer).",
    },
  ],
  tips: [
    "Khi chọn NATS, nói rõ phần nào là core NATS (at-most-once) và phần nào cần JetStream với R=3, ack explicit, `Nats-Msg-Id`.",
  ],
  cards: [
    [
      "Publisher gửi lại cùng `Nats-Msg-Id` sau 10 giây vì mất PubAck. Stream lưu mấy bản?",
      "Một bản: trong duplicate window mặc định 2 phút, server từ chối bản trùng.",
    ],
    [
      "Stream WorkQueue, tạo thêm consumer thứ hai không filter. Chuyện gì xảy ra?",
      "Server từ chối: WorkQueue không cho consumer có filter chồng nhau. Muốn thêm worker thì dùng chung consumer cũ.",
    ],
    [
      "Worker xử lý mất 45 giây với AckWait mặc định. Rủi ro gì, sửa sao?",
      "Sau 30 giây server giao lại, hai worker làm cùng việc. Gửi in-progress định kỳ hoặc tăng AckWait.",
    ],
  ],
});
