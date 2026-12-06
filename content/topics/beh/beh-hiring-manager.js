BK.topic({
  id: "beh-hiring-manager",
  track: "beh",
  section: "beh-process",
  title: "Vòng hiring manager & team match",
  goal: "Qua cuộc gọi với hiring manager: nối thành tích với việc của team và tự đánh giá team",
  needs: ["beh-recruiter-screen"],
  tldr: {
    t: "Cuộc gọi với **hiring manager** trả lời câu hỏi: bạn có hợp team này không. Ở công ty có **team match**, cuộc gọi vừa là phỏng vấn, vừa là lúc bạn chọn team.",
    why: "Hello Interview viết: ở vòng behavioral manager bị ràng buộc bởi rubric và signal, còn ở team match họ có rất nhiều quyền tự quyết (https://www.hellointerview.com/blog/team-match-survival-guide). Không phải công ty nào cũng có team match; bài nêu Meta và Google làm ví dụ. Nếu chính bạn ứng tuyển vị trí EM: xem Vòng behavioral cho engineering manager.",
  },
  story: {
    problem: "Đậu onsite, ứng viên coi team match là thủ tục, kể CV theo năm, rồi kẹt chờ team nhiều tháng.",
    idea: "Tìm hiểu team trước, đặt giả thuyết về việc họ làm, nối thành tích với việc đó.",
    tradeoff: "Mỗi manager cần chuẩn bị riêng; bạn còn phải tự quyết từ chối team không hợp.",
  },
  table: {
    head: ["Khía cạnh", "Vòng behavioral", "Team match"],
    rows: [
      {
        cells: ["Cách chấm", "Theo rubric và danh sách signal.", "Manager tự quyết có muốn bạn vào team không."],
        why: "Theo bài team match của Hello Interview. Rubric của vòng behavioral: xem Quy trình & rubric phỏng vấn.",
      },
      {
        cells: ["Đối thủ", "Chấm từng ứng viên theo thang chung.", "Manager thường gặp nhiều ứng viên rồi mới chọn."],
        why: "Hello Interview ghi manager ở công ty lớn thường gặp 3–10+ ứng viên trước khi match, nên bạn cần một ấn tượng đủ rõ để họ chốt.",
      },
      {
        cells: ["Bạn cần cho thấy", "Hành vi đã làm, kể theo STAR.", "Hiểu việc của team và bạn đóng góp được gì."],
        why: "Bài viết coi ứng viên không biết gì về team là điểm trừ rất lớn với manager: thiếu quan tâm hoặc thiếu chuẩn bị.",
      },
      {
        cells: ["Khi không đạt", "Trượt hoặc bị xếp cấp thấp hơn.", "Kẹt chờ team, hiếm khi offer bị rút."],
        why: "Hello Interview gặp ứng viên kẹt ở team match nhiều tháng, và hiếm hơn là offer dự kiến bị rút khi không match được. Down-level phần lớn đến từ vòng behavioral (https://hellointerview.substack.com/p/how-behavioral-interviews-really).",
      },
    ],
  },
  sections: [
    {
      title: "Chuẩn bị và dẫn cuộc gọi",
      intro: "Bốn bước, từ đọc về team tới lúc hỏi để kiểm giả thuyết.",
      flow: true,
      points: [
        {
          t: "**Đọc về team** — xem manager, mảng sản phẩm, bản phát hành gần đây, bài toán và ràng buộc chính của team.",
          why: "Danh sách này theo bài team match của Hello Interview. Ứng viên chưa đọc gì về team thì manager khó hình dung bạn làm gì ở đó.",
        },
        {
          t: "**Đặt 1–2 giả thuyết** — đoán team đang tập trung vào việc gì, sẵn sàng bị sửa.",
          why: "Bài viết gợi ý câu “Tôi nghĩ team làm X, nhưng có vẻ Y mới là trọng tâm, team quyết định thế nào?”. Giả thuyết sai vẫn cho thấy bạn đã tìm hiểu.",
        },
        {
          t: "**Nối thành tích với giả thuyết** — chọn vài thành tích lớn liên quan, không kể CV theo năm.",
          why: "Manager đã đọc CV; kể lại theo năm tốn thời gian. Hello Interview khuyên cho thấy bạn quan tâm kết quả như revenue, retention, cost, vì manager nhớ kỹ sư nghĩ bằng ngôn ngữ kinh doanh.",
        },
        {
          t: "**Hỏi để kiểm giả thuyết** — dùng câu hỏi cho thấy bạn sẽ đóng góp ở đâu.",
          why: "Ví dụ của bài: hỏi về analytics cho nhà quảng cáo rồi nối sang kinh nghiệm data pipeline của bạn. Câu hỏi tự đánh giá team nằm ở mục sau.",
        },
      ],
    },
    {
      title: "Câu hỏi để tự đánh giá team",
      table: {
        head: ["Câu hỏi", "Dấu hiệu xấu"],
        rows: [
          {
            cells: ["“Quý đầu tôi sẽ tham gia hoặc dẫn initiative nào?”", "Manager trả lời mơ hồ."],
            why: "Hello Interview: manager nên biết khá rõ người mới sẽ làm gì; trả lời chung chung là điều cần để ý.",
          },
          {
            cells: ["“Level mix của team hiện nay thế nào?”", "Toàn senior, staff mà scope hẹp, khi bạn muốn ownership."],
            why: "Ngược lại, team không có senior là rủi ro nếu bạn ở mid-level và cần người hướng dẫn.",
          },
          {
            cells: ["“Có ví dụ hướng kỹ thuật do một senior trong team dẫn không?”", "Chỉ nghe lời hứa, không có ví dụ."],
            why: "Bài viết nhắc manager thường ở “sell mode”, nên hỏi ví dụ cụ thể để xem bạn có thể ở vị trí đó không.",
          },
          {
            cells: ["“Tôi nói chuyện thêm với một tech lead (TL) hoặc senior IC được không?”", "Lời manager không khớp lời người trong team."],
            why: "Hello Interview coi yêu cầu này là bình thường, vì manager được huấn luyện để “bán” team nên cần tín hiệu đối chiếu từ người trong team. IC là kỹ sư không quản lý người. Dùng cuộc nói chuyện đó để hỏi on-call thật, văn hoá code review, cách quyết định và chỗ dự án hay tắc.",
          },
        ],
      },
    },
    {
      title: "Khi chưa match được",
      points: [
        {
          t: "Hỏi recruiter feedback cụ thể sau mỗi cuộc gọi: team cần kinh nghiệm khác ở phần nào.",
          why: "Theo bài team match của Hello Interview. Feedback chung chung không cho bạn biết phải đổi gì ở cuộc gọi sau.",
        },
        {
          t: "Thu gọn câu mở đầu còn khoảng **20 giây**: bạn xây loại hệ thống gì, mạnh nhất ở đâu, muốn giúp team nào.",
          why: "Mẫu của bài: “Tôi xây hệ thống loại X, mạnh nhất ở Y, đã ship Z đạt A. Tôi muốn giúp một team đang làm B.”",
        },
        {
          t: "Chỉnh nhỏ từng chỗ, không đổi cả cách nói chuyện của bạn.",
          why: "Bài viết dặn điều chỉnh nhỏ thay vì thay đổi lớn. Nếu vẫn không tiến triển, nhờ recruiter nhắm sang nhóm team hợp kinh nghiệm của bạn hơn.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đừng mở đầu bằng địa điểm, lịch on-call hay điểm khảo sát nội bộ; để các câu đó cuối buổi.",
      why: "Hello Interview cảnh báo năm phút đầu toàn câu hậu cần làm bạn trông khó chiều.",
    },
    "Hỏi recruiter từ sớm công ty có team match không, để biết sau onsite còn bước nào (gợi ý của site).",
  ],
  cards: [
    [
      "Team match khác vòng behavioral ở đâu?",
      "Behavioral chấm theo rubric và signal; ở team match, hiring manager tự quyết có muốn bạn vào team không.",
    ],
    [
      "Nên làm gì thay vì kể CV theo năm khi gặp hiring manager?",
      "Nêu vài thành tích lớn, nối với giả thuyết về việc của team, nói bằng kết quả người dùng và kinh doanh.",
    ],
    [
      "Câu trả lời nào của manager là dấu hiệu xấu?",
      "Không nói rõ được quý đầu bạn làm gì, chỉ hứa mà không có ví dụ, hoặc lời không khớp với người trong team.",
    ],
  ],
});
