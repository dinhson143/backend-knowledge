BK.topic({
  id: "sd-interview-rubric",
  track: "sd",
  section: "sd-framework",
  title: "Tiêu chí chấm vòng System Design",
  goal: "Tự chấm một bài giải theo bốn trục interviewer dùng và sửa đúng trục yếu",
  needs: ["delivery", "deep-dive-tradeoffs"],
  tldr: {
    t: "Interviewer chấm **bốn trục**: problem navigation, solution design, technical excellence, communication and collaboration. Mỗi trục có kiểu trượt riêng; biết trước để tự kiểm khi luyện.",
    why: "Hello Interview nêu bốn trục này là điểm chung ở nhiều công ty, dù rubric mỗi nơi đặt tên khác (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction). Họ coi problem navigation thường là phần quan trọng nhất của buổi.",
  },
  story: {
    problem: "Thuộc nhiều công nghệ vẫn trượt vì lạc đề, sa vào chi tiết vụn hoặc cãi lại góp ý của interviewer.",
    idea: "Chấm bài luyện theo đúng bốn trục interviewer dùng, rồi luyện vào trục yếu nhất.",
    tradeoff: "Rubric thật của mỗi công ty khác tên và trọng số; bốn trục chỉ là khung chung để tự kiểm.",
  },
  table: {
    head: ["Trục", "Interviewer xem gì", "Kiểu trượt hay gặp"],
    rows: [
      {
        cells: ["Problem navigation", "Chia đề mơ hồ, ưu tiên phần quan trọng, đi tới hệ chạy được.", "Hỏi requirement quá ít, sa vào phần vụn, kẹt một chỗ."],
        why: "Thêm một kiểu trượt nữa là hết giờ mà chưa có hệ chạy được cho các FR chính. Khung sáu bước giữ nhịp cho trục này. Xem Khung trả lời System Design.",
      },
      {
        cells: ["Solution design", "Cách giải từng phần và cách các phần ghép lại.", "Hiểu core concept hời hợt, bỏ qua scale, thiết kế rối khó theo dõi."],
        why: "Interviewer hỏi lý do và trade-off để phân biệt người hiểu với người học thuộc lời giải mẫu. Xem Trình bày Deep Dive & Trade-off.",
      },
      {
        cells: ["Technical excellence", "Biết công nghệ, best practice hiện tại và pattern hợp đề.", "Không biết công nghệ sẵn có, dùng cách cũ, không nhận ra pattern quen."],
        why: "Kiểu trượt \"dùng cách cũ\" gồm cả thiết kế bám theo giới hạn phần cứng đã lỗi thời. Xem Numbers to Know, Bảng chọn công nghệ và Common Patterns.",
      },
      {
        cells: ["Communication and collaboration", "Giải thích rõ, đón góp ý, cùng interviewer giải bài.", "Nói khó hiểu, phòng thủ khi bị góp ý, lạc vào chi tiết một mình."],
        why: "Buổi phỏng vấn cũng cho interviewer thấy bạn làm đồng nghiệp thế nào. Theo cách hiểu của site, góp ý của họ thường chỉ hướng họ muốn đào tiếp.",
      },
    ],
  },
  sections: [
    {
      title: "Câu tự chấm sau mỗi bài luyện",
      intro: "Site tự soạn mỗi trục một câu hỏi có hoặc không; câu trả lời \"không\" chỉ ra chỗ cần luyện.",
      points: [
        {
          t: "**Problem navigation** — mọi FR chính đã có đường đi end-to-end trên HLD trước khi tối ưu chưa?",
          why: "Design nhanh mà thiếu tính năng vẫn là sai đề. Ghi chú \"quay lại ở deep dive\" cho điểm nóng thay vì dừng lại tối ưu.",
        },
        {
          t: "**Solution design** — mỗi box trên HLD có trả lời được nó phục vụ FR nào và chết thì sao không?",
          why: "Box không phục vụ request nào là thừa; box không có câu trả lời khi chết là chỗ interviewer sẽ đào.",
        },
        {
          t: "**Technical excellence** — mỗi công nghệ đã chọn có một câu \"vì sao không dùng cái khác\" chưa?",
          why: "Nêu tên công nghệ không có lý do là dấu hiệu học thuộc. Câu so sánh cho thấy bạn biết giới hạn của nó.",
        },
        {
          t: "**Communication** — bạn có dừng lại hỏi interviewer sau mỗi bước lớn không?",
          why: "Nói lấn interviewer là lỗi hay gặp; họ có thể đang tìm một tín hiệu cụ thể (https://www.hellointerview.com/learn/system-design/in-a-hurry/delivery).",
        },
      ],
    },
    {
      title: "Hiểu đúng về rubric",
      points: [
        {
          t: "Mong đợi tăng theo cấp: **mid-level** làm tốt phần cơ bản, **senior** đi nhanh qua cơ bản để dành giờ cho chiều sâu.",
          why: "Hello Interview mô tả như vậy và nói vòng staff khác hẳn các cấp dưới (https://www.hellointerview.com/learn/system-design/in-a-hurry/introduction). Cùng một bài giải có thể đạt ở mid nhưng thiếu ở senior.",
        },
        {
          t: "Mỗi vòng cho ra một đề xuất trên thang điểm chung, rồi gộp với các vòng khác. Xem Quy trình & rubric phỏng vấn.",
          why: "Thang thường bốn bậc từ strong hire tới strong no hire, tên bậc tuỳ nơi. Trục yếu ở vòng System Design có thể kéo cả đề xuất xuống.",
        },
      ],
    },
  ],
  tips: [
    "Ghi âm một buổi luyện rồi chấm lại theo bốn trục; trục yếu nhất là thứ luyện tiếp.",
    "Bị góp ý thì nhắc lại góp ý, nói trade-off rồi điều chỉnh, không cố bảo vệ phương án cũ.",
  ],
  cards: [
    ["Bốn trục chấm vòng System Design là gì?", "Problem navigation, solution design, technical excellence, communication and collaboration."],
    ["Trục nào thường quan trọng nhất và trượt kiểu gì?", "Problem navigation: hỏi requirement quá ít, sa vào phần vụn, kẹt một chỗ, không ra hệ chạy được."],
    ["Vì sao interviewer hỏi \"vì sao\" và đổi điều kiện đề?", "Để phân biệt người hiểu trade-off với người học thuộc lời giải mẫu."],
  ],
});
