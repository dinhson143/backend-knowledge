BK.topic({
  id: "beh-senior-signals",
  track: "beh",
  section: "beh-process",
  title: "Tín hiệu senior",
  goal: "Kể được scope, ảnh hưởng, mentoring và quyết định kỹ thuật lớn",
  needs: ["beh-project-deep-dive"],
  tldr: {
    t: "Senior gặp cùng câu hỏi với junior, nhưng chuyện phải có **scope lớn hơn**: ảnh hưởng cả team hoặc nhiều team, kéo người khác cùng làm, có **khung quyết định**.",
    why: "Theo Tech Interview Handbook, senior cần tín hiệu tốt ở gần hết tiêu chí và còn phải đạt scope của cấp senior (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/).",
  },
  story: {
    problem: "Ứng tuyển senior nhưng mọi chuyện chỉ là “tôi sửa một bug khó”, không ai khác liên quan.",
    idea: "Chọn chuyện có nhiều người, nhiều team, nói rõ bạn kéo mọi người đi tới quyết định thế nào.",
    tradeoff: "Chuyện lớn dễ kể lan man và dễ nhận công của team; phải tách rõ phần của bạn.",
  },
  diagrams: [
    {
      src: "content/svg/beh-senior-signals-scope.svg",
      caption: "Scope của chuyện theo cấp: junior là phần việc của mình, senior là cả team, thường từ ba người, staff là cả tổ chức, thường từ hai team, kèm ví dụ Proactivity và Conflict.",
      source: "https://www.techinterviewhandbook.org/behavioral-interview-rubrics/",
    },
  ],
  table: {
    head: ["Tiêu chí", "Chuyện ở mức junior", "Chuyện ở mức senior"],
    rows: [
      ["Proactivity", "Thay đổi trong phần việc của mình", "Thay đổi cả team, từ 3 người"],
      {
        cells: ["Việc mơ hồ", "Thống nhất với vài người trong team", "Thống nhất stakeholder cả team hoặc tổ chức"],
        why: "Ở mức senior, người chấm muốn thấy bạn tự kéo người liên quan về một hướng thay vì chờ được giao việc; xem Ownership & việc mơ hồ.",
      },
      ["Perseverance", "Task nhiều khó khăn kỹ thuật", "Khó khăn đang chặn cả team"],
      {
        cells: ["Conflict", "Bất đồng chi tiết code với một người", "Bất đồng hướng dự án với nhiều lead"],
        why: "Mức senior chấm việc dẫn tới quyết định chung, không chỉ thắng một cuộc tranh luận.",
      },
      {
        cells: ["Growth", "Học một công nghệ mới", "Kỹ năng mới có lợi cho cả team"],
        why: "Cách kể chuyện học nhanh: xem Feedback & học nhanh; mức staff: xem Tín hiệu staff & hiring committee.",
      },
    ],
  },
  sections: [
    {
      title: "Năm loại chuyện cần có",
      table: {
        head: ["Loại chuyện", "Kể gì"],
        rows: [
          {
            cells: ["Scope", "Dự án nhiều team, yêu cầu chưa rõ, nói ngay vai trò của bạn."],
            why: "Handbook khuyên chọn dự án có độ phức tạp về lãnh đạo (https://www.techinterviewhandbook.org/behavioral-interview-senior-candidates/). Cách kể kiến trúc dự án: xem Kể sâu về dự án.",
          },
          {
            cells: ["Ảnh hưởng", "Nói kết quả kinh doanh hoặc người dùng ngay câu đầu, rồi kể cách làm."],
            why: "Bị cắt ngang thì kết quả đã được nghe. Handbook gọi đây là đưa impact lên trước.",
          },
          {
            cells: ["Mentoring", "Bạn giúp một người cụ thể tiến bộ thế nào và đo bằng gì."],
            why: "Handbook xếp mentoring vào people leadership, một trong bốn mảng lãnh đạo mà chuyện của senior nên phủ. Xem Mentoring & phát triển người khác.",
          },
          {
            cells: ["Quyết định kỹ thuật", "Tiêu chí, phương án đã cân, dữ liệu dùng để chốt, rủi ro chấp nhận."],
            why: "Handbook dặn senior cho thấy khung ra quyết định dẫn tới hành động; cách chia năm loại chuyện là của site.",
          },
          {
            cells: ["Sai lầm", "Một chuyện sai lầm của chính bạn và thay đổi bạn làm sau đó."],
            why: "Handbook dặn nhận lỗi và kể thay đổi quy trình đã làm sau đó.",
          },
        ],
      },
    },
    {
      title: "Câu luyện (site tự soạn)",
      points: [
        "“Kể về một quyết định kỹ thuật bạn thuyết phục được team, dù ban đầu nhiều người phản đối.”",
        "“Bạn giúp một đồng nghiệp phát triển thế nào? Sau đó họ làm được gì?”",
        "“Kể về một việc không ai giao mà bạn tự nhận vì nó ảnh hưởng cả team.”",
        "“Bạn làm sao để mọi team liên quan hiểu một thay đổi lớn?”",
      ],
    },
  ],
  tips: [
    "Mỗi chuyện senior nói rõ có bao nhiêu người, bao nhiêu team liên quan.",
    {
      t: "Chỉ đưa bối cảnh liên quan nhất, phần còn lại để interviewer hỏi.",
      why: "Chuyện nhiều team có nhiều bối cảnh; Handbook dặn giữ câu trả lời tập trung.",
    },
  ],
  cards: [
    [
      "Cùng câu “kể về một xung đột”, junior và senior khác nhau ở đâu?",
      "Junior: bất đồng chi tiết code với một người. Senior: bất đồng hướng dự án với nhiều lead, dẫn tới quyết định chung.",
    ],
    [
      "Kể một quyết định kỹ thuật ở mức senior cần những ý nào?",
      "Tiêu chí, phương án đã cân, dữ liệu dùng để chốt, rủi ro chấp nhận, kết quả.",
    ],
    [
      "Vì sao nên nói kết quả ngay câu đầu?",
      "Chuyện nhiều team dài; bị cắt ngang thì interviewer vẫn đã nghe phần ảnh hưởng.",
    ],
  ],
});
