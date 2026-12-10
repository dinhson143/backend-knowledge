BK.topic({
  id: "ai-cc-setup",
  track: "ai",
  section: "ai-claude-code",
  title: "Cài, đăng nhập & nơi chạy Claude Code",
  goal: "Cài, đăng nhập Claude Code và chọn đúng nơi chạy cho từng việc",
  needs: [],
  tldr: {
    t: "Cài bản native, chạy `claude` rồi đăng nhập bằng gói Claude, Console hoặc cloud provider. Mọi surface dùng chung một engine, chỉ khác ở chỗ code chạy trên máy bạn hay trên cloud.",
    why: "Docs nói Claude Code chạy cùng một engine ở mọi nơi, mỗi surface hợp một kiểu làm việc (https://code.claude.com/docs/en/platforms). Vì vậy khi chọn surface, hỏi trước \"code và file nằm ở đâu\". Phiên local thấy file, MCP server và tool trên máy bạn; phiên cloud chỉ thấy bản clone mới của repo.",
  },
  story: {
    problem: "Cài bằng `sudo npm` nên không tự cập nhật được; shell còn `ANTHROPIC_API_KEY` của org cũ nên request lỗi dù có gói Max.",
    idea: "Cài bằng trình cài native, hiểu thứ tự Claude Code chọn credential và dùng `/status`, `claude doctor` để biết nó đang dùng gì.",
    tradeoff: "Kênh mặc định `latest` nhận bản mới ngay nên có lúc dính lỗi mới; kênh `stable` ổn hơn nhưng chậm khoảng một tuần.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-setup.svg",
      caption: "Năm bước đánh số khớp mục \"Từ lúc cài tới request đầu tiên\" (cài, đăng nhập, lưu credential, chọn credential, tự cập nhật), còn dải dưới là ba nơi phiên có thể chạy.",
      source: "https://code.claude.com/docs/en/authentication",
    },
  ],
  sections: [
    {
      title: "Từ lúc cài tới request đầu tiên",
      intro: "Năm bước khớp số trên sơ đồ. Bước 1 tới 3 làm một lần trên mỗi máy; bước 4 xảy ra ở mọi request; bước 5 chạy nền.",
      flow: true,
      points: [
        {
          t: "**Cài bản native** — chạy script cài cho hệ điều hành; binary nằm ở `~/.local/bin/claude`, trên Windows là `%USERPROFILE%\\.local\\bin\\claude.exe`.",
          why: "Docs gọi cách cài native là cách khuyên dùng vì nó tự cập nhật nền (https://code.claude.com/docs/en/setup). Cài xong, mở terminal mới rồi chạy `claude --version`. Nếu báo không tìm thấy lệnh thì thư mục cài chưa nằm trong PATH: installer chỉ in cách sửa chứ không tự sửa PATH (https://code.claude.com/docs/en/troubleshoot-install). Yêu cầu tối thiểu gồm macOS 13, Windows 10 1809, Ubuntu 20.04, Debian 10 hoặc Alpine 3.19, RAM 4 GB và có Internet.",
          note: "Windows native: có Git for Windows thì Bash tool chạy qua Git Bash, không có thì Claude Code chạy lệnh bằng PowerShell tool. Sandbox chỉ có khi chạy trong WSL 2.",
        },
        {
          t: "**Chạy `claude` và đăng nhập** — mở terminal trong thư mục dự án, chạy `claude`; lần đầu nó mở trình duyệt để bạn đăng nhập.",
          why: "Cần gói Pro, Max, Ultra, Team, Enterprise hoặc tài khoản Console; gói Free của claude.ai không có Claude Code (https://code.claude.com/docs/en/setup). Nếu trình duyệt không tự mở, bấm `c` để chép URL đăng nhập; nếu trình duyệt hiện một mã, dán mã đó vào terminal (https://code.claude.com/docs/en/authentication). Dùng Amazon Bedrock, Google Cloud Agent Platform hay Microsoft Foundry thì đặt biến môi trường của provider trước khi chạy, không cần đăng nhập Anthropic.",
        },
        {
          t: "**Lưu credential** — Claude Code cất đăng nhập vào Keychain trên macOS, hoặc vào `~/.claude/.credentials.json` trên Linux và Windows.",
          why: "Trên Linux file này có mode `0600`; trên Windows nó thừa hưởng quyền của thư mục user (https://code.claude.com/docs/en/authentication). Biến `CLAUDE_CONFIG_DIR` đổi thư mục chứa credential, settings và lịch sử, nên alias `CLAUDE_CONFIG_DIR=~/.claude-work claude` giữ tài khoản công việc tách khỏi tài khoản cá nhân. `/logout` xoá đăng nhập, lần chạy sau sẽ hỏi đăng nhập lại.",
        },
        {
          t: "**Chọn credential cho mỗi request** — có nhiều credential thì Claude Code dùng nguồn có thứ tự ưu tiên cao nhất; `/status` cho biết nguồn đang dùng.",
          why: "Thứ tự này cố định, nên một biến môi trường cũ trong shell có thể thắng đăng nhập gói Claude mà bạn không để ý (https://code.claude.com/docs/en/authentication). Khi có cả đăng nhập và API key, `/status` đánh dấu credential không được dùng.",
        },
        {
          t: "**Tự cập nhật nền** — bản native kiểm tra bản mới khi khởi động và định kỳ, tải nền, dùng bản mới ở lần mở sau.",
          why: "Kênh mặc định `latest` nhận bản mới ngay; kênh `stable` thường cũ khoảng một tuần và bỏ qua bản có regression lớn (https://code.claude.com/docs/en/setup). `claude update` cập nhật ngay, còn `claude doctor` cho biết lần cập nhật gần nhất thành công hay hỏng. Homebrew, WinGet, apt, dnf và apk không tự cập nhật theo mặc định.",
        },
      ],
      table: {
        head: ["Ưu tiên", "Nguồn credential", "Dùng khi"],
        rows: [
          ["1", "Cloud provider, khi đặt `CLAUDE_CODE_USE_BEDROCK`, `CLAUDE_CODE_USE_VERTEX` hoặc `CLAUDE_CODE_USE_FOUNDRY`.", "Tổ chức gọi Claude qua tài khoản cloud của mình."],
          ["2", "`ANTHROPIC_AUTH_TOKEN`, gửi trong header `Authorization: Bearer`.", "Đi qua LLM gateway hoặc proxy xác thực bằng bearer token."],
          {
            cells: ["3", "`ANTHROPIC_API_KEY`, gửi trong header `X-Api-Key`.", "Gọi thẳng Anthropic API bằng key tạo trong Console."],
            why: "Ở chế độ tương tác, Claude Code hỏi duyệt key một lần rồi nhớ lựa chọn; với `-p`, key luôn được dùng nếu có (https://code.claude.com/docs/en/authentication). Key thuộc một org đã tắt hoặc hết hạn sẽ làm request lỗi dù bạn có gói Claude.",
          },
          ["4", "Script `apiKeyHelper` trong settings, in ra một key.", "Key xoay vòng, lấy từ vault theo từng lần."],
          {
            cells: ["5", "`CLAUDE_CODE_OAUTH_TOKEN`, token một năm do `claude setup-token` tạo.", "CI và script không mở được trình duyệt."],
            why: "Lệnh in token ra terminal và không lưu ở đâu cả; token cần gói Pro, Max, Ultra, Team hoặc Enterprise và không lập được phiên Remote Control (https://code.claude.com/docs/en/authentication). Chế độ `--bare` không đọc biến này, nên script dùng `--bare` phải xác thực bằng API key hoặc `apiKeyHelper`.",
          },
          {
            cells: ["6", "Profile Anthropic hoặc credential Workload Identity Federation.", "Đăng nhập bằng CLI `ant`, hoặc workload tự đổi danh tính lấy token."],
            why: "Workload Identity Federation cho một workload (ví dụ job CI) đổi token danh tính do nền tảng của nó cấp lấy quyền gọi API, không cần giữ key cố định. Profile do `ant auth login` tạo chỉ xếp ở bậc này khi được gọi tên qua `ANTHROPIC_PROFILE`; nếu không, nó xếp dưới đăng nhập `/login` (https://code.claude.com/docs/en/authentication).",
          },
          ["7", "Đăng nhập OAuth bằng `/login`.", "Mặc định cho người dùng gói Pro, Max, Ultra, Team, Enterprise."],
        ],
      },
    },
    {
      title: "Cách cài: chọn theo máy",
      intro: "Các cách cài khác nhau chủ yếu ở việc ai lo cập nhật: Claude Code tự làm, hay bạn chạy lệnh upgrade.",
      table: {
        head: ["Cách cài", "Lệnh", "Tự cập nhật"],
        rows: [
          {
            cells: ["Native (khuyên dùng)", "`curl -fsSL https://claude.ai/install.sh | bash` trên macOS, Linux, WSL; `irm https://claude.ai/install.ps1 | iex` trong PowerShell.", "Có, chạy nền."],
            why: "Script nhận thêm tham số kênh hoặc số phiên bản, ví dụ `bash -s stable`; kênh chọn lúc cài thành kênh mặc định khi cập nhật (https://code.claude.com/docs/en/setup). CMD có script riêng `install.cmd`.",
          },
          ["Homebrew", "`brew install --cask claude-code` cho kênh stable, hoặc cask `claude-code@latest`.", "Không; chạy `brew upgrade` với đúng tên cask."],
          ["WinGet", "`winget install Anthropic.ClaudeCode`.", "Không; chạy `winget upgrade Anthropic.ClaudeCode`."],
          ["apt, dnf, apk", "Thêm repo có chữ ký của Anthropic rồi cài gói `claude-code`.", "Không; cập nhật bằng lệnh upgrade của hệ thống."],
          {
            cells: ["npm", "`npm install -g @anthropic-ai/claude-code@latest`, cần Node.js 22 trở lên.", "Có, nếu thư mục global của npm ghi được."],
            why: "Gói npm kéo cùng binary native qua một optional dependency theo nền tảng; binary chạy không cần Node (https://code.claude.com/docs/en/setup). Đừng dùng `sudo npm install -g`: Claude Code tự cập nhật bằng npm không có `sudo`, nên bản cài cần `sudo` sẽ không tự cập nhật được.",
          },
        ],
      },
    },
    {
      title: "Ghim kênh cập nhật",
      intro: "Muốn ổn định hơn mà không bị hạ phiên bản, đặt kênh `stable` cùng phiên bản tối thiểu trong `~/.claude/settings.json` (https://code.claude.com/docs/en/setup).",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"autoUpdatesChannel\": \"stable\",", "mặc định là \"latest\""],
          ["  \"minimumVersion\": \"2.1.323\"", "số đầu dòng của claude --version"],
          "}",
        ],
      },
      points: [
        {
          t: "Chỉ đổi sang kênh `stable` có thể hạ bạn về bản cũ hơn bản đang chạy; `minimumVersion` chặn việc hạ đó.",
          why: "Auto-update và `claude update` từ chối cài bản thấp hơn `minimumVersion` (https://code.claude.com/docs/en/setup). Model mới ra có thể cần phiên bản mới hơn bản kênh stable đang phát, khi đó phải về kênh `latest`.",
        },
        {
          t: "`DISABLE_AUTOUPDATER=1` trong khối `env` chỉ tắt kiểm tra nền; `DISABLE_UPDATES` chặn cả `claude update` và `claude install`.",
          why: "Docs khuyên dùng `DISABLE_UPDATES` khi tổ chức tự phát hành Claude Code qua kênh riêng và cần mọi người ở đúng phiên bản được cấp (https://code.claude.com/docs/en/setup).",
        },
      ],
    },
    {
      title: "Gỡ lỗi khi cài hoặc đăng nhập hỏng",
      intro: "Lỗi lúc cài và đăng nhập thường rơi vào vài nhóm dưới đây (https://code.claude.com/docs/en/troubleshoot-install). Lỗi sau khi Claude Code đã chạy được thì xem trang Troubleshooting (https://code.claude.com/docs/en/troubleshooting).",
      table: {
        head: ["Triệu chứng", "Nguyên nhân thường gặp", "Cách sửa"],
        rows: [
          ["Terminal báo `command not found: claude`.", "Thư mục cài chưa có trong PATH, hoặc terminal được mở trước khi cài.", "Thêm `~/.local/bin` vào PATH trong file cấu hình shell, rồi mở terminal mới."],
          {
            cells: ["Đã cài VS Code extension nhưng terminal không có lệnh `claude`.", "Extension mang một bản CLI riêng và không thêm nó vào PATH.", "Cài bản standalone nếu bạn cần `claude` trong terminal."],
            why: "Bản CLI của extension nằm trong thư mục extension và chỉ phục vụ chat panel, nên `~/.local/bin/claude` không tồn tại (https://code.claude.com/docs/en/troubleshoot-install).",
          },
          ["Lệnh cài báo `syntax error near unexpected token '<'` hoặc `403`.", "Script cài trả về HTML: proxy chặn, hoặc vùng chưa được hỗ trợ.", "Đặt `HTTPS_PROXY`, `HTTP_PROXY` rồi chạy lại; xem danh sách quốc gia được hỗ trợ."],
          ["Có gói Claude mà request vẫn lỗi xác thực.", "`ANTHROPIC_API_KEY` còn trong shell nên thắng đăng nhập `/login`.", "Chạy `unset ANTHROPIC_API_KEY`, rồi `/status` để xem nguồn đang dùng."],
          {
            cells: ["Báo `Login expired`, hoặc `/status` ghi `Expired — log in again`.", "Đăng nhập đã hết hạn và không tự làm mới được.", "Chạy `/login` để đăng nhập lại."],
            why: "`claude auth status --text` in ra khoảng ngày đăng nhập hết hạn; dùng Claude Code không kéo dài hạn này (https://code.claude.com/docs/en/authentication). Phiên Remote Control sống lâu hơn đăng nhập sẽ mất kết nối, nên với phiên chạy không người trông hãy đăng nhập lại trước hạn.",
          },
          ["Footer hiện `Auto-update failed · Run claude doctor` màu đỏ.", "Lần cập nhật nền gần nhất bị hỏng.", "Chạy `claude update` trong shell; `claude doctor` cho chi tiết lỗi."],
        ],
      },
    },
    {
      title: "Surface: code chạy ở đâu",
      intro: "Mỗi surface là một cách mở cùng một engine. Đọc cột giữa trước: nó quyết định Claude thấy file và tool nào.",
      table: {
        head: ["Surface", "Code chạy trên", "Hợp với"],
        rows: [
          {
            cells: ["Terminal (CLI)", "Máy bạn.", "Đầy đủ tính năng nhất: script, Agent SDK, server từ xa, cloud provider."],
            why: "Scripting và Agent SDK chỉ có ở CLI (https://code.claude.com/docs/en/platforms). Chạy không tương tác bằng `-p` thuộc bài \"Chạy không tương tác: CLI & -p\".",
          },
          {
            cells: ["VS Code extension", "Máy bạn.", "Làm trong editor: diff ngay trong file, Claude thấy file và đoạn đang chọn."],
            why: "Extension mang sẵn một bản Claude Code nên chỉ cần đăng nhập; cần VS Code 1.94.0 trở lên, cài được cả trên Cursor (https://code.claude.com/docs/en/vs-code). Extension và CLI dùng chung một đăng nhập đã lưu.",
          },
          {
            cells: ["JetBrains plugin", "Máy bạn.", "IntelliJ, PyCharm, WebStorm và IDE JetBrains khác: diff trong IDE, chia sẻ selection và diagnostics."],
            why: "Plugin chạy lệnh `claude` trong terminal của IDE và không mang bản CLI riêng, nên phải cài CLI trước; từ terminal bên ngoài thì gõ `/ide` để nối với IDE (https://code.claude.com/docs/en/jetbrains).",
          },
          {
            cells: ["Desktop app", "Máy bạn, cloud, SSH hoặc WSL.", "Xem diff bằng giao diện, chạy nhiều phiên song song, preview app đang chạy."],
            why: "Desktop có cho macOS và Windows, bản Linux đang beta; mỗi phiên có thể chạy trong git worktree riêng (https://code.claude.com/docs/en/desktop).",
          },
          {
            cells: ["Web (claude.ai/code)", "VM cloud do Anthropic quản lý, mặc định.", "Việc dài, ít cần lái, chạy tiếp khi bạn gập máy."],
            why: "Phiên cloud clone repo từ GitHub. `claude --cloud \"...\"` tạo phiên cloud mới từ terminal; `claude --teleport` kéo phiên cloud về terminal, còn chiều đẩy phiên local lên cloud thì không có (https://code.claude.com/docs/en/claude-code-on-the-web).",
          },
          {
            cells: ["Mobile (app Claude, tab Code)", "Cloud, hoặc máy bạn qua Remote Control.", "Giao việc và theo dõi khi không ngồi ở máy."],
            why: "App Claude chỉ là client, không có app Claude Code riêng; cloud session và Remote Control đều nằm trong tab Code (https://code.claude.com/docs/en/mobile).",
          },
          {
            cells: ["Remote Control", "Máy bạn.", "Lái phiên local đang chạy từ điện thoại hoặc web, vẫn dùng tool của máy."],
            why: "Bắt đầu bằng `claude remote-control`, hoặc `/remote-control` trong phiên đang mở; máy phải bật và process `claude` phải chạy (https://code.claude.com/docs/en/remote-control). Phiên chỉ gửi HTTPS ra ngoài, không mở cổng nhận kết nối vào máy, và cần đăng nhập claude.ai: API key không dùng được.",
          },
        ],
      },
    },
    {
      title: "Tích hợp và tính năng đi kèm",
      intro: "Mỗi dòng nói tính năng làm gì và cần gì. Phần lớn cần đăng nhập claude.ai, không dùng được với API key hay cloud provider.",
      table: {
        head: ["Tính năng", "Làm gì", "Điều kiện chính"],
        rows: [
          {
            cells: ["Chrome", "Claude điều khiển Chrome hoặc Edge đã đăng nhập để test web app, đọc console.", "Extension Claude in Chrome và đăng nhập `/login`; bật bằng `claude --chrome` hoặc `/chrome`."],
            why: "Không chạy trong WSL; API key hay token từ `claude setup-token` đều làm Chrome bị tắt (https://code.claude.com/docs/en/chrome). Bật mặc định thì tool trình duyệt luôn nằm trong context.",
          },
          {
            cells: ["Computer use", "Claude mở app, click, gõ, chụp màn hình để dùng app native và simulator.", "CLI cần macOS 14 trở lên, phiên tương tác, và bật server `computer-use` trong `/mcp`."],
            why: "Claude thử MCP server, Bash, rồi Chrome trước; computer use là cách rộng và chậm nhất nên dùng sau cùng (https://code.claude.com/docs/en/computer-use). Desktop app hỗ trợ cả macOS và Windows.",
          },
          ["Claude Tag", "Gắn `@Claude` trong kênh Slack; việc chạy trong sandbox tạm, không trên máy bạn.", "Gói Team hoặc Enterprise; Owner ghép workspace Slack với tổ chức (https://claude.com/docs/claude-tag)."],
          ["Projects", "Một hội thoại điều phối nhiều phiên cloud song song cho một mảng việc.", "Đang public beta, có ở claude.ai/code và tab Code của Desktop (https://code.claude.com/docs/en/claude-projects)."],
          {
            cells: ["Chia sẻ session", "Gửi link để người khác đọc một phiên cloud hoặc Remote Control.", "Đọc lại phiên trước khi chia sẻ; đặt lại Private để thu hồi link."],
            why: "Người nhận thấy cả output lệnh, nội dung file Claude đã đọc và mọi key hay token xuất hiện trong đó (https://code.claude.com/docs/en/share-sessions).",
          },
          {
            cells: ["Artifact", "Claude đăng output thành trang web tương tác trên claude.ai, mặc định riêng tư.", "Gói Pro trở lên và đăng nhập claude.ai bằng `/login`."],
            why: "Phiên dùng API key, token của gateway hay credential cloud provider không đăng được artifact (https://code.claude.com/docs/en/artifacts).",
          },
          {
            cells: ["Deep link", "URL `claude-cli://open?repo=…&q=…` mở Claude Code ở đúng repo, prompt điền sẵn chưa gửi.", "Handler được đăng ký sau lần đầu bạn gửi prompt trong một phiên tương tác."],
            why: "Hợp để đặt trong runbook hay cảnh báo; phiên mở ra hiện cảnh báo `Prompt from an external link` để bạn đọc prompt trước khi Enter (https://code.claude.com/docs/en/deep-links).",
          },
        ],
      },
    },
    {
      title: "Cái gì dùng chung giữa các surface",
      points: [
        {
          t: "**Surface local dùng chung cấu hình** — CLI, VS Code, JetBrains và Desktop đọc cùng các file settings, `CLAUDE.md` của dự án và MCP server.",
          why: "Docs ghi cấu hình, project memory và MCP server dùng chung giữa các surface local (https://code.claude.com/docs/en/platforms). Các tầng settings và thứ tự ưu tiên thuộc bài \"Settings: các tầng & ưu tiên\".",
        },
        {
          t: "**Biến xác thực chỉ cho CLI** — `apiKeyHelper`, `ANTHROPIC_API_KEY`, `ANTHROPIC_AUTH_TOKEN` có tác dụng với CLI, VS Code extension, Agent SDK, GitHub Actions.",
          why: "Desktop và phiên cloud không gọi `apiKeyHelper` hay đọc các biến này mà dùng OAuth (https://code.claude.com/docs/en/authentication). Phiên cloud luôn dùng credential của gói, đặt API key trong môi trường cloud không đè được.",
        },
        {
          t: "**Cloud chỉ thấy file đã commit** — nó đọc `CLAUDE.md`, `.claude/settings.json` và `.mcp.json` của repo, không đọc `~/.claude` hay `.claude/settings.local.json` trên máy bạn.",
          why: "Phiên cloud bắt đầu từ một bản clone mới, nên file chỉ nằm trên máy bạn không có ở đó (https://code.claude.com/docs/en/cloud-environments). Hook, permission rule trong `.claude/settings.json` và server trong `.mcp.json` chỉ được nạp khi phiên có đúng một repo; thread trong Projects không nạp chúng. Muốn một skill, rule hay MCP server có trong phiên cloud thì commit nó vào `.claude/` hoặc `.mcp.json` của repo.",
        },
        {
          t: "**Remote Control khác phiên cloud** — Remote Control mở cửa sổ vào một phiên vẫn chạy trên máy bạn; `--cloud` tạo một phiên mới trên hạ tầng cloud.",
          why: "Docs nhấn mạnh hai cờ `--cloud` và `--remote-control` không liên quan nhau (https://code.claude.com/docs/en/claude-code-on-the-web). Nhầm hai thứ dẫn tới chọn sai: việc cần MCP nội bộ trên máy mà gửi lên cloud sẽ không có MCP đó.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Mới bắt đầu thì cài CLI và chạy trong thư mục dự án; không quen terminal thì dùng Desktop.",
      why: "Đây là gợi ý trực tiếp của trang Platforms (https://code.claude.com/docs/en/platforms). Ý tưởng chọn surface theo việc cũng có trong claude-howto (https://github.com/luongnv89/claude-howto/blob/main/09-advanced-features/README.md).",
    },
    {
      t: "Việc cần file và MCP trên máy thì dùng Remote Control; việc phải chạy tiếp khi gập laptop thì dùng phiên cloud.",
      why: "Remote Control cần máy bật và process `claude` còn chạy; phiên cloud chạy trên VM nên tiếp tục khi bạn ngắt kết nối (https://code.claude.com/docs/en/mobile).",
    },
  ],
  cards: [
    ["Bạn có gói Max nhưng Claude Code báo lỗi API key không hợp lệ. Kiểm tra gì trước?", "Xem shell có `ANTHROPIC_API_KEY` không: nó xếp trên đăng nhập `/login` trong thứ tự ưu tiên. `unset ANTHROPIC_API_KEY` rồi chạy `/status` để chắc Claude Code đã dùng đăng nhập gói."],
    ["Pipeline CI không mở được trình duyệt. Xác thực Claude Code bằng gì?", "Chạy `claude setup-token` để lấy OAuth token một năm rồi đặt vào `CLAUDE_CODE_OAUTH_TOKEN`, hoặc dùng `ANTHROPIC_API_KEY`. Chi tiết ở bài \"Claude Code trong CI & review PR\"."],
    ["Bạn thêm deny rule vào `~/.claude/settings.json`, nhưng phiên trên claude.ai/code vẫn không áp dụng. Vì sao?", "Phiên cloud chạy trên bản clone mới, không đọc file trên máy bạn. Commit rule vào `.claude/settings.json` của repo; thread trong Projects vẫn không nạp rule này."],
  ],
});
