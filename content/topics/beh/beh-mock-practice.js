BK.topic({
  id: "beh-mock-practice",
  track: "beh",
  section: "beh-process",
  title: "Mock interview theo giai đoạn",
  goal: "Luyện behavioral theo ba giai đoạn: tự nói, bị hỏi dồn, rồi mock như thật với người lạ",
  needs: ["beh-star-stories", "beh-interview-process"],
  tldr: {
    t: "Luyện behavioral theo **ba giai đoạn**: tự nói thành tiếng, nhờ AI hoặc bạn bè **hỏi dồn**, rồi **mock** với người lạ trong điều kiện thật. Mỗi giai đoạn lộ một loại lỗi khác.",
    why: "Tech Interview Handbook khuyên ghi gạch đầu dòng rồi tập nói, nhờ LLM hỏi và hỏi follow-up, rồi thử mock behavioral với interviewer chuyên nghiệp (https://www.techinterviewhandbook.org/behavioral-interview/). Cách chia ba giai đoạn và thứ tự là gợi ý của site.",
  },
  story: {
    problem: "Ứng viên viết chuyện rất kỹ, nhưng lần đầu nói thành tiếng là ở buổi thật nên lan man và bí câu hỏi dồn.",
    idea: "Tăng dần độ thật: tự nói, có người hỏi dồn, rồi mock đúng thời lượng; sau mỗi vòng sửa ngân hàng chuyện.",
    tradeoff: "Mock với người lạ khó hẹn và tốn thời gian; bạn bè quen chuyện của bạn thường feedback dễ dãi.",
  },
  sections: [
    {
      title: "Ba giai đoạn rồi sửa ngân hàng chuyện",
      intro: "Ba bước đầu là ba giai đoạn, tăng dần độ thật; bước cuối dùng lỗi tìm được để sửa chuyện.",
      flow: true,
      points: [
        {
          t: "**Tự nói thành tiếng** — viết gạch đầu dòng cho mỗi chuyện, nói to và bấm giờ từng chuyện.",
          why: "Handbook khuyên ghi gạch đầu dòng và tập nói gần ngày phỏng vấn thay vì học thuộc, để câu trả lời tự nhiên. Bài mẹo phỏng vấn của Amazon khuyên tập kể một mình hoặc với người khác (https://www.aboutamazon.com/news/workplace/recruiters-offer-their-best-tips-for-interviewing-at-amazon). Ghi âm rồi nghe lại là gợi ý của site.",
        },
        {
          t: "**Bị hỏi dồn** — nhờ AI hoặc bạn bè hỏi câu chưa chuẩn bị và câu đào sâu sau mỗi chuyện.",
          why: "Handbook gợi ý prompt LLM hỏi bạn, cho feedback và hỏi follow-up. Bước này còn lộ nhóm câu hỏi còn thiếu chuyện, ví dụ sai lầm hay leadership.",
        },
        {
          t: "**Mock như thật** — người lạ đóng vai interviewer, đúng thời lượng, không dừng giữa chừng, feedback ở cuối.",
          why: "Handbook gợi ý mock behavioral với interviewer chuyên nghiệp qua interviewing.io. Người lạ không biết dự án của bạn nên lộ chỗ bối cảnh thiếu; giữ điều kiện thật là gợi ý của site.",
        },
        {
          t: "**Sửa ngân hàng chuyện** — ghi lỗi lặp lại, sửa dàn ý, thêm chuyện cho nhóm câu còn thiếu.",
          why: "Gợi ý của site. Lỗi lặp qua hai buổi là lỗi thật; sửa nó trước khi luyện thêm chuyện mới. Ngân hàng chuyện: xem Khung STAR. Phỏng vấn bằng tiếng Anh: xem Behavioral bằng tiếng Anh.",
        },
      ],
    },
    {
      title: "Lịch theo thời gian còn lại",
      intro: "Lịch là gợi ý của site, không lấy từ nguồn chính thức; co giãn theo thời gian bạn có.",
      table: {
        head: ["Còn bao lâu", "Làm gì", "Chuyển giai đoạn khi"],
        rows: [
          ["4 tuần trở lên", "Đào chuyện, viết gạch đầu dòng, tự nói từng chuyện.", "Mỗi nhóm câu hỏi có ít nhất một chuyện."],
          ["2–3 tuần", "Luyện với AI hoặc bạn bè, mỗi buổi vài câu bốc ngẫu nhiên.", "Câu đào sâu không còn làm bạn bí."],
          {
            cells: ["Tuần cuối", "Một, hai buổi mock trọn vẹn với người lạ.", "Mỗi chuyện kể dưới 4 phút mà vẫn đủ STAR."],
            why: "Mốc 4 phút lấy từ Amazon: câu trả lời nên từ 4 phút trở xuống, chỗ nào chưa rõ interviewer sẽ hỏi tiếp (https://www.aboutamazon.com/news/workplace/amazon-jobs-interview-mistakes). Nơi khác có thể khác.",
          },
          ["Ngày trước buổi", "Đọc lướt dàn ý và con số, không thêm chuyện mới.", "Nhớ con số chốt của mỗi chuyện."],
        ],
      },
    },
    {
      title: "Lấy feedback có ích",
      points: [
        {
          t: "Đưa người mock danh sách tiêu chí chấm để feedback bám tiêu chí, không chỉ “nghe ổn”.",
          why: "Handbook liệt kê tám tiêu chí behavioral, từ motivation tới communication (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Có tiêu chí thì người mock chỉ ra được tiêu chí nào chưa có bằng chứng.",
        },
        {
          t: "Sau mỗi chuyện, hỏi người mock: “Tôi đã làm gì cụ thể?”; họ không nhắc lại được thì Action còn mờ.",
          why: "Amazon ghi họ muốn nghe bạn tự làm được gì, và nói “we” liên tục thì không đánh giá được ảnh hưởng của bạn. Phép thử nhắc lại là gợi ý của site.",
        },
        {
          t: "Luyện cả hỏi lại khi câu hỏi mơ hồ và câu hỏi ngược cuối buổi.",
          why: "Amazon xếp bỏ lỡ cơ hội hỏi vào sáu lỗi hay gặp: một câu hỏi làm rõ có thể quyết định thành bại. Câu hỏi ngược: xem Tự giới thiệu & hỏi ngược.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đổi người mock giữa các buổi, vì người đã nghe chuyện của bạn sẽ tự lấp chỗ trống.",
      why: "Gợi ý của site. Người mới nghe hỏi đúng câu interviewer thật sẽ hỏi: “lúc đó team có mấy người, bạn làm phần nào”.",
    },
    {
      t: "Dành một buổi mock riêng cho phần kể sâu dự án, vì câu đào kỹ thuật cần luyện khác câu STAR.",
      why: "Gợi ý của site. Cách kể kiến trúc, trade-off và số liệu: xem Kể sâu về dự án.",
    },
  ],
  cards: [
    [
      "Ba giai đoạn luyện behavioral là gì?",
      "Tự nói thành tiếng, bị AI hoặc bạn bè hỏi dồn, rồi mock như thật với người lạ; sau mỗi vòng sửa ngân hàng chuyện.",
    ],
    [
      "Vì sao mock với người lạ mà không chỉ với bạn thân?",
      "Người lạ không biết dự án nên lộ bối cảnh thiếu và Action mờ; bạn thân tự lấp chỗ trống và thường dễ dãi.",
    ],
    [
      "Làm sao biết phần Action đã đủ rõ?",
      "Hỏi người nghe bạn đã làm gì cụ thể; họ nhắc lại được việc của bạn, tách khỏi việc team, là đủ rõ.",
    ],
  ],
});
