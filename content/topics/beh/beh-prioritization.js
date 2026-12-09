BK.topic({
  id: "beh-prioritization",
  track: "beh",
  section: "beh-stories",
  title: "Ưu tiên khi thiếu thời gian",
  goal: "Kể chuyện deadline bằng cắt phạm vi, báo rủi ro sớm và nói không có lý do",
  needs: ["beh-common-questions"],
  tldr: {
    t: "Thiếu thời gian thì **cắt phạm vi**, không cắt chất lượng. **Báo rủi ro sớm** kèm phương án, và nói không bằng một đánh đổi rõ: làm việc này thì lùi việc kia.",
    why: "Shape Up viết hạn cố định buộc team đặt câu hỏi về phạm vi, còn phạm vi linh hoạt cho phép hành động theo câu trả lời. Phạm vi linh hoạt không có nghĩa là hy sinh chất lượng (https://basecamp.com/shapeup/3.5-chapter-14).",
  },
  story: {
    problem: "Được hỏi về deadline gấp, ứng viên chỉ kể “cả team làm thêm giờ ba tuần”.",
    idea: "Kể quyết định: phần nào giữ, phần nào cắt, báo ai lúc nào, nợ gì và trả khi nào.",
    tradeoff: "Cắt phạm vi làm có người không vui; phải nói rõ ai mất gì và vì sao chấp nhận được.",
  },
  diagrams: [
    {
      src: "content/svg/beh-prioritization-moscow.svg",
      caption: "MoSCoW khi sắp trễ: Must không quá 60% công sức và giữ nguyên, Could khoảng 20% bị cắt trước, Should lùi sang đợt sau nếu vẫn thiếu.",
      source: "https://www.agilebusiness.org/resource/what-is-moscow-prioritization/",
    },
  ],
  sections: [
    {
      title: "Khi thấy sắp trễ",
      intro: "Năm bước theo thứ tự; người hỏi thường đào vào bước báo stakeholder và bước cắt.",
      flow: true,
      points: [
        {
          t: "**Phát hiện sớm** — so tiến độ thật với kế hoạch mỗi tuần, không đợi tới tuần cuối.",
          why: "Báo trễ sớm còn nhiều lựa chọn (cắt, thêm người, lùi hạn); báo ở tuần cuối chỉ còn lùi hạn. Đây là suy luận của site.",
        },
        {
          t: "**Chia mức ưu tiên** — xếp mỗi hạng mục vào Must, Should, Could hoặc Won't lần này.",
          why: "MoSCoW của Agile Business Consortium: Must là tập tối thiểu dùng được mà dự án cam kết giao. Must thường không quá 60% công sức, Could khoảng 20% làm phần dự phòng (https://www.agilebusiness.org/resource/what-is-moscow-prioritization/).",
        },
        {
          t: "**Cắt phạm vi bằng câu hỏi** — không làm thì sao, chuyện xảy ra thường không, user đã sống chung với nó chưa.",
          why: "Đây là câu hỏi “scope hammering” của Shape Up. Sách khuyên so với hiện trạng của khách hàng, không so với bản lý tưởng; việc “nice-to-have” đánh dấu `~` thường không bao giờ được làm (https://basecamp.com/shapeup/3.5-chapter-14).",
        },
        {
          t: "**Báo stakeholder kèm phương án** — nêu rủi ro, hai ba lựa chọn, đề xuất của bạn và hạn cần quyết.",
          why: "Báo rủi ro mà không có lựa chọn đẩy việc nghĩ cho người nghe. Cấu trúc này là gợi ý của site.",
        },
        {
          t: "**Ghi nợ kỹ thuật kèm hạn** — phần làm tạm phải có ticket, người nhận và mốc trả.",
          why: "Nợ không ghi lại thì không ai trả. Xem Nợ kỹ thuật & refactor an toàn.",
        },
      ],
    },
    {
      title: "MoSCoW: bốn mức ưu tiên",
      table: {
        head: ["Mức", "Nghĩa", "Khi thiếu thời gian"],
        rows: [
          ["Must have", "Tập tối thiểu dùng được mà dự án cam kết giao", "Giữ; thiếu thì không ra mắt"],
          ["Should have", "Quan trọng nhưng không sống còn", "Lùi sang đợt sau nếu cần"],
          ["Could have", "Muốn có, kém quan trọng hơn", "Cắt đầu tiên; đây là phần dự phòng"],
          {
            cells: ["Won't have this time", "Team đã đồng ý không làm trong đợt này", "Ghi rõ để không ai chờ"],
            why: "Định nghĩa bốn mức lấy từ Agile Business Consortium (https://www.agilebusiness.org/resource/what-is-moscow-prioritization/). Cột “Khi thiếu thời gian” là cách site áp dụng.",
          },
        ],
      },
    },
    {
      title: "Nói không với stakeholder",
      table: {
        head: ["Cách nói", "Ví dụ", "Hợp khi"],
        rows: [
          ["Có, nếu đổi một việc khác", "“Làm báo cáo này thì tính năng export lùi hai tuần.”", "Yêu cầu hợp lý nhưng hết chỗ"],
          {
            cells: ["Chưa, theo một con số chung", "“Error budget quý này đã hết, quý sau mới release tính năng mới.”", "Hai bên đã thống nhất SLO"],
            why: "Google SRE dùng error budget làm thước đo khách quan hai bên cùng đồng ý, gỡ chính trị khỏi thương lượng. Hết budget thì release tạm dừng (https://sre.google/sre-book/embracing-risk/). Xem SLO & Alerting thực chiến.",
          },
          {
            cells: ["Không, kèm lý do và lối mở", "“Chưa có dữ liệu cho thấy user cần; có thêm phản hồi thì xét lại.”", "Ý tưởng chưa rõ giá trị"],
            why: "Shape Up khuyên không giữ backlog dài: ý thật sự quan trọng sẽ quay lại, nghe một lần rồi thôi thì có lẽ không phải vấn đề (https://basecamp.com/shapeup/2.1-chapter-07).",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Kể rõ thứ bạn đã cắt và vì sao, không chỉ thứ bạn đã giao.",
      why: "Người hỏi chấm khả năng đánh đổi; danh sách việc làm được không cho thấy điều đó.",
    },
    "Có số cho kết quả: giao đúng hạn phần Must, phần bị lùi giao lúc nào.",
  ],
  cards: [
    [
      "Theo MoSCoW, phần Must nên chiếm bao nhiêu công sức?",
      "Thường không quá 60%; phần Could khoảng 20% làm dự phòng để cắt khi trễ.",
    ],
    [
      "Scope hammering hỏi những gì?",
      "Không làm thì sao, chuyện xảy ra thường không, ảnh hưởng thật lớn cỡ nào, user đã sống chung với nó chưa.",
    ],
    [
      "Nói không thế nào để stakeholder vẫn tin bạn?",
      "Đưa đánh đổi cụ thể hoặc con số đã thống nhất, và nói điều kiện để xét lại.",
    ],
  ],
});
