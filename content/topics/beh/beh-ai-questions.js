BK.topic({
  id: "beh-ai-questions",
  track: "beh",
  section: "beh-stories",
  title: "Câu hỏi về cách dùng AI",
  goal: "Kể chuyện dùng AI trong công việc theo năm mảng: làm gì, kiểm thế nào, lan ra team",
  needs: ["beh-star-stories"],
  tldr: {
    t: "Câu hỏi về AI chấm **năm mảng**: Work, Trust, Iteration, Growth, Scaling. Mảng mới nhất là **Trust**: bạn từng bắt được lỗi của AI và kiểm output bằng cách nào.",
    why: "Năm mảng theo Hello Interview (https://www.hellointerview.com/learn/behavioral/course/answering-ai-questions). Bốn mảng còn lại khớp với tín hiệu behavioral quen thuộc; Trust chỉ kể được khi đã thật sự dùng AI và gặp chỗ nó sai.",
  },
  story: {
    problem: "Bị hỏi “bạn dùng AI thế nào”, ứng viên chỉ đáp “tôi dùng để viết code nhanh hơn”, không có chuyện cụ thể.",
    idea: "Chuẩn bị chuyện STAR gần đây cho từng mảng, nhất là một lần AI sai và cách bạn phát hiện.",
    tradeoff: "Công cụ AI đổi nhanh nên chuyện cũ mất giá trị; phải cập nhật thường xuyên.",
  },
  table: {
    head: ["Mảng", "Người hỏi muốn thấy", "Khớp tín hiệu"],
    rows: [
      {
        cells: ["**Work**", "Bạn làm ra được gì nhờ AI mà trước đó khó làm.", "Scope"],
        why: "Hello Interview ghép Work với Scope. Chuyện mạnh có kết quả đo được, không chỉ “làm nhanh hơn”.",
      },
      {
        cells: ["**Trust**", "Bạn kiểm output của AI thế nào và giữ an toàn ra sao.", "Mảng mới"],
        why: "Hello Interview gọi đây là mảng mới vì cần kinh nghiệm thật với cách AI sai. Bạn phải từng bắt được lỗi AI và có thói quen kiểm chứng riêng.",
      },
      {
        cells: ["**Iteration**", "Bạn cải thiện cách dùng AI qua thời gian.", "Perseverance, Growth"],
        why: "Kể lần đầu dùng chưa hiệu quả, bạn đổi cách làm gì, rồi kết quả khác thế nào (phần kể là gợi ý của site).",
      },
      {
        cells: ["**Growth**", "Bạn theo kịp công cụ và cách làm mới.", "Growth"],
        why: "Một câu mẫu của Hello Interview hỏi về công cụ hay quy trình bạn áp dụng trong sáu tháng gần đây.",
      },
      {
        cells: ["**Scaling**", "Bạn lan cách làm tốt sang người khác trong team.", "Leadership"],
        why: "Hello Interview dặn ứng viên senior đừng bỏ quên Scaling. Theo site, đây là chỗ chứng minh ảnh hưởng ra ngoài việc của mình.",
      },
    ],
  },
  sections: [
    {
      title: "Cấp độ đổi kỳ vọng",
      table: {
        head: ["Cấp", "Cần chuyện mạnh ở"],
        rows: [
          {
            cells: ["Junior", "Work và Trust: làm được việc thật, kiểm output cẩn thận."],
            why: "Theo Hello Interview, junior cần câu trả lời mạnh ở Work và Trust.",
          },
          {
            cells: ["Senior", "Đủ năm mảng, nhất là Scaling: kéo team cùng dùng tốt hơn."],
            why: "Theo Hello Interview, senior nên thể hiện cả năm mảng. Cách nói scope ở cấp senior: xem Tín hiệu senior.",
          },
        ],
      },
    },
    {
      title: "Câu hỏi mẫu",
      intro: "Ba câu dưới đây là ví dụ của Hello Interview; nhãn mảng trong ngoặc là site gắn.",
      points: [
        {
          t: "“Kể lần bạn dùng AI để làm ra thứ mà nếu không có AI thì không làm được.” (Work)",
          why: "Nêu rõ vì sao trước đó không làm được: thiếu thời gian, thiếu kiến thức mảng đó, hay khối lượng quá lớn.",
        },
        {
          t: "“Kể về một công cụ hay quy trình bạn áp dụng trong sáu tháng gần đây.” (Growth)",
          why: "Câu này kiểm chuyện có mới không; chuyện từ vài năm trước cho thấy bạn đã ngừng theo dõi.",
        },
        {
          t: "“Bạn cân bằng giữa tốc độ và kiểm chứng khi làm với AI thế nào?” (Trust)",
          why: "Câu trả lời tốt nêu ranh giới cụ thể: phần nào được nhận nhanh, phần nào bắt buộc review hay test kỹ (gợi ý của site).",
        },
      ],
    },
    {
      title: "Một chuyện Trust tốt có gì (site tự soạn)",
      flow: true,
      points: [
        {
          t: "**Bối cảnh**: việc gì, dùng AI ở bước nào.",
          why: "Giữ ngắn như phần Situation của STAR; xem Khung STAR.",
        },
        {
          t: "**Lỗi bắt được**: output sai ở đâu, vì sao suýt lọt qua.",
          why: "Lỗi cụ thể (gọi API không tồn tại, bỏ sót trường hợp biên, câu truy vấn sai điều kiện) đáng tin hơn câu chung “AI hay sai”.",
        },
        {
          t: "**Cách phát hiện**: test, review, đối chiếu tài liệu chính thức.",
          why: "Đây là phần người chấm tìm: thói quen kiểm chứng của bạn, không phải may mắn.",
        },
        {
          t: "**Thay đổi lâu dài**: quy tắc kiểm mới cho bạn hoặc cho team.",
          why: "Kết thúc bằng thay đổi cho cả team thì chuyện chạm luôn mảng Scaling.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Cập nhật chuyện AI trước mỗi đợt phỏng vấn; bỏ chuyện về công cụ đã cũ.",
      why: "Hello Interview lưu ý câu trả lời về AI cần cập nhật thường xuyên vì công cụ đổi rất nhanh.",
    },
    {
      t: "Không kể chuyện đưa code hay dữ liệu nội bộ vào công cụ chưa được phép.",
      why: "Gợi ý của site. Chuyện đó là tín hiệu xấu ở mảng Trust, kể cả khi kết quả tốt.",
    },
  ],
  cards: [
    [
      "Năm mảng của câu hỏi về AI là gì?",
      "Work, Trust, Iteration, Growth, Scaling.",
    ],
    [
      "Vì sao Trust khó chuẩn bị nhất?",
      "Phải từng thật sự bắt được lỗi của AI và có thói quen kiểm chứng; không đọc tài liệu mà kể được.",
    ],
    [
      "Junior và senior khác nhau ở câu hỏi AI thế nào?",
      "Junior cần mạnh ở Work và Trust; senior cần đủ năm mảng, nhất là Scaling sang team.",
    ],
  ],
});
