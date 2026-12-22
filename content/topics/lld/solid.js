BK.topic({
  id: "solid",
  track: "lld",
  section: "lld-principles",
  title: "SOLID",
  goal: "Nhận ra class vi phạm SOLID và sửa cho dễ mở rộng",
  needs: ["oop-pillars"],
  tldr: {
    t: "5 nguyên tắc khoanh vùng thay đổi để yêu cầu mới chạm ít code cũ. **SRP** là nền.",
    why: "Thiếu ranh giới thì một thay đổi lan qua nhiều class đã test. Mỗi class một lý do để đổi thì OCP, ISP, DIP mới có ranh giới rõ.",
  },
  story: {
    problem: "`OrderService` vừa tính giá, ghi MySQL, gửi email: đổi template email phải deploy lại cả logic tính tiền.",
    idea: "Chia class theo lý do thay đổi, nối qua abstraction: yêu cầu mới là thêm code, không sửa code cũ.",
    tradeoff: "Nhiều class nhỏ hơn, phải nhảy nhiều file; áp máy móc cho code nhỏ thành over-engineering.",
  },
  diagrams: [
    {
      src: "content/svg/solid-before-after.svg",
      caption: "Trước và sau khi áp SRP, DIP, OCP: `OrderService` ôm ba việc được tách thành ba class nhận qua constructor, còn chuỗi `if type` thành interface `FeeStrategy`.",
      source: "https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html",
    },
  ],
  table: {
    head: ["Nguyên tắc", "Một câu", "Dấu hiệu vi phạm"],
    rows: [
      {
        cells: [
          "SRP: Single Responsibility",
          "Một class, một nhóm người yêu cầu đổi",
          "Vừa tính tiền, gửi email, ghi DB",
        ],
        why: "Lý do đổi là con người: kế toán đổi cách tính tiền, vận hành đổi SMTP sang SES (https://blog.cleancoder.com/uncle-bob/2014/05/08/SingleReponsibilityPrinciple.html). Tách `InvoiceCalculator`, `EmailSender`, `InvoiceRepository` thì mỗi thay đổi chạm một class.",
      },
      {
        cells: ["OCP: Open/Closed", "Mở để mở rộng, đóng để sửa", "Thêm loại mới phải sửa `if/else`"],
        why: "Thêm `TRUCK` vào chuỗi `if type == CAR` là sửa hàm đã test. Dùng interface `FeeStrategy` thì chỉ thêm class `TruckFee`. Ở mức kiến trúc, OCP là plugin: plugin phụ thuộc vào hệ thống, hệ thống không biết plugin (https://blog.cleancoder.com/uncle-bob/2014/05/12/TheOpenClosedPrinciple.html).",
      },
      {
        cells: [
          "LSP: Liskov Substitution",
          "Con thay được cha ở mọi chỗ",
          "Square.setWidth() đổi height, hoặc throw `NotSupported`",
        ],
        why: "Con phải giữ hợp đồng của cha, không chỉ khớp chữ ký. `resize(Rectangle r)` nhận `Square` thì diện tích sai hoặc caller crash.",
      },
      {
        cells: [
          "ISP: Interface Segregation",
          "Tách interface theo nhu cầu client",
          "Implement method rỗng chỉ vì bắt buộc",
        ],
        why: "`Worker` có `work()` và `eat()` buộc `RobotWorker` viết `eat()` rỗng. Tách `Workable` và `Eatable` thì mỗi class chỉ implement thứ nó làm.",
      },
      {
        cells: [
          "DIP: Dependency Inversion",
          "Phụ thuộc abstraction, không phụ thuộc implementation",
          "`new MySQLRepository()` ngay trong service",
        ],
        why: "Gọi `new` bên trong thì không thay được bằng Postgres hay mock. Nhận `Repository` qua constructor thì đổi DB chỉ đổi chỗ wiring.",
      },
    ],
  },
  cards: [
    [
      "OCP thường hiện thực bằng pattern nào?",
      "Strategy hoặc polymorphism: thêm class implement interface thay vì sửa if/else cũ.",
    ],
    [
      "Ví dụ vi phạm LSP?",
      "Square kế thừa Rectangle: set width đổi luôn height, code dùng Rectangle tính sai.",
    ],
    [
      "DIP khác Dependency Injection?",
      "DIP là nguyên tắc (phụ thuộc abstraction). DI là kỹ thuật truyền dependency từ ngoài vào để hiện thực DIP.",
    ],
  ],
});
