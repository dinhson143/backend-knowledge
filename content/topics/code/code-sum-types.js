// Khối code (D13) đã chạy bằng `java Payments.java` trên OpenJDK 25.0.3 (Windows); output và lỗi javac dán vào chú thích dòng.
// Ranh giới: giá trị vắng và Result ở code-null-option-result; parse ở biên thành kiểu có invariant ở code-defensive-validation;
// `assert_never` của Python ở py-type-narrowing; bảng chuyển trạng thái ở ood-state-machine. Topic này nói về mô hình dữ liệu bằng sum type.
BK.topic({
  id: "code-sum-types",
  track: "code",
  section: "code-clean",
  title: "Sum Type & trạng thái không hợp lệ",
  goal: "Mô hình hoá trạng thái bằng sum type để compiler chặn tổ hợp sai và nhánh quên xử lý",
  needs: ["code-null-option-result", "code-defensive-validation"],
  tldr: {
    t: "**Sum type** (kiểu tổng): giá trị là đúng một trong vài biến thể (variant), mỗi biến thể mang dữ liệu riêng. Tổ hợp sai không tạo được; **exhaustiveness check** báo `switch` thiếu nhánh lúc compile.",
    why: "Rust gọi là `enum` có dữ liệu, TypeScript là discriminated union, Java và Kotlin là sealed hierarchy. Rust book: `match` phải phủ mọi khả năng, thiếu nhánh thì lỗi E0004 (https://doc.rust-lang.org/book/ch06-02-match.html).",
  },
  story: {
    problem: "Class `Payment` có `status` cùng vài field nullable; bản ghi `CAPTURED` mà `authId` null vẫn lưu được.",
    idea: "Mỗi trạng thái là một biến thể chỉ mang field của nó, nên `Captured` không tạo được khi thiếu `authId`.",
    tradeoff: "Thêm nhiều kiểu nhỏ, phải map khi lưu DB hay JSON, và thêm biến thể làm vỡ mọi `switch` cũ.",
  },
  diagrams: [
    {
      src: "content/svg/code-sum-types-payment.svg",
      caption: "Class `Payment` có `status` cùng ba field nullable cho 32 tổ hợp, gồm cả `CAPTURED` thiếu `authId`; sealed interface với bốn record chỉ cho mỗi biến thể mang field của nó và `capture` chỉ nhận `Authorized`.",
      source: "https://docs.oracle.com/en/java/javase/21/language/pattern-matching-switch.html",
    },
  ],
  table: {
    head: ["Ngôn ngữ", "Khai báo", "Kiểm đủ nhánh", "Lưu ý"],
    rows: [
      {
        cells: ["Rust", "`enum` mà mỗi variant mang dữ liệu riêng.", "`match` thiếu nhánh là lỗi compile.", "Nhánh `_` bắt mọi giá trị còn lại."],
        why: "Lỗi in ra là `error[E0004]: non-exhaustive patterns: None not covered`. `_` khớp mọi giá trị mà không gán biến, và phải đứng cuối vì các nhánh xét theo thứ tự (https://doc.rust-lang.org/book/ch06-02-match.html).",
      },
      {
        cells: ["TypeScript", "Union các type có chung một trường literal như `kind`.", "Gán vào biến `never` ở `default`.", "Trường chung phải có kiểu literal như `\"circle\"`."],
        why: "Trường chung đó gọi là discriminant; kiểm `kind === \"circle\"` thu hẹp về `Circle`. Thêm `Triangle` mà quên nhánh thì báo \"Type 'Triangle' is not assignable to type 'never'\" (https://www.typescriptlang.org/docs/handbook/2/narrowing.html).",
      },
      {
        cells: ["Java", "`sealed interface` liệt kê `permits`, biến thể là `record`.", "`switch` pattern trên sealed type, không cần `default`.", "Sealed từ Java 17, pattern `switch` từ Java 21."],
        why: "Lớp con trực tiếp phải là `final`, `sealed` hoặc `non-sealed` (https://docs.oracle.com/en/java/javase/17/language/sealed-classes-and-interfaces.html). Mốc phát hành theo trang thay đổi ngôn ngữ (https://docs.oracle.com/en/java/javase/21/language/java-language-changes-release.html).",
      },
      {
        cells: ["Kotlin", "`sealed class` hoặc `sealed interface`.", "`when` dạng biểu thức phủ hết thì không cần `else`.", "Lớp con trực tiếp phải cùng package."],
        why: "Không lớp con nào xuất hiện ngoài module và package khai báo sealed class; compile xong module thì không thêm implementation mới được (https://kotlinlang.org/docs/sealed-classes.html).",
      },
      {
        cells: ["Go", "Interface cộng type switch.", "Compiler không kiểm đủ nhánh.", "Go cố ý không có variant type."],
        why: "Go FAQ: variant type chồng lấn khó hiểu với interface, và interface cộng type switch đã giải được phần lớn nhu cầu (https://go.dev/doc/faq#variant_types).",
      },
      ["Python", "Union của các `dataclass`.", "Chỉ type checker kiểm, qua `assert_never`.", "Runtime không ép. Xem Type Narrowing & Exhaustiveness."],
    ],
  },
  points: [
    {
      t: "**Product type và sum type** — record là \"có A và B\"; sum type là \"A hoặc B\", mỗi lúc đúng một biến thể.",
      why: "Tên gọi đến từ cách đếm giá trị: record hai field bool có 2 × 2 = 4 giá trị, union của hai kiểu có tổng số giá trị của hai kiểu. Hầu hết model cần cả hai: biến thể của sum type thường là record.",
    },
    {
      t: "**Make illegal states unrepresentable** — thiết kế kiểu sao cho trạng thái sai không viết ra được.",
      why: "Yaron Minsky nêu nguyên tắc này năm 2011 với ví dụ trạng thái kết nối. Ông thay record có `state` cùng nhiều field optional bằng variant, mỗi trạng thái mang đúng dữ liệu của nó (https://blog.janestreet.com/effective-ml-revisited/).",
    },
    {
      t: "**Đếm tổ hợp của cờ** — ba field bool cho 8 tổ hợp; nghiệp vụ có 4 trạng thái thì 4 tổ hợp thừa là bug tiềm ẩn.",
      why: "Suy luận từ phép đếm: mỗi bool nhân đôi số tổ hợp, mỗi field nullable thêm một nhánh \"có hay không\". Code phải nhớ kiểm tổ hợp sai ở mọi chỗ ghi, còn sum type để compiler chặn.",
    },
    {
      t: "**Tránh `default` bắt tất cả** — catch-all nuốt luôn biến thể thêm sau, compiler im lặng.",
      why: "Kiểm đủ nhánh chỉ có ích khi không có nhánh bắt tất cả. TypeScript dùng `const x: never = shape` ở `default` để vừa có nhánh cuối vừa giữ lỗi compile khi thiếu biến thể.",
    },
    {
      t: "**Chuyển trạng thái bằng chữ ký** — `capture(Authorized a)` chỉ nhận biến thể đúng, nên không capture được đơn `Pending`.",
      why: "Bảng chuyển `(state, event) → state` kiểm lúc chạy; chữ ký nhận đúng biến thể kiểm lúc compile cho các chuyển cố định. Xem State machine trong LLD.",
    },
    {
      t: "**Biên JSON cần trường phân biệt** — lưu hay gửi sum type thì thêm trường như `\"type\": \"captured\"` rồi parse ở biên.",
      why: "JSON không có khái niệm biến thể, nên bên đọc phải biết dựng biến thể nào từ một trường chung, giống discriminant của TypeScript. Parse ở biên rồi lõi chỉ nhận kiểu đã đúng. Xem Validate ở biên & invariant.",
    },
    {
      t: "**Thêm biến thể là breaking change** — mọi `switch` đủ nhánh ở caller phải sửa và compile lại.",
      why: "Java ném `MatchException` khi `switch` đã compile lúc hierarchy còn đủ, rồi hierarchy thêm lớp con và chỉ nó được compile lại (https://docs.oracle.com/en/java/javase/21/language/pattern-matching-switch.html). Với API thư viện công khai, cân nhắc trước khi để sealed type lộ ra.",
    },
  ],
  sections: [
    {
      title: "Ví dụ Java: thanh toán bằng sealed interface",
      code: {
        lang: "java",
        lines: [
          "public class Payments {",
          ["    sealed interface Payment permits Pending, Authorized, Captured, Failed {}", "Chỉ bốn biến thể này được implement `Payment`."],
          "    record Pending() implements Payment {}",
          "    record Authorized(String authId) implements Payment {}",
          ["    record Captured(String authId, long amountCents) implements Payment {}", "Không có `Captured` nào thiếu `authId`."],
          "    record Failed(String reason) implements Payment {}",
          "",
          "    static String describe(Payment p) {",
          ["        return switch (p) {", "Không có `default`: thiếu một `case` thì javac báo lỗi."],
          "            case Pending() -> \"pending\";",
          "            case Authorized(var id) -> \"authorized \" + id;",
          "            case Captured(var id, var cents) -> \"captured \" + id + \" \" + cents;",
          ["            case Failed(var reason) -> \"failed: \" + reason;", "Xoá dòng này: `error: the switch expression does not cover all possible input values`."],
          "        };",
          "    }",
          "",
          ["    static Captured capture(Authorized a, long cents) {", "Chữ ký chặn capture một đơn chưa authorize."],
          "        return new Captured(a.authId(), cents);",
          "    }",
          "",
          "    public static void main(String[] args) {",
          "        var auth = new Authorized(\"au_1\");",
          "        Payment[] all = { new Pending(), auth, capture(auth, 4200), new Failed(\"card_declined\") };",
          ["        for (Payment p : all) System.out.println(describe(p));", "In `pending`, `authorized au_1`, `captured au_1 4200`, `failed: card_declined`."],
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Vòng LLD có trạng thái đơn hàng hay thanh toán: hỏi mỗi trạng thái cần dữ liệu gì, rồi vẽ thành từng biến thể.",
    "Khi review, coi mỗi cặp \"`status` cộng field nullable chỉ dùng ở vài trạng thái\" là ứng viên đổi sang sum type.",
  ],
  cards: [
    ["Sum type khác record ở đâu?", "Record có tất cả field cùng lúc (A và B). Sum type là đúng một trong vài biến thể (A hoặc B), mỗi biến thể có field riêng."],
    ["Vì sao nên bỏ nhánh `default` khi switch trên sealed type?", "Không có catch-all thì thêm biến thể mới làm `switch` cũ lỗi compile, nên không chỗ nào bị quên xử lý."],
    ["Go không có sum type thì làm gì thay?", "Dùng interface cộng type switch; compiler không kiểm đủ nhánh, nên để `default` báo lỗi rõ và viết test cho từng biến thể."],
  ],
});
