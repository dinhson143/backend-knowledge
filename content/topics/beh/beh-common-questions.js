BK.topic({
  id: "beh-common-questions",
  track: "beh",
  section: "beh-stories",
  title: "Câu hỏi behavioral hay gặp",
  goal: "Trả lời nhóm câu hỏi xung đột, thất bại, ownership, mơ hồ",
  needs: ["beh-star-stories"],
  tldr: {
    t: "Câu hỏi behavioral gom lại khoảng **mười nhóm**, mỗi nhóm kiểm một tín hiệu. Nhận ra nhóm, chọn chuyện trong ngân hàng, kể STAR nhấn đúng tín hiệu.",
    why: "Mười nhóm là cách site gom danh sách khoảng 30 câu hay gặp của Tech Interview Handbook (https://www.techinterviewhandbook.org/behavioral-interview-questions/). Cùng một chuyện, câu xung đột thì nhấn cách nói chuyện, câu kỹ thuật thì nhấn quyết định.",
  },
  story: {
    problem: "Bị hỏi “bất đồng với manager”, ứng viên kể thiết kế cache rất hay nhưng lạc đề.",
    idea: "Học theo nhóm, không theo từng câu; ngân hàng câu chuyện gắn nhãn theo đúng các nhóm này.",
    tradeoff: "Câu rơi vào hai nhóm thì chọn chuyện có tín hiệu mạnh nhất và nói rõ đang trả lời khía cạnh nào.",
  },
  table: {
    head: ["Nhóm câu hỏi", "Người hỏi tìm tín hiệu gì", "Nên kể", "Bẫy"],
    rows: [
      {
        cells: ["**Xung đột / bất đồng**", "Tôn trọng, dựa dữ liệu, rồi cam kết", "Bất đồng kỹ thuật giải bằng dữ liệu", "Kể người kia sai hoàn toàn"],
        why: "Chuyện tốt cho thấy bạn hiểu lý do bên kia và vẫn làm hết sức khi phương án mình không được chọn (“disagree and commit”). Xem Ảnh hưởng & bất đồng ở mức senior.",
      },
      {
        cells: ["**Thất bại / sai lầm**", "Nhận trách nhiệm, sửa gốc, thay đổi", "Lỗi thật, hậu quả vừa, đổi lâu dài", "Thất bại giả (“quá cầu toàn”); đổ lỗi"],
        why: "Postmortem không đổ lỗi, kèm checklist hay công cụ mới sau đó, là kết thúc mạnh. Xem Kể chuyện thất bại & sai lầm.",
      },
      {
        cells: ["**Dự án / bug khó nhất**", "Kỹ thuật sâu, tiếp cận có hệ thống", "Chuyện mạnh nhất, có quyết định, số liệu", "Kể dài hệ thống, ít suy luận"],
        why: "Đây là cửa vào Kể sâu về dự án. Với bug, cách thu hẹp (log, trace, tái hiện, chia đôi) quan trọng hơn con bug. Mạch kể đầy đủ: xem Kể chuyện bug khó & kiên trì.",
      },
      {
        cells: ["**Deadline / ưu tiên / áp lực**", "Cắt phạm vi, báo sớm, trade-off chủ động", "Chọn giữa chất lượng và thời hạn", "Chỉ trả lời “tôi làm thêm giờ”"],
        why: "Làm thêm giờ không lặp lại được. Tín hiệu tốt: báo rủi ro sớm, cắt phần ít giá trị, nói rõ nợ kỹ thuật nào trả lúc nào. Xem Ưu tiên khi thiếu thời gian.",
      },
      {
        cells: ["**Mơ hồ**", "Tự làm rõ, chia nhỏ, ra bản sớm", "Việc không spec mà bạn tự định hình", "Chờ người khác; hoặc làm luôn không hỏi"],
        why: "Càng lên cấp càng ít ai đưa yêu cầu rõ. Hỏi đúng người, ghi giả định, giao bản nhỏ để kiểm rồi mới làm lớn.",
      },
      {
        cells: ["**Ownership / chủ động**", "Thấy vấn đề, tự nhận, theo tới cùng", "Việc không ai giao mà bạn làm", "Làm ngoài phạm vi không báo ai"],
        why: "Ownership gồm cả phần không thú vị (monitoring, tài liệu, dọn dẹp). Tự ý làm không đồng bộ lại là tín hiệu xấu về hợp tác.",
      },
      {
        cells: ["**Feedback**", "Không phòng thủ; góp ý rõ, tử tế", "Góp ý làm bạn đổi cách làm", "Góp ý vặt; kể “bắt lỗi” người khác"],
        why: "Câu này đo khả năng tiến bộ: góp ý gì, bạn làm khác ra sao, kết quả thế nào.",
      },
      {
        cells: ["**Ảnh hưởng không cần quyền**", "Dẫn dắt bằng lý lẽ, dữ liệu, prototype", "Đề xuất kỹ thuật được áp dụng", "Thắng nhờ chức danh hoặc cấp trên ép"],
        why: "Senior phải thuyết phục người không báo cáo cho mình. Nêu cách bạn giảm rủi ro cho từng bên (thử nhỏ, rollback dễ).",
      },
      {
        cells: ["**Học nhanh / công nghệ mới**", "Phương pháp học: nguồn, thử, hỏi", "Nắm thứ mới để giải việc thật", "Liệt kê công nghệ, không có vấn đề"],
        why: "Người chấm muốn thấy phương pháp (tài liệu chính thức, dựng thử nhỏ, hỏi người biết), không phải danh sách kỹ năng.",
      },
      {
        cells: ["**Động lực / phù hợp**", "Lý do thật, hướng tới, không chạy trốn", "Điều cụ thể về sản phẩm, bài toán", "Chê công ty cũ; câu dùng mọi nơi"],
        why: "Không cần STAR nhưng cần chuẩn bị 2–3 lý do cụ thể. Nói xấu chỗ cũ khiến người nghe đoán bạn cũng sẽ nói vậy về họ. Xem Câu hỏi động lực & định hướng.",
      },
    ],
  },
  sections: [
    {
      title: "Cùng ngân hàng chuyện, nhấn đúng tín hiệu",
      intro: "Chuyện lấy từ ngân hàng ở Khung STAR; ở đây chỉ ghi phần cần nhấn cho từng câu.",
      table: {
        head: ["Câu hỏi", "Chuyện chọn", "Nhấn vào"],
        rows: [
          {
            cells: ["“Kể lần bạn bất đồng với tech lead.”", "Cache hay read replica", "Hỏi rõ lo ngại bên kia, đo thử, rồi cam kết"],
            why: "Kết thúc tốt là mỗi phương án dùng đúng chỗ, không phải “tôi thắng”. Chi tiết kỹ thuật chỉ đủ để người nghe theo kịp.",
          },
          {
            cells: ["“Kể về một sai lầm của bạn.”", "Migration khoá bảng", "Nhận lỗi, sửa gốc bằng quy trình"],
            why: "Bản kể STAR đầy đủ của chuyện này: xem Khung STAR. Phần nhấn là thay đổi lâu dài, không phải kỹ thuật migration.",
          },
          {
            cells: ["“Bạn làm gì khi yêu cầu không rõ?”", "Báo cáo đối soát không spec", "Hỏi người dùng thật, ghi giả định, giao bản đầu sớm"],
            why: "Người chấm tìm cách bạn tự định hình việc; con số kết quả chỉ để chốt chuyện.",
          },
          {
            cells: ["“Kể về dự án khó nhất.”", "Tách thông báo khỏi đặt hàng bằng queue", "Quyết định kỹ thuật, cái giá, số trước và sau"],
            why: "Câu này mở cửa cho đào sâu kiến trúc: xem Kể sâu về dự án.",
          },
        ],
      },
    },
    {
      title: "Câu hỏi đào sâu nên chuẩn bị sẵn",
      points: [
        {
          t: "“Nếu làm lại, bạn làm khác gì?”",
          why: "Gần như luôn được hỏi. Có sẵn một điểm cụ thể (đo sớm hơn, chia nhỏ rollout) thay vì “không có gì”.",
        },
        {
          t: "“Người kia phản ứng thế nào? Giờ hai người làm việc ra sao?”",
          why: "Câu xung đột kiểm quan hệ có được giữ không. Kết thúc tốt là vẫn hợp tác, thậm chí tin nhau hơn.",
        },
        {
          t: "“Số liệu đó đo bằng cách nào?”",
          why: "Biết nguồn số (dashboard, trace, khảo sát) làm số đáng tin. Không nhớ chính xác thì nói khoảng và nói là ước lượng.",
        },
        {
          t: "“Phần nào là của bạn, phần nào của team?”",
          why: "Đã kể bằng “tôi” và ghi công rõ thì câu này dễ; không thì người hỏi phát hiện bạn chỉ đứng ngoài.",
        },
      ],
    },
    {
      title: "Không có câu chuyện phù hợp thì sao",
      points: [
        {
          t: "Xin vài giây, chọn chuyện gần nhất, nói rõ gần chỗ nào (“Tôi chưa xung đột với manager, nhưng từng bất đồng với tech lead…”).",
          why: "Im lặng vài giây không bị trừ điểm; bịa hoặc lạc đề mới bị.",
        },
        {
          t: "Câu giả định (“Bạn sẽ làm gì nếu…”) vẫn neo vào chuyện thật: nêu cách làm, rồi “tôi từng gặp chuyện gần như vậy…”.",
          why: "Câu giả định ai cũng nói hay được; bằng chứng thật nặng hơn hẳn. Google re:Work phân biệt: câu hành vi cho thấy khuôn mẫu bạn đã làm, câu giả định cho thấy cách bạn xử lý tình huống mới (https://rework.withgoogle.com/intl/en/guides/a-guide-to-structured-interviewing-for-better-hiring-practices).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Viết bảng chéo: hàng là nhóm câu hỏi, cột là câu chuyện; nhóm nào trống thì tìm thêm chuyện.",
      why: "Thường thiếu nhất là thất bại và xung đột, vì không ai thích nhớ lại.",
    },
    {
      t: "Đừng dùng một chuyện quá hai lần trong cùng một vòng phỏng vấn.",
      why: "Người chấm cần nhiều bằng chứng độc lập; lặp chuyện làm hồ sơ mỏng đi.",
    },
  ],
  cards: [
    [
      "Câu hỏi về xung đột muốn kiểm tra điều gì?",
      "Bất đồng có tôn trọng, đưa về dữ liệu, giữ quan hệ, vẫn cam kết khi phương án mình không được chọn.",
    ],
    [
      "Câu trả lời “thất bại” nào bị đánh giá thấp?",
      "Thất bại giả (thực chất là khoe), đổ lỗi, hoặc không thay đổi gì sau đó.",
    ],
    [
      "“Tôi làm thêm giờ cho kịp deadline” thiếu gì?",
      "Kỹ năng lặp lại được: báo rủi ro sớm, cắt phạm vi có ý thức, nói rõ nợ kỹ thuật và kế hoạch trả.",
    ],
  ],
});
