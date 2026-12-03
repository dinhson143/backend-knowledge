BK.topic({
  id: "dev-methods",
  track: "arch",
  section: "arch-main",
  title: "TDD, BDD, DDD",
  goal: "Ghép TDD, BDD, DDD vào một quy trình làm việc",
  needs: ["code-architecture"],
  tldr: {
    t: "TDD: test trước, code sau (Red → Green → Refactor). BDD, ATDD kiểm chứng **hành vi** và tiêu chí nghiệm thu. DDD là cách **thiết kế mô hình nghiệp vụ**.",
    why: "Chúng xếp lớp được, không thay nhau. TDD, BDD, ATDD khác ở mức được kiểm chứng trước; DDD trả lời câu khác: mô hình nghiệp vụ trông thế nào. Vòng TDD: https://martinfowler.com/bliki/TestDrivenDevelopment.html",
  },
  story: {
    problem: "Test viết sau code thì bám code có sẵn, sót edge case; yêu cầu mơ hồ thì làm sai ý business.",
    idea: "Đặt kiểm chứng trước khi code; DDD đặt mô hình nghiệp vụ làm trung tâm để code nói ngôn ngữ business.",
    tradeoff: "Tốn thời gian đầu; test mọi getter, Gherkin mọi thứ, DDD cho CRUD thì chi phí lớn hơn lợi ích.",
  },
  table: {
    head: ["Phương pháp", "Bắt đầu từ", "Lợi", "Bất lợi", "Dùng khi"],
    rows: [
      {
        cells: [
          "TDD (Test-Driven Development)",
          "Unit test đỏ, code tối thiểu, refactor",
          "Code nhỏ; lưới an toàn khi refactor",
          "Chậm đầu; test bám implementation dễ vỡ",
          "Logic nghiệp vụ, thuật toán, sửa bug",
        ],
        why: "Test trước buộc code gọi được từ ngoài với input rõ, nên code nhỏ, ít phụ thuộc. Test kiểm chi tiết nội bộ thay vì hành vi thì vỡ mỗi lần refactor.",
      },
      {
        cells: [
          "BDD (Behavior-Driven Development)",
          "Kịch bản `Given / When / Then` cùng PO, QA",
          "Ngôn ngữ chung; tài liệu sống chạy được",
          "Duy trì Gherkin tốn công; chạy chậm",
          "Luật phức tạp, nhiều bên quyết định",
        ],
        why: "PO, QA đọc và sửa được kịch bản nên hiểu sai lộ ra trước khi code. Mỗi câu cần step definition và thường chạy qua nhiều lớp.",
      },
      {
        cells: [
          "ATDD (Acceptance Test-Driven Development)",
          "Acceptance test cho tiêu chí story",
          "Định nghĩa “xong” rõ ràng",
          "Thường là integration test: chậm, tốn hạ tầng",
          "Story tiêu chí rõ, QA vào sớm",
        ],
        why: "“Xong” nghĩa là test pass, không phải “dev thấy ổn”.",
      },
      {
        cells: [
          "DDD (Domain-Driven Design)",
          "Mô hình nghiệp vụ cùng chuyên gia domain",
          "Ranh giới module, service đúng chỗ",
          "Tốn thời gian học; overkill cho CRUD",
          "Tài chính, bảo hiểm, logistics, đặt chỗ",
        ],
        why: "Bounded context chia hệ thống theo chỗ thuật ngữ đổi nghĩa, nên ranh giới khớp cách business vận hành. Vô ích nếu nghiệp vụ chỉ là CRUD.",
      },
      {
        cells: [
          "Consumer-Driven Contract Testing",
          "Consumer khai contract (Pact), provider kiểm trong CI",
          "Bắt breaking change, không cần E2E",
          "Cần contract broker và kỷ luật",
          "Microservices nhiều team",
        ],
        why: "Đổi một field consumer cần là đỏ trong CI của provider, trước khi deploy. Xem Contract Testing.",
      },
      {
        cells: [
          "Property-Based Testing",
          "Khai báo tính chất; framework sinh input",
          "Tìm edge case, tự thu gọn ví dụ",
          "Khó nghĩ property; cần cố định seed",
          "Parser, serialize, luật biên",
        ],
        why: "Hypothesis, fast-check sinh hàng trăm input kể cả giá trị biên. Khó ở chỗ nêu được tính chất đúng với mọi input.",
      },
    ],
  },
  sections: [
    {
      title: "Chúng kết hợp với nhau thế nào",
      points: [
        {
          t: "**Double-loop TDD**: vòng ngoài là acceptance test (BDD/ATDD), vòng trong là nhiều vòng TDD unit test.",
          why: "Chỉ vòng ngoài thì debug chậm. Chỉ vòng trong thì đúng từng hàm mà có thể sai tính năng.",
        },
        {
          t: "**DDD + Hexagonal/Clean**: DDD cho biết domain có gì; Hexagonal/Clean cho biết đặt nó ở đâu để không dính hạ tầng.",
          why: "Domain chỉ giữ thuần khi kiến trúc chặn nó import hạ tầng.",
        },
        "**Testing pyramid**: nhiều unit test, ít integration, rất ít E2E. Xem Kiểm thử căn bản.",
      ],
    },
    {
      title: "DDD: các khái niệm cần biết",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: [
              "Ubiquitous language",
              "Từ ngữ chung giữa business và code",
            ],
            why: "Tên class, method dùng đúng thuật ngữ nghiệp vụ, nên trao đổi với chuyên gia domain chuyển thẳng thành code.",
          },
          {
            cells: [
              "Bounded context",
              "Phạm vi mô hình có nghĩa nhất quán",
            ],
            why: "“Customer” ở Billing khác ở Shipping. Một model Customer cho mọi nơi sẽ thành class khổng lồ.",
          },
          {
            cells: ["Context map", "Sơ đồ quan hệ giữa các bounded context"],
            why: "Phần strategic design của DDD: ai phụ thuộc ai, ai theo model của ai (https://martinfowler.com/bliki/BoundedContext.html).",
          },
          {
            cells: ["Anti-Corruption Layer", "Lớp dịch model giữa hai context"],
            why: "Model của hệ cũ hay bên ngoài không lọt vào domain của bạn. Đổi lại thêm latency và một thành phần phải vận hành (https://learn.microsoft.com/en-us/azure/architecture/patterns/anti-corruption-layer).",
          },
          ["Entity", "Có danh tính xuyên thời gian (Order #123)"],
          ["Value object", "Không danh tính, bất biến (Money 50 USD)"],
          {
            cells: ["Aggregate", "Cụm entity và value object, sửa qua root"],
            why: "Mọi thay đổi qua root nên luật bất biến (tổng đơn = tổng item) luôn được kiểm. Một transaction chỉ sửa một aggregate để giữ khoá nhỏ.",
          },
          {
            cells: ["Domain event", "Sự kiện nghiệp vụ đã xảy ra (`OrderPlaced`)"],
            why: "Phần khác phản ứng mà aggregate không phải biết tới; nền tảng cho event-driven giữa các service.",
          },
        ],
      },
    },
    {
      title: "Không phải phương pháp code nhưng hay bị hỏi",
      table: {
        head: ["Thuật ngữ", "Là gì"],
        rows: [
          {
            cells: [
              "Agile / Scrum / Kanban",
              "Cách tổ chức công việc (sprint, backlog, WIP limit), không quy định cách viết code.",
            ],
            why: "Team Scrum vẫn có thể viết code không test, nên đừng trả lời “Scrum” khi hỏi về chất lượng code.",
          },
          {
            cells: [
              "XP (Extreme Programming)",
              "Gói thực hành gồm TDD, pair programming, CI, refactor liên tục, release nhỏ.",
            ],
            why: "XP phổ biến TDD và CI như thực hành hằng ngày. Các thực hành củng cố nhau: test tự động cho phép refactor liên tục, CI giữ release nhỏ an toàn.",
          },
          {
            cells: [
              "Pair / Mob programming",
              "Hai người hoặc cả nhóm cùng viết một đoạn code.",
            ],
            why: "Review diễn ra ngay lúc viết thay vì sau khi xong, và kiến thức lan truyền trong nhóm.",
          },
          {
            cells: [
              "Trunk-based development",
              "Merge vào nhánh chính ít nhất mỗi ngày, ẩn tính năng dở bằng feature flag.",
            ],
            why: "DORA khuyên merge ít nhất mỗi ngày một lần. Nhánh chính luôn deploy được; nhánh sống lâu thì merge conflict lớn (https://dora.dev/capabilities/trunk-based-development/).",
          },
        ],
      },
    },
  ],
  tips: [
    "Phân loại khi trả lời: TDD/BDD là kiểm chứng code, DDD là thiết kế mô hình, Scrum/Kanban là tổ chức công việc.",
    {
      t: "Nói về TDD thì nêu lợi ích thật là refactor an toàn, không phải “để có coverage”.",
      why: "Coverage cao vẫn có thể kiểm sai thứ.",
    },
  ],
  cards: [
    [
      "TDD khác BDD thế nào?",
      "TDD đi từ unit test dev viết, kiểm từng đơn vị code. BDD đi từ kịch bản Given/When/Then viết cùng business, kiểm hành vi.",
    ],
    [
      "DDD có phải kiến trúc không?",
      "Không. DDD là cách thiết kế mô hình nghiệp vụ (bounded context, aggregate); thường hiện thực trong Hexagonal/Clean.",
    ],
    [
      "Property-based testing hơn example-based ở đâu?",
      "Framework sinh nhiều input để kiểm một tính chất, tìm được edge case mà ví dụ viết tay bỏ sót.",
    ],
  ],
});
