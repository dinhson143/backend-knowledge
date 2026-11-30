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
            why: "Runtime (override) dùng dynamic dispatch qua vtable nên thêm `Triangle` không sửa code gọi. Compile-time (overload) chọn theo kiểu tham số lúc compile.",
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
            cells: ["Method", "Chỉ khai báo, không có thân hàm.", "Có cả abstract lẫn concrete method."],
            why: "Abstract class chứa được logic chung cho con dùng lại. Từ Java 8+ interface có `default` method nên ranh giới mờ hơn.",
          },
          {
            cells: ["Trạng thái", "Không có biến instance.", "Có biến instance."],
            why: "Abstract class có field nên chia sẻ được state như `id`, `createdAt`.",
          },
          {
            cells: ["Kế thừa", "Implement được nhiều interface.", "Chỉ đơn kế thừa."],
            why: "Interface không có state nên implement nhiều cái không xung đột field. Java/C# chỉ cho đơn kế thừa class để tránh hai cha cùng field (https://docs.oracle.com/javase/tutorial/java/IandI/abstract.html).",
          },
          {
            cells: ["Dùng khi", "Năng lực chung cho class không liên quan.", "Chia sẻ code và state cùng họ."],
            why: "`Bird` và `Airplane` khác họ nhưng cùng `Flyable`. `Dog` và `Cat` cùng họ `Animal`, chung `name` và `eat()`.",
          },
        ],
      },
      points: [
        {
          t: "! Java 8+ và C# 8+ cho interface có `default` method; \"interface chỉ có hàm rỗng\" là định nghĩa nguyên thuỷ.",
          why: "`default` method cho thêm method vào interface cũ mà không vỡ class đã implement (ví dụ `Collection.stream()` trong Java 8) (https://docs.oracle.com/javase/tutorial/java/IandI/defaultmethods.html). Interface vẫn không giữ state.",
        },
      ],
    },
  ],
  cards: [
    [
      "Interface vs Abstract class?",
      "Interface: hợp đồng CAN-DO, không state, implement nhiều cái. Abstract class: IS-A, có state và concrete method, đơn kế thừa.",
    ],
    [
      "Polymorphism là gì? Ví dụ.",
      "Cùng interface, hành vi theo kiểu thật của object: `PaymentMethod.pay()` cho Card, Wallet, BankTransfer.",
    ],
    [
      "Vì sao ưu tiên composition over inheritance?",
      "Inheritance gắn chặt con vào chi tiết cha, cây kế thừa khó đổi. Composition thay hành vi lúc runtime được.",
    ],
  ],
});
