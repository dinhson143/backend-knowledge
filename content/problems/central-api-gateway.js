BK.problem({
  id: "central-api-gateway",
  level: 2,
  title: "Centralized AuthN/AuthZ API Gateway",
  summary: "Một gateway xác thực và phân quyền cho người dùng (JWT) lẫn thiết bị (ký từng request) mà không thành điểm nghẽn.",
  topics: ["api-gateway-bff", "authz-models", "auth", "caching", "rate-limiting"],
  fr: [
    "Người dùng gọi API bằng JWT; thiết bị gọi bằng chữ ký trên từng request",
    "Gateway hỏi service authz quyết định allow/deny theo bảng route → permission",
    "Khoá user hoặc thu hồi role có hiệu lực nhanh",
    "Upstream nhận header danh tính chuẩn hoá (actor, tenant) để ghi audit",
  ],
  nfr: [
    {
      t: "Thêm latency p99 < 10ms cho request đã có quyết định trong cache",
      why: "Mọi request đi qua gateway nên latency authz cộng vào mọi API. Cache quyết định trong RAM của gateway để đa số request không phải gọi service authz.",
    },
    {
      t: "Gateway và service authz không là điểm nghẽn hay SPOF",
      why: "Một thành phần chung chết là mọi API chết. Gateway stateless nhiều instance, service authz scale ngang, giới hạn connection tới authz bằng circuit breaker.",
    },
    {
      t: "Thu hồi quyền có hiệu lực trong vài chục giây",
      why: "JWT stateless sống tới khi hết hạn nên khoá user không có tác dụng ngay. Gateway kiểm trạng thái user qua cache TTL ngắn, nên khoá user có hiệu lực chậm nhất bằng TTL.",
    },
    {
      t: "Mọi quyết định audit được",
      why: "Điều tra sự cố cần biết ai làm gì và vì sao bị từ chối. Gateway gắn header danh tính và mã quyết định máy đọc được, ghi vào access log.",
    },
  ],
  capacity: "Giả định 20k req/s peak, 10 gateway instance (2k req/s mỗi instance). Cache hit 90% nên service authz nhận ~2k req/s. 200k user hoạt động × 10 route khác nhau × ~200 B ≈ 400 MB cache tổng; mỗi instance chỉ ~40 MB nếu chia user cố định theo instance, còn không thì mỗi instance có thể phải giữ gần hết.",
  entities: ["Route", "Permission", "Role", "Principal (user hoặc thiết bị)", "Decision"],
  api: [
    "Client → Gateway: mọi API upstream + header Authorization (JWT) hoặc chữ ký thiết bị",
    "Gateway → Authz: Check { method, path, host, credential } → { allow, deny_code, actor, tenant, roles }",
    "Admin: PUT /user-status/{id} (khoá/mở), PUT /roles/{id}/permissions",
    "Response header lỗi: X-Decision: deny:missing-permission",
  ],
  hldWhy: [
    "**Gateway** dừng request và hỏi authz trước khi chuyển tiếp, để upstream không tự giải JWT hay RBAC.",
    "**Service authz** tách khỏi gateway để đổi policy mà không deploy lại, và dùng chung cho mọi route.",
    "**Decision cache** trong gateway cắt hop thêm vào cho đa số request, đổi lại thu hồi chậm tối đa bằng TTL.",
    "**Policy store** giữ bảng route → permission và role như dữ liệu kiểm thử được, authz chỉ đọc.",
    "Route thiết bị bypass ext_authz (filter hỏi authz của gateway) theo danh sách tường minh, upstream tự verify chữ ký để khỏi nghẽn ở authz.",
  ],
  hld: {
    id: "hld-central-api-gateway",
    title: "HLD — Centralized AuthN/AuthZ Gateway",
    h: 400,
    scenario: "Người dùng đi JWT qua ext_authz; thiết bị đi chữ ký và bypass ext_authz; quyết định được cache.",
    context: "Gateway xoá header danh tính do client gửi, hỏi service authz (có cache), rồi gắn header actor/tenant/decision xuống upstream. Để ý trạng thái `gw` và `cache` ở từng bước.",
    nodes: [
      { id: "user", x: 70, y: 90, label: "Người dùng", s: "JWT" },
      { id: "device", x: 70, y: 310, label: "Thiết bị", s: "ký request" },
      { id: "gw", x: 300, y: 200, label: "API Gateway", w: 150, s: "ext_authz filter" },
      { id: "cache", x: 300, y: 55, label: "Decision cache", w: 140, s: "TTL ngắn" },
      { id: "authz", x: 540, y: 90, label: "Authz Service", w: 140 },
      { id: "policy", x: 720, y: 90, label: "Policy store", s: "route → perm" },
      { id: "svc", x: 600, y: 310, label: "Upstream service", w: 150 },
    ],
    links: [
      ["user", "gw"],
      ["device", "gw"],
      ["gw", "cache"],
      ["gw", "authz"],
      ["authz", "policy"],
      ["gw", "svc"],
    ],
    variants: [
      {
        name: "Người dùng: allow và deny",
        steps: [
          {
            note: "Request tới gateway; gateway **xoá mọi header danh tính** do client gửi.",
            msgs: [["user", "gw", "GET /orders · Bearer JWT"]],
            set: { gw: "strip X-Actor, X-Tenant" },
            detail: "Upstream chỉ tin header do gateway đóng dấu. Không xoá thì client tự gửi `X-Actor: admin` và qua mặt toàn bộ phân quyền. Chặn đường vòng bằng mTLS hoặc private subnet giữa gateway và upstream.",
          },
          {
            note: "Cache miss: gateway gọi **service authz** với method, path, host, token.",
            msgs: [
              ["gw", "cache", "lookup(key)", "warn"],
              ["gw", "authz", "Check GET /orders"],
              ["authz", "policy", "route → orders.read"],
            ],
            set: { cache: "miss" },
            detail: "Authz kiểm theo thứ tự: route public, có token, token hợp lệ, đúng tenant, user không bị khoá, role (union) có permission của route. Bước nào hỏng thì dừng với mã riêng (401 hoặc 403).",
          },
          {
            note: "**Allow** kèm header chuẩn hoá; gateway lưu cache rồi chuyển tiếp.",
            msgs: [
              ["authz", "gw", "allow · actor=u42 · tenant=A", "ok"],
              ["gw", "cache", "store TTL 30s", "ok"],
              ["gw", "svc", "GET /orders · X-Actor=u42 · X-Tenant=A", "ok"],
            ],
            set: { cache: "u42 GET /orders: allow" },
            detail: "Upstream ghi `created_by` từ `X-Actor` và không tự giải JWT. Cache key gồm method, path, host và token để quyết định của user này không dùng cho user khác.",
          },
          {
            note: "Viewer ghi dữ liệu: **deny** với mã máy đọc được.",
            msgs: [
              ["user", "gw", "POST /orders · viewer JWT"],
              ["gw", "authz", "Check POST /orders"],
              ["authz", "gw", "deny:missing-permission", "err"],
              ["gw", "user", "403 · X-Decision: deny:missing-permission", "err"],
            ],
            lesson: "Quyết định tập trung theo bảng route → permission, trả mã deny để audit và debug.",
            detail: "Viewer chỉ có `*.read` nên route ghi cần `orders.write` bị từ chối. Mã như `deny:missing-permission` hay `deny:wrong-tenant` giúp phân biệt lỗi cấu hình với tấn công trong log.",
          },
        ],
      },
      {
        name: "Thiết bị ký request",
        steps: [
          {
            note: "Thiết bị ký chuỗi canonical `METHOD, PATH, TIMESTAMP, hash(body)` bằng khoá riêng.",
            msgs: [["device", "gw", "POST /device/sync · sig · ts"]],
            set: { gw: "route device: bypass ext_authz" },
            detail: "Server chỉ giữ public key của thiết bị, không có secret chung để lộ. Chuẩn gần nhất là RFC 9421 HTTP Message Signatures (https://www.rfc-editor.org/rfc/rfc9421).",
          },
          {
            note: "Nhóm path thiết bị **tắt ext_authz**; gateway chuyển thẳng và upstream tự verify.",
            msgs: [["gw", "svc", "forward (không hỏi authz)", "warn"]],
            detail: "Bypass là ngoại lệ có danh sách path tường minh, kiểm thử được. Envoy tắt ext_authz theo route bằng `disabled: true` trong `ExtAuthzPerRoute` (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/ext_authz_filter).",
          },
          {
            note: "Upstream verify chữ ký, cửa sổ timestamp và thiết bị chưa bị thu hồi.",
            msgs: [["svc", "gw", "200", "ok"], ["gw", "device", "200", "ok"]],
            lesson: "Hai loại client, hai đường xác thực, một cửa vào; bypass phải tường minh.",
            detail: "Timestamp ngoài cửa sổ (ví dụ ±5 phút) bị từ chối để chặn replay; cần chặt hơn thì thêm nonce. Mỗi chữ ký phủ timestamp và hash body nên không tái dùng kết quả verify được; cache public key của thiết bị thì được, nhưng vẫn tra danh sách thu hồi mỗi request.",
          },
        ],
      },
      {
        name: "Authz service chết",
        steps: [
          {
            note: "Service authz **chết**; gateway gọi bị timeout.",
            msgs: [["user", "gw", "GET /orders"], ["gw", "authz", "Check", "err"]],
            set: { authz: "💥 chết" },
            bad: ["authz"],
            detail: "Không có cache và không giới hạn timeout thì request treo, connection pool của gateway cạn và cả hệ thống nghẽn theo.",
          },
          {
            note: "Quyết định còn trong cache vẫn phục vụ; request mới **fail-closed**.",
            msgs: [
              ["gw", "cache", "hit (u42)", "ok"],
              ["gw", "svc", "forward", "ok"],
              ["gw", "user", "503 cho request chưa có cache", "err"],
            ],
            set: { cache: "phục vụ tiếp" },
            lesson: "Fail-closed cho route nhạy cảm; fail-open chỉ cho route công khai, bằng cấu hình tường minh.",
            detail: "Fail-open nghĩa là authz chết thì ai cũng qua, là lỗ hổng. Envoy mặc định từ chối khi authz lỗi và chỉ cho qua nếu bật `failure_mode_allow` (https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/filters/http/ext_authz/v3/ext_authz.proto). Mã trả về mặc định là 403; đặt `status_on_error` thành 503 để client biết nên thử lại.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Gateway không thành điểm nghẽn?",
      bad: "Gọi service authz cho mọi request, không cache.",
      good: "Cache quyết định theo (method, path, host, token) với TTL ngắn.",
      great: "Cache + single-flight cho key đang tải, circuit breaker và giới hạn connection tới authz, tắt ext_authz cho route đã tự xác thực.",
      why: {
        bad: "Thêm một hop mạng vào mọi request và tải authz bằng tải cả hệ thống. Authz chậm là mọi API chậm theo.",
        good: "Với hit 90%, authz chỉ nhận ~2k trong 20k req/s và request trúng cache giữ được p99 < 10ms. Nhưng key hết hạn đồng loạt làm nhiều request cùng gọi authz (stampede). Xem Cache stampede và single flight.",
        great: "Single-flight cho một request cùng key gọi authz, các request khác chờ kết quả đó. Giới hạn connection và request đang chờ tới authz (circuit breaker của Envoy) khiến authz chậm chỉ làm hỏng phần request vượt ngưỡng chứ không treo cả gateway (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/circuit_breaking), còn route thiết bị bỏ hẳn hop authz vì đã có chữ ký. Xem Timeout, Retry & Circuit Breaker.",
      },
    },
    {
      q: "Thu hồi quyền nhanh khi JWT stateless?",
      bad: "Chờ JWT hết hạn.",
      good: "Kiểm trạng thái user (allow/block) mỗi request qua cache TTL ngắn.",
      great: "TTL ngắn làm trần, cộng invalidate chủ động theo user khi khoá, và key chứa phiên bản role.",
      why: {
        bad: "User bị khoá vẫn gọi API tới khi token hết hạn, có thể hàng chục phút. Với tài khoản bị lộ thì quá dài.",
        good: "Độ trễ thu hồi tối đa bằng TTL, nên TTL 30s đáp ứng NFR thu hồi trong vài chục giây. Đổi lại thêm một lần tra cache mỗi request, và khoá gấp một tài khoản bị lộ vẫn phải chờ tới 30s.",
        great: "Sự kiện khoá đẩy tới các gateway để xoá ngay các key của user đó, TTL chỉ là lưới an toàn khi sự kiện bị mất. Đổi role tăng version trong key nên quyết định cũ không bao giờ trùng key mới.",
      },
    },
    {
      q: "Authz chết thì fail-open hay fail-closed?",
      bad: "Fail-open cho mọi route để API luôn sống.",
      good: "Fail-closed cho tất cả, trả 503.",
      great: "Fail-closed theo mặc định, dùng cache quyết định còn hạn, và danh sách route public/bypass khai báo tường minh.",
      why: {
        bad: "Kẻ tấn công chỉ cần làm authz chậm hoặc chết là vào được mọi route. Đây là lỗ hổng chứ không phải khả dụng.",
        good: "An toàn nhưng cả hệ thống ngừng khi authz chết, kể cả route công khai không cần quyền.",
        great: "Request đã có quyết định trong cache vẫn qua; route công khai khai báo riêng nên không phụ thuộc authz. Hệ thống vẫn an toàn mà phần lớn người dùng không thấy sự cố. Envoy chọn chế độ qua `failure_mode_allow`, mặc định `false` (https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/filters/http/ext_authz/v3/ext_authz.proto).",
      },
    },
    {
      q: "Chống giả mạo header danh tính?",
      bad: "Upstream đọc `X-Actor` do bất kỳ ai gửi tới.",
      good: "Gateway ghi đè header danh tính sau khi authz allow.",
      great: "Gateway xoá header cùng tên từ client, upstream chỉ nhận qua mTLS hoặc mạng riêng, và kiểm contract bằng test.",
      why: {
        bad: "Client tự đặt `X-Actor` thành admin và mạo danh bất kỳ ai. Audit log ghi sai người.",
        good: "Header đến upstream đáng tin nếu mọi đường vào đều qua gateway. Truy cập thẳng vào upstream (bỏ qua gateway) vẫn mạo danh được.",
        great: "mTLS hoặc security group chỉ cho gateway gọi upstream nên không còn đường vòng; Microsoft gọi đây là chống bypass gateway (https://learn.microsoft.com/en-us/azure/architecture/patterns/gateway-offloading). Xem TLS & mTLS. Test contract bảng route → permission và test từng header bị xoá giữ cam kết không bị hỏng khi sửa cấu hình.",
      },
    },
  ],
  sims: ["cache-aside", "stampede", "token-bucket"],
  tiers: [
    {
      title: "Một cổng, hai cách xác thực",
      angle: "Thiết kế tối thiểu: mọi request đi qua một cửa và có quyết định rõ ràng.",
      points: [
        {
          t: "Gateway dừng request, hỏi service authz allow/deny rồi chuyển tiếp (ext_authz).",
          why: "Upstream khỏi tự giải JWT và RBAC. Envoy có filter ext_authz, NGINX có `auth_request` (https://nginx.org/en/docs/http/ngx_http_auth_request_module.html).",
        },
        {
          t: "RBAC bằng bảng route → permission; user nhiều role thì lấy hợp (union) quyền.",
          why: "Bảng là dữ liệu khai báo nên test được từng dòng. Thêm route mới mà quên khai báo thì mặc định deny.",
        },
        "Người dùng đi JWT qua ext_authz; thiết bị ký request, bypass theo danh sách path tường minh.",
      ],
    },
    {
      title: "Tải tăng 100 lần",
      angle: "Từ đúng sang nhanh: authz ở cửa vào không được thành nút thắt.",
      points: [
        {
          t: "Cache quyết định TTL ngắn trong gateway; key gồm method, path, host, token.",
          why: "Cắt hop cho đa số request. Độ chính xác đổi lấy tốc độ: thay đổi quyền có hiệu lực chậm tối đa bằng TTL.",
        },
        {
          t: "Single-flight và giới hạn connection tới authz để tránh stampede khi key hết hạn đồng loạt.",
          why: "Nhiều request cùng key mà cùng gọi authz làm tải đột biến đúng lúc cache trống. Xem Cache stampede và single flight.",
        },
        "Cache public key thiết bị để verify không phải tra DB; vẫn tra danh sách thu hồi mỗi request.",
        "Rate limit theo principal ở gateway để một client lỗi không đè authz.",
      ],
    },
    {
      title: "Một thành phần chết",
      angle: "Từ nhanh sang bền: authz, cache hoặc policy store lỗi thì hệ thống ứng xử ra sao.",
      points: [
        {
          t: "Mặc định fail-closed; fail-open chỉ cho route public khai báo rõ.",
          why: "Fail-open khi authz chết là ai cũng qua. Envoy có `failure_mode_allow`, mặc định `false` (https://www.envoyproxy.io/docs/envoy/latest/api-v3/extensions/filters/http/ext_authz/v3/ext_authz.proto).",
        },
        "Dùng quyết định còn hạn trong cache khi authz chết; hết cache thì 503 có Retry-After thay vì treo.",
        {
          t: "Timeout ngắn và circuit breaker từ gateway tới authz.",
          why: "Treo chờ authz làm cạn connection của gateway. Breaker giữ gateway sống để vẫn phục vụ route public và cache hit. Xem Timeout, Retry & Circuit Breaker.",
        },
        "Authz đọc policy từ snapshot đã nạp, policy store chậm hay chết không chặn quyết định.",
      ],
    },
    {
      title: "Thu hồi, giả mạo và audit",
      angle: "Từ bền sang an toàn: kẻ xấu và người vận hành cùng nhìn vào hệ thống.",
      points: [
        {
          t: "Khoá user: sự kiện xoá cache theo user trên mọi gateway, TTL là lưới an toàn.",
          why: "TTL một mình cho cửa sổ thu hồi cố định. Đẩy sự kiện rút gần về 0, còn mất sự kiện thì TTL vẫn chặn trần.",
        },
        "Gateway xoá header danh tính từ client; upstream chỉ nhận từ gateway qua mTLS hoặc mạng riêng.",
        {
          t: "Header quyết định máy đọc được (`deny:wrong-tenant`, `deny:missing-permission`) vào access log.",
          why: "Điều tra phân biệt cấu hình sai với tấn công. Log không chứa token, chỉ id actor và mã quyết định.",
        },
        "Thiết bị: cửa sổ timestamp chống replay, nonce nếu cần chặt hơn, thu hồi từng khoá thiết bị.",
      ],
    },
    {
      title: "Đổi policy và chi phí",
      angle: "Từ an toàn sang tiến hoá: policy đổi liên tục, số route và client tăng.",
      points: [
        {
          t: "Policy là file khai báo trong repo, test contract và rollout như code (canary, rollback).",
          why: "Sửa policy sai là sự cố toàn hệ thống. Test từng route với từng role bắt lỗi trước khi lên.",
        },
        "Đổi role tăng version trong cache key để quyết định cũ không dùng lại, khỏi phải xoá hàng loạt.",
        {
          t: "Khi policy phức tạp hơn bảng route → permission, chuyển sang policy engine (ABAC/ReBAC) sau cùng interface Check.",
          why: "Interface Check { request } → decision giữ nguyên nên gateway không đổi. Xem RBAC, ABAC & ReBAC.",
        },
        "Cân chi phí: cache nhiều RAM hơn thì ít gọi authz hơn; đo hit ratio và p99 trước khi tăng TTL.",
      ],
    },
  ],
});
