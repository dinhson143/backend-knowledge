BK.topic({
  id: "beh-interview-process",
  track: "beh",
  section: "beh-process",
  title: "Quy trình & rubric phỏng vấn",
  goal: "Biết mỗi vòng chấm tín hiệu gì để chuẩn bị đúng chỗ",
  tldr: {
    t: "Quy trình thường là lọc CV, một vòng screen, rồi **onsite** nhiều vòng. Mỗi loại vòng chấm vài **tiêu chí cố định**; biết tiêu chí là biết phải tập gì.",
    why: "Người chấm ghi tín hiệu theo từng tiêu chí rồi gộp lại, không chấm đúng sai từng câu. Tiêu chí dưới đây lấy từ hướng dẫn công khai; mỗi công ty có bảng riêng không công bố.",
  },
  story: {
    problem: "Giải LeetCode cả tháng rồi trượt vì im lặng lúc code và không tự test.",
    idea: "Đọc rubric công khai của từng loại vòng, tập đúng tiêu chí được chấm.",
    tradeoff: "Rubric công khai chỉ là khung chung; công ty thật đặt trọng số khác và không công bố.",
  },
  diagrams: [
    {
      src: "content/svg/beh-interview-process-rounds.svg",
      caption: "Bốn bước từ lọc CV tới quyết định: mỗi vòng onsite chấm theo bộ tiêu chí riêng, cuối cùng gộp tín hiệu theo thang 4 bậc.",
      source: "https://www.techinterviewhandbook.org/coding-interview-rubrics/",
    },
  ],
  table: {
    head: ["Vòng", "Tiêu chí hay gặp", "Theo"],
    rows: [
      {
        cells: ["Coding", "Communication, problem solving, technical competency, testing", "Tech Interview Handbook"],
        why: "Tự tìm và sửa bug được ghi nhận ở tiêu chí testing (https://www.techinterviewhandbook.org/coding-interview-rubrics/). Code đúng mà im lặng vẫn mất điểm communication.",
      },
      {
        cells: ["System design", "Problem navigation, solution design, technical excellence, communication", "Hello Interview"],
        why: "Interviewer cảnh giác với câu trả lời học thuộc nên đào vào lý do và trade-off (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
      },
      {
        cells: ["LLD", "Problem analysis, class design, code quality, extensibility, communication", "Hello Interview"],
        why: "Năm mục theo phần Interview Assessment (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/introduction). Nhiều interviewer còn chấm verification: tự chạy tay một kịch bản (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery).",
      },
      {
        cells: ["Behavioral", "Motivation, proactivity, unstructured work, perseverance, conflict, growth", "Tech Interview Handbook"],
        why: "Conflict đi cùng empathy; communication được chấm xuyên suốt cách bạn kể (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Khung kể chuyện: `beh-star-stories`.",
      },
    ],
  },
  table2Title: "Cấp độ đổi kỳ vọng thế nào",
  table2: {
    head: ["Vòng", "Junior, mid", "Senior"],
    rows: [
      {
        cells: ["System design", "Mid: đủ phần cơ bản, chưa sâu", "Lướt phần cơ bản, dành giờ đi sâu"],
        why: "Ở senior, vòng system design có trọng số lớn hơn hẳn các vòng khác (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction).",
      },
      {
        cells: ["LLD", "Junior gần như không; mid 1–2 câu", "Nhiều câu “what if” liên tiếp"],
        why: "Câu hỏi mở rộng kiểm thiết kế ban đầu có cô lập được chỗ thay đổi không (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery).",
      },
      {
        cells: ["Behavioral", "Ảnh hưởng trong phần việc của mình", "Ảnh hưởng cả team, kéo từ 3 người"],
        why: "Senior phải có tín hiệu tốt ở gần hết tiêu chí và đạt scope của cấp senior (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Chi tiết: `beh-senior-signals`.",
      },
    ],
  },
  sections: [
    {
      title: "Các vòng theo thứ tự",
      intro: "Bốn bước theo đúng số trong sơ đồ; số vòng và tên gọi khác nhau tuỳ công ty.",
      flow: true,
      points: [
        {
          t: "**Lọc CV** là cửa đầu tiên, đứng trước mọi vòng phỏng vấn.",
          why: "Không qua lọc CV thì không có vòng nào để tập rubric. Cách viết CV qua vòng lọc: xem Viết CV kỹ sư phần mềm.",
        },
        {
          t: "**Vòng lọc**: quiz, online assessment, take-home hoặc **phone screen**.",
          why: "Phone screen phổ biến nhất, làm trên editor chung và thường không chạy được code; take-home hiếm, hay gặp ở startup (https://www.techinterviewhandbook.org/software-engineering-interview-guide/). Phone screen thường chỉ một người chấm, nên cần mức tương đương leaning hire trở lên mới vào onsite (https://www.techinterviewhandbook.org/coding-interview-rubrics/).",
        },
        {
          t: "**Onsite** thường là bước cuối trước quyết định offer: vài giờ, gồm coding, system design, behavioral.",
          why: "System design thường có từ mid trở lên. Onsite có thể làm trên bảng trắng hoặc laptop. Cuộc gọi recruiter trước đó và bước nhận offer sau đó: xem Vòng recruiter screen, Đọc offer & đàm phán.",
        },
        {
          t: "**Gộp tín hiệu**: thang thường 4 bậc từ **strong hire** tới **strong no hire**; tên bậc khác nhau tuỳ nơi.",
          why: "Nhiều công ty cho ứng viên đi hết các vòng rồi quyết định trên cả gói. Các vòng lệch nhau thì người chấm họp bàn theo tín hiệu, không cộng điểm máy móc (https://www.techinterviewhandbook.org/coding-interview-rubrics/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi recruiter quy trình có mấy vòng, mỗi vòng loại gì, dùng ngôn ngữ nào (gợi ý của site).",
    "Mỗi buổi tập, tự chấm lại theo đúng tiêu chí của loại vòng đó.",
  ],
  cards: [
    [
      "Vòng coding thường chấm những tiêu chí nào?",
      "Communication, problem solving, technical competency, testing. Code đúng mà không giải thích, không tự test vẫn mất điểm.",
    ],
    [
      "Junior và senior khác gì ở vòng system design?",
      "Mid cần đủ phần cơ bản; senior lướt nhanh phần cơ bản để dành giờ đi sâu, và vòng này nặng ký hơn.",
    ],
    [
      "Vì sao không nên coi rubric công khai là rubric thật của công ty?",
      "Đó là khung chung do người ngoài tổng hợp; mỗi công ty có tiêu chí, trọng số riêng và không công bố.",
    ],
  ],
});
