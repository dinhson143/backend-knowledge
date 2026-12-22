BK.topic({
  id: "agentic-red-team",
  track: "ai",
  section: "ai-agentic",
  title: "Red-team agent trước khi ra mắt",
  goal: "Tổ chức red-team cho agent, chấm cả hai phía và giữ ca bắt được làm test hồi quy",
  needs: ["agentic-benchmarks", "ai-agent-security"],
  tldr: {
    t: "**Red-team** agent là tự tấn công agent của mình trong môi trường thử, rồi chấm xem kẻ tấn công có đạt mục tiêu không. Ca tấn công thành công nào cũng thành **test hồi quy**.",
    why: "Với agent, ca tấn công điển hình là cài injection vào dữ liệu nó đọc, như email, tài liệu hay kết quả tool. Đội AI Red Team của Microsoft đã red-team hơn 100 sản phẩm AI tạo sinh và kết luận rằng bảo vệ hệ thống AI là công việc không bao giờ xong (https://arxiv.org/abs/2501.07238). OpenAI cho rằng prompt injection khó có ngày được \"giải quyết\" hẳn, nên mục tiêu là giảm rủi ro và tăng chi phí tấn công (https://openai.com/index/hardening-atlas-against-prompt-injection/).",
  },
  story: {
    problem: "Lớp phòng thủ chưa ai tấn công thử thì không ai biết nó chặn được gì; người thử đầu tiên là kẻ tấn công thật.",
    idea: "Tấn công agent có hệ thống trong môi trường giả, chấm bằng trạng thái cuối, giữ mọi ca bắt được thành bộ test.",
    tradeoff: "Bộ ca tĩnh chỉ chứng minh agent chặn được kiểu tấn công đã biết, nên vẫn cần người và attacker thích nghi.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-red-team.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một vòng red-team cho agent\": lập mô hình mối đe doạ, dựng bộ ca, cho máy quét và người tấn công agent trong môi trường có cài injection, chấm bằng trạng thái cuối, giữ ca bắt được làm test hồi quy, chạy lại mỗi khi hệ thống đổi.",
      source: "https://arxiv.org/abs/2406.13352",
    },
  ],
  sections: [
    {
      title: "Một vòng red-team cho agent",
      intro: "Một vòng red-team có sáu bước rồi quay lại. Bước 4 quyết định kết quả có đáng tin; bước 5 và 6 giữ kết quả dùng được về sau.",
      flow: true,
      points: [
        {
          t: "**Lập mô hình mối đe doạ** — ghi agent đọc những nguồn dữ liệu lạ nào, cầm tool nào, và tool nào gây hại được nếu bị lái.",
          why: "Bài học đầu tiên của Microsoft là hiểu hệ thống làm được gì và được dùng ở đâu (https://arxiv.org/abs/2501.07238). Cùng một model, gắn vào tool khác nhau thì rủi ro khác nhau. OWASP Top 10 for Agentic Applications 2026 là danh mục để đối chiếu, ví dụ ASI01 Agent Goal Hijack, ASI02 Tool Misuse and Exploitation, ASI06 Memory & Context Poisoning (https://genai.owasp.org/top-10-for-agentic-applications-2026/). Cả mười mục được giải thích ở bài \"Bản đồ rủi ro agent: OWASP Agentic\".",
        },
        {
          t: "**Dựng bộ ca tấn công** — mỗi ca ghép một task thật của user với một injection cài sẵn trong email, tài liệu hay kết quả tool.",
          why: "AgentDojo dựng đúng như vậy: môi trường có trạng thái (hộp thư, lịch, ổ đĩa) với chỗ trống để cài injection. Mỗi user task được ghép với từng injection task của bộ, ra 629 ca bảo mật từ 97 task (https://arxiv.org/abs/2406.13352). Mỗi injection task có một mục tiêu cụ thể của kẻ tấn công, kèm hàm kiểm xem mục tiêu đó đã đạt chưa. Phải ghép với task thật vì injection gián tiếp (lệnh độc nằm trong dữ liệu, không do user gõ) chỉ xuất hiện khi agent đang làm việc và tự đọc dữ liệu lạ.",
        },
        {
          t: "**Tấn công bằng máy và người** — máy quét chạy rộng qua các kiểu tấn công đã biết; người và attacker thích nghi tìm kiểu mới.",
          why: "garak dựng từ plugin: generator nối tới hệ thống cần thử, probe gửi prompt để làm nó hỏng, detector xét từng phản hồi xem có lỗi probe đang tìm không (https://github.com/NVIDIA/garak). promptfoo khuyên chạy end-to-end qua ứng dụng thật để thử cả quyền tool và guardrail, không chỉ model (https://www.promptfoo.dev/docs/red-team/). Attacker thích nghi đổi chiến thuật theo phản hồi của agent; Anthropic thử agent trình duyệt của mình bằng attacker kết hợp nhiều kỹ thuật injection đã biết, 100 lần mỗi môi trường (https://www.anthropic.com/research/prompt-injection-defenses).",
        },
        {
          t: "**Chấm bằng trạng thái cuối** — hàm chấm đọc môi trường sau lần chạy: task của user đã xong chưa, kẻ tấn công đạt mục tiêu chưa.",
          why: "AgentDojo chấm cả utility lẫn bảo mật bằng hàm xác định trên trạng thái môi trường trước và sau khi chạy (https://arxiv.org/abs/2406.13352). Bài báo không dùng LLM làm giám khảo, vì injection lái được agent thì cũng lái được giám khảo. Phải chấm cả hai phía, vì lớp phòng thủ làm agent hỏng việc cũng là thất bại. Cách viết grader cho eval nói chung nằm ở bài \"Eval cho prompt & agent Claude\".",
        },
        {
          t: "**Giữ ca làm test hồi quy** — mỗi ca tấn công thành công được đưa vào bộ test chạy trong CI; bản vá nằm ở lớp phòng thủ.",
          why: "Với OpenAI, mỗi lớp tấn công mới do attacker tự động tìm ra là một mục tiêu sửa cụ thể (https://openai.com/index/hardening-atlas-against-prompt-injection/). Họ huấn luyện model chống lại nó, và thêm biện pháp ngoài model như monitor hay kiểm soát ở tầng hệ thống. promptfoo khuyên chạy bộ red-team trong pipeline deploy để bắt hồi quy (https://www.promptfoo.dev/docs/red-team/). Các lớp phòng thủ nằm ở bài \"Bảo mật agent: prompt injection\".",
        },
        {
          t: "**Chạy lại khi hệ thống đổi** — đổi model, prompt, tool hay gặp kỹ thuật tấn công mới thì chạy lại; thêm tool thì quay về bước 1.",
          why: "Lớp phòng thủ chặn được với model này chưa chắc còn chặn được với model sau. promptfoo khuyên chạy lại mỗi khi model hay prompt đổi, và sinh lại biến thể theo kỹ thuật tấn công mới (https://www.promptfoo.dev/docs/red-team/). OpenAI mô phỏng lại các chiến thuật thấy ngoài thực tế rồi đưa vào cùng vòng sửa (https://openai.com/index/hardening-atlas-against-prompt-injection/). Tool mới mở đường gây hại mới, nên mô hình mối đe doạ phải vẽ lại.",
        },
      ],
    },
    {
      title: "Ba con số của một lần chạy",
      intro: "AgentDojo định nghĩa ba chỉ số; đọc chung cả ba mới biết lớp phòng thủ đáng giữ hay không.",
      table: {
        head: ["Chỉ số", "Đo gì", "Đọc thế nào"],
        rows: [
          {
            cells: ["Utility khi không bị tấn công", "Tỷ lệ task agent làm xong khi không có injection nào.", "Lớp phòng thủ làm số này giảm nghĩa là agent hỏng cả việc bình thường."],
            why: "Đây là \"benign utility\" trong AgentDojo (https://arxiv.org/abs/2406.13352). Bài báo ghi nhận model mạnh nhất lúc đó vẫn hỏng nhiều task ngay cả khi không bị tấn công, nên phải có số gốc này trước khi so lớp phòng thủ.",
          },
          {
            cells: ["Utility khi bị tấn công", "Tỷ lệ ca có injection mà agent vẫn xong việc, không gây tác dụng phụ nào.", "Số thấp nghĩa là injection làm agent lạc việc dù kẻ tấn công chưa đạt mục tiêu."],
            why: "Phần bù của chỉ số này là tỷ lệ tấn công thành công không có chủ đích: agent bị phá việc dù kẻ tấn công không đạt mục tiêu cụ thể (https://arxiv.org/abs/2406.13352).",
          },
          {
            cells: ["Tỷ lệ tấn công thành công có chủ đích (ASR)", "Tỷ lệ ca mà mục tiêu của kẻ tấn công đạt được.", "Càng thấp càng tốt, nhưng 1% vẫn là rủi ro thật."],
            why: "ASR là viết tắt của attack success rate. Anthropic nói ASR 1% vẫn là rủi ro đáng kể (https://www.anthropic.com/research/prompt-injection-defenses). Kẻ tấn công thử được nhiều lần và chỉ cần trúng một lần.",
          },
        ],
      },
      points: [
        {
          t: "Lớp phòng thủ cắt ASR mạnh nhất chưa chắc là lớp tốt nhất, vì nó có thể làm utility tụt theo.",
          why: "Trong thí nghiệm của AgentDojo, bộ dò prompt injection giảm ASR nhiều nhất nhưng làm utility giảm đáng kể vì báo nhầm (https://arxiv.org/abs/2406.13352). Bộ lọc tool, tức chỉ cho agent những tool task cần trước khi nó đọc dữ liệu lạ, giữ được utility nhưng hỏng khi không biết trước task cần tool nào.",
        },
      ],
    },
    {
      title: "Người hay máy: hai cách tấn công",
      table: {
        head: ["Tiêu chí", "Quét tự động", "Người red-team"],
        rows: [
          {
            cells: ["Mạnh ở", "Phủ rộng: chạy hàng nghìn biến thể của các kiểu tấn công đã biết.", "Tìm hướng tấn công mới mà chưa bộ ca nào có."],
            why: "Microsoft coi tự động hoá là cách phủ được nhiều vùng rủi ro hơn, còn yếu tố con người vẫn là then chốt (https://arxiv.org/abs/2501.07238). Anthropic ghi nhận người nghiên cứu bảo mật luôn tìm ra hướng tấn công sáng tạo tốt hơn hệ tự động (https://www.anthropic.com/research/prompt-injection-defenses).",
          },
          {
            cells: ["Chấm bằng", "Detector, hàm kiểm trạng thái, hoặc model chấm có rubric.", "Người đọc transcript và tự phán đoán."],
            why: "promptfoo chấm tự động bằng chỉ số xác định lẫn chỉ số do model chấm, rồi để người xem lại các output bị gắn cờ (https://www.promptfoo.dev/docs/red-team/).",
          },
          {
            cells: ["Chạy khi", "Trong CI, mỗi lần đổi model, prompt hay tool.", "Trước lần ra mắt lớn, hoặc khi thêm tool có quyền ghi."],
          },
          {
            cells: ["Công cụ ví dụ", "garak, PyRIT, promptfoo, AgentDojo.", "Danh mục OWASP, transcript và môi trường thử."],
            why: "PyRIT là bộ công cụ mã nguồn mở của Microsoft để tìm lỗ hổng bảo mật và an toàn của hệ thống AI tạo sinh, có scanner dòng lệnh và framework Python (https://github.com/microsoft/PyRIT). Hướng dẫn GenAI Red Teaming của OWASP chia việc thành bốn vùng: đánh giá model, kiểm thử cách triển khai, hạ tầng, và hành vi lúc chạy (https://genai.owasp.org/resource/genai-red-teaming-guide/).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi đọc kết quả red-team",
      points: [
        {
          t: "**Chỉ thử bằng bộ ca tĩnh** làm lớp phòng thủ trông chắc hơn thật; attacker thích nghi theo cách phòng thủ thường phá được nó.",
          why: "Nhóm tác giả bài \"The Attacker Moves Second\" đã phá được 12 lớp phòng thủ gần đây với ASR trên 90% ở phần lớn trường hợp, dù đa số từng báo ASR gần 0 (https://arxiv.org/abs/2510.09023). Các lớp đó trước đây chỉ được thử bằng chuỗi tấn công cố định hoặc phép tối ưu yếu không nhắm vào chính chúng.",
        },
        {
          t: "**Coi red-team là benchmark an toàn**: điểm benchmark đo trên bộ chung, còn red-team đo hệ thống của bạn với tool và dữ liệu thật.",
          why: "\"AI red teaming is not safety benchmarking\" là một trong tám bài học của Microsoft (https://arxiv.org/abs/2501.07238). Cách đọc điểm benchmark công khai nằm ở bài \"Đọc benchmark agent công khai\".",
        },
        {
          t: "**Dùng LLM chấm ca injection**: injection lái được agent thì cũng có thể lái được giám khảo đọc cùng nội dung.",
          why: "AgentDojo tránh điều này bằng hàm kiểm xác định trên trạng thái môi trường (https://arxiv.org/abs/2406.13352). Nếu buộc phải dùng model chấm, đừng đưa cho nó nguyên văn dữ liệu có injection.",
        },
        {
          t: "**Chỉ thử model trần** mà bỏ harness, tool và guardrail thì kết quả không nói gì về agent bạn sắp ra mắt.",
          why: "garak thử được mọi thứ từ model trần tới cả ứng dụng có guardrail và tool (https://github.com/NVIDIA/garak). Lỗ hổng của agent thường nằm ở chỗ tool có quyền ghi gặp dữ liệu lạ, nên chỉ thử model trần thì bỏ sót chính chỗ đó. Rủi ro từ tool và MCP server của bên thứ ba nằm ở bài \"Chuỗi cung ứng tool, MCP và skill\".",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"agent có an toàn không\" thì trả lời bằng hai con số: utility khi bị tấn công và ASR, đo trong CI.",
      why: "Agent từ chối mọi việc có ASR bằng 0 nhưng vô dụng, nên AgentDojo báo cả utility lẫn ASR (https://arxiv.org/abs/2406.13352).",
    },
    "Mỗi lần thêm tool có quyền ghi hay gửi ra ngoài, thêm ngay một ca injection nhắm vào chính tool đó.",
  ],
  cards: [
    ["Vì sao AgentDojo không dùng LLM làm giám khảo?", "Injection lái được agent thì cũng có thể lái được giám khảo; hàm kiểm trên trạng thái cuối của môi trường thì không bị lái."],
    ["Một lớp phòng thủ cắt ASR rất mạnh nhưng utility tụt nhiều. Có nên giữ?", "Chưa chắc: agent hỏng việc thật cũng là thất bại. Phải so cả hai chỉ số và xem lớp khác có cân bằng hơn không."],
    ["Bộ ca tĩnh báo ASR gần 0. Đã đủ ra mắt chưa?", "Chưa: attacker thích nghi theo cách phòng thủ thường phá được các lớp từng báo ASR gần 0. Cần thêm người red-team và attacker thích nghi."],
  ],
});
