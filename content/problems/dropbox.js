BK.problem({
  id: "dropbox",
  level: 2,
  title: "File Storage & Sync (Dropbox)",
  hi: "dropbox",
  summary: "Upload file rất lớn, resume được, đồng bộ nhanh giữa nhiều thiết bị chỉ bằng phần thay đổi.",
  topics: ["blob", "pattern-blobs"],
  fr: ["Upload file", "Download file", "Tự động đồng bộ file giữa các thiết bị", "Chia sẻ file cho người khác"],
  nfr: [
    {
      t: "File tới 50GB, upload **resumable**",
      why: "File 50GB trên mạng gia đình mất hàng giờ, rớt mạng là làm lại từ đầu. Dẫn tới chia chunk, upload song song và lưu trạng thái từng chunk.",
    },
    {
      t: "Availability > consistency",
      why: "User cần mở được file khi một phần hệ thống lỗi, thấy bản cũ vài giây thì vô hại. Metadata replicate bất đồng bộ, conflict xử lý bằng `conflicted copy` thay vì khoá toàn cục.",
    },
    {
      t: "Sync nhanh, tiết kiệm băng thông",
      why: "Sửa một byte trong file 1GB mà tải lại cả 1GB là phí. Dẫn tới delta sync theo chunk hash và push thông báo thay vì polling.",
    },
    {
      t: "Bảo mật, chỉ người được chia sẻ mới truy cập",
      why: "File cá nhân là dữ liệu nhạy cảm, link lộ là rò rỉ vĩnh viễn. Cần kiểm tra quyền trước khi cấp URL, URL ngắn hạn và mã hoá at rest.",
    },
  ],
  capacity: "Dữ liệu file nằm ở blob storage (petabyte); DB chỉ giữ metadata nên nhỏ.",
  entities: ["File (metadata)", "FileChunk", "User", "SharedFile"],
  api: [
    "POST /files { name, size, chunkHashes } → presigned URLs",
    "GET /files/{id} → presigned download URL",
    "POST /files/{id}/share { userId }",
    "GET /changes?cursor → file thay đổi",
  ],
  hldWhy: [
    "**S3** giữ nội dung; Metadata DB chỉ giữ tên, chunk và version.",
    "File Service chỉ cấp **presigned URL** nên backend không gánh băng thông.",
    "Sync Service tách riêng vì giữ kết nối lâu (long-poll, WebSocket).",
    "CDN làm download nhanh và giảm egress.",
  ],
  hld: {
    id: "hld-dropbox",
    title: "HLD — File Storage & Sync",
    h: 400,
    scenario: "Byte đi thẳng giữa client và S3/CDN; backend chỉ lo metadata và báo thay đổi.",
    context: "Byte của file không bao giờ qua backend: client upload thẳng S3, tải qua CDN, Sync Service báo thay đổi theo cursor. Để ý số chunk trên S3, trạng thái file trong Metadata DB (`uploading` → `v1` → `v2`) và trên Laptop B.",
    nodes: [
      { id: "a", x: 80, y: 80, label: "Laptop A" },
      { id: "b", x: 80, y: 320, label: "Laptop B" },
      { id: "gw", x: 280, y: 200, label: "API Gateway" },
      { id: "file", x: 480, y: 150, label: "File Service" },
      { id: "sync", x: 480, y: 270, label: "Sync Service" },
      { id: "s3", x: 700, y: 60, label: "S3", s: "—" },
      { id: "meta", x: 700, y: 200, label: "Metadata DB", s: "—" },
      { id: "cdn", x: 700, y: 340, label: "CDN" },
    ],
    links: [
      ["a", "gw"],
      ["b", "gw"],
      ["gw", "file"],
      ["gw", "sync"],
      ["file", "s3"],
      ["file", "meta"],
      ["sync", "meta"],
      ["a", "s3"],
      ["b", "cdn"],
    ],
    variants: [
      {
        name: "Upload file lớn",
        steps: [
          {
            note: "Client chia file 2GB thành chunk 5MB, tính **fingerprint** (SHA-256) mỗi chunk.",
            set: { a: "report.mov · 400 chunk" },
            detail: "**400 chunk 5MB** upload song song, lỗi chỉ gửi lại chunk đó. Mỗi chunk là một object riêng đặt tên theo hash, nên chunk đã có trên S3 thì không tải lại. Dedup giữa các user phải theo hash server tự tính, vì tin hash client khai thì ai biết hash cũng lấy được file.",
          },
          {
            note: "Gửi metadata + danh sách hash; nhận **presigned URL** cho từng chunk S3 chưa có.",
            msgs: [
              ["a", "gw", "POST /files {chunks}"],
              ["gw", "file", "initUpload"],
              ["file", "meta", "INSERT uploading"],
              ["file", "a", "presigned URLs", "ok"],
            ],
            set: { meta: "report.mov · uploading" },
            detail: "Presigned URL ký sẵn chỉ cho `PUT` đúng key và hết hạn nhanh, client không cần credential AWS. Bản ghi `uploading` đánh dấu upload dở để resume hoặc dọn.",
          },
          {
            note: "Upload **thẳng lên S3**, song song nhiều chunk.",
            msgs: [{ par: [["a", "s3", "chunk 1"], ["a", "s3", "chunk 2"], ["a", "s3", "chunk 3"]] }],
            set: { s3: "312/400 chunk" },
            detail: "Đi qua backend thì băng thông nhân theo số user và request vài phút dễ timeout. Upload song song tận dụng hết đường truyền thay vì một TCP connection.",
          },
          {
            note: "Mất mạng giữa chừng: hỏi lại trạng thái, chỉ gửi chunk còn thiếu (**resumable**).",
            msgs: [
              ["a", "gw", "GET /files/9/chunks"],
              ["gw", "a", "thiếu 88 chunk", "warn"],
              ["a", "s3", "chunk 313…400"],
            ],
            set: { s3: "400/400 chunk" },
            detail: "Backend đối chiếu danh sách chunk của file với các chunk S3 đã báo nhận, client chỉ gửi **88 chunk** 313–400. Bản ghi `uploading` quá hạn thì job đối soát dọn.",
          },
          {
            note: "S3 báo event cho từng chunk; đủ chunk thì đánh dấu `uploaded`, không tin client tự báo.",
            msgs: [["s3", "file", "ObjectCreated", "ok"], ["file", "meta", "status=uploaded", "ok"]],
            set: { meta: "report.mov v1 ✓" },
            lesson: "Chunk theo hash + presigned URL: file cực lớn, resume được, chunk trùng không tải lại, backend không tốn băng thông.",
            detail: "Mỗi chunk xong, S3 phát `ObjectCreated` qua Event Notification chứng minh object **thật sự tồn tại** (animation gộp 400 event thành một). Đủ mọi chunk trong danh sách thì file mới hiện cho thiết bị khác.",
          },
        ],
      },
      {
        name: "Đồng bộ sang máy khác",
        steps: [
          {
            note: "Sửa một đoạn file trên Laptop A: chỉ **1 chunk** đổi hash, chỉ upload chunk đó.",
            msgs: [
              ["a", "s3", "chunk 57 (mới)"],
              ["s3", "file", "ObjectCreated", "ok"],
              ["file", "meta", "report.mov v2", "ok"],
            ],
            set: { meta: "report.mov v2 (chunk 57)" },
            detail: "Upload 5MB thay vì 2GB, vì mỗi chunk là **object riêng theo hash**: phiên bản mới chỉ đổi một mục trong danh sách chunk. Chunk cố định hỏng khi chèn byte giữa file, nên hệ thật dùng content-defined chunking.",
          },
          {
            note: "Laptop B giữ **long-poll / WebSocket** với Sync Service và nhận thông báo thay đổi.",
            msgs: [
              ["b", "gw", "GET /changes?cursor=881"],
              ["gw", "sync", "changes since 881"],
              ["sync", "meta", "query"],
              ["meta", "sync", "report.mov v2", "ok"],
              ["sync", "b", "1 file đổi", "ok"],
            ],
            detail: "Cursor 881 là mốc cuối B đã xử lý; long-poll giữ request mở tới khi có thay đổi, không poll vô ích. Offline cả tuần rồi online vẫn lấy đủ phần bỏ lỡ.",
          },
          {
            note: "B so hash từng chunk với bản local, chỉ tải **chunk 57** qua CDN.",
            msgs: [["b", "cdn", "GET chunk 57"], ["cdn", "b", "5MB", "ok"]],
            set: { b: "report.mov v2 ✓" },
            good: ["b"],
            lesson: "Delta sync theo chunk tiết kiệm băng thông; cursor cho client lấy đúng phần thay đổi.",
            detail: "Đồng bộ 2GB còn **5MB**; file riêng tư phải dùng signed URL/cookie của CDN. B kiểm hash chunk sau khi tải để chắc không hỏng.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Upload file 50GB?",
      bad: "POST cả file qua backend.",
      good: "Presigned URL upload thẳng lên S3.",
      great: "Chia chunk, mỗi chunk một object theo hash, upload song song, lưu trạng thái chunk để resume.",
      why: {
        bad: "File 50GB chiếm một worker và băng thông server hàng giờ. Request đơn còn dính timeout và giới hạn body (REST API của AWS API Gateway nhận payload tối đa 10MB, https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-execution-service-limits-table.html), rớt mạng là mất hết.",
        good: "Client đẩy thẳng S3, backend hết gánh băng thông. Nhưng một PUT đơn chỉ nhận object tới 5GB (https://docs.aws.amazon.com/AmazonS3/latest/userguide/upload-objects.html), và rớt mạng vẫn làm lại từ đầu.",
        great: "Chunk độc lập chạy song song, chunk lỗi chỉ gửi lại chính nó; trạng thái chunk cho resume sau khi tắt máy. Nếu ghép thành một object bằng multipart thì S3 giới hạn 10.000 part mỗi upload, nên file 50GB cần part trên 5MB và 8MB chừa dư (https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html). S3 event đảm bảo metadata chỉ báo xong khi chunk thật sự tồn tại.",
      },
    },
    {
      q: "Đồng bộ nhanh giữa thiết bị?",
      bad: "Tải lại toàn bộ file mỗi lần đổi.",
      good: "Polling /changes định kỳ, tải file đã đổi.",
      great: "Long-poll hoặc WebSocket báo thay đổi, delta sync theo chunk hash.",
      why: {
        bad: "File 1GB sửa 1KB vẫn tốn 1GB cho mỗi thiết bị.",
        good: "Chỉ tải file đã đổi nên bớt phí. Nhưng poll 30s thì trễ tới 30s, triệu client poll tạo tải vô ích, và vẫn tải cả file.",
        great: "Push ngay khi đổi nên trễ vài giây mà không tốn request rỗng. Chunk cắt theo nội dung (content-defined chunking), nên chèn byte chỉ đổi vài chunk. Xem Content-Defined Chunking & Dedup.",
      },
    },
    {
      q: "Chia sẻ an toàn?",
      bad: "Link public vĩnh viễn.",
      good: "Bảng SharedFiles kiểm tra quyền trước khi cấp URL.",
      great: "Kiểm tra quyền, cấp presigned URL ngắn hạn qua CDN, mã hoá at rest.",
      why: {
        bad: "Ai có link (forward, lộ log) đều tải được mãi mãi, không thu hồi được.",
        good: "Kiểm tra đúng người trước khi cấp URL. Nhưng URL dài hạn thì thu hồi quyền xong URL cũ vẫn dùng được.",
        great: "CDN dùng signed cookie hoặc signed URL có hạn vài phút nên lộ ra cũng nhanh vô dụng, thu hồi có hiệu lực từ lần cấp sau. Mã hoá at rest bảo vệ khi storage bị truy cập trái phép.",
      },
    },
  ],
  sims: ["presigned"],
  tiers: [
    {
      title: "Upload, download, chia sẻ",
      angle: "Thiết kế tối thiểu: byte ở object storage, metadata ở DB.",
      points: [
        "Metadata DB giữ tên, kích thước, trạng thái và danh sách chunk; byte đi thẳng giữa client và S3 bằng presigned URL.",
        {
          t: "Bảng `SharedFiles` kiểm quyền trước khi cấp URL tải.",
          why: "Quyền nằm ở backend, còn S3 chỉ biết URL đã ký. Vì vậy mọi lần cấp URL đều phải qua bước kiểm này.",
        },
      ],
    },
    {
      title: "Hàng triệu thiết bị đồng bộ",
      angle: "Từ đúng sang nhanh: số chunk, số kết nối và lượng byte lặp đều tăng.",
      points: [
        {
          t: "Chunk là object riêng đặt tên theo hash nội dung, nên chunk giống nhau chỉ lưu một lần.",
          why: "Dedup theo hash do server tự tính, không tin hash client khai. Hai file chia sẻ phần lớn chunk thì chỉ khác danh sách chunk trong metadata.",
        },
        {
          t: "Sync Service báo thay đổi qua pub/sub tới các node đang giữ kết nối; thiết bị luôn lấy phần còn lại theo cursor.",
          why: "Thông báo chỉ là tín hiệu nên mất vẫn không sao, vì lần sau cursor lấy đủ phần bỏ lỡ. Cách này tách lưu lượng kết nối ra khỏi độ đúng của dữ liệu.",
        },
        {
          t: "Khi mất kết nối hàng loạt, thiết bị kết nối lại với backoff ngẫu nhiên.",
          why: "Triệu thiết bị cùng kết nối lại một lúc làm Sync Service quá tải ngay khi vừa phục hồi (thundering herd). Jitter rải đều thời điểm kết nối lại.",
        },
        "Download đi qua CDN; chunk bất biến nên cache được lâu.",
      ],
    },
    {
      title: "Upload dở, S3 lệch metadata, xung đột",
      angle: "Từ nhanh sang bền: các nơi lưu và các thiết bị có thể bất đồng với nhau.",
      points: [
        {
          t: "Job đối soát định kỳ giữa danh sách object ở S3 và metadata để dọn chunk mồ côi.",
          why: "Chunk upload xong mà metadata chưa ghi, hoặc file xoá mà chunk còn lại, đều tạo object không ai trỏ tới. Job này cũng dọn bản ghi `uploading` quá hạn.",
        },
        {
          t: "Handler event `ObjectCreated` phải **idempotent** (xử lý lại cùng event không đổi kết quả).",
          why: "S3 Event Notification chỉ cam kết giao ít nhất một lần, nên cùng một chunk có thể báo hai lần (https://docs.aws.amazon.com/AmazonS3/latest/userguide/EventNotifications.html). Handler đánh dấu chunk đã nhận theo hash, gặp lại thì bỏ qua.",
        },
        {
          t: "Mỗi lần sửa gửi kèm `base_version`; lệch với bản hiện tại thì tạo `conflicted copy`.",
          why: "Hai thiết bị cùng sửa khi offline cùng xuất phát từ một version. Kiểm `base_version` phát hiện xung đột mà không cần khoá toàn cục, và không file nào bị ghi đè.",
        },
        "Bật S3 Versioning để xoá hoặc ghi đè nhầm khôi phục được.",
      ],
    },
    {
      title: "Link lộ, file độc, lạm dụng",
      angle: "Từ bền sang an toàn: nội dung do người dùng tải lên và URL có thể bị chuyền tay.",
      points: [
        {
          t: "Giới hạn kích thước ngay ở S3 bằng presigned POST có điều kiện `content-length-range`.",
          why: "POST policy cho khai báo khoảng kích thước nội dung cho phép, ví dụ 1 đến 10 MiB (https://docs.aws.amazon.com/AmazonS3/latest/developerguide/sigv4-HTTPPOSTConstructPolicy.html). Nhờ đó client không tải lên file lớn hơn hạn mức đã cấp.",
        },
        {
          t: "Mã hoá at rest dùng khoá tuỳ theo mức nhạy cảm: SSE-S3 là mặc định, SSE-KMS khi cần audit khoá.",
          why: "S3 áp SSE-S3 cho mọi object mới từ ngày 5/1/2023 (https://docs.aws.amazon.com/AmazonS3/latest/userguide/default-encryption-faq.html). SSE-KMS để khoá trong AWS KMS, nên quyền dùng khoá tách khỏi quyền đọc bucket và mỗi lần dùng khoá đều có log.",
        },
        "Quét virus bất đồng bộ sau khi upload; file chưa quét xong không chia sẻ được ra ngoài.",
        "Hạn mức dung lượng và giới hạn tốc độ upload theo user; ghi audit log mỗi lần cấp URL.",
      ],
    },
    {
      title: "Lịch sử, tầng lưu trữ, chunk mới",
      angle: "Từ an toàn sang tiến hoá: dữ liệu cũ tích luỹ và thuật toán chia chunk đổi theo thời gian.",
      points: [
        {
          t: "Lịch sử phiên bản chỉ giữ N bản hoặc N ngày; chunk không còn bản nào trỏ tới thì bị thu hồi.",
          why: "Chunk dùng chung giữa nhiều file và nhiều phiên bản nên xoá theo từng file là sai. Cần đếm tham chiếu hoặc mark-and-sweep trước khi xoá chunk.",
        },
        {
          t: "Lifecycle rule chuyển chunk lâu không đọc sang lớp lưu trữ lạnh.",
          why: "Lớp Glacier tính thời gian lưu tối thiểu (90 ngày với Glacier Flexible Retrieval, 180 ngày với Deep Archive) và phải lấy lại trước khi đọc (https://docs.aws.amazon.com/AmazonS3/latest/userguide/how-to-set-lifecycle-configuration-intro.html). Vì vậy chỉ áp cho chunk hiếm khi mở.",
        },
        {
          t: "Metadata ghi `chunk_scheme` cho mỗi phiên bản để chuyển từ chunk cố định sang content-defined chunking mà không đụng dữ liệu cũ.",
          why: "File mới dùng cách chia mới, file cũ vẫn đọc được theo cách cũ. Dedup giữa hai cách chia không khớp nên chỉ có lợi dần theo thời gian.",
        },
        "Đo egress qua CDN và dung lượng theo tầng trước khi đổi chính sách giữ lịch sử.",
      ],
    },
  ],
});
