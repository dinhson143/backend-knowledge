BK.topic({
  id: "realtime-gateway-scale",
  track: "sd",
  section: "sd-patterns",
  title: "Realtime Gateway Ở Quy Mô Lớn",
  goal: "Đẩy tin tới room lớn, chặn client chậm và deploy gateway không gây reconnect storm",
  needs: ["pattern-realtime"],
  tldr: {
    t: "Gateway **fan-out theo node** chứ không theo user, mỗi kết nối có **buffer gửi có trần** (đầy thì bỏ tin hoặc ngắt), và deploy **rút kết nối dần** để client không nối lại cùng lúc.",
    why: "Ba lỗi hay gặp khi lên quy mô: một tin thành hàng chục nghìn lần gửi qua mạng, và một client chậm giữ bộ nhớ của cả gateway. Lỗi thứ ba: một lần deploy làm mọi client handshake lại cùng giây.",
  },
  story: {
    problem: "Room 50.000 người: một tin thành 50.000 lần gửi, một client 3G chậm phình bộ nhớ, deploy làm mọi client nối lại cùng giây.",
    idea: "Gom việc gửi theo node gateway, đặt trần buffer cho từng kết nối, và rải việc ngắt và nối lại theo thời gian.",
    tradeoff: "Client chậm bị ngắt và phải bắt kịp từ kho bền; deploy gateway lâu hơn vì phải rút kết nối từ từ.",
  },
  diagrams: [
    {
      src: "content/svg/realtime-gateway-room-fanout.svg",
      caption: "Tin tới room 7 được ghi bền trước, publish một bản cho mỗi gateway, gateway tra bảng room trong RAM rồi đưa vào buffer từng kết nối; buffer đầy thì xử lý client chậm, khớp năm bước fan-out.",
      source: "https://slack.engineering/real-time-messaging/",
    },
  ],
  sections: [
    {
      title: "Fan-out một tin tới room lớn",
      flow: true,
      points: [
        {
          t: "**Ghi kho bền trước**: tin vào DB hoặc stream, kèm số thứ tự tăng dần theo room.",
          why: "Đường đẩy qua Pub/Sub là at-most-once, nên kho bền mới là nguồn sự thật. Số thứ tự cho client phát hiện chỗ hổng và xin gửi bù. Xem Realtime Updates.",
        },
        {
          t: "**Publish theo room, tới từng gateway**: chủ room gửi một bản cho mỗi gateway có member, không cho từng user.",
          why: "Slack băm id channel vào một Channel Server; Gateway Server subscribe các Channel Server giữ channel của user, và Channel Server gửi tin tới mọi gateway đã subscribe (https://slack.engineering/real-time-messaging/). Số lần gửi qua mạng bằng số gateway, không bằng số member.",
        },
        {
          t: "**Gateway fan-out cục bộ**: tra bảng room tới danh sách kết nối trong RAM, rồi đưa tin vào buffer từng kết nối.",
          why: "Discord kể guild lớn từng mất 900 ms tới 2,1 s cho một event khi một process tự gửi tới từng đích. Thư viện Manifold của họ gom đích theo node, gửi mỗi node một lần, node đích chia việc cho worker (https://discord.com/blog/how-discord-scaled-elixir-to-5-000-000-concurrent-users).",
        },
        {
          t: "**Đưa vào buffer không chờ**: buffer của kết nối đầy thì xử lý client chậm, không chặn vòng fan-out.",
          why: "Ví dụ chat của gorilla/websocket dùng `select` gửi vào channel `send` của client; nếu channel đầy thì `close` nó và xoá client (https://github.com/gorilla/websocket/blob/main/examples/chat/hub.go). Một socket chậm không được làm cả room chờ.",
        },
        {
          t: "**Writer riêng mỗi kết nối** lấy tin từ buffer và ghi socket với write deadline.",
          why: "Ghi socket có thể nghẽn khi TCP window của client đầy. Tách writer ra thì chỉ kết nối đó chờ; quá deadline thì đóng kết nối thay vì giữ goroutine hay thread mãi.",
        },
      ],
    },
    {
      title: "Client chậm: buffer đầy thì làm gì",
      intro: "Bên gửi là cả room nên không thể chặn bên gửi; chỉ còn bỏ tin hoặc ngắt kết nối.",
      table: {
        head: ["Cách", "Hợp khi", "Trả giá"],
        rows: [
          {
            cells: ["Bỏ tin cũ, giữ bản mới nhất", "Event chỉ cần giá trị cuối: typing, presence, giá, vị trí", "Client thấy bước nhảy, không thấy từng thay đổi"],
            why: "Gộp theo key (room, user) rồi ghi đè: buffer chỉ giữ một bản mỗi key nên không phình. Slack cho typing indicator đi qua Channel Server tới các gateway như tin chat, nhưng không lưu vào DB (https://slack.engineering/real-time-messaging/).",
          },
          {
            cells: ["Ngắt kết nối, client bắt kịp", "Tin không được mất: chat, lệnh, thông báo", "Client phải reconnect và đọc lại phần thiếu từ kho bền"],
            why: "Redis làm đúng như vậy với subscriber chậm: mặc định Pub/Sub client bị đóng khi output buffer vượt 32 MB, hoặc vượt 8 MB liên tục 60 giây (https://redis.io/docs/latest/develop/reference/clients/). NATS server cũng đóng cả kết nối khi không ghi kịp trong write deadline (https://docs.nats.io/running-a-nats-service/nats_admin/slow_consumers).",
          },
          {
            cells: ["Buffer không trần", "Không bao giờ hợp", "Một client chậm kéo cả gateway tới OOM"],
            why: "Tin dồn trong bộ nhớ server tới khi process chết, làm rớt mọi kết nối khác trên cùng gateway. Lỗi chỉ lộ ra khi có client mạng yếu trong room đông.",
          },
        ],
      },
    },
    {
      title: "Pub/Sub giữa các gateway",
      table: {
        head: ["Broker", "Giao tin", "Hợp khi", "Bẫy"],
        rows: [
          {
            cells: ["Redis Pub/Sub", "At-most-once, không lưu", "Đã có Redis, số kênh vừa phải", "Pub/Sub thường gửi mỗi tin tới mọi node cluster"],
            why: "Subscriber rớt mạng lúc publish thì mất tin. Redis 7.0 có sharded Pub/Sub để kênh chỉ đi trong shard của nó (https://redis.io/docs/latest/develop/pubsub/).",
          },
          {
            cells: ["NATS core", "At-most-once, không lưu", "Nhiều subject động, cần trễ thấp", "Subscriber chưa subscribe hoặc đang restart thì mất tin"],
            why: "Tài liệu NATS ghi rõ core NATS không lưu tin cho subscriber vắng mặt; cần chờ, sống qua restart hoặc phát lại thì thêm JetStream (https://docs.nats.io/nats-concepts/core-nats).",
          },
          {
            cells: ["Kafka", "Bền, đọc lại theo offset", "Làm kho bền và nguồn bắt kịp", "Không hợp làm kênh theo từng room hay user"],
            why: "Mỗi partition chỉ giao cho một consumer trong mỗi consumer group (https://kafka.apache.org/42/design/design/). Suy ra: muốn mọi gateway cùng nhận thì mỗi gateway một group, và gateway đọc cả partition dù chỉ cần vài room.",
          },
        ],
      },
    },
    {
      title: "Deploy gateway không gây reconnect storm",
      flow: true,
      points: [
        {
          t: "**Ngừng nhận kết nối mới**: gateway sắp dừng báo not ready để LB thôi gửi kết nối mới tới.",
          why: "Nếu vẫn nhận kết nối mới trong lúc rút, client vừa nối lại có thể rơi đúng vào node sắp chết và phải nối lại lần nữa.",
        },
        {
          t: "**Đóng kết nối dần theo lô** trong cửa sổ drain, gửi close code `1012` (Service Restart).",
          why: "`1012` và `1013` có trong IANA WebSocket Close Code registry (https://www.iana.org/assignments/websocket/websocket.xhtml). Kubernetes mặc định chỉ chờ 30 giây rồi gửi SIGKILL, nên cửa sổ drain dài hơn phải tăng `terminationGracePeriodSeconds` (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/).",
        },
        {
          t: "**Client nối lại sau một khoảng chờ ngẫu nhiên**, kể cả lần nối đầu tiên.",
          why: "AWS Builders' Library gợi ý cân nhắc thêm jitter cho mọi timer và việc định kỳ, vì client cùng nhịp sẽ dồn request vào cùng thời điểm (https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter). Discord áp cùng ý cho heartbeat: heartbeat đầu tiên sau khi nối chờ `heartbeat_interval * jitter`, jitter ngẫu nhiên từ 0 tới 1 (https://docs.discord.com/developers/events/gateway).",
        },
        {
          t: "**Resume thay vì full sync**: client gửi session id và seq cuối, server chỉ phát lại phần thiếu.",
          why: "Discord Resume gửi `session_id` và `seq`; gateway phát lại event lỡ theo thứ tự rồi gửi event `Resumed`. Kết nối mới hoàn toàn (Identify) bị giới hạn 1000 lần mỗi 24 giờ và theo `max_concurrency` mỗi 5 giây (https://docs.discord.com/developers/events/gateway).",
        },
        {
          t: "**Gateway mới giới hạn số handshake mỗi giây**, quá thì đóng với `1013` (Try Again Later).",
          why: "Handshake gồm TLS, xác thực và nạp danh sách room, tốn hơn hẳn việc giữ một kết nối đã mở. Không có trần thì node mới khởi động bị đè bởi chính client vừa rời node cũ.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Capacity của gateway** đo bằng số kết nối và bộ nhớ mỗi kết nối, không chỉ bằng request mỗi giây.",
      why: "Kết nối im lặng vẫn giữ socket, buffer đọc ghi và danh sách room trong RAM. Mỗi kết nối còn chiếm một file descriptor, mà số file descriptor bị giới hạn theo process.",
    },
    {
      t: "**Tách event tạm khỏi tin bền** ngay từ schema: event tạm được phép bỏ khi client chậm.",
      why: "Typing, presence, con trỏ chuột chỉ cần trạng thái mới nhất. Gộp chúng chung buffer với tin chat thì khi đầy buffer bạn không biết bỏ cái nào.",
    },
    {
      t: "**Room cực lớn** (livestream, kênh thông báo) gửi số đếm hoặc bản tóm tắt thay vì từng event nhỏ.",
      why: "Danh sách người xem hay từng lượt thả tim nhân với số người xem thành lưu lượng lớn hơn chính nội dung. Gộp theo cửa sổ thời gian ngắn thì băng thông không tăng theo số event.",
    },
  ],
  tips: [
    "Hỏi kích thước room lớn nhất trước khi vẽ fan-out: 100 người và 100.000 người là hai thiết kế khác nhau.",
    "Nói rõ chính sách client chậm: event tạm thì bỏ, tin bền thì ngắt rồi cho client bắt kịp.",
  ],
  cards: [
    ["Vì sao fan-out theo node gateway rẻ hơn theo user?", "Số lần gửi qua mạng bằng số gateway có member, không bằng số member. Gateway tự chia tin cho các kết nối của nó trong RAM."],
    ["Buffer của một kết nối đầy thì làm gì?", "Event tạm thì bỏ bản cũ, giữ bản mới nhất. Tin bền thì ngắt kết nối; client nối lại và đọc phần thiếu từ kho bền theo seq."],
    ["Deploy gateway thế nào để không có reconnect storm?", "Ngừng nhận kết nối mới, đóng dần theo lô với `1012`, client nối lại có jitter và resume theo seq, gateway mới giới hạn handshake mỗi giây."],
  ],
  related: ["realtime", "retry-storm"],
});
