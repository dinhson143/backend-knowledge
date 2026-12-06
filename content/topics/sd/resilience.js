BK.topic({
  id: "resilience",
  track: "sd",
  section: "sd-core",
  title: "Timeout, Retry & Circuit Breaker",
  goal: "Đặt timeout, retry có jitter, circuit breaker để lỗi không lan dây chuyền",
  needs: ["queue"],
  tldr: {
    t: "Mọi lời gọi mạng cần **timeout**. Retry lỗi tạm thời, có backoff + jitter, ở **một tầng**. Phụ thuộc chết thì circuit breaker ngắt; quá tải thì load shedding.",
    why: "Lỗi lan dây chuyền nhờ vòng phản hồi: phụ thuộc chậm, pool cạn, client retry, tải tăng thêm. Mỗi cơ chế cắt một mắt xích (https://sre.google/sre-book/addressing-cascading-failures/).",
  },
  story: {
    problem: "Thanh toán chậm từ 50ms lên 5s, service đặt hàng không timeout nên 200 thread treo, mọi tầng retry dồn thêm tải.",
    idea: "Giới hạn thời gian chờ, số lần thử, tài nguyên cho mỗi phụ thuộc, và lượng việc nhận vào.",
    tradeoff: "Ngưỡng sai thì tự gây lỗi: timeout ngắn cắt request sắp xong, breaker nhạy tự gây downtime.",
  },
  diagrams: [
    {
      src: "content/svg/resilience-circuit-breaker.svg",
      caption: "Closed vượt ngưỡng lỗi thì sang Open, hết timer sang Half-open thử vài request.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/circuit-breaker",
    },
  ],
  table: {
    head: ["Cơ chế", "Chặn được gì", "Cài thế nào"],
    rows: [
      {
        cells: ["Timeout / deadline", "Thread bị phụ thuộc treo giữ mãi", "Theo percentile latency; truyền deadline xuống"],
        why: "Chấp nhận tỉ lệ timeout nhầm (0.1%) rồi lấy p99.9 latency phụ thuộc (https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter). Truyền **cùng** deadline tuyệt đối xuống mọi RPC.",
      },
      {
        cells: ["Retry + backoff + jitter", "Lỗi thoáng qua", "Chỉ lỗi tạm thời, giới hạn số lần"],
        why: "Retry dùng thêm thời gian server cho riêng caller, nên tai hại khi server quá tải. 4xx không retry, trừ `429` sau thời gian chờ server gợi ý.",
      },
      {
        cells: ["Circuit breaker", "Đập mãi vào phụ thuộc đang chết", "Closed → open → half-open theo ngưỡng"],
        why: "Open trả lỗi ngay, không tốn thread chờ, cho phụ thuộc thời gian hồi phục.",
      },
      {
        cells: ["Bulkhead", "Một phụ thuộc chậm ăn hết pool chung", "Pool riêng cho từng phụ thuộc"],
        why: "A hỏng chỉ cạn pool của A (https://learn.microsoft.com/en-us/azure/architecture/patterns/bulkhead). Cái giá: tài nguyên dùng kém hiệu quả hơn.",
      },
      {
        cells: ["Load shedding", "Quá tải làm mọi request quá timeout", "Từ chối sớm, ưu tiên request quan trọng"],
        why: "Vượt timeout client thì việc server làm đều phí, goodput về 0 (https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload).",
      },
      {
        cells: ["Fallback / degrade", "Trắng trang khi tính năng phụ hỏng", "Cache cũ, giá trị mặc định, ẩn"],
        why: "Gợi ý từ cache cũ tốt hơn lỗi cả trang. Không dùng cho số dư, tồn kho. Xem Graceful Degradation & Fallback.",
      },
    ],
  },
  points: [
    {
      t: "**Retry storm tăng lũy thừa** — chỉ retry ở một tầng, vì số lần thử nhân qua các tầng.",
      why: "5 tầng, mỗi tầng thử tối đa 3 lần thì DB nhận tới 3⁵ = 243 lần gọi (Google SRE: 3 tầng × 4 lần thử = 64). Mỗi tầng không biết tầng trên cũng retry, nên số lần nhân chứ không cộng.",
    },
    {
      t: "**Retry budget** — giới hạn tỉ lệ retry của cả process, không chỉ từng request.",
      why: "AWS SDK dùng token bucket từ 2016; Google SRE ví dụ 60 retry mỗi phút. 3 lần mỗi request vẫn gấp 3 tải khi mọi request cùng lỗi. Budget cho retry tự tắt khi lỗi lan rộng. Budget nằm trong từng process; quota của API ngoài dùng chung cho cả fleet thì xem Outbound Throttling cho API Ngoài.",
    },
    {
      t: "**Exponential backoff + jitter** — chờ `base × 2^n` có trần, cộng phần ngẫu nhiên.",
      why: "Google SRE: \"Always use randomized exponential backoff\". Không jitter thì mọi client retry cùng nhịp, tạo đợt sóng. Chạm trần thì lại cùng nhịp, nên giới hạn số lần thử quan trọng hơn.",
    },
    {
      t: "**Chỉ retry khi an toàn** — lỗi tạm thời và thao tác idempotent hoặc có idempotency key.",
      why: "Lỗi tạm thời gồm 5xx, timeout, `429`/`503` kèm `Retry-After`. Timeout không cho biết lần đầu đã chạy chưa, nên retry `POST` không key có thể chạy hai lần.",
    },
    {
      t: "**Circuit breaker** — Closed đếm lỗi; quá ngưỡng thì Open và trả lỗi ngay.",
      why: "Hết giờ thì Half-open thử vài request: đủ thành công về Closed, còn lỗi thì về Open. Phụ thuộc vừa hồi phục chỉ chịu được ít tải; mở toang ngay thì nó sập lần nữa.",
    },
    {
      t: "**Load shedding** — từ chối queue dài và request quá tuổi, vẫn ưu tiên health check.",
      why: "Hết deadline hoặc client đã bỏ thì dừng và huỷ lời gọi con. Request chờ 10 giây thường đã bị bấm lại. Bỏ health check thì LB rút instance ra và dồn tải sang chỗ khác.",
    },
    "Rate limiter khác resilience: rate limiter bảo vệ khỏi **client**; timeout, retry budget, breaker, bulkhead bảo vệ khỏi chính **phụ thuộc**.",
  ],
  tips: [
    {
      t: "Hỏi \"service X chậm thì sao?\" thì đi theo thứ tự: **timeout**, retry, breaker và fallback, bulkhead, load shedding.",
      why: "Không có timeout thì breaker không bao giờ thấy lỗi, vì request treo không trả về.",
    },
    "Nêu con số: timeout theo p99.9 của phụ thuộc, tối đa 2–3 lần thử, chỉ retry ở một tầng.",
  ],
  cards: [
    [
      "Client, gateway, service đều thử tối đa 3 lần: DB nhận bao nhiêu lần gọi?",
      "3 × 3 × 3 = 27. Chỉ retry ở một tầng và dùng retry budget.",
    ],
    [
      "Bulkhead giải gì mà circuit breaker không giải?",
      "Breaker cần thời gian thấy đủ lỗi; trong lúc đó phụ thuộc chậm vẫn ăn hết pool chung. Bulkhead tách pool.",
    ],
    [
      "Vì sao quá tải nên từ chối thay vì xếp hàng?",
      "Xếp hàng làm latency vượt timeout client, server tốn công cho request đã bị vứt, goodput về 0.",
    ],
  ],
  related: ["token-bucket", "stampede", "queue", "lb"],
});
