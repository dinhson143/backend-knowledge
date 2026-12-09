// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), chỉ dùng stdlib.
// Hành vi Pydantic chạy thử trên Pydantic 2.13.4 có sẵn trên máy, ghi bằng lời, không có khối code.
BK.topic({
  id: "py-dataclasses",
  track: "py",
  section: "py-oop",
  title: "dataclass, NamedTuple & Pydantic",
  goal: "Chọn dataclass, NamedTuple, TypedDict hay Pydantic theo nhu cầu validate và bất biến",
  needs: ["py-data-model", "code-immutability"],
  tldr: {
    t: "`@dataclass` sinh `__init__`, `__repr__`, `__eq__`, **không kiểm kiểu**. `NamedTuple` là tuple có tên field; `TypedDict` chỉ là `dict` cho type checker. Cần validate dữ liệu vào thì dùng Pydantic.",
    why: "Decorator đọc `__annotations__` của class chỉ để biết tên field và thứ tự, rồi sinh method; giá trị gán vào không bị kiểm kiểu lúc chạy. Muốn parse và kiểm dữ liệu ngoài thì cần thư viện validate như Pydantic (https://docs.python.org/3/library/dataclasses.html).",
  },
  story: {
    problem: "Request JSON gửi `\"qty\": \"abc\"`, dataclass nhận nguyên chuỗi, phép nhân nổ ở tầng tính tiền.",
    idea: "Biên API parse bằng Pydantic để lỗi kiểu bị chặn ngay cửa vào; bên trong dùng dataclass nhẹ.",
    tradeoff: "Pydantic là thư viện ngoài và tốn CPU mỗi lần validate; dataclass rẻ nhưng tin dữ liệu vào.",
  },
  diagrams: [
    {
      src: "content/svg/py-dataclasses-validate-boundary.svg",
      caption: "Pydantic parse và ép kiểu ở biên API, chặn `qty` là `\"abc\"` bằng `ValidationError`, rồi dữ liệu sạch mới thành dataclass cho logic bên trong.",
      source: "https://docs.pydantic.dev/latest/concepts/models/",
    },
  ],
  table: {
    head: ["Loại", "Runtime là", "Kiểm kiểu lúc chạy", "Bất biến"],
    rows: [
      ["`@dataclass`", "Class thường", "Không", "Khi `frozen=True`"],
      { cells: ["`typing.NamedTuple`", "Lớp con của `tuple`", "Không", "Có"], why: "Bản có kiểu của `collections.namedtuple` nên index và unpack như tuple, `p[0] == p.x` (https://docs.python.org/3/library/typing.html)." },
      { cells: ["`TypedDict`", "`dict` thường", "Không, chỉ type checker", "Không"], why: "Gọi `User(id=\"x\")` trả về dict, không lỗi (https://peps.python.org/pep-0589/)." },
      { cells: ["Pydantic `BaseModel`", "Class của thư viện", "Có, ép kiểu được thì ép", "Khi `frozen=True` trong config"], why: "Mỗi lần tạo model là một lần validate nên tốn CPU; vì vậy chỉ dùng Pydantic ở biên (request, config), không dùng cho mọi object bên trong. Đọc config từ env bằng Pydantic: xem Config service: pydantic-settings." },
    ],
  },
  points: [
    {
      t: "**Default mutable** — `tags: list = []` ném `ValueError` ngay khi định nghĩa class. Viết `tags: list = field(default_factory=list)`.",
      why: "Từ 3.11 dataclass chặn mọi default không hashable, coi đó là dấu hiệu mutable (https://docs.python.org/3/library/dataclasses.html).",
    },
    {
      t: "**`frozen=True` chỉ nông** — gán field ném `FrozenInstanceError`, nhưng list bên trong vẫn `append` được.",
      why: "Bất biến thật thì dùng `tuple`, `frozenset`. `frozen=True` sinh `__setattr__` và `__delattr__` ném lỗi, nên chỉ chặn việc gán lại field của chính object. Object mà field trỏ tới (list, dict) vẫn mutable, và hash của instance frozen lấy từ field nên chứa list sẽ `TypeError` khi `hash()` (https://docs.python.org/3/library/dataclasses.html).",
    },
    {
      t: "**Hash** — mặc định `eq=True` nên `__hash__` bị đặt `None`, không bỏ vào `set` được. `frozen=True` thì có hash.",
      why: "Object đổi được mà có hash sẽ nằm sai ô trong dict sau khi sửa (https://docs.python.org/3/library/dataclasses.html).",
    },
    "**`slots=True`, `kw_only=True`** có từ 3.10: object nhỏ hơn và buộc gọi bằng tên tham số (https://docs.python.org/3/library/dataclasses.html).",
    "**`__post_init__`** chạy sau `__init__` sinh sẵn: kiểm điều kiện, tính field phụ. Với `frozen`, gán thường trong `__post_init__` cũng ném `FrozenInstanceError` (https://docs.python.org/3/library/dataclasses.html).",
  ],
  sections: [
    {
      title: "Dữ liệu ngoài đi qua biên",
      flow: true,
      points: [
        {
          t: "**Request vào biên API** — JSON từ client được parse bằng một Pydantic model, không đưa thẳng vào dataclass.",
          why: "Dataclass không kiểm kiểu lúc chạy, nên `Item(\"a\", \"abc\")` vẫn tạo được object và lỗi chỉ nổ ở phép nhân sau đó (https://docs.python.org/3/library/dataclasses.html).",
        },
        {
          t: "**Pydantic ép kiểu hoặc chặn** — `\"7\"` thành `7`; `\"abc\"` ném `ValidationError` loại `int_parsing`.",
          why: "Chạy thử trên Pydantic 2.13.4 với field `int` (https://docs.pydantic.dev/latest/concepts/models/). Lỗi kiểu bị chặn ngay cửa vào thay vì nổ ở tầng tính tiền.",
        },
        {
          t: "**Dữ liệu sạch thành dataclass** — logic bên trong dùng `@dataclass` nhẹ, có sẵn `__init__`, `__repr__`, `__eq__`.",
          why: "Dataclass rẻ nhưng tin mọi dữ liệu được đưa vào, nên dữ liệu phải sạch từ biên. Validate một lần ở biên là đủ; validate lại ở mỗi tầng chỉ tốn CPU mà không chặn thêm lỗi nào.",
        },
        {
          t: "**Bên trong tin kiểu** — code sau biên không kiểm lại; chỉ an toàn khi mọi đường vào đều qua bước validate.",
          why: "Một đường vào bỏ qua biên thì dataclass nhận sai kiểu mà không báo gì (https://docs.python.org/3/library/dataclasses.html). Lỗi khi đó lộ muộn, xa chỗ dữ liệu đi vào.",
        },
      ],
    },
    {
      title: "dataclass, NamedTuple, TypedDict",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import FrozenInstanceError, dataclass, field",
          "from typing import NamedTuple, TypedDict",
          "",
          "@dataclass",
          "class Item:",
          "    sku: str",
          "    qty: int",
          ["    tags: list = field(default_factory=list)", "Mỗi object một list mới."],
          "",
          ["print(Item(\"a\", \"abc\"))", "→ `Item(sku='a', qty='abc', tags=[])`: không kiểm kiểu."],
          ["print(Item(\"a\", 1) == Item(\"a\", 1), Item.__hash__)", "→ `True None`: có `__eq__`, mất hash."],
          "",
          "try:",
          "    @dataclass",
          "    class Bad:",
          "        tags: list = []",
          "except ValueError as e:",
          ["    print(e)", "→ `mutable default <class 'list'> for field tags is not allowed: use default_factory`."],
          "",
          ["@dataclass(frozen=True, slots=True)", "Bất biến nông, có hash, không có `__dict__`."],
          "class Money:",
          "    amount: int",
          "    currency: str = \"VND\"",
          "",
          "m = Money(100)",
          "try:",
          "    m.amount = 5",
          "except FrozenInstanceError as e:",
          ["    print(e, {m, Money(100)})", "→ `cannot assign to field 'amount' {Money(amount=100, currency='VND')}`."],
          "",
          "class Point(NamedTuple):",
          "    x: int",
          "    y: int = 0",
          "",
          "p = Point(1)",
          ["print(p, p[0], tuple(p))", "→ `Point(x=1, y=0) 1 (1, 0)`."],
          "",
          "class UserDict(TypedDict):",
          "    id: int",
          "",
          ["print(UserDict(id=\"x\"), type(UserDict(id=1)))", "→ `{'id': 'x'} <class 'dict'>`: chỉ là dict."],
        ],
      },
    },
  ],
  tips: [
    "Quy tắc chọn: parse dữ liệu từ ngoài vào bằng Pydantic, truyền nội bộ bằng dataclass, cần tuple thì NamedTuple.",
  ],
  cards: [
    ["dataclass khác Pydantic model ở đâu?", "dataclass chỉ sinh method, không kiểm kiểu; Pydantic validate và ép kiểu lúc tạo object."],
    ["Default là list trong dataclass viết thế nào?", "`field(default_factory=list)`; viết `= []` bị `ValueError` lúc định nghĩa class."],
    ["Vì sao dataclass thường không bỏ vào set được?", "`eq=True` mặc định làm `__hash__` thành `None`; dùng `frozen=True` để có hash."],
  ],
});
