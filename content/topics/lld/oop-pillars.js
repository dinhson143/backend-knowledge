BK.topic({
  id: "oop-pillars",
  track: "lld",
  section: "lld-oop",
  title: "4 tính chất của OOP",
  goal: "Giải thích và chọn interface hay abstract class đúng chỗ",
  needs: ["lld-delivery"],
  tldr: {
    t: "Encapsulation, Abstraction, Inheritance, Polymorphism. Phân biệt Interface (CAN-DO) với Abstract Class (IS-A).",
    why: "Bốn tính chất giải bốn việc: kiểm soát trạng thái, giấu chi tiết, tái dùng code, thay hành vi. Chọn sai giữa interface và abstract class thì bị khoá vào đơn kế thừa hoặc mất state chung.",
  },
  story: {
    problem: "Code thủ tục: ai cũng sửa được `balance`, thêm loại mới phải thêm `if type == ...` khắp nơi.",
    idea: "Gói dữ liệu và hành vi vào object, chỉ lộ hợp đồng, để `shape.area()` tự chọn hành vi đúng.",
    tradeoff: "Thêm tầng trừu tượng làm code khó lần theo; cây kế thừa sâu thì sửa cha vỡ con.",
  },
  diagrams: [
    {
      src: "content/svg/oop-pillars-interface-abstract.svg",
      caption: "`Flyable` gom năng lực chung cho `Bird` và `Airplane` khác họ, `Animal` chia sẻ `name` và `eat()` trong một họ, còn `shape.area()` cho thấy polymorphism chọn method theo kiểu thật.",
      source: "https://docs.oracle.com/javase/tutorial/java/IandI/multipleinheritance.html",
    },
  ],
  sections: [
    {
      title: "Bốn tính chất",
      table: {
        head: ["Tính chất", "Ý chính", "Ví dụ"],
        rows: [
          {
            cells: ["Encapsulation (đóng gói)", "Giấu trạng thái, chỉ đổi qua method có kiểm soát.", "`account.withdraw()` thay vì sửa `balance`."],
            why: "`balance` public thì đâu cũng gán được `-1000`. `withdraw()` gom mọi kiểm tra (đủ tiền, log, lock) về một chỗ.",
          },
          {
            cells: ["Abstraction (trừu tượng)", "Lộ \"làm gì\", giấu \"làm thế nào\" bằng interface hoặc abstract class.", "`PaymentGateway.charge()`."],
            why: "Caller chỉ phụ thuộc `PaymentGateway.charge()`, nên đổi Stripe sang PayPal không sửa caller.",
          },
          {
            cells: ["Inheritance (kế thừa)", "Con tái dùng và mở rộng cha (IS-A).", "`Dog` kế thừa `Animal`."],
            why: "Chỉ cần tái dùng hành vi thì ưu tiên **composition over inheritance**. Kế thừa gắn chặt con vào cha lúc compile, sửa cha có thể vỡ mọi con (fragile base class). Composition (`Car` có `Engine`) cho thay `Engine` lúc runtime.",
          },
          {
            cells: ["Polymorphism (đa hình)", "Cùng lời gọi, mỗi object hành xử theo kiểu thật của nó.", "`shape.area()` cho `Circle`, `Square`."],
            why: "Runtime (override) chọn method theo kiểu thật lúc chạy (dynamic dispatch, thường cài bằng vtable) nên thêm `Triangle` không sửa code gọi. Compile-time (overload) chọn theo kiểu tham số lúc compile.",
          },
        ],
      },
    },
    {
      title: "Interface hay Abstract Class",
      table: {
        head: ["", "Interface (CAN-DO)", "Abstract Class (IS-A)"],
        rows: [
          {
            cells: ["Method", "Chủ yếu là khai báo; Java 8+, C# 8+ cho thêm `default` method có thân.", "Có cả abstract lẫn concrete method."],
            why: "Abstract class chứa được logic chung cho con dùng lại. `default` method sinh ra để thêm method vào interface cũ mà không vỡ class đã implement, ví dụ `Collection.stream()` (https://docs.oracle.com/javase/tutorial/java/IandI/defaultmethods.html).",
          },
          {
            cells: ["Trạng thái", "Không có biến instance.", "Có biến instance."],
            why: "Abstract class có field nên chia sẻ được state như `id`, `createdAt`.",
          },
          {
            cells: ["Kế thừa", "Implement được nhiều interface.", "Chỉ đơn kế thừa."],
            why: "Java không cho extend nhiều class để tránh đa kế thừa state: hai cha cùng khởi tạo một field thì không rõ bên nào thắng (https://docs.oracle.com/javase/tutorial/java/IandI/multipleinheritance.html). Interface không có field nên implement nhiều cái không gặp vấn đề này.",
          },
          {
            cells: ["Dùng khi", "Năng lực chung cho class không liên quan.", "Chia sẻ code và state cùng họ."],
            why: "`Bird` và `Airplane` khác họ nhưng cùng `Flyable`. `Dog` và `Cat` cùng họ `Animal`, chung `name` và `eat()`.",
          },
        ],
      },
    },
  ],
  cards: [
    [
      "Interface vs Abstract class?",
      "Interface: hợp đồng CAN-DO, không state, implement nhiều cái. Abstract class: IS-A, có state và concrete method, đơn kế thừa.",
    ],
    [
      "Thêm `Triangle` mà không sửa code gọi `shape.area()` là nhờ đâu?",
      "Polymorphism: lời gọi chọn method theo kiểu thật lúc chạy, nên code gọi chỉ phụ thuộc interface `Shape`, không cần `if type == ...`.",
    ],
    [
      "Vì sao ưu tiên composition over inheritance?",
      "Inheritance gắn chặt con vào chi tiết cha, cây kế thừa khó đổi. Composition thay hành vi lúc runtime được.",
    ],
  ],
});
