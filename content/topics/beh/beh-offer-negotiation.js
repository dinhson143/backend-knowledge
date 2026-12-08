BK.topic({
  id: "beh-offer-negotiation",
  track: "beh",
  section: "beh-process",
  title: "Đọc offer & đàm phán",
  goal: "Tách các phần của offer và đàm phán bằng lý do, thông tin và phương án thay thế",
  needs: ["beh-interview-process"],
  tldr: {
    t: "Offer đầu tiên **hiếm khi là gói tốt nhất**. Hiểu từng phần (lương cứng, bonus, equity, vesting), giữ thông tin, có **phương án thay thế**, và đưa lý do cho mỗi đề nghị.",
    why: "Tech Interview Handbook viết offer đầu tiên không bao giờ là gói tốt nhất công ty có thể đưa, và recruiter thường chờ ứng viên đàm phán (https://www.techinterviewhandbook.org/negotiation/). Topic chỉ nói khái niệm; mức lương cụ thể tuỳ thị trường nên site không ghi.",
  },
  story: {
    problem: "Nhận offer qua điện thoại, ứng viên đồng ý ngay, sau đó mới biết equity có cliff một năm.",
    idea: "Ghi lại mọi chi tiết, hỏi rõ từng phần, hẹn thời gian trả lời rồi mới đàm phán.",
    tradeoff: "Kéo dài quá lâu hoặc ép quá mức có thể làm mất thiện cảm; phải luôn tỏ ra muốn nhận.",
  },
  diagrams: [
    {
      src: "content/svg/beh-offer-negotiation-vesting.svg",
      caption: "Lịch vesting theo ví dụ của Handbook: chưa vest gì trước mốc cliff 12 tháng, nhận 1/4 ở tháng 12, rồi mỗi tháng thêm 1/48 tới tháng 48.",
      source: "https://www.techinterviewhandbook.org/understanding-compensation/",
    },
  ],
  table: {
    head: ["Phần của offer", "Là gì", "Cần hỏi"],
    rows: [
      {
        cells: ["**Base salary**", "Lương cố định, phần duy nhất không biến động.", "Kỳ xét tăng lương diễn ra thế nào."],
        why: "Handbook gọi base là khoản cố định nhận được khi đi làm (https://www.techinterviewhandbook.org/understanding-compensation/). Câu hỏi về kỳ tăng lương là gợi ý của site.",
      },
      {
        cells: ["**Performance bonus**", "Thưởng theo kỳ, tính bằng hệ số trên lương cứng.", "Hệ số mục tiêu và cách đánh giá cá nhân."],
        why: "Theo Handbook, mức thưởng nhân theo cấp bậc, kết quả cá nhân và kết quả công ty, nên con số thật có thể lệch xa mục tiêu.",
      },
      {
        cells: ["**Equity: RSU**", "Cổ phần được cấp thẳng, không phải trả tiền mua.", "Tổng số cổ phần và lịch vesting."],
        why: "Handbook gọi stock grant là Restricted Stock Unit. Ở công ty đại chúng, RSU bán được trong khung thời gian giao dịch công ty cho phép.",
      },
      {
        cells: ["**Equity: stock option**", "Quyền mua cổ phần ở **strike price**, phải trả tiền mới sở hữu.", "Strike price, công ty còn private không."],
        why: "Handbook ghi equity ở công ty chưa IPO hoặc chưa được mua lại thường chưa thành tiền được.",
      },
      {
        cells: ["**Vesting & cliff**", "Lịch nhận equity dần; cliff là thời gian tối thiểu trước lần nhận đầu.", "Cliff bao lâu, nhận theo tháng, quý hay năm."],
        why: "Handbook ghi vesting thường kéo dài 4 năm. Ví dụ của Handbook: vesting 4 năm, cliff một năm, nhận một phần tư ở mốc một năm rồi chia đều theo tháng.",
      },
      {
        cells: ["**Signing bonus**", "Khoản thưởng một lần khi vào làm.", "Có phải trả lại nếu nghỉ sớm không."],
        why: "Handbook ghi có thể kèm điều kiện trả lại phần tỷ lệ nếu nghỉ trước một năm.",
      },
    ],
  },
  sections: [
    {
      title: "Các bước từ lúc nhận offer",
      flow: true,
      points: [
        {
          t: "**Ghi lại mọi thứ**: chép mọi chi tiết của cuộc gọi với recruiter, cả phần không phải tiền.",
          why: "Quy tắc 1 trong mười quy tắc đàm phán mà Handbook tóm tắt từ Haseeb Qureshi (https://www.techinterviewhandbook.org/negotiation-rules/). Team, dự án đầu, người hướng dẫn dễ quên nhưng ảnh hưởng quyết định.",
        },
        {
          t: "**Giữ cửa mở**: cảm ơn, tỏ ra hào hứng, xin thời gian trả lời thay vì nhận ngay.",
          why: "Quy tắc 2 và 4: không cam kết trước khi đủ thông tin, và luôn tích cực với công ty dù offer chưa tốt. Sự hào hứng của bạn là lợi thế thật.",
        },
        {
          t: "**Giữ thông tin**: không tiết lộ thu nhập hiện tại, chỉ hỏi để làm rõ chi tiết offer.",
          why: "Quy tắc 3: muốn giữ thế đàm phán thì giữ thông tin. Công ty có thể hỏi ở nhiều giai đoạn khác nhau, nên chuẩn bị sẵn cách từ chối lịch sự.",
        },
        {
          t: "**Tạo phương án thay thế**: báo các công ty khác rằng bạn đã có offer.",
          why: "Quy tắc 6: offer nào cũng hết hạn, nên mục tiêu là có nhiều offer chồng thời gian. Việc này tạo độ khẩn cho các quy trình còn lại.",
        },
        {
          t: "**Đề nghị kèm lý do**: mỗi yêu cầu nêu một lý do cụ thể, rõ ưu tiên và mốc thời gian.",
          why: "Quy tắc 7 và 10: lý do làm đề nghị chính đáng, recruiter dễ bảo vệ bạn trong nội bộ. Nói rõ điều gì khiến bạn ký thì công ty biết đường thắng bạn.",
        },
        {
          t: "**Chốt bằng văn bản**: đọc kỹ offer letter, đối chiếu với ghi chép trước khi ký.",
          why: "Bước này là gợi ý của site, nối tiếp quy tắc ghi lại mọi thứ. Chỗ lệch giữa lời nói và văn bản nên hỏi lại trước khi ký.",
        },
      ],
    },
    {
      title: "Ngoài tiền còn đàm phán gì",
      points: [
        {
          t: "Team, dự án đầu tiên, người mentor, ngân sách đào tạo đều là thứ đàm phán được.",
          why: "Quy tắc 8: tiền là một trong nhiều thứ cần tối ưu. Những điều kiện này quyết định bạn học được gì trong năm đầu.",
        },
        {
          t: "Signing bonus chỉ xin được một lần lúc vào; stock thường là thứ công ty dễ cho nhất.",
          why: "Quy tắc 9: lương cứng còn tăng được khi đã vào làm, signing bonus thì không. Theo Handbook, stock dễ đưa vì gắn lợi ích hai bên và giữ tiền mặt cho công ty.",
        },
        {
          t: "Ngày bắt đầu và mốc trả lời offer cũng là điều khoản có thể đề nghị.",
          why: "Gợi ý của site. Mốc trả lời dài hơn giúp bạn chờ kết quả các quy trình khác.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Đồng ý ngay trong cuộc gọi báo offer, trước khi biết hết các phần.",
          why: "Suy luận của site từ quy tắc 2: đã đồng ý thì công ty biết bạn nhận, đề nghị sau đó khó có trọng lượng.",
        },
        {
          t: "Coi equity của công ty private như tiền mặt khi so hai offer.",
          why: "Handbook ghi equity chưa IPO hoặc chưa được mua lại thường chưa thành tiền được. So bằng lương cứng trước, equity tính như phần có rủi ro.",
        },
        {
          t: "Đàm phán với offer mà bạn chắc chắn không nhận.",
          why: "Quy tắc 10: đừng làm mất thời gian bên kia. Từ chối lịch sự giữ được quan hệ cho lần ứng tuyển sau.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Viết sẵn câu trả lời khi bị hỏi thu nhập hiện tại hoặc mức mong muốn, tập nói thành tiếng.",
      why: "Gợi ý của site. Câu bị hỏi bất ngờ dễ làm lộ thông tin; câu đã tập thì trả lời bình tĩnh.",
    },
    "Lập bảng so sánh offer theo từng phần, cột cuối ghi điều kiện không phải tiền.",
  ],
  cards: [
    [
      "RSU và stock option khác nhau ở đâu?",
      "RSU là cổ phần được cấp, không phải trả tiền. Option chỉ là quyền mua cổ phần ở strike price, phải trả tiền mới sở hữu.",
    ],
    [
      "Vesting cliff là gì?",
      "Thời gian tối thiểu trước khi equity bắt đầu vest, ví dụ một năm trong lịch vesting 4 năm.",
    ],
    [
      "Vì sao mỗi đề nghị khi đàm phán nên kèm lý do?",
      "Lý do làm đề nghị chính đáng, giúp recruiter có lý lẽ bảo vệ bạn khi xin duyệt nội bộ.",
    ],
  ],
});
