BK.topic({
  id: "lb-gateway-cdn",
  track: "sd",
  section: "sd-tech",
  title: "Load Balancer, API Gateway, CDN",
  goal: "Đặt đúng cửa vào và lớp phân phối nội dung cho hệ thống",
  needs: ["networking"],
  tldr: {
    t: "LB chia tải giữa các instance. **API Gateway** là cửa vào duy nhất: auth, rate limit, routing. **CDN** cache nội dung tĩnh ở edge gần user.",
    why: "Client chỉ thấy một địa chỉ, nên phía sau thêm bớt instance tuỳ ý. CDN chặn request trước khi tới origin và rút ngắn đường mạng.",
  },
  story: {
    problem: "Một server chết là sập hệ thống, mỗi service tự làm auth thì lặp code, user ở xa tải ảnh mất 200–300ms.",
    idea: "LB chia request ra instance khoẻ, Gateway gom việc chung tại một cửa, CDN đưa nội dung tĩnh tới gần user.",
    tradeoff: "Mỗi lớp thêm một hop và một chỗ cấu hình sai; CDN kéo theo bài toán cache invalidation.",
  },
  points: [
    {
      t: "**Dedicated LB · NLB (L4)** — chỉ đọc IP/port, hàng triệu request/giây, latency cực thấp.",
      why: "Chỉ nhìn header TCP/UDP, không parse HTTP, nên mỗi kết nối tốn rất ít CPU (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html). Đổi lại không định tuyến theo URL được.",
    },
    {
      t: "**Dedicated LB · ALB (L7)** — đọc HTTP (URL, cookie, header) để định tuyến thông minh.",
      why: "Gửi được `/api/*` tới service A, `/images/*` tới B, sticky theo cookie. Phải kết thúc TLS và parse HTTP nên tốn CPU hơn L4; ở L4, kết thúc TLS là tuỳ chọn (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-listeners.html).",
    },
    {
      t: "**Client-side LB** — service A lấy danh sách IP của B từ Service Discovery (Consul, Eureka) rồi tự chọn, không qua trung gian.",
      why: "Bớt một hop và không có bottleneck trung tâm. Thường dùng cho gọi nội bộ (gRPC).",
    },
    {
      t: "+ Thuật toán LB: round robin, least connections, consistent hashing (sticky theo user).",
      why: "Least connections hợp khi request dài ngắn khác nhau (WebSocket). Consistent hashing thêm bớt node chỉ chuyển ~1/N key.",
    },
    "+ **API Gateway** — cửa vào duy nhất cho API, gom việc chung (auth, rate limit, routing) một lần. BFF và API composition: xem API Gateway, BFF & API Composition.",
    {
      t: "+ **CDN** — cache ảnh, video, JS/CSS ở edge; giảm latency và tải origin. Ví dụ: CloudFront, Cloudflare.",
      why: "Việt Nam đi Mỹ tốn ~150–250ms RTT vì ánh sáng trong cáp chỉ ~200km/ms. Edge Singapore chỉ vài chục ms.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/lb-gateway-cdn-request-path.svg",
      caption: "Tĩnh thì CDN edge trả, API thì qua Gateway rồi LB chia tải về instance.",
      source: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html",
    },
  ],
  cards: [
    [
      "Client-side load balancing là gì?",
      "Client lấy danh sách instance từ service discovery, tự chọn và gọi thẳng, bỏ hop qua LB (phổ biến với gRPC).",
    ],
    [
      "API Gateway làm những việc gì?",
      "Điểm vào duy nhất cho client: routing, auth, rate limit. Chi tiết: xem API Gateway, BFF & API Composition.",
    ],
  ],
});
