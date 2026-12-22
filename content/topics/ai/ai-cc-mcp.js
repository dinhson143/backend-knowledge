BK.topic({
  id: "ai-cc-mcp",
  track: "ai",
  section: "ai-claude-code",
  title: "MCP: nối Claude với hệ thống ngoài",
  goal: "Nối Claude Code với hệ thống ngoài qua MCP, chọn đúng scope và kiểm soát quyền",
  needs: ["ai-cc-agent-loop"],
  tldr: {
    t: "**MCP** (Model Context Protocol) là giao thức mở cho Claude dùng tool và dữ liệu ngoài. Bạn khai báo server theo scope; Claude Code tự kết nối và nạp schema tool khi cần.",
    why: "Claude Code đóng vai MCP host: nó tạo một MCP client cho mỗi server và đưa tool của server vào vòng lặp agent như tool có sẵn (https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture). Tool search bật mặc định nên lúc khởi động chỉ tên tool và server instructions vào context (https://code.claude.com/docs/en/mcp).",
  },
  story: {
    problem: "Bạn liên tục copy log từ Sentry và ticket từ Jira dán vào chat, vì Claude không nhìn thấy các hệ thống đó.",
    idea: "Thêm MCP server của Sentry và Jira; Claude tự đọc lỗi, tự tìm ticket bằng tool của server.",
    tradeoff: "Mỗi server là code bên thứ ba có quyền thật và tốn context; server đọc nội dung ngoài mở đường cho prompt injection.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-mcp.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một tool MCP đi từ cấu hình tới kết quả\": đọc cấu hình, kết nối, lấy danh sách tool, nạp schema, kiểm tra quyền, server làm việc, giới hạn output.",
      source: "https://code.claude.com/docs/en/mcp",
    },
  ],
  sections: [
    {
      title: "Ba vai và ba primitive",
      intro: "MCP tách app AI khỏi hệ thống ngoài bằng ba vai. Server mở ra ba loại năng lực, gọi là primitive, và mỗi loại có người điều khiển khác nhau.",
      table: {
        head: ["Thành phần", "Là gì", "Trong Claude Code"],
        rows: [
          {
            cells: ["Host", "App AI điều phối các kết nối MCP.", "Chính Claude Code, hoặc Claude Desktop, VS Code."],
            why: "Host tạo một MCP client cho mỗi server; mỗi client giữ một kết nối riêng tới đúng một server (https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture). Vì vậy một server lỗi không kéo các server khác xuống theo.",
          },
          ["Client", "Thành phần trong host giữ kết nối tới một server.", "Bạn không cấu hình client; Claude Code tự tạo."],
          ["Server", "Chương trình cung cấp tool, dữ liệu, prompt.", "Process trên máy bạn (stdio) hoặc dịch vụ từ xa (HTTP)."],
          {
            cells: ["Tool", "Hàm thực thi có input schema, model quyết định gọi.", "Claude gọi khi việc khớp mô tả tool."],
            why: "Client lấy danh sách bằng `tools/list` và gọi bằng `tools/call` theo JSON-RPC 2.0 (https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture). Claude Code đặt tên tool dạng `mcp__<server>__<tool>`, nên luật quyền nhắm được từng server (https://code.claude.com/docs/en/permissions).",
          },
          {
            cells: ["Resource", "Dữ liệu đọc được qua URI, như file hay bản ghi.", "Gõ `@server:protocol://path` để đính resource vào prompt."],
            why: "Gõ `@` thì resource của mọi server hiện chung với file trong menu gợi ý, ví dụ `@github:issue://123` (https://code.claude.com/docs/en/mcp). Ở chế độ `claude -p`, chuỗi `@` trỏ tới resource chỉ là chữ thường, nội dung không được nạp.",
          },
          {
            cells: ["Prompt", "Mẫu prompt dùng lại, có thể nhận đối số.", "Hiện thành lệnh `/mcp__<server>__<prompt>` trong menu `/`."],
            why: "Menu `/` hiện prompt dạng `/servername:promptname (MCP)`; đối số viết sau tên, cách nhau bằng dấu cách, ví dụ `/mcp__github__pr_review 456` (https://code.claude.com/docs/en/mcp).",
          },
        ],
      },
    },
    {
      title: "Transport: stdio hay HTTP",
      intro: "Transport là kênh chở message giữa client và server. Chọn theo nơi server chạy, không theo loại tool.",
      table: {
        head: ["Transport", "Server chạy ở đâu", "Xác thực", "Chọn khi"],
        rows: [
          {
            cells: ["stdio", "Process con trên máy bạn, nói qua stdin và stdout.", "Biến môi trường truyền bằng `--env`.", "Tool cần đọc file, chạy CLI hoặc vào mạng nội bộ từ máy bạn."],
            why: "Claude Code khởi động process bằng lệnh sau dấu `--`; thiếu `--` thì Claude Code hiểu nhầm flag của server là flag của chính nó (https://code.claude.com/docs/en/mcp). Server stdio thường chỉ phục vụ một client (https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture).",
          },
          {
            cells: ["HTTP (Streamable HTTP)", "Dịch vụ từ xa, một server phục vụ nhiều client.", "OAuth, hoặc header như `Authorization`.", "Dịch vụ SaaS hay server dùng chung cho cả nhóm."],
            why: "Streamable HTTP dùng POST cho message từ client và SSE khi cần stream; MCP khuyên lấy token bằng OAuth (https://modelcontextprotocol.io/docs/2026-07-28/learn/architecture). Trang MCP của Claude Code gọi đây là lựa chọn nên dùng cho server từ xa (https://code.claude.com/docs/en/mcp).",
          },
          {
            cells: ["SSE", "Dịch vụ từ xa theo kiểu cũ.", "Như HTTP.", "Chỉ khi server chưa hỗ trợ HTTP."],
            why: "Tài liệu Claude Code ghi SSE đã deprecated và khuyên dùng HTTP nếu server có (https://code.claude.com/docs/en/mcp).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: thêm server từ shell",
      intro: "Tên server chỉ gồm chữ, số, gạch ngang và gạch dưới. Thêm `--scope` để chọn nơi lưu; không ghi thì là local.",
      code: {
        lang: "bash",
        lines: [
          ["claude mcp add --transport http sentry https://mcp.sentry.dev/mcp", "server từ xa; đăng nhập sau trong /mcp"],
          ["claude mcp add --transport http api https://api.example.com/mcp \\", "server nhận token cố định qua header"],
          "  --header \"Authorization: Bearer $API_TOKEN\"",
          ["claude mcp add --transport stdio --env DB_URL=$DB_URL db \\", "mọi flag của Claude Code đứng trước tên server"],
          ["  -- npx -y @example/db-mcp-server --readonly", "sau `--` là lệnh chạy server"],
          ["claude mcp add --scope project --transport http docs https://docs.example.com/mcp", "ghi vào .mcp.json để commit"],
          ["claude mcp list", "xem server và trạng thái; get, remove để sửa"],
        ],
      },
    },
    {
      title: "Scope: server nằm ở đâu, ai thấy",
      intro: "Scope quyết định file lưu cấu hình và ai dùng được server. Hai scope trùng tên server thì Claude Code dùng nguyên entry của scope cao hơn.",
      table: {
        head: ["Scope", "Lưu ở", "Ai thấy", "Dùng cho"],
        rows: [
          {
            cells: ["Local (mặc định)", "`~/.claude.json`, dưới đường dẫn project.", "Chỉ bạn, trong project này.", "Thử server, hoặc server có secret riêng."],
            why: "Thứ tự ưu tiên là local, project, user, plugin, rồi connector của claude.ai; entry được lấy nguyên khối, không gộp field giữa các scope (https://code.claude.com/docs/en/mcp).",
          },
          {
            cells: ["Project", "`.mcp.json` ở gốc repo.", "Cả nhóm, qua git.", "Server mà mọi người làm repo đều cần."],
            why: "Vì file đi theo repo, phiên tương tác hỏi bạn duyệt trước khi dùng server trong `.mcp.json`; `claude mcp reset-project-choices` xoá các lựa chọn đã duyệt (https://code.claude.com/docs/en/mcp). Nhờ vậy, một repo vừa clone về không tự chạy được server của nó khi bạn chưa duyệt.",
          },
          ["User", "`~/.claude.json`, phần chung.", "Chỉ bạn, mọi project.", "Server cá nhân dùng ở mọi repo."],
          {
            cells: ["Plugin", "`.mcp.json` hoặc `plugin.json` của plugin.", "Ai bật plugin.", "Phân phối server kèm skill và hook."],
            why: "Server của plugin tự chạy khi plugin bật và mất khi gỡ plugin; tên tool có dạng `mcp__plugin_<plugin>_<server>__<tool>` (https://code.claude.com/docs/en/mcp). Cách đóng gói server vào plugin nằm ở bài Plugin & marketplace.",
          },
          {
            cells: ["Managed", "`managed-mcp.json` hoặc `managedMcpServers`.", "Mọi user trên máy tổ chức quản lý.", "Tổ chức cấp hoặc khoá danh sách server."],
            why: "Server trong `managedMcpServers` đứng trên mọi scope cùng tên (https://code.claude.com/docs/en/managed-mcp). Cơ chế chặn và cho phép nằm ở mục \"Tổ chức kiểm soát server\" bên dưới.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: .mcp.json dùng chung, không lộ secret",
      intro: "File này commit được vì token đọc từ biến môi trường của từng người. Cú pháp `${VAR:-mặc-định}` cho giá trị dự phòng.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"mcpServers\": {",
          "    \"api-server\": {",
          "      \"type\": \"http\",",
          ["      \"url\": \"${API_BASE_URL:-https://api.example.com}/mcp\",", "không đặt API_BASE_URL thì dùng URL sau :-"],
          ["      \"headers\": { \"Authorization\": \"Bearer ${API_KEY}\" }", "mỗi người tự đặt API_KEY"],
          "    },",
          "    \"db\": {",
          "      \"type\": \"stdio\",",
          "      \"command\": \"npx\",",
          "      \"args\": [\"-y\", \"@example/db-mcp-server\"],",
          ["      \"env\": { \"DB_URL\": \"${DB_URL}\" }", "mở rộng được trong command, args, env, url, headers"],
          "    }",
          "  }",
          "}",
        ],
      },
    },
    {
      title: "Một tool MCP đi từ cấu hình tới kết quả",
      intro: "Bảy bước dưới đây khớp số trên sơ đồ. Bước 1 đến 3 chạy lúc mở phiên; bước 4 đến 7 chạy mỗi lần Claude dùng tool.",
      flow: true,
      points: [
        {
          t: "**Đọc cấu hình** — lúc khởi động, Claude Code gom server từ managed, local, project, user và plugin; trùng tên thì scope cao hơn thắng.",
          why: "Server project trong `.mcp.json` cần bạn duyệt ở phiên tương tác; với `claude -p` và Agent SDK chúng nạp không hỏi, nên chặn bằng `disabledMcpjsonServers` hoặc `--strict-mcp-config` nếu cần (https://code.claude.com/docs/en/mcp).",
        },
        {
          t: "**Kết nối từng server** — mỗi server có một client riêng: stdio thì chạy process, HTTP thì gọi URL kèm token OAuth hoặc header.",
          why: "Thời gian chờ khởi động server chỉnh bằng biến `MCP_TIMEOUT`, ví dụ `MCP_TIMEOUT=10000 claude` cho 10 giây (https://code.claude.com/docs/en/mcp). Server lỗi vẫn hiện trạng thái trong `/mcp`, và Claude được báo server nào không kết nối được.",
        },
        {
          t: "**Lấy danh sách tool** — server trả tên, mô tả và input schema; với tool search, chỉ tên tool và server instructions vào context.",
          why: "Tool search bật mặc định nên thêm server ít tốn context, và Claude Code không đặt trần số tool mỗi server (https://code.claude.com/docs/en/mcp). Server báo `list_changed` thì phiên tương tác tự lấy lại danh sách.",
        },
        {
          t: "**Nạp schema khi cần** — Claude tìm qua tool search, và chỉ tool khớp việc mới được nạp schema đầy đủ vào context.",
          why: "Claude chọn tool theo tên và mô tả, nên server có mô tả rõ được chọn đúng hơn (https://code.claude.com/docs/en/mcp). Mô tả tool dài bị cắt theo giới hạn ký tự; viết ý quan trọng ở đầu.",
        },
        {
          t: "**Kiểm tra quyền rồi gọi** — Claude gọi `mcp__<server>__<tool>`; luật allow, ask, deny duyệt trước, sau đó client gửi `tools/call` tới server.",
          why: "Luật `mcp__github` hoặc `mcp__github__*` khớp mọi tool của server `github`, còn tên đầy đủ khớp một tool (https://code.claude.com/docs/en/permissions). Cách viết luật và permission mode ở bài Quyền & permission mode.",
        },
        {
          t: "**Server làm việc thật** — server gọi DB, API hay hệ thống ngoài bằng credential của chính nó, rồi trả nội dung về client.",
          why: "Claude Code không thấy server làm gì bên trong, chỉ thấy kết quả. Vì vậy quyền thật của một tool do credential cấp cho server quyết định; cấp token chỉ đọc khi tool chỉ cần đọc.",
        },
        {
          t: "**Giới hạn output** — kết quả quá lớn bị cảnh báo, hoặc được lưu ra file và thay bằng đường dẫn, trước khi vào context.",
          why: "Claude Code cảnh báo khi output một tool vượt 10.000 token; trần mặc định là 25.000 token, chỉnh bằng `MAX_MCP_OUTPUT_TOKENS` (https://code.claude.com/docs/en/mcp). Kết quả văn bản dài hơn 50.000 ký tự được lưu ra file, trừ khi tool tự khai báo ngưỡng cao hơn.",
        },
      ],
    },
    {
      title: "Giữ context gọn khi có nhiều server",
      points: [
        {
          t: "**Tool search mặc định bật** — định nghĩa tool MCP chỉ được nạp khi cần; biến `ENABLE_TOOL_SEARCH` đổi cách làm này.",
          why: "Giá trị `auto` chỉ bật tool search khi định nghĩa tool chiếm từ 10% context window, `auto:5` đổi ngưỡng thành 5%, còn `false` nạp hết từ đầu (https://code.claude.com/docs/en/mcp). Với model đời cũ không hỗ trợ tool search, Claude Code nạp hết tool từ đầu.",
        },
        {
          t: "**`alwaysLoad` cho tool dùng mỗi lượt** — đặt `true` trong entry của server để tool luôn có sẵn, không qua bước tìm.",
          why: "Mỗi tool nạp sẵn chiếm context suốt phiên, nên tài liệu khuyên chỉ dùng cho vài tool Claude cần ở mọi lượt (https://code.claude.com/docs/en/mcp).",
        },
        {
          t: "**Tắt server không dùng** — tắt trong `/mcp`; lệnh `/context` cho thấy mỗi tool MCP đã nạp tốn bao nhiêu token.",
          why: "Server đang nối vẫn đưa tên tool và server instructions vào context dù bạn không dùng (https://code.claude.com/docs/en/best-practices). Bức tranh context của cả phiên ở bài Context, model & chi phí phiên.",
        },
      ],
    },
    {
      title: "Xác thực và an toàn",
      points: [
        {
          t: "**OAuth qua `/mcp`** — chọn server, đăng nhập trên trình duyệt; Claude Code lưu token an toàn và tự làm mới.",
          why: "Từ shell dùng `claude mcp login <tên>` và `claude mcp logout <tên>` (https://code.claude.com/docs/en/mcp). Xoá server chỉ xoá token trên máy, không thu hồi token; muốn thu hồi thì logout trước.",
        },
        {
          t: "**Header sinh lúc kết nối** — `headersHelper` chạy một lệnh để lấy token ngắn hạn, ví dụ từ SSO nội bộ.",
          why: "Claude Code chạy helper mỗi lần kết nối và không cache kết quả (https://code.claude.com/docs/en/mcp). Helper khai báo trong project chỉ chạy sau khi bạn chấp nhận hộp thoại tin cậy thư mục, vì nó là lệnh shell bất kỳ.",
        },
        {
          t: "**Chỉ nối server bạn tin** — server đọc nội dung từ bên ngoài, như trang web hay issue, có thể mang prompt injection vào phiên.",
          why: "Tài liệu Claude Code yêu cầu kiểm tra độ tin cậy của từng server trước khi nối (https://code.claude.com/docs/en/mcp). Anthropic duyệt connector trong Anthropic Directory theo tiêu chí niêm yết nhưng không audit bảo mật server nào (https://code.claude.com/docs/en/managed-mcp). Cách phòng chung ở bài Bảo mật agent: prompt injection.",
        },
        {
          t: "**Server hỏi lại bạn giữa chừng** — server dùng elicitation để xin thêm thông tin; Claude Code hiện hộp thoại và chuyển câu trả lời về server.",
          why: "Bạn không cần cấu hình gì: hộp thoại tự hiện khi server yêu cầu (https://code.claude.com/docs/en/mcp). Muốn tự trả lời không cần người thì dùng hook `Elicitation`, xem bài Hook: ép luật bằng code.",
        },
      ],
    },
    {
      title: "Tổ chức kiểm soát server",
      intro: "Mặc định ai chạy Claude Code cũng nối được server tuỳ ý. Ba cơ chế dưới đây cho admin thu hẹp hoặc cấp sẵn danh sách.",
      table: {
        head: ["Cơ chế", "Làm gì", "Đặt ở"],
        rows: [
          {
            cells: ["`managed-mcp.json`", "Độc quyền: chỉ server trong file được chạy, user không thêm được.", "Đường dẫn hệ thống, cần quyền admin."],
            why: "Đường dẫn là `/Library/Application Support/ClaudeCode/` trên macOS, `/etc/claude-code/` trên Linux, `C:\\Program Files\\ClaudeCode\\` trên Windows; file rỗng `{\"mcpServers\": {}}` tắt MCP (https://code.claude.com/docs/en/managed-mcp). Mọi user đọc được file, nên đừng để secret trong `env`.",
          },
          {
            cells: ["`managedMcpServers`", "Cấp sẵn server HTTP cho mọi user, user vẫn giữ server riêng.", "Managed settings."],
            why: "Entry chỉ nhận `type` là `http` hoặc `sse`, URL `https://` và không có `${VAR}` (https://code.claude.com/docs/en/managed-mcp). User không xoá được, nhưng tự tắt được trong `/mcp`.",
          },
          {
            cells: ["`allowedMcpServers`, `deniedMcpServers`", "Lọc server theo `serverUrl`, `serverCommand` hoặc `serverName`.", "Managed settings, kèm `allowManagedMcpServersOnly`."],
            why: "Denylist luôn thắng allowlist (https://code.claude.com/docs/en/managed-mcp). `serverName` chỉ là nhãn user tự đặt nên không phải biện pháp bảo mật; muốn chặn thật thì khớp theo URL hoặc lệnh. Cách triển khai cho cả tổ chức ở bài Triển khai Claude Code cho tổ chức.",
          },
        ],
      },
    },
    {
      title: "MCP ngoài Claude Code",
      table: {
        head: ["Cách", "Làm gì", "Giới hạn"],
        rows: [
          {
            cells: ["`claude mcp serve`", "Biến Claude Code thành MCP server stdio cho app khác gọi.", "Client gọi phải tự hỏi người dùng trước mỗi tool call."],
            why: "Server này chỉ mở tool của Claude Code ra ngoài, nên việc xác nhận từng tool call do client lo (https://code.claude.com/docs/en/mcp). Ví dụ: thêm `claude` với args `mcp serve` vào `claude_desktop_config.json`.",
          },
          {
            cells: ["MCP connector (Messages API)", "API tự nối server từ xa, không cần bạn viết MCP client.", "Chỉ hỗ trợ tool call; server phải truy cập được qua HTTP công khai."],
            why: "Request khai báo `mcp_servers` và một `mcp_toolset` trong `tools`, kèm beta header (https://platform.claude.com/docs/en/agents-and-tools/mcp-connector). Server stdio, resource và prompt cần bạn tự giữ kết nối bằng MCP SDK. Bên gọi tự lấy và làm mới token OAuth rồi truyền vào `authorization_token`.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: MCP connector trong Messages API",
      intro: "Body gửi tới `POST /v1/messages`, kèm header `anthropic-beta`. Tên beta header và model id đổi theo thời gian; tra trang MCP connector trước khi dùng.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"claude-opus-5-5\",", "đổi theo thời gian; tra bằng Models API"],
          "  \"max_tokens\": 1000,",
          "  \"messages\": [{ \"role\": \"user\", \"content\": \"Có ticket nào đang chặn release?\" }],",
          "  \"mcp_servers\": [",
          ["    { \"type\": \"url\", \"url\": \"https://mcp.example.com/mcp\",", "chỉ server từ xa"],
          ["      \"name\": \"tracker\", \"authorization_token\": \"TOKEN\" }", "bạn tự lấy token OAuth"],
          "  ],",
          ["  \"tools\": [{ \"type\": \"mcp_toolset\", \"mcp_server_name\": \"tracker\" }]", "có thể bật, tắt từng tool trong toolset"],
          "}",
        ],
      },
    },
    {
      title: "MCP, CLI hay skill",
      table: {
        head: ["Bạn cần", "Dùng", "Vì sao"],
        rows: [
          {
            cells: ["Làm việc với hệ thống đã có CLI, như `gh`", "CLI qua Bash", "Claude dùng CLI quen thuộc mà không thêm server nào."],
            why: "Tài liệu best practices ghi: hệ thống có CLI thì đó thường là đường vào dễ nhất; CLI lạ thì chỉ Claude tới `--help` (https://code.claude.com/docs/en/best-practices). CLI không đưa định nghĩa tool vào context khi không dùng.",
          },
          {
            cells: ["Hệ thống không có CLI, hoặc cần OAuth theo từng user", "MCP server", "Server lo kết nối và xác thực, Claude có tool chuyên dụng."],
            why: "Trang Extend Claude Code xếp MCP cho dữ liệu và hành động ở hệ thống ngoài, ví dụ truy vấn DB, gửi Slack, điều khiển trình duyệt (https://code.claude.com/docs/en/features-overview).",
          },
          {
            cells: ["Dạy Claude dùng hệ thống đó đúng cách", "Skill kèm MCP", "MCP cho kết nối; skill cho schema, quy ước và quy trình."],
            why: "Skill chứa kiến thức như schema DB và mẫu truy vấn, còn MCP chỉ cho tool (https://code.claude.com/docs/en/features-overview). So sánh đủ các cơ chế ở bài Chọn cơ chế mở rộng nào.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Câu hỏi tình huống hay gặp: server cả nhóm cần thì đặt scope project trong `.mcp.json`, token để trong biến môi trường.",
      why: "Commit `.mcp.json` chia sẻ cấu hình qua git, còn `${VAR}` giữ secret ngoài repo (https://code.claude.com/docs/en/mcp). Server có secret riêng của bạn thì để scope local.",
    },
    {
      t: "Server không hiện tool: mở `/mcp` xem trạng thái, rồi chạy `claude --debug=mcp` đọc log kết nối.",
      why: "Lỗi hay gặp là thiếu `--` trước lệnh stdio, sai đường dẫn lệnh, hoặc server project chưa được duyệt (https://code.claude.com/docs/en/mcp).",
    },
  ],
  cards: [
    [
      "Hai người cùng repo thấy server `db` khác nhau. Vì sao?",
      "Một người có server `db` ở scope local. Local đứng trên project, và entry được lấy nguyên khối, không gộp với `.mcp.json`.",
    ],
    [
      "Nối 15 server nhưng context gần như không tăng. Cơ chế nào?",
      "Tool search: lúc khởi động chỉ tên tool vào context; schema đầy đủ chỉ nạp khi Claude cần tool đó.",
    ],
    [
      "Cần gọi tool MCP từ app riêng qua Messages API, server chạy stdio trên máy. Dùng MCP connector được không?",
      "Không. MCP connector chỉ nối server HTTP công khai và chỉ hỗ trợ tool call; server stdio cần MCP client tự viết bằng SDK.",
    ],
  ],
});
