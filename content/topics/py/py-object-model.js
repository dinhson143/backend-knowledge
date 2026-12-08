// Ví dụ code: mỗi đoạn là một dòng Python chạy được (nối lệnh bằng `;`), kết quả ghi sau "→" (D161).
// Đã chạy trên CPython 3.14.6.
BK.topic({
  id: "py-object-model",
  track: "py",
  section: "py-core",
  title: "Names, Objects & Mutability",
  goal: "Giải thích biến, identity, mutability và vì sao sửa một list làm đổi list khác",
  tldr: {
    t: "**Biến là tên gắn vào object**, không phải ô nhớ. Object có identity (`is`), type và value (`==`). Gán và truyền tham số không copy: hai tên sửa chung list.",
    why: "\"Names refer to objects\" (https://docs.python.org/3/reference/executionmodel.html); identity không đổi sau khi tạo (https://docs.python.org/3/reference/datamodel.html). Mọi bất ngờ aliasing suy ra từ đây.",
  },
  story: {
    problem: "Handler sửa `config[\"timeout\"]` của dict cache dùng chung, mọi request khác cũng nhận timeout mới.",
    idea: "Trước mỗi phép gán hỏi: tên trỏ object nào, object đó mutable không; muốn tách thì tạo object mới.",
    tradeoff: "Copy tốn O(n), deep copy có thể nhân bản cả connection; immutable an toàn nhưng mỗi lần sửa tạo object mới.",
  },
  diagrams: [
    {
      src: "content/svg/py-object-model-rebind-mutate.svg",
      caption: "Bốn dòng `x = [1]`, `y = x`, `x += [2]`, `x = x + [2]`: gán chỉ đổi mũi tên từ tên tới object, `+=` sửa list dùng chung tại chỗ, còn `x + [2]` tạo list mới nên y giữ `[1, 2]`.",
      source: "https://docs.python.org/3/reference/executionmodel.html",
    },
  ],
  table: {
    head: ["Thao tác", "Ví dụ chạy được", "Điều thật sự xảy ra"],
    rows: [
      {
        cells: ["Gán nhiều tên", "`a = b = []; a.append(1); print(b)` → `[1]`", "Một list, hai tên"],
        why: "\"Doing `y = x` doesn't create a copy of the list\" (https://docs.python.org/3/faq/programming.html).",
      },
      {
        cells: ["Gán lại (rebind)", "`x = [1]; y = x; x = x + [2]; print(y)` → `[1]`", "`x + [2]` là list mới, `y` không đổi"],
        why: "Gán đổi chỗ tên trỏ tới, không đụng object cũ. Hầu hết bug aliasing là nhầm **rebind** với **mutate**.",
      },
      {
        cells: ["`+=` trên list", "`x = [1]; y = x; x += [2]; print(y)` → `[1, 2]`", "`__iadd__` sửa tại chỗ, `y` cũng đổi"],
        why: "`+=` gọi `__iadd__` nếu có, không thì `__add__` (https://docs.python.org/3/reference/datamodel.html). int, str, tuple không có `__iadd__` nên tạo object mới.",
      },
      {
        cells: ["Truyền tham số", "`def f(l): l.append(1); l = [9]; return l` rồi `m = []; f(m); print(m)` → `[1]`", "`append` sửa list caller; `l = [9]` chỉ rebind"],
        why: "\"arguments are passed by assignment\", không có call-by-reference (https://docs.python.org/3/faq/programming.html). Không phải by value vì object không bị copy.",
      },
      {
        cells: ["Tuple chứa list", "`t = (1, [2]); t[1].append(3); print(t)` → `(1, [2, 3])`; `hash(t)` → `TypeError: unhashable type: 'list'`", "Tuple không đổi được nó trỏ tới đâu"],
        why: "Tuple vẫn immutable vì tập object nó chứa không đổi (https://docs.python.org/3/reference/datamodel.html). Một phần tử unhashable làm cả tuple unhashable.",
      },
    ],
  },
  points: [
    {
      t: "**`is` khác `==`** — `is` so identity, `==` gọi `__eq__` so value. Chỉ dùng `is` với singleton: `None`, `True`, `False`, `...`, sentinel `object()`.",
      why: "Identity chỉ được bảo đảm sau gán, trong container và với singleton (https://docs.python.org/3/faq/programming.html). PEP 8 yêu cầu so `None` bằng `is` (https://peps.python.org/pep-0008/).",
    },
    {
      t: "**Bẫy `is` với số** — `int(\"256\") is int(\"256\")` → `True`, `int(\"257\") is int(\"257\")` → `False` (CPython 3.14).",
      why: "CPython 3.14 cache int -5 tới 256 (https://docs.python.org/3.14/c-api/long.html); bản mới nhất ghi -5 tới 1024 (https://docs.python.org/3/c-api/long.html). Đây là implementation detail, đừng dựa vào.",
    },
    {
      t: "**`id()`** — duy nhất khi object còn sống. Trong CPython là địa chỉ bộ nhớ, nên `id([]) == id([])` có thể ra `True`.",
      why: "\"For CPython, `id(x)` is the memory address\" (https://docs.python.org/3/reference/datamodel.html). Object chết thì vùng nhớ được dùng lại.",
    },
    "**`in` dùng cả `is` lẫn `==`** — `nan == nan` → `False` nhưng `nan in [nan]` → `True`, vì `in` kiểm `x is e or x == e` (https://docs.python.org/3/reference/expressions.html).",
    {
      t: "**Shallow và deep copy** — `n[0].append(9)` làm đổi `copy.copy(n)` nhưng không đổi `copy.deepcopy(n)`. `list(x)`, `x[:]`, `x.copy()` đều là shallow.",
      why: "Shallow tạo container mới chứa tham chiếu cũ, deep copy đệ quy (https://docs.python.org/3/library/copy.html). Shallow chỉ an toàn khi phần tử immutable.",
    },
    {
      t: "**`deepcopy` xử lý vòng bằng memo** — `a.append(a)` rồi `b = copy.deepcopy(a)`: `b[1] is b` → `True`. Từ 3.13 có `copy.replace()`.",
      why: "Dict `memo` nhớ object đã copy để không đệ quy vô hạn; docs cảnh báo deep copy \"may copy too much\" (https://docs.python.org/3/library/copy.html).",
    },
    "**Copy tuple trả lại chính nó** — `copy.copy(t) is t` → `True`, O(1); copy list, dict, set là O(n) (https://docs.python.org/3/builtins/time-complexity.html).",
  ],
  sections: [
    {
      title: "Bốn dòng: gắn tên, mutate, rebind",
      intro: "Chạy lần lượt `x = [1]; y = x; x += [2]; x = x + [2]; print(x, y)` → `[1, 2, 2] [1, 2]`.",
      flow: true,
      points: [
        {
          t: "**`x = [1]`** tạo một list rồi gắn tên `x` vào nó.",
          why: "Gán là gắn tên vào object trong namespace hiện tại, không tạo ô nhớ chứa giá trị (https://docs.python.org/3/reference/executionmodel.html).",
        },
        {
          t: "**`y = x`** gắn thêm tên vào cùng list; `x is y` → `True`.",
          why: "Phép gán không copy object (https://docs.python.org/3/faq/programming.html). Vì vậy từ đây sửa list qua tên nào thì tên kia cũng thấy.",
        },
        {
          t: "**`x += [2]`** sửa list tại chỗ; `y` cũng thành `[1, 2]`.",
          why: "`+=` gọi `__iadd__` nếu type có, và list có nên nó sửa chính object (https://docs.python.org/3/reference/datamodel.html). Với int, str, tuple không có `__iadd__` thì `+=` tạo object mới và chỉ rebind tên.",
        },
        {
          t: "**`x = x + [2]`** tạo list mới rồi gắn lại tên `x`.",
          why: "`x + [2]` gọi `__add__` trả list mới `[1, 2, 2]`; phép gán chỉ đổi chỗ `x` trỏ tới. `y` vẫn trỏ list cũ nên giữ `[1, 2]`, và `x is y` → `False`.",
        },
      ],
    },
    {
      title: "Bảng mutable / immutable hay gặp",
      table: {
        head: ["Immutable (hashable nếu mọi phần tử bên trong hashable)", "Mutable"],
        rows: [
          ["`int`, `float`, `bool`, `complex`, `str`, `bytes`, `tuple`, `frozenset`, `range`, `None`", "`list`, `dict`, `set`, `bytearray`, instance class riêng, `collections.deque`"],
          {
            cells: ["Dataclass `frozen=True`, `typing.NamedTuple`", "Dataclass thường, module, function"],
            why: "Instance, module, function vẫn hashable theo identity dù mutable. Chỉ thành unhashable khi có `__eq__` mà thiếu `__hash__` (https://docs.python.org/3/reference/datamodel.html).",
          },
        ],
      },
    },
  ],
  tips: [
    "Câu \"tham trị hay tham chiếu?\": nói \"pass by assignment\", chứng minh bằng `append` đổi list caller còn gán lại tham số thì không.",
    "Trả state nội bộ ra ngoài thì trả copy hoặc view chỉ đọc như `types.MappingProxyType(d)` (https://docs.python.org/3/library/types.html).",
  ],
  cards: [
    ["`a = b = []` rồi `a.append(1)`, `b` là gì?", "`[1]`. Hai tên cùng một list; `append` sửa object, không gán lại tên."],
    ["`x += [2]` khác `x = x + [2]` ở đâu?", "`+=` sửa list tại chỗ nên tên khác cũng thấy; `x + [2]` tạo list mới."],
    ["Shallow copy list lồng nhau có an toàn không?", "Không nếu sửa list con, vì list con vẫn dùng chung. Dùng `copy.deepcopy`."],
  ],
});
