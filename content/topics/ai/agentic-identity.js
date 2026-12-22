BK.topic({
  id: "agentic-identity",
  track: "ai",
  section: "ai-agentic",
  title: "Danh tính agent: CIMD, ID-JAG, M2M",
  goal: "Chọn cách agent có client_id và lấy token: CIMD, SSO qua IdP, hay M2M",
  needs: ["agentic-a2a", "oauth-client-integrations"],
  tldr: {
    t: "Agent gặp MCP server lạ thì dùng **CIMD**: `client_id` là URL tới JSON metadata. Công ty có SSO thì đổi ID token lấy **ID-JAG** tại IdP. Agent chạy nền không có user dùng **client credentials**.",
    why: "CIMD (Client ID Metadata Document) thay cho Dynamic Client Registration, cách đăng ký bị đánh dấu deprecated từ bản spec MCP 2026-07-28 (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration). Authorization server là máy chủ cấp token cho MCP server; IdP (identity provider) là hệ thống đăng nhập của công ty, phục vụ SSO (single sign-on): đăng nhập một lần rồi dùng được nhiều app. ID-JAG (Identity Assertion JWT Authorization Grant) là JWT do IdP ký, cho phép một app lấy token để gọi app khác thay mặt user (https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/). Cả ba cơ chế đều là chuẩn OAuth của IETF hoặc extension chính thức của MCP, không gắn với nhà cung cấp model nào.",
  },
  story: {
    problem: "Agent nối tới hàng trăm MCP server chưa từng đăng ký trước, và server nào cũng bắt user bấm đồng ý riêng.",
    idea: "Client công bố danh tính bằng URL, IdP của công ty duyệt quyền theo policy, agent không có user thì ký JWT bằng khoá riêng.",
    tradeoff: "Authorization server phải tải URL lạ, dễ bị lợi dụng gọi vào mạng nội bộ (SSRF); ID-JAG cần IdP và MCP server cùng hỗ trợ.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-identity.svg",
      caption: "Năm bước đánh số khớp mục SSO doanh nghiệp qua ID-JAG: đăng nhập SSO, đổi ID token lấy ID-JAG, trình ID-JAG làm grant, kiểm rồi cấp access token, gọi MCP server.",
      source: "https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx",
    },
  ],
  sections: [
    {
      title: "Có `client_id` bằng cách nào",
      intro: "Trước khi xin token, client MCP phải có `client_id`. Spec khuyên thử bốn cách theo thứ tự trong bảng; cách đầu tiên dùng được thì dừng ở đó.",
      table: {
        head: ["Cách", "Dùng khi", "Gắn với một authorization server?"],
        rows: [
          {
            cells: ["1. Đăng ký sẵn", "Client và server đã quen biết, ví dụ admin cấp sẵn `client_id`.", "Có, gắn với `issuer` của server đã cấp."],
            why: "Client có thể hardcode `client_id` (kèm secret nếu có) cho đúng authorization server đó, hoặc cho user nhập thông tin sau khi họ tự đăng ký client trên trang cấu hình của server (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration).",
          },
          {
            cells: ["2. CIMD", "Authorization server báo `client_id_metadata_document_supported: true` trong metadata.", "Không; cùng một URL dùng được ở mọi server."],
            why: "Đây là cách spec MCP khuyên cho trường hợp phổ biến nhất: client và server chưa hề biết nhau. Client và authorization server đều được khuyên (SHOULD) hỗ trợ CIMD (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).",
          },
          {
            cells: ["3. DCR (RFC 7591)", "Server chưa hỗ trợ CIMD nhưng có `registration_endpoint` để client tự đăng ký.", "Có; đổi authorization server thì phải đăng ký lại."],
            why: "DCR (Dynamic Client Registration) bị đánh dấu deprecated từ bản 2026-07-28 và được giữ trong spec ít nhất mười hai tháng để tương thích với server cũ. Khi dùng DCR, client phải khai `application_type`: app desktop, CLI hay app chạy trên `localhost` khai `native`. Bỏ trống thì server OpenID Connect (OIDC) hiểu là `web` và có thể từ chối redirect URI kiểu native (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration).",
          },
          {
            cells: ["4. Hỏi người dùng", "Không còn cách nào khác, user tự đăng ký client rồi nhập thông tin vào.", "Có, giống như đăng ký sẵn."],
          },
        ],
      },
    },
    {
      title: "CIMD: `client_id` là một URL",
      intro: "Client tự host một tài liệu JSON mô tả chính nó. Authorization server tải tài liệu đó khi gặp `client_id` dạng URL, nên không cần bước đăng ký nào trước.",
      points: [
        {
          t: "**Client host metadata** — `client_id` là URL HTTPS có path, trỏ tới JSON chứa ít nhất `client_id`, `client_name` và `redirect_uris`.",
          why: "Giá trị `client_id` trong tài liệu phải khớp đúng URL chứa nó, ví dụ `https://app.example.com/oauth/client-metadata.json` (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration). Client muốn xác thực ở token endpoint thì có thể khai JWKS (bộ public key dạng JSON) trong metadata và dùng `private_key_jwt`. Cơ chế này là một draft của IETF (draft-ietf-oauth-client-id-metadata-document), nên app OAuth ngoài MCP cũng dùng được.",
        },
        {
          t: "**Authorization server kiểm tài liệu** — server tải URL, kiểm `client_id` khớp URL, JSON đủ trường, và `redirect_uri` của request có trong danh sách.",
          why: "Ba phép kiểm này là MUST; sai thì server trả `invalid_client` hoặc `invalid_request` thay vì hiện trang đồng ý. Server nên cache tài liệu theo HTTP cache header để không tải lại mỗi lần, và có thể đặt trust policy chỉ nhận client từ một số domain (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration).",
        },
        {
          t: "**Trang đồng ý hiện rõ client** — user thấy `client_name` và hostname của redirect URI trước khi bấm cho phép.",
          why: "Authorization server bắt buộc hiện rõ hostname của redirect URI. CIMD tự nó không chặn được việc giả mạo qua `localhost`. Bất kỳ app nào trên máy user cũng có thể nghe ở `localhost`, nên app độc có thể mượn `client_id` của app thật. Vì vậy server nên cảnh báo thêm khi client chỉ có redirect URI `localhost`, và có thể đòi thêm cơ chế attestation (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations).",
        },
        {
          t: "**Phòng SSRF khi tải** — authorization server nên coi URL metadata là input không tin cậy và chặn request vào mạng nội bộ.",
          why: "SSRF (Server-Side Request Forgery) là kiểu tấn công ép server gửi request tới nơi kẻ tấn công chọn, ví dụ một dịch vụ nội bộ không mở ra ngoài. Với CIMD, bên ngoài tự chọn URL đặt trong `client_id` rồi khiến server tải nó; spec yêu cầu server cân nhắc rủi ro này (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations).",
        },
      ],
    },
    {
      title: "Credential gắn với `issuer`",
      intro: "Agent thường nói chuyện với nhiều authorization server cùng lúc. Hai quy tắc sau không để credential, authorization code hay token của server này lọt sang server khác.",
      points: [
        {
          t: "**Credential gắn với một `issuer`** — credential đăng ký sẵn hoặc lấy qua DCR chỉ dùng với server đã cấp; đổi server thì phải đăng ký lại.",
          why: "`issuer` là định danh của authorization server, có trong metadata của nó. Client phát hiện server đổi khi Protected Resource Metadata của MCP server trỏ sang authorization server khác; khi đó client không được dùng lại credential cũ. Với credential đăng ký sẵn, client nên báo lỗi rõ thay vì lặng lẽ dùng credential không khớp (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration). `client_id` dạng CIMD không bị ràng buộc này. Cách MCP server công bố metadata xem bài MCP Server: tool cho agent.",
        },
        {
          t: "**Kiểm `iss` trước khi đổi code** — client ghi lại `issuer` mong đợi, rồi so với `iss` trong authorization response bằng so sánh chuỗi đơn giản.",
          why: "RFC 9207 thêm tham số `iss` để chống mix-up attack: một authorization server do kẻ xấu kiểm soát lừa client gửi cho nó code hay token của một server thật (https://datatracker.ietf.org/doc/html/rfc9207). Client lưu `issuer` cùng chỗ với PKCE code verifier; nếu `iss` lệch, client từ chối response và không hiện `error` kèm theo. Server đã báo `authorization_response_iss_parameter_supported: true` mà thiếu `iss` thì client cũng từ chối (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). PKCE xem bài Authentication & Authorization.",
        },
      ],
    },
    {
      title: "SSO doanh nghiệp qua ID-JAG",
      intro: "Năm bước của Enterprise-Managed Authorization, một extension chính thức của MCP. User đăng nhập một lần, còn IdP quyết định agent được dùng MCP server nào.",
      flow: true,
      points: [
        {
          t: "**Đăng nhập SSO** — user đăng nhập client qua OpenID Connect hoặc SAML, client nhận ID token hoặc SAML assertion.",
          why: "Extension áp dụng khi cả client lẫn MCP server cùng bật SSO qua một IdP doanh nghiệp. Với SAML, client đổi assertion lấy refresh token rồi dùng refresh token đó ở bước 2 (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx).",
        },
        {
          t: "**Đổi ID token lấy ID-JAG** — client gửi ID token tới IdP theo RFC 8693, xin ID-JAG cho authorization server của MCP.",
          why: "Request dùng `requested_token_type` là `urn:ietf:params:oauth:token-type:id-jag`; `audience` bắt buộc là `issuer` của authorization server bên MCP, có thể kèm `resource` là định danh MCP server và `scope`. IdP xét policy do admin đặt trước khi cấp, từ chối thì trả `access_denied` (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx, https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/). Cơ chế token exchange chung, claim `act` và delegation xem bài Service-to-Service Authentication.",
        },
        {
          t: "**Trình ID-JAG làm grant** — client gửi ID-JAG tới authorization server của MCP, dùng grant `jwt-bearer` theo RFC 7523.",
          why: "ID-JAG nằm trong tham số `assertion`, với `grant_type` là `urn:ietf:params:oauth:grant-type:jwt-bearer`. Ở bước này client vẫn xác thực bằng credential đã đăng ký, hoặc dùng URL CIMD làm `client_id` và có thể kèm `private_key_jwt` (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx). Client biết server hỗ trợ profile này qua trường `authorization_grant_profiles_supported` trong metadata của server.",
        },
        {
          t: "**Kiểm ID-JAG, cấp token** — authorization server kiểm chữ ký IdP, `aud` và `client_id`, rồi cấp access token chỉ dùng được ở MCP server đó.",
          why: "ID-JAG có header `typ` là `oauth-id-jag+jwt`. Server chỉ nhận `iss` của IdP mình tin, lấy khoá qua `jwks_uri` của IdP, yêu cầu `aud` chứa `issuer` của chính nó và `client_id` khớp client vừa xác thực (https://datatracker.ietf.org/doc/draft-ietf-oauth-identity-assertion-authz-grant/). Draft không ấn định thời hạn của ID-JAG; ví dụ dùng 300 giây, và server có thể từ chối ID-JAG có `exp` dài quá policy. Server không nên cấp refresh token: hết hạn thì client xin ID-JAG mới từ IdP mà không cần user.",
        },
        {
          t: "**Gọi MCP server** — client gửi access token trong header `Authorization: Bearer` như mọi request MCP khác.",
          why: "Access token bắt buộc gắn audience với MCP server ghi trong claim `resource` của ID-JAG (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx). Từ đây MCP server kiểm token như mọi trường hợp khác, xem bài MCP Server: tool cho agent. Vì IdP xét policy ở mỗi lần cấp ID-JAG (bước 2), admin thấy và kiểm soát được nhân viên dùng MCP server nào.",
        },
      ],
    },
    {
      title: "Agent chạy nền không có user",
      intro: "Job theo lịch hay agent xử lý queue không có ai để bấm đồng ý. Extension OAuth Client Credentials của MCP dành cho trường hợp machine-to-machine (M2M) này.",
      points: [
        {
          t: "**Grant client credentials** — agent tự xin token bằng `grant_type=client_credentials`, kèm `resource` và `scope`, không qua bước user đồng ý.",
          why: "Token cấp theo grant này đại diện cho chính client, không cho user nào. Extension dành cho transport HTTP, và bên triển khai vẫn phải tuân thủ spec authorization gốc của MCP (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/oauth-client-credentials/2026-07-28/oauth-client-credentials.mdx).",
        },
        {
          t: "**Đăng ký trước, không dùng DCR** — admin cấp credential cho agent qua kênh quản trị; extension ghi rõ flow này không dùng DCR.",
          why: "Không có user nào nhìn trang đồng ý, nên quyền của agent phải do admin quyết định từ trước, khi tạo client. Credential thường được cấp ngoài luồng chính, qua kênh quản trị, không tự đăng ký như client có user (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/oauth-client-credentials/2026-07-28/oauth-client-credentials.mdx).",
        },
        {
          t: "**Ưu tiên `private_key_jwt`** — agent ký JWT assertion bằng khoá riêng thay vì gửi client secret; server chỉ giữ public key.",
          why: "Extension khuyên (RECOMMENDED) dùng JWT assertion theo RFC 7523; request gửi `client_assertion_type` và `client_assertion`, còn danh tính client nằm trong claim `sub` của JWT. (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/oauth-client-credentials/2026-07-28/oauth-client-credentials.mdx). Secret bị lộ thì ai cũng dùng lại được, còn khoá riêng không bao giờ rời khỏi agent.",
        },
        {
          t: "**Thiếu scope: dừng hoặc xin lại** — gặp 403 `insufficient_scope`, client dạng này có thể xin token với scope rộng hơn hoặc bỏ request ngay.",
          why: "Spec MCP cho phép client hành động nhân danh chính nó (client credentials) chọn giữa step-up và dừng, còn client nhân danh user thì nên thử step-up. Dù chọn cách nào, client chỉ nên thử lại vài lần rồi coi là lỗi quyền vĩnh viễn (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). Cách chọn mức tự chủ và kiểm soát truy cập theo rủi ro xem bài Quản trị agent trong tổ chức.",
        },
      ],
    },
    {
      title: "Chọn cơ chế theo tình huống",
      table: {
        head: ["Tình huống", "Cơ chế", "Ai quyết định cho phép", "Cần nhớ"],
        rows: [
          {
            cells: ["User tự nối agent tới một MCP server lạ.", "CIMD kèm luồng authorization code có PKCE.", "User bấm đồng ý trên trang của authorization server.", "Không cần đăng ký trước với từng server."],
            why: "Đây là flow mặc định của spec MCP; mỗi server mới vẫn cần một lần user đồng ý (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). Token lấy được rồi thì lưu, refresh và thu hồi ra sao xem bài OAuth client: tích hợp API bên thứ ba.",
          },
          {
            cells: ["Nhân viên dùng MCP server mà công ty đã duyệt.", "Enterprise-Managed Authorization với ID-JAG.", "Admin, qua policy đặt ở IdP.", "User không phải bấm đồng ý với từng server."],
            why: "Client lấy được access token mà không cần user tương tác, kể cả khi token hết hạn (https://raw.githubusercontent.com/modelcontextprotocol/ext-auth/main/specification/stable/enterprise-managed-authorization/2026-07-28/enterprise-managed-authorization.mdx).",
          },
          {
            cells: ["Agent chạy nền, không có user.", "Client credentials, ký bằng `private_key_jwt`.", "Admin, khi đăng ký client từ trước.", "Token mang danh tính của agent, không của người."],
          },
          {
            cells: ["Agent chạy MCP server local qua stdio.", "Không dùng OAuth của MCP.", "Người cấu hình agent trên máy.", "Credential lấy từ môi trường chạy, ví dụ biến môi trường."],
            why: "Spec authorization chỉ dành cho transport HTTP; bản cài qua stdio không nên theo spec này mà lấy credential từ môi trường (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Viết client MCP mới thì hỗ trợ CIMD trước, chỉ giữ DCR để tương thích với authorization server cũ.",
      why: "DCR đã deprecated và có thể bị bỏ sau mười hai tháng; credential DCR còn phải đăng ký lại mỗi khi đổi authorization server, còn URL CIMD dùng được ở mọi nơi (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/client-registration).",
    },
    {
      t: "Hỏi \"agent dùng danh tính của ai\" thì tách hai câu: client là ai, và token đại diện cho user nào.",
      why: "CIMD và client credentials trả lời câu thứ nhất; ID-JAG mang cả hai, với `client_id` cho client và `sub` cho user. Khi token còn đi tiếp qua nhiều service, cách ghi chuỗi uỷ quyền xem bài Service-to-Service Authentication.",
    },
  ],
  cards: [
    ["Vì sao `client_id` dạng CIMD không phải đăng ký lại khi đổi authorization server?", "Vì nó là URL do client tự host; authorization server nào cũng tải metadata từ URL đó khi cần."],
    ["ID-JAG được gửi tới đâu, và đổi lấy gì?", "Tới authorization server của MCP, không tới MCP server. Server kiểm ID-JAG rồi cấp access token gắn với một MCP server."],
    ["Agent chạy nền nên xác thực với token endpoint thế nào?", "Dùng client credentials với credential admin đăng ký trước, ký JWT bằng `private_key_jwt` thay vì gửi client secret."],
  ],
});
