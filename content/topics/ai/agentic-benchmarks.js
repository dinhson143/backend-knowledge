BK.topic({
  id: "agentic-benchmarks",
  track: "ai",
  section: "ai-agentic",
  title: "Đọc benchmark agent công khai",
  goal: "Đọc điểm benchmark agent: biết bài đo gì, chấm ra sao và vì sao điểm lệch",
  needs: ["ai-evals"],
  tldr: {
    t: "Điểm benchmark agent đo chung **bộ task, harness, hạ tầng, grader và cách gộp trial**, không riêng model. Chỉ so hai điểm khi năm thứ đó giống nhau; chênh vài điểm thường là nhiễu.",
    why: "Harness, còn gọi là scaffold, là phần code bọc quanh model: đưa đề, cấp tool, giới hạn số lượt. Anthropic viết rằng chấm \"một agent\" là chấm harness và model cùng làm việc (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Bài này nói cách đọc eval của người khác; cách tự dựng eval nằm ở bài \"Eval cho prompt & agent Claude\".",
  },
  story: {
    problem: "Team chọn model vì nó hơn đối thủ 3 điểm trên leaderboard, rồi thấy trên repo của mình hai model ngang nhau.",
    idea: "Tách con số thành bộ task, harness, hạ tầng, grader và cách gộp, rồi chỉ so khi các phần đó khớp nhau.",
    tradeoff: "Phải đọc tài liệu cấu hình và chạy lại trên task riêng, tốn công hơn nhìn một bảng xếp hạng.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-benchmarks.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một điểm benchmark được tạo ra thế nào\": chọn bộ task, bọc model bằng harness, chạy trong sandbox, chấm kết quả, gộp nhiều trial, công bố con số; chữ cam ghi chỗ điểm bị lệch ở từng bước.",
      source: "https://www.anthropic.com/engineering/infrastructure-noise",
    },
  ],
  sections: [
    {
      title: "Một điểm benchmark được tạo ra thế nào",
      intro: "Sáu bước khớp với số trên hình. Mỗi bước là một chỗ con số có thể đổi trong khi model vẫn giữ nguyên.",
      flow: true,
      points: [
        {
          t: "**Chọn bộ task** — mỗi task gồm đề bài, môi trường, test kiểm kết quả và thường có lời giải mẫu.",
          why: "Terminal-Bench mô tả mỗi task gồm một lời dặn bằng tiếng Anh, một script test kiểm agent đã làm xong chưa và một lời giải mẫu \"oracle\" (https://github.com/laude-institute/terminal-bench). SWE-bench có các bản Full, Lite và Verified, và OpenAI ghi rằng bản Lite đã được lọc theo hướng dễ hơn (https://openai.com/index/introducing-swe-bench-verified/). Vì vậy phiên bản bộ task là một phần của con số, và điểm trên các bản không so trực tiếp được. Đề lấy từ repo công khai có thể đã lọt vào dữ liệu train. OpenAI thấy mọi model tiên tiến họ thử đều tái tạo được bản vá gốc hoặc chi tiết đề của một số task (https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/).",
        },
        {
          t: "**Bọc model bằng harness** — harness đưa đề cho model, cấp tool và giới hạn số lượt; đổi harness là đổi điểm dù model giữ nguyên.",
          why: "OpenAI ghi điểm của GPT-4 trên SWE-bench Lite dao động từ 2,7% tới 28,3% tuỳ scaffold (https://openai.com/index/introducing-swe-bench-verified/). Anthropic kể Claude Opus 4.5 lúc đầu đạt 42% trên CORE-Bench, rồi lên 95% sau khi sửa lỗi chấm và dùng scaffold ít ràng buộc hơn (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Leaderboard SWE-bench bản bash-only giữ cố định một agent tối giản là mini-SWE-agent, nên chênh lệch trên bảng đó là chênh lệch giữa các model (https://github.com/SWE-agent/mini-swe-agent). Các bộ phận của harness nằm ở bài \"Harness agent: các bộ phận chung\".",
        },
        {
          t: "**Chạy trong sandbox** — mỗi trial, tức một lần chạy task, nằm trong container có trần tài nguyên; trần này cũng đổi điểm.",
          why: "Trần gồm CPU, RAM và thời gian. Anthropic chạy Terminal-Bench 2.0 với sáu cấu hình tài nguyên: từ trần chặt tới không giới hạn, lỗi hạ tầng giảm từ 5,8% xuống 0,5% số task và điểm tăng 6 điểm phần trăm (https://www.anthropic.com/engineering/infrastructure-noise). Phần lớn lỗi hạ tầng là pod bị kill, không liên quan tới việc agent giải task đúng hay sai. Khi cấp vượt khoảng 3 lần mức đề xuất, agent bắt đầu dùng cách tốn tài nguyên như cài dependency lớn, nên benchmark bắt đầu đo một năng lực khác.",
        },
        {
          t: "**Chấm kết quả** — grader chạy test hoặc đọc trạng thái môi trường sau trial; test quá chặt sẽ đánh trượt cả lời giải đúng.",
          why: "SWE-bench tính patch đạt khi qua cả test FAIL_TO_PASS, chứng minh lỗi đã được sửa, lẫn PASS_TO_PASS, chứng minh không làm hỏng chỗ khác; agent không thấy các test này (https://openai.com/index/introducing-swe-bench-verified/). τ-bench so trạng thái DB cuối hội thoại với trạng thái đích đã chú thích sẵn (https://arxiv.org/abs/2406.12045). OpenAI soát 138 bài trong SWE-bench Verified mà o3 hay trượt và thấy ít nhất 59,4% có test từ chối lời giải đúng (https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/). Grader CORE-Bench từng đánh trượt đáp án \"96.12\" chỉ vì đáp án chuẩn ghi \"96.124991…\" (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
        },
        {
          t: "**Gộp nhiều trial** — con số công bố có thể là pass@1, pass^k hay trung bình nhiều seed; hai chỉ số khác loại không so được.",
          why: "τ-bench báo pass^k, tức tỉ lệ task mà cả k trial đều đạt; khi bài báo ra, gpt-4o đạt dưới 50% số task và pass^8 ở miền retail còn dưới 25% (https://arxiv.org/abs/2406.12045). Bảng điểm của OpenAI trên SWE-bench Verified chạy mỗi scaffold với một seed, nên có thể khác leaderboard chính thức (https://openai.com/index/introducing-swe-bench-verified/). Terminal-Bench công bố tỉ lệ giải kèm khoảng tin cậy 95% (https://www.tbench.ai/). Cách tính pass@k và pass^k nằm ở bài \"Eval cho prompt & agent Claude\".",
        },
        {
          t: "**Đọc con số cuối** — chỉ so hai điểm khi cùng bộ task, harness, hạ tầng và cách gộp; chênh dưới 3 điểm coi là nhiễu.",
          why: "Anthropic khuyên nghi ngờ mọi khoảng chênh dưới 3 điểm phần trăm cho tới khi cấu hình được chuẩn hoá và công bố, vì dẫn trước vài điểm có thể chỉ là VM lớn hơn (https://www.anthropic.com/engineering/infrastructure-noise). Benchmark gần bão hoà còn làm một bước tiến lớn chỉ hiện ra thành vài điểm tăng nhỏ (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Ngày 23/2/2026, OpenAI ngừng báo điểm SWE-bench Verified vì cho rằng mức tăng từ 74,9% lên 80,9% trong sáu tháng phản ánh việc model đã thấy đề lúc train nhiều hơn năng lực thật (https://openai.com/index/why-we-no-longer-evaluate-swe-bench-verified/).",
        },
      ],
    },
    {
      title: "Các benchmark agent hay gặp",
      intro: "Bảng tra nhanh sáu benchmark hay xuất hiện trong thông báo ra mắt model và framework agent.",
      table: {
        head: ["Benchmark", "Đo gì", "Chấm thế nào", "Bẫy khi đọc"],
        rows: [
          {
            cells: ["SWE-bench Verified", "Sửa issue GitHub thật trong các repo Python.", "Patch phải qua test sửa lỗi và test hồi quy.", "Đề đã lọt vào dữ liệu train, nhiều test bắt lỗi oan."],
            why: "Bản Verified gồm 500 mẫu: 93 developer duyệt 1.699 mẫu và loại 68,3% vì đề chưa rõ, test bắt lỗi oan hoặc lỗi khác (https://openai.com/index/introducing-swe-bench-verified/). Trong số mẫu được duyệt, 38,3% bị đánh dấu đề chưa rõ và 61,1% có test oan; hai nhóm này chồng lên nhau. OpenAI ngừng báo điểm trên bản này từ tháng 2/2026, rồi tháng 7/2026 rút lại khuyến nghị dùng SWE-bench Pro vì ước tính khoảng 30% task của bộ đó bị hỏng (https://openai.com/index/separating-signal-from-noise-coding-evaluations/).",
          },
          {
            cells: ["Terminal-Bench", "Việc end-to-end trong terminal, như build kernel Linux hay train model ML.", "Script test của từng task kiểm việc đã xong.", "Điểm đổi theo tài nguyên sandbox cấp cho agent."],
            why: "Hai ví dụ task trong ô lấy từ bài viết của Anthropic (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Khi soát bộ này, Anthropic thấy task không nêu đường dẫn file khiến agent trượt dù không làm gì sai. Mức chênh 6 điểm phần trăm do tài nguyên sandbox được đo trên Terminal-Bench 2.0 (https://www.anthropic.com/engineering/infrastructure-noise).",
          },
          {
            cells: ["τ-bench", "Agent hỗ trợ khách qua nhiều lượt, theo chính sách của từng miền.", "So trạng thái DB cuối với trạng thái đích.", "Báo pass^k, nên không so trực tiếp với pass@1."],
            why: "Người dùng trong τ-bench do một LLM đóng vai, còn agent được cấp tool API cùng văn bản chính sách của miền, ví dụ retail (https://arxiv.org/abs/2406.12045). Anthropic kể một task đặt vé máy bay của τ2-bench mà Claude Opus 4.5 bị chấm trượt vì tìm ra lỗ hổng chính sách, dù kết quả lại tốt hơn cho người dùng (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
          },
          {
            cells: ["GAIA", "Câu hỏi cho trợ lý tổng quát, cần nhiều bước và nhiều tool.", "So gần khớp với một đáp án đúng duy nhất.", "Câu hỏi đã công khai nên có thể lọt vào dữ liệu train."],
            why: "GAIA có 466 câu hỏi; đáp án của 300 câu được giữ lại để chạy leaderboard (https://arxiv.org/abs/2311.12983). Mức 1 cần tối đa một tool và không quá 5 bước, mức 2 khoảng 5 tới 10 bước, mức 3 cần chuỗi hành động dài tuỳ ý (https://arxiv.org/html/2311.12983). Khi bài báo ra, người trả lời đạt 92% còn GPT-4 có plugin đạt 15%.",
          },
          {
            cells: ["WebArena, OSWorld", "Thao tác trên website (WebArena) hoặc trên cả hệ điều hành (OSWorld).", "Script kiểm trạng thái trang, file hay dữ liệu sau khi chạy.", "Khoảng cách với người chỉ đo trên bộ task đó, không phải việc của bạn."],
            why: "Khi ra mắt, agent GPT-4 tốt nhất đạt 14,41% trên WebArena so với 78,24% của người (https://arxiv.org/abs/2307.13854); model tốt nhất đạt 12,24% trên OSWorld so với hơn 72,36% của người (https://arxiv.org/abs/2404.07972). Chi tiết hai bộ này nằm ở bài \"Agent dùng máy tính & trình duyệt\".",
          },
          {
            cells: ["AgentDojo", "Agent làm task thật trong khi dữ liệu tool trả về chứa prompt injection.", "Hàm kiểm trạng thái môi trường: task xong chưa, kẻ tấn công đạt chưa.", "Điểm cao chỉ nói về các kiểu tấn công có trong bộ."],
            why: "Bài báo ghi rằng model tiên tiến hỏng nhiều task ngay cả khi không bị tấn công (https://arxiv.org/abs/2406.13352). Các kiểu tấn công hiện có phá được một số tính chất bảo mật, chứ không phải tất cả. Cách dùng AgentDojo trong một vòng red-team nằm ở bài \"Red-team agent trước khi ra mắt\".",
          },
        ],
      },
    },
    {
      title: "Từ benchmark công khai sang eval của riêng mình",
      points: [
        {
          t: "**Dùng benchmark để lọc sơ bộ** — chọn benchmark có task gần việc của bạn nhất, rồi chỉ giữ vài model hay framework để thử tiếp.",
          why: "Anthropic viết rằng họ không tin điểm eval theo bề ngoài cho tới khi có người đào vào chi tiết của eval đó (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Benchmark công khai đo việc của người khác bằng harness của người khác, nên nó chỉ thu hẹp danh sách, không chọn thay bạn.",
        },
        {
          t: "**Chạy lại bằng harness thật** — đo trên task của bạn, với đúng prompt, tool và cấu hình hạ tầng sẽ chạy production.",
          why: "Anthropic thấy riêng cấu hình hạ tầng đã có thể đổi điểm nhiều hơn khoảng cách mà leaderboard dùng để xếp hạng model (https://www.anthropic.com/engineering/infrastructure-noise). Cách viết task, grader và chạy nhiều trial nằm ở bài \"Eval cho prompt & agent Claude\".",
        },
        {
          t: "**Ghi cấu hình khi báo điểm** — ghi phiên bản bộ task, harness, tài nguyên, số trial và chỉ số đã dùng.",
          why: "Anthropic khuyên coi cấu hình tài nguyên là một biến của thí nghiệm, ghi chép kỹ như định dạng prompt hay temperature, và chạy eval vào nhiều thời điểm, nhiều ngày để trung hoà nhiễu (https://www.anthropic.com/engineering/infrastructure-noise). Thiếu những thông tin này, chính team bạn cũng không so được điểm tháng này với tháng trước.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Model A hơn model B vài điểm thì hỏi trước: hai bên có cùng harness, tài nguyên và phiên bản bộ task không?",
      why: "Chỉ riêng tài nguyên sandbox đã làm điểm Terminal-Bench 2.0 chênh 6 điểm phần trăm (https://www.anthropic.com/engineering/infrastructure-noise).",
    },
    {
      t: "Cần agent đúng ở mọi lần chạy thì đọc pass^k; điểm pass@1 cao vẫn có thể đi kèm agent hỏng thường xuyên.",
      why: "Trên τ-bench, gpt-4o đạt dưới 50% số task nhưng pass^8 ở miền retail còn dưới 25%, tức agent thiếu ổn định giữa các lần chạy (https://arxiv.org/abs/2406.12045).",
    },
  ],
  cards: [
    [
      "Vì sao cùng một model lại có hai điểm SWE-bench khác nhau?",
      "Điểm đo cả harness lẫn model; scaffold, phiên bản bộ task, tài nguyên sandbox và số seed khác nhau đều làm điểm lệch.",
    ],
    [
      "SWE-bench chấm một patch thế nào?",
      "Chạy test FAIL_TO_PASS để xác nhận lỗi đã được sửa và PASS_TO_PASS để xác nhận không hỏng chỗ khác.",
    ],
    [
      "Vì sao OpenAI ngừng báo điểm SWE-bench Verified?",
      "Nhiều test từ chối lời giải đúng, và model đã thấy đề lúc train nên điểm tăng không còn phản ánh năng lực thật.",
    ],
  ],
});
