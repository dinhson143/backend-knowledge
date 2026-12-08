// Ví dụ code: một dòng chạy được, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
// Nhà của "late binding": bài này. py-pitfalls chỉ nhắc và link về đây.
BK.topic({
  id: "py-scope-closures",
  track: "py",
  section: "py-core",
  title: "Scope, Closures & Late Binding",
  goal: "Dự đoán một tên được tra ở scope nào, sửa `UnboundLocalError` và bẫy late binding",
  needs: ["py-object-model"],
  tldr: {
    t: "Python tra tên theo **LEGB**: Local, Enclosing, Global, Built-in. Gán ở đâu trong hàm thì tên là local cả hàm. **Closure** giữ biến, đọc giá trị lúc gọi: late binding.",
    why: "Gán tên ở bất kỳ đâu trong block làm tên thuộc block đó. Free variable được tra lúc chạy, không phải lúc compile (https://docs.python.org/3/reference/executionmodel.html).",
  },
  story: {
    problem: "Đăng ký `lambda: log(event)` trong vòng lặp, phát event nào cũng log tên event cuối.",
    idea: "Lambda đọc biến `event` lúc gọi; muốn chụp giá trị thì tạo binding mới mỗi vòng.",
    tradeoff: "Late binding làm closure hữu ích, nhưng mẹo `i=i` lộ một tham số caller có thể ghi đè.",
  },
  diagrams: [
    {
      src: "content/svg/py-scope-closures-legb.svg",
      caption: "`g()` trả `v, x, len`: v thấy ở hàm bao qua cell, x ở global của module, len ở built-in; bên phải ba lambda cùng đọc một cell `i` nên ra `[2, 2, 2]`, còn `i=i` chốt giá trị lúc tạo.",
      source: "https://docs.python.org/3/reference/executionmodel.html",
    },
  ],
  table: {
    head: ["Tình huống", "Ví dụ chạy được", "Kết quả"],
    rows: [
      {
        cells: ["Late binding trong vòng lặp", "`fs = [lambda: i for i in range(3)]; print([f() for f in fs])`", "`[2, 2, 2]`: cùng đọc một `i`"],
        why: "Biến \"is accessed when the lambda is called — not when it is defined\", hàm thường cũng vậy (https://docs.python.org/3/faq/programming.html).",
      },
      {
        cells: ["Sửa bằng tham số mặc định", "`fs = [lambda i=i: i for i in range(3)]; print([f() for f in fs])`", "`[0, 1, 2]`: default tính lúc tạo"],
        why: "\"Default values are calculated, once, when the function is defined\" (https://docs.python.org/3/reference/expressions.html). Cùng cơ chế gây bẫy mutable default.",
      },
      {
        cells: ["Sửa bằng `functools.partial`", "`fs = [partial(lambda x: x, i) for i in range(3)]; print([f() for f in fs])`", "`[0, 1, 2]`: `partial` lưu giá trị"],
        why: "`partial` chốt tham số lúc tạo, không lộ tham số mặc định (https://docs.python.org/3/library/functools.html).",
      },
      {
        cells: ["Gán làm tên thành local", "`x = 10`; `def foo(): print(x); x = 1`; `foo()`", "`UnboundLocalError: cannot access local variable 'x' where it is not associated with a value`"],
        why: "Có `x = 1` nên `x` là local cả hàm; `x += 1` cũng vậy (https://docs.python.org/3/faq/programming.html). `UnboundLocalError` là subclass của `NameError` (https://docs.python.org/3/reference/executionmodel.html).",
      },
      {
        cells: ["`nonlocal` cho closure có trạng thái", "`counter()`: `n = 0`, `def inc(): nonlocal n; n += 1; return n`, `return inc`", "1, 2, 3; `inc.__code__.co_freevars` → `('n',)`"],
        why: "Hàm bao không có binding thì `SyntaxError` ngay lúc compile (https://docs.python.org/3/reference/executionmodel.html). Thiếu `nonlocal` thì `n += 1` gây `UnboundLocalError`.",
      },
      {
        cells: ["Mutate thì không cần `nonlocal`", "`outer()`: `items = []`, `def add(x): items.append(x); return items`, `return add`", "`add(1); add(2)` → `[1, 2]`"],
        why: "`append` chỉ đọc tên rồi sửa object. `nonlocal`/`global` chỉ cần khi **gán lại** tên.",
      },
    ],
  },
  points: [
    {
      t: "**Closure giữ biến** — `make()` gán `v = 1`, định nghĩa `def g(): return v`, gán `v = 2` rồi `return g`: `make()()` → `2`.",
      why: "Biến nằm trong một **cell** chung (`g.__closure__[0].cell_contents`), hàm con đọc cell lúc chạy (https://docs.python.org/3/reference/executionmodel.html).",
    },
    {
      t: "**Scope theo vị trí trong code** — hàm luôn tra global của module nơi nó được **định nghĩa**, dù gọi từ module khác.",
      why: "\"scopes are determined textually\", còn tra tên diễn ra lúc chạy (https://docs.python.org/3/tutorial/classes.html).",
    },
    {
      t: "**Biến `for` còn sống sau vòng lặp**, biến comprehension thì không: `print(j)` → `2`, còn `print(i)` sau `[i for i in range(3)]` → `NameError`.",
      why: "Từ 3.12 CPython inline comprehension nhưng biến vẫn \"fully isolated\" (PEP 709 — https://peps.python.org/pep-0709/).",
    },
    {
      t: "**`except E as err` xoá `err`** khi ra khỏi khối: sau khối, `print(err)` → `NameError`. Cần giữ thì gán sang tên khác.",
      why: "Exception giữ traceback, traceback giữ frame chứa `err`: vòng tham chiếu. Xoá tên để cắt vòng (https://docs.python.org/3/reference/compound_stmts.html).",
    },
    {
      t: "**Scope class không bao method** và comprehension: thân class có `cv = 42` thì `list(cv + k for k in range(3))` → `NameError`.",
      why: "Tên trong class block không lan vào method, comprehension và generator expression (https://docs.python.org/3/reference/executionmodel.html). Trong method dùng `self.cv`.",
    },
    "**Che built-in** — `list = [1]` làm `list(...)` hỏng vì L đứng trước B; ở mức module thì mọi hàm bị ảnh hưởng (https://docs.python.org/3/tutorial/classes.html).",
  ],
  sections: [
    {
      title: "Tra một tên theo LEGB",
      intro: "Năm bước theo đúng số trong hình. `make()()` → `(2, 10, <built-in function len>)`.",
      flow: true,
      points: [
        {
          t: "**Compile chọn tên local** — tên được gán ở đâu trong hàm thì là local cả hàm.",
          why: "Gán ở bất kỳ đâu trong block làm tên thuộc block đó cho cả hàm, nên đọc trước dòng gán ném `UnboundLocalError` thay vì đọc global (https://docs.python.org/3/reference/executionmodel.html).",
        },
        {
          t: "**L: tìm trong local** của hàm đang chạy.",
          why: "`g()` không gán `v`, `x`, `len` nên cả ba không phải local và việc tra đi tiếp ra ngoài.",
        },
        {
          t: "**E: tìm trong hàm bao** qua cell, đọc giá trị lúc gọi.",
          why: "Biến dùng chung nằm trong cell `g.__closure__[0].cell_contents`; `make()` đổi `v` thành 2 trước khi trả `g`, nên `g` đọc ra 2 (https://docs.python.org/3/reference/executionmodel.html). Đây cũng là lý do lambda trong vòng lặp ra `[2, 2, 2]`.",
        },
        {
          t: "**G: tìm trong global** của module nơi hàm được định nghĩa.",
          why: "Scope xác định theo vị trí trong code, nên hàm import sang module khác vẫn đọc global của module gốc (https://docs.python.org/3/tutorial/classes.html).",
        },
        {
          t: "**B: tìm trong built-in**; không thấy thì `NameError`.",
          why: "Built-in đứng cuối nên gán `list = [1]` ở module che mất `list()` cho mọi hàm trong module đó (https://docs.python.org/3/tutorial/classes.html).",
        },
      ],
    },
  ],
  tips: [
    "Câu `[lambda: i for i in range(3)]`: nói `[2, 2, 2]`, giải thích cell và late binding, đưa hai cách sửa và nhược điểm lộ tham số của `i=i`.",
    "Hạn chế `global` trong backend: state module-level dùng chung giữa mọi request và thread; dùng tham số, object hoặc `contextvars`. Xem contextvars: ContextVar & Context.",
  ],
  cards: [
    ["`[lambda: i for i in range(3)]` gọi từng hàm ra gì?", "`[2, 2, 2]`, vì lambda đọc `i` lúc gọi. Sửa: `lambda i=i: i` hoặc `functools.partial`."],
    ["Khi nào cần `nonlocal`?", "Khi hàm con **gán lại** biến của hàm bao. Chỉ đọc hoặc mutate object thì không cần."],
    ["Vì sao gán biến trong hàm gây `UnboundLocalError` ở dòng phía trên?", "Phép gán ở bất kỳ đâu làm tên là local cả hàm; dòng trên đọc local chưa có giá trị."],
  ],
});
