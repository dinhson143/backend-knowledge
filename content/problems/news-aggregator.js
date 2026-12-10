BK.problem({
  id: "news-aggregator",
  level: 2,
  title: "News Aggregator (Google News)",
  hi: "google-news",
  summary: "Thu bài từ hàng chục nghìn nguồn RSS, gộp bài trùng thành một câu chuyện, phục vụ feed theo vùng và chủ đề, cuộn không trùng không sót khi tin mới liên tục đến.",
  topics: ["pattern-scaling-reads", "cdn-cache-ops", "caching", "api-design", "queue", "redis", "sec-ssrf-egress"],
  fr: [
    "Thu bài mới từ hàng chục nghìn nguồn qua RSS, Atom hoặc WebSub",
    "Gộp các bài cùng nói một sự kiện thành một câu chuyện (story cluster)",
    "Xem feed theo vùng và chủ đề, cuộn vô hạn",
    "Bấm vào bài thì chuyển sang trang của báo nguồn",
  ],
  nfr: [
    {
      t: "Bài xuất hiện trong feed chậm nhất khoảng 30 phút sau khi đăng",
      why: "Tin cũ một giờ đã mất giá trị với người đọc. Con số này quyết định chu kỳ poll tối đa của từng nguồn.",
    },
    {
      t: "Ưu tiên availability: feed cũ vài phút tốt hơn trang lỗi",
      why: "Feed không chứa dữ liệu giao dịch nên cache trả bản cũ là chấp nhận được. Nhờ vậy CDN được phép giữ và trả bản stale khi origin chậm.",
    },
    {
      t: "Đọc feed p99 dưới 200 ms, chịu đột biến gấp 10 lần lúc tin nóng",
      why: "Đọc khoảng 5.800 req/s so với ghi 23 bài/s, lệch hơn hai trăm lần, và lượt đọc dồn vào cùng vài feed. Đường đọc phải trả từ dữ liệu đã tính sẵn, không truy vấn DB theo từng request.",
    },
    {
      t: "Cuộn feed không lặp và không sót bài dù bài mới đến liên tục",
      why: "Offset trượt khi có bài chèn lên đầu. Thứ tự trang mà người dùng đang cuộn phải cố định trong một phiên đọc.",
    },
  ],
  capacity: "Giả định 50.000 nguồn, poll trung bình mỗi 5 phút: 50.000 / 300 s ≈ 167 lần fetch/s. Bài mới 2 triệu/ngày ≈ 23 bài/s, metadata 5 KB mỗi bài ≈ 10 GB/ngày, giữ nóng 30 ngày ≈ 300 GB. Người đọc 50 triệu DAU × 10 trang/ngày = 500 triệu request/ngày ≈ 5.800 req/s, tin nóng ×10 ≈ 58.000 req/s. Feed: 100 vùng × 20 chủ đề = 2.000 feed, mỗi feed giữ 1.000 story id ≈ 2 triệu phần tử, cỡ vài trăm MB, vừa một cụm Redis nhỏ. Trang đầu cache 30 s: mỗi edge CDN hỏi origin tối đa 2.000 feed / 30 s ≈ 67 req/s.",
  entities: ["Source (feedUrl, etag, nextPollAt)", "Article (entryId, canonicalUrl, simhash)", "Story (cluster id, bài đại diện)", "Feed (vùng, chủ đề)", "Snapshot (feed, version, danh sách story id)"],
  api: [
    "GET /feeds/{region}/{topic} → { snapshot, items, next } (trang đầu, cache ngắn)",
    "GET /feeds/{region}/{topic}/snapshots/{snap}/pages/{n} → { items, next } (bất biến, cache dài)",
    "GET /stories/{id} → bài đại diện + các nguồn khác",
    "POST /websub/callback/{sourceId} (hub đẩy nội dung mới, có chữ ký HMAC)",
  ],
  hldWhy: [
    "**Fetcher** poll theo lịch riêng từng nguồn với conditional GET, nhận push qua WebSub khi nguồn hỗ trợ.",
    "**Kafka** tách thu bài khỏi xử lý để đợt bài dồn không làm chậm fetch và worker chết thì đọc lại được.",
    "**Dedup + Cluster** bỏ bài trùng chính xác bằng entry id, gom bài gần trùng thành một story bằng simhash.",
    "**Feed Store** giữ sẵn danh sách story theo từng feed, kèm các snapshot bất biến mà Snapshot Builder tạo mỗi 60 giây.",
    "**CDN** trả gần hết request đọc vì feed không cá nhân hoá và trang của snapshot không bao giờ đổi.",
  ],
  hld: {
    id: "hld-news-aggregator",
    title: "HLD — Tổng hợp tin",
    h: 400,
    scenario: "Bài đi từ nguồn qua Fetcher, Kafka, Dedup vào Feed Store; người đọc lấy feed qua CDN theo snapshot.",
    context: "Đường ghi khoảng 23 bài/s, đường đọc hàng nghìn request/s. Để ý ô Feed Store đổi snapshot trong khi người đọc vẫn cuộn snapshot cũ.",
    nodes: [
      { id: "pub", x: 80, y: 70, label: "Nguồn tin", s: "RSS · Atom · WebSub" },
      { id: "fetch", x: 250, y: 70, label: "Fetcher", s: "lịch poll · ETag" },
      { id: "kafka", x: 420, y: 70, label: "Kafka", s: "raw-entries" },
      { id: "dedup", x: 610, y: 70, label: "Dedup + Cluster", w: 150 },
      { id: "db", x: 610, y: 200, label: "Article DB", s: "bài · story", w: 150 },
      { id: "store", x: 420, y: 200, label: "Feed Store", s: "snap s41" },
      { id: "builder", x: 250, y: 200, label: "Snapshot Builder", s: "mỗi 60 s", w: 150 },
      { id: "user", x: 80, y: 330, label: "Người đọc" },
      { id: "cdn", x: 250, y: 330, label: "CDN" },
      { id: "api", x: 420, y: 330, label: "Feed API" },
    ],
    links: [
      ["pub", "fetch"],
      ["fetch", "kafka"],
      ["kafka", "dedup"],
      ["dedup", "db"],
      ["dedup", "store"],
      ["builder", "store"],
      ["user", "cdn"],
      ["cdn", "api"],
      ["api", "store"],
      ["api", "db"],
    ],
    variants: [
      {
        name: "Bài mới vào feed",
        steps: [
          {
            note: "Nguồn chưa đổi: **conditional GET** nhận 304, không tải lại thân.",
            msgs: [
              ["fetch", "pub", "GET feed · If-None-Match"],
              ["pub", "fetch", "304 Not Modified", "ok"],
            ],
            detail: "Fetcher lưu `ETag` và `Last-Modified` của lần trước rồi gửi lại trong header điều kiện. Nguồn không đổi thì chỉ tốn một response rỗng, và lịch poll của nguồn đó giãn ra.",
          },
          {
            note: "Nguồn có bài mới: đẩy từng entry vào **Kafka** theo key là nguồn.",
            msgs: [
              ["fetch", "pub", "GET feed · If-None-Match"],
              ["pub", "fetch", "200 · 3 entry", "ok"],
              ["fetch", "kafka", "3 entry, key = sourceId"],
            ],
            detail: "Key theo nguồn giữ thứ tự entry của cùng một nguồn trong một partition. Fetcher không parse sâu hay gộp trùng, chỉ thu và chuyển đi.",
          },
          {
            note: "Entry đã thấy thì bỏ; bài **gần trùng** s-42 gắn vào s-42, bài còn lại mở story **s-57**.",
            msgs: [
              ["kafka", "dedup", "3 entry"],
              ["dedup", "db", "upsert theo entryId · simhash", "ok"],
            ],
            set: { db: "s-42: 7 nguồn · s-57 mới" },
            detail: "Entry id trùng nghĩa là nguồn đăng lại hoặc sửa bài, chỉ cập nhật. Bài có simhash cách story s-42 vài bit thành nguồn thứ 7 của s-42 thay vì một mục riêng; bài không gần story nào mở story s-57.",
          },
          {
            note: "Story mới hoặc vừa được cập nhật được **ZADD** vào feed theo thời điểm hệ thống nhận.",
            msgs: [
              ["dedup", "store", "ZADD feed:vn:tech ingestedAt s-57", "ok"],
            ],
            detail: "Điểm là thời điểm hệ thống nhận, không phải `publishedAt` do nguồn khai. Bài nhận trễ vẫn nổi lên đầu thay vì chen vào giữa chỗ người đọc đã cuộn qua.",
          },
          {
            note: "Mỗi 60 giây Builder **đóng băng** top 500 story thành snapshot mới.",
            msgs: [
              ["builder", "store", "ZRANGE 0 499 REV → snap s42", "ok"],
            ],
            set: { store: "snap s42 · s41 còn TTL" },
            lesson: "Đường ghi chỉ cần nhanh hơn 30 phút; thứ cần rẻ là đường đọc.",
            detail: "Snapshot là danh sách story id bất biến, có TTL khoảng 30 phút. Snapshot cũ vẫn đọc được cho tới khi hết TTL để ai đang cuộn không bị đứt.",
          },
        ],
      },
      {
        name: "Cuộn feed khi tin mới đến",
        steps: [
          {
            note: "Mở feed: CDN miss, Feed API trả **snapshot mới nhất** và trang 1.",
            msgs: [
              ["user", "cdn", "GET /feeds/vn/tech"],
              ["cdn", "api", "miss"],
              ["api", "store", "snapshot mới nhất"],
              ["store", "api", "s41 · trang 1", "ok"],
              ["api", "cdn", "200 · s-maxage=30", "ok"],
              ["cdn", "user", "s41 · trang 1", "ok"],
            ],
            detail: "Trang đầu là URL chung cho mọi người đọc cùng feed nên cache được. TTL ngắn để bài mới xuất hiện trong khoảng 30 giây.",
          },
          {
            note: "Người đọc khác mở cùng feed: **CDN hit**, origin không bị chạm.",
            msgs: [
              ["user", "cdn", "GET /feeds/vn/tech"],
              ["cdn", "user", "s41 · trang 1 (hit)", "ok"],
            ],
            detail: "Feed không cá nhân hoá nên cả triệu người đọc dùng chung vài nghìn cache key. Đây là lý do chính đường đọc rẻ.",
          },
          {
            note: "Builder tạo **s42** với 5 story mới ở đầu; người đọc vẫn đang ở s41.",
            msgs: [
              ["builder", "store", "snap s42", "ok"],
            ],
            set: { store: "snap s42 · s41 còn TTL" },
            detail: "Nếu cuộn bằng offset trên danh sách sống, 5 story mới đẩy mọi thứ xuống và trang 2 lặp lại 5 mục cuối của trang 1.",
          },
          {
            note: "Cuộn tiếp: trang 2 **của s41**, URL bất biến nên CDN cache dài.",
            msgs: [
              ["user", "cdn", "GET …/snapshots/s41/pages/2"],
              ["cdn", "user", "trang 2 · immutable (hit)", "ok"],
            ],
            good: ["user"],
            detail: "Trang của một snapshot không bao giờ đổi nên không trùng, không sót. Mọi người cuộn cùng snapshot dùng chung URL, nên request collapsing và cache của CDN vẫn có tác dụng.",
          },
          {
            note: "Client hỏi lại trang đầu, thấy s42: hiện **\"5 tin mới\"** thay vì tự chèn.",
            msgs: [
              ["user", "cdn", "GET /feeds/vn/tech"],
              ["cdn", "user", "s42 · trang 1", "ok"],
            ],
            lesson: "Cuộn trong một snapshot đóng băng; tin mới hiện thành nút bấm để người đọc tự chuyển snapshot.",
            detail: "Người đọc bấm thì client tải trang 1 của s42 và bắt đầu cuộn trên snapshot mới. Không có bước nào phải sửa danh sách người đọc đang xem.",
          },
        ],
      },
      {
        name: "Tin nóng dồn vào một feed",
        steps: [
          {
            note: "Trang đầu hết hạn đúng lúc hàng nghìn người mở: CDN **gộp request** cùng key.",
            msgs: [
              ["user", "cdn", "hàng nghìn GET cùng URL", "warn"],
              ["cdn", "api", "1 request", "ok"],
            ],
            detail: "Edge chỉ gửi một request về origin cho các request cùng cache key đang chờ, rồi trả chung response. Cache key chứa cursor riêng từng người thì cơ chế này mất tác dụng.",
          },
          {
            note: "Feed API quá tải: CDN trả **bản cũ** trong thời hạn `stale-if-error`.",
            msgs: [
              ["cdn", "api", "refresh", "err"],
              ["cdn", "user", "s41 · trang 1 (stale)", "warn"],
            ],
            bad: ["api"],
            detail: "`stale-while-revalidate` cho trả bản cũ trong lúc làm mới nền; `stale-if-error` cho trả bản cũ khi origin lỗi. Người đọc thấy feed trễ vài phút thay vì trang lỗi, đúng với NFR ưu tiên availability.",
          },
          {
            note: "Đường ghi không bị ảnh hưởng: bài vẫn vào Kafka và Feed Store.",
            msgs: [
              ["fetch", "kafka", "entry mới", "ok"],
              ["dedup", "store", "ZADD", "ok"],
            ],
            lesson: "Feed chung, URL chung, trang bất biến: CDN gánh đột biến thay cho origin.",
            detail: "Tách đường đọc khỏi đường ghi nên đột biến người đọc không làm chậm việc thu bài, và ngược lại.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Thu bài từ 50.000 nguồn mà không poll thừa, không trễ?",
      bad: "Cron poll mọi nguồn mỗi phút.",
      good: "Lịch poll riêng từng nguồn kèm conditional GET.",
      great: "Chu kỳ poll thích ứng theo tần suất đăng, WebSub cho nguồn hỗ trợ, poll làm lưới an toàn.",
      why: {
        bad: "50.000 fetch/phút (khoảng 830 fetch/s, gấp 5 lần ước tính 167 fetch/s) phần lớn trả về nội dung không đổi, và nguồn đăng mỗi ngày một bài bị poll 1.440 lần. Nguồn nhỏ có thể chặn vì bị gọi dồn.",
        good: "Lưu `ETag`/`Last-Modified` và gửi `If-None-Match`/`If-Modified-Since` nên nguồn không đổi chỉ trả 304 (https://www.rfc-editor.org/rfc/rfc9110#section-13). Nhưng chu kỳ cố định vẫn bắt nguồn nóng và nguồn nguội chịu cùng tần suất.",
        great: "Lưu `nextPollAt` theo nguồn, rút ngắn khi lần poll gần đây có bài mới và giãn khi không, trần khoảng 15 phút để còn chỗ cho pipeline, snapshot và cache trong NFR 30 phút. WebSub cho hub đẩy nội dung tới callback, ký HMAC trong `X-Hub-Signature` khi subscriber đăng ký kèm `hub.secret` (https://www.w3.org/TR/websub/). Nguồn chỉ có HTML thì giao cho crawler riêng (xem Web Crawler).",
      },
    },
    {
      q: "Gộp bài trùng và bài cùng sự kiện thế nào?",
      bad: "Coi mỗi URL là một bài.",
      good: "Dedup bằng entry id, canonical URL và hash nội dung.",
      great: "Thêm simhash gom bài gần trùng thành story, chỉ so trong cửa sổ thời gian gần.",
      why: {
        bad: "Cùng một bài có nhiều URL (tham số tracking, bản AMP, bản mobile), và hãng thông tấn được hàng chục báo đăng lại. Feed lặp một tin nhiều lần.",
        good: "Atom bắt buộc mỗi entry có đúng một `atom:id` bất biến kể cả khi bài bị chuyển hay đăng lại (https://www.rfc-editor.org/rfc/rfc4287#section-4.2.6). `rel=canonical` cho URL ưu tiên (https://www.rfc-editor.org/rfc/rfc6596). Vẫn bỏ sót bài viết lại vài câu từ cùng một tin gốc.",
        great: "Simhash cho văn bản gần giống ra fingerprint chỉ khác vài bit; bài báo của Google (Manku và cộng sự, 2007) chọn fingerprint 64-bit, lệch tối đa 3 bit, cho kho 8 tỷ trang (https://research.google/pubs/detecting-near-duplicates-for-web-crawling/). Chỉ so với story trong 48 giờ gần nhất để tập ứng viên nhỏ. Story giữ bài đại diện và danh sách nguồn.",
      },
    },
    {
      q: "Cuộn feed không trùng không sót khi bài mới đến liên tục?",
      bad: "Offset và limit trên danh sách sống.",
      good: "Keyset cursor theo `(publishedAt, id)`.",
      great: "Snapshot bất biến theo feed, trang đánh địa chỉ theo snapshot, tin mới hiện thành nút.",
      why: {
        bad: "Mỗi bài mới chèn lên đầu đẩy cả danh sách xuống, nên trang sau lặp lại mục cuối của trang trước. Offset lớn còn bắt DB đọc rồi bỏ các dòng phía trước.",
        good: "Cursor nhớ vị trí theo khoá của mục cuối nên không trượt khi bài chèn lên đầu (xem News Feed (Facebook)). Nhưng bài nhận trễ có `publishedAt` cũ rơi vào đoạn người đọc đã cuộn qua và bị sót, story gộp lại làm mục đổi chỗ. Cursor riêng từng người cũng làm mỗi URL một cache key.",
        great: "Builder đóng băng top story mỗi 60 giây thành snapshot có TTL; trang của snapshot không đổi nên trả `Cache-Control: immutable` được (https://www.rfc-editor.org/rfc/rfc8246). Sắp theo thời điểm hệ thống nhận nên bài trễ nổi lên snapshot sau. Client bỏ story id đã hiện để chặn trùng khi chuyển snapshot.",
      },
    },
    {
      q: "Đọc dưới 200 ms và sống qua tin nóng?",
      bad: "Mỗi request chạy `ORDER BY ... LIMIT` trên DB bài.",
      good: "Feed tính sẵn trong Redis sorted set theo vùng và chủ đề.",
      great: "Đặt CDN trước feed chung, URL chung cho mọi người, trả bản stale khi origin lỗi.",
      why: {
        bad: "Hàng nghìn request/s cùng sắp xếp lại một bảng lớn, lúc tin nóng DB nghẽn đúng khi người đọc cần nhất.",
        good: "Đọc một khoảng của sorted set rất nhanh và feed chỉ có vài nghìn key. Nhưng mọi request vẫn tới origin, đột biến ×10 dồn hết vào Redis và Feed API.",
        great: "CloudFront gộp các request cùng cache key khi miss thành một request về origin (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#request-custom-traffic-spikes). `stale-while-revalidate` và `stale-if-error` cho cache trả bản cũ khi làm mới hoặc khi origin lỗi (https://www.rfc-editor.org/rfc/rfc5861). Ảnh thumbnail resize một lần rồi phục vụ qua CDN, để lúc tin nóng trang nguồn không phải gánh lượt tải ảnh của cả triệu người đọc.",
      },
    },
  ],
  sims: ["stampede", "cache-aside", "queue"],
  tiers: [
    {
      title: "Thu bài và hiện feed mới nhất",
      angle: "Vài trăm nguồn và một DB: thiết kế tối thiểu chạy đúng.",
      points: [
        {
          t: "Một job poll RSS theo vòng, parse entry, lưu với **khoá unique** là entry id.",
          why: "Khoá unique làm lần poll lặp lại vô hại: entry đã có chỉ được cập nhật. Đây là idempotency đơn giản nhất cho đường ghi.",
        },
        "Feed là truy vấn bài mới nhất theo chủ đề, phân trang bằng keyset cursor.",
        "Bấm bài thì redirect sang URL gốc, hệ thống chỉ lưu tiêu đề, tóm tắt và ảnh nhỏ.",
      ],
    },
    {
      title: "Hàng chục nghìn nguồn, hàng triệu người đọc",
      angle: "Hai đường lệch nhau hàng trăm lần: ghi vài chục bài/s, đọc hàng nghìn request/s.",
      points: [
        {
          t: "Scheduler chọn nguồn theo `nextPollAt` và chia cho nhiều Fetcher.",
          why: "Một bảng nguồn có index trên `nextPollAt`, mỗi Fetcher lấy một lô đến hạn bằng `SELECT ... FOR UPDATE SKIP LOCKED`. Dòng đang bị khoá được bỏ qua nên hai Fetcher không lấy trùng nguồn (https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE).",
        },
        "Kafka đứng giữa Fetcher và Dedup để hai bên scale độc lập.",
        {
          t: "Giới hạn kết nối đồng thời theo host, không chỉ theo nguồn.",
          why: "Một báo lớn có hàng chục feed chuyên mục trên cùng host, chia việc theo nguồn vẫn có thể bắn dồn một máy chủ. Politeness theo domain dùng lại cách của Web Crawler.",
        },
      ],
    },
    {
      title: "Nguồn hỏng, worker chết, cache mất",
      angle: "Từ thông lượng sang câu hỏi: thành phần nào chết thì bài có mất hoặc feed có trắng không.",
      points: [
        {
          t: "Nguồn lỗi liên tục được backoff rồi cách ly, không chiếm lượt của nguồn khác.",
          why: "Nguồn trả 5xx hay timeout mà vẫn giữ lịch cũ thì Fetcher tốn kết nối chờ nó. Giãn chu kỳ theo số lần lỗi và báo động khi nguồn quan trọng bị cách ly.",
        },
        {
          t: "Dedup commit offset Kafka sau khi ghi DB; crash thì đọc lại và upsert lần nữa.",
          why: "Upsert theo entry id nên xử lý lại không tạo bài trùng. At-least-once cộng ghi idempotent là đủ, không cần exactly-once.",
        },
        "Feed Store là dữ liệu dẫn xuất, dựng lại được từ Article DB khi Redis mất.",
        {
          t: "Snapshot hết TTL thì API trả 410, client tải lại trang đầu của snapshot mới.",
          why: "Người đọc để tab mở lâu rồi cuộn tiếp sẽ gặp snapshot đã xoá. Mã lỗi rõ ràng cho client biết phải chuyển snapshot và bỏ story id đã hiện, thay vì nhận trang rỗng.",
        },
      ],
    },
    {
      title: "Fetch URL lạ mà không bị lợi dụng",
      angle: "Hệ thống chủ động gọi ra hàng nghìn địa chỉ bên ngoài, nên bề mặt tấn công nằm ở đường thu bài.",
      points: [
        {
          t: "Fetcher đi qua egress proxy chặn dải IP nội bộ và metadata endpoint.",
          why: "URL nguồn do người ngoài khai và có thể redirect vào mạng nội bộ. Kiểm IP sau khi resolve DNS, kể cả ở mỗi bước redirect; xem SSRF: egress proxy và metadata.",
        },
        {
          t: "Parser XML tắt DTD và external entity.",
          why: "Feed RSS là XML do bên ngoài kiểm soát, bật external entity thì một feed độc đọc được file trên máy Fetcher. OWASP khuyên tắt DTD khi có thể (https://cheatsheetseries.owasp.org/cheatsheets/XML_External_Entity_Prevention_Cheat_Sheet.html).",
        },
        "Làm sạch HTML trong tóm tắt trước khi hiển thị để chặn XSS từ nguồn.",
        {
          t: "Metric chính là **độ trễ từ lúc đăng tới lúc vào feed** theo nhóm nguồn.",
          why: "Đây là NFR 30 phút đo trực tiếp. Kèm tỉ lệ 304, tỉ lệ lỗi theo nguồn và tỉ lệ CDN hit để biết chỗ nghẽn nằm ở thu bài hay đường đọc.",
        },
      ],
    },
    {
      title: "Thêm cá nhân hoá mà giữ được CDN",
      angle: "Hệ thống đã chạy: tính năng mới đe doạ chính thứ làm đường đọc rẻ, tức feed dùng chung.",
      points: [
        {
          t: "Cá nhân hoá xếp lại trên tập ứng viên chung của snapshot, không dựng feed riêng.",
          why: "Snapshot chung vẫn nằm trên CDN; chỉ bước xếp lại chạy theo người dùng và có thể làm ở client hoặc một service nhỏ. Feed riêng toàn phần làm mất cache dùng chung.",
        },
        {
          t: "Chỉ dựng snapshot định kỳ cho feed có người đọc gần đây.",
          why: "Lượt đọc dồn vào một phần nhỏ trong 2.000 feed. Feed không ai mở trong một giờ thì dựng snapshot khi có request đầu tiên, bớt việc của Builder và bộ nhớ Redis.",
        },
        {
          t: "Bài quá 30 ngày chuyển khỏi DB nóng, story cũ chỉ giữ metadata.",
          why: "Feed chỉ đọc vài ngày gần nhất nên dữ liệu cũ phục vụ tìm kiếm và lưu trữ, chuyển được sang kho rẻ hơn theo phân vùng thời gian.",
        },
      ],
    },
  ],
});
