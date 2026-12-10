BK.problem({
  id: "tenant-global-search",
  level: 2,
  title: "Tìm kiếm toàn cục (Ctrl+K) trên dữ liệu đa tenant",
  summary: "Gõ vài ký tự, thấy kết quả gộp từ nhiều loại đối tượng của đúng tenant mình trong dưới 200ms, không bao giờ lẫn dữ liệu tenant khác.",
  topics: ["search", "indexing", "db-query-tuning", "multi-tenant-isolation", "elasticsearch", "outbox-cdc"],
  fr: [
    "Ô tìm kiếm toàn cục mở bằng Ctrl+K",
    "Kết quả gộp nhiều loại (thiết bị, người dùng, đơn hàng), nhóm theo loại",
    "Khớp tiền tố và substring khi gõ dở",
    "Chỉ thấy đối tượng mình có quyền xem trong tenant của mình",
  ],
  nfr: [
    {
      t: "p99 dưới 200ms mỗi lần gõ",
      why: "Gõ nhanh sinh nhiều request. Client debounce và hủy request cũ, server giữ truy vấn rẻ bằng index và giới hạn số dòng trả về.",
    },
    {
      t: "Tuyệt đối không lộ dữ liệu tenant khác",
      why: "Một lần lộ là sự cố bảo mật, nên tenant id phải là điều kiện cứng ở tầng dữ liệu chứ không chỉ ở tầng ứng dụng.",
    },
    {
      t: "Hàng triệu dòng mỗi tenant lớn, rất lệch giữa các tenant",
      why: "Tenant nhỏ chạy gì cũng nhanh, tenant lớn mới lộ vấn đề. Thiết kế phải đo trên tenant lớn nhất, không trên trung bình.",
    },
    {
      t: "Độ tươi vài giây là đủ",
      why: "Đối tượng vừa tạo xuất hiện sau vài giây là chấp nhận được. Nhờ vậy có thể đẩy dữ liệu sang index riêng theo kiểu bất đồng bộ khi cần.",
    },
  ],
  capacity: "Giả định 2.000 tenant, tenant lớn nhất 20 triệu dòng, tổng 300 triệu dòng. Cao điểm 5.000 người dùng cùng gõ, mỗi người ~3 request/giây sau debounce = 15k QPS. Mỗi dòng có chuỗi tìm kiếm ~60 byte nên text cần index ~18 GB, chưa tính dung lượng trigram index.",
  entities: ["Tenant", "Device", "User", "Order", "SearchDoc (tenant_id, type, id, text)"],
  api: [
    "GET /search?q=abc&types=device,user&limit=5 (tenant lấy từ token, không từ query)",
    "Response: { groups: [{ type, items: [{ id, label }], hasMore }] }",
    "Nội bộ: upsert/delete SearchDoc khi đối tượng gốc đổi",
  ],
  hldWhy: [
    "**Search API** lấy tenant từ token đã verify và luôn truyền xuống tầng dữ liệu.",
    "**Postgres** với index trigram có tiền tố tenant là điểm khởi đầu vì dữ liệu đã nằm sẵn và luôn nhất quán.",
    "**Truy vấn theo từng loại** với LIMIT riêng để một loại đông không át các loại còn lại và kết quả không bùng nổ.",
    "**Outbox + CDC** đẩy thay đổi sang search engine khi Postgres không còn đủ, giữ nguồn sự thật ở một chỗ.",
    "**Search engine** chỉ nhận dữ liệu đã gắn tenant và luôn lọc theo tenant ở tầng truy vấn.",
  ],
  hld: {
    id: "hld-tenant-global-search",
    title: "HLD — Tìm kiếm toàn cục đa tenant",
    h: 370,
    scenario: "Bắt đầu bằng một bảng SearchDoc trong Postgres; khi tenant lớn làm chậm, tách sang search engine qua CDC.",
    context: "Tenant luôn lấy từ token. Giai đoạn 1 chỉ có Postgres; giai đoạn 2 thêm outbox, CDC và search engine.",
    nodes: [
      { id: "ui", x: 70, y: 190, label: "Ctrl+K UI" },
      { id: "api", x: 280, y: 190, label: "Search API", s: "tenant từ token" },
      { id: "pg", x: 520, y: 80, label: "Postgres", s: "pg_trgm GIN" },
      { id: "cdc", x: 520, y: 300, label: "Outbox + CDC" },
      { id: "es", x: 720, y: 300, label: "Search engine", s: "lọc tenant" },
    ],
    links: [
      ["ui", "api"],
      ["api", "pg"],
      ["api", "es"],
      ["pg", "cdc"],
      ["cdc", "es"],
    ],
    variants: [
      {
        name: "Giai đoạn 1: Postgres",
        steps: [
          {
            note: "Người dùng gõ `abc`; UI debounce rồi gọi API kèm token.",
            msgs: [["ui", "api", "GET /search?q=abc"]],
            detail: "Debounce 150-250ms và hủy request cũ để giảm tải. API lấy `tenant_id` từ token đã verify, không nhận từ query string.",
          },
          {
            note: "API truy vấn **từng loại** với `tenant_id = $1` và `LIMIT` riêng.",
            msgs: [
              ["api", "pg", "WHERE tenant_id=$1 AND text ILIKE '%abc%' LIMIT 5"],
              ["pg", "api", "5 thiết bị · 5 người dùng", "ok"],
            ],
            set: { pg: "GIN (tenant_id, text)" },
            detail: "Index GIN trigram kèm `tenant_id` (cần `btree_gin`) cho phép bitmap scan chỉ trong phạm vi tenant. LIMIT mỗi loại chặn kết quả bùng nổ khi từ khóa quá phổ biến.",
          },
          {
            note: "Gộp nhóm theo loại và trả về, kèm cờ `hasMore`.",
            msgs: [["api", "ui", "groups[]", "ok"]],
            lesson: "Tenant là tiền tố của index; LIMIT theo loại; một đường truy vấn đủ cho tới khi tenant lớn đo được là chậm.",
            detail: "Lấy `limit + 1` dòng để biết còn nữa hay không mà không cần COUNT, vì COUNT trên kết quả khớp rộng là quét lớn.",
          },
        ],
      },
      {
        name: "Giai đoạn 2: tách search engine",
        steps: [
          {
            note: "Thay đổi dữ liệu ghi cùng transaction vào **outbox**.",
            msgs: [["pg", "cdc", "row + outbox event"]],
            set: { cdc: "outbox" },
            detail: "Ghi đối tượng và outbox trong một transaction nên không có thay đổi nào mất. CDC đọc WAL hoặc bảng outbox, không đụng đường ghi chính.",
          },
          {
            note: "CDC đẩy sang search engine, **mỗi document mang tenant_id** và dùng id ổn định.",
            msgs: [["cdc", "es", "upsert doc (tenant, type, id)", "ok"]],
            set: { es: "doc tenant=A" },
            detail: "Id ổn định (`tenant:type:id`) làm upsert idempotent, nên giao lặp (at-least-once) không sinh bản trùng. Xóa cũng đi qua cùng đường để không còn kết quả ma.",
          },
          {
            note: "API truy vấn engine với **filter tenant bắt buộc** do server gắn.",
            msgs: [
              ["api", "es", "filter tenant=A + prefix abc"],
              ["es", "api", "hits", "ok"],
            ],
            lesson: "Cô lập tenant là filter server gắn cố định, không do client; có thể tăng thêm routing hoặc index riêng cho tenant lớn.",
            detail: "Filter nằm trong code API nên client không bỏ được. Tenant rất lớn có thể có index riêng, tenant nhỏ chung index với routing theo tenant id.",
          },
        ],
      },
      {
        name: "Engine lag hoặc chết",
        steps: [
          {
            note: "Search engine **chậm hoặc chết**.",
            msgs: [["api", "es", "query"]],
            set: { es: "down" },
            bad: ["es"],
            detail: "CDC tiếp tục tích sự kiện trong outbox/WAL nên không mất dữ liệu, chỉ có kết quả bị cũ đi.",
          },
          {
            note: "API **fallback** về Postgres với phạm vi hẹp hơn.",
            msgs: [["api", "pg", "prefix search, LIMIT nhỏ", "warn"], ["pg", "api", "kết quả", "ok"]],
            set: { es: "catch-up khi sống lại" },
            lesson: "Search là đường đọc phụ: suy giảm có kiểm soát thay vì lỗi cả ô Ctrl+K.",
            detail: "Chỉ tìm tiền tố (dùng btree) để không dồn tải nặng vào Postgres đúng lúc sự cố. Engine sống lại thì consumer đọc tiếp từ offset đã commit.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Substring search trên hàng triệu dòng?",
      bad: "`LIKE '%abc%'` trên bảng gốc.",
      good: "Index GIN `pg_trgm`.",
      great: "GIN trigram có tiền tố tenant, LIMIT theo loại, và biết lúc nào nên bỏ.",
      why: {
        bad: "Pattern có wildcard đứng đầu không dùng được btree nên quét cả bảng. Với 20 triệu dòng mỗi tenant lớn thì vượt xa 200ms.",
        good: "`pg_trgm` cắt chuỗi thành bộ ba ký tự để GIN tra nhanh được `LIKE '%abc%'` (https://www.postgresql.org/docs/current/pgtrgm.html). Nhưng index toàn bảng lẫn mọi tenant, từ khóa phổ biến vẫn khớp rất nhiều dòng.",
        great: "Thêm `tenant_id` vào index bằng `btree_gin` (https://www.postgresql.org/docs/current/btree-gin.html) để thu hẹp về một tenant. Pattern không trích được trigram nào, như substring dưới 3 ký tự, thoái hoá thành quét toàn bộ index, nên yêu cầu tối thiểu 3 ký tự hoặc chỉ tìm tiền tố. Khi tenant lớn nhất vẫn quá chậm hoặc cần xếp hạng/chính tả thì tách engine.",
      },
    },
    {
      q: "Kết quả gộp nhiều loại mà không bùng nổ?",
      bad: "Một truy vấn UNION lấy hết rồi sắp xếp.",
      good: "LIMIT trên truy vấn gộp.",
      great: "Truy vấn riêng từng loại song song, LIMIT mỗi loại, ghép ở API.",
      why: {
        bad: "Từ khóa phổ biến khớp hàng trăm nghìn dòng; sort toàn bộ trước khi cắt tốn bộ nhớ và thời gian.",
        good: "Cắt được số dòng trả về, nhưng một loại đông (đơn hàng) chiếm hết chỗ, loại ít (người dùng) không hiện. Cần xếp hạng chung thì vẫn phải sort cả tập gộp trước khi cắt.",
        great: "Mỗi loại một truy vấn có `LIMIT` nhỏ chạy song song nên độ trễ là của truy vấn chậm nhất. Nhóm theo loại trên UI thì nhóm nào cũng có chỗ, và `limit + 1` cho cờ `hasMore` mà không cần COUNT.",
      },
    },
    {
      q: "Không lộ dữ liệu tenant khác?",
      bad: "Client gửi `tenant_id` trong query.",
      good: "API thêm `WHERE tenant_id` ở mọi truy vấn.",
      great: "Tenant từ token, ép ở tầng dữ liệu (RLS hoặc filter bắt buộc), và test cô lập.",
      why: {
        bad: "Client chỉ cần sửa tham số là đọc được dữ liệu tenant khác, vì server tin một giá trị do người gọi tự chọn. Tenant id phải suy ra từ danh tính đã verify trong token.",
        good: "Đúng hướng, nhưng một truy vấn quên điều kiện là lộ. Cô lập bằng quy ước dễ vỡ khi có người thêm endpoint mới.",
        great: "Row-level security (RLS) của Postgres áp chính sách lọc dòng ở tầng DB, nhưng chủ bảng và superuser mặc định bỏ qua nó, nên app phải kết nối bằng role riêng hoặc bật `FORCE ROW LEVEL SECURITY` (https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Với search engine, API đóng gói client để luôn gắn filter tenant, và có test tự động đảm bảo tenant A không bao giờ nhận id của tenant B.",
      },
    },
    {
      q: "Khi nào tách sang search engine riêng?",
      bad: "Dựng engine ngay từ đầu.",
      good: "Tách khi Postgres chậm.",
      great: "Đo trên tenant lớn nhất; tách khi cần relevance, fuzzy hoặc tải đọc ảnh hưởng DB chính; đồng bộ qua outbox + CDC.",
      why: {
        bad: "Thêm một hệ thống phải vận hành, đồng bộ và giữ nhất quán, trong khi Postgres với trigram đã đủ cho nhiều trường hợp.",
        good: "Đúng hướng nhưng thiếu tiêu chí đo được. Truy vấn chậm vì thiếu index hay sai kế hoạch thì sửa truy vấn trong Postgres rẻ hơn dựng thêm một hệ thống. Xem EXPLAIN & Query Tuning.",
        great: "Tiêu chí: p99 của tenant lớn vượt ngân sách dù đã tuning, cần xếp hạng, chính tả hoặc ngôn ngữ, hoặc truy vấn search làm chậm giao dịch. Dữ liệu sang engine qua outbox/CDC với id ổn định để idempotent, và Postgres vẫn là nguồn sự thật.",
      },
    },
  ],
  sims: ["inverted-index", "outbox"],
  tiers: [
    {
      title: "Ô tìm kiếm chạy đúng trong Postgres",
      angle: "Thiết kế tối thiểu: một bảng, một index, tenant lấy từ token.",
      points: [
        {
          t: "Bảng SearchDoc (tenant_id, type, id, text) hoặc index trực tiếp trên bảng gốc, tenant lấy từ token.",
          why: "Dữ liệu đã ở Postgres, thêm index rẻ hơn một hệ thống mới. Tenant từ token đã verify để client không chọn được tenant khác.",
        },
        {
          t: "Tìm tiền tố bằng btree, substring bằng `pg_trgm`.",
          why: "Tiền tố (`LIKE 'abc%'`) dùng được btree; DB không dùng locale C thì cần `text_pattern_ops` (https://www.postgresql.org/docs/current/indexes-opclass.html). Substring mới cần GIN trigram (https://www.postgresql.org/docs/current/pgtrgm.html).",
        },
      ],
    },
    {
      title: "Tenant lớn nhất làm chậm",
      angle: "Tải tăng 100× và dữ liệu lệch: tối ưu cho tenant lớn nhất, không cho trung bình.",
      points: [
        {
          t: "Chạy replica đọc cho search và cache kết quả ngắn hạn theo (tenant, q).",
          why: "Cao điểm ~15k QPS tìm kiếm không nên tranh tài nguyên với giao dịch trên primary. Độ tươi vài giây là đủ nên replica trễ nhẹ và cache vài giây đều chấp nhận được.",
        },
        "Dùng `EXPLAIN (ANALYZE, BUFFERS)` trên tenant lớn nhất làm tiêu chí chấp nhận, không trên dữ liệu mẫu nhỏ.",
      ],
    },
    {
      title: "Index và engine lệch hoặc chết",
      angle: "Lỗi từng phần: index trễ, engine chết, sự kiện giao lặp.",
      points: [
        {
          t: "Xóa và đổi quyền cũng là sự kiện đi qua cùng đường.",
          why: "Nếu chỉ upsert thì đối tượng đã xóa vẫn hiện trong kết quả. Kết quả bấm vào vẫn kiểm quyền ở nguồn.",
        },
        "Engine chết: fallback tìm tiền tố trong Postgres với LIMIT nhỏ, CDC tích sự kiện chờ catch-up.",
        "Công cụ đồng bộ lại (reindex) toàn bộ một tenant mà không dừng tìm kiếm.",
      ],
    },
    {
      title: "Cô lập tenant và quan sát",
      angle: "Từ đúng và nhanh sang không thể lộ và chứng minh được.",
      points: [
        {
          t: "Postgres bật RLS cho đường fallback.",
          why: "Chính sách ở tầng DB là lưới an toàn khi một truy vấn quên điều kiện (https://www.postgresql.org/docs/current/ddl-rowsecurity.html).",
        },
        "Metric theo tenant: p99, tỷ lệ rỗng, độ trễ đồng bộ; audit log không chứa nội dung truy vấn nhạy cảm.",
      ],
    },
    {
      title: "Chi phí và tiến hoá yêu cầu",
      angle: "Nhìn dài hạn: chi phí lưu trữ, migration và yêu cầu mới (fuzzy, xếp hạng).",
      points: [
        {
          t: "Chỉ index những trường thực sự tìm.",
          why: "Mỗi trường thêm vào trigram index hay engine đều tốn thêm lưu trữ; cắt trường thừa giảm cả chi phí lẫn độ trễ ghi.",
        },
        {
          t: "Lai: tenant nhỏ ở Postgres, tenant lớn mới đẩy sang engine.",
          why: "Phần lớn tenant không cần engine; định tuyến theo tenant tránh trả chi phí vận hành cho cả đội tenant nhỏ.",
        },
        "Di chuyển không gián đoạn: dựng index mới, đồng bộ lại, đọc song song so kết quả rồi chuyển.",
      ],
    },
  ],
});
