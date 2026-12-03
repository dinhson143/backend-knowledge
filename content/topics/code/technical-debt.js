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
  table: {
    head: ["Góc", "Dấu hiệu", "Cách xử lý"],
    rows: [
      {
        cells: ["Thận trọng, cố ý", "Chọn đường tắt để kịp mốc, có kế hoạch trả", "Ghi lại và xếp lịch trả"],
        why: "Nợ thận trọng là nợ vay có ý thức, biết chi phí trả (https://martinfowler.com/bliki/TechnicalDebtQuadrant.html).",
      },
      {
        cells: ["Liều lĩnh, cố ý", "Biết cách tốt nhưng nghĩ không đủ thời gian", "Dừng vay thêm, dọn dần"],
        why: "Fowler cảnh báo vay chất lượng để ship nhanh thường phản tác dụng vì code bẩn làm chậm tính năng gấp (https://martinfowler.com/bliki/TechnicalDebt.html).",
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
      t: "**Refactor cơ hội**: sửa chỗ khó hiểu khi đang đi qua, trong vài phút, khi test xanh.",
      why: "Quy tắc trại: để code lại tốt hơn lúc bạn thấy nó. Nhiều cải thiện nhỏ ở vùng hay sửa cộng dồn thành khác biệt lớn (https://martinfowler.com/bliki/OpportunisticRefactoring.html).",
    },
    {
      t: "**Refactor có kế hoạch** chỉ cho vấn đề lớn mà sửa nhỏ không giải được, khoảng một hai ngày.",
      why: "Mặc định là refactor liên tục; đội làm tốt hiếm khi phải xếp lịch riêng (cùng nguồn).",
    },
    {
      t: "**Test trước khi refactor**: viết characterization test ghi lại hành vi hiện tại của code cũ rồi mới đổi cấu trúc.",
      why: "Refactor là đổi cấu trúc mà không đổi hành vi quan sát được (https://refactoring.com/); không có test thì không biết hành vi có đổi hay không.",
    },
    {
      t: "**Branch by abstraction** thay phần lớn khi vẫn deploy liên tục: bọc bản cũ sau abstraction, viết bản mới, chuyển dần, xoá bản cũ.",
      why: "Hai cài đặt cùng tồn tại nên hệ thống luôn build và chạy được; có thể dùng feature flag để so sánh hai bản (https://martinfowler.com/bliki/BranchByAbstraction.html). Cùng tinh thần với strangler-fig ở mức module.",
    },
    {
      t: "**Ưu tiên theo lãi**: nợ nằm ở vùng sửa nhiều nhất đáng trả trước; vùng ổn định mà bẩn thì để yên.",
      why: "Ví dụ của Fowler: module rối biến tính năng 4 ngày thành 6 ngày; dọn mất 5 ngày chỉ có lợi khi còn từ hai tính năng tương tự (https://martinfowler.com/bliki/TechnicalDebt.html).",
    },
    "Nói với quản lý bằng thời gian: lãi là ngày làm thêm mỗi tính năng, không bằng chữ \"code xấu\".",
  ],
  tips: [
    "Khi được hỏi xử lý legacy: viết test mô tả hành vi, bọc sau abstraction, thay dần, đo lại tốc độ giao việc.",
    "Mỗi PR refactor tách riêng khỏi PR đổi hành vi để review và rollback dễ.",
  ],
  cards: [
    ["Lãi và gốc của nợ kỹ thuật là gì?", "Lãi là công thêm mỗi lần sửa vùng code đó; gốc là công dọn sạch vùng đó."],
    ["Khi nào nên để yên code bẩn?", "Khi vùng đó hiếm khi bị sửa, vì lãi chỉ phát sinh khi làm việc trong nó."],
    ["Branch by abstraction giải quyết gì?", "Thay thành phần lớn trên trunk mà vẫn release đều, vì cài đặt cũ và mới cùng chạy sau một abstraction."],
  ],
});
