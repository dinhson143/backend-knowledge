BK.topic({
  id: "beh-english-interview",
  track: "beh",
  section: "beh-process",
  title: "Behavioral bằng tiếng Anh",
  goal: "Trả lời behavioral bằng tiếng Anh rõ ràng: câu ngắn, từ nối, hỏi lại khi chưa hiểu",
  needs: ["beh-star-stories"],
  tldr: {
    t: "Mục tiêu là người nghe **hiểu chuyện của bạn**. Nói câu ngắn, dùng **từ nối** báo đang ở phần nào của STAR, và **hỏi lại** khi chưa chắc câu hỏi.",
    why: "British Council khuyên tiếng Anh công việc nên đơn giản, trực tiếp, chuyên nghiệp và dễ hiểu; lời khuyên đó viết cho bài thuyết trình (https://englishonline.britishcouncil.org/blog/articles/how-to-ace-your-business-presentation-in-english). Áp nó vào phỏng vấn, cùng mọi khung câu trong bài, là gợi ý của site.",
  },
  story: {
    problem: "Ứng viên dịch nhẩm từ tiếng Việt, câu dài nhiều mệnh đề, mất mạch giữa chừng, và trả lời lệch vì nghe sót câu hỏi.",
    idea: "Thuộc sẵn khung câu cho từng phần STAR và vài câu hỏi lại, rồi luyện nói thành tiếng có ghi âm.",
    tradeoff: "Khung câu cố định nghe hơi khuôn; chỉ thuộc khung, phần nội dung vẫn nói tự nhiên.",
  },
  sections: [
    {
      title: "Khung câu cho từng phần STAR",
      intro: "Kể theo thứ tự này; câu mẫu do site tự soạn, thay số và chi tiết của bạn.",
      as: "flow",
      flow: true,
      table: {
        head: ["Phần", "Câu mở", "Lưu ý"],
        rows: [
          {
            cells: ["**Tóm tắt**", "`The short version: I cut consumer lag from hours to minutes.`", "Một câu, có kết quả"],
            why: "Bị ngắt giữa chừng thì người nghe đã có kết quả. Cách mở này cũng có trong Khung STAR.",
          },
          ["**Situation**", "`At the time, I was on a five-person payments team.`", "Hai câu là đủ, dùng thì quá khứ đơn"],
          {
            cells: ["**Task**", "`I was responsible for…` hoặc `My goal was to…`", "Nói rõ phần của bạn"],
            why: "Dùng `I` cho việc bạn làm, `the team` cho việc người khác. Amazon ghi khó chấm ứng viên nếu họ liên tục nói “we” (https://www.aboutamazon.com/news/workplace/amazon-jobs-interview-mistakes).",
          },
          {
            cells: ["**Action**", "`First, I… Then I… I chose X because…`", "Mỗi bước một câu, kèm lý do"],
            why: "Câu ngắn nối bằng `First`, `Then`, `because` dễ theo hơn một câu dài nhiều mệnh đề. Người nghe chấm lý do, nên mỗi bước chính cần một `because`.",
          },
          ["**Result**", "`As a result, p99 latency dropped from 2 seconds to 300 ms.`", "Đọc số trước và sau"],
          ["**Bài học**", "`Looking back, I would test on production-size data first.`", "Một câu, hành vi đổi được"],
        ],
      },
    },
    {
      title: "Từ nối theo chức năng",
      intro: "Mỗi nhóm báo cho người nghe biết câu sau đóng vai gì; danh sách do site tự soạn.",
      table: {
        head: ["Chức năng", "Từ nối", "Dùng khi"],
        rows: [
          ["Thứ tự", "`First`, `Then`, `After that`, `Finally`", "Kể các bước trong phần Action"],
          ["Lý do", "`because`, `so`, `that's why`", "Giải thích vì sao chọn một cách làm"],
          ["Đánh đổi", "`but`, `however`, `the trade-off was`", "Nêu phương án bị loại và giá phải trả"],
          ["Kết quả", "`As a result`, `In the end`", "Chuyển sang phần Result"],
          {
            cells: ["Quay về câu hỏi", "`So, to answer your question…`", "Kết câu trả lời dài"],
            why: "Câu này nối chuyện với điều được hỏi, giảm lỗi lệch câu hỏi. Các lỗi khác: xem Lỗi hay gặp khi trả lời behavioral.",
          },
        ],
      },
    },
    {
      title: "Khi chưa hiểu câu hỏi",
      intro: "Hỏi lại tốn vài giây; trả lời lệch tốn cả câu chuyện.",
      table: {
        head: ["Tình huống", "Câu nói", "Ghi chú"],
        rows: [
          {
            cells: ["Nghe không rõ", "`Sorry, could you say that again, please?`", "Hỏi ngay, đừng đoán"],
            why: "British Council dạy các câu `Could you say that again, please?` và `Can you repeat that more slowly, please?` cho việc kiểm tra mình đã hiểu (https://learnenglish.britishcouncil.org/skills/speaking/a1-speaking/checking-understanding).",
          },
          {
            cells: ["Hiểu từ, chưa chắc ý", "`Just to check, do you mean a time I disagreed with my manager?`", "Diễn đạt lại để xác nhận"],
            why: "Amazon dặn kiểm tra cách hiểu của bạn khớp điều interviewer hỏi trước khi bắt tay giải, nhưng lời này viết cho vòng technical. Áp cho behavioral là gợi ý của site: câu hỏi mơ hồ mà không hỏi lại dễ dẫn tới chuyện hay nhưng lệch.",
          },
          ["Gặp từ lạ", "`What do you mean by \"bias for action\" here?`", "Hỏi nghĩa trong ngữ cảnh"],
          ["Câu hỏi nhiều vế", "`There are two parts. Let me start with the first.`", "Trả lời từng vế"],
          {
            cells: ["Cần nghĩ", "`Let me think for a moment.`", "Im lặng vài giây được"],
            why: "Gợi ý của site. Một câu báo trước biến im lặng thành suy nghĩ có chủ đích, tốt hơn nói lấp bằng chuyện chưa chọn.",
          },
        ],
      },
    },
    {
      title: "Luyện tập",
      intro: "Bốn bước theo thứ tự; lịch luyện chung xem Mock interview theo giai đoạn.",
      flow: true,
      points: [
        {
          t: "**Viết dàn ý tiếng Anh** — mỗi chuyện trong ngân hàng một dàn ý STAR bằng gạch đầu dòng.",
          why: "Gợi ý của site. Viết thẳng bằng tiếng Anh tránh dịch nhẩm lúc nói; chỉ ghi ý và số, không viết thành bài để học thuộc.",
        },
        {
          t: "**Nói thành tiếng có ghi âm** — kể mỗi chuyện trong khoảng hai phút.",
          why: "British Council gợi ý tự quay video khi tập thuyết trình. Áp cho phỏng vấn là gợi ý của site; ghi âm lộ chỗ ngập ngừng mà lúc nói không thấy.",
        },
        {
          t: "**Nghe lại và sửa** — đánh dấu câu quá dài, từ phát âm sai, chỗ thiếu từ nối.",
          why: "Gợi ý của site. Sửa một hai lỗi lặp lại mỗi lượt; sửa mọi thứ cùng lúc làm câu trả lời cứng như học thuộc.",
        },
        {
          t: "**Mock với người nói tiếng Anh** — nhờ họ hỏi dồn và nói tự nhiên, kể cả nói nhanh.",
          why: "Gợi ý của site. Buổi thật có giọng và tốc độ lạ; luyện hỏi lại trong mock giúp phản xạ đó tự nhiên hơn.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Tập đọc to các con số hay dùng: phần trăm, mili giây, “p ninety-nine”, hàng triệu request.",
      why: "Gợi ý của site. Số là phần quan trọng nhất của Result và dễ nói vấp nhất.",
    },
    {
      t: "Nói chậm hơn một chút và ngắt sau mỗi ý.",
      why: "Gợi ý của site. Ngắt câu cho người nghe kịp theo và cho bạn thời gian chọn từ cho câu sau.",
    },
  ],
  cards: [
    [
      "Người phỏng vấn cần gì ở câu trả lời tiếng Anh của người không bản ngữ?",
      "Hiểu được chuyện: câu ngắn, cấu trúc rõ nhờ từ nối, đủ số và lý do cho mỗi bước.",
    ],
    [
      "Chưa chắc ý câu hỏi thì nói gì?",
      "Diễn đạt lại để xác nhận, ví dụ `Just to check, do you mean…?`, rồi mới kể.",
    ],
    [
      "Vì sao chỉ nên thuộc khung câu, không thuộc cả bài?",
      "Thuộc cả bài nghe giả và dễ mất mạch khi bị ngắt; khung câu giữ cấu trúc mà nội dung vẫn tự nhiên.",
    ],
  ],
});
