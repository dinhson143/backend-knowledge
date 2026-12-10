BK.topic({
  id: "ai-cc-skills",
  track: "ai",
  section: "ai-claude-code",
  title: "Slash command & skill",
  goal: "Viết skill nạp đúng lúc, gọi bằng /tên hoặc để Claude tự dùng",
  needs: ["ai-claude-md"],
  tldr: {
    t: "**Skill** là thư mục có `SKILL.md` chứa hướng dẫn dùng lại; custom slash command nay cũng là skill. Bình thường chỉ name và description nằm trong context, thân và file kèm nạp khi cần.",
    why: "Claude Code đã gộp custom command vào skill: file trong `.claude/commands/` vẫn chạy, nhưng skill có thêm file kèm (https://code.claude.com/docs/en/skills). Cách nạp theo mức gọi là progressive disclosure, nên cài nhiều skill mà không trả context cho skill chưa dùng (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview). Skill theo chuẩn mở Agent Skills, nên cùng định dạng chạy được trên Claude API.",
  },
  story: {
    problem: "Mỗi lần deploy bạn dán lại cùng một checklist dài; hôm quên dán thì Claude bỏ bước chạy test.",
    idea: "Đóng gói checklist thành skill: bạn gõ `/deploy`, hoặc Claude tự nạp khi việc khớp description.",
    tradeoff: "Description mơ hồ thì skill không được gọi; thân skill chỉ là hướng dẫn nên Claude vẫn có thể bỏ sót.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-skills.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một skill đi từ đĩa vào context\": listing lúc khởi động, kích hoạt, render, nạp thân, đọc file kèm khi cần, gắn lại sau compaction.",
      source: "https://code.claude.com/docs/en/skills",
    },
  ],
  sections: [
    {
      title: "Lệnh có sẵn, nhóm theo việc",
      intro: "Gõ `/` để xem lệnh bạn đang có; danh sách đổi theo phiên bản, nền tảng và gói. Lệnh chỉ được nhận khi đứng đầu tin nhắn.",
      table: {
        head: ["Lúc nào", "Lệnh", "Làm gì"],
        rows: [
          {
            cells: ["Mở repo lần đầu", "`/init`, `/memory`, `/permissions`, `/mcp`", "Tạo và sửa CLAUDE.md, đặt luật quyền, nối MCP server."],
            why: "Trang Commands gợi ý đúng trình tự này cho phiên đầu tiên trong một repo (https://code.claude.com/docs/en/commands). Nội dung CLAUDE.md ở bài CLAUDE.md, rules & auto memory; luật quyền ở bài Quyền & permission mode.",
          },
          ["Đang làm việc", "`/plan`, `/model`, `/context`, `/compact`", "Vào plan mode, đổi model, xem và giải phóng context."],
          ["Trước khi ship", "`/diff`, `/code-review`, `/security-review`", "Xem thay đổi, tìm bug và lỗ hổng bảo mật trong diff."],
          ["Giữa các phiên", "`/clear`, `/resume`, `/branch`", "Bắt đầu lại, quay về phiên cũ hoặc rẽ nhánh hội thoại."],
          ["Quản lý mở rộng", "`/skills`, `/hooks`, `/plugin`, `/reload-skills`", "Xem skill, hook, plugin; nạp lại skill vừa thêm."],
          ["Khi có sự cố", "`/rewind`, `/doctor`, `/debug`", "Quay về checkpoint, kiểm tra cài đặt, đọc debug log."],
        ],
      },
      points: [
        {
          t: "**Built-in command và bundled skill** — built-in chạy logic viết sẵn trong CLI; bundled skill là prompt giao cho Claude, như skill bạn tự viết.",
          why: "Bảng lệnh đánh dấu riêng bundled skill, ví dụ `/code-review`, `/batch`, `/loop`, `/debug`, `/doctor` (https://code.claude.com/docs/en/commands). Vì là prompt, kết quả của bundled skill phụ thuộc model chứ không cố định như code. Setting `disableBundledSkills` tắt toàn bộ nhóm này (https://code.claude.com/docs/en/skills).",
        },
        {
          t: "**MCP prompt cũng thành lệnh** — MCP server có thể mở prompt, và prompt đó hiện trong menu `/` như một lệnh.",
          why: "Trang Commands xếp MCP prompt thành một nhóm lệnh riêng, bên cạnh lệnh có sẵn và skill (https://code.claude.com/docs/en/commands). Cách đặt tên và truyền đối số ở bài MCP: nối Claude với hệ thống ngoài.",
        },
      ],
    },
    {
      title: "Skill nằm ở đâu",
      intro: "Tên thư mục chứa `SKILL.md` thành tên lệnh. Cấp quyết định ai thấy skill và skill nào thắng khi trùng tên.",
      table: {
        head: ["Cấp", "Đường dẫn", "Dùng cho"],
        rows: [
          ["Enterprise", "`.claude/skills/<tên>/SKILL.md` trong thư mục managed settings", "Mọi user trên máy do tổ chức quản lý."],
          ["Cá nhân", "`~/.claude/skills/<tên>/SKILL.md`", "Mọi project của bạn trên máy này."],
          {
            cells: ["Project", "`.claude/skills/<tên>/SKILL.md`", "Repo hiện tại; commit lên git để cả nhóm dùng."],
            why: "Claude Code nạp skill project từ thư mục khởi động và mọi thư mục cha tới gốc repo (https://code.claude.com/docs/en/skills). Commit `.claude/skills/` là cách chia sẻ đơn giản nhất cho một nhóm.",
          },
          {
            cells: ["Thư mục con", "`<thư mục>/.claude/skills/<tên>/SKILL.md`", "Nạp khi Claude đọc hoặc sửa file trong thư mục đó."],
            why: "Cách này hợp với monorepo: skill của `apps/web` chỉ xuất hiện khi Claude làm việc ở đó (https://code.claude.com/docs/en/skills). Hai skill cùng tên ở hai thư mục con được gọi bằng tên có thư mục, ví dụ `/apps/web:deploy`.",
          },
          {
            cells: ["Plugin", "`<plugin>/skills/<tên>/SKILL.md`", "Nơi bật plugin, gọi bằng `/plugin:tên` nên không trùng."],
            why: "Skill của plugin có namespace nên không bao giờ đè skill khác (https://code.claude.com/docs/en/skills). Cách đóng gói và phân phối ở bài Plugin & marketplace.",
          },
        ],
      },
      points: [
        {
          t: "**Trùng tên** — enterprise thắng cá nhân, cá nhân thắng project; skill thắng file cùng tên trong `.claude/commands/`.",
          why: "Có `deploy` ở cả `~/.claude/skills/` và `.claude/skills/` của project thì `/deploy` chạy bản cá nhân (https://code.claude.com/docs/en/skills). Một skill cá nhân hoặc project tên `doctor` còn thay cả lệnh `/doctor` có sẵn.",
        },
        {
          t: "**Command kiểu cũ** — `.claude/commands/deploy.md` vẫn chạy thành `/deploy`; chuyển sang `.claude/skills/deploy/SKILL.md` để có file kèm.",
          why: "File command nhận cùng frontmatter với skill, trừ `name` và `paths` (https://code.claude.com/docs/en/skills). Trong `.claude/commands/`, thư mục con thành namespace: `frontend/component.md` thành `/frontend:component`.",
        },
      ],
    },
    {
      title: "Ví dụ: một SKILL.md",
      intro: "Phần giữa hai dòng `---` là frontmatter YAML; phần sau là hướng dẫn cho Claude. Dòng `---` đầu tiên phải nằm ở dòng 1 của file.",
      code: {
        lang: "markdown",
        lines: [
          "---",
          ["name: deploy", "không ghi thì lấy tên thư mục"],
          ["description: Deploy service lên staging hoặc production. Dùng khi user nhắc deploy.", "hiện trong menu `/`; ở đây Claude không tự gọi vì dòng `disable-model-invocation` bên dưới"],
          "argument-hint: [môi-trường]",
          ["disable-model-invocation: true", "chỉ bạn gọi được, Claude không tự chạy"],
          ["allowed-tools:", "duyệt sẵn, kể cả lệnh chèn bên dưới"],
          "  - Bash(git status *)",
          "  - Bash(./scripts/deploy.sh *)",
          "---",
          "",
          "Deploy lên môi trường $ARGUMENTS.",
          "",
          "## Trạng thái hiện tại",
          ["!`git status --short`", "output thay chỗ này trước khi Claude đọc"],
          "",
          "## Các bước",
          "1. Chạy test; test hỏng thì dừng và báo lại.",
          "2. Chạy ./scripts/deploy.sh $ARGUMENTS.",
          "3. Đối chiếu từng mục trong [checklist.md](checklist.md).",
        ],
      },
    },
    {
      title: "Các trường frontmatter hay dùng",
      intro: "Trong Claude Code mọi trường đều tuỳ chọn, nhưng nên có `description`. Tên trường sai chính tả bị bỏ qua mà không báo.",
      table: {
        head: ["Trường", "Tác dụng"],
        rows: [
          ["`name`", "Tên lệnh; mặc định là tên thư mục."],
          {
            cells: ["`description`, `when_to_use`", "Claude dựa vào đây để quyết định có dùng skill hay không."],
            why: "Hai trường cộng lại bị cắt ở 1.536 ký tự trong listing của Claude Code, nên đặt việc chính lên đầu (https://code.claude.com/docs/en/skills). Thiếu `description` thì Claude Code lấy dòng không rỗng đầu tiên của thân.",
          },
          ["`argument-hint`, `arguments`", "Gợi ý đối số khi gõ lệnh; đặt tên cho đối số để dùng `$tên`."],
          ["`disable-model-invocation`", "`true` thì chỉ bạn gọi; description rời khỏi context."],
          ["`user-invocable`", "`false` thì ẩn khỏi menu `/`; chỉ Claude gọi được."],
          {
            cells: ["`allowed-tools`, `disallowed-tools`", "Cho dùng tool không cần hỏi, hoặc rút tool khỏi Claude khi skill chạy."],
            why: "Quyền từ `allowed-tools` hết khi bạn gửi tin nhắn kế tiếp sau lượt gọi skill (https://code.claude.com/docs/en/skills). Muốn cho phép cả phiên thì thêm allow rule trong settings, xem bài Quyền & permission mode.",
          },
          ["`context`, `agent`", "`context: fork` chạy skill trong một subagent thuộc loại ghi ở `agent`."],
          {
            cells: ["`paths`", "Glob: skill chỉ kích hoạt khi Claude làm việc với file khớp mẫu."],
            why: "Mẫu glob tính từ thư mục làm việc chính, và file Claude đọc, sửa hoặc ghi phải nằm trong thư mục đó (https://code.claude.com/docs/en/skills). Skill không kích hoạt thì kiểm tra hai điều kiện này trước.",
          },
          ["`model`, `effort`", "Đổi model hoặc mức effort cho lượt chạy skill."],
          {
            cells: ["`hooks`", "Khai báo hook theo tên sự kiện, gắn riêng với skill này."],
            why: "Hook là code tất định chạy ở các điểm trong vòng đời, khác với hướng dẫn trong thân skill (https://code.claude.com/docs/en/skills). Sự kiện và cách viết hook ở bài Hook: ép luật bằng code.",
          },
        ],
      },
    },
    {
      title: "Một skill đi từ đĩa vào context",
      intro: "Sáu bước khớp với số trên hình. Bước 1 diễn ra mỗi phiên, bước 2 tới 5 mỗi lần gọi, bước 6 khi hội thoại bị compact.",
      flow: true,
      points: [
        {
          t: "**Đưa listing vào context** — lúc khởi động, Claude Code đưa name và description của mọi skill vào context, chưa nạp thân.",
          why: "Đây là mức 1 của progressive disclosure, khoảng 100 token mỗi skill theo tài liệu platform (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview). Trong Claude Code, listing có ngân sách bằng 1% context window; vượt thì description của skill ít dùng nhất bị bỏ trước (https://code.claude.com/docs/en/skills). Khi đó Claude chỉ thấy tên nên không khớp được request.",
        },
        {
          t: "**Kích hoạt** — bạn gõ `/tên đối số` ở đầu tin nhắn, hoặc Claude tự gọi Skill tool khi request khớp description.",
          why: "Tên skill nằm giữa câu, sau chữ bình thường, chỉ cho phép Claude dùng skill chứ không chạy ngay (https://code.claude.com/docs/en/skills). Ở terminal có thể xếp nhiều skill đầu tin nhắn, như `/write-tests /fix-issue 123`; với `claude -p` và Agent SDK chỉ skill đầu tiên được nạp. Deny Skill tool trong `/permissions` thì tắt mọi skill.",
        },
        {
          t: "**Render** — Claude Code thay `$ARGUMENTS`, `$0`, `$tên` bằng đối số, rồi chạy các lệnh shell được chèn và thay chỗ bằng output.",
          why: "Lệnh chèn không hiện hộp hỏi quyền: ngoài auto mode, kiểm tra quyền không trả về allow thì lần gọi bị huỷ, nên hãy duyệt sẵn lệnh đó trong `allowed-tools` (https://code.claude.com/docs/en/skills). Một lệnh trả exit code khác 0 làm huỷ cả lần gọi, trừ exit 1 của lệnh tìm kiếm và so sánh. Hook `PreToolUse` không chạy cho lệnh chèn; dùng `PreSkillShellCommand`.",
        },
        {
          t: "**Nạp thân vào hội thoại** — nội dung đã render vào hội thoại một lần và ở lại các lượt sau; Claude Code không đọc lại file.",
          why: "Vì thân chỉ vào một lần, hãy viết hướng dẫn áp cho cả việc, ví dụ \"chạy test sau mỗi lần sửa\" thay vì \"chạy test\" (https://code.claude.com/docs/en/skills). Gọi lại với nội dung giống hệt chỉ thêm một ghi chú ngắn, không chép thêm bản thứ hai. Tài liệu platform ước thân skill dưới 5 nghìn token (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview).",
        },
        {
          t: "**Đọc file kèm khi cần** — theo chỉ dẫn trong thân, Claude đọc file tham chiếu hoặc chạy script; chỉ phần đọc và output vào context.",
          why: "Đây là mức 3: file chưa đọc không tốn token, và code của script không vào context, chỉ output của nó vào (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview). Trong thân, trỏ tới script bằng `${CLAUDE_SKILL_DIR}` để đường dẫn đúng dù Claude đang ở thư mục nào (https://code.claude.com/docs/en/skills).",
        },
        {
          t: "**Gắn lại sau compaction** — Claude Code gắn lại lần gọi gần nhất của mỗi skill, giữ tối đa 5.000 token đầu.",
          why: "Các skill gắn lại dùng chung ngân sách 25.000 token, điền từ skill gọi gần nhất, nên skill gọi lâu rồi có thể mất hẳn (https://code.claude.com/docs/en/skills). Vì vậy đặt chỉ dẫn quan trọng ở đầu `SKILL.md`. Nếu sau compaction Claude không còn làm theo skill, hãy gọi lại skill đó để nạp đủ nội dung.",
        },
      ],
    },
    {
      title: "Ai được gọi skill",
      intro: "Mặc định cả bạn và Claude đều gọi được. Hai trường frontmatter chặn bớt một phía.",
      table: {
        head: ["Frontmatter", "Bạn gọi", "Claude tự gọi", "Description trong context"],
        rows: [
          ["Mặc định", "Có", "Có", "Có"],
          {
            cells: ["`disable-model-invocation: true`", "Có", "Không", "Không"],
            why: "Hợp với việc có tác động thật như deploy hay gửi tin: để mặc định thì Claude có thể tự gọi khi thấy khớp, trong khi việc như vậy nên chờ lệnh của bạn (https://code.claude.com/docs/en/skills). Description không còn trong context nên cũng không tốn ngân sách listing.",
          },
          {
            cells: ["`user-invocable: false`", "Không", "Có", "Có"],
            why: "Hợp với kiến thức nền, ví dụ quy ước của một hệ thống cũ, mà gõ thành lệnh thì không có nghĩa (https://code.claude.com/docs/en/skills). Description vẫn nằm trong listing nên Claude biết lúc nào cần nạp.",
          },
        ],
      },
      points: [
        {
          t: "**Đổi mà không sửa file** — setting `skillOverrides` đặt từng skill thành `on`, `name-only`, `user-invocable-only` hoặc `off`.",
          why: "`name-only` giữ tên trong listing nhưng bỏ description, nên giải phóng ngân sách listing cho skill quan trọng hơn (https://code.claude.com/docs/en/skills). Trong `/skills`, phím `t` sắp skill theo số token để thấy skill nào tốn nhất.",
        },
      ],
    },
    {
      title: "Chạy skill trong subagent",
      intro: "Với `context: fork`, skill không vào hội thoại chính mà chạy trong một subagent riêng. Cơ chế subagent ở bài Subagent trong Claude Code.",
      points: [
        {
          t: "**Thân skill thành prompt** — subagent nhận thân skill làm việc cần làm, loại subagent chọn bằng `agent`, mặc định `general-purpose`.",
          why: "Subagent không thấy lịch sử hội thoại, nên skill phải tự đủ: ghi rõ việc, đầu vào và kết quả mong muốn (https://code.claude.com/docs/en/skills). Một skill chỉ chứa quy ước mà không giao việc sẽ không cho subagent điều gì để làm.",
        },
        {
          t: "**Chạy nền theo mặc định** — bạn làm tiếp, kết quả về hội thoại khi xong; `background: false` thì chờ ngay trong lượt gọi.",
          why: "`background` mặc định `true` (https://code.claude.com/docs/en/skills). Với `claude -p` hoặc Agent SDK, Claude Code vẫn chờ kết quả dù không đặt `background: false`.",
        },
      ],
    },
    {
      title: "Agent Skills ngoài Claude Code",
      intro: "Skill theo chuẩn mở Agent Skills, nên cùng một thư mục dùng được trên Claude API và claude.ai. Mỗi nơi có ràng buộc riêng.",
      points: [
        {
          t: "**Chuẩn mở** — định dạng `SKILL.md` theo chuẩn Agent Skills; Claude Code thêm invocation control, chạy trong subagent và chèn context động.",
          why: "Chuẩn được mô tả ở https://agentskills.io và dùng được với nhiều công cụ AI (https://code.claude.com/docs/en/skills). Các trường chỉ Claude Code hiểu phải bỏ khi mang skill lên claude.ai hay API.",
        },
        {
          t: "**Trên Messages API** — khai báo skill trong `container.skills` và thêm code execution tool; skill chạy trong container của tool đó.",
          why: "Skill dựng sẵn có `type` là `anthropic` (`pptx`, `xlsx`, `docx`, `pdf`); skill tự viết có `type` là `custom`, upload qua `POST /v1/skills` (https://platform.claude.com/docs/en/build-with-claude/skills-guide). Một request khai báo tối đa 20 skill. Skill upload qua API dùng chung cho cả workspace (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview).",
        },
        {
          t: "**Container trên API không có mạng** — skill không gọi API ngoài được và không cài thêm package lúc chạy.",
          why: "Chỉ có các package cài sẵn trong môi trường code execution (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview). Trong Claude Code thì ngược lại: skill có quyền mạng như mọi chương trình khác trên máy bạn.",
        },
        {
          t: "**Frontmatter khắt khe hơn** — upload lên claude.ai hay Skills API chỉ nhận `name`, `description`, `license`, `compatibility`, `metadata`, `allowed-tools`.",
          why: "Có trường khác như `argument-hint` thì upload báo lỗi (https://code.claude.com/docs/en/skills). Ở đó `name` và `description` là bắt buộc: `name` tối đa 64 ký tự chữ thường, số, gạch ngang, không chứa `anthropic` hay `claude`; `description` tối đa 1.024 ký tự (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview).",
        },
        {
          t: "**Không tự đồng bộ** — skill upload lên API không có trên claude.ai và ngược lại; skill của Claude Code nằm trên filesystem.",
          why: "Tài liệu platform yêu cầu quản lý và upload riêng cho từng nơi dùng (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview). Ngoại lệ phía Claude Code: skill bật trên tài khoản claude.ai có mặt trong phiên terminal đã đăng nhập (https://code.claude.com/docs/en/skills).",
        },
      ],
    },
    {
      title: "Ví dụ: gọi skill qua Messages API",
      intro: "Body gửi tới `POST /v1/messages` kèm header `anthropic-version`. Model id, giá trị header và tên kiểu tool đều đổi theo thời gian.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"claude-opus-5-5\",", "đổi theo thời gian; tra bằng Models API"],
          "  \"max_tokens\": 4096,",
          "  \"container\": {",
          "    \"skills\": [",
          ["      { \"type\": \"anthropic\", \"skill_id\": \"xlsx\", \"version\": \"latest\" }", "skill tự viết: type custom, skill_id do API cấp"],
          "    ]",
          "  },",
          ["  \"tools\": [{ \"type\": \"code_execution_20250825\", \"name\": \"code_execution\" }],", "bắt buộc; tra tên kiểu mới ở trang code execution tool"],
          "  \"messages\": [{ \"role\": \"user\", \"content\": \"Tạo bảng tính doanh thu theo quý\" }]",
          "}",
        ],
      },
    },
    {
      title: "Viết skill để được dùng đúng",
      points: [
        {
          t: "**Description: làm gì, khi nào** — viết ở ngôi thứ ba, chứa từ khoá mà user hay dùng khi nhờ việc đó.",
          why: "Description được chèn vào system prompt, và Claude dựa vào nó để chọn giữa có khi hơn 100 skill; đổi ngôi xưng hô làm việc chọn kém đi (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices). \"Giúp xử lý tài liệu\" quá mơ hồ để khớp request nào.",
        },
        {
          t: "**Thân ngắn, chi tiết ra file** — giữ `SKILL.md` dưới 500 dòng; mọi file tham chiếu trỏ thẳng từ `SKILL.md`, chỉ một tầng.",
          why: "Với file được trỏ từ một file tham chiếu khác, Claude có thể chỉ xem vài dòng đầu thay vì đọc hết (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices). File tham chiếu dài hơn 100 dòng nên có mục lục ở đầu.",
        },
        {
          t: "**Việc dễ vỡ giao script** — script viết sẵn chạy giống nhau mọi lần và không tốn context như code Claude tự sinh.",
          why: "Tài liệu gọi đây là chọn mức tự do: việc nhiều cách đúng thì để hướng dẫn chữ, việc phải đúng trình tự như migration thì chỉ đúng một lệnh (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices). Ví dụ skill có `scripts/` và `templates/` ở https://github.com/luongnv89/claude-howto/blob/main/03-skills/README.md.",
        },
        {
          t: "**Luật bắt buộc dùng hook** — thân skill là hướng dẫn; điều phải đúng mọi lần thì chuyển thành hook.",
          why: "Claude Code chạy hook mỗi khi sự kiện xảy ra, dù Claude có đang theo skill hay không (https://code.claude.com/docs/en/skills). Cách viết hook ở bài Hook: ép luật bằng code.",
        },
        {
          t: "**Chỉ cài skill tin cậy** — skill chứa lệnh và script, nên skill độc có thể điều Claude làm khác với mô tả.",
          why: "Tài liệu khuyên đọc hết mọi file trong skill trước khi dùng và coi việc cài skill như cài phần mềm (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/overview). Skill tải nội dung từ URL ngoài rủi ro hơn, vì nội dung đó có thể chứa chỉ dẫn độc.",
        },
        {
          t: "**Đo trước rồi mới viết dài** — chạy việc khi chưa có skill, ghi chỗ Claude sai, rồi viết vừa đủ để sửa chỗ đó.",
          why: "Tài liệu gọi đây là phát triển dựa trên eval: dựng ba kịch bản thử, đo kết quả khi chưa có skill, rồi so sau mỗi lần sửa (https://platform.claude.com/docs/en/agents-and-tools/agent-skills/best-practices). Cách này tránh viết hướng dẫn cho vấn đề không có thật.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hay gặp trong câu hỏi tình huống: hướng dẫn chỉ cần cho một loại việc thì đặt vào skill, không đặt vào CLAUDE.md.",
      why: "CLAUDE.md nạp vào mọi phiên, còn skill chỉ tốn chỗ cho description tới khi được gọi (https://code.claude.com/docs/en/skills). So sánh đủ các cơ chế ở bài Chọn cơ chế mở rộng nào.",
    },
    {
      t: "Skill không chạy: kiểm tra `---` ở dòng 1, hỏi Claude `What skills are available?`, rồi thử gọi thẳng `/tên`.",
      why: "YAML lỗi thì skill vẫn nạp nhưng không có metadata, nên `/tên` chạy được còn Claude không khớp được description (https://code.claude.com/docs/en/skills). Chạy `claude --debug` để thấy lỗi parse.",
    },
  ],
  cards: [
    [
      "Bạn có 200 skill và Claude bắt đầu không dùng skill đúng lúc. Vì sao, sửa thế nào?",
      "Listing vượt ngân sách nên description của skill ít dùng bị bỏ. Đặt skill phụ thành `name-only` hoặc `off` trong `skillOverrides`, và rút gọn description.",
    ],
    [
      "Skill `deploy` bị Claude tự chạy khi thấy code có vẻ xong. Sửa frontmatter thế nào?",
      "Thêm `disable-model-invocation: true`: chỉ bạn gọi được bằng `/deploy`, và description rời khỏi context.",
    ],
    [
      "Gọi skill qua Messages API cần những gì, và skill bị giới hạn gì?",
      "Khai báo skill trong `container.skills` và thêm code execution tool. Container không có mạng và không cài thêm package lúc chạy.",
    ],
  ],
});
