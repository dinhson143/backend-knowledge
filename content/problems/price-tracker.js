BK.problem({
  id: "price-tracker",
  level: 2,
  hi: "camelcamelcamel",
  title: "Theo dõi giá sản phẩm kiểu CamelCamelCamel",
  summary: "Theo dõi giá hàng trăm triệu sản phẩm trên sàn bên ngoài, lưu lịch sử giá và báo người dùng khi giá xuống dưới ngưỡng, trong giới hạn crawl mà sàn cho phép.",
  topics: ["rate-limiting", "job-scheduling", "time-series-db", "notification-system", "queue", "idempotency", "edge-bot-scraping"],
  fr: [
    "Người dùng xem biểu đồ lịch sử giá của một sản phẩm",
    "Người dùng đặt ngưỡng giá cho sản phẩm và nhận thông báo khi giá xuống dưới ngưỡng",
    "Hệ thống tự thu giá định kỳ từ trang sản phẩm của sàn",
    "Người dùng thêm sản phẩm mới bằng URL; sản phẩm chưa có thì được đưa vào lịch crawl",
  ],
  nfr: [
    {
      t: "Tôn trọng giới hạn crawl của sàn: robots.txt, 429 và tốc độ tối đa theo host",
      why: "Vượt giới hạn thì sàn chặn IP hoặc tài khoản và cả hệ thống mất dữ liệu. Ngân sách crawl là tài nguyên khan hiếm nhất, nên mọi thiết kế khác xoay quanh việc chia ngân sách này.",
    },
    {
      t: "Sản phẩm có người theo dõi được cập nhật giá trong khoảng 1 giờ",
      why: "Người dùng chỉ quan tâm độ tươi của sản phẩm họ theo dõi. Sản phẩm không ai theo dõi có thể cũ vài ngày mà không ai thấy.",
    },
    {
      t: "Biểu đồ lịch sử giá trả về dưới 500 ms",
      why: "Đây là đường đọc nhiều nhất. Biểu đồ nhiều năm không được quét hàng triệu điểm mỗi lần mở trang.",
    },
    {
      t: "Mỗi lần giá xuống dưới ngưỡng chỉ báo đúng một lần",
      why: "Giá dao động quanh ngưỡng hoặc worker retry sẽ gửi trùng. Thông báo trùng làm người dùng tắt thông báo, mất tác dụng chính của sản phẩm.",
    },
    {
      t: "Ưu tiên availability; lịch sử giá chấp nhận eventual consistency",
      why: "Giá vốn đã trễ so với sàn từ lúc crawl. Trễ thêm vài giây trong pipeline không đổi trải nghiệm, còn trang không mở được thì có.",
    },
  ],
  capacity: "Giả định 200 triệu sản phẩm, 10 triệu có người theo dõi (crawl mỗi 1 giờ), 190 triệu còn lại crawl mỗi 3 ngày. Fetch: 10.000.000 / 3.600 ≈ 2.800/s cộng 190.000.000 / 259.200 ≈ 730/s, tổng ≈ 3.500 fetch/s. Giả định 5% lần fetch thấy giá đổi: ≈ 175 thay đổi/s ≈ 15 triệu điểm/ngày; mỗi điểm 20 byte (product_id 8, thời điểm 8, giá 4) ≈ 300 MB/ngày ≈ 110 GB/năm. Lưu mọi lần fetch thì gấp 20 lần: 302 triệu dòng ≈ 6 GB/ngày. Giả định 20 triệu người dùng, trung bình 5 ngưỡng: 100 triệu subscription.",
  entities: ["Product (id, url, host, next_crawl_at, priority)", "PricePoint (product_id, ts, price)", "DailyRollup (product_id, day, min, max, close)", "Subscription (user_id, product_id, threshold, state)", "Notification (subscription_id, price_event_id)"],
  api: [
    "GET /products/{id}/history?range=1y → { points } (đã gom theo ngày khi range dài)",
    "POST /products { url } → 201 { productId }",
    "POST /subscriptions { productId, threshold } → 201 { subscriptionId }",
    "DELETE /subscriptions/{id} → 204",
  ],
  hldWhy: [
    "**Crawl Scheduler** chọn sản phẩm đến hạn theo độ ưu tiên, để ngân sách crawl dành cho sản phẩm có người theo dõi.",
    "**Fetcher pool** giữ token bucket theo từng host và đọc robots.txt, nên tốc độ gửi tới sàn không bao giờ vượt giới hạn đã đặt.",
    "**Parser + Validator** chỉ phát sự kiện khi giá đổi và hợp lệ, nên Price History DB chỉ lưu điểm thay đổi.",
    "**Alert Matcher** tiêu thụ `price-changed` theo partition product_id và tra subscription bằng index (product_id, threshold).",
    "**Notifier** gửi theo khoá (subscription_id, price_event_id), nên retry không tạo thông báo trùng.",
  ],
  hld: {
    id: "hld-price-tracker",
    title: "HLD — Theo dõi giá",
    h: 420,
    scenario: "Scheduler chọn sản phẩm đến hạn, fetcher lấy trang trong giới hạn của sàn, giá đổi đi qua Kafka tới Alert Matcher rồi Notifier.",
    context: "Ngân sách crawl hữu hạn nên Scheduler quyết định sản phẩm nào được crawl trước. Để ý Price History DB chỉ nhận điểm khi giá thật sự đổi.",
    nodes: [
      { id: "user", x: 70, y: 70, label: "Người dùng" },
      { id: "api", x: 250, y: 70, label: "Price API" },
      { id: "subs", x: 450, y: 70, label: "Subscriptions DB", w: 150 },
      { id: "notif", x: 650, y: 70, label: "Notifier", w: 140 },
      { id: "sched", x: 70, y: 220, label: "Crawl Scheduler", s: "next_crawl_at" },
      { id: "fetch", x: 250, y: 220, label: "Fetcher pool", s: "bucket/host" },
      { id: "parse", x: 450, y: 220, label: "Parser + Validator", w: 150 },
      { id: "pdb", x: 650, y: 220, label: "Price History DB", s: "giá 1.000", w: 140 },
      { id: "site", x: 250, y: 360, label: "Sàn nguồn" },
      { id: "bus", x: 450, y: 360, label: "Kafka", s: "price-changed", w: 150 },
      { id: "match", x: 650, y: 360, label: "Alert Matcher", w: 140 },
    ],
    links: [
      ["user", "api"],
      ["api", "subs"],
      ["api", "pdb"],
      ["sched", "fetch"],
      ["fetch", "site"],
      ["fetch", "parse"],
      ["parse", "pdb"],
      ["parse", "bus"],
      ["bus", "match"],
      ["match", "subs"],
      ["match", "notif"],
      ["notif", "user"],
    ],
    variants: [
      {
        name: "Giá giảm tới thông báo",
        steps: [
          {
            note: "Scheduler lấy sản phẩm **đến hạn và ưu tiên cao** rồi giao cho fetcher.",
            msgs: [
              ["sched", "fetch", "P42 (180 người theo dõi)"],
            ],
            set: { sched: "P42 đang crawl" },
            detail: "Độ ưu tiên tính từ số người theo dõi, tần suất đổi giá trước đây và thời gian từ lần crawl cuối. Sản phẩm không ai theo dõi chỉ dùng phần ngân sách còn dư.",
          },
          {
            note: "Fetcher **xin token của host** trước khi gửi request tới sàn.",
            msgs: [
              ["fetch", "site", "GET /dp/P42 (đủ token)"],
              ["site", "fetch", "200 HTML", "ok"],
            ],
            detail: "Mỗi host có một token bucket dùng chung cho mọi worker, nên thêm worker không làm tăng tốc độ gửi tới sàn. Hết token thì request chờ, không bị bỏ.",
          },
          {
            note: "Parser so với giá cuối: **giá đổi** thì ghi một điểm và phát sự kiện.",
            msgs: [
              ["fetch", "parse", "HTML P42"],
              ["parse", "pdb", "INSERT (P42, t, 850)", "ok"],
              ["parse", "bus", "price-changed P42 1.000→850", "ok"],
            ],
            set: { pdb: "giá 850", sched: "P42 hẹn +1 giờ" },
            detail: "Giá không đổi thì chỉ cập nhật thời điểm kiểm tra cuối, không thêm điểm. Đây là lý do lịch sử nhỏ hơn 20 lần so với lưu mọi lần fetch.",
          },
          {
            note: "Matcher tra **subscription có ngưỡng ≥ 850** của P42 bằng index.",
            msgs: [
              ["bus", "match", "price-changed P42"],
              ["match", "subs", "P42, threshold ≥ 850, armed"],
              ["subs", "match", "3 subscription", "ok"],
            ],
            detail: "Index (product_id, threshold) biến việc khớp thành một range scan nhỏ. Chỉ subscription đang armed được chọn, nên người đã được báo không bị báo lại.",
          },
          {
            note: "Notifier gửi rồi đặt subscription sang **fired**.",
            msgs: [
              ["match", "notif", "3 alert (sub, event P42-t)"],
              ["notif", "user", "P42 còn 850", "ok"],
              ["notif", "subs", "state=fired", "ok"],
            ],
            lesson: "Ghi khi giá đổi, khớp ngưỡng bằng index, và báo đúng một lần nhờ trạng thái armed/fired.",
            detail: "Subscription chỉ trở lại armed khi giá lên trên ngưỡng. Khoá (subscription_id, price_event_id) chặn gửi trùng khi worker retry cùng sự kiện.",
          },
        ],
      },
      {
        name: "Sàn trả 429, giá ảo",
        steps: [
          {
            note: "Sàn trả **429 kèm Retry-After**: fetcher dừng cả host, không chỉ request đó.",
            msgs: [
              ["fetch", "site", "GET /dp/P77"],
              ["site", "fetch", "429 Retry-After: 120", "err"],
            ],
            set: { fetch: "host tạm dừng 120 s" },
            bad: ["site"],
            detail: "429 là tín hiệu của cả host, nên retry riêng request chỉ làm sàn chặn mạnh hơn. Fetcher giảm tốc độ của bucket và tăng dần lại sau khi hết hạn.",
          },
          {
            note: "Scheduler **dời lịch** sản phẩm của host đó, ưu tiên giữ nguyên.",
            msgs: [
              ["fetch", "sched", "requeue P77 sau 120 s", "warn"],
            ],
            set: { sched: "P77 hẹn +120 s" },
            detail: "Sản phẩm bị dời giữ độ ưu tiên nên được crawl trước khi host mở lại. Độ tươi giảm tạm thời, nhưng không mất sản phẩm nào khỏi lịch.",
          },
          {
            note: "Trang trả về **giá 1** do lỗi bố cục: Validator giữ lại, không phát sự kiện.",
            msgs: [
              ["fetch", "parse", "HTML P42"],
              ["parse", "pdb", "giá 1? giảm 99,9%", "err"],
            ],
            bad: ["parse"],
            detail: "Giá giảm quá mạnh so với lịch sử là dấu hiệu parser đọc nhầm phần tử. Phát sự kiện ngay sẽ gửi hàng nghìn thông báo sai.",
          },
          {
            note: "Validator **fetch lại để xác minh** rồi mới chấp nhận hoặc bỏ.",
            msgs: [
              ["parse", "sched", "xác minh P42 ngay", "warn"],
              ["sched", "fetch", "P42 (xác minh)"],
              ["fetch", "parse", "HTML P42: giá 850", "ok"],
            ],
            good: ["parse"],
            lesson: "Sàn là bên ngoài: tôn trọng tín hiệu chặn của sàn và nghi ngờ mọi dữ liệu nó trả về.",
            detail: "Lần fetch thứ hai cho kết quả khác thì điểm cũ bị bỏ và lỗi parser được đếm vào metric. Tỉ lệ lỗi tăng đột ngột theo host là dấu hiệu sàn vừa đổi bố cục.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Crawl 200 triệu sản phẩm trong giới hạn của sàn?",
      bad: "Cron quét toàn bộ sản phẩm theo vòng cố định.",
      good: "Queue cùng worker pool có rate limit theo host.",
      great: "Lịch theo độ ưu tiên với `next_crawl_at`, token bucket theo host, tuân thủ robots.txt và 429.",
      why: {
        bad: "Một vòng 200 triệu sản phẩm ở 3.500 fetch/s mất khoảng 16 giờ. Sản phẩm có người theo dõi phải chờ chung với sản phẩm không ai xem, nên NFR 1 giờ không đạt.",
        good: "Rate limit giữ đúng tốc độ, nhưng queue FIFO không phân biệt sản phẩm quan trọng. Khi sàn bắt giảm tốc, mọi sản phẩm cùng trễ như nhau.",
        great: "Scheduler lấy sản phẩm có `next_crawl_at` nhỏ nhất trong từng mức ưu tiên; ưu tiên tăng theo số người theo dõi và tần suất đổi giá. robots.txt cache tối đa 24 giờ, và lỗi 5xx khi tải nó nghĩa là coi như cấm toàn bộ (https://www.rfc-editor.org/rfc/rfc9309.html). Gặp 429 thì chờ theo `Retry-After` (https://www.rfc-editor.org/rfc/rfc9110.html#name-retry-after).",
      },
    },
    {
      q: "Lưu lịch sử giá và vẽ biểu đồ nhiều năm dưới 500 ms?",
      bad: "Mỗi lần fetch thêm một dòng vào một bảng chung.",
      good: "Chỉ lưu điểm khi giá đổi, partition theo thời gian.",
      great: "Lưu điểm thay đổi, rollup theo ngày cho range dài, cache biểu đồ theo sản phẩm.",
      why: {
        bad: "302 triệu dòng mỗi ngày, phần lớn lặp lại giá cũ. Bảng phình nhanh, index không còn nằm trong RAM, và biểu đồ một năm phải đọc hàng chục nghìn dòng.",
        good: "Ít hơn 20 lần dữ liệu, và partition theo thời gian cho phép xoá hoặc chuyển dữ liệu cũ theo khối (https://www.postgresql.org/docs/current/ddl-partitioning.html). Biểu đồ nhiều năm vẫn đọc toàn bộ điểm thô.",
        great: "Range trên 3 tháng đọc bảng rollup (min, max, close mỗi ngày), mỗi năm chỉ 365 dòng. Dữ liệu ghi theo thời gian tăng dần nên BRIN index nhỏ mà vẫn lọc tốt (https://www.postgresql.org/docs/current/brin.html). Kết quả biểu đồ cache theo sản phẩm và xoá khi có điểm mới.",
      },
    },
    {
      q: "Khớp ngưỡng cho 100 triệu subscription mà không báo trùng?",
      bad: "Mỗi lần giá đổi, duyệt toàn bộ subscription.",
      good: "Index (product_id, threshold), truy vấn khi giá đổi.",
      great: "Sự kiện theo partition product_id, trạng thái armed/fired, idempotency key cho mỗi thông báo.",
      why: {
        bad: "175 thay đổi/s nhân 100 triệu subscription là quét không thể chạy. Kể cả chạy theo lô mỗi giờ, phần lớn công việc là so ngưỡng của sản phẩm không đổi giá.",
        good: "Range scan trên index nhiều cột trả đúng các ngưỡng ≥ giá mới (https://www.postgresql.org/docs/current/indexes-multicolumn.html). Thiếu trạng thái thì giá dao động quanh ngưỡng gửi thông báo mỗi lần giảm.",
        great: "Sự kiện cùng key product_id vào cùng partition và được đọc đúng thứ tự ghi, nên hai lần đổi giá của một sản phẩm không bị xử lý đảo (https://kafka.apache.org/44/getting-started/introduction/). Subscription chuyển fired khi gửi và chỉ armed lại khi giá lên trên ngưỡng. Khoá (subscription_id, price_event_id) làm retry không gửi hai lần.",
      },
    },
    {
      q: "Parser đọc sai hoặc sàn đổi bố cục thì sao?",
      bad: "Tin mọi giá parse được.",
      good: "Kiểm tra định dạng, loại giá rỗng, 0 hoặc âm.",
      great: "Ưu tiên dữ liệu có cấu trúc, xác minh giảm giá bất thường bằng fetch lại, theo dõi tỉ lệ lỗi theo host.",
      why: {
        bad: "Một thay đổi bố cục làm parser đọc nhầm phần tử khác, và hàng nghìn người nhận thông báo giảm giá không có thật.",
        good: "Chặn được lỗi rõ ràng, nhưng giá đọc nhầm từ sản phẩm gợi ý vẫn hợp lệ về định dạng và lọt qua.",
        great: "Đọc giá từ dữ liệu có cấu trúc như `Offer.price` và `priceCurrency` khi trang có (https://schema.org/Offer) ổn định hơn CSS selector. Giảm quá ngưỡng so với lịch sử thì giữ lại và fetch lần hai trước khi phát sự kiện. Tỉ lệ lỗi parse tăng theo host thì dừng phát sự kiện của host đó.",
      },
    },
  ],
  sims: ["token-bucket", "queue", "idem-retry"],
  tiers: [
    {
      title: "Theo dõi giá và báo một ngưỡng",
      angle: "Thiết kế tối thiểu chạy đúng cho vài nghìn sản phẩm, chưa lo ngân sách crawl.",
      points: [
        {
          t: "Job định kỳ fetch trang, parse giá, ghi vào bảng lịch sử.",
          why: "Vài nghìn sản phẩm mỗi giờ là vài request mỗi giây, nên một worker và một bảng là đủ.",
        },
        {
          t: "Sau mỗi lần ghi, so giá mới với ngưỡng của sản phẩm đó và gửi email.",
          why: "Khớp ngưỡng chạy trong cùng job nên không cần queue. Đây là phần sẽ tách ra đầu tiên khi tải tăng.",
        },
        "Đọc robots.txt và đặt tốc độ crawl thấp ngay từ đầu.",
      ],
    },
    {
      title: "Hàng trăm triệu sản phẩm, ngân sách crawl hữu hạn",
      angle: "Giới hạn không còn nằm ở server của mình mà ở số request sàn cho phép.",
      points: [
        {
          t: "Scheduler ưu tiên theo số người theo dõi và tần suất đổi giá, dùng `next_crawl_at`.",
          why: "Ngân sách cố định nên phải chọn sản phẩm nào được crawl. Sản phẩm giá ít đổi được giãn chu kỳ dần (xem Job Scheduling & Delayed Jobs).",
        },
        {
          t: "Token bucket theo host dùng chung cho mọi worker.",
          why: "Rate limit đặt trong từng worker thì thêm worker là tăng tốc độ tới sàn. Bucket dùng chung trong Redis giữ tổng tốc độ cố định (xem Rate Limiting).",
        },
        {
          t: "Chỉ lưu điểm khi giá đổi, rollup theo ngày cho biểu đồ dài.",
          why: "Giảm dữ liệu khoảng 20 lần theo giả định 5% lần fetch thấy giá đổi (xem Time-Series Database).",
        },
        "Tách khớp ngưỡng thành consumer của sự kiện `price-changed`, tra bằng index (product_id, threshold).",
      ],
    },
    {
      title: "Sàn chặn, parser vỡ, worker chết",
      angle: "Giờ hỏi chuyện gì xảy ra khi bên ngoài từ chối hoặc trả dữ liệu sai.",
      points: [
        {
          t: "Gặp 429 thì dừng cả host theo `Retry-After` và giảm tốc độ bucket.",
          why: "Retry ngay từng request làm sàn chặn lâu hơn. Hết hạn chờ thì tăng tốc lại từ từ để không chạm giới hạn lần nữa.",
        },
        {
          t: "Giá giảm bất thường được fetch lại xác minh trước khi phát sự kiện.",
          why: "Lỗi bố cục làm parser đọc nhầm phần tử; xác minh chặn thông báo sai tới hàng nghìn người.",
        },
        {
          t: "Job crawl có lease; worker chết thì job quay lại hàng đợi.",
          why: "Lease hết hạn mà chưa xong thì scheduler giao lại, nên sản phẩm không bị mất khỏi lịch (xem Message Queue).",
        },
        {
          t: "Thông báo có khoá (subscription_id, price_event_id) và trạng thái armed/fired.",
          why: "Consumer retry hoặc giá dao động quanh ngưỡng đều không tạo thông báo trùng (xem Idempotency).",
        },
      ],
    },
    {
      title: "Crawl lịch sự, dữ liệu đáng tin, đo được",
      angle: "Từ \"chạy đúng\" sang \"không bị chặn, không bị lạm dụng và biết khi nào sai\".",
      points: [
        {
          t: "User-Agent định danh rõ kèm trang liên hệ, tuân thủ robots.txt và điều khoản của sàn.",
          why: "Chủ sàn liên hệ được với người vận hành bot thay vì chỉ chặn IP (xem Bot management và chống scraping). Có API hoặc feed chính thức thì dùng thay cho scrape.",
        },
        {
          t: "Giới hạn số subscription và URL mới mỗi người dùng.",
          why: "Thêm URL là đặt lịch crawl, nên người dùng xấu có thể dùng hệ thống để dội request vào một trang. Chỉ nhận URL thuộc host đã đăng ký.",
        },
        {
          t: "Metric theo host: tỉ lệ 429, tỉ lệ lỗi parse, độ tươi p95 của sản phẩm có người theo dõi.",
          why: "Độ tươi là SLO người dùng cảm nhận được. Tỉ lệ lỗi parse tăng đột ngột là tín hiệu sớm nhất của bố cục mới.",
        },
      ],
    },
    {
      title: "Ít fetch hơn, lưu rẻ hơn",
      angle: "Hệ thống đã chạy: chi phí tăng theo số sản phẩm và số lần fetch, không theo số người dùng.",
      points: [
        {
          t: "Chu kỳ crawl thích ứng theo lịch sử đổi giá của từng sản phẩm.",
          why: "Sản phẩm vài tháng không đổi giá được giãn chu kỳ, trả ngân sách cho sản phẩm hay đổi. Đổi lại, lần giảm giá đầu tiên của nó bị phát hiện trễ hơn.",
        },
        {
          t: "Nhận giá từ người dùng extension như nguồn phụ, luôn xác minh trước khi tin.",
          why: "Người dùng xem trang là fetch miễn phí, nhưng dữ liệu từ client có thể bị giả. Coi đó là tín hiệu để xếp lịch crawl xác minh, không ghi thẳng vào lịch sử.",
        },
        {
          t: "Điểm thô cũ chuyển sang kho rẻ hơn, chỉ giữ rollup ở DB chính.",
          why: "Biểu đồ nhiều năm chỉ cần rollup theo ngày. Partition theo thời gian cho phép tách phần cũ mà không xoá từng dòng.",
        },
      ],
    },
  ],
});
