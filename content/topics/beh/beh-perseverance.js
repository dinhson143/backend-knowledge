BK.topic({
  id: "beh-perseverance",
  track: "beh",
  section: "beh-stories",
  title: "Kể chuyện bug khó & kiên trì",
  goal: "Kể chuyện vấn đề khó kéo dài: giả thuyết đã thử, ngõ cụt, lúc đổi hướng và kết quả",
  needs: ["beh-common-questions"],
  tldr: {
    t: "Câu “bug khó nhất” hay “việc phải kiên trì nhiều tháng” chấm **cách bạn tiếp cận**, không chấm độ hiếm của bug. Kể vòng **giả thuyết, thử, loại trừ**, lúc **đổi hướng**, rồi kết quả.",
    why: "Tech Interview Handbook xếp hai câu này vào nhóm hay gặp: “bug khó nhất bạn sửa trong 6 tháng qua” và “việc bạn phải kiên trì nhiều tháng” (https://www.techinterviewhandbook.org/behavioral-interview-questions/). Hello Interview gọi tên Perseverance là một trong tám signal area (https://www.hellointerview.com/learn/behavioral/overview/introduction).",
  },
  story: {
    problem: "Kể bug khó, ứng viên tả hệ thống mười phút rồi kết “cuối cùng cũng tìm ra”; người nghe không thấy cách nghĩ.",
    idea: "Kể chuỗi giả thuyết: mỗi vòng nghi gì, thử gì, loại được gì, để người nghe thấy phương pháp.",
    tradeoff: "Kể đủ mọi ngõ cụt làm chuyện dài; chọn một, hai ngõ cụt có bài học, bỏ phần còn lại.",
  },
  sections: [
    {
      title: "Chọn chuyện",
      intro: "Ba loại chuyện hay dùng; bảng là cách site gợi ý chọn, không lấy từ nguồn chính thức.",
      table: {
        head: ["Loại chuyện", "Tín hiệu người chấm tìm", "Bẫy"],
        rows: [
          {
            cells: ["**Bug khó tái hiện**", "Thu hẹp có hệ thống, dùng đúng công cụ.", "Kể con bug lạ mà không kể cách tìm."],
            why: "Race condition hay lỗi chỉ có ở production là chất liệu tốt, vì chúng buộc bạn đo thay vì đoán. Với bug, cách thu hẹp quan trọng hơn con bug; xem Debug có hệ thống.",
          },
          {
            cells: ["**Việc kéo dài nhiều tháng**", "Giữ hướng khi tiến độ chậm, chia mốc đo được.", "Chỉ nói “tôi làm thêm giờ”."],
            why: "Migration lớn hay giảm chi phí hạ tầng là ví dụ hay gặp. Làm thêm giờ không lặp lại được; chia mốc và báo tiến độ mới là kỹ năng (gợi ý của site).",
          },
          ["**Vấn đề không có lời giải rõ**", "Đổi hướng khi dữ liệu cho thấy hướng cũ sai.", "Kể như mọi bước đi thẳng tới đáp án."],
        ],
      },
    },
    {
      title: "Mạch kể một vấn đề khó",
      intro: "Sáu bước theo thứ tự sự việc; phần dài nhất nên là giả thuyết và ngõ cụt.",
      flow: true,
      points: [
        {
          t: "**Triệu chứng và tác động** — hành vi mong đợi, hành vi thật, ai bị ảnh hưởng và bao nhiêu.",
          why: "Google SRE book mô tả problem report tốt gồm hành vi mong đợi, hành vi thật và cách tái hiện nếu có (https://sre.google/sre-book/effective-troubleshooting/). Tác động cho người nghe biết vì sao vấn đề đáng theo đuổi lâu.",
        },
        {
          t: "**Giảm thiểu trước** — giữ hệ thống chạy tốt nhất có thể trong lúc tìm nguyên nhân gốc.",
          why: "SRE book đặt ưu tiên đầu của triage là làm hệ thống chạy tốt nhất có thể trong hoàn cảnh đó, trước khi tìm gốc. Chi tiết này cho thấy bạn không để user chịu lỗi trong lúc điều tra.",
        },
        {
          t: "**Giả thuyết và phép thử** — mỗi vòng nói bạn nghi gì, thử gì, kết quả loại được gì.",
          why: "SRE book gọi troubleshooting là áp dụng phương pháp giả thuyết–suy diễn: đưa giả thuyết rồi kiểm bằng cách so quan sát hoặc thay đổi có kiểm soát. Hai, ba vòng là đủ để người nghe thấy phương pháp.",
        },
        {
          t: "**Ngõ cụt và đổi hướng** — kể một giả thuyết sai và dấu hiệu khiến bạn bỏ nó.",
          why: "SRE book dặn không bỏ qua kết quả âm tính vì nó loại được hướng sai, và cảnh báo nhầm tương quan với nhân quả. Một ngõ cụt thật làm chuyện đáng tin hơn đường thẳng tới đáp án.",
        },
        {
          t: "**Nhờ giúp đúng lúc** — nói lúc nào bạn kéo thêm người, kéo ai, và vì sao lúc đó.",
          why: "Gợi ý của site: kiên trì không có nghĩa làm một mình. Với sự cố, SRE book coi việc chưa giải được sau một giờ phân tích tập trung là một dấu hiệu nên tuyên bố incident (https://sre.google/sre-book/managing-incidents/).",
        },
        {
          t: "**Kết quả và thứ để lại** — số trước và sau, cùng test, alert hay ghi chép team giữ lại.",
          why: "SRE book dặn viết lại chuyện gì sai, tìm và sửa ra sao, cách chặn tái diễn. Thứ để lại cho team biến chuyện cá nhân thành tín hiệu về ảnh hưởng.",
        },
      ],
    },
    {
      title: "Kiên trì không phải cố chấp",
      points: [
        {
          t: "Chia việc dài thành mốc có kết quả đo được, kể mốc nào đạt và mốc nào trễ.",
          why: "Gợi ý của site. Mốc trễ được kể thẳng cho thấy bạn báo rủi ro sớm; xem Ưu tiên khi thiếu thời gian.",
        },
        {
          t: "Nêu lý do bạn tiếp tục: tác động vẫn còn và dữ liệu cho thấy đang tiến.",
          why: "Gợi ý của site. Không có lý do thì kiên trì nghe như không biết dừng.",
        },
        {
          t: "Kể cả lúc bạn quyết định dừng một hướng và chọn hướng khác.",
          why: "SRE book khuyên định kỳ xem lại cách làm hiện tại còn hợp lý không (https://sre.google/sre-book/managing-incidents/). Người chấm muốn thấy bạn kiên trì với mục tiêu, không kiên trì với một giải pháp.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Ghi giả thuyết, phép thử và kết quả ngay lúc làm; đó là nguyên liệu kể chuyện sau này.",
      why: "SRE book dặn ghi chép rõ giả thuyết, phép thử, kết quả, vì ghi chú có giờ còn giúp postmortem và báo người khác mà không bị ngắt (https://sre.google/sre-book/effective-troubleshooting/).",
    },
    {
      t: "Chuẩn bị bản hai phút, để interviewer tự hỏi sâu phần kỹ thuật.",
      why: "Gợi ý của site. Khi bị hỏi sâu, kể kiến trúc và trade-off theo Kể sâu về dự án.",
    },
  ],
  cards: [
    [
      "Câu “bug khó nhất” thật ra chấm gì?",
      "Cách bạn tiếp cận: giả thuyết, phép thử, loại trừ và đổi hướng; độ hiếm của bug không quan trọng bằng.",
    ],
    [
      "Vì sao nên kể một ngõ cụt?",
      "Ngõ cụt cho thấy bạn kiểm giả thuyết bằng dữ liệu và biết bỏ hướng sai, nên chuyện đáng tin hơn.",
    ],
    [
      "Kiên trì khác cố chấp ở đâu?",
      "Kiên trì giữ mục tiêu nhưng đổi giải pháp khi dữ liệu nói hướng cũ sai, và biết lúc cần nhờ người khác.",
    ],
  ],
});
