BK.topic({
  id: "ai-prompt-engineering",
  track: "ai",
  section: "ai-claude-api",
  title: "Prompt cho Claude",
  goal: "Viết, đo và chỉnh prompt để Claude trả lời đúng, ổn định và ít bịa",
  needs: ["ai-messages-api"],
  tldr: {
    t: "Prompt tốt có **chỉ dẫn rõ kèm lý do**, dữ liệu trong thẻ XML, ví dụ đa dạng, tài liệu đặt trước câu hỏi; rồi **đo bằng bộ test** và **review bằng phiên độc lập**.",
    why: "Trang tổng quan về prompt engineering giả định bạn đã có tiêu chí thành công, một cách thử thực nghiệm theo tiêu chí đó và một bản nháp (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview). Thiếu bộ test thì bạn không biết lần sửa nào giúp, lần nào làm hỏng ca khác. Không phải lỗi nào cũng sửa bằng prompt: docs ghi độ trễ và chi phí đôi khi giảm dễ hơn bằng cách đổi model.",
  },
  story: {
    problem: "Prompt chạy đẹp với ba ví dụ thử tay, nhưng trên dữ liệu thật thì bịa điều khoản và mỗi lần trả một định dạng.",
    idea: "Coi prompt như code: có tiêu chí, có bộ test, có reviewer độc lập, sửa từng chỗ rồi chạy lại.",
    tradeoff: "Ví dụ, trích dẫn và mỗi lượt review đều thêm token và độ trễ cho request.",
  },
  diagrams: [
    {
      src: "content/svg/ai-prompt-engineering.svg",
      caption: "Sáu bước đánh số như mục Một vòng viết và chỉnh prompt: đặt tiêu chí và bộ test, biến tiêu chí thành chỉ dẫn, chạy prompt có cấu trúc trên từng test, Claude trích dẫn trước khi trả lời, một phiên mới review theo tiêu chí, rồi sửa prompt và chạy lại.",
      source: "https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices",
    },
  ],
  sections: [
    {
      title: "Một vòng viết và chỉnh prompt",
      intro: "Hiếm prompt nào đúng ngay từ bản đầu. Sáu bước này lặp cho tới khi bộ test đạt tiêu chí; mỗi vòng chỉ đổi một chỗ.",
      flow: true,
      points: [
        {
          t: "**Đặt tiêu chí và bộ test** — Viết ra thế nào là đúng theo cách đo được, rồi gom input thật, ca khó và đáp án mong đợi.",
          why: "Docs yêu cầu có tiêu chí thành công và cách thử thực nghiệm trước khi chỉnh prompt (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/overview). Tiêu chí kiểu \"trả lời hay\" không đo được; \"trích đúng điều khoản và không nêu điều khoản không có trong văn bản\" thì đo được. Cách dựng bộ test và grader nằm ở bài Eval cho prompt & agent Claude.",
        },
        {
          t: "**Biến tiêu chí thành chỉ dẫn** — Viết chỉ dẫn cụ thể kèm lý do, đặt role trong system prompt, bọc từng loại nội dung trong thẻ XML riêng.",
          why: "Docs ví Claude như một nhân viên mới rất giỏi nhưng chưa biết quy ước của bạn. Phép thử: đưa prompt cho đồng nghiệp ít bối cảnh làm theo; họ bối rối thì Claude cũng vậy (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#be-clear-and-direct). Kèm lý do giúp Claude khái quát: \"câu trả lời sẽ được đọc bằng text-to-speech nên đừng dùng dấu ba chấm\" hiệu quả hơn \"KHÔNG BAO GIỜ dùng dấu ba chấm\" (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#add-context-to-improve-performance).",
        },
        {
          t: "**Chạy trên từng test** — Điền input của mỗi test vào prompt, gửi request và lưu output để so với đáp án.",
          why: "Chạy cả bộ chứ không chỉ ca vừa hỏng, vì một câu chỉ dẫn mới có thể sửa ca này nhưng làm lệch ca khác. Chạy cùng một prompt nhiều lần rồi so cũng là cách dò bịa: các lần trả lời mâu thuẫn nhau là dấu hiệu Claude đang đoán (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations).",
        },
        {
          t: "**Trích trước, trả lời sau** — Với tài liệu dài, Claude trích nguyên văn vào `<quotes>` rồi mới trả lời trong `<answer>`.",
          why: "Docs khuyên cách này cho tài liệu từ khoảng 20k token: trích trước giúp Claude bám vào văn bản và bỏ qua phần không liên quan (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Output chia hai thẻ còn giúp bạn thấy lỗi nằm ở bước tìm hay bước suy luận. Nếu bật thinking, đọc bản tóm tắt suy luận khi một câu trả lời có vẻ sai.",
        },
        {
          t: "**Review bằng phiên độc lập** — Một phiên, subagent hoặc request mới chấm output theo tiêu chí, không mang lịch sử hội thoại của bên viết.",
          why: "Trong Claude Code, `/code-review` review diff trong một subagent mới chưa thấy hội thoại của bạn (https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run). Docs gọi session thứ hai là reviewer độc lập dễ có nhất, vì nó đọc file mà không thấy file được viết ra sao (https://code.claude.com/docs/en/best-practices#run-sessions-in-parallel). Khi gọi API, Messages API không giữ state giữa các request, nên chỉ cần gửi một request mới gồm tiêu chí và output, không kèm lịch sử hội thoại của bên viết.",
        },
        {
          t: "**Sửa một chỗ, chạy lại** — Mỗi vòng chỉ đổi một điều trong prompt, rồi chạy lại cả bộ test để biết thay đổi đó giúp hay hại.",
          why: "Đổi nhiều thứ cùng lúc thì không tách được tác dụng của từng thay đổi. Docs cũng nhắc mỗi kỹ thuật được đo trên model cụ thể, nên trước khi áp sang model khác hãy thử lại trên eval của chính bạn (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#general-principles).",
        },
      ],
    },
    {
      title: "Một prompt có cấu trúc",
      intro: "Ví dụ review hợp đồng: role nằm ở system, tài liệu đặt trên cùng, ví dụ và chỉ dẫn ở giữa, câu hỏi ở cuối.",
      code: {
        lang: "text",
        lines: [
          ["[system]", "tham số system của Messages API"],
          "Bạn là luật sư hợp đồng của công ty, review hợp đồng cho đội mua hàng.",
          "",
          ["[user]", "một user message"],
          ["<documents>", "tài liệu dài đặt trên cùng"],
          "  <document index=\"1\">",
          "    <source>hop-dong-nha-cung-cap.pdf</source>",
          "    <document_content>{{CONTRACT}}</document_content>",
          "  </document>",
          "</documents>",
          "",
          ["<examples>", "3–5 ví dụ đa dạng, ở đây rút gọn còn một"],
          "  <example>",
          "    <quotes>\"Bên B bồi thường toàn bộ thiệt hại, không giới hạn.\"</quotes>",
          "    <answer>Bất lợi: trách nhiệm bồi thường không có mức trần.</answer>",
          "  </example>",
          "</examples>",
          "",
          "<instructions>",
          ["Đội mua hàng dùng kết quả để đàm phán, nên chỉ nêu điều có trong văn bản.", "chỉ dẫn kèm lý do"],
          ["1. Trích nguyên văn các đoạn liên quan vào <quotes>.", "trích trước"],
          "   Không có thì ghi \"Không tìm thấy trích dẫn phù hợp.\"",
          "2. Dựa vào trích dẫn, trả lời trong <answer>.",
          ["   Thiếu thông tin thì ghi \"Không đủ thông tin để kết luận.\"", "cho phép nói không biết"],
          "</instructions>",
          "",
          ["Điều khoản nào về bồi thường và chấm dứt hợp đồng bất lợi cho chúng ta?", "câu hỏi đặt cuối"],
        ],
      },
    },
    {
      title: "Các kỹ thuật và khi nào dùng",
      intro: "Các kỹ thuật này ngang hàng, chọn theo lỗi bạn thấy trên bộ test. Mỗi model còn có trang prompting riêng.",
      table: {
        head: ["Kỹ thuật", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["Chỉ dẫn rõ kèm lý do", "Nói cụ thể định dạng, ràng buộc và vì sao cần chúng.", "Luôn dùng; nhất là khi muốn Claude làm hơn mức tối thiểu."],
            why: "Muốn Claude làm nhiều hơn yêu cầu tối thiểu thì phải nói thẳng ra, đừng chờ model tự suy từ prompt mơ hồ. Khi thứ tự hoặc độ đủ của các bước quan trọng, viết chúng thành danh sách đánh số (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#be-clear-and-direct).",
          },
          {
            cells: ["Role trong system prompt", "Một câu đặt vai và bối cảnh trong tham số `system`.", "Cần giọng và chuyên môn ổn định qua mọi lượt."],
            why: "Docs ghi chỉ một câu role cũng tạo khác biệt về hành vi và giọng (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#give-claude-a-role). Với ứng dụng nhập vai, mô tả kỹ tính cách và liệt kê các tình huống hay gặp kèm cách đáp để Claude không lệch vai (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/increase-consistency#keep-claude-in-character).",
          },
          {
            cells: ["Thẻ XML", "Bọc chỉ dẫn, dữ liệu, ví dụ vào thẻ riêng như `<instructions>`, `<input>`.", "Prompt trộn chỉ dẫn với dữ liệu thay đổi theo request."],
            why: "Thẻ giúp Claude phân biệt đâu là lệnh, đâu là dữ liệu. Đặt tên thẻ nhất quán và lồng thẻ khi nội dung có cấp bậc, như `<documents>` chứa `<document index=\"n\">` (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#structure-prompts-with-xml-tags). Thẻ không chặn được chỉ dẫn độc giấu trong dữ liệu; phòng thủ nằm ở bài Bảo mật agent: prompt injection.",
          },
          {
            cells: ["Few-shot", "Đưa 3–5 ví dụ sát việc thật và đa dạng, mỗi ví dụ trong `<example>`.", "Cần định dạng, giọng hoặc cách phân loại nhất quán."],
            why: "Ví dụ giống nhau quá thì Claude học luôn cả mẫu ngoài ý muốn, như độ dài hay chủ đề; ví dụ nên phủ ca biên. Bạn có thể nhờ Claude đánh giá độ đa dạng của bộ ví dụ hoặc sinh thêm (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#use-examples-effectively). Ví dụ mẫu còn là cách giữ output nhất quán hiệu quả hơn chỉ dẫn trừu tượng (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/increase-consistency).",
          },
          {
            cells: ["Để Claude nghĩ trước", "Nhắc Claude nghĩ kỹ; thinking tắt thì yêu cầu suy luận trước đáp án.", "Bài nhiều bước: phân tích, toán, code."],
            why: "Docs ghi lời dặn chung như \"think thoroughly\" thường cho suy luận tốt hơn một kế hoạch từng bước do người viết sẵn. Khi thinking tắt, chain-of-thought (yêu cầu viết suy luận rồi đặt đáp án trong `<answer>`) là phương án dự phòng; một số model từ chối viết suy luận vào thẻ như `<thinking>` (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#leverage-thinking-and-interleaved-thinking-capabilities). Tham số thinking và effort nằm ở bài Thinking & effort.",
          },
          {
            cells: ["Tài liệu dài trước câu hỏi", "Đặt tài liệu trên cùng; chỉ dẫn và câu hỏi ở cuối prompt.", "Input dài từ khoảng 20k token hoặc nhiều tài liệu."],
            why: "Theo docs, câu hỏi đặt cuối có thể cải thiện chất lượng tới 30% trong thử nghiệm, rõ nhất với input nhiều tài liệu. Mỗi tài liệu bọc trong `<document>` có `<source>` và `<document_content>` (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#long-context-prompting).",
          },
          {
            cells: ["Nói điều cần làm", "Viết \"trả lời bằng đoạn văn liền mạch\" thay cho \"đừng dùng markdown\".", "Muốn đổi định dạng, độ dài hoặc giọng của output."],
            why: "Câu khẳng định cho Claude một đích để nhắm, còn câu cấm chỉ loại một khả năng. Phong cách của chính prompt cũng kéo theo output: bỏ markdown trong prompt giúp giảm markdown trong câu trả lời (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#control-the-format-of-responses).",
          },
          {
            cells: ["Yêu cầu tự kiểm", "Thêm câu \"trước khi xong, đối chiếu câu trả lời với [tiêu chí]\".", "Code và toán, trên model chưa tự kiểm tốt."],
            why: "Theo docs, câu này giúp bắt lỗi đáng tin cậy, nhất là với code và toán. Ngoại lệ là model đã tự kiểm tốt: giữ câu đó lại thì model kiểm quá mức, tốn thêm token và độ trễ (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#leverage-thinking-and-interleaved-thinking-capabilities). Model nào thuộc ngoại lệ thay đổi theo từng đời, nên xem trang prompting riêng của model bạn dùng.",
          },
        ],
      },
    },
    {
      title: "Chuỗi prompt",
      intro: "Chuỗi prompt (prompt chaining) tách một việc thành nhiều request nối tiếp, output request trước làm input request sau.",
      points: [
        {
          t: "**Khi nào tách** — Tách khi bạn cần xem output giữa chừng hoặc cần ép một pipeline cố định.",
          why: "Với adaptive thinking và subagent, Claude tự lo phần lớn suy luận nhiều bước trong một lần gọi. Chaining vẫn có ích vì mỗi bước là một request riêng: bạn log, eval hoặc rẽ nhánh được ở bất kỳ điểm nào (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#chain-complex-prompts).",
        },
        {
          t: "**Mẫu tự sửa** — Request đầu viết bản nháp, request sau review theo tiêu chí, request cuối sửa theo kết quả review.",
          why: "Docs gọi đây là mẫu chaining phổ biến nhất (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#chain-complex-prompts). Khi đưa output bước trước vào bước sau, bọc nó trong thẻ XML để bước sau biết đó là dữ liệu cần xét, không phải chỉ dẫn mới.",
        },
        {
          t: "**Mỗi bước một việc** — Một prompt chỉ lo một subtask, nên output ổn định hơn khi chạy trên khối lượng lớn.",
          why: "Docs xếp chaining vào các cách tăng tính nhất quán: mỗi prompt hẹp lại thì ít chỗ để lệch (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/increase-consistency#chain-prompts-for-complex-tasks). Chọn giữa chaining, routing, chạy song song hay agent tự chủ là quyết định kiến trúc, xem bài Workflow hay agent: các pattern.",
        },
      ],
    },
    {
      title: "Review: tiêu chí cụ thể, nhiều lượt",
      intro: "Review cũng là một prompt. Nó chỉ tốt khi biết phải tìm gì, không thấy quá trình viết và được tách thành các lượt hẹp.",
      points: [
        {
          t: "**Tiêu chí thay lời dặn chung** — Thay \"hãy cẩn thận\" bằng danh sách điều phải kiểm và điều được bỏ qua.",
          why: "Mẫu trong docs: review diff theo SPEC.md, kiểm mọi yêu cầu đã được làm và ca biên đã có test, chỉ báo lỗ hổng ảnh hưởng tính đúng, bỏ qua style (https://code.claude.com/docs/en/best-practices#review-against-your-spec). \"Hãy cẩn thận\" không nói reviewer phải nhìn vào đâu, nên kết quả phụ thuộc vào điều model tự đoán là quan trọng.",
        },
        {
          t: "**Reviewer không thấy quá trình viết** — Reviewer chỉ nhận output, tiêu chí và nguồn cần đối chiếu.",
          why: "Subagent làm reviewer mặc định chạy cùng model hoặc model nhỏ hơn: bạn được góc nhìn mới, chứ không được câu trả lời thông minh hơn (https://code.claude.com/docs/en/best-practices#know-what-subagents-cost). Chỉ cho reviewer tool đọc, không cho tool sửa, để nó báo lỗi chứ không tự tay sửa.",
        },
        {
          t: "**Review nhiều lượt** — Mỗi request làm một việc: tìm vấn đề, đối chiếu nguồn để loại báo nhầm, gộp trùng và xếp mức độ.",
          why: "Code Review của Claude Code chạy theo bốn giai đoạn như vậy: nhiều agent tìm song song, một bước verify loại false positive, gộp trùng và xếp theo severity, rồi post lên PR (https://code.claude.com/docs/en/code-review#how-reviews-work). Lượt verify chỉ có một việc là bác các phát hiện thiếu bằng chứng, nên lọc tốt hơn so với khi gộp chung vào lượt tìm. Nối review vào pipeline xem bài Claude Code trong CI & review PR.",
        },
        {
          t: "**Giới hạn phạm vi báo** — Nói rõ mức độ nào mới cần báo, và đừng sửa mọi phát hiện.",
          why: "Docs cảnh báo reviewer được bảo tìm vấn đề thì luôn tìm ra một điều gì đó; sửa hết mọi phát hiện sẽ sinh thêm lớp abstraction và test cho ca không thể xảy ra (https://code.claude.com/docs/en/best-practices#review-against-your-spec).",
        },
      ],
    },
    {
      title: "Giảm bịa và giữ output nhất quán",
      intro: "Bịa (hallucination) là khi Claude nói điều sai hoặc không có trong tài liệu. Các guardrail bằng prompt dưới đây giảm bịa, không xoá hẳn.",
      points: [
        {
          t: "**Cho phép nói \"không biết\"** — Ghi sẵn câu Claude dùng khi thiếu thông tin, như \"Không đủ thông tin để kết luận\".",
          why: "Docs ghi cho phép thừa nhận không chắc có thể giảm mạnh thông tin sai (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Không có lối ra đó, prompt ngầm đòi một câu trả lời và Claude dễ lấp chỗ trống bằng điều đoán.",
        },
        {
          t: "**Rút claim thiếu trích dẫn** — Sau khi viết, Claude tìm trích dẫn cho từng claim và xoá claim không tìm được.",
          why: "Docs gọi đây là verify bằng citation, giúp câu trả lời kiểm lại được (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Tính năng citations của API trả trích dẫn có cấu trúc thay vì chữ tự do, xem bài File, PDF, ảnh & citations.",
        },
        {
          t: "**Chỉ dùng tài liệu được cho** — Ra lệnh rõ là chỉ dựa vào tài liệu trong prompt, không dùng kiến thức chung.",
          why: "Docs liệt kê giới hạn nguồn kiến thức là một kỹ thuật giảm bịa, và vẫn nhắc kiểm lại thông tin quan trọng vì không kỹ thuật nào loại bỏ hẳn bịa (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Lấy tài liệu từ một kho cố định qua retrieval cũng giữ câu trả lời nhất quán giữa các lần hỏi (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/increase-consistency).",
        },
        {
          t: "**Đọc code trước khi trả lời** — Trong agent coding, cấm Claude suy đoán về file chưa mở.",
          why: "Docs đưa mẫu `<investigate_before_answering>`: file được nhắc tới thì phải đọc trước khi trả lời, không khẳng định gì về code chưa xem (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#minimizing-hallucinations-in-agentic-coding).",
        },
        {
          t: "**Cố định định dạng** — Mô tả chính xác định dạng và đưa mẫu; cần JSON luôn đúng schema thì dùng structured outputs.",
          why: "Docs ghi prompt chỉ tăng khả năng đúng định dạng; muốn bảo đảm khớp schema thì dùng structured outputs (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/increase-consistency). Prefill (viết sẵn phần đầu câu trả lời ở lượt assistant cuối) bị trả lỗi 400 từ Claude 4.6 trở đi, nên đừng học mẹo đó từ tài liệu cũ. Lời mở đầu thừa thì cấm bằng chỉ dẫn trong system prompt (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#migrating-away-from-prefilled-responses). Chi tiết ở bài Structured output & JSON schema.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Trước khi chỉnh, đọc trang prompting riêng của model bạn dùng; lời dặn cho model cũ có thể phản tác dụng ở model mới.",
      why: "Trang best practices có bảng dẫn tới hướng dẫn riêng của từng model và ghi mỗi trang nói model đó khác gì (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#model-specific-guidance). Danh sách model đổi theo thời gian, nên xem lại bảng đó thay vì nhớ tên model.",
    },
    {
      t: "Prompt hỏng thì thêm thứ cụ thể: tiêu chí, ví dụ, thẻ XML. Đừng thêm lời nhấn mạnh như \"CRITICAL\", \"MUST\".",
      why: "Model mới bám system prompt sát hơn, nên lời lẽ gắt kiểu \"CRITICAL: You MUST use this tool\" viết cho model cũ nay làm model gọi tool quá đà; docs khuyên viết bình thường như \"Use this tool when...\" (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#tool-usage). Câu như \"If in doubt, use [tool]\" cũng gây gọi quá đà (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices#overthinking-and-excessive-thoroughness).",
    },
  ],
  cards: [
    ["Vì sao đặt tài liệu dài trước câu hỏi?", "Docs ghi câu hỏi đặt cuối có thể cải thiện chất lượng tới 30% với input dài, rõ nhất khi có nhiều tài liệu."],
    ["Reviewer cùng model ở phiên mới hơn gì tự review trong cùng phiên?", "Nó chỉ thấy output và tiêu chí, không thấy lập luận lúc viết. Bạn được góc nhìn mới, không được model giỏi hơn."],
    ["Cần JSON luôn đúng schema: dùng prefill hay thêm chỉ dẫn?", "Không cách nào. Dùng structured outputs; prefill trả lỗi 400 từ Claude 4.6, còn chỉ dẫn không bảo đảm."],
  ],
});
