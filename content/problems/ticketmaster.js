BK.problem({
  id: "ticketmaster",
  level: 2,
  title: "Ticket Booking (Ticketmaster)",
  hi: "ticketmaster",
  summary: "Đọc cực nhiều, ghi contention gay gắt: không bán trùng ghế, chịu được hàng triệu người vào cùng lúc.",
  topics: ["redis", "pattern-contention", "pattern-scaling-reads", "dist-lock", "search", "cap", "idempotency", "db-isolation-anomalies", "db-locking"],
  fr: ["Xem chi tiết event và seat map", "Tìm kiếm event", "Đặt vé: giữ ghế → thanh toán → xác nhận"],
  nfr: [
    {
      t: "**Strong consistency** khi đặt vé (không bán trùng)",
      why: "Mỗi ghế chỉ bán được một lần, bán trùng là hoàn tiền và mất uy tín. Booking dùng Postgres transaction + conditional update.",
    },
    {
      t: "High availability cho xem/tìm kiếm",
      why: "Đa số traffic là xem/tìm, phần này sập thì không ai vào được luồng mua. Phần đọc chấp nhận dữ liệu cũ vài giây (eventual consistency) để đổi lấy sẵn sàng cao.",
    },
    {
      t: "Chịu được event hot (10M user cùng lúc)",
      why: "Traffic gấp hàng trăm lần trong vài phút, autoscale không kịp. Vì vậy cần Waiting Room: xếp hàng ngay từ cửa vào.",
    },
    {
      t: "Search < 500ms; đọc gấp ~100 lần ghi",
      why: "Tìm chậm là user bỏ đi, và tải đọc lớn không được dồn lên Postgres. Dùng Elasticsearch đồng bộ qua CDC + cache kết quả phổ biến.",
    },
  ],
  capacity: "Đọc rất lớn nhưng dữ liệu nhỏ (event, ghế) — thách thức là contention ghi và traffic đột biến, không phải dung lượng.",
  entities: ["Event", "Venue", "Performer", "Ticket (seat, status)", "Booking"],
  api: [
    "GET /events/{id}",
    "GET /events/search?q&city&date",
    "POST /bookings/reserve { ticketIds }",
    "PUT /bookings/confirm { bookingId, paymentMethodId }",
  ],
  hldWhy: [
    "**Waiting Room** admit theo đợt, vì lúc mở bán có thể 10M user ập vào.",
    "**Search + Elasticsearch** tách riêng để full-text và tải đọc không chạm luồng đặt vé.",
    "**Booking Service** dùng Postgres để không bán trùng, và Redis lock có TTL tự nhả khi user bỏ ngang.",
    "**Stripe** nhận dữ liệu thẻ, nên hệ thống không lưu số thẻ và phạm vi PCI DSS thu hẹp.",
  ],
  hld: {
    id: "hld-ticketmaster",
    title: "HLD — Ticket Booking",
    h: 420,
    scenario: "Event/Search phục vụ đọc; Booking giải contention ghế bằng Redis lock + conditional update trên Postgres.",
    context: "Đọc cực nhiều nhưng ghi contention gay gắt: nhiều người giành cùng ghế, Postgres là source of truth. Để ý ghế A1 (`AVAILABLE` → `SOLD`), key lock trong Redis và số người trong waiting room.",
    nodes: [
      { id: "client", x: 80, y: 200, label: "Client" },
      { id: "wq", x: 80, y: 60, label: "Waiting Room", s: "Redis sorted set" },
      { id: "gw", x: 270, y: 200, label: "API Gateway" },
      { id: "event", x: 470, y: 70, label: "Event Service" },
      { id: "search", x: 470, y: 200, label: "Search Service" },
      { id: "booking", x: 470, y: 330, label: "Booking Service" },
      { id: "pg", x: 690, y: 70, label: "Postgres", s: "A1: AVAILABLE" },
      { id: "es", x: 690, y: 200, label: "Elasticsearch" },
      { id: "redis", x: 690, y: 330, label: "Redis lock", s: "trống" },
      { id: "stripe", x: 270, y: 350, label: "Stripe" },
    ],
    links: [
      ["client", "wq"],
      ["client", "gw"],
      ["gw", "event"],
      ["gw", "search"],
      ["gw", "booking"],
      ["event", "pg"],
      ["search", "es"],
      ["pg", "es"],
      ["booking", "pg"],
      ["booking", "redis"],
      ["booking", "stripe"],
    ],
    variants: [
      {
        name: "Tìm & xem event",
        steps: [
          {
            note: "User tìm “taylor swift” qua **Elasticsearch**, không dùng `LIKE` trên Postgres.",
            msgs: [
              ["client", "gw", "GET /events/search?q=taylor"],
              ["gw", "search", "search"],
              ["search", "es", "full-text query"],
              ["es", "search", "12 events", "ok"],
              ["search", "client", "200", "ok"],
            ],
            detail: "ES có **inverted index**, fuzzy, lọc và ranking; `LIKE '%taylor%'` không dùng được B-tree nên quét cả bảng. Tải search không chạm Postgres nên booking không bị ảnh hưởng.",
          },
          {
            note: "Dữ liệu event đồng bộ Postgres sang Elasticsearch qua **CDC**.",
            msgs: [["pg", "es", "CDC", "warn"]],
            detail: "Debezium đọc WAL đẩy qua Kafka vào ES; dual write thì ghi ES lỗi là lệch vĩnh viễn. ES chỉ **eventually consistent**, event mới vài giây sau mới tìm thấy.",
          },
          {
            note: "Mở trang event: thông tin + seat map từ Postgres (cache/CDN được vì đọc nhiều).",
            msgs: [
              ["client", "gw", "GET /events/123"],
              ["gw", "event", "getEvent"],
              ["event", "pg", "SELECT event, tickets"],
              ["pg", "event", "seat map", "ok"],
              ["event", "client", "200", "ok"],
            ],
            lesson: "Đọc >> ghi: search qua ES, chi tiết event cache được; chỉ booking cần strong consistency.",
            detail: "Thông tin tĩnh cache mạnh qua CDN/Redis, còn **trạng thái ghế** chỉ cache rất ngắn. Seat map hơi cũ vô hại vì bước giữ ghế luôn kiểm lại.",
          },
        ],
      },
      {
        name: "Giữ ghế & thanh toán",
        steps: [
          {
            note: "User chọn ghế A1, bấm giữ chỗ.",
            msgs: [["client", "gw", "POST /reserve A1"], ["gw", "booking", "reserve(A1)"]],
            detail: "Chỉ giữ ghế vài phút để điền thẻ, chưa trừ tiền. Cách ngây thơ là `UPDATE ... RESERVED` rồi cron dọn, nhưng DB chịu mọi lượt tranh và cron dễ sót.",
          },
          {
            note: "Lấy **lock có TTL 10 phút** trên ghế.",
            msgs: [["booking", "redis", "SET ticket:A1 NX EX 600"], ["redis", "booking", "OK", "ok"]],
            set: { redis: "ticket:A1 → user42 (10 phút)" },
            detail: "`NX` atomic nên hai người bấm cùng lúc chỉ một người nhận `OK`; `EX 600` cho ghế **tự nhả** khi user bỏ đi. Giá trị key là `user42` để chỉ đúng người giữ được xác nhận.",
          },
          {
            note: "Chuyển sang trang thanh toán; seat map hiện A1 đang được giữ.",
            msgs: [["booking", "client", "reserved · 10:00", "ok"]],
            detail: "Seat map của người khác ghép trạng thái DB với key lock trong Redis. Postgres vẫn ghi A1 `AVAILABLE`, lock chỉ là giữ chỗ tạm.",
          },
          {
            note: "Thanh toán qua Stripe; Stripe gọi **webhook** báo kết quả.",
            msgs: [
              ["client", "gw", "PUT /confirm"],
              ["gw", "booking", "confirm"],
              ["booking", "stripe", "PaymentIntent $250"],
              ["stripe", "booking", "webhook: succeeded", "ok"],
            ],
            detail: "PaymentIntent kèm idempotency key; kết quả lấy từ **webhook** vì client có thể đóng tab, còn Stripe retry tới 3 ngày ở live mode (https://docs.stripe.com/webhooks). Kiểm lock còn của mình rồi mới tạo PaymentIntent; quá 10 phút lock vẫn có thể mất, bước sau phát hiện và refund.",
          },
          {
            note: "Ghi DB bằng **conditional update** trong transaction, rồi xoá lock.",
            msgs: [
              ["booking", "pg", "UPDATE SOLD WHERE AVAILABLE"],
              ["pg", "booking", "1 row", "ok"],
              ["booking", "redis", "DEL ticket:A1", "ok"],
              ["booking", "client", "Confirmed", "ok"],
            ],
            set: { pg: "A1: SOLD", redis: "trống" },
            good: ["pg"],
            lesson: "Redis TTL lock giữ chỗ ngắn hạn và tự nhả; Postgres vẫn là source of truth.",
            detail: "Ghế không còn `AVAILABLE` thì 0 dòng đổi, Booking refund thay vì bán trùng. Đổi được 1 dòng mới xoá lock, và chỉ xoá khi giá trị vẫn là `user42` (kiểm rồi xoá trong một Lua script). Tính đúng cuối cùng do Postgres đảm bảo.",
          },
        ],
      },
      {
        name: "Tranh ghế đang giữ",
        steps: [
          {
            note: "User khác bấm giữ A1 trong lúc user42 đang thanh toán.",
            set: { redis: "ticket:A1 → user42 (còn 6 phút)" },
            msgs: [["client", "gw", "POST /reserve A1"], ["gw", "booking", "reserve(A1)"]],
            detail: "Thường vì seat map của họ cũ vài giây. Ở event hot, cảnh này xảy ra hàng nghìn lần mỗi giây trên vài ghế đẹp.",
          },
          {
            note: "`SET NX` thất bại vì key đã tồn tại.",
            msgs: [["booking", "redis", "SET ticket:A1 NX"], ["redis", "booking", "nil", "err"]],
            detail: "Redis trả **nil** ngay, không chờ, không khoá. Khác `SELECT ... FOR UPDATE`, không giữ row lock hay connection DB.",
          },
          {
            note: "Trả 409 ngay, không chạm DB.",
            msgs: [["booking", "client", "409 đang được giữ", "err"]],
            lesson: "Redis xử lý contention trong < 1ms; DB không phải khoá dòng lâu.",
            detail: "Nghìn người tranh một ghế thì DB chỉ thấy một lượt ghi khi có người trả tiền xong. Client refresh seat map và gợi ý ghế khác.",
          },
        ],
      },
      {
        name: "Event cực hot",
        steps: [
          {
            note: "10 triệu người vào cùng lúc; client vào **virtual waiting room** thay vì đập thẳng backend.",
            msgs: [["client", "wq", "join queue"], ["wq", "client", "vị trí #52,341", "warn"]],
            set: { wq: "10M người đang chờ" },
            detail: "Không có hàng chờ thì mọi người cùng lỗi rồi retry làm tải tệ hơn. Redis **sorted set** với score là thời điểm vào, `ZRANK` cho vị trí; trang chờ tĩnh nên rất rẻ để scale.",
          },
          {
            note: "Mỗi đợt admit vài nghìn người, vừa năng lực Booking; báo lượt qua **SSE/WebSocket**.",
            msgs: [["wq", "client", "SSE: tới lượt bạn", "ok"]],
            set: { wq: "admit 5k/phút" },
            detail: "**5k người/phút** đặt theo năng lực Booking và số ghế còn; người tới lượt nhận admit token ký số, có hạn dùng. Thứ tự **FIFO**, công bằng hơn ai F5 nhanh thì thắng.",
          },
          {
            note: "Chỉ người đã được admit mới vào luồng giữ ghế.",
            msgs: [["client", "gw", "POST /reserve (admit token)"], ["gw", "booking", "reserve"]],
            lesson: "Waiting room là backpressure ở tầng sản phẩm: bảo vệ hệ thống và công bằng FIFO.",
            detail: "Không có token hợp lệ thì gateway chặn ngay. Số người trong backend luôn nằm trong mức chịu được.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Giữ ghế trong lúc user thanh toán thế nào?",
      bad: "Mở transaction + SELECT FOR UPDATE suốt 10 phút.",
      good: "Cột status RESERVED + expires_at, cron định kỳ nhả ghế hết hạn.",
      great: "Redis lock có TTL 10 phút, xác nhận bằng conditional update trên Postgres.",
      why: {
        bad: "Mỗi người đang trả tiền giữ row lock và một connection suốt 10 phút. Vài trăm người là cạn pool, cả hệ thống đứng.",
        good: "Giải phóng connection ngay sau khi ghi. Nhưng cron chạy theo chu kỳ nên ghế hết hạn vẫn bị khoá thêm, và thêm một thành phần phải vận hành.",
        great: "Key Redis có TTL tự xoá nên ghế nhả đúng lúc, không cần cron và không giữ connection DB trong lúc user điền thẻ. `UPDATE ... WHERE status='AVAILABLE'` là chốt chặn cuối: lock mất thì vẫn chỉ một transaction cập nhật được.",
      },
    },
    {
      q: "10 triệu người vào cùng lúc khi mở bán?",
      bad: "Autoscale và hy vọng.",
      good: "Rate limit ở gateway, cache seat map.",
      great: "Waiting queue (Redis sorted set), admit theo đợt, báo vị trí qua SSE.",
      why: {
        bad: "Instance mới cần vài phút, spike chỉ vài giây. DB và Booking không dễ scale ngang nên sập trước.",
        good: "Bảo vệ backend và giảm đọc DB. Nhưng user bị 429 ngẫu nhiên, F5 liên tục thêm tải, không công bằng theo thứ tự đến.",
        great: "Sorted set theo thời điểm vào nên admit đúng thứ tự, đúng số backend chịu được. SSE đẩy vị trí nên client không poll; seat map cũng cập nhật realtime qua kênh này.",
      },
    },
    {
      q: "Search nhanh và chịu tải?",
      bad: "LIKE '%taylor%' trên Postgres.",
      good: "Full-text index của Postgres.",
      great: "Elasticsearch đồng bộ qua CDC, cache kết quả phổ biến.",
      why: {
        bad: "Wildcard đầu làm B-tree vô dụng, mỗi query quét toàn bảng. Lúc mở bán Postgres nghẽn, kéo theo booking dùng chung DB.",
        good: "GIN index tìm theo từ mà không quét bảng. Nhưng search vẫn chung Postgres với booking, nên lúc mở bán tải tìm kiếm vẫn đè lên luồng đặt vé; fuzzy và ranking cũng kém linh hoạt hơn Elasticsearch.",
        great: "ES là cluster riêng nên search không chạm Postgres; CDC đồng bộ gần realtime mà không dual-write. Cache (Redis hoặc CDN) cắt tiếp phần lớn query lặp.",
      },
    },
  ],
  sims: ["seat", "redlock", "isolation", "idem-retry"],
  tiers: [
    {
      title: "Một ghế chỉ bán một lần",
      angle: "Thiết kế tối thiểu: vòng đời ghế đúng, chưa lo tải.",
      points: [
        {
          t: "Ghế có ba trạng thái `AVAILABLE`, `RESERVED`, `SOLD`; đặt vé tách thành giữ ghế rồi xác nhận.",
          why: "Giữ chỗ cho khách thời gian điền thẻ mà chưa trừ tiền. Hết hạn giữ thì ghế quay về `AVAILABLE`.",
        },
        {
          t: "Chốt bán bằng `UPDATE ... WHERE status` đúng trạng thái và chỉ tin khi đổi được đúng một dòng.",
          why: "Điều kiện nằm trong câu lệnh nên kiểm tra và ghi là một bước nguyên tử. Hai người cùng bấm thì một người nhận 0 dòng.",
        },
        "Kết quả thanh toán lấy từ webhook của Stripe, không tin lời client báo đã trả tiền.",
      ],
    },
    {
      title: "Mở bán: tải tăng hàng trăm lần",
      angle: "Từ đúng sang nhanh: đọc, giữ ghế và lượng người vào đều tăng đột biến.",
      points: [
        {
          t: "Seat map cache ngắn ở CDN hoặc Redis; trạng thái ghế chính xác chỉ kiểm lúc giữ.",
          why: "Bản cũ vài giây vô hại vì bước giữ ghế luôn kiểm lại. Đổi lại giảm gần hết đọc lên Postgres.",
        },
        "Chế độ \"chọn giúp tôi ghế\" phân ghế phía server, để khách khỏi cùng tranh vài ghế đẹp.",
        "Admit token từ waiting room chỉ cho một lượt vào, và hạn mức admit chỉnh theo số ghế còn.",
        {
          t: "Vé đứng (general admission) dùng bộ đếm còn lại thay vì một dòng cho mỗi vé.",
          why: "Một bộ đếm trừ nguyên tử bằng `UPDATE ... SET remaining = remaining - n WHERE remaining >= n`. Tránh hàng chục nghìn dòng giống nhau.",
        },
      ],
    },
    {
      title: "Lock mất và thanh toán lệch",
      angle: "Từ nhanh sang bền: lock, thanh toán và ghi DB có thể lệch nhau.",
      points: [
        {
          t: "Redis lock chỉ là tối ưu: failover có thể làm mất lock vừa cấp.",
          why: "Redis nhân bản bất đồng bộ nên lock vừa ghi vào master có thể chưa tới replica được đưa lên thay (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/). Khi đó hai người cùng giữ một ghế cho tới bước chốt bán.",
        },
        "Khách trả tiền nhưng ghế đã mất thì tự động hoàn tiền và báo lý do, không để treo.",
        {
          t: "Webhook xử lý idempotent theo event id; lệnh gọi Stripe kèm idempotency key.",
          why: "Với API v1, Stripe lưu kết quả theo key và trả lại phản hồi cũ khi retry; key có thể bị xoá sau tối thiểu 24 giờ (https://docs.stripe.com/api/idempotent_requests). Webhook trùng cũng không được ghi hai lần.",
        },
        "Job quét đơn `PENDING` quá hạn để đối soát với Stripe, vì webhook có thể đến muộn hoặc mất.",
      ],
    },
    {
      title: "Bot, scalper và vận hành",
      angle: "Từ bền sang an toàn: người dùng xấu tranh vé và cần theo dõi từng đợt bán.",
      points: [
        "Giới hạn số vé mỗi tài khoản và mỗi thẻ; admit token gắn với đúng một user.",
        {
          t: "Phát hiện bot ở waiting room bằng thử thách và tín hiệu thiết bị, trước khi vào luồng giữ ghế.",
          why: "Chặn ở cửa vào rẻ hơn chặn trong Booking. Bot chiếm ghế rồi để hết hạn làm người thật thấy hết vé.",
        },
        "Số liệu cho đợt bán: độ dài hàng chờ, tốc độ admit, tỉ lệ giữ ghế hết hạn, tỉ lệ hoàn tiền.",
        "Dữ liệu thẻ không chạm hệ thống mình: client gửi thẳng cho Stripe, backend chỉ giữ mã token.",
      ],
    },
    {
      title: "Nhiều khu vực và chi phí",
      angle: "Từ an toàn sang tiến hoá: nhiều thị trường, nhiều loại vé, chi phí cho đợt cao điểm.",
      points: [
        {
          t: "Shard Booking theo `event_id`, vì mỗi lượt đặt chỉ chạm một event.",
          why: "Event hot nằm shard riêng nên không kéo chậm event khác. Giao dịch không bao giờ cắt ngang hai shard.",
        },
        "Giá động và gói combo thêm bảng giá theo thời điểm; giá khách thấy được khoá lúc giữ ghế.",
        "Waiting room là trang tĩnh trên CDN: chi phí tăng theo băng thông, không theo số instance Booking.",
        "Event đã diễn ra chuyển sang kho lạnh, Elasticsearch chỉ giữ event sắp tới.",
      ],
    },
  ],
});
