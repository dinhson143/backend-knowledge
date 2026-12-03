BK.problem({
  id: "yelp",
  level: 1,
  title: "Local Business Search (Yelp)",
  hi: "yelp",
  summary: "Tìm quán theo vị trí + từ khoá trong < 500ms; review mỗi người một lần, rating trung bình luôn đúng.",
  topics: ["search", "indexing", "pattern-proximity", "pattern-scaling-reads", "outbox-cdc"],
  fr: [
    "Tìm business theo vị trí, bán kính, tên, category",
    "Xem chi tiết business và review",
    "Viết review 1–5 sao (mỗi user một review/business)",
  ],
  nfr: [
    {
      t: "Search < 500ms",
      why: "User tìm quán khi đang ngoài đường, chậm là mở app khác. Cần geo index + text index trong một engine, không tính khoảng cách tới mọi business.",
    },
    {
      t: "100M DAU, 10M business",
      why: "Bài toán là throughput, không phải dung lượng: 10M business chỉ vài chục GB. Nhân bản index search (replica) thay vì shard sâu.",
    },
    {
      t: "Đọc gấp nhiều lần ghi",
      why: "Business và review ít đổi so với lượng search. Đồng bộ sang ES với latency ngắn là đủ, index ổn định và cache hiệu quả.",
    },
    {
      t: "Rating trung bình hiển thị đúng",
      why: "Rating sai làm mất tin tưởng của cả user lẫn chủ quán. Cập nhật `sum`/`count` trong cùng transaction với ghi review.",
    },
  ],
  capacity: "10M business × vài KB ≈ vài chục GB — vừa một search cluster nhỏ; thách thức là query kết hợp vị trí + text.",
  entities: ["Business", "Review", "User", "Location"],
  api: [
    "GET /businesses/search?lat&lng&radius&q&category",
    "GET /businesses/{id}",
    "POST /businesses/{id}/reviews { rating, text }",
  ],
  hldWhy: [
    "**Elasticsearch** với `geo_point` và inverted index kết hợp vị trí, text, filter trong một query, việc Postgres khó làm nhanh.",
    "**Postgres** giữ dữ liệu gốc vì review và rating cần transaction.",
    "Tách hai đường để scale search độc lập, vì 10M business chỉ vài chục GB nên chưa cần sharding phức tạp.",
  ],
  hld: {
    id: "hld-yelp",
    title: "HLD — Local Business Search",
    h: 330,
    scenario: "Search vào Elasticsearch (geo + text); review ghi Postgres rồi đồng bộ sang ES qua CDC.",
    context: "Mỗi business được index với `geo_point` và các trường text; Postgres là nguồn sự thật có transaction và unique constraint. Để ý rating của b7: Postgres cập nhật trước, ES sau.",
    nodes: [
      { id: "client", x: 80, y: 170, label: "Client" },
      { id: "gw", x: 260, y: 170, label: "API Gateway" },
      { id: "search", x: 460, y: 80, label: "Search Service" },
      { id: "biz", x: 460, y: 260, label: "Business Service", w: 150 },
      { id: "es", x: 680, y: 80, label: "Elasticsearch", s: "geo_point + text" },
      { id: "pg", x: 680, y: 260, label: "Postgres", s: "b7: 4.31 ★ (1,203)" },
    ],
    links: [["client", "gw"], ["gw", "search"], ["gw", "biz"], ["search", "es"], ["biz", "pg"], ["pg", "es"]],
    variants: [
      {
        name: "Tìm quán gần",
        steps: [
          {
            note: "User tìm “phở” trong bán kính 2km.",
            msgs: [["client", "gw", "GET /search?q=phở&r=2km"], ["gw", "search", "search"]],
            detail: "Request kèm toạ độ hiện tại, đã qua xác thực và rate limit ở gateway. Search Service không đụng Postgres: đường đọc tách hẳn đường ghi.",
          },
          {
            note: "Elasticsearch kết hợp **geo_distance filter** + full-text + category trong một query.",
            msgs: [["search", "es", "geo_distance 2km + match phở"], ["es", "search", "48 quán", "ok"]],
            detail: "BKD tree lọc khoảng cách mà không tính tới mọi quán, inverted index lo text, kết quả **48 quán** xếp theo độ khớp, khoảng cách và rating. Postgres với `LIKE '%phở%'` + Haversine phải quét toàn bảng (`pg_trgm` giúp phần text nhưng không xếp hạng độ liên quan).",
          },
          {
            note: "Trả danh sách kèm rating đã tính sẵn.",
            msgs: [["search", "client", "200 · 20 kết quả", "ok"]],
            lesson: "Một search engine xử lý cả vị trí lẫn text; tránh `LIKE` + tính khoảng cách trên Postgres.",
            detail: "Rating và số review nằm sẵn trong document ES, không join hay `AVG()` lúc query. Ảnh, giờ mở cửa cũng có sẵn nên một lần gọi đủ dựng trang.",
          },
        ],
      },
      {
        name: "Viết review",
        steps: [
          {
            note: "User đánh giá 5 sao.",
            msgs: [["client", "gw", "POST /businesses/7/reviews"], ["gw", "biz", "createReview"]],
            detail: "Đường ghi vào Postgres vì cần transaction và ràng buộc toàn vẹn, thứ ES không đảm bảo.",
          },
          {
            note: "Mỗi user một review/business nhờ **unique constraint** (user_id, business_id).",
            msgs: [["biz", "pg", "INSERT review"], ["pg", "biz", "ok", "ok"]],
            detail: "Unique index kiểm ngay lúc insert, hai request cùng lúc thì chỉ một dòng được tạo. Insert thành công nghĩa là review đầu tiên của user cho quán này.",
          },
          {
            note: "Trong **cùng transaction**: `sum_rating + 5`, `num_reviews + 1`, ra avg mới mà không quét lại review cũ.",
            msgs: [["biz", "pg", "UPDATE sum=sum+5, n=n+1"]],
            set: { pg: "b7: 4.32 ★ (1,204)" },
            detail: "`sum_rating / num_reviews` là O(1) thay vì `AVG()` trên 1,203 review; `= x + 5` atomic theo row lock, rollback thì cả hai cùng không đổi. Một review 5 sao chỉ đẩy trung bình lên ~0.0006, nhảy 4.31 lên 4.32 là do làm tròn (trung bình cũ thực ~4.3145).",
          },
          {
            note: "Đồng bộ sang Elasticsearch qua **CDC** để search thấy rating mới.",
            msgs: [["pg", "es", "CDC", "warn"]],
            set: { es: "b7 rating 4.32" },
            lesson: "Lưu tổng + số lượng để cập nhật avg O(1); unique constraint chặn review trùng.",
            detail: "Debezium đọc WAL, đẩy qua Kafka vào ES; **dual write** có thể thành công một nửa khi crash. ES trễ vài giây (mũi tên vàng), chấp nhận được với rating.",
          },
        ],
      },
      {
        name: "Review trùng",
        steps: [
          {
            note: "User gửi review thứ hai cho cùng quán (hoặc bấm hai lần).",
            msgs: [
              ["client", "gw", "POST /businesses/7/reviews"],
              ["gw", "biz", "createReview"],
              ["biz", "pg", "INSERT review"],
              ["pg", "biz", "unique violation", "err"],
              ["biz", "client", "409 đã review", "err"],
            ],
            lesson: "Ràng buộc ở DB chứ không chỉ ở code, để chống race khi request đến cùng lúc.",
            detail: "Kiểm bằng code (`SELECT` rồi `INSERT`) thì hai request đồng thời đều thấy \"chưa có\": lỗi **check-then-act**. Constraint ở DB không bị race, transaction rollback nên `sum_rating` không bị cộng sai.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Search theo vị trí nhanh?",
      bad: "Tính khoảng cách tới mọi business.",
      good: "PostGIS hoặc geohash index trong Postgres.",
      great: "Elasticsearch `geo_point` kết hợp text và filter trong một query.",
      why: {
        bad: "Mỗi query tính khoảng cách tới 10M business, mất hàng giây ở 100M DAU.",
        good: "Chỉ xét business lân cận nên nhanh hơn nhiều. Planner gộp được index bằng bitmap AND/OR (https://www.postgresql.org/docs/current/indexes-bitmap-scans.html), nhưng xếp hạng trộn độ liên quan text với khoảng cách thì không index nào làm sẵn.",
        great: "`geo_point` và inverted index cùng document nên một query lọc, khớp text và ranking cùng lúc. Dữ liệu ít đổi nên index ổn định, không rebuild liên tục. Quadtree hoặc Geohash là phương án thay thế.",
      },
    },
    {
      q: "Rating trung bình?",
      bad: "AVG() trên toàn bộ review mỗi lần xem.",
      good: "Cron tính lại định kỳ.",
      great: "Cập nhật `sum` và `count` trong cùng transaction với ghi review.",
      why: {
        bad: "Mỗi lượt xem đọc toàn bộ review, nặng với quán hàng chục nghìn review.",
        good: "Lúc xem chỉ đọc một số. Nhưng trễ tới một chu kỳ cron, user vừa review không thấy rating đổi.",
        great: "`UPDATE … SET sum = sum + ?, n = n + 1` chạy cùng transaction với insert nên rating đúng ngay, đọc chỉ là `sum/count`. Cộng dồn atomic nên hai review đồng thời không mất cập nhật.",
      },
    },
    {
      q: "Tìm theo tên thành phố / quận?",
      bad: "So khớp chuỗi tên địa điểm.",
      good: "Bảng location có polygon.",
      great: "ES `geo_shape` với polygon thành phố hoặc quận, lọc trong cùng query.",
      why: {
        bad: "Tên không chuẩn hoá (\"Q1\", \"Quận 1\", \"District 1\") nên bỏ sót, và chuỗi không cho biết ranh giới thật.",
        good: "Polygon cho point-in-polygon chính xác. Nhưng polygon ở Postgres, search ở ES, phải query hai hệ rồi giao kết quả.",
        great: "`geo_shape` lưu polygon trong ES nên lọc quận và khớp text trong một request. Hết bước giao kết quả giữa hai hệ.",
      },
    },
  ],
  sims: ["inverted-index", "outbox"],
  tiers: [
    {
      title: "Tìm quán và viết review",
      angle: "Thiết kế tối thiểu: search và ghi review tách đường.",
      points: [
        "Search vào Elasticsearch với `geo_distance` cộng text và category; Postgres giữ dữ liệu gốc.",
        "Review chỉ ghi qua Postgres; mỗi user một review nhờ unique `(user_id, business_id)`.",
        "Rating lưu `sum` và `count`, cập nhật cùng transaction với review.",
      ],
    },
    {
      title: "100 triệu người dùng mỗi ngày",
      angle: "Từ đúng sang nhanh: đọc tăng, cache và phân trang phải rẻ.",
      points: [
        {
          t: "Cache kết quả theo toạ độ làm tròn thành ô cộng từ khoá, TTL vài phút.",
          why: "Hai người đứng cách vài chục mét hỏi gần như cùng một câu. Làm tròn toạ độ cho cache trúng nhiều hơn mà kết quả vẫn đủ gần.",
        },
        {
          t: "Phân trang bằng `search_after`, không dùng `from` lớn.",
          why: "`from` cộng `size` mặc định không vượt 10,000 hit; qua đó docs khuyên dùng `search_after` (https://www.elastic.co/docs/reference/elasticsearch/rest-apis/paginate-search-results). Trang sâu cũng không làm mỗi shard sắp xếp lại từ đầu.",
        },
        "Thêm replica cho index search để tăng thông lượng đọc; dữ liệu chỉ vài chục GB nên chưa cần chia shard sâu.",
        "Ảnh và trang chi tiết quán phục vụ qua CDN.",
      ],
    },
    {
      title: "Elasticsearch lỗi hoặc lệch",
      angle: "Từ nhanh sang bền: ES chỉ là bản sao, phải dựng lại được.",
      points: [
        {
          t: "ES là dữ liệu dẫn xuất từ Postgres: hỏng thì dựng lại index từ Postgres, không cần sao lưu như nguồn gốc.",
          why: "Mọi thay đổi đi theo CDC hoặc outbox nên có thể phát lại. Đổi mapping thì dựng index mới rồi chuyển alias, không dừng search.",
        },
        "ES chết thì search trả kết quả cache cũ hoặc danh sách theo category từ Postgres, kèm cờ \"kết quả giới hạn\".",
        "Theo dõi độ trễ CDC; trễ quá ngưỡng thì cảnh báo, vì rating và quán mới sẽ không hiện.",
        {
          t: "Quán đóng cửa hay review bị xoá phải chạy qua cùng đường đồng bộ.",
          why: "Đồng bộ chỉ cho thêm mà quên xoá thì ES hiện quán đã đóng. Xoá cũng là một event trong CDC.",
        },
      ],
    },
    {
      title: "Review giả và quyền riêng tư",
      angle: "Từ bền sang an toàn: dữ liệu do người dùng viết có thể giả, và vị trí là dữ liệu cá nhân.",
      points: [
        "Chống review giả: giới hạn số review mỗi ngày, phát hiện cụm review bất thường cho một quán.",
        "Review mới qua bước kiểm duyệt tự động; nội dung bị báo cáo ẩn khỏi search cho tới khi xét xong.",
        "Không log toạ độ chính xác của người tìm; chỉ giữ ô làm tròn cho phân tích.",
        "Người dùng yêu cầu xoá dữ liệu thì xoá cả ở Postgres lẫn ES, và cập nhật lại `sum`, `count`.",
      ],
    },
    {
      title: "Xếp hạng thông minh và chi phí",
      angle: "Từ an toàn sang tiến hoá: xếp hạng tốt hơn, nhiều quốc gia, chi phí hạ tầng.",
      points: [
        {
          t: "Xếp hạng trộn độ khớp text, khoảng cách, rating có làm mượt và độ mới; chỉnh trọng số bằng thử nghiệm A/B.",
          why: "Quán 1 review 5 sao không nên vượt quán 1,000 review 4.8 sao. Làm mượt rating bằng trung bình có trọng số kéo điểm về mặt bằng chung khi ít review.",
        },
        "Cá nhân hoá (món ưa thích, lịch sử xem) thêm vào bước xếp lại, không đổi index chính.",
        "Chia index theo quốc gia khi dữ liệu và tải lớn lên; truy vấn chỉ chạm index của vùng.",
        "Giảm chi phí: ít replica ngoài giờ cao điểm, và đo tỉ lệ cache trúng trước khi mua thêm node.",
      ],
    },
  ],
});
