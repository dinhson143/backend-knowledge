BK.topic({
  id: "ai-cc-enterprise",
  track: "ai",
  section: "ai-claude-code",
  title: "Triển khai Claude Code cho tổ chức",
  goal: "Chọn provider, đưa managed settings tới mọi máy và theo dõi mức dùng của tổ chức",
  needs: ["ai-cc-settings", "ai-cc-sandbox-security"],
  tldr: {
    t: "Triển khai cho tổ chức gồm bốn quyết định: chọn **provider**, chọn kênh đưa **managed settings** tới máy, chọn key cần ép, và bật OpenTelemetry để đo mức dùng.",
    why: "Managed settings đè mọi file của developer, nên đây là chỗ tổ chức ép được chính sách lên Claude Code (https://code.claude.com/docs/en/admin-setup). Provider quyết định cách xác thực, cách tính tiền và tính năng nào dùng được. Dữ liệu OpenTelemetry chỉ đi tới collector bạn cấu hình, không đi về Anthropic (https://code.claude.com/docs/en/monitoring-usage#security-and-privacy).",
  },
  story: {
    problem: "Mỗi developer tự cài và tự đặt quyền; tổ chức không biết ai dùng gì, cũng không chặn được việc nguy hiểm.",
    idea: "Một policy JSON đưa tới mọi máy và đè cấu hình cá nhân; telemetry đổ về collector của tổ chức.",
    tradeoff: "Policy là kiểm soát phía client nên cần MDM để khoá file; provider đám mây thiếu vài tính năng.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-enterprise.svg",
      caption: "Bảy bước đánh số khớp với mục \"Từ policy của admin tới phiên đang chạy\": viết policy và chọn kênh, đọc lúc khởi động, chọn một nguồn, đè tầng của developer, làm mới, kiểm chứng, request đi theo policy.",
      source: "https://code.claude.com/docs/en/managed-settings",
    },
  ],
  sections: [
    {
      title: "Từ policy của admin tới phiên đang chạy",
      intro: "Bảy bước khớp với số trên sơ đồ. Thứ tự tầng của từng developer nằm ở topic \"Settings: các tầng & ưu tiên\".",
      flow: true,
      points: [
        {
          t: "**Viết policy, chọn kênh** — admin viết JSON cùng dạng `settings.json` rồi đưa qua server-managed, MDM hoặc file trên máy.",
          why: "Mọi kênh mang cùng bộ key như `settings.json`, nên trang settings reference áp cho tất cả (https://code.claude.com/docs/en/managed-settings#choose-a-delivery-mechanism). Vài key chỉ có tác dụng khi nằm trong managed, như `allowManagedPermissionRulesOnly` hay `strictKnownMarketplaces`; đặt ở file user thì bị bỏ qua (https://code.claude.com/docs/en/managed-settings#keys-only-a-managed-source-can-set).",
        },
        {
          t: "**Đọc lúc khởi động** — Claude Code đọc file và MDM trên máy, đồng thời tải policy server-managed nếu credential đủ điều kiện.",
          why: "Lần đầu chưa có cache, Claude Code chờ tối đa năm giây cho lần tải; các lần sau nó áp ngay bản cache rồi tải bản mới ở nền (https://code.claude.com/docs/en/server-managed-settings#fetch-and-caching-behavior). Bản cache được coi là hết hạn sau 24 giờ kể từ lần tải thành công. Đặt `forceRemoteSettingsRefresh: true` trong file hoặc MDM thì Claude Code thoát khi không tải được, thay vì chạy thiếu policy.",
        },
        {
          t: "**Chọn một nguồn** — mặc định Claude Code chỉ dùng nguồn xếp cao nhất có key policy và bỏ qua các nguồn còn lại.",
          why: "Thứ tự là server-managed, rồi MDM (plist hoặc HKLM), rồi file hệ thống, cuối cùng HKCU (https://code.claude.com/docs/en/managed-settings#how-claude-code-combines-managed-sources). Ngoại lệ là vài key được đọc từ mọi nguồn admin, như `forceRemoteSettingsRefresh`, các key khoá của sandbox, `deniedMcpServers` và `env` gộp theo từng biến. Đặt `managedSourcesBehavior: \"merge\"` thì Claude Code gộp mọi nguồn admin: list hợp lại, còn key dạng khoá (lock) lấy giá trị chặt nhất. HKCU do user tự ghi được nên không bao giờ được gộp.",
        },
        {
          t: "**Đè tầng của developer** — với key một giá trị, managed thắng; list như `permissions.deny` thì developer chỉ thêm được, không xoá được.",
          why: "Vì developer vẫn thêm được mục vào `permissions.allow` hay `allowedMcpServers`, muốn chỉ nhận danh sách của tổ chức thì đặt thêm key `allowManaged*Only` tương ứng (https://code.claude.com/docs/en/managed-settings#what-a-developer-can-change). Riêng `fallbackModel`, `availableModels` và `modelPicker` do managed đặt thì thay hẳn tầng dưới (https://code.claude.com/docs/en/admin-setup#decide-how-settings-reach-devices).",
        },
        {
          t: "**Làm mới khi đang chạy** — phần lớn thay đổi policy tới phiên đang mở mà không cần khởi động lại.",
          why: "Server-managed được tải lại mỗi giờ, MDM được kiểm mỗi 30 phút, file được đọc lại khi nó đổi (https://code.claude.com/docs/en/managed-settings#choose-a-delivery-mechanism). Một số thay đổi chỉ áp ở lần khởi động sau, như key `model` hay cấu hình exporter OpenTelemetry (https://code.claude.com/docs/en/server-managed-settings#fetch-and-caching-behavior). Thay đổi cần duyệt, như hook hay biến `env`, có thể chờ developer đồng ý.",
        },
        {
          t: "**Kiểm chứng bằng `/status`** — dòng `Setting sources` ghi `Enterprise managed settings` kèm tên nguồn đã thắng.",
          why: "Tên nguồn nằm trong ngoặc: `(remote)` là server-managed, `(plist)` hoặc `(HKLM)` là MDM, `(file)` là file hệ thống, `(HKCU)` là registry của user (https://code.claude.com/docs/en/managed-settings#check-that-a-policy-is-in-force). Dòng `Skipped sources` liệt kê nguồn bị nguồn cao hơn đè. `claude doctor` cho biết các mục bị loại vì sai schema.",
        },
        {
          t: "**Request đi theo policy** — biến trong khối `env` của policy quyết định provider, proxy, gateway và collector nhận telemetry.",
          why: "Đặt các biến này trong managed settings thay vì shell giúp mọi phiên, kể cả background agent, nhận cùng một cấu hình (https://code.claude.com/docs/en/network-config#apply-network-settings-to-background-agents).",
        },
      ],
    },
    {
      title: "Bốn kênh đưa managed settings",
      table: {
        head: ["Kênh", "Lưu ở đâu", "Claude Code đọc khi nào", "Hợp khi"],
        rows: [
          {
            cells: ["Server-managed", "Máy chủ Anthropic qua console claude.ai, hoặc Claude apps gateway của bạn.", "Lúc khởi động, rồi tải lại mỗi giờ.", "Tổ chức không có MDM, hoặc developer chạy phiên cloud."],
            why: "Cần gói Teams hoặc Enterprise, vai trò Owner hoặc Primary Owner, và máy tới được `api.anthropic.com` (https://code.claude.com/docs/en/server-managed-settings#requirements). Chỉ gói Enterprise đặt được cấu hình riêng cho từng nhóm. Kênh này không phân phối được file `managed-mcp.json`.",
          },
          {
            cells: ["MDM hoặc OS policy", "Profile macOS `com.anthropic.claudecode`, hoặc giá trị `Settings` dưới `HKLM\\SOFTWARE\\Policies\\ClaudeCode`.", "Lúc khởi động, rồi kiểm mỗi 30 phút.", "Máy đã được quản lý bằng Jamf, Intune hay Group Policy."],
            why: "Ghi vào plist hay HKLM cần quyền admin, nên developer thường không sửa được (https://code.claude.com/docs/en/admin-setup#decide-how-settings-reach-devices). Mẫu cấu hình cho Jamf, Intune và Group Policy nằm ở https://github.com/anthropics/claude-code/tree/main/examples/mdm.",
          },
          {
            cells: ["File hệ thống", "`managed-settings.json` và thư mục `managed-settings.d/` trong thư mục hệ thống.", "Lúc khởi động, và đọc lại khi file đổi.", "Máy không có MDM, máy Linux, hoặc image bạn tự build."],
            why: "Thư mục là `/Library/Application Support/ClaudeCode/` trên macOS, `/etc/claude-code/` trên Linux và WSL, `C:\\Program Files\\ClaudeCode\\` trên Windows (https://code.claude.com/docs/en/managed-settings#where-each-mechanism-stores-the-policy). Nhiều team cùng giữ policy thì mỗi team một file trong `managed-settings.d/`; Claude Code gộp theo thứ tự tên file, list hợp lại, còn key chỉ có một giá trị thì file xếp sau thắng. Ví dụ đặt tên file có tiền tố số theo team: https://github.com/luongnv89/claude-howto/blob/main/09-advanced-features/README.md.",
          },
          {
            cells: ["Registry HKCU", "Giá trị `Settings` dưới `HKCU\\SOFTWARE\\Policies\\ClaudeCode`, trên Windows và WSL.", "Lúc khởi động, rồi kiểm mỗi 30 phút; chỉ dùng khi thiếu nguồn admin.", "Không ghi được HKLM và chỉ cần một mặc định tiện lợi."],
            why: "User ghi HKCU mà không cần quyền admin, nên tài liệu khuyên coi nó là mặc định tiện lợi, không phải kênh ép chính sách (https://code.claude.com/docs/en/admin-setup#decide-how-settings-reach-devices).",
          },
        ],
      },
      points: [
        {
          t: "Server-managed là kiểm soát phía client, không phải ranh giới bảo mật: trên máy không được quản lý, user sửa được bản cache.",
          why: "Bản cache bị sửa có thể được áp lúc khởi động, trừ nhóm biến bị giữ lại chờ máy chủ xác nhận như proxy, CA, base URL và credential (https://code.claude.com/docs/en/server-managed-settings#security-considerations). Client đã bị sửa hoặc bản Claude Code quá cũ bỏ qua được mọi kiểm soát phía client. Máy có MDM khoá file ở cấp hệ điều hành nên chắc hơn.",
        },
        {
          t: "Server-managed chỉ tới phiên dùng credential của chính tổ chức claude.ai; API key Console thuộc một tổ chức khác.",
          why: "Vì vậy job CI dùng API key Console không nhận policy đặt trên claude.ai. Cách sửa là dùng `CLAUDE_CODE_OAUTH_TOKEN` sinh bằng `claude setup-token`, hoặc đặt file managed trên máy chạy job (https://code.claude.com/docs/en/server-managed-settings#platform-availability). Key do `apiKeyHelper` trả về không kích hoạt việc tải policy. Export `CLAUDE_CODE_USE_*` hoặc `ANTHROPIC_BASE_URL` khác mặc định trong shell cũng làm Claude Code bỏ qua việc tải.",
        },
        {
          t: "Phiên trên Bedrock, Google Cloud, Foundry hay Claude Platform on AWS không nhận server-managed; dùng file, MDM hoặc Claude apps gateway.",
          why: "Gateway tự giao managed settings theo nhóm IdP cho client đăng nhập qua nó (https://code.claude.com/docs/en/server-managed-settings#platform-availability). Khác với server-managed, client không tới được gateway lúc khởi động thì thoát, không chạy bằng cache.",
        },
        {
          t: "Tổ chức dùng lẫn nhiều provider thì bật server-managed cho người dùng claude.ai và thêm file hoặc MDM làm lớp dự phòng.",
          why: "Như vậy người dùng provider khác vẫn nhận policy (https://code.claude.com/docs/en/admin-setup#decide-how-settings-reach-devices). WSL mặc định chỉ đọc `/etc/claude-code`; muốn WSL nhận policy của Windows thì đặt `wslInheritsWindowsSettings: true` trong HKLM hoặc file managed của Windows.",
        },
      ],
    },
    {
      title: "Một file managed-settings.json mẫu",
      intro: "Policy cho một đội chạy trên Bedrock: chặn đọc file bí mật, tắt chế độ bỏ qua quyền, khoá provider, đi qua proxy và gửi metric về collector.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"permissions\": {",
          ["    \"deny\": [\"Read(./.env)\", \"Read(./secrets/**)\"],", "chặn đọc file bí mật"],
          ["    \"disableBypassPermissionsMode\": \"disable\"", "tắt --dangerously-skip-permissions"],
          "  },",
          ["  \"allowManagedPermissionRulesOnly\": true,", "bỏ luật quyền từ file user, project"],
          ["  \"allowedProviders\": [\"bedrock\"],", "phiên trên provider khác bị từ chối"],
          "  \"env\": {",
          ["    \"CLAUDE_CODE_USE_BEDROCK\": \"1\",", "chọn provider Bedrock"],
          "    \"AWS_REGION\": \"us-east-1\",",
          ["    \"HTTPS_PROXY\": \"http://proxy.example.com:8080\",", "proxy công ty, viết thành URL đầy đủ"],
          ["    \"CLAUDE_CODE_ENABLE_TELEMETRY\": \"1\",", "bật OpenTelemetry"],
          "    \"OTEL_METRICS_EXPORTER\": \"otlp\",",
          "    \"OTEL_EXPORTER_OTLP_PROTOCOL\": \"grpc\",",
          ["    \"OTEL_EXPORTER_OTLP_ENDPOINT\": \"https://collector.example.com:4317\"", "khoá đích telemetry"],
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "`allowManagedPermissionRulesOnly` bỏ luật quyền từ file user, project, local và từ `--allowedTools`, nên luật deny bạn cần phải nằm trong managed.",
          why: "Không chuyển luật deny và ask vào managed thì bật khoá này làm mất luôn các luật chặn đó (https://code.claude.com/docs/en/managed-settings#what-a-developer-can-change). Cú pháp luật quyền nằm ở topic \"Quyền & permission mode\".",
        },
        {
          t: "Đặt `OTEL_EXPORTER_OTLP_ENDPOINT` trong managed thì Claude Code xoá endpoint developer tự đặt, nên không ai chuyển telemetry đi chỗ khác.",
          why: "Biến chọn exporter như `OTEL_METRICS_EXPORTER` vẫn theo thứ tự tầng thường, nên developer tắt được một tín hiệu nếu managed không đặt biến đó (https://code.claude.com/docs/en/monitoring-usage#how-managed-settings-lock-the-otlp-destination). Vì vậy mẫu đặt cả exporter lẫn endpoint.",
        },
      ],
    },
    {
      title: "Ép gì: các nhóm key managed",
      intro: "Bảng là bản đồ; cú pháp chi tiết của từng nhóm nằm ở topic riêng. Mọi key cùng phạm vi đặt được ghi ở cột Scope của settings reference.",
      table: {
        head: ["Kiểm soát", "Key", "Chi tiết"],
        rows: [
          ["Khoá luật quyền", "`allowManagedPermissionRulesOnly`, `permissions.disableBypassPermissionsMode`, `permissions.disableAutoMode`", "Topic \"Quyền & permission mode\"."],
          {
            cells: ["Sandbox và domain", "`sandbox.enabled`, `sandbox.network.allowManagedDomainsOnly`", "Topic \"Sandbox, bảo mật & dữ liệu\"."],
            why: "Luật quyền chỉ so khớp câu chữ của lệnh: chặn WebFetch nhưng cho Bash thì `curl` vẫn tới mọi URL. Sandbox đóng khe này bằng allowlist domain ở cấp hệ điều hành (https://code.claude.com/docs/en/admin-setup#decide-what-to-enforce).",
          },
          ["MCP server", "`allowedMcpServers`, `deniedMcpServers`, `allowManagedMcpServersOnly`, file `managed-mcp.json`", "Topic \"MCP: nối Claude với hệ thống ngoài\"."],
          ["Plugin và marketplace", "`strictKnownMarketplaces`, `blockedMarketplaces`, `disableSideloadFlags`", "Topic \"Plugin & marketplace\"."],
          ["Hook", "`allowManagedHooksOnly`, `allowedHttpHookUrls`", "Topic \"Hook: ép luật bằng code\"."],
          {
            cells: ["Khoá tuỳ biến", "`strictPluginOnlyCustomization`", "Chặn skill, agent, hook và MCP server đến từ file user và project."],
            why: "Giá trị `true` khoá cả bốn loại, một mảng thì chỉ khoá các loại được liệt kê. Khoá skill cũng ngừng đồng bộ skill developer bật trên claude.ai (https://code.claude.com/docs/en/admin-setup#decide-what-to-enforce).",
          },
          {
            cells: ["Đăng nhập và provider", "`forceLoginMethod`, `forceLoginOrgUUID`, `allowedProviders`", "Giới hạn cách đăng nhập, tổ chức claude.ai và provider được dùng."],
            why: "Khi đặt một trong hai key đăng nhập, phiên xác thực bằng `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` hay `apiKeyHelper` bị chặn lúc khởi động (https://code.claude.com/docs/en/admin-setup#decide-what-to-enforce). `allowedProviders` từ chối phiên trên provider không có trong danh sách, lúc khởi động, lúc đăng nhập và lúc gọi API. `forceLoginOrgUUID` không kiểm đăng nhập Console hay gateway, và key đăng nhập nên đặt trong MDM hoặc file (https://code.claude.com/docs/en/managed-settings#keys-read-from-every-admin-source).",
          },
          {
            cells: ["Model và effort", "`availableModels`, `enforceAvailableModels`, `maxEffortLevel`", "Gói Enterprise còn giới hạn được model ngay trong trang admin."],
            why: "Giới hạn model và effort trong admin claude.ai được ép phía server, nhưng không tới phiên trên Bedrock, Google Cloud, Foundry hay Claude Platform on AWS; ở đó dùng managed settings (https://code.claude.com/docs/en/admin-setup#decide-what-to-enforce).",
          },
          ["Phiên bản", "`minimumVersion`, `requiredMinimumVersion`, `requiredMaximumVersion`", "Chặn hạ cấp, hoặc từ chối chạy ngoài khoảng phiên bản được duyệt."],
          ["CLAUDE.md tổ chức", "File CLAUDE.md đặt ở đường dẫn managed policy.", "Chỉ là hướng dẫn, client không ép; xem topic \"CLAUDE.md, rules & auto memory\"."],
          {
            cells: ["Telemetry gửi Anthropic", "`env` đặt `DISABLE_TELEMETRY` hoặc `CLAUDE_CODE_DISABLE_NONESSENTIAL_TRAFFIC` bằng `1`.", "Tắt số liệu vận hành gửi Anthropic trên mọi máy policy tới."],
            why: "Tắt bằng `DISABLE_TELEMETRY` cũng làm mất dữ liệu nuôi analytics dashboard của tổ chức và tắt việc tải feature flag (https://code.claude.com/docs/en/managed-settings#turn-telemetry-off-for-your-organization).",
          },
        ],
      },
      points: [
        {
          t: "Managed settings chỉ ràng buộc Claude Code: ai gọi API bằng tool khác thì nằm ngoài chúng.",
          why: "Developer là admin của máy cũng sửa được chính nguồn managed, nên công cụ MDM thường triển khai lại profile hoặc file theo lịch (https://code.claude.com/docs/en/managed-settings#what-a-developer-can-change).",
        },
        {
          t: "Vài key managed chỉ là mặc định: developer vẫn đổi `model` bằng `/model` hay đổi mode bằng `Shift+Tab`; muốn giới hạn thì dùng key khoá.",
          why: "Ví dụ `deniedModels`, hoặc `availableModels` cộng `enforceAvailableModels`, giới hạn model; `maxEffortLevel` đặt trần effort; `permissions.disableBypassPermissionsMode` chặn chế độ bypass (https://code.claude.com/docs/en/managed-settings#what-a-developer-can-change).",
        },
      ],
    },
    {
      title: "Chọn provider",
      intro: "Provider là nơi model chạy và nơi tính tiền. Cách đăng nhập từng loại nằm ở topic \"Cài, đăng nhập & nơi chạy Claude Code\".",
      table: {
        head: ["Provider", "Xác thực", "Chọn khi", "Thiếu gì so với gói Claude"],
        rows: [
          {
            cells: ["Claude for Teams / Enterprise", "Đăng nhập claude.ai, có SSO.", "Muốn Claude Code và claude.ai chung một gói, không chạy hạ tầng.", "Không thiếu gì; tài liệu khuyên chọn cách này làm mặc định."],
            why: "Teams có SSO, quản lý billing và server-managed settings; Enterprise thêm domain capture, phân quyền theo vai trò và compliance API (https://code.claude.com/docs/en/third-party-integrations#compare-deployment-options).",
          },
          ["Claude Console", "API key, hoặc đăng nhập Console.", "Đi theo API và trả theo mức dùng.", "Thiếu tính năng cần gói claude.ai như phiên cloud, Remote Control, Code Review."],
          {
            cells: ["Amazon Bedrock", "`CLAUDE_CODE_USE_BEDROCK=1` và credential AWS.", "Muốn kế thừa IAM, CloudTrail và billing AWS sẵn có.", "Thiếu thêm web search, fast mode, Advisor, analytics dashboard, server-managed settings."],
            why: "Region lấy từ `AWS_REGION`, rồi `AWS_DEFAULT_REGION`, rồi profile AWS, cuối cùng `us-east-1`; `/status` cho biết region đã chọn (https://code.claude.com/docs/en/amazon-bedrock#3-configure-claude-code). `/logout` không dùng được vì xác thực nằm ở AWS.",
          },
          ["Claude Platform on AWS", "`CLAUDE_CODE_USE_ANTHROPIC_AWS` và credential AWS.", "Mua qua AWS Marketplace nhưng gọi chính Claude API.", "Thiếu thêm fast mode, GitHub Actions, analytics dashboard, server-managed settings."],
          {
            cells: ["Google Cloud's Agent Platform", "`CLAUDE_CODE_USE_VERTEX=1`, `ANTHROPIC_VERTEX_PROJECT_ID`, `CLOUD_ML_REGION`.", "Muốn kế thừa IAM và billing GCP; tên cũ là Vertex AI.", "Thiếu thêm Advisor, Channels, analytics dashboard, server-managed settings."],
            why: "Google Cloud còn bản do Anthropic vận hành (`CLAUDE_CODE_USE_ANTHROPIC_GOOGLE_CLOUD`), gọi Claude API qua project Google Cloud của bạn. Hai bản khác nhau về tính năng (https://code.claude.com/docs/en/feature-availability#availability-by-model-provider).",
          },
          ["Microsoft Foundry", "`CLAUDE_CODE_USE_FOUNDRY=1`, API key hoặc Microsoft Entra ID.", "Muốn kế thừa RBAC, Azure Monitor và billing Azure.", "Thiếu thêm fast mode, Advisor, Channels, analytics dashboard, server-managed settings."],
        ],
      },
      points: [
        {
          t: "Mọi provider đều chạy CLI, Agent SDK, extension IDE, subagent, hook, skill, plugin, MCP, sandbox, OpenTelemetry và file managed settings.",
          why: "Khác biệt nằm ở tính năng cần năng lực phía server hoặc cần tài khoản claude.ai. Danh sách đổi theo bản phát hành, nên tra trang feature availability trước khi chọn (https://code.claude.com/docs/en/feature-availability).",
        },
        {
          t: "Phiên cloud, `/schedule`, Code Review, Remote Control và extension Chrome cần đăng nhập claude.ai, nên credential của provider đám mây không mở được chúng.",
          why: "API key Console cũng không mở được chúng; ai cần thì cấp thêm seat claude.ai (https://code.claude.com/docs/en/admin-setup#choose-your-api-provider). Khi thiếu, dùng `/loop` thay `/schedule`, dùng GitHub Actions hoặc GitLab CI/CD thay phiên cloud (https://code.claude.com/docs/en/feature-availability#summary-by-provider).",
        },
        {
          t: "Trên provider đám mây, ghim phiên bản model bằng `ANTHROPIC_DEFAULT_OPUS_MODEL`, `ANTHROPIC_DEFAULT_SONNET_MODEL` và các biến cùng họ.",
          why: "Không ghim thì alias trỏ tới mặc định cài sẵn của Claude Code cho provider đó, có thể chậm hơn bản mới nhất hoặc chưa được bật trong tài khoản. Ghim giúp tổ chức tự quyết lúc chuyển sang model mới (https://code.claude.com/docs/en/third-party-integrations#pin-model-versions-for-cloud-providers). Tên model đổi theo thời gian, nên tra trang của từng provider.",
        },
        {
          t: "Provider quyết định thời gian lưu dữ liệu và tư thế tuân thủ; ZDR và HIPAA nằm ở topic \"System card, AUP & dữ liệu\".",
          why: "Trên Team, Enterprise, Claude API và provider đám mây, Anthropic không train model trên code hay prompt của bạn (https://code.claude.com/docs/en/admin-setup#review-data-handling). Cần audit log từng request thì đặt gateway giữa developer và provider; phiên qua gateway không dùng được cấu hình HIPAA.",
        },
      ],
    },
    {
      title: "Gateway và proxy",
      intro: "Gateway là proxy tổ chức tự chạy: developer giữ credential của gateway, còn gateway giữ credential provider. Routing và fallback nói chung ở topic \"LLM Gateway: routing, fallback, quota\".",
      table: {
        head: ["Lựa chọn", "Là gì", "Hợp khi", "Lưu ý"],
        rows: [
          {
            cells: ["Claude apps gateway", "Gateway tự host có sẵn trong binary `claude`, chạy bằng `claude gateway --config gateway.yaml`.", "Phải chạy model qua cloud của mình, cần SSO và policy theo nhóm IdP.", "Không có web search và Remote Control; CI không đăng nhập qua được."],
            why: "Developer đăng nhập IdP qua `/login` và nhận token ngắn hạn; xoá user ở IdP thì quyền hết trong thời hạn phiên, mặc định một giờ (https://code.claude.com/docs/en/claude-apps-gateway#why-claude-apps-gateway). Gateway ép model theo nhóm ở phía server, giao managed settings theo nhóm và gửi metric OTLP về collector của bạn. Đăng nhập là bước SSO trên trình duyệt, không có service token, nên pipeline CI cấu hình thẳng tới provider (https://code.claude.com/docs/en/gateways#claude-apps-gateway).",
          },
          {
            cells: ["LLM gateway sẵn có", "Gateway tổ chức đang chạy, trỏ tới bằng `ANTHROPIC_BASE_URL` hoặc biến base URL của provider.", "Tổ chức đã có gateway cho các ứng dụng LLM khác.", "Phải cập nhật luật forward theo từng bản Claude Code."],
            why: "Anthropic không kiểm định gateway bên thứ ba và không hỗ trợ dùng Claude Code với model không phải Claude (https://code.claude.com/docs/en/llm-gateway). Gateway không forward header `anthropic-beta` hay trường mới thì tính năng tương ứng hỏng. Đặt `allowedProviders: [\"customEndpoint\"]` kèm `ANTHROPIC_BASE_URL` trong managed để máy chỉ đi qua gateway đó.",
          },
          {
            cells: ["Proxy công ty", "Proxy HTTP hoặc HTTPS đặt bằng `HTTPS_PROXY`, giám sát lưu lượng ra ngoài.", "Chính sách mạng bắt mọi kết nối đi qua proxy.", "Dùng chung được với gateway; không hỗ trợ SOCKS."],
            why: "Proxy và gateway là hai cấu hình khác nhau và dùng cùng lúc được: request tới gateway cũng đi qua proxy trong `HTTPS_PROXY` (https://code.claude.com/docs/en/third-party-integrations#configure-proxies-and-gateways).",
          },
        ],
      },
      points: [
        {
          t: "Đi qua gateway bằng credential của gateway thì tính tiền theo API vào tài khoản provider của tổ chức, không dùng gói claude.ai.",
          why: "Ngoại lệ: chỉ đặt `ANTHROPIC_BASE_URL` mà không có credential gateway thì login claude.ai đã lưu vẫn là credential, nên hạn mức và cách tính của gói vẫn áp (https://code.claude.com/docs/en/gateways#subscriptions-and-gateways).",
        },
        {
          t: "Gateway quyết định request đi đâu, không quyết định model nào trả lời; developer vẫn chọn bằng `/model` trong danh sách được phép.",
          why: "Version check và bản tải về vẫn đi thẳng tới Anthropic, ngoài đường gateway, nên mạng vẫn phải mở các domain bắt buộc (https://code.claude.com/docs/en/gateways#configure-separately-from-the-gateway).",
        },
        {
          t: "Khi `ANTHROPIC_BASE_URL` trỏ tới host khác `api.anthropic.com`, Claude Code tắt vài tính năng như Remote Control, bất kể gateway forward gì.",
          why: "Với gateway, tính năng còn lại khớp với provider mà gateway forward tới; vài tính năng như Advisor chỉ chạy khi gateway forward request nguyên vẹn (https://code.claude.com/docs/en/feature-availability#admin-and-analytics).",
        },
      ],
    },
    {
      title: "Mạng: proxy, chứng chỉ và domain",
      intro: "Mọi biến dưới đây đặt được trong khối `env` của settings, kể cả managed. Claude Code đọc biến shell một lần lúc khởi động.",
      points: [
        {
          t: "**Proxy** — đặt `HTTPS_PROXY` hoặc `HTTP_PROXY`, và `NO_PROXY` cho host đi thẳng; Claude Code không hỗ trợ SOCKS.",
          why: "Proxy cần xác thực cơ bản thì ghi user và mật khẩu trong URL. Proxy dùng NTLM hay Kerberos thì cân nhắc một LLM gateway hỗ trợ cách xác thực đó (https://code.claude.com/docs/en/network-config#proxy-configuration).",
        },
        {
          t: "**Chứng chỉ CA** — mặc định Claude Code tin cả bộ CA Mozilla đi kèm lẫn kho chứng chỉ của hệ điều hành.",
          why: "Vì vậy proxy soi TLS chạy được ngay nếu root certificate của nó đã nằm trong kho hệ điều hành. CA riêng thì trỏ `NODE_EXTRA_CA_CERTS` tới file PEM; `CLAUDE_CODE_CERT_STORE` chọn `bundled`, `system` hoặc cả hai (https://code.claude.com/docs/en/network-config#ca-certificate-store).",
        },
        {
          t: "**mTLS** — `CLAUDE_CODE_CLIENT_CERT` và `CLAUDE_CODE_CLIENT_KEY` trỏ tới chứng chỉ và private key của client.",
          why: "Thay file ở cùng đường dẫn là xoay chứng chỉ được mà không khởi động lại: Claude Code đọc lại khi gặp lỗi kết nối hoặc khi áp settings mới (https://code.claude.com/docs/en/network-config#mtls-authentication). Exporter OpenTelemetry thì giữ chứng chỉ cũ tới lần khởi động sau.",
        },
        {
          t: "**Domain phải mở** — tối thiểu `api.anthropic.com`, `claude.ai`, `platform.claude.com` cho model và đăng nhập, `downloads.claude.ai` cho cài và cập nhật.",
          why: "Danh sách đầy đủ, gồm host cho SSO, MCP connector, plugin và telemetry tuỳ chọn, ở mục Network access requirements (https://code.claude.com/docs/en/network-config#network-access-requirements). Trên provider đám mây hay gateway, model và đăng nhập đi tới provider. Riêng WebFetch vẫn gọi `api.anthropic.com` để kiểm domain, trừ khi đặt `skipWebFetchPreflight: true`.",
        },
        {
          t: "**Đặt trong settings, không trong shell** — background agent chạy dưới một supervisor dùng chung, chỉ kế thừa shell đã khởi động nó.",
          why: "Biến proxy, CA hay mTLS chỉ export ở shell có thể không tới background agent. Đặt chúng trong `env` của `~/.claude/settings.json` hoặc managed settings để mọi phiên nhận như nhau (https://code.claude.com/docs/en/network-config#set-network-variables-in-settings-not-the-shell).",
        },
        {
          t: "**Kiểm tra** — `/status` hiện dòng Proxy, mTLS và CA bổ sung; `claude --debug` ghi log nạp chứng chỉ.",
          why: "Dòng CA bổ sung chỉ hiện đường dẫn mà không kiểm file đã nạp chưa, nên xem log debug trong `~/.claude/debug/` để chắc (https://code.claude.com/docs/en/network-config#verify-your-configuration).",
        },
      ],
    },
    {
      title: "Môi trường cloud và self-hosted",
      intro: "Phiên cloud chạy ngoài máy developer, trong một environment. Mục này nói phần admin cấu hình; cách dùng phiên cloud ở topic \"Cài, đăng nhập & nơi chạy Claude Code\".",
      table: {
        head: ["Lựa chọn", "Chạy ở đâu", "Admin cấu hình gì", "Lưu ý"],
        rows: [
          {
            cells: ["Environment do Anthropic host", "Hạ tầng của Anthropic.", "Mức mạng None, Limited hoặc Full; biến môi trường; setup script.", "Environment mới mặc định là Limited, cho phép registry package."],
            why: "Owner tạo environment dùng chung cho tổ chức và chọn environment mặc định trong admin claude.ai (https://code.claude.com/docs/en/admin-setup#decide-what-to-enforce). Dù ở mức nào, phiên vẫn tới GitHub qua proxy riêng, MCP connector qua máy chủ Anthropic và chính Anthropic API (https://code.claude.com/docs/en/cloud-environments#access-levels). Policy cho phiên cloud phải đến từ server-managed, vì phiên không đọc file hay MDM trên máy.",
          },
          {
            cells: ["Self-hosted environment", "Runner trên hạ tầng của tổ chức.", "Bật trong admin, tạo environment, chạy runner trong mạng nội bộ.", "Public beta cho Teams và Enterprise, mặc định tắt."],
            why: "Runner là process chạy lâu, poll queue ở `api.anthropic.com`, clone repo rồi chạy một process Claude Code con cho mỗi phiên (https://code.claude.com/docs/en/self-hosted-environments#how-self-hosted-environments-work). Mọi kết nối đều đi ra; Anthropic không kết nối vào mạng của bạn. Code, artifact và secret ở lại hạ tầng của bạn, còn hội thoại vẫn gửi tới `api.anthropic.com`. Không dùng được khi tổ chức bật ZDR hoặc cấu hình HIPAA.",
          },
        ],
      },
      points: [
        {
          t: "Runner khoá vào một owner khi nhận phiên đầu tiên, nên code của hai người không lẫn trên cùng một runner.",
          why: "Số runner tối thiểu vì thế bằng số owner hoạt động cùng lúc. Mặc định runner thoát khi xong phiên để orchestrator khởi động lại với ổ đĩa sạch (https://code.claude.com/docs/en/self-hosted-environments#runner-lifecycle).",
        },
        {
          t: "Self-hosted hợp khi phiên cần tới dịch vụ nội bộ, tool riêng trong image, hoặc phải giữ code trên hạ tầng của mình.",
          why: "Đổi lại bạn tự build image, vận hành fleet runner và kiểm soát mạng của nó; phần lớn team dùng environment do Anthropic host là đủ (https://code.claude.com/docs/en/self-hosted-environments#why-self-host).",
        },
      ],
    },
    {
      title: "Đo mức dùng: OpenTelemetry và analytics",
      table: {
        head: ["Công cụ", "Cho thấy gì", "Có ở đâu"],
        rows: [
          {
            cells: ["OpenTelemetry", "Metric và event về phiên, token, tool, commit và PR, gửi tới collector của bạn.", "Mọi provider."],
            why: "Bật bằng `CLAUDE_CODE_ENABLE_TELEMETRY=1`, chọn exporter bằng `OTEL_METRICS_EXPORTER` và `OTEL_LOGS_EXPORTER`, chọn đích bằng `OTEL_EXPORTER_OTLP_ENDPOINT` (https://code.claude.com/docs/en/monitoring-usage#quick-start). Metric gồm `claude_code.session.count`, `claude_code.token.usage`, `claude_code.lines_of_code.count` và vài metric khác. Thấy `claude_code.session.count` ở backend là cấu hình đã chạy.",
          },
          {
            cells: ["Analytics dashboard", "Người dùng hoạt động, dòng code được nhận, PR có Claude góp sức.", "Teams và Enterprise tại `claude.ai/analytics/claude-code`; Console tại `platform.claude.com/claude-code`."],
            why: "Contribution metric cần nối GitHub và chỉ có ở Teams, Enterprise; leaderboard và xuất CSV cũng ở đó (https://code.claude.com/docs/en/analytics). Bedrock, Google Cloud và Foundry không có dashboard này, nên ở đó dùng OpenTelemetry.",
          },
          ["API báo cáo", "Số liệu mức dùng theo từng user, lấy qua API.", "Enterprise Analytics API cho Enterprise; Claude Code Analytics API cho Console (https://code.claude.com/docs/en/admin-setup#set-up-usage-visibility)."],
          ["Giới hạn chi tiêu", "Spend limit và rate limit cho tổ chức hoặc từng user.", "Trang admin claude.ai, workspace Console, budget của cloud, hoặc spend limit của Claude apps gateway."],
        ],
      },
      points: [
        {
          t: "Mặc định không ghi nội dung prompt hay câu trả lời, chỉ ghi độ dài; bật bằng `OTEL_LOG_USER_PROMPTS=1` và `OTEL_LOG_ASSISTANT_RESPONSES=1`.",
          why: "Nội dung file và đoạn code cũng không có trong metric hay event, trừ khi bật `OTEL_LOG_TOOL_DETAILS` hay `OTEL_LOG_RAW_API_BODIES`. Đăng nhập OAuth thì `user.email` nằm trong attribute, và chỉ gửi tới collector của bạn (https://code.claude.com/docs/en/monitoring-usage#security-and-privacy).",
        },
        {
          t: "File `.claude/settings.json` của repo không bật được telemetry hay đổi đích, vì Claude Code bỏ qua biến exporter ở đó.",
          why: "Repo chỉ tắt được một tín hiệu bằng cách đặt exporter là `none`, trừ khi managed đã đặt biến đó (https://code.claude.com/docs/en/monitoring-usage#administrator-configuration). Nhờ vậy một repo clone về không tự gửi dữ liệu đi nơi lạ.",
        },
        {
          t: "Gắn nhãn team bằng `OTEL_RESOURCE_ATTRIBUTES`, ví dụ `department=engineering,team.id=platform`, để lọc dashboard theo nhóm.",
          why: "Mỗi key thành label trên mọi chuỗi metric, nên giá trị có nhiều biến thể làm tăng dung lượng lưu ở backend. Đặt `OTEL_METRICS_INCLUDE_RESOURCE_ATTRIBUTES=false` thì chúng chỉ nằm trong resource block (https://code.claude.com/docs/en/monitoring-usage#multi-team-organization-support).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Thử policy trên một máy trước: khi `/status` hiện đúng nguồn managed thì mới đẩy ra cả fleet.",
      why: "Thiếu dòng `Enterprise managed settings` nghĩa là policy chưa tới hoặc bị nguồn khác che; mục kiểm tra trong tài liệu managed settings liệt kê từng trường hợp (https://code.claude.com/docs/en/managed-settings#check-that-a-policy-is-in-force).",
    },
    {
      t: "Cho user mới bắt đầu bằng hỏi đáp về codebase và sửa bug nhỏ; champion kit giúp việc dùng lan ra cả team.",
      why: "Tài liệu khuyên để người mới yêu cầu Claude lập plan, xem đề xuất và góp ý trước khi cho chạy tự động nhiều hơn (https://code.claude.com/docs/en/third-party-integrations#start-with-guided-usage). Champion Kit cho người dẫn dắt đội chia lộ trình thành 4 bước, từ dùng có hỗ trợ đến AI-native, kèm playbook: https://claude.dev/champion-kit/.",
    },
  ],
  cards: [
    [
      "Tổ chức chạy Claude Code trên Bedrock, máy không có MDM, muốn một chỗ đổi policy cho mọi người. Dùng gì?",
      "Claude apps gateway: client đăng nhập qua gateway nhận managed settings từ nó. Server-managed của claude.ai không tới phiên Bedrock.",
    ],
    [
      "Máy có cả server-managed lẫn file `managed-settings.json`. Mặc định Claude Code áp cái nào?",
      "Server-managed, vì nó xếp cao nhất; file chỉ còn góp vài key đọc từ mọi nguồn admin, như `env` hay key khoá của sandbox. Muốn gộp hết thì đặt `managedSourcesBehavior: \"merge\"`.",
    ],
    [
      "Job CI dùng API key Console có nhận policy đặt trong admin claude.ai không?",
      "Không. Key Console thuộc tổ chức Console khác; dùng `CLAUDE_CODE_OAUTH_TOKEN` của tổ chức, hoặc đặt file managed trên máy chạy job.",
    ],
  ],
});
