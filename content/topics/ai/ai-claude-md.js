BK.topic({
  id: "ai-claude-md",
  track: "ai",
  section: "ai-claude-code",
  title: "CLAUDE.md, rule & auto memory",
  goal: "Đặt chỉ dẫn lâu dài đúng tầng, đúng lúc nạp và giữ CLAUDE.md ngắn",
  needs: ["ai-cc-agent-loop"],
  tldr: {
    t: "Session mới có context trống. **CLAUDE.md** là chỉ dẫn bạn viết, **auto memory** là ghi chú Claude tự viết; cả hai tự nạp mỗi session nhưng chỉ là lời dặn, không phải luật cứng.",
    why: "Theo https://code.claude.com/docs/en/memory, nội dung CLAUDE.md được gửi như một user message sau system prompt, nên Claude cố làm theo nhưng không có gì bảo đảm. Việc bắt buộc mọi lần phải chuyển sang hook hoặc luật deny trong settings, vì những thứ đó do Claude Code (harness, phần chương trình bao quanh model) tự thi hành.",
  },
  story: {
    problem: "Sáng nào bạn cũng dặn lại Claude lệnh chạy test và thư mục legacy không được chép theo, vì session mới không nhớ gì.",
    idea: "Viết những điều đó một lần vào CLAUDE.md; Claude Code tự nạp file theo thư mục mỗi khi session mở.",
    tradeoff: "Mỗi dòng trong file chiếm context ở mọi việc, nên file dài thì tốn token và Claude dễ bỏ sót dòng quan trọng.",
  },
  diagrams: [
    {
      src: "content/svg/ai-claude-md.svg",
      caption: "Sáu bước đánh số khớp với mục \"Thứ tự nạp chỉ dẫn\": managed, user, project từ thư mục cao xuống, auto memory lúc mở session; file thư mục con và rule theo đường dẫn khi Claude chạm tới; đọc lại sau /compact.",
      source: "https://code.claude.com/docs/en/memory",
    },
  ],
  sections: [
    {
      title: "Thứ tự nạp chỉ dẫn",
      intro: "Bốn bước đầu chạy lúc mở session, hai bước sau chạy khi đang làm việc. Các file được nối vào context, không file nào ghi đè file nào.",
      flow: true,
      points: [
        {
          t: "**Nạp chỉ dẫn của tổ chức** — managed CLAUDE.md do IT đặt trên máy được đọc trước tiên.",
          why: "Vị trí là `/Library/Application Support/ClaudeCode/CLAUDE.md` trên macOS, `/etc/claude-code/CLAUDE.md` trên Linux và WSL, `C:\\Program Files\\ClaudeCode\\CLAUDE.md` trên Windows; cũng có thể đặt nội dung vào key `claudeMd` của managed settings (https://code.claude.com/docs/en/memory#deploy-organization-wide-claude-md). Người dùng không loại được file này bằng `claudeMdExcludes`. Cách phát file cho cả công ty thuộc topic \"Triển khai Claude Code cho tổ chức\".",
        },
        {
          t: "**Nạp chỉ dẫn cá nhân** — `~/.claude/CLAUDE.md` và các file trong `~/.claude/rules/` áp cho mọi project trên máy bạn.",
          why: "Rule cấp user được nạp trước rule của project, nên rule project nằm sau trong context (https://code.claude.com/docs/en/memory#user-level-rules). Không bên nào ghi đè bên nào: hai rule mâu thuẫn thì Claude có thể theo một trong hai, nên phải tự giữ chúng khớp nhau.",
        },
        {
          t: "**Nạp project từ trên xuống** — mỗi thư mục, từ cao nhất tới thư mục làm việc, góp CLAUDE.md rồi CLAUDE.local.md.",
          why: "Chạy Claude trong `shop/api/` thì `shop/CLAUDE.md` vào trước, `shop/api/CLAUDE.md` sau, `shop/api/CLAUDE.local.md` cuối cùng; thư mục gốc của hệ thống file bị bỏ qua (https://code.claude.com/docs/en/memory#how-claude-md-files-load). File gần nơi bạn mở Claude được đọc sau cùng. File được import bằng `@` nạp cùng file gốc. Rule trong `.claude/rules/` không có `paths` nạp lúc khởi động, ngang hàng với `.claude/CLAUDE.md`.",
        },
        {
          t: "**Nạp chỉ mục auto memory** — nếu auto memory bật, 200 dòng hoặc 25KB đầu của `MEMORY.md` được đưa vào, tuỳ điều kiện nào tới trước.",
          why: "Phần vượt giới hạn bị bỏ khi nạp, nên Claude Code nhắc Claude rút gọn chỉ mục mỗi khi file gần chạm ngưỡng (https://code.claude.com/docs/en/memory#how-it-works). Các file chủ đề trong thư mục memory không nạp lúc khởi động; Claude đọc chúng bằng tool đọc file khi cần.",
        },
        {
          t: "**Nạp khi chạm thư mục con** — Claude đọc hoặc sửa file trong thư mục con thì CLAUDE.md của thư mục đó và rule có `paths` khớp được nạp.",
          why: "Lệnh Bash được tính là đọc, như `cat` hay `head` một file, cũng kích hoạt việc nạp (https://code.claude.com/docs/en/memory#how-claude-md-files-load). Các file nạp khi cần có giới hạn số ký tự mỗi file theo cỡ context window; vượt thì Claude chỉ nhận phần đầu kèm lời nhắc đọc tiếp (https://code.claude.com/docs/en/memory#claude-ignores-the-end-of-my-subdirectory-claude-md).",
        },
        {
          t: "**Nạp lại sau /compact** — CLAUDE.md gốc được đọc lại từ đĩa; file thư mục con và rule theo đường dẫn chờ lần chạm file sau.",
          why: "Compaction tóm tắt hội thoại để giải phóng context, nên chỉ dẫn chỉ nói trong chat sẽ mất còn chỉ dẫn trong file thì quay lại (https://code.claude.com/docs/en/memory#instructions-seem-lost-after-%2Fcompact). Đây là lý do nên chép một lời dặn hay lặp lại vào CLAUDE.md thay vì gõ lại mỗi lần.",
        },
      ],
    },
    {
      title: "Bốn tầng CLAUDE.md",
      intro: "Chọn tầng theo câu hỏi: ai cần đọc chỉ dẫn này, và nó có được commit vào repo không.",
      table: {
        head: ["Tầng", "Vị trí", "Ai nhận", "Nên đặt gì"],
        rows: [
          {
            cells: ["Managed policy", "Thư mục hệ thống do IT quản lý trên từng máy.", "Mọi user trên máy, ở mọi repo.", "Chuẩn code, nhắc nhở về dữ liệu và compliance của công ty."],
            why: "Docs khuyên dùng managed CLAUDE.md cho hướng dẫn hành vi, còn chặn tool hay bắt sandbox thì dùng managed settings như `permissions.deny` (https://code.claude.com/docs/en/memory#deploy-organization-wide-claude-md). Settings được client thi hành bất kể Claude quyết định gì.",
          },
          ["User", "`~/.claude/CLAUDE.md`", "Chỉ bạn, ở mọi project.", "Thói quen riêng như cách đặt tên hay công cụ bạn hay dùng."],
          {
            cells: ["Project", "`./CLAUDE.md` hoặc `./.claude/CLAUDE.md`", "Cả team, qua git.", "Lệnh build và test, quy ước, quyết định kiến trúc chưa ghi trong code."],
            why: "File này được commit nên chỉ chứa chuẩn chung của project, không chứa sở thích cá nhân (https://code.claude.com/docs/en/memory#set-up-a-project-claude-md).",
          },
          {
            cells: ["Local", "`./CLAUDE.local.md`", "Chỉ bạn, trong project này.", "URL sandbox riêng, dữ liệu test bạn hay dùng."],
            why: "Cần tự thêm file vào `.gitignore`. File gitignore chỉ tồn tại ở worktree nơi bạn tạo nó; muốn dùng chung giữa các worktree thì import một file trong thư mục home, ví dụ `@~/.claude/my-project-instructions.md` (https://code.claude.com/docs/en/memory#import-additional-files).",
          },
        ],
      },
    },
    {
      title: "Một CLAUDE.md đủ ngắn",
      intro: "File tốt chỉ giữ điều Claude không tự suy ra được từ code: lệnh kiểm tra, chỗ code dễ gây hiểu lầm, quyết định chưa ghi lại.",
      code: {
        lang: "markdown",
        lines: [
          ["<!-- Ghi chú cho người bảo trì, không tốn token -->", "comment khối HTML bị bỏ trước khi nạp"],
          "# Lệnh",
          "- Cài đặt: pnpm install",
          ["- Chạy một file test: pnpm vitest run path/to/file.test.ts", "lệnh chính xác, kiểm được"],
          "- Typecheck: pnpm tsc --noEmit",
          "",
          "# Quy ước",
          "- Dùng helper lỗi trong src/lib/errors.ts, không throw chuỗi thô",
          ["- src/legacy/ vẫn chạy nhưng không chép pattern của nó", "chỗ code dễ gây hiểu lầm"],
          "",
          "# Tài liệu thêm",
          ["- Quy trình git: @docs/git-instructions.md", "import: nạp cùng file này"],
        ],
      },
      points: [
        {
          t: "**Viết cụ thể để kiểm được** — \"Chạy `npm test` trước khi commit\" thay vì \"Kiểm tra thay đổi\".",
          why: "Claude coi CLAUDE.md là context chứ không phải cấu hình bắt buộc, nên câu càng cụ thể thì càng được theo đều (https://code.claude.com/docs/en/memory#write-effective-instructions). Hai câu mâu thuẫn nhau thì Claude có thể chọn tuỳ ý một trong hai.",
        },
        {
          t: "**Giữ dưới khoảng 200 dòng** — file dài tốn context ở mọi việc và khiến Claude làm theo kém đi.",
          why: "Mỗi dòng chiếm một phần sự chú ý của Claude ở mọi task dù không liên quan (https://code.claude.com/docs/en/best-practices). Import bằng `@` chỉ giúp sắp xếp, không giảm context, vì file được import nạp cùng file gốc.",
        },
        {
          t: "**Bỏ điều repo đã nói** — sơ đồ thư mục, danh sách dependency, tổng quan kiến trúc nên xoá.",
          why: "Claude tự đọc repo nên mô tả lại chỉ tốn chỗ (https://code.claude.com/docs/en/best-practices). `/doctor` đề xuất cắt đúng loại nội dung này và giữ lại chỗ dễ sai, lý do của quyết định và quy ước khác mặc định của công cụ (https://code.claude.com/docs/en/memory#my-claude-md-is-too-large).",
        },
        {
          t: "**Thêm khi phải sửa hai lần** — lỗi Claude lặp lại, góp ý review, hay điều người mới cần biết đều là ứng viên.",
          why: "Docs gọi CLAUDE.md là nơi ghi điều bạn sẽ phải giải thích lại (https://code.claude.com/docs/en/memory#when-to-add-to-claude-md). Quy trình nhiều bước hoặc chỉ dùng cho một phần code thì chuyển sang skill hoặc rule theo đường dẫn.",
        },
      ],
    },
    {
      title: "Import bằng @",
      intro: "Viết `@đường/dẫn` ở bất kỳ chỗ nào trong CLAUDE.md để nạp thêm một file vào context cùng lúc.",
      points: [
        {
          t: "**Đường dẫn tương đối** — tính từ file chứa import, không tính từ thư mục bạn mở Claude.",
          why: "Chấp nhận cả đường dẫn tuyệt đối, và file được import có thể import tiếp tối đa bốn tầng (https://code.claude.com/docs/en/memory#import-additional-files). Đường dẫn có dấu cách thì đặt `\\` trước mỗi dấu cách; bọc trong dấu nháy thì không được import.",
        },
        {
          t: "**Backtick để chỉ nhắc tên** — đặt `@README.md` trong cặp backtick thì chỉ là chữ; viết trần ngoài backtick thì file được nạp.",
          why: "Bộ phân tích import bỏ qua code span và khối code (https://code.claude.com/docs/en/memory#import-additional-files). Nhờ vậy bạn nhắc tới một file mà không đổ cả nội dung của nó vào context.",
        },
        {
          t: "**Import ngoài project cần duyệt** — lần đầu gặp, Claude Code hiện hộp thoại liệt kê các file đó.",
          why: "Hộp thoại bảo vệ bạn khỏi file do người khác commit vào repo chung trỏ ra ngoài thư mục làm việc (https://code.claude.com/docs/en/memory#import-additional-files). Từ chối thì các import đó tắt hẳn và hộp thoại không hiện lại. File cấp user như `~/.claude/CLAUDE.md` do chính bạn viết nên được tin mà không hỏi.",
        },
      ],
    },
    {
      title: "Rule theo đường dẫn",
      intro: "`.claude/rules/` chia chỉ dẫn thành nhiều file theo chủ đề; khai báo `paths` ở frontmatter (khối YAML đầu file) thì rule chỉ nạp khi Claude làm với file khớp.",
      code: {
        lang: "markdown",
        lines: [
          ["---", ".claude/rules/api.md"],
          "paths:",
          ["  - \"src/api/**/*.ts\"", "glob, tính từ thư mục chứa .claude"],
          "  - \"tests/**/*.test.ts\"",
          "---",
          "",
          "# Quy tắc API",
          "- Mọi endpoint phải validate input",
          "- Dùng định dạng lỗi chuẩn của project",
        ],
      },
      points: [
        {
          t: "**Rule không có `paths`** — nạp mọi session như một phần của CLAUDE.md project, chỉ tách file cho dễ bảo trì.",
          why: "Mọi file `.md` trong `.claude/rules/` được tìm đệ quy, nên có thể chia thư mục con như `frontend/`, `backend/` (https://code.claude.com/docs/en/memory#set-up-rules).",
        },
        {
          t: "**Rule có `paths`** — nạp khi Claude chạm file khớp qua tool Read, Write, Edit, hoặc lệnh Bash đọc một file.",
          why: "Pattern của rule project tính từ thư mục chứa `.claude`, còn rule cấp user tính từ thư mục làm việc chính của session (https://code.claude.com/docs/en/memory#path-specific-rules). Hỗ trợ brace expansion như `src/**/*.{ts,tsx}`.",
        },
        {
          t: "**Chỉ có `paths` được đọc** — field khác trong frontmatter bị bỏ qua không báo lỗi.",
          why: "Nếu YAML trong frontmatter không parse được, Claude Code bỏ frontmatter và nạp rule như thể không có `paths`, tức là nạp mọi session (https://code.claude.com/docs/en/memory#rule-frontmatter-reference). Chạy `claude --debug` để thấy lỗi parse.",
        },
        {
          t: "**Dùng chung rule bằng symlink** — link trỏ ra ngoài thư mục làm việc phải được duyệt như import ngoài.",
          why: "Sau khi duyệt, chỉ các rule không có `paths` trong link đó được nạp (https://code.claude.com/docs/en/memory#share-rules-across-projects-with-symlinks). Muốn dùng cho mọi project mà không cần duyệt thì đặt rule vào `~/.claude/rules/`.",
        },
      ],
    },
    {
      title: "Auto memory",
      intro: "Auto memory là ghi chú Claude tự lưu khi làm việc, để session sau không phải học lại sở thích và lời sửa của bạn.",
      table: {
        head: ["", "CLAUDE.md", "Auto memory"],
        rows: [
          ["Ai viết", "Bạn viết và sửa.", "Claude tự viết khi thấy đáng nhớ."],
          ["Chứa gì", "Chỉ dẫn và quy tắc bạn muốn Claude theo.", "Sở thích, lời sửa của bạn, bối cảnh không có trong code."],
          {
            cells: ["Phạm vi", "Tổ chức, user, project hoặc local.", "Một thư mục mỗi repo git, chỉ trên máy này."],
            why: "Thư mục nằm ở `~/.claude/projects/<project>/memory/`; mọi worktree và thư mục con của cùng repo dùng chung một thư mục, và không đồng bộ sang máy khác hay môi trường cloud (https://code.claude.com/docs/en/memory#storage-location).",
          },
          ["Nạp khi nào", "Toàn bộ, mỗi session.", "Phần đầu của `MEMORY.md` mỗi session; file chủ đề khi cần."],
        ],
      },
      points: [
        {
          t: "**Bốn loại ghi chú** — `user`, `feedback`, `project`, `reference`, ghi trong field `type` ở frontmatter của từng file.",
          why: "`user` là vai trò và thói quen của bạn; `feedback` là lời sửa và cách làm bạn đã xác nhận (https://code.claude.com/docs/en/memory#auto-memory). `project` là việc đang làm và quyết định không suy ra được từ code; `reference` là chỗ tìm thông tin ngoài project. Claude bỏ qua điều suy ra được từ code hoặc đã có trong CLAUDE.md.",
        },
        {
          t: "**`MEMORY.md` là chỉ mục** — mỗi ghi chú một dòng trỏ tới file chủ đề riêng.",
          why: "Chỉ phần đầu của chỉ mục được nạp, nên Claude giữ nó gọn và dời chi tiết sang file chủ đề (https://code.claude.com/docs/en/memory#how-it-works). File memory không bị xoá theo chu kỳ dọn transcript cũ; chúng ở lại tới khi bạn hoặc Claude sửa hay xoá.",
        },
        {
          t: "**Bật, tắt và xem bằng `/memory`** — nút gạt lưu `autoMemoryEnabled` vào settings cấp user.",
          why: "Tắt cho một project thì đặt `\"autoMemoryEnabled\": false` trong settings của project đó; tắt bằng biến môi trường thì đặt `CLAUDE_CODE_DISABLE_AUTO_MEMORY=1` (https://code.claude.com/docs/en/memory#enable-or-disable-auto-memory). Mọi file đều là markdown thường, đọc và sửa tay được.",
        },
        {
          t: "**\"Nhớ giùm\" khác \"thêm vào CLAUDE.md\"** — câu \"hãy nhớ dùng pnpm\" lưu vào auto memory, không sửa CLAUDE.md.",
          why: "Muốn chỉ dẫn vào CLAUDE.md để cả team dùng thì nói rõ \"thêm vào CLAUDE.md\" hoặc tự sửa file qua `/memory` (https://code.claude.com/docs/en/memory#view-and-edit-with-%2Fmemory). Auto memory chỉ nằm trên máy bạn nên đồng nghiệp không thấy.",
        },
        {
          t: "**Subagent không nhận memory chính** — subagent không thấy auto memory của phiên chính, trừ kiểu fork vốn kế thừa cả hội thoại cha.",
          why: "Subagent có thể có auto memory riêng ở một thư mục khác, bật bằng field `memory` (https://code.claude.com/docs/en/memory#how-it-works). Cấu hình chi tiết thuộc topic \"Subagent trong Claude Code\".",
        },
      ],
    },
    {
      title: "AGENTS.md và repo nhiều công cụ",
      intro: "`AGENTS.md` là file chỉ dẫn dùng chung cho nhiều coding agent. Claude Code đọc được nó, nhưng mặc định chỉ khi project không có CLAUDE.md.",
      table: {
        head: ["Repo có", "Claude đọc mặc định"],
        rows: [
          ["`AGENTS.md`, không có CLAUDE.md hay CLAUDE.local.md từ thư mục làm việc trở lên.", "Đọc `AGENTS.md`."],
          {
            cells: ["`AGENTS.md` và một CLAUDE.md hoặc CLAUDE.local.md từ thư mục làm việc trở lên.", "Chỉ đọc các file CLAUDE.md."],
            why: "Vì CLAUDE.local.md cũng được tính, thêm file này để ghi chú riêng sẽ làm Claude ngừng đọc `AGENTS.md` (https://code.claude.com/docs/en/memory#when-claude-code-reads-agents-md). `~/.claude/CLAUDE.md`, managed CLAUDE.md và `.claude/rules/` không được tính.",
          },
          {
            cells: ["CLAUDE.md có dòng `@AGENTS.md`.", "Đọc CLAUDE.md, kèm `AGENTS.md` qua import."],
            why: "Đây là cách chắc chắn nhất để mọi công cụ dùng chung một file, kể cả ở session không đọc trực tiếp được `AGENTS.md`; thêm chỉ dẫn riêng cho Claude ngay dưới dòng import (https://code.claude.com/docs/en/memory#share-one-file-with-other-coding-tools). Symlink cũng được, nhưng trên Windows git có thể checkout symlink thành file văn bản một dòng.",
          },
        ],
      },
      points: [
        {
          t: "**Đổi mặc định trong `/config`** — mục Project instructions cho phép chọn đọc cả hai file, chỉ CLAUDE.md, hoặc chỉ bản managed kèm auto memory.",
          why: "Bốn giá trị là `claude-md-or-agents-md` (mặc định), `claude-md-and-agents-md`, `claude-md` và `managed-only` (https://code.claude.com/docs/en/memory#choose-which-instruction-files-load). Tính năng đọc trực tiếp `AGENTS.md` chỉ có ở bản Claude Code gần đây; chạy `claude --version` và đối chiếu trang docs.",
        },
        {
          t: "**`/init` tạo CLAUDE.md đầu tiên** — Claude phân tích codebase rồi viết lệnh build, test và quy ước tìm được.",
          why: "Nếu CLAUDE.md đã có, `/init` đề xuất cải tiến chứ không ghi đè; nó cũng đọc rule của công cụ khác như `.cursorrules` hay `.github/copilot-instructions.md` để đưa phần liên quan vào (https://code.claude.com/docs/en/memory#migrate-instructions-from-other-tools). Sau đó việc chính là xoá bớt dòng thừa.",
        },
      ],
    },
    {
      title: "Khi Claude không theo CLAUDE.md",
      intro: "Kiểm theo thứ tự: file có được nạp không, câu có rõ không, rồi mới hỏi có nên chuyển sang cơ chế cứng.",
      points: [
        {
          t: "**Xem file nào đã nạp** — `/context all` liệt kê các file chỉ dẫn đã nạp lúc khởi động, trong mục Memory files.",
          why: "File không có trong danh sách thì Claude không thấy nó (https://code.claude.com/docs/en/memory#claude-isnt-following-my-claude-md). CLAUDE.md ở thư mục con không có ở đó vì nạp khi cần; lúc nạp, terminal in một dòng `Loaded` kèm đường dẫn.",
        },
        {
          t: "**Lọc file của team khác** — trong monorepo, liệt kê glob (mẫu đường dẫn có `*`, `**`) trong `claudeMdExcludes` để bỏ CLAUDE.md và rule không liên quan.",
          why: "Pattern so với đường dẫn tuyệt đối, đặt được ở mọi tầng settings và mảng được gộp giữa các tầng; managed CLAUDE.md thì không loại được (https://code.claude.com/docs/en/memory#exclude-specific-claude-md-files). Thứ tự các tầng settings thuộc topic \"Settings: các tầng & ưu tiên\".",
        },
        {
          t: "**Dọn mâu thuẫn, câu lỗi thời** — `/doctor prompt-audit` tìm câu viết cho model cũ, file không còn, chỉ dẫn trái nhau.",
          why: "Lệnh chỉ đưa báo cáo kèm đề xuất sửa; file không đổi cho tới khi bạn bảo Claude áp dụng (https://code.claude.com/docs/en/memory#audit-your-instruction-files). Lệnh cần Claude Code v2.1.283 trở lên và chạy qua skill có sẵn `/claude-api`.",
        },
        {
          t: "**Luật cứng ra khỏi CLAUDE.md** — luật không có ngoại lệ nào thì chuyển sang hook hoặc luật deny.",
          why: "Viết thêm IMPORTANT hiếm khi giúp: hoặc file đã quá dài nên dòng bị lạc, hoặc đó là luật cần thi hành cứng (https://code.claude.com/docs/en/best-practices). Cách viết hook thuộc topic \"Hook: ép luật bằng code\", luật deny thuộc topic \"Quyền & permission mode\".",
        },
      ],
      table: {
        head: ["Bạn cần", "Đặt ở đâu"],
        rows: [
          ["Điều Claude cần ở mọi việc: lệnh test, quy ước, chỗ dễ sai.", "CLAUDE.md của project."],
          ["Chỉ dẫn chỉ đúng cho một loại file hay một thư mục.", "Rule trong `.claude/rules/` có `paths`."],
          {
            cells: ["Quy trình nhiều bước chỉ dùng thỉnh thoảng, như release.", "Skill: chỉ tên và mô tả nằm sẵn trong context."],
            why: "Skill chỉ nạp toàn bộ nội dung khi được gọi hoặc khi Claude thấy liên quan, nên một quy trình release dài không đè lên mọi việc khác (https://code.claude.com/docs/en/best-practices). Chi tiết thuộc topic \"Slash command & skill\".",
          },
          ["Việc phải xảy ra mọi lần, như chặn sửa thư mục migrations.", "Hook hoặc luật deny trong settings."],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Câu hỏi thi về \"chỉ dẫn riêng cho file test\" thường có đáp án là rule `.claude/rules/` có `paths`, không phải CLAUDE.md gốc.",
      why: "Rule theo đường dẫn chỉ tốn context khi Claude làm với file khớp, còn CLAUDE.md gốc nạp vào mọi session (https://code.claude.com/docs/en/memory#path-specific-rules).",
    },
    {
      t: "Để thử một CLAUDE.md thư mục con mới, tạo nó bằng shell rồi nhờ Claude đọc một file trong thư mục đó.",
      why: "File thư mục con chỉ nạp khi Claude chạm tới thư mục, nên nó không có trong `/context` lúc khởi động (https://code.claude.com/docs/en/memory#claude-isnt-following-my-claude-md). Hook `InstructionsLoaded` ghi lại file nào nạp, lúc nào và vì sao.",
    },
  ],
  cards: [
    ["Bạn muốn một chỉ dẫn riêng cho mình trong project mà không commit. Đặt ở đâu?", "`CLAUDE.local.md` ở gốc project, thêm vào `.gitignore`. Muốn dùng ở mọi project thì đặt vào `~/.claude/CLAUDE.md`."],
    ["CLAUDE.md gốc ghi \"Không bao giờ sửa thư mục migrations\" nhưng Claude vẫn sửa một lần. Nên làm gì?", "Chuyển thành hook PreToolUse hoặc luật deny `Edit`, vì CLAUDE.md chỉ là context, không được thi hành cứng."],
    ["Tách CLAUDE.md dài thành nhiều file `@import` có giảm token không?", "Không. File import nạp cùng file gốc. Muốn giảm thì dùng rule có `paths` hoặc chuyển quy trình sang skill."],
  ],
});
