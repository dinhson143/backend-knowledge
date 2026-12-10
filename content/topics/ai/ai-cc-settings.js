BK.topic({
  id: "ai-cc-settings",
  track: "ai",
  section: "ai-claude-code",
  title: "Settings: các tầng & ưu tiên",
  goal: "Đặt key vào đúng file settings và tìm ra vì sao một giá trị không có hiệu lực",
  needs: ["ai-claude-md"],
  tldr: {
    t: "Settings là các file JSON xếp tầng: **managed** > `--settings` > project local > shared project > user. Key một giá trị lấy theo tầng cao nhất; list như `permissions.allow` thì gộp. Kiểm tra bằng `/status`.",
    why: "File quyết định ai chịu ảnh hưởng: user cho mọi project của bạn, shared project cho cả team qua git, local chỉ cho bạn trong một project, managed cho cả tổ chức (https://code.claude.com/docs/en/settings). `claude doctor` liệt kê các mục settings bị loại. Biến môi trường không phải một tầng; mỗi cặp biến và key có luật riêng.",
  },
  story: {
    problem: "Bạn đặt một key nhưng Claude Code làm như chưa đặt, vì một file khác hoặc tổ chức đã đè lên.",
    idea: "Mỗi key có một tầng thắng; biết thứ tự tầng và cách gộp list là đoán đúng giá trị cuối.",
    tradeoff: "Nhiều nơi đặt nên dễ lạc; phải kiểm bằng `/status` thay vì đoán, và vài key chỉ đọc lúc mở phiên.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-settings.svg",
      caption: "Bảy bước đánh số khớp với mục \"Từ các file tới giá trị hiệu lực\": đọc file, xếp ba tầng của bạn, thêm --settings, managed đè lên, gộp list, flag và biến môi trường, kiểm chứng.",
      source: "https://code.claude.com/docs/en/settings#settings-precedence",
    },
  ],
  sections: [
    {
      title: "Bốn file settings và một file trạng thái",
      intro: "Settings là các key JSON đổi cách Claude Code chạy: model, quyền, hook, giao diện. Cài Claude Code xong chưa có file nào; bạn hoặc Claude Code tạo khi cần.",
      table: {
        head: ["Tầng", "File", "Ảnh hưởng tới", "Dùng cho"],
        rows: [
          {
            cells: ["User", "`~/.claude/settings.json`", "Bạn, trong mọi project trên máy này.", "Theme, model mặc định, luật quyền của riêng bạn."],
            why: "Claude Code tự ghi file này khi bạn lưu một lựa chọn cá nhân như theme (https://code.claude.com/docs/en/settings). Trên Windows, `~/.claude` là `%USERPROFILE%\\.claude`; biến `CLAUDE_CONFIG_DIR` dời cả thư mục này sang chỗ khác.",
          },
          {
            cells: ["Shared project", "`.claude/settings.json`", "Mọi người làm trong thư mục đó, khi file được commit.", "Quyền, hook, plugin và biến môi trường chung của team."],
            why: "Claude Code đọc file này ở thư mục làm việc chính của phiên, nên muốn dùng file ở gốc repo thì mở Claude Code ở gốc repo (https://code.claude.com/docs/en/settings). Một số key trong file này chờ đồng đội trust thư mục mới có hiệu lực.",
          },
          {
            cells: ["Project local", "`.claude/settings.local.json`", "Chỉ bạn, trong một project.", "Ghi đè cá nhân, và thử trước khi chia sẻ."],
            why: "Khi bạn chọn \"Yes, and don't ask again\" ở hộp hỏi quyền, Claude Code lưu luật `allow` vào file này. Lần đầu ghi file trong repo git, nó thêm `**/.claude/settings.local.json` vào global git excludes; file tạo tay thì bạn tự thêm vào `.gitignore` (https://code.claude.com/docs/en/settings).",
          },
          {
            cells: ["Managed", "`managed-settings.json`, MDM, hoặc server-managed", "Mọi máy và tài khoản tổ chức triển khai tới.", "Chính sách bảo mật và tuân thủ của tổ chức."],
            why: "Bạn không tạo hay sửa tầng này; `/status` cho biết nguồn managed nào đang áp. Cách triển khai và thứ tự giữa các nguồn managed nằm ở topic \"Triển khai Claude Code cho tổ chức\".",
          },
          {
            cells: ["Không phải tầng", "`~/.claude.json`", "Chính Claude Code, nó tự ghi file này.", "Tài khoản, MCP server, trust của từng project, global config."],
            why: "Đặt `permissions`, `hooks` hay `env` vào `~/.claude.json` thì không có tác dụng, vì các key đó thuộc `~/.claude/settings.json` (https://code.claude.com/docs/en/debug-your-config). `/config` ghi một nhóm nhỏ global config vào `~/.claude.json`.",
          },
        ],
      },
    },
    {
      title: "Từ các file tới giá trị hiệu lực",
      intro: "Cùng một key có thể nằm ở nhiều nơi. Bảy bước sau cho thấy Claude Code chọn giá trị nào và bạn kiểm ra sao.",
      flow: true,
      points: [
        {
          t: "**Đọc và kiểm tra file** — settings là JSON chặt: comment `//` hay dấu phẩy thừa làm file hỏng.",
          why: "File hỏng hiện hộp Settings Error lúc mở phiên tương tác: sửa cùng Claude, thoát, hoặc chạy tiếp không có file đó. Nếu chỉ vài mục sai, Claude Code báo Settings Warning, bỏ mục đó và giữ phần còn lại (https://code.claude.com/docs/en/settings). Chạy `-p` không có hộp thoại; lỗi in ra stderr.",
        },
        {
          t: "**Xếp ba file của bạn** — project local đè shared project, shared project đè user.",
          why: "Tầng càng gần bạn và project thì càng cụ thể, nên thắng. Vì vậy team đặt một key trong `.claude/settings.json` thì đè giá trị user của bạn, và bạn lấy lại bằng cách đặt key đó trong `.claude/settings.local.json` (https://code.claude.com/docs/en/settings).",
        },
        {
          t: "**Thêm `--settings` cho một phiên** — JSON truyền qua flag này đè cả ba file, nhưng không ghi vào đâu.",
          why: "Flag nhận đường dẫn file hoặc chuỗi JSON, ví dụ `claude --settings '{\"spinnerTipsEnabled\": true}'`. Phiên sau quay về giá trị trong file. Flag này không đặt được key có scope Managed hay Global config (https://code.claude.com/docs/en/settings).",
        },
        {
          t: "**Managed đè lên tất cả** — không file nào của bạn và cả `--settings` đè được key managed.",
          why: "Ngoại lệ là vài key bảo mật: giá trị chặt hơn từ tầng thấp vẫn được giữ, ví dụ `disableClaudeAiConnectors: true` hay `permissions.blockReadsOutsideWorkingDirectories: true` từ bất kỳ file nào (https://code.claude.com/docs/en/settings). Nhờ vậy người dùng tự siết thêm được nhưng không nới được.",
        },
        {
          t: "**Gộp list thay vì đè** — key dạng list như `permissions.allow` cộng dồn từ mọi tầng.",
          why: "Mỗi file thêm được mục mà không xoá mục của file khác. Vài key về model có luật riêng: `fallbackModel` là chuỗi có thứ tự nên lấy nguyên từ tầng cao nhất; `availableModels` do managed đặt thì không nhận thêm mục từ tầng dưới (https://code.claude.com/docs/en/settings).",
        },
        {
          t: "**Flag và biến môi trường** — chúng không phải một tầng; mỗi cặp biến và key có luật riêng về bên thắng.",
          why: "`ANTHROPIC_MODEL` trong shell đè key `model` của mọi file, còn `ANTHROPIC_DEFAULT_MODEL` chỉ áp khi không file nào đặt `model`; `--model` đè cả hai (https://code.claude.com/docs/en/settings#settings-precedence). Mục của từng key trong trang settings reference ghi rõ bên nào thắng.",
        },
        {
          t: "**Nạp lại và kiểm chứng** — sửa file thì phiên đang chạy tự nạp; dòng `Setting sources` trong `/status` cho biết file nào đã nạp.",
          why: "Phần lớn key áp ngay, kể cả `permissions` và `hooks`. Riêng `model`, `effortLevel` chỉ đọc lúc mở phiên; giữa phiên thì dùng `/model` hay `/effort` (https://code.claude.com/docs/en/settings). Managed từ MDM hoặc console tới theo lịch, không theo lúc lưu.",
        },
      ],
    },
    {
      title: "Một file settings mẫu",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"$schema\": \"https://json.schemastore.org/claude-code-settings.json\",", "autocomplete và kiểm tra trong editor"],
          "  \"permissions\": {",
          ["    \"allow\": [\"Bash(npm run lint)\", \"Bash(npm run test *)\"],", "list: gộp với các tầng khác"],
          ["    \"deny\": [\"Read(./.env)\", \"Read(./.env.*)\"]", "không cho đọc file bí mật"],
          "  },",
          ["  \"env\": { \"BASH_DEFAULT_TIMEOUT_MS\": \"300000\" },", "biến cho mọi phiên và subprocess"],
          ["  \"outputStyle\": \"Concise\",", "viết đúng hoa thường tên style"],
          ["  \"statusLine\": { \"type\": \"command\", \"command\": \"~/.claude/statusline.sh\" },", "script in ra dòng trạng thái"],
          ["  \"spinnerTipsEnabled\": false", "key một giá trị: tầng cao nhất thắng"],
          "}",
        ],
      },
      points: [
        {
          t: "Có ba cách đổi setting: menu `/config`, sửa file, hoặc truyền cho một phiên bằng flag hay biến môi trường.",
          why: "`/config` chỉ liệt kê một nhóm nhỏ lựa chọn cá nhân và tự lưu vào file phù hợp; output style được lưu vào `.claude/settings.local.json` (https://code.claude.com/docs/en/settings). JSON không cho phép comment, nên ghi chú về cấu hình đặt ở commit message hoặc tài liệu của team.",
        },
        {
          t: "Dòng `$schema` cho editor gợi ý và báo sai key, nhưng schema có thể chậm hơn bản CLI mới.",
          why: "Schema công bố ở https://json.schemastore.org/claude-code-settings.json. Editor báo cảnh báo với một key mới vừa có trong docs chưa chắc là cấu hình sai (https://code.claude.com/docs/en/settings). Muốn xem vài bộ cấu hình mẫu theo việc (phát triển, review, học) thì tham khảo https://github.com/luongnv89/claude-howto/blob/main/09-advanced-features/config-examples.json.",
        },
      ],
    },
    {
      title: "Nhóm key hay dùng",
      intro: "Trang settings reference liệt kê mọi key kèm file đặt được và giá trị mặc định. Bảng này chỉ là bản đồ; chi tiết từng nhóm nằm ở topic riêng.",
      table: {
        head: ["Nhóm", "Key ví dụ", "Chi tiết"],
        rows: [
          ["Model và trả lời", "`model`, `effortLevel`, `language`, `outputStyle`", "Xem topic \"Context, model & chi phí phiên\"; output style ở topic này."],
          {
            cells: ["Quyền", "`permissions` (allow, ask, deny, `defaultMode`)", "Xem topic \"Quyền & permission mode\"."],
            why: "Luật allow, ask, deny gộp qua các tầng theo thứ tự riêng, không chỉ theo tầng (https://code.claude.com/docs/en/settings).",
          },
          ["Hook", "`hooks`, `disableAllHooks`", "Xem topic \"Hook: ép luật bằng code\"."],
          ["Sandbox", "`sandbox.enabled` và các key `sandbox.*`", "Xem topic \"Sandbox, bảo mật & dữ liệu\"."],
          ["Plugin", "`enabledPlugins`, `extraKnownMarketplaces`", "Xem topic \"Plugin & marketplace\"."],
          {
            cells: ["MCP", "`enabledMcpjsonServers` duyệt server trong `.mcp.json`", "Xem topic \"MCP: nối Claude với hệ thống ngoài\"."],
            why: "Bản thân server khai báo trong `.mcp.json` ở gốc repo hoặc qua `claude mcp add`; `settings.json` không đọc key `mcpServers` (https://code.claude.com/docs/en/debug-your-config).",
          },
          ["Bộ nhớ", "`autoMemoryEnabled`, `claudeMdExcludes`", "Xem topic \"CLAUDE.md, rules & auto memory\"."],
          {
            cells: ["Khác", "`attribution`, `cleanupPeriodDays`, `apiKeyHelper`, `theme`", "Tra trang settings reference."],
            why: "`attribution` chỉnh dòng ghi công trong commit và PR, `cleanupPeriodDays` là số ngày giữ transcript, `apiKeyHelper` là lệnh sinh credential (https://code.claude.com/docs/en/settings-reference).",
          },
        ],
      },
    },
    {
      title: "Biến môi trường và khối `env`",
      points: [
        {
          t: "Khối `env` trong settings áp cho mọi phiên và subprocess; biến export trong shell chỉ áp cho terminal đó.",
          why: "Biến shell có hiệu lực từ lần chạy `claude` tiếp theo; muốn giữ lâu thì thêm vào profile shell. Khối `env` là một key bình thường, nên theo đúng thứ tự tầng của settings (https://code.claude.com/docs/en/env-vars).",
        },
        {
          t: "Cùng một biến ở cả shell và khối `env` thì giá trị trong settings thắng ở phần lớn phiên.",
          why: "Claude Code ghi từng mục `env` vào môi trường của chính nó, thay giá trị kế thừa từ shell. Vài loại phiên và vài biến là ngoại lệ, liệt kê ở mục `env` của settings reference (https://code.claude.com/docs/en/env-vars).",
        },
        {
          t: "Settings đặt được biến nhưng không xoá được; muốn vô hiệu một biến kế thừa thì đặt chuỗi rỗng.",
          why: "Ví dụ `\"CLAUDE_CODE_USE_VERTEX\": \"\"` vô hiệu biến chọn provider mà profile shell export sẵn. Subprocess vẫn nhận giá trị rỗng đó (https://code.claude.com/docs/en/env-vars).",
        },
        {
          t: "Giá trị trong `env` được chép nguyên văn: `~` và `$HOME` không được mở rộng, nên viết đường dẫn tuyệt đối.",
          why: "Không có shell nào xử lý chuỗi trong `env`, nên `~/x` giữ nguyên ký tự `~` và chương trình nhận đường dẫn sai (https://code.claude.com/docs/en/env-vars).",
        },
        {
          t: "Project và local settings không đặt được vài biến nhạy cảm, như `CLAUDE_CONFIG_DIR` và biến exporter OpenTelemetry.",
          why: "Hệ quả là chỉ bạn hoặc tổ chức đổi được thư mục cấu hình và đích gửi telemetry, một repo clone về thì không. Danh sách đầy đủ ở mục \"Variables Claude Code ignores in env\" của settings reference (https://code.claude.com/docs/en/env-vars).",
        },
      ],
    },
    {
      title: "Output style: đổi cách Claude trả lời",
      intro: "Output style là bộ chỉ dẫn về vai, giọng và định dạng trả lời, gửi kèm mọi request trong phiên. Nó là chỉ dẫn, không phải luật được ép.",
      table: {
        head: ["Cơ chế", "Đổi gì", "Hợp khi"],
        rows: [
          {
            cells: ["Output style", "Vai, giọng, độ dài và định dạng của mọi câu trả lời.", "Muốn cả phiên trả lời ngắn hơn, có giải thích, hoặc đổi vai."],
            why: "Style tuỳ biến bỏ phần chỉ dẫn kỹ thuật phần mềm có sẵn của system prompt, trừ khi đặt `keep-coding-instructions: true` (https://code.claude.com/docs/en/output-styles#how-output-styles-work).",
          },
          ["CLAUDE.md", "Claude biết gì về project: lệnh build, quy ước, cấu trúc.", "Cần kiến thức project luôn có mặt, style nào cũng vậy."],
          ["`--append-system-prompt`", "Nối thêm chữ vào cuối system prompt, không bỏ gì.", "Cần thêm một chỉ dẫn lúc khởi động, thường trong script."],
          ["Hook", "Chạy lệnh của bạn ở một sự kiện, không phụ thuộc Claude.", "Việc phải xảy ra mọi lần, như format sau mỗi lần sửa."],
        ],
      },
      points: [
        {
          t: "Ngoài Default có bốn style dựng sẵn: Proactive, Concise, Explanatory và Learning.",
          why: "Proactive làm ngay và tự quyết việc thường lệ; Concise nêu kết quả trước, bỏ dạo đầu; Explanatory thêm khối `Insight` giải thích lựa chọn; Learning để lại `TODO(human)` cho bạn tự viết (https://code.claude.com/docs/en/output-styles#built-in-output-styles). Proactive không đổi permission mode.",
        },
        {
          t: "`/output-style <tên>` hay `/config` đổi style và lưu vào `.claude/settings.local.json`; style mới áp từ tin nhắn sau.",
          why: "Muốn một style làm mặc định cho mọi project thì đặt `outputStyle` trong `~/.claude/settings.json`; file của project vẫn đè được giá trị này (https://code.claude.com/docs/en/output-styles#change-your-output-style).",
        },
        {
          t: "Style tuỳ biến là file Markdown có frontmatter, đặt ở `~/.claude/output-styles` hoặc `.claude/output-styles`.",
          why: "Tên file thành tên style nếu không đặt `name`. Terminal đọc file style lúc khởi động, nên sửa giữa phiên thì phải mở lại Claude Code (https://code.claude.com/docs/en/output-styles#create-a-custom-output-style).",
        },
        {
          t: "Style chỉ áp cho hội thoại chính và fork (bản tách của hội thoại); các subagent khác chạy system prompt riêng nên không bị đổi.",
          why: "Fork kế thừa cả hội thoại và system prompt của cha, còn subagent thường khởi động với prompt của chính nó (https://code.claude.com/docs/en/output-styles#how-output-styles-work).",
        },
      ],
    },
    {
      title: "Giao diện: status line, phím tắt, trợ năng",
      table: {
        head: ["Tính năng", "Bật hoặc chỉnh thế nào"],
        rows: [
          {
            cells: ["Status line", "`/statusline` sinh script; hoặc đặt key `statusLine` trỏ tới lệnh của bạn."],
            why: "Claude Code chạy lệnh với dữ liệu phiên dạng JSON qua stdin và in ra những gì lệnh xuất ra stdout (https://code.claude.com/docs/en/statusline).",
          },
          ["Phím tắt", "`/keybindings` mở `~/.claude/keybindings.json`; sửa xong áp ngay (https://code.claude.com/docs/en/keybindings)."],
          ["Terminal", "`/terminal-setup` chỉnh cấu hình của terminal đang dùng cho hợp với Claude Code (https://code.claude.com/docs/en/terminal-config)."],
          ["Fullscreen", "`/tui fullscreen` bật, `/tui default` quay về renderer cũ (https://code.claude.com/docs/en/fullscreen)."],
          {
            cells: ["Trợ năng", "`--ax-screen-reader` hoặc `\"axScreenReader\": true` trong user settings bật screen reader mode."],
            why: "Project settings không bật được chế độ này; có thêm `prefersReducedMotion` và theme cho người mù màu (https://code.claude.com/docs/en/accessibility).",
          },
          ["Voice", "`/voice` bật chế độ nói để nhập prompt; cần đăng nhập tài khoản claude.ai (https://code.claude.com/docs/en/voice-dictation)."],
        ],
      },
    },
    {
      title: "Gỡ lỗi cấu hình: lệnh nào cho thấy gì",
      intro: "Setting không có hiệu lực thường vì file không được nạp, nạp từ chỗ khác, hoặc bị file khác đè. Kiểm tra Claude Code đã nạp gì rồi mới sửa.",
      table: {
        head: ["Lệnh", "Cho thấy gì"],
        rows: [
          ["`/status`", "Dòng `Setting sources` liệt kê file đã nạp, kể cả managed."],
          {
            cells: ["`claude doctor`", "Chạy từ shell: tình trạng cài đặt và các mục settings bị loại."],
            why: "Lệnh này không mở phiên. `/doctor` trong phiên làm kiểm tra đầy đủ hơn và đề xuất cách sửa, hỏi trước khi áp. Khi `claude` không khởi động được thì dùng `claude doctor` (https://code.claude.com/docs/en/troubleshooting).",
          },
          ["`/context`", "Thứ đang chiếm context: system prompt, tool, MCP, memory file, skill."],
          ["`/permissions`, `/hooks`, `/mcp`", "Luật quyền đã gộp, hook đang chạy, MCP server và trạng thái kết nối."],
          ["`/debug` hoặc `claude --debug`", "Bật log debug; `--debug='mcp'` lọc theo nhóm (https://code.claude.com/docs/en/cli-reference)."],
          {
            cells: ["`claude --safe-mode`", "Mở phiên tắt CLAUDE.md, skill, plugin, hook, MCP; quyền và model vẫn chạy."],
            why: "Lỗi biến mất trong safe mode thì nguyên nhân là một tuỳ biến đã bị tắt. Một phần cấu hình managed vẫn bật trong safe mode (https://code.claude.com/docs/en/debug-your-config#test-against-a-clean-configuration).",
          },
          {
            cells: ["Cấu hình sạch", "`CLAUDE_CONFIG_DIR` trỏ thư mục mới kèm `--setting-sources user`, chạy trong thư mục rỗng."],
            why: "Lỗi hết thì chép dần file từ `~/.claude` sang để tìm thủ phạm. Lỗi còn thì nguyên nhân nằm ngoài cấu hình của bạn: managed hoặc biến môi trường (https://code.claude.com/docs/en/debug-your-config#test-against-a-clean-configuration).",
          },
        ],
      },
    },
    {
      title: "Triệu chứng hay gặp",
      table: {
        head: ["Triệu chứng", "Nguyên nhân", "Cách sửa"],
        rows: [
          ["Giá trị trong `settings.json` bị lờ đi.", "Tầng cao hơn, flag hoặc biến môi trường đặt cùng key.", "Xem `/status`, tìm tầng đè, sửa ở đó."],
          ["`permissions` hay `hooks` đặt toàn cục không chạy.", "Chúng nằm trong `~/.claude.json`, file trạng thái của app.", "Chuyển sang `~/.claude/settings.json`."],
          {
            cells: ["Key đã commit nhưng đồng đội không có.", "Key chỉ đọc từ tầng user hoặc managed, hoặc đang chờ trust.", "Xem cột Scope trong settings reference."],
            why: "`permissions.allow`, `permissions.additionalDirectories`, `extraKnownMarketplaces` và phần lớn `env` chỉ áp sau khi mỗi người trust thư mục; luật `deny` và `ask` áp ngay (https://code.claude.com/docs/en/settings).",
          },
          {
            cells: ["`defaultMode` là `auto` trong project nhưng không áp.", "Project và local không bật được `auto` hay `bypassPermissions`.", "Đặt ở user settings hoặc dùng `--permission-mode`."],
            why: "Hai giá trị này chỉ có hiệu lực từ user settings, managed settings hoặc flag `--permission-mode` cho một phiên. Nhờ vậy một repo clone về không tự bật được chế độ chạy mà không hỏi (https://code.claude.com/docs/en/settings).",
          },
          ["Model chọn bằng `/model` mất ở phiên sau.", "`~/.claude/settings.json` không ghi được, ví dụ do tool khác sinh ra.", "Sửa ở tool sinh file hoặc thay bằng file ghi được."],
          ["Mở phiên thì hiện Settings Error.", "File có comment, dấu phẩy thừa hoặc giá trị sai kiểu.", "Sửa JSON rồi chạy `claude doctor` xem chi tiết."],
        ],
      },
    },
    {
      title: "Lỗi không thuộc cấu hình: tra trang nào",
      intro: "Không phải lỗi nào cũng do settings. Trang troubleshooting chính thức có bảng chuyển hướng theo triệu chứng; các nhóm chính như sau.",
      table: {
        head: ["Triệu chứng", "Tra ở đâu"],
        rows: [
          ["`API Error: 5xx`, `529 Overloaded`, `429`, `model not found`.", "Trang error reference: https://code.claude.com/docs/en/errors."],
          ["CPU hay bộ nhớ cao, treo, tìm file không ra.", "Trang troubleshooting: https://code.claude.com/docs/en/troubleshooting."],
          ["`command not found`, đăng nhập lặp, lỗi OAuth.", "Topic \"Cài, đăng nhập & nơi chạy Claude Code\"."],
          {
            cells: ["Không rõ thuộc nhóm nào.", "Chạy `/doctor`; vẫn kẹt thì báo bằng `/feedback`."],
            why: "`/doctor` kiểm tra cài đặt, settings, phần mở rộng và mức dùng context, rồi đề xuất cách sửa và hỏi trước khi áp. `/feedback` gửi báo lỗi thẳng tới Anthropic (https://code.claude.com/docs/en/troubleshooting).",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Setting không có hiệu lực thì chạy `/status` trước để biết file nào đã nạp, rồi mới sửa.",
      why: "Phần lớn trường hợp là key bị tầng khác đè hoặc file không nạp, không phải lỗi của Claude Code (https://code.claude.com/docs/en/debug-your-config).",
    },
    {
      t: "Thử key mới trong `.claude/settings.local.json`, chạy ổn rồi mới chuyển sang `.claude/settings.json` để commit.",
      why: "File local đè file shared và nằm ngoài git, nên thử sai không ảnh hưởng ai.",
    },
  ],
  cards: [
    [
      "Team đặt `spinnerTipsEnabled: true` trong `.claude/settings.json`. Bạn muốn tắt chỉ cho mình trong project đó, đặt ở đâu?",
      "Đặt `false` trong `.claude/settings.local.json` của project, vì project local đứng trên shared project.",
    ],
    [
      "User settings và project settings cùng có `permissions.allow`. Claude Code dùng danh sách nào?",
      "Cả hai: key dạng list được gộp qua các tầng thay vì tầng cao đè tầng thấp.",
    ],
    [
      "Output style khác CLAUDE.md ở đâu?",
      "Output style đổi vai, giọng và định dạng trả lời cả phiên; CLAUDE.md cho Claude biết về project. Cả hai đều là chỉ dẫn, không ép được.",
    ],
  ],
});
