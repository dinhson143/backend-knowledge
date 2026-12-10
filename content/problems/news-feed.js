BK.problem({
  id: "news-feed",
  level: 2,
  title: "News Feed (Facebook)",
  hi: "fb-news-feed",
  summary: "Đọc feed trong < 500ms cho 2 tỷ user; xử lý celebrity có hàng trăm triệu follower.",
  topics: ["kafka", "pattern-scaling-reads", "pattern-scaling-writes", "queue", "caching", "outbox-cdc"],
  fr: ["Đăng bài", "Follow người khác", "Xem feed (bài của người mình follow, mới nhất trước), pagination"],
  nfr: [
    {
      t: "Feed load < 500ms",
      why: "Feed là màn hình đầu tiên khi mở app, chậm là user rời đi. Phải precompute feed vào cache, đọc chỉ còn một lần lấy list.",
    },
    {
      t: "Bài mới hiện trong feed trong ~1 phút (eventual consistency)",
      why: "User không cần bài hiện tức thì. Nhờ đó fan-out chạy bất đồng bộ qua Kafka thay vì trong request đăng bài.",
    },
    {
      t: "2B user",
      why: "Post, follow, feed đều phải phân tán và scale ngang. Dẫn tới DynamoDB, Redis cluster và worker scale theo partition Kafka.",
    },
    {
      t: "Follow không giới hạn (celebrity)",
      why: "Celebrity 100M follower thì một bài là 100M lần ghi cache. Sinh ra mô hình hybrid: bài celebrity được kéo lúc đọc.",
    },
  ],
  capacity: "Đọc feed rất nhiều; một bài của celebrity có thể phải tới 100M feed → không fan-out ngây thơ được.",
  entities: ["User", "Follow", "Post", "Feed"],
  api: ["POST /posts { content }", "PUT /users/{id}/followers", "GET /feed?cursor&limit → posts + nextCursor"],
  hldWhy: [
    "**Post Service** lưu bài rồi đẩy event vào **Kafka**, để Fan-out Worker phát bài phía sau vì đăng bài phải nhanh.",
    "**Feed Cache** giữ sẵn list post id, nên mở feed không cần JOIN.",
    "**Posts DB** dùng DynamoDB vì chủ yếu get theo `postId` ở quy mô 2B user.",
    "**Follow DB** tách riêng cho worker quét follower và Feed Service lấy celebrity để merge.",
  ],
  hld: {
    id: "hld-news-feed",
    title: "HLD — News Feed",
    h: 380,
    scenario: "Fan-out on write cho user thường (precompute feed trong Redis), fan-out on read cho celebrity.",
    context: "Post Service chỉ lưu bài và phát event; Fan-out Worker đẩy post id vào sorted set `feed:<userId>` (score = thời điểm đăng) của từng follower. Để ý số feed đã có bài dưới Feed Cache và worker fan-out hay bỏ qua.",
    nodes: [
      { id: "author", x: 80, y: 80, label: "Author" },
      { id: "reader", x: 80, y: 300, label: "Reader" },
      { id: "post", x: 270, y: 80, label: "Post Service" },
      { id: "feed", x: 270, y: 300, label: "Feed Service" },
      { id: "kafka", x: 480, y: 80, label: "Kafka" },
      { id: "worker", x: 690, y: 80, label: "Fan-out Worker", w: 150 },
      { id: "posts", x: 480, y: 200, label: "Posts DB", s: "DynamoDB" },
      { id: "follows", x: 690, y: 200, label: "Follow DB" },
      { id: "cache", x: 480, y: 320, label: "Feed Cache", s: "Redis" },
    ],
    links: [
      ["author", "post"],
      ["reader", "feed"],
      ["post", "posts"],
      ["post", "kafka"],
      ["kafka", "worker"],
      ["worker", "follows"],
      ["worker", "cache"],
      ["feed", "cache"],
      ["feed", "posts"],
    ],
    variants: [
      {
        name: "Đăng bài (fan-out on write)",
        steps: [
          {
            note: "Author đăng bài; lưu vào Posts DB.",
            msgs: [
              ["author", "post", "POST /posts"],
              ["post", "posts", "PUT post#88"],
              ["post", "author", "201", "ok"],
            ],
            set: { posts: "post#88" },
            detail: "Author nhận **201** sau một lần ghi DB, không chờ 500 lần ghi Redis cho follower. Bài đã bền nhưng **chưa nằm trong feed của ai**.",
          },
          {
            note: "Phát event vào Kafka, fan-out chạy **bất đồng bộ**.",
            msgs: [["post", "kafka", "PostCreated #88"], ["kafka", "worker", "#88"]],
            detail: "Worker chết thì event vẫn trong log, worker mới đọc tiếp từ offset nên không mất bài; follower thấy trễ vài giây (**eventual consistency**). Ghi DB và publish là hai bước tách rời, nên muốn không lệch khi crash thì dùng **outbox pattern** hoặc DynamoDB Streams. Xem Outbox & CDC.",
          },
          {
            note: "Worker lấy danh sách follower.",
            msgs: [["worker", "follows", "followers(author)"], ["follows", "worker", "500 users", "ok"]],
            detail: "Bảng follow cần index theo `followee_id`, chiều ngược với \"tôi follow ai\", nên thường lưu cả hai chiều. Author nhiều follower thì đọc theo trang.",
          },
          {
            note: "Đẩy post id vào **feed precomputed** của từng follower.",
            msgs: [
              {
                par: [
                  ["worker", "cache", "ZADD feed:u1", "ok"],
                  ["worker", "cache", "ZADD feed:u2", "ok"],
                  ["worker", "cache", "… ×500", "ok"],
                ],
              },
            ],
            set: { cache: "500 feed có post#88" },
            lesson: "Fan-out on write: tốn công lúc ghi, đổi lại đọc feed cực nhanh.",
            detail: "Sorted set chỉ chứa **post id** nên sửa bài không phải cập nhật 500 chỗ; kèm `ZREMRANGEBYRANK feed:uX 0 -801` để giữ 800 id mới nhất. Đọc feed nhiều hơn đăng bài hàng trăm lần nên dồn công sang lúc ghi là đáng.",
          },
        ],
      },
      {
        name: "Đọc feed",
        steps: [
          {
            note: "Reader mở app.",
            msgs: [["reader", "feed", "GET /feed?limit=20"]],
            detail: "Feed Service stateless nên instance nào cũng xử lý được. Danh sách post id đã được dựng sẵn trong Redis lúc fan-out, nên bước này không phải hỏi bài của từng người reader follow.",
          },
          {
            note: "Lấy 20 post id từ feed precomputed.",
            msgs: [["feed", "cache", "ZRANGE feed:reader REV"], ["cache", "feed", "[88, 85, 71…]", "ok"]],
            detail: "`ZRANGE feed:reader +inf -inf BYSCORE REV LIMIT 0 20` chạy dưới 1ms vì id đã sắp theo timestamp. Không precompute thì phải query bài của hàng trăm người rồi merge-sort ngay trên đường nóng.",
          },
          {
            note: "Batch-get nội dung bài, trả kèm **cursor** cho trang sau.",
            msgs: [
              ["feed", "posts", "BatchGet 20"],
              ["posts", "feed", "posts", "ok"],
              ["feed", "reader", "200 + cursor", "ok"],
            ],
            lesson: "Đọc feed là 1 lần đọc list + 1 batch get, thường < 100ms.",
            detail: "Một `BatchGet` 20 key (DynamoDB cho tối đa 100), cursor là score của bài cuối, đọc tiếp bằng `ZRANGE feed:reader (<ts_cuối> -inf BYSCORE REV LIMIT 0 20` nên bài mới chèn đầu không làm lặp bài. Nhiều bài trùng score thì cursor cần thêm post id để không sót; bài đã xoá thì batch get không trả về, Feed Service lọc bỏ.",
          },
        ],
      },
      {
        name: "Celebrity (hybrid)",
        steps: [
          {
            note: "Celebrity có 100M follower: fan-out on write sẽ tạo **100M lần ghi** cho một bài.",
            set: { author: "Celebrity · 100M follower" },
            msgs: [
              ["author", "post", "POST /posts"],
              ["post", "posts", "PUT post#90"],
              ["post", "kafka", "PostCreated #90"],
              ["kafka", "worker", "#90"],
            ],
            detail: "Giả sử đạt 1M lệnh/s thì **100M lần ZADD** vẫn mất gần 2 phút, chiếm hết worker và Redis, kéo trễ feed mọi người. Phần lớn 100M người đó không mở app trong ngày nên đa số lần ghi là phí.",
          },
          {
            note: "Worker thấy cờ `celebrity` nên **bỏ qua fan-out**.",
            set: { worker: "skip: celebrity" },
            detail: "Cờ đặt khi follower vượt ngưỡng (ví dụ 1M), `post#90` chỉ nằm ở Posts DB. Ngưỡng thấp quá thì merge lúc đọc nhiều, cao quá thì vẫn có đợt fan-out khổng lồ.",
          },
          {
            note: "Lúc đọc: lấy feed precomputed **và** bài mới của các celebrity reader follow, rồi merge.",
            msgs: [
              ["reader", "feed", "GET /feed"],
              { par: [["feed", "cache", "ZRANGE feed"], ["feed", "posts", "posts của celeb"]] },
              { par: [["cache", "feed", "ids", "ok"], ["posts", "feed", "post#90", "ok"]] },
              ["feed", "reader", "merged feed", "ok"],
            ],
            lesson: "Hybrid: user thường fan-out on write, celebrity fan-out on read.",
            detail: "Hai query chạy **song song** rồi merge theo timestamp; query bài celebrity cần index theo authorId + thời gian. Mỗi user chỉ follow vài chục celebrity, và bài của họ được đọc rất nhiều nên cache hiệu quả.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Fan-out on write hay on read?",
      bad: "JOIN follow + posts mỗi lần mở feed.",
      good: "Precompute feed (fan-out on write) bằng worker bất đồng bộ.",
      great: "Hybrid: fan-out on write cho user thường, on read cho celebrity; bỏ qua follower lâu không hoạt động.",
      why: {
        bad: "Mỗi lần mở feed JOIN follow (có thể hàng nghìn người) với posts rồi sort. Query nặng chạy hàng tỷ lần mỗi ngày, không thể dưới 500ms.",
        good: "Đọc feed còn một lần đọc list, nhanh và rẻ. Nhưng một bài của celebrity 100M follower chiếm hết worker và Redis vài phút, kéo trễ feed của mọi người vượt mức 1 phút.",
        great: "Phần lớn lượt ghi phí đến từ bài celebrity (100M lần ghi cho một bài) và feed của người không mở app. Kéo bài celebrity lúc đọc chỉ thêm một query chạy song song, vì mỗi người follow vài chục celebrity, nên feed vẫn dưới 500ms; feed của người ngủ đông được dựng lại khi họ quay lại. Xem Fan-out on Write & Fan-out on Read.",
      },
    },
    {
      q: "Một bài viral bị đọc hàng triệu lần?",
      bad: "Đọc thẳng Posts DB.",
      good: "Cache post trong Redis.",
      great: "Cache post, thêm key salting cho hot key để rải tải đọc ra nhiều node.",
      why: {
        bad: "Mọi lượt xem chạm cùng một item, nên dồn vào một partition và vượt giới hạn 3.000 read unit mỗi giây của partition đó (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
        good: "Redis hấp thụ phần lớn lượt đọc. Nhưng `post:88` vẫn nằm trên một node, node đó nghẽn khi bài viral (hot key).",
        great: "Ghi N bản `post:88#1..N` rơi vào N node khác nhau, client chọn ngẫu nhiên một bản nên tải đọc chia đều. Bài đã đăng ít khi sửa nên N bản dễ giữ nhất quán. Xem Hot Key & Data Skew.",
      },
    },
    {
      q: "Pagination cho feed?",
      bad: "OFFSET/LIMIT.",
      good: "Cursor theo timestamp.",
      great: "Cursor theo (timestamp, postId), postId làm tie-breaker khi trùng timestamp.",
      why: {
        bad: "`OFFSET n` đọc rồi bỏ n row nên trang càng sâu càng chậm. Bài mới chèn đầu đẩy mọi bài xuống, nên trang sau lặp lại bài đã xem. Xem API Design.",
        good: "`WHERE ts < cursor` dùng index nên mọi trang nhanh như nhau, không lệch khi có bài mới. Nhưng nhiều bài cùng timestamp thì trùng hoặc sót ở ranh giới trang.",
        great: "Cặp `(timestamp, postId)` duy nhất và có thứ tự toàn phần nên không trùng không sót. So sánh tuple vẫn dùng được composite index.",
      },
    },
  ],
  sims: ["queue", "outbox"],
  tiers: [
    {
      title: "Đăng bài và xem feed",
      angle: "Thiết kế tối thiểu: feed dựng sẵn thành danh sách post id mỗi user.",
      points: [
        "Posts DB lưu bài; bảng follow lưu cả hai chiều (ai follow tôi, tôi follow ai).",
        {
          t: "Mỗi user có một sorted set post id, điểm là thời điểm đăng.",
          why: "Chỉ lưu id nên sửa hoặc xoá bài không phải cập nhật nhiều feed. Đọc feed là một lần lấy list rồi batch-get nội dung.",
        },
        "Follow ai đó mới thì chép vài bài gần nhất của họ vào feed (backfill), để bài cũ của họ không bị thiếu.",
      ],
    },
    {
      title: "Hàng trăm triệu feed phải dựng",
      angle: "Từ đúng sang nhanh: chi phí fan-out thành vấn đề chính, không phải chi phí đọc.",
      points: [
        {
          t: "Chia danh sách follower thành các job nhỏ trên Kafka, mỗi job vài trăm user.",
          why: "Một tác giả nhiều follower không giữ chết một worker, và các job chạy song song trên nhiều partition. Job nhỏ cũng retry rẻ hơn khi lỗi.",
        },
        {
          t: "Worker gom nhiều `ZADD` vào một pipeline gửi cùng lúc.",
          why: "Pipelining gửi nhiều lệnh rồi mới đọc trả lời, nên chỉ tốn một round trip và một lần `read()`/`write()` cho cả lô thay vì mỗi lệnh một lần (https://redis.io/docs/latest/develop/using-commands/pipelining/).",
        },
        "Chỉ giữ feed trong cache cho user hoạt động gần đây; feed của người ngủ đông hết hạn.",
        "Shard Redis theo `userId`; một feed không bao giờ phải nằm trên hai node.",
      ],
    },
    {
      title: "Worker chết, cache mất",
      angle: "Từ nhanh sang bền: feed là dữ liệu dẫn xuất nên phải dựng lại được.",
      points: [
        {
          t: "Fan-out chạy at-least-once; chạy lại cùng một bài không làm feed sai.",
          why: "`ZADD` với member đã có chỉ cập nhật điểm, nên feed không có bài trùng (https://redis.io/docs/latest/commands/zadd/). Vì thế worker retry hoặc event gửi lại đều vô hại.",
        },
        {
          t: "Feed cache mất thì dựng lại từ Posts DB và bảng follow, có giới hạn tốc độ.",
          why: "Cache là bản sao tính được nên mất không mất dữ liệu. Giới hạn tốc độ dựng lại để một lần Redis restart không kéo sập Posts DB.",
        },
        "Event lỗi lặp lại sang dead-letter topic để không chặn partition.",
        "Dùng outbox hoặc DynamoDB Streams để lưu bài và phát event không lệch nhau khi crash.",
      ],
    },
    {
      title: "Chặn, xoá bài và spam",
      angle: "Từ bền sang an toàn: feed dựng sẵn chứa id mà quyền xem có thể đã đổi sau đó.",
      points: [
        {
          t: "Lọc quyền xem lúc đọc: chặn, bài riêng tư và bài đã xoá bị bỏ khỏi kết quả.",
          why: "Feed đã dựng sẵn không biết chuyện chặn hoặc xoá xảy ra sau. Lọc ngay sau batch-get nên quyền mới có hiệu lực tức thì mà không phải sửa nhiều feed.",
        },
        "Giới hạn tốc độ đăng bài và follow theo user để bot không làm phình fan-out.",
        {
          t: "Đo độ trễ fan-out từ lúc có event đến lúc bài vào feed, đặt cảnh báo theo mục tiêu 1 phút.",
          why: "Đây chính là SLO của yêu cầu eventual consistency. Consumer lag của Kafka là tín hiệu sớm trước khi người dùng thấy feed chậm.",
        },
      ],
    },
    {
      title: "Xếp hạng và chi phí RAM",
      angle: "Từ an toàn sang tiến hoá: feed không còn theo thời gian thuần và RAM là khoản tốn nhất.",
      points: [
        {
          t: "Chuyển sang xếp hạng: feed lưu danh sách ứng viên, rerank lúc đọc bằng điểm tính theo user.",
          why: "Cursor phải dùng thứ tự rerank thay vì timestamp, và phân trang cần giữ cố định tập ứng viên trong phiên. Phần lưu feed không đổi nên fan-out cũ dùng lại được.",
        },
        "Giữ vài trăm id mỗi feed; phần xa hơn dựng lại theo yêu cầu từ Posts DB.",
        "Media nằm ở object storage và CDN; Posts DB chỉ giữ metadata và đường dẫn.",
        {
          t: "Ngưỡng celebrity chỉnh theo dữ liệu đo: chi phí fan-out so với chi phí gộp lúc đọc.",
          why: "Ngưỡng thấp làm đọc phải gộp nhiều nguồn, ngưỡng cao làm fan-out quá lớn. Đo độ trễ đọc và số lần ghi mỗi bài rồi mới dời ngưỡng.",
        },
      ],
    },
  ],
});
