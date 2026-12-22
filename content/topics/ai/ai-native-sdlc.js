BK.topic({
  id: "ai-native-sdlc",
  track: "ai",
  section: "ai-sdlc",
  title: "AI-native SDLC & agent-driven dev",
  goal: "Thiết kế quy trình để agent làm việc qua cả SDLC mà người vẫn giữ quyền chốt",
  needs: ["ai-cc-workflows", "ai-agent-patterns"],
  tldr: {
    t: "**AI-native** không phải gắn thêm trợ lý viết code nhanh hơn, mà dựng lại quy trình để agent tham gia từ yêu cầu tới vận hành.",
    why: "Agent làm phần lớn việc giữa các bước; người chốt phạm vi, duyệt và merge; cổng tự động chặn ở giữa. Báo cáo DORA 2025 kết luận AI chủ yếu là bộ khuếch đại: nó phóng to cả điểm mạnh lẫn điểm yếu sẵn có của tổ chức. Lợi ích lớn nhất đến từ hệ thống xung quanh chứ không từ bản thân công cụ (https://dora.dev/research/2025/dora-report/). Thêm agent vào một quy trình yếu thì chỉ làm cái yếu lộ ra nhanh hơn.",
  },
  story: {
    problem: "Cả nhóm bật trợ lý AI, code ra nhiều hơn, nhưng PR to khó review, lỗi production tăng, không ai chứng minh được thay đổi nào đúng.",
    idea: "Coi agent là thành viên trong quy trình: đầu vào rõ, cổng kiểm tự động, người duyệt ở điểm chốt, bài học được ghi lại.",
    tradeoff: "Phải đầu tư trước vào spec, test, CI và luật; với việc nhỏ hoặc prototype vứt đi thì bộ máy này nặng hơn lợi ích.",
  },
  diagrams: [
    {
      src: "content/svg/ai-native-sdlc.svg",
      caption: "Bảy bước đánh số như mục Một thay đổi đi qua SDLC có agent: người chốt spec, agent lập plan và viết code, cổng kiểm, review độc lập, người merge và release, rồi bài học từ vận hành quay về kho context.",
      source: "https://docs.github.com/en/copilot/concepts/agents/coding-agent/risks-and-mitigations",
    },
  ],
  sections: [
    {
      title: "Các mức AI tham gia vào việc viết phần mềm",
      intro: "Mỗi mức trao cho AI nhiều quyền tự làm hơn, nên cũng cần nhiều cơ chế kiểm hơn. AI-native bắt đầu từ mức 3 trở lên.",
      table: {
        head: ["Mức", "AI làm gì", "Người làm gì"],
        rows: [
          {
            cells: ["1. Gợi ý khi gõ", "Đề xuất dòng hoặc hàm tiếp theo.", "Đọc và chấp nhận từng gợi ý."],
            why: "GitHub xếp code completion và Chat vào nhóm hỗ trợ: AI đề xuất, người quyết định áp dụng gì (https://docs.github.com/en/copilot/get-started/features). Người vẫn cầm từng dòng, nên quy trình cũ gần như không đổi.",
          },
          {
            cells: ["2. Chat", "Giải thích code, trả lời, sinh đoạn code theo câu hỏi.", "Chọn đoạn nào chép vào, tự ghép và tự test."],
            why: "Vẫn là hỗ trợ: AI không tự sửa file hay chạy lệnh (https://docs.github.com/en/copilot/get-started/features). Chỗ hay hỏng là chép code mà không hiểu, vì AI không thấy phần còn lại của hệ thống.",
          },
          {
            cells: ["3. Agent trong IDE hoặc terminal", "Sửa nhiều file, chạy lệnh và test, lặp tới khi xong.", "Giao việc, duyệt plan và diff, chặn lệnh nguy hiểm."],
            why: "Đây là mức agent: tự đi qua nhiều bước, sửa file, chạy tool, còn người review và duyệt kết quả (https://docs.github.com/en/copilot/get-started/features). Cách làm việc hiệu quả ở mức này nằm ở bài Làm việc hiệu quả với Claude Code.",
          },
          {
            cells: ["4. Agent chạy nền, mở PR", "Nhận issue, làm trong môi trường riêng, mở PR kèm log phiên.", "Review PR, cho chạy CI, quyết định merge."],
            why: "Copilot cloud agent nghiên cứu repo, lập plan và sửa code trong môi trường cloud, chạy test và linter, rồi mở PR. Log phiên cho thấy nó đã làm gì nhưng không thay được việc người review và test (https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent). Ở mức này quy trình phải đổi, vì người không còn nhìn từng bước.",
          },
        ],
      },
    },
    {
      title: "Một thay đổi đi qua SDLC có agent",
      intro: "Bảy bước khớp sơ đồ. Agent làm việc ở giữa; mỗi điểm chuyển giai đoạn có một thứ chặn lại: người, cổng tự động, hoặc cả hai.",
      flow: true,
      points: [
        {
          t: "**Yêu cầu thành spec** — người viết việc cần làm và thế nào là xong; agent hỏi lại chỗ mơ hồ.",
          why: "Agent có thể nháp spec cho người sửa. Hướng dẫn Claude Code khuyên nói rõ triệu chứng, file liên quan và \"đã sửa\" trông thế nào ngay từ đầu. Sau đó bắt đầu phiên mới từ file spec để agent có context sạch và định nghĩa xong bằng chữ (https://code.claude.com/docs/en/best-practices). Phạm vi là quyết định sản phẩm, nên người chốt; cách viết spec chi tiết ở bài Spec-driven development với agent.",
        },
        {
          t: "**Plan** — agent đọc codebase, đề xuất cách làm và file sẽ đụng; người duyệt trước khi cho sửa.",
          why: "Sửa plan rẻ hơn nhiều so với sửa một diff đã viết xong. Plan cũng là chỗ người kiểm agent có hiểu đúng kiến trúc không, khi nó mới chỉ đọc chứ chưa đổi gì. Ranh giới kiến trúc mà agent phải theo ở bài Kiến trúc dẫn đường cho agent.",
        },
        {
          t: "**Code** — agent sửa trên branch riêng, trong môi trường bị giới hạn, tự chạy test trong lúc làm.",
          why: "Copilot cloud agent chỉ đẩy được lên một branch, thường là branch mới tiền tố `copilot/`, branch protection và check bắt buộc vẫn áp dụng, và truy cập internet bị giới hạn bằng firewall (https://docs.github.com/en/copilot/concepts/agents/coding-agent/risks-and-mitigations). Giới hạn chỗ ghi nghĩa là agent làm sai thì chỉ hỏng một branch, không hỏng nhánh chính.",
        },
        {
          t: "**Cổng kiểm tự động** — test, typecheck, lint chạy bằng hook hoặc CI; trượt thì agent phải sửa tiếp, không được tự tuyên bố xong.",
          why: "Anthropic cho rằng code hợp với agent vì kết quả kiểm được bằng test tự động, và agent dùng kết quả test làm phản hồi để sửa (https://www.anthropic.com/engineering/building-effective-agents). Lời nhắc trong `CLAUDE.md` là thứ model có thể bỏ qua; `Stop` hook thì harness luôn chạy và đẩy agent quay lại làm khi lệnh kiểm thất bại (https://code.claude.com/docs/en/best-practices). Thiết kế các cổng ở bài Quality gate & ruleset cho code AI.",
        },
        {
          t: "**Review** — một reviewer chưa thấy quá trình viết đối chiếu diff với spec, rồi người duyệt PR.",
          why: "Hướng dẫn Claude Code gợi ý review bằng subagent mới chưa thấy hội thoại, chỉ được đọc không được sửa, và yêu cầu nó so diff với spec thay vì soi style (https://code.claude.com/docs/en/best-practices). Anthropic vẫn nhấn mạnh người review cần thiết để chắc giải pháp hợp với yêu cầu rộng hơn của hệ thống, vì test đạt chưa đủ (https://www.anthropic.com/engineering/building-effective-agents).",
        },
        {
          t: "**Merge và release** — người bấm merge; CI trên code của agent chạy khi người cho phép; release theo lô nhỏ để dễ lùi.",
          why: "Copilot cloud agent không tự duyệt hay merge PR, và người giao việc không được tự duyệt PR đó. Workflow Actions không chạy trên code của agent cho tới khi người có quyền ghi bấm duyệt (https://docs.github.com/en/copilot/concepts/agents/coding-agent/risks-and-mitigations). DORA 2024 thấy khi dùng AI nhiều hơn, độ ổn định giao hàng giảm, và nhắc lại nền tảng là lô nhỏ và test chắc (https://cloud.google.com/blog/products/devops-sre/announcing-the-2024-dora-report).",
        },
        {
          t: "**Vận hành và học** — theo dõi production; lỗi agent hay lặp lại được biến thành rule, hook hoặc test, ghi về kho context.",
          why: "Hướng dẫn Claude Code khuyên đưa vào `CLAUDE.md` những điều đã phải sửa agent hai lần, và chuyển luật không được có ngoại lệ sang hook hoặc deny rule (https://code.claude.com/docs/en/best-practices). Bước này đóng vòng: lần sau agent bắt đầu với context tốt hơn, thay vì cả nhóm sửa cùng một lỗi mãi.",
        },
      ],
    },
    {
      title: "Người vẫn giữ những gì",
      intro: "Agent làm được nhiều bước, nhưng các quyết định dưới đây không giao được, vì người chịu hậu quả.",
      points: [
        {
          t: "**Phạm vi** — làm việc gì, không làm việc gì, và tiêu chí xong.",
          why: "Agent tối ưu theo mục tiêu được giao; mục tiêu sai thì làm đúng tới đâu cũng vô ích. Đây là chỗ người hiểu người dùng và kinh doanh đóng góp nhiều nhất.",
        },
        {
          t: "**Duyệt và merge** — quyết định cuối để thay đổi vào nhánh chính và tới người dùng.",
          why: "GitHub thiết kế cloud agent sao cho người phải review và merge PR nháp của nó. PR không gắn với một người cụ thể cần thêm một lượt duyệt khi repo đã yêu cầu duyệt (https://docs.github.com/en/copilot/concepts/agents/coding-agent/risks-and-mitigations). Khi nào nên dừng để hỏi người ở bài Escalation & người duyệt.",
        },
        {
          t: "**Luật của hệ thống** — quyền, cổng, ngân sách và tool agent được dùng.",
          why: "Người đặt luật, agent làm trong luật. Ai được giao việc cho agent, agent được ghi ở đâu, dùng secret nào là quyết định quản trị; chi tiết ở bài Quản trị agent trong tổ chức.",
        },
        {
          t: "**Trách nhiệm khi có sự cố** — người ký vào thay đổi vẫn chịu trách nhiệm như code tự viết.",
          why: "Commit của Copilot cloud agent ghi người giao việc là đồng tác giả và trỏ tới log phiên (https://docs.github.com/en/copilot/concepts/agents/coding-agent/risks-and-mitigations), nên luôn truy được ai đã yêu cầu và agent đã làm gì. GitHub cũng ghi rõ agent có thể sinh code sai hoặc có lỗ hổng bảo mật (https://docs.github.com/en/copilot/concepts/agents/coding-agent/about-coding-agent).",
        },
      ],
    },
    {
      title: "Chỉ thêm trợ lý thì hỏng ở đâu",
      intro: "Các lỗi hay gặp khi nhóm bật AI mà không đổi quy trình. Mỗi lỗi ứng với một bước trong sơ đồ bị thiếu.",
      points: [
        {
          t: "**Mất context** — agent không thấy quyết định nằm trong đầu người, nên đoán, và đoán sai một cách tự tin.",
          why: "Hướng dẫn Claude Code chỉ ra phần lớn phiên làm việc hỏng vì dự án có kiến thức, luật hoặc ràng buộc mà agent không thấy được từ code. Ví dụ là quy trình deploy chỉ một người biết (https://code.claude.com/docs/en/best-practices). Thiếu bước 1 và kho context; cách nạp đúng thông tin ở bài Context engineering cho đội phần mềm.",
        },
        {
          t: "**Tin nguồn sai** — agent dựa vào code cũ, tài liệu lỗi thời hoặc trí nhớ của model thay vì nguồn chính thức.",
          why: "Model trả lời trôi chảy cả khi sai, nên người đọc dễ tin. Thoughtworks xếp việc chủ quan với code do AI sinh ở mức Hold, và khuyên mỗi người xây mô hình rõ về khi nào nên và không nên tin AI (https://www.thoughtworks.com/radar/techniques/complacency-with-ai-generated-code).",
        },
        {
          t: "**Không có bằng chứng** — agent báo \"đã xong\" nhưng không có test, log hay kết quả chạy để chứng minh.",
          why: "Lời tự báo cáo không phải bằng chứng. Thiếu bước 4, nên mọi thứ dồn lên người review. Cách chặn agent lách test ở bài Vòng kiểm chứng và reward hacking.",
        },
        {
          t: "**Không có cổng, PR quá to** — code ra nhanh hơn khả năng review, người duyệt mỏi và bấm merge cho qua.",
          why: "Thoughtworks lưu ý agent sinh change set lớn hơn và khó review hơn, tăng tốc một khâu thì dồn áp lực lên review; mỏi review khiến người merge thay đổi lớn nhanh hơn mức nên (https://www.thoughtworks.com/radar/techniques/complacency-with-ai-generated-code). DORA 2025 thấy AI giúp tăng throughput nhưng vẫn gắn với giảm độ ổn định, do lượng thay đổi lớn mà thiếu kiểm soát (https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report).",
        },
        {
          t: "**Đo bằng cảm giác** — nhóm thấy nhanh hơn nhưng không đo, nên không biết AI giúp hay hại.",
          why: "Một thử nghiệm ngẫu nhiên có đối chứng với 16 lập trình viên giàu kinh nghiệm, trên repo quen thuộc của họ. Khi được dùng AI, thời gian làm tăng 19%, trong khi chính họ ước lượng đã nhanh hơn khoảng 20% (https://arxiv.org/abs/2507.09089). Kết quả gắn với bối cảnh đầu 2025 và không áp cho mọi nhóm, nhưng cho thấy cảm nhận không thay được số đo.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bắt đầu từ việc có cổng kiểm tốt nhất: repo có test và CI chắc là chỗ giao cho agent an toàn nhất.",
      why: "DORA 2025 thấy nhóm có kiến trúc ghép lỏng và vòng phản hồi nhanh hưởng lợi nhiều nhất, còn hệ thống ghép chặt và quy trình chậm gần như không được gì (https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report).",
    },
    "Prototype vứt đi thì cứ để agent chạy tự do; code lên production thì đi đủ các cổng.",
  ],
  cards: [
    [
      "AI-native SDLC khác việc dùng trợ lý viết code ở điểm nào?",
      "Trợ lý chỉ giúp viết code nhanh hơn. AI-native dựng lại cả quy trình: spec rõ, agent làm nhiều bước, cổng kiểm tự động, người duyệt, ghi lại bài học.",
    ],
    [
      "Vì sao thêm AI có thể làm hệ thống kém ổn định hơn?",
      "AI sinh thay đổi lớn hơn; thiếu lô nhỏ, test và review tốt thì lỗi lọt nhiều hơn. DORA gọi AI là bộ khuếch đại điểm mạnh lẫn điểm yếu.",
    ],
    [
      "Kể bốn việc người vẫn giữ khi agent tham gia SDLC.",
      "Chốt phạm vi và tiêu chí xong; duyệt và merge; đặt luật, quyền và ngân sách cho agent; chịu trách nhiệm khi sự cố xảy ra.",
    ],
  ],
});
