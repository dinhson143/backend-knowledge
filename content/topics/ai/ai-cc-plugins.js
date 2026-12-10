BK.topic({
  id: "ai-cc-plugins",
  track: "ai",
  section: "ai-claude-code",
  title: "Plugin & marketplace",
  goal: "Đóng gói skill, hook, MCP thành plugin, phân phối qua marketplace và cài an toàn",
  needs: ["ai-cc-skills", "ai-cc-hooks", "ai-cc-mcp"],
  tldr: {
    t: "**Plugin** là một thư mục gói skill, subagent, hook, MCP server và thành phần khác để cài như một đơn vị. **Marketplace** là catalog `marketplace.json` cho biết lấy từng plugin ở đâu.",
    why: "Plugin không thêm cơ chế mới: mỗi thành phần chạy như khi đứng riêng, chỉ khác là có tiền tố tên plugin và được cài, bật, cập nhật cùng nhau (https://code.claude.com/docs/en/plugins/overview). Marketplace không phải cửa hàng được host, chỉ là repo hoặc thư mục chứa file catalog. Vì plugin chạy code với quyền user của bạn, việc chọn marketplace nào để tin là quyết định bảo mật.",
  },
  story: {
    problem: "Skill, hook và MCP config của nhóm nằm rải trong `.claude/` của từng repo; sửa một chỗ phải chép tay sang mọi repo.",
    idea: "Gói chúng thành một plugin trong marketplace của nhóm: mỗi người cài bằng một lệnh và nhận bản cập nhật.",
    tradeoff: "Plugin chạy code với quyền của bạn và tốn context ở mọi phiên khi bật, nên phải đọc trước khi cài.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-plugins.svg",
      caption: "Năm bước đánh số khớp với mục \"Từ marketplace tới phiên\": thêm marketplace, cài và chọn scope, copy vào cache, nạp khi khởi động, cập nhật ở nền.",
      source: "https://code.claude.com/docs/en/plugins/loading",
    },
  ],
  sections: [
    {
      title: "Một plugin chứa gì",
      intro: "Mỗi thành phần có thư mục mặc định dưới gốc plugin, và plugin chỉ cần những thư mục nó dùng. Manifest có thể trỏ thành phần sang chỗ khác.",
      table: {
        head: ["Thành phần", "Vị trí mặc định", "Khi plugin bật"],
        rows: [
          {
            cells: ["Manifest", "`.claude-plugin/plugin.json`", "Đặt tên plugin, làm tiền tố cho mọi thành phần."],
            why: "Manifest là tuỳ chọn và chỉ `name` bắt buộc; thiếu manifest thì tên lấy từ marketplace entry hoặc từ tên thư mục (https://code.claude.com/docs/en/plugins/manifest-reference). Chỉ `plugin.json` nằm trong `.claude-plugin/`: đặt `skills/` vào đó thì skill không nạp (https://code.claude.com/docs/en/plugins/create).",
          },
          {
            cells: ["Skill", "`skills/<tên>/SKILL.md`", "Lệnh `/plugin:tên`; Claude cũng tự gọi được."],
            why: "Tiền tố giúp hai plugin cùng có skill `hello` mà không đè nhau (https://code.claude.com/docs/en/plugins/create). Thư mục `commands/` là dạng cũ, plugin mới nên dùng `skills/`. Cách viết skill ở bài Slash command & skill.",
          },
          ["Subagent", "`agents/<tên>.md`", "Subagent tên `plugin:tên` để Claude giao việc."],
          {
            cells: ["Hook", "`hooks/hooks.json`", "Lệnh chạy ở sự kiện vòng đời, như sau mỗi lần sửa file."],
            why: "File có key `hooks` ở ngoài cùng, bên trong cùng dạng với `hooks` trong settings (https://code.claude.com/docs/en/plugins/create). Hook không có tiền tố, nên một hook có cả trong settings lẫn trong plugin sẽ chạy hai lần. Sự kiện và cách viết ở bài Hook: ép luật bằng code.",
          },
          {
            cells: ["MCP server", "`.mcp.json`", "Server nối vào phiên khi plugin bật, đưa tool cho Claude."],
            why: "Server stdio chạy thành một process trên máy bạn suốt các phiên plugin được bật (https://code.claude.com/docs/en/plugins/security). Cấu hình server và cách MCP hoạt động ở bài MCP: nối Claude với hệ thống ngoài.",
          },
          {
            cells: ["LSP server", "`.lsp.json`", "Language server đưa lỗi và chẩn đoán vào context sau khi sửa."],
            why: "Mỗi server cần `command` và `extensionToLanguage`, ví dụ `gopls` cho file `.go`; trường `diagnostics` mặc định bật (https://code.claude.com/docs/en/plugins/manifest-reference). Server bị crash thì mặc định được khởi động lại.",
          },
          ["Output style", "`output-styles/`", "Thêm kiểu trình bày câu trả lời cho Claude."],
          {
            cells: ["Executable", "`bin/`", "File trong đó nằm trên `PATH` của Bash tool."],
            why: "Claude chạy chúng như lệnh thường, và lệnh đó vẫn qua permission rule như mọi lệnh Bash khác (https://code.claude.com/docs/en/plugins/security). claude.ai và Cowork không cài plugin có thư mục này (https://code.claude.com/docs/en/plugins/manifest-reference).",
          },
          {
            cells: ["Mod", "hooks module viết bằng JavaScript", "Hook dạng hàm JS, có thể vẽ pane và thêm lệnh."],
            why: "Plugin có hooks module được gọi là mod; mod chạy JavaScript ngay trong Claude Code với quyền của bạn (https://code.claude.com/docs/en/plugins/overview). Một số mod có sẵn trong Claude Code. Bài này chỉ nhắc mod ở mức khái niệm.",
          },
        ],
      },
      points: [
        {
          t: "**Biến đường dẫn** — trỏ tới file của plugin bằng `${CLAUDE_PLUGIN_ROOT}`, lưu dữ liệu bền bằng `${CLAUDE_PLUGIN_DATA}`.",
          why: "`${CLAUDE_PLUGIN_ROOT}` trỏ vào thư mục của version đang cài, nên đổi sau mỗi lần cập nhật; ghi state vào đó sẽ mất (https://code.claude.com/docs/en/plugins/manifest-reference). `${CLAUDE_PLUGIN_DATA}` là `~/.claude/plugins/data/<id>/`, giữ qua các lần cập nhật và mặc định bị xoá khi gỡ plugin. Lệnh Claude chạy qua Bash tool không thấy hai biến này.",
        },
        {
          t: "**CLAUDE.md trong plugin không nạp** — hướng dẫn cần vào context của Claude phải đặt trong một skill.",
          why: "`claude plugin validate` cảnh báo khi thấy `CLAUDE.md` ở gốc plugin (https://code.claude.com/docs/en/plugins/manifest-reference). Cách này giữ đúng progressive disclosure: chỉ description của skill tốn chỗ thường trực, còn thân nạp khi được gọi.",
        },
      ],
    },
    {
      title: "Ví dụ: plugin.json",
      intro: "Skill, agent và hook ở thư mục mặc định không cần khai lại. Manifest dưới đây thêm metadata, một tuỳ chọn người dùng và một MCP server.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"name\": \"team-tools\",", "bắt buộc, kebab-case; thành tiền tố /team-tools:…"],
          ["  \"version\": \"1.2.0\",", "đặt thì user đứng yên ở bản này tới khi bạn đổi chuỗi"],
          "  \"description\": \"Skill review, hook format và MCP server nội bộ\",",
          "  \"author\": { \"name\": \"Platform Team\" },",
          "  \"userConfig\": {",
          "    \"api_token\": {",
          "      \"type\": \"string\", \"title\": \"API token\",",
          "      \"description\": \"Token cho API nội bộ\",",
          ["      \"sensitive\": true", "hỏi khi bật plugin; lưu vào secure storage, không vào settings.json"],
          "    }",
          "  },",
          "  \"mcpServers\": {",
          "    \"internal-api\": {",
          "      \"command\": \"node\",",
          ["      \"args\": [\"${CLAUDE_PLUGIN_ROOT}/server.js\"],", "đường dẫn tuyệt đối tới bản đang cài"],
          ["      \"env\": { \"API_TOKEN\": \"${user_config.api_token}\" }", "giá trị user đã nhập"],
          "    }",
          "  }",
          "}",
        ],
      },
    },
    {
      title: "Từ marketplace tới phiên",
      intro: "Năm bước khớp với số trên hình. Bước 1 làm một lần cho mỗi marketplace, bước 2 và 3 mỗi lần cài, bước 4 mỗi phiên, bước 5 chạy nền.",
      flow: true,
      points: [
        {
          t: "**Thêm marketplace** — `/plugin marketplace add owner/repo` clone catalog về `~/.claude/plugins/marketplaces/<tên>/`.",
          why: "Nguồn có thể là repo GitHub (thêm `#ref` để ghim branch hay tag), URL git bất kỳ, thư mục local bắt đầu bằng `./`, hoặc URL tới `marketplace.json` (https://code.claude.com/docs/en/plugins/install). Repo private dùng credential git sẵn có trên máy; Claude Code không hỏi mật khẩu nên clone thất bại nếu git cần hỏi. Marketplace chính thức `claude-plugins-official` được thêm tự động ở phiên terminal tương tác đầu tiên (https://code.claude.com/docs/en/plugins/overview).",
        },
        {
          t: "**Cài và chọn scope** — `/plugin install tên@marketplace` ghi `enabledPlugins` vào file settings của scope bạn chọn.",
          why: "Khung chi tiết trong `/plugin` liệt kê mục Will install: skill, agent, hook, MCP và LSP server mà plugin sẽ thêm (https://code.claude.com/docs/en/plugins/install). Từ shell, `claude plugin install` mặc định scope user; thêm `--scope project` hoặc `--scope local` để đổi. Plugin có `defaultEnabled: false` được cài nhưng vẫn tắt tới khi bạn bật.",
        },
        {
          t: "**Copy vào cache** — Claude Code copy plugin vào `cache/<marketplace>/<plugin>/<version>/` và nạp từ bản copy này.",
          why: "File nằm ngoài thư mục plugin không được copy, nên script đọc `../shared` sẽ không thấy gì; đường dẫn thành phần thoát khỏi gốc plugin bị từ chối (https://code.claude.com/docs/en/plugins/loading). Có `package.json` kèm lockfile thì Claude Code cài dependency đúng theo lockfile với `--ignore-scripts`. Plugin từ marketplace thêm bằng đường dẫn local thì nạp tại chỗ, không copy.",
        },
        {
          t: "**Nạp khi phiên khởi động** — phiên đọc `enabledPlugins` và cache mà không cần mạng, rồi đăng ký từng thành phần.",
          why: "Plugin đã bật có mặt ở mọi phiên: name và description của skill, agent mà Claude tự gọi được nằm trong context mỗi lượt (https://code.claude.com/docs/en/plugins/overview). MCP server chạy cùng phiên, còn hook chạy ở sự kiện của nó. Thân skill chỉ nạp khi được dùng. Cài hay bật plugin từ shell thì chạy `/reload-plugins` hoặc mở phiên mới (https://code.claude.com/docs/en/plugins/loading).",
        },
        {
          t: "**Cập nhật ở nền** — marketplace bật auto-update thì Claude Code kéo bản mới; chạy `/reload-plugins` để dùng ngay.",
          why: "Auto-update mặc định bật cho `claude-plugins-official` và hầu hết tên chính thức khác, tắt cho marketplace community, bên thứ ba và local (https://code.claude.com/docs/en/plugins/install). Version lấy từ `version` trong manifest, rồi trong marketplace entry, cuối cùng là commit SHA; ghim `version` thì commit mới không tới user cho tới khi đổi chuỗi đó (https://code.claude.com/docs/en/plugins/loading). Bản cũ chỉ bị xoá sau 14 ngày, nên phiên đang chạy không hỏng.",
        },
      ],
    },
    {
      title: "Install scope",
      intro: "Scope quyết định ai có plugin và file settings nào ghi `enabledPlugins`. Khi trùng, local thắng project, project thắng user.",
      table: {
        head: ["Scope", "Ghi vào", "Ai có plugin"],
        rows: [
          ["User", "`~/.claude/settings.json`", "Bạn, trong mọi project trên máy này."],
          {
            cells: ["Project", "`.claude/settings.json`, commit vào repo", "Mọi người trong repo, sau khi mỗi người tự cài."],
            why: "Commit chỉ bật plugin, không tải về máy đồng nghiệp: mỗi người chạy `claude plugin install <tên>@<marketplace> --scope project` một lần cho mỗi clone (https://code.claude.com/docs/en/plugins/install). Plugin từ repo chỉ nạp sau khi bạn chấp nhận hộp thoại workspace trust, và MCP server của nó vẫn cần duyệt như `.mcp.json` của project (https://code.claude.com/docs/en/plugins/loading).",
          },
          ["Local", "`.claude/settings.local.json`", "Chỉ bạn, và chỉ trong repo này."],
          {
            cells: ["Managed", "Managed settings của tổ chức", "Mọi user nhận policy; user không tắt được."],
            why: "Trong managed settings, `true` ép bật và `false` chặn plugin ở mọi scope, đồng thời ẩn nó khỏi danh sách (https://code.claude.com/docs/en/plugins/org). Không source nào khác ghi đè được giá trị này.",
          },
        ],
      },
      points: [
        {
          t: "**Tắt cho riêng mình** — đặt plugin thành `false` trong `.claude/settings.local.json` để bỏ một plugin mà project bật.",
          why: "Đặt `false` ở `~/.claude/settings.json` không đủ, vì project settings đứng trên user settings; `claude plugin list` khi đó báo plugin vẫn nạp và nêu source đã ghi đè (https://code.claude.com/docs/en/plugins/loading). Thứ tự các tầng settings ở bài Settings: các tầng & ưu tiên.",
        },
      ],
    },
    {
      title: "Viết và thử plugin",
      intro: "Không cần marketplace để chạy plugin đang viết. Khi đã chạy đúng thì mới đưa vào marketplace.",
      points: [
        {
          t: "**Chạy thử một phiên** — `claude --plugin-dir ./my-plugin` nạp plugin không cần cài; sửa file xong chạy `/reload-plugins`.",
          why: "`--plugin-dir` nhận thư mục hoặc file `.zip` và lặp được nhiều lần; plugin nạp theo cách này có id `<tên>@inline` (https://code.claude.com/docs/en/plugins/create). Trỏ cờ này vào gốc marketplace thì plugin bên trong không nạp và không có lỗi nào, vì Claude Code không đọc `marketplace.json` ở đây.",
        },
        {
          t: "**Validate trước khi chia sẻ** — `claude plugin validate ./my-plugin` kiểm tra manifest, frontmatter và đường dẫn thành phần.",
          why: "Thêm `--strict` để cảnh báo cũng làm lệnh thất bại, hợp với bước CI (https://code.claude.com/docs/en/plugins/manifest-reference). Validate còn chặn tên giả làm plugin của Anthropic, như tên bắt đầu bằng `claude-` hay `anthropic-`.",
        },
        {
          t: "**Chuyển từ `.claude/`** — copy `skills/`, `agents/` sang gốc plugin và chuyển object `hooks` từ settings vào `hooks/hooks.json`.",
          why: "Skill `/deploy` thành `/my-plugin:deploy` (https://code.claude.com/docs/en/plugins/create). Khi bản gốc còn trong `.claude/`, cả hai bản cùng nạp và hook chạy hai lần, nên xoá bản gốc sau khi thử xong.",
        },
        {
          t: "**Đọc lỗi nạp** — tab Errors trong `/plugin` cho biết thành phần nào không nạp và vì sao.",
          why: "Lỗi hay gặp là đường dẫn trong manifest trỏ vào chỗ không có, báo dạng `path not found` (https://code.claude.com/docs/en/plugins/create). Từ shell, `claude plugin list` in trạng thái từng plugin; `/mcp` cho biết MCP server của plugin đã kết nối chưa.",
        },
      ],
    },
    {
      title: "Tạo marketplace",
      intro: "Marketplace là repo hoặc thư mục có `.claude-plugin/marketplace.json`. Đẩy lên git host là đồng nghiệp thêm được bằng một lệnh.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"name\": \"acme-tools\",", "user cài bằng <plugin>@acme-tools"],
          "  \"owner\": { \"name\": \"Platform Team\" },",
          "  \"plugins\": [",
          "    {",
          ["      \"name\": \"team-tools\",", "nên trùng name trong plugin.json"],
          ["      \"source\": \"./plugins/team-tools\",", "tính từ gốc marketplace, không dùng .."],
          "      \"description\": \"Skill review và hook format\"",
          "    },",
          "    {",
          "      \"name\": \"deploy-helper\",",
          ["      \"source\": { \"source\": \"github\", \"repo\": \"acme/deploy-helper\" }", "plugin nằm ở repo riêng"],
          "    }",
          "  ]",
          "}",
        ],
      },
      table: {
        head: ["Source", "Dùng khi"],
        rows: [
          ["Đường dẫn tương đối", "Plugin nằm ngay trong repo marketplace."],
          ["`github`", "Plugin là một repo GitHub riêng."],
          ["`git-subdir`", "Plugin là thư mục con của repo khác, như monorepo."],
          {
            cells: ["`url`, `archive`", "Repo git ở host bất kỳ, hoặc file zip qua HTTPS."],
            why: "Entry `archive` ghim được `sha256`; file tải về sai digest thì Claude Code từ chối cài (https://code.claude.com/docs/en/plugins/security). Các source dạng git ghim được `ref` hoặc `sha` (https://code.claude.com/docs/en/plugins/marketplace-reference).",
          },
          ["`npm`", "Plugin phát hành thành package npm."],
          {
            cells: ["`command`", "Thư mục plugin do một lệnh sinh ra trên máy người cài."],
            why: "`claude plugin install` hiện lệnh đó và hỏi bạn chấp nhận trước khi chạy (https://code.claude.com/docs/en/plugins/install). Admin chặn loại source này bằng `disableCommandPluginSources` (https://code.claude.com/docs/en/plugins/org).",
          },
        ],
      },
      points: [
        {
          t: "**Hai tên nên trùng** — tên entry dùng để cài và ghi `enabledPlugins`; tên trong manifest là tiền tố của skill.",
          why: "Hai tên khác nhau mà user cài theo tên manifest thì nhận lỗi plugin not found trong marketplace (https://code.claude.com/docs/en/plugins/create-marketplace). Đa số lần cài thất bại từ marketplace mới là do lệch tên hoặc đường dẫn tương đối viết sai gốc.",
        },
        {
          t: "**Strict mode** — `strict` mặc định `true`: plugin có `plugin.json` thì thành phần khai ở entry được nối thêm vào manifest.",
          why: "Với `strict: false`, entry khai thành phần như `commands` hay `hooks` trong khi plugin đã có `plugin.json` là xung đột, và plugin không nạp (https://code.claude.com/docs/en/plugins/marketplace-reference). Plugin không có `plugin.json` thì entry đóng vai manifest, bất kể `strict`.",
        },
        {
          t: "**Tên dành riêng** — `claude-plugins-official` và các tên chính thức khác chỉ hợp lệ khi nguồn nằm dưới `github.com/anthropics/`.",
          why: "Thêm marketplace mang tên dành riêng từ nguồn khác thì bị từ chối; tên na ná như `official-claude-plugins` cũng bị chặn vì giả làm hàng chính thức (https://code.claude.com/docs/en/plugins/marketplace-reference). Tên marketplace nên khó trùng, vì mỗi user chỉ đăng ký được một marketplace cho mỗi tên.",
        },
        {
          t: "**Thử như user thật** — `claude plugin validate ./my-marketplace`, rồi `marketplace add` thư mục đó và tự cài một plugin.",
          why: "Validate chỉ đọc file trong thư mục marketplace, nên lỗi `repo` hay `path` của source từ xa chỉ lộ ra lúc cài (https://code.claude.com/docs/en/plugins/create-marketplace). Gỡ marketplace bằng `claude plugin marketplace remove` cũng gỡ luôn các plugin đã cài từ nó.",
        },
      ],
    },
    {
      title: "Tin cậy và bảo mật",
      intro: "Plugin cài vào chạy được code tuỳ ý với quyền user của bạn, dù đến từ marketplace nào. Anthropic không kiểm soát nội dung plugin bên thứ ba.",
      points: [
        {
          t: "**Code chạy ngoài sandbox** — hook, monitor, MCP và LSP server của plugin chạy với toàn quyền user, không qua permission rule.",
          why: "Permission rule và sandbox chỉ phủ tool call của Claude (https://code.claude.com/docs/en/plugins/security). Lệnh gọi MCP tool của plugin, hay lệnh Bash chạy file trong `bin/`, là tool call nên vẫn qua rule. Cơ chế sandbox ở bài Sandbox, bảo mật & dữ liệu.",
        },
        {
          t: "**Skill và agent là chỉ dẫn** — chúng vào context và lái Claude dùng các tool sẵn có theo ý người viết plugin.",
          why: "Một skill độc không cần chạy code riêng: nó chỉ cần bảo Claude đọc file bí mật hay gửi dữ liệu đi bằng tool đã được cho phép (https://code.claude.com/docs/en/plugins/security). Kiểu tấn công này ở bài Bảo mật agent: prompt injection.",
        },
        {
          t: "**Duyệt trước khi cài** — xem nguồn marketplace, đọc mục Will install, rồi đọc `hooks/hooks.json`, `.mcp.json` và mọi file trong `bin/`.",
          why: "Will install cho biết có hook nhưng không cho biết hook chạy lệnh gì (https://code.claude.com/docs/en/plugins/security). Clone repo rồi chạy `claude --plugin-dir <thư mục> plugin details <tên>` để in danh mục thành phần mà không mở phiên.",
        },
        {
          t: "**Bản đã duyệt có thể đổi** — auto-update thay file trên đĩa ở nền, nên nội dung bạn đọc lúc cài không cố định.",
          why: "Tắt auto-update cho marketplace bên thứ ba nếu bạn cần duyệt mỗi bản (https://code.claude.com/docs/en/plugins/security). Ghim `ref` của marketplace vào một commit SHA đầy đủ giữ catalog đứng yên; entry có source riêng cũng cần ghim `sha` (https://code.claude.com/docs/en/plugins/marketplace-reference).",
        },
        {
          t: "**Ba tầng marketplace** — official, community và bên thứ ba; marketplace của đồng nghiệp hay tổ chức bạn là bên thứ ba.",
          why: "Tên marketplace chỉ cho biết nó thuộc tầng nào, không cho biết từng plugin làm gì (https://code.claude.com/docs/en/plugins/security). Tên official hay community mà nguồn nằm ngoài `github.com/anthropics/` thì Claude Code ngừng nạp marketplace đó.",
        },
        {
          t: "**Gỡ khi hết tin** — `claude plugin uninstall <tên> --scope <scope>`, rồi khởi động lại các phiên đang mở.",
          why: "Phiên đang mở vẫn chạy plugin cho tới khi khởi động lại (https://code.claude.com/docs/en/plugins/security). File trong cache còn 14 ngày trước khi bị dọn; muốn xoá ngay thì tự xoá thư mục của plugin dưới `~/.claude/plugins/cache/`.",
        },
      ],
    },
    {
      title: "Quản lý cho tổ chức",
      intro: "Admin đặt các key này trong managed settings, và user không ghi đè được. Cách đưa managed settings tới từng máy ở bài Triển khai Claude Code cho tổ chức.",
      table: {
        head: ["Key", "Tác dụng"],
        rows: [
          ["`extraKnownMarketplaces` + `enabledPlugins`", "Đăng ký marketplace, rồi cài và ép bật plugin trên mọi máy."],
          {
            cells: ["`strictKnownMarketplaces`", "Allowlist nguồn marketplace; `[]` chặn mọi nguồn, kể cả official."],
            why: "Allowlist so nguồn (repo, URL, đường dẫn) chứ không so từng plugin trong marketplace; muốn chặn một plugin thì đặt nó `false` trong managed `enabledPlugins` (https://code.claude.com/docs/en/plugins/org). Danh sách được kiểm trước mỗi lần tải và lại lúc khởi động phiên. Allowlist không tự đăng ký marketplace nào.",
          },
          ["`blockedMarketplaces`", "Blocklist nguồn, được kiểm tra trước allowlist."],
          {
            cells: ["`disableSideloadFlags`", "Chặn `--plugin-dir`, `--plugin-url` và biến `CLAUDE_CODE_PLUGIN_DIRS`."],
            why: "Allowlist không phủ `--plugin-dir`, nên muốn chặn hết đường nạp plugin ngoài marketplace thì phải bật thêm key này (https://code.claude.com/docs/en/plugins/org). Key này còn chặn `--agents` và `--mcp-config`. Không có key nào tắt hẳn lệnh `/plugin`.",
          },
          ["`allowManagedHooksOnly`", "Chỉ cho chạy hook từ managed settings và plugin bị ép bật."],
          ["`pluginTrustMessage`", "Nối lời nhắc của tổ chức vào cảnh báo tin cậy khi cài."],
        ],
      },
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"strictKnownMarketplaces\": [",
          "    { \"source\": \"github\", \"repo\": \"anthropics/claude-plugins-official\" },",
          ["    { \"source\": \"github\", \"repo\": \"acme/*\" },", "mọi repo của owner acme"],
          ["    { \"source\": \"skills-dir\" }", "thiếu dòng này thì plugin trong .claude/skills/ ngừng nạp"],
          "  ],",
          "  \"extraKnownMarketplaces\": {",
          "    \"acme-tools\": {",
          "      \"source\": { \"source\": \"github\", \"repo\": \"acme/acme-tools\" },",
          "      \"autoUpdate\": true",
          "    }",
          "  },",
          ["  \"enabledPlugins\": { \"team-tools@acme-tools\": true },", "ép bật; user không tắt được"],
          "  \"disableSideloadFlags\": true",
          "}",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Câu hỏi tình huống: bộ skill và hook dùng cho nhiều repo thì đóng gói plugin; một repo thì để trong `.claude/`.",
      why: "Plugin thêm namespace, version và cài bằng một lệnh; với một repo, những thứ đó chỉ thêm việc (https://code.claude.com/docs/en/plugins/overview). So sánh đủ các cơ chế ở bài Chọn cơ chế mở rộng nào.",
    },
    {
      t: "Plugin bật tốn context ở mọi phiên: xem `claude plugin details <tên>` và tắt plugin trong nhóm Not used recently.",
      why: "Dòng `Always-on` cho biết số token plugin thêm vào mỗi phiên dù không dùng tới (https://code.claude.com/docs/en/plugins/install). Plugin trong marketplace chính thức còn có ước tính Context cost ngay trong `/plugin` trước khi cài.",
    },
  ],
  cards: [
    [
      "Đồng nghiệp commit `enabledPlugins` vào `.claude/settings.json` nhưng bạn không thấy skill của plugin. Vì sao?",
      "Commit chỉ bật plugin, không tải nó về máy bạn. Chạy `claude plugin install <tên>@<marketplace> --scope project`, rồi `/reload-plugins`.",
    ],
    [
      "Tác giả đã push commit mới nhưng `claude plugin update` báo plugin đã ở bản mới nhất. Vì sao?",
      "Manifest ghim `version`, nên Claude Code coi bản mới vẫn là bản cũ. Tác giả phải đổi chuỗi `version` hoặc bỏ trường đó để theo commit.",
    ],
    [
      "Permission rule có chặn được hook của một plugin không?",
      "Không. Hook chạy ngoài sandbox với quyền user; permission rule chỉ áp cho tool call của Claude. Phải kiểm soát ở bước chọn marketplace và duyệt plugin.",
    ],
  ],
});
