BK.topic({
  id: "design-doc-rfc",
  track: "arch",
  section: "arch-main",
  title: "Design doc, RFC & ADR",
  goal: "Viết design doc nêu trade-off và ghi quyết định bằng ADR để cả đội đồng thuận",
  needs: ["system-architecture"],
  tldr: {
    t: "Viết **design doc** khi lời giải chưa rõ: nêu mục tiêu, phi mục tiêu, thiết kế và các phương án đã loại. Quyết định cuối ghi vào **ADR** ngắn.",
    why: "Design doc bắt lỗi thiết kế khi sửa còn rẻ, tạo đồng thuận và để lại trí nhớ tổ chức (https://www.industrialempathy.com/posts/design-docs-at-google/).",
  },
  story: {
    problem: "Hai tháng sau khi làm xong mới phát hiện cả đội hiểu khác nhau, và không ai nhớ vì sao chọn giải pháp này.",
    idea: "Viết ý tưởng ra giấy sớm, cho người hiểu vấn đề đọc và phản biện, rồi ghi lại quyết định.",
    tradeoff: "Tốn vài ngày viết và họp; doc lỗi thời nếu không cập nhật.",
  },
  table: {
    head: ["Mục", "Nội dung", "Lỗi hay gặp"],
    rows: [
      {
        cells: ["Context và scope", "Bối cảnh ngắn, khách quan", "Viết thành tài liệu yêu cầu dài"],
        why: "Phần này tóm tắt hiện trạng và việc cần xây, không phải requirements doc (https://www.industrialempathy.com/posts/design-docs-at-google/).",
      },
      {
        cells: ["Goals và non-goals", "Mục tiêu và điều cố ý không làm", "Non-goal chỉ là phủ định của goal"],
        why: "Non-goal đúng là mục tiêu hợp lý nhưng cố ý loại, ví dụ không đảm bảo ACID (cùng nguồn).",
      },
      {
        cells: ["Thiết kế", "Sơ đồ ngữ cảnh, API, lưu trữ", "Dán code và chi tiết cài đặt"],
        why: "Doc tập trung vào trade-off nên ít hoặc không có code; chi tiết cài đặt thuộc về tài liệu khác và dễ lỗi thời nhanh (cùng nguồn).",
      },
      {
        cells: ["Alternatives considered", "Phương án khác và vì sao loại", "Bỏ trống"],
        why: "Đây thường là mục quan trọng nhất vì cho thấy thiết kế thắng phương án khác theo mục tiêu đã nêu (cùng nguồn).",
      },
      ["Cross-cutting concerns", "Bảo mật, quyền riêng tư, observability", "Quên tới khi review"],
    ],
  },
  points: [
    {
      t: "**Khi nào viết**: lời giải còn mơ hồ và đáng lấy đồng thuận; bỏ qua nếu không có trade-off.",
      why: "Dự án lớn thường 10 đến 20 trang; việc nhỏ dùng mini design doc 1 đến 3 trang cùng cấu trúc (https://www.industrialempathy.com/posts/design-docs-at-google/).",
    },
    {
      t: "**Quy trình**: soạn nhanh với đồng nghiệp gần, review rộng nhiều vòng, triển khai và cập nhật doc, nhìn lại sau một hai năm.",
      why: "Chờ lịch họp chính thức có thể chặn tiến độ, nên xin phản hồi trực tiếp từ người quan trọng (cùng nguồn).",
    },
    {
      t: "**ADR** ghi một quyết định: bối cảnh, quyết định, hệ quả; mỗi quyết định một file, không sửa, chỉ thay bằng ADR mới.",
      why: "Michael Nygard đề xuất định dạng gồm Title, Status, Context, Decision, Consequences và mỗi ADR vài trang (https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions). Giữ trong repo cạnh code.",
    },
    {
      t: "**Doc là công cụ tranh luận**, không phải để xin chữ ký: nêu rõ điều chưa chắc và mời phản biện.",
      why: "Mục đích là bắt vấn đề sớm và lan truyền hiểu biết của người có kinh nghiệm, không phải thủ tục (https://www.industrialempathy.com/posts/design-docs-at-google/).",
    },
    "Hỏi cách đưa ra quyết định kỹ thuật thì kể: viết doc, liệt kê phương án, nói rõ đánh đổi, ghi ADR.",
  ],
  tips: [
    "Kể một lần bạn viết doc, phương án bị loại và vì sao; đây là bằng chứng tư duy cấp senior.",
    "Mở đầu doc bằng đoạn tóm tắt hai ba câu để người bận chỉ cần đọc đoạn đó.",
  ],
  cards: [
    ["Non-goal là gì?", "Một mục tiêu hợp lý mà bạn cố ý không làm, không phải phủ định của goal."],
    ["Vì sao mục Alternatives quan trọng?", "Nó cho thấy lựa chọn thắng các phương án hợp lý khác theo mục tiêu, và tránh tranh luận lại."],
    ["ADR khác design doc ở đâu?", "ADR ngắn, ghi một quyết định cùng hệ quả và bất biến; design doc dài hơn, bàn cả thiết kế và alternatives."],
  ],
});
