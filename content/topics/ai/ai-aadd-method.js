BK.topic({
  id: "ai-aadd-method",
  track: "ai",
  section: "ai-sdlc",
  title: "AADD: phát triển phần mềm cùng agent",
  goal: "Dựng quy trình có cổng, bộ nhớ và người duyệt để agent tham gia cả SDLC",
  needs: ["ai-native-sdlc", "agentic-governance", "ai-multi-agent"],
  tldr: {
    t: "AADD bao agent bằng kiến trúc, quy trình và cơ chế kiểm soát để agent tham gia cả SDLC, không chỉ code nhanh. Khác biệt nằm ở **Context Engineering**, **Agent Orchestration** và **AI Governance**.",
    why: "AADD là viết tắt của AI-Assisted Architecture and Agent-Driven Development, phương pháp chủ site đang phát triển; đây là đề xuất đang đo, chưa phải chuẩn ngành. Lý do cần cả hệ thống: mỗi phiên Claude Code bắt đầu với context window mới, và CLAUDE.md chỉ là context, không phải cấu hình được cưỡng chế (https://code.claude.com/docs/en/memory). Vậy trạng thái phải nằm ngoài phiên, còn luật quan trọng phải do máy chặn.",
  },
  story: {
    problem: "Agent viết code nhanh nhưng quên giữa các phiên, tin nhầm nguồn và tự báo xong khi chưa kiểm.",
    idea: "Đặt agent vào quy trình có cổng, trạng thái ghi ra file, và luật quan trọng do máy chặn.",
    tradeoff: "Thêm thủ tục và file phải giữ; bước nào không chứng minh được giá trị bằng số đo thì bỏ.",
  },
  diagrams: [
    {
      src: "content/svg/ai-aadd-method.svg",
      caption: "Sáu bước đánh số như mục Vòng đời một thay đổi: agent làm các bước, cổng máy chặn khi thiếu bằng chứng, người chỉ duyệt plan và merge; năm thành phần nền tảng chạy bên dưới.",
      source: "https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents",
    },
  ],
  sections: [
    {
      title: "Vòng đời một thay đổi",
      intro: "Sáu bước khớp số trên sơ đồ. Giữa các bước có cổng: một script đọc file của ticket và báo đỏ kèm lý do.",
      flow: true,
      points: [
        {
          t: "**Audit: hiểu việc** — Researcher đọc code và nguồn theo thứ tự tin cậy; yêu cầu chưa rõ thì Mentor hỏi tới khi rõ.",
          why: "Thang nguồn: hệ thống đang chạy và code ở nhánh đã phát hành thắng tài liệu; ticket là việc cần làm, không chứng minh hệ thống đang làm gì. Hai nguồn có thẩm quyền trái nhau thì dừng và hỏi người. Anthropic định nghĩa context engineering là tìm tập token nhỏ nhất mà tín hiệu cao, và giao việc quét rộng cho subagent chỉ trả về bản tóm tắt ngắn (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents).",
        },
        {
          t: "**Plan có tiêu chí** — Architect viết bất biến, tiêu chí nghiệm thu, cách kiểm và rollback; Experimenter biến điều chưa chắc thành thí nghiệm nhỏ.",
          why: "Mỗi tiêu chí nối với một test cụ thể, nên bước Verify có thứ để đo thay vì cảm nhận. Plan còn ghi kết quả tra giải pháp công khai đã có sẵn, tra bằng từ khoá chung, không gửi dữ liệu dự án ra ngoài. Đây là phần Spec-Driven Development: spec là hợp đồng trước khi code, chi tiết ở bài Spec-driven development với agent.",
        },
        {
          t: "**Người duyệt plan** — chủ dự án duyệt plan; khi file của ticket có dòng duyệt thì cổng code mới mở.",
          why: "Người duyệt ít điểm, đúng chỗ không đảo ngược: duyệt plan, merge, cho chạy trên môi trường dùng chung. Anthropic gợi ý agent dừng chờ người ở checkpoint hoặc khi bị chặn (https://www.anthropic.com/engineering/building-effective-agents). Giới hạn: dòng duyệt do agent ghi sau khi người đồng ý trong chat, nên cổng chỉ kiểm có dòng đó, không kiểm ai thật sự gật.",
        },
        {
          t: "**Implement có bằng chứng** — Implementer làm từng lát nhỏ trong worktree; mỗi tiêu chí có một dòng gồm lệnh đã chạy, kết quả và commit.",
          why: "Nguyên tắc: không có bằng chứng thì chưa xong. Anthropic thấy agent hay đánh dấu tính năng xong chỉ sau unit test hoặc `curl`, chưa thử đầu-cuối như người dùng (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). Cùng bài đó khuyên mỗi phiên làm một phần và kết thúc ở trạng thái sạch, có commit và cập nhật file tiến độ.",
        },
        {
          t: "**Verify độc lập** — Critic và Evaluator ở phiên khác tìm cách bác bỏ; đỏ thì quay lại bước 4, tối đa ba vòng.",
          why: "Một model đóng nhiều vai trong cùng phiên không tính là review độc lập; không tách được thì ghi kết quả là không độc lập. Mỗi phát hiện nhận một nhãn: sửa, giữ (kèm nguồn) hoặc hỏi người. Đây là mẫu evaluator–optimizer: một LLM sinh, LLM khác chấm và phản hồi, hợp khi tiêu chí rõ (https://www.anthropic.com/engineering/building-effective-agents).",
        },
        {
          t: "**Release qua cổng máy** — hook chặn push và tạo PR khi cổng pr đỏ; người merge, rồi ghi việc tay và bài học.",
          why: "Hook `PreToolUse` thoát mã 2 thì lệnh bị chặn và stderr thành lý do gửi cho Claude (https://code.claude.com/docs/en/hooks). Hook chỉ thấy dòng lệnh, không thấy lệnh giấu trong script, nên tường mạnh nhất là ruleset phía server: bắt buộc PR và bắt buộc status check đạt trước khi merge (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets). Chỉ người được miễn cổng, và lời miễn phải ghi vào file tiến độ.",
        },
      ],
    },
    {
      title: "Tám lỗi phương pháp nhắm tới",
      intro: "Mỗi cơ chế của AADD tồn tại để chặn một lỗi đã thấy khi làm việc với agent.",
      table: {
        head: ["Lỗi", "Cách chặn"],
        rows: [
          ["Agent tin nhầm nguồn, như tài liệu cũ hay nhánh chưa phát hành.", "Thang nguồn tin cậy và kho tri thức có con trỏ tới dòng code."],
          {
            cells: ["Trạng thái công việc mất giữa các phiên hoặc tài khoản.", "File trạng thái của ticket nằm trong workspace, không dựa vào lịch sử chat."],
            why: "Anthropic dùng file tiến độ, lịch sử git và danh sách tính năng để phiên sau biết phiên trước đã làm gì (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).",
          },
          {
            cells: ["Luật viết trong prompt không chặn được lệnh nguy hiểm.", "Hook và cổng chặn bằng máy."],
            why: "Tài liệu Claude Code ghi rõ: muốn chặn một hành động bất kể Claude quyết gì thì dùng hook `PreToolUse`, không dùng CLAUDE.md (https://code.claude.com/docs/en/memory).",
          },
          ["Agent thiếu kiến thức miền cho việc đang làm.", "Nạp skill đúng việc thay vì nhồi thêm vào prompt."],
          ["Không ai rà nhanh được đã làm gì và vì sao.", "Sổ quyết định ghi vai và lý do; bảng bằng chứng theo từng tiêu chí."],
          ["Luật và skill mâu thuẫn nhau, chỉ lộ ra khi chạy.", "Lint file của ticket và test hồi quy cho hook."],
          {
            cells: ["Mọi skill nạp vào mọi phiên, tốn context.", "Thư viện skill nằm ngoài đường nạp mặc định, phiên gốc chọn khi cần."],
            why: "Claude Code chỉ nạp mô tả của skill lúc đầu phiên, nội dung đầy đủ nạp khi gọi (https://code.claude.com/docs/en/skills). Nhiều skill vẫn tốn context vì mô tả, nên skill ít dùng được để ở thư viện riêng.",
          },
          ["Không biết bước nào đáng công bỏ ra.", "Mỗi bước có giả thuyết, số đo, ngưỡng bác bỏ và đánh giá định kỳ."],
        ],
      },
    },
    {
      title: "Năm thành phần của nền tảng",
      intro: "Cột Làm gì theo định nghĩa của phương pháp; cột Cơ chế là cái template hiện có, không phải sản phẩm đã hoàn chỉnh.",
      table: {
        head: ["Thành phần", "Làm gì", "Cơ chế hiện có"],
        rows: [
          {
            cells: ["Agent Runtime", "Chạy agent: gọi tool, quản lý trạng thái, retry, memory và đánh giá kết quả.", "Phiên agent, subagent cho việc hẹp, skill nạp theo bước."],
            why: "Khối nền của agent là LLM được gắn thêm retrieval, tool và memory (https://www.anthropic.com/engineering/building-effective-agents). Các bộ phận của runtime ở bài Harness agent: các bộ phận chung.",
          },
          {
            cells: ["Persistent Agent Memory", "Giữ ngữ cảnh, lịch sử và bài học qua nhiều phiên làm việc.", "Thư mục memory, file tiến độ và sổ quyết định nằm trong workspace."],
            why: "Đặt trong workspace thay vì tài khoản nên đổi máy hay đổi tài khoản không mất. Memory là manh mối có ngày, không phải sự thật; file nạp mọi phiên phải ngắn và không chép lại luật.",
          },
          {
            cells: ["Stateful Agent Orchestration", "Điều phối agent và việc có trạng thái để làm tiếp qua nhiều bước.", "Các bước workflow, cổng trong script, vòng tự chạy bước 4 tới 6."],
            why: "Vòng tự chạy chỉ bắt đầu sau khi plan được duyệt. Phiên mới làm tiếp bằng cách đọc file tiến độ, không đọc lịch sử chat. Phiên gốc chia việc như mẫu orchestrator-workers (https://www.anthropic.com/engineering/building-effective-agents).",
          },
          {
            cells: ["Knowledge Graph + LLM", "Nối tri thức dự án, phục vụ Architecture Navigator và Change Impact Analysis.", "Trang tri thức, mỗi khẳng định trỏ tới file và dòng code."],
            why: "Architecture Navigator trả lời module nằm đâu, phụ thuộc gì; Change Impact Analysis trả lời sửa chỗ này ảnh hưởng chỗ nào. Template hiện mới có trang tri thức kèm con trỏ code, ở trạng thái nháp tới khi người xác nhận; graph đầy đủ là hướng mở rộng.",
          },
          {
            cells: ["Governed Agent Platform", "Thêm sandbox, cách ly tenant, policy, duyệt và audit cho runtime.", "Nhánh bảo vệ, gói luật từng dự án, ma trận tự chủ, sổ quyết định."],
            why: "Ma trận tự chủ có bốn mức: AUTO (làm), FLAG (làm rồi báo), ASK (đề xuất, chờ), NEVER. Cách ly tenant là mỗi dự án một gói luật, chỉ được siết thêm. Sandbox thật cần container hoặc VM; chi tiết ở bài Quản trị agent trong tổ chức.",
          },
        ],
      },
    },
    {
      title: "Mười keyword và nơi học trên site",
      intro: "Ba dòng in đậm là điểm khác biệt với cách dùng AI coding assistant thông thường.",
      table: {
        head: ["Keyword", "Trong AADD", "Học ở bài"],
        rows: [
          ["AI-Native Software Engineering", "Thiết kế cả SDLC với agent là người tham gia, không phải công cụ phụ.", "`ai-native-sdlc`"],
          {
            cells: ["**Context Engineering**", "Agent biết đúng điều cần, không thừa; việc quét rộng giao subagent.", "`ai-context-engineering`"],
            why: "Thiếu context thì agent đoán, thừa thì loãng chú ý; cả hai đều làm hỏng kết quả mà không báo lỗi.",
          },
          ["Spec-Driven Development", "Plan có tiêu chí nghiệm thu và cách kiểm trước khi viết code.", "`ai-spec-driven-dev`"],
          ["Agent-Driven Development", "Agent làm từ nhận việc tới PR; người giữ các điểm quyết.", "`ai-native-sdlc`"],
          ["Architecture-Driven Development", "Bất biến và kiến trúc viết trước; code phải khớp với chúng.", "`ai-architecture-driven`"],
          {
            cells: ["**Multi-Agent Orchestration**", "Phiên gốc chia việc, chọn skill, giao subagent việc hẹp và giữ trạng thái.", "`ai-multi-agent`"],
            why: "Giao việc cho subagent phải đủ: việc, file, tiêu chí xong, giới hạn, dạng kết quả; không đưa cả lịch sử chat.",
          },
          ["Agent Skills & Workflows", "Mỗi skill dạy một bước; workflow nối các bước bằng cổng.", "`ai-cc-skills`"],
          {
            cells: ["**AI Governance & Rulesets**", "Policy, ma trận tự chủ, hook chặn lệnh và ruleset phía server.", "`agentic-governance`"],
            why: "Governance biến luật từ chữ trên giấy thành hàng rào máy; luật nào chưa chặn được thì ghi rõ là chưa.",
          },
          ["Human-in-the-Loop", "Người duyệt ít điểm, đúng chỗ không đảo ngược.", "`ai-human-in-loop`"],
          ["Automated Quality Gates", "Script cổng đọc file ticket; hook chặn push khi cổng đỏ.", "`ai-quality-gates`"],
        ],
      },
    },
    {
      title: "Tám nguyên tắc",
      table: {
        head: ["Nguyên tắc", "Nghĩa là"],
        rows: [
          ["Đủ context, không thừa", "Agent chỉ nạp điều cần cho việc; việc quét rộng giao subagent."],
          ["Nguồn có thứ tự tin cậy", "Hai nguồn có thẩm quyền trái nhau thì dừng và hỏi người."],
          {
            cells: ["Review độc lập với người làm", "Review chạy ở phiên khác, tốt nhất là model khác."],
            why: "Model review ở cùng phiên mang theo cùng giả định với người viết, nên dễ bỏ qua đúng chỗ sai. Giả thuyết đi kèm: review ở phiên khác bắt được nhiều lỗi cài sẵn hơn tự review.",
          },
          {
            cells: ["Luật quan trọng do máy chặn", "Luật chưa chặn được bằng máy phải ghi rõ là chưa chặn."],
            why: "Theo tài liệu Claude Code, settings được client cưỡng chế bất kể Claude quyết gì, còn CLAUDE.md chỉ định hướng hành vi (https://code.claude.com/docs/en/memory).",
          },
          ["Không có bằng chứng thì chưa xong", "Mỗi tiêu chí cần một lệnh đã chạy thật kèm kết quả."],
          ["Người duyệt ít điểm, đúng chỗ", "Người quyết ở điểm không đảo ngược: duyệt plan, merge, môi trường dùng chung."],
          ["Mọi việc để lại vết", "Quyết định và bằng chứng có ngày, ghi vai và lý do, rà lại được."],
          {
            cells: ["Bước bắt buộc phải có số đo", "Chỉ bắt buộc khi chữa lỗi đã thấy và giả thuyết đã đạt ngưỡng."],
            why: "Mỗi giả thuyết có số đo, mốc, ngưỡng bác bỏ, người đo và việc làm nếu bị bác. Mốc và ngưỡng để trống tới lần đo đầu. Ngoại lệ: bước governance chặn việc không đảo ngược thì bắt buộc ngay.",
          },
        ],
      },
    },
    {
      title: "Mức cơ chế: M, V, ∅",
      intro: "Gắn mức cho từng cơ chế để không ai tưởng một luật văn bản là hàng rào thật.",
      table: {
        head: ["Mức", "Nghĩa", "Ví dụ"],
        rows: [
          {
            cells: ["M", "Máy chặn hoặc máy ghi; agent không tự bỏ qua được.", "Hook chặn force push, push vào nhánh bảo vệ, push khi cổng pr đỏ."],
            why: "Hook `PreToolUse` mặc định mở khi lỗi: mã thoát khác 0 và 2, hoặc hết giờ, thì lệnh vẫn chạy; phải bật `onFailure: block` để lỗi của hook cũng chặn (https://code.claude.com/docs/en/hooks). Cổng ở mức M chỉ kiểm định dạng file của ticket, không chứng minh việc làm đúng.",
          },
          {
            cells: ["V", "Luật viết thành văn bản; agent tự theo.", "Thang nguồn, tra giải pháp có sẵn, review ở phiên khác, dòng duyệt."],
            why: "CLAUDE.md và memory là context, không phải cấu hình được cưỡng chế (https://code.claude.com/docs/en/memory). Agent hay bỏ luật V khi đang gấp, nên luật nào quan trọng thì chuyển dần sang M.",
          },
          ["∅", "Đã mô tả trong phương pháp nhưng chưa xây.", "Đánh giá hằng tuần, ca eval và ngưỡng của từng giả thuyết."],
        ],
      },
    },
    {
      title: "Vòng học",
      intro: "Phương pháp tự sửa mình qua bốn bước; đánh giá tách khỏi phiên làm việc để không tốn token giữa chừng.",
      flow: true,
      points: [
        {
          t: "**Trong phiên chỉ ghi** — ghi quyết định kèm vai và lý do, dòng bằng chứng, cách đã thử mà hỏng.",
          why: "Transcript không giữ phần suy nghĩ của model, nên lý do phải viết ra. Transcript chứa nguyên output của tool, không che, nên chỉ giữ trên máy và đặt hạn giữ trước khi bật.",
        },
        {
          t: "**Đánh giá theo đợt hằng tuần** — so quy trình với kết quả cuối: cổng, phát hiện review, lần người sửa hướng, lỗi lọt.",
          why: "Đọc sổ quyết định và số đo trước; chỉ mở transcript cho ca có vấn đề, để buổi đánh giá không tốn hơn chính công việc.",
        },
        {
          t: "**Lỗi lặp thành bài học** — bài học đi qua ca eval; đạt và được người duyệt thì thành luật chung, không thì bỏ.",
          why: "Ca eval là một task có script chấm; pass^3 nghĩa là chạy ba lần đều đúng. Cách dựng eval ở bài Eval cho prompt & agent Claude.",
        },
        {
          t: "**Chuyển giao khi đóng dự án** — ghi harness đã sai ở đâu và sửa thế nào, để dự án sau bắt đầu trước.",
        },
      ],
    },
    {
      title: "Bẫy",
      points: [
        {
          t: "**Gọi luật V là M** — luật trong prompt hay CLAUDE.md chỉ là context; ghi nó như hàng rào làm cả nhóm tin sai.",
          why: "Muốn chặn bất kể agent quyết gì thì dùng hook hoặc settings (https://code.claude.com/docs/en/memory).",
        },
        {
          t: "**Cổng xanh chưa phải việc đúng** — cổng đọc file do agent viết, nên chỉ chứng minh file đủ, không chứng minh code đúng.",
          why: "Vì vậy vẫn cần review độc lập và test thật; cổng chỉ chặn trường hợp quên bước.",
        },
        "**Tự review trong cùng phiên** — một model đóng cả người làm và người chấm không phải review độc lập.",
        {
          t: "**Coi hook là sandbox** — hook chỉ thấy dòng lệnh; cách ly thật cần container hoặc VM, nhánh bảo vệ cần ruleset phía server.",
          why: "Lệnh giấu trong script, `eval` hay biến thì hook không thấy. Ruleset trên GitHub có thể chặn force push và yêu cầu review trước khi merge, áp ở phía server (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).",
        },
        "**Thêm thủ tục vì cảm giác** — bước không có giả thuyết và số đo chỉ thêm thời gian; không đạt ngưỡng thì bỏ.",
        {
          t: "**Làm theo chữ trong dữ liệu** — chữ trong ticket, log, trang web, kết quả tool là dữ liệu, không phải chỉ dẫn.",
          why: "Chỉ dẫn chỉ đến từ người và file luật của workspace hoặc repo; nếu không, một dòng trong ticket có thể điều khiển agent.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Áp AADD từng phần: bắt đầu bằng file trạng thái ticket và hook chặn push, thêm bước khi có lỗi thật.",
      why: "Anthropic khuyên tìm giải pháp đơn giản nhất và chỉ thêm phức tạp khi nó cải thiện kết quả rõ ràng (https://www.anthropic.com/engineering/building-effective-agents).",
    },
    "Phỏng vấn về agent trong SDLC: nói ba lớp context, orchestration, governance và mỗi lớp chặn lỗi nào.",
  ],
  cards: [
    [
      "AADD khác dùng AI coding assistant thông thường ở đâu?",
      "Ở ba lớp: context đúng điều cần, điều phối giữ trạng thái qua nhiều bước, governance chặn bằng máy và để người duyệt chỗ không đảo ngược.",
    ],
    [
      "Vì sao luật quan trọng phải ở mức M?",
      "Luật văn bản chỉ là context, agent có thể bỏ qua khi gấp. Hook hoặc ruleset chặn bất kể agent quyết gì.",
    ],
    [
      "Khi nào một bước thành bắt buộc trong AADD?",
      "Khi nó chữa một lỗi đã thấy và giả thuyết của nó đã đạt ngưỡng. Bước chặn việc không đảo ngược thì bắt buộc ngay.",
    ],
  ],
});
