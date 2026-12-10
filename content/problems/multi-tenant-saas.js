BK.problem({
  id: "multi-tenant-saas",
  level: 2,
  title: "Multi-tenant SaaS B2B có domain riêng và SSO",
  summary: "Mỗi tenant có subdomain (và custom domain), đăng nhập qua identity provider, dữ liệu cô lập tuyệt đối, tạo tenant là một chuỗi bước chạy lại được.",
  topics: ["multi-tenant-isolation", "auth", "lb-gateway-cdn", "authz-models", "net-tls", "sharding", "rate-limiting"],
  fr: [
    "Tenant tự onboard: tạo tenant, admin đầu tiên, dữ liệu mặc định",
    "Mỗi tenant có subdomain; tùy chọn gắn custom domain",
    "Người dùng đăng nhập qua identity provider (IdP) của tenant theo chuẩn OIDC",
    "RBAC trong tenant; khóa user có hiệu lực nhanh",
    "Xuất và xóa toàn bộ dữ liệu của một tenant",
  ],
  nfr: [
    {
      t: "**Không rò dữ liệu chéo tenant**",
      why: "Một lần rò là mất niềm tin của mọi khách B2B. Nên cô lập phải nhiều lớp: tenant từ host, so claim, RLS ở database, không tin một lớp đơn lẻ.",
    },
    {
      t: "**Thêm tenant và domain không downtime**",
      why: "Onboarding là luồng thường xuyên, không thể cần deploy hay restart. Tenant, domain và shard nằm trong registry đọc lúc chạy thay vì cấu hình tĩnh.",
    },
    {
      t: "**Authz mỗi request độ trễ thấp**",
      why: "Kiểm quyền nằm trên mọi request nên thêm vài ms là nhân với toàn bộ lưu lượng. Dẫn tới cache quyết định ở gateway, đổi lại việc thu hồi chậm tới hết TTL.",
    },
    {
      t: "**Tenant ồn ào không làm hỏng tenant khác**",
      why: "Tenant lớn và nhỏ chênh nhau nhiều bậc, tài nguyên dùng chung thì một tenant có thể chiếm hết. Cần rate limit, quota theo tenant và đường tách tenant lớn ra riêng.",
    },
  ],
  capacity: "Giả định: 10k tenant, 1 triệu user, 5k req/s peak, trung bình 0,5 req/s mỗi tenant nhưng 100 tenant lớn nhất gánh khoảng nửa tải. Nếu 10% tenant (1k) dùng custom domain thì cần 1k cert, gia hạn mỗi ~60 ngày là khoảng 17 lần cấp mỗi ngày. Dữ liệu 1 GB/tenant × 10k = 10 TB, đủ lớn để chia nhiều shard.",
  entities: ["Tenant", "Domain (subdomain / custom)", "User + Membership(role)", "IdentityProviderConfig", "OnboardingRun (state)", "AuditLog"],
  api: [
    "POST /tenants { name, adminEmail } + Idempotency-Key → { tenantId, runId }",
    "GET /tenants/{id}/onboarding → trạng thái từng bước",
    "POST /tenants/{id}/domains { hostname } → hướng dẫn DNS + trạng thái xác minh",
    "GET /login (Host quyết định tenant) → redirect sang identity provider",
    "GET /api/... (Host + token): tenant lấy từ host, không từ body",
    "POST /tenants/{id}/export, DELETE /tenants/{id}",
  ],
  hldWhy: [
    "**Edge/Gateway** resolve tenant từ Host qua registry rồi so claim của token, vì Host do hạ tầng kiểm soát còn header client tự gõ.",
    "**Tenant registry** (control plane) giữ tenant, domain, shard, cấu hình IdP, vì dữ liệu nhỏ, đọc nhiều và cần thêm tenant không deploy.",
    "**Identity provider** xác thực người dùng bằng OIDC, nên app không giữ mật khẩu và mỗi tenant có thể trỏ IdP riêng.",
    "**App service + database có RLS** để lớp cuối vẫn chặn khi code quên `WHERE tenant_id`.",
    "**Onboarding workflow** chạy các bước tuần tự có trạng thái, vì tạo tenant đụng nhiều hệ thống và có thể dở dang.",
  ],
  hld: {
    id: "hld-multi-tenant-saas",
    title: "HLD — Multi-tenant SaaS",
    h: 380,
    scenario: "Request vào theo Host; gateway xác định tenant, kiểm token, app đặt tenant cho transaction và RLS lọc dữ liệu.",
    context: "Ba luồng: request thường, thêm custom domain (TLS), và onboarding. Cô lập dựa trên nhiều lớp vì mỗi lớp đều có thể sai.",
    nodes: [
      { id: "user", x: 70, y: 90, label: "User", s: "acme.app.example" },
      { id: "gw", x: 280, y: 90, label: "Edge / Gateway", s: "TLS · authz", w: 150 },
      { id: "reg", x: 280, y: 290, label: "Tenant registry", s: "host → tenant/shard", w: 150 },
      { id: "idp", x: 70, y: 290, label: "Identity Provider" },
      { id: "app", x: 520, y: 90, label: "App service" },
      { id: "db", x: 520, y: 290, label: "Shard DB", s: "RLS", w: 140 },
      { id: "onb", x: 700, y: 190, label: "Onboarding", s: "workflow" },
    ],
    links: [
      ["user", "gw"],
      ["user", "idp"],
      ["gw", "reg"],
      ["gw", "app"],
      ["app", "db"],
      ["app", "reg"],
      ["onb", "reg"],
      ["onb", "db"],
    ],
    variants: [
      {
        name: "Request thường",
        steps: [
          {
            note: "Gateway **resolve tenant từ Host**, không tin header.",
            msgs: [["user", "gw", "GET acme.app.example/orders"], ["gw", "reg", "host → tenant A, shard 2"], ["reg", "gw", "A · shard 2", "ok"]],
            set: { gw: "tenant=A" },
            detail: "Host nằm trong registry mới đi tiếp, lạ thì từ chối. `X-Tenant-Id` do client gõ nên không dùng để quyết định tenant.",
          },
          {
            note: "Xác thực token và **so claim tenant với tenant của host**.",
            msgs: [["gw", "gw", "verify JWT · tid=A == A", "ok"], ["gw", "app", "headers: tenant A, user u1"]],
            detail: "Token hợp lệ của tenant B gửi tới host tenant A vẫn là token hợp lệ về chữ ký. Chỉ phép so khớp mới bắt được dùng chéo, lệch thì 403.",
          },
          {
            note: "App đặt tenant cho **transaction**, database lọc bằng **RLS**.",
            msgs: [["app", "db", "set_config(tenant=A, local) + SELECT"], ["db", "app", "chỉ dòng của A", "ok"]],
            set: { db: "RLS: tenant=A" },
            lesson: "Tenant lấy từ host đã đăng ký và claim đã ký; RLS là lớp chặn cuối.",
            detail: "Policy chạy cả với câu SQL quên `WHERE`. Giá trị chỉ sống trong transaction nên connection trả về pool không mang tenant cũ sang request sau.",
          },
        ],
      },
      {
        name: "Token tenant B dùng cho tenant A",
        steps: [
          {
            note: "Kẻ tấn công có token hợp lệ của tenant B gọi **host của tenant A**.",
            msgs: [["user", "gw", "acme.app.example + token(tid=B)"]],
            set: { gw: "host=A, claim=B" },
            bad: ["gw"],
            detail: "Chữ ký đúng, chưa hết hạn: nếu chỉ kiểm chữ ký thì request đi tiếp với danh tính hợp lệ nhưng sai tenant.",
          },
          {
            note: "Gateway thấy **claim lệch host** và chặn.",
            msgs: [["gw", "user", "403 tenant mismatch", "err"]],
            set: { gw: "chặn" },
            lesson: "Xác thực đúng chưa đủ: phải gắn danh tính với tenant của request.",
            detail: "Dù lớp này sót, RLS ở database vẫn chỉ cho thấy dòng của tenant đã đặt cho transaction. Nhiều lớp vì mỗi lớp có thể bị cấu hình sai.",
          },
        ],
      },
      {
        name: "Thêm custom domain",
        steps: [
          {
            note: "Tenant khai hostname; hệ thống trả bản ghi DNS để **chứng minh sở hữu**.",
            msgs: [["user", "gw", "POST /domains shop.example.org"], ["gw", "reg", "domain PENDING"]],
            set: { reg: "shop.* PENDING" },
            detail: "Chưa chứng minh sở hữu mà gắn domain thì người khác chiếm được tên của ai đó. Trạng thái `PENDING` chưa được resolve tenant.",
          },
          {
            note: "Xác minh DNS xong thì **cấp cert** rồi đánh dấu `ACTIVE`.",
            msgs: [["gw", "gw", "cấp cert (ACME)", "ok"], ["gw", "reg", "domain ACTIVE", "ok"]],
            set: { reg: "shop.* ACTIVE", gw: "cert + SNI" },
            lesson: "Domain chỉ resolve được sau khi sở hữu đã xác minh và cert đã sẵn sàng.",
            detail: "Gateway chọn cert theo SNI khi bắt tay TLS, trước khi đọc Host. Wildcard cho subdomain cần DNS-01; custom domain thường cấp từng cert nên phải theo dõi gia hạn.",
          },
        ],
      },
      {
        name: "Onboarding tenant",
        steps: [
          {
            note: "Tạo tenant bằng workflow **chạy lại được** với idempotency key.",
            msgs: [["user", "onb", "POST /tenants · key=k1"], ["onb", "reg", "tenant A: CREATING + chọn shard"]],
            set: { onb: "bước 1/4", reg: "A CREATING" },
            detail: "Người dùng bấm lại hoặc client timeout thì cùng key nhận lại cùng tenant. Tenant ở `CREATING` chưa nhận request.",
          },
          {
            note: "Các bước kế: **provision dữ liệu**, tạo admin, dữ liệu mặc định.",
            msgs: [["onb", "db", "tạo schema/seed cho A", "ok"], ["onb", "idp", "tạo admin / cấu hình IdP", "ok"]],
            set: { onb: "bước 3/4" },
            detail: "Mỗi bước ghi trạng thái trước khi làm và làm idempotent, nên crash giữa chừng chỉ cần chạy tiếp từ bước dở.",
          },
          {
            note: "Bước cuối mới đổi tenant sang `ACTIVE`.",
            msgs: [["onb", "reg", "A ACTIVE", "ok"]],
            set: { reg: "A ACTIVE", onb: "xong" },
            lesson: "Tenant chỉ nhận traffic khi mọi bước xong: `ACTIVE` là bước ghi cuối.",
            detail: "Chạy dở thì có job dọn hoặc cho chạy tiếp; không để tenant nửa vời nhận request và thấy dữ liệu thiếu.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Cô lập dữ liệu giữa tenant?",
      bad: "Mọi query thêm `WHERE tenant_id = ?` trong code.",
      good: "Tenant lấy từ token và thêm RLS.",
      great: "Nhiều lớp (host, claim, RLS với biến theo transaction), role không bypass; tenant lớn ra silo.",
      why: {
        bad: "Chỉ cần một câu query quên `WHERE` là rò dữ liệu, và review code khó bắt hết. Cô lập dựa vào kỷ luật của từng lập trình viên.",
        good: "RLS buộc database lọc cho mọi câu SQL. Nhưng nếu app kết nối bằng role chủ bảng hoặc `BYPASSRLS` thì policy bị bỏ qua mà không báo gì.",
        great: "App dùng role không phải owner, bảng bật `FORCE ROW LEVEL SECURITY`, tenant đặt bằng `set_config(..., true)` để không dính connection trong pool. Superuser và `BYPASSRLS` luôn bỏ qua RLS nên phải tách role (https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Mạnh hơn mức mid vì mỗi lớp chặn một kiểu lỗi khác nhau (host lạ, token của tenant khác, câu SQL quên lọc), còn tenant lớn ra silo để cô lập cả tài nguyên.",
      },
    },
    {
      q: "Custom domain và TLS?",
      bad: "Tenant tự trỏ DNS, ta thêm domain vào cấu hình rồi restart.",
      good: "Xác minh DNS, cấp cert rồi cho resolve.",
      great: "Cấp cert tự động qua ACME (giao thức để CA xác minh domain rồi cấp cert), trạng thái PENDING → ACTIVE, gia hạn rải đều.",
      why: {
        bad: "Không xác minh thì ai cũng gắn được domain của người khác, và restart gây downtime cho mọi tenant. Thêm domain phải là thao tác runtime.",
        good: "Cert chọn theo SNI nên gateway cần cert sẵn trước khi nhận request của domain đó. Nhưng cấp tay không scale khi số domain tăng.",
        great: "Wildcard cho subdomain chỉ cấp được bằng DNS-01; custom domain dùng HTTP-01 trên port 80 hoặc để tenant CNAME `_acme-challenge` về zone của mình (https://letsencrypt.org/docs/challenge-types/). Khoảng 17 lần cấp mỗi ngày còn xa giới hạn 300 đơn mỗi 3 giờ của một account, nhưng gia hạn dồn cả 1k cert một lúc thì vượt (https://letsencrypt.org/docs/rate-limits/). Vì vậy lịch gia hạn rải đều và có cảnh báo trước hạn, không còn phụ thuộc người cấp tay như mức mid.",
      },
    },
    {
      q: "Khóa user hoặc đổi quyền có hiệu lực ngay?",
      bad: "Quyền nhét trong JWT sống nhiều giờ.",
      good: "Token ngắn hạn, gateway hỏi authz service mỗi request.",
      great: "Token ngắn + cache quyết định TTL ngắn, thu hồi chủ động bằng event làm vô hiệu cache.",
      why: {
        bad: "JWT là chữ ký tự chứa dữ liệu nên quyền cũ vẫn hợp lệ tới hết `exp`. Khóa user xong họ vẫn vào được tới hết hạn.",
        good: "Hỏi mỗi request cho kết quả tức thì nhưng thêm một hop trên mọi request, và authz service thành điểm chết chung.",
        great: "Cache TTL vài giây giữ độ trễ thấp; khi khóa user thì phát event xóa cache liên quan. Chi tiết mô hình quyền: xem RBAC, ABAC & ReBAC. Authz service chết thì chọn fail-closed cho thao tác nhạy cảm.",
      },
    },
    {
      q: "Một tenant lớn làm chậm tenant khác?",
      bad: "Chờ tenant than phiền rồi mới xử lý.",
      good: "Rate limit theo tenant ở gateway.",
      great: "Rate limit và quota theo tenant, giới hạn kết nối theo tenant, và chuyển tenant lớn sang shard riêng.",
      why: {
        bad: "Tài nguyên dùng chung bị chiếm thì mọi tenant khác chậm theo mà không ai biết nguyên nhân. Cần đo theo tenant ngay từ đầu.",
        good: "Chặn được tải đột biến ở cửa vào. Nhưng một truy vấn nặng trong database vẫn chiếm CPU và connection dù số request thấp.",
        great: "Hạn mức theo tenant kèm giới hạn connection và timeout truy vấn. Tenant vượt ngưỡng chuyển sang silo hoặc shard riêng theo registry. Chi tiết registry: xem Sharding & Partitioning.",
      },
    },
  ],
  sims: ["token-bucket", "saga", "hash-ring", "tenant-guard"],
  tiers: [
    {
      title: "Một tenant chạy đúng",
      angle: "Cấp nền: đúng chức năng cho vài tenant, chưa nghĩ tới tải hay lỗi.",
      points: [
        {
          t: "Tenant resolve từ Host qua bảng `domain → tenant`",
          why: "Host do hạ tầng kiểm soát. Tra bảng nhỏ trong database là đủ; chưa cần cache ở quy mô này.",
        },
        {
          t: "Pool với cột `tenant_id` và RLS",
          why: "Một schema, một lần migration, rẻ nhất. RLS để câu SQL quên `WHERE` vẫn không rò (https://www.postgresql.org/docs/current/ddl-rowsecurity.html).",
        },
        "Đăng nhập OIDC redirect tới IdP, nhận token rồi vào app.",
      ],
    },
    {
      title: "Tải và số tenant tăng 100×",
      angle: "Khác cấp 1: registry và authz nằm trên đường nóng, tenant bắt đầu lệch cỡ.",
      points: [
        {
          t: "Cache registry và quyết định authz ở gateway",
          why: "Mọi request đều tra host và kiểm quyền, nên tra database mỗi lần không chịu nổi. Đổi lại dữ liệu có thể cũ tới hết TTL.",
        },
        {
          t: "Chia shard theo tenant với registry tenant → shard",
          why: "Dữ liệu tenant không cần join sang tenant khác nên chia theo tenant gọn. Chi tiết registry: xem Sharding & Partitioning.",
        },
        {
          t: "Rate limit và quota theo tenant",
          why: "Phân bố lệch nên vài tenant lớn chiếm phần lớn tải. Hạn mức theo tenant giữ phần còn lại ổn định.",
        },
      ],
    },
    {
      title: "Thành phần chết giữa chừng",
      angle: "Khác cấp 2: không còn bài toán tải, mà là hệ thống phụ thuộc chết và thao tác dở dang.",
      points: [
        {
          t: "IdP hoặc authz service chết: chọn trước fail-closed hay dùng cache cũ cho từng loại thao tác",
          why: "Thao tác nhạy cảm thì fail-closed, còn đọc phổ thông có thể dùng cache cũ trong giới hạn. Hành vi này phải được chọn rõ, không để mặc định quyết định.",
        },
        {
          t: "Onboarding dở dang chạy lại được",
          why: "Mỗi bước ghi trạng thái và idempotent, nên crash giữa chừng thì chạy tiếp. Tenant chưa `ACTIVE` không nhận request.",
        },
        {
          t: "Một shard chết chỉ ảnh hưởng tenant của nó",
          why: "Đó là lý do chia theo tenant. Registry cũng cần chịu lỗi: cache cũ vẫn phục vụ được khi registry tạm chết.",
        },
      ],
    },
    {
      title: "Bảo mật, audit và dữ liệu tenant",
      angle: "Khác cấp 3: giả định có kẻ chủ động tấn công và có yêu cầu pháp lý trên dữ liệu.",
      points: [
        {
          t: "Chống dùng chéo tenant và chiếm domain",
          why: "So claim tenant với host; xác minh sở hữu DNS trước khi gắn custom domain. Một token hay một domain sai là mất cô lập.",
        },
        {
          t: "Audit log mọi thao tác quản trị và truy cập hỗ trợ",
          why: "Operator của nhà cung cấp chạm dữ liệu tenant phải có duyệt, hết hạn và để lại vết. Log không được sửa hay xóa.",
        },
        {
          t: "Xuất và xóa dữ liệu tenant",
          why: "Pool phải lọc theo `tenant_id` trên nhiều bảng, còn silo chỉ cần xóa cả database. Đây là một lý do chọn silo cho khách có yêu cầu tuân thủ.",
        },
      ],
    },
    {
      title: "Chi phí và tiến hoá mô hình",
      angle: "Khác cấp 4: yêu cầu thay đổi theo thời gian; chọn mô hình có đường lui.",
      points: [
        {
          t: "Bắt đầu pool, tách tenant đặc biệt sang silo (bridge)",
          why: "Pool rẻ nhất; chỉ tenant cần cô lập mạnh hoặc quá lớn mới trả giá silo. Registry cho phép chuyển mà không đổi code.",
        },
        {
          t: "Chuyển tenant giữa shard không downtime",
          why: "Sao chép dữ liệu, đồng bộ phần thay đổi, rồi đổi bản ghi registry. Đường lui là đổi lại bản ghi.",
        },
        {
          t: "Chi phí tăng theo số silo và cert",
          why: "Mỗi silo nhân chi phí vận hành và số lần migration. Tính tiền theo gói để tenant trả cho mức cô lập họ cần.",
        },
      ],
    },
  ],
});
