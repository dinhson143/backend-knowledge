BK.problem({
  id: "webhook-platform",
  level: 2,
  title: "Nền tảng gửi webhook cho khách hàng",
  summary: "Khách đăng ký endpoint, hệ thống ký và gửi event ra ngoài, retry nhiều ngày, cho replay, và một endpoint chết không làm trễ khách khác.",
  topics: ["webhook-delivery", "sec-webhook-signing", "outbox-cdc", "queue", "idempotency", "resilience", "sec-ssrf-egress"],
  fr: [
    "Khách đăng ký endpoint HTTPS, chọn loại event muốn nhận và nhận một signing secret riêng",
    "Mỗi event nghiệp vụ được giao tới mọi endpoint đã đăng ký loại event đó",
    "Retry tự động khi endpoint lỗi; endpoint lỗi kéo dài bị vô hiệu hoá và khách được báo",
    "Khách xem log từng lần thử và gửi lại (replay) một event hoặc cả một khoảng thời gian",
    "Khách xoay secret mà không làm rớt event nào",
  ],
  nfr: [
    {
      t: "Không mất event đã commit: giao **at-least-once**, id event cố định qua mọi lần gửi.",
      why: "Timeout không cho bên gửi biết bên nhận đã xử lý chưa, nên chỉ có thể gửi lại. Bên nhận dedup theo id event; Standard Webhooks dùng header `webhook-id` làm idempotency key (https://github.com/standard-webhooks/standard-webhooks/blob/main/spec/standard-webhooks.md).",
    },
    {
      t: "Một endpoint chậm hoặc chết không làm trễ event của khách khác.",
      why: "Endpoint nằm ngoài tầm kiểm soát và có thể treo tới hết timeout. Nếu chúng chia chung một hàng đợi FIFO và một pool worker, vài khách lỗi chiếm hết worker và mọi khách cùng trễ.",
    },
    {
      t: "Endpoint khoẻ nhận event trong vài giây sau khi event xảy ra.",
      why: "Khách dùng webhook để phản ứng gần thời gian thực, ví dụ ghi nhận thanh toán. Độ trễ đo từ lúc commit event tới lúc nhận `2xx`, không tính các lần retry.",
    },
    {
      t: "Không bị giả mạo và không thành công cụ **SSRF**.",
      why: "Bên nhận cần chứng minh event đến từ bạn và không bị sửa. URL do khách nhập khiến server của bạn gọi tới địa chỉ tuỳ ý, kể cả dịch vụ nội bộ.",
    },
  ],
  capacity: "Giả định 50 triệu event/ngày, mỗi event khớp trung bình 2 endpoint: 100 triệu delivery/ngày ≈ 1.160/s, peak ×5 ≈ 5.800/s. Endpoint khoẻ trả lời trung bình 300 ms nên theo Little's law cần ~5.800 × 0,3 ≈ 1.740 kết nối đồng thời. Nếu một khách chiếm 10% lưu lượng (580/s) bị treo với timeout 15 s thì riêng khách đó giữ 580 × 15 ≈ 8.700 kết nối, gấp 5 lần cả hệ thống lúc bình thường: đây là lý do phải giới hạn concurrency theo endpoint. Payload trung bình 2 KB: 100 triệu delivery ≈ 200 GB/ngày gửi ra; giữ log lần thử 30 ngày cần cỡ vài TB.",
  entities: [
    "Endpoint (url, eventTypes, status, secrets)",
    "Event (id, type, payload, createdAt)",
    "Delivery (eventId, endpointId, status, attempt, nextAttemptAt)",
    "Attempt (deliveryId, statusCode, latency, body cắt ngắn)",
  ],
  api: [
    "POST /endpoints { url, eventTypes } → 201 { endpointId, secret }",
    "POST /endpoints/{id}/rotate-secret { expireOldInHours } → 200 { secret }",
    "GET /endpoints/{id}/attempts?status=failed → danh sách lần thử",
    "POST /endpoints/{id}/replay { eventIds | since, until } → 202 { replayId }",
    "Gửi ra: POST <url> với header `webhook-id`, `webhook-timestamp`, `webhook-signature`",
  ],
  hldWhy: [
    "**Events DB** ghi event cùng outbox trong transaction nghiệp vụ, nên event đã commit thì không mất.",
    "**Fan-out** khớp event với subscription và tạo một delivery cho mỗi endpoint, để mỗi endpoint có lịch retry riêng.",
    "**Delivery store** giữ lịch theo endpoint (`next_attempt_at`, số in-flight), là chỗ cách ly endpoint chậm khỏi phần còn lại.",
    "**Sender pool** ký lại mỗi lần gửi và ghi kết quả từng lần thử cho khách tự gỡ lỗi.",
    "**Egress proxy** chặn mọi đích nội bộ sau khi phân giải DNS, nên URL của khách không chạm được hạ tầng của bạn.",
  ],
  hld: {
    id: "hld-webhook-platform",
    title: "HLD — Nền tảng gửi webhook",
    h: 440,
    scenario: "Event đi DB → outbox → fan-out → delivery theo endpoint → sender ký và POST qua egress proxy.",
    context: "Mỗi endpoint có lịch và giới hạn in-flight riêng trong Delivery store. Để ý Endpoint B chết mà Endpoint A vẫn nhận event bình thường.",
    nodes: [
      { id: "src", x: 70, y: 60, label: "Service nội bộ" },
      { id: "db", x: 300, y: 60, label: "Events DB", s: "event · outbox", w: 140 },
      { id: "fan", x: 540, y: 60, label: "Fan-out", s: "khớp subscription", w: 150 },
      { id: "portal", x: 70, y: 200, label: "Khách (portal)" },
      { id: "sched", x: 300, y: 200, label: "Delivery store", s: "lịch theo endpoint", w: 160 },
      { id: "worker", x: 300, y: 340, label: "Sender pool", w: 140 },
      { id: "proxy", x: 540, y: 340, label: "Egress proxy", w: 140 },
      { id: "epA", x: 720, y: 250, label: "Endpoint A" },
      { id: "epB", x: 720, y: 380, label: "Endpoint B" },
    ],
    links: [
      ["src", "db"],
      ["db", "fan"],
      ["fan", "sched"],
      ["portal", "sched"],
      ["sched", "worker"],
      ["worker", "proxy"],
      ["proxy", "epA"],
      ["proxy", "epB"],
    ],
    variants: [
      {
        name: "Giao một event",
        steps: [
          {
            note: "Service ghi **event + outbox cùng một transaction**.",
            msgs: [["src", "db", "INSERT order.paid + outbox", "ok"]],
            set: { db: "evt_1 · outbox" },
            detail: "Event có id cố định từ lúc này và giữ nguyên qua mọi lần gửi. Process chết sau commit thì outbox vẫn còn để đọc tiếp.",
          },
          {
            note: "Fan-out tạo **một delivery cho mỗi endpoint** đăng ký `order.paid`.",
            msgs: [
              ["db", "fan", "outbox evt_1"],
              ["fan", "sched", "delivery A, delivery B", "ok"],
            ],
            set: { sched: "A: 1 chờ · B: 1 chờ" },
            detail: "Tách delivery theo endpoint thì A thành công và B thất bại là hai trạng thái độc lập. Payload nhỏ, Standard Webhooks khuyên dưới 20 KB.",
          },
          {
            note: "Scheduler giao việc tới hạn, **mỗi endpoint tối đa N request in-flight**.",
            msgs: [["sched", "worker", "delivery A (in-flight 1/N)"]],
            detail: "Giới hạn in-flight theo endpoint là bulkhead: endpoint chậm chỉ chiếm tối đa N worker. Worker lấy việc theo lease để crash giữa chừng thì việc được trả lại.",
          },
          {
            note: "Worker **ký lại với timestamp mới** rồi POST qua egress proxy.",
            msgs: [
              ["worker", "proxy", "POST ký HMAC"],
              ["proxy", "epA", "POST evt_1"],
              ["epA", "proxy", "200", "ok"],
              ["proxy", "worker", "200", "ok"],
            ],
            detail: "Chữ ký phủ `id.timestamp.body` nên bên nhận chặn được replay cũ mà vẫn dedup theo id. Proxy chỉ kết nối tới IP công khai đã kiểm sau khi resolve DNS.",
          },
          {
            note: "Ghi lần thử và chốt **DELIVERED** cho delivery A.",
            msgs: [["worker", "sched", "attempt 200 · 180 ms", "ok"]],
            set: { sched: "A: DELIVERED · B: 1 chờ" },
            lesson: "Mỗi delivery có vòng đời riêng; `2xx` là tín hiệu duy nhất để dừng gửi.",
            detail: "Log lưu mã trạng thái, độ trễ và thân phản hồi cắt ngắn. Khách cần log này để biết vì sao endpoint của họ từ chối.",
          },
        ],
      },
      {
        name: "Endpoint chết, khách khác không trễ",
        steps: [
          {
            note: "Endpoint B **treo tới hết timeout**.",
            msgs: [
              ["sched", "worker", "delivery B"],
              ["worker", "proxy", "POST"],
              ["proxy", "epB", "POST evt_1"],
              ["proxy", "worker", "timeout 15 s", "err"],
            ],
            set: { epB: "down" },
            bad: ["epB"],
            detail: "Standard Webhooks gợi ý timeout 15–30 giây. Timeout không cho biết B đã xử lý chưa, nên lần gửi sau có thể trùng.",
          },
          {
            note: "Scheduler lên lịch retry theo **exponential backoff có jitter**.",
            msgs: [["worker", "sched", "attempt 1 lỗi · thử lại sau ~1 phút ± jitter", "warn"]],
            set: { sched: "B: retry #2 lúc T+1m" },
            detail: "Delivery nằm chờ trong store với `next_attempt_at`, không giữ worker nào. Jitter rải các lần thử để hàng nghìn delivery của B không dội lại cùng giây.",
          },
          {
            note: "B lỗi liên tục nên **circuit của B mở**; A vẫn được giao bình thường.",
            msgs: [
              ["sched", "worker", "delivery A mới (B đang tạm dừng)", "ok"],
              ["worker", "proxy", "POST"],
              ["proxy", "epA", "POST evt_2"],
              ["epA", "proxy", "200", "ok"],
            ],
            set: { sched: "A: chạy · B: circuit mở" },
            lesson: "Endpoint chết chỉ làm đầy hàng chờ của chính nó, không chiếm worker của khách khác.",
            detail: "Circuit mở thì chỉ gửi một request dò mỗi khoảng thời gian thay vì cả loạt. Event mới của B vẫn được ghi vào store nên không mất.",
          },
          {
            note: "Hết lịch retry nhiều ngày: delivery **FAILED**, endpoint bị vô hiệu hoá, khách được báo.",
            msgs: [["sched", "portal", "email: Endpoint B bị vô hiệu hoá", "warn"]],
            set: { sched: "B: DISABLED · 1 FAILED" },
            detail: "Stripe thử tới 3 ngày ở live mode; lịch ví dụ của Standard Webhooks kéo dài khoảng 75 giờ. Endpoint trả `410 Gone` thì vô hiệu hoá ngay, không chờ hết lịch.",
          },
          {
            note: "Khách sửa endpoint rồi **replay** từ thời điểm lỗi; event giữ **id cũ**.",
            msgs: [
              ["portal", "sched", "replay since T, bật lại B"],
              ["sched", "worker", "delivery B (tốc độ tăng dần)"],
              ["worker", "proxy", "POST"],
              ["proxy", "epB", "POST evt_1 (id cũ)"],
              ["epB", "proxy", "200", "ok"],
            ],
            set: { epB: "khoẻ", sched: "B: replay 1.200 event" },
            lesson: "Replay tạo delivery mới cho event cũ, giữ id để bên nhận bỏ qua event đã xử lý.",
            detail: "Xả backlog với tốc độ tăng dần để endpoint vừa hồi phục không sập lại. Bên nhận có thể nhận cả event đã xử lý trước đó, nên dedup theo id là bắt buộc.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Một endpoint chậm có làm trễ mọi khách khác không?",
      bad: "Một hàng đợi FIFO chung và một pool worker chung.",
      good: "Chia partition theo endpoint, retry trong cùng partition.",
      great: "Lịch theo endpoint trong store, giới hạn in-flight mỗi endpoint, scheduler chia lượt công bằng.",
      why: {
        bad: "Worker đứng chờ endpoint treo tới hết timeout. Với số liệu giả định, một khách 10% lưu lượng treo 15 s giữ ~8.700 kết nối, nhiều hơn cả pool nên mọi khách cùng trễ.",
        good: "Endpoint khác partition không bị chặn, nhưng các endpoint chung partition vẫn kẹt sau message đang retry. Kafka chỉ đảm bảo consumer đọc một partition đúng thứ tự đã ghi (https://kafka.apache.org/44/getting-started/introduction/), nên retry tại chỗ chặn mọi message phía sau.",
        great: "Delivery chờ trong store với `next_attempt_at`, không giữ worker nào. Worker lấy việc tới hạn bằng `FOR UPDATE SKIP LOCKED`, Postgres nói cách này tránh tranh khoá giữa nhiều consumer của bảng kiểu queue (https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE). Giới hạn N in-flight mỗi endpoint chặn trên số worker một khách chiếm được, còn chia lượt giữ cho khách nhỏ không phải xếp sau backlog của khách lớn.",
      },
    },
    {
      q: "Endpoint chết 2 ngày thì retry thế nào?",
      bad: "Retry ngay vài lần rồi bỏ.",
      good: "Exponential backoff với số lần tối đa.",
      great: "Backoff có jitter trải nhiều ngày, xử lý theo mã lỗi, circuit theo endpoint, hết lịch thì disable và báo khách.",
      why: {
        bad: "Retry dồn dập làm endpoint đang quá tải chết hẳn và tốn worker bên gửi. Endpoint chết 2 ngày thì hết lượt sau vài phút, event coi như mất.",
        good: "Giãn cách đúng hướng nhưng không jitter thì mọi delivery lỗi cùng lúc lại retry cùng lúc. Số lần tối đa tính theo lần thay vì theo thời gian thì không phủ được sự cố kéo dài vài ngày.",
        great: "Lịch trải khoảng 3 ngày phủ được sự cố 2 ngày; Stripe cũng retry tới 3 ngày ở live mode rồi cho gửi lại thủ công (https://docs.stripe.com/webhooks). Jitter cộng độ ngẫu nhiên vào backoff để các delivery lỗi cùng lúc không retry cùng lúc (https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter). Mã lỗi quyết định cách phản ứng: `410` thì disable ngay, `429` tôn trọng `Retry-After` (https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3), `3xx` coi là lỗi.",
      },
    },
    {
      q: "Khách cần thứ tự và không muốn xử lý trùng?",
      bad: "Hứa exactly-once và đúng thứ tự cho mọi event.",
      good: "At-least-once, id cố định, ghi rõ không đảm bảo thứ tự.",
      great: "Không hứa thứ tự toàn cục; payload mang version của object hoặc chỉ là thin event để khách gọi API lấy trạng thái mới nhất.",
      why: {
        bad: "Retry và replay làm event đến trễ hơn event sau nó, và timeout làm bên gửi phải gửi lại. Giữ thứ tự tuyệt đối nghĩa là một event lỗi chặn mọi event sau của endpoint đó.",
        good: "Đúng với thực tế: Stripe nói rõ có thể giao trùng và không đảm bảo thứ tự, khuyên dedup theo event id (https://docs.stripe.com/webhooks). Nhưng khách vẫn không biết event nào mới hơn, vì `created` chỉ tính theo giây nên hai event có thể cùng mốc.",
        great: "Version tăng dần cho phép bên nhận bỏ cập nhật cũ hơn bản đang có. Thin event chỉ báo có thay đổi, khách đọc bản mới nhất qua API nên thứ tự không còn quan trọng. Standard Webhooks coi thin payload dễ tiến hoá hơn: đổi thin thành full được, ngược lại thì không.",
      },
    },
    {
      q: "Làm sao bên nhận tin event, và URL của khách không đánh vào mạng nội bộ?",
      bad: "Gửi không ký, worker gọi thẳng URL khách nhập.",
      good: "HMAC với secret riêng mỗi endpoint, kiểm URL lúc đăng ký.",
      great: "Ký `id.timestamp.body` mỗi lần gửi, hỗ trợ nhiều secret khi xoay, gửi qua egress proxy kiểm IP sau DNS.",
      why: {
        bad: "Ai biết URL cũng gửi được event giả như \"đã thanh toán\". Worker trong mạng nội bộ gọi URL tuỳ ý là SSRF: khách khai `http://169.254.169.254/` là đọc được metadata cloud.",
        good: "Chữ ký chặn giả mạo, nhưng kiểm URL lúc đăng ký thì DNS có thể đổi sang IP nội bộ sau đó (DNS rebinding). Thiếu timestamp trong phần ký thì request cũ bị bắt được có thể gửi lại.",
        great: "Timestamp nằm trong phần ký nên bên nhận từ chối được request cũ, còn id giúp dedup; Standard Webhooks ký đúng chuỗi `msg_id.timestamp.payload`. Khi xoay, Stripe gửi một chữ ký cho mỗi secret còn hiệu lực trong tối đa 7 ngày, nên khách đổi code mà không rớt event (https://docs.stripe.com/webhooks). Proxy kiểm IP sau khi resolve rồi chỉ kết nối tới IP đã kiểm, đúng khuyến nghị của OWASP, nên DNS rebinding không lọt (https://cheatsheetseries.owasp.org/cheatsheets/Server_Side_Request_Forgery_Prevention_Cheat_Sheet.html).",
      },
    },
  ],
  sims: ["outbox", "queue", "retry-storm", "idem-retry"],
  tiers: [
    {
      title: "Giao một event tới một endpoint",
      angle: "Thiết kế tối thiểu chạy đúng cho vài khách, chưa lo tải hay lỗi kéo dài.",
      points: [
        {
          t: "Khách đăng ký URL HTTPS và loại event, nhận một signing secret riêng.",
          why: "Secret riêng từng endpoint nên lộ một secret không ảnh hưởng khách khác. Chỉ nhận HTTPS để payload và chữ ký không đi dạng rõ trên mạng.",
        },
        {
          t: "Ghi event cùng outbox trong transaction nghiệp vụ; worker đọc outbox rồi POST.",
          why: "Gửi thẳng trong request nghiệp vụ thì process chết sau commit là mất event, hoặc gửi rồi transaction rollback là event ma. Xem Outbox & CDC.",
        },
        {
          t: "Ký HMAC trên `id.timestamp.body`, coi `2xx` là thành công duy nhất.",
          why: "Bên nhận kiểm chữ ký và timestamp để chặn giả mạo và replay. Xem Webhook: ký và kiểm ở phía nhận.",
        },
      ],
    },
    {
      title: "Khách chậm không kéo khách khác",
      angle: "Tải lên hàng nghìn delivery mỗi giây và vài endpoint luôn chậm, nên câu hỏi thành cô lập chứ không còn là gửi được.",
      points: [
        {
          t: "Một delivery cho mỗi cặp event và endpoint, lịch nằm trong store theo `next_attempt_at`.",
          why: "Delivery chờ không chiếm worker. Worker lấy việc tới hạn bằng `SKIP LOCKED` hoặc tương đương, nên thêm worker là tăng thông lượng.",
        },
        {
          t: "Giới hạn số request in-flight mỗi endpoint và chia lượt công bằng giữa các endpoint.",
          why: "Đây là bulkhead áp cho hàng đợi gửi: endpoint treo chỉ giữ tối đa N worker. Chia lượt để khách có hàng triệu event không lấn khách nhỏ.",
        },
        {
          t: "Timeout ngắn cỡ 15 giây và yêu cầu bên nhận trả `2xx` trước khi xử lý.",
          why: "Timeout dài nhân số kết nối bị giữ theo Little's law. GitHub yêu cầu trả lời trong 10 giây (https://docs.github.com/en/webhooks/using-webhooks/best-practices-for-using-webhooks).",
        },
      ],
    },
    {
      title: "Endpoint chết nhiều ngày",
      angle: "Giờ hỏi điều gì xảy ra khi endpoint, worker hay chính hàng đợi hỏng kéo dài.",
      points: [
        {
          t: "Exponential backoff có jitter, lịch trải khoảng 3 ngày, xử lý theo mã lỗi.",
          why: "`410` thì disable ngay; `429`, `502`, `504` thì giảm tốc và tôn trọng `Retry-After`; `3xx` coi là lỗi. Xem Webhook Delivery.",
        },
        {
          t: "Circuit breaker theo endpoint: lỗi liên tục thì chỉ gửi request dò.",
          why: "Không đốt worker vào endpoint đang chết, và endpoint vừa hồi phục không bị dội cả backlog cùng lúc. Xem Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "Worker lấy việc theo lease; crash giữa chừng thì delivery tự quay lại hàng.",
          why: "Lease hết hạn mà chưa có kết quả thì coi như chưa gửi. Bên nhận có thể nhận hai lần, nên id event cố định là điều kiện để dedup.",
        },
        "Hết lịch retry thì delivery FAILED, endpoint bị vô hiệu hoá và khách được báo qua email.",
      ],
    },
    {
      title: "Không bị lợi dụng, khách tự gỡ lỗi",
      angle: "Từ \"gửi đúng\" sang \"không bị lợi dụng và khách tự xử lý được sự cố\".",
      points: [
        {
          t: "Gửi qua egress proxy chặn dải IP nội bộ, kiểm IP sau DNS và không theo redirect.",
          why: "Worker đặt ở subnet không tới được dịch vụ nội bộ, proxy là lớp thứ hai. Kiểm sau resolve chặn DNS rebinding. Xem SSRF: egress proxy và metadata.",
        },
        {
          t: "Xoay secret có thời gian chồng lấn: gửi một chữ ký cho mỗi secret còn hiệu lực.",
          why: "Bên nhận đổi code từ từ mà không rớt event nào. Stripe cho giữ secret cũ tối đa 7 ngày.",
        },
        {
          t: "Portal cho xem từng lần thử và replay theo event hoặc theo khoảng thời gian.",
          why: "Phần lớn lỗi nằm ở phía khách (sai secret, sai route, lỗi TLS). Log lần thử kèm mã và thân phản hồi giúp khách tự sửa mà không cần mở ticket.",
        },
        {
          t: "Metric theo endpoint: tỉ lệ thành công, tuổi delivery cũ nhất đang chờ, số endpoint bị disable.",
          why: "Tuổi delivery cũ nhất cho biết khách nào đang tụt lại, sớm hơn tỉ lệ lỗi. Dashboard tổng giữ ít nhãn; chi tiết theo endpoint để ở log và portal.",
        },
      ],
    },
    {
      title: "Đổi payload và cắt chi phí an toàn",
      angle: "Hệ thống đã chạy lâu: schema event phải đổi mà không gãy khách, và chi phí lưu trữ, gửi tăng theo số khách.",
      points: [
        {
          t: "Payload có version cố định theo endpoint; thêm loại thin event cho tích hợp mới.",
          why: "Stripe dựng event theo API version của tài khoản lúc event xảy ra và không sửa event đã tạo. Thin event chỉ mang id nên đổi schema object không ảnh hưởng webhook.",
        },
        {
          t: "Log lần thử giữ chi tiết vài tuần rồi chuyển sang kho rẻ hoặc chỉ giữ tóm tắt.",
          why: "Payload và log tăng tuyến tính theo lưu lượng, trong khi khách chủ yếu replay vài ngày gần nhất. Stripe giới hạn resend thủ công trong 30 ngày qua CLI.",
        },
        {
          t: "Chỉ gửi loại event khách đăng ký, gợi ý khách bỏ đăng ký \"tất cả event\".",
          why: "Stripe khuyên chỉ nghe loại event cần, vì nghe thừa tạo tải không cần thiết cho bên nhận. Ở phía gửi, mỗi event thừa là một delivery tốn worker và log.",
        },
        {
          t: "Cho khách cần thứ tự chọn ordering key, mỗi key chỉ một delivery in-flight.",
          why: "Thứ tự theo key giữ được ngữ nghĩa cho object đó, nhưng một event lỗi chặn các event sau cùng key. Chỉ bật theo yêu cầu vì nó giảm thông lượng của endpoint.",
        },
      ],
    },
  ],
});
