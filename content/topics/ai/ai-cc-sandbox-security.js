BK.topic({
  id: "ai-cc-sandbox-security",
  track: "ai",
  section: "ai-claude-code",
  title: "Sandbox, bảo mật & dữ liệu",
  goal: "Bật sandbox cho Bash, đặt ranh giới file và mạng, chọn lớp cô lập hợp với rủi ro",
  needs: ["ai-cc-permissions"],
  tldr: {
    t: "**Sandbox** là ranh giới do hệ điều hành giữ quanh lệnh shell Claude chạy: chỉ ghi trong thư mục làm việc, mạng chỉ qua proxy có danh sách host. Mặc định nó tắt.",
    why: "Luật quyền xét chuỗi lệnh trước khi chạy, còn sandbox giới hạn process đang chạy, nên nó vẫn giữ khi một lệnh được phép làm nhiều hơn tên của nó (https://code.claude.com/docs/en/sandboxing#how-sandboxing-relates-to-permissions-and-permission-modes). Read, Edit, WebFetch, MCP server và hook nằm ngoài ranh giới này. Muốn bọc cả chúng thì chạy cả Claude Code trong container, VM hoặc sandbox runtime (https://code.claude.com/docs/en/sandbox-environments).",
  },
  story: {
    problem: "Bạn duyệt `npm test`, nhưng script test bị sửa để đọc `~/.aws` rồi gửi ra ngoài; luật quyền chỉ thấy chữ `npm test`.",
    idea: "Hệ điều hành chặn ghi ngoài thư mục dự án, ẩn thư mục credential và chỉ cho mạng đi qua proxy có danh sách host.",
    tradeoff: "Một số tool hỏng trong sandbox, phải thêm thư mục, host hoặc cho chạy ngoài; tool Read, Edit và MCP vẫn nằm ngoài sandbox.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-sandbox-security.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một lệnh Bash đi qua sandbox\": kiểm quyền, chạy trong ranh giới OS, chặn file, mạng qua proxy, host lạ chờ quyết định, xin chạy lại ngoài sandbox.",
      source: "https://code.claude.com/docs/en/sandboxing",
    },
  ],
  sections: [
    {
      title: "Một lệnh Bash đi qua sandbox",
      intro: "Sáu bước của một lệnh shell khi sandbox bật. Bước 1 do Claude Code xét trên chữ; bước 2 đến 5 do hệ điều hành và proxy giữ.",
      flow: true,
      points: [
        {
          t: "**Kiểm quyền trên chuỗi lệnh** — luật allow, ask, deny và permission mode quyết định lệnh có chạy và có hỏi bạn không.",
          why: "Sandbox không phải permission mode: mode quyết định tool call có chạy, sandbox giới hạn lệnh đã chạy (https://code.claude.com/docs/en/sandboxing#permission-modes). Ở sandbox mode auto-allow, lệnh chạy được trong sandbox thì được duyệt không hỏi; luật deny của `Bash` và ask rule có nội dung như `Bash(git push *)` vẫn áp dụng (https://code.claude.com/docs/en/sandboxing#auto-allow-mode).",
        },
        {
          t: "**Khởi động trong ranh giới OS** — lệnh Bash, PowerShell, Monitor và mọi process con của chúng chạy bên trong sandbox.",
          why: "macOS dùng Seatbelt có sẵn; Linux và WSL2 dùng `bubblewrap` cùng `socat` để chuyển mạng qua proxy (https://code.claude.com/docs/en/sandboxing#os-level-enforcement). Windows gốc không có sandbox: Claude Code chạy lệnh không sandbox, nên muốn dùng thì chạy trong WSL2. Lõi là gói mã nguồn mở `@anthropic-ai/sandbox-runtime`.",
        },
        {
          t: "**OS chặn file** — process chỉ ghi được thư mục làm việc, thư mục temp riêng và thư mục đã thêm; thư mục credential bị ẩn.",
          why: "Đọc mặc định được gần hết máy, trừ các chỗ như `~/.ssh`, `~/.aws`, `~/.config/gcloud`, `~/.gnupg` (https://code.claude.com/docs/en/sandboxing#credentials-hidden-by-default). Protected path như `.claude/settings.json`, `.mcp.json`, `.bashrc`, `.git/hooks` bị chặn ghi dù nằm trong thư mục làm việc. Nếu ghi được, một lệnh có thể tự thêm quyền hoặc cài hook chạy ngoài sandbox ở lần sau (https://code.claude.com/docs/en/sandboxing#protected-paths).",
        },
        {
          t: "**Mạng chỉ qua proxy** — lệnh không có đường ra trực tiếp; proxy chạy trên máy so hostname với danh sách host cho phép.",
          why: "Linux dùng network namespace riêng, macOS chỉ cho nối tới proxy; Claude Code trỏ lệnh tới proxy qua `HTTP_PROXY`, `HTTPS_PROXY` (https://code.claude.com/docs/en/sandboxing#network-isolation). Tool đọc biến proxy như `curl`, `npm`, `git` qua HTTPS thì nối được. `ssh` thường và đa số driver database bỏ qua biến này nên không ra được, kể cả tới host đã cho phép. UDP, QUIC, `ping` cũng không ra được.",
        },
        {
          t: "**Host lạ chờ quyết định** — host chưa có trong danh sách thì permission mode quyết định hỏi bạn, từ chối hay cho qua.",
          why: "Manual và `acceptEdits` hiện prompt; `dontAsk` từ chối; auto mode từ chối trừ khi chính lệnh đã liệt kê host và classifier duyệt danh sách đó; `bypassPermissions` cho qua (https://code.claude.com/docs/en/sandboxing#hosts-outside-your-allowed-domains). Chọn \"Yes, and don't ask again\" thì Claude Code lưu luật `WebFetch(domain:…)` vào local settings. Bật `network.strictAllowlist` trong user hoặc managed settings thì proxy từ chối host ngoài danh sách ở mọi mode; đặt key này trong settings của repo thì không có tác dụng.",
        },
        {
          t: "**Lệnh hỏng, xin chạy ngoài** — Claude thấy lỗi và có thể chạy lại với `dangerouslyDisableSandbox`; lần chạy đó đi qua kiểm quyền lại.",
          why: "Lối thoát này dành cho tool không chạy được trong sandbox (https://code.claude.com/docs/en/sandboxing#the-unsandboxed-retry-escape-hatch). Manual mode hiện prompt có chữ \"unsandboxed\"; auto mode để classifier xét; `dontAsk` từ chối. Một allow rule khớp lệnh, ví dụ `Bash(curl *)`, cũng duyệt luôn lần chạy ngoài này mà không hỏi.",
        },
      ],
    },
    {
      title: "Bật và cấu hình",
      intro: "Gõ `/sandbox` để mở bảng chọn mode, hoặc ghi key `sandbox` vào settings. Ví dụ dưới đặt trong `~/.claude/settings.json` để áp cho mọi dự án.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"sandbox\": {",
          ["    \"enabled\": true,", "mặc định là false"],
          ["    \"failIfUnavailable\": true,", "không có sandbox thì thoát, không chạy trần"],
          ["    \"allowUnsandboxedCommands\": false,", "tắt lối chạy lại ngoài sandbox"],
          "    \"filesystem\": {",
          ["      \"allowWrite\": [\"~/.kube\"]", "thêm chỗ ghi thay vì loại cả tool"],
          "    },",
          "    \"network\": {",
          ["      \"allowedDomains\": [\"github.com\", \"*.npmjs.org\"]", "danh sách mặc định rỗng"],
          "    },",
          "    \"credentials\": {",
          ["      \"envVars\": [{ \"name\": \"NPM_TOKEN\", \"mode\": \"deny\" }]", "xoá biến khỏi lệnh trong sandbox"],
          "    }",
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "**Hai sandbox mode** — auto-allow chạy lệnh trong sandbox không hỏi; regular permissions vẫn hỏi như khi không có sandbox.",
          why: "Cả hai mode áp cùng ranh giới file và mạng, chỉ khác chuyện duyệt (https://code.claude.com/docs/en/sandboxing#sandbox-modes). Auto-allow là sandbox mode, khác auto mode là permission mode dùng classifier. Chọn mode trong `/sandbox` thì Claude Code lưu vào `.claude/settings.local.json` của dự án.",
        },
        {
          t: "**Đường dẫn gộp qua các tầng** — `allowWrite`, `denyRead`, `allowRead` từ mọi scope được cộng lại, không thay nhau.",
          why: "Luật `Edit` allow, luật `Read` và `Edit` deny, luật `WebFetch(domain:…)` cũng được gộp vào cấu hình sandbox (https://code.claude.com/docs/en/sandboxing#permission-rules). Chiều ngược lại không đúng: `denyRead` không chặn tool Read, `allowedDomains` không giới hạn WebFetch. Đường dẫn sandbox dùng quy ước thường (`/tmp/x` tuyệt đối, `~/` là home), khác cú pháp `//path` của luật Read và Edit.",
        },
        {
          t: "**Biến môi trường được kế thừa** — lệnh trong sandbox nhận cả secret trong môi trường của Claude Code nếu bạn không khai báo.",
          why: "`sandbox.credentials.envVars` với `\"mode\": \"deny\"` xoá biến trước mỗi lệnh; `files` với `deny` chặn đọc file (https://code.claude.com/docs/en/sandboxing#add-your-own-credential-entries). Mục `deny` chỉ thu hẹp, nên tầng nào cũng thêm được mà không tầng nào xoá được. Muốn bỏ secret khỏi mọi process con, kể cả ngoài sandbox, thì đặt `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB`.",
        },
        {
          t: "**Kiểm tra sandbox thật sự chạy** — nhờ Claude chạy `touch ~/sandbox-probe`; lệnh phải lỗi `Operation not permitted` hoặc `Read-only file system`.",
          why: "Lệnh bạn tự gõ sau `!` thường chạy ngoài sandbox, nên phải để Claude chạy mới kiểm được (https://code.claude.com/docs/en/sandboxing#confirm-commands-run-inside-the-sandbox). Lệnh `curl --noproxy '*' https://example.com` phải lỗi `Could not resolve host`. Nếu Claude xin chạy lại ngoài sandbox thì từ chối.",
        },
      ],
    },
    {
      title: "Lối ra khỏi sandbox",
      intro: "Mỗi lối dưới đây cho một lệnh hay một process chạy với toàn quyền của bạn. Biết chúng để đóng lại những lối không cần.",
      table: {
        head: ["Lối ra", "Xảy ra khi", "Cách đóng hoặc thu hẹp"],
        rows: [
          {
            cells: ["`excludedCommands`", "Lệnh khớp mẫu như `docker compose *` chạy ngoài sandbox.", "Dùng mẫu hẹp; ưu tiên `allowWrite`, `allowedDomains`."],
            why: "Mọi lệnh trong một call phải khớp mới được ra; redirect, `cd`, `$(...)` giữ cả call trong sandbox (https://code.claude.com/docs/en/sandboxing#run-commands-outside-the-sandbox-with-excludedcommands). Mẫu phủ một tool đọc file trong dự án, như compose file, cho Claude viết file đó rồi chạy nó ngoài sandbox.",
          },
          {
            cells: ["`dangerouslyDisableSandbox`", "Claude xin chạy lại lệnh hỏng ngoài sandbox.", "`allowUnsandboxedCommands: false` (strict sandbox mode)."],
            why: "Khi tắt, Claude Code bỏ qua tham số này; lệnh chỉ ra ngoài nếu khớp `excludedCommands` (https://code.claude.com/docs/en/sandboxing#turn-off-the-retry-with-strict-sandbox-mode). Cũng có thể thêm ask rule `Bash(dangerouslyDisableSandbox:true)` để luôn bị hỏi, kể cả ở auto mode.",
          },
          {
            cells: ["Nền tảng không hỗ trợ", "Windows gốc hoặc thiếu `bubblewrap` thì lệnh chạy không sandbox.", "`failIfUnavailable: true` để Claude Code thoát."],
            why: "Mặc định, khi nền tảng không hỗ trợ hoặc kiểm tra phụ thuộc lúc khởi động lỗi, Claude Code chạy lệnh không sandbox mà không dừng (https://code.claude.com/docs/en/sandboxing#get-started). Tổ chức coi sandbox là cổng bảo mật thì bật key này.",
          },
          {
            cells: ["Lệnh gõ sau `!`", "Bạn tự gõ lệnh ở shell mode; lệnh chạy với quyền của bạn.", "Chấp nhận như terminal thường; session nền thì vẫn bị sandbox."],
            why: "Strict sandbox mode chỉ áp cho lệnh Claude chạy; lệnh bạn gõ chỉ bị sandbox ở session nền hoặc session Linux có `CLAUDE_CODE_SUBPROCESS_ENV_SCRUB` (https://code.claude.com/docs/en/sandboxing#turn-off-the-retry-with-strict-sandbox-mode).",
          },
          {
            cells: ["File tool, MCP server, hook", "Read, Edit, WebFetch, MCP cục bộ, hook chạy ngoài sandbox.", "Luật quyền cho file tool; chạy cả Claude Code trong container."],
            why: "Sandbox chỉ bọc lệnh shell; hook, MCP server cục bộ, status line, `apiKeyHelper` chạy với toàn quyền của bạn (https://code.claude.com/docs/en/sandboxing#what-runs-outside-the-sandbox). Muốn chặn tool Read đọc `~/.aws` thì thêm deny rule `Read(~/.aws/**)`.",
          },
        ],
      },
    },
    {
      title: "Chọn lớp cô lập",
      intro: "Sandbox Bash là lớp nhẹ nhất. Các lựa chọn còn lại đặt cả process Claude Code vào trong ranh giới.",
      table: {
        head: ["Cách", "Bọc những gì", "Chọn khi"],
        rows: [
          {
            cells: ["Sandbox Bash (`/sandbox`)", "Lệnh Bash, PowerShell, Monitor và process con.", "Muốn bớt prompt khi làm việc hằng ngày trên máy mình."],
            why: "Đây là cách duy nhất Claude Code tự ép được qua managed settings (https://code.claude.com/docs/en/sandbox-environments#enforce-isolation-across-an-organization). Một mình nó không đủ cho chạy không người trông, vì file tool và MCP vẫn ở ngoài.",
          },
          {
            cells: ["Sandbox runtime (`srt claude`)", "Cả process Claude Code, gồm file tool, MCP server, hook.", "Cần bọc MCP và hook mà không có Docker."],
            why: "Gói `@anthropic-ai/sandbox-runtime` dùng cùng Seatbelt hoặc bubblewrap cho cả process; cấu hình ở `~/.srt-settings.json` và đang ở dạng beta (research preview) (https://code.claude.com/docs/en/sandbox-environments#sandbox-runtime). Phải cho ghi thư mục dự án, `~/.claude` và cho mạng tới endpoint API.",
          },
          {
            cells: ["Dev container", "Cả môi trường dev trong Docker, dự án được mount vào.", "Muốn cả team dùng một môi trường giống nhau."],
            why: "Repo `anthropics/claude-code` có dev container mẫu với `init-firewall.sh` chặn mạng ra theo danh sách (https://code.claude.com/docs/en/devcontainer). Đây là quy ước, không phải cưỡng chế: Claude Code không đòi phải chạy trong container.",
          },
          {
            cells: ["Container tự dựng", "Cả môi trường, với network policy và volume bạn chọn.", "Tổ chức đã có hạ tầng container hoặc CI runner."],
            why: "Kiểm cái gì được mount ghi được, token nào đọc được bên trong và egress cho đi đâu (https://code.claude.com/docs/en/sandbox-environments#custom-container). Có thể bật thêm sandbox Bash bên trong; container không đặc quyền cần `enableWeakerNestedSandbox`, làm sandbox yếu đi.",
          },
          {
            cells: ["Máy ảo (VM)", "Cả hệ điều hành, có kernel riêng.", "Chính sách đòi tách ở mức kernel giữa agent và máy chủ."],
            why: "VM cho mức tách mạnh nhất; có thể là cloud instance, hypervisor cục bộ hoặc microVM như Firecracker (https://code.claude.com/docs/en/sandbox-environments#virtual-machine).",
          },
          {
            cells: ["Cloud session", "Lệnh và sửa file chạy trong VM do Anthropic quản lý.", "Giao việc từ thiết bị không có môi trường dev."],
            why: "Proxy mạng áp danh sách mặc định; token GitHub nằm ngoài VM, VM chỉ giữ credential ngắn hạn cho session (https://code.claude.com/docs/en/security#cloud-execution-security). Session chạy ở môi trường self-hosted thì cô lập và egress do bạn lo.",
          },
        ],
      },
      points: [
        {
          t: "**`--dangerously-skip-permissions` cần ranh giới ngoài** — chỉ chạy cờ này trong container, VM hoặc sandbox runtime, với user không phải root.",
          why: "Không còn prompt nào bắt lỗi, nên ranh giới là thứ duy nhất bảo vệ máy; sandbox Bash một mình không đủ vì không bọc file tool, MCP, hook (https://code.claude.com/docs/en/sandbox-environments#how-isolation-relates-to-permission-modes). Trên Linux và macOS, Claude Code từ chối khởi động với cờ này khi chạy bằng root.",
        },
        {
          t: "**Cô lập không chặn hết** — dự án mount ghi được vẫn bị sửa, và mạng còn mở thì dữ liệu đọc được vẫn có thể lọt ra.",
          why: "Dev container chạy với `--dangerously-skip-permissions` không ngăn một dự án độc gửi ra ngoài mọi thứ đọc được trong container, kể cả credential Claude Code trong `~/.claude` (https://code.claude.com/docs/en/devcontainer). Vì vậy đừng mount `~/.ssh` hay file credential cloud vào container; dùng token ngắn hạn, giới hạn theo repo.",
        },
      ],
    },
    {
      title: "Giới hạn cần biết",
      intro: "Sandbox giảm thiệt hại khi có sự cố nhưng không xoá rủi ro. Bốn điểm yếu dưới đây phần lớn đến từ cấu hình quá rộng.",
      points: [
        {
          t: "**Proxy không đọc nội dung TLS** — cho phép host rộng như `github.com` mở đường đẩy dữ liệu ra ngoài.",
          why: "Proxy quyết định theo hostname client gửi và mặc định không giải mã TLS, nên code trong sandbox có thể dùng domain fronting để tới host ngoài danh sách (https://code.claude.com/docs/en/sandboxing#security-limitations). Cần chắc hơn thì dùng proxy riêng giải mã và soi traffic, cài CA của nó vào sandbox.",
        },
        {
          t: "**Unix socket mở quyền máy chủ** — cho phép `/var/run/docker.sock` gần như trao quyền điều khiển cả máy.",
          why: "Socket nối tới service hệ thống chạy ngoài sandbox, nên lệnh trong sandbox nhờ service đó làm thay (https://code.claude.com/docs/en/sandboxing#security-limitations). Xét kỹ từng socket trước khi thêm vào `allowUnixSockets`.",
        },
        {
          t: "**Ghi quá rộng gây leo quyền** — cho ghi thư mục trong `$PATH` hoặc file như `.bashrc` cho code chạy ở ngữ cảnh khác.",
          why: "File đó được người dùng khác hoặc process hệ thống chạy sau này, ngoài sandbox (https://code.claude.com/docs/en/sandboxing#security-limitations). Nếu tắt hẳn lớp file, một lệnh bị chiếm quyền có thể cài cửa hậu vào tài nguyên hệ thống để tự mở đường ra mạng.",
        },
        {
          t: "**Các key nới sandbox** — `enableWeakerNestedSandbox`, `allowNestedUserNamespaces`, `allowAppleEvents` làm yếu hoặc tắt một phần ranh giới.",
          why: "`enableWeakerNestedSandbox` giúp chạy trong Docker không đặc quyền nhưng giảm an toàn đáng kể; `allowNestedUserNamespaces` có thể cho code thoát ra ngoài sandbox (https://code.claude.com/docs/en/sandboxing#security-limitations). `allowAppleEvents` cho lệnh mở ứng dụng khác ngoài sandbox mà không hỏi; key này chỉ có hiệu lực khi đặt ở user, managed settings hoặc `--settings`, settings của dự án không bật được.",
        },
      ],
    },
    {
      title: "Lớp chống prompt injection có sẵn",
      intro: "Prompt injection là chữ độc trong file, trang web hay kết quả tool cố điều khiển Claude. Phòng thủ chung nằm ở \"Bảo mật agent: prompt injection\".",
      table: {
        head: ["Lớp", "Chặn gì"],
        rows: [
          {
            cells: ["Hỏi trước lệnh mạng", "Ở Manual mode, `curl`, `wget` phải được duyệt trước khi chạy."],
            why: "Luật deny khớp theo chữ của lệnh; muốn chặn mạng không phụ thuộc cách viết lệnh thì dùng network isolation của sandbox (https://code.claude.com/docs/en/security#core-protections).",
          },
          {
            cells: ["Tóm tắt trang web", "WebFetch đưa Claude câu trả lời của một model call riêng, không phải trang thô."],
            why: "Với đa số lần fetch, một model call riêng đọc trang, nên chữ độc trong trang khó đi thẳng vào context chính (https://code.claude.com/docs/en/security#additional-safeguards).",
          },
          {
            cells: ["Hỏi tin thư mục", "Thư mục lạ hiện hộp thoại trust; `.mcp.json` của dự án có prompt duyệt riêng."],
            why: "Session `-p` không hiện cả hai prompt này, nên chạy không tương tác trên repo lạ cần ranh giới khác (https://code.claude.com/docs/en/security#additional-safeguards).",
          },
          {
            cells: ["Phát hiện command injection", "Lệnh Bash không phân tích hết được thì Claude Code hỏi, dù có `Bash(git *)`."],
            why: "Allow rule cho một phần lệnh không bỏ qua prompt này; chỉ lệnh trong sandbox ở mode auto-allow mới chạy không cần nó (https://code.claude.com/docs/en/security#additional-safeguards).",
          },
          {
            cells: ["Fail-closed", "Lệnh không khớp luật nào thì mặc định phải được duyệt."],
            why: "Thiếu luật nghĩa là hỏi, không phải cho qua, nên một lệnh lạ do injection gợi ra không tự chạy ở Manual mode (https://code.claude.com/docs/en/security#additional-safeguards).",
          },
        ],
      },
    },
    {
      title: "Dữ liệu và tuân thủ",
      intro: "Phần này chỉ nói điều sandbox thay đổi và không thay đổi. Thời gian lưu dữ liệu và ZDR nằm ở \"System card, AUP & dữ liệu\".",
      points: [
        {
          t: "**Dữ liệu gửi model không đổi** — prompt và file Claude đọc vẫn tới Anthropic API hoặc provider bạn cấu hình.",
          why: "Cô lập chỉ giới hạn lệnh chạm được gì trên máy, không giới hạn nội dung đã vào context (https://code.claude.com/docs/en/sandbox-environments). Dữ liệu đi qua mạng được mã hoá bằng TLS 1.2 trở lên (https://code.claude.com/docs/en/data-usage#local-claude-code-data-flow-and-dependencies).",
        },
        {
          t: "**Transcript không mã hoá** — Claude Code lưu session dạng văn bản thô trong `~/.claude/projects/`, mặc định 30 ngày, để resume.",
          why: "Đổi thời hạn bằng `cleanupPeriodDays` (https://code.claude.com/docs/en/data-usage#data-retention). Sandbox chặn ghi vào `~/.claude` nhưng không ẩn transcript khỏi việc đọc, nên process nào đọc được home của bạn cũng đọc được secret từng dán vào session.",
        },
        "**HIPAA**: BAA với Anthropic chỉ phủ Claude Code ở cấu hình HIPAA trên Claude for Enterprise hoặc khi bật ZDR (https://code.claude.com/docs/en/legal-and-compliance).",
        { t: "**Pháp lý**: Claude Code chịu Commercial Terms hoặc Consumer Terms, tuỳ loại gói bạn dùng.", why: "Commercial Terms áp cho Team, Enterprise và API; Consumer Terms cho Free, Pro, Max, Ultra. Dùng qua Bedrock hay Google Cloud thì hợp đồng thương mại sẵn có của bạn áp dụng (https://code.claude.com/docs/en/legal-and-compliance)." },
      ],
    },
  ],
  tips: [
    {
      t: "Khi một tool hỏng trong sandbox, thêm đúng thư mục hoặc host nó cần trước khi nghĩ tới `excludedCommands`.",
      why: "`allowWrite` và `allowedDomains` giữ lệnh trong sandbox; `excludedCommands` cho cả tool chạy với toàn quyền (https://code.claude.com/docs/en/sandboxing#run-commands-outside-the-sandbox-with-excludedcommands).",
    },
    {
      t: "Ghép lớp: hook `PreToolUse` chặn lệnh nguy hiểm theo chữ, sandbox chặn theo hành vi; chi tiết hook ở \"Hook: ép luật bằng code\".",
      why: "Hai lớp bắt hai kiểu lỗi khác nhau. Ví dụ script kiểm lệnh trước khi chạy: https://github.com/luongnv89/claude-howto/blob/main/06-hooks/pre-tool-check.sh.",
    },
  ],
  cards: [
    ["Đặt `denyRead: [\"~/.aws\"]` trong sandbox có chặn tool Read đọc `~/.aws` không?", "Không. Sandbox chỉ bọc lệnh shell; muốn chặn tool Read thì thêm deny rule `Read(~/.aws/**)` trong permissions."],
    ["Sandbox mode auto-allow khác auto mode thế nào?", "Auto-allow duyệt lệnh Bash vì sandbox đã bọc nó. Auto mode là permission mode, dùng classifier xét từng hành động của mọi tool."],
    ["Muốn chạy `--dangerously-skip-permissions` không người trông, sandbox Bash có đủ không?", "Không đủ. File tool, MCP server và hook vẫn ở ngoài; cần container, VM hoặc sandbox runtime, chạy bằng user không phải root."],
  ],
});
