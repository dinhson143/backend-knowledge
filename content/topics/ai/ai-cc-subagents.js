BK.topic({
  id: "ai-cc-subagents",
  track: "ai",
  section: "ai-claude-code",
  title: "Subagent trong Claude Code",
  goal: "Tạo subagent có context, tool và model riêng, rồi giao việc và gọi lại đúng cách",
  needs: ["ai-cc-skills"],
  tldr: {
    t: "**Subagent** là một trợ lý chạy trong context window riêng, có system prompt, tool và quyền riêng. Nó tự làm việc phụ rồi chỉ trả bản tóm tắt về hội thoại chính.",
    why: "Docs định nghĩa subagent đúng như vậy và nêu lý do dùng: việc phụ sinh nhiều output mà bạn không dùng lại (https://code.claude.com/docs/en/sub-agents). Output dài nằm lại trong context của subagent, nên hội thoại chính không bị lấp đầy và giữ được chỗ cho việc chính.",
  },
  story: {
    problem: "Bạn nhờ Claude chạy cả bộ test; vài nghìn dòng log tràn vào hội thoại và đẩy mất phần thiết kế đang bàn.",
    idea: "Giao việc chạy test cho một subagent: nó đọc log trong context riêng, chỉ báo lại test hỏng và lỗi.",
    tradeoff: "Subagent bắt đầu từ trắng nên tốn thời gian dựng lại hiểu biết; nó không thấy điều bạn đã dặn trong hội thoại.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-subagents.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một lần giao việc cho subagent\": chọn theo description, mở context mới, nạp định nghĩa và lọc tool, làm việc, trả báo cáo, gọi lại bằng SendMessage.",
      source: "https://code.claude.com/docs/en/sub-agents",
    },
  ],
  sections: [
    {
      title: "Một lần giao việc cho subagent",
      intro: "Sáu bước khớp với số trên hình. Bước 1 tới 5 diễn ra mỗi lần giao việc; bước 6 chỉ khi muốn subagent làm tiếp.",
      flow: true,
      points: [
        {
          t: "**Chọn subagent** — Claude khớp việc với `description` của từng subagent, hoặc bạn chỉ định bằng tên hay `@agent-<tên>`.",
          why: "Claude tự giao việc dựa trên yêu cầu của bạn, trường `description` và context hiện tại; ghi \"use proactively\" trong description khiến Claude giao việc chủ động hơn (https://code.claude.com/docs/en/sub-agents). Description mơ hồ hoặc trùng nhau thì Claude chọn sai hoặc không giao việc. Description của các subagent bạn tự viết cộng lại quá 15.000 token thì Claude Code cảnh báo lúc khởi động.",
        },
        {
          t: "**Mở context mới** — tool `Agent` tạo một instance mới; Claude viết tin giao việc tóm tắt nhiệm vụ.",
          why: "Subagent không thấy lịch sử hội thoại, skill bạn đã gọi hay file Claude đã đọc; nó chỉ có tin giao việc (https://code.claude.com/docs/en/sub-agents). Context ban đầu còn gồm các file CLAUDE.md, ảnh chụp git status và skill được preload. Luật bắt buộc như \"bỏ qua thư mục `vendor/`\" nên nhắc lại trong lời giao việc. Tool `Agent` trước đây tên `Task`; `Task(...)` cũ vẫn được hiểu.",
        },
        {
          t: "**Nạp định nghĩa, lọc tool** — thân file thành system prompt; `tools`, `disallowedTools` và permission mode giới hạn việc subagent được làm.",
          why: "Subagent nhận system prompt của nó cộng thông tin môi trường, không nhận system prompt đầy đủ của Claude Code (https://code.claude.com/docs/en/sub-agents). Subagent nào cũng bị rút vài tool như `AskUserQuestion`; subagent chạy nền còn bị bỏ phần lớn built-in tool, chỉ giữ nhóm như `Read`, `Grep`, `Bash`, `Edit`, `Write`. Không ghi `tools` thì subagent thừa hưởng mọi tool của hội thoại chính.",
        },
        {
          t: "**Làm việc trong context riêng** — subagent tự đọc file, chạy lệnh, gọi MCP; output dài chỉ nằm trong context của nó.",
          why: "Subagent tự nén context của riêng nó (auto compaction) khi context gần đầy (https://code.claude.com/docs/en/sub-agents). Transcript được lưu ở `~/.claude/projects/{project}/{sessionId}/subagents/agent-{agentId}.jsonl` và bị xoá sau `cleanupPeriodDays`, mặc định 30 ngày. Subagent chạy nền gặp tool call cần quyền thì prompt hiện trong session chính, kèm tên subagent đang hỏi.",
        },
        {
          t: "**Trả báo cáo cuối** — chỉ kết quả cuối quay về hội thoại chính, dưới tiêu đề đánh dấu là output của subagent.",
          why: "Subagent chạy nền báo kết quả bằng thông báo hoàn thành ở một lượt sau, và Claude chờ thông báo đó rồi mới báo lại cho bạn (https://code.claude.com/docs/en/sub-agents). Vì chỉ báo cáo cuối được về, hãy dặn subagent trả đúng thứ bạn cần, ví dụ \"chỉ liệt kê test hỏng và thông báo lỗi\".",
        },
        {
          t: "**Gọi lại khi cần làm tiếp** — Claude dùng `SendMessage` với agent ID hoặc tên; subagent tiếp tục với nguyên lịch sử cũ.",
          why: "Mỗi lần gọi tool `Agent` tạo instance mới, nên muốn làm tiếp việc cũ thì phải resume (https://code.claude.com/docs/en/sub-agents). Khi subagent xong, Claude nhận agent ID của nó. Subagent được resume giữ toàn bộ tool call, kết quả và suy luận trước đó; `SendMessage` không cần bật agent team.",
        },
      ],
    },
    {
      title: "Subagent có sẵn",
      intro: "Claude Code kèm vài subagent dùng ngay, không cần viết file. Danh sách và model của chúng đổi theo phiên bản; xem bảng trên trang Subagents.",
      table: {
        head: ["Subagent", "Được làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["Explore", "Tìm và đọc code, chạy Bash; không có Edit, Write.", "Cần tìm nhanh trong codebase mà không sửa gì."],
            why: "Explore cho chọn mức kỹ: quick, medium hoặc very thorough (https://code.claude.com/docs/en/sub-agents). Explore, Plan và `web-fetch` không nạp CLAUDE.md, nên luật dự án phải ghi trong lời giao việc.",
          },
          {
            cells: ["Plan", "Cùng giới hạn chỉ đọc như Explore.", "Claude ở plan mode cần nghiên cứu codebase để lập kế hoạch."],
            why: "Plan thừa hưởng model của hội thoại chính (https://code.claude.com/docs/en/sub-agents). Đặt biến môi trường `CLAUDE_CODE_DISABLE_EXPLORE_PLAN_AGENTS=1` để bỏ riêng Explore và Plan.",
          },
          ["general-purpose", "Mọi tool dành cho subagent, kể cả sửa file.", "Việc nhiều bước cần vừa khám phá vừa thay đổi code."],
          {
            cells: ["Nhóm phụ trợ", "`statusline-setup`, `claude-code-guide`, `web-fetch` lo từng việc hẹp.", "Claude tự gọi khi cần đặt status line, tra docs Claude Code, đọc web."],
            why: "Các agent phụ trợ này thường chạy model nhỏ hơn để nhanh (https://code.claude.com/docs/en/sub-agents). Muốn tắt một subagent bất kỳ, thêm `Agent(<tên>)` vào `permissions.deny`.",
          },
        ],
      },
    },
    {
      title: "Nơi đặt file và thứ tự thắng",
      intro: "Subagent tự viết là file Markdown có frontmatter. Hai subagent trùng `name` thì nơi có ưu tiên cao hơn thắng.",
      table: {
        head: ["Ưu tiên", "Nơi đặt", "Phạm vi"],
        rows: [
          ["1", "Managed settings của tổ chức", "Mọi user trên máy do tổ chức quản lý."],
          {
            cells: ["2", "Cờ `--agents` với chuỗi JSON", "Chỉ session hiện tại, không ghi ra đĩa."],
            why: "Ví dụ `claude --agents '{\"reviewer\": {\"description\": \"...\", \"prompt\": \"...\"}}'` định nghĩa subagent ngay trên dòng lệnh (https://code.claude.com/docs/en/sub-agents). Cách này hợp với script và CI, nơi bạn không muốn tạo file.",
          },
          {
            cells: ["3", "`.claude/agents/` trong project", "Repo hiện tại; commit lên git để cả nhóm dùng."],
            why: "Claude Code quét thư mục đệ quy và lấy danh tính từ trường `name`, không từ đường dẫn file (https://code.claude.com/docs/en/sub-agents). Sửa file thì vài giây sau có hiệu lực, không cần khởi động lại.",
          },
          ["4", "`~/.claude/agents/`", "Mọi project của bạn trên máy này."],
          {
            cells: ["5", "Thư mục `agents/` của plugin", "Nơi plugin được bật."],
            why: "Subagent của plugin bị bỏ qua các trường `hooks`, `mcpServers` và `permissionMode` vì lý do bảo mật (https://code.claude.com/docs/en/sub-agents). Cách đóng gói ở bài Plugin & marketplace.",
          },
        ],
      },
      points: [
        {
          t: "**Tạo subagent** — cách dễ nhất là nhờ Claude viết file; `/agents` nhắc bạn file nằm ở thư mục nào.",
          why: "Ở bản hiện tại `/agents` chỉ in lời nhắc sửa trực tiếp `.claude/agents/` hoặc `~/.claude/agents/`; các bản cũ mở một wizard tương tác (https://code.claude.com/docs/en/sub-agents). Xem file mẫu như reviewer, debugger ở https://github.com/luongnv89/claude-howto/blob/main/04-subagents/README.md.",
        },
        {
          t: "**Cả session là một subagent** — `claude --agent code-reviewer` hoặc key `\"agent\"` trong settings cho hội thoại chính chạy theo định nghĩa đó.",
          why: "Khi đó system prompt, tool và model của subagent áp cho toàn session; trường `initialPrompt` thành lượt user đầu tiên (https://code.claude.com/docs/en/sub-agents). Cách này hợp với session chuyên một việc, như chỉ review.",
        },
      ],
    },
    {
      title: "Ví dụ: một file subagent",
      intro: "Chỉ `name` và `description` là bắt buộc. Phần thân sau frontmatter thành system prompt của subagent.",
      code: {
        lang: "markdown",
        lines: [
          "---",
          ["name: test-runner", "danh tính; không được chứa dấu `:`"],
          ["description: Chạy test và báo test hỏng. Use proactively sau khi sửa code.", "Claude dựa vào đây để giao việc"],
          ["tools: Read, Grep, Glob, Bash", "allowlist; bỏ trống thì thừa hưởng mọi tool"],
          ["model: haiku", "alias hoặc model ID đầy đủ; `inherit` = như hội thoại chính"],
          ["maxTurns: 20", "chạm giới hạn thì kết quả bị đánh dấu dở dang"],
          "---",
          "",
          "Bạn chạy bộ test của repo này.",
          "1. Chạy lệnh test trong README.",
          "2. Chỉ báo test hỏng: tên test, file, thông báo lỗi.",
          "3. Không sửa code; đề xuất nguyên nhân nếu thấy rõ.",
        ],
      },
    },
    {
      title: "Các trường frontmatter hay dùng",
      intro: "Tên trường phân biệt hoa thường theo kiểu camelCase. Trường sai tên bị bỏ qua mà không báo lỗi.",
      table: {
        head: ["Trường", "Tác dụng"],
        rows: [
          {
            cells: ["`tools`, `disallowedTools`", "Danh sách tool được dùng (allowlist) và bị cấm (denylist); denylist được áp trước."],
            why: "Ví dụ `disallowedTools: Write, Edit` cho mọi tool trừ ghi file; `tools: mcp__github__*` cho mọi tool của một MCP server (https://code.claude.com/docs/en/sub-agents). Ở subagent chạy làm session chính, `tools: Agent(worker, researcher)` giới hạn loại subagent nó được gọi.",
          },
          {
            cells: ["`model`", "Chọn `sonnet`, `opus`, `haiku`, model ID đầy đủ hoặc `inherit`."],
            why: "Thứ tự áp dụng: tham số `model` Claude truyền khi gọi, rồi trường `model`, rồi biến `CLAUDE_CODE_SUBAGENT_MODEL`, cuối cùng là model của hội thoại chính (https://code.claude.com/docs/en/sub-agents). Alias trỏ tới model mới nhất của từng họ nên đổi theo thời gian.",
          },
          {
            cells: ["`permissionMode`", "Permission mode riêng; bỏ trống thì thừa hưởng từ hội thoại chính."],
            why: "Hội thoại chính đang ở `bypassPermissions`, `acceptEdits` hoặc auto mode thì subagent chạy theo mode đó và giá trị bạn đặt bị bỏ qua (https://code.claude.com/docs/en/sub-agents). Hội thoại chính ở `plan` thì subagent cũng ở plan mode. Ý nghĩa từng mode ở bài Quyền & permission mode.",
          },
          {
            cells: ["`skills`", "Nạp sẵn (preload) nội dung các skill được liệt kê khi subagent khởi động."],
            why: "Trường này chỉ quyết định skill nào nạp sẵn; không ghi thì subagent vẫn tự tìm và gọi skill qua tool `Skill` (https://code.claude.com/docs/en/sub-agents). Subagent có sẵn không preload skill nào.",
          },
          ["`mcpServers`, `hooks`", "MCP server và hook chỉ có hiệu lực khi subagent này đang chạy."],
          {
            cells: ["`memory`", "Cho subagent một thư mục nhớ qua nhiều phiên: `user`, `project` hoặc `local`."],
            why: "Scope `project` nằm ở `.claude/agent-memory/<name>/` và có thể commit; `local` ở `.claude/agent-memory-local/<name>/` (https://code.claude.com/docs/en/sub-agents). Khoảng 200 dòng hoặc 25 KB đầu của `MEMORY.md` được nạp vào system prompt, và subagent được thêm Read, Write, Edit.",
          },
          ["`background`, `isolation`", "`background: true` luôn chạy nền; `isolation: worktree` sửa file trong git worktree tạm."],
          ["`maxTurns`, `effort`, `omitClaudeMd`", "Giới hạn số lượt, mức effort, và bỏ nạp CLAUDE.md lúc khởi động."],
        ],
      },
    },
    {
      title: "Fork: subagent mang theo cả hội thoại",
      intro: "Fork là subagent thừa hưởng toàn bộ hội thoại thay vì bắt đầu từ trắng. Dùng khi subagent thường cần quá nhiều bối cảnh mới làm được.",
      table: {
        head: ["", "Fork", "Subagent thường"],
        rows: [
          ["Context ban đầu", "Toàn bộ lịch sử hội thoại.", "Context mới với tin giao việc."],
          ["System prompt và tool", "Giống hệt hội thoại chính.", "Lấy từ file định nghĩa, có lọc khi chạy nền."],
          ["Model", "Cùng model với hội thoại chính.", "Theo thứ tự chọn model của subagent."],
          {
            cells: ["Prompt cache", "Dùng chung cache với hội thoại chính.", "Cache riêng, lần đầu phải nạp lại."],
            why: "System prompt và định nghĩa tool của fork giống hệt bên gốc, nên request đầu tiên dùng lại prompt cache và tốn ít hơn một subagent mới cho cùng context (https://code.claude.com/docs/en/sub-agents). Cơ chế cache ở bài Prompt caching, batch & chi phí.",
          },
        ],
      },
      points: [
        {
          t: "**Bắt đầu fork** — Claude tự fork khi fork mode bật; bạn tự fork bằng `/subtask` kèm mô tả việc.",
          why: "Fork chạy nền trong một panel dưới ô nhập; `Enter` mở transcript để nhắn thêm, `x` dừng fork (https://code.claude.com/docs/en/sub-agents). Fork không fork tiếp được, và có thể sửa file trong worktree riêng. Chặn fork bằng `Agent(fork)` trong `permissions.deny`, hoặc tắt fork mode bằng `CLAUDE_CODE_FORK_SUBAGENT=0`.",
        },
      ],
    },
    {
      title: "Chạy nền, lồng nhau và giới hạn",
      points: [
        {
          t: "**Mặc định chạy nền** — khi không cấu hình gì, subagent Claude gọi từ hội thoại chính chạy nền, trừ `web-fetch`.",
          why: "Fork mode bật mặc định ở các bản gần đây, và khi đó Claude không chờ subagent trong session tương tác (https://code.claude.com/docs/en/sub-agents). Muốn Claude chờ báo cáo, đặt `CLAUDE_CODE_FORK_SUBAGENT` là `0` trong `env` của settings rồi khởi động lại. Subagent foreground chặn hội thoại chính tới khi xong; nhấn Ctrl+B để chuyển nó xuống nền.",
        },
        {
          t: "**Trả lời quyền cho subagent nền** — chọn cho phép cả session thì lựa chọn đó áp cho cả hội thoại chính.",
          why: "Prompt quyền của subagent nền hiện trong session chính; nhấn Esc chỉ từ chối tool call đó mà không dừng subagent (https://code.claude.com/docs/en/sub-agents). Vì quyền dài hạn lan ra cả session, đừng bấm \"cho phép luôn\" chỉ vì đang vội.",
        },
        {
          t: "**Lồng tối đa ba tầng** — mặc định subagent gọi được subagent con, sâu tối đa ba tầng dưới hội thoại chính.",
          why: "Đổi độ sâu bằng `CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`; giá trị `1` tắt lồng nhau (https://code.claude.com/docs/en/sub-agents). Ở tầng giới hạn, Claude Code rút tool `Agent` khỏi subagent. Subagent con mặc định chạy model của subagent cha.",
        },
        {
          t: "**Giới hạn subagent chạy cùng lúc** — mặc định 64 hoặc 32 tuỳ RAM; đổi bằng `CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`.",
          why: "Từ v2.1.349, máy có hơn 4 GB RAM được 64 subagent, máy từ 4 GB trở xuống được 32. Chạm giới hạn thì lệnh tạo subagent mới báo lỗi `Concurrent subagent limit reached`; Claude tạo thêm được khi các subagent đang chạy xong việc (https://code.claude.com/docs/en/sub-agents). Phối hợp nhiều session thay vì nhiều subagent trong một session ở bài Song song: team, workflow, worktree.",
        },
        {
          t: "**Hook theo vòng đời subagent** — `SubagentStart` và `SubagentStop` trong settings chạy khi một subagent bắt đầu hoặc kết thúc.",
          why: "Matcher của hai sự kiện này nhận `name` của subagent (https://code.claude.com/docs/en/sub-agents). Hook khai báo trong frontmatter thì chỉ chạy khi subagent đó đang hoạt động; cách viết hook ở bài Hook: ép luật bằng code.",
        },
      ],
    },
    {
      title: "Subagent hay hội thoại chính",
      table: {
        head: ["Việc", "Chọn", "Vì đâu"],
        rows: [
          ["Chạy test, đọc log, tìm khắp codebase", "Subagent", "Output dài ở lại context phụ, chỉ tóm tắt quay về."],
          ["Cần giới hạn tool chắc chắn, như chỉ đọc", "Subagent", "`tools` và `disallowedTools` giới hạn bằng cấu hình, không nhờ lời dặn."],
          ["Sửa nhỏ, trao đổi qua lại nhiều lượt", "Hội thoại chính", "Subagent bắt đầu từ trắng nên chậm hơn và mất mạch trao đổi."],
          {
            cells: ["Nhiều giai đoạn dùng chung nhiều context", "Hội thoại chính hoặc fork", "Subagent thường phải nhận lại bối cảnh qua tin giao việc."],
            why: "Docs khuyên dùng hội thoại chính khi cần trao đổi lặp, khi các giai đoạn chia sẻ nhiều context, và khi độ trễ quan trọng (https://code.claude.com/docs/en/sub-agents). Câu hỏi nhanh về hội thoại hiện tại thì dùng `/btw`. So sánh subagent với skill, hook, MCP ở bài Chọn cơ chế mở rộng nào.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Viết description nêu rõ việc và lúc dùng, mỗi subagent một việc; description chung chung làm Claude giao nhầm.",
      why: "Docs khuyên thiết kế subagent tập trung, description đủ cụ thể để chỉ một subagent khớp, và chỉ cấp tool cần thiết (https://code.claude.com/docs/en/sub-agents).",
    },
    {
      t: "Luật quan trọng thì nhắc lại trong lời giao việc hoặc ép bằng `tools`, hook; đừng giả định subagent đã nghe.",
      why: "Subagent không thấy lịch sử hội thoại, và Explore, Plan không nạp CLAUDE.md (https://code.claude.com/docs/en/sub-agents). Ví dụ trong docs dùng hook `PreToolUse` chặn câu SQL ghi cho một subagent chỉ đọc database.",
    },
  ],
  cards: [
    [
      "Subagent nhận được gì lúc bắt đầu, và trả gì về hội thoại chính?",
      "Nhận system prompt từ thân file, tin giao việc, CLAUDE.md, git status và skill preload; không thấy lịch sử. Chỉ trả báo cáo cuối.",
    ],
    [
      "Bạn đặt `permissionMode: plan` cho subagent nhưng hội thoại chính đang ở `acceptEdits`. Subagent chạy mode nào?",
      "`acceptEdits`: khi hội thoại chính ở `bypassPermissions`, `acceptEdits` hoặc auto mode, subagent theo mode đó và bỏ qua giá trị bạn đặt.",
    ],
    [
      "Subagent review xong, bạn muốn nó xem thêm một file. Làm sao để khỏi review lại từ đầu?",
      "Nhờ Claude resume subagent bằng `SendMessage` với agent ID hoặc tên; nó giữ nguyên lịch sử. Gọi `Agent` lần nữa sẽ tạo instance mới.",
    ],
  ],
});
