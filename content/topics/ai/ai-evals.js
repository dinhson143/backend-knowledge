BK.topic({
  id: "ai-evals",
  track: "ai",
  section: "ai-agents",
  title: "Eval cho prompt & agent Claude",
  goal: "Viết tiêu chí, task và grader để đo một prompt hay agent Claude qua nhiều trial",
  needs: ["ai-agent-patterns", "llm-eval-observability"],
  tldr: {
    t: "Viết **tiêu chí thành công** trước khi viết prompt. Với agent, chấm **outcome** trong môi trường sạch, chạy nhiều trial và báo **pass^k** khi người dùng cần agent ổn định.",
    why: "Outcome là trạng thái cuối của môi trường sau một trial, ví dụ đơn đặt chỗ có thật trong DB hay không, chứ không phải lời agent nói (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Output của model đổi giữa các lần chạy, nên một trial không đủ để kết luận. Vòng eval chung cho mọi app LLM, gồm cổng CI và trace, nằm ở bài \"Eval & tracing cho app LLM\"; bài này chỉ đi sâu phần riêng của Claude và agent.",
  },
  story: {
    problem: "Agent hoàn tiền nói \"đã hoàn tiền xong\" trong 9 trên 10 lần thử, nhưng DB chỉ có 6 bản ghi hoàn tiền thật.",
    idea: "Chấm trạng thái DB sau mỗi trial, chạy mỗi task nhiều lần, rồi đọc transcript của các lần trượt.",
    tradeoff: "Phải dựng lại môi trường cho từng trial và trả thêm token cho nhiều trial cùng model grader.",
  },
  diagrams: [
    {
      src: "content/svg/ai-evals.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một lần chạy eval cho agent\": task có tiêu chí, môi trường sạch, trial để lại transcript và outcome, grader chấm, tổng hợp k trial, đọc transcript, sửa rồi chạy lại.",
      source: "https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents",
    },
  ],
  sections: [
    {
      title: "Một lần chạy eval cho agent",
      intro: "Bảy bước khớp với số trên hình. Eval harness là hạ tầng chạy cả vòng này; agent harness là phần biến model thành agent và chính là thứ bị chấm.",
      flow: true,
      points: [
        {
          t: "**Viết task có tiêu chí đạt** — mỗi task gồm input, tool được dùng, tiêu chí đạt rõ ràng và một lời giải mẫu.",
          why: "Anthropic định nghĩa task là một bài test có input và tiêu chí thành công xác định; task tốt là task mà hai chuyên gia đọc độc lập cùng ra kết luận đạt hay trượt (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Lời giải mẫu chứng minh task giải được, và cho grader một mốc để so.",
        },
        {
          t: "**Dựng môi trường sạch** — harness tạo môi trường mới cho mỗi trial, không giữ file, cache hay lịch sử của lần trước.",
          why: "Trạng thái dùng chung làm các trial hỏng cùng lúc vì lỗi hạ tầng, hoặc làm điểm cao giả (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Anthropic kể có lần Claude được lợi không công bằng vì đọc git history do các trial trước để lại.",
        },
        {
          t: "**Chạy trial** — agent harness cùng model làm task, gọi tool và thay đổi môi trường như khi chạy thật.",
          why: "Chấm \"một agent\" là chấm cả harness lẫn model, vì harness quyết định input, cách điều phối tool call và cách trả kết quả (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Đổi system prompt, tool hay giới hạn số lượt là đổi thứ đang bị đo, nên phải chạy lại cả bộ.",
        },
        {
          t: "**Ghi transcript và outcome** — transcript là bản ghi đầy đủ các bước; outcome là trạng thái cuối của môi trường.",
          why: "Transcript, còn gọi là trace hay trajectory, gồm output, tool call, suy luận và kết quả trung gian (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Hai thứ trả lời hai câu hỏi khác nhau: outcome cho biết việc có xong không, transcript cho biết vì sao.",
        },
        {
          t: "**Chấm bằng grader** — code kiểm outcome khi kiểm được bằng luật; model chấm theo rubric phần cần phán đoán; người hiệu chỉnh model grader.",
          why: "Một task có thể có nhiều grader; điểm gộp theo kiểu weighted (tổng điểm phải vượt ngưỡng), binary (mọi grader phải đạt) hoặc kết hợp (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Task nhiều phần nên có điểm từng phần: agent xác minh được khách rồi mới hỏng ở bước hoàn tiền vẫn tốt hơn agent hỏng ngay từ đầu.",
        },
        {
          t: "**Tổng hợp k trial** — chạy mỗi task k lần rồi báo pass@k hoặc pass^k tuỳ người dùng cần gì.",
          why: "Trial là một lần thử làm task; cần nhiều trial vì output đổi giữa các lần chạy (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Cách tính và cách chọn hai chỉ số nằm ở bảng \"pass@k hay pass^k\" trong bài này.",
        },
        {
          t: "**Đọc transcript rồi sửa** — xem các lần trượt để biết lỗi ở agent, ở grader hay ở task, rồi sửa đúng chỗ đó.",
          why: "Anthropic viết rằng lần trượt phải \"công bằng\": đọc là thấy agent sai gì và vì sao (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Nếu grader chấm oan, task mơ hồ hay harness bó tay model, hãy sửa eval trước khi sửa agent.",
        },
      ],
    },
    {
      title: "Viết tiêu chí thành công trước",
      intro: "Tài liệu Claude yêu cầu đặt tiêu chí trước khi viết test. Tiêu chí tốt có bốn tính chất dưới đây.",
      table: {
        head: ["Tính chất", "Nghĩa", "Ví dụ"],
        rows: [
          {
            cells: ["Specific", "Nói rõ muốn đạt điều gì.", "\"Phân loại cảm xúc chính xác\" thay vì \"chạy tốt\"."],
            why: "Mục tiêu mơ hồ không chọn được cách chấm, nên mọi kết quả đều \"có vẻ ổn\" (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).",
          },
          {
            cells: ["Measurable", "Đo bằng số, hoặc bằng thang định tính dùng nhất quán.", "F1 ít nhất 0,85 trên tập test giữ riêng."],
            why: "Thang định tính như Likert 1–5 vẫn đo được nếu được áp nhất quán và đi kèm chỉ số định lượng (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).",
          },
          {
            cells: ["Achievable", "Mục tiêu dựa trên benchmark, thử nghiệm trước hoặc ý kiến chuyên gia.", "Không đặt mức mà model hiện tại không thể đạt."],
            why: "Mục tiêu bất khả thi làm eval luôn đỏ, nên team không phân biệt được thay đổi tốt với thay đổi xấu (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).",
          },
          {
            cells: ["Relevant", "Gắn với mục đích của ứng dụng và nhu cầu người dùng.", "App y tế cần độ chính xác cao hơn chatbot hỏi đáp."],
            why: "Tài liệu nhấn mạnh hầu hết ứng dụng cần đo nhiều chiều cùng lúc, ví dụ độ chính xác, tỷ lệ output không độc hại và latency, mỗi chiều một ngưỡng riêng (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests).",
          },
        ],
      },
    },
    {
      title: "Sinh và giữ bộ task",
      points: [
        {
          t: "**Bắt đầu từ lỗi thật** — biến những gì team đang kiểm bằng tay và lỗi người dùng báo thành task.",
          why: "Anthropic khuyên bắt đầu sớm với vài chục task đơn giản lấy từ lỗi thật, thay vì chờ có bộ lớn (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Task lấy từ lỗi thật đo đúng thứ người dùng gặp.",
        },
        {
          t: "**Nhờ Claude sinh thêm ca** — đưa một bộ ca mẫu viết tay rồi để Claude sinh thêm ca cùng dạng, kể cả edge case.",
          why: "Tài liệu gợi ý dùng Claude để sinh thêm từ bộ ca nền, vì viết tay hàng trăm ca rất khó (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests). Bộ ca nên giống phân bố thật và có input lạc đề, quá dài, độc hại hay mơ hồ; vẫn cần người duyệt ca sinh ra.",
        },
        {
          t: "**Cân bằng ca nên, ca cấm** — mỗi hành vi cần cả ca phải xảy ra lẫn ca không được xảy ra.",
          why: "Nếu chỉ kiểm agent có tìm kiếm khi cần không, bạn có thể tối ưu ra một agent tìm kiếm gần như mọi lúc (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Ca \"không nên\" chặn kiểu tối ưu lệch một phía đó.",
        },
        {
          t: "**Ưu tiên nhiều ca tự động** — nhiều ca chấm tự động, tín hiệu hơi yếu, tốt hơn ít ca chấm tay.",
          why: "Đây là một trong ba nguyên tắc thiết kế eval của tài liệu Claude, cùng với bám sát việc thật và tự động hoá khi có thể (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests). Hãy đặt câu hỏi sao cho chấm được bằng code, ví dụ trắc nghiệm hay nhãn cố định.",
        },
      ],
    },
    {
      title: "Chấm gì cho từng loại agent",
      intro: "Bảng gom cách chấm Anthropic mô tả cho bốn loại agent hay gặp. Ưu tiên chấm outcome; chỉ ràng buộc transcript khi quy tắc thật sự bắt buộc.",
      table: {
        head: ["Loại agent", "Chấm outcome bằng", "Chấm thêm"],
        rows: [
          {
            cells: ["Coding agent", "Unit test chạy trên code agent sửa.", "Rubric chất lượng code, phân tích tĩnh, tool call quan trọng."],
            why: "Code chạy được hay không là câu hỏi kiểm bằng test, nên grader tất định là chính. SWE-bench Verified và Terminal-Bench chấm theo kiểu này (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
          },
          {
            cells: ["Agent hội thoại", "Kiểm trạng thái: ticket đã đóng, đơn đã hoàn tiền.", "Giới hạn số lượt trong transcript, rubric về giọng điệu."],
            why: "Thành công ở đây có nhiều chiều, và eval nhiều lượt thường cần một LLM thứ hai đóng vai người dùng; τ-Bench là ví dụ (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
          },
          {
            cells: ["Research agent", "So khớp chính xác khi câu hỏi có đáp án khách quan.", "Groundedness, độ phủ ý chính, chất lượng nguồn."],
            why: "Groundedness kiểm mỗi khẳng định có nguồn đỡ không; rubric kiểu này cần hiệu chỉnh thường xuyên với chuyên gia (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
          },
          {
            cells: ["Computer use agent", "URL, trạng thái trang và dữ liệu phía backend.", "Kiểm thao tác đã thật sự đổi dữ liệu."],
            why: "Màn hình hiện \"đặt hàng thành công\" chưa chắc đơn đã có trong backend, nên WebArena và OSWorld kiểm cả trạng thái phía sau (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
          },
        ],
      },
    },
    {
      title: "pass@k hay pass^k",
      intro: "Hai chỉ số cùng tính từ k trial của một task nhưng trả lời hai câu hỏi khác nhau. Ví dụ dưới giả sử mỗi trial đạt 75%.",
      table: {
        head: ["Chỉ số", "Nghĩa", "Với 3 trial", "Chọn khi"],
        rows: [
          {
            cells: ["pass@k", "Ít nhất một trong k trial đạt.", "Khoảng 98%, tăng khi k tăng.", "Chỉ cần một lần đúng, ví dụ người dùng chọn một trong vài bản code."],
            why: "Con số 98% là phép tính 1 − 0,25³ với giả định các trial độc lập. Bài của Anthropic chỉ định nghĩa pass@k và ví dụ \"50% pass@1\" là đạt một nửa số task ngay lần đầu (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
          },
          {
            cells: ["pass^k", "Cả k trial đều đạt.", "Khoảng 42%, giảm khi k tăng.", "Agent phục vụ khách, mỗi lần chạy đều phải đúng."],
            why: "Bài viết lấy đúng ví dụ này: tỷ lệ đạt mỗi trial 75% thì xác suất đạt cả ba trial là 0,75³ ≈ 42% (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Cùng một agent, pass@3 đẹp còn pass^3 cho thấy cứ hơn một nửa số khách sẽ gặp ít nhất một lần lỗi.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: model grader có rubric",
      intro: "Dựa trên mẫu của tài liệu Claude, có thêm nhãn Unknown. Mẫu gốc coi output không khớp là `incorrect`; bản này báo lỗi để lỗi grader không thành lỗi agent.",
      code: {
        lang: "python",
        lines: [
          "import anthropic",
          "",
          "client = anthropic.Anthropic()",
          ["GRADER_MODEL = \"claude-opus-5-5\"", "tên model đổi theo thời gian; tra bằng Models API"],
          "",
          "def grade(answer: str, rubric: str) -> str:",
          "    prompt = f\"\"\"Chấm câu trả lời theo rubric.",
          "<rubric>{rubric}</rubric>",
          ["<answer>{answer}</answer>", "tách phần bị chấm khỏi lời dặn"],
          ["Thiếu thông tin để chấm thì trả Unknown.", "lối thoát, tránh grader đoán bừa"],
          "Trả correct, incorrect hoặc Unknown trong thẻ <result>.\"\"\"",
          "    msg = client.messages.create(",
          "        model=GRADER_MODEL,",
          "        max_tokens=2048,",
          "        messages=[{\"role\": \"user\", \"content\": prompt}],",
          "    )",
          "    text = next(b.text for b in msg.content if b.type == \"text\")",
          "    for label in (\"correct\", \"incorrect\", \"Unknown\"):",
          "        if f\"<result>{label}</result>\" in text:",
          "            return label",
          ["    raise ValueError(f\"Grader trả nhãn lạ: {text}\")", "báo lỗi ngay, không ngầm tính là trượt"],
        ],
      },
      points: [
        {
          t: "**Grader dùng model khác** — tài liệu coi việc chấm bằng model khác với model sinh câu trả lời là thực hành tốt nói chung.",
          why: "Mẫu code trong tài liệu ghi rõ khuyến nghị này (https://platform.claude.com/docs/en/test-and-evaluate/develop-tests). Tài liệu cũng khuyên bật thinking cho model grader để nó suy luận trước khi cho điểm, nhất là khi tiêu chí cần phán đoán phức tạp.",
        },
        {
          t: "**Mỗi chiều một judge** — chấm giọng điệu, độ đúng và độ đầy đủ bằng các lần gọi grader riêng.",
          why: "Anthropic khuyên chấm mỗi chiều bằng một LLM judge tách biệt thay vì một judge chấm tất cả (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Judge gộp nhiều chiều cho ra một điểm khó biết chiều nào kéo điểm xuống.",
        },
      ],
    },
    {
      title: "Outcome grader trong Claude Managed Agents",
      intro: "Đây là vòng chấm và sửa ngay trong session đang chạy, không phải bộ eval offline. Tính năng đang beta, cần header `managed-agents-2026-04-01`.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"events\": [{",
          ["    \"type\": \"user.define_outcome\",", "gửi tới /v1/sessions/{id}/events; agent bắt đầu làm ngay"],
          "    \"description\": \"Lập báo cáo doanh thu quý dạng .xlsx\",",
          ["    \"rubric\": { \"type\": \"text\", \"content\": \"# Rubric\\n- Có cột doanh thu dạng số\\n...\" },", "hoặc { \"type\": \"file\", \"file_id\": ... }"],
          ["    \"max_iterations\": 5", "tuỳ chọn: mặc định 3, tối đa 20"],
          "  }]",
          "}",
        ],
      },
      table: {
        head: ["`result`", "Nghĩa", "Sau đó"],
        rows: [
          {
            cells: ["`satisfied`", "Artifact đạt rubric.", "Session chuyển sang `idle`."],
            why: "Grader do harness tự cấp, dùng context window riêng để không bị ảnh hưởng bởi cách agent đã làm, và trả lời giải thích tiêu chí nào đạt hay trượt (https://platform.claude.com/docs/en/managed-agents/define-outcomes).",
          },
          {
            cells: ["`needs_revision`", "Còn tiêu chí chưa đạt.", "Agent nhận phản hồi và làm vòng sửa mới."],
            why: "Mỗi vòng chấm phát sự kiện `span.outcome_evaluation_start` và `span.outcome_evaluation_end`; trường `iteration` đếm từ 0 (https://platform.claude.com/docs/en/managed-agents/define-outcomes).",
          },
          {
            cells: ["`max_iterations_reached`", "Hết số vòng cho phép mà chưa đạt.", "Agent trả lời xác nhận một lượt cuối, không chấm thêm, rồi `idle`."],
            why: "Giới hạn vòng chặn agent sửa mãi một artifact không đạt được (https://platform.claude.com/docs/en/managed-agents/define-outcomes).",
          },
          {
            cells: ["`failed`", "Rubric không áp được cho sản phẩm.", "Session chuyển sang `idle`."],
            why: "Ví dụ tài liệu nêu là `description` và rubric mâu thuẫn nhau (https://platform.claude.com/docs/en/managed-agents/define-outcomes).",
          },
          {
            cells: ["`interrupted`", "Có `user.interrupt` khi outcome đang chạy.", "Có thể định nghĩa outcome mới."],
            why: "Mỗi lúc chỉ có một outcome; muốn nối tiếp thì gửi `user.define_outcome` mới sau sự kiện `span.outcome_evaluation_end` cuối của outcome trước (https://platform.claude.com/docs/en/managed-agents/define-outcomes). Session, environment và luồng sự kiện nói chung nằm ở bài \"Claude Managed Agents\".",
          },
        ],
      },
      points: [
        {
          t: "**Rubric gồm tiêu chí kiểm được** — viết \"CSV có cột giá dạng số\", không viết \"dữ liệu trông ổn\".",
          why: "Grader chấm từng tiêu chí độc lập, nên tiêu chí mơ hồ cho kết quả nhiễu (https://platform.claude.com/docs/en/managed-agents/define-outcomes). Chưa có rubric thì đưa Claude một artifact tốt đã biết, nhờ phân tích vì sao nó tốt, rồi biến phân tích đó thành rubric.",
        },
      ],
    },
    {
      title: "Bẫy riêng của eval agent",
      points: [
        {
          t: "**0% đạt thường là task hỏng** — qua nhiều trial mà không lần nào đạt thì kiểm lại task và grader trước khi kết luận agent kém.",
          why: "Anthropic viết rằng tỷ lệ đạt 0% qua nhiều trial, ví dụ 0% pass@100, thường là dấu hiệu task hỏng chứ không phải agent bất lực (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Lời giải mẫu ở bước viết task giúp loại trừ khả năng này.",
        },
        {
          t: "**Capability eval tốt nghiệp thành regression** — task năng lực đã đạt cao chuyển sang bộ hồi quy chạy liên tục.",
          why: "Capability eval bắt đầu ở tỷ lệ đạt thấp để có chỗ leo; khi đạt cao, nó \"tốt nghiệp\" thành regression suite để bắt agent tụt lùi (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Cổng CI dùng bộ hồi quy nằm ở bài \"Eval & tracing cho app LLM\".",
        },
        {
          t: "**Eval bão hoà mất tín hiệu** — agent đạt mọi task giải được thì cần thêm task khó hơn.",
          why: "Khi bão hoà, một bước tiến lớn về năng lực chỉ hiện ra thành vài điểm tăng nhỏ, nên điểm không còn dẫn đường cho việc cải thiện (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
        },
        {
          t: "**Viết eval trước, sửa agent sau** — mô tả năng lực mới bằng task trước, rồi mới sửa agent cho tới khi đạt.",
          why: "Anthropic gọi đây là eval-driven development và khuyên giao rõ người chịu trách nhiệm duy trì bộ eval lâu dài (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Bộ eval không có chủ sẽ lệch dần khỏi cách người dùng thật dùng agent.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đề tả cảnh \"agent báo xong nhưng dữ liệu không đổi\" thì chọn chấm outcome trong môi trường, không chọn siết prompt.",
      why: "Outcome là trạng thái cuối của môi trường, nên grader kiểm DB hay file bắt được trường hợp agent nói sai về việc mình đã làm (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
    },
    {
      t: "Đo agent nhiều chiều thì tách mỗi chiều một grader, rồi chọn gộp weighted hay binary theo yêu cầu.",
      why: "Binary hợp khi mọi chiều đều bắt buộc, như vừa đúng chính sách vừa không lộ dữ liệu; weighted hợp khi điểm cao ở chiều này bù được chiều kia (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
    },
  ],
  cards: [
    [
      "Mỗi trial đạt 80%, chạy 2 trial. pass^2 bằng bao nhiêu?",
      "0,8² = 0,64, tức 64%: xác suất cả hai trial cùng đạt, giả sử các trial độc lập.",
    ],
    [
      "Vì sao mỗi trial phải bắt đầu từ môi trường sạch?",
      "Trạng thái sót lại làm các trial hỏng cùng lúc hoặc làm điểm cao giả, như Claude đọc git history của trial trước.",
    ],
    [
      "Outcome grader của Managed Agents trả `failed` khi nào?",
      "Khi rubric không áp được cho sản phẩm, ví dụ `description` và rubric mâu thuẫn nhau.",
    ],
  ],
});
