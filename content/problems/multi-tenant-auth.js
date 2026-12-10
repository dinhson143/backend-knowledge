BK.problem({
  id: "multi-tenant-auth",
  level: 2,
  title: "Xác thực đa tenant",
  summary: "Nhiều tenant đăng nhập vào cùng một nền tảng: chọn shared, dedicated hay hybrid, và không để token tenant A dùng được ở tenant B.",
  topics: ["auth", "authz-models", "multi-tenant-isolation", "pattern-multi-step", "durable-execution", "idempotency"],
  fr: [
    "Tenant đăng nhập qua subdomain hoặc custom domain của mình",
    "Mời, khóa, xóa user; reset MFA; thu hồi session theo tenant",
    "Tạo tenant mới tự dựng identity store riêng (nếu tenant cần)",
    "Một người làm việc ở nhiều tenant",
    "SPA đổi được mô hình identity của tenant mà không sửa frontend",
  ],
  nfr: [
    {
      t: "**Cô lập danh tính**: token tenant A không dùng được ở B",
      why: "Chữ ký hợp lệ chưa nói token dành cho tenant này. Phải ràng buộc issuer với tenant suy ra từ host, và kiểm trước RBAC.",
    },
    {
      t: "Policy mật khẩu, MFA, TTL token khác nhau theo tenant",
      why: "Tenant lớn hay thuộc ngành quản lý thường đòi chính sách riêng và khóa ký riêng. Shared pool chỉ có một bộ policy chung nên đây là lý do chính để tách pool.",
    },
    {
      t: "Hàng nghìn tenant, chi phí không tăng tuyến tính",
      why: "Nhà cung cấp identity giới hạn tài nguyên mỗi vùng: Cognito mặc định 1.000 user pool (nâng được tới 10.000) nhưng chỉ 4 custom domain, không nâng được (https://docs.aws.amazon.com/cognito/latest/developerguide/limits.html). Dedicated cho cả 2.000 tenant sẽ chạm trần trước khi hết khách.",
    },
    {
      t: "Verify token dưới 1ms, không gọi mạng mỗi request",
      why: "Mỗi request đều phải verify. Cache JWKS theo issuer để chữ ký kiểm local; chỉ gọi mạng khi gặp `kid` lạ.",
    },
  ],
  capacity: "Giả định 2.000 tenant: 50 tenant lớn cần pool riêng, còn 1.950 tenant nhỏ dùng chung 1 pool; mỗi pool có 1 app client và 1 callback URL. 5.000 request/s tại biên, mỗi request verify local (khoảng 0,1 ms CPU) nên 300 nghìn verify mỗi phút không cần gọi IdP. Tạo tenant chỉ vài lần mỗi ngày nên workflow provisioning chậm vài chục giây cũng được, miễn không bao giờ dở dang.",
  entities: ["Tenant", "TenantIdentityConfig (mô hình, issuer, client id, domain)", "User", "Membership (user × tenant × role)", "ProvisioningRun"],
  api: [
    "GET /auth/config (host: tenant domain) → { issuer, clientId, scopes } cho SPA",
    "Authorization Code + PKCE tới issuer của tenant, token gửi bằng `Authorization: Bearer`",
    "POST /tenants { name, model: shared | dedicated } + Idempotency-Key → 202 { runId }",
    "GET /tenants/{id}/provisioning → { step, status }",
    "POST /tenants/{id}/migrate { to: dedicated } (chuyển shared sang dedicated)",
  ],
  hldWhy: [
    "**Tenant Registry** là nguồn sự thật `host → tenant → issuer, clientId`, nên mọi tầng cùng dùng một bảng tra thay vì tự đoán từ token.",
    "**Endpoint config** trả cấu hình OIDC theo host để SPA khởi tạo client động, và tenant đổi mô hình mà frontend không đổi.",
    "**Auth middleware** đối chiếu `iss` với issuer của tenant và verify chữ ký bằng JWKS cache, lệch thì `403` trước RBAC.",
    "**Provisioner** là workflow bền vững chạy chuỗi bước tạo pool, client, domain, ghi registry, mỗi bước idempotent và có bù trừ.",
    "**Shared pool** làm mặc định cho tenant nhỏ và là fallback khi tenant chưa có cấu hình riêng.",
  ],
  hld: {
    id: "hld-multi-tenant-auth",
    title: "HLD — Xác thực đa tenant",
    h: 390,
    scenario: "SPA lấy cấu hình theo host, đăng nhập ở issuer của tenant, API kiểm issuer binding rồi mới tới RBAC.",
    context: "Tenant nhỏ dùng pool chung, tenant lớn có pool riêng. Registry là nguồn sự thật cho cả đăng nhập, verify và provisioning.",
    nodes: [
      { id: "spa", x: 80, y: 90, label: "SPA", s: "tenant domain" },
      { id: "api", x: 330, y: 90, label: "API + Auth middleware", w: 170 },
      { id: "reg", x: 330, y: 250, label: "Tenant Registry", s: "host → issuer" },
      { id: "jwks", x: 590, y: 90, label: "JWKS cache", s: "theo issuer" },
      { id: "shared", x: 590, y: 220, label: "Shared pool", s: "claim tenant_id" },
      { id: "ded", x: 590, y: 330, label: "Pool riêng", s: "tenant lớn" },
      { id: "prov", x: 80, y: 290, label: "Provisioner", s: "workflow bền" },
    ],
    links: [
      ["spa", "api"],
      ["api", "reg"],
      ["api", "jwks"],
      ["jwks", "shared"],
      ["jwks", "ded"],
      ["spa", "shared"],
      ["spa", "ded"],
      ["prov", "reg"],
      ["prov", "ded"],
    ],
    variants: [
      {
        name: "Đăng nhập và verify",
        steps: [
          {
            note: "SPA gọi endpoint config kèm host để biết **issuer của tenant**.",
            msgs: [
              ["spa", "api", "GET /auth/config · host=a.example"],
              ["api", "reg", "resolve host"],
              ["reg", "api", "tenant A → pool riêng", "ok"],
              ["api", "spa", "issuer + clientId", "ok"],
            ],
            detail: "Tenant suy ra từ host, không từ body. Tenant chưa có cấu hình riêng thì registry trả shared pool làm mặc định.",
          },
          {
            note: "SPA đăng nhập bằng **Authorization Code + PKCE** tại issuer đó.",
            msgs: [["spa", "ded", "authorize + code_challenge"], ["ded", "spa", "code → token", "ok"]],
            detail: "PKCE (RFC 7636) buộc code với `code_verifier` của đúng client nên SPA không cần giữ client secret. Frontend chỉ đọc cấu hình, nên đổi mô hình tenant chỉ là đổi dòng registry.",
          },
          {
            note: "API đối chiếu **`iss` với issuer đã gán cho tenant** rồi verify chữ ký bằng JWKS cache.",
            msgs: [
              ["spa", "api", "Bearer token · host=a.example"],
              ["api", "reg", "issuer của tenant A"],
              ["api", "jwks", "key theo iss + kid"],
              ["api", "spa", "200", "ok"],
            ],
            lesson: "Kiểm `iss` đúng tenant của host, verify chữ ký bằng key của issuer đó, rồi mới RBAC.",
            detail: "JWKS cache theo issuer nên verify local, không gọi mạng mỗi request. Checklist còn `alg` allowlist, `aud` (RFC 8725) và `exp` (RFC 7519).",
          },
        ],
      },
      {
        name: "Token tenant A dùng ở tenant B",
        steps: [
          {
            note: "Kẻ tấn công lấy **token hợp lệ của tenant A** và gửi tới host tenant B.",
            msgs: [["spa", "api", "Bearer token A · host=b.example"]],
            detail: "Chữ ký đúng vì pool của A ký thật. Tenant B nằm ở shared pool, issuer khác với pool riêng của A.",
          },
          {
            note: "Chỉ kiểm chữ ký thì **lọt**; kiểm issuer binding thì chặn.",
            msgs: [
              ["api", "reg", "issuer của tenant B"],
              ["reg", "api", "shared pool", "ok"],
              ["api", "spa", "403 iss không khớp", "err"],
            ],
            set: { api: "iss ≠ tenant B" },
            bad: ["api"],
            lesson: "Chữ ký hợp lệ chưa đủ: `iss` phải khớp issuer đã gán cho tenant của host.",
            detail: "Trường hợp shared pool dùng chung `iss` cho nhiều tenant thì issuer binding không đủ, phải kiểm thêm claim `tenant_id` khớp tenant của host. Trả `403` trước khi chạy RBAC.",
          },
        ],
      },
      {
        name: "Tạo tenant dở giữa chừng",
        steps: [
          {
            note: "Provisioner tạo pool, app client rồi **crash** trước khi ghi registry.",
            msgs: [
              ["prov", "ded", "tạo pool"],
              ["prov", "ded", "tạo app client"],
            ],
            set: { prov: "💥 crash", reg: "chưa có tenant" },
            bad: ["prov"],
            detail: "Pool và client đã tồn tại nhưng registry chưa biết, nên tenant chưa đăng nhập được và tài nguyên mồ côi chiếm hạn mức.",
          },
          {
            note: "Workflow bền vững **resume**: mỗi bước kiểm tồn tại trước khi tạo.",
            msgs: [
              ["prov", "ded", "tìm pool theo tên tenant"],
              ["ded", "prov", "đã có", "ok"],
              ["prov", "ded", "tạo domain"],
            ],
            set: { prov: "resume" },
            detail: "Tên pool suy từ tenant id nên chạy lại tìm được tài nguyên cũ, không tạo bản thứ hai. Tiến độ lưu theo `runId` để resume đúng bước.",
          },
          {
            note: "Bước cuối ghi **registry**; chỉ sau đó tenant mới nhận đăng nhập.",
            msgs: [["prov", "reg", "ghi host → issuer, clientId", "ok"]],
            set: { reg: "tenant A sẵn sàng" },
            lesson: "Ghi registry cuối cùng: tenant hoặc chưa tồn tại, hoặc đầy đủ.",
            detail: "Lỗi không cứu được thì chạy bước bù theo thứ tự ngược (xóa domain, client, pool) rồi đánh dấu `FAILED`. Dọn mồ côi định kỳ bằng cách so tài nguyên thật với registry.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Shared, dedicated hay hybrid?",
      bad: "Một pool dùng chung cho mọi tenant, vì đơn giản.",
      good: "Mỗi tenant một pool riêng để cô lập tối đa.",
      great: "Hybrid: mặc định shared, tách pool theo yêu cầu cô lập hoặc tuân thủ, kèm fallback.",
      why: {
        bad: "Junior chọn cách ít việc nhất nên mọi tenant chịu chung một bộ policy mật khẩu, MFA, TTL và một khóa ký, tenant ngành quản lý đòi chính sách riêng thì không đáp ứng được. Nếu `tenant_id` là thuộc tính của user thì một email chỉ thuộc được một tenant.",
        good: "Cô lập tối đa, mỗi tenant có policy và khóa ký riêng, nhưng bỏ qua chi phí. Với 2.000 tenant thì vượt mặc định 1.000 user pool mỗi vùng, và chỉ có 4 custom domain mỗi vùng (https://docs.aws.amazon.com/cognito/latest/developerguide/limits.html); provisioning và vận hành 2.000 pool cũng tốn công.",
        great: "Senior gắn mô hình với nhu cầu: 50 tenant lớn cần cô lập hoặc tuân thủ có pool riêng, 1.950 tenant nhỏ ở shared, nên số pool nằm xa hạn mức. Registry trả shared khi chưa có cấu hình riêng và đổi mô hình chỉ là đổi dòng registry. Cái giá là hai nhánh code cần test.",
      },
    },
    {
      q: "Verify JWT thế nào cho đúng tenant?",
      bad: "Chỉ kiểm chữ ký và `exp`.",
      good: "Kiểm thêm `iss`, `aud`, `alg` allowlist.",
      great: "Issuer binding theo tenant từ host, JWKS cache theo issuer, `403` trước RBAC.",
      why: {
        bad: "Token của tenant A có chữ ký thật nên qua được ở tenant B. Thiếu kiểm `iss` là lỗ hổng cô lập lớn nhất của mô hình nhiều pool.",
        good: "Đúng checklist của RFC 8725 (https://www.rfc-editor.org/rfc/rfc8725), nhưng `iss` hợp lệ với hệ thống chưa chắc là issuer của tenant đang gọi.",
        great: "Tenant lấy từ host, registry cho biết issuer được phép, nên token pool khác bị loại. Gặp `kid` lạ thì tải lại JWKS có giới hạn tần suất, tránh bị biến thành nguồn DDoS vào IdP.",
      },
    },
    {
      q: "SPA đăng nhập ra sao khi mỗi tenant một issuer?",
      bad: "Nhúng cấu hình OIDC của từng tenant vào bundle.",
      good: "Một client chung và phân biệt tenant bằng tham số.",
      great: "Authorization Code + PKCE, cấu hình lấy động theo host từ endpoint config.",
      why: {
        bad: "Thêm hay đổi mô hình tenant phải build và deploy lại frontend. Bundle còn lộ danh sách tenant.",
        good: "Một app client thuộc về đúng một pool nên client chung buộc mọi tenant vào cùng pool, mất lợi ích tách pool. Callback URL của mọi custom domain cũng dồn vào một client, mà Cognito chỉ cho 100 callback URL mỗi client.",
        great: "SPA là public client nên dùng PKCE thay secret (https://www.rfc-editor.org/rfc/rfc7636). Endpoint config chỉ trả `issuer`, `clientId`, `scopes` công khai, nên đổi backend identity không đụng frontend.",
      },
    },
    {
      q: "Tạo tenant kéo theo nhiều bước, chịu lỗi giữa chừng?",
      bad: "Một request gọi tuần tự các bước, lỗi thì trả 500.",
      good: "Retry từng bước khi lỗi.",
      great: "Workflow bền vững: bước idempotent, lưu tiến độ, bù trừ, ghi registry cuối.",
      why: {
        bad: "Crash giữa chừng để lại pool và client mồ côi mà registry không biết. Gọi lại thì tạo bản trùng hoặc lỗi tên đã tồn tại.",
        good: "Retry vô hại với bước idempotent, nhưng không phục hồi khi tiến trình chết, và không dọn khi một bước thất bại hẳn.",
        great: "Bước thất bại hẳn thì saga chạy các bước bù để hoàn tác những bước đã xong (https://learn.microsoft.com/en-us/azure/architecture/patterns/saga). Tên tài nguyên suy từ tenant id nên chạy lại tìm thấy bản cũ, và ghi registry cuối để tenant không bao giờ nửa vời. Xem Durable Execution.",
      },
    },
  ],
  sims: ["idem-retry", "saga", "durable-replay"],
  tiers: [
    {
      title: "Một pool chung chạy đúng",
      angle: "Thiết kế tối thiểu: mọi tenant dùng chung một pool, cô lập bằng claim.",
      points: [
        {
          t: "Shared pool, token có claim `tenant_id`, tenant suy từ host.",
          why: "Đơn giản nhất và đủ cho vài tenant đầu. Cô lập nằm ở logic ứng dụng nên mọi truy vấn phải lọc theo tenant lấy từ token đã verify, không từ body; Row Level Security của PostgreSQL chặn thêm một lớp ở tầng DB (https://www.postgresql.org/docs/current/ddl-rowsecurity.html). Xem Cô lập multi-tenant.",
        },
        "SPA dùng Authorization Code + PKCE, gọi endpoint config theo host để lấy `issuer` và `clientId`.",
        {
          t: "Verify đủ: chữ ký, `alg`, `iss`, `aud`, `exp`.",
          why: "RFC 8725 yêu cầu cố định `alg` và kiểm `iss`, `aud`; `exp` theo RFC 7519 (https://www.rfc-editor.org/rfc/rfc8725). Thiếu bất kỳ bước nào thì token chữ ký đúng vẫn có thể bị dùng sai chỗ.",
        },
      ],
    },
    {
      title: "Tách pool khi tenant tăng",
      angle: "Số tenant và yêu cầu khác nhau tăng, một pool chung bắt đầu không đủ.",
      points: [
        {
          t: "Hybrid: tenant lớn có pool riêng, tenant nhỏ ở shared, registry quyết định.",
          why: "Pool riêng cho khóa ký, policy, TTL riêng. Rate limit API của Cognito tính chung cho mọi pool trong một account mỗi vùng, nên tách pool không tách được hạn mức request. Chỉ tách tenant cần, vì số pool và domain mỗi vùng có hạn.",
        },
        {
          t: "Registry tra `host → issuer, clientId` có cache, và JWKS cache theo issuer.",
          why: "Verify chạy local trên mỗi request. Issuer tạo động lúc runtime nên cache theo issuer với TTL, tải lại có giới hạn khi gặp `kid` lạ.",
        },
        {
          t: "Custom domain của tenant đi qua reverse proxy wildcard, không cấp domain riêng ở IdP.",
          why: "Cognito chỉ cho 4 custom domain mỗi vùng và không nâng được, nên không thể mỗi tenant một domain ở IdP. Proxy giữ một chứng chỉ wildcard và chuyển tiếp tới domain mặc định của pool.",
        },
      ],
    },
    {
      title: "Tạo tenant không được dở dang",
      angle: "Từ thiết kế trạng thái ổn định sang chuỗi bước có thể chết giữa chừng.",
      points: [
        {
          t: "Provisioning là workflow bền vững: bước idempotent, tiến độ lưu theo `runId`.",
          why: "Crash sau bước tạo pool thì resume kiểm tồn tại trước khi tạo lại. Tên tài nguyên suy từ tenant id giúp tìm thấy bản cũ thay vì sinh bản trùng.",
        },
        {
          t: "Ghi registry là bước cuối; lỗi cứng thì chạy bù theo thứ tự ngược.",
          why: "Tenant chỉ nhận đăng nhập khi registry đủ. Dọn mồ côi định kỳ bằng cách so danh sách tài nguyên thật với registry.",
        },
        "Registry hoặc JWKS endpoint của issuer chết: dùng cache cũ có hạn dùng, không fail open qua kiểm `iss`.",
      ],
    },
    {
      title: "Vòng đời user và audit",
      angle: "Từ hạ tầng sang quản trị danh tính: ai vào được gì, thu hồi thế nào.",
      points: [
        {
          t: "Một người ở nhiều tenant: Membership riêng, token chỉ mang tenant của phiên.",
          why: "Dedicated pool tách user theo tenant nên cùng một email có hai tài khoản độc lập. Shared pool cần bảng Membership để một user có vai trò khác nhau mỗi tenant.",
        },
        {
          t: "Khóa user, reset MFA, thu hồi session gọi đúng pool của tenant.",
          why: "Mọi admin API phải định tuyến theo registry. Gọi nhầm pool là sửa danh tính sai tenant, nên kiểm tra tenant của người gọi trước.",
        },
        "Audit log ghi tenant, actor, hành động; metric theo tenant dùng nhãn hữu hạn, không dùng id thô.",
      ],
    },
    {
      title: "Chuyển mô hình và chi phí",
      angle: "Yêu cầu tiến hoá: tenant đổi mô hình, chi phí theo số pool.",
      points: [
        {
          t: "Chuyển tenant shared sang dedicated là migration có kế hoạch.",
          why: "Tạo pool mới, nhập user, rồi đổi dòng registry. Mật khẩu không xuất được dạng rõ nên user thường phải đặt lại mật khẩu hoặc đăng nhập lại.",
        },
        "Giữ hai issuer cùng hợp lệ trong cửa sổ chuyển để phiên cũ chết dần, rồi gỡ issuer cũ.",
        {
          t: "Chi phí: dedicated cho tenant trả tiền cho cô lập, shared cho phần còn lại.",
          why: "Theo dõi số pool, client, domain so với hạn mức và cảnh báo trước khi chạm trần. Tách pool theo nhu cầu cô lập hay tuân thủ, không theo cảm tính.",
        },
      ],
    },
  ],
});
