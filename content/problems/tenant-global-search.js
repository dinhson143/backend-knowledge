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
      why: "Đối tượng vừa tạo xuất hiện sau vài giây là chấp nhận được. Nhờ vậy được phép đồng bộ bất đồng bộ sang index riêng khi cần.",
    },
  ],
  capacity: "Giả định 2.000 tenant, tenant lớn nhất 20 triệu dòng, tổng 300 triệu dòng. Cao điểm 5.000 người dùng cùng gõ, mỗi người ~3 request/giây sau debounce = 15k QPS. Mỗi dòng có chuỗi tìm kiếm ~60 byte nên text cần index ~18 GB, trigram index thường lớn hơn dữ liệu gốc vài lần.",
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
    "**Outbox + CDC** đẩy thay đổi sang search engine khi Postgres hết đủ, giữ nguồn sự thật ở một chỗ.",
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
      { id: "es", x: 740, y: 300, label: "Search engine", s: "lọc tenant" },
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
            set: { es: "💥 down" },
            bad: ["es"],
            detail: "CDC tiếp tục tích sự kiện trong outbox/WAL nên không mất dữ liệu; chỉ kết quả cũ đi.",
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
        great: "Thêm `tenant_id` vào index bằng `btree_gin` (https://www.postgresql.org/docs/current/btree-gin.html) để thu hẹp về một tenant. Pattern dưới 3 ký tự không có trigram nên thoái hoá thành quét rộng, nên yêu cầu tối thiểu 2-3 ký tự hoặc dùng tiền tố. Khi tenant lớn nhất vẫn quá chậm hoặc cần xếp hạng/chính tả thì tách engine.",
      },
    },
    {
      q: "Kết quả gộp nhiều loại mà không bùng nổ?",
      bad: "Một truy vấn UNION lấy hết rồi sắp xếp.",
      good: "LIMIT trên truy vấn gộp.",
      great: "Truy vấn riêng từng loại song song, LIMIT mỗi loại, ghép ở API.",
      why: {
        bad: "Từ khóa phổ biến khớp hàng trăm nghìn dòng; sort toàn bộ trước khi cắt tốn bộ nhớ và thời gian.",
        good: "Cắt được số dòng trả về, nhưng một loại đông (đơn hàng) chiếm hết chỗ, loại ít (người dùng) không hiện. Planner cũng khó dùng được index khi gộp nhiều bảng.",
        great: "Mỗi loại một truy vấn có `LIMIT` nhỏ chạy song song nên độ trễ là của truy vấn chậm nhất. Nhóm theo loại trên UI thì nhóm nào cũng có chỗ, và `limit + 1` cho cờ `hasMore` mà không cần COUNT.",
      },
    },
    {
      q: "Không lộ dữ liệu tenant khác?",
      bad: "Client gửi `tenant_id` trong query.",
      good: "API thêm `WHERE tenant_id` ở mọi truy vấn.",
      great: "Tenant từ token, ép ở tầng dữ liệu (RLS hoặc filter bắt buộc), và test cô lập.",
      why: {
        bad: "Client đổi tham số là đọc được tenant khác; tenant id phải suy từ danh tính đã verify.",
        good: "Đúng hướng, nhưng một truy vấn quên điều kiện là lộ. Cô lập bằng quy ước dễ vỡ khi có người thêm endpoint mới.",
        great: "Row-level security của Postgres áp chính sách ở tầng DB (https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Với search engine, API đóng gói client để luôn gắn filter tenant, và có test tự động đảm bảo tenant A không bao giờ nhận id của tenant B.",
      },
    },
    {
      q: "Khi nào tách sang search engine riêng?",
      bad: "Dựng engine ngay từ đầu.",
      good: "Tách khi Postgres chậm.",
      great: "Đo trên tenant lớn nhất; tách khi cần relevance, fuzzy hoặc tải đọc ảnh hưởng DB chính; đồng bộ qua outbox + CDC.",
      why: {
        bad: "Thêm một hệ thống phải vận hành, đồng bộ và giữ nhất quán, trong khi Postgres với trigram đã đủ cho nhiều trường hợp.",
        good: "Đúng hướng nhưng thiếu tiêu chí. Chậm vì thiếu index thì tuning, không phải tách.",
        great: "Tiêu chí: p99 của tenant lớn vượt ngân sách dù đã tuning, cần xếp hạng, chính tả hoặc ngôn ngữ, hoặc truy vấn search làm chậm giao dịch. Dữ liệu sang engine qua outbox/CDC với id ổn định để idempotent, và Postgres vẫn là nguồn sự thật (https://www.elastic.co/guide/en/elasticsearch/reference/current/index-modules.html).",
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
          why: "Tiền tố (`LIKE 'abc%'`) dùng btree với `text_pattern_ops` tốt hơn trigram; substring mới cần GIN trigram (https://www.postgresql.org/docs/current/pgtrgm.html).",
        },
        "Mỗi loại một truy vấn với LIMIT nhỏ, ghép nhóm ở API.",
      ],
    },
    {
      title: "Tenant lớn nhất làm chậm",
      angle: "Tải tăng 100× và dữ liệu lệch: tối ưu cho tenant lớn nhất, không cho trung bình.",
      points: [
        {
          t: "Index trigram có tiền tố `tenant_id` (`btree_gin`), không index chung mọi tenant.",
          why: "Từ khóa phổ biến khớp nhiều dòng của mọi tenant nếu index chung; có tiền tố thì bitmap scan chỉ trong một tenant (https://www.postgresql.org/docs/current/btree-gin.html).",
        },
        {
          t: "Yêu cầu tối thiểu 2-3 ký tự; dưới đó chỉ tìm tiền tố.",
          why: "Pattern ngắn không có đủ trigram nên GIN phải quét rộng, đúng lúc người dùng mới gõ ký tự đầu.",
        },
        "Chạy replica đọc cho search và cache kết quả ngắn hạn theo (tenant, q).",
        "Dùng `EXPLAIN (ANALYZE, BUFFERS)` trên tenant lớn nhất làm tiêu chí chấp nhận, không trên dữ liệu mẫu nhỏ.",
      ],
    },
    {
      title: "Index và engine lệch hoặc chết",
      angle: "Lỗi từng phần: index trễ, engine chết, sự kiện giao lặp.",
      points: [
        {
          t: "Đồng bộ sang engine qua outbox + CDC, id ổn định để upsert idempotent.",
          why: "Ghi dữ liệu và outbox cùng transaction nên không mất thay đổi; at-least-once giao lặp được nhờ id ổn định thay vì sinh bản trùng.",
        },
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
          t: "Filter tenant do server gắn trong client bọc, không cho query tuỳ ý tới engine.",
          why: "Nếu client truyền được filter thì có đường bỏ filter. Đóng gói để mọi truy vấn đều có điều kiện tenant, và tenant rất lớn hay nhạy cảm có thể có index riêng.",
        },
        {
          t: "Postgres bật RLS cho đường fallback.",
          why: "Chính sách ở tầng DB là lưới an toàn khi một truy vấn quên điều kiện (https://www.postgresql.org/docs/current/ddl-rowsecurity.html).",
        },
        "Test cô lập tự động: hai tenant có dữ liệu trùng chuỗi, khẳng định không bao giờ thấy id chéo.",
        "Metric theo tenant: p99, tỷ lệ rỗng, độ trễ đồng bộ; audit log không chứa nội dung truy vấn nhạy cảm.",
      ],
    },
    {
      title: "Chi phí và tiến hoá yêu cầu",
      angle: "Nhìn dài hạn: chi phí lưu trữ, migration và yêu cầu mới (fuzzy, xếp hạng).",
      points: [
        {
          t: "Chỉ index những trường thực sự tìm.",
          why: "Trigram index thường lớn vài lần dữ liệu gốc, và engine nhân bản lưu trữ; cắt trường thừa giảm cả chi phí lẫn độ trễ ghi.",
        },
        {
          t: "Lai: tenant nhỏ ở Postgres, tenant lớn mới đẩy sang engine.",
          why: "Phần lớn tenant không cần engine; định tuyến theo tenant tránh trả chi phí vận hành cho cả đội tenant nhỏ.",
        },
        "Di chuyển không gián đoạn: dựng index mới, đồng bộ lại, đọc song song so kết quả rồi chuyển.",
        "Yêu cầu mới như chính tả, xếp hạng, đa ngôn ngữ là tín hiệu để dùng engine; ghi rõ ngưỡng đó trong decision.",
      ],
    },
  ],
});
