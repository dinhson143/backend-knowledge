BK.topic({
  id: "auth",
  track: "sd",
  section: "sd-core",
  title: "Authentication & Authorization",
  goal: "Chọn session hay token, đi đúng luồng OAuth 2.0/OIDC và thu hồi quyền",
  needs: ["api-design", "networking"],
  tldr: {
    t: "**Authn**: bạn là ai. **Authz**: bạn được làm gì. Credential là session id hoặc token tự chứa (JWT). OAuth 2.0 để ủy quyền, **OIDC** để đăng nhập.",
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
        why: "Với token tự chứa, báo ngay cho resource server cần cơ chế chưa chuẩn hoá. RFC 7009 gợi ý access token sống ngắn (https://www.rfc-editor.org/rfc/rfc7009).",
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
      t: "**JWT được ký, không được mã hoá**: ai cầm token cũng đọc được payload. Server cố định thuật toán (`RS256`/`ES256`), không tin `alg` trong header (RFC 8725 — https://www.rfc-editor.org/rfc/rfc8725).",
      why: "Tin header thì kẻ tấn công đổi `alg` thành `none`, hoặc đổi RS256 thành HS256 rồi ký bằng public key.",
    },
    {
      t: "**Session trên web**: cookie `Secure`, `HttpOnly`, `SameSite`, tiền tố `__Host-`; id từ CSPRNG, ≥ 64 bit entropy; **đổi id sau đăng nhập** (https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html).",
      why: "`HttpOnly` chặn XSS đọc cookie, `SameSite` giảm CSRF. Không đổi id thì bị session fixation: kẻ tấn công cài sẵn id rồi chờ nạn nhân đăng nhập.",
    },
    {
      t: "**Kiểm quyền ở hai lớp**: gateway kiểm token và `scope` thô; service sở hữu dữ liệu kiểm **từng tài nguyên**. RBAC phổ biến; chia sẻ tài liệu cần mô hình theo quan hệ.",
      why: "Gateway không biết đơn 123 thuộc ai. Chỉ kiểm ở gateway thì đổi `/orders/123` thành `/orders/124` là đọc được đơn người khác.",
    },
  ],
  table2Title: "Chọn luồng OAuth 2.0 / OIDC theo loại client",
  table2: {
    head: ["Client", "Luồng", "Ghi chú"],
    rows: [
      ["Web app có backend", "Authorization code (+ PKCE), OIDC", "Backend giữ secret; trình duyệt chỉ giữ cookie"],
      ["SPA, mobile (public client)", "Authorization code + PKCE (bắt buộc)", "Không nhúng secret; refresh token phải rotation"],
      ["Service ↔ service, cron job", "Client credentials", "Chỉ confidential client, không có user"],
      ["Thiết bị không bàn phím (TV, CLI)", "Device authorization grant (RFC 8628)", "Nhập mã trên điện thoại (https://www.rfc-editor.org/rfc/rfc8628)"],
      { cells: ["Implicit, password grant", "Không dùng", "RFC 9700: implicit SHOULD NOT, password MUST NOT"], why: "Implicit trả token trên URL nên dễ lộ; password grant bắt user đưa mật khẩu cho client. Hệ cũ vẫn còn implicit vì nó chỉ là SHOULD NOT." },
    ],
  },
  sections: [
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
      "OAuth 2.0 là ủy quyền: access token để gọi API, không nói user là ai. OIDC thêm ID token có `sub`, `iss`, `aud`, `exp` để đăng nhập.",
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
