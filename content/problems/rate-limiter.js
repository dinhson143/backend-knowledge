BK.problem({
  id: "rate-limiter",
  level: 1,
  title: "Distributed Rate Limiter",
  hi: "distributed-rate-limiter",
  summary: "Giới hạn request cho hàng triệu client qua nhiều gateway, thêm latency < 10ms.",
  topics: ["redis", "api-design", "lb-gateway-cdn", "rate-limiting", "resilience"],
  fr: [
    "Giới hạn theo user / IP / API key với rule cấu hình được",
    "Trả 429 kèm header Retry-After, X-RateLimit-Remaining",
  ],
  nfr: [
    {
      t: "Thêm latency < 10ms",
      why: "Limiter nằm trên đường đi của mọi request, latency cộng thẳng vào mọi API. Vì vậy mỗi request chỉ tốn một round-trip Redis (Lua script), còn rule được cache local.",
    },
    {
      t: "1M request/s",
      why: "1M req/s vượt khả năng một Redis node (ước lượng ~100k–200k ops/s tuỳ lệnh). Vì vậy cần Redis Cluster shard theo `clientId`.",
    },
    {
      t: "Availability: limiter lỗi không được làm sập API",
      why: "Limiter là lớp bảo vệ, để nó làm sập API là biến bảo vệ thành sự cố. Fail-open khi Redis lỗi, kèm giám sát và giới hạn local dự phòng.",
    },
    {
      t: "Chính xác “đủ dùng” (sai lệch nhỏ chấp nhận được)",
      why: "Lọt vài request thừa hiếm khi gây hại, còn đếm chính xác tuyệt đối cần đồng bộ toàn cục rất đắt. Vì vậy dùng được token bucket hoặc sliding window counter, và cho gateway kiểm tra sơ bộ trong RAM trước khi gọi Redis.",
    },
  ],
  capacity: "1M req/s, mỗi lần kiểm tra 1 round-trip Redis → cần Redis cluster shard theo clientId.",
  entities: ["Rule", "Client identity", "Bucket / counter"],
  api: ["isAllowed(clientId, ruleId) → { allowed, remaining, resetAt }"],
  hldWhy: [
    "Limiter là middleware trong **API Gateway**, chặn trước backend mà không thêm hop.",
    "Bucket ở **Redis Cluster** vì đếm local thì N gateway cho client N lần quota.",
    "Kho in-memory vì mỗi lần đọc-ghi dưới vài ms, vừa ngân sách 10ms ở 1M req/s.",
    "Rule ít đổi nên cache trong gateway.",
  ],
  hld: {
    id: "hld-rate-limiter",
    title: "HLD — Distributed Rate Limiter",
    h: 330,
    scenario: "Limiter chạy trong API Gateway; bucket dùng chung ở Redis, cập nhật bằng Lua script atomic.",
    context: "Nhiều gateway instance dùng chung bucket ở Redis, Lua script làm đọc-tính-ghi atomic; rule free là 10 req/phút. Để ý `bucket:u42 = còn/tối đa` token dưới Redis.",
    nodes: [
      { id: "client", x: 80, y: 160, label: "Client" },
      { id: "gw", x: 300, y: 160, label: "API Gateway", w: 150, s: "rate limiter middleware" },
      { id: "redis", x: 540, y: 60, label: "Redis Cluster", s: "bucket:u42 = 5/10" },
      { id: "rules", x: 540, y: 270, label: "Rules config", s: "free: 10 req/phút" },
      { id: "svc", x: 720, y: 160, label: "Backend" },
    ],
    links: [["client", "gw"], ["gw", "redis"], ["gw", "rules"], ["gw", "svc"]],
    variants: [
      {
        name: "Request hợp lệ",
        steps: [
          {
            note: "Gateway xác định **identity** (user id từ JWT hoặc IP) và rule áp dụng (cache local).",
            msgs: [["client", "gw", "GET /api/orders"]],
            set: { gw: "user42 · rule free" },
            detail: "Lấy `user42` từ JWT (chưa đăng nhập thì dùng IP), tier `free` = 10 req/phút. Rule cache trong RAM gateway nên không tốn network call.",
          },
          {
            note: "Chạy **Lua script** trên Redis: refill theo thời gian rồi lấy 1 token, atomic giữa các gateway.",
            msgs: [["gw", "redis", "EVAL token_bucket u42"], ["redis", "gw", "allowed · còn 4", "ok"]],
            set: { redis: "bucket:u42 = 4/10" },
            detail: "Script refill 1 token mỗi 6s (tối đa 10), còn token thì trừ 1: bucket về **4/10**. Nếu gateway tự `GET` rồi `SET` thì hai gateway cùng đọc 5, cùng ghi 4 (**race condition**). Trên Cluster mọi key của bucket phải cùng slot (hash tag `{u42}`).",
          },
          {
            note: "Cho qua backend; trả header để client tự điều tiết.",
            msgs: [
              ["gw", "svc", "forward"],
              ["svc", "gw", "200", "ok"],
              ["gw", "client", "200 · Remaining: 4", "ok"],
            ],
            detail: "Header `X-RateLimit-Remaining: 4` giúp client giãn nhịp trước khi bị chặn. Toàn bộ rate limit chỉ tốn một round-trip Redis, thường dưới 1ms.",
          },
        ],
      },
      {
        name: "Bị chặn",
        steps: [
          {
            note: "Client spam, bucket cạn.",
            set: { redis: "bucket:u42 = 0/10" },
            msgs: [
              ["client", "gw", "GET ×20/s"],
              ["gw", "redis", "EVAL token_bucket"],
              ["redis", "gw", "denied", "err"],
            ],
            detail: "20 request/giây với hạn 10/phút làm bucket về **0/10**, chưa đủ 6s nên không refill. Token bucket cho burst tới 10, còn tốc độ trung bình khoá ở mức refill.",
          },
          {
            note: "Trả **429** ngay tại gateway, backend không nhận request nào.",
            msgs: [["gw", "client", "429 · Retry-After: 6", "err"]],
            good: ["svc"],
            lesson: "Chặn ở edge để bảo vệ backend; Retry-After giúp client back off đúng cách.",
            detail: "`Retry-After: 6` đúng bằng thời gian refill 1 token. Backend **không nhận request nào** nên client lỗi hay kẻ tấn công không chiếm được tài nguyên của người khác.",
          },
        ],
      },
      {
        name: "Redis sập",
        steps: [
          {
            note: "Redis không phản hồi trong 5ms.",
            msgs: [["client", "gw", "GET /api"], ["gw", "redis", "EVAL", "err"], ["redis", "gw", "timeout", "err"]],
            bad: ["redis"],
            detail: "Timeout phải ngắn vì limiter nằm trên đường của **mọi** request. Giờ gateway phải chọn cho qua hay chặn khi không biết bucket còn bao nhiêu.",
          },
          {
            note: "**Fail-open**: cho request qua thay vì làm sập toàn bộ API.",
            msgs: [["gw", "svc", "forward (fail-open)", "warn"], ["svc", "client", "200", "ok"]],
            lesson: "Fail-open ưu tiên availability, fail-closed cho API nhạy cảm (login, OTP).",
            detail: "Mất giới hạn vài giây trong lúc failover vẫn đỡ hơn sập cả API. Nhiều hệ có limiter local thô làm dự phòng, và replica Redis được đưa lên nhanh nên khoảng không giới hạn ngắn. Login, gửi OTP thì **fail-closed** vì brute-force lọt qua nguy hiểm hơn.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Chọn thuật toán nào?",
      bad: "Fixed window: burst gấp đôi ở ranh giới cửa sổ.",
      good: "Sliding window log (chính xác nhưng tốn RAM) hoặc sliding window counter.",
      great: "Token bucket: burst có kiểm soát, chỉ hai số mỗi client.",
      why: {
        bad: "Counter reset cứng ở ranh giới, nên đủ quota ở giây cuối cửa sổ này và giây đầu cửa sổ sau. Client gửi được gấp đôi giới hạn trong 2 giây.",
        good: "Log tính đúng mọi khoảng nên hết burst ở ranh giới. Nhưng quota 1.000 req/phút là 1.000 timestamp mỗi client; sliding counter chỉ giữ hai bộ đếm nên tiết kiệm hơn nhưng chỉ xấp xỉ. Xem Rate Limiting.",
        great: "Chỉ lưu `tokens` và `lastRefill`, RAM O(1) mỗi client, refill tính lười khi có request. Dung lượng bucket giới hạn burst, tốc độ refill giữ trung bình đúng quota. Leaky bucket thay thế khi cần đầu ra đều.",
      },
    },
    {
      q: "Nhiều gateway cùng cập nhật một bucket?",
      bad: "GET rồi SET từ gateway (race condition).",
      good: "INCR + EXPIRE cho fixed window.",
      great: "Lua script trong Redis: đọc–tính–ghi atomic trong một round-trip.",
      why: {
        bad: "Hai gateway cùng GET thấy còn 1 token, cùng trừ rồi cùng SET. Cả hai request đều lọt (lost update).",
        good: "`INCR` atomic nên fixed window không mất cập nhật. Nhưng không dùng được cho token bucket, và crash giữa `INCR` với `EXPIRE` thì key không bao giờ hết hạn.",
        great: "Redis chặn mọi lệnh khác trong lúc script chạy, nên đọc, refill, trừ, ghi là một thao tác atomic và chỉ tốn một round-trip, vừa ngân sách 10ms. Thời điểm refill lấy từ lệnh `TIME` của Redis, vì đồng hồ các gateway lệch nhau sẽ làm bucket nạp sai (https://redis.io/docs/latest/commands/time/).",
      },
    },
    {
      q: "Scale 1M req/s và khi Redis lỗi?",
      bad: "Mọi gateway dùng chung một Redis node.",
      good: "Redis Cluster shard theo `clientId`.",
      great: "Cluster có replica, fail-open có giám sát khi Redis lỗi.",
      why: {
        bad: "1M req/s vượt năng lực một node (ước lượng ~100k–200k ops/s), node chết thì limiter chết theo.",
        good: "Tải chia đều, mọi request của một client vào cùng shard nên đếm đúng. Nhưng chưa trả lời khi một shard chết.",
        great: "Replica tự promote nên shard hồi phục trong vài giây; fail-open kèm alert để biết đang mất bảo vệ. Rule cache trong gateway, và bucket cục bộ trong RAM chặn client vượt quá rõ ràng ngay tại gateway, bớt round-trip tới Redis.",
      },
    },
  ],
  sims: ["token-bucket"],
  tiers: [
    {
      title: "Một gateway, một rule",
      angle: "Thiết kế tối thiểu: xác định client, đếm, và từ chối khi vượt.",
      points: [
        "Identity lấy theo thứ tự: API key, user id từ JWT, rồi mới tới IP.",
        {
          t: "Mỗi client có một token bucket trong RAM của gateway, theo rule của gói dịch vụ.",
          why: "Một gateway thì chưa cần chia sẻ trạng thái, nên chưa cần Redis hay round trip mạng nào.",
        },
        {
          t: "Vượt giới hạn trả 429 kèm `Retry-After` và header số còn lại.",
          why: "RFC 6585 định nghĩa 429 Too Many Requests và cho phép kèm `Retry-After` (https://www.rfc-editor.org/rfc/rfc6585#section-4). Header còn lại giúp client tự giãn nhịp trước khi bị chặn.",
        },
      ],
    },
    {
      title: "1M req/s qua nhiều gateway",
      angle: "Từ đúng sang nhanh: quota phải dùng chung mà không thêm một round trip cho mỗi request.",
      points: [
        {
          t: "Xếp hai tầng: bucket cục bộ hấp thụ burst, bucket chung ở Redis giữ quota thật.",
          why: "Envoy cũng khuyên dùng local rate limit cùng global rate limit để giảm tải cho dịch vụ global (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting). Tầng cục bộ chặn rõ ràng vượt mức trước khi chạm Redis.",
        },
        {
          t: "Gateway xin một lô token từ Redis rồi cấp dần trong RAM.",
          why: "Mỗi lô thay cho hàng trăm round trip. Đổi lại quota có sai lệch tối đa bằng tổng lô còn dở trên các gateway.",
        },
        {
          t: "Gọi Lua bằng `EVALSHA` thay vì gửi cả script mỗi lần.",
          why: "Script cache của Redis mất khi restart hoặc failover, nên khi nhận lỗi `NOSCRIPT` phải nạp lại bằng `SCRIPT LOAD` rồi thử lại (https://redis.io/docs/latest/develop/programmability/eval-intro/).",
        },
        "Client cực lớn dồn vào một shard thì cho riêng nó một kênh hoặc tách key thành nhiều bucket nhỏ.",
      ],
    },
    {
      title: "Redis lỗi hoặc mất dữ liệu",
      angle: "Từ nhanh sang bền: kho dùng chung có thể chậm, chết, hoặc quên trạng thái gần nhất.",
      points: [
        {
          t: "Failover Redis có thể làm bucket vừa trừ bị mất, nên chấp nhận bucket đầy lại.",
          why: "Redis replicate bất đồng bộ nên ghi vừa được xác nhận vẫn có thể mất khi failover (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/). Với rate limit, hậu quả chỉ là lọt thêm vài request.",
        },
        "Timeout 5ms, kèm circuit breaker để khi Redis chết gateway ngừng thử từng request.",
        {
          t: "Khi Redis chết, mỗi gateway dùng limiter cục bộ với hạn mức bằng quota chia cho số gateway.",
          why: "Giữ được một mức bảo vệ thô thay vì hoàn toàn không giới hạn. Route nhạy cảm như login và OTP vẫn fail-closed.",
        },
      ],
    },
    {
      title: "Giả IP, tràn key, rule sai",
      angle: "Từ bền sang an toàn: kẻ tấn công né giới hạn, còn người vận hành sửa rule sai.",
      points: [
        {
          t: "Chỉ đọc IP client từ `X-Forwarded-For` qua các proxy đã biết, không tin giá trị ngoài cùng bên trái.",
          why: "MDN nói dùng header này cho rate limiting thì chỉ được dùng địa chỉ do proxy tin cậy thêm vào. Nếu không, kẻ tấn công đổi header mỗi request để né giới hạn (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/X-Forwarded-For).",
        },
        {
          t: "Mọi key bucket có TTL bằng thời gian refill đầy.",
          why: "Kẻ tấn công tạo triệu identity khác nhau sẽ làm đầy RAM Redis nếu key sống mãi. Bucket đã đầy thì xoá cũng không mất gì.",
        },
        {
          t: "Rule mới chạy chế độ bóng (chỉ ghi log, không chặn) trước khi bật thật.",
          why: "Rule sai chặn nhầm khách hợp lệ là sự cố. Đếm số request sẽ bị chặn trên lưu lượng thật cho biết rule có hợp lý trước khi bật.",
        },
        "Với IPv6, đếm theo tiền tố mạng thay vì từng địa chỉ để một người không có hàng tỷ địa chỉ.",
        "Giám sát số allowed và denied theo từng rule, cùng tỉ lệ request đi vào đường fail-open.",
      ],
    },
    {
      title: "Nhiều tầng quota, nhiều vùng",
      angle: "Từ an toàn sang tiến hoá: sản phẩm cần quota phức tạp hơn và hạ tầng trải ra nhiều vùng.",
      points: [
        "Thêm tầng quota theo giây cho burst và theo ngày cho gói; một request phải qua cả hai.",
        {
          t: "Rule nằm trong kho cấu hình, gateway nạp lại nóng, không cần deploy.",
          why: "Đổi hạn mức của một khách là việc hằng ngày. Cache rule trong RAM gateway nên việc nạp lại không thêm gì vào đường nóng.",
        },
        {
          t: "Nhiều vùng: mỗi vùng giữ Redis riêng với phần quota chia sẵn, đồng bộ chậm giữa vùng.",
          why: "Đồng bộ toàn cục từng request cộng độ trễ liên vùng vào mọi API. Chấp nhận sai lệch quota nhỏ giữa các vùng đúng với yêu cầu chính xác đủ dùng.",
        },
        {
          t: "Cân nhắc dịch vụ có sẵn (Envoy global rate limit) trước khi tự viết lớp dùng chung.",
          why: "Envoy có tích hợp gRPC với dịch vụ rate limit, và bản tham chiếu viết bằng Go dùng Redis làm kho (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting).",
        },
      ],
    },
  ],
});
