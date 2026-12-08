BK.topic({
  id: "patterns-gof",
  track: "lld",
  section: "lld-patterns",
  title: "Design Patterns (GoF)",
  goal: "Chọn pattern tạo, ghép và phối hợp object cho tình huống cụ thể",
  needs: ["solid"],
  tldr: {
    t: "Creational lo cách tạo object. Structural lo cách object nối nhau. Behavioral lo cách object giao tiếp và chia việc.",
    why: "Ba nhóm khớp ba nguồn thay đổi: tạo, ghép, phối hợp. Biết vấn đề thuộc nhóm nào là thu hẹp được pattern. Bảng dưới chọn các pattern hay gặp trong LLD theo Hello Interview (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/patterns). Code chạy được cho Observer, Strategy, Chain of Responsibility, Template Method: xem Behavioral Pattern ở mức code.",
  },
  story: {
    problem: "Mỗi dev tự chế: chỗ `if/else` đổi thuật toán, chỗ cờ boolean, chỗ constructor 10 tham số.",
    idea: "Pattern là giải pháp đã kiểm chứng có tên chung: nói “dùng Strategy” là đồng đội hiểu cấu trúc.",
    tradeoff: "Mỗi pattern thêm class và tầng gián tiếp; Factory cho đúng một class chỉ làm khó đọc.",
  },
  table: {
    head: ["Nhóm", "Pattern", "Ý chính", "Gặp ở bài"],
    rows: [
      {
        cells: [
          "Creational",
          "Singleton",
          "Một instance dùng chung",
          "Logger, DB pool",
        ],
        why: "Pool hay logger cần trạng thái chung (số connection đang mở). Nhiều instance thì vượt giới hạn connection của DB hoặc ghi log lẫn lộn. Code và cách thay bằng injection: xem Factory, Builder, Singleton có code.",
      },
      {
        cells: ["Creational", "Builder (biến thể Bloch)", "Tạo object phức tạp từng bước", "Tạo Pizza, HTTP request"],
        why: "Constructor 10 tham số dễ truyền nhầm; Builder set từng field có tên, tới `build()` mới kiểm tra. Builder gốc GoF có thêm Director điều khiển thứ tự bước.",
      },
      {
        cells: [
          "Creational",
          "Simple Factory",
          "Factory chọn class, caller chỉ biết interface",
          "`VehicleFactory.create(type)`",
        ],
        why: "`new Car()` rải khắp nơi thì thêm `Truck` phải sửa mọi chỗ. Factory Method của GoF để **subclass** override `createVehicle()`, nên thêm loại là thêm subclass, không sửa `switch`.",
      },
      {
        cells: [
          "Structural",
          "Facade",
          "Một interface che hệ thống con phức tạp",
          "`OrderService.checkout()`",
        ],
        why: "Checkout gọi inventory, payment, shipping, notification theo thứ tự. Facade gom điều phối về một method thay vì lặp ở mọi controller.",
      },
      {
        cells: [
          "Structural",
          "Decorator",
          "Thêm hành vi mà không đổi class",
          "Thêm topping, logging wrapper",
        ],
        why: "Subclass cho từng tổ hợp topping thì bùng nổ (`CheeseOlivePizza`…). Decorator bọc object gốc, cùng implement `Pizza`, xếp chồng lúc runtime. Xem Decorator và Facade có code.",
      },
      {
        cells: [
          "Structural",
          "Adapter",
          "Bọc class khác interface cho khớp client",
          "Payment gateway bên thứ ba, legacy API",
        ],
        why: "SDK có `makeCharge(cents)`, code bạn gọi `PaymentProcessor.pay(amount)`. Adapter dịch lời gọi, đổi nhà cung cấp chỉ cần adapter mới.",
      },
      {
        cells: [
          "Structural",
          "Composite",
          "Lá và nhóm dùng chung interface",
          "File System, menu lồng nhau",
        ],
        why: "File và Folder cùng implement `getSize()`, Folder cộng size của con. Client gọi một method, không cần `if (isFolder)`. Xem Composite và Adapter có code.",
      },
      {
        cells: [
          "Behavioral",
          "Strategy",
          "Gói thuật toán, đổi lúc runtime",
          "Rate limiter, pricing, payment",
        ],
        why: "Mỗi thuật toán là một class implement `RateLimitStrategy`. Context giữ reference và đổi được theo config, không cần `if/else`.",
      },
      {
        cells: [
          "Behavioral",
          "Observer",
          "Subject đổi thì Observers được báo",
          "Notification, stock ticker",
        ],
        why: "Subject chỉ giữ danh sách Observer và gọi `notify()`. Thêm kênh mới chỉ cần `subscribe()`, không sửa Subject.",
      },
      {
        cells: [
          "Behavioral",
          "State (state machine)",
          "Nhiều trạng thái, chỉ cho chuyển hợp lệ",
          "Vending machine, Order, Elevator",
        ],
        why: "Cờ `hasCoin`, `isDispensing` dễ thành tổ hợp vô nghĩa. Mỗi state xử lý event theo cách riêng, chuyển sai bị chặn ngay.",
      },
      {
        cells: [
          "Behavioral",
          "Chain of Responsibility",
          "Request qua chuỗi handler, xử lý hoặc chuyển",
          "Logger theo level, middleware HTTP",
        ],
        why: "Auth, rate limit, validate mỗi bước là một handler giữ reference tới handler kế. Thêm, bỏ, đổi thứ tự chỉ là nối lại chuỗi.",
      },
    ],
  },
  points: [
    {
      t: "Cẩn thận Singleton: global state, khó test, multi-thread cần khởi tạo thread-safe.",
      why: "`getInstance()` tĩnh nên không inject mock được, state rò giữa các test. Hai thread cùng thấy `instance == null` sẽ tạo hai instance: cần lock, double-checked locking hoặc khởi tạo sẵn.",
    },
    {
      t: "Strategy vs State: Strategy do **client chọn**; State do **object tự chuyển** khi trạng thái đổi.",
      why: "Cấu trúc class giống nhau, khác ở ai nắm quyền chuyển. Client gọi `setStrategy()`; còn state hiện tại tự quyết state kế tiếp sau mỗi event.",
    },
  ],
  cards: [
    [
      "Vì sao Singleton khó test, thay bằng gì?",
      "`getInstance()` tĩnh không inject được mock và state rò giữa các test. Tạo đúng một instance ở chỗ wiring rồi truyền vào qua constructor (DI).",
    ],
    [
      "Decorator khác kế thừa ở đâu?",
      "Decorator bọc lúc runtime, xếp chồng được; kế thừa cố định lúc compile, dễ bùng nổ subclass.",
    ],
    [
      "Khi nào dùng Builder?",
      "Object nhiều tham số tuỳ chọn hoặc cần tạo từng bước, tránh constructor dài.",
    ],
  ],
});
