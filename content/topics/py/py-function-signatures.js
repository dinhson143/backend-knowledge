// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6 (Windows); thông báo lỗi chép từ lần chạy đó.
// Mutable default chỉ nhắc một dòng: cơ chế và cách sửa nằm ở Python Gotchas.
BK.topic({
  id: "py-function-signatures",
  track: "py",
  section: "py-core",
  title: "Function Signature & Parameter Kinds",
  goal: "Thiết kế chữ ký hàm với `/`, `*`, `*args`, `**kwargs` để bên gọi khó gọi sai",
  needs: ["py-object-model"],
  tldr: {
    t: "Chữ ký hàm Python có năm loại tham số: positional-only (trước `/`), positional-or-keyword, `*args`, keyword-only (sau `*`), `**kwargs`. Loại quyết định bên gọi truyền theo vị trí hay theo tên.",
    why: "Thứ tự năm loại trong `def` cố định, giống thứ tự của `inspect.Parameter.kind` (https://docs.python.org/3/library/inspect.html). Positional-only có từ 3.8 theo PEP 570 (https://peps.python.org/pep-0570/).",
  },
  story: {
    problem: "Hàm `transfer(src, dst, amount, dry_run)` bị gọi `transfer(a, b, 100, True)`; đọc chỗ gọi không biết `True` nghĩa là gì.",
    idea: "Đặt `*` trước `dry_run` để buộc gọi `dry_run=True`, và `/` sau tham số mà tên không có nghĩa với bên gọi.",
    tradeoff: "Chữ ký chặt hơn thì gọi dài hơn, và nới lỏng sau dễ hơn siết lại vì siết làm vỡ chỗ gọi cũ.",
  },
  diagrams: [
    {
      src: "content/svg/py-function-signatures-binding.svg",
      caption: "Lời gọi `send(\"a@x\", \"hi\", to=\"cc\")` đi qua bốn bước gán: đối số vị trí lấp `to` và `body`, keyword `to` không vào được ô positional-only nên rơi vào `headers`, `retries` lấy default, rồi hàm chạy.",
      source: "https://docs.python.org/3/reference/expressions.html#calls",
    },
  ],
  table: {
    head: ["Loại", "Khai báo", "Bên gọi truyền", "`Parameter.kind`"],
    rows: [
      {
        cells: ["Positional-only", "`def f(a, /)`", "Chỉ theo vị trí: `f(1)`.", "`POSITIONAL_ONLY`"],
        why: "Gọi `f(a=1)` ném `TypeError: f() got some positional-only arguments passed as keyword arguments: 'a'`. Tên tham số không thuộc API nên đổi tên không làm vỡ bên gọi (https://peps.python.org/pep-0570/).",
      },
      ["Positional-or-keyword", "`def f(a)`", "Theo vị trí hoặc theo tên.", "`POSITIONAL_OR_KEYWORD`"],
      {
        cells: ["Var-positional", "`def f(*args)`", "Mọi đối số vị trí thừa, gom thành `tuple`.", "`VAR_POSITIONAL`"],
        why: "Không có `*args` thì đối số vị trí thừa ném `TypeError`; có thì nhận tuple, rỗng nếu không thừa (https://docs.python.org/3/reference/expressions.html#calls).",
      },
      {
        cells: ["Keyword-only", "`def f(*, a)` hoặc `def f(*args, a)`", "Chỉ theo tên: `f(a=1)`.", "`KEYWORD_ONLY`"],
        why: "Tham số đứng sau `*` hoặc `*args` là keyword-only (https://docs.python.org/3/library/inspect.html).",
      },
      {
        cells: ["Var-keyword", "`def f(**kwargs)`", "Mọi đối số tên thừa, gom thành `dict` mới.", "`VAR_KEYWORD`"],
        why: "Mỗi lần gọi nhận một dict mới, kể cả khi rỗng, nên sửa `kwargs` không rò sang lần gọi sau (https://docs.python.org/3/reference/compound_stmts.html#function-definitions).",
      },
    ],
  },
  sections: [
    {
      title: "Python gán đối số vào tham số",
      intro: "Interpreter điền đối số vào các ô tham số theo bốn bước; bước nào không khớp thì ném `TypeError`.",
      flow: true,
      points: [
        {
          t: "**Điền đối số vị trí** — N đối số vị trí lấp N ô đầu; thừa thì vào `*args`.",
          why: "Đối số từ `*iterable` cũng là đối số vị trí nên được điền trước mọi keyword. Vì vậy `f(a=1, *(2,))` lỗi: `2` đã lấp ô `a` (https://docs.python.org/3/reference/expressions.html#calls).",
        },
        {
          t: "**Điền đối số theo tên** — mỗi keyword lấp ô cùng tên; ô đã lấp thì ném `TypeError`.",
          why: "Đây là lỗi `got multiple values for argument`. Keyword không khớp tên nào thì vào tham số var-keyword (`**kwargs`); hàm không có tham số đó thì ném `TypeError`.",
        },
        {
          t: "**Lấp ô trống bằng default** — default được tính **một lần** lúc chạy `def`.",
          why: "Default mutable như `[]` vì vậy dùng chung giữa các lần gọi. Cơ chế và cách sửa bằng `None`: xem Python Gotchas.",
        },
        {
          t: "**Kiểm ô còn trống** — ô không có đối số và không có default thì ném `TypeError: missing ... argument`.",
          why: "Lỗi xảy ra lúc gọi, không phải lúc import, nên chữ ký sai chỉ lộ ở đường code chạy tới nó.",
        },
      ],
    },
    {
      title: "Unpacking khi gọi",
      table: {
        head: ["Cú pháp", "Làm gì", "Lưu ý"],
        rows: [
          ["`f(*xs)`", "Trải phần tử của iterable thành đối số vị trí.", "Iterable nào cũng được: list, tuple, generator."],
          {
            cells: ["`f(**opts)`", "Trải cặp key-value của mapping thành đối số theo tên.", "Key phải là `str`, nếu không ném `TypeError: keywords must be strings`."],
            why: "Mapping trải ra như keyword argument nên key phải là tên hợp lệ dạng chuỗi (https://docs.python.org/3/reference/expressions.html#calls).",
          },
          {
            cells: ["`f(*a, *b, **c)`", "Ghép nhiều lần unpacking trong một lời gọi.", "Có từ 3.5 theo PEP 448."],
            why: "Key trùng giữa hai mapping được trải ra, hoặc giữa mapping và keyword viết tay, ném `TypeError` lúc chạy, không phải lúc compile (https://peps.python.org/pep-0448/).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: năm loại tham số và lỗi khi gọi sai",
      code: {
        lang: "python",
        lines: [
          "import inspect",
          "",
          "def send(to, /, body, *, retries=3, **headers):",
          "    return to, body, retries, headers",
          "",
          ["print(send(\"a@x\", \"hi\", retries=1, trace=\"t1\"))", "→ `('a@x', 'hi', 1, {'trace': 't1'})`."],
          ["print(send(\"a@x\", \"hi\", to=\"cc\"))", "→ `('a@x', 'hi', 3, {'to': 'cc'})`: `to` positional-only nên tên `to` rơi vào `headers`."],
          "try:",
          "    send(\"a@x\", \"hi\", 5)",
          "except TypeError as e:",
          ["    print(e)", "→ `send() takes 2 positional arguments but 3 were given`: `retries` là keyword-only."],
          "",
          "for p in inspect.signature(send).parameters.values():",
          ["    print(p.name, p.kind.name)", "→ `to POSITIONAL_ONLY`, `body POSITIONAL_OR_KEYWORD`, `retries KEYWORD_ONLY`, `headers VAR_KEYWORD`."],
          "",
          "base = {\"retries\": 1}",
          ["print(send(\"a@x\", \"hi\", **base, **{\"lang\": \"vi\"}))", "→ `('a@x', 'hi', 1, {'lang': 'vi'})`."],
          "try:",
          "    send(\"a@x\", \"hi\", **base, retries=2)",
          "except TypeError as e:",
          ["    print(e)", "→ `__main__.send() got multiple values for keyword argument 'retries'`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Dùng `/` cho API công khai** khi tên tham số không mang nghĩa với bên gọi, như `len(obj)`.",
      why: "Tên positional-only không thuộc hợp đồng nên đổi tên không làm vỡ ai. Tên đó vẫn dùng được làm key trong `**kwargs`, nên `dict(self=1)` tạo được key `self` (https://peps.python.org/pep-0570/).",
    },
    {
      t: "**Dùng `*` cho cờ boolean và tham số tuỳ chọn** để chỗ gọi tự giải thích.",
      why: "Tutorial khuyên keyword-only khi tên có nghĩa hoặc muốn bên gọi không dựa vào vị trí (https://docs.python.org/3/tutorial/controlflow.html#special-parameters). Thêm tham số keyword-only mới không làm lệch vị trí; chèn tham số vị trí vào giữa thì đổi nghĩa lời gọi cũ mà không báo lỗi.",
    },
    {
      t: "**Var-keyword nuốt lỗi chính tả** — `retires=5` không báo lỗi mà nằm im trong `kwargs`.",
      why: "Mọi keyword không khớp tên đều vào `**kwargs`, nên tham số gõ sai không ném `TypeError` như hàm chữ ký đóng. Chỉ dùng nó khi thật sự chuyển tiếp, như decorator hay wrapper.",
    },
    {
      t: "**Gõ kiểu cho var-keyword** bằng `**kwargs: Unpack[Options]`, với `Options` là `TypedDict` (3.12).",
      why: "PEP 692 cho checker biết `kwargs` gồm đúng các key của `TypedDict`; annotation không có tác dụng lúc chạy (https://peps.python.org/pep-0692/). Giữ chữ ký khi bọc hàm bằng `ParamSpec`: xem Type Hints & mypy.",
    },
  ],
  tips: [
    "Thấy hàm có từ ba tham số trở lên, hỏi ngay: tham số nào nên buộc gọi theo tên bằng `*`?",
  ],
  cards: [
    ["`def f(a, /, b, *, c)`: lời gọi nào hợp lệ?", "`f(1, 2, c=3)` hoặc `f(1, b=2, c=3)`. `a` chỉ theo vị trí, `c` chỉ theo tên."],
    ["Vì sao thư viện dùng `/` cho tham số?", "Tên positional-only không thuộc API, nên đổi tên sau này không làm vỡ code bên gọi."],
    ["Trải hai dict có key trùng vào cùng một lời gọi thì sao?", "Ném `TypeError: got multiple values for keyword argument` lúc chạy."],
  ],
});
