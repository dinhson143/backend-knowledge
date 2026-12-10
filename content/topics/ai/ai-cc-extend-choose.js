BK.topic({
  id: "ai-cc-extend-choose",
  track: "ai",
  section: "ai-claude-code",
  title: "Chọn cơ chế mở rộng nào",
  goal: "Chọn đúng cơ chế mở rộng cho từng nhu cầu và biết mỗi cơ chế tốn bao nhiêu context",
  needs: ["ai-cc-plugins", "ai-cc-subagents"],
  tldr: {
    t: "CLAUDE.md cho điều luôn cần biết, skill cho điều lúc cần lúc không, MCP cho hệ thống ngoài, subagent cho việc làm ngập context. Điều bắt buộc mọi lần thì giao hook.",
    why: "CLAUDE.md, rule, skill và output style đều là chỉ dẫn Claude đọc rồi tự áp dụng, nên không có gì bảo đảm. Hook thì do Claude Code chạy khi tới một sự kiện trong vòng đời, không chờ Claude quyết định (https://code.claude.com/docs/en/features-overview). Plugin không phải cơ chế mới, chỉ là lớp đóng gói các cơ chế đó để mang sang repo khác.",
  },
  story: {
    problem: "Bạn dồn checklist deploy, schema database và lệnh cấm sửa `.env` vào CLAUDE.md; context phình ra mà Claude vẫn có lúc sửa `.env`.",
    idea: "Mỗi nhu cầu một cơ chế: quy ước ở CLAUDE.md, checklist thành skill, database qua MCP, lệnh cấm thành hook.",
    tradeoff: "Nhiều cơ chế là nhiều chỗ phải tìm khi Claude làm sai; description của các skill chồng nhau thì Claude chọn nhầm.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-extend-choose.svg",
      caption: "Bảy bước đánh số khớp với mục \"Thêm dần theo dấu hiệu\": mỗi dấu hiệu dẫn tới một cơ chế, màu ô cho biết cơ chế đó nạp vào context ra sao.",
      source: "https://code.claude.com/docs/en/features-overview",
    },
  ],
  sections: [
    {
      title: "Thêm dần theo dấu hiệu",
      intro: "Đa số team thêm cơ chế theo thứ tự dưới đây, mỗi cơ chế khi gặp dấu hiệu của nó. Không cần dựng đủ bảy cơ chế từ đầu.",
      flow: true,
      points: [
        {
          t: "**Sửa CLAUDE.md** — Claude sai cùng một quy ước hoặc lệnh hai lần thì ghi vào CLAUDE.md; file dài quá thì tách sang `.claude/rules/`.",
          why: "Trang Extend Claude Code coi lỗi lặp lại là thứ cần sửa trong CLAUDE.md, không phải nhắc một lần trong chat, và khuyên giữ file dưới 200 dòng (https://code.claude.com/docs/en/features-overview). Rule có frontmatter `paths` chỉ nạp khi Claude đọc, ghi hoặc sửa file khớp, nên đỡ tốn context (https://code.claude.com/docs/en/claude-directory). Cách viết ở bài CLAUDE.md, rule & auto memory.",
        },
        {
          t: "**Chọn output style** — bạn cứ phải nhắc Claude trả lời ngắn hơn, giải thích thêm hoặc theo một định dạng thì đặt output style.",
          why: "Output style là chỉ dẫn về vai trò, giọng và định dạng, gửi kèm mọi request trong phiên (https://code.claude.com/docs/en/output-styles). CLAUDE.md nói Claude cần biết gì về project; output style nói Claude trả lời ra sao. Style chỉ áp cho hội thoại chính và cho fork (subagent mang theo toàn bộ hội thoại và system prompt của phiên cha); subagent thường chạy system prompt riêng nên không bị style đổi. Cách tạo và chọn style ở bài Settings: các tầng & ưu tiên.",
        },
        {
          t: "**Lưu thành skill** — bạn gõ lại cùng prompt mở đầu, hoặc dán cùng quy trình nhiều bước lần thứ ba, thì lưu thành skill.",
          why: "Skill chỉ để description trong context; thân skill nạp khi bạn gõ `/<tên>` hoặc khi Claude thấy việc khớp description (https://code.claude.com/docs/en/features-overview). Skill có tác dụng phụ như deploy nên đặt `disable-model-invocation: true`: chỉ bạn gọi được và description không chiếm context. Cách viết ở bài Slash command & skill.",
        },
        {
          t: "**Nối MCP server** — bạn cứ phải chép dữ liệu từ một tab trình duyệt mà Claude không thấy thì nối hệ thống đó bằng MCP.",
          why: "MCP cho Claude tool để đọc và hành động trên hệ thống ngoài, còn server lo kết nối và xác thực (https://code.claude.com/docs/en/features-overview). Lúc mở phiên chỉ tên tool và chỉ dẫn của server được nạp. Schema đầy đủ chờ tới khi Claude cần, nhờ tool search: cơ chế tìm và nạp schema của tool lúc cần, bật mặc định. Cấu hình ở bài MCP: nối Claude với hệ thống ngoài.",
        },
        {
          t: "**Giao subagent** — một việc phụ đổ vào hội thoại nhiều output bạn sẽ không đọc lại thì giao nó cho subagent.",
          why: "Subagent chạy vòng riêng trong context riêng và chỉ trả bản tóm tắt, nên hàng chục file nó đọc không chiếm context chính (https://code.claude.com/docs/en/features-overview). Đổi lại, phiên chính không thấy các bước trung gian của nó. Cách định nghĩa ở bài Subagent trong Claude Code.",
        },
        {
          t: "**Viết hook** — bạn muốn một việc xảy ra mọi lần mà không phải nhắc, như lint sau mỗi lần sửa file, thì viết hook.",
          why: "Claude Code tự chạy hook khi tới sự kiện như `PreToolUse` hay `PostToolUse`; hook có thể là lệnh shell, HTTP request, MCP tool, prompt hoặc subagent (https://code.claude.com/docs/en/features-overview). Hook không tốn context trừ khi nó trả output vào hội thoại. Cú pháp ở bài Hook: ép luật bằng code.",
        },
        {
          t: "**Đóng gói plugin** — một repo thứ hai cần đúng bộ cấu hình đó thì gói skill, agent, hook và MCP server thành plugin.",
          why: "Plugin cài một lần là có cả bộ; skill trong plugin mang namespace như `/my-plugin:review` nên không đè skill khác (https://code.claude.com/docs/en/features-overview). Plugin còn mang được output style (https://code.claude.com/docs/en/output-styles). Cách tạo và phân phối ở bài Plugin & marketplace.",
        },
      ],
    },
    {
      title: "Chọn theo việc cần làm",
      intro: "Đọc theo cột đầu: việc bạn cần. Cột cuối nói vì sao cơ chế đó hợp hơn những cơ chế gần giống nó.",
      table: {
        head: ["Bạn cần", "Dùng", "Đặt ở", "Vì sao chọn nó"],
        rows: [
          {
            cells: ["Claude luôn biết lệnh build, quy ước, cấu trúc repo", "CLAUDE.md", "`CLAUDE.md` ở gốc repo hoặc `~/.claude/`", "Nạp mọi phiên, không phụ thuộc Claude có gọi hay không."],
            why: "CLAUDE.md nạp lúc mở phiên và có mặt ở mọi request (https://code.claude.com/docs/en/features-overview). Bản ở `~/.claude/CLAUDE.md` áp cho mọi project trên máy; bản ở repo commit được để cả team dùng (https://code.claude.com/docs/en/claude-directory).",
          },
          {
            cells: ["Quy ước riêng cho một ngôn ngữ hoặc một thư mục", "Rule có `paths`", "`.claude/rules/*.md`", "Chỉ nạp khi Claude chạm file khớp, CLAUDE.md đỡ phình."],
            why: "Rule không có `paths` nạp lúc mở phiên như CLAUDE.md; rule có `paths` chỉ nạp khi Claude đọc, ghi hoặc sửa file khớp (https://code.claude.com/docs/en/claude-directory). Rule vẫn là chỉ dẫn, Claude Code không ép.",
          },
          ["Mọi câu trả lời theo một giọng, độ dài hoặc định dạng", "Output style", "`.claude/output-styles/*.md`", "Bật tắt bằng một lệnh, không lẫn với thông tin về project."],
          {
            cells: ["Tài liệu tra cứu dùng thỉnh thoảng, quy trình gọi bằng `/tên`", "Skill", "`.claude/skills/<tên>/SKILL.md`", "Chỉ description nằm trong context cho tới khi dùng."],
            why: "Skill có hai dạng: tham khảo (style guide API mà Claude dùng suốt phiên) và hành động (`/deploy` chạy quy trình deploy) (https://code.claude.com/docs/en/features-overview). Cả hai đều chỉ nạp thân khi được gọi.",
          },
          {
            cells: ["Đọc, ghi dữ liệu ở database, Slack, trình duyệt", "MCP server", "`.mcp.json` (dùng chung) hoặc `~/.claude.json`", "Server lo kết nối và xác thực; skill chỉ dạy cách dùng."],
            why: "`.mcp.json` ở gốc repo giữ server cả team dùng; server riêng của bạn nằm trong `~/.claude.json` (https://code.claude.com/docs/en/claude-directory). MCP project chỉ nạp sau khi bạn duyệt nó.",
          },
          ["Việc đọc nhiều file, chạy song song hoặc cần bộ tool riêng", "Subagent", "`.claude/agents/*.md`", "Làm trong context riêng, chỉ tóm tắt quay về phiên chính."],
          {
            cells: ["Chặn lệnh nguy hiểm, format sau khi sửa, gửi thông báo", "Hook", "Khối `hooks` trong `settings.json`", "Chạy mọi lần mà không cần Claude nhớ hay đồng ý."],
            why: "Settings được Claude Code áp trực tiếp, khác CLAUDE.md là thứ Claude đọc như lời khuyên (https://code.claude.com/docs/en/claude-directory). Vì vậy luật phải luôn đúng nên nằm ở hook hoặc luật quyền.",
          },
          ["Mang cùng bộ cấu hình sang nhiều repo hoặc chia cho người khác", "Plugin", "Marketplace chứa plugin", "Cài một lần thay vì chép từng file qua từng repo."],
        ],
      },
    },
    {
      title: "Mỗi cơ chế tốn bao nhiêu context",
      intro: "Context thừa không chỉ làm đầy cửa sổ context mà còn thêm nhiễu, khiến skill gọi sai hoặc Claude quên quy ước. Cách nạp quyết định chi phí.",
      table: {
        head: ["Cơ chế", "Nạp lúc", "Nạp gì", "Tốn context"],
        rows: [
          ["CLAUDE.md, rule không `paths`", "Lúc mở phiên.", "Toàn bộ nội dung file.", "Có mặt ở mọi request."],
          ["Rule có `paths`", "Khi Claude đọc, ghi hoặc sửa file khớp.", "Toàn bộ rule đó.", "Không tốn gì cho tới khi chạm file khớp."],
          {
            cells: ["Output style", "Lúc mở phiên và khi đổi style.", "Toàn bộ chỉ dẫn của style đang bật.", "Có mặt ở mọi request; style Default không thêm gì."],
            why: "Style tự viết còn bỏ phần chỉ dẫn kỹ thuật phần mềm mặc định của Claude Code, trừ khi đặt `keep-coding-instructions: true` (https://code.claude.com/docs/en/output-styles). Prompt caching giảm chi phí đầu vào của style sau request đầu tiên.",
          },
          {
            cells: ["Skill", "Lúc mở phiên, rồi khi được dùng.", "Description trước, thân đầy đủ khi dùng.", "Thấp: chỉ description có mặt ở mọi request."],
            why: "Skill đặt `disable-model-invocation: true` không đưa description vào context, nên tốn 0 cho tới khi bạn gọi (https://code.claude.com/docs/en/features-overview). Với skill không phải của bạn, setting `skillOverrides` làm được điều tương tự mà không sửa file.",
          },
          {
            cells: ["MCP server", "Lúc mở phiên.", "Tên tool và chỉ dẫn của server; schema khi cần.", "Thấp cho tới khi Claude dùng một tool."],
            why: "Tool search bật mặc định, nên tool MCP chưa dùng tới chỉ chiếm rất ít context (https://code.claude.com/docs/en/features-overview). Lệnh `/context all` cho biết mỗi tool MCP đã nạp tốn bao nhiêu token.",
          },
          {
            cells: ["Subagent", "Khi bạn hoặc Claude gọi.", "System prompt riêng, skill trong `skills:`, CLAUDE.md, prompt giao việc.", "Tách khỏi phiên chính; chỉ bản tóm tắt quay về."],
            why: "Subagent không nhận system prompt của Claude Code mà nhận system prompt của chính nó; hai subagent có sẵn Explore và Plan khởi động không có CLAUDE.md lẫn git status (https://code.claude.com/docs/en/features-overview). Riêng fork nạp toàn bộ hội thoại, system prompt và tool của phiên cha.",
          },
          ["Hook", "Khi tới sự kiện nó gắn vào.", "Không nạp gì, hook chạy bên ngoài.", "Bằng 0, trừ khi hook trả output vào hội thoại."],
          {
            cells: ["Plugin", "Theo từng thành phần nó mang.", "Skill, agent, hook, MCP bên trong nạp theo cách riêng.", "Bằng tổng chi phí các thành phần đang bật."],
            why: "Plugin chỉ gói skill, hook, subagent và MCP server thành một đơn vị cài đặt (https://code.claude.com/docs/en/features-overview). Mỗi thành phần bên trong vẫn nạp theo cơ chế của nó, nên plugin nhiều skill vẫn thêm nhiều description.",
          },
        ],
      },
    },
    {
      title: "Các cặp dễ nhầm",
      table: {
        head: ["Cặp", "Khác nhau ở", "Chọn thế nào"],
        rows: [
          {
            cells: ["CLAUDE.md và skill", "CLAUDE.md nạp mọi phiên; skill nạp khi được gọi hoặc khớp việc.", "Luôn cần biết thì CLAUDE.md; tài liệu tra cứu, quy trình `/tên` thì skill."],
            why: "Cả hai đều import được file bằng `@path`, nhưng chỉ skill khởi động được quy trình bằng `/<tên>` (https://code.claude.com/docs/en/features-overview).",
          },
          {
            cells: ["CLAUDE.md và output style", "CLAUDE.md giữ thông tin về project; style giữ giọng và định dạng trả lời.", "Đúng ở mọi style thì CLAUDE.md; muốn bật tắt được thì style."],
            why: "Mỗi lúc chỉ một style được bật, còn CLAUDE.md luôn nạp (https://code.claude.com/docs/en/features-overview). Cả hai đều là chỉ dẫn nên không cái nào được ép.",
          },
          {
            cells: ["Skill và subagent", "Skill thêm nội dung vào context đang chạy; subagent làm trong context riêng.", "Cần kiến thức thì skill; cần cô lập hoặc chạy song song thì subagent."],
            why: "Skill dùng chung được ở nhiều context; subagent có cửa sổ context riêng với token vào và ra riêng (https://code.claude.com/docs/en/features-overview). Khi context chính sắp đầy, subagent là cách đẩy việc đọc nhiều ra ngoài.",
          },
          {
            cells: ["Hook và skill", "Hook chạy tất định ở sự kiện; skill là chỉ dẫn Claude tự diễn giải.", "Không cần suy nghĩ và phải luôn chạy thì hook; cần suy luận thì skill."],
            why: "Câu \"không bao giờ sửa `.env`\" trong CLAUDE.md hay skill chỉ là lời yêu cầu; hook `PreToolUse` chặn lần sửa đó mới là ép buộc (https://code.claude.com/docs/en/features-overview).",
          },
          ["MCP và skill", "MCP cung cấp tool và dữ liệu; skill cung cấp kiến thức và quy trình.", "Thường dùng cả hai: MCP nối hệ thống, skill dạy cách dùng nó."],
          {
            cells: ["Subagent và dynamic workflow", "Với subagent, Claude quyết bước kế từng lượt; với workflow, script quyết.", "Vài việc nhỏ thì subagent; việc lớn cần kiểm chéo thì workflow."],
            why: "Dynamic workflow là script Claude viết để chạy nhiều subagent trong nền và trả một kết quả, hợp với audit cả codebase hay migration lớn (https://code.claude.com/docs/en/features-overview). Chi tiết ở bài Parallelism: team, workflow, worktree.",
          },
        ],
      },
    },
    {
      title: "Kết hợp các cơ chế",
      intro: "Setup thật thường dùng nhiều cơ chế cùng lúc, mỗi cơ chế lo đúng phần nó giỏi.",
      table: {
        head: ["Kết hợp", "Cách chạy", "Ví dụ"],
        rows: [
          ["Skill + MCP", "MCP mở kết nối; skill dạy Claude dùng kết nối đó đúng cách.", "MCP nối database, skill chứa schema và mẫu query của team."],
          {
            cells: ["Skill + subagent", "Skill khởi chạy subagent, hoặc subagent nạp sẵn skill.", "Skill `/audit` gọi ba subagent: bảo mật, hiệu năng, style."],
            why: "Subagent nạp sẵn skill qua trường `skills:` trong frontmatter; ngược lại skill đặt `context: fork` để chạy trong context tách riêng (https://code.claude.com/docs/en/features-overview).",
          },
          ["CLAUDE.md + skill", "CLAUDE.md giữ luật ngắn; skill giữ bản đầy đủ nạp khi cần.", "CLAUDE.md nhắc theo API convention, skill chứa cả style guide."],
          ["Hook + MCP", "Hook gọi hành động ở hệ thống ngoài qua MCP tool.", "Claude sửa file quan trọng thì hook gửi thông báo Slack."],
          {
            cells: ["Hook + skill", "Hook chạy linter và gửi lỗi cho Claude; skill dạy cách sửa.", "Hook `PostToolUse` chạy lint, skill `/fix-lint` ghi luật sửa của team."],
            why: "Hook `PostToolUse` có thể đưa lỗi lint về cho Claude qua exit code 2; cách Claude sửa lỗi theo luật riêng của team thì nằm trong skill (https://code.claude.com/docs/en/features-overview).",
          },
        ],
      },
    },
    {
      title: "Trùng tên ở nhiều nơi",
      intro: "Bản cá nhân chỉ áp cho bạn, bản project đi theo repo, bản tổ chức do admin đặt. Mỗi cơ chế xử lý chuyện trùng theo cách riêng.",
      table: {
        head: ["Cơ chế", "Khi có ở hai nơi"],
        rows: [
          {
            cells: ["CLAUDE.md, hook", "Tất cả cùng áp dụng, không bản nào đè bản nào."],
            why: "Khi các CLAUDE.md mâu thuẫn nhau, Claude có thể theo bên nào cũng được, nên phải giữ chúng nhất quán (https://code.claude.com/docs/en/features-overview).",
          },
          {
            cells: ["Skill", "Bản managed thắng; sau đó bản cá nhân thắng bản project."],
            why: "Skill của plugin mang tiền tố tên plugin, nên bạn dùng được cả nó lẫn skill cùng tên của mình (https://code.claude.com/docs/en/features-overview).",
          },
          ["Subagent", "Bản managed thắng; sau đó bản project thắng bản cá nhân."],
          {
            cells: ["MCP server", "Bản managed thắng; sau đó scope local, project, user theo thứ tự."],
            why: "Scope local là server bạn thêm riêng cho mình trong project này; project là server dùng chung trong `.mcp.json`; user là server bạn thêm cho mọi project (https://code.claude.com/docs/en/features-overview).",
          },
          {
            cells: ["Output style", "Style của project thắng style cùng tên ở `~/.claude/output-styles/`."],
            why: "Style ở `~/.claude/output-styles/` dùng được ở mọi project trên máy, trừ khi project có style cùng tên (https://code.claude.com/docs/en/claude-directory).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: một repo dùng nhiều cơ chế",
      intro: "Mỗi file lo một việc; cả thư mục `.claude/` commit được, trừ `settings.local.json` là bản cá nhân.",
      code: {
        lang: "text",
        lines: [
          "my-repo/",
          ["├── CLAUDE.md", "lệnh build, quy ước chung; nạp mọi phiên"],
          ["├── .mcp.json", "MCP server cả team dùng"],
          "└── .claude/",
          ["    ├── settings.json", "khối hooks: chặn sửa .env, lint sau mỗi lần sửa"],
          ["    ├── rules/api.md", "có paths: chỉ nạp khi Claude chạm code API"],
          ["    ├── skills/deploy/SKILL.md", "/deploy, đặt disable-model-invocation: true"],
          ["    ├── agents/researcher.md", "subagent đọc nhiều file, trả bản tóm tắt"],
          ["    └── output-styles/review.md", "giọng review, bật khi cần"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Câu hỏi đòi một luật luôn phải giữ thì chọn hook hoặc luật quyền, đừng chọn thêm lời dặn vào CLAUDE.md.",
      why: "CLAUDE.md, rule, skill và output style đều là chỉ dẫn mà Claude có thể bỏ sót; hook và luật quyền trong settings được Claude Code ép dù Claude có theo hay không (https://code.claude.com/docs/en/claude-directory).",
    },
    {
      t: "Context đầy thì hỏi từng thứ có cần ở mọi request không; không cần thì chuyển sang rule có `paths` hoặc skill.",
      why: "CLAUDE.md và output style có mặt ở mọi request, còn rule có `paths` và thân skill chỉ nạp khi cần (https://code.claude.com/docs/en/features-overview). Cách đo và dọn context ở bài Context, model & chi phí phiên.",
    },
  ],
  cards: [
    [
      "Team ghi trong CLAUDE.md \"luôn chạy test trước khi commit\" nhưng Claude thỉnh thoảng vẫn bỏ. Sửa thế nào?",
      "Thêm hook `PreToolUse` cho tool Bash: khi lệnh là `git commit` thì chạy test và chặn commit nếu test hỏng. CLAUDE.md chỉ là lời dặn, hook thì luôn chạy.",
    ],
    [
      "Một skill tra cứu đọc 40 file rồi đổ hết vào hội thoại chính. Giữ skill mà giảm context bằng cách nào?",
      "Cho skill chạy trong context riêng bằng `context: fork`, hoặc giao cho subagent có trường `skills:` nạp sẵn skill; chỉ bản tóm tắt quay về.",
    ],
    [
      "Claude cần đọc ticket Jira và phân loại theo quy trình của team. Dùng cơ chế nào?",
      "MCP server để đọc Jira, cộng một skill chứa quy trình phân loại. MCP lo kết nối và xác thực, skill lo cách làm.",
    ],
  ],
});
