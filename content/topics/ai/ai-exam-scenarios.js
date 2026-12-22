BK.topic({
  id: "ai-exam-scenarios",
  track: "ai",
  section: "ai-exam",
  title: "Luyện câu hỏi tình huống",
  goal: "Giải câu tình huống về Claude bằng cách tìm nguyên nhân gốc và chọn đúng cơ chế",
  needs: ["ai-exam-domain-map"],
  tldr: {
    t: "Tìm **nguyên nhân gốc**; việc phải luôn xảy ra thì chọn **cơ chế tất định**, không chọn lời dặn; rồi chọn **thay đổi nhỏ nhất**. Câu luyện do site tự soạn, không phải đề thật.",
    why: "Docs Claude Code chia chỉ dẫn làm hai loại. Prompt, `CLAUDE.md`, skill là thứ model đọc rồi tự quyết; hook, deny rule, managed setting là thứ harness (phần chương trình bọc quanh model) phải chạy mọi lần (https://code.claude.com/docs/en/best-practices). Anthropic cũng khuyên tìm lời giải đơn giản nhất và chỉ thêm độ phức tạp khi cần (https://www.anthropic.com/research/building-effective-agents). Hai nguyên tắc này đủ để loại phần lớn đáp án nhiễu.",
  },
  story: {
    problem: "Biết từng tính năng nhưng gặp tình huống thật thì chọn đáp án nghe mạnh nhất, như đổi model hay thêm agent.",
    idea: "Đọc đề theo một quy trình cố định, rồi luyện trên câu có đáp án và lý do trỏ về docs.",
    tradeoff: "Câu tự soạn chỉ mô phỏng dạng đề; sáu tình huống theo exam guide chính thức, còn câu hỏi và đáp án là của site.",
  },
  diagrams: [
    {
      src: "content/svg/ai-exam-scenarios.svg",
      caption: "Năm bước đánh số như mục Đọc một câu tình huống: xác định tầng, tìm nguyên nhân gốc, hỏi việc có phải luôn xảy ra không, chọn thay đổi nhỏ nhất, soát tác dụng phụ.",
      source: "https://code.claude.com/docs/en/best-practices",
    },
  ],
  sections: [
    {
      title: "Đọc một câu tình huống",
      intro: "Năm bước dưới đây áp dụng cho mọi câu trong bài. Bước 3 là chỗ phân loại đáp án nhanh nhất.",
      flow: true,
      points: [
        {
          t: "**Xác định tầng** — đề đang nói về Claude Code, Claude API hay Agent SDK, và hỏi bạn sửa, chọn hay chẩn đoán.",
          why: "Cùng một ý có cách làm khác nhau ở mỗi tầng: chặn hành động trong Claude Code là hook trong settings, còn trong Agent SDK là hook callback hoặc `canUseTool` (https://code.claude.com/docs/en/agent-sdk/hooks). Chọn đúng ý nhưng sai tầng vẫn là đáp án sai.",
        },
        {
          t: "**Tìm nguyên nhân gốc** — đọc triệu chứng để biết chỗ hỏng thật: thiếu context, mô tả tool mơ hồ, hay dùng sai cơ chế.",
          why: "Đáp án nhiễu thường chữa triệu chứng, như thêm câu \"đừng bịa\" khi nguyên nhân là tool trả lỗi không rõ ràng. Hỏi \"nếu sửa chỗ này thì triệu chứng còn xuất hiện không?\" để kiểm tra.",
        },
        {
          t: "**Phải luôn đúng không?** — phải đúng mọi lần thì cần cơ chế tất định; còn có ngoại lệ thì chỉ cần hướng dẫn model.",
          why: "Docs ghi rõ lời dặn trong prompt hay `CLAUDE.md` có thể được làm theo gần như mọi lần, nhưng làm hay không vẫn do Claude quyết (https://code.claude.com/docs/en/best-practices). Hook, deny rule, JSON schema hay danh sách tool được phép thì harness hoặc API ép, nên model không bỏ qua được.",
        },
        {
          t: "**Chọn thay đổi nhỏ nhất** — giữ đáp án sửa đúng chỗ hỏng mà ít phải đổi nhất; loại đáp án đổi model hay viết lại kiến trúc.",
          why: "Đổi sang model lớn hơn không biến lời dặn thành luật, và thêm agent làm tăng token và chỗ có thể hỏng. Anthropic khuyên chỉ tăng độ phức tạp khi cách đơn giản đã đo là không đủ (https://www.anthropic.com/research/building-effective-agents).",
        },
        {
          t: "**Soát tác dụng phụ** — trước khi chốt, kiểm tra đáp án có làm hỏng một yêu cầu khác trong đề không.",
          why: "Ví dụ: `--bare` làm `claude -p` khởi động nhanh nhưng bỏ qua hook và `CLAUDE.md` (https://code.claude.com/docs/en/headless). Bật citations cùng `output_config.format` thì API trả lỗi 400 (https://platform.claude.com/docs/en/build-with-claude/citations).",
        },
      ],
    },
    {
      title: "S1 · Agent hỗ trợ khách hàng bằng Agent SDK",
      intro: "Sáu nhóm S1–S6 theo sáu scenario trong exam guide chính thức; mỗi lần thi gặp 4 trong 6 (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification). Câu hỏi do site tự soạn.",
      table: {
        head: ["Tình huống", "Đáp án", "Bẫy"],
        rows: [
          {
            cells: [
              "Agent có tool `issue_refund`, system prompt cấm hoàn tiền vượt hạn mức của chính sách, nhưng log cho thấy thỉnh thoảng agent vẫn hoàn vượt, nên sửa thế nào? (A) Viết lời cấm bằng chữ in hoa ở đầu system prompt; (B) Thêm hook PreToolUse đọc số tiền và trả `deny` khi vượt hạn mức; (C) Đổi sang model lớn hơn; (D) Thêm vài ví dụ few-shot về từ chối hoàn tiền.",
              "(B) Hook PreToolUse chặn mọi lần gọi `issue_refund` vượt hạn mức.",
              "(A) và (D) vẫn là lời dặn; model vẫn có thể bỏ qua.",
            ],
            why: "Hook PreToolUse trả `permissionDecision: \"deny\"` kèm `permissionDecisionReason` thì tool không chạy và Claude đọc được lý do (https://code.claude.com/docs/en/agent-sdk/hooks). Hạn mức tiền là luật không có ngoại lệ, nên thuộc loại harness phải ép chứ không để model tự quyết. Đổi model (C) không đổi bản chất: lời dặn vẫn chỉ là context. Ôn lại: bài Hook: ép luật bằng code và bài Claude Agent SDK.",
          },
          {
            cells: [
              "Hoàn tiền vượt hạn mức vẫn hợp lệ nếu quản lý đồng ý, vậy làm sao để agent dừng chờ người duyệt rồi mới chạy tiếp? (A) Dặn agent hỏi khách \"bạn chắc chứ?\"; (B) Dùng callback `canUseTool` chuyển yêu cầu cho quản lý, rồi trả allow hoặc deny kèm lý do; (C) Bỏ tool `issue_refund` khỏi agent; (D) Cho agent tự quyết khi khách phàn nàn nhiều lần.",
              "(B) `canUseTool` dừng lần gọi tool cho tới khi người duyệt trả lời.",
              "(C) an toàn nhưng chặn luôn cả các lần hoàn tiền hợp lệ.",
            ],
            why: "`canUseTool` chạy khi một tool call chưa được luật nào cho phép hay từ chối; agent dừng cho tới khi callback trả về. Khi deny, Claude đọc message và có thể đổi cách làm (https://code.claude.com/docs/en/agent-sdk/user-input). Deny rule, permission mode và allow rule được xét trước callback, nên đừng để allow rule cho phép sẵn tool này. Người duyệt trả lời chậm thì docs gợi ý hook PreToolUse trả `defer` để thoát và resume sau. Ôn lại: bài Escalation & người duyệt.",
          },
          {
            cells: [
              "Agent có hai tool `get_customer` và `get_account`, mỗi tool chỉ mô tả một dòng, và agent hay gọi nhầm, nên sửa gì trước? (A) Viết lại description: tool làm gì, khi nào dùng và khi nào không, từng tham số nghĩa là gì; (B) Ép `tool_choice` về một tool; (C) Thêm một agent điều phối chọn tool; (D) Đổi tên thành `tool1` và `tool2`.",
              "(A) Mô tả tool chi tiết là yếu tố quan trọng nhất để chọn đúng.",
              "(B) Ép tool không sửa việc chọn sai, và nhiều model mới trả 400.",
            ],
            why: "Docs gọi mô tả cực kỳ chi tiết là yếu tố quan trọng nhất với hiệu quả dùng tool, và khuyên mỗi mô tả ít nhất ba tới bốn câu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Docs cũng gợi ý đặt tên có tiền tố theo dịch vụ, hoặc gộp thao tác gần nhau vào một tool để bớt nhầm. Trên một số model mới, `tool_choice` loại `any` hoặc `tool` trả lỗi 400. Ôn lại: bài Tool use & thiết kế tool.",
          },
        ],
      },
    },
    {
      title: "S2 · Sinh và bảo trì code bằng Claude Code",
      intro: "Ba câu về chỗ đặt chỉ dẫn: file nào nạp lúc nào, ai dùng chung, và việc nào nên thành skill.",
      table: {
        head: ["Tình huống", "Đáp án", "Bẫy"],
        rows: [
          {
            cells: [
              "Mỗi phiên mới Claude lại hỏi lệnh chạy test và quên quy ước đặt tên của team, vậy đặt hướng dẫn chung cho cả team ở đâu? (A) `./CLAUDE.md` commit vào repo; (B) `~/.claude/CLAUDE.md` trên máy từng người; (C) `CLAUDE.local.md` ở gốc project; (D) Dán vào prompt đầu mỗi phiên.",
              "(A) `CLAUDE.md` của project được commit nên cả team dùng chung.",
              "(B) và (C) chỉ có tác dụng với một người.",
            ],
            why: "Mỗi phiên bắt đầu với context window trống; `CLAUDE.md` được nạp vào mọi phiên (https://code.claude.com/docs/en/memory). Project instructions nằm ở `./CLAUDE.md` hoặc `./.claude/CLAUDE.md` và chia sẻ qua source control. `~/.claude/CLAUDE.md` chỉ áp cho bạn ở mọi project, còn `CLAUDE.local.md` là ghi chú riêng nên thêm vào `.gitignore`. Ôn lại: bài CLAUDE.md, rules & auto memory.",
          },
          {
            cells: [
              "Quy tắc riêng cho code trong `src/api/` làm `CLAUDE.md` gốc dài ra và vẫn bị nạp khi Claude chỉ sửa frontend, nên tách thế nào? (A) Một file trong `.claude/rules/` có frontmatter `paths` trỏ tới `src/api/**/*.ts`; (B) Thêm chữ IMPORTANT trước các quy tắc API; (C) Hook chặn mọi lần sửa file ngoài `src/api/`; (D) Tách repo thành hai.",
              "(A) Rule có `paths` chỉ nạp khi Claude đụng file khớp mẫu.",
              "(C) biến quy ước thành lệnh cấm và chặn cả việc hợp lệ.",
            ],
            why: "Rule có trường `paths` chỉ được nạp khi Claude đọc, ghi hoặc sửa file khớp mẫu, nhờ vậy bớt nhiễu và tiết kiệm context (https://code.claude.com/docs/en/memory). Đây là quy ước có thể có ngoại lệ chứ không phải luật cấm, nên hook (C) là sai cơ chế. Docs cũng nói thêm IMPORTANT ít khi giúp khi file đã quá dài (https://code.claude.com/docs/en/best-practices). Ôn lại: bài CLAUDE.md, rules & auto memory.",
          },
          {
            cells: [
              "Team viết release note mỗi tuần theo sáu bước giống nhau, bước cuối đăng lên kênh chung, và không muốn Claude tự khởi chạy quy trình này, vậy dùng gì? (A) Skill `.claude/skills/release-notes/SKILL.md` có `disable-model-invocation: true`, gọi bằng `/release-notes`; (B) Ghi sáu bước vào `CLAUDE.md`; (C) Một subagent riêng; (D) Một MCP server mới.",
              "(A) Skill chỉ chạy khi người dùng gõ lệnh, nội dung chỉ nạp lúc gọi.",
              "(B) nạp sáu bước vào mọi phiên dù không cần.",
            ],
            why: "Skill nằm ở `.claude/skills/<tên>/SKILL.md`; bình thường chỉ phần description nằm trong context, nội dung đầy đủ chỉ nạp khi được gọi (https://code.claude.com/docs/en/skills). Docs khuyên đặt `disable-model-invocation: true` cho quy trình có tác dụng phụ như deploy hay commit, để chỉ người dùng khởi chạy bằng `/tên`. Subagent hay MCP server giải bài toán khác: tách context và nối hệ thống ngoài. Ôn lại: bài Slash command & skill và bài Chọn cơ chế mở rộng nào.",
          },
        ],
      },
    },
    {
      title: "S3 · Hệ research multi-agent có trích dẫn",
      intro: "Ba câu về context của coordinator, nguồn gốc của từng khẳng định, và lỗi lan giữa các agent.",
      table: {
        head: ["Tình huống", "Đáp án", "Bẫy"],
        rows: [
          {
            cells: [
              "Coordinator nhận nguyên văn mọi trang web mà năm subagent đọc được, context đầy nhanh và báo cáo cuối bỏ sót ý chính, nên sửa ở đâu? (A) Subagent nén kết quả hoặc lưu ra bộ nhớ ngoài rồi chỉ gửi bản tóm tắt và tham chiếu; (B) Tăng `max_tokens` của coordinator; (C) Bớt còn một subagent; (D) Dặn coordinator đọc kỹ hơn.",
              "(A) Chỉ chuyển phần quan trọng hoặc tham chiếu về coordinator.",
              "(B) tăng độ dài câu trả lời, không giảm context đầu vào.",
            ],
            why: "Trong hệ research của Anthropic, subagent nén phát hiện để coordinator chỉ nhận phần quan trọng; với kết quả lớn, subagent lưu vào hệ thống ngoài rồi gửi tham chiếu nhẹ (https://www.anthropic.com/research/multi-agent-research-system). Cách này vừa giảm token vừa tránh mất thông tin qua nhiều lần chuyển tay. Bớt subagent (C) bỏ luôn lợi ích tìm kiếm song song. Ôn lại: bài Multi-agent: coordinator & subagent.",
          },
          {
            cells: [
              "Báo cáo phải chỉ ra từng khẳng định lấy từ đoạn nào trong tài liệu nguồn, và team muốn có luôn JSON theo schema trong cùng request, nên làm gì? (A) Bật citations, yêu cầu mỗi trường một dòng có trích dẫn, rồi code tự dựng JSON; (B) Bật citations cùng `output_config.format` trong một request; (C) Dặn Claude tự ghi số trang; (D) Bỏ yêu cầu trích dẫn.",
              "(A) Citations trả vị trí nguồn hợp lệ; code dựng JSON từ các dòng.",
              "(B) bị API trả lỗi 400 vì hai tính năng xung khắc.",
            ],
            why: "Bật `citations: {\"enabled\": true}` trên document thì API tự tách `cited_text` và vị trí, nên trích dẫn luôn trỏ hợp lệ vào tài liệu đã đưa (https://platform.claude.com/docs/en/build-with-claude/citations). Citations và structured outputs không dùng chung được: bật cả hai thì API trả 400. Docs gợi ý yêu cầu mỗi trường một dòng `field: value` có trích dẫn rồi tự parse; prompt đòi chỉ trả JSON làm ít hoặc mất trích dẫn. Tự ghi số trang (C) là lời dặn, không được API kiểm. Ôn lại: bài File, PDF, ảnh & citations.",
          },
          {
            cells: [
              "Tool tìm kiếm của một subagent gặp lỗi HTTP 503 nhưng code trả về danh sách rỗng, và coordinator viết rằng chủ đề không có nguồn nào, nên sửa gì? (A) Trả `tool_result` có `is_error: true` kèm lỗi gì và nên làm gì tiếp; (B) Dặn coordinator nghi ngờ kết quả rỗng; (C) Tăng số subagent; (D) Bỏ qua kết quả của subagent đó.",
              "(A) Báo lỗi rõ để agent phân biệt \"lỗi\" với \"không có kết quả\".",
              "(B) đoán thay vì sửa chỗ thông tin bị mất.",
            ],
            why: "Khi tool lỗi, docs bảo gửi `tool_result` có `is_error: true`; Claude có thể gọi lại hoặc báo người dùng chuyện gì đã xảy ra (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Docs khuyên viết lỗi có chỉ dẫn, nói hỏng gì và nên thử gì, thay vì chỉ \"failed\". Trả danh sách rỗng giấu lỗi, nên sai lan lên coordinator dưới dạng một kết luận sai. Ôn lại: bài Tool use & thiết kế tool.",
          },
        ],
      },
    },
    {
      title: "S4 · Khám phá codebase lạ",
      intro: "Ba câu về cách tìm hiểu trước khi sửa mà không làm đầy context của phiên chính.",
      table: {
        head: ["Tình huống", "Đáp án", "Bẫy"],
        rows: [
          {
            cells: [
              "Bạn mới nhận một repo lớn, cần sửa luồng thanh toán nhưng chưa biết code nằm đâu, và muốn Claude tìm hiểu rồi đề xuất trước khi sửa, nên làm gì? (A) Chạy plan mode (Shift+Tab hoặc `--permission-mode plan`) rồi duyệt plan; (B) Bật `bypassPermissions` cho nhanh; (C) Bảo Claude sửa luôn, sai thì revert; (D) Dán toàn bộ repo vào một prompt.",
              "(A) Plan mode cho Claude đọc, tìm hiểu, viết plan rồi chờ duyệt.",
              "Plan mode không hoàn toàn chỉ đọc: lệnh shell vẫn có thể sửa file.",
            ],
            why: "Trong plan mode, Claude đọc file, chạy lệnh shell để tìm hiểu và viết plan; sửa file qua file tool thường bị chặn cho tới khi bạn duyệt (https://code.claude.com/docs/en/permission-modes). Docs cũng cảnh báo lệnh shell chạy trong lúc lập plan vẫn có thể thay đổi file. Dán cả repo (D) làm đầy context trước khi biết cần đọc gì. Ôn lại: bài Quyền & permission mode.",
          },
          {
            cells: [
              "Sau một giờ tìm kiếm, context phiên chính đầy kết quả grep và nội dung file, và Claude bắt đầu quên yêu cầu ban đầu, vậy lẽ ra nên làm gì từ đầu? (A) Giao việc điều tra cho subagent để chỉ báo cáo cuối quay về; (B) Tăng effort; (C) Chép các file đã đọc vào `CLAUDE.md`; (D) Dán lại yêu cầu sau mỗi mười lượt.",
              "(A) Output dài của việc điều tra nằm trong context riêng của subagent.",
              "(C) nạp nội dung tạm thời vào mọi phiên sau.",
            ],
            why: "Mỗi subagent chạy trong context window riêng, chỉ báo cáo cuối quay về phiên chính, nên output dài như kết quả tìm kiếm không theo bạn suốt phiên (https://code.claude.com/docs/en/sub-agents). Cái giá là token, và subagent mới phải tự thu thập lại context nên có lúc chậm hơn (https://code.claude.com/docs/en/best-practices). Ôn lại: bài Subagent trong Claude Code và bài Làm việc hiệu quả với Claude Code.",
          },
          {
            cells: [
              "Subagent được giao \"tìm chỗ xử lý hoàn tiền\" báo không thấy, dù repo có module tên `chargeback` mà phiên chính đã nhắc tới, vì sao và sửa thế nào? (A) Subagent không thấy hội thoại của phiên chính, nên prompt giao việc phải ghi đủ thuật ngữ, phạm vi và dạng báo cáo; (B) Model của subagent quá yếu; (C) Subagent thiếu quyền đọc file; (D) Phải chạy lại nhiều lần.",
              "(A) Prompt giao việc là context duy nhất về nhiệm vụ của subagent.",
              "(B) đổi model không bù được thông tin subagent chưa từng thấy.",
            ],
            why: "Subagent thường (không phải fork) bắt đầu với context trống: không thấy lịch sử hội thoại, skill đã gọi hay file Claude đã đọc (https://code.claude.com/docs/en/sub-agents). Context nhiệm vụ duy nhất là tin nhắn giao việc, nên tin đó phải mang đủ những gì subagent cần. Riêng fork thì kế thừa hội thoại của phiên cha. Ôn lại: bài Subagent trong Claude Code.",
          },
        ],
      },
    },
    {
      title: "S5 · Claude Code trong CI",
      intro: "Ba câu về quyền khi không có người bấm duyệt, chế độ khởi động nhanh, và chất lượng review.",
      table: {
        head: ["Tình huống", "Đáp án", "Bẫy"],
        rows: [
          {
            cells: [
              "Job CI chạy `claude -p` để sửa lỗi lint, nhưng lệnh `npm run lint` bị từ chối vì không ai duyệt quyền, nên sửa thế nào? (A) Thêm `--allowedTools \"Read,Edit,Bash(npm run lint *)\"`; (B) Dùng `--dangerously-skip-permissions`; (C) Ghi \"bạn được phép chạy mọi lệnh\" vào prompt; (D) Chuyển job sang chế độ tương tác.",
              "(A) Chỉ cho phép đúng các tool và lệnh job cần.",
              "(B) mở mọi quyền trên runner đang giữ secret.",
            ],
            why: "Trong lần chạy `claude -p` ở Manual mode, tool call cần duyệt sẽ bị từ chối nếu không có gì duyệt nó; `--allowedTools` cho phép trước theo cú pháp luật quyền (https://code.claude.com/docs/en/headless). Dấu cách trước `*` quan trọng: `Bash(npm run lint *)` khớp lệnh kèm tham số. Với CI cần siết chặt quyền, `--permission-mode dontAsk` từ chối mọi call lẽ ra phải hỏi. Ôn lại: bài Chạy không tương tác: CLI & -p.",
          },
          {
            cells: [
              "Team thêm `--bare` vào job CI cho khởi động nhanh, sau đó hook chặn sửa thư mục `migrations/` khai trong `.claude/settings.json` không còn chạy, vì sao? (A) `--bare` bỏ qua hook nên cần bỏ `--bare` hoặc thêm deny rule `Edit(./migrations/**)`; (B) Hook chỉ chạy trên máy dev; (C) Settings của project không được đọc trong CI; (D) Cần khởi động lại runner.",
              "(A) Bare mode vẫn đọc permission rule nhưng không chạy hook.",
              "(C) sai: bare mode vẫn đọc settings và luật quyền.",
            ],
            why: "`--bare` bỏ tự dò hook, skill, subagent, MCP server, auto memory và `CLAUDE.md` (https://code.claude.com/docs/en/headless). Nó vẫn đọc file settings cùng permission rule, nhưng hook trong settings không chạy, kể cả hook truyền qua `--settings`. Docs khuyên không dùng bare mode cho lần chạy cần hook. Deny rule là cơ chế tất định khác vẫn còn hiệu lực trong trường hợp này. Ôn lại: bài Chạy không tương tác: CLI & -p và bài Hook: ép luật bằng code.",
          },
          {
            cells: [
              "Bot review PR chạy bằng `claude-code-action` để lại hàng chục bình luận về style trên mỗi PR, và dev bắt đầu bỏ qua cả bình luận về bug thật, nên sửa gì trước? (A) Ghi tiêu chí review rõ: chỉ báo lỗi làm sai hành vi, bỏ qua style, kèm mức nghiêm trọng; (B) Giảm `--max-turns`; (C) Tắt review trên PR lớn; (D) Đổi sang model nhỏ hơn.",
              "(A) Tiêu chí rõ thu hẹp những gì được báo.",
              "(B) chỉ cắt ngắn lần chạy, không đổi loại bình luận.",
            ],
            why: "Docs GitHub Actions khuyên đặt tiêu chí review và quy tắc của project trong `CLAUDE.md` ở gốc repo, vì Claude theo các hướng dẫn đó khi review (https://code.claude.com/docs/en/github-actions). Mẫu prompt review trong best practices cũng ghi rõ chỉ báo lỗ hổng ảnh hưởng tính đúng và bỏ qua style (https://code.claude.com/docs/en/best-practices). `--max-turns` dùng để giới hạn chi phí, không phải để lọc nội dung. Ôn lại: bài Claude Code trong CI & review PR và bài Prompt cho Claude.",
          },
        ],
      },
    },
    {
      title: "S6 · Trích xuất dữ liệu có cấu trúc",
      intro: "Ba câu về JSON hợp lệ, trường bị thiếu trong tài liệu, và xử lý khối lượng lớn không cần trả ngay.",
      table: {
        head: ["Tình huống", "Đáp án", "Bẫy"],
        rows: [
          {
            cells: [
              "Pipeline trích hoá đơn bằng prompt \"chỉ trả về JSON\" thỉnh thoảng nhận chuỗi không parse được, nên sửa thế nào? (A) Dùng structured outputs: `output_config.format` với `type: \"json_schema\"`; (B) Retry tới khi parse được; (C) Viết \"CHỈ JSON\" bằng chữ in hoa; (D) Ép `tool_choice` về một tool.",
              "(A) Constrained decoding đảm bảo output khớp schema.",
              "(D) trả lỗi 400 trên một số model mới.",
            ],
            why: "Structured outputs dùng constrained decoding (chỉ cho model sinh những token hợp với schema) nên output luôn khớp schema, không còn lỗi parse JSON (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Code vẫn phải kiểm `stop_reason`: với `refusal` hoặc `max_tokens`, output có thể không khớp schema. Retry (B) tốn thêm request mà không bảo đảm gì. Ôn lại: bài Structured output & JSON schema.",
          },
          {
            cells: [
              "Một số hoá đơn không có số PO, nhưng schema bắt buộc trường `po_number` kiểu string, và model điền một số PO không có trong tài liệu, nên sửa gì? (A) Cho trường nhận `null` và dặn rõ là được báo thiếu thông tin; (B) Bỏ trường `po_number` khỏi schema; (C) Thêm câu \"không được bịa\"; (D) Tăng nhiệt độ sinh.",
              "(A) Schema phải có chỗ hợp lệ cho câu trả lời \"không có\".",
              "(B) mất dữ liệu ở các hoá đơn có số PO.",
            ],
            why: "Trường bắt buộc kiểu string ép model phải điền một chuỗi, nên khi tài liệu không có thì dễ ra giá trị bịa. Docs về giảm hallucination khuyên cho phép Claude nói không biết (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Trong structured outputs, kiểu `[\"string\", \"null\"]` là union type và có giới hạn số lượng mỗi request (https://platform.claude.com/docs/en/build-with-claude/structured-outputs). Ôn lại: bài Structured output & JSON schema.",
          },
          {
            cells: [
              "Mỗi đêm cần trích vài chục nghìn tài liệu, kết quả chỉ cần có trước sáng hôm sau, và mọi request dùng chung một hướng dẫn dài kèm schema, nên chọn cách nào? (A) Message Batches API, mỗi request có `custom_id`, phần hướng dẫn chung đặt trước `cache_control`; (B) Gọi đồng bộ với nhiều request song song nhất có thể; (C) Gộp mọi tài liệu vào một request; (D) Streaming từng tài liệu.",
              "(A) Batch hợp với việc không cần trả ngay; `custom_id` ghép lại kết quả.",
              "Kết quả batch có thể không theo thứ tự lúc gửi.",
            ],
            why: "Message Batches API xử lý bất đồng bộ, phần lớn batch xong trong một giờ, và kết quả có khi mọi request xong hoặc sau 24 giờ (https://platform.claude.com/docs/en/build-with-claude/batch-processing). Kết quả có thể trả theo thứ tự bất kỳ, nên phải ghép bằng `custom_id`. Prompt caching dùng được với batch, nhưng vì request trong batch chạy song song và không theo thứ tự nên không phải request nào cũng được cache hit. Ôn lại: bài Prompt caching, batch & chi phí.",
          },
        ],
      },
    },
  ],
  tips: [
    "Che cột Đáp án, tự chọn và nói lý do thành lời, rồi mới mở Vì sao để so.",
    { t: "Gặp chữ \"luôn\", \"không bao giờ\", \"mọi lần\" trong đề thì tìm đáp án do harness hoặc API ép.", why: "Theo docs, lời dặn trong prompt hay `CLAUDE.md` không bảo đảm được làm theo; hook, deny rule, schema hay danh sách tool được phép thì có (https://code.claude.com/docs/en/best-practices)." },
  ],
  cards: [
    ["Khi nào lời dặn trong prompt hay `CLAUDE.md` là đáp án đúng?", "Khi việc là quy ước có ngoại lệ, như cách đặt tên, và model cần cân nhắc theo code trước mặt thay vì bị chặn cứng."],
    ["Ba loại đáp án nhiễu hay gặp nhất là gì?", "Nhấn mạnh lời dặn bằng chữ in hoa, đổi sang model lớn hơn, và thêm agent hay viết lại kiến trúc khi một thay đổi nhỏ là đủ."],
    ["Vì sao phải soát tác dụng phụ trước khi chốt đáp án?", "Một đáp án đúng ý vẫn có thể hỏng yêu cầu khác, như `--bare` bỏ qua hook, hay citations cùng structured outputs bị lỗi 400."],
  ],
});
