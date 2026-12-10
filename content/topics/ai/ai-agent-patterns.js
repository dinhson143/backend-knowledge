BK.topic({
  id: "ai-agent-patterns",
  track: "ai",
  section: "ai-agents",
  title: "Workflow hay agent: các pattern",
  goal: "Chọn kiến trúc đơn giản nhất đủ dùng, từ một lần gọi model tới agent tự chủ",
  needs: ["ai-tool-use"],
  tldr: {
    t: "**Workflow** để code định sẵn đường đi; **agent** để model tự chọn bước tiếp theo. Bắt đầu từ một lần gọi model; chỉ thêm bậc khi đo thấy chưa đủ.",
    why: "Anthropic gọi chung cả hai là hệ agentic và phân biệt theo việc ai quyết định đường đi: code định sẵn hay model tự điều khiển (https://www.anthropic.com/engineering/building-effective-agents). Hệ agentic đổi latency và chi phí lấy kết quả tốt hơn, nên mỗi bậc thêm vào phải chứng minh được phần lợi đó. Workflow cho tính dễ đoán và nhất quán với việc rõ ràng; agent hợp khi cần linh hoạt và model tự quyết ở quy mô lớn.",
  },
  story: {
    problem: "Nhóm dựng ngay một agent nhiều tool cho việc tóm tắt ticket; kết quả lúc đúng lúc sai, tốn token và không ai debug nổi.",
    idea: "Leo từng bậc: một lần gọi có ví dụ tốt, đo bằng eval, chỉ chuyển sang workflow hay agent khi số liệu bắt buộc.",
    tradeoff: "Workflow cứng, gặp trường hợp ngoài kịch bản thì hỏng; agent linh hoạt nhưng chậm hơn, tốn hơn và lỗi có thể cộng dồn.",
  },
  diagrams: [
    {
      src: "content/svg/ai-agent-patterns.svg",
      caption: "Năm bước đánh số khớp với mục \"Leo bậc: đơn giản nhất đủ dùng\": thử một lần gọi model, đo bằng eval, viết workflow khi đường đi đoán trước được, dùng agent khi không đoán được, và luôn kèm rào chắn.",
      source: "https://www.anthropic.com/engineering/building-effective-agents",
    },
  ],
  sections: [
    {
      title: "Leo bậc: đơn giản nhất đủ dùng",
      intro: "Năm bước khớp với số trên hình. Mỗi bước chỉ bắt đầu khi bước trước đã được đo và không đạt.",
      flow: true,
      points: [
        {
          t: "**Thử một lần gọi model** — một prompt tốt, kèm retrieval, tool và vài ví dụ, là bậc đầu tiên.",
          why: "Bài viết của Anthropic nói với nhiều ứng dụng, tối ưu một lần gọi LLM bằng retrieval và ví dụ trong prompt thường là đủ (https://www.anthropic.com/engineering/building-effective-agents). Khối nền của mọi pattern là \"augmented LLM\": model được nối thêm retrieval, tool và memory. Cách viết prompt nằm ở bài \"Prompt cho Claude\"; cách mô tả tool ở bài \"Tool use & thiết kế tool\".",
        },
        {
          t: "**Đo bằng eval** — chấm kết quả theo tiêu chí viết sẵn; đạt thì dừng ở bậc này.",
          why: "Bài viết coi việc đo hiệu năng rồi lặp lại cách làm là chìa khoá thành công của mọi tính năng LLM (https://www.anthropic.com/engineering/building-effective-agents). Không có số đo thì không biết bậc mới có tốt hơn thật hay chỉ tốn thêm token. Cách dựng bộ test và grader nằm ở bài \"Eval cho prompt & agent Claude\".",
        },
        {
          t: "**Viết workflow** — chưa đạt mà cách tách việc đoán trước được thì để code nối các lần gọi theo một hình cố định.",
          why: "Workflow là hệ mà LLM và tool được điều phối qua đường đi định sẵn trong code (https://www.anthropic.com/engineering/building-effective-agents). Vì hình dạng các bước nằm trong code, bạn test, log và giới hạn từng bước như code thường. Năm hình hay gặp là prompt chaining, routing, parallelization, orchestrator–workers và evaluator–optimizer; chúng ghép được với nhau.",
        },
        {
          t: "**Chuyển sang agent** — số bước phụ thuộc kết quả giữa chừng thì để model tự chọn bước và tool.",
          why: "Agent hợp với bài toán mở, nơi không đoán trước hay viết cứng được số bước (https://www.anthropic.com/engineering/building-effective-agents). Ở mỗi bước, agent lấy \"ground truth\" từ môi trường như kết quả tool hay kết quả chạy code để quyết bước sau. Khác workflow, đường đi của agent không viết cứng vào code được, kể cả hình dạng. Cơ chế của vòng lặp đó nằm ở bài \"LLM Agent: tool use và vòng lặp\".",
        },
        {
          t: "**Đặt rào chắn** — agent luôn có giới hạn số lượt, sandbox và chỗ dừng cho người duyệt.",
          why: "Bài viết nêu agent có thể dừng chờ phản hồi của người ở checkpoint hoặc khi bị chặn, và dùng điều kiện dừng như số vòng tối đa để giữ quyền kiểm soát (https://www.anthropic.com/engineering/building-effective-agents). Bài viết cũng khuyên test kỹ agent trong sandbox trước khi cho chạy thật. Thiết kế điểm duyệt nằm ở bài \"Escalation & người duyệt\".",
        },
      ],
    },
    {
      title: "Năm hình workflow",
      intro: "Mỗi hình là một cách nối các lần gọi model. Chọn theo cách việc tách ra được, không theo độ \"xịn\".",
      table: {
        head: ["Pattern", "Hình dạng", "Chọn khi"],
        rows: [
          {
            cells: ["Prompt chaining", "Các bước nối tiếp; đầu ra bước trước là đầu vào bước sau.", "Việc tách gọn thành các bước cố định."],
            why: "Giữa hai bước có thể đặt \"gate\": phép kiểm bằng code chặn kết quả hỏng trước khi đi tiếp (https://www.anthropic.com/engineering/building-effective-agents). Mỗi lần gọi làm một việc dễ hơn, nên pattern này đổi latency lấy độ chính xác. Ví dụ trong bài: lập dàn ý, kiểm dàn ý theo tiêu chí, rồi mới viết bài.",
          },
          {
            cells: ["Routing", "Phân loại đầu vào rồi gửi sang prompt hoặc model chuyên cho loại đó.", "Đầu vào chia thành các loại rõ, phân loại được chính xác."],
            why: "Tách loại ra giúp mỗi prompt chỉ tối ưu cho một loại; dồn chung thì tối ưu loại này có thể làm hỏng loại khác (https://www.anthropic.com/engineering/building-effective-agents). Bộ phân loại có thể là LLM hoặc mô hình phân loại truyền thống. Ví dụ: câu hỏi chung, hoàn tiền, hỗ trợ kỹ thuật đi ba nhánh; câu dễ sang model nhỏ, câu khó sang model mạnh hơn.",
          },
          {
            cells: ["Parallelization", "Chạy nhiều lần gọi cùng lúc rồi gộp bằng code.", "Cần nhanh hơn, hoặc cần nhiều góc nhìn để tin kết quả hơn."],
            why: "Có hai biến thể: sectioning chia việc thành phần độc lập, voting chạy cùng một việc nhiều lần để bỏ phiếu (https://www.anthropic.com/engineering/building-effective-agents). Mỗi khía cạnh có lần gọi riêng thường cho kết quả tốt hơn một lần gọi ôm hết. Ví dụ: một lần gọi trả lời, một lần gọi khác lọc nội dung không phù hợp; vài prompt cùng soát lỗ hổng trong code.",
          },
          {
            cells: ["Orchestrator–workers", "Một LLM chia việc con, giao cho worker, rồi tổng hợp kết quả.", "Không biết trước cần những việc con nào."],
            why: "Khác parallelization ở chỗ việc con không định sẵn mà do orchestrator quyết theo từng đầu vào (https://www.anthropic.com/engineering/building-effective-agents). Ví dụ: sửa code chạm nhiều file mà số file và nội dung sửa tuỳ từng yêu cầu. Hệ nghiên cứu nhiều agent của Anthropic dùng chính pattern orchestrator–worker (https://www.anthropic.com/engineering/multi-agent-research-system); thiết kế đó bàn ở bài \"Multi-agent: coordinator & subagent\".",
          },
          {
            cells: ["Evaluator–optimizer", "Một LLM sinh câu trả lời, một LLM chấm và góp ý, lặp lại.", "Có tiêu chí chấm rõ và góp ý thật sự làm kết quả tốt lên."],
            why: "Hai dấu hiệu hợp: người góp ý thì câu trả lời tốt lên thấy rõ, và LLM tự đưa ra được góp ý kiểu đó (https://www.anthropic.com/engineering/building-effective-agents). Ví dụ: dịch văn chương được bình rồi sửa nhiều vòng. Vòng lặp cần số vòng tối đa, nếu không có thể chấm mãi mà không đạt.",
          },
        ],
      },
    },
    {
      title: "Workflow hay agent",
      intro: "Hai lựa chọn khác nhau ở chỗ ai giữ đường đi. Câu hỏi quyết định là: có viết trước được các bước không?",
      table: {
        head: ["Tiêu chí", "Workflow", "Agent"],
        rows: [
          ["Ai định đường đi", "Code của bạn định sẵn hình dạng các bước.", "Model tự chọn bước và tool theo kết quả."],
          ["Hợp với việc", "Việc rõ ràng, lặp lại, cần kết quả nhất quán.", "Việc mở, số bước không đoán trước được."],
          {
            cells: ["Chi phí và latency", "Code đặt trần số lần gọi nên dễ ước lượng.", "Số vòng thay đổi theo việc nên khó ước lượng."],
            why: "Agent tự chủ nghĩa là chi phí cao hơn và lỗi có thể cộng dồn qua các vòng (https://www.anthropic.com/engineering/building-effective-agents). Với workflow, code đặt trần số lần gọi mỗi request: chaining và routing có số bước cố định, còn orchestrator–workers hay evaluator–optimizer có số việc con hoặc số vòng tối đa. Nhờ trần đó bạn đặt được ngân sách và timeout.",
          },
          ["Debug và test", "Test từng bước như hàm thường.", "Phải đọc transcript để hiểu vì sao model chọn bước đó."],
        ],
      },
    },
    {
      title: "Ví dụ: chaining có cổng kiểm",
      intro: "Hàm `llm()` gói một lần gọi Messages API. Cổng là một dòng `if`: kết quả hỏng thì dừng sớm, không tốn thêm lần gọi.",
      code: {
        lang: "python",
        lines: [
          ["def llm(prompt: str) -> str:", "gói một lần gọi Messages API, trả text"],
          "    ...",
          "",
          "def write_article(topic: str) -> str:",
          ["    outline = llm(f\"Lập dàn ý 5 mục cho bài về: {topic}\")", "bước 1"],
          ["    if outline.count(\"\\n\") < 4:", "cổng: kiểm bằng code, không hỏi lại model"],
          "        raise ValueError(\"Dàn ý thiếu mục, dừng chuỗi\")",
          ["    draft = llm(f\"Viết bài theo dàn ý:\\n{outline}\")", "bước 2 chỉ chạy khi qua cổng"],
          "    return llm(f\"Dịch sang tiếng Anh, giữ thuật ngữ:\\n{draft}\")",
        ],
      },
    },
    {
      title: "Chia nhỏ việc và ghép pattern",
      points: [
        {
          t: "**Chia ở chỗ kiểm được** — mỗi bước làm một việc và có tiêu chí đạt, để code chặn lỗi trước khi đi tiếp.",
          why: "Gate chỉ chặn được lỗi khi đầu ra của bước trước kiểm được bằng code, chẳng hạn đếm số mục hay đối chiếu với schema (https://www.anthropic.com/engineering/building-effective-agents). Bước không có tiêu chí kiểm thì gate không biết chặn gì, và lỗi trôi xuống các bước sau.",
        },
        {
          t: "**Ghép hình theo việc** — các pattern là khối lắp ghép, không phải công thức phải theo nguyên văn.",
          why: "Bài viết nói đây là các pattern phổ biến để tuỳ biến và ghép cho từng trường hợp (https://www.anthropic.com/engineering/building-effective-agents). Ví dụ một hệ hỗ trợ khách hàng: routing chia loại yêu cầu, nhánh hoàn tiền là prompt chaining có gate, nhánh câu hỏi mở mới dùng agent.",
        },
        {
          t: "**Nhiều agent chỉ khi việc rộng** — hệ multi-agent tốn token hơn hẳn một agent, nên chỉ đáng với việc chia được thành hướng độc lập.",
          why: "Theo bài viết về hệ nghiên cứu nhiều agent, kiến trúc này hợp với việc tìm theo bề rộng, nhiều hướng độc lập chạy song song (https://www.anthropic.com/engineering/multi-agent-research-system). Nó kém khi mọi agent cần chung context hoặc các việc phụ thuộc nhau nhiều, như phần lớn việc viết code. Số liệu token và thiết kế coordinator, subagent nằm ở bài \"Multi-agent: coordinator & subagent\".",
        },
        {
          t: "**Gọi API trực tiếp trước** — nhiều pattern chỉ cần vài dòng code; framework thêm tầng che prompt và response.",
          why: "Bài viết khuyên bắt đầu bằng gọi API LLM trực tiếp, và nếu dùng framework thì phải hiểu code bên dưới (https://www.anthropic.com/engineering/building-effective-agents). Hiểu sai điều framework làm ngầm là nguồn lỗi hay gặp. Khi muốn dùng harness có sẵn của Claude Code, xem bài \"Claude Agent SDK\".",
        },
        {
          t: "**Giữ ba nguyên tắc** — thiết kế đơn giản, hiện rõ các bước lập kế hoạch, và đầu tư vào giao diện tool.",
          why: "Đó là ba nguyên tắc Anthropic nêu khi dựng agent: simplicity, transparency và agent-computer interface (https://www.anthropic.com/engineering/building-effective-agents). Hiện bước lập kế hoạch giúp người đọc transcript thấy agent định làm gì trước khi nó làm. Cách viết tên, mô tả và tham số tool nằm ở bài \"Tool use & thiết kế tool\".",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Câu hỏi tình huống nói \"các bước cố định\" hay \"quy trình rõ\" thì đáp án thường là workflow, không phải agent.",
      why: "Đề bài tả các bước cố định nghĩa là đường đi viết trước được, nên để code giữ đường đi là đủ (https://www.anthropic.com/engineering/building-effective-agents). Chọn agent cho việc cố định là thêm chi phí và rủi ro mà không được gì.",
    },
    "Phân biệt parallelization với orchestrator–workers bằng một câu hỏi: danh sách việc con có viết trước được không?",
  ],
  cards: [
    [
      "Workflow và agent khác nhau ở điểm nào?",
      "Ai định đường đi. Workflow: code định sẵn các bước. Agent: model tự chọn bước và tool theo kết quả từ môi trường.",
    ],
    [
      "Khi nào chọn orchestrator–workers thay cho parallelization?",
      "Khi không biết trước cần những việc con nào. Orchestrator quyết việc con theo từng đầu vào; parallelization chia theo cách định sẵn.",
    ],
    [
      "Hai dấu hiệu cho thấy evaluator–optimizer hợp với việc?",
      "Góp ý của người làm kết quả tốt lên rõ, và LLM tự đưa ra được góp ý tương tự theo tiêu chí rõ.",
    ],
  ],
});
