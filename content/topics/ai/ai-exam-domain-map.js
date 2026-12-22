BK.topic({
  id: "ai-exam-domain-map",
  track: "ai",
  section: "ai-exam",
  title: "Bản đồ domain kỳ thi CCA-F",
  goal: "Đọc đúng đề cương chính thức của kỳ thi và ôn mỗi domain bằng đúng topic trong track",
  needs: ["ai-multi-agent", "ai-cc-extend-choose", "ai-structured-output"],
  tldr: {
    t: "Exam guide chính thức của Claude Certified Architect: Foundations liệt kê năm domain, các task statement, sáu scenario và phần ngoài phạm vi. Hãy ôn theo bản đó, đừng ôn theo blog chép lại.",
    why: "Exam guide được tải từ trang thi trên Anthropic Partner Academy, xem được mà không cần đăng nhập (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification). Guide tự gọi mình là tài liệu tham chiếu chính thức cho người thi và ghi rằng nội dung có thể đổi mà không báo trước. CCA-F là cách site viết tắt; exam guide bản 1.0, hiệu lực từ tháng 7/2026, ghi mã thi chính thức là CCAR-F.",
  },
  story: {
    problem: "Bạn ôn theo một blog liệt kê domain và scenario; blog cũ hoặc chép sai thì bạn ôn lệch mà không biết.",
    idea: "Lấy exam guide chính thức làm đề cương, rồi nối mỗi task statement với topic dạy nó trong track này.",
    tradeoff: "Exam guide đổi theo phiên bản, nên trước khi thi phải tải lại bản mới nhất và so với bảng ở đây.",
  },
  diagrams: [
    {
      src: "content/svg/ai-exam-domain-map.svg",
      caption: "Sáu bước đánh số khớp với mục \"Đường tới chứng chỉ\"; bên phải là năm domain trong exam guide, mỗi domain nối với nhóm topic để ôn; ô viền đứt là phần exam guide ghi là không thi.",
      source: "https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification",
    },
  ],
  sections: [
    {
      title: "Nguồn nào nói gì",
      intro: "Các nguồn xếp từ đáng tin nhất tới kém nhất. Site đọc các nguồn này ngày 2026-12-10; trang và exam guide có thể đổi sau đó.",
      table: {
        head: ["Nguồn", "Nói được gì"],
        rows: [
          {
            cells: ["Trang thi và exam guide trên Partner Academy.", "Domain, task statement, scenario, phần ngoài phạm vi, cách đăng ký và thi."],
            why: "Trang thi có mục \"Domains covered\", link tải exam guide, danh sách khoá ôn (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification). Trang partner của Claude dẫn sang trang các chứng chỉ trên Partner Academy (https://claude.com/partners). Một số công cụ tải tự động bị trang chặn; mở bằng trình duyệt thì đọc được.",
          },
          {
            cells: ["Tin tức, bài viết, changelog của Anthropic.", "Tên chứng chỉ, đối tượng, ai được thi, hình thức thi, badge."],
            why: "Bài ngày 2026-03-12 giới thiệu chứng chỉ là \"a technical exam for solution architects building production applications with Claude\" (https://www.anthropic.com/news/claude-partner-network). Bài bốn chứng chỉ theo vai trò nói rõ đối tượng, Pearson và Credly (https://claude.com/resources/articles/four-role-based-claude-certifications). Changelog ngày 2026-07-23 thêm các chứng chỉ khác (https://claude.com/changelog/claude-certifications).",
          },
          {
            cells: ["Blog và study guide của bên thứ ba.", "Bản chép lại hoặc diễn giải exam guide, có thể đã cũ."],
            why: "Ví dụ https://www.educative.io/blog/claude-certified-architect-certification-guide và https://ogkranthi.github.io/claude-certified-architect-domains.html. Lúc site đọc, tên domain, trọng số và scenario trong hai bài khớp exam guide 1.0. Phần diễn giải là của tác giả, chưa được Anthropic xác nhận; chỗ nào lệch thì tin exam guide.",
          },
          {
            cells: ["Site này.", "Bảng task statement → topic trong bài."],
            why: "Anthropic không nói topic nào của site ứng với domain nào. Bảng dựa trên tên task statement và phạm vi từng topic, nên chỉ là gợi ý để ôn.",
          },
        ],
      },
    },
    {
      title: "Đường tới chứng chỉ",
      intro: "Sáu bước theo trang thi và exam guide, khớp số trên hình. Bước 1 quyết định bạn có được thi không, nên kiểm tra nó trước tiên.",
      flow: true,
      points: [
        {
          t: "**Tham gia Claude Partner Network** — chỉ thành viên Claude Partner Network được thi, và đơn vị tham gia là tổ chức, không phải cá nhân.",
          why: "Bài bốn chứng chỉ viết \"Exams are available to members of the Claude Partner Network\" và hướng dẫn công ty đăng ký mạng lưới rồi đăng ký người thi (https://claude.com/resources/articles/four-role-based-claude-certifications). FAQ của Academy nói lịch thi và voucher chỉ dành cho công ty trong chương trình partner (https://academy.claude.com/help/faq). Công ty chưa là partner thì bạn vẫn học được, nhưng chưa thi được.",
        },
        {
          t: "**Đọc exam guide** — tải exam guide từ trang thi và đọc hết trước khi đặt lịch; đây là đề cương gốc.",
          why: "Exam guide tự nhận là tài liệu tham chiếu chính thức và khuyên đọc trọn trước khi đặt lịch. Nó mô tả nội dung thi, liệt kê domain và task statement, có câu hỏi mẫu và bài tập chuẩn bị (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification).",
        },
        {
          t: "**Học khoá ôn và tự làm** — học các khoá trang thi liệt kê, rồi tự dựng agent, cấu hình Claude Code, viết MCP tool.",
          why: "Trang thi nói các khoá trên Anthropic Academy phủ các domain và đa số người thi học xong rồi mới đăng ký. Exam guide nhấn mạnh người thi cần phán đoán thực tế về kiến trúc, cấu hình và đánh đổi, không chỉ biết khái niệm, nên phần tự làm quan trọng ngang khoá học.",
        },
        {
          t: "**Đăng ký thi** — đăng ký và thanh toán trên trang thi, rồi đặt lịch qua tài khoản Pearson VUE.",
          why: "Mục đăng ký của exam guide đi theo thứ tự: xem trang thi, tải guide và đọc điều khoản, đăng ký, tạo tài khoản Pearson VUE, rồi chọn ngày thi. Có thể thi online hoặc tại trung tâm. Đổi hay huỷ lịch có hạn chót; xem điều khoản trong guide trước khi đặt.",
        },
        {
          t: "**Thi có giám thị** — bạn xuất trình giấy tờ tuỳ thân có ảnh, chấp nhận thoả thuận bảo mật, rồi làm bài dưới sự giám sát.",
          why: "\"Every exam is proctored\" và người thi phải xác minh danh tính trước khi bắt đầu (https://claude.com/resources/articles/four-role-based-claude-certifications). Exam guide yêu cầu tên trên giấy tờ khớp tên đăng ký, và nội dung đề, kể cả scenario trong đề, thuộc thoả thuận bảo mật.",
        },
        {
          t: "**Nhận badge và duy trì** — đỗ thì nhận badge qua Credly; chứng chỉ có hạn 12 tháng, sau đó có thể lên bậc Professional.",
          why: "Người đỗ nhận \"a digital badge through Credly by Pearson\"; bậc Professional phủ \"integration architecture, governance, and evaluation\" (https://claude.com/resources/articles/four-role-based-claude-certifications). Exam guide giải thích chứng chỉ có hạn vì công nghệ đổi nhanh và phải gia hạn; gia hạn đúng hạn qua một bài đánh giá trên Partner Academy, để quá hạn thì thi lại.",
        },
      ],
    },
    {
      title: "Năm domain và topic để ôn",
      intro: "Tên, thứ tự và trọng số domain theo exam guide 1.0; trọng số là tỉ lệ gần đúng số câu tính điểm. Cột giữa tóm tắt task statement.",
      table: {
        head: ["Domain", "Task statement (tóm tắt)", "Topic chính"],
        rows: [
          {
            cells: ["1. Agentic Architecture & Orchestration (27%)", "Vòng agent, coordinator–subagent, truyền context, ép luật và bàn giao, hook, chia việc, session.", "Multi-agent: coordinator & subagent; Claude Agent SDK."],
            why: "Ôn thêm: Claude Code chạy thế nào; Workflow hay agent: các pattern; Subagent trong Claude Code; Hook: ép luật bằng code; Session, checkpoint & rewind. Task statement của domain này nhắc tới vòng agent theo `stop_reason`, hook của Agent SDK chặn tool call, resume và fork session (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification). Vòng lặp agent chung cho mọi nhà cung cấp nằm ở LLM Agent: tool use và vòng lặp.",
          },
          {
            cells: ["2. Tool Design & MCP Integration (18%)", "Mô tả tool, lỗi có cấu trúc, chia tool, `tool_choice`, MCP, built-in tool.", "Tool use & thiết kế tool; MCP: nối Claude với hệ thống ngoài."],
            why: "Ôn thêm: Claude Code chạy thế nào (các built-in tool Read, Write, Edit, Bash, Grep, Glob); Subagent trong Claude Code (giới hạn tool cho từng agent). Task statement của domain này nhắc tới cấu hình MCP theo scope project hay user và khai báo trong `.mcp.json`. Deploy và host MCP server thì không thi, nên MCP Server: tool cho agent chỉ cần phần thiết kế tool.",
          },
          {
            cells: ["3. Claude Code Configuration & Workflows (20%)", "CLAUDE.md, command và skill, rule theo đường dẫn, plan mode, tinh chỉnh lặp, CI/CD.", "CLAUDE.md, rule & auto memory; Slash command & skill."],
            why: "Ôn thêm: Chọn cơ chế mở rộng nào; Quyền & permission mode (plan mode); Làm việc hiệu quả với Claude Code; Chạy không tương tác: CLI & -p; Claude Code trong CI & review PR. Exam guide nhắc cụ thể frontmatter của skill như `context: fork`, `allowed-tools`, `argument-hint`, và cờ `-p`, `--output-format json`, `--json-schema` cho CI.",
          },
          {
            cells: ["4. Prompt Engineering & Structured Output (20%)", "Tiêu chí rõ, few-shot, structured output qua tool use, validate–retry, batch, review nhiều lượt.", "Prompt cho Claude; Structured output & JSON schema."],
            why: "Ôn thêm: Prompt caching, batch & chi phí (phần Message Batches API và `custom_id`); Claude Code trong CI & review PR. Task statement của domain này nhắc tới thiết kế schema có trường nullable để model khỏi bịa, và vòng validate rồi retry kèm lỗi cụ thể. Review bằng nhiều phiên và nhiều lượt được dạy ở Prompt cho Claude.",
          },
          {
            cells: ["5. Context Management & Reliability (15%)", "Fact trong phiên dài, escalation, lan lỗi, codebase lớn, người duyệt, nguồn gốc.", "Quản lý context cho agent tự viết; Escalation & người duyệt."],
            why: "Ôn thêm: Context, model & chi phí phiên; Multi-agent: coordinator & subagent (lan lỗi, cặp claim–nguồn); File, PDF, ảnh & citations; Làm việc hiệu quả với Claude Code (khám phá codebase lớn). Task statement của domain này nhắc tới việc hiệu chỉnh độ tin cậy cho người duyệt bằng tập dữ liệu có nhãn, không dựa vào điểm model tự báo. Phần này có ở Eval cho prompt & agent Claude.",
          },
        ],
      },
    },
    {
      title: "Sáu scenario trong exam guide",
      intro: "Mỗi lần thi gặp 4 trong 6 scenario, chọn ngẫu nhiên, nên phải ôn đủ cả sáu. Cách luyện ở Luyện câu hỏi tình huống.",
      table: {
        head: ["Scenario", "Domain chính", "Topic chính"],
        rows: [
          {
            cells: ["Customer Support Resolution Agent.", "1, 2, 5.", "Claude Agent SDK; Escalation & người duyệt; Tool use & thiết kế tool."],
            why: "Agent viết bằng Agent SDK, gọi backend qua MCP tool tự viết và phải biết khi nào chuyển cho người. Hook: ép luật bằng code giúp chặn hành động như hoàn tiền vượt ngưỡng.",
          },
          {
            cells: ["Code Generation with Claude Code.", "3, 5.", "CLAUDE.md, rule & auto memory; Slash command & skill."],
            why: "Scenario nhắc custom slash command, cấu hình CLAUDE.md và chọn plan mode hay làm thẳng; plan mode nằm ở Quyền & permission mode.",
          },
          ["Multi-Agent Research System.", "1, 2, 5.", "Multi-agent: coordinator & subagent; File, PDF, ảnh & citations."],
          {
            cells: ["Developer Productivity with Claude.", "2, 3, 1.", "Claude Agent SDK; Làm việc hiệu quả với Claude Code."],
            why: "Scenario là công cụ viết bằng Agent SDK giúp kỹ sư khám phá codebase lạ, dùng built-in tool và MCP server. Built-in tool nằm ở Claude Code chạy thế nào.",
          },
          {
            cells: ["Claude Code for Continuous Integration.", "3, 4.", "Chạy không tương tác: CLI & -p; Claude Code trong CI & review PR."],
            why: "Scenario đòi prompt cho feedback hành động được và ít false positive, nên ôn kèm Prompt cho Claude.",
          },
          {
            cells: ["Structured Data Extraction.", "4, 5.", "Structured output & JSON schema; Prompt caching, batch & chi phí."],
            why: "Trích xuất từ tài liệu phi cấu trúc, validate bằng JSON schema và xử lý ca biên; phần đưa tài liệu vào Claude nằm ở File, PDF, ảnh & citations.",
          },
        ],
      },
    },
    {
      title: "Phần exam guide ghi là không thi",
      intro: "Exam guide có danh sách chủ đề liên quan nhưng không thi. Các topic dưới đây vẫn đáng học để dùng Claude thật, nhưng ôn thi thì để sau.",
      table: {
        head: ["Không thi", "Topic trong track"],
        rows: [
          ["Constitutional AI, RLHF, cách huấn luyện model.", "Constitutional AI & RSP."],
          ["Streaming, rate limit, đếm token.", "Phần streaming và lỗi trong Messages API: request, stream & lỗi."],
          {
            cells: ["Chi tiết prompt caching, chỉ cần biết nó có.", "Phần cache trong Prompt caching, batch & chi phí."],
            why: "Phần batch của topic này vẫn nằm trong domain 4, nên chỉ bỏ qua phần cấu hình cache.",
          },
          ["Cấu hình riêng của từng cloud provider.", "Phần Bedrock, Google Cloud trong Triển khai Claude Code cho tổ chức."],
          ["Deploy và host MCP server, OAuth.", "Phần transport và OAuth trong MCP Server: tool cho agent."],
          ["Vision, computer use, so sánh model bằng benchmark.", "Phần ảnh trong File, PDF, ảnh & citations; Họ model Claude & cách chọn."],
        ],
      },
    },
    {
      title: "Khoá ôn trên trang thi",
      intro: "Trang thi liệt kê bảy khoá trên Anthropic Academy. Khoá học cho badge riêng của Academy, không phải chứng chỉ.",
      table: {
        head: ["Khoá", "Topic tương ứng"],
        rows: [
          ["AI Fluency: Framework & Foundations; Claude 101.", "Nền chung khi làm việc với Claude; track không có topic riêng."],
          {
            cells: ["Building with the Claude API.", "Messages API: request, stream & lỗi; Prompt cho Claude."],
            why: "Theo mô tả trên trang thi, khoá này còn đi qua eval và tool use, nên ôn kèm Tool use & thiết kế tool và Eval cho prompt & agent Claude.",
          },
          ["Claude with Amazon Bedrock; Claude on Google Cloud.", "Họ model Claude & cách chọn; Triển khai Claude Code cho tổ chức."],
          ["Introduction to Model Context Protocol.", "MCP: nối Claude với hệ thống ngoài; MCP Server: tool cho agent."],
          {
            cells: ["Claude Code in Action.", "Cả nhóm Claude Code, nhất là Hook: ép luật bằng code và Claude Agent SDK."],
            why: "Trang thi mô tả khoá này là đưa Claude Code vào quy trình phát triển: quản lý context, hook, custom command và Agent SDK (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification).",
          },
          {
            cells: ["Ngoài danh sách: subagents, agent skills, evals, tool use.", "Subagent trong Claude Code; Slash command & skill; Eval cho prompt & agent Claude."],
            why: "Introduction to subagents, Introduction to agent skills, Introduction to evals và Tool use with the Messages API có trong danh mục công khai của Academy (https://academy.claude.com/courses). Chúng không nằm trong danh sách khoá ôn của trang thi nhưng khớp với task statement về subagent, skill, tool và người duyệt.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi ôn",
      points: [
        {
          t: "**Số liệu chép lại** — trọng số, số câu, thời lượng, điểm đỗ trong blog có thể đã cũ; chỉ tin exam guide lúc bạn đăng ký.",
          why: "Exam guide 1.0 ghi 60 câu chọn một hoặc nhiều đáp án, 120 phút, điểm đỗ 720 trên thang 100–1.000 (https://anthropic-partners.skilljar.com/claude-certified-architect-foundations-certification). Guide tự ghi là có thể đổi mà không báo trước, nên kiểm lại số trong bản mới nhất.",
        },
        {
          t: "**Nhầm chứng chỉ** — Anthropic có nhiều chứng chỉ theo vai trò và bậc; mỗi chứng chỉ có domain riêng.",
          why: "Changelog ngày 2026-07-23 thêm Claude Certified Associate: Foundations, Claude Certified Developer: Foundations và Claude Certified Architect: Professional (https://claude.com/changelog/claude-certifications). Thanh điều hướng của Partner Academy còn liệt kê chứng chỉ khác, nên danh sách này có thể tiếp tục thay đổi.",
        },
        {
          t: "**Nhầm badge với chứng chỉ** — badge của Academy đến từ quiz trong khoá học; chứng chỉ chỉ có khi đỗ kỳ thi có giám thị.",
          why: "FAQ của Academy nói kỳ thi là chương trình riêng, credential do Credly cấp chứ không do Academy cấp, và badge khoá học tách biệt (https://academy.claude.com/help/faq).",
        },
        {
          t: "**Tin \"đề lộ\"** — dùng bộ \"đề thật\" là vi phạm thoả thuận bảo mật, và nội dung của nó cũng không đáng tin.",
          why: "Câu hỏi thi thật thuộc thoả thuận bảo mật. Exam guide ghi mọi nội dung đề, gồm câu hỏi, đáp án và scenario trong đề, là tài sản bảo mật của Anthropic; tiết lộ có thể bị huỷ kết quả và cấm thi. Câu hỏi mẫu chính thức nằm ngay trong exam guide.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Ôn theo task statement nhưng luyện theo scenario: đọc một tình huống, hỏi nó chạm domain nào, rồi mở đúng topic trong bảng.",
      why: "Exam guide gắn mỗi scenario với hai hoặc ba domain chính, nên một câu thường trộn nhiều domain. Bài Luyện câu hỏi tình huống có câu tự soạn cho từng scenario.",
    },
    "Trước ngày thi, tải lại exam guide từ trang thi và so với bảng ở đây; chỗ nào lệch thì theo exam guide.",
  ],
  cards: [
    ["Đề cương chính thức của kỳ thi nằm ở đâu, và nó liệt kê gì?", "Trong exam guide tải từ trang thi trên Anthropic Partner Academy. Guide liệt kê năm domain, task statement, sáu scenario, phần ngoài phạm vi và cách đăng ký."],
    ["Một câu hỏi chọn giữa CLAUDE.md, skill và hook thuộc domain nào, ôn ở đâu?", "Domain 3, Claude Code Configuration & Workflows. Ôn bảng so sánh ở Chọn cơ chế mở rộng nào, rồi từng cơ chế ở topic riêng."],
    ["Có nên dành nhiều thời gian ôn streaming và cấu hình prompt caching cho kỳ thi này?", "Không. Exam guide xếp streaming, rate limit và chi tiết prompt caching vào phần không thi. Batch thì vẫn thi trong domain 4."],
  ],
});
