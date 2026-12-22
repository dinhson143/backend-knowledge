BK.topic({
  id: "agentic-reasoning-loops",
  track: "ai",
  section: "ai-agentic",
  title: "Vòng suy luận: ReAct, plan, reflect",
  goal: "Chọn vòng suy luận cho agent: ReAct, lập kế hoạch trước hay rút bài học sau mỗi lần thử",
  needs: ["agentic-harness-anatomy"],
  tldr: {
    t: "**ReAct** xen kẽ suy nghĩ, gọi tool và đọc kết quả. **Plan-and-execute** lập kế hoạch trước, lệch thì lập lại. **Reflection**, tức model tự xem lại, cần tín hiệu ngoài khi giải bài suy luận.",
    why: "Bài báo ReAct cho thấy suy luận giúp model lập và chỉnh kế hoạch, còn hành động mang thông tin từ bên ngoài vào (https://arxiv.org/abs/2210.03629). Nhược điểm là mỗi lần gọi tool lại cần một lần gọi model, và model chỉ lo một bài toán con mỗi lúc; lập kế hoạch trước nhắm vào đúng chỗ đó (https://www.langchain.com/blog/planning-agents). Về tự sửa, Huang và cộng sự cho thấy model khó tự sửa suy luận khi không có phản hồi từ bên ngoài, có lúc còn kém đi (https://arxiv.org/abs/2310.01798).",
  },
  story: {
    problem: "Agent chỉ suy luận trong đầu thì bịa sự kiện; chỉ gọi tool mà không suy nghĩ thì lặp hành động vô ích.",
    idea: "Cho model viết ra suy nghĩ giữa các lần gọi tool, lập kế hoạch khi việc dài, và ghi bài học sau lần thử hỏng.",
    tradeoff: "Mỗi vòng thêm lần gọi model, kế hoạch lập sẵn dễ cũ, còn tự sửa không có tín hiệu ngoài có thể làm sai thêm.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-reasoning-loops.svg",
      caption: "Bảy bước đánh số khớp với mục \"Hai vòng lồng nhau: ReAct và Reflexion\": bước 1–4 là vòng ReAct trong một lần thử, bước 5–7 là vòng Reflexion nối các lần thử, còn khung phải là plan-and-execute để so sánh.",
      source: "https://arxiv.org/abs/2210.03629",
    },
  ],
  sections: [
    {
      title: "Hai vòng lồng nhau: ReAct và Reflexion",
      intro: "Bảy bước khớp với số trên hình. Bước 1–4 là vòng ReAct trong một lần thử; bước 5–7 là vòng Reflexion bọc bên ngoài, nối các lần thử với nhau.",
      flow: true,
      points: [
        {
          t: "**Suy nghĩ (Thought)** — model viết ra điều đã biết và bước nên làm tiếp theo, trước khi gọi tool.",
          why: "ReAct cho model sinh vết suy luận (reasoning trace) xen kẽ với hành động; phần suy luận giúp lập kế hoạch, chỉnh kế hoạch và xử lý ngoại lệ (https://arxiv.org/abs/2210.03629). Bài báo cũng thấy người đọc dễ hiểu và dễ tin chuỗi bước của ReAct hơn chuỗi bước không có suy luận. Bỏ bước này thì model không còn chỗ để chia nhỏ mục tiêu hay ghi lại mình đang ở đâu.",
        },
        {
          t: "**Hành động (Action)** — model chọn một tool và tham số; harness chạy tool đó, model không tự chạy.",
          why: "Trong bài ReAct gốc, việc hỏi đáp HotpotQA chỉ có ba hành động trên Wikipedia API: `search[entity]`, `lookup[string]` và `finish[answer]` (https://arxiv.org/abs/2210.03629). Model viết lệnh thành văn bản sau nhãn `Action:`, rồi code bên ngoài tách chuỗi và gọi API. Ngày nay việc này do tool calling của API đảm nhận; cơ chế nằm ở bài \"LLM Agent: tool use và vòng lặp\".",
        },
        {
          t: "**Quan sát (Observation)** — kết quả tool được nối vào context, nên lượt suy nghĩ sau dựa trên dữ liệu thật.",
          why: "Nhờ dữ liệu lấy từ bên ngoài, ReAct giảm lỗi bịa sự kiện và lỗi dây chuyền vốn có ở chain-of-thought thuần, tức chỉ suy luận mà không gọi tool (https://arxiv.org/abs/2210.03629). Trong phân tích lỗi trên HotpotQA, bịa sự kiện chiếm 56% ca thất bại của chain-of-thought nhưng 0% của ReAct. Đổi lại, 23% ca thất bại của ReAct là do tool trả kết quả vô ích, vì giờ suy luận phụ thuộc vào chất lượng tool.",
        },
        {
          t: "**Lặp hay kết thúc** — đủ dữ liệu thì model gọi `finish` để chốt câu trả lời; chưa đủ thì quay lại suy nghĩ.",
          why: "Đây là chỗ ReAct hay hỏng nhất: 47% ca thất bại trên HotpotQA là lỗi suy luận (https://arxiv.org/abs/2210.03629). Một kiểu hay gặp trong số đó là model lặp lại đúng suy nghĩ và hành động trước mà không thoát ra được. Bài báo đặt trần 7 bước cho HotpotQA và 5 bước cho FEVER (bộ kiểm chứng sự kiện). Quá trần mà chưa có câu trả lời thì bài báo chuyển sang lấy nhiều mẫu rồi bỏ phiếu, xem bài \"Tìm kiếm lúc chạy: ToT, best-of-N\". Trong harness thật, trần số bước và phát hiện vòng lặp nằm ở bài \"Guardrail, ngân sách và điểm dừng\".",
        },
        {
          t: "**Chấm lần thử** — vai Evaluator, tách khỏi vai làm việc, báo đạt hay hỏng bằng đáp án, test hoặc luật viết tay.",
          why: "Reflexion có ba vai: Actor làm việc (có thể chính là một agent ReAct), Evaluator chấm, Self-Reflection viết góp ý (https://arxiv.org/abs/2303.11366). Với câu hỏi suy luận, Evaluator so khớp đáp án; với việc ra quyết định, nó dùng luật viết tay; với bài lập trình, nó chạy bộ test do chính model viết ra. Ví dụ trên ALFWorld (môi trường việc nhà dạng văn bản): cùng một hành động nhận cùng một phản hồi quá 3 lần, hoặc quá 30 hành động, thì lần thử bị coi là hỏng. Cách dựng tín hiệu chấm đáng tin nằm ở bài \"Vòng kiểm chứng và reward hacking\".",
        },
        {
          t: "**Viết bài học** — model đọc lại các bước và kết quả chấm, rồi viết bằng lời: sai ở đâu, lần sau làm gì khác.",
          why: "Reflexion không cập nhật trọng số model; nó biến tín hiệu thưa như đạt hay hỏng thành góp ý bằng lời (https://arxiv.org/abs/2303.11366). Một con số đạt hay hỏng không chỉ ra chỗ cần sửa, còn bài học bằng lời thì có. Với bài lập trình HumanEval, Reflexion đạt 91% pass@1 (đúng ngay ở lần nộp đầu) trong thí nghiệm của bài báo.",
        },
        {
          t: "**Thử lại có bài học** — vài bài học gần nhất được đưa vào prompt của lần thử mới, để agent tránh lỗi cũ.",
          why: "Bộ nhớ bài học là cửa sổ trượt giới hạn ở vài bài, thường 1–3, để vừa context: ALFWorld giữ 3, lập trình giữ 1 (https://arxiv.org/abs/2303.11366). Bài báo nêu giới hạn: phương pháp có thể kẹt ở nghiệm chưa tối ưu. Test do model tự sinh cũng có thể sai, gây báo đạt nhầm 16,3% trên MBPP, một bộ bài lập trình Python. Thiết kế bộ nhớ lâu dài nói chung nằm ở bài \"Bộ nhớ agent: ngắn hạn và dài hạn\".",
        },
      ],
    },
    {
      title: "ReAct và các kiểu lập kế hoạch trước",
      intro: "ReAct chỉ nghĩ một bước mỗi lần. Các kiểu lập kế hoạch trước đổi lấy ít lần gọi model hơn, nhưng cần cách sửa khi kế hoạch lệch.",
      table: {
        head: ["Kiểu", "Gọi model khi nào", "Khi kết quả bất ngờ", "Chọn khi"],
        rows: [
          {
            cells: ["ReAct", "Mỗi lần gọi tool cần thêm một lần gọi model.", "Bước kế tiếp thích nghi ngay, vì luôn đọc kết quả mới nhất.", "Việc ngắn, bước sau phụ thuộc chặt vào kết quả bước trước."],
            why: "LangChain nêu hai nhược điểm của ReAct: mỗi lần gọi tool cần một lần gọi LLM, và LLM chỉ lập kế hoạch cho một bài toán con mỗi lúc (https://www.langchain.com/blog/planning-agents). Vì không bị buộc nghĩ về toàn bộ việc, agent có thể đi đường vòng.",
          },
          {
            cells: ["Plan-and-Solve", "Prompt bắt model tự lập kế hoạch rồi giải theo đó, không gọi tool.", "Không có tool hay quan sát nên không có gì để thích nghi.", "Bài suy luận một lượt hay bị sót bước."],
            why: "Plan-and-Solve là kỹ thuật prompt zero-shot, tức không cần ví dụ mẫu: model chia việc thành việc con rồi giải lần lượt (https://arxiv.org/abs/2305.04091). Zero-shot-CoT, tức chain-of-thought không có ví dụ mẫu, mắc ba kiểu lỗi: tính toán sai, thiếu bước và hiểu sai đề; Plan-and-Solve nhắm vào lỗi thiếu bước. Kỹ thuật này cho thấy chỉ cần buộc model lập kế hoạch trước là kết quả đã tốt lên, dù không có tool.",
          },
          {
            cells: ["Plan-and-execute", "Model lớn lập kế hoạch, lập lại kế hoạch và viết câu trả lời cuối.", "Bước lập lại kế hoạch đọc kết quả, trả lời hoặc ra kế hoạch mới.", "Việc dài chia được thành bước rõ, cần bớt lần gọi model lớn."],
            why: "Planner lập kế hoạch nhiều bước; executor nhận từng bước và gọi tool, có thể dùng model nhỏ hơn; sau đó agent được gọi lại với prompt lập lại kế hoạch (https://www.langchain.com/blog/planning-agents). Kế hoạch là ảnh chụp lúc bắt đầu: không có bước lập lại thì executor cứ làm theo kế hoạch đã cũ. Cách chia planner, generator, evaluator trong harness chạy nhiều giờ nằm ở bài \"Harness agent: các bộ phận chung\".",
          },
          {
            cells: ["ReWOO", "Planner lập cả kế hoạch, Solver viết câu trả lời; Worker chỉ gọi tool.", "Kế hoạch đã cố định; Solver cố bù từ những bằng chứng còn lại.", "Các bước biết trước và cần tiết kiệm token."],
            why: "ReWOO tách suy luận khỏi quan sát: Planner viết cả kế hoạch với biến bằng chứng `#E1`, `#E2`; Worker gọi tool và điền biến; Solver gộp kế hoạch và bằng chứng thành câu trả lời (https://arxiv.org/abs/2305.18323). Bước sau tham chiếu kết quả bước trước qua biến, nên không phải gọi model sau mỗi quan sát. Bài báo ghi nhận hiệu quả token gấp 5 lần trên HotpotQA. Khi mọi tool đều trả \"No evidence found\", độ chính xác của ReAct giảm 40,8 điểm còn của ReWOO giảm 29,2 điểm.",
          },
          {
            cells: ["LLMCompiler", "Planner lập đồ thị việc; các việc độc lập chạy song song.", "Kết quả trung gian quay về Planner để lập tập việc mới.", "Có nhiều tool call độc lập và cần giảm latency."],
            why: "Planner xuất các việc kèm phụ thuộc thành DAG (đồ thị có hướng không chu trình); việc sau trỏ tới kết quả việc trước bằng biến như `$1` (https://arxiv.org/abs/2312.04511). Task Fetching Unit gửi đi mọi việc đã đủ phụ thuộc, Executor chạy chúng song song. So với ReAct, bài báo ghi nhận nhanh hơn tối đa 3,7 lần, tiết kiệm chi phí tối đa 6,7 lần và chính xác hơn tối đa khoảng 9%. Bước gộp kết quả cuối không chạy song song được, nên giới hạn mức tăng tốc.",
          },
        ],
      },
    },
    {
      title: "Tự phê bình: tín hiệu sửa từ đâu",
      intro: "Các kiểu tự phê bình khác nhau ở nguồn tín hiệu sửa. Bản hai vai sinh và chấm riêng là evaluator–optimizer, xem bài \"Workflow hay agent: các pattern\".",
      table: {
        head: ["Kiểu", "Tín hiệu sửa đến từ", "Điều cần nhớ"],
        rows: [
          {
            cells: ["Self-Refine", "Chính model đó góp ý cho câu trả lời của mình.", "Không cần huấn luyện thêm; cứ lặp sinh, góp ý rồi sửa."],
            why: "Một LLM đóng cả ba vai: sinh, góp ý và sửa (https://arxiv.org/abs/2303.17651). Bài báo ghi nhận cải thiện trung bình khoảng 20% tuyệt đối so với sinh một lần, trên 7 tác vụ với GPT-3.5, ChatGPT và GPT-4. Vì không có dữ kiện mới nào đi vào vòng lặp, góp ý chỉ tốt bằng khả năng của chính model đó.",
          },
          {
            cells: ["Reflexion", "Vai Evaluator riêng chấm đạt hay hỏng; model biến kết quả đó thành bài học.", "Bài học sống qua nhiều lần thử, không chỉ trong một câu trả lời."],
            why: "Tín hiệu có thể là số hoặc lời, đến từ bên ngoài hoặc do agent tự mô phỏng (https://arxiv.org/abs/2303.11366). Với bài lập trình, test do chính model viết, nên kết quả phụ thuộc chất lượng tự đánh giá: test sai thì bài học cũng sai.",
          },
          {
            cells: ["CRITIC", "Tool bên ngoài như search hay trình chạy code kiểm câu trả lời.", "Lời phê bình dựa trên bằng chứng từ tool, không phải cảm nhận của model."],
            why: "CRITIC bắt đầu từ câu trả lời đầu tiên, dùng tool đánh giá từng phần rồi sửa theo phản hồi đó (https://arxiv.org/abs/2305.11738). Phương pháp được thử trên hỏi đáp tự do, viết chương trình giải toán và giảm nội dung độc hại. Tác giả kết luận phản hồi từ bên ngoài là yếu tố then chốt để LLM tự cải thiện.",
          },
          {
            cells: ["Tự sửa thuần", "Không có gì ngoài chính model tự xem lại.", "Với bài suy luận, kết quả thường không tốt lên, có lúc còn kém đi."],
            why: "Huang và cộng sự gọi đây là tự sửa nội tại (intrinsic self-correction): model sửa câu trả lời chỉ bằng khả năng của chính nó, không có phản hồi ngoài (https://arxiv.org/abs/2310.01798). Kết quả của họ: model khó tự sửa suy luận khi thiếu phản hồi ngoài, và có lúc kém đi sau khi sửa. Một cách hiểu: model chấm bằng chính hiểu biết đã sinh ra lỗi, nên khó nhận ra lỗi đó.",
          },
        ],
      },
    },
    {
      title: "ReAct ngày nay: tool calling và suy nghĩ xen kẽ",
      points: [
        {
          t: "**Không còn tách chuỗi** — API trả tool call có cấu trúc, nên harness không phải đọc nhãn `Thought:` hay `Action:` trong văn bản.",
          why: "Bản ReAct gốc dạy định dạng bằng một hai ví dụ trong prompt rồi đọc lệnh từ văn bản model viết ra (https://arxiv.org/abs/2210.03629). Tool calling của API trả tên tool và tham số theo schema, nên lỗi do model viết sai định dạng lệnh không còn ở tầng harness. Vòng Thought, Action, Observation vẫn còn nguyên, chỉ đổi cách mã hoá.",
        },
        {
          t: "**Suy nghĩ nằm trong khối riêng** — model reasoning ngày nay suy nghĩ ngay giữa các lần gọi tool, đọc từng kết quả rồi mới quyết bước sau.",
          why: "Tài liệu Claude gọi đây là interleaved thinking: model suy nghĩ giữa các tool call và cân nhắc từng kết quả tool trước khi hành động (https://platform.claude.com/docs/en/build-with-claude/thinking). Đó chính là bước suy nghĩ của ReAct, chỉ khác là nó nằm trong khối thinking thay vì trong câu trả lời. Cách bật và chỉnh mức suy nghĩ của Claude nằm ở bài \"Thinking & effort\".",
        },
        {
          t: "**Gửi lại phần suy nghĩ** — khi trả kết quả tool, gửi kèm nguyên vẹn khối reasoning của lượt trước.",
          why: "Claude yêu cầu trả lại khối thinking đầy đủ và không sửa khi gửi tool result, vì tool result và phần suy nghĩ thuộc cùng một mạch suy luận (https://platform.claude.com/docs/en/build-with-claude/thinking). OpenAI cũng hướng dẫn gửi lại reasoning item cùng output của tool để model suy luận tiếp, và cảnh báo sửa lịch sử phía trước có thể khiến API bỏ phần reasoning đó (https://developers.openai.com/api/docs/guides/reasoning). Bỏ phần này thì mạch suy luận giữa các bước bị đứt.",
        },
      ],
    },
  ],
  tips: [
    "Bước sau cần kết quả bước trước thì dùng ReAct; các bước biết trước thì lập kế hoạch trước.",
    {
      t: "Với bài suy luận, đề xuất reflection phải kèm nguồn tín hiệu chấm như test, tool hay đáp án.",
      why: "Huang và cộng sự cho thấy tự sửa suy luận không có phản hồi ngoài thường không giúp, có lúc còn làm kém đi (https://arxiv.org/abs/2310.01798). CRITIC và Reflexion đều đưa tín hiệu từ tool, test hoặc bộ chấm vào vòng sửa.",
    },
  ],
  cards: [
    [
      "Vì sao ReAct ít bịa sự kiện hơn chain-of-thought thuần?",
      "Mỗi lượt suy nghĩ dựa trên kết quả tool thật đã nối vào context, nên model không phải tự nhớ hay đoán sự kiện.",
    ],
    [
      "ReWOO tiết kiệm token nhờ đâu?",
      "Planner viết cả kế hoạch một lần và nối các bước bằng biến `#E`; Worker gọi tool mà không cần gọi model sau mỗi quan sát.",
    ],
    [
      "Khi nào reflection đáng chi phí?",
      "Khi có tín hiệu ngoài đáng tin như test, tool hay đáp án. Thiếu tín hiệu đó, tự sửa suy luận thường không tốt lên, có lúc còn kém đi.",
    ],
  ],
});
