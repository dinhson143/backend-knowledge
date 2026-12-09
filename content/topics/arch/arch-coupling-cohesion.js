BK.topic({
  id: "arch-coupling-cohesion",
  track: "arch",
  section: "arch-main",
  title: "Coupling, Cohesion & Connascence",
  goal: "Gọi tên loại coupling bằng connascence và giảm nó theo strength, locality, degree",
  needs: ["code-deep-modules", "principles-other"],
  tldr: {
    t: "**Coupling** (độ phụ thuộc giữa module) nên thấp, **cohesion** (độ liên quan bên trong module) nên cao. **Connascence** gọi tên từng loại coupling để biết loại nào đáng sửa trước.",
    why: "Larry Constantine phát triển hai khái niệm coupling và cohesion giữa thập niên 1960, công bố lần đầu năm 1968 (https://history.computer.org/pioneers/constantine.html). Meilir Page-Jones đưa thuật ngữ connascence vào ngành phần mềm năm 1992, trong một bài trên Communications of the ACM (https://connascence.io/pages/about.html). Connascence biến “coupling cao” thành câu cụ thể: hai chỗ phải đồng ý với nhau về điều gì.",
  },
  story: {
    problem: "Đổi thứ tự tham số một hàm làm hỏng mười chỗ gọi, nhưng review chỉ nói được “coupling hơi cao”.",
    idea: "Gọi tên thứ hai chỗ code phải đồng ý với nhau, rồi đổi sang dạng yếu hơn hoặc kéo chúng lại gần nhau.",
    tradeoff: "Không bỏ hết được coupling: mọi lời gọi đều phải đồng ý ít nhất về tên, nên mục tiêu là giảm, không xoá.",
  },
  diagrams: [
    {
      src: "content/svg/arch-coupling-cohesion-connascence-grid.svg",
      caption: "Lưới strength nhân locality của connascence: qua ranh giới module chỉ nên dính bằng name và type, còn dạng mạnh chỉ chấp nhận khi hai chỗ ở gần nhau.",
      source: "https://connascence.io/locality.html",
    },
  ],
  table: {
    head: ["Khái niệm", "Đo gì", "Muốn"],
    rows: [
      {
        cells: ["Coupling", "Một module phải biết bao nhiêu về module khác.", "Thấp giữa các module."],
        why: "Coupling cao làm một thay đổi lan sang nhiều module. Đây chính là change amplification. Xem Module sâu & độ phức tạp.",
      },
      {
        cells: ["Cohesion", "Các phần trong một module liên quan tới nhau tới đâu.", "Cao trong mỗi module."],
        why: "Module có cohesion thấp gom những thứ đổi vì lý do khác nhau, nên mỗi lần sửa phải đọc cả phần không liên quan. SRP là cùng ý ở mức class. Xem SOLID.",
      },
      {
        cells: ["Connascence", "Hai chỗ code phải cùng đổi để chương trình còn đúng.", "Dạng yếu, ở gần, ít chỗ dính."],
        why: "connascence.io định nghĩa nó là thước đo và hệ phân loại các kiểu coupling (https://connascence.io/). Mỗi dạng trả lời: hai chỗ phải đồng ý về tên, kiểu, thứ tự hay thời điểm.",
      },
    ],
  },
  sections: [
    {
      title: "Các dạng connascence",
      intro: "Năm dạng static thấy được khi đọc code; bốn dạng dynamic chỉ lộ ra lúc chạy. Static nhìn chung yếu hơn dynamic.",
      table: {
        head: ["Dạng", "Hai chỗ phải đồng ý về", "Ví dụ"],
        rows: [
          {
            cells: ["Name (static)", "Tên của một thứ.", "Gọi hàm `create_user` theo đúng tên."],
            why: "Đây là dạng yếu vì đổi tên trên cả codebase thường dễ (https://connascence.io/strength.html). Định nghĩa: https://connascence.io/name.html",
          },
          {
            cells: ["Type (static)", "Kiểu của một giá trị.", "Hàm nhận `Money`, chỗ gọi phải truyền `Money`."],
            why: "Type checker bắt được chỗ truyền sai kiểu trước khi chạy, nên đây là dạng static, yếu hơn mọi dạng dynamic. Định nghĩa: https://connascence.io/type.html",
          },
          {
            cells: ["Meaning (static)", "Nghĩa của một giá trị cụ thể.", "`role = 1` nghĩa là admin ở ba nơi."],
            why: "Thay magic value bằng hằng số có tên, hoặc bọc primitive thành kiểu riêng như `Cost` có kèm currency (https://connascence.io/meaning.html).",
          },
          {
            cells: ["Position (static)", "Thứ tự các giá trị.", "Tuple `(name, email, role)` đọc theo index."],
            why: "Trả dict hoặc class thay cho list theo index, truyền một object có field thay cho nhiều tham số theo vị trí. Cả hai đổi position thành name (https://connascence.io/position.html).",
          },
          {
            cells: ["Algorithm (static)", "Cùng một thuật toán.", "Client và server cùng tính checksum."],
            why: "Định nghĩa và ví dụ checksum ở https://connascence.io/algorithm.html. Hai bên cùng codebase thì gom về một hàm dùng chung, khi đó chỉ còn connascence of name.",
          },
          {
            cells: ["Execution (dynamic)", "Thứ tự gọi.", "Gọi `set_subject` sau `send` thì vô tác dụng."],
            why: "Object có state machine chỉ cho phép một số thao tác ở một số trạng thái. Các lời gọi nằm ở thread khác nhau thì càng khó thấy (https://connascence.io/execution.html).",
          },
          {
            cells: ["Timing (dynamic)", "Thời điểm chạy.", "Race condition, timeout hai bên phải khớp."],
            why: "Định nghĩa ở https://connascence.io/timing.html. Xem Race Condition.",
          },
          {
            cells: ["Value (dynamic)", "Nhiều giá trị phải đổi cùng nhau.", "Trạng thái khởi tạo `Draft` viết cứng trong class và test."],
            why: "Đổi trạng thái đầu là test hỏng dù test không định kiểm điều đó. Cách sửa của connascence.io: class và test cùng tham chiếu một nhãn (https://connascence.io/value.html).",
          },
          {
            cells: ["Identity (dynamic)", "Cùng tham chiếu một object.", "Hai component trong một process phải dùng chung đúng một object cache."],
            why: "Một bên lỡ tạo object mới thay vì dùng chung thì hai bên lệch nhau mà không có lỗi nào báo. Định nghĩa ở https://connascence.io/identity.html.",
          },
        ],
      },
    },
    {
      title: "Ba thuộc tính quyết định mức nguy hiểm",
      table: {
        head: ["Thuộc tính", "Nghĩa", "Quy tắc"],
        rows: [
          {
            cells: ["Strength", "Sửa dạng coupling đó khó tới đâu.", "Đổi dạng mạnh sang dạng yếu."],
            why: "Strength được định nghĩa bằng độ dễ refactor. Static yếu hơn dynamic; name yếu hơn meaning vì tìm nghĩa ngầm khó hơn tìm tên (https://connascence.io/strength.html).",
          },
          {
            cells: ["Locality", "Hai chỗ dính nhau ở gần hay xa.", "Dạng mạnh chỉ chấp nhận trong cùng hàm hoặc module."],
            why: "Code ở gần chịu được coupling mạnh mà ít hại; hai module hoặc hai codebase thì nên chỉ dính bằng dạng yếu (https://connascence.io/locality.html).",
          },
          {
            cells: ["Degree", "Bao nhiêu chỗ cùng dính.", "Hai chỗ thì tạm được, hai trăm chỗ thì sửa trước."],
            why: "Degree đo tầm ảnh hưởng: coupling chạm 2 hay 200 thực thể (https://connascence.io/degree.html).",
          },
        ],
      },
    },
    {
      title: "Đổi position và meaning thành name và type",
      intro: "Hàm cũ nhận ba tham số theo vị trí và `role` là số. Hàm mới bắt gọi bằng tên và dùng kiểu riêng cho role.",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "from enum import Enum",
          "",
          "",
          ["def create_user_v1(name, email, role):", "Position và meaning: chỗ gọi phải nhớ thứ tự, và nhớ `1` là admin."],
          "    return (name, email, role)",
          "",
          "",
          ["class Role(Enum):", "Meaning thành type: giá trị sai kiểu bị type checker bắt."],
          "    ADMIN = \"admin\"",
          "    MEMBER = \"member\"",
          "",
          "",
          "@dataclass(frozen=True)",
          "class User:",
          "    name: str",
          "    email: str",
          "    role: Role",
          "",
          "",
          ["def create_user(*, name: str, email: str, role: Role) -> User:", "Dấu `*` bắt mọi tham số sau nó truyền bằng tên, nên position thành name."],
          "    return User(name=name, email=email, role=role)",
          "",
          "",
          ["bug = create_user_v1(\"a@x.io\", \"An\", 1)", "Đảo tên và email vẫn chạy, không ai báo lỗi."],
          "assert bug[0] == \"a@x.io\"",
          "",
          "u = create_user(email=\"a@x.io\", name=\"An\", role=Role.ADMIN)",
          "assert u.name == \"An\" and u.role is Role.ADMIN",
          "print(\"ok\")",
        ],
      },
    },
    {
      title: "Dùng thế nào khi thiết kế và review",
      points: [
        {
          t: "**Coupling qua ranh giới module** chỉ nên là name và type: gọi API công khai, nhận DTO có kiểu.",
          why: "Ranh giới module có locality xa nhất trong codebase. Join bảng của module khác hay dùng chung entity ORM là coupling mạnh vượt ranh giới. Xem Modular monolith: giữ ranh giới module.",
        },
        {
          t: "**Coupling mạnh trong một hàm là bình thường**, không cần tách cho bằng được.",
          why: "Biến cục bộ dùng theo thứ tự là connascence of execution, nhưng nằm trong vài dòng nên đọc là thấy. Tách ra nhiều module nông chỉ đẩy coupling ra xa hơn.",
        },
        {
          t: "**Gom thứ đổi cùng nhau** vào một module: cohesion tăng thì coupling giảm.",
          why: "Hai module phải đổi cùng lúc ở mỗi tính năng là dấu hiệu ranh giới sai: thứ lẽ ra ở chung đang nằm hai nơi. Ở mức service, đây là design-time coupling. Xem Service Decomposition.",
        },
        {
          t: "**DRY thật là gom connascence of algorithm**, không phải gom mọi đoạn code trông giống nhau.",
          why: "Hai đoạn giống nhau nhưng đổi vì lý do khác nhau thì không dính connascence; gộp lại tạo coupling mới. Xem KISS, DRY, YAGNI.",
        },
      ],
    },
  ],
  tips: [
    "Review: nói cụ thể “đây là connascence of position, 12 chỗ gọi” thay vì “coupling cao”.",
    {
      t: "Phỏng vấn: coupling không xoá được, chỉ chọn dạng yếu hơn và giữ dạng mạnh ở gần nhau.",
      why: "Mọi lời gọi hàm đều cần ít nhất connascence of name, nên “zero coupling” là câu trả lời sai.",
    },
  ],
  cards: [
    [
      "Connascence of meaning là gì, sửa thế nào?",
      "Nhiều chỗ phải hiểu chung nghĩa của một giá trị như `role = 1`. Đổi thành hằng số có tên hoặc kiểu riêng (enum, value object).",
    ],
    [
      "Strength, locality, degree nói gì?",
      "Strength: dạng đó khó sửa tới đâu. Locality: hai chỗ ở gần hay xa. Degree: bao nhiêu chỗ cùng dính.",
    ],
    [
      "Vì sao coupling mạnh trong một hàm thì chấp nhận được?",
      "Locality gần: mọi chỗ dính nằm trong vài dòng, đọc một lần là thấy hết, không lan sang module khác.",
    ],
  ],
});
