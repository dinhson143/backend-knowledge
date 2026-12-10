BK.problem({
  id: "typeahead",
  level: 2,
  title: "Search Autocomplete (Typeahead)",
  summary: "Mỗi phím gõ trả về vài gợi ý phổ biến cho tiền tố trong vài chục mili giây, xếp hạng cập nhật từ log tìm kiếm, kịp xu hướng mới và không gợi ý nội dung xấu.",
  topics: ["typeahead-system", "dsa-trie", "caching", "net-http-caching", "batch-processing", "stream-windowing", "bigdata-ds"],
  fr: [
    "Người dùng gõ một tiền tố và nhận tối đa 10 gợi ý, xếp theo độ phổ biến",
    "Xếp hạng cập nhật từ log tìm kiếm; cụm từ đang lên hiện ra trong vài phút",
    "Người dùng đã đăng nhập thấy thêm vài gợi ý từ lịch sử tìm kiếm của chính mình",
    "Cụm từ vi phạm chính sách bị gỡ khỏi gợi ý ngay khi được báo",
  ],
  nfr: [
    {
      t: "Gợi ý về tới client trong khoảng 100 ms ở p99, nhanh kịp tốc độ gõ.",
      why: "Gợi ý về chậm hơn phím gõ kế tiếp thì vô dụng vì tiền tố đã đổi. Elasticsearch đặt mục tiêu autocomplete \"nhanh như người dùng gõ\" (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-suggesters); con số 100 ms là giả định của bài.",
    },
    {
      t: "Đường đọc chịu tải gấp nhiều lần lượt tìm kiếm và không phụ thuộc đường cập nhật.",
      why: "Mỗi lượt tìm sinh nhiều request gợi ý, mỗi phím một request nếu không debounce. Job build hay stream chết chỉ làm gợi ý cũ đi, không được làm đường đọc lỗi.",
    },
    {
      t: "Gợi ý được phép cũ vài giờ, riêng xu hướng mới cần hiện trong vài phút.",
      why: "Độ phổ biến của phần lớn cụm từ đổi chậm, nên build lại theo lô là đủ. Sự kiện nóng là ngoại lệ, phải đi một đường cập nhật nhanh riêng.",
    },
    {
      t: "Cụm từ bị chặn biến mất khỏi mọi gợi ý trong vài phút, kể cả bản đang nằm trong cache.",
      why: "Gợi ý xấu hiện cho hàng triệu người trước khi người dùng gõ xong, nên chặn sau khi build xong vẫn là quá muộn.",
    },
  ],
  capacity: "Giả định 100 triệu DAU, mỗi người 10 lượt tìm/ngày: 1 tỉ lượt/ngày ≈ 11.600 lượt/s. Debounce còn ~4 request gợi ý mỗi lượt nên ~46.000 request/s trung bình, đỉnh ×3 ≈ 140.000/s. Chỉ giữ ~10 triệu cụm từ vượt ngưỡng tần suất, tiền tố cắt ở 20 ký tự: tối đa 200 triệu key, thực tế ít hơn vì tiền tố dùng chung. Giả định còn ~100 triệu key × ~300 B (10 gợi ý) ≈ 30 GB, vừa RAM của vài node có replica. Log tìm kiếm ~100 B/lượt ≈ 100 GB/ngày.",
  entities: [
    "QueryLog (query_norm, user_id?, locale, ts)",
    "QueryStat (query_norm, locale, score, updated_at)",
    "PrefixEntry (version, locale, prefix, top_k[])",
    "Blocklist (pattern, kind: exact | contains, added_at)",
    "UserHistory (user_id, query_norm, last_ts)",
  ],
  api: [
    "GET /suggest?q=iph&locale=vi → 200 { suggestions: [\"iphone 16\", …] } kèm Cache-Control",
    "GET /suggest/personal?q=iph (cần đăng nhập) → 200 { suggestions } với Cache-Control: private",
    "POST /admin/blocklist { pattern, kind } → 201 (có hiệu lực ở đường đọc ngay)",
    "Log: search service ghi { query, user_id?, locale, ts } vào Kafka sau mỗi lượt tìm",
  ],
  hldWhy: [
    "**Prefix store** giữ bảng tiền tố → top-k đã xếp hạng, chỉ đọc giữa hai lần build nên replicate tự do; mỗi gợi ý là một lần đọc theo key.",
    "**CDN và cache trình duyệt** trả thẳng gợi ý chung cho tiền tố ngắn và phổ biến, vì cùng tiền tố thì mọi người nhận cùng kết quả.",
    "**Suggest API** trộn top-k chung với trending và lịch sử của user, rồi lọc qua blocklist trước khi trả.",
    "**Batch builder** đếm log theo ngày với trọng số giảm dần, dựng bảng phiên bản mới rồi mới đổi con trỏ đọc.",
    "**Stream job** đếm cụm từ trong cửa sổ ngắn vào Top-K sketch để xu hướng mới hiện trong vài phút thay vì chờ lần build sau.",
  ],
  hld: {
    id: "hld-typeahead",
    title: "HLD — Search autocomplete",
    h: 480,
    scenario: "Phím gõ đi qua debounce, CDN rồi Suggest API đọc top-k đã tính; log tìm kiếm chảy qua Kafka vào batch và stream để dựng lại xếp hạng.",
    context: "Đường đọc không ghi gì: mọi đếm tần suất xảy ra ở batch và stream phía dưới. Để ý Prefix store chỉ đổi khi một phiên bản bảng mới được bật.",
    nodes: [
      { id: "client", x: 70, y: 60, label: "Client", s: "debounce" },
      { id: "cdn", x: 240, y: 60, label: "CDN", s: "cache theo tiền tố" },
      { id: "api", x: 420, y: 60, label: "Suggest API" },
      { id: "store", x: 660, y: 60, label: "Prefix store", s: "tiền tố → top-k", w: 150 },
      { id: "block", x: 200, y: 190, label: "Blocklist" },
      { id: "personal", x: 370, y: 190, label: "Lịch sử user" },
      { id: "trend", x: 540, y: 190, label: "Trending", s: "Top-K 1 giờ" },
      { id: "search", x: 70, y: 320, label: "Search service" },
      { id: "kafka", x: 260, y: 320, label: "Query log", s: "Kafka" },
      { id: "stream", x: 460, y: 320, label: "Stream job", s: "cửa sổ 5 phút" },
      { id: "batch", x: 660, y: 440, label: "Batch builder", s: "Spark hằng ngày", w: 150 },
    ],
    links: [
      ["client", "cdn"],
      ["cdn", "api"],
      ["api", "store"],
      ["api", "block"],
      ["api", "personal"],
      ["api", "trend"],
      ["client", "search"],
      ["search", "kafka"],
      ["kafka", "stream"],
      ["stream", "trend"],
      ["kafka", "batch"],
      ["batch", "store"],
    ],
    variants: [
      {
        name: "Gõ \"iph\" và nhận gợi ý",
        steps: [
          {
            note: "Client **debounce** phím gõ, chỉ gửi khi người dùng dừng gõ một khoảng ngắn.",
            msgs: [
              ["client", "cdn", "GET /suggest?q=i"],
              ["cdn", "client", "hit: 10 gợi ý", "ok"],
            ],
            set: { cdn: "\"i\" hit" },
            detail: "Debounce gộp các lần gọi sát nhau thành một lần chạy sau lần gọi cuối. Tiền tố một ký tự được rất nhiều người gõ giống nhau nên gần như luôn trúng cache.",
          },
          {
            note: "Tiền tố \"iph\" **trượt CDN**, request tới Suggest API.",
            msgs: [
              ["client", "cdn", "GET /suggest?q=iph"],
              ["cdn", "api", "miss"],
              ["api", "store", "GET v42:vi:iph"],
              ["store", "api", "top-10 đã xếp hạng", "ok"],
            ],
            set: { store: "đọc bản v42" },
            detail: "Danh sách đã được xếp lúc build, nên đọc không phải duyệt cây con hay sắp xếp. Key mang số phiên bản để mọi replica cùng trả một bản bảng.",
          },
          {
            note: "API **trộn** trending và lịch sử user, rồi lọc qua blocklist.",
            msgs: [
              { par: [
                ["api", "trend", "TOPK.LIST, lọc tiền tố iph"],
                ["api", "personal", "lịch sử khớp iph"],
                ["api", "block", "lọc 13 ứng viên"],
              ] },
            ],
            set: { api: "10 gợi ý sau lọc" },
            detail: "Trending chỉ chen vài chỗ để không đẩy hết gợi ý ổn định. Phần cá nhân thêm sau phần chung để phần chung vẫn cache được.",
          },
          {
            note: "Trả phần chung kèm **`s-maxage`** để CDN giữ cho người kế tiếp.",
            msgs: [
              ["api", "cdn", "200, s-maxage=300", "ok"],
              ["cdn", "client", "10 gợi ý", "ok"],
            ],
            set: { cdn: "\"iph\" lưu 5 phút" },
            lesson: "Đường đọc chỉ tra bảng đã tính và cache; không có bước nào đếm hay sắp xếp trong request.",
            detail: "Phần cá nhân đi một request riêng với `Cache-Control: private` nên CDN không bao giờ lưu nó. Client huỷ request cũ bằng `AbortController` khi tiền tố đã đổi.",
          },
        ],
      },
      {
        name: "Từ log tìm kiếm tới bảng mới",
        steps: [
          {
            note: "Mỗi lượt tìm xong được **ghi log** vào Kafka, không chạm đường đọc.",
            msgs: [
              ["client", "search", "search \"iphone 17\""],
              ["search", "kafka", "{query, locale, ts}", "ok"],
            ],
            set: { kafka: "~11.600 lượt/s" },
            detail: "Chỉ lượt tìm đã gửi mới được đếm, không đếm từng phím gõ, để tiền tố dở dang không thành gợi ý. Query được chuẩn hoá trước khi đếm.",
          },
          {
            note: "Stream job đếm trong **cửa sổ 5 phút** và đẩy cụm từ đang lên vào Top-K.",
            msgs: [
              ["kafka", "stream", "lượt tìm 5 phút qua"],
              ["stream", "trend", "TOPK.INCRBY iphone 17", "ok"],
            ],
            set: { trend: "iphone 17 vào top" },
            good: ["trend"],
            detail: "Top-K của Redis dùng HeavyKeeper với chiến lược đếm có suy giảm theo hàm mũ, giữ k mục nặng nhất bằng một min heap. Kết quả là ước lượng, đủ cho trending nhưng không thay được bảng chính.",
          },
          {
            note: "Batch builder đếm log theo ngày với **trọng số giảm dần** và dựng bảng v43.",
            msgs: [
              ["kafka", "batch", "log 30 ngày"],
              ["batch", "store", "ghi v43 (song song v42)", "ok"],
            ],
            set: { batch: "v43 xong", store: "v42 đọc · v43 nạp" },
            detail: "Ngày càng cũ thì trọng số càng nhỏ, nên cụm từ cũ từng rất hot không chiếm chỗ mãi. Bảng mới đã được lọc qua blocklist lúc build.",
          },
          {
            note: "Kiểm bảng v43 rồi **đổi con trỏ** đọc sang v43.",
            msgs: [
              ["batch", "store", "current = v43", "ok"],
              ["api", "store", "GET v43:vi:iph"],
              ["store", "api", "top-10 mới", "ok"],
            ],
            set: { store: "đọc bản v43" },
            lesson: "Ghi bảng mới bên cạnh rồi đổi con trỏ: build lỗi thì giữ bảng cũ, không ai thấy bảng nửa cũ nửa mới.",
            detail: "Kiểm trước khi bật: số key, gợi ý của vài tiền tố mẫu, không có mục bị chặn. Giữ v42 vài ngày để quay lại bằng một lần đổi con trỏ.",
          },
        ],
      },
      {
        name: "Gỡ gấp một gợi ý xấu",
        steps: [
          {
            note: "Cụm từ xấu đang hiện cho tiền tố \"ab\"; người vận hành **thêm vào blocklist**.",
            msgs: [
              ["api", "block", "POST blocklist \"ab…\"", "ok"],
            ],
            set: { block: "+1 mục" },
            bad: ["store"],
            detail: "Bảng v43 vẫn chứa cụm từ đó vì build chạy theo lô. Gỡ phải đi qua đường đọc, không chờ build.",
          },
          {
            note: "Suggest API **lọc ngay lúc đọc**, request trượt cache không còn thấy cụm từ.",
            msgs: [
              ["cdn", "api", "miss: q=ab"],
              ["api", "store", "GET v43:vi:ab"],
              ["api", "block", "lọc", "ok"],
              ["api", "cdn", "9 gợi ý, s-maxage=300", "ok"],
            ],
            set: { api: "đã lọc" },
            detail: "Blocklist nhỏ nên mỗi node API giữ bản trong bộ nhớ và nạp lại khi đổi. Lọc ở cả build lẫn đọc để bản build cũ không làm sống lại cụm từ.",
          },
          {
            note: "Bản cũ trong CDN hết hạn sau tối đa **`s-maxage`**, hoặc bị purge ngay.",
            msgs: [
              ["api", "cdn", "purge q=ab", "warn"],
              ["client", "cdn", "GET /suggest?q=ab"],
              ["cdn", "client", "9 gợi ý sạch", "ok"],
            ],
            set: { cdn: "\"ab\" đã purge" },
            good: ["store"],
            lesson: "TTL ngắn của cache gợi ý là trần thời gian một gợi ý xấu còn sống; purge chỉ cần cho ca khẩn.",
            detail: "Cụm từ chỉ ảnh hưởng vài tiền tố, nên purge đúng các key đó thay vì xoá cả cache. Lần build sau loại cụm từ khỏi bảng.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Lưu tiền tố thế nào để mỗi phím gõ chỉ tốn một lần đọc?",
      bad: "`LIKE 'iph%'` trên bảng query, hoặc trie rồi duyệt cây con mỗi request.",
      good: "Trie giữ sẵn top-k ở mỗi node, nằm trong RAM một máy.",
      great: "Bảng tiền tố → top-k trong key-value store có phiên bản, trần độ dài tiền tố, shard theo tiền tố và replica cho tiền tố nóng.",
      why: {
        bad: "Index B-tree giúp tìm dòng khớp nhưng vẫn phải đếm và sắp hàng nghìn dòng cho tiền tố ngắn. Duyệt cây con của trie tốn theo số từ bên dưới, tiền tố \"a\" có thể có hàng triệu từ. Xem Trie.",
        good: "Lưu top-k ở node đổi bộ nhớ lấy latency: đi xuống theo tiền tố rồi đọc danh sách. Nhưng ~30 GB và 140.000 request/s lúc đỉnh vượt một máy, và build lại trie là việc lớn trên máy đang phục vụ.",
        great: "Mỗi phím gõ chỉ còn một lần get theo key trong RAM; shard chia ~30 GB ra nhiều node, replica gánh 140.000 request/s lúc đỉnh, còn build ghi bản mới ở chỗ khác thay vì sửa cây đang phục vụ. Elasticsearch completion suggester cũng giữ cấu trúc dữ liệu trong bộ nhớ và build tốn, đổi lại có fuzzy và context (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/search-suggesters). Xem Typeahead & Autocomplete.",
      },
    },
    {
      q: "Cập nhật xếp hạng từ log tìm kiếm thế nào, kịp cả xu hướng mới?",
      bad: "Mỗi lượt tìm tăng counter trong Prefix store ngay trong request.",
      good: "Batch hằng ngày đếm log, dựng bảng mới rồi đổi con trỏ.",
      great: "Batch với trọng số giảm dần theo ngày, cộng stream đếm cửa sổ ngắn vào Top-K, trộn lúc đọc với số chỗ giới hạn.",
      why: {
        bad: "Một lượt tìm dài L ký tự phải ghi L key, tiền tố ngắn thành hot key ghi. Đếm tổng từ trước tới nay thì cụm từ mới không bao giờ vượt cụm từ cũ.",
        good: "Đường đọc tách hẳn khỏi đường ghi, build lỗi thì giữ bảng cũ. Nhưng sự kiện vừa xảy ra phải chờ tới lần build sau mới hiện. Xem MapReduce & Spark.",
        great: "Trọng số giảm dần theo ngày làm cụm từ cũ từng rất hot nhạt dần, còn stream đếm trong cửa sổ 5 phút đưa cụm từ đang lên vào gợi ý trong vài phút, đúng NFR, thay vì chờ tới lần build sau. Top-K của Redis chỉ ước lượng và lấy trending hashtag làm use case mẫu (https://redis.io/docs/latest/develop/data-types/probabilistic/top-k/), nên trending chỉ chen vài chỗ lúc trộn. Xem Windowing & Stream Join.",
      },
    },
    {
      q: "Giữ p99 dưới 100 ms khi đỉnh 140.000 request/s thế nào?",
      bad: "Mọi phím gõ là một request thẳng tới API, không cache.",
      good: "Debounce ở client, cache gợi ý chung theo tiền tố ở CDN.",
      great: "Debounce và huỷ request cũ, `max-age` ngắn cho trình duyệt và `s-maxage` cho CDN, Prefix store trong RAM có replica, deadline cho trending và personal.",
      why: {
        bad: "Gõ nhanh 6 phím thành 6 request, phần lớn trả kết quả mà người dùng không kịp thấy. Tiền tố một hai ký tự dồn tải lớn nhất vào một vài key.",
        good: "Debounce gộp các lần gọi sát nhau thành một (https://developer.mozilla.org/en-US/docs/Glossary/Debounce). Kết quả không theo user nên cache chung được; `s-maxage` đặt thời hạn riêng cho shared cache (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control). Nhưng request của tiền tố cũ vẫn chạy tiếp, và một nguồn phụ chậm vẫn kéo p99 vượt 100 ms.",
        great: "`AbortController` huỷ fetch đang chạy khi tiền tố đổi (https://developer.mozilla.org/en-US/docs/Web/API/AbortController). Trending hay personal trễ quá deadline thì bỏ, trả phần chung, nên p99 chỉ phụ thuộc một lần đọc RAM. Xem HTTP Caching: freshness, Vary, stale.",
      },
    },
    {
      q: "Cá nhân hoá và chặn gợi ý xấu thế nào mà không phá cache?",
      bad: "Tính toàn bộ top-k riêng cho từng user, chặn bằng cách sửa bảng rồi build lại.",
      good: "Phần chung cache được, vài mục từ lịch sử user trộn thêm; lọc blocklist lúc build.",
      great: "Request cá nhân riêng với `private`, context theo locale; blocklist lọc ở cả build và đọc, TTL cache ngắn làm trần, purge cho ca khẩn.",
      why: {
        bad: "Top-k riêng cho 100 triệu user không cache chung được và nhân bộ nhớ lên nhiều lần. Chờ build lại để gỡ gợi ý xấu nghĩa là nó hiện thêm cả ngày.",
        good: "Phần chung giống nhau cho mọi người nên vẫn trúng CDN, chỉ vài mục cá nhân phải tính riêng. Google cũng xét ngôn ngữ, vị trí, xu hướng và lịch sử tìm của người dùng khi gợi ý (https://support.google.com/websearch/answer/7368877). Nhưng chỉ lọc lúc build thì cụm từ vừa bị chặn còn nằm trong bảng đang phục vụ tới lần build sau, có thể cả ngày.",
        great: "Google chặn bằng hệ thống tự động trước, rồi đội thực thi gỡ cả cụm vi phạm lẫn biến thể gần (https://support.google.com/websearch/answer/7368877). Lọc lúc đọc làm lệnh chặn có hiệu lực ngay; `private` giữ phần cá nhân khỏi shared cache. Xem Privacy Engineering & GDPR.",
      },
    },
  ],
  sims: ["cache-aside", "stampede"],
  tiers: [
    {
      title: "Một bảng tiền tố, build mỗi đêm",
      angle: "Thiết kế tối thiểu chạy đúng: gợi ý theo độ phổ biến, chưa lo tải hay xu hướng.",
      points: [
        {
          t: "Job đêm đếm log, tính top-10 cho mọi tiền tố, nạp vào một store trong RAM.",
          why: "Đường đọc chỉ là một lần get theo key, không đếm hay sắp xếp trong request.",
        },
        {
          t: "Chuẩn hoá query trước khi đếm và trước khi tra: chữ thường, gộp khoảng trắng.",
          why: "Hai cách viết của cùng tiền tố thành hai key thì vừa lệch số đếm vừa trượt cache.",
        },
        "Client debounce phím gõ và chỉ hiện kết quả của tiền tố mới nhất.",
      ],
    },
    {
      title: "Đỉnh 140.000 request/s",
      angle: "Một store và một API không còn đủ, và tiền tố ngắn dồn tải vào vài key.",
      points: [
        {
          t: "CDN và cache trình duyệt giữ gợi ý chung theo tiền tố vài phút.",
          why: "Tiền tố ngắn được rất nhiều người gõ giống nhau nên tỉ lệ trúng cao, phần lớn tải không chạm tới API. Xem Caching.",
        },
        {
          t: "Shard bảng theo tiền tố, chép nhiều replica cho shard chứa tiền tố nóng.",
          why: "Bảng chỉ đọc giữa hai lần build nên replica không có vấn đề nhất quán. Xem Sharding & Partitioning.",
        },
        {
          t: "Đặt trần độ dài tiền tố và ngưỡng tần suất tối thiểu để bảng vừa RAM.",
          why: "Mỗi query dài L sinh L tiền tố; cụm từ chỉ tìm một hai lần vừa tốn chỗ vừa dễ lộ thông tin cá nhân.",
        },
      ],
    },
    {
      title: "Build hỏng, stream chết, cache dồn",
      angle: "Giờ hỏi gợi ý còn hiện không khi đường cập nhật hay cache hỏng.",
      points: [
        {
          t: "Bảng có phiên bản; build ghi bản mới song song rồi mới đổi con trỏ, giữ bản cũ để quay lại.",
          why: "Build lỗi hay dữ liệu bẩn chỉ cần không bật bản mới. Kiểm số key và vài tiền tố mẫu trước khi bật.",
        },
        {
          t: "Trending và personal có deadline; trễ thì bỏ, chỉ trả phần chung.",
          why: "Hai nguồn phụ không được kéo p99 của cả request. Gợi ý thiếu trending vẫn tốt hơn không có gợi ý.",
        },
        {
          t: "Đổi phiên bản bảng không xoá cache đồng loạt; để TTL tự trôi.",
          why: "Xoá hết cache một lúc dồn mọi tiền tố về API cùng lúc như cache stampede.",
        },
      ],
    },
    {
      title: "Không gợi ý điều xấu, không lộ riêng tư",
      angle: "Gợi ý hiện cho người chưa hỏi, nên sai một mục là sai trước hàng triệu người.",
      points: [
        {
          t: "Blocklist lọc ở cả build và đọc; TTL cache là trần thời gian gỡ, purge cho ca khẩn.",
          why: "Lọc lúc build giữ bảng sạch, lọc lúc đọc chặn cụm từ bị báo giữa hai lần build. Với `s-maxage=300`, bản cũ trong CDN sống tối đa 5 phút, vừa với NFR \"vài phút\"; purge chỉ cần khi không chờ nổi chừng đó.",
        },
        {
          t: "Phần cá nhân đi request riêng với `Cache-Control: private`.",
          why: "`private` chỉ cho lưu ở cache riêng như trình duyệt (https://developer.mozilla.org/en-US/docs/Web/HTTP/Reference/Headers/Cache-Control). Trộn chung vào response chung thì CDN có thể trả lịch sử của người này cho người khác.",
        },
        {
          t: "Metric chính: p99 theo tầng, tỉ lệ trúng CDN, tuổi bảng đang phục vụ, tỉ lệ gợi ý được chọn.",
          why: "Tuổi bảng tăng nghĩa là build đang hỏng mà đường đọc vẫn khoẻ, nên không ai thấy nếu không đo.",
        },
      ],
    },
    {
      title: "Nhiều ngôn ngữ, ít RAM hơn",
      angle: "Hệ thống đã chạy: thêm locale, thêm tín hiệu xếp hạng, và bảng phình theo thời gian.",
      points: [
        {
          t: "Tách bảng theo locale, chuẩn hoá riêng cho từng ngôn ngữ.",
          why: "Người Việt hay gõ không dấu, nên \"dien thoai\" phải ra cùng gợi ý với \"điện thoại\"; quy tắc chuẩn hoá đó không áp được cho ngôn ngữ khác. Tách theo locale cũng giữ mỗi bảng nhỏ và cụm từ của nước này không chen vào gợi ý nước kia.",
        },
        {
          t: "Thêm tín hiệu xếp hạng như tỉ lệ được chọn, đo bằng A/B test trước khi bật.",
          why: "Tần suất tìm không nói gợi ý nào hữu ích. Đổi xếp hạng cần metric offline và online. Xem Search Relevance & Ranking Metrics.",
        },
        {
          t: "Gom cụm từ đuôi dài ra khỏi bảng RAM, đọc từ tiền tố cắt ngắn rồi lọc.",
          why: "Phần lớn key là tiền tố dài ít ai gõ; đổi chút độ đầy đủ ở đuôi lấy RAM.",
        },
      ],
    },
  ],
});
