// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); output dán vào chú thích dòng.
// Ranh giới: exception hay error value, wrap lỗi ở code-error-handling; parse ở biên thành kiểu có invariant ở
// code-defensive-validation. Topic này nói về "không có giá trị" trong type system.
BK.topic({
  id: "code-null-option-result",
  track: "code",
  section: "code-clean",
  title: "Null, Option & Result",
  goal: "Biểu diễn giá trị vắng và lỗi bằng kiểu để compiler bắt thiếu kiểm null",
  needs: ["code-error-handling"],
  tldr: {
    t: "Đưa \"có thể không có\" vào kiểu: `T?`, `T | None` hay `Option<T>` khác `T`, nên compiler bắt chỗ quên kiểm. `Result<T, E>` làm điều tương tự cho lỗi.",
    why: "Rust không có null; `Option<T>` và `T` là hai kiểu khác nhau nên không dùng nhầm được (https://doc.rust-lang.org/book/ch06-01-defining-an-enum.html). Người tạo ra null reference, Tony Hoare, gọi nó là \"billion-dollar mistake\" trong bài nói năm 2009.",
  },
  story: {
    problem: "Service Kotlin gọi thư viện Java trả `null`; giá trị đi qua platform type rồi nổ NPE ở tầng khác.",
    idea: "Khai rõ `String?` ngay ở chỗ nhận từ Java, để compiler bắt mọi chỗ dùng phải xử lý `null`.",
    tradeoff: "Phải kiểm hoặc unwrap ở mỗi chỗ dùng, và code cũ cần chú thích dần mới được kiểm.",
  },
  diagrams: [
    {
      src: "content/svg/code-null-option-result-absent-vs-error.svg",
      caption: "Trả `None` cho cả \"không tìm thấy\" lẫn \"DB timeout\" khiến caller trả 404 thay vì 503; tách `Option` cho vắng và `Result` cho hỏng thì phân biệt được cả ba kết quả.",
      source: "https://doc.rust-lang.org/book/ch09-02-recoverable-errors-with-result.html",
    },
  ],
  table: {
    head: ["Ngôn ngữ", "Cách biểu diễn", "Ép ở đâu", "Lối thoát nguy hiểm"],
    rows: [
      {
        cells: ["Rust", "`Option<T>`, `Result<T, E>`", "Compiler: không có null.", "`unwrap()`, `expect()` panic khi rỗng."],
        why: "`unwrap` gọi `panic!` khi gặp `Err`; `expect` giống vậy nhưng in thông điệp bạn truyền (https://doc.rust-lang.org/book/ch09-02-recoverable-errors-with-result.html).",
      },
      {
        cells: ["Kotlin", "`String?` khác `String`", "Compiler, trừ platform type từ Java.", "`!!` ném `NullPointerException`."],
        why: "Kotlin liệt kê nguồn NPE còn lại: `throw` tường minh, `!!`, khởi tạo dở, và interop Java qua platform type (https://kotlinlang.org/docs/null-safety.html).",
      },
      {
        cells: ["TypeScript", "`T | undefined`, `T | null`", "Compiler, chỉ khi bật `strictNullChecks`.", "Toán tử `!` sau biểu thức."],
        why: "Tắt `strictNullChecks` thì `null` và `undefined` bị bỏ qua; bật thì chúng có kiểu riêng. `strict` bật cờ này (https://www.typescriptlang.org/tsconfig/#strictNullChecks). `x!` bỏ `null` khỏi kiểu mà không kiểm và không đổi hành vi runtime (https://www.typescriptlang.org/docs/handbook/2/everyday-types.html).",
      },
      {
        cells: ["C#", "`string?` (nullable reference type)", "Chỉ cảnh báo lúc biên dịch.", "Toán tử `!` (null-forgiving)."],
        why: "Nullable reference type hoàn toàn ở compile time, hành vi runtime không đổi; `string` và `string?` đều là `System.String` (https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/null-safety/nullable-reference-types). Template .NET mới đặt sẵn `<Nullable>enable</Nullable>`.",
      },
      {
        cells: ["Java", "`Optional<T>` cho kiểu trả về", "Quy ước, compiler không kiểm.", "`orElseThrow()` ném `NoSuchElementException` khi rỗng."],
        why: "Javadoc: `Optional` chủ yếu dùng làm kiểu trả về khi cần biểu diễn \"không có kết quả\", và biến kiểu `Optional` không bao giờ được là `null` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/Optional.html).",
      },
      {
        cells: ["Python", "`T | None`", "Type checker như mypy, runtime không ép.", "Bỏ qua kiểm `is not None`."],
        why: "mypy chặn phần lớn thao tác trên giá trị optional chưa kiểm; `if x is not None`, `if x` đều được nhận là kiểm (https://mypy.readthedocs.io/en/stable/kinds_of_types.html). Xem Type Hints & mypy.",
      },
    ],
  },
  points: [
    {
      t: "**Nullable type** hay **wrapper** — `T?` là cùng kiểu kèm cờ có thể null; `Option<T>` là kiểu mới phải mở ra.",
      why: "Kotlin `String?`, TypeScript `string | null`, C# `string?` đánh dấu ngay trên kiểu; với C#, runtime vẫn là cùng `System.String`. Rust bắt đổi `Option<T>` sang `T` trước khi dùng phép toán của `T` (https://doc.rust-lang.org/book/ch06-01-defining-an-enum.html).",
    },
    {
      t: "**Kiểm một lần rồi thu hẹp** — sau `if x is not None`, type checker coi `x` là chắc chắn có giá trị.",
      why: "C# theo dõi null-state qua `if`, pattern và vòng lặp nhưng không đi vào thân hàm khác; cần attribute như `[NotNullWhen(true)]` để báo kết quả cho caller (https://learn.microsoft.com/en-us/dotnet/csharp/fundamentals/null-safety/nullable-reference-types).",
    },
    {
      t: "**Toán tử gộp cho default thật** — Kotlin `b?.length ?: 0`; không có default hợp lý thì báo lỗi.",
      why: "Vế phải của Elvis chỉ chạy khi vế trái là `null`, và có thể là `throw` hay `return` (https://kotlinlang.org/docs/null-safety.html). Default bịa ra như `0` cho số dư che lỗi thay vì báo nó.",
    },
    {
      t: "**Đếm lối thoát như nợ** — mỗi `!!`, `!`, `unwrap()` là chỗ compiler không bảo vệ nữa.",
      why: "Microsoft khuyên dùng `!` ít nhất có thể; ưu tiên thêm kiểm null hoặc chú thích API để compiler tự kết luận. Rust book ghi code production thường chọn `expect` kèm lý do lệnh luôn thành công, thay vì `unwrap`.",
    },
    {
      t: "**`Result` đẩy lỗi bằng `?`** — Rust `let f = File::open(p)?;` trả `Err` sớm cho caller và đổi kiểu lỗi qua `From`.",
      why: "`?` cũng dùng được cho `Option` trong hàm trả `Option`, nhưng không trộn hai loại; đổi bằng `ok()` hay `ok_or()` (https://doc.rust-lang.org/book/ch09-02-recoverable-errors-with-result.html). Exception hay error value: xem Error Handling.",
    },
    {
      t: "**Rỗng khác lỗi** — không tìm thấy dùng `Option`; tìm hỏng (timeout, dữ liệu sai) dùng `Result` hoặc exception.",
      why: "Suy luận thực hành: trả `None` cho cả hai trường hợp làm caller không phân biệt được \"user không tồn tại\" với \"DB sập\", nên dễ trả 404 cho lỗi 503.",
    },
    {
      t: "**Không bọc mọi thứ** — field, tham số và collection nên non-null; dùng list rỗng thay `Optional<List>`.",
      why: "Javadoc nhắm `Optional` vào kiểu trả về. Collection rỗng đã nói \"không có phần tử\" mà không thêm một tầng kiểm. Collection rỗng thay null là quy ước thực hành, không phải luật ngôn ngữ.",
    },
  ],
  sections: [
    {
      title: "Ví dụ Python: `T | None` và Result tự viết",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "",
          "USERS = {1: \"an\", 2: \"binh\"}",
          "",
          ["def find_user(uid: int) -> str | None:", "Chữ ký nói rõ có thể không có."],
          "    return USERS.get(uid)",
          "",
          "@dataclass(frozen=True)",
          "class Ok[T]:",
          "    value: T",
          "",
          "@dataclass(frozen=True)",
          "class Err[E]:",
          "    error: E",
          "",
          ["type Result[T, E] = Ok[T] | Err[E]", "Cú pháp `type` từ Python 3.12 (PEP 695)."],
          "",
          "def parse_age(raw: str) -> Result[int, str]:",
          "    if not raw.isdecimal():",
          "        return Err(f\"not a number: {raw!r}\")",
          "    age = int(raw)",
          "    return Ok(age) if age <= 150 else Err(f\"out of range: {age}\")",
          "",
          "name = find_user(3)",
          ["print(name.upper() if name is not None else \"guest\")", "In `guest`; bỏ kiểm `None` thì mypy báo lỗi ở `.upper()`, runtime nổ `AttributeError`."],
          "",
          "for raw in (\"42\", \"abc\", \"200\"):",
          ["    match parse_age(raw):", "Python không ép đủ nhánh; thiếu `case` thì im lặng. Xem Type Narrowing & Exhaustiveness."],
          "        case Ok(value=age):",
          "            print(\"ok\", age)",
          "        case Err(error=msg):",
          ["            print(\"err\", msg)", "In `ok 42`, `err not a number: 'abc'`, `err out of range: 200`."],
        ],
      },
    },
  ],
  tips: [
    "Vòng coding: nói rõ hàm trả gì khi không tìm thấy (null, rỗng hay lỗi) trước khi viết, rồi giữ nhất quán.",
    "Khi review, coi mỗi `!!`, `!`, `unwrap()` mới là câu hỏi: vì sao chắc chắn không null?",
  ],
  cards: [
    ["`Option<T>` an toàn hơn null ở đâu?", "`Option<T>` và `T` là hai kiểu khác nhau; compiler bắt mở ra trước khi dùng, nên không quên kiểm được."],
    ["Nullable reference type của C# có chặn null lúc chạy không?", "Không. Nó chỉ sinh cảnh báo lúc biên dịch; runtime không đổi, `string?` vẫn là `System.String`."],
    ["Khi nào trả `Option`, khi nào trả `Result`?", "`Option` khi vắng giá trị là bình thường (không tìm thấy). `Result` khi thao tác có thể hỏng và caller cần biết lý do."],
  ],
});
