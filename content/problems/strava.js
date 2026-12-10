BK.problem({
  id: "strava",
  level: 2,
  title: "Fitness Tracking (Strava)",
  hi: "strava",
  summary: "Ghi GPS cả khi mất mạng, tải tuyến lên một lần cho chắc, rồi xử lý bất đồng bộ ra bản đồ, feed bạn bè và bảng xếp hạng đoạn đường.",
  topics: ["upload-resumable", "idempotency", "pattern-long-tasks", "blob", "pattern-proximity", "redis", "pattern-scaling-writes"],
  fr: [
    "Bắt đầu, tạm dừng, kết thúc và lưu một lần chạy hoặc đạp xe",
    "Xem quãng đường, thời gian, pace ngay trong lúc tập, kể cả khi mất mạng",
    "Xem tuyến và chỉ số của hoạt động của mình và của bạn bè",
    "Bảng xếp hạng thời gian tốt nhất trên từng đoạn đường (segment)",
  ],
  nfr: [
    {
      t: "Ghi được khi **không có mạng**, không mất điểm GPS nào",
      why: "Người chạy hay vào đường núi, rừng, hầm nơi sóng yếu. Điểm phải ghi vào bộ nhớ bền trên máy trước, mạng chỉ dùng để đồng bộ sau.",
    },
    {
      t: "Chỉ số trong lúc tập tính **trên máy**, cập nhật mỗi giây",
      why: "Quãng đường và pace cần tức thì và không phụ thuộc mạng. Server chỉ tính lại bản chính thức sau khi nhận đủ tuyến.",
    },
    {
      t: "Peak 10 triệu hoạt động cùng lúc",
      why: "Gửi từng điểm 1 Hz là 10 triệu request/s chỉ để ghi. Con số này buộc đẩy việc ghi về máy và tải lên theo lô.",
    },
    {
      t: "Availability hơn consistency",
      why: "Bạn bè thấy hoạt động trễ vài giây hay bảng xếp hạng trễ vài phút đều chấp nhận được. Mất một buổi chạy đã ghi thì không.",
    },
  ],
  capacity: "Giả định 100 triệu user, 20 triệu hoạt động/ngày, peak 10 triệu hoạt động cùng lúc, GPS 1 điểm/giây. Gửi từng điểm thì peak 10 triệu request/s, nên app ghi cục bộ và tải lên khi xong: 20 triệu/ngày ≈ 230/s, sáng cuối tuần ×10 ≈ 2.300/s. Một hoạt động 1 giờ = 3.600 điểm × ~40 byte ≈ 144 KB thô, giả định nén còn ~50 KB, nên 20 triệu × 50 KB ≈ 1 TB/ngày ≈ 365 TB/năm vào object storage. Chia sẻ trực tiếp: giả định 5% hoạt động bật, mỗi 30 giây một chunk, 500.000 / 30 ≈ 17.000 request/s ở peak. Segment: mỗi hoạt động đi qua ~10 segment, 200 triệu effort/ngày ≈ 2.300/s.",
  entities: ["User", "Follow", "Activity", "Track chunk", "Segment", "Segment effort"],
  api: [
    "PUT /activities/{clientId} { type, startedAt } → Activity",
    "PUT /activities/{id}/chunks/{seq} (body: điểm GPS nén) → 204",
    "POST /activities/{id}/complete { chunkCount, checksum } → 202",
    "GET /activities/{id} → Activity { stats, polyline }",
    "GET /feed?cursor= → Activity[] của người mình follow",
    "GET /segments/{id}/leaderboard?scope=all|friends → Effort[]",
  ],
  hldWhy: [
    "App ghi điểm GPS vào **local DB** trên máy, mạng chỉ dùng để đồng bộ sau.",
    "**Activity Service** nhận chunk theo `seq` vào Track Store, ghi lại cùng `seq` không sinh dữ liệu trùng.",
    "**Track Processor** chạy bất đồng bộ sau Kafka: lọc nhiễu, tính chỉ số, rút gọn polyline và ghép segment.",
    "**Segment Index** (PostGIS) lọc segment theo bounding box trước khi so khớp chính xác từng điểm.",
    "**Leaderboard** dùng Redis sorted set mỗi segment, Activity DB giữ effort làm source of truth để dựng lại.",
  ],
  hld: {
    id: "hld-strava",
    title: "HLD — Fitness Tracking",
    h: 450,
    scenario: "App ghi GPS cục bộ, tải chunk lên khi có mạng; Track Processor xử lý sau và cập nhật bảng xếp hạng.",
    context: "Đường ghi nặng nằm trên máy người dùng; server chỉ nhận vài nghìn lần tải lên mỗi giây. Track Store giữ tuyến thô, Activity DB giữ tóm tắt và polyline, Redis giữ bảng xếp hạng. Để ý trạng thái `act#9` và số chunk trong Track Store.",
    nodes: [
      { id: "app", x: 70, y: 200, label: "Mobile app", s: "local DB", w: 120 },
      { id: "gw", x: 220, y: 200, label: "API Gateway", w: 120 },
      { id: "act", x: 390, y: 100, label: "Activity Service", w: 150 },
      { id: "feed", x: 390, y: 320, label: "Feed Service" },
      { id: "store", x: 555, y: 40, label: "Track Store", s: "S3" },
      { id: "db", x: 555, y: 160, label: "Activity DB", s: "Postgres" },
      { id: "kafka", x: 725, y: 160, label: "Kafka" },
      { id: "proc", x: 725, y: 280, label: "Track Processor" },
      { id: "seg", x: 725, y: 400, label: "Segment Index", s: "PostGIS" },
      { id: "lb", x: 555, y: 400, label: "Leaderboard", s: "Redis ZSET" },
    ],
    links: [
      ["app", "gw"],
      ["gw", "act"],
      ["gw", "feed"],
      ["act", "store"],
      ["act", "db"],
      ["db", "kafka"],
      ["kafka", "proc"],
      ["proc", "store"],
      ["proc", "seg"],
      ["proc", "lb"],
      ["proc", "db"],
      ["feed", "db"],
      ["feed", "lb"],
    ],
    variants: [
      {
        name: "Ghi khi mất mạng rồi tải lên",
        steps: [
          {
            note: "App ghi mỗi giây một điểm vào **local DB**, không gọi server nào.",
            set: { app: "act#9: 1.800 điểm, offline" },
            cut: [["app", "gw"]],
            detail: "Pace và quãng đường tính ngay trên máy từ các điểm này. Điểm ghi xuống bộ nhớ bền theo lô vài giây, nên app bị kill chỉ mất vài giây cuối. Android 14 trở lên bắt khai báo kiểu foreground service; kiểu `location` dành cho việc dùng vị trí kéo dài (https://developer.android.com/develop/background-work/services/fgs/service-types#location).",
          },
          {
            note: "Có mạng lại: tạo hoạt động bằng **id do client sinh**, gọi lại bao nhiêu lần vẫn một bản ghi.",
            uncut: [["app", "gw"]],
            msgs: [
              ["app", "gw", "PUT /activities/9f3c…"],
              ["gw", "act", "upsert"],
              ["act", "db", "INSERT … ON CONFLICT DO NOTHING"],
              ["db", "act", "act#9 UPLOADING", "ok"],
            ],
            set: { db: "act#9 UPLOADING" },
            detail: "Id là UUID sinh lúc bấm bắt đầu, nên mất response rồi gửi lại không tạo hoạt động thứ hai. Đây là idempotency key nằm ngay trong URL.",
          },
          {
            note: "Tải từng chunk theo `seq`; chunk 3 lỗi mạng thì gửi lại đúng chunk 3.",
            msgs: [
              ["app", "act", "PUT chunks/1, 2"],
              ["act", "store", "put act9/1, act9/2", "ok"],
              ["app", "act", "PUT chunks/3", "err"],
              ["app", "act", "PUT chunks/3 (retry)"],
              ["act", "store", "put act9/3", "ok"],
            ],
            set: { store: "act9: 3/3 chunk" },
            detail: "Key object là `activityId/seq`, nên ghi lại chunk 3 chỉ đè chính nó. Không phải tải lại cả tuyến khi mạng chập chờn. Xem Resumable upload và presigned URL.",
          },
          {
            note: "Gọi `complete`: DB chuyển UPLOADED và ghi event cùng transaction, trả **202**.",
            msgs: [
              ["app", "act", "POST complete {3, checksum}"],
              ["act", "db", "UPLOADED + outbox"],
              ["db", "kafka", "activity.uploaded"],
              ["act", "app", "202 Accepted", "ok"],
            ],
            set: { db: "act#9 UPLOADED" },
            good: ["db"],
            lesson: "Ghi cục bộ trước, tải lên idempotent sau: mất mạng chỉ làm chậm, không làm mất buổi chạy.",
            detail: "Server kiểm đủ 3 chunk và checksum trước khi nhận. Event đi qua outbox nên DB commit mà chưa publish thì relay gửi lại sau. App chỉ xoá bản cục bộ khi đã nhận 202.",
          },
        ],
      },
      {
        name: "Xử lý tuyến và bảng xếp hạng",
        steps: [
          {
            note: "Track Processor đọc đủ chunk, lọc điểm nhiễu và tính chỉ số chính thức.",
            msgs: [
              ["kafka", "proc", "activity.uploaded act#9"],
              ["proc", "store", "get act9/1..3"],
              ["store", "proc", "3.600 điểm", "ok"],
            ],
            set: { proc: "act#9: 10,2 km, 52:10" },
            detail: "Điểm nhảy vô lý (tốc độ không thể có giữa hai điểm) bị bỏ trước khi cộng quãng đường. Việc chạy vài giây đến vài chục giây nên không làm trong request upload. Xem Long-Running Tasks.",
          },
          {
            note: "Hỏi Segment Index các segment có bounding box giao với tuyến.",
            msgs: [["proc", "seg", "segments gần tuyến"], ["seg", "proc", "[seg#42, seg#77]", "ok"]],
            detail: "Bước lọc thô dùng spatial index nên không quét hàng triệu segment. Sau đó mới so khớp chính xác: tuyến phải đi qua điểm đầu, điểm cuối và bám dọc segment theo đúng chiều. `ST_DWithin` dùng index qua phép so bounding box (https://postgis.net/docs/ST_DWithin.html).",
          },
          {
            note: "Ghi effort vào DB, rồi `ZADD LT` để chỉ giữ thời gian **tốt nhất** của mỗi người.",
            msgs: [
              ["proc", "db", "UPSERT effort (act#9, seg#42)"],
              ["proc", "lb", "ZADD seg:42 LT 312 u7"],
              ["proc", "lb", "ZRANK seg:42 u7"],
              ["lb", "proc", "17 (hạng 18)", "ok"],
            ],
            set: { lb: "seg:42 → u7 hạng 18" },
            detail: "`LT` chỉ cập nhật khi điểm mới nhỏ hơn điểm cũ, có từ Redis 6.2 (https://redis.io/docs/latest/commands/zadd/). Effort có unique key `(activity, segment)` nên xử lý lại event không ghi đúp.",
          },
          {
            note: "Lưu polyline rút gọn và chuyển hoạt động sang READY.",
            msgs: [["proc", "db", "act#9 READY + polyline", "ok"]],
            set: { db: "act#9 READY" },
            detail: "Polyline rút gọn chỉ vài trăm điểm, đủ vẽ bản đồ nhỏ trong feed. Tuyến đầy đủ vẫn ở Track Store, chỉ đọc khi mở chi tiết.",
          },
          {
            note: "Bạn bè mở feed: đọc hoạt động READY của người mình follow, kèm polyline.",
            msgs: [
              ["app", "gw", "GET /feed"],
              ["gw", "feed", "feed(u3)"],
              ["feed", "db", "activities WHERE owner IN follows"],
              ["db", "feed", "[act#9, …]", "ok"],
              ["feed", "app", "feed + polyline", "ok"],
            ],
            good: ["feed"],
            lesson: "Đường ghi nặng chạy bất đồng bộ; feed và bảng xếp hạng chỉ đọc kết quả đã tính sẵn.",
            detail: "Feed lọc theo quyền xem của từng hoạt động trước khi trả. Ở quy mô lớn, feed chuyển sang fan-out khi ghi như News Feed.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Ghi GPS khi mất mạng thế nào để không mất điểm?",
      bad: "Gửi từng điểm lên server ngay khi đo; mất mạng thì bỏ điểm.",
      good: "Giữ điểm trong bộ nhớ app, tải hết lên khi kết thúc.",
      great: "Ghi điểm vào local DB theo lô trong foreground service, tải chunk idempotent bằng job nền có retry.",
      why: {
        bad: "Tuyến có lỗ đúng chỗ sóng yếu, quãng đường và pace sai. Mỗi điểm một request còn tốn pin và tạo tải khổng lồ cho server.",
        good: "Chạy được khi offline. Nhưng hệ điều hành kill app hoặc máy hết pin là mất cả buổi, vì RAM không bền.",
        great: "Local DB bền qua lần kill app; foreground service kiểu `location` là cách Android cho app dùng vị trí kéo dài (https://developer.android.com/develop/background-work/services/fgs/service-types#location). WorkManager lưu job vào SQLite nội bộ nên job tải lên sống qua restart và reboot (https://developer.android.com/develop/background-work/background-tasks/persistent).",
      },
    },
    {
      q: "Chịu 10 triệu hoạt động cùng lúc?",
      bad: "Mỗi điểm GPS một request, mỗi điểm một dòng trong DB quan hệ.",
      good: "App gom 30 giây một lô rồi gửi, server ghi vào time-series DB.",
      great: "Tải lên một lần khi kết thúc (hoặc chunk 30 giây chỉ khi bật chia sẻ trực tiếp); tuyến thô vào object storage, DB chỉ giữ tóm tắt.",
      why: {
        bad: "10 triệu hoạt động × 1 điểm/giây = 10 triệu insert/s, mỗi insert còn cập nhật index và WAL. Không DB quan hệ đơn lẻ nào chịu nổi.",
        good: "Lô 30 giây giảm request xuống ~333.000/s. Vẫn lớn, và phần lớn dữ liệu đó không ai xem trong lúc người chạy chưa xong.",
        great: "20 triệu hoạt động/ngày chỉ còn ~2.300 lần tải lên mỗi giây lúc peak. Tuyến là blob đọc nguyên khối nên object storage hợp hơn DB; xem Blob Storage. S3 chịu ít nhất 3.500 PUT/s mỗi prefix đã partition, nên key bắt đầu bằng id hoạt động rải tải ra nhiều prefix (https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html).",
      },
    },
    {
      q: "Lưu và hiển thị tuyến thế nào cho nhẹ?",
      bad: "Mỗi điểm một dòng trong Postgres, feed trả cả 3.600 điểm cho bản đồ nhỏ.",
      good: "Tuyến thô nén trong object storage, đọc toàn bộ mỗi lần vẽ.",
      great: "Tuyến thô trong object storage; DB giữ polyline đã rút gọn và mã hoá, feed chỉ trả polyline.",
      why: {
        bad: "20 triệu hoạt động × 3.600 điểm là 72 tỷ dòng mới mỗi ngày, index và vacuum không theo kịp. Feed 20 hoạt động còn kéo 72.000 điểm qua mạng chỉ để vẽ bản đồ nhỏ.",
        good: "Lưu rẻ và bền, nhưng feed phải đọc hàng chục object và gửi dữ liệu thừa cho bản đồ vài trăm pixel.",
        great: "Feed chỉ đọc một chuỗi vài trăm điểm nằm sẵn trong dòng Activity, không mở object nào. Douglas-Peucker bỏ điểm nằm trong ngưỡng sai số so với đường rút gọn, như `ST_Simplify` (https://postgis.net/docs/ST_Simplify.html). Encoded polyline lưu độ lệch so với điểm trước ở độ chính xác 1e5 thành một chuỗi ASCII (https://developers.google.com/maps/documentation/utilities/polylinealgorithm).",
      },
    },
    {
      q: "Bảng xếp hạng đoạn đường làm sao?",
      bad: "Mỗi lần xem chạy `GROUP BY user ORDER BY MIN(elapsed)` trên toàn bộ effort.",
      good: "Bảng `best_effort (segment, user)` cập nhật khi có effort tốt hơn, index theo `(segment, elapsed)`.",
      great: "Ghép segment bất đồng bộ qua spatial index; Redis sorted set mỗi segment với `ZADD LT`, DB giữ effort để dựng lại.",
      why: {
        bad: "Segment nổi tiếng có hàng triệu effort, mỗi lượt xem quét và gom lại từ đầu.",
        good: "Đọc top N nhanh nhờ index. Nhưng muốn biết hạng của chính mình phải đếm mọi người có thời gian nhanh hơn, với segment hàng triệu người là quét hàng triệu mục index mỗi lượt xem.",
        great: "Ghi effort và hỏi hạng đều O(log N) trong RAM, nên lượt xem bảng xếp hạng không quét DB dù segment có hàng triệu người. `ZADD` với `LT` chỉ ghi khi thời gian mới nhỏ hơn (https://redis.io/docs/latest/commands/zadd/), còn `ZRANK` trả hạng theo điểm tăng dần, tính từ 0 (https://redis.io/docs/latest/commands/zrank/). Bảng bạn bè lấy điểm của cả danh sách follow bằng một lệnh `ZMSCORE` (từ 6.2) rồi sắp xếp (https://redis.io/docs/latest/commands/zmscore/).",
      },
    },
  ],
  sims: ["idem-retry", "outbox"],
  tiers: [
    {
      title: "Ghi, lưu và xem một hoạt động",
      angle: "Thiết kế tối thiểu: app ghi tuyến, tải lên khi xong, server lưu và vẽ lại.",
      points: [
        "App ghi điểm `(lat, lng, time)` và tính quãng đường, pace ngay trên máy.",
        {
          t: "Hoạt động có id do client sinh lúc bấm bắt đầu.",
          why: "Server dùng id này làm idempotency key nên lần tải lại sau mất mạng không tạo bản sao. Xem Idempotency.",
        },
        "Server tính lại chỉ số chính thức từ tuyến đã nhận, không tin số app gửi lên.",
        "Thời gian tạm dừng không tính vào moving time và không vẽ thành đường nối.",
        "Feed đọc hoạt động của người mình follow theo thời gian bắt đầu, phân trang bằng cursor.",
      ],
    },
    {
      title: "Mười triệu người chạy cùng lúc",
      angle: "Tải nằm ở số điểm GPS, nên đẩy việc ghi về máy và xử lý sau.",
      points: [
        {
          t: "Không stream từng điểm; tải lên một lần khi kết thúc.",
          why: "Peak 10 triệu điểm/s rút còn ~2.300 lần tải lên mỗi giây vào sáng cuối tuần. Xem Scaling Writes.",
        },
        {
          t: "Chia sẻ trực tiếp gửi chunk 30 giây, chỉ khi người chạy bật.",
          why: "Bạn bè xem vị trí trễ 30 giây vẫn ổn. Server giữ vị trí mới nhất trong cache có TTL, không ghi từng chunk vào DB.",
        },
        "Track Processor scale theo độ trễ của consumer group, tách khỏi đường tải lên.",
      ],
    },
    {
      title: "Mất mạng, app bị kill, worker chết",
      angle: "Giờ hỏi mỗi mắt xích hỏng thì điểm nào mất, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "App xoá bản cục bộ chỉ sau khi `complete` trả 202.",
          why: "Trước mốc đó server chưa chắc có đủ chunk. Giữ bản cục bộ thêm vài ngày còn cho phép tải lại khi server phát hiện lỗi checksum.",
        },
        "Chunk ghi theo key `activityId/seq` nên retry chỉ đè chính nó.",
        {
          t: "Event `activity.uploaded` đi qua outbox, processor xử lý idempotent.",
          why: "Processor crash trước khi commit offset thì nhận lại event đó (at-least-once). Effort có unique key `(activity, segment)` và `ZADD LT` cho cùng kết quả khi chạy lại. Xem Outbox & CDC.",
        },
        "Redis mất dữ liệu thì dựng lại bảng xếp hạng từ bảng effort trong DB.",
        "Reconciler quét hoạt động kẹt ở UPLOADED quá lâu và đẩy lại vào queue.",
      ],
    },
    {
      title: "Lộ nhà riêng và gian lận xếp hạng",
      angle: "Tuyến GPS là dữ liệu cá nhân nhạy cảm, còn bảng xếp hạng bị gian lận.",
      points: [
        {
          t: "Privacy zone ẩn đoạn đầu và cuối tuyến quanh địa chỉ người dùng chọn.",
          why: "Tuyến chạy hằng ngày bắt đầu ở cửa nhà, nên lộ nơi ở. Cắt ở server trước khi tạo polyline công khai, bản gốc chỉ chủ sở hữu thấy. Xem Privacy Engineering & GDPR.",
        },
        "Mặc định chỉ người follow được xem; mọi API kiểm quyền theo từng hoạt động.",
        {
          t: "Effort có tốc độ phi lý cho loại hoạt động thì bị gắn cờ, không vào bảng xếp hạng.",
          why: "Ví dụ ghi là chạy bộ nhưng thật ra đi xe máy. Người dùng khác báo cáo được effort đáng ngờ; effort bị gỡ thì dựng lại sorted set của segment từ DB.",
        },
        "Giám sát độ trễ từ lúc tải lên tới READY, tỉ lệ chunk lỗi và backlog Kafka.",
      ],
    },
    {
      title: "Dữ liệu nhiều năm, nhiều nguồn",
      angle: "Dữ liệu chỉ tăng, thiết bị mới đổ về, segment mới cần ghép lại tuyến cũ.",
      points: [
        {
          t: "Tuyến thô cũ chuyển sang lớp lưu trữ rẻ hơn bằng lifecycle rule.",
          why: "Tuyến cũ hiếm khi được mở lại, polyline trong DB đủ cho feed. S3 Lifecycle chuyển object sang storage class khác sau số ngày cấu hình (https://docs.aws.amazon.com/AmazonS3/latest/userguide/object-lifecycle-mgmt.html).",
        },
        "Đồng hồ và máy tính xe đạp nhập file vào cùng pipeline chunk và `complete`.",
        {
          t: "Segment mới tạo chỉ ghép lại hoạt động trong vùng và khoảng thời gian giới hạn.",
          why: "Ghép lại toàn bộ lịch sử tốn đọc hàng trăm TB tuyến thô. Chạy dưới dạng job nền ưu tiên thấp, có giới hạn tốc độ.",
        },
        "Activity DB shard theo `user_id` khi một instance không còn đủ.",
        "Chỉ giữ sorted set cho segment có người chạy gần đây; segment ít người đọc thẳng DB.",
      ],
    },
  ],
});
