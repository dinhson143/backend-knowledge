BK.topic({
  id: "beh-staff-signals",
  track: "beh",
  section: "beh-process",
  title: "Tín hiệu staff & hiring committee",
  goal: "Kể chuyện ở scope tổ chức và hiểu debrief, hiring committee, down-level quyết định ra sao",
  needs: ["beh-senior-signals"],
  tldr: {
    t: "Ở staff, chuyện phải chạm **cả tổ chức**, thường từ hai team trở lên. Người chấm ra hai quyết định riêng: tuyển hay không, và **cấp nào**; chuyện thiếu scope dễ bị **down-level**.",
    why: "Tech Interview Handbook mô tả chuyện staff là thay đổi có tác động lên cả tổ chức, thường cần từ hai team (https://www.techinterviewhandbook.org/behavioral-interview-rubrics/). Hello Interview viết cuối buổi đa số interviewer phải ra hai quyết định riêng: hire/no-hire và xác định cấp (https://hellointerview.substack.com/p/how-behavioral-interviews-really).",
  },
  story: {
    problem: "Ứng viên staff kể chuyện dẫn một team rất tốt, rồi nhận offer ở cấp senior.",
    idea: "Chọn chuyện có nhiều team, có hướng kỹ thuật dài hạn, và nói rõ bạn đổi được gì ở mức tổ chức.",
    tradeoff: "Chuyện tổ chức dài và nhiều bên; dễ kể lan man hoặc nhận công của nhiều người.",
  },
  diagrams: [
    {
      src: "content/svg/beh-staff-signals-debrief.svg",
      caption: "Từ ghi chú tới cấp: mỗi interviewer ghi theo rubric và ra hai đề xuất riêng, debrief gom lại, kết quả là tuyển đúng cấp, down-level hoặc không tuyển.",
      source: "https://www.techinterviewhandbook.org/behavioral-interview-rubrics/",
    },
  ],
  table: {
    head: ["Tiêu chí", "Senior", "Staff"],
    rows: [
      {
        cells: ["Proactivity", "Thay đổi tác động cả team, thường từ ba người.", "Thay đổi tác động cả tổ chức, thường từ hai team."],
        why: "Cả hai mức đều theo Tech Interview Handbook. Bảng junior so với senior: xem Tín hiệu senior.",
      },
      ["Việc mơ hồ", "Đưa stakeholder trong team hoặc tổ chức đi đến thống nhất.", "Đưa stakeholder trong tổ chức, thường từ hai team, đi đến thống nhất."],
      ["Conflict", "Bất đồng với vài đồng nghiệp hoặc lead về hướng dự án.", "Bất đồng với từ hai team về hướng một dự án lớn."],
      ["Growth", "Kỹ năng có thể ảnh hưởng cả team.", "Kỹ năng có thể ảnh hưởng từ hai team."],
    ],
  },
  sections: [
    {
      title: "Staff làm gì: bốn archetype",
      intro: "Will Larson (StaffEng) gom vai trò staff-plus thành bốn archetype. Biết mình thuộc kiểu nào giúp chọn chuyện đúng.",
      table: {
        head: ["Archetype", "Làm gì", "Chuyện nên kể"],
        rows: [
          ["Tech Lead", "Dẫn cách tiếp cận và thực thi của một team cụ thể.", "Đưa team qua một dự án khó, phối hợp với manager."],
          ["Architect", "Chịu trách nhiệm hướng đi và chất lượng của một mảng quan trọng.", "Quyết định kiến trúc mà nhiều team phải theo."],
          ["Solver", "Đào sâu vấn đề phức tạp và tìm đường đi phù hợp.", "Gỡ một vấn đề nhiều team bế tắc."],
          {
            cells: ["Right Hand", "Mở rộng tầm chú ý của một lãnh đạo, mượn scope và quyền của họ.", "Điều phối một sáng kiến xuyên tổ chức."],
            why: "Định nghĩa bốn archetype lấy từ https://staffeng.com/guides/staff-archetypes/. Cột “Chuyện nên kể” là gợi ý của site.",
          },
        ],
      },
    },
    {
      title: "Năm việc chung của staff",
      intro: "StaffEng nêu năm việc mọi archetype đều làm. Mỗi việc là một loại chuyện nên có sẵn.",
      table: {
        head: ["Việc", "Chuyện nên kể (site tự soạn)"],
        rows: [
          {
            cells: ["Đặt và sửa hướng kỹ thuật", "Strategy hoặc chuẩn chung bạn viết và nhiều team áp dụng."],
            why: "StaffEng gợi ý viết strategy bằng cách viết năm design doc rồi rút điểm chung; vision là năm strategy chiếu ra hai tới ba năm (https://staffeng.com/guides/engineering-strategy/).",
          },
          {
            cells: ["Sponsorship và mentorship", "Người bạn đề cử vào việc lớn và họ đã làm được gì."],
            why: "StaffEng viết staff hiệu quả nhất kết hợp mentorship vừa phải với nhiều sponsorship hơn hẳn: chủ động dùng ảnh hưởng của mình để đẩy người khác tiến lên. Xem Mentoring & phát triển người khác.",
          },
          ["Đưa góc nhìn kỹ thuật vào quyết định tổ chức", "Lần bạn nêu rủi ro kỹ thuật kịp lúc, đổi được quyết định kinh doanh."],
          ["Exploration", "Vấn đề mơ hồ, rủi ro cao mà hệ thống hiện có chưa xử lý."],
          {
            cells: ["Being glue", "Việc ít ai thấy nhưng giữ cho việc quan trọng nhất ship được."],
            why: "Năm việc theo https://staffeng.com/guides/what-do-staff-engineers-actually-do/; “being glue” là cụm StaffEng mượn của Tanya Reilly.",
          },
        ],
      },
    },
    {
      title: "Sau buổi phỏng vấn: từ ghi chú tới cấp",
      intro: "Chi tiết khác nhau tuỳ công ty và không được công bố đầy đủ. Bốn bước dưới đây là khung chung từ nguồn công khai.",
      flow: true,
      points: [
        {
          t: "**Ghi feedback theo rubric** — interviewer ghi chi tiết câu trả lời và chấm theo rubric chung.",
          why: "Google re:Work mô tả structured interviewing: rubric chuẩn với ví dụ câu trả lời kém, tạm, tốt, xuất sắc, và ghi chú chi tiết để người khác xem lại sau (https://rework.withgoogle.com/intl/en/guides/a-guide-to-structured-interviewing-for-better-hiring-practices).",
        },
        {
          t: "**Ra hai quyết định riêng** — mỗi interviewer đề xuất tuyển hay không và cấp phù hợp.",
          why: "Hello Interview nói hai quyết định liên quan nhưng cần bằng chứng khác nhau: chuyện hay ở scope sai không giúp lên cấp.",
        },
        {
          t: "**Debrief hoặc hiring committee** — feedback của mọi vòng được gom lại và bàn chung.",
          why: "Tech Interview Handbook viết quyết định của một interviewer chưa phải cuối cùng; sau khi gom đủ feedback, các interviewer bàn điểm mạnh và lo ngại với một “debrief committee”. Thang điểm và việc họp khi các vòng lệch nhau: xem Quy trình & rubric phỏng vấn.",
        },
        {
          t: "**Chốt kết quả và cấp** — theo cách hiểu của site: tuyển đúng cấp, tuyển cấp thấp hơn, hoặc không tuyển.",
          why: "Tech Interview Handbook ghi ứng viên staff thiếu tín hiệu ở mức staff thì nhận no-hire ở staff nhưng vẫn có thể nhận hire ở senior. Site gọi kết quả này là down-level, theo cách dùng phổ biến trong ngành.",
        },
      ],
    },
    {
      title: "Hiểu đúng về down-level",
      points: [
        {
          t: "Hello Interview cho rằng đa số quyết định down-level đến từ vòng behavioral, không phải thiếu kỹ thuật.",
          why: "Đây là nhận định của Hello Interview, không phải số liệu công bố. Hello Interview cũng viết làm tốt coding mà behavioral yếu vẫn có thể làm bạn mất cấp.",
        },
        {
          t: "Interviewer phải bảo vệ đề xuất của mình trước người khác bằng ghi chú.",
          why: "Hello Interview viết interviewer phải thuyết phục những người khác như hiring committee hoặc hiring manager. Chi tiết cụ thể (con số, số team, vai trò của bạn) dễ ghi lại và dễ bảo vệ hơn lời khen chung.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi recruiter cấp đang nhắm và quy trình chốt cấp trước vòng onsite.",
      why: "Mỗi công ty chốt cấp khác nhau và không công bố đầy đủ; hỏi trước giúp chọn chuyện đúng scope. Đây là gợi ý của site.",
    },
    "Mỗi chuyện staff nói rõ bao nhiêu team liên quan, ai quyết cuối, và điều gì đổi ở mức tổ chức.",
  ],
  cards: [
    [
      "Scope chuyện staff khác senior ở đâu?",
      "Senior: tác động cả team, thường từ ba người. Staff: tác động cả tổ chức, thường từ hai team.",
    ],
    [
      "Interviewer ra những quyết định nào sau buổi phỏng vấn?",
      "Hai quyết định riêng: tuyển hay không, và cấp phù hợp. Quyết định của một người chưa phải cuối cùng.",
    ],
    [
      "Down-level là gì và thường do đâu?",
      "Được tuyển ở cấp thấp hơn cấp phỏng vấn, khi bằng chứng đủ cho cấp dưới mà thiếu scope cho cấp đang nhắm.",
    ],
  ],
});
