BK.problem({
  id: "post-search",
  level: 3,
  title: "Tìm kiếm bài đăng (FB Post Search)",
  hi: "fb-post-search",
  summary: "Tự xây inverted index cho hàng nghìn tỷ bài đăng, sắp theo thời gian hoặc lượt thích, trong khi lượt like ghi gấp mười lần bài mới.",
  topics: ["search", "redis", "sharding", "kafka", "pattern-scaling-writes", "caching", "id-generation"],
  fr: [
    "Người dùng đăng bài và like bài",
    "Tìm bài theo một hoặc vài từ khoá",
    "Sắp kết quả theo thời gian (mới nhất) hoặc theo lượt thích",
    "Ngoài phạm vi: tìm mờ, cá nhân hoá, lọc quyền riêng tư; không dùng Elasticsearch hay full-text index có sẵn",
  ],
  nfr: [
    {
      t: "Trung vị độ trễ tìm kiếm dưới 500ms",
      why: "Không được sắp hàng triệu bài lúc truy vấn. Index phải giữ sẵn thứ tự thời gian và thứ tự lượt thích để chỉ đọc phần đầu danh sách.",
    },
    {
      t: "Bài mới tìm thấy được trong khoảng 1 phút",
      why: "Một phút cho phép index bất đồng bộ qua queue thay vì ghi index trong request đăng bài. Độ trễ consumer của indexer trở thành chỉ số cần cảnh báo.",
    },
    {
      t: "Mọi bài đều tìm được, kể cả bài cũ và ít like",
      why: "Chỉ giữ top bài mỗi từ khoá trong RAM là vi phạm yêu cầu này. Phần đuôi dài phải nằm ở tầng lưu trữ rẻ hơn nhưng vẫn đọc được.",
    },
    {
      t: "Ghi nặng: like gấp 10 lần bài mới",
      why: "Mỗi like đổi thứ hạng của bài trong index của mọi từ khoá trong bài. Thiết kế đường like quyết định chi phí cả hệ thống, không phải đường tìm.",
    },
    {
      t: "Availability hơn consistency: lượt thích lệch vài phút vẫn chấp nhận",
      why: "Người tìm không phân biệt được 1.020 với 1.024 like. Nhờ vậy được phép gom like theo lô và chỉ cập nhật index khi số like vượt mốc.",
    },
  ],
  capacity: "Giả định 1 tỷ user, mỗi người 1 bài, 10 like và 1 lần tìm mỗi ngày. Bài mới: 1 tỷ / 86.400 s ≈ 11.600/s; like ≈ 116.000/s; tìm ≈ 11.600/s. Sau 10 năm: 1 tỷ × 3.650 ngày ≈ 3,65 nghìn tỷ bài × 1 KB ≈ 3,65 PB văn bản. Index: mỗi bài ~20 từ khoá × 8 byte ID ≈ 160 byte mỗi thứ tự, hai thứ tự (thời gian, like) ≈ 3,65 nghìn tỷ × 320 byte ≈ 1,2 PB, nên không thể giữ hết trong RAM. Nếu mỗi like cập nhật cả 20 từ khoá thì index phải chịu 116.000 × 20 ≈ 2,3 triệu lệnh ghi/s.",
  entities: ["Post (post_id có thời gian, author, text, keywords)", "Like (user_id, post_id)", "LikeCount (post_id, count)", "KeywordIndex (keyword → post_id theo thời gian, theo like)"],
  api: [
    "POST /posts { text } → 201 { post_id }",
    "PUT /posts/{id}/likes → 204 (gọi lặp vẫn một like)",
    "GET /search?q=redis+cache&sort=recent|likes&cursor= → { posts, next_cursor }",
  ],
  hldWhy: [
    "**Post Service** và **Like Service** chỉ ghi nguồn sự thật rồi phát event vào Kafka, không chạm index trong request.",
    "**Kafka** chia partition theo `post_id` để mọi event của một bài đi theo thứ tự tới cùng một indexer.",
    "**Indexer** tách từ khoá, ghi hai sorted set mỗi từ khoá (theo thời gian và theo like) và chỉ đẩy điểm like khi vượt mốc.",
    "**Index Redis** giữ phần đầu nóng của mỗi danh sách; **Blob cold** giữ phần đuôi để bài cũ vẫn tìm được.",
    "**Search Service** đọc cache kết quả TTL ngắn, rồi index, và xếp lại ứng viên bằng số like chính xác.",
  ],
  hld: {
    id: "hld-post-search",
    title: "HLD — Tìm kiếm bài đăng",
    h: 400,
    scenario: "Bài và like đi qua Kafka tới indexer; Search Service đọc index nóng trong Redis, đuôi dài ở blob.",
    context: "Hai thứ tự cho mỗi từ khoá: `kw:time` và `kw:likes`. Để ý indexer bỏ qua phần lớn like và chỉ ghi khi số like vượt mốc lũy thừa của 2.",
    nodes: [
      { id: "client", x: 80, y: 200, label: "Client" },
      { id: "post", x: 270, y: 60, label: "Post Service", s: "posts DB" },
      { id: "like", x: 270, y: 200, label: "Like Service", s: "đếm chính xác" },
      { id: "search", x: 270, y: 340, label: "Search Service" },
      { id: "kafka", x: 480, y: 130, label: "Kafka", s: "key = post_id" },
      { id: "cache", x: 480, y: 340, label: "Result cache", s: "TTL 30s" },
      { id: "indexer", x: 690, y: 60, label: "Indexer" },
      { id: "index", x: 690, y: 200, label: "Index Redis", s: "trống" },
      { id: "cold", x: 690, y: 340, label: "Blob cold", s: "segment theo tháng" },
    ],
    links: [
      ["client", "post"],
      ["client", "like"],
      ["client", "search"],
      ["post", "kafka"],
      ["like", "kafka"],
      ["kafka", "indexer"],
      ["indexer", "index"],
      ["indexer", "cold"],
      ["search", "cache"],
      ["search", "index"],
      ["search", "cold"],
      ["search", "like"],
    ],
    variants: [
      {
        name: "Bài mới và tìm theo thời gian",
        steps: [
          {
            note: "Đăng bài: lưu DB với **ID có thời gian**, rồi phát event `PostCreated`.",
            msgs: [["client", "post", "POST /posts"], ["post", "kafka", "PostCreated 42"], ["post", "client", "201", "ok"]],
            detail: "ID kiểu Snowflake chứa timestamp ở các bit cao, nên sắp theo ID gần như sắp theo thời gian. Request trả về ngay sau khi DB lưu; index cập nhật bất đồng bộ trong giới hạn 1 phút.",
          },
          {
            note: "Indexer tách từ khoá và **ZADD** bài vào `kw:time` của từng từ.",
            msgs: [["kafka", "indexer", "PostCreated 42"], ["indexer", "index", "ZADD redis:time ts 42", "ok"]],
            set: { indexer: "\"redis và cache\" → redis, cache", index: "redis:time [42, …]" },
            detail: "Bỏ stopword (từ chức năng có ở gần như mọi bài, như \"và\", \"là\") để không sinh danh sách khổng lồ vô dụng. Dùng sorted set với điểm là thời gian thay vì list, nên replay event chỉ ghi đè cùng giá trị chứ không thêm bản trùng.",
          },
          {
            note: "Định kỳ dồn phần đuôi xuống **Blob cold** rồi cắt Redis còn phần đầu nóng.",
            msgs: [["indexer", "cold", "ghi segment 2026-11"], ["indexer", "index", "ZREMRANGEBYRANK", "ok"]],
            set: { cold: "redis: segment 2026-11", index: "redis:time 10.000 bài mới nhất" },
            detail: "Segment là file bất biến chứa danh sách ID của một từ khoá trong một khoảng thời gian. Redis chỉ cần giữ đủ cho vài trang đầu, phần lớn RAM được giải phóng.",
          },
          {
            note: "Tìm `redis` mới nhất: cache **MISS**, đọc 25 phần tử đầu của `redis:time`.",
            msgs: [
              ["client", "search", "GET /search?q=redis&sort=recent"],
              ["search", "cache", "GET", "err"],
              ["search", "index", "ZRANGE redis:time 0 24 REV"],
              ["index", "search", "25 post_id", "ok"],
              ["search", "cache", "SET TTL 30s", "ok"],
            ],
            set: { cache: "redis|recent đã cache" },
            detail: "Đọc phần đầu sorted set tốn O(log N + 25), không phụ thuộc từ khoá có bao nhiêu bài. Cache TTL ngắn gánh các từ khoá nóng mà vẫn giữ lời hứa bài mới hiện trong 1 phút.",
          },
          {
            note: "Cuộn quá phần nóng: cursor chuyển sang đọc **segment** ở Blob cold.",
            msgs: [["search", "cold", "đọc segment trước cursor"], ["cold", "search", "post_id cũ hơn", "ok"], ["search", "client", "trang kế", "ok"]],
            good: ["cold"],
            lesson: "Redis giữ phần đầu nóng, blob giữ toàn bộ đuôi: nhanh cho trang đầu và vẫn tìm được mọi bài.",
            detail: "Cursor mang post_id cuối cùng đã trả nên trang sau không trùng khi bài mới chen vào đầu. Trang sâu chậm hơn vài trăm ms là chấp nhận được vì rất ít người cuộn tới đó.",
          },
        ],
      },
      {
        name: "Like và sắp theo lượt thích",
        steps: [
          {
            note: "Like: Like Service ghi **(user, post) duy nhất**, tăng bộ đếm chính xác, phát event.",
            msgs: [["client", "like", "PUT /posts/42/likes"], ["like", "kafka", "Liked 42 (count=64)"], ["like", "client", "204", "ok"]],
            set: { like: "post 42: 64 like" },
            detail: "Unique key (user_id, post_id) chặn một người like hai lần khi client gửi lặp. Event mang luôn số like mới để indexer không phải đọc lại.",
          },
          {
            note: "Indexer chỉ đẩy điểm khi số like **vượt mốc lũy thừa của 2**; like giữa hai mốc bị bỏ qua.",
            msgs: [["kafka", "indexer", "Liked 42 ×64"]],
            set: { indexer: "post 42: 63 → 64, vượt mốc" },
            detail: "Bài có N like chỉ gây khoảng log₂ N lần cập nhật index: bài 1 triệu like tốn ~20 lần thay vì 1 triệu. Partition theo post_id nên một indexer thấy đủ thứ tự like của một bài.",
          },
          {
            note: "Ghi `kw:likes` của mọi từ khoá trong bài bằng **ZADD GT**, rồi cắt còn top K.",
            msgs: [["indexer", "index", "ZADD redis:likes GT 64 42", "ok"], ["indexer", "index", "ZREMRANGEBYRANK giữ top K", "ok"]],
            set: { index: "redis:likes [… 42:64 …]" },
            detail: "`GT` chỉ nâng điểm, không hạ, nhưng vẫn thêm bài chưa có; nhờ vậy bài đang lên được nhận vào ở mốc kế tiếp (https://redis.io/docs/latest/commands/zadd/). Sau đó cắt theo rank để mỗi từ khoá chỉ giữ top K bài nhiều like nhất.",
          },
          {
            note: "Tìm theo like: lấy **100 ứng viên** từ `kw:likes`, đọc số like chính xác, xếp lại.",
            msgs: [
              ["client", "search", "GET /search?q=redis&sort=likes"],
              ["search", "index", "ZRANGE redis:likes 0 99 REV"],
              ["index", "search", "100 ứng viên", "ok"],
              ["search", "like", "MGET count × 100"],
              ["like", "search", "số chính xác", "ok"],
            ],
            detail: "Điểm trong index chỉ là mốc gần đúng (64 có thể là 64 tới 127 like). Xếp lại 100 ứng viên bằng số thật cho top 25 gần đúng; bài cùng mốc nằm ngoài 100 ứng viên có thể bị sót.",
          },
          {
            note: "Trả top 25 và lưu cache với **TTL dưới 1 phút**.",
            msgs: [["search", "cache", "SET TTL 30s", "ok"], ["search", "client", "top 25", "ok"]],
            set: { cache: "redis|likes đã cache" },
            good: ["index"],
            lesson: "Index lưu thứ hạng gần đúng, ghi thưa; số chính xác chỉ đọc lúc xếp lại khoảng 100 ứng viên.",
            detail: "Cách này đổi 2,3 triệu lệnh ghi index mỗi giây thành một phần nhỏ, đổi lại thứ tự giữa hai bài cùng mốc có thể lệch tới lúc xếp lại. Xem Scaling Writes.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Cấu trúc index nào cho tìm theo từ khoá và sắp theo thời gian hay lượt thích?",
      bad: "`SELECT … WHERE text LIKE '%redis%' ORDER BY likes` trên bảng posts.",
      good: "Inverted index từ khoá → danh sách post_id, sắp kết quả lúc truy vấn.",
      great: "Mỗi từ khoá có hai sorted set giữ sẵn thứ tự: điểm thời gian và điểm like; truy vấn chỉ đọc phần đầu.",
      why: {
        bad: "`LIKE` có `%` ở đầu không dùng được B-tree index, nên quét toàn bộ hàng nghìn tỷ dòng. Không có cách nào đạt 500ms ở quy mô này.",
        good: "Tra từ khoá ra danh sách là O(1), nhưng từ phổ biến có hàng trăm triệu bài. Sắp lại cả danh sách theo like ở mỗi truy vấn vượt xa ngân sách độ trễ.",
        great: "Sorted set giữ phần tử theo điểm: ghi O(log N), `ZRANGE … REV` đọc top M tốn O(log N + M) (https://redis.io/docs/latest/commands/zrange/). Giá phải trả là ghi hai lần mỗi từ khoá và phải giữ điểm like đủ mới.",
      },
    },
    {
      q: "116.000 like/s, mỗi like đổi thứ hạng trên ~20 từ khoá: xử lý sao?",
      bad: "Like Service gọi `ZINCRBY` đồng bộ trên mọi từ khoá của bài trong request like.",
      good: "Đẩy like qua Kafka theo `post_id`, indexer gom theo cửa sổ vài giây rồi cập nhật một lần.",
      great: "Index chỉ nhận điểm khi số like vượt mốc lũy thừa của 2; lúc tìm thì xếp lại ứng viên bằng số like chính xác.",
      why: {
        bad: "2,3 triệu lệnh ghi/s dồn vào index và request like chờ theo. Bài viral dồn hết vào vài shard của từ khoá nóng.",
        good: "Gom lô biến nghìn like của một bài thành một lệnh ghi. Nhưng bài phổ biến vẫn ghi lại mỗi cửa sổ, nên tổng lệnh ghi vẫn tăng theo số bài đang được like.",
        great: "Bài N like chỉ gây ~log₂ N lần cập nhật index. Event cùng key vào cùng partition và được đọc đúng thứ tự (https://kafka.apache.org/intro), nên mốc không bị đếm ngược.",
      },
    },
    {
      q: "Chia index lên nhiều node thế nào?",
      bad: "Một Redis lớn chứa tất cả.",
      good: "Shard theo hash từ khoá: mỗi từ khoá nằm trọn một shard, truy vấn một từ chỉ chạm một shard.",
      great: "Shard theo từ khoá, thêm replica đọc cho từ khoá nóng, và giao các phép giao nhiều từ cho Search Service thay vì Redis.",
      why: {
        bad: "Index đầy đủ cỡ petabyte, vượt xa RAM một máy. Một node chết là mất toàn bộ tìm kiếm.",
        good: "Ghi một bài chạm ~20 shard nhưng đọc một từ chỉ chạm một shard. Điểm yếu là từ khoá nóng, như tên một sự kiện lớn, dồn cả lượng đọc lẫn ghi vào một shard, và truy vấn nhiều từ phải giao các danh sách nằm ở nhiều shard khác nhau.",
        great: "Redis Cluster chỉ chạy `ZINTERSTORE` khi mọi key cùng hash slot (https://redis.io/docs/latest/develop/using-commands/multi-key-operations/). Search Service lấy top vài nghìn mỗi từ rồi giao trong bộ nhớ; cache kết quả TTL ngắn gánh từ khoá nóng.",
      },
    },
    {
      q: "Tìm cụm từ như \"redis cluster\" thì sao?",
      bad: "Giao danh sách của `redis` và `cluster`, trả luôn kết quả.",
      good: "Giao hai danh sách rồi đọc văn bản bài để lọc bài có đúng cụm liền nhau.",
      great: "Index thêm bigram (cặp từ liền nhau) cho các cặp được tìm nhiều; cặp hiếm vẫn dùng giao rồi lọc.",
      why: {
        bad: "Bài chứa cả hai từ ở hai câu khác nhau vẫn khớp, nên kết quả sai nghĩa.",
        good: "Đúng nghĩa nhưng phải đọc văn bản của nhiều bài ứng viên. Hai từ phổ biến có giao rất lớn thì bước lọc vượt ngân sách độ trễ.",
        great: "Bigram biến cụm từ thành một lần tra như từ đơn. Index bigram cho mọi cặp làm số danh sách tăng mạnh, nên chỉ chọn cặp hay được tìm dựa trên log truy vấn.",
      },
    },
  ],
  sims: ["inverted-index"],
  tiers: [
    {
      title: "Inverted index tự xây",
      angle: "Thiết kế tối thiểu: một inverted index giữ sẵn hai thứ tự cho mỗi từ khoá.",
      points: [
        {
          t: "Post ID dạng Snowflake để thứ tự ID trùng thứ tự thời gian.",
          why: "Timestamp ở bit cao nên index theo thời gian không cần cột riêng. Xem Distributed ID Generation.",
        },
        "Tách từ khoá: chữ thường, bỏ dấu câu và stopword, lưu danh sách từ khoá cùng bài.",
        "Mỗi từ khoá có `kw:time` và `kw:likes`, đều là sorted set chứa post_id.",
        "Index bất đồng bộ qua queue; request đăng bài không chờ index.",
      ],
    },
    {
      title: "Like dồn dập, từ khoá nóng",
      angle: "Từ đúng sang chịu tải: giảm lệnh ghi like và chặn từ khoá nóng đè một shard.",
      points: [
        "Kafka partition theo `post_id`; indexer gom like và chỉ ghi khi vượt mốc lũy thừa của 2.",
        "Lúc tìm theo like, lấy khoảng 100 ứng viên rồi xếp lại bằng số like chính xác.",
        "Shard index theo hash từ khoá; thêm replica đọc cho shard chứa từ khoá nóng.",
        {
          t: "Cache kết quả theo `(query, sort, trang đầu)` với TTL dưới 1 phút.",
          why: "Phân bố truy vấn lệch mạnh nên ít từ khoá chiếm phần lớn lượt tìm. TTL ngắn hơn giới hạn độ tươi nên không phá lời hứa bài mới hiện trong 1 phút.",
        },
      ],
    },
    {
      title: "Indexer chết, Redis mất dữ liệu",
      angle: "Từ chịu tải sang chịu lỗi: index chỉ là bản dẫn xuất, luôn dựng lại được từ nguồn.",
      points: [
        {
          t: "Indexer commit offset Kafka sau khi ghi index, chấp nhận xử lý lặp.",
          why: "Crash giữa ghi và commit thì event chạy lại. `ZADD` cùng điểm cho cùng phần tử chỉ ghi đè, nên chạy lặp không sinh bản trùng.",
        },
        {
          t: "Điểm like ghi bằng `ZADD GT` để event cũ tới muộn không kéo điểm lùi.",
          why: "`GT` chỉ cập nhật phần tử đã có khi điểm mới lớn hơn, và có từ Redis 6.2 (https://redis.io/docs/latest/commands/zadd/). Replay cùng mốc không đổi gì nên ghi lặp an toàn.",
        },
        "Mất một shard Redis thì dựng lại phần nóng từ segment cold cộng replay Kafka từ mốc của segment cuối.",
        "Redis chết hẳn thì Search Service đọc thẳng segment cold, chậm hơn nhưng vẫn trả kết quả.",
      ],
    },
    {
      title: "Bài xoá, like ảo, độ tươi",
      angle: "Từ chịu lỗi sang an toàn và vận hành: kết quả không được lộ bài đã xoá, thứ hạng không bị bơm.",
      points: [
        {
          t: "Bài xoá vào tập tombstone; Search Service lọc tombstone trước khi trả.",
          why: "Tombstone là dấu đánh dấu bài đã xoá, giữ trong một tập nhỏ tra nhanh. Gỡ bài khỏi ~20 sorted set và các segment bất biến thì tốn kém và chậm. Lọc lúc đọc cho hiệu lực ngay, việc dọn index chạy nền sau.",
        },
        "Like dedupe theo `(user_id, post_id)` và rate limit theo tài khoản để bot không bơm thứ hạng.",
        {
          t: "Cảnh báo khi consumer lag của indexer vượt 1 phút.",
          why: "Consumer lag là khoảng cách giữa event mới nhất trong Kafka và event indexer đã xử lý, quy ra thời gian. Lag vượt 1 phút nghĩa là bài mới không còn tìm thấy được trong 1 phút như NFR đã hứa.",
        },
        "Giới hạn độ dài truy vấn và số từ khoá mỗi truy vấn để chặn truy vấn giao quá đắt.",
      ],
    },
    {
      title: "Petabyte index và từ khoá hiếm",
      angle: "Từ vận hành sang tiến hoá: index lớn hơn RAM cả cụm, chi phí phải theo tần suất tìm.",
      points: [
        "Redis chỉ giữ khoảng 10.000 phần tử đầu mỗi từ khoá; từ khoá nhiều tháng không ai tìm thì xuống hẳn cold.",
        {
          t: "Sắp theo like chỉ phục vụ top K bài mỗi từ khoá; cuộn sâu hơn thì quét segment cold rồi sắp.",
          why: "Segment cold xếp theo thời gian, nên sắp theo like ở phần đuôi phải đọc nhiều segment. Rất ít người cuộn quá vài trang kết quả theo like, nên trang sâu chậm là chấp nhận được.",
        },
        {
          t: "Segment cũ chuyển sang lớp lưu trữ rẻ hơn bằng lifecycle rule của object storage.",
          why: "S3 Lifecycle chuyển object sang storage class khác theo tuổi mà không cần code (https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html). Chọn lớp vẫn đọc được tức thì, vì bài cũ phải tìm được.",
        },
        "Thêm bigram theo log truy vấn thực, đo dung lượng tăng trước khi mở rộng.",
        "Khi cần cá nhân hoá hay tìm mờ thì cân nhắc chuyển sang search engine thay vì mở rộng index tự xây.",
      ],
    },
  ],
});
