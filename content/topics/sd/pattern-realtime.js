BK.topic({
  id: "pattern-realtime",
  track: "sd",
  section: "sd-patterns",
  title: "Realtime Updates",
  goal: "Chọn kênh đẩy tới client, fan-out giữa server và cho client bắt kịp sau khi rớt mạng",
  needs: ["lb-gateway-cdn", "streams"],
  tldr: {
    t: "Realtime gồm ba khúc: kênh tới client (polling, SSE, WebSocket), **fan-out giữa server** qua Pub/Sub, và **bắt kịp** sau khi rớt mạng.",
    why: "Mỗi kết nối gắn với một server, còn event có thể sinh ở server khác. Thiếu một khúc thì user lỡ tin.",
  },
  story: {
    problem: "Tin nhắn ghi vào server A, nhưng người nhận đang giữ WebSocket ở server B nên không thấy gì.",
    idea: "Server nhận event publish lên kênh chung; server đang giữ kết nối của người nhận subscribe và đẩy xuống.",
    tradeoff: "Kết nối stateful làm LB, deploy và autoscale khó hơn, và Pub/Sub thêm một hệ thống phải giữ sống.",
  },
  diagrams: [
    {
      src: "content/svg/pattern-realtime-pubsub-catchup.svg",
      caption: "Tin đi từ server giữ kết nối người gửi qua Pub/Sub tới server giữ kết nối người nhận; tin lỡ khi rớt mạng được gửi bù từ kho bền theo id cuối.",
      source: "https://redis.io/docs/latest/develop/pubsub/",
    },
  ],
  table: {
    head: ["Kênh", "Hợp khi", "Trả giá"],
    rows: [
      {
        cells: ["Short polling", "Cập nhật thưa, chịu trễ vài giây", "Nhiều request rỗng"],
        why: "Đơn giản nhất, stateless, chạy qua mọi proxy. Nói trước rồi mới nâng cấp khi con số đòi hỏi.",
      },
      {
        cells: ["Long polling", "Không mở được kết nối dài", "Trễ tệ nhất hơn ba lượt mạng"],
        why: "Server giữ request tới khi có event; sau mỗi tin client phải gửi request mới, nên mỗi tin mang đủ header HTTP (https://www.rfc-editor.org/rfc/rfc6202).",
      },
      {
        cells: ["SSE", "Server đẩy một chiều: feed, giá, tiến độ", "Chỉ server tới client, chỉ text"],
        why: "Trình duyệt tự reconnect và gửi `Last-Event-ID` nếu event có trường `id`; trường `retry` đặt khoảng chờ (https://html.spec.whatwg.org/multipage/server-sent-events.html).",
      },
      {
        cells: ["WebSocket", "Hai chiều, tần suất cao: chat, game", "Proxy phải hỗ trợ Upgrade"],
        why: "Bắt tay bằng HTTP Upgrade, server trả `101`, sau đó hai bên gửi độc lập; Ping/Pong dùng làm keepalive (https://www.rfc-editor.org/rfc/rfc6455).",
      },
    ],
  },
  points: [
    {
      t: "**Fan-out giữa server**: server giữ kết nối subscribe kênh theo user hoặc phòng; server nhận event publish vào kênh đó.",
      why: "LB rải kết nối ngẫu nhiên, nên server nhận tin hiếm khi là server giữ kết nối người nhận.",
    },
    {
      t: "Redis Pub/Sub là **at-most-once**: subscriber rớt mạng lúc publish thì mất tin vĩnh viễn.",
      why: "Vì vậy Pub/Sub chỉ là đường nhanh; tin phải nằm trong DB hoặc stream bền để bắt kịp sau (https://redis.io/docs/latest/develop/pubsub/).",
    },
    {
      t: "**Bắt kịp sau reconnect**: client gửi id event cuối đã thấy (`Last-Event-ID`, offset); server trả phần thiếu từ kho bền.",
      why: "Mạng di động rớt thường xuyên. Không có id cuối thì server không biết gửi lại từ đâu (xem Stream & Event Sourcing).",
    },
    {
      t: "Proxy phải chuyển tiếp `Upgrade` và `Connection` rõ ràng; nginx mặc định đóng kết nối im lặng sau 60 giây.",
      why: "Hai header này là hop-by-hop nên không tự qua proxy. Server gửi ping định kỳ để giữ kết nối và phát hiện client chết (https://nginx.org/en/docs/http/websocket.html).",
    },
    {
      t: "**SSE nên chạy trên HTTP/2** — trên HTTP/1.1 trình duyệt chỉ mở 6 kết nối cho mỗi domain, tính chung mọi tab.",
      why: "Mỗi tab giữ một kết nối SSE thì tab thứ bảy không mở thêm được kết nối nào tới domain đó. Với HTTP/2, các luồng đi chung một kết nối và số luồng đồng thời do hai bên thương lượng, mặc định 100 (https://developer.mozilla.org/en-US/docs/Web/API/EventSource).",
    },
    {
      t: "Sau deploy hay scale-in, client reconnect với **backoff có jitter** để không cùng nối lại một lúc.",
      why: "Deploy hay scale-in làm rớt hàng loạt kết nối cùng lúc. Hàng chục nghìn client nối lại cùng giây sẽ đè server mới khởi động, giống retry storm. Cách rút kết nối dần, close code và resume có ở bài Realtime Gateway Ở Quy Mô Lớn.",
    },
    {
      t: "Nhiều server subscribe nhiều kênh thì Pub/Sub cũng phải scale: Redis 7.0 có sharded Pub/Sub, kênh gán vào slot như key.",
      why: "Pub/Sub thường gửi mỗi tin tới mọi node trong cluster; sharded chỉ gửi trong shard của kênh, nên thêm shard là thêm sức (https://redis.io/docs/latest/develop/pubsub/).",
    },
  ],
  table2Title: "Chọn kênh",
  table2: {
    head: ["Câu hỏi", "Có", "Không"],
    rows: [
      ["Client cũng gửi liên tục?", "WebSocket", "SSE hoặc polling"],
      ["Cần trễ dưới một giây?", "SSE hoặc WebSocket", "Polling"],
      ["Mạng chặn kết nối dài?", "Long polling", "SSE hoặc WebSocket"],
      ["Mất tin là lỗi nghiệp vụ?", "Kho bền + id cuối", "Chỉ Pub/Sub là đủ"],
    ],
  },
  tips: [
    "Tách tầng giữ kết nối khỏi tầng nghiệp vụ để scale riêng và deploy nghiệp vụ không làm rớt kết nối.",
  ],
  cards: [
    ["Vì sao cần Pub/Sub giữa các server WebSocket?", "Event sinh ở server khác với server đang giữ kết nối người nhận. Pub/Sub chuyển event tới đúng server."],
    ["Client rớt mạng 30 giây, làm sao không mất tin?", "Lưu tin vào kho bền có id tăng dần. Client reconnect gửi id cuối, server trả phần thiếu."],
    ["SSE hơn WebSocket ở đâu?", "Chạy trên HTTP thường, trình duyệt tự reconnect và gửi `Last-Event-ID`. Đủ khi chỉ server đẩy xuống."],
  ],
  related: ["realtime"],
});
