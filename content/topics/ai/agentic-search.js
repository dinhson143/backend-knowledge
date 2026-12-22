BK.topic({
  id: "agentic-search",
  track: "ai",
  section: "ai-agentic",
  title: "Tìm kiếm lúc chạy: ToT, best-of-N",
  goal: "Chọn cách tiêu thêm lượt gọi model lúc chạy để đổi lấy độ đúng, và biết lúc nào không đáng",
  needs: ["agentic-reasoning-loops"],
  tldr: {
    t: "**Tìm kiếm lúc chạy** (test-time search) sinh nhiều lời giải rồi để bộ chấm chọn. Nó chỉ có lợi khi bộ chấm đáng tin: test chạy được, hoặc đáp án so khớp được.",
    why: "Thêm mẫu làm tăng khả năng có ít nhất một lời giải đúng, nhưng chọn ra lời giải đó là việc của bộ chấm. Large Language Monkeys thấy ở bài có verifier tự động, như patch được test kiểm, tỉ lệ giải tăng đều theo số mẫu. Ở bài không có verifier, bỏ phiếu đa số và reward model chững lại sau vài trăm mẫu (https://arxiv.org/abs/2407.21787).",
  },
  story: {
    problem: "Một lần gọi model giải sai bài nhiều bước vì lệch hướng từ bước đầu và không có cách quay lại.",
    idea: "Tiêu thêm lượt gọi: sinh nhiều nhánh, chấm từng nhánh, giữ nhánh tốt và bỏ nhánh hỏng.",
    tradeoff: "Chi phí và độ trễ tăng theo số nhánh, còn kết quả không bao giờ tốt hơn bộ chấm.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-search.svg",
      caption: "Sáu bước đánh số khớp mục \"Một lượt Tree of Thoughts\": chia bài thành bước, sinh ứng viên, chấm từng trạng thái, cắt nhánh kém, đi sâu rồi quay lui khi gặp ngõ cụt, kiểm đáp án cuối bằng verifier.",
      source: "https://arxiv.org/abs/2305.10601",
    },
  ],
  sections: [
    {
      title: "Một lượt Tree of Thoughts",
      intro: "Tree of Thoughts (ToT) biến lời giải thành cây các bước trung gian. Sáu bước khớp số trên sơ đồ, ví dụ lấy từ bài báo gốc.",
      flow: true,
      points: [
        {
          t: "**Chia bài thành bước** — mỗi node của cây là một thought: một đoạn lời giải trung gian đủ nhỏ để chấm được.",
          why: "Kích cỡ thought tuỳ bài: vài chữ với ô chữ, một phương trình với Game of 24, một dàn ý với bài viết (https://arxiv.org/abs/2305.10601). Game of 24 cho bốn số và yêu cầu dùng mỗi số đúng một lần với cộng, trừ, nhân, chia để ra 24. Thought quá lớn thì khó sinh nhiều phương án khác nhau; quá nhỏ thì bộ chấm không đủ thông tin để phân biệt tốt xấu.",
        },
        {
          t: "**Sinh ứng viên** — từ trạng thái hiện tại, model sinh vài thought kế tiếp, mỗi thought mở một nhánh.",
          why: "Bài báo có hai cách: lấy mẫu độc lập nhiều lần (sample) khi không gian ý rộng như đoạn văn (https://arxiv.org/abs/2305.10601). Khi không gian hẹp, một prompt đề xuất nhiều bước cùng lúc (propose) để các ứng viên không trùng nhau. Khi thay GPT-4 bằng GPT-3.5, Game of 24 chỉ còn 19%, và tác giả cho rằng nút thắt chủ yếu nằm ở bước sinh này.",
        },
        {
          t: "**Chấm từng trạng thái** — bộ chấm ước lượng mỗi nhánh còn dẫn được tới lời giải hay không.",
          why: "ToT dùng chính model làm bộ chấm: hoặc gán cho từng trạng thái nhãn sure/maybe/impossible hay một điểm số (value), hoặc để model chọn trạng thái hứa hẹn nhất trong các ứng viên (vote). Ở Game of 24, mỗi ứng viên được chấm ba lần để giảm nhiễu (https://arxiv.org/abs/2305.10601). Điểm này chỉ là heuristic: chấm sai thì cây cắt mất nhánh đúng.",
        },
        {
          t: "**Cắt nhánh kém** — chỉ những nhánh điểm cao được đi tiếp, các nhánh còn lại bị bỏ.",
          why: "Với BFS, mỗi tầng giữ b trạng thái tốt nhất; với DFS, nhánh có điểm dưới ngưỡng bị cắt (https://arxiv.org/abs/2305.10601). b là nút chỉnh chi phí: ở Game of 24, giữ một nhánh (b=1) đạt 45%, giữ năm nhánh (b=5) đạt 74%.",
        },
        {
          t: "**Đi sâu và quay lui** — DFS đi tiếp nhánh tốt nhất; gặp ngõ cụt thì lùi về node cha và thử nhánh kế.",
          why: "Chuỗi suy luận một mạch (chain-of-thought) không quay lui được: lỡ sai bước đầu thì cả lời giải sai theo. Vì vậy GPT-4 với chain-of-thought chỉ giải 4% bài Game of 24, còn ToT giải 74%; lấy 100 mẫu chain-of-thought rồi chọn mẫu tốt nhất cũng chỉ đạt 49% (https://arxiv.org/abs/2305.10601).",
        },
        {
          t: "**Kiểm đáp án cuối** — tới trạng thái cuối, kiểm đáp án bằng một phép kiểm chắc chắn rồi mới trả về.",
          why: "Điểm của bộ chấm giữa chừng chỉ là ước lượng, nên bước cuối cần phép kiểm chắc chắn nếu bài cho phép. Với Game of 24 là tính lại biểu thức xem có ra 24 không; với code là chạy test. Cách dựng bộ kiểm và chặn agent lách bộ kiểm nằm ở bài \"Vòng kiểm chứng và reward hacking\".",
        },
      ],
    },
    {
      title: "Bốn cách tiêu thêm compute lúc chạy",
      intro: "Xếp từ đơn giản tới phức tạp. Chọn theo thứ bạn chấm được: chỉ đáp án cuối, cả lời giải, hay từng bước giữa chừng.",
      table: {
        head: ["Cách", "Làm gì", "Cần bộ chấm", "Hợp khi"],
        rows: [
          {
            cells: ["Self-consistency", "Lấy nhiều chuỗi suy luận, chọn đáp án xuất hiện nhiều nhất.", "Không cần; bỏ phiếu đa số trên đáp án cuối.", "Đáp án thuộc tập cố định, như con số hay lựa chọn."],
            why: "Bài gốc lấy 40 mẫu cho mỗi câu và cải thiện 17,9% trên GSM8K so với giải một lần (https://arxiv.org/abs/2203.11171). Cân phiếu theo xác suất của model không tốt hơn bỏ phiếu thường, vì model gán xác suất gần giống nhau cho các lời giải. Tác giả khuyên bắt đầu với 5 hoặc 10 mẫu vì phần lớn lợi ích đến sớm rồi chững lại. Văn bản mở chưa dùng được nếu chưa có thước đo hai câu trả lời \"giống nhau\".",
          },
          {
            cells: ["Best-of-N có verifier", "Sinh N lời giải, để bộ chấm cho điểm, lấy lời giải điểm cao nhất.", "Có: test, phép so đáp án, hoặc reward model đã huấn luyện.", "Kiểm được lời giải tự động, như code có test."],
            why: "Verifier là bộ kiểm độ đúng của một lời giải; reward model là model được huấn luyện để cho điểm lời giải. Cobbe và cộng sự huấn luyện một verifier chấm lời giải toán và thấy chọn theo verifier cải thiện rõ trên GSM8K (https://arxiv.org/abs/2110.14168). OpenAI báo o1 đạt 74% đề AIME 2024 với một mẫu, 83% khi bỏ phiếu trên 64 mẫu và 93% khi xếp hạng 1.000 mẫu bằng một hàm chấm đã học (https://openai.com/index/learning-to-reason-with-llms/).",
          },
          {
            cells: ["Tree of Thoughts", "Mở cây các bước trung gian, chấm từng trạng thái, cắt và quay lui.", "Model tự chấm từng trạng thái dở dang.", "Bài cần nhìn trước hoặc phải bỏ bước sai sớm, như câu đố."],
            why: "Bài báo ước tính ToT cần từ 5 tới 100 lần số token sinh so với chain-of-thought, tuỳ prompt và cấu hình tìm kiếm (https://arxiv.org/abs/2305.10601). Tác giả cũng nói tìm kiếm có chủ đích có thể thừa với việc model đã làm tốt, và nghiên cứu chỉ thử ba loại bài khá đơn giản.",
          },
          {
            cells: ["LATS", "Chạy Monte Carlo Tree Search trên các hành động của agent trong môi trường.", "Model chấm, cộng điểm self-consistency và kết quả từ môi trường.", "Môi trường quay lại được trạng thái cũ, như sandbox."],
            why: "LATS (Language Agent Tree Search) chọn node bằng công thức UCT, cân giữa nhánh điểm cao và nhánh ít được thử (https://arxiv.org/abs/2310.04406). Sau đó nó mở n hành động, chạy chúng trong môi trường rồi cập nhật điểm ngược lên cây. Nhánh thất bại sinh một đoạn tự nhận xét lưu vào bộ nhớ cho lần thử sau; cơ chế này nằm ở bài \"Vòng suy luận: ReAct, plan, reflect\". Bài báo đạt 92,7% pass@1 trên HumanEval với GPT-4, và tự nhận LATS tốn hơn ReAct hay Reflexion.",
          },
        ],
      },
    },
    {
      title: "Bộ chấm và môi trường đặt giới hạn",
      points: [
        {
          t: "**Sinh trúng khác chọn trúng** — thêm mẫu làm tăng khả năng có một lời giải đúng, nhưng chỉ có ích khi bộ chấm nhận ra nó.",
          why: "Large Language Monkeys gọi tỉ lệ bài có ít nhất một mẫu đúng là coverage, và thấy nó tăng gần log-tuyến tính qua bốn bậc độ lớn của số mẫu (https://arxiv.org/abs/2407.21787). Trên SWE-bench Lite, nơi test tự kiểm được patch, tỉ lệ giải tăng từ 15,9% với một mẫu lên 56% với 250 mẫu. Khi không có verifier tự động, phần coverage tăng thêm phần lớn bị phí vì không chọn ra được.",
        },
        {
          t: "**Chấm theo từng bước** — reward model chấm từng bước (process reward model, PRM) dẫn đường cho tìm kiếm tốt hơn model chỉ chấm đáp án.",
          why: "OpenAI so hai cách giám sát trên bộ đề MATH: chấm từng bước vượt rõ chấm kết quả, và reward model tốt nhất của họ giúp giải 78% một tập con đề thi (https://arxiv.org/abs/2305.20050). Bộ dữ liệu PRM800K có 800.000 nhãn đúng sai cho từng bước do người gán. Tìm kiếm trên cây cần điểm cho trạng thái dở dang, nên bộ chấm từng bước hợp hơn bộ chỉ nhìn đáp án.",
        },
        {
          t: "**Chia compute theo độ khó** — câu dễ chỉ cần một lần gọi; chỉ câu khó mới đáng mở rộng tìm kiếm.",
          why: "Snell và cộng sự thấy hiệu quả của mỗi cách tìm kiếm thay đổi theo độ khó của prompt; chia compute theo độ khó hiệu quả hơn best-of-N trên 4 lần (https://arxiv.org/abs/2408.03314). Khi cùng số FLOPs, cách này có lúc giúp model nhỏ vượt model lớn gấp 14 lần, với điều kiện model nhỏ vốn đã giải được bài ở mức không quá thấp. Model suy luận như o1 cũng tốt lên khi được nghĩ lâu hơn trong một lần gọi (https://openai.com/index/learning-to-reason-with-llms/); nút chỉnh tương ứng của Claude nằm ở bài \"Thinking & effort\".",
        },
        {
          t: "**Hành động thật không lùi được** — với agent, mở nhánh nghĩa là chạy tool, và nhánh bị cắt vẫn để lại tác động.",
          why: "LATS giả định agent quay lại được trạng thái cũ của môi trường, và tác giả nêu rõ đây là giới hạn vì không phải môi trường nào cũng làm được (https://arxiv.org/abs/2310.04406). Một nhánh đã gửi email, trừ tiền hay ghi database thì cắt nhánh không xoá được việc đó. Chỉ tìm kiếm trong sandbox, trên bản sao dữ liệu hoặc với tool chỉ đọc; trần số nhánh và token đặt theo bài \"Guardrail, ngân sách và điểm dừng\".",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Leo từng bậc: một lần gọi, rồi self-consistency 5–10 mẫu, rồi best-of-N có verifier; chỉ dựng cây khi eval cho thấy cần.",
      why: "Mỗi bậc nhân số lượt gọi lên, và ToT có thể tốn từ 5 tới 100 lần token so với chain-of-thought (https://arxiv.org/abs/2305.10601). Đo trên bộ eval của chính việc đó; cách dựng eval nằm ở bài \"Eval cho prompt & agent Claude\".",
    },
    "Muốn agent đúng hơn mà không đổi model, hỏi trước tiên: có cách nào chấm lời giải tự động không?",
  ],
  cards: [
    [
      "Self-consistency cần điều kiện gì về đáp án?",
      "Đáp án thuộc tập cố định để đếm phiếu được, như con số hay lựa chọn. Văn bản mở cần thêm thước đo hai câu trả lời giống nhau.",
    ],
    [
      "Vì sao tăng số mẫu mà điểm không tăng?",
      "Lời giải đúng có thể đã được sinh ra nhưng bộ chấm không chọn được. Thiếu verifier tự động, bỏ phiếu và reward model chững lại.",
    ],
    [
      "LATS khác Tree of Thoughts ở điểm nào?",
      "LATS chạy hành động thật và chọn node bằng MCTS; ToT chỉ tìm trên các bước suy luận. Vì thế LATS cần môi trường quay lại được trạng thái cũ.",
    ],
  ],
});
