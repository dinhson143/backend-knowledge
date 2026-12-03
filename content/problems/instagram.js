BK.problem({
  id: "instagram",
  level: 2,
  title: "Instagram",
  hi: "instagram",
  summary: "Đăng ảnh và video, follow, xem feed dưới 500ms; trọng tâm là đường đi của media và feed hybrid cho celebrity.",
  topics: ["pattern-blobs", "upload-resumable", "pattern-long-tasks", "cdn-cache-ops", "pattern-scaling-reads", "sec-file-upload", "caching"],
  fr: [
    "Đăng bài gồm ảnh hoặc video kèm caption",
    "Follow người khác",
    "Xem feed bài của người mình follow, mới nhất trước, có pagination",
  ],
  nfr: [
    {
      t: "Feed load < 500ms",
      why: "Feed là màn hình đầu tiên khi mở app. Precompute danh sách post id cho mỗi user nên đọc feed chỉ còn một lần lấy list và một batch get.",
    },
    {
      t: "Ảnh hiện nhanh trên mọi máy: ảnh tới 8 MB, video tới 4 GB",
      why: "Gửi ảnh gốc 8 MB cho ô feed rộng vài trăm pixel phí băng thông và chậm. Dẫn tới media pipeline tạo nhiều kích cỡ, phục vụ qua CDN.",
    },
    {
      t: "Bài mới vào feed follower trong vài chục giây (eventual consistency)",
      why: "Người đăng không cần follower thấy bài tức thì. Nhờ vậy xử lý ảnh và fan-out chạy async, request đăng bài trả lời ngay.",
    },
    {
      t: "500M DAU, có tài khoản hàng trăm triệu follower",
      why: "Fan-out on write cho một celebrity là hàng trăm triệu lần ghi mỗi bài. Dẫn tới feed hybrid: celebrity được kéo lúc đọc.",
    },
    {
      t: "Ảnh gốc đã upload xong không được mất",
      why: "Bản gốc là thứ duy nhất không tạo lại được. Các bản resize là dữ liệu dẫn xuất, mất thì chạy lại pipeline từ bản gốc.",
    },
  ],
  capacity: "Giả định 500M DAU, 100M bài/ngày ≈ 1.160 bài/s, peak ×3 ≈ 3.500/s. Giả định 90% bài là ảnh gốc 2 MB, 10% là video 20 MB: 180 TB + 200 TB ≈ 380 TB/ngày ingress ≈ 4,4 GB/s. Đọc feed: 500M × 10 lần mở/ngày = 5 tỷ/ngày ≈ 58.000/s, peak ×2 ≈ 116.000/s. Mỗi lần mở tải 20 ảnh: 100 tỷ request ảnh/ngày ≈ 1,16 triệu/s; ở 150 KB mỗi ảnh là ≈ 174 GB/s ≈ 1,4 Tbps, gần như toàn bộ phải trúng cache CDN. Fan-out: giả định trung bình 200 follower thì 100M × 200 = 20 tỷ lần ghi feed/ngày ≈ 230.000/s.",
  entities: [
    "User",
    "Follow (followerId, followeeId)",
    "Post (id, authorId, caption, status, createdAt)",
    "Media (id, postId, originalKey, variants[], status)",
    "Feed (userId → post id mới nhất)",
  ],
  api: [
    "POST /posts { caption, mediaCount } → { postId, uploads[{ mediaId, url }] }",
    "POST /posts/{id}/complete → 202 status=processing",
    "PUT /users/{id}/followers",
    "GET /feed?cursor&limit → posts (kèm URL ảnh theo kích cỡ) + nextCursor",
  ],
  hldWhy: [
    "**Post Service** tạo bài ở trạng thái `pending` và cấp presigned URL, nên byte ảnh đi thẳng lên **Blob Storage** mà không qua server ứng dụng.",
    "**Media Workers** nhận event từ Blob Storage, tạo các kích cỡ ảnh rồi đánh dấu bài `ready`, vì xử lý ảnh chậm và không được chặn request.",
    "**Fan-out Worker** chỉ phát bài đã `ready` vào **Feed Cache**, trừ tác giả celebrity được kéo lúc đọc.",
    "**Feed Service** đọc list post id từ Feed Cache, gộp bài celebrity, rồi trả metadata kèm URL ảnh trên CDN.",
    "**CDN** phục vụ ảnh gần người xem; key ảnh không bao giờ đổi nội dung nên cache được rất lâu.",
  ],
  hld: {
    id: "hld-instagram",
    title: "HLD — Instagram",
    h: 400,
    scenario: "Byte ảnh đi client → Blob Storage → Media Workers → CDN; backend chỉ giữ metadata, trạng thái bài và feed.",
    context: "Đường media (upload, resize) và đường feed (fan-out, đọc) tách nhau, nối bằng trạng thái bài `pending` rồi `ready`. Để ý fan-out chỉ chạy sau khi ảnh đã có đủ kích cỡ.",
    nodes: [
      { id: "author", x: 80, y: 70, label: "Người đăng" },
      { id: "viewer", x: 80, y: 330, label: "Người xem" },
      { id: "post", x: 270, y: 70, label: "Post Service" },
      { id: "blob", x: 470, y: 70, label: "Blob Storage", s: "S3" },
      { id: "media", x: 680, y: 70, label: "Media Workers", w: 150 },
      { id: "db", x: 470, y: 200, label: "Posts DB" },
      { id: "fanout", x: 680, y: 200, label: "Fan-out Worker", w: 150 },
      { id: "feed", x: 270, y: 330, label: "Feed Service" },
      { id: "cache", x: 470, y: 330, label: "Feed Cache", s: "Redis" },
      { id: "cdn", x: 680, y: 330, label: "CDN" },
    ],
    links: [
      ["author", "post"],
      ["author", "blob"],
      ["post", "db"],
      ["blob", "media"],
      ["media", "db"],
      ["media", "fanout"],
      ["fanout", "cache"],
      ["viewer", "feed"],
      ["feed", "cache"],
      ["feed", "db"],
      ["viewer", "cdn"],
      ["cdn", "blob"],
    ],
    variants: [
      {
        name: "Đăng ảnh",
        steps: [
          {
            note: "Tạo bài ở trạng thái `pending` và cấp presigned URL cho từng ảnh.",
            msgs: [
              ["author", "post", "POST /posts"],
              ["post", "db", "post#7 pending"],
              ["post", "author", "postId + url", "ok"],
            ],
            set: { db: "post#7 pending" },
            detail: "Bài có id ngay nên client retry `complete` an toàn. Presigned URL ký sẵn quyền `PUT` vào một key cụ thể và hết hạn sau vài phút (https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html).",
          },
          {
            note: "Client upload ảnh gốc **thẳng lên Blob Storage**.",
            msgs: [["author", "blob", "PUT originals/m#7"], ["blob", "author", "200", "ok"]],
            set: { blob: "gốc m#7" },
            detail: "Server ứng dụng không giữ kết nối hàng chục giây cho mỗi lần upload. Video lớn dùng multipart upload để rớt mạng chỉ gửi lại part hỏng.",
          },
          {
            note: "Blob Storage phát event; Media Workers tạo **các kích cỡ** ảnh.",
            msgs: [["blob", "media", "ObjectCreated m#7"], ["media", "blob", "PUT 150/640/1080", "ok"]],
            set: { media: "3 kích cỡ + WebP" },
            detail: "Event của S3 giao at-least-once nên worker phải idempotent: key đầu ra suy ra từ `mediaId`, chạy lại chỉ ghi đè cùng nội dung (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Video đi pipeline transcode riêng, lâu hơn.",
          },
          {
            note: "Đánh dấu bài `ready` rồi mới **fan-out** vào feed follower.",
            msgs: [
              ["media", "db", "post#7 ready"],
              ["media", "fanout", "PostReady #7"],
              { par: [["fanout", "cache", "ZADD feed:u1", "ok"], ["fanout", "cache", "… ×200", "ok"]] },
            ],
            set: { db: "post#7 ready", cache: "200 feed có post#7" },
            lesson: "Feed chỉ nhận bài đã có ảnh, nên không ai thấy bài với ảnh hỏng.",
            detail: "Fan-out trước khi resize xong thì follower thấy bài mà ảnh chưa tải được. Tác giả celebrity được bỏ qua bước này; cơ chế fan-out chi tiết ở News Feed (Facebook).",
          },
        ],
      },
      {
        name: "Xem feed",
        steps: [
          {
            note: "Lấy post id từ feed dựng sẵn, **song song** lấy bài mới của celebrity mình follow.",
            msgs: [
              ["viewer", "feed", "GET /feed?limit=20"],
              { par: [["feed", "cache", "ZRANGE feed:me"], ["feed", "db", "bài mới của celeb"]] },
              { par: [["cache", "feed", "ids", "ok"], ["db", "feed", "post#9", "ok"]] },
            ],
            detail: "Hai nguồn gộp theo thời gian rồi cắt 20 bài. Mỗi user chỉ follow vài chục celebrity, và bài của họ được đọc rất nhiều nên cache hiệu quả.",
          },
          {
            note: "Trả metadata kèm **URL ảnh theo từng kích cỡ** trên CDN.",
            msgs: [["feed", "db", "BatchGet 20"], ["db", "feed", "posts + variants", "ok"], ["feed", "viewer", "200 + cursor", "ok"]],
            detail: "Response chứa ba URL mỗi ảnh; client chọn kích cỡ khớp màn hình, như `srcset` trên web (https://developer.mozilla.org/en-US/docs/Web/HTML/Guides/Responsive_images). Feed Service không chạm byte ảnh.",
          },
          {
            note: "Client tải ảnh từ CDN; chỉ **cache miss** mới về Blob Storage.",
            msgs: [
              ["viewer", "cdn", "GET m#7_640.webp"],
              ["cdn", "blob", "miss → GET", "warn"],
              ["blob", "cdn", "bytes", "ok"],
              ["cdn", "viewer", "ảnh", "ok"],
            ],
            set: { cdn: "cache m#7_640" },
            lesson: "Đường đọc ảnh gần như chỉ chạm CDN; backend chỉ trả metadata.",
            detail: "Key ảnh không bao giờ đổi nội dung nên đặt TTL dài và `Cache-Control: immutable` (https://www.rfc-editor.org/rfc/rfc8246). Ảnh mới lan qua hàng trăm edge thì nhiều edge cùng miss; một tầng cache gom ở giữa giảm số lần về origin.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Đưa ảnh và video từ client vào hệ thống thế nào?",
      bad: "Client POST file qua API server, server ghi vào storage.",
      good: "Presigned URL: client upload thẳng lên blob storage.",
      great: "Bài `pending` có `mediaId`, upload qua presigned URL, event kích hoạt xử lý, bài `ready` mới fan-out.",
      why: {
        bad: "Mỗi upload giữ một kết nối và RAM server hàng chục giây; 4,4 GB/s ingress phải qua tầng ứng dụng. Video 4 GB rớt mạng giữa chừng thì gửi lại từ đầu.",
        good: "Byte đi thẳng lên S3, server chỉ ký URL có hạn (https://docs.aws.amazon.com/AmazonS3/latest/userguide/PresignedUrlUploadObject.html). Nhưng chưa nói ai biết upload đã xong, và bài có thể hiện ra trước khi ảnh sẵn sàng.",
        great: "Trạng thái bài làm ranh giới: fan-out chỉ chạy khi mọi media `ready`. Event S3 giao at-least-once nên worker idempotent theo `mediaId` (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Upload bỏ dở được lifecycle rule dọn.",
      },
    },
    {
      q: "Phục vụ ảnh nhiều kích cỡ cho hàng triệu request/s?",
      bad: "Trả ảnh gốc, client tự thu nhỏ.",
      good: "Tạo sẵn vài kích cỡ cố định lúc upload, phục vụ qua CDN.",
      great: "Kích cỡ cố định tạo sẵn, key bất biến cache lâu, client chọn kích cỡ, tầng cache gom trước origin.",
      why: {
        bad: "Ô feed rộng vài trăm pixel mà tải ảnh 2–8 MB: chậm trên di động và egress gấp hàng chục lần cần thiết.",
        good: "Thumbnail, bản feed và bản full nhỏ hơn bản gốc nhiều, CDN gánh phần lớn request. Nhưng ảnh sửa mà giữ key cũ thì edge trả bản cũ tới khi hết TTL.",
        great: "Đổi nội dung là đổi key, nên không cần purge (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/UpdatingExistingObjects.html). Origin Shield gom request của nhiều regional edge cache thành ít lần về origin (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html).",
      },
    },
    {
      q: "Feed cho người follow celebrity hàng trăm triệu follower?",
      bad: "Fan-out on write cho mọi tác giả.",
      good: "Fan-out on read: dựng feed lúc mở app.",
      great: "Hybrid: user thường fan-out on write, celebrity kéo lúc đọc rồi gộp.",
      why: {
        bad: "Một bài celebrity là hàng trăm triệu lần ghi feed, chiếm hết worker và kéo trễ feed của mọi người.",
        good: "Không có ghi phí, nhưng mỗi lần mở feed phải query bài của hàng trăm người rồi sort. Ở 116.000 lần đọc/s thì không giữ được 500ms.",
        great: "Celebrity ít nhưng bài của họ được đọc rất nhiều, nên cache list bài mới của họ và gộp lúc đọc là rẻ. Ngưỡng celebrity, backfill khi follow mới: xem News Feed (Facebook).",
      },
    },
    {
      q: "Xoá bài hoặc tài khoản private: ảnh trên CDN thì sao?",
      bad: "URL ảnh công khai, xoá file ở storage là xong.",
      good: "Key ảnh khó đoán, xoá bài thì invalidate CDN.",
      great: "Ảnh private qua signed URL hoặc signed cookie hạn ngắn; storage chỉ mở cho CDN; xoá bài thì invalidate.",
      why: {
        bad: "Edge vẫn trả bản đã cache tới khi hết hạn dù file gốc đã xoá (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/UpdatingExistingObjects.html). URL đoán được thì ai cũng tải được ảnh private.",
        good: "Invalidate rút ảnh khỏi edge sớm. Nhưng URL đã lộ thì vẫn dùng được mãi khi tài khoản chuyển sang private.",
        great: "Chữ ký có hạn gắn quyền xem vào thời điểm cấp URL (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html). Chặn truy cập thẳng vào bucket để không ai vòng qua CDN.",
      },
    },
  ],
  sims: ["presigned", "queue"],
  tiers: [
    {
      title: "Đăng ảnh, follow, xem feed",
      angle: "Thiết kế tối thiểu: ảnh nằm ở blob storage, DB chỉ giữ metadata và đường dẫn.",
      points: [
        {
          t: "Client upload qua presigned URL; Posts DB lưu bài, key ảnh và trạng thái.",
          why: "Byte ảnh không đi qua server ứng dụng nên vài server nhỏ đủ phục vụ. Xem Resumable upload và presigned URL.",
        },
        "Worker tạo thumbnail và bản feed từ ảnh gốc sau khi upload.",
        {
          t: "Feed dựng lúc đọc: lấy bài mới của những người mình follow rồi sort.",
          why: "Ở quy mô nhỏ một query có index `(authorId, createdAt)` là đủ nhanh. Đây là điểm xuất phát trước khi precompute feed.",
        },
      ],
    },
    {
      title: "Băng thông ảnh và feed dựng sẵn",
      angle: "Từ đúng sang nhanh: tải lớn nhất là byte ảnh và lượt đọc feed, không phải lượt đăng bài.",
      points: [
        {
          t: "Ảnh phục vụ qua CDN với key bất biến và TTL dài.",
          why: "Đổi ảnh là đổi key nên không cần purge (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/UpdatingExistingObjects.html). Mục tiêu là origin chỉ thấy cache miss trong 1,16 triệu request ảnh/s.",
        },
        "Tạo sẵn vài kích cỡ và WebP; client chọn bản khớp màn hình.",
        {
          t: "Precompute feed thành sorted set post id; celebrity kéo lúc đọc.",
          why: "Cách dựng và giới hạn feed đã có ở News Feed (Facebook). Điểm riêng ở đây: fan-out chỉ chạy khi bài đã `ready`.",
        },
        "Media Workers tách khỏi feed, scale theo độ dài hàng đợi ảnh.",
      ],
    },
    {
      title: "Upload dở và worker chết",
      angle: "Từ nhanh sang bền: pipeline nhiều bước phải về trạng thái cuối hoặc được dọn sạch.",
      points: [
        {
          t: "Worker idempotent theo `mediaId`; event trùng chỉ ghi đè cùng nội dung.",
          why: "Event của S3 được thiết kế giao ít nhất một lần, đôi khi trễ tới một phút (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Key đầu ra suy ra từ `mediaId` và kích cỡ nên chạy lại vô hại.",
        },
        {
          t: "Bài kẹt ở `pending` quá hạn thì job quét đổi sang `failed` và báo người đăng.",
          why: "Client có thể chết trước khi gọi `complete`, hoặc ảnh hỏng làm worker lỗi mãi. Ảnh lỗi lặp lại đưa vào DLQ để không chặn hàng đợi.",
        },
        {
          t: "Lifecycle rule `AbortIncompleteMultipartUpload` dọn các upload bỏ dở.",
          why: "Part đã upload của multipart chưa hoàn tất vẫn chiếm dung lượng tới khi bị huỷ (https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-abort-incomplete-mpu-lifecycle-config.html).",
        },
        "Bản gốc là nguồn sự thật; mất bản resize thì chạy lại worker từ bản gốc.",
      ],
    },
    {
      title: "Ảnh private, EXIF và file độc",
      angle: "Từ bền sang an toàn: media là dữ liệu cá nhân và là input không tin cậy.",
      points: [
        {
          t: "Kiểm định dạng bằng byte đầu file và re-encode, không tin `Content-Type` client gửi.",
          why: "Re-encode tạo file mới từ pixel nên payload lạ trong file gốc không đi tiếp. Xem Kiểm và phục vụ file không tin cậy.",
        },
        "Xoá metadata EXIF như toạ độ GPS khỏi các bản phục vụ công khai.",
        {
          t: "Tài khoản private dùng signed URL hoặc signed cookie hạn ngắn; bucket chỉ mở cho CDN.",
          why: "Chữ ký có hạn nên URL lộ ra ngoài cũng sớm hết tác dụng (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/PrivateContent.html). Xoá bài thì invalidate thêm để edge ngừng trả bản đã cache.",
        },
        "Đo thời gian từ upload tới `ready` và tỉ lệ cache hit của CDN, đặt cảnh báo cho cả hai.",
      ],
    },
    {
      title: "Chi phí lưu trữ và egress media",
      angle: "Từ an toàn sang tiến hoá: khoản tốn nhất là lưu trữ và băng thông media, không phải compute.",
      points: [
        {
          t: "Lifecycle chuyển bản gốc cũ sang lớp lưu trữ rẻ hơn; bản resize nóng giữ ở lớp chuẩn.",
          why: "Bản gốc gần như chỉ đọc lại khi tạo kích cỡ mới, nên đọc chậm hơn là chấp nhận được (https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html).",
        },
        {
          t: "Thêm định dạng hoặc kích cỡ mới bằng job backfill chạy lại từ bản gốc.",
          why: "Giữ bản gốc là điều kiện để đổi chiến lược media sau này. Backfill chạy chậm có giới hạn tốc độ, ưu tiên ảnh còn được xem nhiều.",
        },
        "Video dùng pipeline transcode và adaptive bitrate riêng; xem Nền tảng video kiểu YouTube.",
        "Feed xếp hạng thay vì theo thời gian: xem News Feed (Facebook).",
      ],
    },
  ],
});
