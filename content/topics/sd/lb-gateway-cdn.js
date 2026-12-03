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
  sections: [
    {
      title: "Các thành phần",
      table: {
        head: ["Thành phần", "Làm gì"],
        rows: [
          {
            cells: ["Dedicated LB: NLB (L4)", "Chuyển tiếp theo IP và port, không đọc HTTP, chịu hàng triệu request mỗi giây."],
            why: "Chỉ nhìn header TCP/UDP, không parse HTTP, nên mỗi kết nối tốn rất ít CPU và latency cực thấp (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html). Đổi lại không định tuyến theo URL được.",
          },
          {
            cells: ["Dedicated LB: ALB (L7)", "Đọc HTTP (URL, cookie, header) để định tuyến theo nội dung."],
            why: "Gửi được `/api/*` tới service A, `/images/*` tới B, sticky theo cookie. Phải kết thúc TLS và parse HTTP nên tốn CPU hơn L4; ở L4, kết thúc TLS là tuỳ chọn (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-listeners.html).",
          },
          {
            cells: ["Client-side LB", "Service gọi tự chọn instance từ danh sách của Service Discovery, không qua trung gian."],
            why: "Service A lấy danh sách IP của B từ Consul hoặc Eureka rồi tự chọn. Bớt một hop và không có bottleneck trung tâm; thường dùng cho gọi nội bộ (gRPC).",
          },
          {
            cells: ["Thuật toán LB", "Round robin, least connections hoặc consistent hashing (sticky theo user)."],
            why: "Least connections hợp khi request dài ngắn khác nhau (WebSocket). Consistent hashing thêm bớt node chỉ chuyển ~1/N key.",
          },
          {
            cells: ["Health check", "Chỉ gửi tới target khoẻ; mọi target cùng hỏng thì ALB fail open."],
            why: "Mặc định ALB loại target sau 2 lần trượt liên tiếp và nhận lại sau 5 lần đạt. Fail open nghĩa là mọi target cùng trượt thì ALB gửi traffic tới tất cả, nên health check dựa vào dependency chung có thể không cứu được gì (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html).",
          },
          {
            cells: ["API Gateway", "Cửa vào duy nhất, gom việc chung như auth, rate limit, routing."],
            why: "BFF và API composition: xem API Gateway, BFF & API Composition.",
          },
          {
            cells: ["CDN", "Cache ảnh, video, JS/CSS ở edge gần user, giảm latency và tải origin."],
            why: "Ví dụ CloudFront, Cloudflare. Việt Nam đi Mỹ tốn ~150–250ms RTT vì ánh sáng trong cáp chỉ ~200km/ms; edge Singapore chỉ vài chục ms.",
          },
        ],
      },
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
