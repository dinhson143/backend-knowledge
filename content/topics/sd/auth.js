BK.topic({
  id: "auth",
  track: "sd",
  section: "sd-core",
  title: "Authentication & Authorization",
  goal: "Chọn session hay token, đi đúng luồng OAuth 2.0/OIDC và thu hồi quyền",
  needs: ["api-design"],
  tldr: {
    t: "**Authn** hỏi bạn là ai, **Authz** hỏi bạn được làm gì. Credential là session id hoặc token tự chứa (JWT). OAuth 2.0 để ủy quyền, OIDC để đăng nhập.",
    why: "Danh tính kiểm một lần lúc đăng nhập, quyền kiểm ở mọi request. Trộn hai việc là gặp IDOR: đổi id trên URL là đọc được đơn người khác.",
  },
  story: {
    problem: "20 service cùng tra kho session thì kho thành SPOF; chuyển sang JWT thì khoá tài khoản xong token vẫn chạy.",
    idea: "Access token ngắn hạn để service kiểm tại chỗ, refresh token dài hạn ở server cấp và thu hồi được.",
    tradeoff: "Token tự chứa bỏ được tra DB nhưng chỉ thu hồi khi hết hạn, trừ khi thêm denylist.",
  },
  diagrams: [
    {
      src: "content/svg/auth-oauth-code-pkce.svg",
      caption: "Authorization code + PKCE: code đi qua trình duyệt, nhưng chỉ ai có code_verifier khớp với code_challenge đã lưu mới đổi được token.",
      source: "https://www.rfc-editor.org/rfc/rfc7636",
    },
  ],
  table: {
    head: ["", "Session (cookie + kho session)", "Token tự chứa (JWT)"],
    rows: [
      {
        cells: ["Server lưu gì", "Bản ghi session; cookie chỉ chứa id", "Không lưu; claim nằm trong token"],
        why: "Session id chỉ là con trỏ, phải tra server. JWT ghi sẵn claim và ký (RFC 7519 — https://www.rfc-editor.org/rfc/rfc7519).",
      },
      {
        cells: ["Kiểm mỗi request", "Tra kho session (mạng + I/O)", "Kiểm chữ ký + `exp` tại chỗ"],
        why: "20 service kiểm token không đè tải lên một kho chung, nên microservice thích token.",
      },
      {
        cells: ["Thu hồi", "Xoá bản ghi, hiệu lực ngay", "Chờ hết hạn, hoặc denylist / introspection"],
        why: "RFC 7009 chuẩn hoá việc thu hồi token ở authorization server, nhưng resource server kiểm token tại chỗ thì không biết token đã bị thu hồi. Muốn biết ngay phải gọi introspection (RFC 7662, https://www.rfc-editor.org/rfc/rfc7662) hoặc tra denylist (https://www.rfc-editor.org/rfc/rfc7009).",
      },
      {
        cells: ["Hợp với", "Web app một domain, monolith", "Nhiều service, bên thứ ba, mobile"],
        why: "Trình duyệt tự gửi cookie. Mobile và service-to-service gửi `Authorization: Bearer …` tiện hơn.",
      },
    ],
  },
  points: [
    {
      t: "**OAuth 2.0 có 4 vai**: user, client, authorization server, resource server. Nó là **authorization framework**, không nói cách xác thực user (RFC 6749 §1.1 — https://www.rfc-editor.org/rfc/rfc6749).",
      why: "App nhận token có `scope` hẹp mà không cần mật khẩu của user. Access token không nói user là ai, nên dùng nó để đăng nhập là sai mục đích.",
    },
    {
      t: "**Authorization code + PKCE là luồng mặc định**. Client gửi `code_challenge` (SHA-256 của `code_verifier` 43–128 ký tự), lúc đổi code gửi `code_verifier` (https://www.rfc-editor.org/rfc/rfc7636).",
      why: "`code` đi qua trình duyệt nên có thể bị chặn; thiếu verifier thì code vô dụng. RFC 9700 (1/2025): public client **MUST** dùng PKCE, `redirect_uri` phải khớp chính xác (https://www.rfc-editor.org/rfc/rfc9700).",
    },
    {
      t: "**OIDC thêm ID Token** khi `scope` có `openid`: JWT với `iss`, `sub`, `aud`, `exp`, `iat`. Client kiểm `iss`, `aud`, chữ ký, `exp`, `nonce` (https://openid.net/specs/openid-connect-core-1_0.html).",
      why: "ID token dành cho client, access token dành cho API. Bỏ kiểm `aud` thì token phát cho app khác cũng đăng nhập được app bạn.",
    },
    {
      t: "**Access token vài phút + refresh token dài hạn**. RFC 9700: refresh token của public client phải gắn với client (sender-constrained) hoặc **xoay vòng** (rotation).",
      why: "Access token đi khắp nơi nên phải sống ngắn. Rotation phát hiện trộm: token cũ dùng lại nghĩa là hai bên cùng cầm, server thu hồi cả chuỗi.",
    },
    {
      t: "**JWT được ký, không mã hoá**: ai cũng đọc được payload. Server cố định thuật toán (`RS256`/`ES256`), không tin `alg` trong header (RFC 8725 — https://www.rfc-editor.org/rfc/rfc8725).",
      why: "Tin header thì kẻ tấn công đổi `alg` thành `none`, hoặc đổi RS256 thành HS256 rồi ký bằng public key.",
    },
    {
      t: "**Session trên web**: cookie `Secure`, `HttpOnly`, `SameSite`, tiền tố `__Host-`; id từ CSPRNG, ≥ 64 bit entropy; **đổi id sau đăng nhập** (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
      why: "`HttpOnly` chặn XSS đọc cookie, `SameSite` giảm CSRF. Không đổi id thì bị session fixation: kẻ tấn công cài sẵn id rồi chờ nạn nhân đăng nhập.",
    },
    {
      t: "**Kiểm quyền hai lớp**: gateway kiểm `scope` thô; service kiểm **từng tài nguyên**. RBAC phổ biến; chia sẻ tài liệu cần mô hình quan hệ.",
      why: "Gateway không biết đơn 123 thuộc ai. Chỉ kiểm ở gateway thì đổi `/orders/123` thành `/orders/124` là đọc được đơn người khác.",
    },
  ],
  table2Title: "Chọn luồng OAuth 2.0 / OIDC theo loại client",
  table2: {
    head: ["Client", "Luồng", "Ghi chú"],
    rows: [
      ["Web app có backend", "Authorization code (+ PKCE), OIDC", "Backend giữ secret; trình duyệt chỉ giữ cookie"],
      { cells: ["SPA, mobile (public client)", "Authorization code + PKCE (bắt buộc)", "Không secret; `redirect_uri` whitelist; refresh token rotation"], why: "Mã nguồn SPA ai cũng đọc được nên secret nhúng vào là lộ. Callback URL phải đăng ký trước và authorization server so khớp chính xác từng ký tự (RFC 9700)." },
      ["Service gọi service, cron job", "Client credentials", "Chỉ confidential client, không có user"],
      ["Thiết bị không bàn phím (TV, CLI)", "Device authorization grant (RFC 8628)", "Nhập mã trên điện thoại (https://www.rfc-editor.org/rfc/rfc8628)"],
      { cells: ["Implicit, password grant", "Không dùng", "RFC 9700: implicit SHOULD NOT, password MUST NOT"], why: "Implicit trả token trên URL nên dễ lộ; password grant bắt user đưa mật khẩu cho client. Hệ cũ vẫn còn implicit vì nó chỉ là SHOULD NOT." },
    ],
  },
  sections: [
    {
      title: "Verify JWT tại resource server",
      points: [
        {
          t: "**Checklist verify**: `alg` nằm trong allowlist, chữ ký đúng, `iss` đúng, `aud` đúng, `exp` chưa qua, `kid` có trong JWKS.",
          why: "RFC 8725 yêu cầu cố định thuật toán và kiểm `iss`, `aud`, vì chữ ký đúng chưa nói token dành cho API này. Thứ tự: đọc header, chọn key theo `kid`, kiểm chữ ký, rồi mới đọc claim. Với access token của Amazon Cognito, tài liệu yêu cầu kiểm `iss`, `token_use`, `client_id` và `exp` (https://docs.aws.amazon.com/cognito/latest/developerguide/amazon-cognito-user-pools-using-tokens-verifying-a-jwt.html).",
        },
        {
          t: "**Cache JWKS theo `iss`** để verify chạy local. Gặp `kid` lạ thì tải lại có giới hạn tần suất.",
          why: "JWKS (RFC 7517, https://www.rfc-editor.org/rfc/rfc7517) là danh sách public key của issuer; xoay key làm xuất hiện `kid` mới. Tải lại không giới hạn thì kẻ gửi `kid` ngẫu nhiên biến service thành nguồn DDoS vào IdP. Không tải key theo `jku` hay `x5u` trong token nếu URL không nằm trong allowlist, vì dễ thành SSRF (RFC 8725 mục 3.10, https://www.rfc-editor.org/rfc/rfc8725#section-3.10).",
        },
        {
          t: "**Issuer binding**: tenant suy từ host, `iss` phải khớp issuer của tenant đó. Lệch thì trả `403`.",
          why: "Token của tenant A có chữ ký hợp lệ, nhưng gửi tới host tenant B thì chỉ qua được nếu service kiểm chữ ký mà bỏ qua `iss`. Tenant lấy từ host, không từ body hay token. Kiểm bước này trước RBAC.",
        },
        {
          t: "**Identity multi-tenant có 3 mô hình**: pool (một IdP chung), silo (mỗi tenant một IdP), bridge (tenant nhỏ chung, tenant lớn riêng).",
          why: "Pool rẻ nhưng tách tenant chỉ bằng claim. Silo có khoá ký, chính sách MFA, TTL token và quota riêng, đổi lại tốn vận hành và chạm giới hạn số IdP, số domain. Bridge cần fallback về IdP chung khi tenant chưa có cấu hình riêng (https://docs.aws.amazon.com/wellarchitected/latest/saas-lens/silo-pool-and-bridge-models.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Lưu JWT trong `localStorage`.",
          why: "Một lỗi XSS là mất token. Dùng cookie `HttpOnly`; với SPA thì để BFF giữ token.",
        },
        {
          t: "Access token sống 24 giờ cho đỡ refresh.",
          why: "Đó là thời gian tài khoản bị khoá vẫn gọi được API. Refresh chỉ chạm authorization server, không chạm service nghiệp vụ.",
        },
        {
          t: "Dùng chung một HS256 secret cho mọi service.",
          why: "Với HMAC, ai kiểm được chữ ký thì cũng ký được. Dùng RS256/ES256: chỉ authorization server giữ private key, service lấy public key qua JWKS.",
        },
      ],
    },
  ],
  tips: [
    "Trả lời theo lớp: ai cấp (IdP qua OIDC, đừng tự xây), credential gì, ai kiểm, **thu hồi** thế nào.",
    {
      t: "`401` là chưa xác thực hoặc token sai; `403` là biết bạn là ai nhưng không có quyền (RFC 9110 §15.5.2, §15.5.4 — https://www.rfc-editor.org/rfc/rfc9110#section-15.5.2).",
      why: "401 thì client refresh hoặc đăng nhập lại; 403 thì đăng nhập lại vô ích. Trả sai mã làm client refresh mãi.",
    },
  ],
  cards: [
    [
      "OAuth 2.0 và OIDC khác nhau thế nào?",
      "OAuth 2.0 là ủy quyền: access token gọi API, không nói user là ai. OIDC thêm ID token (`sub`, `iss`, `aud`, `exp`) để đăng nhập.",
    ],
    [
      "Vì sao SPA/mobile phải dùng PKCE?",
      "Public client không giữ được secret, `code` có thể bị chặn. PKCE buộc người đổi code có `code_verifier`. RFC 9700: MUST.",
    ],
    [
      "JWT thì logout ngay bằng cách nào?",
      "Access token sống vài phút, thu hồi refresh token. Cần tức thì thì thêm denylist theo `jti` hoặc introspection, mất lợi thế stateless.",
    ],
  ],
});
