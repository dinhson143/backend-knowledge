BK.topic({
  id: "agentic-governance",
  track: "ai",
  section: "ai-agentic",
  title: "Quản trị agent trong tổ chức",
  goal: "Lập sổ đăng ký, chấm rủi ro và chọn mức tự chủ trước khi cho agent chạy thật",
  needs: ["agentic-owasp-top10"],
  tldr: {
    t: "Mỗi agent cần **một người chịu trách nhiệm** ghi trong sổ đăng ký. **Mức tự chủ** chọn theo rủi ro, nới dần khi có bằng chứng. Thay đổi lớn phải qua rà soát lại.",
    why: "Theo khung quản trị agentic AI của IMDA (Singapore), tổ chức triển khai agent và người giám sát vẫn chịu trách nhiệm cho hành động của agent (https://www.imda.gov.sg/-/media/imda/files/about/emerging-tech-and-research/artificial-intelligence/mgf-for-agentic-ai.pdf). Điều này đúng cả khi hành động nảy sinh lúc chạy chứ không nằm trong logic cố định. Feng và cộng sự lập luận rằng mức tự chủ là quyết định thiết kế, tách khỏi năng lực của model (https://arxiv.org/abs/2506.12469). Vì vậy câu hỏi quản trị là \"cho agent tự làm tới đâu\", không phải \"model giỏi tới đâu\".",
  },
  story: {
    problem: "Mỗi team tự dựng agent; khi một agent gửi nhầm email cho khách, không ai biết nó của ai và đang có quyền gì.",
    idea: "Ghi mọi agent vào một sổ, chấm rủi ro, cho tự chủ vừa đủ, gán người chịu trách nhiệm rồi mở rộng từng bước.",
    tradeoff: "Ra mắt chậm hơn vì thêm thủ tục; checkpoint duyệt quá dày khiến người duyệt bấm đồng ý theo quán tính.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-governance.svg",
      caption: "Bảy bước đánh số khớp với mục \"Vòng đời quản trị một agent\": ghi sổ, chấm rủi ro, giới hạn, gán trách nhiệm, kiểm thử, rollout dần, rà thay đổi; nhánh đỏ là tạm dừng hoặc tắt agent.",
      source: "https://www.imda.gov.sg/-/media/imda/files/about/emerging-tech-and-research/artificial-intelligence/mgf-for-agentic-ai.pdf",
    },
  ],
  sections: [
    {
      title: "Vòng đời quản trị một agent",
      intro: "Bảy bước khớp với sơ đồ, theo thứ tự IMDA đề xuất. Bước 7 có thể đưa agent quay lại bước 2.",
      flow: true,
      points: [
        {
          t: "**Ghi vào sổ đăng ký** — mỗi agent có một dòng trong sổ chung, ghi owner, mục đích, tool, dữ liệu chạm tới và mức tự chủ.",
          why: "NIST AI 600-1 (mục GOVERN 1.6) yêu cầu có cơ chế kiểm kê hệ thống AI (https://doi.org/10.6028/NIST.AI.600-1). Mỗi dòng nên ghi thêm model nền, phiên bản, vai trò giám sát của người và dữ liệu nhạy cảm. IMDA gọi cảnh agent mọc khắp nơi mà không ai quản lý tập trung là agent sprawl. Cách cấp danh tính và token cho agent thuộc bài Danh tính agent: CIMD, ID-JAG, M2M.",
        },
        {
          t: "**Chấm rủi ro** — rủi ro là tích của mức tác động và khả năng xảy ra; IMDA liệt kê yếu tố cho từng vế.",
          why: "Tác động phụ thuộc lĩnh vực, dữ liệu nhạy cảm, quyền ghi và việc sửa sai có dễ không. Khả năng xảy ra phụ thuộc mức tự chủ, độ phức tạp của việc và mức tiếp xúc với hệ thống bên ngoài. IMDA nói rõ có việc hợp với workflow cố định (deterministic) hơn là agent. Các yếu tố nằm ở bảng \"Chấm rủi ro: các yếu tố\"; danh mục rủi ro kỹ thuật thuộc bài Bản đồ rủi ro agent: OWASP Agentic.",
        },
        {
          t: "**Giới hạn agent** — cấp ít tool và quyền nhất đủ cho việc, rồi chọn mức tự chủ vừa với rủi ro đã chấm.",
          why: "IMDA tách hai khái niệm. Action-space là tập hành động agent làm được, do tool và quyền trên tool quyết định. Autonomy là mức agent tự quyết cách làm, do chỉ dẫn và mức tham gia của người quyết định. Rủi ro cao thì thu hẹp cả hai: chỉ đọc, chạy trong sandbox, theo quy trình từng bước (SOP) thay vì tự lập kế hoạch.",
        },
        {
          t: "**Gán trách nhiệm và checkpoint** — ghi rõ ai quyết use case, ai xây, ai giám sát, và hành động nào bắt buộc có người duyệt.",
          why: "IMDA khuyên đặt checkpoint trước hành động rủi ro cao, hành động không đảo ngược được (xoá dữ liệu, gửi thư, thanh toán) và hành vi bất thường. Khi dùng agent của bên thứ ba, trách nhiệm phải được chia với vendor theo chuỗi giá trị. Cách dựng một lần dừng chờ người duyệt thuộc bài Escalation & người duyệt.",
        },
        {
          t: "**Kiểm thử trước khi ra mắt** — đo độ chính xác của cả việc, mức tuân thủ quy trình và cách dùng tool, trên nhiều bộ dữ liệu.",
          why: "IMDA nhấn mạnh agent cần thêm chiều kiểm thử mà ứng dụng LLM thường không cần. Agent có theo đúng SOP và chuyển cho người đúng lúc không? Agent có gọi đúng tool với đúng tham số không? Hãy thử cố tình làm hành động bị cấm để chắc rằng giới hạn chạy thật; cách tấn công thử có hệ thống thuộc bài Red-team agent trước khi ra mắt.",
        },
        {
          t: "**Rollout dần kèm giám sát** — mở cho nhóm người dùng đã được đào tạo, ít tool và hệ thống rủi ro thấp trước, rồi mới mở rộng.",
          why: "IMDA nêu ba trục giới hạn phạm vi rollout: người dùng, tool và giao thức, và hệ thống agent chạm tới. GovTech Singapore làm đúng vậy: đợt đầu chỉ cho nhân viên nội bộ dùng coding agent và chưa cho dùng MCP. Mỗi loại cảnh báo cần một mức can thiệp định sẵn. Cảnh báo nặng thì tạm dừng agent chờ người; sự cố nghiêm trọng thì tắt agent và chuyển sang phương án dự phòng.",
        },
        {
          t: "**Rà soát khi thay đổi** — đổi model, đổi tool hay nâng mức tự chủ đều phải rà lại; agent hết dùng thì tắt và gỡ khỏi sổ.",
          why: "IMDA đề xuất định nghĩa sẵn tác nhân kích hoạt rà soát: cập nhật model, sửa tool, hành vi bất thường, luật thay đổi. Sửa prompt nhỏ thì rà nhẹ; đổi model hay chỉnh mức tự chủ thì cần rà soát quản trị đầy đủ. NIST AI 600-1 (GV-1.7-001) yêu cầu có quy trình để tắt được hệ thống GenAI khi cần (https://doi.org/10.6028/NIST.AI.600-1). Khi gỡ hẳn, phải tính tới việc lưu giữ dữ liệu và các hệ thống đang phụ thuộc vào agent.",
        },
      ],
    },
    {
      title: "Năm mức tự chủ",
      intro: "Feng và cộng sự xếp mức tự chủ theo vai trò của người dùng. Tổ chức chọn một mức cho từng agent, không phải đi qua cả năm.",
      table: {
        head: ["Mức", "Người dùng làm gì", "Agent làm gì"],
        rows: [
          {
            cells: ["L1 Operator", "Người dùng lập kế hoạch và ra mọi quyết định.", "Agent gợi ý và chỉ làm khi được duyệt."],
            why: "Mức này giống copilot: agent chỉ giúp khi được gọi (https://arxiv.org/abs/2506.12469). IMDA gọi mức tương ứng là \"agent đề xuất, người vận hành\": người duyệt mọi hành động.",
          },
          {
            cells: ["L2 Collaborator", "Người dùng cùng lập kế hoạch và giành lại việc được bất cứ lúc nào.", "Agent tự làm các việc con được giao, song song với người."],
            why: "Khác L3 ở chỗ người dùng vẫn sửa trực tiếp hoặc tiếp quản được phần việc của agent. IMDA mô tả mức này là người và agent cùng làm, agent xin duyệt ở bước quan trọng như ghi database hay thanh toán.",
          },
          {
            cells: ["L3 Consultant", "Người dùng góp ý và tạm dừng được, nhưng không tự tay làm thay.", "Agent làm phần lớn việc và hỏi ý người ở những điểm hữu ích."],
            why: "Agent tự lập kế hoạch và làm; người dùng chỉ điều khiển qua tin nhắn. Chất lượng vì vậy phụ thuộc vào việc agent hỏi đúng lúc.",
          },
          {
            cells: ["L4 Approver", "Người dùng chỉ được gọi khi agent bị chặn hoặc cần ký duyệt.", "Agent chạy cả quy trình, dừng khi gặp lỗi hoặc trước việc hệ trọng."],
            why: "Agent cũng dừng khi thiếu credential. IMDA gọi đây là \"agent vận hành, người duyệt\", ví dụ chỉ xin duyệt khi xoá database hoặc thanh toán vượt một ngưỡng định sẵn.",
          },
          {
            cells: ["L5 Observer", "Người dùng xem log và chỉ can thiệp bằng công tắc tắt khẩn cấp.", "Agent tự lập kế hoạch và làm hết, không chờ ai duyệt."],
            why: "IMDA gọi là \"agent vận hành, người quan sát\": hành động có thể được kiểm tra sau. Mức này chỉ hợp khi hành động đảo ngược được và log đủ để truy lại.",
          },
        ],
      },
    },
    {
      title: "Chấm rủi ro: các yếu tố",
      intro: "IMDA chia yếu tố thành hai nhóm: nhóm làm hậu quả nặng hơn và nhóm làm sự cố dễ xảy ra hơn.",
      table: {
        head: ["Yếu tố", "Nhóm", "Câu hỏi cần trả lời"],
        rows: [
          {
            cells: ["Lĩnh vực và use case", "Tác động", "Lĩnh vực này chịu được sai sót tới mức nào?"],
            why: "Cần tính cả số quy trình nghiệp vụ dựa vào agent và độ quan trọng của chúng, vì agent hỏng thì các quy trình ấy hỏng theo.",
          },
          {
            cells: ["Dữ liệu nhạy cảm", "Tác động", "Agent có đọc dữ liệu cá nhân hay dữ liệu mật không?"],
            why: "Rủi ro tăng thêm nếu agent có bộ nhớ dài hạn và lưu dữ liệu nhạy cảm qua nhiều phiên (https://www.imda.gov.sg/-/media/imda/files/about/emerging-tech-and-research/artificial-intelligence/mgf-for-agentic-ai.pdf).",
          },
          {
            cells: ["Phạm vi và khả năng đảo ngược", "Tác động", "Agent chỉ đọc hay ghi được, và sửa sai có dễ không?"],
            why: "Dời lại một cuộc hẹn thì dễ, còn email đã gửi ra ngoài hay hợp đồng đã ký thì không rút lại được. Agent dùng máy tính có action-space gần bằng một người ngồi trước màn hình.",
          },
          ["Mức tự chủ", "Khả năng", "Agent theo SOP định sẵn hay tự chọn từng bước?"],
          ["Độ phức tạp của việc", "Khả năng", "Việc cần bao nhiêu bước và mỗi bước phân tích sâu tới đâu?"],
          {
            cells: ["Tiếp xúc bên ngoài", "Khả năng", "Agent có đọc web hay dùng agent do vendor vận hành không?"],
            why: "Càng tiếp xúc nhiều nguồn không tin cậy thì agent càng dễ bị prompt injection. Với agent của vendor, tổ chức thấy và kiểm soát được ít hơn. Rủi ro từ tool và MCP server bên ngoài thuộc bài Chuỗi cung ứng tool, MCP và skill.",
          },
        ],
      },
    },
    {
      title: "Ba khung để đối chiếu",
      intro: "Ba khung trả lời ba câu hỏi khác nhau, nên tổ chức thường dùng cả ba cùng lúc thay vì chọn một.",
      table: {
        head: ["Khung", "Là gì", "Dùng để"],
        rows: [
          {
            cells: ["IMDA MGF for Agentic AI", "Hướng dẫn tự nguyện của Singapore, viết riêng cho agent, gồm bốn chiều.", "Lấy danh sách việc cụ thể: chấm rủi ro, checkpoint, rollout."],
            why: "Bản đầu ra mắt ngày 22/01/2026 tại Davos (https://www.mddi.gov.sg/newsroom/singapore-launches-new-model-ai-governance-framework-for-agentic-ai--/). Bốn chiều là: giới hạn rủi ro từ đầu, làm con người chịu trách nhiệm thật sự, áp dụng kiểm soát kỹ thuật, giúp người dùng cuối dùng có trách nhiệm. Bản 1.5 (20/05/2026) xếp kiểm soát, log và giám sát vào thành phần lõi của agent. Bản này cũng thêm rủi ro của hệ multi-agent.",
          },
          {
            cells: ["NIST AI RMF và AI 600-1", "Khung quản lý rủi ro AI tự nguyện của Mỹ, kèm profile riêng cho GenAI.", "Xếp việc quản trị vào bốn chức năng chung cho mọi hệ AI."],
            why: "AI RMF 1.0 ra tháng 01/2023 (https://www.nist.gov/itl/ai-risk-management-framework). Bốn chức năng là Govern, Map, Measure, Manage; Govern bao trùm ba chức năng kia chứ không là một bước nối tiếp (https://airc.nist.gov/airmf-resources/airmf/5-sec-core/). NIST AI 600-1 (07/2024) là profile cho GenAI: liệt kê 12 rủi ro và gợi ý hành động theo bốn chức năng đó.",
          },
          {
            cells: ["EU AI Act", "Luật bắt buộc của EU, chia nghĩa vụ theo mức rủi ro của hệ AI.", "Biết agent có thuộc nhóm rủi ro cao và có nghĩa vụ từ ngày nào."],
            why: "Theo trang của Uỷ ban châu Âu, nghĩa vụ với model AI đa dụng (GPAI) áp dụng từ 02/08/2025 (https://digital-strategy.ec.europa.eu/en/policies/regulatory-framework-ai). Sau bản sửa đổi AI Omnibus, hệ rủi ro cao thuộc Annex III (như tuyển dụng, giáo dục) có nghĩa vụ từ 02/12/2027. Hệ thuộc Annex I (gắn trong sản phẩm) lùi tới 02/08/2028. Ngày áp dụng còn có thể đổi, nên đối chiếu văn bản trên EUR-Lex (https://eur-lex.europa.eu/eli/reg/2024/1689/oj).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi quản trị agent",
      points: [
        {
          t: "**Duyệt theo quán tính** — automation bias là xu hướng tin hệ thống tự động quá mức, nhất là khi nó từng chạy tốt.",
          why: "IMDA khuyên đo hiệu quả khâu duyệt bằng tỉ lệ người bác bỏ hoặc sửa hành động của agent và thời gian duyệt. Tỉ lệ bác bỏ thấp có thể là dấu hiệu duyệt cho có; thời gian duyệt ngắn có thể là dấu hiệu mệt mỏi. Yêu cầu duyệt nên ngắn và nêu rõ rủi ro thay vì đổ cả log cho người đọc.",
        },
        {
          t: "**Đặt checkpoint bằng prompt** — dặn agent \"hãy hỏi trước khi xoá\" trong prompt thì agent có thể quên hoặc bị lừa bỏ qua.",
          why: "IMDA khuyên ép việc duyệt bằng kiểm soát ở tầng hệ thống, vì guardrail ở tầng prompt có thể bị vượt qua. Cách đặt điểm kiểm tra bằng code quanh vòng lặp agent thuộc bài Guardrail, ngân sách và điểm dừng.",
        },
        {
          t: "**Coi chain-of-thought là lời giải thích** — phần suy luận agent in ra không chắc phản ánh đúng lý do agent hành động.",
          why: "IMDA lưu ý chain-of-thought không giống lối suy nghĩ của người và có thể không trung thực. Người giám sát cần được đào tạo để nhận ra lỗi điển hình, như agent dựa vào chính sách đã cũ. Bằng chứng để truy lại sự việc là log hành động; cách ghi log để điều tra thuộc bài Audit log và log bảo mật.",
        },
        {
          t: "**Chỉ quản agent tự xây** — agent nhúng sẵn trong SaaS và agent của vendor cũng chạm vào dữ liệu của tổ chức.",
          why: "IMDA tính việc dùng giải pháp của bên thứ ba là một yếu tố làm tăng rủi ro, vì tổ chức ít nhìn thấy bên trong. NIST AI 600-1 gợi ý ghi rõ trong chính sách hệ GenAI nhúng nào được miễn khỏi sổ kiểm kê. Nhờ vậy không agent nào lọt khỏi sổ mà không ai hay.",
        },
      ],
    },
  ],
  tips: [
    "Bắt đầu với mức tự chủ thấp, rồi nâng một bậc mỗi lần, có rà soát và số liệu duyệt làm bằng chứng.",
    {
      t: "Trước khi nâng mức tự chủ, xem tỉ lệ người bác bỏ hoặc sửa hành động của agent ở mức hiện tại.",
      why: "Tỉ lệ bác bỏ còn cao nghĩa là agent chưa sẵn sàng. Tỉ lệ gần bằng 0 kèm thời gian duyệt rất ngắn có thể chỉ cho thấy người duyệt đã thôi đọc kỹ.",
    },
  ],
  cards: [
    ["Action-space và autonomy khác nhau thế nào?", "Action-space là tập việc agent làm được, do tool và quyền quyết định. Autonomy là mức agent tự quyết cách làm, do chỉ dẫn và mức tham gia của người."],
    ["Agent ở mức L4 Approver gọi người khi nào?", "Khi agent bị chặn, như thiếu credential hoặc gặp lỗi, và trước hành động hệ trọng cần ký duyệt."],
    ["Thay đổi nào cần rà soát quản trị đầy đủ theo IMDA?", "Thay đổi lớn như đổi model hay chỉnh mức tự chủ; sửa prompt nhỏ chỉ cần rà nhẹ."],
  ],
});
