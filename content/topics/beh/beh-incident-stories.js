BK.topic({
  id: "beh-incident-stories",
  track: "beh",
  section: "beh-stories",
  title: "Kể chuyện incident production",
  goal: "Kể vai trò của bạn trong một sự cố: giảm thiểu, điều phối, báo tin và việc sau sự cố",
  needs: ["beh-failure-stories"],
  tldr: {
    t: "Chuyện sự cố chấm cách bạn **làm dưới áp lực**: cầm máu trước khi tìm gốc, **rõ ai giữ vai nào**, báo tin đều, rồi việc sau sự cố. Điểm chấm là **vai bạn giữ**.",
    why: "Google SRE book xếp ưu tiên: cầm máu, khôi phục dịch vụ, giữ bằng chứng để tìm gốc (https://sre.google/sre-book/managing-incidents/). Khác chuyện thất bại, lỗi gây sự cố có thể không phải của bạn; xem Kể chuyện thất bại & sai lầm. Quy trình kỹ thuật: xem Incident Response & Postmortem.",
  },
  story: {
    problem: "Kể sự cố, ứng viên tả cả đêm debug nhưng không rõ mình giữ vai gì, ai quyết rollback, khách được báo khi nào.",
    idea: "Kể theo dòng thời gian của sự cố và nói rõ vai trò của bạn ở từng mốc.",
    tradeoff: "Nhấn vai điều phối thì phần kỹ thuật mỏng đi; chọn góc theo cấp đang ứng tuyển.",
  },
  sections: [
    {
      title: "Bốn vai trò trong sự cố",
      intro: "Bốn vai theo Google SRE book; sự cố nhỏ thì một người giữ nhiều vai. Nói rõ bạn giữ vai nào.",
      table: {
        head: ["Vai trò", "Làm gì", "Chuyện của bạn nhấn vào"],
        rows: [
          {
            cells: ["**Incident commander**", "Giữ bức tranh tổng, chia việc, tự giữ mọi việc chưa giao.", "Cách chia việc và quyết khi thiếu thông tin."],
            why: "SRE book viết incident commander giữ trạng thái tổng của sự cố, chia việc theo nhu cầu và ưu tiên (https://sre.google/sre-book/managing-incidents/). Commander còn giữ live incident document: tài liệu chung nhiều người sửa cùng lúc, thông tin quan trọng nhất ở đầu.",
          },
          {
            cells: ["**Ops lead**", "Thao tác trên hệ thống cùng commander.", "Giả thuyết, thay đổi đã làm, cách tránh làm tệ hơn."],
            why: "SRE book dặn chỉ nhóm operations được sửa hệ thống trong sự cố, để các thay đổi không chồng lên nhau.",
          },
          {
            cells: ["**Communication**", "Gửi cập nhật định kỳ cho người xử lý và stakeholder.", "Nhịp cập nhật, nội dung, ai được báo."],
            why: "SRE book gọi vai này là bộ mặt công khai của nhóm xử lý sự cố, thường cập nhật qua email. Cách viết cập nhật: xem Incident communication & status page.",
          },
          {
            cells: ["**Planning**", "Lo việc dài hơn: mở bug, sắp bàn giao, ghi thay đổi tạm.", "Theo dõi thay đổi tạm để hoàn lại sau."],
            why: "SRE book mô tả planning hỗ trợ ops bằng việc dài hạn, gồm ghi lại hệ thống đã lệch khỏi trạng thái bình thường ra sao để hoàn lại.",
          },
        ],
      },
    },
    {
      title: "Mạch kể theo dòng thời gian",
      intro: "Sáu mốc theo thứ tự của một sự cố; mỗi mốc nói bạn làm gì và quyết gì.",
      flow: true,
      points: [
        {
          t: "**Phát hiện và tuyên bố** — ai phát hiện, khi nào tuyên bố sự cố, theo tiêu chí nào.",
          why: "SRE book khuyên tuyên bố sớm và nêu ba dấu hiệu: cần thêm team thứ hai, khách thấy lỗi, chưa giải được sau một giờ phân tích tập trung (https://sre.google/sre-book/managing-incidents/).",
        },
        {
          t: "**Nhận vai** — nói bạn giữ vai nào và ai giữ các vai còn lại.",
          why: "SRE book dặn mọi người luôn biết ai đang dẫn sự cố, và mỗi người được tự chủ trong vai đã nhận.",
        },
        {
          t: "**Cầm máu trước** — rollback, tắt feature flag hay chuyển traffic trước khi tìm nguyên nhân gốc.",
          why: "SRE book ghi thứ tự “stop the bleeding, restore service, and preserve the evidence for root-causing”. Giữ log và trạng thái lúc lỗi để còn phân tích sau.",
        },
        {
          t: "**Báo tin đều** — cập nhật stakeholder theo nhịp cố định, ghi diễn biến vào tài liệu chung.",
          why: "Vai communication gửi cập nhật định kỳ; live incident document có thể lộn xộn nhưng phải dùng được, và được giữ lại cho postmortem.",
        },
        {
          t: "**Bàn giao rõ ràng** — sự cố kéo qua ca thì bàn giao trực tiếp và chờ người nhận xác nhận.",
          why: "SRE book dặn người bàn giao không rời cuộc gọi tới khi người nhận xác nhận rõ ràng đã nhận vai commander.",
        },
        {
          t: "**Sau sự cố** — postmortem blameless, action item bạn nhận và kết quả đo được.",
          why: "Postmortem blameless tìm nguyên nhân góp phần mà không chỉ trích cá nhân (https://sre.google/sre-book/postmortem-culture/). Theo dõi action item tới khi xong: xem Postmortem Follow-up & Incident Metrics.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Kể như anh hùng thức trắng một mình sửa xong.",
          why: "SRE book dặn tự theo dõi mức căng thẳng và gọi thêm người khi thấy quá tải. Một mình làm mọi vai là dấu hiệu quy trình yếu, không phải điểm cộng.",
        },
        {
          t: "Đổ lỗi cho team hay người gây ra sự cố.",
          why: "Người chấm nghe cách bạn nói về người khác lúc căng thẳng. Kể theo tinh thần blameless, như ở Kể chuyện thất bại & sai lầm.",
        },
        {
          t: "Kể hết phần kỹ thuật mà không nhắc khách hàng hay stakeholder.",
          why: "Gợi ý của site. Tác động lên khách và cách báo tin là nửa còn lại của xử lý sự cố, nhất là ở cấp senior.",
        },
        {
          t: "Dừng ở “đã khôi phục”, không nói thay đổi sau đó.",
          why: "Gợi ý của site. Kết thúc mạnh là thay đổi chặn được cả lớp lỗi, có số chứng minh.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Chưa từng làm commander thì kể vai ops hay communication; nói đúng vai bạn đã giữ.",
      why: "Gợi ý của site. Câu đào sâu “ai quyết rollback?” sẽ lộ vai bạn nhận quá lên.",
    },
    {
      t: "Thuộc vài con số: lúc phát hiện, lúc giảm thiểu xong, số user bị ảnh hưởng.",
      why: "Gợi ý của site. Thời gian phát hiện và thời gian khôi phục là các metric sự cố hay gặp; xem Postmortem Follow-up & Incident Metrics.",
    },
  ],
  cards: [
    [
      "Chuyện sự cố khác chuyện thất bại ở đâu?",
      "Chuyện sự cố chấm vai trò của bạn khi xử lý dưới áp lực; lỗi gây sự cố có thể không phải của bạn.",
    ],
    [
      "Thứ tự ưu tiên khi đang có sự cố là gì?",
      "Cầm máu, khôi phục dịch vụ, rồi giữ bằng chứng để tìm nguyên nhân gốc sau.",
    ],
    [
      "Ba dấu hiệu nên tuyên bố sự cố theo Google SRE book?",
      "Cần thêm team thứ hai, khách hàng thấy lỗi, hoặc chưa giải được sau một giờ phân tích tập trung.",
    ],
  ],
});
