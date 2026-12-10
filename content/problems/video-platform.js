BK.problem({
  id: "video-platform",
  level: 2,
  title: "Nền tảng video kiểu YouTube",
  hi: "youtube",
  summary: "Upload video lớn, transcode thành nhiều độ phân giải, phát adaptive bitrate qua CDN cho hàng triệu người xem và đếm lượt xem.",
  topics: ["upload-resumable", "blob", "pattern-blobs", "queue", "pattern-long-tasks", "cdn-cache-ops", "pattern-scaling-writes"],
  fr: [
    "Creator upload video vài GB, mất mạng thì upload tiếp từ chỗ dở",
    "Hệ thống transcode video thành nhiều độ phân giải và báo khi sẵn sàng",
    "Người xem phát video, chất lượng tự đổi theo mạng",
    "Trang video hiện lượt xem, gần đúng là đủ",
  ],
  nfr: [
    {
      t: "Phát mượt: hình đầu tiên nhanh, ít rebuffer, chạy được trên mạng yếu",
      why: "Người xem bỏ đi khi video đứng hình, nên trải nghiệm phát quan trọng hơn mọi phần khác. Dẫn tới adaptive bitrate: nhiều bản chất lượng cắt thành segment ngắn, player đổi bản theo mạng.",
    },
    {
      t: "Egress phục vụ phần lớn từ CDN, origin chỉ thấy cache miss",
      why: "Egress là băng thông đi ra tới người xem. Hàng triệu người xem đồng thời tạo egress cỡ Tbps, origin một region không gánh nổi. Segment đã transcode không đổi nên cache được rất lâu.",
    },
    {
      t: "Upload resumable, không mất video đã upload xong",
      why: "File vài GB trên mạng di động mất nhiều phút, rớt giữa chừng mà phải làm lại thì creator bỏ cuộc. Bản gốc là thứ duy nhất không tạo lại được, các bản transcode thì tạo lại được.",
    },
    {
      t: "Transcode xong trong vài phút với video thường; chậm hơn vẫn được, mất job thì không",
      why: "Transcode là việc nền tính bằng phút nên chạy async qua queue. Job phải sống sót khi worker chết, vì creator không upload lại.",
    },
    {
      t: "Lượt xem eventual consistency, chịu được video viral",
      why: "Hiện số trễ vài giây hay lệch nhỏ không ai phàn nàn. Nhưng một video viral dồn mọi lượt tăng vào một key, nên không ghi thẳng từng lượt vào DB.",
    },
  ],
  capacity: "Giả định 500.000 video mới/ngày, bản gốc trung bình 300 MB: ingress 150 TB/ngày ≈ 1,7 GB/s, upload ~6 video/s. Bộ bản transcode giả định ≈ 0,5× bản gốc nên thêm ~75 TB/ngày. Giả định 1 tỉ lượt xem/ngày ≈ 11.600/s, peak ×3 ≈ 35.000/s. Mỗi lượt xem trung bình 5 phút thì có ~11.600 × 300 ≈ 3,5 triệu người xem đồng thời; ở 2 Mbps là ~7 Tbps egress. Segment 6 giây nên mỗi người xem gửi 1 request mỗi 6 giây: ~580.000 request segment/s, gần như toàn bộ phải trúng cache CDN.",
  entities: ["Video (id, owner, status, duration)", "UploadSession (uploadId, parts)", "TranscodeJob (videoId, chunk, rendition, status)", "Rendition (resolution, bitrate, playlist key)", "ViewCount (videoId, count)"],
  api: [
    "POST /videos { title, size } → { videoId, uploadId, partUrls[] }",
    "GET /videos/{id}/upload → các part đã nhận (để resume)",
    "POST /videos/{id}/upload/complete { parts[] } → 202 status=processing",
    "GET /videos/{id} → { title, status, views, manifestUrl }",
    "POST /videos/{id}/views { sessionId, watchedSec } → 202",
  ],
  hldWhy: [
    "**Upload API** chỉ cấp presigned URL cho từng part nên byte video đi thẳng lên blob storage, không qua server ứng dụng.",
    "**Queue** tách upload khỏi transcode để job dài chạy async, worker chết thì job hiện lại cho worker khác.",
    "**Transcode workers** chia video theo chunk và rendition (một bản ở một độ phân giải và bitrate) để chạy song song, rồi packager ghi segment và playlist HLS/DASH.",
    "**CDN** cache segment bất biến gần người xem nên origin chỉ thấy cache miss.",
    "**View counter** gom sự kiện xem qua stream rồi ghi DB theo lô, không ghi từng lượt.",
  ],
  hld: {
    id: "hld-video-platform",
    title: "HLD — Nền tảng video",
    h: 420,
    scenario: "Byte video đi từ creator lên S3, qua transcode rồi lại vào S3 và tới người xem qua CDN; backend chỉ giữ metadata và điều phối.",
    context: "Hai đường tách hẳn: đường ghi (upload, transcode) async qua queue, đường đọc (phát) gần như chỉ chạm CDN. Để ý status video trong Metadata DB đổi từ `uploading` sang `processing` rồi `ready`.",
    nodes: [
      { id: "creator", x: 70, y: 70, label: "Creator" },
      { id: "viewer", x: 70, y: 330, label: "Người xem" },
      { id: "api", x: 260, y: 70, label: "Upload API", w: 130 },
      { id: "raw", x: 470, y: 70, label: "S3 bản gốc", s: "—", w: 130 },
      { id: "meta", x: 260, y: 200, label: "Metadata DB", s: "—", w: 130 },
      { id: "q", x: 470, y: 200, label: "Queue", s: "0 job", w: 130 },
      { id: "worker", x: 680, y: 200, label: "Transcode workers", w: 150 },
      { id: "out", x: 680, y: 70, label: "S3 segment", s: "—", w: 130 },
      { id: "cdn", x: 470, y: 330, label: "CDN", s: "cache trống", w: 130 },
      { id: "views", x: 260, y: 330, label: "View counter", s: "0", w: 130 },
    ],
    links: [
      ["creator", "api"],
      ["creator", "raw"],
      ["api", "meta"],
      ["raw", "q"],
      ["q", "worker"],
      ["worker", "raw"],
      ["worker", "out"],
      ["worker", "meta"],
      ["viewer", "cdn"],
      ["cdn", "out"],
      ["viewer", "views"],
      ["views", "meta"],
    ],
    variants: [
      {
        name: "Upload tới khi phát được",
        steps: [
          {
            note: "Creator xin upload; API tạo **multipart upload** và trả presigned URL cho từng part.",
            msgs: [
              ["creator", "api", "POST /videos {size: 3GB}"],
              ["api", "meta", "INSERT status=uploading"],
              ["api", "creator", "uploadId + partUrls", "ok"],
            ],
            set: { meta: "v42 · uploading" },
            detail: "Part S3 từ 5 MiB tới 5 GiB, tối đa 10.000 part mỗi upload. Presigned URL chỉ cho `PUT` đúng part đó và hết hạn ngắn.",
          },
          {
            note: "Upload **thẳng lên S3**, song song nhiều part; rớt mạng thì chỉ gửi part còn thiếu.",
            msgs: [{ par: [["creator", "raw", "part 1"], ["creator", "raw", "part 2"], ["creator", "raw", "part 3"]] }],
            set: { raw: "v42.mp4 · 300/300 part" },
            detail: "Server tra `ListParts` để biết part nào đã nhận. Upload dở mãi không xong được dọn bằng lifecycle rule `AbortIncompleteMultipartUpload`.",
          },
          {
            note: "Upload xong: S3 phát event, video chuyển **processing** và job vào queue.",
            msgs: [
              ["raw", "q", "ObjectCreated v42"],
              ["q", "meta", "status=processing", "ok"],
            ],
            set: { meta: "v42 · processing", q: "1 job" },
            detail: "Event S3 giao at-least-once nên có thể trùng; khoá job theo `videoId` để transcode trùng chỉ ghi đè cùng output. Không tin client tự báo đã upload xong.",
          },
          {
            note: "Worker chia video theo **chunk × rendition** và transcode song song.",
            msgs: [
              ["q", "worker", "job v42"],
              ["worker", "raw", "đọc chunk 0–59"],
              { par: [["worker", "out", "1080p"], ["worker", "out", "720p"], ["worker", "out", "360p"]] },
            ],
            set: { q: "0 job", out: "v42 · 3 rendition" },
            detail: "Chunk cắt tại keyframe nên mỗi chunk transcode độc lập rồi ghép lại. Video 2 giờ xong nhanh gần bằng video 2 phút nếu đủ worker.",
          },
          {
            note: "Packager ghi **playlist** cho mỗi rendition và multivariant playlist; video **ready**.",
            msgs: [
              ["worker", "out", "master.m3u8 + playlist"],
              ["worker", "meta", "status=ready", "ok"],
            ],
            set: { meta: "v42 · ready" },
            lesson: "Upload và transcode là đường ghi async: API trả ngay, queue giữ job, status cho creator biết tiến độ.",
            detail: "Multivariant playlist liệt kê từng rendition kèm `BANDWIDTH`; player đọc nó trước rồi chọn một rendition. Status chỉ đổi `ready` sau khi mọi rendition và playlist đã ghi xong.",
          },
        ],
      },
      {
        name: "Phát và đếm lượt xem",
        steps: [
          {
            note: "Người xem tải **master playlist** qua CDN; lần đầu miss nên CDN lấy từ S3.",
            msgs: [
              ["viewer", "cdn", "GET master.m3u8"],
              ["cdn", "out", "miss → GET"],
              ["out", "cdn", "playlist"],
              ["cdn", "viewer", "playlist", "ok"],
            ],
            set: { cdn: "playlist v42" },
            detail: "Playlist chỉ vài KB nhưng quyết định player tải gì tiếp. Origin chỉ thấy request khi cache miss.",
          },
          {
            note: "Mạng yếu: player bắt đầu ở **360p**, segment 6 giây từ CDN.",
            msgs: [
              ["viewer", "cdn", "GET 360p/seg1.ts"],
              ["cdn", "out", "miss → GET"],
              ["cdn", "viewer", "seg1 360p", "ok"],
            ],
            set: { cdn: "playlist + seg1 360p" },
            detail: "Bắt đầu thấp để hình đầu tiên hiện nhanh. Thuật toán chọn rendition do player tự quyết, RFC 8216 để ngoài phạm vi.",
          },
          {
            note: "Băng thông tăng: player **đổi lên 1080p** ở segment kế tiếp.",
            msgs: [
              ["viewer", "cdn", "GET 1080p/seg2.ts"],
              ["cdn", "viewer", "seg2 1080p (hit)", "ok"],
            ],
            set: { cdn: "nhiều segment, hit cao" },
            detail: "Đổi giữa rendition chỉ mượt khi mọi rendition có ranh giới segment khớp nhau và segment bắt đầu bằng IDR frame. Người xem trước đã kéo segment này nên lần này hit.",
          },
          {
            note: "Player gửi **sự kiện xem**; counter gom theo cửa sổ rồi ghi DB một lần.",
            msgs: [
              ["viewer", "views", "view v42"],
              ["views", "meta", "views += 1.240 (lô 10 s)", "ok"],
            ],
            set: { views: "v42 · 1.240 / 10 s" },
            lesson: "Đường đọc gần như không chạm backend: CDN gánh byte, counter gánh lượt xem theo lô.",
            detail: "Ghi từng lượt vào một dòng DB tạo hot row khi video viral. Gom trong bộ nhớ hoặc stream rồi cộng một lần mỗi cửa sổ biến hàng nghìn lần ghi thành một.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Upload file 5 GB qua mạng di động, rớt giữa chừng thì sao?",
      bad: "Một request POST cả file qua server ứng dụng.",
      good: "Presigned URL để client PUT thẳng lên S3.",
      great: "Multipart upload với presigned URL từng part, resume bằng `ListParts`, lifecycle dọn upload dở.",
      why: {
        bad: "Server ứng dụng giữ kết nối hàng chục phút và gánh toàn bộ băng thông ingress. Rớt mạng ở 99% là làm lại từ đầu.",
        good: "Backend thoát băng thông, nhưng một lần PUT vẫn là tất cả hoặc không. S3 khuyên dùng multipart khi object từ khoảng 100 MB (https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html).",
        great: "Part 5 MiB tới 5 GiB, tối đa 10.000 part; part lỗi chỉ gửi lại part đó và nhiều part chạy song song. Part chưa ghép vẫn bị tính dung lượng nên rule `AbortIncompleteMultipartUpload` dọn chúng (https://docs.aws.amazon.com/AmazonS3/latest/userguide/mpu-abort-incomplete-mpu-lifecycle-config.html). Xem Resumable upload và presigned URL.",
      },
    },
    {
      q: "Transcode video 2 giờ mà không mất job khi worker chết?",
      bad: "Transcode ngay trong request upload.",
      good: "Đẩy job vào queue, một worker transcode cả video.",
      great: "Chia theo chunk × rendition, fan-out qua queue, worker gia hạn visibility, output idempotent, fan-in rồi package.",
      why: {
        bad: "Request chạy hàng giờ sẽ timeout, và server restart là mất việc. Creator phải upload lại.",
        good: "Job bền trong queue nhưng một worker mất hàng giờ cho video dài. Worker chết ở 90% thì job hiện lại và chạy lại từ đầu.",
        great: "Chunk cắt tại keyframe nên chạy độc lập; worker chết chỉ làm lại một chunk. Worker gọi `ChangeMessageVisibility` định kỳ để job không hiện lại khi còn chạy, tối đa 12 giờ tính từ lần nhận đầu (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). Output ghi theo key cố định `videoId/rendition/chunk` nên chạy trùng chỉ ghi đè cùng kết quả.",
      },
    },
    {
      q: "Phát mượt trên mạng yếu và mạng thay đổi?",
      bad: "Một file MP4 1080p duy nhất.",
      good: "Nhiều file MP4 theo độ phân giải, người xem tự chọn.",
      great: "Adaptive bitrate: ladder nhiều rendition cắt segment ~6 giây, playlist HLS hoặc DASH, player tự đổi rendition giữa các segment.",
      why: {
        bad: "Mạng 2 Mbps không tải kịp 1080p nên video đứng liên tục. Không có đường lùi khi mạng yếu đi.",
        good: "Người xem phải tự đổi và mỗi lần đổi là tải lại từ đầu file. Mạng dao động trong lúc xem thì vẫn rebuffer.",
        great: "Multivariant playlist khai `BANDWIDTH` của từng rendition để player chọn (https://www.rfc-editor.org/rfc/rfc8216). Apple khuyên segment 6 giây, IDR mỗi 2 giây, segment bắt đầu bằng IDR (https://developer.apple.com/documentation/http-live-streaming/hls-authoring-specification-for-apple-devices). Ranh giới segment khớp nhau nên player đổi rendition ở segment kế tiếp mà không giật.",
      },
    },
    {
      q: "Đếm lượt xem 35.000/s khi một video viral?",
      bad: "`UPDATE videos SET views = views + 1` mỗi lượt xem.",
      good: "`INCR` trên Redis rồi đồng bộ định kỳ về DB.",
      great: "Sự kiện xem vào stream, lọc trùng và bot, cộng dồn theo cửa sổ, ghi DB theo lô; key nóng chia thành nhiều counter con.",
      why: {
        bad: "Mọi lượt xem của video viral tranh cùng một row lock, DB nghẽn ở chính dòng đó. Không có chỗ để lọc lượt xem giả.",
        good: "Redis chịu tải ghi tốt hơn nhiều, nhưng một key nóng vẫn dồn vào một shard. Mất Redis trước lần đồng bộ là mất số đếm.",
        great: "Stream giữ sự kiện bền để tính lại khi có lỗi, và là chỗ lọc lượt xem không hợp lệ. Counter con `views:v42#0..N` rải tải, đọc thì cộng lại. Số người xem duy nhất đếm bằng HyperLogLog, cấu trúc ước lượng số phần tử khác nhau với bộ nhớ cố định: sai số chuẩn 0,81%, tối đa 12 KB mỗi key (https://redis.io/docs/latest/develop/data-types/probabilistic/hyperloglogs/).",
      },
    },
  ],
  sims: ["presigned", "long-task", "queue", "fan-out-join"],
  tiers: [
    {
      title: "Upload, transcode, phát một video",
      angle: "Thiết kế tối thiểu chạy đúng chức năng cho vài người dùng, chưa lo tải.",
      points: [
        {
          t: "Client upload thẳng lên blob storage bằng presigned URL; DB chỉ giữ metadata.",
          why: "Byte video không đi qua server ứng dụng nên server nhỏ vẫn đủ. Xem Blob Storage.",
        },
        {
          t: "Upload xong thì đẩy job transcode vào queue; video có status `uploading`, `processing`, `ready`.",
          why: "Transcode mất phút nên không chạy trong request. Status cho creator biết tiến độ mà không giữ kết nối.",
        },
        {
          t: "Worker transcode ra vài rendition và playlist HLS; player phát từ blob storage.",
          why: "Ladder nhỏ như 360p, 720p, 1080p đã đủ để player đổi chất lượng theo mạng.",
        },
      ],
    },
    {
      title: "Hàng triệu người xem đồng thời",
      angle: "Tải đọc tăng tới Tbps, ghi lượt xem tới hàng chục nghìn mỗi giây.",
      points: [
        {
          t: "CDN cache segment và playlist VOD với TTL dài vì nội dung không đổi.",
          why: "Segment đã transcode là bất biến nên không cần purge. Với ~580.000 request segment/s, chỉ 1% miss đã là ~5.800 request/s dội về origin, nên cache hit cao là điều kiện để origin sống được. Xem CDN: cache key, purge, poisoning.",
        },
        {
          t: "Thêm tầng cache giữa CDN và origin để gom miss của nhiều edge.",
          why: "Origin Shield của CloudFront gom request cùng object từ các regional cache thành ít request tới origin (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html).",
        },
        {
          t: "Transcode song song theo chunk × rendition, autoscale worker theo độ dài queue.",
          why: "Độ dài queue phản ánh việc tồn đọng tốt hơn CPU. Video dài không chặn video ngắn khi job được chia nhỏ.",
        },
        {
          t: "Lượt xem gom theo lô và chia key nóng thành nhiều counter con.",
          why: "Ở peak 35.000 lượt/s, video viral có thể nhận hàng nghìn lượt mỗi giây vào cùng một dòng. Gom theo cửa sổ biến chúng thành một lần cộng, counter con rải phần còn lại ra nhiều shard. Xem Scaling Writes.",
        },
      ],
    },
    {
      title: "Worker, upload hay origin hỏng giữa chừng",
      angle: "Giờ hỏi điều gì xảy ra khi một bước hỏng, thay vì khi mọi thứ chạy tốt.",
      points: [
        "Upload resume theo part; part đã nhận không gửi lại.",
        {
          t: "Job transcode idempotent theo `videoId/rendition/chunk`; worker chết thì job hiện lại.",
          why: "Event S3 và queue đều at-least-once nên job có thể chạy hai lần. Output theo key cố định làm lần chạy trùng vô hại (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html).",
        },
        {
          t: "Job lỗi quá số lần thử thì vào DLQ, video báo `failed` thay vì kẹt `processing`.",
          why: "File hỏng hay codec lạ sẽ lỗi mãi; retry vô hạn chỉ chiếm worker. DLQ giữ lại để điều tra. Xem Message Queue.",
        },
        {
          t: "Bản gốc được giữ bền; mọi rendition tạo lại được từ bản gốc.",
          why: "Mất segment chỉ cần transcode lại, mất bản gốc là mất video. Bản gốc là thứ cần replication và chống xoá nhầm.",
        },
      ],
    },
    {
      title: "Chặn truy cập lậu và đo trải nghiệm phát",
      angle: "Từ \"chạy và bền\" sang \"không bị lợi dụng và biết người xem đang khổ ở đâu\".",
      points: [
        {
          t: "Video riêng tư phát bằng signed cookie của CDN; bucket chỉ cho CDN đọc.",
          why: "CloudFront khuyên signed cookie khi cấp quyền cho nhiều file, ví dụ mọi file HLS của một video (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-choosing-signed-urls-cookies.html). Chặn truy cập thẳng S3 để không vòng qua chữ ký.",
        },
        {
          t: "Kiểm file upload trước khi transcode: định dạng thật, kích thước, thời lượng.",
          why: "Transcoder là parser phức tạp chạy trên dữ liệu không tin cậy, nên chạy cách ly và giới hạn tài nguyên. Xem Kiểm và phục vụ file không tin cậy.",
        },
        {
          t: "Lọc lượt xem bot và lặp trước khi cộng vào số hiển thị.",
          why: "Lượt xem ảnh hưởng xếp hạng nên sẽ bị bơm giả. Stream sự kiện cho phép lọc theo session và tính lại khi đổi luật.",
        },
        {
          t: "Metric phía player: thời gian ra hình đầu, tỉ lệ rebuffer, rendition trung bình; phía sau: tuổi job trong queue.",
          why: "Server khoẻ không có nghĩa người xem xem mượt; chỉ player đo được rebuffer. Tuổi job cũ nhất là tín hiệu sớm của transcode bị kẹt.",
        },
      ],
    },
    {
      title: "Lưu trữ và băng thông theo độ hot",
      angle: "Hệ thống đã chạy: chi phí lưu trữ và egress tăng theo kho video, phần lớn ít ai xem.",
      points: [
        {
          t: "Video ít xem chuyển sang tầng lưu trữ rẻ hơn theo thời gian không truy cập.",
          why: "S3 Intelligent-Tiering tự chuyển object không truy cập 30 ngày sang Infrequent Access, 90 ngày sang Archive Instant Access, vẫn đọc ngay (https://docs.aws.amazon.com/AmazonS3/latest/userguide/intelligent-tiering-overview.html).",
        },
        {
          t: "Chỉ transcode đủ ladder và codec mới cho video đủ lượt xem.",
          why: "Phần lớn video có ít lượt xem nên transcode mọi bản cho mọi video là phí compute và lưu trữ. Codec hiệu quả hơn giảm egress đáng kể cho video hot.",
        },
        {
          t: "Đổi encoder hoặc ladder theo từng phần trăm video, so chỉ số phát trước khi mở rộng.",
          why: "Encoder mới có thể giảm bitrate nhưng tăng rebuffer trên một số thiết bị. Rollout dần với metric phía player cho phép quay lại bằng cách dùng lại rendition cũ.",
        },
      ],
    },
  ],
});
