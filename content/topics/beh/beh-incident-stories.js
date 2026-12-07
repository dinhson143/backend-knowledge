BK.topic({
  id: "beh-incident-stories",
  track: "beh",
  section: "beh-stories",
  title: "Kể chuyện incident production",
  goal: "Kể vai trò của bạn trong một sự cố: giảm thiểu, điều phối, báo tin và việc sau sự cố",
  needs: ["beh-failure-stories"],
  tldr: {
    t: "Chuyện sự cố cho thấy bạn **làm dưới áp lực**: cầm máu trước khi tìm gốc, **rõ ai giữ vai nào**, báo tin đều, rồi việc sau sự cố. Điểm chấm là **vai bạn giữ**.",
    why: "Khung kể này là gợi ý của site, dựa trên quy trình incident của Google SRE book (https://sre.google/sre-book/managing-incidents/); quy trình đó giảng ở Incident Response & Postmortem. Khác chuyện thất bại, lỗi gây sự cố có thể không phải của bạn; xem Kể chuyện thất bại & sai lầm.",
  },
  story: {
    problem: "Kể sự cố, ứng viên tả cả đêm debug nhưng không rõ mình giữ vai gì, ai quyết rollback, khách được báo khi nào.",
    idea: "Kể theo dòng thời gian của sự cố và nói rõ vai trò của bạn ở từng mốc.",
    tradeoff: "Nhấn vai điều phối thì phần kỹ thuật mỏng đi; chọn góc theo cấp đang ứng tuyển.",
  },
  sections: [
    {
      title: "Kể theo vai bạn đã giữ",
      intro: "Vai lấy theo quy trình incident của Google SRE book; cột kể gì và câu đào sâu là gợi ý của site.",
      table: {
        head: ["Vai bạn giữ", "Nhấn vào", "Câu đào sâu nên chuẩn bị"],
        rows: [
          {
            cells: ["**Incident commander**", "Cách bạn chia việc và quyết khi thiếu thông tin.", "“Vì sao chọn rollback thay vì sửa nóng?”"],
            why: "Commander giữ bức tranh tổng và các việc chưa giao; định nghĩa đầy đủ bốn vai ở Incident Response & Postmortem. Chuyện commander hợp với cấp senior trở lên (gợi ý của site).",
          },
          ["**Ops**", "Giả thuyết, thay đổi đã làm, cách tránh làm tệ hơn.", "“Làm sao biết thay đổi đó không gây thêm lỗi?”"],
          {
            cells: ["**Communication**", "Nhịp cập nhật, nội dung, ai được báo.", "“Khách hàng biết tin lúc nào, qua đâu?”"],
            why: "Cách viết cập nhật cho stakeholder và status page: xem Incident communication & status page.",
          },
          ["**Người được gọi vào**", "Phần chuyên môn bạn đóng góp và cách bạn nhận việc từ commander.", "“Ai giao việc cho bạn, bạn báo lại thế nào?”"],
        ],
      },
    },
    {
      title: "Mạch kể theo dòng thời gian",
      intro: "Sáu mốc theo thứ tự của một sự cố; mỗi mốc nói bạn làm gì và quyết gì.",
      flow: true,
      points: [
        {
          t: "**Phát hiện và tuyên bố** — ai phát hiện, khi nào tuyên bố sự cố, dựa vào dấu hiệu nào.",
          why: "Nêu dấu hiệu cụ thể như khách thấy lỗi hay cần thêm team, vì đó là tiêu chí tuyên bố của SRE book (https://sre.google/sre-book/managing-incidents/). Người nghe thấy bạn quyết theo tiêu chí, không theo cảm giác.",
        },
        {
          t: "**Nhận vai** — nói bạn giữ vai nào và ai giữ các vai còn lại.",
          why: "Một câu như “tôi làm commander, A làm ops, B báo tin” trả lời trước câu đào sâu về phần của bạn (gợi ý của site).",
        },
        {
          t: "**Cầm máu trước** — rollback, tắt feature flag hay chuyển traffic trước khi tìm nguyên nhân gốc.",
          why: "SRE book ghi thứ tự “stop the bleeding, restore service, and preserve the evidence for root-causing”. Khi kể, nêu thời điểm giảm thiểu xong và cái giá của lựa chọn đó.",
        },
        {
          t: "**Báo tin đều** — cập nhật stakeholder theo nhịp cố định, ghi diễn biến vào tài liệu chung.",
          why: "Phần này hay bị bỏ khi kể, dù vai communication là một trong bốn vai của quy trình (gợi ý của site). Xem Incident communication & status page.",
        },
        {
          t: "**Bàn giao rõ ràng** — sự cố kéo qua ca thì kể bạn bàn giao hoặc nhận bàn giao ra sao.",
          why: "SRE book dặn bàn giao chỉ xong khi người nhận xác nhận rõ ràng. Mốc này chỉ cần khi sự cố thật sự kéo dài.",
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
          why: "SRE book dặn tự theo dõi mức căng thẳng và gọi thêm người khi thấy quá tải. Người chấm có thể đọc chuyện một mình làm mọi vai là thiếu phối hợp (suy luận của site). Câu hỏi về tải kéo dài: xem Áp lực, on-call & burnout.",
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
      "Câu nào nên có ngay đầu chuyện sự cố?",
      "Câu nói rõ bạn giữ vai nào và ai giữ các vai còn lại, để người nghe biết phần nào là của bạn.",
    ],
    [
      "Vì sao không nên kể mình thức trắng sửa một mình?",
      "Sự cố cần chia vai và gọi thêm người khi quá tải; làm một mình mọi vai dễ bị đọc là thiếu phối hợp.",
    ],
  ],
});
