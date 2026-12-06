BK.topic({
  id: "beh-em-round",
  track: "beh",
  section: "beh-process",
  title: "Vòng behavioral cho engineering manager",
  goal: "Chuẩn bị chuyện quản lý: phát triển người, xử lý hiệu suất, tuyển người, quyết định khó",
  needs: ["beh-senior-signals", "beh-mentoring"],
  tldr: {
    t: "Ứng viên **engineering manager** (EM, quản lý trực tiếp kỹ sư) được chấm qua **kết quả của team**: phát triển người, xử lý hiệu suất, tuyển người và quyết định. Kỹ thuật chấm riêng.",
    why: "Ví dụ công khai của Asana (2019): vòng onsite cho EM gồm 2–3 vòng kỹ thuật và 2–4 vòng quản lý (https://asana.com/inside-asana/hiring-engineering-managers-interview-process). Google mô tả ba kỳ vọng với mọi manager: Deliver Results, Develop People, Build Community (https://rework.withgoogle.com/intl/en/guides/following-the-data-the-research-behind-great-managers). Bộ kỳ vọng này và Project Oxygen mô tả manager đang làm việc, không phải rubric phỏng vấn; site dùng chúng để đối chiếu. Số vòng khác nhau tuỳ công ty.",
  },
  story: {
    problem: "Ứng viên EM kể chuyện như IC: tôi thiết kế, tôi code; người chấm không thấy team lớn lên nhờ bạn.",
    idea: "Kể kết quả qua người: bạn tuyển ai, giúp ai lớn lên, gỡ gì cho team, và team giao được gì.",
    tradeoff: "Chuyện về người khó có số và chạm chuyện riêng tư; phải ẩn danh và dám kể lần bạn xử lý sai.",
  },
  sections: [
    {
      title: "Bốn nhóm chuyện cần có",
      intro: "Bốn nhóm theo tiêu chí công khai của Asana; mỗi nhóm nên có ít nhất một chuyện đã kể thành tiếng.",
      table: {
        head: ["Nhóm", "Người chấm tìm", "Chuyện nên chuẩn bị"],
        rows: [
          {
            cells: ["**Hỗ trợ người báo cáo**", "1:1 hiệu quả, phát triển người, quản lý hiệu suất, feedback, giao việc.", "Một người lớn lên nhờ bạn; một ca hiệu suất thấp."],
            why: "Asana liệt kê đúng các việc này: chạy 1:1 hiệu quả, dẫn dắt phát triển, quản lý hiệu suất, cho feedback và giao trách nhiệm. Develop People của Google gồm đặt kỳ vọng rõ, feedback, coaching và nói chuyện sự nghiệp. Mentoring kiểu IC: xem Mentoring & phát triển người khác.",
          },
          {
            cells: ["**Hỗ trợ team**", "Cải tiến quy trình, gỡ vướng, giải xung đột, giữ quan hệ tốt với PM.", "Một thay đổi quy trình giúp team giao nhanh hơn."],
            why: "Asana tìm manager biết lập quy trình và gỡ trở ngại để team chạy nhanh, đã giải xung đột, và giữ quan hệ tốt giữa kỹ sư và PM. Phối hợp với PM: xem Làm việc cross-functional.",
          },
          {
            cells: ["**Xây team**", "Lường trước nhu cầu team, tuyển người, phối hợp với recruiter.", "Một lần tuyển từ mô tả vị trí tới chốt người."],
            why: "Asana ghi tuyển người và lập kế hoạch cho team là phần lớn của vai trò manager, và muốn nghe bạn từng phối hợp với recruiter ra sao. Amazon Hire and Develop the Best: nâng chuẩn với mỗi lần tuyển và thăng chức (https://atoz.amazon/en-us/discover/leadership-principles).",
          },
          {
            cells: ["**Tự chủ, phối hợp, giao tiếp**", "Quyết định khi còn mơ hồ, đặt ưu tiên, nhận trách nhiệm, giao tiếp rõ.", "Một lần bạn chọn việc team không làm."],
            why: "Nhóm này của Asana ghi manager phải ra quyết định khi còn mơ hồ để tạo rõ ràng cho người báo cáo và team, đồng thời phối hợp và giao tiếp tốt. Project Oxygen của Google có “Make strong decisions” trong mười hành vi của manager hiệu quả.",
          },
        ],
      },
    },
    {
      title: "Chuyện EM khác chuyện IC",
      intro: "Cùng loại câu hỏi, nhưng người chấm tìm bằng chứng khác; bảng là gợi ý của site.",
      table: {
        head: ["Câu hỏi về", "Chuyện IC chứng minh", "Chuyện EM chứng minh"],
        rows: [
          ["Kết quả", "Hệ thống bạn làm chạy tốt hơn.", "Team giao được việc và người trong team lớn lên."],
          {
            cells: ["Xung đột", "Bạn bất đồng với đồng nghiệp về thiết kế.", "Bạn gỡ bất đồng giữa hai người hoặc giữa hai team."],
            why: "Ở EM, bạn thường là người điều phối, không phải một bên của bất đồng. Bất đồng của chính bạn với cấp trên vẫn hay bị hỏi: xem Ảnh hưởng & bất đồng ở mức senior.",
          },
          {
            cells: ["Thất bại", "Một bug hay migration do bạn gây ra.", "Tuyển sai, giữ người yếu quá lâu, hoặc team quá tải."],
            why: "Sai lầm của manager thường nằm ở quyết định về người. Cách kể không đổ lỗi: xem Kể chuyện thất bại & sai lầm.",
          },
          {
            cells: ["Kỹ thuật", "Bạn tự viết phần khó nhất.", "Bạn giúp team chọn đúng hướng mà không ôm việc."],
            why: "Project Oxygen có cả “Empower the team without micromanaging” lẫn “Have key technical skills”. Kể chuyện cho thấy bạn đủ sâu để hỏi đúng, nhưng để team làm.",
          },
        ],
      },
    },
    {
      title: "Kể một ca hiệu suất thấp",
      intro: "Quản lý hiệu suất là việc Asana liệt kê cho EM; kể theo thứ tự sự việc, phần dài nhất là hỗ trợ.",
      flow: true,
      points: [
        {
          t: "**Nhận ra vấn đề** — dấu hiệu nào, dựa trên dữ kiện gì, ảnh hưởng tới team ra sao.",
          why: "Gợi ý của site. Dữ kiện cụ thể như việc trễ hay review bị trả lại nhiều tách chuyện của bạn khỏi cảm tính.",
        },
        {
          t: "**Nói rõ kỳ vọng** — trong 1:1, nêu khoảng cách giữa kỳ vọng và hiện tại, kèm mốc thời gian.",
          why: "Develop People của Google bắt đầu từ đặt kỳ vọng rõ ràng và feedback phù hợp. Người không biết mình thiếu gì thì không sửa được.",
        },
        {
          t: "**Hỗ trợ và tìm nguyên nhân** — coaching, đổi việc, gỡ vướng ngoài công việc nếu có.",
          why: "Project Oxygen xếp “Be a good coach” đầu danh sách mười hành vi. Hỏi nguyên nhân trước khi kết luận cho thấy bạn công bằng.",
        },
        {
          t: "**Theo dõi và quyết định** — tiến bộ thì ghi nhận; không tiến bộ thì đổi vai trò hoặc làm theo quy trình nhân sự.",
          why: "Gợi ý của site. Người chấm muốn thấy bạn dám ra quyết định khó, đúng quy trình, và giữ được team trong lúc đó.",
        },
        {
          t: "**Bài học** — lần sau bạn nhận ra sớm hơn hoặc làm khác ở bước nào.",
          why: "Gợi ý của site. Ca hiệu suất thấp gần như luôn có chỗ manager phát hiện muộn; nói thẳng chỗ đó là tín hiệu tự nhìn lại.",
        },
      ],
    },
    {
      title: "Kỹ thuật vẫn bị chấm",
      points: [
        {
          t: "Ở Asana, manager còn code trong vài năm gần đây gặp bài coding; manager lâu năm gặp system design và data modeling.",
          why: "Đây là cách Asana chia trong bài 2019, nơi khác có thể khác. Họ ghi không đòi cú pháp hoàn hảo và coi trọng system design, data modeling hơn nhớ cấu trúc dữ liệu hay thuật toán. Hỏi recruiter vòng kỹ thuật của chỗ bạn ứng tuyển.",
        },
        {
          t: "Kể sâu một dự án phải có cả kiến trúc lẫn phần người: ai làm gì, bạn quyết gì, team đổi gì sau đó.",
          why: "Gợi ý của site. Cách kể kiến trúc, trade-off và số liệu: xem Kể sâu về dự án.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Ẩn danh mọi người trong chuyện quản lý và bỏ chi tiết riêng tư như sức khoẻ, gia đình.",
      why: "Gợi ý của site. Người chấm đang đoán bạn sẽ nói gì về team của họ; Amazon Earn Trust yêu cầu đối xử tôn trọng với người khác.",
    },
    {
      t: "Hỏi ngược số người báo cáo, tỉ lệ thời gian code và cách công ty đánh giá EM.",
      why: "Gợi ý của site. Vai trò EM khác nhau nhiều giữa các công ty, nên ba câu này cho biết việc thật. Thêm câu hỏi: xem Tự giới thiệu & hỏi ngược.",
    },
  ],
  cards: [
    [
      "Chuyện của ứng viên EM khác chuyện IC ở đâu?",
      "Kết quả được đo qua team: người lớn lên, team giao được việc, quyết định về người; không phải việc bạn tự code.",
    ],
    [
      "Bốn nhóm chuyện EM nên chuẩn bị là gì?",
      "Hỗ trợ người báo cáo, hỗ trợ team, xây team (tuyển người), và tự chủ: quyết định khi mơ hồ, phối hợp, giao tiếp.",
    ],
    [
      "Kể ca hiệu suất thấp theo mạch nào?",
      "Nhận ra bằng dữ kiện, nói rõ kỳ vọng, hỗ trợ và tìm nguyên nhân, theo dõi rồi quyết định, cuối cùng là bài học.",
    ],
  ],
});
