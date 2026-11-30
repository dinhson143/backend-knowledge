BK.topic({
  id: "networking",
  track: "sd",
  section: "sd-core",
  title: "Networking căn bản",
  goal: "Chọn giao thức (HTTP, WebSocket, gRPC) và tầng load balancing phù hợp",
  tldr: {
    t: "Nắm 3 tầng: **L3** IP, **L4** TCP/UDP, **L7** HTTP/WebSocket/gRPC. Thêm DNS và khác biệt L4 vs L7 load balancing.",
    why: "L4 LB chỉ thấy IP:port nên nhanh nhưng không route theo URL. L7 LB đọc được HTTP nên route theo path, nhưng tốn CPU hơn.",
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
  points: [
    {
      t: "**IP Addressing** — IP duy nhất trong mạng của nó (chỉ public IP duy nhất toàn cầu). DB và service nội bộ nằm **Private Subnet**.",
      why: "Private subnet không có route từ Internet vào, nên attacker biết IP cũng không nối thẳng được.",
    },
    "**DNS** — đổi tên miền thành IP; còn dùng cho **Geo-routing**, trả IP datacenter gần người dùng.",
    {
      t: "! **Ports** — 22 SSH, 80 HTTP, 443 HTTPS (TCP); HTTP/3 chạy QUIC trên UDP (thường cổng 443).",
      why: "QUIC tự đảm bảo thứ tự cho từng stream, nên một gói mất chỉ chặn stream của nó, không chặn cả kết nối như TCP (https://www.rfc-editor.org/rfc/rfc9114).",
    },
    {
      t: "**TCP** bắt tay 3 bước, ACK, gửi lại gói mất: tin cậy, có thứ tự. **UDP** không ACK, không sắp xếp lại: nhanh, hợp video call, game.",
      why: "TCP tốn thêm 1 RTT lúc mở kết nối và bị head-of-line blocking khi mất gói. Với video call, khung hình tới trễ còn tệ hơn mất khung.",
    },
    {
      t: "+ **HTTP/2** multiplex nhiều request trên một kết nối TCP; **TLS 1.3** bắt tay 1 RTT, TLS 1.2 cần 2.",
      why: "Ít kết nối và round-trip hơn nên giảm latency. HTTP/2 vẫn chịu head-of-line blocking của TCP (https://www.rfc-editor.org/rfc/rfc9113#section-1, https://www.rfc-editor.org/rfc/rfc8446#section-2).",
    },
    {
      t: "**HTTP / WebSocket / gRPC** — HTTP stateless, muốn dữ liệu mới phải hỏi lại. WebSocket giữ kết nối 2 chiều. gRPC chạy HTTP/2 với Protobuf nhị phân.",
      why: "Stateless nên scale ngang dễ. WebSocket bắt server giữ state kết nối; gRPC sinh code từ `.proto` nên sai kiểu bị bắt lúc compile.",
    },
    {
      t: "+ **SSE** đẩy event 1 chiều trên HTTP thường, tự reconnect. **Long polling** giữ request tới khi có dữ liệu, đơn giản nhưng tốn kết nối.",
      why: "SSE đi qua proxy, LB sẵn có và gửi `Last-Event-ID` khi reconnect. Long polling tốn một request mới cho mỗi tin.",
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
      "TCP có handshake, thứ tự, ACK, retransmit. UDP không có gì, nên nhanh. Chọn UDP khi mất vài gói được: video call, game.",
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
