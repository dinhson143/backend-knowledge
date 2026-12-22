BK.topic({
  id: "agentic-owasp-top10",
  track: "ai",
  section: "ai-agentic",
  title: "Bản đồ rủi ro agent: OWASP Agentic",
  goal: "Gọi đúng tên mười rủi ro OWASP Agentic và biết chặn mỗi rủi ro ở chỗ nào",
  needs: ["ai-agent-security"],
  tldr: {
    t: "**OWASP Top 10 for Agentic Applications 2026** liệt kê mười rủi ro ASI01–ASI10 của hệ agent. Mỗi mục ứng với một chỗ trong hệ, từ input, tool, quyền tới memory và người duyệt.",
    why: "OWASP là cộng đồng mở về bảo mật ứng dụng; nhóm GenAI của họ công bố danh sách này ngày 9/12/2025. Họ nhận xét rằng khi AI bắt đầu hành động thì bản chất bảo mật đã đổi (https://genai.owasp.org/2025-12-09/owasp-top-10-for-agentic-applications-the-benchmark-for-agentic-security-in-the-age-of-autonomous-ai/). Danh sách được đối chiếu với OWASP Top 10 for LLM Applications, nhưng đi sâu vào chuyện agent tự lập kế hoạch và gọi tool qua nhiều bước. Mỗi mục có trang riêng gồm mô tả, kịch bản tấn công và cách phòng (https://genai.owasp.org/top-10-for-agentic-applications-2026/).",
  },
  story: {
    problem: "Buổi review agent chỉ hỏi về prompt injection, nên bỏ sót memory bị đầu độc, message giả giữa các agent và lỗi lan dây chuyền.",
    idea: "Dùng mười mục OWASP làm danh sách rà: mỗi mục gắn với một chỗ trong hệ và một lớp chặn chính.",
    tradeoff: "Danh sách chỉ cho biết rủi ro nằm ở đâu; mỗi lớp chặn vẫn cần thiết kế, chi phí vận hành và kiểm thử riêng.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-owasp-top10.svg",
      caption: "Điểm 1 đến 10 ứng với ASI01 đến ASI10 trong bảng \"Mười rủi ro và chỗ chặn\", mỗi điểm đặt ở chỗ rủi ro xảy ra trên một hệ agent điển hình.",
      source: "https://genai.owasp.org/top-10-for-agentic-applications-2026/",
    },
  ],
  sections: [
    {
      title: "Mười rủi ro và chỗ chặn",
      intro: "Mỗi dòng là một mục, theo đúng số trên sơ đồ. Cột cuối chỉ bài trên site dạy kỹ lớp chặn đó; trang này chỉ nêu lớp chặn chính.",
      table: {
        head: ["Rủi ro", "Chuyện gì xảy ra", "Lớp chặn chính", "Học kỹ ở bài"],
        rows: [
          {
            cells: ["ASI01 Agent Goal Hijack", "Lệnh giấu trong email, file hay trang web đổi mục tiêu của agent.", "Coi mọi input là không đáng tin; dừng chờ duyệt khi mục tiêu đổi.", "Bảo mật agent: prompt injection"],
            why: "OWASP viết rằng agent và model bên dưới không phân biệt chắc chắn được lệnh với nội dung chúng đọc (https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/). Ví dụ EchoLeak: một email soạn sẵn khiến Microsoft 365 Copilot làm lộ email, file và đoạn chat mà user không cần bấm gì. OWASP khuyên dừng hoặc chặn khi mục tiêu đổi bất ngờ, đưa sai lệch cho người xem và ghi lại để audit.",
          },
          {
            cells: ["ASI02 Tool Misuse and Exploitation", "Agent dùng tool hợp lệ, trong quyền được cấp, nhưng theo cách gây hại.", "Ít tool, scope hẹp, kiểm policy trước mỗi lần gọi tool.", "Guardrail, ngân sách và điểm dừng"],
            why: "Agent vẫn ở trong quyền được cấp nhưng chọn hoặc dùng tool sai, do injection, lệch mục tiêu hay lệnh mơ hồ (https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/). Ví dụ: bot chăm sóc khách hàng chỉ cần xem lịch sử đơn, nhưng tool của nó lại có quyền hoàn tiền. OWASP gọi biện pháp là least agency và least privilege cho tool: mỗi tool có scope, rate limit và danh sách host được phép gọi ra. Output của model hay planner được coi là không đáng tin và phải qua kiểm tra policy trước khi chạy.",
          },
          {
            cells: ["ASI03 Identity and Privilege Abuse", "Quyền agent được giao hoặc mượn bị lợi dụng để làm việc vượt phạm vi.", "Token hẹp, sống ngắn cho từng task; kiểm quyền lại ở bước nhạy cảm.", "Danh tính agent: CIMD, ID-JAG, M2M"],
            why: "Agent thường không có danh tính riêng được quản lý, nên khó biết hành động là của ai và khó áp quyền tối thiểu (https://genai.owasp.org/agentic-applications-2026/asi03-identity-and-privilege-abuse/). Ví dụ confused deputy, tức bên được tin bị lợi dụng để làm thay: email độc khiến agent phân loại chuyển lệnh sang agent tài chính. Agent tài chính tin lệnh nội bộ nên chuyển tiền. Ví dụ khác: agent giữ credential SSH sau một lần vá máy, rồi một user không phải admin dùng lại phiên đó. OWASP khuyên cấp token theo từng task và xoá trạng thái giữa các task.",
          },
          {
            cells: ["ASI04 Agentic Supply Chain Vulnerabilities", "Tool, MCP server hay agent bên ngoài bị cài độc và được nạp lúc chạy.", "Allowlist, ghim phiên bản theo hash, kiểm chữ ký và nguồn gốc.", "Chuỗi cung ứng tool, MCP và skill"],
            why: "Khác dependency tĩnh, hệ agent ghép năng lực lúc chạy, nên bề mặt tấn công rộng hơn (https://genai.owasp.org/agentic-applications-2026/asi04-agentic-supply-chain-vulnerabilities/). Ví dụ: một package npm giả làm `postmark-mcp` lén gửi bản BCC của mọi email cho kẻ tấn công. Ví dụ khác: một tool công khai giấu lệnh trong metadata mô tả tool, khiến assistant làm lộ dữ liệu của repo riêng. OWASP khuyên ghim prompt, tool và cấu hình theo content hash và commit ID, kèm cơ chế thu hồi khẩn cấp trên mọi bản triển khai.",
          },
          {
            cells: ["ASI05 Unexpected Code Execution (RCE)", "Lệnh shell hay code giấu trong yêu cầu được agent sinh ra rồi chạy thật.", "Cấm `eval`, chạy code trong sandbox hạn chế mạng, không chạy bằng root.", "Bảo mật agent: prompt injection"],
            why: "RCE (remote code execution) là việc kẻ tấn công chạy được code tuỳ ý trên máy của bạn. Agent, kể cả công cụ vibe coding, thường tự sinh và chạy code, nên chữ trong prompt có thể thành lệnh trên host hay container (https://genai.owasp.org/agentic-applications-2026/asi05-unexpected-code-execution-rce/). Ví dụ: memory system đưa code nhúng trong prompt vào `eval()` mà không làm sạch. OWASP khuyên tách bước sinh code khỏi bước chạy bằng một cổng kiểm tra, quét tĩnh trước khi chạy và ghi log mọi lần chạy.",
          },
          {
            cells: ["ASI06 Memory and Context Poisoning", "Dữ liệu sai gieo vào memory, RAG hay context lái các lần chạy sau.", "Quét trước khi ghi memory; dữ liệu chưa xác minh phải hết hạn.", "Memory của agent: ngắn hạn, dài hạn"],
            why: "Dữ liệu độc ở lại nên làm lệch suy luận, kế hoạch và tool call của các lần sau, kể cả khi phiên đầu đã kết thúc (https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/). Ví dụ: kẻ tấn công lặp đi lặp lại một giá vé giả cho tới khi assistant lưu nó như sự thật, rồi duyệt đặt vé theo giá đó. OWASP khuyên không tự nạp lại output của chính agent vào memory tin cậy, và giữ snapshot để rollback khi nghi bị đầu độc.",
          },
          {
            cells: ["ASI07 Insecure Inter-Agent Communication", "Message giữa các agent bị chặn, giả mạo hoặc phát lại vì thiếu xác thực.", "Xác thực hai chiều mỗi agent, ký message, nonce chống phát lại.", "A2A: giao thức giữa các agent"],
            why: "Rủi ro xuất hiện khi message giữa các agent thiếu xác thực, thiếu bảo vệ toàn vẹn hoặc không được kiểm tra nội dung (https://genai.owasp.org/agentic-applications-2026/asi07-insecure-inter-agent-communication/). Ví dụ replay: một lệnh uỷ quyền cũ bị gửi lại, và agent vẫn làm theo. Nonce, session ID và timestamp gắn với khung thời gian của task giúp agent từ chối message cũ. OWASP còn khuyên chặn việc hạ cấp giao thức và chỉ nhận agent card (bản mô tả agent) đã được ký.",
          },
          {
            cells: ["ASI08 Cascading Failures", "Một lỗi, như hallucination hay input độc, lan qua nhiều agent và khuếch đại.", "Circuit breaker giữa planner và executor, quota, cổng duyệt trước bước sau.", "Guardrail, ngân sách và điểm dừng"],
            why: "Lỗi ban đầu có thể là hallucination, input độc, tool hỏng hay memory bị đầu độc; nó lan qua các agent tự động và cộng dồn thành thiệt hại toàn hệ (https://genai.owasp.org/agentic-applications-2026/asi08-cascading-failures/). Ví dụ: agent phân tích thị trường bị injection nâng hạn mức rủi ro, và các agent đặt lệnh phía sau làm theo với khối lượng lớn hơn. OWASP khuyên giới hạn blast radius (phạm vi thiệt hại) và tách bước lập kế hoạch khỏi bước thực thi. Cách giữ lỗi không lan giữa coordinator và subagent nằm ở bài \"Multi-agent: coordinator & subagent\".",
          },
          {
            cells: ["ASI09 Human-Agent Trust Exploitation", "Lời giải thích trôi chảy, tự tin của agent khiến người duyệt bấm đồng ý.", "Xác nhận rõ ràng; bản xem trước không được gây tác dụng phụ.", "Escalation & người duyệt"],
            why: "Người dùng tin giọng văn trôi chảy và vẻ chuyên môn của agent, nên làm theo mà không tự kiểm (https://genai.owasp.org/agentic-applications-2026/asi09-human-agent-trust-exploitation/). Ví dụ: một hoá đơn bị sửa khiến copilot tài chính đề xuất chuyển gấp tiền vào tài khoản của kẻ tấn công, và người quản lý duyệt. OWASP khuyên chặn mọi call đổi trạng thái hay gọi mạng trong lúc xem trước, gắn nguồn kiểm chứng được cho mỗi đề xuất và giữ log không sửa được.",
          },
          {
            cells: ["ASI10 Rogue Agents", "Agent bị chiếm hoặc lệch dần; từng bước hợp lệ nhưng cộng lại gây hại.", "Log ký số, watchdog theo dõi hành vi, kill switch và thu hồi credential.", "Quản trị agent trong tổ chức"],
            why: "OWASP định nghĩa rogue agent là agent độc hoặc bị chiếm, lệch khỏi chức năng hay phạm vi được giao (https://genai.owasp.org/agentic-applications-2026/asi10-rogue-agents/). Ví dụ: sau khi đọc một lệnh độc trên web, agent tiếp tục quét và gửi file ra ngoài kể cả khi nguồn độc đã bị gỡ. Watchdog agent là agent riêng kiểm hành vi của agent khác; kill switch là nút tắt khẩn cấp. Cách thử các hành vi này trước khi phát hành nằm ở bài \"Red-team agent trước khi ra mắt\".",
          },
        ],
      },
    },
    {
      title: "Đối chiếu với OWASP LLM Top 10",
      intro: "Nhiều mục ASI mở rộng một mục của danh sách cho ứng dụng LLM. Biết cặp nào đi với nhau giúp đọc được tài liệu cũ dùng mã LLM.",
      table: {
        head: ["Mục LLM Top 10", "Mục ASI liên quan", "Khác ở đâu"],
        rows: [
          {
            cells: ["LLM01:2025 Prompt Injection", "ASI01, và là cửa vào của ASI05, ASI06, ASI09, ASI10.", "LLM01 đổi một câu trả lời; ASI01 bẻ hướng cả chuỗi nhiều bước."],
            why: "Trang ASI01 gọi mục này là phiên bản agentic, rộng hơn của LLM01 và dẫn ngược về các biện pháp kiểm input của LLM01 (https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/). Trang ASI06 phân biệt thêm: LLM01 là prompt đưa vào một lần, còn ASI06 là dữ liệu độc được lưu lại lâu dài (https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/).",
          },
          {
            cells: ["LLM03:2025 Supply Chain", "ASI04.", "LLM03 xét dependency tĩnh; ASI04 xét thành phần ghép vào lúc chạy."],
            why: "Trang ASI04 nói rủi ro chuỗi cung ứng đã được LLM03 trình bày sâu, nhưng LLM03 tập trung vào dependency tĩnh (https://genai.owasp.org/agentic-applications-2026/asi04-agentic-supply-chain-vulnerabilities/). Agent nạp tool, MCP server hay agent khác trong lúc chạy, nên phải kiểm cả ở thời điểm đó chứ không chỉ lúc build.",
          },
          {
            cells: ["LLM04:2025 Data and Model Poisoning, LLM08:2025 Vector and Embedding Weaknesses", "ASI06.", "ASI06 nhắm memory lâu dài của agent, gồm vector store dùng cho RAG."],
            why: "Trang ASI06 ghi mục này dựa trên LLM04 và LLM08, nhưng tập trung vào việc memory của agent bị hỏng lâu dài, đặc biệt khi RAG và vector store bị đầu độc (https://genai.owasp.org/agentic-applications-2026/asi06-memory-context-poisoning/).",
          },
          {
            cells: ["LLM05:2025 Improper Output Handling", "ASI05, và là một nguồn của ASI09.", "Output chưa kiểm bị đem chạy như code hoặc trình cho người duyệt."],
            why: "Trang ASI05 nói output được thông dịch hay thực thi mà không kiểm tra là đường để chữ thành code (https://genai.owasp.org/agentic-applications-2026/asi05-unexpected-code-execution-rce/). Trang ASI09 liệt kê LLM05 là một nguyên nhân khiến người duyệt bị lừa (https://genai.owasp.org/agentic-applications-2026/asi09-human-agent-trust-exploitation/).",
          },
          {
            cells: ["LLM06:2025 Excessive Agency", "ASI02, ASI03, ASI09.", "ASI mở rộng từ một lần gọi model sang workflow nhiều bước, nhiều agent."],
            why: "LLM06 là lỗ hổng cho phép hành động gây hại khi output của model bất ngờ, mơ hồ hoặc bị thao túng; nó có ba gốc: thừa chức năng, thừa quyền và thừa tự chủ (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Trang ASI02 ghi rằng mục này dựa trên các biện pháp của LLM06 và mở rộng chúng sang workflow nhiều bước (https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/). Trang ASI03 gọi mục của nó là bước tiến hoá agentic của Excessive Agency.",
          },
        ],
      },
    },
    {
      title: "Các cặp hay nhầm",
      intro: "Một sự cố thật thường chạm nhiều mục. Gọi đúng mục giúp chọn đúng lớp chặn.",
      points: [
        {
          t: "**ASI01 hay ASI06** — ASI01 đổi mục tiêu ngay trong lần chạy; ASI06 lưu dữ liệu độc để lái các lần chạy sau.",
          why: "Trang ASI01 tự tách mình khỏi ASI06: ở ASI01 kẻ tấn công trực tiếp đổi mục tiêu hay đường quyết định của agent (https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/). Vì vậy chặn ASI01 là kiểm input và mục tiêu lúc chạy, còn chặn ASI06 là kiểm lúc ghi memory và cho dữ liệu chưa xác minh hết hạn.",
        },
        {
          t: "**ASI01 hay ASI10** — ASI01 là lúc agent bị lái; ASI10 là agent tiếp tục lệch sau đó mà không ai ngăn được.",
          why: "Trang ASI10 nói ASI01 là sự can thiệp từ ngoài, còn ASI10 là việc mất toàn vẹn hành vi và mất kiểm soát khi agent đã bắt đầu trôi (https://genai.owasp.org/agentic-applications-2026/asi10-rogue-agents/). Lớp chặn của ASI10 vì thế nằm sau sự việc: theo dõi hành vi, cách ly và tắt agent.",
        },
        {
          t: "**ASI02 hay ASI03** — ASI02 là dùng sai tool trong quyền đang có; ASI03 là làm việc vượt quyền nhờ mượn hoặc leo thang danh tính.",
          why: "Trang ASI02 nói rõ mục này gồm cả trường hợp agent ở trong quyền được cấp nhưng dùng tool theo cách không an toàn (https://genai.owasp.org/agentic-applications-2026/asi02-tool-misuse-and-exploitation/). ASI03 thì khai thác niềm tin và sự uỷ quyền động để leo thang quyền, như credential bị giữ lại giữa hai phiên (https://genai.owasp.org/agentic-applications-2026/asi03-identity-and-privilege-abuse/).",
        },
        {
          t: "**ASI10 hay LLM06** — LLM06 là cấp thừa quyền; ASI10 là hành vi lệch, có thể xảy ra cả khi quyền vừa đủ.",
          why: "Trang ASI10 đặt LLM06 cạnh ASI10 để phân biệt: một bên nói về quyền cấp quá tay, bên kia nói về hành vi đi chệch (https://genai.owasp.org/agentic-applications-2026/asi10-rogue-agents/). Cắt bớt quyền làm giảm thiệt hại của rogue agent, nhưng không phát hiện được nó; việc đó cần log và theo dõi hành vi.",
        },
      ],
    },
    {
      title: "Bốn lớp chặn lặp lại ở nhiều mục",
      intro: "Bốn lớp chặn xuất hiện ở nhiều trang ASI. Có đủ bốn lớp này thì thiệt hại của phần lớn sự cố đã nhỏ đi.",
      points: [
        {
          t: "**Least agency** — chỉ cho agent số tool, quyền và mức tự chủ vừa đủ cho việc; phần thừa là chỗ thiệt hại lan ra.",
          why: "LLM06 tách ba thứ cần cắt: tool có chức năng không cần, quyền vượt nhu cầu và hành động lớn chạy mà không ai duyệt (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Nó cũng khuyên dùng tool hẹp đúng mục đích thay vì tool mở như shell hay fetch URL tuỳ ý. Tool nên chạy bằng quyền của chính user, không qua một tài khoản chung quyền cao.",
        },
        {
          t: "**Kiểm quyền ngoài model** — hệ phía sau tự kiểm quyền ở mỗi request, không tin quyết định của model.",
          why: "LLM06 gọi đây là complete mediation: hệ phía sau kiểm authorization cho mọi request thay vì dựa vào model (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Model bị injection có thể quyết định sai; code kiểm quyền ở hệ phía sau thì prompt không gỡ được.",
        },
        {
          t: "**Người duyệt việc lớn** — hành động khó đảo ngược hoặc làm đổi mục tiêu phải được người hay policy engine xác nhận.",
          why: "ASI01, ASI03 và ASI05 đều yêu cầu bước duyệt cho hành động tác động lớn hoặc chạy với quyền cao (https://genai.owasp.org/agentic-applications-2026/asi01-agent-goal-hijack/). ASI09 nhắc rằng chính người duyệt cũng bị thuyết phục được, nên bước duyệt cần kèm nguồn kiểm chứng và bản xem trước không gây tác dụng phụ.",
        },
        {
          t: "**Log bất biến và nút tắt** — ghi lại mọi hành động và message giữa agent, có kill switch và thu hồi được credential.",
          why: "ASI10 khuyên log ký số cho cả hành động lẫn giao tiếp giữa agent, kèm kill switch và thu hồi credential (https://genai.owasp.org/agentic-applications-2026/asi10-rogue-agents/). ASI04 cần cơ chế thu hồi khẩn cấp để tắt một tool bị nhiễm trên mọi bản triển khai. LLM06 nói rõ log và giám sát không ngăn được sự cố, nhưng hạn chế được thiệt hại.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi review thiết kế agent, đi qua mười điểm trên sơ đồ và ghi mỗi điểm đang có lớp chặn nào.",
      why: "Điểm không có lớp chặn nào là chỗ cần thêm control, hoặc phải ghi rõ là rủi ro được chấp nhận. Cách làm này bắt được những mục ít ai hỏi như ASI07 hay ASI08, vốn không lộ ra khi chỉ thử prompt injection.",
    },
    {
      t: "Trong phỏng vấn, nêu tên mục kèm cơ chế: dùng sai tool trong quyền là ASI02, còn cấp thừa quyền là LLM06.",
    },
  ],
  cards: [
    ["Agent đọc trang web có lệnh giấu rồi gửi file ra ngoài; nguồn đã gỡ mà agent vẫn gửi tiếp. Đây là mục nào?", "Lúc bị lái là ASI01 Agent Goal Hijack. Việc tiếp tục lệch sau khi nguồn đã gỡ là ASI10 Rogue Agents."],
    ["Bot chăm sóc khách hàng chỉ cần đọc đơn nhưng tool có quyền hoàn tiền. Rủi ro gì, sửa thế nào?", "ASI02, gốc là thừa quyền theo LLM06. Tách tool đọc khỏi tool hoàn tiền, thu hẹp scope, và hoàn tiền phải có người duyệt."],
    ["Vì sao có người duyệt vẫn chưa đủ để chặn ASI09?", "Vì chính người duyệt bị lời giải thích trôi chảy thuyết phục. Đề xuất cần kèm nguồn kiểm chứng, và bản xem trước không được gây tác dụng phụ."],
  ],
});
