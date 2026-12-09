BK.topic({
  id: "code-review",
  track: "code",
  section: "code-testing",
  title: "Code Review",
  goal: "Review đúng trọng tâm và viết, nhận góp ý mang tính xây dựng",
  needs: ["code-clean-naming"],
  tldr: {
    t: "Duyệt khi change **làm code tốt hơn**, không đợi hoàn hảo. Xem thiết kế và đúng sai trước, style sau. Góp ý về **code**, không về người, kèm lý do.",
    why: "Google eng-practices gọi đây là nguyên tắc cao nhất: không có code hoàn hảo, chỉ có code tốt hơn (https://google.github.io/eng-practices/review/reviewer/standard.html).",
  },
  story: {
    problem: "PR 2000 dòng chờ ba ngày, nhận 40 góp ý về dấu cách nhưng lọt bug race condition.",
    idea: "PR nhỏ, reviewer trả lời trong ngày, xem thiết kế và đúng sai trước; style giao cho linter.",
    tradeoff: "Chia PR nhỏ tốn công tách việc; review nhanh làm gián đoạn việc riêng của reviewer.",
  },
  diagrams: [
    {
      src: "content/svg/code-review-round.svg",
      caption: "Một vòng review giữa tác giả và reviewer: PR nhỏ, trả lời trong một ngày, đọc từ design tới style, góp ý có ghi mức, sửa code cho rõ rồi approve.",
      source: "https://google.github.io/eng-practices/review/reviewer/looking-for.html",
    },
  ],
  table: {
    head: ["Xem gì", "Câu hỏi"],
    rows: [
      { cells: ["Design", "Nên ở đây không? Khớp hệ thống không?"], why: "Thứ tự theo Google eng-practices (https://google.github.io/eng-practices/review/reviewer/looking-for.html)." },
      ["Functionality", "Đúng ý định? Edge case, concurrency?"],
      { cells: ["Complexity", "Người đọc hiểu nhanh không? Over-engineering?"], why: "Quá phức tạp là người đọc không hiểu nhanh; over-engineering là làm tổng quát hơn mức cần bây giờ." },
      ["Tests", "Có test? Test có đỏ khi code hỏng?"],
      ["Naming, comments", "Tên rõ? Comment nói vì sao?"],
      ["Style, documentation", "Theo style guide? Docs cập nhật chưa?"],
    ],
  },
  points: [
    {
      t: "**Dữ liệu thắng ý kiến**: fact kỹ thuật và số đo thắng sở thích cá nhân; về style, style guide là luật cuối.",
      why: "Không có căn cứ thì để tác giả quyết; tranh cãi sở thích chỉ làm chậm. Luật style nên chạy tự động trong CI. Xem Static analysis làm cổng CI.",
    },
    {
      t: "**Nói về code, nêu lý do**: \"Hàm này chạy single-thread là đủ vì không có I/O song song\" thay vì \"Sao lại dùng thread?\".",
      why: "Câu hỏi kiểu chất vấn nhắm vào người; câu có lý do giúp tác giả học và tự quyết.",
    },
    "**Khen chỗ làm tốt**: chỉ ra cách làm hay để tác giả và người đọc lặp lại.",
  ],
  sections: [
    {
      title: "Một vòng review",
      flow: true,
      points: [
        {
          t: "**Tác giả gửi PR nhỏ** — khoảng 100 dòng, tự đọc diff như người lạ trước khi gửi, refactor tách PR riêng.",
          why: "PR nhỏ đọc kỹ được trong một lượt và được duyệt nhanh hơn; 1000 dòng thường quá lớn, bị đọc lướt nên bug lọt (https://google.github.io/eng-practices/review/developer/small-cls.html).",
        },
        {
          t: "**Reviewer trả lời trong một ngày làm việc**, nhưng không bỏ dở việc đang tập trung.",
          why: "Google eng-practices đặt mốc tối đa một ngày làm việc (https://google.github.io/eng-practices/review/reviewer/speed.html); review chậm làm cả team chờ.",
        },
        {
          t: "**Đọc design trước, style sau cùng**: design, functionality, complexity, tests, naming, style.",
          why: "Thứ tự theo Google eng-practices (https://google.github.io/eng-practices/review/reviewer/looking-for.html). Design sai thì cả PR phải viết lại và mọi góp ý chi tiết thành vô ích; style giao cho linter.",
        },
        {
          t: "**Góp ý có ghi mức**: `Nit:` (nhỏ), `Optional:` (gợi ý), `FYI:` (để sau); không ghi gì là phải sửa.",
          why: "Tác giả biết cái nào chặn merge, cái nào bỏ qua được (https://google.github.io/eng-practices/review/reviewer/comments.html).",
        },
        {
          t: "**Tác giả sửa code cho rõ** hoặc thêm comment vì sao; trả lời trong tool review là cách cuối.",
          why: "Người đọc sau thấy code và comment, không thấy thread review (https://google.github.io/eng-practices/review/developer/handling-comments.html).",
        },
        {
          t: "**Approve khi change làm code tốt hơn**, không đợi hoàn hảo.",
          why: "Google eng-practices: không có code hoàn hảo, chỉ có code tốt hơn (https://google.github.io/eng-practices/review/reviewer/standard.html). Góp ý còn lại ghi `Nit:` để tác giả tự chọn.",
        },
      ],
    },
  ],
  tips: [
    { t: "Câu hỏi bất đồng trong review: kể cách bạn dùng số đo hoặc style guide để chốt.", why: "Đây là câu trả lời mẫu cho câu hỏi hành vi \"bạn xử lý bất đồng thế nào\"; tranh luận kéo dài thì chuyển sang gặp trực tiếp." },
    "Tự review PR của mình trước khi gửi: đọc diff như người lạ, xoá code debug, thêm mô tả vì sao.",
  ],
  cards: [
    ["Khi nào nên approve một PR chưa hoàn hảo?", "Khi nó chắc chắn làm code tốt hơn; góp ý nhỏ ghi `Nit:` để tác giả tự chọn."],
    ["Vì sao xem design trước style?", "Design sai thì cả PR phải viết lại và mọi góp ý style thành vô ích; style giao cho linter."],
    ["Reviewer không hiểu một đoạn code, tác giả nên làm gì?", "Sửa code cho rõ hoặc thêm comment vì sao; giải thích trong thread review thì người đọc sau không thấy."],
  ],
});
