BK.topic({
  id: "technical-debt",
  track: "code",
  section: "code-testing",
  title: "Nợ kỹ thuật & refactor an toàn",
  goal: "Phân loại nợ kỹ thuật, trả dần bằng refactor nhỏ, thay phần lớn bằng abstraction",
  needs: ["code-refactoring"],
  tldr: {
    t: "Nợ kỹ thuật có **lãi** (thêm công mỗi lần sửa vùng đó) và **gốc** (công dọn). Trả dần ở vùng hay sửa; thay thế lớn thì dùng **branch by abstraction**.",
    why: "Lãi chỉ phát sinh khi bạn làm việc trong đoạn code đó, nên vùng ít thay đổi thường để yên (https://martinfowler.com/bliki/TechnicalDebt.html).",
  },
  story: {
    problem: "Mỗi tính năng mới chậm hơn lần trước, nhưng bảo dọn code thì sếp chỉ thấy không có gì mới ra mắt.",
    idea: "Gọi tên nợ, đo lãi bằng thời gian mất thêm, rồi trả dần cùng với việc làm tính năng.",
    tradeoff: "Dọn trước cho một tính năng có thể lỗ; chỉ lời khi còn nhiều thay đổi cùng vùng.",
  },
  diagrams: [
    {
      src: "content/svg/technical-debt-branch-by-abstraction.svg",
      caption: "Branch by abstraction qua bốn giai đoạn: bọc bản cũ, viết bản mới sau cùng abstraction, chuyển dần chỗ gọi, xoá bản cũ, trunk luôn chạy được.",
      source: "https://martinfowler.com/bliki/BranchByAbstraction.html",
    },
  ],
  table: {
    head: ["Góc", "Dấu hiệu", "Cách xử lý"],
    rows: [
      {
        cells: ["Thận trọng, cố ý", "Chọn đường tắt để kịp mốc, có kế hoạch trả", "Ghi lại và xếp lịch trả"],
        why: "Nợ vay có ý thức để ra bản sớm: giá trị đến sớm hơn nhưng phải trả càng sớm càng tốt (https://martinfowler.com/bliki/TechnicalDebtQuadrant.html).",
      },
      {
        cells: ["Liều lĩnh, cố ý", "Biết cách tốt nhưng nghĩ không đủ thời gian", "Dừng vay thêm, dọn dần"],
        why: "Fowler cảnh báo vay chất lượng để ship nhanh thường phản tác dụng: code bẩn làm chậm đội chỉ sau vài tuần, cuối cùng vẫn giao muộn hơn (https://martinfowler.com/bliki/TechnicalDebt.html).",
      },
      {
        cells: ["Liều lĩnh, vô ý", "Không biết nguyên tắc thiết kế", "Đào tạo, review code"],
        why: "Đội chưa biết thực hành tốt tạo nợ mà không nhận ra (https://martinfowler.com/bliki/TechnicalDebtQuadrant.html).",
      },
      {
        cells: ["Thận trọng, vô ý", "Sau này mới biết thiết kế tốt hơn", "Chấp nhận, refactor khi học thêm"],
        why: "Đội giỏi vẫn gặp loại này vì hiểu biết đến muộn, nên nên coi là điều tất yếu (cùng nguồn).",
      },
    ],
  },
  points: [
    {
      t: "**Trả lãi bằng refactor cơ hội**; chỉ xếp lịch riêng một hai ngày cho cục rối lớn mà sửa nhỏ không giải được.",
      why: "Fowler ưu tiên dọn dần khi đi qua (camp site rule, test xanh, xem code-refactoring); đội refactor tốt hiếm khi cần đợt xếp lịch riêng (https://martinfowler.com/bliki/OpportunisticRefactoring.html).",
    },
    {
      t: "**Ưu tiên theo lãi**: nợ nằm ở vùng sửa nhiều nhất đáng trả trước; vùng ổn định mà bẩn thì để yên.",
      why: "Ví dụ của Fowler: module rối biến tính năng 4 ngày thành 6 ngày; dọn mất 5 ngày nên chỉ có lợi khi sắp có thêm hai tính năng tương tự nữa (https://martinfowler.com/bliki/TechnicalDebt.html).",
    },
    "Nói với quản lý bằng thời gian: lãi là ngày làm thêm mỗi tính năng, không bằng chữ \"code xấu\".",
  ],
  sections: [
    {
      title: "Branch by abstraction: thay phần lớn mà vẫn deploy liên tục",
      flow: true,
      points: [
        {
          t: "**Bọc bản cũ sau một abstraction** — chuyển dần từng chỗ gọi sang đi qua nó; hành vi chưa đổi.",
          why: "Fowler tạo lớp abstraction quanh phần cần thay, chuyển một phần client trước rồi dần tới hết, thêm unit test cho phần cũ dọc đường (https://martinfowler.com/bliki/BranchByAbstraction.html). Cùng tinh thần với strangler-fig nhưng ở mức module.",
        },
        {
          t: "**Viết bản mới sau abstraction** — cài đặt cùng interface, merge vào trunk từng phần, chưa chỗ gọi nào dùng.",
          why: "Hai cài đặt cùng tồn tại sau abstraction nên hệ thống luôn build và chạy được (https://martinfowler.com/bliki/BranchByAbstraction.html). Không có abstraction thì bản mới phải sống trên nhánh dài và merge một lần cuối.",
        },
        {
          t: "**Chuyển dần chỗ gọi** sang bản mới — feature flag cho chạy bản mới ở môi trường test để so với bản cũ.",
          why: "Fowler nêu feature flag cho chạy bản mới ở môi trường test để so hành vi với bản cũ (https://martinfowler.com/bliki/BranchByAbstraction.html).",
        },
        {
          t: "**Xoá bản cũ** khi không còn chỗ gọi; abstraction xoá luôn nếu không còn cần.",
          why: "Fowler: có thể xoá lớp abstraction khi không còn cần nó cho việc chuyển đổi (https://martinfowler.com/bliki/BranchByAbstraction.html). Để bản cũ lại thì nợ chưa trả xong vì hai cài đặt phải bảo trì song song.",
        },
      ],
    },
  ],
  tips: [
    "Khi được hỏi xử lý legacy: viết test mô tả hành vi, bọc sau abstraction, thay dần, đo lại tốc độ giao việc.",  ],
  cards: [
    ["Lãi và gốc của nợ kỹ thuật là gì?", "Lãi là công thêm mỗi lần sửa vùng code đó; gốc là công dọn sạch vùng đó."],
    ["Khi nào nên để yên code bẩn?", "Khi vùng đó hiếm khi bị sửa, vì lãi chỉ phát sinh khi làm việc trong nó."],
    ["Branch by abstraction giải quyết gì?", "Thay thành phần lớn trên trunk mà vẫn release đều, vì cài đặt cũ và mới cùng chạy sau một abstraction."],
  ],
});
