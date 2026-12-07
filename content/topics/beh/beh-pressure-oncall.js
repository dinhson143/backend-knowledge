BK.topic({
  id: "beh-pressure-oncall",
  track: "beh",
  section: "beh-stories",
  title: "Áp lực, on-call & burnout",
  goal: "Trả lời câu hỏi áp lực, on-call, burnout trung thực và cho thấy cách giữ nhịp lâu dài",
  needs: ["beh-incident-stories"],
  tldr: {
    t: "Câu hỏi áp lực chấm **cách bạn giữ nhịp lâu dài**, không chấm sức chịu đựng. Kể một giai đoạn tải cao thật, **dấu hiệu bạn nhận ra**, và việc bạn đã đổi.",
    why: "Google SRE book ghi stress có thể làm suy giảm nhận thức và dẫn tới quyết định kém (https://sre.google/sre-book/being-on-call/). Vì vậy chuyện “thức trắng nhiều tuần” không cho thấy cách làm lặp lại được; đây là suy luận của site. Khác chuyện sự cố một đêm: xem Kể chuyện incident production.",
  },
  story: {
    problem: "Hỏi “bạn xử lý áp lực thế nào”, ứng viên đáp “tôi chịu áp lực tốt, làm tới khuya cũng được”.",
    idea: "Kể một giai đoạn quá tải có số, cách bạn nhận ra, và thay đổi giúp cả team giữ nhịp.",
    tradeoff: "Kể quá sâu về kiệt sức dễ bị nghe thành rủi ro; chọn mức chia sẻ và nhấn vào việc đã đổi.",
  },
  sections: [
    {
      title: "Câu hỏi và điều người chấm tìm",
      intro: "Bốn dạng hay gặp; cột tín hiệu và cột tránh là gợi ý của site.",
      table: {
        head: ["Câu hỏi", "Tín hiệu tốt", "Nên tránh"],
        rows: [
          ["“Bạn xử lý áp lực thế nào?”", "Một cách làm cụ thể, có ví dụ đã dùng", "“Tôi không bao giờ bị áp lực.”"],
          ["“Kể về ca on-call tệ nhất.”", "Gọi thêm người, quyết định khi mệt, sửa gốc sau ca", "Kể anh hùng một mình thức trắng"],
          {
            cells: ["“Bạn từng bị burnout chưa?”", "Tự nhận ra, đã hành động, giờ làm khác", "Phủ nhận hẳn, hoặc đổ hết cho công ty cũ"],
            why: "Gợi ý của site. Chủ đề này có thể đến gián tiếp qua câu “lý do nghỉ việc”. Cách trả lời phần nghỉ việc: xem Lý do nghỉ việc & khoảng trống CV.",
          },
          {
            cells: ["“Bạn ổn với lịch on-call không?”", "Đồng ý có điều kiện, hỏi lại tải và rotation", "Gật đầu mọi thứ mà không hỏi gì"],
            why: "Gợi ý của site. Hỏi lại về tải on-call cho thấy bạn hiểu on-call bền vững cần gì. Các mốc tải tham khảo: xem On-call, runbook & Toil.",
          },
        ],
      },
    },
    {
      title: "Kể một giai đoạn quá tải",
      intro: "Năm bước theo thứ tự, từ bối cảnh tới nhịp làm việc mới; khung kể là gợi ý của site.",
      flow: true,
      points: [
        {
          t: "**Bối cảnh có số** — bao nhiêu page mỗi ca, kéo dài bao lâu, team mấy người.",
          why: "SRE book viết dấu hiệu quá tải vận hành nên đo được để đặt mục tiêu bằng số. Số trong câu chuyện cũng giúp người nghe thấy mức tải thật, không chỉ cảm giác.",
        },
        {
          t: "**Dấu hiệu bạn nhận ra** — ở hệ thống như page lặp, tự hết; ở bản thân như mệt kéo dài, xa cách công việc.",
          why: "WHO định nghĩa burn-out là hội chứng do stress nơi làm việc kéo dài chưa được quản lý. Ba chiều: kiệt sức, xa cách hoặc hoài nghi với công việc, giảm hiệu quả. WHO xếp nó là hiện tượng nghề nghiệp, không phải bệnh (https://www.who.int/news/item/28-05-2019-burn-out-an-occupational-phenomenon-international-classification-of-diseases).",
        },
        {
          t: "**Việc làm ngay** — escalate, gọi thêm người, đổi ca thay vì gánh một mình.",
          why: "SRE book xếp đường escalation rõ ràng vào nhóm nguồn lực quan trọng nhất của on-call, và ghi luôn có thể escalate sang team đối tác khi cần.",
        },
        {
          t: "**Sửa gốc** — giảm alert vô ích, viết runbook, đề xuất dừng tính năng để trả nợ vận hành.",
          why: "Gợi ý của site. Đây là phần cho thấy bạn sửa hệ thống, không chỉ chịu đựng. Cách đề xuất khoản thời gian sửa: xem Kể chuyện trả nợ kỹ thuật.",
        },
        {
          t: "**Kết quả và nhịp mới** — số page sau thay đổi, và cách bạn giữ nhịp từ đó.",
          why: "Gợi ý của site. Kết thúc bằng thói quen cụ thể như báo sớm khi quá tải, bàn giao rõ cuối ca; “tôi cố gắng nghỉ ngơi” không thêm thông tin.",
        },
      ],
    },
    {
      title: "Trung thực tới mức nào",
      points: [
        {
          t: "Nói thật giai đoạn khó, kể ở thì quá khứ và kèm thay đổi đã làm.",
          why: "Gợi ý của site. Người chấm tìm khả năng tự nhận ra và hành động; giấu hoàn toàn thì câu chuyện mất phần đáng chấm nhất.",
        },
        {
          t: "Không cần kể chi tiết sức khoẻ hay đời tư.",
          why: "Gợi ý của site. Hành vi bạn đã làm đủ trả lời câu hỏi; chi tiết riêng tư không thêm tín hiệu và bạn không có nghĩa vụ chia sẻ.",
        },
        {
          t: "Nói giới hạn của mình như một cách làm việc, không như lời xin lỗi.",
          why: "Gợi ý của site. Câu như “tôi báo lead khi một tuần có quá hai đêm bị gọi” cho thấy bạn tự quản lý tải, điều team nào cũng cần.",
        },
        {
          t: "Không chê công ty hay quản lý cũ, kể cả khi lỗi thật ở phía họ.",
          why: "Gợi ý của site. Người chấm nghe cách bạn nói về người khác. Kể dữ kiện và phần bạn đã làm, như ở Lỗi hay gặp khi trả lời behavioral.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi ngược về on-call: số page mỗi ca, rotation mấy người, bù giờ ngoài giờ ra sao.",
      why: "SRE book ghi cần bù thoả đáng cho hỗ trợ ngoài giờ; Google trả bằng nghỉ bù hoặc tiền, có trần theo tỉ lệ lương. Câu này hợp hỏi team; xem Vòng hiring manager & team match.",
    },
    {
      t: "Đừng khoe làm thêm giờ như thành tích chính của câu chuyện.",
      why: "Gợi ý của site. Làm thêm giờ không lặp lại được; người chấm muốn thấy thứ bạn đổi để không phải làm thêm nữa.",
    },
  ],
  cards: [
    [
      "Câu hỏi áp lực thật ra chấm điều gì?",
      "Cách bạn giữ nhịp lâu dài: nhận ra dấu hiệu quá tải, gọi thêm người, sửa gốc, không phải sức chịu đựng.",
    ],
    [
      "WHO mô tả burn-out bằng ba chiều nào?",
      "Kiệt sức; xa cách hoặc hoài nghi với công việc; giảm hiệu quả nghề nghiệp. Đây là hiện tượng nghề nghiệp, không phải bệnh.",
    ],
    [
      "Kể chuyện kiệt sức thì giữ ranh giới thế nào?",
      "Nói thật giai đoạn khó và việc đã đổi, bỏ chi tiết sức khoẻ, không chê chỗ cũ.",
    ],
  ],
});
