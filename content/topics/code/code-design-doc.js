BK.topic({
  id: "code-design-doc",
  track: "code",
  section: "code-collab",
  title: "Design doc & ADR",
  goal: "Viết design doc và ADR để chốt quyết định kỹ thuật trước khi code",
  needs: ["code-commit-pr"],
  tldr: {
    t: "**Design doc** chốt hướng đi cho việc còn mơ hồ, tập trung vào **trade-off và phương án bị loại**. **ADR** ghi ngắn một quyết định để người sau biết vì sao.",
    why: "Giá trị chính nằm ở việc ghi lại trade-off, không phải tài liệu hướng dẫn cài đặt (https://www.industrialempathy.com/posts/design-docs-at-google/).",
  },
  story: {
    problem: "Hai tuần sau khi code xong mới phát hiện hướng thiết kế sai vì chưa ai xem trước.",
    idea: "Viết 1–3 trang trước khi code, cho đồng đội và người có kinh nghiệm phản biện khi sửa còn rẻ.",
    tradeoff: "Viết và review tốn thời gian; việc đã rõ cách làm thì doc chỉ làm chậm.",
  },
  diagrams: [
    {
      src: "content/svg/code-design-doc-lifecycle.svg",
      caption: "Vòng đời design doc từ lúc quyết định có cần viết tới lúc đọc lại sau một hai năm, và các trạng thái của một ADR: proposed, accepted, rồi deprecated hoặc superseded.",
      source: "https://www.industrialempathy.com/posts/design-docs-at-google/",
    },
  ],
  table: {
    head: ["Mục", "Nội dung"],
    rows: [
      ["Context and scope", "Bối cảnh ngắn, khách quan; không phải tài liệu yêu cầu"],
      {
        cells: ["Goals và non-goals", "Mục tiêu, và những thứ hợp lý nhưng cố ý không làm"],
        why: "Non-goal phải là thứ ai đó có thể muốn, không phải phủ định của goal. Có mục này thì tranh cãi phạm vi kết thúc sớm (https://www.industrialempathy.com/posts/design-docs-at-google/).",
      },
      {
        cells: ["Design", "Tổng quan rồi chi tiết: sơ đồ context, phác API và lưu trữ"],
        why: "Doc hiếm khi chứa code hay pseudo-code, trừ khi mô tả thuật toán mới. Không chép nguyên định nghĩa API hay schema, chỉ phác phần liên quan tới trade-off (https://www.industrialempathy.com/posts/design-docs-at-google/).",
      },
      {
        cells: ["Alternatives considered", "Các hướng khác và lý do loại"],
        why: "Tác giả bài \"Design Docs at Google\" xem đây là một trong những mục quan trọng nhất vì nó cho thấy trade-off đã được cân nhắc (https://www.industrialempathy.com/posts/design-docs-at-google/).",
      },
      ["Cross-cutting concerns", "Security, privacy, observability"],
    ],
  },
  points: [
    {
      t: "**Khi nào viết**: lời giải còn mơ hồ do vấn đề phức tạp hoặc có nhiều hướng.",
      why: "Nếu doc chỉ là hướng dẫn cài đặt, không có trade-off hay phương án thay thế thì viết code luôn. Prototype chạy được cũng là một lập luận mạnh cho thiết kế (https://www.industrialempathy.com/posts/design-docs-at-google/).",
    },
    {
      t: "**Độ dài theo dự án**: dự án lớn khoảng 10–20 trang, thay đổi nhỏ dùng mini doc 1–3 trang.",
      why: "Bài viết coi khoảng 10–20 trang là vừa cho dự án lớn. Luật đầu tiên là viết theo hình thức hợp nhất với dự án, các mục chuẩn chỉ là gợi ý (https://www.industrialempathy.com/posts/design-docs-at-google/).",
    },
    {
      t: "**Review sớm** với người cộng tác gần, rồi mới tới reviewer rộng hơn.",
      why: "Hệ thống chưa ship mà design đổi thì cập nhật doc; một hai năm sau đọc lại để xem mình đoán đúng hay sai (https://www.industrialempathy.com/posts/design-docs-at-google/).",
    },
    {
      t: "**ADR** gồm tiêu đề, context, decision, status, consequences; mỗi bản một đến hai trang.",
      why: "Michael Nygard đề xuất đặt ADR trong repo cùng code (`doc/arch/adr-NNN.md`). Context nêu các lực đang giằng co, decision viết dạng \"We will...\", status là proposed, accepted, deprecated hoặc superseded. Consequences ghi cả mặt tốt, xấu và trung tính (https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).",
    },
    {
      t: "**ADR không bị xoá**: quyết định đảo ngược thì đánh dấu superseded và trỏ tới bản thay thế.",
      why: "Số thứ tự không tái sử dụng, bản cũ giữ lại để người đọc thấy nó từng đúng trong bối cảnh nào (https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).",
    },
    {
      t: "**Doc là công cụ tranh luận**, không phải để xin chữ ký: nêu rõ điều chưa chắc và mời phản biện.",
      why: "Bài viết nêu ba mục đích: bắt lỗi thiết kế khi sửa còn rẻ, đạt đồng thuận trong tổ chức, lan hiểu biết của kỹ sư senior ra cả nhóm (https://www.industrialempathy.com/posts/design-docs-at-google/).",
    },
  ],
  sections: [
    {
      title: "Vòng đời một design doc",
      flow: true,
      points: [
        {
          t: "**Lời giải còn mơ hồ?** — nhiều hướng hoặc vấn đề phức tạp thì viết doc, còn không thì code luôn.",
          why: "Doc chỉ có giá trị khi chứa trade-off; nếu nó chỉ là hướng dẫn cài đặt thì viết nó tốn công mà không ai phản biện được gì. Prototype chạy được cũng là lập luận cho thiết kế (https://www.industrialempathy.com/posts/design-docs-at-google/).",
        },
        {
          t: "**Viết theo cỡ dự án** — mini doc 1–3 trang cho thay đổi nhỏ, 10–20 trang cho dự án lớn.",
          why: "Các mục chuẩn chỉ là gợi ý; phần đáng viết nhất là goals, non-goals và alternatives vì chúng cho thấy trade-off đã được cân nhắc. Thiếu non-goals thì tranh cãi phạm vi kéo dài sang lúc code (https://www.industrialempathy.com/posts/design-docs-at-google/).",
        },
        {
          t: "**Review sớm với người cộng tác gần**, nêu rõ điều chưa chắc.",
          why: "Lỗi thiết kế bị bắt ở đây chỉ tốn công sửa doc; nếu đợi tới khi code xong mới có người xem thì phải đập code (https://www.industrialempathy.com/posts/design-docs-at-google/).",
        },
        {
          t: "**Mở cho reviewer rộng hơn** để đạt đồng thuận, rồi mới code.",
          why: "Đạt đồng thuận trong tổ chức và lan hiểu biết của kỹ sư senior là hai trong ba mục đích của design doc. Bước này đi sau để người ở xa đọc bản đã qua vòng góp ý gần (https://www.industrialempathy.com/posts/design-docs-at-google/).",
        },
        {
          t: "**Giữ doc sống**: design đổi khi chưa ship thì cập nhật, một hai năm sau đọc lại.",
          why: "Doc lệch với hệ thống thật thì người sau đọc sẽ hiểu sai; đọc lại sau một hai năm cho biết mình đoán đúng hay sai. Quyết định đã chốt thì ghi thành ADR, và ADR bị thay chỉ đánh dấu superseded chứ không xoá (https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn senior: nêu một quyết định bạn đã chốt bằng doc, phương án bị loại và vì sao.",
    "Mở đầu doc bằng đoạn tóm tắt hai ba câu để người bận chỉ cần đọc đoạn đó.",
  ],
  cards: [
    ["Design doc khác ADR thế nào?", "Design doc bàn một thiết kế lớn trước khi làm; ADR ghi ngắn một quyết định đã chốt để tra lại sau."],
    ["Non-goal là gì?", "Điều hợp lý mà ta cố ý không làm trong phạm vi này; không phải chỉ là phủ định của goal."],
    ["Vì sao ADR đã thay thế vẫn giữ lại?", "Để lịch sử cho thấy quyết định cũ từng đúng trong bối cảnh nào và khi nào bị thay."],
  ],
});
