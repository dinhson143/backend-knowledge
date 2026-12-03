BK.problem({
  id: "top-k",
  level: 3,
  title: "YouTube Top K",
  hi: "top-k",
  summary: "Đếm hàng trăm nghìn lượt xem mỗi giây và trả top K video theo cửa sổ thời gian gần như tức thì.",
  topics: ["kafka", "bigdata-ds", "streams", "sharding"],
  fr: ["Truy vấn top K video nhiều view nhất (K ≤ 1000)", "Theo cửa sổ: 1 giờ, 1 ngày, 1 tháng, all-time"],
  nfr: [
    {
      t: "Kết quả trễ tối đa ~1 phút",
      why: "Bảng xếp hạng chỉ cần phản ánh xu hướng. Nhờ đó top K precompute mỗi phút thay vì cập nhật theo từng view.",
    },
    {
      t: "Query < 100ms",
      why: "Query được gọi rất nhiều (trang chủ, trending), không thể tính lúc query. Kết quả precompute trong cache, query chỉ đọc một key.",
    },
    {
      t: "~800k view/s (70B view/ngày)",
      why: "Ghi từng view vào DB ở mức này là sập. Đếm in-memory trên stream, partition theo `videoId`, flush theo batch.",
    },
    {
      t: "Chính xác (hoặc sai số nhỏ đã thống nhất với interviewer)",
      why: "Chính xác tuyệt đối cần đếm từng video, sai số nhỏ cho phép dùng sketch tiết kiệm RAM. Chốt với interviewer trước để chọn giữa heap trên count chính xác và Count-Min Sketch.",
    },
  ],
  capacity: "800k event/s vượt xa khả năng ghi của một DB → đếm in-memory trên stream, chia partition.",
  entities: ["View event", "Video", "Time window", "Top-K result"],
  api: ["GET /views/top?window=1h&k=100 → [{ videoId, views }]"],
  hldWhy: [
    "Event vào **Kafka** theo `videoId`.",
    "**Counter Workers** đếm in-memory, vì 800k view/s vượt xa khả năng ghi của DB.",
    "**Count Store** lưu theo (video, phút) để cửa sổ trượt cộng đầu trừ đuôi.",
    "**Top-K Merger** gộp top K cục bộ định kỳ vào Redis, vì tính lúc query trên hàng tỷ video không thể dưới 100ms.",
  ],
  hld: {
    id: "hld-top-k",
    title: "HLD — YouTube Top K",
    h: 370,
    scenario: "Mỗi worker đếm và giữ heap top-K của partition mình; Merger gộp thành top-K toàn cục.",
    context: "Key = videoId nên mọi view của một video tới cùng một worker; worker đếm theo bucket phút, Merger gộp N danh sách cục bộ vào Redis. Để ý số đếm, cửa sổ đang tính và top-K cục bộ dưới Counter Workers.",
    nodes: [
      { id: "player", x: 80, y: 80, label: "Video Player" },
      { id: "kafka", x: 280, y: 80, label: "Kafka", s: "partition theo videoId" },
      { id: "cw", x: 480, y: 80, label: "Counter Workers", w: 150, s: "partition 0..N" },
      { id: "store", x: 700, y: 80, label: "Count Store", s: "video × phút" },
      { id: "merger", x: 480, y: 230, label: "Top-K Merger", w: 150 },
      { id: "cache", x: 700, y: 230, label: "Top-K Cache", s: "Redis" },
      { id: "client", x: 80, y: 320, label: "Client" },
      { id: "api", x: 280, y: 320, label: "Query API" },
    ],
    links: [
      ["player", "kafka"],
      ["kafka", "cw"],
      ["cw", "store"],
      ["cw", "merger"],
      ["merger", "cache"],
      ["api", "cache"],
      ["client", "api"],
    ],
    variants: [
      {
        name: "Đếm view",
        steps: [
          {
            note: "Mỗi lượt xem phát event vào **Kafka**, partition theo videoId nên mọi view của một video vào cùng một worker.",
            msgs: [["player", "kafka", "View v123"]],
            set: { kafka: "~800k event/s" },
            detail: "Không có hai máy cùng đếm một video, nên bước gộp sau đơn giản và chính xác. Video viral có thể làm một partition quá tải, giảm bằng gộp trước ở client/edge.",
          },
          {
            note: "Worker cộng dồn theo **bucket phút** cho từng video trong partition của mình.",
            msgs: [["kafka", "cw", "batch views"], ["cw", "store", "v123 · 10:05 +1"]],
            set: { cw: "v123 @10:05 = 8,410" },
            detail: "Cộng trong RAM rồi flush định kỳ, lượng ghi giảm hàng nghìn lần. Bucket phút là đơn vị nhỏ nhất để cộng ra cửa sổ 1h, 1 ngày.",
          },
          {
            note: "Mỗi worker giữ **min-heap K** cho từng cửa sổ: video vượt đáy heap thì thay vào.",
            set: { cw: "local top-100 mỗi window" },
            detail: "Đỉnh heap là video ít view nhất trong top; vượt nó thì pop và push, O(log K). Heap chỉ là index, worker vẫn giữ count đầy đủ mọi video trong partition.",
          },
          {
            note: "Vài giây một lần, worker gửi local top-K; Merger gộp N danh sách thành **global top-K**.",
            msgs: [
              { par: [["cw", "merger", "top-100 (p0)"], ["cw", "merger", "top-100 (p1)"]] },
              ["merger", "cache", "ZADD top:1h", "ok"],
            ],
            set: { cache: "top:1h · top:1d · top:all" },
            lesson: "Gộp local top-K cho global top-K **chính xác**, vì mỗi video chỉ đếm ở một partition.",
            detail: "Video trong global top-100 chắc chắn nằm trong top-100 của partition chứa nó. Partition ngẫu nhiên thì count bị chia nhiều worker, video tổng lớn vẫn có thể không lọt top cục bộ nào.",
          },
        ],
      },
      {
        name: "Cửa sổ trượt 1 giờ",
        steps: [
          {
            note: "Top 1h phải **trừ** view đã quá 60 phút, không chỉ cộng.",
            set: { cw: "window 09:06–10:05" },
            detail: "Lúc 10:05 top 1h là tổng view 09:06–10:05. Không trừ thì \"top 1 giờ\" dần thành top all-time.",
          },
          {
            note: "Sang phút mới: cộng bucket 10:06, **trừ** bucket 09:06 vừa rơi khỏi cửa sổ.",
            msgs: [["kafka", "cw", "views 10:06"], ["store", "cw", "bucket 09:06 (trừ)", "warn"]],
            set: { cw: "window 09:07–10:06" },
            detail: "Mỗi phút chỉ một phép cộng và một phép trừ cho mỗi video có view. Cửa sổ tháng dùng bucket giờ hoặc ngày để số bucket không phình.",
          },
          {
            note: "Cập nhật heap; video tụt hạng rơi khỏi heap.",
            msgs: [["cw", "merger", "local top-100"], ["merger", "cache", "ZADD top:1h", "ok"]],
            lesson: "Sliding window là cộng đầu, trừ đuôi; bucket phút giữ chi phí trừ thấp.",
            detail: "Sau khi trừ, count **giảm** mà min-heap thuần chỉ xử lý được count tăng. Cần heap có index, hoặc chọn lại top-K từ bảng count của partition.",
          },
        ],
      },
      {
        name: "Query",
        steps: [
          {
            note: "Cache giữ sẵn kết quả đã **precompute**.",
            msgs: [
              ["client", "api", "GET /views/top?window=1h"],
              ["api", "cache", "ZRANGE top:1h 0 99 REV"],
              ["cache", "api", "100 video", "ok"],
              ["api", "client", "200 · 5ms", "ok"],
            ],
            lesson: "Luôn < 100ms vì chỉ đọc kết quả tính sẵn.",
            detail: "Một lệnh `ZRANGE` trả 100 video trong khoảng **5ms**. Đổi lại kết quả cũ vài giây, chấp nhận được với bảng xếp hạng.",
          },
        ],
      },
    ],
  },
  diagrams: [
    {
      src: "content/svg/bigdata-ds-count-min-sketch.svg",
      caption: "Count-Min Sketch dùng d × w bộ đếm cố định và lấy min nên chỉ đếm dư, hợp để lọc video nhiều view vào heap K.",
      source: "https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/",
    },
  ],
  deep: [
    {
      q: "Đếm ~800k view/giây?",
      bad: "UPDATE videos SET views = views + 1 mỗi lượt xem.",
      good: "Kafka + worker gom batch rồi ghi.",
      great: "Partition theo videoId, đếm in-memory (Flink) có checkpoint.",
      why: {
        bad: "Mỗi `UPDATE` khoá row, video hot nhận hàng nghìn update/giây trên cùng row. Tổng 800k write/s vượt xa một DB.",
        good: "Gom batch biến nghìn lần +1 thành một lần `+n`. Nhưng crash trước khi ghi là mất số đếm, và chưa rõ chia worker sao cho không đếm trùng.",
        great: "Mỗi video chỉ một worker đếm nên không contention, checkpoint lưu state + offset để khôi phục chính xác. Video cực hot chia sub-partition rồi cộng lại để một worker không thành bottleneck.",
      },
    },
    {
      q: "Tính top K thế nào?",
      bad: "Sort toàn bộ video mỗi lần query.",
      good: "Heap K trên bảng count khi query.",
      great: "Heap K cục bộ mỗi partition, merge định kỳ vào cache.",
      why: {
        bad: "Sort hàng tỷ video là O(n log n), mỗi query mất hàng giây.",
        good: "Heap K còn O(n log K), RAM O(K). Nhưng mỗi query vẫn quét toàn bộ bảng count.",
        great: "Mỗi video ở một partition nên top K toàn cục nằm trong hợp các top K cục bộ. Video hot chia sub-partition thì cộng trước khi vào heap. Chấp nhận sai số thì dùng Count-Min Sketch + heap, thay bảng count với RAM cố định bất kể số video.",
      },
    },
    {
      q: "Cửa sổ trượt 1 giờ / 1 ngày?",
      bad: "Chỉ cộng, không trừ (thành all-time).",
      good: "Tính lại từ bucket phút mỗi phút.",
      great: "Cộng đầu trừ đuôi trên bucket phút; consumer Kafka thứ hai lo phần trừ.",
      why: {
        bad: "Không trừ view đã ra khỏi cửa sổ nên kết quả thành top all-time.",
        good: "Kết quả đúng. Nhưng cửa sổ 1 ngày là cộng 1,440 bucket mỗi video mỗi phút.",
        great: "count mới = count cũ + bucket vào − bucket ra, mỗi phút hai phép tính. Consumer thứ hai đọc Kafka trễ đúng một cửa sổ và phát event trừ, chỉ cần retention dài hơn cửa sổ.",
      },
    },
  ],
  sims: ["kafka-group"],
  tiers: [
    {
      title: "Đếm đúng trên một luồng",
      angle: "Thiết kế tối thiểu: đếm chính xác và có top K để đọc.",
      points: [
        "Mỗi view là một event vào Kafka, key là `videoId`; worker cộng dồn trong RAM theo bucket phút.",
        {
          t: "Top K tính ra định kỳ và ghi vào Redis; query chỉ đọc một key.",
          why: "Tính lúc query phải quét mọi video. Precompute mỗi phút đổi độ tươi vài chục giây lấy query dưới 100ms.",
        },
        "All-time giữ riêng một bộ đếm cộng dồn, không cộng lại từ bucket phút.",
      ],
    },
    {
      title: "Video viral và RAM",
      angle: "Từ đúng sang nhanh: phân bố lệch và số video khổng lồ.",
      points: [
        {
          t: "Gộp view trước khi vào Kafka (ở edge hoặc client) để partition của video viral không quá tải.",
          why: "Hàng trăm nghìn event/s cho một video cùng vào một partition là điểm nghẽn. Gộp thành một event mang `+n` giảm hàng nghìn lần.",
        },
        {
          t: "Video cực hot chia sub-partition rồi cộng lại trước khi vào heap.",
          why: "Chia ngẫu nhiên thì count nằm rải nhiều worker. Merger phải cộng đủ các phần trước khi so với top K.",
        },
        {
          t: "Cửa sổ tháng dùng bucket giờ hoặc ngày để số bucket không phình.",
          why: "Cửa sổ 1 ngày với bucket phút là 1,440 bucket mỗi video. Bucket thô hơn đổi độ chính xác ở mép cửa sổ lấy bộ nhớ nhỏ.",
        },
        "Chấp nhận sai số thì Count-Min Sketch + heap đưa RAM về mức cố định bất kể số video.",
      ],
    },
    {
      title: "Worker chết, event đến muộn",
      angle: "Từ nhanh sang bền: crash và event sai thứ tự không được làm lệch số đếm.",
      points: [
        {
          t: "Checkpoint lưu state cùng offset Kafka, để worker mới nối tiếp mà không đếm thiếu hay trùng.",
          why: "Cơ chế checkpoint của Flink ghi state và vị trí đọc nhất quán với nhau. Khôi phục xong thì đếm tiếp từ đúng offset đó.",
        },
        {
          t: "Event đến muộn xếp vào bucket theo thời điểm xảy ra, dùng watermark với độ lệch tối đa đã chọn.",
          why: "Watermark là mốc tiến độ event time; với `forBoundedOutOfOrderness` nó bằng timestamp lớn nhất đã thấy trừ một khoảng cố định (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/event-time/generating_watermarks/). Event trễ hơn khoảng đó cần quy tắc riêng, ví dụ tính vào bucket hiện tại.",
        },
        "Merger chết thì cache giữ kết quả cũ kèm thời điểm tạo; API vẫn trả, cảnh báo khi quá cũ.",
      ],
    },
    {
      title: "View giả và độ tin cậy",
      angle: "Từ bền sang an toàn: số view có thể bị thổi phồng và cần chứng minh là đúng.",
      points: [
        "Lọc view giả trước khi đếm: giới hạn view mỗi phiên, bỏ bot đã biết, tính một lần mỗi người trong khoảng ngắn.",
        "Event đếm không mang thông tin định danh người xem; chỉ giữ `videoId`, thời điểm và vùng.",
        "Theo dõi consumer lag và tuổi của top K trong cache; lag vượt ngưỡng thì cảnh báo trước khi trễ quá một phút.",
        {
          t: "Định kỳ so sketch với đếm chính xác trên mẫu để biết sai số thực tế.",
          why: "Count-Min Sketch chỉ đếm dư, mức dư phụ thuộc kích thước bảng (https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/). Đo thực tế mới biết có cần tăng kích thước.",
        },
      ],
    },
    {
      title: "Chính xác dần và chi phí",
      angle: "Từ an toàn sang tiến hoá: thêm chiều truy vấn và đổi chính xác lấy chi phí.",
      points: [
        {
          t: "Job batch đêm tính lại đếm chính xác từ log event để sửa số liệu của luồng realtime.",
          why: "Luồng realtime ưu tiên nhanh nên có thể sai nhẹ (sketch, event muộn). Log Kafka giữ lâu hoặc kho lạnh cho phép tính lại cho đúng.",
        },
        "Top K theo vùng hoặc danh mục chạy cùng pipeline, thêm chiều vào key đếm.",
        "Bucket cũ gom lên giờ, ngày rồi chuyển kho lạnh; chỉ giữ bucket phút cho cửa sổ ngắn.",
        "Cân bộ nhớ: đếm chính xác tốn RAM theo số video, sketch cố định; chọn theo sai số cho phép của từng cửa sổ.",
      ],
    },
  ],
});
