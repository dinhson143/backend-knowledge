BK.problem({
  id: "whatsapp",
  level: 2,
  title: "Chat App (WhatsApp)",
  hi: "whatsapp",
  summary: "Realtime 2 chiều qua WebSocket, không mất tin khi người nhận offline, scale hàng tỷ kết nối.",
  topics: ["redis", "pattern-realtime", "pattern-scaling-writes", "networking", "queue"],
  fr: [
    "Chat 1-1 và nhóm (≤ 100 người)",
    "Gửi/nhận tin realtime",
    "Người offline nhận lại tin khi online (lưu tối đa 30 ngày)",
    "Gửi media",
  ],
  nfr: [
    {
      t: "Latency < 500ms khi cả hai online",
      why: "Chat là hội thoại thời gian thực, trễ quá 500ms là thấy lag. Dùng WebSocket giữ sẵn và định tuyến in-memory (Pub/Sub), không poll hay đi qua DB.",
    },
    {
      t: "**Guaranteed delivery**",
      why: "Người nhận có thể offline bất kỳ lúc nào, mất tin là mất niềm tin. Nên lưu tin trước khi gửi, giữ trong inbox tới khi client ack, và gửi lại theo kiểu at-least-once (có thể giao lặp) kèm dedupe theo id.",
    },
    {
      t: "Hàng tỷ user, hàng trăm triệu kết nối đồng thời",
      why: "Số kết nối vượt xa sức một máy nên phải scale ngang chat server. Đây là gốc của bài toán định tuyến tin giữa các server.",
    },
    {
      t: "Thứ tự tin nhắn đúng trong một chat",
      why: "Tin sai thứ tự làm hội thoại vô nghĩa. Partition theo `chatId` với sort key thời gian/sequence để tin của một chat nằm cùng chỗ và sắp sẵn.",
    },
  ],
  capacity: "Mỗi chat server giữ ~vài trăm nghìn WebSocket → cần hàng nghìn server; bài toán là định tuyến tin tới đúng server.",
  entities: ["User", "Chat", "ChatParticipant", "Message", "Client (device)"],
  api: [
    "WS → sendMessage(chatId, text, clientMsgId) → ack",
    "WS → createChat(participants) → chatId",
    "WS ← newMessage(message) → client ack(messageId)",
  ],
  hldWhy: [
    "**Chat Server** chỉ giữ vài trăm nghìn WebSocket nên cần hàng nghìn server.",
    "**Redis Pub/Sub** định tuyến: server của Alice chỉ cần publish vào kênh của Bob.",
    "**Messages DB** dùng Cassandra vì ghi nhiều và đọc theo `chatId` theo thời gian.",
    "**Inbox** giữ tin vì Pub/Sub không lưu gì.",
  ],
  hld: {
    id: "hld-whatsapp",
    title: "HLD — Chat App",
    h: 340,
    scenario: "Mỗi user nối WebSocket tới một chat server bất kỳ; Pub/Sub chuyển tin tới server của người nhận.",
    context: "Alice và Bob thường nằm trên hai server khác nhau; server giữ kết nối của Bob subscribe kênh `user:bob`. Để ý kênh `user:bob` trỏ tới server nào và Inbox `bob: [...]`: tin chỉ bị xoá khi Bob ack.",
    nodes: [
      { id: "alice", x: 80, y: 70, label: "Alice" },
      { id: "bob", x: 80, y: 270, label: "Bob" },
      { id: "cs1", x: 300, y: 70, label: "Chat Server 1" },
      { id: "pubsub", x: 300, y: 170, label: "Redis Pub/Sub" },
      { id: "cs2", x: 300, y: 270, label: "Chat Server 2" },
      { id: "msgdb", x: 600, y: 70, label: "Messages DB", s: "Cassandra" },
      { id: "inbox", x: 600, y: 270, label: "Inbox", s: "bob: []" },
    ],
    links: [
      ["alice", "cs1"],
      ["bob", "cs2"],
      ["cs1", "pubsub"],
      ["cs2", "pubsub"],
      ["cs1", "msgdb"],
      ["cs1", "inbox"],
      ["cs2", "inbox"],
    ],
    variants: [
      {
        name: "Bob đang online",
        steps: [
          {
            note: "Server giữ kết nối của ai thì **subscribe** kênh của người đó.",
            msgs: [["cs2", "pubsub", "SUBSCRIBE user:bob"]],
            set: { pubsub: "user:bob → Server 2" },
            detail: "Ai publish vào `user:bob` thì Redis đẩy tới Server 2. Cách khác là tự giữ bảng `user → server` rồi gọi RPC, nhưng phải tự giữ bảng đúng khi kết nối rớt.",
          },
          {
            note: "Alice gửi tin; Server 1 lưu message và ghi vào **inbox** của Bob trước khi ack.",
            msgs: [
              ["alice", "cs1", "sendMessage"],
              ["cs1", "msgdb", "INSERT msg#501"],
              ["cs1", "inbox", "INSERT bob,#501"],
              ["cs1", "alice", "ack", "ok"],
            ],
            set: { msgdb: "chat9: msg#501", inbox: "bob: [#501]" },
            detail: "Ghi bền vào Messages DB và Inbox **trước khi ack**, nên Server 1 crash sau ack cũng không mất tin. Client gửi kèm message id tự sinh để server bỏ bản trùng khi retry.",
          },
          {
            note: "Publish lên kênh của Bob; Pub/Sub chuyển tới Server 2.",
            msgs: [["cs1", "pubsub", "PUBLISH user:bob"], ["pubsub", "cs2", "msg#501", "ok"]],
            detail: "Redis Pub/Sub giao **at-most-once**: subscriber rớt mạng đúng lúc đó thì tin mất hẳn, Redis không lưu và không gửi lại (https://redis.io/docs/latest/develop/pubsub/). Vì vậy inbox phải ghi trước, Pub/Sub chỉ là đường nhanh.",
          },
          {
            note: "Đẩy xuống Bob; Bob ack thì xoá khỏi inbox (delivered).",
            msgs: [
              ["cs2", "bob", "newMessage", "ok"],
              ["bob", "cs2", "ack #501", "ok"],
              ["cs2", "inbox", "DELETE bob,#501", "ok"],
            ],
            set: { inbox: "bob: []", bob: "đã nhận" },
            lesson: "Lưu trước, đẩy sau, xoá khi client ack: không mất tin dù lỗi ở bước nào.",
            detail: "Bob rớt mạng trước khi ack thì tin còn trong inbox và được giao lại, client dedup theo id. **At-least-once** cộng dedup cho kết quả như exactly-once.",
          },
        ],
      },
      {
        name: "Bob offline",
        steps: [
          {
            note: "Bob mất mạng, không server nào subscribe `user:bob`.",
            set: { bob: "offline", pubsub: "user:bob → (không ai)" },
            detail: "WebSocket đóng hoặc heartbeat timeout thì Server 2 unsubscribe. Trên di động cảnh này xảy ra liên tục, phải coi offline là bình thường.",
          },
          {
            note: "Alice gửi tin; lưu message + inbox như bình thường.",
            msgs: [
              ["alice", "cs1", "sendMessage"],
              ["cs1", "msgdb", "INSERT msg#502"],
              ["cs1", "inbox", "INSERT bob,#502"],
              ["cs1", "alice", "ack", "ok"],
            ],
            set: { inbox: "bob: [#502]" },
            detail: "Người gửi không cần biết người nhận online hay không: một luồng ghi duy nhất, không có nhánh dễ quên. Alice chỉ thấy một dấu tick tới khi Bob thật sự nhận.",
          },
          {
            note: "Publish không tới ai, **không sao**: tin vẫn nằm trong inbox.",
            msgs: [["cs1", "pubsub", "PUBLISH user:bob", "warn"]],
            detail: "**Push notification** (APNs/FCM) quyết định theo **presence** hoặc **ack timeout**, không theo kết quả 0 của `PUBLISH`. Trong Redis Cluster, `PUBLISH` chỉ đếm subscriber trên node nhận lệnh (https://redis.io/docs/latest/commands/publish/), và kết nối đã chết mà server chưa phát hiện vẫn được đếm.",
          },
          {
            note: "Bob online lại: subscribe và **kéo inbox** về.",
            msgs: [
              ["bob", "cs2", "connect"],
              ["cs2", "pubsub", "SUBSCRIBE user:bob"],
              ["cs2", "inbox", "SELECT undelivered"],
              ["inbox", "cs2", "[#502]", "ok"],
              ["cs2", "bob", "msg#502", "ok"],
              ["bob", "cs2", "ack", "ok"],
            ],
            set: { inbox: "bob: []", bob: "đã nhận", pubsub: "user:bob → Server 2" },
            lesson: "Inbox theo user/device + ack mới đảm bảo giao tin; Pub/Sub chỉ là đường tắt khi người nhận online.",
            detail: "Subscribe **trước** rồi mới đọc inbox, để tin đến giữa chừng không lọt, cùng lắm nhận hai lần rồi dedup. Thực tế inbox theo từng device: end-to-end encryption mã hoá riêng cho mỗi device, server giữ tạm bản mã tới khi device lấy (https://signal.org/docs/specifications/sesame/).",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Tin gửi tới server nào đang giữ kết nối của người nhận?",
      bad: "Một chat server duy nhất.",
      good: "Consistent hashing user → server, service discovery bằng ZooKeeper.",
      great: "Redis Pub/Sub kênh theo user, server giữ kết nối thì subscribe.",
      why: {
        bad: "Một server chỉ giữ vài trăm nghìn kết nối, không chứa nổi hàng trăm triệu user. Còn là single point of failure.",
        good: "Biết trước user ở server nào nên gửi thẳng. Nhưng thêm/bớt server thì một phần user phải reconnect, và mọi server phải theo dõi membership qua ZooKeeper.",
        great: "Người gửi chỉ publish vào kênh, không cần biết topology hay server nào. User sang server khác chỉ cần subscribe lại, không phải cập nhật bảng định tuyến nào. Đổi lại Pub/Sub không lưu tin, nên vẫn cần inbox bền để bảo đảm giao tin.",
      },
    },
    {
      q: "Đảm bảo không mất tin?",
      bad: "Đẩy thẳng qua WebSocket, lỗi thì thôi.",
      good: "Lưu DB trước khi gửi.",
      great: "Lưu message và inbox, client ack mới xoá, dedupe bằng `clientMsgId`.",
      why: {
        bad: "WebSocket đứt đúng lúc gửi hoặc người nhận offline thì tin biến mất.",
        good: "Server crash không mất tin. Nhưng thiếu ack nên không biết client đã nhận chưa, lúc nào cần gửi lại.",
        great: "Tin chỉ rời inbox khi client ack, nên reconnect là được gửi lại bằng retry at-least-once. `clientMsgId` bỏ bản trùng do retry, kết quả tương đương exactly-once.",
      },
    },
    {
      q: "Lưu hàng tỷ tin nhắn?",
      bad: "Một bảng Postgres.",
      good: "Shard theo chatId.",
      great: "Cassandra/DynamoDB: partition key `(chatId, tháng)`, sort key là sequence, TTL 30 ngày.",
      why: {
        bad: "Hàng tỷ tin mỗi ngày làm bảng phình tới hàng chục TB, index không vừa RAM, một primary không đủ ghi.",
        good: "Chia tải ghi, tin cùng chat chung shard. Nhưng tự shard Postgres phải tự lo routing, resharding, failover.",
        great: "Sort key là sequence do server cấp vì đồng hồ client lệch nhau, nên đọc lịch sử là một lần quét đã có thứ tự. Thêm tháng vào partition key để group lớn không thành hot partition mãi. TTL tự dọn tin cũ.",
      },
    },
  ],
  sims: ["realtime"],
  tiers: [
    {
      title: "Gửi tin 1-1 không mất",
      angle: "Thiết kế tối thiểu: tin đi qua server và có chỗ chờ khi người nhận offline.",
      points: [
        "Client gửi tin kèm `clientMsgId` qua WebSocket; server lưu rồi mới ack cho người gửi.",
        "Redis Pub/Sub chỉ là đường nhanh khi người nhận online; mất tin trên đường này thì inbox bền vẫn còn.",
      ],
    },
    {
      title: "Hàng trăm triệu kết nối",
      angle: "Từ đúng sang nhanh: định tuyến, nhóm và media phải scale.",
      points: [
        {
          t: "Tin nhóm ghi vào inbox từng thành viên (fan-out on write), nhóm tối đa 100 người nên chi phí chấp nhận được.",
          why: "Một lần gửi nhân lên số thành viên, nhưng đọc cực rẻ. Nhóm lớn hơn nhiều thì phải đổi sang fan-out lúc đọc. Xem Fan-out on Write & Fan-out on Read.",
        },
        {
          t: "Pub/Sub dùng sharded Pub/Sub trong Redis Cluster để tin không phát tới mọi node.",
          why: "Từ Redis 7.0 kênh shard gán vào slot như key, và tin chỉ lan trong một shard (https://redis.io/docs/latest/develop/pubsub/). Pub/Sub thường thì mọi node đều nhận.",
        },
        "Media upload thẳng lên object storage bằng URL ký sẵn; tin chỉ mang tham chiếu và khoá giải mã.",
        {
          t: "Trạng thái online gộp theo lô và có độ trễ nhỏ, không đẩy từng thay đổi tới mọi người quen.",
          why: "Điện thoại rớt mạng và nối lại liên tục, nên đẩy ngay từng lần đổi trạng thái tới mọi liên hệ sẽ tạo nhiều tin hơn cả tin nhắn thật. Xem Presence: online, offline, last seen.",
        },
      ],
    },
    {
      title: "Server rớt, mạng chập chờn",
      angle: "Từ nhanh sang bền: kết nối chết hàng loạt và tin đến sai thứ tự.",
      points: [
        {
          t: "Client kết nối lại với backoff cộng jitter, tránh cả triệu máy cùng quay lại một lúc.",
          why: "Chat server chết làm mọi kết nối của nó đứt đồng thời. Retry đồng loạt tạo đợt sóng thứ hai đè nốt các server còn lại; jitter rải các lần thử ra theo thời gian. Xem Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "Mỗi chat có sequence tăng dần; client thấy hụt số thì xin phần thiếu từ server.",
          why: "Sequence do server cấp nên không lệ thuộc đồng hồ máy. Reconnect có thể nhận trùng hoặc hụt, sequence giúp phát hiện cả hai.",
        },
      ],
    },
    {
      title: "Mã hoá đầu cuối và lạm dụng",
      angle: "Từ bền sang an toàn: server không đáng tin để đọc nội dung, và có kẻ gửi spam.",
      points: [
        {
          t: "Mã hoá đầu cuối: server chỉ giữ bản mã và chuyển tiếp, khoá nằm ở thiết bị.",
          why: "Khoá riêng không rời thiết bị nên server không giải mã được. Hệ quả: server không tìm kiếm hay kiểm duyệt nội dung được.",
        },
        "Giới hạn tốc độ gửi theo tài khoản và theo số người lạ mới nhắn, để chặn spam hàng loạt.",
        "Giữ ít metadata: ai nhắn ai chỉ lưu đến khi giao xong, tối đa 30 ngày.",
        "Số liệu: độ trễ gửi p99, tuổi tin cũ nhất trong inbox, tỉ lệ ack, số kết nối mỗi server.",
      ],
    },
    {
      title: "Nhiều thiết bị và chi phí",
      angle: "Từ an toàn sang tiến hoá: một người nhiều thiết bị, thêm tính năng, tối ưu chi phí.",
      points: [
        {
          t: "Mỗi thiết bị có inbox riêng; tin mã hoá riêng cho từng thiết bị của người nhận.",
          why: "Thiết bị gửi giữ một phiên mã hoá riêng với từng thiết bị nhận (https://signal.org/docs/specifications/sesame/). Điện thoại và máy tính cùng nhận một tin nhưng bản mã khác nhau. Thiết bị mới chỉ nhận tin gửi sau khi nó đăng ký, vì người gửi chỉ mã hoá cho các thiết bị đã biết lúc gửi.",
        },
        "Typing indicator và presence là dữ liệu tạm: không lưu, mất cũng không sao.",
        "Sửa hoặc xoá tin phát đi như event mới trỏ vào tin gốc, không ghi đè bản đã giao.",
        {
          t: "Media hết hạn cùng TTL tin nhắn; tin chuyển tiếp dùng lại blob đã mã hoá thay vì tải lên lại.",
          why: "Với mã hoá đầu cuối, hai lần tải lên cùng một file cho ra bản mã (ciphertext) khác nhau, nên server không dedup được theo hash. Chuyển tiếp chỉ gửi lại tham chiếu và khoá của blob cũ, đỡ cả băng thông lẫn dung lượng lưu.",
        },
      ],
    },
  ],
});
