BK.topic({
  id: "pl-type-systems",
  track: "cs",
  section: "cs-lang",
  title: "Type System",
  goal: "Phân loại ngôn ngữ theo lúc kiểm kiểu, chuyển kiểu ngầm và cách so hai kiểu",
  needs: ["pl-compile-vs-interpret"],
  tldr: {
    t: "Type system khác nhau trên ba trục: kiểm kiểu **lúc compile** hay lúc chạy; có tự **đổi kiểu ngầm** không; hai kiểu tương thích theo tên hay theo **cấu trúc**.",
    why: "Java tự nhận là statically typed và strongly typed: kiểu giới hạn giá trị và phép toán (https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html). Strong hay weak là cách nói tương đối, nên hỏi câu kiểm được: phép toán sai kiểu bị từ chối hay bị đổi kiểu ngầm.",
  },
  story: {
    problem: "Hàm Python có hint `int` vẫn nhận hai chuỗi và trả `\"59\"`; không có lỗi nào cho tới khi dữ liệu sai lan ra.",
    idea: "Biết ngôn ngữ kiểm kiểu ở đâu (compiler, type checker hay runtime) để đặt lớp chặn đúng chỗ.",
    tradeoff: "Kiểm tĩnh bắt lỗi trước khi chạy nhưng phải khai báo kiểu; kiểm động linh hoạt nhưng lỗi lộ muộn.",
  },
  diagrams: [
    {
      src: "content/svg/pl-type-systems-where-checked.svg",
      caption: "Cùng một lỗi kiểu bị Java chặn lúc compile, bị mypy báo trước khi chạy, bị Python bắt khi dòng đó chạy, hoặc thành kết quả sai lặng lẽ.",
      source: "https://peps.python.org/pep-0484/",
    },
  ],
  table: {
    head: ["Trục", "Câu hỏi", "Ví dụ"],
    rows: [
      {
        cells: ["Static hay dynamic", "Kiểu được kiểm trước khi chạy hay khi dòng code chạy?", "Java kiểm lúc compile; Python kiểm lúc chạy."],
        why: "JLS định nghĩa statically typed là mọi biến và biểu thức có kiểu biết lúc compile (https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html). PEP 484 ghi Python sẽ vẫn là ngôn ngữ dynamically typed (https://peps.python.org/pep-0484/).",
      },
      {
        cells: ["Strong hay weak", "Phép toán sai kiểu bị từ chối hay bị đổi kiểu ngầm?", "JavaScript `\"5\" + 9` ra `\"59\"`; Python ném `TypeError`."],
        why: "Type coercion là chuyển kiểu tự động hoặc ngầm; JavaScript đổi `9` thành chuỗi rồi nối (https://developer.mozilla.org/en-US/docs/Glossary/Type_coercion). Python từ chối nối `str` với `int`, như khối code bên dưới chạy thử.",
      },
      {
        cells: ["Nominal hay structural", "Hai kiểu tương thích vì khai báo tên hay vì có cùng thành phần?", "Java nominal; TypeScript structural; Go implement interface ngầm."],
        why: "TypeScript so kiểu bằng structural subtyping, khác nominal typing của C# và Java (https://www.typescriptlang.org/docs/handbook/type-compatibility.html). Go: mọi kiểu thuộc type set của một interface đều implement interface đó, không cần khai báo (https://go.dev/ref/spec#Interface_types).",
      },
    ],
  },
  points: [
    {
      t: "**Static typing**: mọi biến và biểu thức có kiểu biết lúc compile; sai kiểu thì không build được.",
      why: "Strong static typing giúp phát hiện lỗi lúc compile (https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html). Cái giá là phải khai báo hoặc để compiler suy ra kiểu ở mọi chỗ.",
    },
    {
      t: "**Dynamic typing**: kiểu được kiểm khi chạy; lỗi kiểu chỉ lộ khi đúng dòng đó chạy.",
      why: "Nhánh code chưa chạy thì lỗi kiểu trong nó chưa lộ: `report(False)` ở khối code bên dưới trả `ok` dù nhánh kia chắc chắn lỗi. Vì vậy test phải chạy qua nhánh đó mới bắt được.",
    },
    {
      t: "**Type hint và TypeScript** thêm kiểm tĩnh lên ngôn ngữ động; kiểu bị bỏ đi và không đổi hành vi lúc chạy.",
      why: "Type hint là tuỳ chọn, Python không ép, chỉ static type checker dùng (https://docs.python.org/3/glossary.html). TypeScript xoá annotation khi compile; `tsc` vẫn xuất JavaScript dù báo lỗi, trừ khi bật `noEmitOnError` (https://www.typescriptlang.org/docs/handbook/2/basic-types.html). Xem Type Hints & mypy.",
    },
    {
      t: "**Coercion** là chuyển kiểu ngầm; ngay Python cũng nới `int` thành `float` trong `1 + 2.5`.",
      why: "Python hỗ trợ mixed arithmetic: hai toán hạng khác kiểu số thì kiểu hẹp hơn được nới thành kiểu kia (https://docs.python.org/3/library/stdtypes.html#numeric-types-int-float-complex). Strong hay weak vì vậy là mức độ, không phải có hay không.",
    },
    {
      t: "**Structural typing**: TypeScript cho gán class `Dog` vào interface `Pet` khi có đủ field, không cần `implements`.",
      why: "Với cùng đoạn code, C# và Java báo lỗi vì `Dog` không khai báo là implement `Pet` (https://www.typescriptlang.org/docs/handbook/type-compatibility.html). Lợi: ghép thư viện không cần sửa khai báo; hại: hai kiểu trùng field tình cờ cũng gán được cho nhau.",
    },
    {
      t: "**Go không đổi số ngầm**: `int32` và `int` là hai kiểu khác nhau; trộn trong biểu thức phải ép tường minh.",
      why: "Spec ghi mọi kiểu số là kiểu riêng để tránh lỗi khi chuyển nền tảng, trừ `byte` là alias của `uint8` và `rune` là alias của `int32` (https://go.dev/ref/spec#Numeric_types). Hằng không kiểu như `1` gán được cho `int32` nếu biểu diễn được (https://go.dev/ref/spec#Assignability).",
    },
    {
      t: "**Sound**: qua được kiểm kiểu thì không gặp lỗi kiểu lúc chạy; TypeScript chủ ý không sound ở vài chỗ.",
      why: "TypeScript cho phép một số thao tác mà lúc compile không biết chắc là an toàn, ví dụ tham số hàm được so theo cả hai chiều (bivariance) nếu không bật `strictFunctionTypes` (https://www.typescriptlang.org/docs/handbook/type-compatibility.html). Dữ liệu từ ngoài như JSON vẫn cần kiểm lúc chạy dù code đã qua `tsc`.",
    },
  ],
  sections: [
    {
      title: "Ví dụ: hint không ép, Python từ chối đổi kiểu ngầm (Python 3.14)",
      code: {
        lang: "python",
        lines: [
          "def add(a: int, b: int) -> int:",
          "    return a + b",
          "",
          ["print(add(\"5\", \"9\"))", "59: hint không được kiểm lúc chạy."],
          ["print(1 + 2.5)", "3.5: int được nới thành float."],
          "",
          "try:",
          "    \"5\" + 9",
          "except TypeError as e:",
          ["    print(\"TypeError:\", e)", "can only concatenate str (not \"int\") to str"],
          "",
          "def report(flag):",
          "    if flag:",
          ["        return \"tổng: \" + 9", "Lỗi kiểu nằm sẵn ở đây."],
          "    return \"ok\"",
          "",
          ["print(report(False))", "ok: nhánh lỗi chưa chạy nên chưa lộ."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"Python strong hay weak\": trả lời dynamic và khá strong, rồi dẫn `\"5\" + 9` ném `TypeError`.",
    "Dữ liệu vào từ mạng luôn kiểm lúc chạy bằng schema, dù ngôn ngữ kiểm kiểu tĩnh.",
  ],
  cards: [
    ["Vì sao code Python có lỗi kiểu vẫn chạy qua được test?", "Python kiểm kiểu khi dòng code chạy; nhánh test chưa đi qua giấu lỗi, và hint không được ép lúc chạy."],
    ["Vì sao code đã qua `tsc` vẫn phải kiểm JSON lúc chạy?", "Kiểu bị xoá khi compile và TypeScript không sound; dữ liệu từ ngoài không đi qua kiểm tĩnh."],
    ["Vì sao TypeScript cho gán `Dog` vào `Pet` mà Java báo lỗi?", "TypeScript so kiểu theo cấu trúc (structural); Java là nominal, cần `Dog` khai báo `implements Pet`."],
  ],
});
