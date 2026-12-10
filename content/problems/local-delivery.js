BK.problem({
  id: "local-delivery",
  level: 2,
  title: "Giao hàng nhanh từ kho gần (Gopuff)",
  hi: "gopuff",
  summary: "Khách thấy hàng còn trong các kho nhỏ quanh mình, đặt nhiều món một lần mà không bán quá tồn, và biết bao lâu thì hàng tới.",
  topics: ["pattern-proximity", "pattern-contention", "db-locking", "caching", "outbox-cdc", "idempotency", "sharding"],
  fr: [
    "Khách xem món nào còn hàng ở các kho giao tới được vị trí của mình",
    "Tồn kho tính theo từng kho; món còn hàng là tổng tồn của các kho gần",
    "Đặt nhiều món trong một đơn, không bán quá số hàng thật trong kho",
    "Hiển thị thời gian giao ước lượng (ETA) khi xem hàng và khi đặt",
    "Kho cập nhật tồn khi nhập hàng, nhặt hàng hoặc phát hiện hàng hỏng",
  ],
  nfr: [
    {
      t: "Xem hàng còn **dưới 100 ms**, chấp nhận lệch vài giây",
      why: "Trang danh mục là nơi khách lướt nhiều nhất, chậm thì khách bỏ đi. Lệch vài giây chấp nhận được vì bước đặt đơn kiểm lại tồn ở nguồn sự thật.",
    },
    {
      t: "Đặt đơn **strong consistency**: hai khách không mua cùng một món hàng vật lý",
      why: "Bán quá tồn nghĩa là shipper tới kho không có hàng, phải huỷ và hoàn tiền. Tồn kho nằm trong một database có transaction, không trong cache.",
    },
    {
      t: "Đơn nhiều món là all-or-nothing trong phạm vi kho được chọn",
      why: "Khách đặt sữa và bánh mà chỉ trừ được sữa thì đơn dở dang. Mọi lệnh trừ tồn của một đơn chạy trong một transaction.",
    },
    {
      t: "Quy mô giả định: 10.000 kho, 100.000 mặt hàng, 10 triệu đơn mỗi ngày",
      why: "Tồn kho chỉ khoảng 5 GB nên vừa một database. Cái khó là tải đọc ở trang danh mục và tranh chấp ở món sắp hết.",
    },
  ],
  capacity: "Giả định 10 triệu đơn/ngày, 5 món mỗi đơn, 20 lần xem hàng cho mỗi đơn, peak ×5, mỗi kho bán 5.000 mặt hàng, mỗi dòng tồn ~100 byte, bán kính giao 10 km. Đặt đơn: 10.000.000 / 86.400 ≈ 116 đơn/s, peak ≈ 580 đơn/s, tức ≈ 2.900 lệnh trừ tồn/s. Xem hàng: 200 triệu/ngày ≈ 2.300/s, peak ≈ 11.600/s. Tồn kho: 10.000 kho × 5.000 mặt hàng mỗi kho = 50 triệu dòng × ~100 byte ≈ 5 GB, vừa một database. ETA: bán kính 10 km phủ khoảng 314 km², với ô H3 độ phân giải 8 (~0,74 km²) là ~425 ô mỗi kho, tổng ≈ 4,25 triệu cặp (kho, ô). Ma trận tính theo origin × destination: một kho × 425 ô = 425 phần tử, dưới trần 625 (trần chỉ 100 nếu dùng `TRAFFIC_AWARE_OPTIMAL`), nên một lần làm mới tốn ≈ 10.000 request.",
  entities: [
    "DistributionCenter (id, region, vị trí, giờ mở)",
    "Item (id, tên, giá)",
    "Inventory (dc_id, item_id, qty) — CHECK qty ≥ 0",
    "Order (id, idempotency_key, dc_id, status, expires_at)",
    "OrderLine (order_id, item_id, qty)",
    "CellDc (h3_cell, dc_id, travel_min)",
  ],
  api: [
    "GET /availability?lat&lng&items=… → [{ itemId, available, etaMin }]",
    "POST /orders { lat, lng, lines[] } + header Idempotency-Key → 201 { orderId, dcId, etaMin } | 409 { hết: [itemId] }",
    "POST /orders/{id}/confirm (sau khi thanh toán) → 200",
    "PUT /dcs/{id}/inventory/{itemId} { delta, reason } (kho nhập, hỏng, kiểm kê)",
  ],
  hldWhy: [
    "**Cell → DC** tính sẵn ô H3 nào được kho nào giao tới kèm thời gian đi đường, nên đường đọc không gọi API bản đồ.",
    "**Availability API** cộng tồn của các kho ứng viên từ **Inventory cache**, chịu được lệch vài giây.",
    "**Order Service** trừ tồn bằng UPDATE có điều kiện trong một transaction trên **Postgres leader**, nguồn sự thật duy nhất của tồn kho.",
    "**Outbox + CDC** đẩy thay đổi tồn sang cache, và đơn đã thanh toán sang kho nhặt hàng, sau khi transaction đã commit.",
    "**Travel time job** làm mới ma trận thời gian đi đường theo lịch, tách khỏi request của khách.",
  ],
  hld: {
    id: "hld-local-delivery",
    title: "HLD — Giao hàng nhanh từ kho gần",
    h: 400,
    scenario: "Đọc tồn từ cache theo các kho gần, đặt đơn trừ tồn có điều kiện trên Postgres leader.",
    context: "Hai đường tách biệt: xem hàng được phép lệch vài giây, đặt đơn thì không. Để ý dòng tồn sữa ở DC1 trên Postgres và trong cache.",
    nodes: [
      { id: "client", x: 70, y: 200, label: "Khách" },
      { id: "avail", x: 270, y: 80, label: "Availability API", w: 150 },
      { id: "order", x: 270, y: 320, label: "Order Service", w: 150 },
      { id: "cell", x: 490, y: 80, label: "Cell → DC", s: "DC1 12 phút" },
      { id: "travel", x: 490, y: 200, label: "Travel time job" },
      { id: "pg", x: 490, y: 320, label: "Postgres leader", s: "DC1 sữa: 1" },
      { id: "cache", x: 700, y: 80, label: "Inventory cache", s: "DC1 sữa: 1" },
      { id: "dc", x: 700, y: 320, label: "Kho DC1", s: "chờ đơn" },
    ],
    links: [
      ["client", "avail"],
      ["client", "order"],
      ["avail", "cell"],
      ["avail", "cache"],
      ["travel", "cell"],
      ["order", "cell"],
      ["order", "pg"],
      ["pg", "cache"],
      ["pg", "dc"],
    ],
    variants: [
      {
        name: "Xem hàng rồi đặt đơn",
        steps: [
          {
            note: "Đổi vị trí khách thành **ô H3**, tra sẵn các kho giao tới được.",
            msgs: [
              ["client", "avail", "sữa còn không? (lat, lng)"],
              ["avail", "cell", "ô 88… → kho nào?"],
              ["cell", "avail", "DC1 12 phút, DC2 18 phút", "ok"],
            ],
            detail: "Bảng ô → kho đã tính sẵn bằng thời gian đi đường thật, không phải đường chim bay. Đường đọc chỉ là một lookup theo khoá.",
          },
          {
            note: "Cộng tồn của DC1 và DC2 từ **cache**, trả kèm ETA.",
            msgs: [
              ["avail", "cache", "HMGET DC1, DC2 sữa"],
              ["cache", "avail", "1 + 0", "ok"],
              ["avail", "client", "còn 1, ~20 phút", "ok"],
            ],
            lesson: "Đường xem hàng không chạm database chính.",
            detail: "ETA = thời gian chờ nhặt ở kho + thời gian đi đường của kho được chọn. Con số có thể lệch vài giây vì cache cập nhật sau commit.",
          },
          {
            note: "Đặt đơn: **trừ tồn có điều kiện** trong một transaction kèm outbox.",
            msgs: [
              ["client", "order", "POST /orders (Idempotency-Key)"],
              ["order", "cell", "kho ứng viên"],
              ["order", "pg", "UPDATE qty = qty - 1 WHERE qty >= 1", "ok"],
              ["order", "client", "201 đơn #81, DC1", "ok"],
            ],
            set: { pg: "DC1 sữa: 0 · đơn #81" },
            detail: "Đơn nhiều món thì trừ từng dòng theo thứ tự `(dc_id, item_id)`; một lệnh cập nhật 0 dòng là rollback cả đơn. Đơn ở `PENDING` giữ hàng tới khi thanh toán.",
          },
          {
            note: "CDC đẩy tồn mới sang **cache**; thanh toán xong, đơn mới sang **kho**.",
            msgs: [
              ["pg", "cache", "DC1 sữa = 0", "ok"],
              ["client", "order", "POST /orders/81/confirm"],
              ["order", "pg", "PENDING → PAID + outbox", "ok"],
              ["pg", "dc", "đơn #81: nhặt hàng", "ok"],
            ],
            set: { cache: "DC1 sữa: 0", dc: "đang nhặt #81" },
            lesson: "Database là nguồn sự thật; cache và kho nhận thay đổi sau commit nên không thấy đơn chưa thành.",
          },
        ],
      },
      {
        name: "Hai khách giành hộp sữa cuối",
        steps: [
          {
            note: "Cả hai thấy **còn 1** từ cache và cùng đặt.",
            msgs: [{ par: [["client", "order", "A: sữa ×1"], ["client", "order", "B: sữa ×1"]] }],
            detail: "Cache đúng ở thời điểm đọc nhưng không giữ hàng cho ai. Quyết định thuộc về database.",
          },
          {
            note: "A khoá dòng trước; B **chờ** rồi đánh giá lại `WHERE qty >= 1`.",
            msgs: [
              ["order", "pg", "A: UPDATE … WHERE qty >= 1", "ok"],
              ["order", "pg", "B: UPDATE … (chờ khoá dòng)", "warn"],
            ],
            set: { pg: "DC1 sữa: 0 · đơn A" },
            detail: "Ở Read Committed, lệnh UPDATE thứ hai chờ transaction đầu commit rồi kiểm lại điều kiện trên phiên bản dòng mới. Lúc đó `qty = 0` nên điều kiện sai.",
          },
          {
            note: "B nhận **0 dòng**: rollback cả đơn, trả 409 kèm món đã hết.",
            msgs: [
              ["pg", "order", "B: 0 rows", "err"],
              ["order", "client", "409 { hết: sữa }", "err"],
            ],
            lesson: "Một câu UPDATE có điều kiện thay cho đọc rồi ghi: không bán quá tồn, không cần lock phân tán.",
            detail: "Client làm mới danh mục và gợi ý món thay thế. `CHECK (qty >= 0)` là lưới cuối nếu code quên điều kiện.",
          },
          {
            note: "A không thanh toán: hết **hạn giữ hàng**, job trả tồn lại.",
            msgs: [
              ["order", "pg", "đơn A quá expires_at → huỷ, qty + 1", "warn"],
              ["pg", "cache", "DC1 sữa = 1", "ok"],
            ],
            set: { pg: "DC1 sữa: 1 · đơn A huỷ", cache: "DC1 sữa: 1" },
            detail: "Chuyển trạng thái `PENDING → EXPIRED` có điều kiện và cộng tồn trong cùng transaction, nên job chạy lặp cũng chỉ trả hàng một lần.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Hai khách cùng mua món cuối, làm sao không bán quá tồn?",
      bad: "Đọc tồn, kiểm trong code rồi ghi lại.",
      good: "`SELECT … FOR UPDATE` từng dòng rồi trừ.",
      great: "UPDATE có điều kiện `qty >= n` theo thứ tự cố định, một transaction cho cả đơn.",
      why: {
        bad: "Hai request cùng đọc 1, cùng thấy đủ rồi cùng ghi 0, nên lần ghi sau đè lần trước (lost update) và một hộp sữa thành hai đơn. Xem Dealing with Contention.",
        good: "Khoá dòng trước khi đọc nên không bán quá tồn, nhưng mỗi món tốn thêm một vòng SELECT và giữ khoá lâu hơn. Hai đơn khoá các dòng theo thứ tự khác nhau còn có thể deadlock.",
        great: "Ở Read Committed, UPDATE thứ hai chờ rồi đánh giá lại `WHERE` trên dòng mới (https://www.postgresql.org/docs/current/transaction-iso.html). Khoá các dòng theo cùng thứ tự `(dc_id, item_id)` tránh deadlock (https://www.postgresql.org/docs/current/explicit-locking.html). Lệnh nào cập nhật 0 dòng thì rollback cả đơn, nên mỗi món chỉ một câu lệnh mà vẫn all-or-nothing.",
      },
    },
    {
      q: "\"Giao tới được\" tính thế nào cho đúng và rẻ?",
      bad: "Tính khoảng cách đường chim bay tới mọi kho mỗi request.",
      good: "Geo index tìm kho trong bán kính, rồi gọi API bản đồ lấy thời gian đi đường.",
      great: "Tính sẵn bảng ô H3 → kho kèm thời gian đi đường, làm mới theo lịch.",
      why: {
        bad: "Quét 10.000 kho mỗi request là phí, và sông hay cao tốc làm kho gần theo đường chim bay có thể xa theo đường đi.",
        good: "Geo index lọc nhanh các kho trong bán kính (xem Proximity-Based Services). Nhưng gọi API bản đồ ngay trên đường đọc thêm một vòng mạng ra ngoài, khó giữ dưới 100 ms, và số lần gọi tăng theo 11.600 lượt xem mỗi giây lúc peak.",
        great: "Ô H3 độ phân giải 8 có diện tích trung bình khoảng 0,74 km² (https://h3geo.org/docs/core-library/restable/), nên vị trí khách đổi thành khoá tra cứu. Job dùng ma trận tuyến đường, tối đa 625 phần tử mỗi request, chỉ 100 nếu chọn `TRAFFIC_AWARE_OPTIMAL` (https://developers.google.com/maps/documentation/routes/compute_route_matrix). Tắc đường giờ cao điểm thì làm mới bảng theo khung giờ.",
      },
    },
    {
      q: "Xem hàng 11.600 request/s mà vẫn dưới 100 ms?",
      bad: "Mỗi request cộng tồn từ Postgres leader.",
      good: "Đọc từ read replica.",
      great: "Cache tồn theo kho cập nhật qua CDC, đặt đơn kiểm lại trên leader.",
      why: {
        bad: "Đường đọc tranh tài nguyên với đường đặt đơn trên cùng leader, và peak làm cả hai chậm.",
        good: "Replica gánh bớt tải đọc khỏi leader, nhưng độ trễ sao chép (replication lag) không có trần cố định, và mỗi lượt xem vẫn là một query cộng nhiều dòng. Xem Scaling Reads.",
        great: "Hash `inv:{dc}` giữ tồn từng món; mỗi kho ứng viên chỉ cần một `HMGET`, chi phí O(N) theo số món hỏi (https://redis.io/docs/latest/commands/hmget/), rồi app cộng lại, nên dễ dưới 100 ms. CDC cập nhật sau commit (xem Outbox & CDC). Cache lệch chỉ làm khách thấy sai vài giây, còn 409 ở bước đặt mới là câu trả lời đúng.",
      },
    },
    {
      q: "Đơn có món kho gần nhất hết thì chia kho thế nào, ETA ra sao?",
      bad: "Luôn lấy kho gần nhất, thiếu món thì báo hết.",
      good: "Chia đơn cho nhiều kho bằng nhiều transaction riêng.",
      great: "Ưu tiên một kho đủ hàng có ETA nhỏ nhất; chia kho chỉ trong cùng region để vẫn một transaction.",
      why: {
        bad: "Kho thứ hai chỉ xa hơn 6 phút vẫn có hàng mà khách bị từ chối, nên mất đơn vô ích.",
        good: "Transaction thứ hai thất bại sau khi transaction đầu đã commit thì phải bù bằng compensating transaction của saga (https://learn.microsoft.com/en-us/azure/architecture/patterns/saga). Hai shipper còn làm chi phí giao gấp đôi.",
        great: "Một kho đủ hàng nghĩa là một shipper và một transaction; ETA = thời gian chờ nhặt (hàng đợi ở kho × thời gian nhặt trung bình) + thời gian đi đường. Khi buộc phải chia, mỗi ô chỉ gán cho kho của đúng một region và shard theo region, nên trừ tồn nhiều kho vẫn là một transaction trong một database, không cần saga. Xem Sharding & Partitioning.",
      },
    },
  ],
  sims: ["seat", "outbox", "idem-retry"],
  tiers: [
    {
      title: "Một database, bán đúng số hàng",
      angle: "Thiết kế tối thiểu đúng cho vài kho, chưa lo tải hay lỗi.",
      points: [
        {
          t: "Postgres giữ bảng `inventory(dc_id, item_id, qty)` kèm `CHECK (qty >= 0)`.",
          why: "Constraint là lưới cuối: code nào quên điều kiện thì transaction lỗi thay vì tồn âm.",
        },
        "Đặt đơn trừ tồn bằng UPDATE có điều kiện trong một transaction cho mọi món.",
        {
          t: "Tìm kho trong bán kính bằng geo index trên vị trí kho.",
          why: "Với 10.000 kho, một query bán kính trên index đủ nhanh. Xem Proximity-Based Services.",
        },
        "ETA ban đầu = thời gian nhặt cố định + khoảng cách chia tốc độ trung bình.",
      ],
    },
    {
      title: "Hơn mười nghìn lượt xem mỗi giây",
      angle: "Tải đọc gấp khoảng 20 lần tải đặt đơn và tập trung vào giờ cao điểm.",
      points: [
        "Tính sẵn bảng ô H3 → kho kèm thời gian đi đường.",
        "Cache tồn theo kho trong Redis, CDC cập nhật sau commit.",
        {
          t: "Shard tồn kho và đơn theo region, mỗi region một cụm Postgres.",
          why: "Tồn kho chỉ khoảng 5 GB nên không shard vì dung lượng mà để chia tải đặt đơn và cô lập sự cố giữa các vùng. Mỗi ô thuộc đúng một region nên một đơn không bao giờ vắt qua hai shard.",
        },
      ],
    },
    {
      title: "Thanh toán lỗi, request lặp, kho sai",
      angle: "Giờ hỏi điều gì xảy ra khi request lặp, thanh toán hỏng hoặc số trong hệ thống khác hàng trên kệ.",
      points: [
        {
          t: "`Idempotency-Key` cho POST /orders, unique trong bảng đơn.",
          why: "Client timeout rồi gửi lại thì nhận lại đơn cũ thay vì trừ tồn lần hai. Xem Idempotency.",
        },
        {
          t: "Đơn giữ hàng ở `PENDING` có `expires_at`; quá hạn thì job trả tồn.",
          why: "Chuyển trạng thái có điều kiện và cộng tồn cùng transaction nên job chạy lặp vẫn chỉ trả một lần.",
        },
        {
          t: "Thanh toán xong, outbox ghi cùng transaction chuyển `PAID` để kho chắc chắn nhận đơn.",
          why: "Commit rồi crash trước khi báo kho thì relay vẫn còn bản ghi để gửi lại. Kho xử lý theo `order_id` nên nhận trùng không sao.",
        },
        "Nhân viên nhặt báo thiếu hàng: trừ tồn về số thật, đổi món hoặc chuyển phần thiếu sang kho khác.",
      ],
    },
    {
      title: "Chống gom hàng và đo độ lệch",
      angle: "Từ \"đúng khi mọi người tử tế\" sang \"không bị lạm dụng và biết khi nào số liệu sai\".",
      points: [
        {
          t: "Giới hạn số lượng mỗi món mỗi khách và rate limit đặt đơn.",
          why: "Bot gom món hiếm rồi huỷ sẽ giữ hàng khỏi khách thật trong suốt thời gian giữ hàng.",
        },
        "Kho chỉ sửa tồn của chính mình, mọi thay đổi ghi kèm lý do và người làm.",
        {
          t: "Metric: tỉ lệ 409 sau khi cache báo còn, tỉ lệ nhặt thiếu, sai số ETA.",
          why: "409 tăng là cache lệch hoặc CDC trễ. Nhặt thiếu tăng là tồn trong hệ thống khác kệ thật. Sai số ETA lệch về một phía là bảng thời gian đi đường đã cũ.",
        },
      ],
    },
    {
      title: "ETA sát thực tế, ít gọi bản đồ",
      angle: "Hệ thống đã chạy: chi phí gọi API bản đồ và độ chính xác ETA quyết định trải nghiệm.",
      points: [
        {
          t: "Hiệu chỉnh ETA bằng thời gian giao thực tế theo kho, ô và khung giờ.",
          why: "Lịch sử giao bắt được những thứ ma trận đường không có: thang máy, bãi đỗ, giờ tan tầm. So ETA với thực tế trước khi thay công thức cũ.",
        },
        {
          t: "Chỉ làm mới cặp (kho, ô) có đơn, giãn lịch cho ô ít khách.",
          why: "Làm mới toàn bộ ~4,25 triệu cặp tốn ~10.000 request ma trận mỗi lần; phần lớn ô hiếm khi có đơn.",
        },
        {
          t: "Thêm kho mới: tính bảng ô → kho cho kho đó rồi mới mở bán.",
          why: "Kho chưa có trong bảng thì khách không thấy hàng của nó; bật trước khi có dữ liệu ETA thì hiển thị sai.",
        },
      ],
    },
  ],
});
