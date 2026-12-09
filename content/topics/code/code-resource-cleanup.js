BK.topic({
  id: "code-resource-cleanup",
  track: "code",
  section: "code-clean",
  title: "Resource Cleanup: with, defer, RAII",
  goal: "Đóng file, connection, lock chắc chắn ở mọi nhánh bằng cơ chế sẵn của từng ngôn ngữ",
  needs: ["code-error-handling"],
  tldr: {
    t: "Gắn việc dọn **resource** vào **scope**: try-with-resources (Java), `with` (Python), `defer` (Go), `Drop` (Rust), `using` (C#). Dọn chạy ở mọi lối ra và **ngược thứ tự mở**. Không dựa vào finalizer hay GC.",
    why: "Resource là thứ phải trả lại sau khi dùng: file descriptor, connection, lock (https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html). GC chỉ thu bộ nhớ và không hứa lúc nào chạy; Python không đảm bảo gọi `__del__` khi interpreter thoát (https://docs.python.org/3/reference/datamodel.html). Năm cơ chế trên đều chạy dọn khi rời scope, kể cả khi exception bay qua.",
  },
  story: {
    problem: "Một nhánh `return` sớm quên `close()`, connection pool cạn dần cho tới khi service treo.",
    idea: "Khai báo dọn ngay cạnh lệnh mở, để ngôn ngữ tự gọi khi rời scope ở mọi nhánh.",
    tradeoff: "Phải hiểu riêng thứ tự dọn, lỗi lúc dọn và phạm vi scope của từng ngôn ngữ.",
  },
  diagrams: [
    {
      src: "content/svg/code-resource-cleanup-twr.svg",
      caption: "Try-with-resources mở conn rồi stmt, đóng ngược thứ tự khi thân khối ném lỗi, gắn lỗi của hai lần close vào lỗi chính làm suppressed, rồi mới chạy catch.",
      source: "https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html",
    },
  ],
  table: {
    head: ["Ngôn ngữ", "Cơ chế", "Dọn khi", "Lưu ý"],
    rows: [
      {
        cells: ["Java", "try-with-resources với `AutoCloseable`", "Rời khối `try`, trước `catch` và `finally`", "Gắn vào exception chính, đọc bằng `getSuppressed()`"],
        why: "`catch` hoặc `finally` chạy sau khi mọi resource đã đóng; nhiều resource đóng ngược thứ tự tạo (https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html). Có từ Java SE 7; `Closeable` kế thừa `AutoCloseable` nên mọi stream I/O dùng được.",
      },
      {
        cells: ["Python", "`with` gọi `__enter__` và `__exit__`", "Rời khối `with`, kể cả khi exception", "`__exit__` trả truthy thì nuốt exception"],
        why: "Nhiều context manager trong một `with` chạy như các `with` lồng nhau, nên thoát theo thứ tự ngược (https://docs.python.org/3/reference/compound_stmts.html#the-with-statement). Số resource chỉ biết lúc chạy thì dùng `ExitStack`; xem Context Managers & with.",
      },
      {
        cells: ["Go", "`defer f.Close()` ngay sau lệnh mở", "Hàm bao ngoài return hoặc panic", "Lỗi trả về của `Close` bị bỏ nếu không bắt"],
        why: "Lệnh defer chạy theo thứ tự LIFO khi hàm bao ngoài return, kể cả khi goroutine đang panic (https://go.dev/ref/spec#Defer_statements). Muốn giữ lỗi của `Close`, defer một closure gán vào named return value, vì defer đọc và ghi được giá trị đó.",
      },
      {
        cells: ["Rust", "RAII: trait `Drop` chạy khi value ra khỏi scope", "Value hết owner, không cần gọi", "`drop` không trả lỗi; cần lỗi thì gọi hàm đóng riêng"],
        why: "Biến bị drop ngược thứ tự tạo; ownership đảm bảo `drop` chỉ chạy một lần (https://doc.rust-lang.org/book/ch15-03-drop.html). Gọi `x.drop()` là lỗi E0040; muốn dọn sớm thì gọi `std::mem::drop(x)`. Chữ ký `fn drop(&mut self)` không có giá trị trả về nên không báo lỗi lên được.",
      },
      {
        cells: ["C#", "`using` với `IDisposable`, `await using` với `IAsyncDisposable`", "Rời khối, hoặc cuối scope với using declaration", "Compiler sinh `try/finally`, nên `Dispose` chạy cả khi `return` sớm"],
        why: "Exception trong khối cũng không bỏ qua được `Dispose` (https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/using). Nhiều biến trong một `using` dispose ngược thứ tự khai báo. Biến khai báo bằng `using` là readonly, không gán lại được.",
      },
    ],
  },
  sections: [
    {
      title: "Một khối try-with-resources chạy thế nào",
      intro: "Ví dụ Java mở connection rồi statement, thân khối ném exception, cả hai `close()` cũng ném.",
      flow: true,
      points: [
        {
          t: "**Mở theo thứ tự khai báo** — `conn` rồi `stmt`; mở hỏng ở đâu thì chỉ đóng các resource đã mở.",
          why: "JLS: resource khởi tạo từ trái sang phải; một initializer ném exception thì mọi resource đã khởi tạo trước đó được đóng (https://docs.oracle.com/javase/specs/jls/se21/html/jls-14.html#jls-14.20.3). Resource có giá trị `null` thì không gọi `close()`.",
        },
        {
          t: "**Chạy thân khối** — thoát bình thường, `return` hay exception đều đi tiếp sang bước đóng.",
          why: "Resource được đóng dù khối kết thúc bình thường hay đột ngột (https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html).",
        },
        {
          t: "**Đóng ngược thứ tự mở** — `stmt` trước, `conn` sau.",
          why: "Resource mở sau thường dựa vào resource mở trước: statement dùng connection, nên đóng connection trước thì statement phải đóng trên một connection đã chết.",
        },
        {
          t: "**Lỗi lúc đóng thành suppressed** — exception của thân khối được giữ làm lỗi chính.",
          why: "Lỗi từ `close()` được gắn vào exception của khối và đọc lại bằng `Throwable.getSuppressed` (https://docs.oracle.com/javase/tutorial/essential/exceptions/tryResourceClose.html). Với `try/finally` tự viết, exception trong `finally` thay mất lỗi gốc.",
        },
        {
          t: "**Chạy `catch` và `finally`** — lúc này mọi resource đã đóng xong.",
          why: "Vì vậy trong `catch` không còn dùng được resource của khối; cần log thông tin từ resource thì lấy ra trong thân khối.",
        },
      ],
    },
    {
      title: "Ví dụ Java: thứ tự đóng và suppressed",
      code: {
        lang: "java",
        lines: [
          "public class Cleanup {",
          ["    record Res(String name) implements AutoCloseable {", "Mọi `AutoCloseable` đều dùng được trong try-with-resources."],
          "        Res { System.out.println(\"mở \" + name); }",
          "        public void close() {",
          "            System.out.println(\"đóng \" + name);",
          ["            throw new IllegalStateException(\"close \" + name + \" lỗi\");", "Cố ý cho `close()` hỏng để thấy suppressed."],
          "        }",
          "    }",
          "",
          "    public static void main(String[] args) {",
          ["        try (Res conn = new Res(\"conn\"); Res stmt = new Res(\"stmt\")) {", "In: mở conn, mở stmt."],
          "            throw new RuntimeException(\"query lỗi\");",
          ["        } catch (RuntimeException e) {", "Tới đây đã in: đóng stmt, đóng conn."],
          ["            System.out.println(\"bắt: \" + e.getMessage());", "In: bắt: query lỗi. Lỗi chính không bị lỗi close đè."],
          "            for (Throwable s : e.getSuppressed()) {",
          ["                System.out.println(\"  suppressed: \" + s.getMessage());", "In: close stmt lỗi, rồi close conn lỗi."],
          "            }",
          "        }",
          "    }",
          "}",
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**`defer` trong vòng lặp Go** giữ mọi file mở tới khi cả hàm return, không phải cuối mỗi vòng.",
          why: "Defer chạy sau khi hàm bao ngoài return (https://go.dev/blog/defer-panic-and-recover). Vòng lặp mở 10.000 file sẽ giữ 10.000 file descriptor cùng lúc. Tách thân vòng thành hàm riêng để mỗi lần gọi tự đóng.",
        },
        {
          t: "**Finalizer không phải cơ chế dọn**: `finalize()` của Java đã deprecated for removal, `__del__` của Python không chắc được gọi.",
          why: "Javadoc của `Object.finalize` đánh dấu deprecated từ Java 9, thêm forRemoval theo JEP 421 ở Java 18 (https://openjdk.org/jeps/421). Javadoc khuyên dùng `close` cùng try-with-resources, hoặc `Cleaner` khi object không còn ai giữ (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/Object.html). Python khuyên luôn đóng file tường minh bằng `with` hoặc `try/finally` (https://docs.python.org/3/reference/datamodel.html).",
        },
        {
          t: "**Đối số của `defer` tính ngay lúc defer**, không phải lúc hàm return.",
          why: "`defer log(x)` ghi lại giá trị `x` tại dòng đó, vì đối số được tính khi lệnh defer chạy (https://go.dev/ref/spec#Defer_statements). Cần giá trị cuối cùng thì defer một closure đọc biến.",
        },
        {
          t: "**C# `using (reader)` với biến khai báo ngoài** để lại object đã dispose vẫn còn trong scope.",
          why: "Dùng tiếp biến đó có thể ném `ObjectDisposedException`; Microsoft khuyên khai báo biến ngay trong `using` hoặc dùng using declaration (https://learn.microsoft.com/en-us/dotnet/csharp/language-reference/statements/using).",
        },
        {
          t: "**Trả resource ra ngoài scope dọn** thì nó đã đóng khi caller dùng; trả dữ liệu đã đọc, hoặc để caller tự mở.",
          why: "Hàm `return` một stream mở trong `with` hay try-with-resources sẽ đưa ra stream đã đóng, vì bước dọn chạy trước khi hàm thật sự trả về. Khi cần chuyển quyền dọn cho caller, Python có `ExitStack.pop_all()` (https://docs.python.org/3/library/contextlib.html).",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn coding: mở file hay connection là viết luôn `with`, try-with-resources hoặc `defer` ngay dòng sau.",
    "Viết class giữ resource thì cài `AutoCloseable`, `IDisposable` hoặc context manager để caller dùng được cú pháp có sẵn.",
  ],
  cards: [
    ["Try-with-resources đóng resource trước hay sau `catch`?", "Trước. Mọi resource đóng ngược thứ tự tạo, rồi mới chạy `catch` và `finally`."],
    ["Thân khối và `close()` cùng ném exception thì caller nhận lỗi nào?", "Lỗi của thân khối; lỗi của `close()` nằm trong `getSuppressed()`."],
    ["Vì sao `defer f.Close()` trong vòng lặp Go có thể cạn file descriptor?", "Defer chỉ chạy khi cả hàm return, nên mọi file mở trong vòng lặp đều chờ tới lúc đó."],
  ],
});
