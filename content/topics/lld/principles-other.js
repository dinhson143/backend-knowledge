BK.topic({
  id: "principles-other",
  track: "lld",
  section: "lld-principles",
  title: "KISS, DRY, YAGNI",
  goal: "Dùng KISS, DRY, YAGNI, SoC, LoD để tránh over-engineering",
  needs: ["solid"],
  tldr: {
    t: "KISS, DRY, YAGNI chống over-engineering. SoC, LoD giảm phụ thuộc chéo.",
    why: "Nhóm đầu bớt code phải bảo trì. Nhóm sau giới hạn mỗi module biết bao nhiêu về module khác, nên đổi nội bộ không lan ra ngoài.",
  },
  story: {
    problem: "Plugin system cho tính năng 2 user; regex email copy 5 chỗ; chuỗi getter làm đổi Address vỡ 30 file.",
    idea: "Code đơn giản nhất đủ yêu cầu hiện tại, gom tri thức về một nơi, module chỉ biết hàng xóm trực tiếp.",
    tradeoff: "Các nguyên tắc kéo ngược nhau: DRY đẩy về trừu tượng, YAGNI kéo về cụ thể; LoD thêm method wrapper.",
  },
  diagrams: [
    {
      src: "content/svg/principles-other-law-of-demeter.svg",
      caption: "Law of Demeter: chuỗi getter buộc controller phụ thuộc cả Order, Customer, Address, còn `order.getShippingZip()` giữ thay đổi của Address trong Order; fluent builder không vi phạm.",
    },
  ],
  table: {
    head: ["Nguyên tắc", "Ý chính"],
    rows: [
      {
        cells: ["KISS (Keep It Simple, Stupid)", "Mục tiêu: thiết kế đơn giản."],
        why: "Ít trạng thái, ít đường đi thì dễ đọc, dễ debug. Các nguyên tắc khác là cách đạt tới đích này.",
      },
      {
        cells: ["YAGNI (You Aren't Gonna Need It)", "Hành động: cắt tính năng \"có thể sau này cần\"."],
        why: "Fowler dẫn nghiên cứu của Kohavi: chỉ khoảng ⅓ ý tưởng cải thiện được chỉ số nó nhắm tới (https://martinfowler.com/bliki/Yagni.html). YAGNI chỉ áp cho tính năng đoán trước, không áp cho refactor hay việc làm code dễ sửa.",
      },
      {
        cells: ["DRY (Don't Repeat Yourself)", "Logic lặp ở nhiều chỗ thì gom về một chỗ."],
        why: "Regex email nằm 5 chỗ thì sót một chỗ là xử lý không nhất quán.",
      },
      {
        cells: ["SoC (Separation of Concerns)", "Mỗi phần lo một việc, không biết nội bộ phần khác."],
        why: "UI không biết DB lưu thế nào, nên đổi MySQL sang DynamoDB không phải sửa UI.",
      },
      {
        cells: ["LoD (Law of Demeter)", "Tránh chuỗi gọi `order.getCustomer().getAddress().getZipCode()`."],
        why: "Chuỗi gọi lộ cấu trúc nội bộ: đổi `Address` thành `List<Address>` làm vỡ controller. Gọi `order.getShippingZip()` thì chỉ `Order` phải sửa.",
      },
    ],
  },
  points: [
    {
      t: "**LoD không cấm fluent chain** trả về cùng object, như `builder.setName(\"John\").build()`.",
      why: "Mỗi lời gọi trả về chính `builder`, nên caller vẫn chỉ nói chuyện với một object và không phụ thuộc cấu trúc bên trong của object khác.",
    },
    {
      t: "**DRY là trùng tri thức, không phải trùng chữ**; gộp mã chỉ giống bề ngoài thì hại.",
      why: "`validateUserAge()` và `validateProductStock()` trông giống nhưng đổi theo hai bộ quy tắc khác nhau. Gộp lại thì sửa bên này phải thêm cờ `if` cho bên kia.",
    },
  ],
  cards: [
    [
      "KISS và YAGNI khác nhau thế nào?",
      "KISS là mục tiêu (thiết kế đơn giản); YAGNI là hành động (không xây tính năng chưa cần).",
    ],
    [
      "Law of Demeter cấm gì? Ngoại lệ?",
      "Cấm chuỗi gọi xuyên nhiều object khác kiểu. Fluent builder trả về cùng object thì được.",
    ],
  ],
});
