BK.sim({
  id: "retry-storm",
  title: "Retry storm và circuit breaker",
  topics: ["resilience", "metastable-failures"],
  scenario: "Payment bắt đầu lỗi trong chuỗi Client, Gateway, Order service; ai retry bao nhiêu lần quyết định Payment chịu bao nhiêu tải.",
  context: "Payment quá tải và mỗi tầng tự retry mà **không biết** tầng trên cũng retry. Theo dõi con số dưới Payment: số lời gọi cho **một** thao tác của user; variant 2 thêm circuit breaker ở Order service.",
  nodes: [
    { id: "client", x: 90, y: 80, label: "Client" },
    { id: "gw", x: 280, y: 80, label: "Gateway" },
    { id: "order", x: 490, y: 210, label: "Order service" },
    { id: "pay", x: 715, y: 210, w: 124, label: "Payment", s: "đã nhận: 0" },
  ],
  h: 290,
  variants: [
    {
      name: "Retry ở mọi tầng",
      steps: [
        {
          note: "User bấm \"Đặt hàng\" một lần, Payment lỗi.",
          msgs: [["client", "gw", "POST /orders"], ["gw", "order", "POST"], ["order", "pay", "charge"], ["pay", "order", "503", "err"]],
          set: { pay: "đã nhận: 1" },
          bad: ["pay"],
          detail: "Payment quá tải (CPU 100%, queue dài) nên trả `503`. Lúc này mới có **1** lời gọi.",
        },
        {
          note: "Order service thử tổng cộng 3 lần: lần đầu và 2 lần retry.",
          msgs: [["order", "pay", "charge (thử 2)", "warn"], ["order", "pay", "charge (thử 3)", "warn"], ["pay", "order", "503", "err"]],
          set: { order: "3 lần thử", pay: "đã nhận: 3" },
          detail: "Order thử tối đa 3 lần cho mọi lỗi 5xx, nên Payment nhận **3** lời gọi và cả ba đều lỗi.",
        },
        {
          note: "Gateway cũng thử 3 lần, và mỗi lần Order lại thử 3 lần.",
          msgs: [["gw", "order", "POST (thử 2, 3)", "warn"], ["order", "pay", "charge × 6", "warn"], ["pay", "order", "503", "err"]],
          set: { gw: "3 lần thử", pay: "đã nhận: 9" },
          detail: "Gateway không biết Order đã retry: 3 × 3 = **9** lời gọi tới Payment.",
        },
        {
          note: "Client (SDK hoặc chính user bấm lại) cũng thử tổng cộng 3 lần.",
          msgs: [["client", "gw", "POST (thử 2, 3)", "warn"], ["gw", "order", "POST × 6", "warn"], ["order", "pay", "charge × 18", "err"]],
          set: { client: "3 lần thử", pay: "đã nhận: 27 ❌" },
          bad: ["pay", "order", "gw"],
          lesson: "Retry nhân theo tầng: 3 tầng mỗi tầng thử 3 lần thành 3³ = 27 lời gọi, còn 5 tầng thì thành 3⁵ = 243.",
          detail: "Một lần bấm thành **27** lời gọi đúng lúc Payment quá tải, nên nó không thể hồi phục. Thread của Order và Gateway bị giữ chờ, kéo chậm cả API khác dùng chung, và lỗi lan dây chuyền (cascading failure). Amazon Builders' Library tính với chuỗi 5 tầng: mỗi tầng tự retry thì database nhận tải gấp 243 lần (https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).",
        },
      ],
    },
    {
      name: "Một tầng retry + circuit breaker",
      steps: [
        {
          note: "Chỉ Order service retry (tối đa 2 lần thử, có backoff và jitter), Gateway và Client thì không.",
          msgs: [["client", "gw", "POST /orders"], ["gw", "order", "POST"], ["order", "pay", "charge"], ["pay", "order", "503", "err"], ["order", "pay", "charge (thử 2, sau 120ms)", "warn"], ["pay", "order", "503", "err"]],
          set: { order: "breaker: closed · lỗi 2", pay: "đã nhận: 2" },
          detail: "Order là tầng retry vì `charge` có idempotency key nên gửi lại an toàn; jitter (cộng thêm một khoảng chờ ngẫu nhiên) giữ các instance không retry cùng nhịp. Breaker đang **closed** (cho lời gọi đi qua) và đếm lỗi trong cửa sổ thời gian gần nhất.",
        },
        {
          note: "Lỗi của nhiều user cộng lại vượt ngưỡng nên breaker **open**, Order trả lỗi ngay.",
          msgs: [["gw", "order", "POST (user khác)"], ["order", "gw", "503 + Retry-After (không gọi Payment)", "warn"]],
          set: { order: "breaker: OPEN", pay: "đã nhận: 2 (đang hồi phục)" },
          detail: "Lời gọi `charge` tiếp theo bị từ chối **ngay** (fail fast): không giữ thread chờ timeout, không thêm tải lên Payment. Ở đây Order trả `503` kèm `Retry-After`; một fallback khác là lưu đơn \"chờ thanh toán\", trả `202` rồi xử lý sau qua queue.",
        },
        {
          note: "Hết thời gian chờ, breaker sang **half-open** và cho một request thử đi qua.",
          msgs: [["order", "pay", "charge (thử nghiệm)"], ["pay", "order", "200", "ok"]],
          set: { order: "breaker: half-open · ok 1" },
          detail: "Ở half-open chỉ một số ít request được qua; một request lỗi là breaker quay lại open và tính lại thời gian chờ. Ở đây Payment đã hồi phục và trả `200`.",
        },
        {
          note: "Đủ số lần thành công thì breaker **closed**, lưu lượng trở lại bình thường.",
          msgs: [["gw", "order", "POST"], ["order", "pay", "charge"], ["pay", "order", "200", "ok"], ["order", "gw", "201", "ok"]],
          set: { order: "breaker: closed", pay: "hoạt động lại" },
          good: ["pay"],
          lesson: "Retry ở một tầng giữ hệ số nhân nhỏ; breaker ngừng gọi phụ thuộc đang chết để nó có thời gian hồi phục.",
          detail: "Breaker đóng và reset bộ đếm. Suốt sự cố Payment chỉ nhận vài lời gọi, và thread của Order không bị giữ nên API khác vẫn chạy.",
        },
      ],
    },
  ],
});
