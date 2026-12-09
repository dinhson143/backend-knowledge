// Ví dụ code: một dòng chạy được, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
BK.topic({
  id: "py-data-model",
  track: "py",
  section: "py-core",
  title: "Data Model & Dunder Methods",
  goal: "Viết class hỗ trợ `len()`, `for`, `==`, `+` và dùng được làm key dict bằng dunder method",
  needs: ["py-object-model"],
  tldr: {
    t: "**Dunder method** cho class chạy với cú pháp có sẵn: `len(x)` gọi `__len__`, `==` gọi `__eq__`, `for` gọi `__iter__`. Interpreter tra chúng **trên type**, không trên instance.",
    why: "Nhờ giao thức chung, `sorted`, `sum`, `in` chạy với class của bạn mà không cần kế thừa (https://docs.python.org/3/reference/datamodel.html).",
  },
  story: {
    problem: "Thêm `__eq__` cho `UserId`, từ đó `{UserId(1): ...}` ném `TypeError: unhashable type`.",
    idea: "Viết `__eq__` thì phải viết `__hash__`: Python tự đặt `__hash__ = None` khi chỉ ghi đè `__eq__`.",
    tradeoff: "Ghi đè toán tử quá tay làm code khó đọc; class chứa dữ liệu thì dùng `dataclass`.",
  },
  diagrams: [
    {
      src: "content/svg/py-data-model-dispatch.svg",
      caption: "`2 + V(1)` đi qua bốn bước: tra `int.__add__` trên type, nhận `NotImplemented`, thử `V.__radd__` của vế phải, cả hai thất bại thì `TypeError`; bên phải là thứ tự `in` rơi từ `__contains__` xuống `__iter__` rồi `__getitem__`.",
      source: "https://docs.python.org/3/reference/datamodel.html",
    },
  ],
  table: {
    head: ["Cú pháp / hàm", "Dunder method", "Ghi chú"],
    rows: [
      {
        cells: ["`repr(x)`, hiện trong REPL, trong list", "`__repr__`", "Cho developer, giống `Money(5)`"],
        why: "`__repr__` nên \"look like a valid Python expression\" tạo lại object (https://docs.python.org/3/reference/datamodel.html). Log và debugger dùng nó.",
      },
      {
        cells: ["`str(x)`, `print(x)`", "`__str__`", "Cho người dùng; thiếu thì dùng `__repr__`"],
        why: "`print(str(m), repr(m), [m])` → `5 VND Money(5) [Money(5)]`: list in phần tử bằng `repr`. `f\"{x}\"` gọi `__format__`, bản mặc định của `object` trả `str(x)` (https://docs.python.org/3/reference/datamodel.html).",
      },
      {
        cells: ["`==`, `!=`, `<`, `<=`…", "`__eq__`, `__ne__`, `__lt__`, `__le__`…", "Trả `NotImplemented` khi không so được"],
        why: "`__ne__` đảo `__eq__`, nhưng chỉ có `__lt__` thì `a <= b` ném `TypeError`. `functools.total_ordering` sinh các phép còn lại (https://docs.python.org/3/library/functools.html).",
      },
      {
        cells: ["`hash(x)`, làm key dict, phần tử set", "`__hash__`", "Bằng nhau **phải** cùng hash"],
        why: "Ghi đè `__eq__` mà thiếu `__hash__` thì \"implicitly set to None\" (https://docs.python.org/3/reference/datamodel.html). Tính hash từ tuple các field so sánh.",
      },
      {
        cells: ["`len(x)`, `bool(x)`", "`__len__`, `__bool__`", "Thiếu `__bool__` thì dùng `__len__() != 0`"],
        why: "Không có cả hai thì luôn `True` (https://docs.python.org/3/reference/datamodel.html). Vì vậy `if items:` là cách kiểm list rỗng chuẩn.",
      },
      {
        cells: ["`x[i]`, `x[a:b]`, `for`, `in`", "`__getitem__` (+ `__len__`), `__iter__`, `__contains__`", "Chỉ `__getitem__` đã duyệt và `in` được"],
        why: "Thiếu `__contains__` thì `in` duyệt qua `__iter__` rồi `__getitem__` (https://docs.python.org/3/reference/datamodel.html). `Deck` chỉ có `__len__`, `__getitem__` vẫn chạy `list(d)`, `\"K\" in d`, `random.choice(d)`.",
      },
      {
        cells: ["`x + y`, `y + x`", "`__add__`, `__radd__`", "Vế trái `NotImplemented` thì thử `__radd__`"],
        why: "`V(1) + 2` và `2 + V(1)` đều → `V(3)` (https://docs.python.org/3/reference/datamodel.html). Trả `NotImplemented`, đừng `raise`, để Python thử phía bên kia.",
      },
      {
        cells: ["`x += y`", "`__iadd__`", "Thiếu thì dùng `__add__` rồi gán lại"],
        why: "Augmented assignment \"falls back to the normal methods\" (https://docs.python.org/3/reference/datamodel.html). Vì vậy `+=` trên list và tuple khác nhau.",
      },
      ["`x(...)`", "`__call__`", "Instance gọi như hàm: `Cl()(3)` → `6`"],
      ["`with x:`", "`__enter__`, `__exit__`", "Xem bài Context Managers & with"],
      ["`iter(x)`, `next(it)`", "`__iter__`, `__next__`", "Xem bài Iterators & Generators"],
    ],
  },
  points: [
    {
      t: "**Ghi đè `__eq__` làm mất hash** — `P.__hash__` → `None`, `{P(1)}` → `TypeError`. Sửa: `def __hash__(self): return hash(self.x)`, `x` không đổi sau khi tạo.",
      why: "Giữ hash theo identity thì hai object bằng nhau có hash khác nhau (https://docs.python.org/3/reference/datamodel.html). Object mutable có `__eq__` thì không nên hashable.",
    },
    "**Không định nghĩa `__eq__`** — `Q(1) == Q(1)` → `False`, `len({Q(1), Q(1)})` → `2`, vì `__eq__` mặc định so `is` (https://docs.python.org/3/reference/datamodel.html).",
    {
      t: "**Dunder phải nằm trên type** — gán `__len__` lên instance thì `len()` vẫn ném `TypeError`.",
      why: "Interpreter tra special method trên type của object, bỏ qua `__dict__` của instance. Ví dụ `i = I(); i.__len__ = lambda: 5; len(i)` → `TypeError: object of type 'I' has no len()`; gọi ngầm chỉ chắc chạy khi định nghĩa trên type (https://docs.python.org/3/reference/datamodel.html).",
    },
    "**`__len__` phải trả int không âm** — trong CPython không vượt `sys.maxsize`, nếu không `len()` ném `OverflowError` (https://docs.python.org/3/reference/datamodel.html).",
    {
      t: "**Dunder `None` tắt giao thức** — `__iter__ = None` làm class không duyệt được.",
      why: "Python coi `None` là lời tuyên bố class không hỗ trợ giao thức đó, nên không rơi về `__getitem__` dù class có nó (https://docs.python.org/3/reference/datamodel.html).",
    },
  ],
  sections: [
    {
      title: "Python chạy `2 + V(1)` thế nào",
      intro: "Bốn bước theo đúng số trong hình; `V` định nghĩa `__add__` và `__radd__` nhận `int`.",
      flow: true,
      points: [
        {
          t: "**Tra `__add__` trên type vế trái** — ở đây là `int.__add__(2, V(1))`.",
          why: "Interpreter tra special method trên type, bỏ qua `__dict__` của instance, nên gán dunder lên instance không có tác dụng (https://docs.python.org/3/reference/datamodel.html).",
        },
        {
          t: "**Vế trái trả `NotImplemented`** vì `int` không biết cộng `V`.",
          why: "`NotImplemented` là tín hiệu \"thử phía kia\"; nếu method `raise` thay vì trả nó thì Python dừng luôn và không bao giờ tới `__radd__` (https://docs.python.org/3/reference/datamodel.html).",
        },
        {
          t: "**Thử `__radd__` trên type vế phải** — Python gọi `V.__radd__(V(1), 2)` và nhận `V(3)`.",
          why: "Nhờ bước này `2 + V(1)` chạy được mà không phải sửa `int`. Thiếu `__radd__` thì chỉ `V(1) + 2` chạy, còn `2 + V(1)` ném lỗi (https://docs.python.org/3/reference/datamodel.html).",
        },
        {
          t: "**Cả hai trả `NotImplemented`** thì Python ném `TypeError`.",
          why: "Đây là lỗi người dùng thấy khi hai kiểu không cộng được với nhau; method chỉ cần trả `NotImplemented`, Python tự dựng lỗi.",
        },
      ],
    },
  ],
  tips: [
    "Được yêu cầu class dùng với `len` và `for`: viết `__len__`, `__getitem__`, rồi thử `len(x)`, `list(x)`, `in`.",
  ],
  cards: [
    ["Vì sao object mutable có `__eq__` không nên hashable?", "Sửa field làm hash đổi; object đã nằm trong dict hoặc set ở ô cũ nên tra lại không thấy."],
    ["`__repr__` khác `__str__`?", "`__repr__` cho developer, giống biểu thức tạo lại object; `__str__` cho người dùng, thiếu thì dùng `__repr__`."],
    ["`__add__` nên làm gì khi không cộng được?", "Trả `NotImplemented` để Python thử `__radd__`; cả hai không được thì `TypeError`."],
  ],
});
