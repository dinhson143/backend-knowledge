// Khối code (D13) đã chạy bằng `java Main.java` trên OpenJDK 25 (Windows); output dán vào chú thích dòng.
// Ranh giới: bảng variance và list/Sequence của Python ở py-typing-generics; topic này so cách các ngôn ngữ cài generic.
BK.topic({
  id: "code-generics-types",
  track: "code",
  section: "code-clean",
  title: "Generics & Type System",
  goal: "Giải thích variance, type erasure và khi nào cần generic",
  needs: ["oop-pillars"],
  tldr: {
    t: "Generic cho một hàm hoặc class dùng cho nhiều kiểu mà compiler vẫn kiểm. Ngôn ngữ khác nhau ở hai chỗ: **variance** khai ở đâu, và runtime còn biết `T` không (**erasure**, monomorphization hay reified).",
    why: "Java xoá type parameter khi biên dịch (https://docs.oracle.com/javase/tutorial/java/generics/erasure.html). Rust sinh code riêng cho từng kiểu cụ thể (https://doc.rust-lang.org/book/ch10-01-syntax.html). .NET giữ type argument ở runtime, reflection đọc được (https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/generics-in-the-run-time).",
  },
  story: {
    problem: "Repository trả `List` thô, mỗi caller tự cast; một chỗ cast sai nổ `ClassCastException` ở production.",
    idea: "Khai `Repository<T>` để compiler kiểm kiểu ở mọi caller, không cần cast tay.",
    tradeoff: "Chữ ký dài và khó đọc hơn; mỗi ngôn ngữ còn có giới hạn riêng do cách cài generic.",
  },
  diagrams: [
    {
      src: "content/svg/code-generics-types-implementations.svg",
      caption: "Java xoá `T` nên `List<String>` và `List<Integer>` chạy cùng một class, Rust sinh một bản code cho mỗi kiểu, còn .NET giữ type argument và chỉ sinh bản riêng cho value type.",
      source: "https://doc.rust-lang.org/book/ch10-01-syntax.html",
    },
  ],
  table: {
    head: ["Cách cài", "Ngôn ngữ", "Runtime biết `T`?", "Đánh đổi"],
    rows: [
      {
        cells: ["Type erasure", "Java, Kotlin (JVM), TypeScript", "Không, `List<String>` và `List<Integer>` cùng class.", "Một bản code; không `new T()`, không `instanceof List<String>`."],
        why: "javac thay type parameter bằng bound hoặc `Object`, chèn cast và sinh bridge method; không tạo class mới cho từng kiểu (https://docs.oracle.com/javase/tutorial/java/generics/erasure.html). Hệ quả: không tạo được `T`, không `instanceof` với kiểu có tham số, không overload hai hàm cùng erasure (https://docs.oracle.com/javase/tutorial/java/generics/restrictions.html). Kotlin xoá type argument trừ `reified` trong hàm `inline` (https://kotlinlang.org/docs/generics.html); TypeScript cũng xoá kiểu khi biên dịch: xem Type System.",
      },
      {
        cells: ["Monomorphization", "Rust", "Kiểu được điền lúc biên dịch, mỗi kiểu một bản code.", "Không tốn chi phí lúc chạy; binary có một bản cho mỗi kiểu."],
        why: "Compiler tìm mọi chỗ gọi code generic và sinh code cho từng kiểu cụ thể, nên chạy như viết tay từng bản (https://doc.rust-lang.org/book/ch10-01-syntax.html). Code sinh ra là static dispatch, compiler biết hàm nào được gọi lúc biên dịch.",
      },
      {
        cells: ["Reified", ".NET (C#)", "Có, reflection đọc được type argument.", "Value type có code riêng; reference type dùng chung một bản."],
        why: "Runtime tạo bản chuyên biệt một lần cho mỗi value type; mọi reference type dùng chung một bản vì reference cùng kích thước (https://learn.microsoft.com/en-us/dotnet/csharp/programming-guide/generics/generics-in-the-run-time).",
      },
    ],
  },
  points: [
    {
      t: "**Variance quyết định thay thế** — `Box<Cat>` có dùng được ở chỗ cần `Box<Animal>` không. Mặc định là invariant.",
      why: "Covariant nhận kiểu con, contravariant nhận kiểu cha; type parameter không khai variance thì hai kiểu dựng ra không liên quan (https://learn.microsoft.com/en-us/dotnet/standard/generics/covariance-and-contravariance). Bảng ba loại variance kèm ví dụ: xem Generics: Variance, Bound & Constraint.",
    },
    {
      t: "**Declaration-site variance** — khai một lần ở định nghĩa: C# `IEnumerable<out T>`, Kotlin `interface Source<out T>`.",
      why: "Kotlin: tham số `out` chỉ được xuất hiện ở vị trí trả ra, đổi lại `C<Base>` là supertype của `C<Derived>` (https://kotlinlang.org/docs/generics.html). C# chỉ cho interface và delegate khai variance, và variance chỉ áp cho reference type.",
    },
    {
      t: "**Use-site variance** — người gọi tự khai: Java `List<? extends Number>` để đọc, `List<? super Integer>` để ghi.",
      why: "Oracle: biến \"in\" dùng `extends`, biến \"out\" dùng `super`, vừa đọc vừa ghi thì không dùng wildcard, và tránh wildcard ở kiểu trả về (https://docs.oracle.com/javase/tutorial/java/generics/wildcardGuidelines.html). Kotlin gọi là type projection: `Array<out T>` tương ứng `? extends T`.",
    },
    {
      t: "**Mảng covariant không an toàn** — Java cho gán `String[]` vào `Object[]`, rồi ghi sai kiểu thì nổ `ArrayStoreException` lúc chạy.",
      why: "JVM kiểm mỗi lần ghi vào mảng kiểu tham chiếu theo kiểu thật của mảng (https://docs.oracle.com/javase/specs/jls/se21/html/jls-10.html#jls-10.5). Generic invariant chuyển lỗi này về lúc biên dịch, nên Java cấm tạo mảng kiểu có tham số như `new List<Integer>[2]`.",
    },
    {
      t: "**Kiểu tham số hàm là contravariant** — hàm nhận `string | number` thay được hàm nhận `string`, không ngược lại.",
      why: "TypeScript chỉ kiểm đúng chiều này khi bật `strictFunctionTypes` (bật theo `strict`), và chỉ với cú pháp function; method vẫn bivariant (https://www.typescriptlang.org/tsconfig/#strictFunctionTypes). Vì sao bivariance làm TypeScript không sound: xem Type System.",
    },
    {
      t: "**Generic hay interface** — code giống hệt nhau cho mọi kiểu thì dùng type parameter; chỉ gọi method thì dùng interface.",
      why: "Go khuyên: chỉ gọi method trên giá trị thì dùng interface; mỗi kiểu cài khác nhau thì cũng dùng interface. Type parameter thường không nhanh hơn interface (https://go.dev/blog/when-generics).",
    },
    {
      t: "**Generic hay dynamic dispatch** — Rust generic là static dispatch; `dyn Trait` tra bảng lúc chạy nhưng chứa được nhiều kiểu.",
      why: "Trait object tốn một lần tra cứu lúc chạy và chặn inline; đổi lại một collection chứa được các kiểu cụ thể khác nhau. Collection đồng nhất thì generic tốt hơn (https://doc.rust-lang.org/book/ch18-02-trait-objects.html).",
    },
  ],
  sections: [
    {
      title: "Ví dụ Java: erasure, wildcard, mảng covariant",
      code: {
        lang: "java",
        lines: [
          "import java.util.ArrayList;",
          "import java.util.List;",
          "",
          "public class Main {",
          ["    static double sum(List<? extends Number> xs) {", "Chỉ đọc: nhận `List<Integer>` lẫn `List<Double>`."],
          "        double s = 0;",
          "        for (Number n : xs) s += n.doubleValue();",
          "        return s;",
          "    }",
          "",
          ["    static void fill(List<? super Integer> out) {", "Chỉ ghi: nhận `List<Integer>`, `List<Number>`, `List<Object>`."],
          "        out.add(1);",
          "        out.add(2);",
          "    }",
          "",
          "    public static void main(String[] args) {",
          "        List<String> names = new ArrayList<>();",
          "        List<Integer> ids = new ArrayList<>();",
          ["        System.out.println(names.getClass() == ids.getClass());", "In `true`: sau erasure cả hai là `ArrayList`."],
          "",
          "        List<Number> nums = new ArrayList<>();",
          "        fill(nums);",
          ["        System.out.println(sum(List.of(1, 2)) + \" \" + sum(List.of(1.5, 2.5)) + \" \" + nums);", "In `3.0 4.0 [1, 2]`."],
          "",
          ["        Object[] arr = new String[1];", "Compiler cho qua vì mảng Java covariant."],
          "        try {",
          "            arr[0] = 42;",
          "        } catch (ArrayStoreException e) {",
          ["            System.out.println(e);", "In `java.lang.ArrayStoreException: java.lang.Integer`."],
          "        }",
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Hỏi vì sao Java không `new T()` được: trả lời bằng type erasure, rồi nêu cách vòng là truyền `Class<T>` hoặc factory.",
    "Nhớ PECS: Producer `extends`, Consumer `super`; Kotlin nói ngắn hơn là `out` để đọc, `in` để ghi.",
  ],
  cards: [
    ["Type erasure khác monomorphization thế nào?", "Erasure giữ một bản code, runtime không biết `T`. Monomorphization sinh một bản code cho mỗi kiểu, nên không tốn chi phí lúc chạy."],
    ["Declaration-site khác use-site variance thế nào?", "Declaration-site khai `out`/`in` một lần ở định nghĩa. Use-site để người gọi khai wildcard như `? extends T` ở từng chỗ dùng."],
    ["C# đọc được `T` lúc chạy, Java thì không. Vì sao?", ".NET giữ type argument trong runtime nên reflection đọc được. Java xoá `T` khi biên dịch, chỉ còn bound hoặc `Object`."],
  ],
});
