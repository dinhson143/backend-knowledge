BK.topic({
  id: "ai-cc-agent-loop",
  track: "ai",
  section: "ai-claude-code",
  title: "Claude Code chạy thế nào",
  goal: "Giải thích một turn của Claude Code: context, tool, kiểm quyền và vòng lặp",
  needs: ["ai-cc-setup"],
  tldr: {
    t: "Claude Code là **harness** bọc quanh model Claude: nạp context, cấp tool, kiểm quyền. Mỗi turn (một lượt hỏi đáp) lặp **thu thập context, hành động, kiểm chứng** tới khi model ngừng gọi tool.",
    why: "Glossary định nghĩa agentic harness là bộ tool, cách quản lý context và môi trường chạy biến một model thành coding agent; Claude Code là harness, Claude là model bên trong (https://code.claude.com/docs/en/glossary). Ba pha hoà vào nhau: câu hỏi về code có thể chỉ cần thu thập context, còn sửa bug thì lặp cả ba pha nhiều lần (https://code.claude.com/docs/en/how-claude-code-works).",
  },
  story: {
    problem: "Coi Claude Code là chatbot thì khó hiểu vì sao nó tự đọc file, xin quyền chạy lệnh hay quên lời dặn cũ.",
    idea: "Model chỉ chọn bước tiếp theo; harness nạp context, kiểm quyền, chạy tool trên máy bạn và đưa kết quả về cho model.",
    tradeoff: "Mỗi tool call thêm kết quả vào context và tốn thêm thời gian; tool có tác động thật lên máy phải qua bước kiểm quyền.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-agent-loop.svg",
      caption: "Bảy bước đánh số khớp mục Một turn đi qua harness: nạp context, gửi prompt, gửi context cho model, kiểm quyền, chạy tool, đưa kết quả về context và kết thúc turn.",
      source: "https://code.claude.com/docs/en/how-claude-code-works",
    },
  ],
  sections: [
    {
      title: "Một turn đi qua harness",
      intro: "Bảy bước khớp sơ đồ. Bước 3 đến 6 lặp nhiều lần trong một turn, và bạn ngắt được ở bất kỳ bước nào.",
      flow: true,
      points: [
        {
          t: "**Nạp context khi mở session** — harness nạp system prompt, CLAUDE.md, auto memory, tên tool MCP và mô tả skill trước khi bạn gõ.",
          why: "CLAUDE.md và output style không nằm trong system prompt: chúng đến dưới dạng system reminder, tức tin nhắn harness tự chèn vào hội thoại (https://code.claude.com/docs/en/glossary). Schema tool MCP và thân skill chỉ nạp khi được dùng, nên lúc đầu chúng chỉ tốn chỗ cho tên và mô tả (https://code.claude.com/docs/en/context-window).",
        },
        {
          t: "**Prompt mở một turn** — turn chạy từ lúc bạn gửi tin nhắn tới lúc Claude trả lời xong, kèm số tool call bất kỳ.",
          why: "Đây là định nghĩa turn trong glossary; một session gồm nhiều turn (https://code.claude.com/docs/en/glossary). Stop hook chạy ở cuối mỗi turn, nên cuối turn là chỗ hợp để gắn phép kiểm tự động; cách dùng ở bài Hook: ép luật bằng code.",
        },
        {
          t: "**Harness gửi context cho model** — ở mỗi bước, model nhận toàn bộ context hiện có rồi quyết định trả lời hay gọi tool.",
          why: "Model chỉ biết những gì nằm trong context window. Mỗi session mới có context window mới, không mang hội thoại của session trước sang; muốn nhớ lâu thì dùng CLAUDE.md hoặc auto memory (https://code.claude.com/docs/en/how-claude-code-works). Ngân sách context và compact ở bài Context, model & chi phí phiên.",
        },
        {
          t: "**Model gọi tool, harness kiểm quyền** — model chỉ trả về tên tool và input; harness đối chiếu permission rule và permission mode, có thể hỏi bạn.",
          why: "Model không tự chạy gì, nên mọi tác động lên máy đều đi qua harness. Permission rule được xét theo thứ tự deny, ask, allow và rule khớp đầu tiên thắng (https://code.claude.com/docs/en/glossary). Cú pháp rule và các mode ở bài Quyền & permission mode; vòng lặp tương tự khi tự viết trên API ở bài LLM Agent: tool use và vòng lặp.",
        },
        {
          t: "**Tool chạy trên máy bạn** — tool đọc file, sửa file, chạy lệnh shell hoặc tải trang web trong môi trường của bạn.",
          why: "Claude truy cập được project, terminal (mọi lệnh bạn chạy được), trạng thái git, CLAUDE.md và các extension bạn cấu hình (https://code.claude.com/docs/en/how-claude-code-works). Checkpoint chỉ hoàn tác thay đổi file; tác động lên database, API hay deploy thì không hoàn tác được, nên bước kiểm quyền mới quan trọng.",
        },
        {
          t: "**Kết quả quay lại context** — nội dung file, output lệnh hoặc lỗi được thêm vào context; model dựa vào đó chọn bước tiếp theo.",
          why: "Mỗi lần dùng tool trả về thông tin cho quyết định tiếp theo, nên Claude chuỗi được hàng chục hành động và tự sửa hướng giữa chừng (https://code.claude.com/docs/en/how-claude-code-works). Output lớn không vào hết: lệnh Bash thành công trả inline khoảng 30.000 ký tự, vượt quá thì Claude nhận đường dẫn file kèm bản xem trước. Lệnh lỗi chỉ trả inline khoảng 10.000 ký tự; dài hơn thì Claude chỉ nhận một đoạn đầu và cuối, không kèm đường dẫn file (https://code.claude.com/docs/en/tools-reference).",
        },
        {
          t: "**Trả lời text, turn kết thúc** — khi model trả lời xong mà không gọi thêm tool, turn dừng và chờ prompt tiếp theo.",
          why: "Nếu không có phép kiểm chạy được như test hay build, chính agent tự quyết khi nào là xong; glossary gọi cách cho Claude lặp tới khi phép kiểm đạt là verification loop (https://code.claude.com/docs/en/glossary). `Esc` huỷ tool call đang chạy; gõ thêm rồi `Enter` thì Claude đọc tin nhắn ngay sau khi tool call hiện tại xong, trong cùng turn (https://code.claude.com/docs/en/how-claude-code-works).",
        },
      ],
    },
    {
      title: "Ba pha: thu thập, hành động, kiểm chứng",
      intro: "Ba pha hoà vào nhau, không chạy theo thứ tự cố định. Model chọn việc tiếp theo dựa trên điều vừa học được ở bước trước.",
      table: {
        head: ["Loại việc", "Claude làm gì", "Tool hay dùng"],
        rows: [
          ["Thu thập context", "Tìm và đọc code liên quan, xem lỗi, tra tài liệu.", "`Read`, `Grep`, `Glob`, `Bash`, `WebFetch`."],
          ["Hành động", "Sửa file, tạo file, chạy lệnh build hoặc migration.", "`Edit`, `Write`, `Bash`."],
          {
            cells: ["Kiểm chứng", "Chạy test hoặc build rồi đọc output để biết sửa đã đúng chưa.", "`Bash`, `Read`."],
            why: "Với yêu cầu \"fix the failing tests\", docs mô tả Claude chạy bộ test, đọc lỗi, tìm file nguồn, đọc file, sửa, rồi chạy test lại để kiểm chứng (https://code.claude.com/docs/en/how-claude-code-works). Bước cuối là kiểm chứng; thiếu nó thì vòng lặp dừng ở chỗ trông có vẻ đúng.",
          },
        ],
      },
    },
    {
      title: "Bộ tool có sẵn",
      intro: "Cột Cần quyền nói tool có hỏi bạn ở mode Manual hay không. Tên tool là chuỗi chính xác dùng trong permission rule, subagent và hook matcher.",
      table: {
        head: ["Tool", "Làm gì", "Cần quyền"],
        rows: [
          {
            cells: ["`Read`", "Đọc file văn bản, ảnh, PDF, notebook; không đọc thư mục.", "Không, nếu file nằm trong thư mục làm việc."],
            why: "Mỗi lần đọc trả tối đa 25.000 token và từ chối đọc cả file trên 256 KB, nên Claude đọc file lớn theo từng đoạn bằng `offset` và `limit` (https://code.claude.com/docs/en/tools-reference). `Read`, `Grep`, `Glob` vẫn hỏi quyền khi đường dẫn nằm ngoài thư mục làm việc.",
          },
          {
            cells: ["`Grep`, `Glob`", "Tìm nội dung bằng regex của ripgrep; tìm file theo pattern tên.", "Không."],
            why: "Mặc định hai tool này chỉ có trên Windows; trên macOS, Linux và WSL, Claude tìm bằng `find` và `grep` qua `Bash` (https://code.claude.com/docs/en/tools-reference). `Grep` bỏ qua file trong `.gitignore`; `Glob` mặc định không bỏ qua và trả tối đa 100 file, sắp theo thời gian sửa.",
          },
          {
            cells: ["`Edit`", "Thay đúng một chuỗi cũ bằng chuỗi mới trong file.", "Có."],
            why: "`old_string` phải khớp từng ký tự và xuất hiện đúng một lần; nếu không, Claude đưa thêm ngữ cảnh hoặc dùng `replace_all` (https://code.claude.com/docs/en/tools-reference). Claude phải đọc file trong hội thoại trước khi sửa, và Opus 4.6, Haiku 4.5 cùng các model cũ hơn luôn bắt buộc điều này. Model mới hơn được sửa file chưa đọc nếu việc đọc nó không cần hỏi quyền.",
          },
          ["`Write`", "Tạo file mới hoặc ghi đè toàn bộ một file.", "Có."],
          {
            cells: ["`Bash`", "Chạy lệnh shell: build, test, git, cài package.", "Có, trừ nhóm lệnh chỉ đọc có sẵn."],
            why: "Mỗi lệnh chạy trong một process riêng: biến `export` không sang lệnh sau, còn `cd` chỉ giữ ở session chính khi lệnh thoát với mã 0 và kết thúc trong project. Timeout mặc định 2 phút, trần 10 phút, chỉnh bằng `BASH_DEFAULT_TIMEOUT_MS` và `BASH_MAX_TIMEOUT_MS` (https://code.claude.com/docs/en/tools-reference). Tool `PowerShell` chạy lệnh PowerShell native: trên Windows thường bật sẵn, trên macOS, Linux và WSL thì phải tự bật.",
          },
          ["`WebFetch`, `WebSearch`", "Tải nội dung một URL; tìm kiếm trên web.", "Có."],
          {
            cells: ["`Agent`", "Sinh subagent có context window riêng, nhận lại kết quả cuối.", "Không; tool call của subagent vẫn bị kiểm."],
            why: "Parent chỉ thấy kết quả cuối, không thấy các tool call trung gian của subagent, nên giao việc đọc nhiều file cho subagent giữ context chính gọn (https://code.claude.com/docs/en/tools-reference). Cách định nghĩa subagent ở bài Subagent trong Claude Code.",
          },
          ["`Skill`", "Chạy một skill ngay trong hội thoại chính.", "Tuỳ skill."],
          ["`AskUserQuestion`", "Hỏi bạn câu trắc nghiệm để làm rõ yêu cầu.", "Không."],
          ["`EnterPlanMode`, `ExitPlanMode`", "Vào plan mode; trình kế hoạch để bạn duyệt trước khi làm.", "Vào thì không; ra thì có."],
        ],
      },
      points: [
        {
          t: "Tool từ MCP server được thêm vào bộ tool; lúc đầu chỉ tên tool vào context, schema nạp khi Claude cần dùng.",
          why: "Cơ chế này gọi là tool search, nên một server MCP không dùng tới gần như không chiếm context (https://code.claude.com/docs/en/glossary). Cách nối server ở bài MCP: nối Claude với hệ thống ngoài.",
        },
        {
          t: "Bộ tool thực tế tuỳ provider, hệ điều hành và settings; hỏi Claude \"What tools do you have access to?\" để biết.",
          why: "Danh sách tool chính xác của MCP server xem bằng `/mcp` (https://code.claude.com/docs/en/tools-reference). Skill không thêm tool mới mà chạy qua tool `Skill` có sẵn.",
        },
      ],
    },
    {
      title: "Context lúc mở session",
      intro: "Thứ nạp sẵn chiếm chỗ ở mọi request; thứ nạp khi cần chỉ chiếm chỗ khi dùng. Ngân sách và compact ở bài Context, model & chi phí phiên.",
      table: {
        head: ["Thành phần", "Khi nào vào context", "Ghi chú"],
        rows: [
          {
            cells: ["System prompt", "Mọi request, đứng trước hội thoại.", "Hướng dẫn dùng tool, an toàn và định dạng."],
            why: "Cờ `--append-system-prompt` thêm chữ vào system prompt, còn `--system-prompt` thay hẳn nó (https://code.claude.com/docs/en/glossary). System prompt cũng là tầng đầu tiên của prompt cache của Claude Code.",
          },
          {
            cells: ["CLAUDE.md và rule không có `paths`", "Lúc mở session, dưới dạng system reminder.", "Hướng dẫn do bạn viết, Claude đọc nhưng không bị ép."],
            why: "CLAUDE.md gốc project và rule không có frontmatter `paths:` được nạp lại sau compaction, còn lời dặn chỉ nằm trong hội thoại thì có thể mất (https://code.claude.com/docs/en/context-window). Cách viết ở bài CLAUDE.md, rules & auto memory.",
          },
          {
            cells: ["Auto memory", "Lúc mở session: 200 dòng hoặc 25 KB đầu của `MEMORY.md`.", "Ghi chú Claude tự lưu cho từng repo."],
            why: "Khi auto memory bật, phần đầu của `MEMORY.md` (200 dòng hoặc 25 KB, tuỳ cái nào tới trước) nạp lúc mở session; các file chủ đề nó trỏ tới chỉ được đọc khi cần (https://code.claude.com/docs/en/how-claude-code-works).",
          },
          ["Tool MCP", "Lúc mở session chỉ có tên tool và hướng dẫn của server.", "Schema đầy đủ nạp khi Claude dùng tool."],
          {
            cells: ["Skill", "Lúc mở session chỉ có mô tả của skill.", "Thân skill nạp khi skill được dùng."],
            why: "Skill chỉ gọi bằng tay thì đặt `disable-model-invocation: true` để giấu cả mô tả khỏi context tới khi cần (https://code.claude.com/docs/en/how-claude-code-works).",
          },
          ["Thông tin môi trường và git", "Lúc mở session.", "Branch hiện tại, thay đổi chưa commit, commit gần đây."],
          {
            cells: ["CLAUDE.md thư mục con, rule có `paths`", "Khi Claude đọc hoặc sửa file khớp.", "Hướng dẫn chỉ áp cho một phần codebase."],
            why: "Chúng vào message history theo file kích hoạt, nên compaction tóm tắt chúng cùng phần còn lại rồi nạp lại khi Claude chạm file khớp lần nữa (https://code.claude.com/docs/en/context-window).",
          },
          ["File đã đọc, output lệnh", "Mỗi lần tool chạy trong turn.", "Tăng dần theo từng bước của vòng lặp."],
        ],
      },
    },
    {
      title: "Thư mục .claude/ và ~/.claude/",
      intro: "CLAUDE.md và rules là hướng dẫn cho Claude đọc. Settings là luật harness ép, dù Claude có làm theo hay không.",
      table: {
        head: ["File", "Phạm vi", "Vai trò"],
        rows: [
          ["`CLAUDE.md`", "Project (commit) hoặc `~/.claude/`.", "Hướng dẫn, nạp ở mọi session."],
          ["`.claude/rules/*.md`", "Project hoặc `~/.claude/rules/`.", "Hướng dẫn chia theo chủ đề, có thể giới hạn theo đường dẫn."],
          {
            cells: ["`.claude/settings.json`", "Project, commit.", "Luật được ép: permission, hook, biến môi trường, model."],
            why: "File này thắng `~/.claude/settings.json` nhưng thua `settings.local.json`, cờ `--settings` và managed settings (https://code.claude.com/docs/en/claude-directory). Chi tiết các tầng ở bài Settings: các tầng & ưu tiên.",
          },
          ["`.claude/settings.local.json`", "Project, không commit.", "Ghi đè cá nhân, thắng `settings.json` của project."],
          ["`.claude/skills/<tên>/SKILL.md`", "Project hoặc `~/.claude/skills/`.", "Skill gọi bằng `/tên` hoặc Claude tự chọn khi hợp."],
          ["`.claude/agents/*.md`", "Project hoặc `~/.claude/agents/`.", "Subagent với prompt, tool và model riêng."],
          ["`.mcp.json` ở gốc project", "Project, commit.", "MCP server dùng chung cho cả team."],
          ["`~/.claude.json`", "Chỉ user.", "Tài khoản, các project bạn đã tin cậy (trust), MCP server cá nhân."],
          {
            cells: ["`~/.claude/projects/`", "Chỉ user.", "Transcript `.jsonl` của từng session và auto memory."],
            why: "Transcript là file văn bản thường, không mã hoá, chứa cả output tool như nội dung `.env` nếu Claude từng đọc; mặc định bị xoá sau `cleanupPeriodDays` là 30 ngày (https://code.claude.com/docs/en/claude-directory).",
          },
        ],
      },
    },
    {
      title: "Cây thư mục mẫu",
      intro: "Một project điển hình, chú thích file nào commit. Trên Windows, `~/.claude` là `%USERPROFILE%\\.claude`.",
      code: {
        lang: "text",
        lines: [
          "my-repo/",
          ["├── CLAUDE.md", "hướng dẫn project, commit"],
          ["├── CLAUDE.local.md", "ghi chú riêng, thêm vào .gitignore"],
          ["├── .mcp.json", "MCP server của team, commit"],
          "└── .claude/",
          ["    ├── settings.json", "permission, hook, env; commit"],
          ["    ├── settings.local.json", "ghi đè cá nhân, không commit"],
          ["    ├── rules/testing.md", "rule theo chủ đề"],
          ["    ├── skills/deploy/SKILL.md", "chạy bằng /deploy"],
          ["    └── agents/reviewer.md", "subagent riêng"],
          "",
          "~/.claude/",
          ["├── CLAUDE.md", "hướng dẫn cho mọi project"],
          ["├── settings.json", "settings cấp user"],
          ["└── projects/<project>/", "transcript .jsonl, memory/"],
        ],
      },
      points: [
        {
          t: "Đặt `CLAUDE_CONFIG_DIR` để Claude Code dùng thư mục khác thay cho `~/.claude`.",
          why: "Biến này đổi nơi chứa settings cá nhân, lịch sử session, plugin và `.claude.json` (https://code.claude.com/docs/en/claude-directory).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Luật bắt buộc thì đặt vào settings dưới dạng permission hoặc hook, đừng chỉ viết trong CLAUDE.md.",
      why: "Docs khuyên dùng hook hoặc permission cho hành vi phải ép, vì CLAUDE.md và rules là hướng dẫn mà Claude Code không ép (https://code.claude.com/docs/en/claude-directory). Ví dụ: chặn đọc `.env` bằng một rule deny chắc hơn một dòng dặn trong CLAUDE.md.",
    },
    {
      t: "Claude làm theo luật bạn không viết? Có thể đó là system reminder; chạy `/context` để xem context đang chứa gì.",
      why: "Ví dụ dòng `Co-Authored-By` trong commit đến từ attribution mà harness tự thêm; đổi bằng setting `attribution` (https://code.claude.com/docs/en/how-claude-code-works).",
    },
  ],
  cards: [
    ["Claude Code khác Claude ở đâu?", "Claude là model, chỉ suy luận và trả về text hoặc tool call. Claude Code là harness: nạp context, kiểm quyền, chạy tool và lặp vòng."],
    ["Trước khi bạn gõ prompt đầu tiên, context đã có gì?", "System prompt, CLAUDE.md, phần đầu `MEMORY.md`, tên tool MCP, mô tả skill và thông tin môi trường, git. Schema tool MCP và thân skill chỉ nạp khi dùng."],
    ["Gọi tool `Agent` có cần quyền không?", "Bản thân việc sinh subagent không hỏi quyền, nhưng từng tool call của subagent vẫn bị kiểm theo permission rule của bạn."],
  ],
});
