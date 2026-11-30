BK.topic({
  id: "ood-uml-diagrams",
  track: "lld",
  section: "lld-oop",
  title: "Class & Sequence Diagram",
  goal: "Vẽ class và sequence diagram tối thiểu đủ cho phỏng vấn",
  needs: ["oop-pillars"],
  tldr: {
    t: "Phỏng vấn LLD chỉ cần một **tập con nhỏ** của UML: **class diagram** (box, field, method, các loại đường nối) và **sequence diagram** (lifeline, message, alt, loop).",
    why: "Hello Interview không dùng UML đầy đủ, khuyên ký hiệu giản lược và hỏi lại nếu interviewer đòi UML (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery). Ký hiệu dưới đây theo spec UML 2.5.1 của OMG.",
  },
  story: {
    problem: "Vẽ mũi tên tuỳ hứng, interviewer không biết `Order` sở hữu hay chỉ tham chiếu `OrderLine`.",
    idea: "Thuộc sáu loại đường nối và ba loại message, đủ để sơ đồ tự nói ai giữ ai.",
    tradeoff: "Vẽ đủ mọi field, getter, setter thì tốn giờ code; chỉ vẽ phần cần để giải thích thiết kế.",
  },
  diagrams: [
    {
      src: "content/svg/ood-uml-diagrams-relations.svg",
      caption: "Cùng ví dụ đặt hàng có đủ sáu đường nối: aggregation, composition kèm multiplicity, dependency, association một chiều, generalization và realization.",
      source: "https://www.omg.org/spec/UML/2.5.1/PDF",
    },
  ],
  table: {
    head: ["Quan hệ", "Ký hiệu UML", "Nghĩa", "Ví dụ"],
    rows: [
      {
        cells: ["Generalization", "Nét liền, đầu tam giác rỗng", "is-a: kế thừa", "`Car` tới `Vehicle`"],
        why: "UML 2.5.1 §9.2.4 (https://www.omg.org/spec/UML/2.5.1/PDF). Mũi tên chỉ về lớp cha.",
      },
      {
        cells: ["Realization", "Nét đứt, đầu tam giác", "Class implement interface", "`CardPayment` tới `PaymentMethod`"],
        why: "UML 2.5.1 §7.7.4. Nét đứt phân biệt với kế thừa: chỉ nhận hợp đồng, không nhận code.",
      },
      {
        cells: ["Association", "Nét liền; mũi tên mở nếu một chiều", "Giữ tham chiếu lâu dài", "`Ticket` biết `Spot`"],
        why: "UML 2.5.1 §11.5.4: mũi tên mở ở một đầu nghĩa là đi được theo chiều đó.",
      },
      {
        cells: ["Aggregation", "Thoi rỗng phía tổng thể", "Nhóm lỏng, nghĩa tuỳ người vẽ", "`Team` có `Engineer`"],
        why: "Spec ghi nghĩa chính xác của shared aggregation tuỳ lĩnh vực và người vẽ (§9.5.3). Nên nói rõ bằng lời ai tạo, ai xoá.",
      },
      {
        cells: ["Composition", "Thoi đặc phía tổng thể", "Part thuộc một whole, xoá cùng", "`Order` có `OrderLine`"],
        why: "Theo §9.5.3, part nằm trong tối đa một composite tại một thời điểm và bị xoá khi composite bị xoá.",
      },
      {
        cells: ["Dependency", "Nét đứt, có mũi tên", "Dùng tạm, đổi thì ảnh hưởng", "`Checkout` dùng `TaxCalculator`"],
        why: "UML 2.5.1 §7.7.4: đuôi mũi tên là bên phụ thuộc. Hay gặp khi class chỉ nhận object qua tham số method.",
      },
    ],
  },
  points: [
    {
      t: "+ **Visibility** trước tên: `+` public, `-` private, `#` protected, `~` package.",
      why: "UML 2.5.1 §9.5.4. Field để `-`, method public để `+` cho thấy encapsulation ngay trên sơ đồ.",
    },
    {
      t: "+ **Multiplicity** ở đầu đường nối: `1`, `0..1`, `*`, `1..*`. `Order 1 —— 1..* OrderLine` nghĩa là đơn có ít nhất một dòng.",
      why: "UML 2.5.1 §7.5.4.1: `*` viết gọn cho `0..*`, tức không giới hạn trên.",
    },
    {
      t: "+ Trong phỏng vấn, mỗi box chỉ ghi field quan trọng và method public; bỏ getter, setter (gợi ý của site).",
      why: "Sơ đồ để giải thích ai giữ trạng thái, ai gọi ai. Chi tiết còn lại sẽ lộ ra khi viết code.",
    },
  ],
  sections: [
    {
      title: "Sequence diagram",
      points: [
        {
          t: "Mỗi object là một **lifeline**: hộp tên ở trên, đường dọc đi xuống; thời gian chạy từ trên xuống.",
          why: "UML 2.5.1 §17.3.4.1. Thứ tự dọc là thứ tự message, nên đọc là thấy luồng một request.",
        },
        {
          t: "Message **sync** đầu mũi tên đặc, **async** đầu mũi tên mở, **reply** nét đứt.",
          why: "UML 2.5.1 §17.4.4.1. Phân biệt sync và async cho thấy chỗ nào caller phải chờ.",
        },
        {
          t: "Khung `alt` cho rẽ nhánh, `opt` cho bước tuỳ chọn, `loop` cho lặp.",
          why: "Đây là các interactionOperator của CombinedFragment (§17.6.3). Đủ để vẽ nhánh thanh toán thất bại.",
        },
        {
          t: "Vẽ sequence khi một use case đi qua từ ba object trở lên, như checkout (gợi ý của site).",
          why: "Class diagram cho thấy cấu trúc nhưng không cho thấy thứ tự gọi; sequence lấp chỗ đó.",
        },
      ],
    },
    {
      title: "Viết bằng chữ khi phỏng vấn online: Mermaid class diagram",
      points: [
        "Editor không có bảng vẽ thì viết sơ đồ bằng cú pháp Mermaid, mỗi sơ đồ một khối riêng (https://mermaid.js.org/syntax/classDiagram.html).",
      ],
      code: {
        lang: "text",
        lines: [
          "classDiagram",
          ["    Vehicle <|-- Car", "Generalization: tam giác chỉ về lớp cha."],
          ["    PaymentMethod <|.. CardPayment", "Realization: nét đứt."],
          ["    Order \"1\" *-- \"1..*\" OrderLine", "Composition kèm multiplicity."],
          ["    Checkout ..> TaxCalculator", "Dependency."],
          "    class Order {",
          "        -id: str",
          "        +add_line(item, qty)",
          "    }",
        ],
      },
    },
    {
      title: "Mermaid sequence diagram",
      points: [
        "Cùng luồng checkout, có nhánh thanh toán lỗi (https://mermaid.js.org/syntax/sequenceDiagram.html).",
      ],
      code: {
        lang: "text",
        lines: [
          "sequenceDiagram",
          ["    Client->>OrderService: checkout()", "Sync: mũi tên đặc."],
          "    OrderService->>Payment: charge()",
          "    alt thanh toán lỗi",
          "        Payment-->>OrderService: declined",
          "    else thành công",
          "        Payment-->>OrderService: ok",
          ["        OrderService-)Queue: OrderPlaced", "Async: `-)` trong Mermaid."],
          "    end",
        ],
      },
    },
  ],
  tips: [
    "Hỏi interviewer muốn UML chuẩn hay box và mũi tên giản lược trước khi vẽ.",
    "Đặt tên đường nối bằng động từ (`owns`, `uses`) khi ký hiệu chưa đủ rõ.",
  ],
  cards: [
    [
      "Composition khác aggregation thế nào?",
      "Composition: part thuộc đúng một whole và bị xoá cùng whole (thoi đặc). Aggregation: nhóm lỏng, nghĩa tuỳ người vẽ (thoi rỗng).",
    ],
    [
      "Realization và generalization vẽ khác nhau ra sao?",
      "Cả hai đầu tam giác; realization nét đứt (implement interface), generalization nét liền (kế thừa).",
    ],
    [
      "Khi nào cần sequence diagram?",
      "Khi một use case đi qua nhiều object và thứ tự gọi, nhánh lỗi, chỗ async quan trọng.",
    ],
  ],
});
