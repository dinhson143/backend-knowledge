BK.topic({
  id: "ai-platform-admin",
  track: "ai",
  section: "ai-claude-api",
  title: "Workspace, API key & Admin API",
  goal: "Tách workspace, cấp token cho workload không cần key tĩnh và đo chi phí",
  needs: ["ai-messages-api"],
  tldr: {
    t: "Mọi request Claude API chạy trong đúng một **workspace**, nơi giữ tài nguyên, giới hạn và usage. Workload nên dùng **Workload Identity Federation** thay key tĩnh; **Admin API** quản lý member, workspace và key.",
    why: "Workspace là đơn vị con của organization, dùng để tách môi trường, team hoặc dự án mà vẫn chung billing (https://platform.claude.com/docs/en/manage-claude/workspaces). Workload Identity Federation (WIF) đổi token danh tính có sẵn của workload lấy token Anthropic ngắn hạn, nên không còn secret dài hạn để lộ (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation). Usage & Cost Analytics API cho biết token và chi phí theo workspace, key và danh tính (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api).",
  },
  story: {
    problem: "Một API key chung cho mọi môi trường làm lẫn dữ liệu, không biết ai tốn bao nhiêu, và key lộ thì dùng được mãi.",
    idea: "Chia workspace theo ranh giới cần cô lập, cho workload đổi danh tính lấy token ngắn hạn, rồi đọc usage theo workspace.",
    tradeoff: "Phải đăng ký trước IdP, luật khớp token và danh tính cho workload, và mỗi request phải rơi đúng workspace.",
  },
  diagrams: [
    {
      src: "content/svg/ai-platform-admin.svg",
      caption: "Bảy bước như mục Một workload gọi API bằng Workload Identity Federation: IdP cấp JWT, SDK đổi JWT, Anthropic kiểm rule, trả token theo workspace, gọi Messages API, tính usage vào workspace, refresh trước hạn.",
      source: "https://platform.claude.com/docs/en/manage-claude/workload-identity-federation",
    },
  ],
  sections: [
    {
      title: "Một workload gọi API bằng Workload Identity Federation",
      intro: "IdP (identity provider) là hệ thống cấp danh tính cho workload, như GitHub Actions hay Kubernetes. Bảy bước dưới đây là bảy số trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**IdP cấp JWT cho workload** — nền tảng chạy workload cấp sẵn một JWT có chữ ký theo chuẩn OIDC.",
          why: "JWT là token dạng JSON có chữ ký; OIDC (OpenID Connect) là chuẩn định nghĩa cách IdP phát loại token này. Claim `iss` cho biết IdP nào ký, `sub` và các claim khác cho biết workload nào. Workload lấy JWT từ projected service-account token của Kubernetes, metadata server của Google Cloud, IMDS (Instance Metadata Service) của Azure hoặc OIDC endpoint của GitHub Actions (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation).",
        },
        {
          t: "**Đổi JWT lấy token** — SDK gửi JWT tới `POST /v1/oauth/token` kèm id của rule, organization, service account và workspace.",
          why: "Request dùng grant `jwt-bearer` của RFC 7523 (https://www.rfc-editor.org/rfc/rfc7523). Client phải nêu rule nào được dùng; Anthropic không tự dò rule khớp. Rule bật cho nhiều workspace hoặc mọi workspace thì `workspace_id` là bắt buộc, thiếu thì exchange thất bại (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts).",
        },
        {
          t: "**Kiểm chữ ký và rule** — Anthropic xác minh chữ ký bằng JWKS của issuer, rồi kiểm JWT có khớp điều kiện của rule không.",
          why: "JWKS là tập public key mà IdP công bố để người khác kiểm chữ ký. Rule so `subject_prefix`, `audience`, giá trị claim cụ thể hoặc một biểu thức CEL (Common Expression Language, ngôn ngữ viết điều kiện), và mọi điều kiện đã đặt đều phải qua. Exchange cũng thất bại nếu service account chưa là member của workspace được chọn (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts).",
        },
        {
          t: "**Nhận token ngắn hạn** — Anthropic trả token `sk-ant-oat01-...` thay mặt service account, chỉ dùng được trong một workspace.",
          why: "Thời hạn token là giá trị nhỏ hơn giữa `token_lifetime_seconds` của rule (60 tới 86.400 giây, mặc định 3.600) và hai lần thời gian còn lại của JWT, nhưng không dưới 60 giây. Giới hạn thứ hai giữ token Anthropic không sống lâu hơn danh tính gốc quá nhiều. Scope mặc định `workspace:developer` cho quyền như một workspace API key (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation).",
        },
        {
          t: "**Gọi Messages API** — SDK gửi token trong header `Authorization: Bearer`; code ứng dụng tạo client mà không truyền API key.",
          why: "Docs khuyên tạo client không tham số và tiêm `ANTHROPIC_FEDERATION_RULE_ID`, `ANTHROPIC_ORGANIZATION_ID`, `ANTHROPIC_SERVICE_ACCOUNT_ID`, `ANTHROPIC_WORKSPACE_ID`, `ANTHROPIC_IDENTITY_TOKEN_FILE` theo từng môi trường. Nhờ vậy cùng một container image chạy được ở mọi môi trường (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation).",
        },
        {
          t: "**Tính vào workspace** — request chịu rate limit và spend limit của workspace, và usage ghi tên service account.",
          why: "Token federation chịu rate limit và được gán usage theo workspace, giống hệt API key (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts). Trong Usage & Cost Analytics API, request dùng token WIF có `api_key_id: null` và `actor` là service account (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api#actors). Response mang header `anthropic-workspace-id` để đối chiếu.",
        },
        {
          t: "**Refresh trước khi hết hạn** — SDK tự đổi một JWT mới lấy token mới trước hạn, nên code không phải bắt lỗi hết hạn.",
          why: "SDK thử refresh khi token còn 120 giây và vẫn dùng token cũ nếu endpoint không tới được; khi còn 30 giây thì refresh là bắt buộc và lỗi sẽ được báo ra. JWT có claim `jti` mặc định chỉ đổi được một lần, nên file token phải được IdP xoay trước mỗi lần refresh. Dùng lại JWT cũ, thường do vòng retry, bị từ chối với lý do `jti_reused` (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation).",
        },
      ],
    },
    {
      title: "Ba tài nguyên admin tạo trước",
      intro: "Admin tạo cả ba bằng wizard Connect workload trong Claude Console, hoặc qua Admin API với OAuth token scope `org:admin`.",
      table: {
        head: ["Tài nguyên", "Là gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Service account `svac_...`", "Danh tính không phải người: không email, không mật khẩu, không đăng nhập Console.", "Tự là member của default workspace; workspace khác phải thêm tay."],
            why: "Service account key và token WIF đều hành động thay mặt service account. Một workspace API key là credential, còn service account là danh tính có credential, nên audit biết workload nào đã làm gì (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#service-accounts).",
          },
          {
            cells: ["Federation issuer `fdis_...`", "Đăng ký một IdP OIDC với organization, gồm issuer URL và nguồn JWKS.", "Thường mỗi môi trường một issuer."],
            why: "Nguồn JWKS là `discovery` (đọc `/.well-known/openid-configuration`), `explicit_url`, hoặc `inline` cho cluster không ra được Internet. URL mà Anthropic tải phải là `https`, cổng 443, hostname public; không nhận IP literal (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation).",
          },
          {
            cells: ["Federation rule `fdrl_...`", "Nối issuer với service account, kèm điều kiện khớp, scope và thời hạn token.", "Một issuer có thể có nhiều rule."],
            why: "Thường tách rule theo team, namespace hoặc mức quyền. Wizard điền sẵn `workspace:developer` và thời hạn 600 giây; request API bỏ trống thời hạn thì mặc định 3.600 giây (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#set-up-federation).",
          },
        ],
      },
    },
    {
      title: "Chọn credential",
      intro: "Developer key gọi Claude, còn Admin API key quản trị organization. Loại Developer key do trường Linked account quyết định lúc tạo.",
      table: {
        head: ["Credential", "Đại diện cho", "Hết hiệu lực khi", "Chọn khi"],
        rows: [
          {
            cells: ["Personal key", "Bạn, với role của bạn.", "Bạn rời organization hoặc mất quyền vào workspace.", "Tool chỉ mình bạn chạy."],
            why: "Key gắn với danh tính nên không sống lâu hơn người sở hữu. Personal key bị archive khi người đó bị xoá khỏi organization, và mời lại cũng không khôi phục key cũ (https://platform.claude.com/docs/en/manage-claude/workspaces#faq).",
          },
          {
            cells: ["Service account key", "Một service account.", "Service account bị archive.", "Workload dùng chung nhưng không có IdP."],
            why: "Key vẫn chạy khi người tạo nó rời đi, vì nó thuộc service account chứ không thuộc người. Chỉ organization admin tạo được loại key này (https://platform.claude.com/docs/en/manage-claude/api-keys#who-can-create-which-key).",
          },
          {
            cells: ["Workspace key (legacy)", "Không ai cả.", "Workspace của nó bị archive.", "Không dùng cho tích hợp mới."],
            why: "Key không có chủ nên vẫn chạy sau khi người dựng nó đã rời đi, và báo cáo usage chỉ ghi được chính key làm `actor`. Docs khuyên thay bằng WIF, đăng nhập CLI hoặc personal và service account key (https://platform.claude.com/docs/en/manage-claude/api-keys#replacing-workspace-api-keys).",
          },
          {
            cells: ["Token WIF", "Một service account, qua một rule.", "Sau vài phút, tối đa một ngày.", "Workload có IdP: CI, Kubernetes, cloud."],
            why: "Không có secret tĩnh để tạo, cất trong CI, xoay hay lộ. Docs nhắc WIF chỉ mạnh bằng IdP ký JWT, nên vẫn cần các kiểm soát phía IdP như audit log (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation). Chuẩn danh tính chung cho agent, không gắn với Claude, xem bài Danh tính agent: CIMD, ID-JAG, M2M.",
          },
          {
            cells: ["Admin API key `sk-ant-admin...`", "Organization, cho việc quản trị.", "Tới hạn đã đặt, hoặc bị xoá.", "Script quản lý member, workspace, key."],
            why: "Chỉ member có role admin tạo được Admin API key; organization dùng gói Team của claude.ai không có Admin API (https://platform.claude.com/docs/en/manage-claude/admin-api#authentication).",
          },
        ],
      },
    },
    {
      title: "Scope, header và hạn của Developer key",
      points: [
        {
          t: "**Key scope một workspace** chỉ chạy trong workspace đó, nên request có thể bỏ header `anthropic-workspace-id`.",
          why: "Nếu vẫn gửi header thì nó phải trùng workspace của key. Key loại này cũng ngừng chạy khi chủ key mất quyền vào workspace hoặc workspace bị archive (https://platform.claude.com/docs/en/manage-claude/api-keys#select-a-workspace).",
        },
        {
          t: "**Key scope organization** bắt mọi request Claude API gửi `anthropic-workspace-id`; thiếu header thì API trả 400.",
          why: "Id sai định dạng cũng trả 400. Workspace ngoài tầm của key trả 404 `not_found_error`, tên workspace trong message là UUID chứ không phải `wrkspc_`. Role không cho phép, như Workspace User gửi Messages, trả 403 `permission_error`. Admin API từ chối header này (https://platform.claude.com/docs/en/manage-claude/api-keys#select-a-workspace).",
        },
        {
          t: "**Hạn của key** được chọn lúc tạo và không đổi được: 3 giờ, 1 ngày, 7 ngày, 30 ngày, một ngày tuỳ chọn, hoặc Never.",
          why: "Organization đặt hạn tối đa thì Console bỏ lựa chọn Never. Key sống từ 3 ngày trở lên được email nhắc trước khi hết hạn. Key hết hạn trả 401 `authentication_error`, chỉ xoá được chứ không bật lại được (https://platform.claude.com/docs/en/manage-claude/api-keys#key-expiration).",
        },
        {
          t: "**Disable** tắt key tạm thời và bật lại được, còn **Delete** xoá vĩnh viễn. Key nghi bị lộ thì tắt hoặc xoá ngay.",
          why: "Admin API báo key bị tắt là `inactive`, key đã xoá vẫn hiện trong danh sách với `archived`. IP allowlisting, đang ở beta, giới hạn nơi một key bị lộ còn dùng được (https://platform.claude.com/docs/en/manage-claude/api-keys).",
        },
      ],
    },
    {
      title: "Workspace: ranh giới của request",
      points: [
        {
          t: "**Mọi request chạy trong đúng một workspace**, trừ request cấp organization như Admin API.",
          why: "Files, Message Batches và Skills thuộc riêng workspace; prompt cache cũng tách theo workspace trên Claude API (https://platform.claude.com/docs/en/manage-claude/workspaces#api-keys-and-resource-scoping). Phạm vi cache xem bài Prompt caching, batch & chi phí.",
        },
        {
          t: "**Default workspace** có id `wrkspc_` như mọi workspace nhưng không đổi tên, archive hay xoá được.",
          why: "Nó không có danh sách member riêng: quyền vào đi theo role organization. List Workspaces chỉ trả nó khi truyền `include_default=true`. Mỗi organization có tối đa 1.000 workspace theo mặc định, không tính default và workspace đã archive (https://platform.claude.com/docs/en/manage-claude/workspaces#how-workspaces-work).",
        },
        {
          t: "**Giới hạn workspace chỉ hạ được**: spend limit theo tháng và rate limit theo phút không vượt giới hạn organization.",
          why: "Chưa đặt thì workspace theo giới hạn organization, và giới hạn organization vẫn áp dù tổng các workspace lớn hơn. Rate limit đặt theo model, tính request, input token và output token mỗi phút. Spend limit của default workspace có thể bỏ sót usage từ Console, Managed Agents hoặc Claude Code đăng nhập bằng tài khoản Console (https://platform.claude.com/docs/en/manage-claude/workspaces#setting-workspace-limits).",
        },
        {
          t: "**Archive workspace không hoàn tác được**: trong vài giây, mọi Developer key tạo cho workspace đó bị archive theo.",
          why: "Key scope organization cũng không còn hoạt động trong workspace đó, còn dữ liệu lịch sử được giữ cho báo cáo. Archive workspace Claude Code, workspace Anthropic tự tạo khi member đầu tiên đăng nhập Claude Code, sẽ chặn đăng nhập Claude Code qua billing Console cho cả organization (https://platform.claude.com/docs/en/manage-claude/workspaces).",
        },
        {
          t: "**Header `anthropic-workspace-id` trong response** cho biết request đã được tính vào workspace nào.",
          why: "Header có mặt cả khi đó là default workspace, và vắng khi credential không thuộc workspace nào (Admin API) hoặc request lỗi trước khi xác thực xong, như 401. Đem giá trị này so với `workspace_id` trong báo cáo usage hoặc trường `scope` của key (https://platform.claude.com/docs/en/manage-claude/workspaces#identify-the-workspace-behind-an-api-response).",
        },
        {
          t: "**Cách chia hay gặp** là mỗi môi trường, mỗi team hoặc mỗi dự án một workspace.",
          why: "Docs gợi ý dev, staging và production tách workspace với rate limit khác nhau. Trên Claude Platform on AWS và Claude Models on Google Cloud, IAM của cloud quyết định ai gọi được workspace nào thay cho role. Trên Google Cloud, role IAM phủ mọi workspace trong project, nên tài nguyên cần chặn người phải nằm ở project khác (https://platform.claude.com/docs/en/manage-claude/workspaces#access-on-cloud-platforms).",
        },
      ],
    },
    {
      title: "Role trong workspace",
      intro: "Organization có năm role: user, claude_code_user, developer, billing và admin. Org user và developer phải được thêm vào từng workspace.",
      table: {
        head: ["Role", "Làm được", "Có bằng cách"],
        rows: [
          {
            cells: ["Workspace User", "Chỉ dùng playground.", "Admin gán cho org user hoặc developer."],
            why: "Workspace User và Workspace Billing gửi Messages request thì nhận 403 `permission_error` (https://platform.claude.com/docs/en/manage-claude/api-keys#select-a-workspace). Năm role cấp organization và quyền của chúng nằm trong bảng của trang Admin API (https://platform.claude.com/docs/en/manage-claude/admin-api#organization-roles-and-permissions).",
          },
          {
            cells: ["Workspace Limited Developer", "Tạo key và gọi API; Console ẩn bớt session và file.", "Admin gán cho org user hoặc developer."],
            why: "Hạn chế này chỉ có trong giao diện Console để tránh vô tình thấy nội dung session, không phải kiểm soát bảo mật: qua API key, role này có quyền như Workspace Developer. Trong Admin API nó tên là `workspace_restricted_developer` (https://platform.claude.com/docs/en/manage-claude/workspaces#workspace-roles-and-permissions).",
          },
          ["Workspace Developer", "Tạo, quản lý key và gọi API.", "Admin gán cho org user hoặc developer."],
          {
            cells: ["Workspace Admin", "Quản lý cài đặt và member của workspace.", "Org admin tự có ở mọi workspace."],
            why: "Thêm service account vào workspace còn cần role developer hoặc admin ở cấp organization. Org admin và billing không bị gỡ khỏi workspace được khi còn giữ role đó (https://platform.claude.com/docs/en/manage-claude/workspaces).",
          },
          ["Workspace Billing", "Xem thông tin billing của workspace.", "Kế thừa từ role billing của organization, không gán tay."],
        ],
      },
    },
    {
      title: "Admin API làm được gì",
      intro: "Admin API nhận Admin API key, OAuth token scope `org:admin`, hoặc personal và service account key scope organization.",
      table: {
        head: ["Tài nguyên", "Endpoint", "Thao tác"],
        rows: [
          ["Member organization", "`/v1/organizations/users`", "Liệt kê, đổi role và xoá member."],
          ["Lời mời", "`/v1/organizations/invites`", "Mời người, liệt kê và xoá lời mời."],
          ["Workspace", "`/v1/organizations/workspaces`", "Tạo, sửa, liệt kê và archive workspace."],
          ["Member của workspace", "`/v1/organizations/workspaces/{id}/members`", "Thêm, đổi role và gỡ member."],
          {
            cells: ["Developer key", "`/v1/organizations/api_keys`", "Liệt kê, đổi tên và tắt key; không tạo key."],
            why: "Endpoint chỉ trả một gợi ý che bớt của secret, không bao giờ trả secret; muốn có key phải tạo trong Console. Mỗi key có `expires_at`, `principal` (người, service account, hoặc `null` với workspace key) và `scope` (https://platform.claude.com/docs/en/manage-claude/admin-api).",
          },
          {
            cells: ["Service account, issuer, rule", "Nhóm endpoint WIF của Admin API.", "Chỉ nhận OAuth token `org:admin`."],
            why: "Admin API key phủ hầu hết endpoint trừ nhóm này. Job CI cần token `org:admin` thì lấy bằng WIF thay vì đăng nhập tay (https://platform.claude.com/docs/en/manage-claude/admin-api#authentication).",
          },
          ["Thông tin organization", "`/v1/organizations/me`", "Trả organization mà credential thuộc về."],
        ],
      },
    },
    {
      title: "Đo usage và chi phí theo workspace",
      points: [
        {
          t: "**Usage & Cost Analytics API** có `GET /v1/organizations/analytics/usage` cho số token và số request, `/cost` cho chi phí.",
          why: "API đang beta, mỗi request gửi `anthropic-beta: analytics-usage-cost-2026-08-24`; SDK và CLI `ant` tự gửi. Bản legacy là `usage_report/messages` và `cost_report` (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api).",
        },
        {
          t: "**`group_by[]` nhận tối đa năm chiều**, như `workspace_id`, `api_key_id`, `model`, `service_tier`, `actor`; mỗi dòng là một tổ hợp.",
          why: "Chiều không được group thì là `null`. `time_bucket_width` là `1m`, `1h` hoặc `1d` theo UTC; bỏ trống thì mỗi tổ hợp là tổng cả khoảng. Filter cùng tên nối bằng OR, filter khác tên nối bằng AND, mỗi filter tối đa 100 giá trị (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api#how-results-are-shaped).",
        },
        {
          t: "**`actor` cho biết ai gọi**: user, service account, danh tính cloud, hoặc chính key nếu là workspace key.",
          why: "Personal và service account key ghi người hoặc service account làm `actor`, còn id key nằm ở `api_key_id`. Token WIF và request từ Console có `api_key_id: null`. Filter `api_key_ids[]` khớp mọi request key đó xác thực, còn `actor_ids[]` chỉ khớp request gán cho chính key (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api#actors).",
        },
        {
          t: "**Dữ liệu đến trễ**: thường trong 4 giờ, có khi tới 24 giờ; đọc `data_refreshed_at` trước khi tin số gần đây.",
          why: "Usage sau mốc đó thiếu hoặc chưa đủ, và giá trị cũ vẫn có thể đổi; không có ngày nào chốt số của một tháng. Khoảng truy vấn bắt đầu từ 1/1/2026, trong 365 ngày gần nhất, tối đa 31 ngày mỗi request, và 24 giờ với bucket `1m` (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api#date-ranges-and-time-buckets).",
        },
        {
          t: "**Cost endpoint** trả `amount` sau chiết khấu và `list_amount` theo giá niêm yết, đơn vị cent USD dạng chuỗi.",
          why: "`group_by[]=cost_type` và `token_type` chỉ có ở cost endpoint và không tính vào trần năm chiều. Default workspace có `workspace_id` thật, khác bản legacy trả `null` (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api). Cách quy chi phí ra giá trị của một agent xem bài Đo chi phí và giá trị của agent.",
        },
      ],
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**`ANTHROPIC_API_KEY` còn sót lại** thắng federation trong thứ tự credential của SDK, nên workload vẫn chạy bằng key cũ.",
          why: "SDK xét lần lượt: tham số constructor, `ANTHROPIC_API_KEY` hoặc `ANTHROPIC_AUTH_TOKEN`, `ANTHROPIC_PROFILE`, biến federation, rồi profile đang active. Chuyển sang WIF theo thứ tự: cấu hình song song, gỡ biến key ở CI, container và shell, kiểm bằng `ant auth status`, rồi mới xoá key (https://platform.claude.com/docs/en/manage-claude/workload-identity-federation#migrate-from-api-keys). Thứ tự riêng của Claude Code xem bài Cài, đăng nhập & nơi chạy Claude Code.",
        },
        {
          t: "**Personal key trong CI** ngừng chạy khi người tạo rời organization; workload dùng chung cần service account.",
          why: "Personal key thay mặt người và theo quyền của người đó. Service account key hoặc token WIF thay mặt service account nên không phụ thuộc ai còn ở lại (https://platform.claude.com/docs/en/manage-claude/api-keys#key-types).",
        },
        {
          t: "**Key scope organization dùng cho nhiều tenant** chỉ an toàn khi ứng dụng luôn gửi đúng workspace id của từng tenant.",
          why: "Key scope organization chọn workspace theo header, nên code gắn nhầm header sẽ đọc phải dữ liệu của tenant khác. Cấp cho mỗi tenant một key scope riêng workspace của nó thì loại được lỗi này (https://platform.claude.com/docs/en/manage-claude/api-keys#select-a-workspace). Trên Claude Models on Google Cloud, cô lập cũng dựa vào việc ứng dụng gửi đúng workspace id (https://platform.claude.com/docs/en/manage-claude/workspaces#access-on-cloud-platforms). Cô lập file cho từng tenant xem bài File, PDF, ảnh & citations.",
        },
      ],
    },
  ],
  tips: [
    "Workload có IdP thì dùng WIF; không có IdP thì dùng service account key có hạn, đừng tạo workspace key mới.",
    {
      t: "Service thu thập usage nên có credential riêng: Admin API key có hạn, hoặc rule WIF scope `org:admin`.",
      why: "Docs khuyên tách key cho service này và xoay định kỳ; với rule WIF thì không còn key dài hạn để lộ (https://platform.claude.com/docs/en/manage-claude/usage-cost-analytics-api).",
    },
  ],
  cards: [
    ["Key scope organization gửi Messages request mà thiếu `anthropic-workspace-id` thì sao?", "API trả 400 `invalid_request_error`, vì mỗi request phải chạy trong đúng một workspace mà key này không tự chọn được."],
    ["Đã cấu hình WIF nhưng workload vẫn chạy bằng API key cũ, vì sao?", "`ANTHROPIC_API_KEY` đứng trên các bậc federation trong thứ tự credential. Gỡ biến này ở mọi nơi rồi kiểm bằng `ant auth status`."],
    ["Admin API có tạo được Developer key cho workload không?", "Không. Admin API chỉ liệt kê, đổi tên và tắt key, không trả secret; key được tạo trong Console, còn workload có IdP thì dùng WIF."],
  ],
});
