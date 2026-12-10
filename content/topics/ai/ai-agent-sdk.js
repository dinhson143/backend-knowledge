BK.topic({
  id: "ai-agent-sdk",
  track: "ai",
  section: "ai-agents",
  title: "Claude Agent SDK",
  goal: "Dựng agent của riêng bạn bằng Python hoặc TypeScript trên harness của Claude Code",
  needs: ["ai-cc-agent-loop", "ai-cc-hooks", "ai-tool-use"],
  tldr: {
    t: "Agent SDK là **harness của Claude Code dưới dạng thư viện**: gọi `query()` là có agent loop, built-in tool, permission, hook và session. Bạn chỉ cấu hình bằng option và callback.",
    why: "Docs mô tả SDK là thư viện chạy binary Claude Code, cho cùng tool, agent loop và cách quản lý context như Claude Code (https://code.claude.com/docs/en/agent-sdk/overview). Gói Python là `claude-agent-sdk`, gói TypeScript là `@anthropic-ai/claude-agent-sdk`; cả hai đã kèm sẵn binary Claude Code cho phần lớn nền tảng (https://code.claude.com/docs/en/agent-sdk/quickstart). Khác với Client SDK, nơi bạn tự viết vòng lặp tool, ở đây SDK chạy tool thay bạn.",
  },
  story: {
    problem: "Tự viết agent trên Messages API nghĩa là tự chạy tool, kiểm quyền, nén context, lưu hội thoại và đếm chi phí.",
    idea: "Mượn nguyên harness của Claude Code: SDK mở `claude` làm subprocess, bạn điều khiển bằng option, hook và `canUseTool`.",
    tradeoff: "Mỗi session là một subprocess giữ shell, thư mục và file trên đĩa, nên host nặng hơn một API wrapper không trạng thái.",
  },
  diagrams: [
    {
      src: "content/svg/ai-agent-sdk.svg",
      caption: "Bảy bước đánh số như mục Một lần query() chạy thế nào: mở subprocess, gọi Claude API, kiểm quyền, chạy tool, lặp, ghi transcript, trả ResultMessage.",
      source: "https://code.claude.com/docs/en/agent-sdk/hosting",
    },
  ],
  sections: [
    {
      title: "Một lần query() chạy thế nào",
      intro: "Ví dụ: app gọi `query()` với prompt \"sửa test đang đỏ\". Bảy bước dưới đây khớp số trên sơ đồ; app chỉ đọc luồng message SDK trả ra.",
      flow: true,
      points: [
        {
          t: "**Mở subprocess** — `query()` khởi động một process `claude` và nói chuyện với nó qua stdio; message đầu tiên là `SystemMessage` subtype `init`.",
          why: "Subprocess này giữ shell, thư mục làm việc và transcript trên đĩa; một session ứng với một subprocess (https://code.claude.com/docs/en/agent-sdk/hosting). Vì vậy option như `cwd`, `env`, `settingSources` thực chất là cấu hình cho process đó. Python còn có `ClaudeSDKClient` giữ một session mở qua nhiều lượt hỏi (https://code.claude.com/docs/en/agent-sdk/sessions).",
        },
        {
          t: "**Gọi Claude API** — loop gửi system prompt, định nghĩa tool, CLAUDE.md và lịch sử; Claude trả text, tool call, hoặc cả hai.",
          why: "Mỗi content block thành một `AssistantMessage` riêng; các message của cùng một response có chung message ID (https://code.claude.com/docs/en/agent-sdk/agent-loop). Phần không đổi giữa các lượt, như system prompt và định nghĩa tool, được đưa vào prompt cache tự động. Khi context gần đầy, SDK tự compact (tóm tắt lịch sử cũ cho gọn) và phát message `compact_boundary`.",
        },
        {
          t: "**Kiểm quyền từng tool call** — thứ tự là hook, deny rule, ask rule, permission mode, allow rule, rồi mới tới `canUseTool` của bạn.",
          why: "Nếu một bước trước đã quyết định thì `canUseTool` không được gọi: tool nằm trong `allowedTools` hay mode `bypassPermissions` sẽ chạy mà callback không thấy (https://code.claude.com/docs/en/agent-sdk/permissions). Muốn soi mọi call, kể cả call đã được duyệt sẵn, thì dùng `PreToolUse` hook. Hook và callback chạy trong process của app, nên không tốn context của model (https://code.claude.com/docs/en/agent-sdk/agent-loop).",
        },
        {
          t: "**Chạy tool** — built-in tool như Read, Edit, Bash chạy trong subprocess; custom tool chạy trong process của app qua MCP server nội bộ.",
          why: "Nhiều tool chỉ đọc trong cùng một lượt có thể chạy song song; tool ghi như Edit, Write, Bash chạy lần lượt để không ghi đè lên nhau (https://code.claude.com/docs/en/agent-sdk/agent-loop). Custom tool mặc định chạy lần lượt, trừ khi bạn đặt annotation `readOnlyHint: true`.",
        },
        {
          t: "**Trả kết quả và lặp** — kết quả tool quay về loop dưới dạng `UserMessage`; loop chạy tiếp tới khi Claude trả lời không kèm tool call.",
          why: "Một lượt (turn) là một vòng: Claude xuất output, SDK chạy tool, kết quả quay lại Claude mà không trả quyền điều khiển cho code của bạn (https://code.claude.com/docs/en/agent-sdk/agent-loop). Tool bị từ chối thì Claude nhận thông báo từ chối làm kết quả và thường thử cách khác.",
        },
        {
          t: "**Ghi transcript** — subprocess ghi hội thoại ra file JSONL trên đĩa; có `sessionStore` thì SDK chép thêm từng batch sang kho của bạn.",
          why: "Mặc định file nằm ở `~/.claude/projects/<encoded-cwd>/<session-id>.jsonl` (https://code.claude.com/docs/en/agent-sdk/sessions). Đĩa của container mất khi restart hay scale-down, nên host không giữ trạng thái phải có SessionStore. Việc chép sang store là best-effort (cố gắng, không bảo đảm): batch nào ghi lỗi thì bị bỏ qua và SDK phát message `mirror_error` (https://code.claude.com/docs/en/agent-sdk/hosting).",
        },
        {
          t: "**Trả ResultMessage** — message cuối có `subtype`, `result`, `total_cost_usd`, `usage`, `num_turns` và `session_id`.",
          why: "Chỉ subtype `success` có trường `result`; các subtype lỗi gồm `error_max_turns`, `error_max_budget_usd`, `error_during_execution`, `error_max_structured_output_retries` (https://code.claude.com/docs/en/agent-sdk/agent-loop). Với `query()` một lần, SDK trả ra message kết quả lỗi rồi mới ném exception, nên phải bọc vòng lặp trong `try`. Lưu `session_id` để resume sau, kể cả khi lỗi.",
        },
      ],
    },
    {
      title: "Agent SDK, CLI hay Client SDK",
      intro: "Bốn cách dùng Claude cho agent khác nhau ở chỗ ai chạy vòng lặp và ai giữ trạng thái.",
      table: {
        head: ["Lựa chọn", "Ai chạy agent loop", "Chọn khi"],
        rows: [
          {
            cells: ["Agent SDK", "Thư viện trong process bạn vận hành, qua subprocess `claude`.", "Cần agent có sẵn tool, quyền, session trong app Python hoặc TypeScript."],
            why: "SDK cho các năng lực của Claude Code: built-in tool, hook, subagent, MCP, permission, session, skill và plugin (https://code.claude.com/docs/en/agent-sdk/overview).",
          },
          {
            cells: ["Claude Code CLI", "Chính `claude` trong terminal hoặc `claude -p`.", "Làm việc tương tác, hoặc script ngôn ngữ khác gọi CLI."],
            why: "Ngôn ngữ ngoài Python và TypeScript có thể chạy CLI làm subprocess với `-p` và `--output-format json` để dùng cùng agent loop (https://code.claude.com/docs/en/agent-sdk/overview). Chi tiết ở bài Chạy không tương tác: CLI & -p.",
          },
          {
            cells: ["Client SDK", "Code của bạn, gọi Messages API trực tiếp.", "Cần kiểm soát từng request, tool do bạn tự định nghĩa và chạy."],
            why: "Với Client SDK bạn tự viết vòng lặp tool hoặc dùng tool runner (đang beta) của client SDK (https://code.claude.com/docs/en/agent-sdk/overview). Cách thiết kế tool ở bài Tool use & thiết kế tool.",
          },
          {
            cells: ["Managed Agents", "Anthropic chạy loop; tool chạy trong sandbox do Anthropic hoặc bạn host.", "Không muốn tự vận hành container cho agent."],
            why: "Docs gợi ý cân nhắc Managed Agents nếu bạn không cần tự chạy agent loop trên hạ tầng của mình (https://code.claude.com/docs/en/agent-sdk/hosting). Xem bài Claude Managed Agents.",
          },
        ],
      },
    },
    {
      title: "Option quyết định hành vi",
      intro: "Tên option viết theo TypeScript; Python dùng snake_case như `allowed_tools`, `permission_mode`. Mọi option nằm trong `Options` hoặc `ClaudeAgentOptions`.",
      table: {
        head: ["Option", "Điều khiển gì", "Cần nhớ"],
        rows: [
          {
            cells: ["`tools`", "Built-in tool nào có mặt trong context của Claude.", "`[]` bỏ hết built-in, chỉ còn MCP tool."],
            why: "`tools` quyết định tool có mặt hay không: tool không liệt kê thì Claude không thấy. `allowedTools` chỉ quyết định quyền: Claude vẫn thấy tool, chỉ khác là có được duyệt sẵn hay không (https://code.claude.com/docs/en/agent-sdk/custom-tools).",
          },
          {
            cells: ["`allowedTools`", "Tool được duyệt sẵn, không cần hỏi.", "Không phải whitelist: tool khác vẫn dùng được."],
            why: "Call tới tool không có trong danh sách rơi xuống permission mode và `canUseTool` (https://code.claude.com/docs/en/agent-sdk/permissions). Ở mode `bypassPermissions`, `allowedTools` không giới hạn gì cả; muốn chặn tool thì dùng `disallowedTools`. Luật có phạm vi như `Bash(npm *)` chỉ duyệt lệnh khớp.",
          },
          {
            cells: ["`disallowedTools`", "Tool hoặc lệnh bị chặn.", "Chặn cả ở `bypassPermissions`."],
            why: "Tên trần như `Bash` gỡ tool khỏi request; luật như `Bash(rm *)` giữ tool nhưng chặn call khớp ở mọi permission mode (https://code.claude.com/docs/en/agent-sdk/permissions).",
          },
          {
            cells: ["`permissionMode`", "Mức tự động duyệt: `default`, `dontAsk`, `acceptEdits`, `plan`, `auto`, `bypassPermissions`.", "Agent chạy một mình thì `dontAsk` kèm `allowedTools`."],
            why: "`dontAsk` biến mọi lần lẽ ra phải hỏi thành từ chối, không gọi `canUseTool` (https://code.claude.com/docs/en/agent-sdk/permissions). `bypassPermissions` chỉ nên dùng trong môi trường cô lập như CI hay container. Ý nghĩa từng mode giống Claude Code, xem bài Quyền & permission mode.",
          },
          {
            cells: ["`canUseTool`", "Callback quyết định call chưa bước nào duyệt.", "Trả `allow` kèm `updatedInput`, hoặc `deny` kèm `message`."],
            why: "Callback có thể sửa input trước khi tool chạy, hoặc từ chối kèm lý do để Claude đổi hướng (https://code.claude.com/docs/en/agent-sdk/user-input). Callback chờ bao lâu thì loop dừng bấy lâu. Ví dụ Python trong docs truyền prompt dạng async generator (streaming input) và thêm một `PreToolUse` hook giả để giữ stream mở cho `can_use_tool`. `AskUserQuestion` cũng đi qua callback này; khi nào nên dừng chờ người nằm ở bài Escalation & người duyệt.",
          },
          {
            cells: ["`systemPrompt`", "Prompt hệ thống của agent.", "Bỏ trống là prompt tối giản, không phải prompt Claude Code."],
            why: "Prompt mặc định của SDK chỉ lo gọi tool, thiếu hướng dẫn an toàn của preset; `claude -p` thì dùng prompt Claude Code (https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts). Dùng `{ type: \"preset\", preset: \"claude_code\", append: \"...\" }` để giữ preset và thêm luật riêng.",
          },
          {
            cells: ["`settingSources`", "Nạp settings, CLAUDE.md, skill, hook từ `user`, `project`, `local`.", "Bỏ trống là nạp cả ba; `[]` là không nạp."],
            why: "Bỏ trống tương đương `[\"user\", \"project\", \"local\"]`, tức là đọc giống CLI (https://code.claude.com/docs/en/agent-sdk/claude-code-features). Managed settings, `~/.claude.json` và auto memory vẫn được đọc dù `settingSources` là `[]`.",
          },
          {
            cells: ["`maxTurns`, `maxBudgetUsd`", "Trần số lượt và trần chi phí ước tính.", "Mặc định không giới hạn."],
            why: "Chạm trần thì ResultMessage có subtype `error_max_turns` hoặc `error_max_budget_usd` (https://code.claude.com/docs/en/agent-sdk/agent-loop). Chi phí được so sau khi response về, nên có thể vượt trần một response; chi tiêu của subagent cũng tính vào trần.",
          },
        ],
      },
    },
    {
      title: "Custom tool: MCP server trong process",
      intro: "Định nghĩa tool bằng `@tool`, gói vào `create_sdk_mcp_server`, truyền qua `mcp_servers`. Tên đầy đủ của tool là `mcp__<server>__<tool>`.",
      code: {
        lang: "python",
        lines: [
          "from claude_agent_sdk import tool, create_sdk_mcp_server, query, ClaudeAgentOptions",
          "",
          ["@tool(\"get_order\", \"Tra trạng thái một đơn hàng\", {\"order_id\": str})", "tên, mô tả, schema đầu vào"],
          "async def get_order(args):",
          ["    status = await db.order_status(args[\"order_id\"])", "db: code của bạn"],
          "    if status is None:",
          ["        return {\"content\": [{\"type\": \"text\", \"text\": \"Không có đơn này\"}], \"is_error\": True}", "lỗi để Claude tự xử lý"],
          "    return {\"content\": [{\"type\": \"text\", \"text\": status}]}",
          "",
          ["shop = create_sdk_mcp_server(name=\"shop\", version=\"1.0.0\", tools=[get_order])", "chạy ngay trong process của app"],
          "options = ClaudeAgentOptions(",
          "    mcp_servers={\"shop\": shop},",
          ["    allowed_tools=[\"mcp__shop__get_order\"],", "duyệt sẵn tool này"],
          ["    max_turns=10,", "chặn vòng lặp chạy mãi"],
          ")",
        ],
      },
      points: [
        {
          t: "Handler trả object có `content`; lỗi thì trả `is_error` (`isError` trong TypeScript) để Claude đọc lý do và thử cách khác.",
          why: "Exception không bắt cũng không làm dừng loop: MCP server nội bộ đổi nó thành kết quả lỗi chứa nguyên văn exception (https://code.claude.com/docs/en/agent-sdk/custom-tools). Tự bắt lỗi giúp bạn viết thông báo có ngữ cảnh, như request nào hỏng và nên thử gì.",
        },
        {
          t: "Annotation như `readOnlyHint` chỉ là khai báo, không ép handler; ghi sai thì tool ghi vẫn có thể bị chạy song song.",
          why: "`readOnlyHint` quyết định tool có được chạy song song với tool chỉ đọc khác (https://code.claude.com/docs/en/agent-sdk/custom-tools). Tool search (Claude tìm và nạp tool khi cần) bật mặc định, nên schema của MCP tool chỉ nạp khi cần, đỡ tốn context khi server có nhiều tool.",
        },
      ],
    },
    {
      title: "Session: continue, resume, fork",
      intro: "Session là lịch sử hội thoại mà SDK lưu lại, không gồm trạng thái file. Chọn cách quay lại theo hình dạng app.",
      table: {
        head: ["Cách", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["`continue`", "Nối vào session gần nhất trong thư mục hiện tại.", "App chỉ có một hội thoại mỗi lúc."],
            why: "Python dùng `continue_conversation=True` (https://code.claude.com/docs/en/agent-sdk/sessions). Không cần giữ ID, nhưng nhiều user dùng chung thư mục thì sẽ nối nhầm session.",
          },
          {
            cells: ["`resume`", "Nối vào session theo `session_id` cụ thể.", "App nhiều user, mỗi user một session."],
            why: "Lấy ID từ `ResultMessage.session_id`, có ở cả kết quả lỗi (https://code.claude.com/docs/en/agent-sdk/sessions). Cách này hay dùng để chạy tiếp sau `error_max_turns` với trần cao hơn.",
          },
          {
            cells: ["`resume` + `forkSession`", "Tạo session mới chép lịch sử gốc, gốc giữ nguyên.", "Thử hướng khác mà vẫn quay lại được."],
            why: "Fork chỉ rẽ nhánh hội thoại: file agent sửa trong nhánh fork là thay đổi thật trên đĩa (https://code.claude.com/docs/en/agent-sdk/sessions). Muốn hoàn tác file thì dùng file checkpointing.",
          },
          {
            cells: ["`sessionStore`", "Chép transcript sang kho ngoài để host khác resume.", "Container tắt khi rảnh, user quay lại sau."],
            why: "Store chỉ giữ transcript, không giữ CLAUDE.md hay file trong thư mục làm việc (https://code.claude.com/docs/en/agent-sdk/hosting). Key tra cứu dựa trên thư mục làm việc, nên resume với `cwd` giống lần chạy đầu (https://code.claude.com/docs/en/agent-sdk/sessions).",
          },
        ],
      },
    },
    {
      title: "Đưa agent lên production",
      intro: "Các điểm dưới đây độc lập với nhau. Cấu hình chống prompt injection nằm ở bài Bảo mật agent: prompt injection.",
      points: [
        {
          t: "**Chọn mô hình host** — ephemeral (mỗi task một container), long-running, hybrid (container ngủ, nạp lại từ SessionStore) hoặc nhiều agent một container.",
          why: "Mỗi session cần một subprocess, nên số agent trên một host bị giới hạn bởi RAM; docs gợi ý khởi điểm 1 GiB RAM, 5 GiB đĩa, 1 CPU mỗi agent rồi đo đỉnh thật (https://code.claude.com/docs/en/agent-sdk/hosting). Long-running thì ghim session vào một container bằng consistent hashing trên `sessionId`.",
        },
        {
          t: "**Tách tenant** — đặt `settingSources: []`, `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1`, `CLAUDE_CONFIG_DIR` và `cwd` riêng cho mỗi tenant.",
          why: "Mặc định SDK đọc settings và CLAUDE.md từ filesystem, nên trong container dùng chung, context của tenant này có thể lọt sang tenant kia (https://code.claude.com/docs/en/agent-sdk/hosting). Trong TypeScript, `env` thay toàn bộ môi trường, nên phải spread `process.env` để giữ `PATH` và API key.",
        },
        {
          t: "**Luôn đặt `maxTurns`** — session không có timeout tổng; thiếu trần thì prompt mơ hồ có thể chạy rất lâu.",
          why: "Docs liệt kê \"không có session timeout\" là giới hạn đã biết và khuyên dùng `maxTurns` (https://code.claude.com/docs/en/agent-sdk/hosting). Subagent cũng không có deadline riêng, nên đặt `maxTurns` trong `AgentDefinition` của nó.",
        },
        {
          t: "**Chi phí chỉ là ước tính** — `total_cost_usd` tính ở client từ bảng giá đóng gói, không phải hoá đơn.",
          why: "Trường này có thể lệch khi giá đổi hoặc SDK không biết model (https://code.claude.com/docs/en/agent-sdk/cost-tracking). `usage` chỉ đếm loop chính; muốn tính cả subagent thì đọc `modelUsage`. Số liệu tính tiền chính thức nằm ở phần quản lý chi phí của tổ chức (https://code.claude.com/docs/en/costs).",
        },
        {
          t: "**Bật OpenTelemetry** — đặt biến `CLAUDE_CODE_ENABLE_TELEMETRY=1` và các biến `OTEL_*` ở mức container để mọi `query()` xuất metric, log và trace.",
          why: "SDK kế thừa cấu hình OpenTelemetry từ môi trường; trace cần thêm `CLAUDE_CODE_ENHANCED_TELEMETRY_BETA=1` (https://code.claude.com/docs/en/agent-sdk/hosting). Prompt và input của tool mặc định không nằm trong dữ liệu xuất.",
        },
        {
          t: "**Xác thực bằng API key** — SDK đọc `ANTHROPIC_API_KEY` hoặc biến của Bedrock, Vertex, Foundry; sản phẩm bên thứ ba không dùng đăng nhập claude.ai.",
          why: "Trừ khi được duyệt trước, Anthropic không cho bên thứ ba cung cấp đăng nhập claude.ai hay rate limit của nó trong sản phẩm dựng trên Agent SDK (https://code.claude.com/docs/en/agent-sdk/overview). SDK không tự đọc file `.env`; bạn phải tự nạp (https://code.claude.com/docs/en/agent-sdk/quickstart).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Muốn mọi tool call đều qua tay bạn thì dùng `PreToolUse` hook, đừng chỉ dựa vào `canUseTool`.",
      why: "Call được duyệt bởi `allowedTools`, `acceptEdits` hay `bypassPermissions` không bao giờ tới `canUseTool`, nên kiểm tra đặt trong callback bị bỏ qua im lặng (https://code.claude.com/docs/en/agent-sdk/permissions). Hook chạy cho cả các call đó, và deny của hook giữ ở mọi mode.",
    },
    {
      t: "Agent không phải trợ lý code thì viết system prompt riêng; agent code thì dùng preset `claude_code` kèm `append`.",
      why: "Prompt Claude Code giả định có người theo dõi trong terminal và có đủ bộ tool; agent hỗ trợ khách hay phân tích dữ liệu cần danh tính và phạm vi riêng (https://code.claude.com/docs/en/agent-sdk/modifying-system-prompts). Viết prompt riêng thì bạn phải tự thêm hướng dẫn an toàn mà preset từng có.",
    },
  ],
  cards: [
    ["Đặt `allowedTools: [\"Read\"]` với `permissionMode: \"bypassPermissions\"`: agent chạy được Bash không?", "Có. Ở bypass, call tới tool không liệt kê cũng được duyệt; muốn chặn Bash phải dùng `disallowedTools`."],
    ["`query()` dừng với `error_max_turns`: làm sao chạy tiếp mà không mất ngữ cảnh?", "Lấy `session_id` từ ResultMessage, gọi lại `query()` với `resume` và `maxTurns` cao hơn."],
    ["Bỏ trống `systemPrompt` thì agent nhận prompt nào?", "Prompt tối giản chỉ lo gọi tool, không có hướng dẫn an toàn của preset `claude_code`."],
  ],
});
