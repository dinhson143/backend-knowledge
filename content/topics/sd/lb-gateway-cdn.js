BK.topic({
  id: "lb-gateway-cdn",
  track: "sd",
  section: "sd-tech",
  title: "Load Balancer, API Gateway, CDN",
  goal: "Đặt đúng cửa vào và lớp phân phối nội dung cho hệ thống",
  needs: ["networking"],
  tldr: {
    t: "Chọn thành phần ở biên theo việc cần làm: **load balancer** chia tải giữa instance, **API Gateway** gom việc chung của API, **CDN** trả nội dung tĩnh từ edge gần user.",
    why: "Client chỉ thấy một địa chỉ, nên phía sau thêm bớt instance tuỳ ý. CDN chặn request trước khi tới origin và rút ngắn đường mạng.",
  },
  story: {
    problem: "Một server chết là sập hệ thống, mỗi service tự làm auth thì lặp code, user ở xa tải ảnh mất 200–300ms.",
    idea: "LB chia request ra instance khoẻ, Gateway gom việc chung tại một cửa, CDN đưa nội dung tĩnh tới gần user.",
    tradeoff: "Mỗi lớp thêm một hop và một chỗ cấu hình sai; CDN kéo theo bài toán cache invalidation.",
  },
  sections: [
    {
      title: "Chọn thành phần theo việc cần làm",
      table: {
        head: ["Cần gì", "Chọn"],
        rows: [
          {
            cells: ["Chia tải theo IP và port, latency thấp nhất", "L4 load balancer (AWS NLB)"],
            why: "Không parse HTTP nên rẻ CPU, nhưng không route theo URL được. Khác biệt L4 và L7: xem Networking căn bản.",
          },
          {
            cells: ["Route theo path, host hoặc cookie", "L7 load balancer (AWS ALB)"],
            why: "Phải kết thúc TLS và parse HTTP nên tốn CPU hơn L4. Xem Networking căn bản.",
          },
          {
            cells: ["Auth, rate limit, ghép response cho client bên ngoài", "API Gateway"],
            why: "Gateway gom việc chung để mỗi service khỏi cài lại. Routing, offloading, API composition: xem API Gateway, BFF & API Composition.",
          },
          {
            cells: ["Web và mobile cần dữ liệu khác nhau nhiều", "BFF, mỗi loại client một backend"],
            why: "Một gateway chung phải hợp mọi client; BFF cho mỗi loại trải nghiệm một backend riêng, đổi lại có code trùng. Xem API Gateway, BFF & API Composition.",
          },
          {
            cells: ["Ảnh, video, JS/CSS cho user ở xa", "CDN"],
            why: "Ví dụ CloudFront, Cloudflare. Việt Nam đi Mỹ tốn ~150–250ms RTT vì ánh sáng trong cáp chỉ ~200km/ms; edge Singapore chỉ vài chục ms.",
          },
          {
            cells: ["Service gọi nhau trong hệ thống", "Client-side load balancing hoặc service mesh"],
            why: "Service A lấy danh sách IP của B từ service registry rồi tự chọn, bớt một hop và không có bottleneck trung tâm; thường dùng cho gRPC. Xem Service Discovery và Sidecar & Service Mesh.",
          },
        ],
      },
    },
    {
      title: "Gateway, load balancer, service mesh: đừng nhầm",
      table: {
        head: ["Thành phần", "Đứng ở đâu", "Việc chính"],
        rows: [
          {
            cells: ["Load balancer", "Trước instance của **một** service", "Chia tải, bỏ instance hỏng"],
            why: "LB không hiểu API, chỉ chọn instance. Gateway thường đứng sau một LB.",
          },
          {
            cells: ["API Gateway / BFF", "Giữa **client ngoài** và service", "Routing, offloading, aggregation"],
            why: "Traffic bắc–nam (từ ngoài vào), nên làm được auth và rate limit theo client.",
          },
          {
            cells: ["Service mesh", "Giữa **các service** với nhau", "Retry, mTLS, metric nội bộ"],
            why: "Traffic đông–tây: mesh lo load balancing, retry, circuit breaking, mTLS giữa service (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/interservice-communication).",
          },
        ],
      },
    },
    {
      title: "Load balancer: hai điều hay bị hỏi",
      points: [
        {
          t: "**Thuật toán** — round robin, least connections hoặc consistent hashing (sticky theo user).",
          why: "Least connections hợp khi request dài ngắn khác nhau (WebSocket). Consistent hashing thêm bớt node chỉ chuyển ~1/N key.",
        },
        {
          t: "**Health check** — chỉ gửi tới target khoẻ; mọi target cùng hỏng thì ALB fail open.",
          why: "Mặc định ALB loại target sau 2 lần trượt liên tiếp và nhận lại sau 5 lần đạt. Fail open nghĩa là mọi target cùng trượt thì ALB gửi traffic tới tất cả, nên health check dựa vào dependency chung có thể không cứu được gì (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/target-group-health-checks.html).",
        },
      ],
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
      "Load balancer, API Gateway, service mesh khác nhau ở đâu?",
      "LB chia tải trước instance của một service. Gateway đứng giữa client ngoài và service. Mesh lo traffic giữa các service.",
    ],
    [
      "Mọi target của ALB cùng trượt health check thì sao?",
      "ALB fail open: gửi traffic tới mọi target, nên health check dựa vào dependency chung không cứu được gì.",
    ],
  ],
});
