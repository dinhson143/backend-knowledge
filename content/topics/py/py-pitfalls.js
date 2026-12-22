// Ví dụ code: một dòng chạy được, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
// Bài này là danh mục bẫy: cơ chế chi tiết nằm ở bài gốc (aliasing: py-object-model, late binding: py-scope-closures).
BK.topic({
  id: "py-pitfalls",
  track: "py",
  section: "py-core",
  title: "Python Gotchas",
  goal: "Nhận ra và sửa các bẫy Python hay bị hỏi: mutable default, sửa list khi duyệt, `is` với số",
  needs: ["py-scope-closures"],
  tldr: {
    t: "Hầu hết bẫy Python quy về hai cơ chế: **tên trỏ tới object, không copy** (aliasing) và **giá trị được tính lúc nào** (default lúc `def`, closure lúc gọi).",
    why: "Programming FAQ giải thích từng bẫy dưới đây bằng hai cơ chế này (https://docs.python.org/3/faq/programming.html).",
  },
  story: {
    problem: "`def add_tag(tag, tags=[])` qua hết test, lên server mỗi request nhận thêm tag của request trước.",
    idea: "Default tạo một lần khi `def` chạy và dùng chung; từ đó suy ra luôn bẫy `ts=time.time()`.",
    tradeoff: "Bẫy là hệ quả của thiết kế không copy ngầm; linter bắt được nhiều, nhưng phỏng vấn phải tự giải thích.",
  },
  diagrams: [
    {
      src: "content/svg/py-pitfalls-aliasing.svg",
      caption: "`[[0] * 3] * 3` và `def f(x=[])` đều để nhiều tên trỏ chung một list, còn comprehension và `x=None` tạo object mới mỗi lần.",
      source: "https://docs.python.org/3/faq/programming.html",
    },
  ],
  table: {
    head: ["Bẫy", "Ví dụ chạy được", "Sửa"],
    rows: [
      {
        cells: ["**Mutable default argument**", "`def f(x=[]): x.append(1); return x` rồi `f(); print(f())` → `[1, 1]`; `f.__defaults__` → `([1, 1],)`", "`def f(x=None): x = [] if x is None else x; ...`"],
        why: "\"The default value is evaluated only once\" (https://docs.python.org/3/tutorial/controlflow.html). List nằm trong `__defaults__` nên sống suốt đời hàm. Khi `None` cũng là giá trị hợp lệ, dùng một sentinel riêng; từ 3.15 có built-in `sentinel(\"MISSING\")` cho việc này (https://docs.python.org/3/library/functions.html). Thứ tự gán đối số vào tham số: xem Function Signature & Parameter Kinds.",
      },
      {
        cells: ["**Sửa list khi đang duyệt**", "`L = [1, 2, 2, 3]`, `for x in L:` gặp `2` thì `L.remove(x)` → `[1, 2, 3]`", "`L = [x for x in L if x != 2]` hoặc duyệt `L[:]`"],
        why: "Iterator đi theo index; xoá làm phần tử sau dịch lên và bị nhảy qua (https://docs.python.org/3/tutorial/controlflow.html). Với dict thì ném `RuntimeError`.",
      },
      {
        cells: ["**`[[0] * 3] * 3`**", "`g = [[0] * 3] * 3; g[0][0] = 1; print(g)` → `[[1, 0, 0], [1, 0, 0], [1, 0, 0]]`", "`[[0] * 3 for _ in range(3)]`"],
        why: "\"Replicating a list with `*` doesn't create copies\": ba hàng là một list (https://docs.python.org/3/faq/programming.html).",
      },
      {
        cells: ["**Late binding trong vòng lặp**", "`fs = [lambda: n for n in [1, 2, 3]]; print([f() for f in fs])` → `[3, 3, 3]`", "`lambda n=n: n` hoặc `functools.partial`"],
        why: "Closure đọc biến lúc gọi; chi tiết ở bài Scope, Closures & Late Binding (https://docs.python.org/3/faq/programming.html).",
      },
      {
        cells: ["**`is` để so số, chuỗi**", "`a = 10_000_000; c = 5_000_000 + int(\"5000000\"); print(a == c, a is c)` → `True False`", "Dùng `==`; `is` chỉ cho `None`, bool, sentinel"],
        why: "`int` và `str` \"aren't guaranteed to be singletons\" (https://docs.python.org/3/faq/programming.html). Xem Names, Objects & Mutability.",
      },
      {
        cells: ["**`+=` trên phần tử tuple**", "`t = ([1],); t[0] += [2]` → `TypeError: 'tuple' object does not support item assignment`, nhưng `t` thành `([1, 2],)`", "`t[0].extend([2])`"],
        why: "`__iadd__` sửa list thành công, rồi bước gán `t[0] = result` mới lỗi (https://docs.python.org/3/faq/programming.html).",
      },
      {
        cells: ["**Class attribute mutable dùng chung**", "`A.items = []`, `add` gọi `self.items.append(x)`: `a1.add(1)` thì `a2.items` → `[1]`", "`self.items = []` trong `__init__`"],
        why: "Instance không có `items` nên tra lên class, mọi instance dùng chung một list (https://docs.python.org/3/tutorial/classes.html).",
      },
      {
        cells: ["**`dict.fromkeys(keys, [])`**", "`d = dict.fromkeys([\"a\", \"b\"], []); d[\"a\"].append(1); print(d)` → `{'a': [1], 'b': [1]}`", "`{k: [] for k in keys}` hoặc `defaultdict(list)`"],
        why: "Một `[]` gán cho mọi key: aliasing như `[[0] * 3] * 3`.",
      },
    ],
  },
  points: [
    {
      t: "**Chia nguyên số âm** — `-7 // 2, -7 % 2, int(-7 / 2)` → `-4 1 -3`. `//` làm tròn xuống, không về 0 như C/Java.",
      why: "`%` cùng dấu số chia, và `x == (x//y)*y + (x%y)` (https://docs.python.org/3/reference/expressions.html). Cắt về 0 dùng `math.trunc`.",
    },
    {
      t: "**`round()` làm tròn về số chẵn** — `round(2.5), round(3.5), round(0.5)` → `2 4 0`; `round(2.675, 2)` → `2.67`.",
      why: "\"rounding is done toward the even choice\", và 2.675 không biểu diễn chính xác bằng float (https://docs.python.org/3/library/functions.html). Tiền tệ dùng `decimal.Decimal`.",
    },
    "**So sánh float** — `0.1 + 0.2 == 0.3` → `False`; dùng `math.isclose`. Đây là IEEE 754, không riêng Python (https://docs.python.org/3/tutorial/floatingpoint.html).",
    "**Chained comparison** — `1 < 2 == 2` → `True` vì nghĩa là `1 < 2 and 2 == 2`; `(1 < 2) == 2` → `False` (https://docs.python.org/3/reference/expressions.html).",
    {
      t: "**Method sửa tại chỗ trả `None`** — `[3, 1].sort()` → `None`, `sorted([3, 1])` → `[1, 3]`. `lst = lst.sort()` làm mất list.",
      why: "Method sửa tại chỗ \"never return the collection instance itself but `None`\" (https://docs.python.org/3/library/stdtypes.html). Method của `str` trả chuỗi mới.",
    },
    "**Dấu phẩy tạo tuple** — `type((1,))` → `tuple`, `type((1))` → `int`. Quên phẩy thì chuỗi bị nối: `[\"a\" \"b\", \"c\"]` → `['ab', 'c']`.",
    {
      t: "**Truthiness và `bool`** — `bool(\"False\")` → `True`; `True + True` → `2`, vì `bool` là subclass của `int`.",
      why: "Chuỗi chỉ falsy khi rỗng; `isinstance(True, int)` → `True` (https://docs.python.org/3/library/stdtypes.html). Kiểm `None` bằng `is None`, loại bool bằng `type(x) is int`.",
    },
  ],
  tips: [
    "Câu \"đoạn này in gì\": hỏi to \"có bao nhiêu object?\" và \"giá trị tính lúc nào?\" trước khi trả lời.",
    "Hỏi cách phòng tránh thì nói linter trong CI (luật mutable default, loop closure của ruff/flake8-bugbear).",
  ],
  cards: [
    ["`def f(x=[])` gọi hai lần ra gì, sửa thế nào?", "`[1, 1]`: default tạo một lần lúc `def`. Sửa: `x=None`, trong hàm `if x is None: x = []`."],
    ["`t = ([1],); t[0] += [2]` kết quả?", "Ném `TypeError` nhưng list vẫn thành `[1, 2]`: `__iadd__` chạy xong, bước gán vào tuple mới lỗi."],
    ["`a is b` với hai số bằng nhau có luôn `True`?", "Không. Chỉ số trong dải cache của CPython trùng object; so số và chuỗi bằng `==`."],
  ],
});
