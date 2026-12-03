BK.topic({
  id: "beh-self-intro",
  track: "beh",
  section: "beh-process",
  title: "Tự giới thiệu & hỏi ngược",
  goal: "Giới thiệu bản thân trong 2 phút và chuẩn bị câu hỏi cho interviewer",
  tldr: {
    t: "Tự giới thiệu là **elevator pitch** ba phần: bạn là ai, điểm nổi bật có số, vì sao hợp vị trí. Cuối buổi luôn có **câu hỏi ngược**.",
    why: "Tech Interview Handbook chỉ dặn pitch phải ngắn và thẳng; khoảng 2 phút là gợi ý của site. Interviewer chờ bạn hỏi, và câu hỏi cho thấy bạn quan tâm điều gì.",
  },
  story: {
    problem: "“Giới thiệu về bạn” thành năm phút kể từ năm nhất đại học, người nghe hết chú ý trước phần quan trọng.",
    idea: "Viết sẵn ba phần, chọn điểm nổi bật hợp vị trí, tập nói thành tiếng tới khi trôi chảy.",
    tradeoff: "Phải sửa lại cho từng công ty; thuộc từng chữ thì nghe như đọc bài.",
  },
  sections: [
    {
      title: "Ba phần của lời tự giới thiệu",
      intro: "Nói theo thứ tự nền tảng, điểm nổi bật, vì sao hợp.",
      as: "flow",
      flow: true,
      table: {
        head: ["Phần", "Nói gì", "Tránh"],
        rows: [
          {
            cells: ["Nền tảng", "Nói bạn đang làm gì, ở đâu, mảng nào.", "Kể từng công việc theo năm."],
            why: "Handbook gọi đây là bản rút gọn của CV và dặn tránh “bài học lịch sử” (https://www.techinterviewhandbook.org/self-introduction/).",
          },
          {
            cells: ["Điểm nổi bật", "Nêu 1–2 dự án, có số hoặc khó khăn.", "Đi sâu chi tiết kỹ thuật."],
            why: "Chỉ nói bản tóm tắt để interviewer tự hỏi tiếp; phần sâu xem Kể sâu về dự án.",
          },
          {
            cells: ["Vì sao hợp", "Nối kinh nghiệm, stack trùng và điểm riêng với vị trí.", "Chuyện không liên quan tới vị trí."],
            why: "Câu này nối bạn với việc họ cần tuyển, nên nói cuối để người nghe nhớ.",
          },
        ],
      },
    },
    {
      title: "Ví dụ khung 2 phút của một kỹ sư backend",
      flow: true,
      points: [
        "**Nền tảng**: “Tôi làm backend 4 năm, hiện ở team thanh toán, lo phần đặt hàng và thông báo.”",
        {
          t: "**Điểm nổi bật**: “Tôi tách gửi thông báo khỏi đặt hàng bằng queue, p99 giảm từ 1,8 s xuống 250 ms.”",
          why: "Một con số chốt là đủ; interviewer thấy hay thì sẽ hỏi tiếp. Khi bị hỏi tiếp, kể theo sáu phần ở Kể sâu về dự án.",
        },
        "**Vì sao hợp**: “Vị trí này cần hệ thống event-driven, đúng việc tôi làm hằng ngày.”",
      ],
    },
    {
      title: "Câu hỏi ngược cho interviewer",
      points: [
        {
          t: "Chuẩn bị 2–3 câu từ năm nhóm: **công việc kỹ thuật**, vai trò, văn hoá, cách quản lý team, hướng đi công ty.",
          why: "Năm nhóm theo Tech Interview Handbook; câu hỏi còn giúp bạn phát hiện dấu hiệu xấu (https://www.techinterviewhandbook.org/final-questions/). Con số 2–3 câu là gợi ý của site.",
        },
        "Kỹ thuật: “Team đang gặp thách thức kỹ thuật gì?”, “Quyết định kỹ thuật ban đầu nào giờ tốn kém nhất?”",
        "Vai trò: “Nếu tôi vào team, vấn đề quan trọng nhất anh chị muốn tôi giải là gì?”",
        "Văn hoá: “Điều gì làm anh chị khó chịu nhất khi làm ở đây?”",
        {
          t: "Hỏi đúng người: câu về cách quản lý team hợp với engineering manager hoặc lãnh đạo.",
          why: "Handbook ghi nhóm câu về quản lý hợp nhất với engineering manager hoặc senior leader.",
        },
        {
          t: "Tránh câu tra được trên trang chủ công ty; lương và phúc lợi để hỏi recruiter (gợi ý của site).",
          why: "Câu tra được cho thấy bạn chưa tìm hiểu. Interviewer kỹ thuật thường không quyết chuyện lương. Khi đã có offer: xem Đọc offer & đàm phán.",
        },
      ],
    },
  ],
  tips: [
    "Hẹn giờ khi tập; quá 2 phút thì cắt bớt phần nền tảng trước.",
    "Ghi câu hỏi ngược ra giấy, ghi luôn câu trả lời để so giữa các công ty.",
  ],
  cards: [
    [
      "Tự giới thiệu gồm ba phần nào?",
      "Nền tảng (đang làm gì), điểm nổi bật có số, vì sao hợp vị trí.",
    ],
    [
      "Lỗi hay gặp nhất khi tự giới thiệu?",
      "Kể lại toàn bộ lịch sử theo năm, hoặc đi sâu chi tiết kỹ thuật thay vì để interviewer hỏi tiếp.",
    ],
    [
      "Vì sao luôn phải có câu hỏi ngược?",
      "Interviewer chờ bạn hỏi; câu hỏi cho thấy bạn quan tâm gì và giúp bạn đánh giá team.",
    ],
  ],
});
