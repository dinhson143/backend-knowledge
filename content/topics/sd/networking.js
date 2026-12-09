BK.topic({
  id: "networking",
  track: "sd",
  section: "sd-core",
  title: "Networking căn bản",
  goal: "Chọn giao thức (HTTP, WebSocket, gRPC) và tầng load balancing phù hợp",
  tldr: {
    t: "Ba tầng cần nắm: L3 IP, **L4** TCP/UDP, **L7** HTTP/WebSocket/gRPC; cộng thêm DNS và khác biệt giữa load balancing L4 và L7.",
    why: "Mỗi thiết bị chỉ đọc gói tin tới tầng nó làm việc: router đọc địa chỉ IP, L4 LB đọc thêm port, L7 LB đọc cả HTTP request. Đọc càng sâu thì quyết định được nhiều hơn, như route theo URL path, nhưng tốn CPU hơn.",
  },
  story: {
    problem: "Không hiểu tầng mạng thì dễ chọn sai, ví dụ HTTP polling mỗi giây cho chat làm server ngập request rỗng.",
    idea: "Mỗi tầng giải một bài toán: L3 tới đúng máy, L4 tới đúng process, L7 mang ngữ nghĩa ứng dụng.",
    tradeoff: "Tầng càng cao càng thêm overhead: TCP handshake, TLS thêm round-trip, L7 LB tốn CPU parse request.",
  },
  table: {
    head: ["Tầng", "Giao thức", "Việc chính"],
    rows: [
      {
        cells: ["Layer 3 · Network", "IP", "Chuyển gói giữa các máy theo IP"],
        why: "Router chỉ đọc IP đích để chọn chặng tiếp. IP không đảm bảo gói tới nơi hay đúng thứ tự.",
      },
      {
        cells: ["Layer 4 · Transport", "TCP / UDP", "Gói thuộc process (port) nào"],
        why: "Một máy chạy nhiều process (Postgres 5432, Nginx 443). Tầng này còn chọn mức tin cậy: TCP có, UDP không.",
      },
      {
        cells: ["Layer 7 · Application", "HTTP, WebSocket, gRPC", "URL, header, cookie, payload"],
        why: "Auth, routing theo path, cache theo URL đều cần đọc L7. Đổi lại phải parse cả request.",
      },
    ],
  },
  sections: [
    {
      title: "Địa chỉ và vận chuyển",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["IP address", "Định danh một máy trong mạng; chỉ public IP là duy nhất toàn cầu."],
            why: "DB và service nội bộ nằm trong Private Subnet. Subnet đó không có route từ Internet vào, nên attacker biết IP cũng không nối thẳng được.",
          },
          {
            cells: ["DNS", "Đổi tên miền thành IP; có thể trả IP datacenter gần user (geo-routing)."],
          },
          {
            cells: ["Port", "Số cổng chọn process nhận gói: 22 SSH, 80 HTTP, 443 HTTPS."],
            why: "Các cổng này chạy trên TCP; HTTP/3 chạy QUIC trên UDP, thường cổng 443 (https://www.rfc-editor.org/rfc/rfc9114). Vì sao QUIC chọn UDP: xem HTTP/1.1, HTTP/2, HTTP/3.",
          },
          {
            cells: ["TCP", "Giao thức tin cậy, có thứ tự: ACK và gửi lại gói mất."],
            why: "TCP bắt tay 3 bước nên tốn thêm 1 RTT lúc mở kết nối và bị head-of-line blocking khi mất gói.",
          },
          {
            cells: ["UDP", "Giao thức không ACK nên nhanh, hợp video call và game."],
            why: "Với video call, khung hình tới trễ còn tệ hơn mất khung, nên không cần gửi lại. Xem WebRTC: signaling, NAT traversal, SFU.",
          },
        ],
      },
    },
    {
      title: "L4 hay L7 load balancing",
      table: {
        head: ["Loại", "Làm gì"],
        rows: [
          {
            cells: ["L4 load balancer (AWS NLB)", "Chuyển tiếp theo IP và port, không đọc HTTP, chịu hàng triệu request mỗi giây."],
            why: "Chỉ nhìn header TCP/UDP, không parse HTTP, nên mỗi kết nối tốn rất ít CPU và latency cực thấp (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html). Đổi lại không định tuyến theo URL được.",
          },
          {
            cells: ["L7 load balancer (AWS ALB)", "Đọc HTTP (URL, cookie, header) để định tuyến theo nội dung."],
            why: "Gửi được `/api/*` tới service A, `/images/*` tới B, sticky theo cookie. Phải kết thúc TLS và parse HTTP nên tốn CPU hơn L4; ở L4, kết thúc TLS là tuỳ chọn (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-listeners.html).",
          },
        ],
      },
    },
    {
      title: "Giao thức ứng dụng và realtime",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["HTTP/2", "Gom nhiều request vào một kết nối TCP (multiplex)."],
            why: "Ít kết nối và round-trip hơn nên giảm latency. HTTP/2 vẫn chịu head-of-line blocking của TCP (https://www.rfc-editor.org/rfc/rfc9113#section-1).",
          },
          {
            cells: ["TLS 1.3", "Bắt tay mã hoá mất 1 RTT; TLS 1.2 mất 2 RTT."],
            why: "Bớt một round-trip trước khi gửi được dữ liệu ứng dụng (https://www.rfc-editor.org/rfc/rfc8446#section-2).",
          },
          {
            cells: ["HTTP", "Giao thức stateless: muốn dữ liệu mới thì client phải hỏi lại."],
            why: "Stateless nên scale ngang dễ, vì request nào đi tới server nào cũng được.",
          },
          {
            cells: ["WebSocket", "Một kết nối hai chiều giữ mở giữa client và server."],
            why: "Server phải giữ state của từng kết nối, nên scale khó hơn HTTP.",
          },
          {
            cells: ["gRPC", "Gọi hàm từ xa trên HTTP/2, message Protobuf nhị phân."],
            why: "gRPC sinh code từ `.proto`, nên sai kiểu bị bắt lúc compile.",
          },
          {
            cells: ["SSE", "Server đẩy event một chiều trên HTTP thường, client tự reconnect."],
            why: "SSE đi qua proxy và LB sẵn có, và client gửi `Last-Event-ID` khi reconnect để nhận tiếp.",
          },
          {
            cells: ["Long polling", "Server giữ request tới khi có dữ liệu mới trả về."],
            why: "Đơn giản nhưng tốn một request mới cho mỗi tin.",
          },
        ],
      },
    },
  ],
  tips: [
    "Mặc định **REST** cho client bên ngoài, **gRPC** giữa service nội bộ, WebSocket/SSE chỉ khi thật cần realtime.",
  ],
  diagrams: [
    {
      src: "content/svg/networking-layers-tcp.svg",
      caption: "Router đọc IP, L4 LB đọc tới port, L7 LB đọc cả request; TCP bắt tay tốn 1 RTT.",
      source: "https://www.rfc-editor.org/rfc/rfc9293.html#section-3.5",
    },
  ],
  cards: [
    [
      "TCP khác UDP thế nào? Khi nào chọn UDP?",
      "TCP có handshake, thứ tự, ACK, retransmit. UDP chỉ có port và checksum, không handshake hay gửi lại. Chọn UDP khi mất vài gói được: video call, game.",
    ],
    [
      "L4 Load Balancer (NLB) khác L7 (ALB) ra sao?",
      "NLB chỉ đọc IP + port, hàng triệu request/giây. ALB đọc HTTP, route theo path/host, tốn CPU hơn.",
    ],
    [
      "DNS dùng gì ngoài phân giải tên?",
      "Geo-routing / latency-based routing tới region gần user, và failover giữa region.",
    ],
  ],
});
