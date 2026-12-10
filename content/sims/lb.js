BK.sim({
  id: "lb",
  title: "Load balancer L7 và L4",
  topics: ["networking", "lb-gateway-cdn"],
  scenario: "Request `GET /images/cat.png` cần tới Image service, không phải API service.",
  context: "LB chỉ route được theo thứ nó nhìn thấy: **L7** (ALB) đọc HTTP, **L4** (NLB) chỉ thấy IP và port. Theo dõi dòng chữ dưới Load Balancer để biết nó thấy gì trong request.",
  nodes: [
    { id: "client", x: 70, y: 150, label: "Client", w: 110 },
    { id: "lb", x: 355, y: 150, label: "Load Balancer" },
    { id: "api", x: 620, y: 65, label: "API service", s: "/api/*" },
    { id: "img", x: 620, y: 225, label: "Image service", s: "/images/*" },
  ],
  variants: [
    {
      name: "ALB (Layer 7)",
      steps: [
        {
          note: "Client gửi request `GET /images/cat.png` tới ALB.",
          msgs: [["client", "lb", "GET /images/cat.png"]],
          detail: "Client bắt tay TCP và TLS với ALB trên port 443 rồi gửi `GET /images/cat.png`. ALB là proxy: kết nối client dừng ở đây, ALB mở kết nối riêng tới backend.",
        },
        {
          note: "ALB **giải mã TLS và đọc HTTP**, thấy path `/images`.",
          set: { lb: "ALB · đọc path, header" },
          detail: "ALB giữ certificate nên giải mã được, rồi so path với rules (`/api/*` và `/images/*`) và khớp rule thứ hai. Cái giá: mỗi request tốn CPU để giải mã và phân tích HTTP, nên latency cao hơn L4 một chút.",
        },
        {
          note: "ALB chuyển request tới **Image service** theo rule khớp path.",
          msgs: [
            ["lb", "img", "GET /images/cat.png", "ok"],
            ["img", "lb", "200", "ok"],
            ["lb", "client", "200 image", "ok"],
          ],
          good: ["img"],
          lesson: "L7 đọc được URL, header và cookie nên route đúng service theo nội dung, đổi lại tốn CPU hơn L4.",
          detail: "Image service trả `200`, API service không hề thấy request. Đọc được nội dung nên L7 còn route theo header (canary), sticky session theo cookie và chặn bằng WAF.",
        },
      ],
    },
    {
      name: "NLB (Layer 4)",
      steps: [
        {
          note: "Cùng request đó, nhưng lần này đi qua NLB với TCP listener.",
          msgs: [["client", "lb", "TCP SYN :443"]],
          detail: "Thứ NLB nhận đầu tiên là gói **TCP SYN tới port 443**. Phần HTTP nằm sau, trong luồng byte đã mã hoá TLS.",
        },
        {
          note: "NLB chỉ thấy **IP + port**; payload còn mã hoá nên không biết path.",
          set: { lb: "NLB · chỉ thấy IP:443" },
          detail: "NLB đọc header IP/TCP rồi chuyển luồng byte nguyên vẹn (với TCP listener; NLB cũng có TLS listener). Đổi lại, nó xử lý được hàng triệu request mỗi giây, latency rất thấp, có IP tĩnh cho mỗi Availability Zone và có thể giữ IP client tuỳ loại target (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/introduction.html).",
        },
        {
          note: "Hai service chung một target group, NLB chọn target theo hash nên request có thể rơi vào service sai.",
          msgs: [["lb", "api", "TCP stream", "warn"], ["api", "lb", "404", "err"]],
          bad: ["api"],
          lesson: "L4 rất nhanh và hợp với TCP/UDP thô hoặc đứng trước một tầng L7, nhưng không route được theo nội dung request.",
          detail: "Với TCP, NLB chọn target bằng flow hash trên protocol, IP và port nguồn, IP và port đích, TCP sequence number; lần này hash đưa kết nối tới API service, API không có route `/images` nên trả **404**. Thực tế mỗi service có NLB/port riêng, hoặc NLB đứng trước một tầng L7 (Nginx, Envoy, ALB) để route theo path.",
        },
      ],
    },
  ],
});
