BK.topic({
  id: "beh-ownership-ambiguity",
  track: "beh",
  section: "beh-stories",
  title: "Ownership & việc mơ hồ",
  goal: "Kể chuyện nhận việc mơ hồ, tự định nghĩa vấn đề và theo việc tới khi có kết quả",
  needs: ["beh-common-questions"],
  tldr: {
    t: "**Ownership** (làm chủ việc) là tự nhận việc và theo tới kết quả. Với việc mơ hồ, người chấm nghe cách bạn **biến ẩn số thành kế hoạch**: hỏi gì, thử gì, hoãn gì.",
    why: "Tech Interview Handbook chấm mục unstructured work bằng câu: bạn nhận ownership trong tình huống mơ hồ tốt tới đâu (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Hello Interview dặn đừng kể mơ hồ như chuyện tự xảy ra; hãy kể bạn đã hỏi gì, thử gì, hoãn gì và vì sao (https://www.hellointerview.com/community/questions/ambiguity-uncertainty-project/cmn3i33gy00un07adhjva67sw).",
  },
  story: {
    problem: "Ứng viên kể “sếp giao việc chưa rõ, tôi chờ spec rồi làm”, không có quyết định nào của mình.",
    idea: "Kể vòng lặp: định nghĩa vấn đề, ghi giả định, thử nhỏ để kiểm, chốt hướng, rồi theo tới khi đo được kết quả.",
    tradeoff: "Tự định hình việc nhanh hơn chờ spec, nhưng dễ đi lệch nếu không báo sớm cho người quyết.",
  },
  sections: [
    {
      title: "Từ việc mơ hồ tới kết quả",
      intro: "Sáu bước một chuyện ownership tốt thường đi qua. Người chấm hay đào vào bước 3 và 4: bạn quyết thế nào khi thiếu thông tin.",
      flow: true,
      points: [
        {
          t: "**Nhận việc rõ ràng** — nói với người liên quan phần nào bạn chịu trách nhiệm tới cuối.",
          why: "Amazon viết leader hành động thay cho cả công ty, không chỉ team mình, và không bao giờ nói “đó không phải việc của tôi” (Ownership, https://www.aboutamazon.com/about-us/leadership-principles). Nhận bằng lời giúp người khác biết hỏi ai.",
        },
        {
          t: "**Định nghĩa vấn đề** — viết ai đang gặp khó, gặp khó gì, và đo thành công bằng chỉ số nào.",
          why: "Câu đầu của chuyện nên là vấn đề đã được bạn viết lại cho rõ, vì người chấm muốn thấy bạn biến yêu cầu mơ hồ thành kế hoạch làm được. Cách viết một câu vấn đề là gợi ý của site.",
        },
        {
          t: "**Tách ẩn số, ghi giả định** — liệt kê điều chưa biết, xếp theo rủi ro, ghi giả định bạn tạm dùng.",
          why: "Hello Interview nói người chấm muốn nghe bạn coi điều gì là rủi ro và giảm rủi ro đó thế nào. Giả định ghi ra giấy thì kiểm được và người khác sửa được.",
        },
        {
          t: "**Thu hẹp ẩn số** — dùng việc nhỏ: hỏi đúng người, đọc dữ liệu, làm prototype trước khi làm lớn.",
          why: "Amazon viết nhiều quyết định đảo ngược được và không cần nghiên cứu quá kỹ (Bias for Action). Việc nhỏ trả lời ẩn số rủi ro nhất trước, nên phần làm lớn ít phải làm lại.",
        },
        {
          t: "**Chốt hướng và báo** — gửi kế hoạch kèm giả định cho người quyết, nói rõ phần nào đã hoãn.",
          why: "Bước này biến việc tự làm thành việc được đồng ý. Thiếu bước này là bẫy “làm ngoài phạm vi không báo ai” mà người chấm coi là tín hiệu xấu về hợp tác.",
        },
        {
          t: "**Theo tới cùng** — rollout, đo chỉ số đã đặt, dọn phần tạm và bàn giao tài liệu.",
          why: "Amazon viết leader nghĩ dài hạn và không hy sinh giá trị dài hạn cho kết quả ngắn hạn. Phần không thú vị (monitoring, tài liệu, dọn dẹp) là chỗ phân biệt người làm chủ với người chỉ giao code.",
        },
      ],
    },
    {
      title: "Bẫy khi kể",
      points: [
        {
          t: "Chờ lead nói từng bước thay vì tự thu hẹp ẩn số.",
          why: "Đây là nhận xét của site. Chuyện như vậy cho thấy bạn làm tốt việc đã rõ, không cho thấy bạn xử lý được việc mơ hồ.",
        },
        {
          t: "Làm luôn phần đã hiểu và hy vọng phần còn lại tự rõ.",
          why: "Đây là nhận xét của site: phần chưa hiểu thường là phần rủi ro nhất. Bắt đầu từ phần dễ khiến rủi ro lộ ra muộn, khi đã tốn công.",
        },
        {
          t: "Chép pattern của tính năng khác và đoán requirement để khỏi chậm.",
          why: "Hello Interview dùng đúng tình huống này làm câu trả lời kém mẫu. Đoán mà không ghi giả định và không kiểm thì không có gì để kể về cách bạn ra quyết định.",
        },
        {
          t: "Chỉ kể kết quả cuối, không kể cách quyết khi thiếu thông tin.",
          why: "Hello Interview dặn giải thích cách bạn quyết với thông tin chưa đủ, không chỉ việc cuối cùng bạn có đáp án.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Scope của chuyện phải khớp cấp bạn ứng tuyển. Xem Tín hiệu senior.",
      why: "Theo Tech Interview Handbook, chuyện mơ hồ ở senior cần sự thống nhất của stakeholder trong team hoặc tổ chức, thường từ ba người; ở staff thường từ hai team.",
    },
    {
      t: "Kết chuyện bằng điều người khác dùng lại được: tài liệu, quy trình, kế hoạch mẫu.",
      why: "Hello Interview nói ở cấp cao người chấm nghe xem bạn giảm mơ hồ chỉ cho mình hay cho cả nhóm người.",
    },
  ],
  cards: [
    [
      "Một chuyện việc mơ hồ tốt cần nói rõ ba điều gì?",
      "Bạn đã hỏi gì, đã thử gì, đã hoãn gì, kèm lý do cho từng lựa chọn.",
    ],
    [
      "Vì sao phải báo kế hoạch trước khi làm lớn?",
      "Để người quyết sửa giả định sớm; tự làm không báo bị coi là tín hiệu xấu về hợp tác.",
    ],
    [
      "Ownership khác chủ động làm thêm ở đâu?",
      "Ownership gồm theo tới kết quả đo được, kể cả phần không thú vị như monitoring, tài liệu, dọn phần tạm.",
    ],
  ],
});
