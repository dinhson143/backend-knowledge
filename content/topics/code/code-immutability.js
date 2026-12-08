BK.topic({
  id: "code-immutability",
  track: "code",
  section: "code-clean",
  title: "Immutability & Value Object",
  goal: "Dùng dữ liệu bất biến để giảm lỗi và an toàn khi chạy song song",
  needs: ["code-clean-naming"],
  tldr: {
    t: "**Immutable** (bất biến): tạo xong không sửa được, muốn đổi thì tạo bản mới. **Value object** so sánh theo giá trị và nên immutable.",
    why: "Object sửa được mà có hai tên cùng trỏ tới thì sửa một chỗ, chỗ kia đổi theo (aliasing bug). Dữ liệu không đổi thì nhiều thread đọc chung không cần lock.",
  },
  story: {
    problem: "Hàm tính khuyến mãi sửa thẳng `order.items`, giỏ hàng gốc của người dùng đổi theo.",
    idea: "Trả object mới thay vì sửa object nhận vào; object chia sẻ thì đóng băng.",
    tradeoff: "Tạo bản sao tốn bộ nhớ và CPU hơn sửa tại chỗ, nhất là cấu trúc lớn.",
  },
  diagrams: [
    {
      src: "content/svg/code-immutability-aliasing.svg",
      caption: "Với object sửa được, `party = retire` cho hai tên cùng trỏ một object nên sửa `party` làm hỏng `retire`; với `DateRange` frozen, `replace` tạo object mới và gán field bị chặn.",
      source: "https://docs.python.org/3/library/dataclasses.html",
    },
  ],
  table: {
    head: ["Công cụ Python", "Bất biến tới đâu", "Dùng khi"],
    rows: [
      {
        cells: ["`tuple`, `frozenset`, `str`", "Bản thân container", "Khoá `dict`, phần tử `set`"],
        why: "`tuple` chứa `list` thì `list` bên trong vẫn sửa được: bất biến chỉ ở tầng ngoài.",
      },
      {
        cells: ["`@dataclass(frozen=True)`", "Gán field ném `FrozenInstanceError`", "Value object, config, event"],
        why: "Docs: Python không tạo được object bất biến thật, `frozen` chỉ mô phỏng (https://docs.python.org/3/library/dataclasses.html).",
      },
      ["`typing.NamedTuple`", "Như `tuple`, có tên field", "Bản ghi nhỏ trả từ hàm"],
      ["`types.MappingProxyType`", "View chỉ đọc của `dict`", "Lộ config ra ngoài mà không cho sửa"],
    ],
  },
  points: [
    {
      t: "**Value object**: hai object bằng nhau khi giá trị field bằng nhau (`Money`, `DateRange`), khác **entity** so theo id.",
      why: "Value object không có danh tính riêng nên đổi giá trị là đổi thành object khác. Nhiều chỗ cùng giữ một object sửa được thì sinh aliasing bug; Fowler vì thế khuyên immutable (https://martinfowler.com/bliki/ValueObject.html).",
    },
    {
      t: "**Đổi bằng bản mới**: `dataclasses.replace(m, amount=...)` trả object mới và chạy lại `__post_init__`.",
      why: "Invariant được kiểm lại mỗi lần tạo bản mới, nên không có đường tắt tạo object sai.",
    },
    {
      t: "**Hash được**: `frozen=True` cùng `eq=True` thì dataclass tự sinh `__hash__`, dùng làm khoá `dict` được.",
      why: "Dataclass `eq=True` mà không frozen thì `__hash__` là `None` vì object đổi được thì hash đổi theo.",
    },
    {
      t: "**`frozen` không chặn được mọi thứ**: `object.__setattr__(m, \"amount\", ...)` vẫn sửa được, field kiểu `list` vẫn sửa bên trong.",
      why: "Chặn được sai sót vô tình, không chặn được người cố ý; field nên là `tuple`, `frozenset`.",
    },
    {
      t: "**Thread-safe**: object không đổi sau khi tạo thì đọc từ nhiều thread không cần lock.",
      why: "Race condition cần ít nhất một bên ghi; xem `conc-race-condition`.",
    },
    "**Không sửa tham số nhận vào**: hàm nhận `list` thì trả `list` mới; caller không ngờ dữ liệu của mình bị đổi.",
  ],
  sections: [
    {
      title: "Ví dụ Python: aliasing bug và cách sửa",
      code: {
        lang: "python",
        lines: [
          "import dataclasses",
          "from dataclasses import dataclass",
          "",
          "class MutableRange:",
          "    def __init__(self, start, end):",
          "        self.start, self.end = start, end",
          "",
          "retire = MutableRange(2030, 2030)",
          ["party = retire", "Hai tên, một object."],
          "party.end = 2031",
          ["print(retire.end)", "In `2031`: sửa `party` làm hỏng `retire` (aliasing bug)."],
          "",
          "@dataclass(frozen=True)",
          "class DateRange:",
          "    start: int",
          "    end: int",
          "",
          "    def __post_init__(self):",
          "        if self.end < self.start:",
          "            raise ValueError(\"end < start\")",
          "",
          "retire = DateRange(2030, 2030)",
          ["party = dataclasses.replace(retire, end=2031)", "Bản mới; `retire` giữ nguyên."],
          "print(retire.end, party.end)",
          "try:",
          "    retire.end = 2040",
          "except dataclasses.FrozenInstanceError as e:",
          ["    print(\"frozen:\", e)", "In `cannot assign to field 'end'`."],
          ["print({retire: \"ok\"}[DateRange(2030, 2030)])", "Bằng nhau theo giá trị và hash được."],
          "try:",
          ["    dataclasses.replace(retire, end=2000)", "`replace` gọi lại `__post_init__`."],
          "except ValueError as e:",
          "    print(\"invalid:\", e)",
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"vì sao nên immutable\": nói aliasing bug và đọc song song không cần lock, rồi nói giá phải trả là tạo bản sao.",
  ],
  cards: [
    ["Value object khác entity thế nào?", "Value object bằng nhau khi giá trị bằng nhau, nên immutable. Entity so theo id, trạng thái đổi theo thời gian."],
    ["Vì sao dataclass `eq=True` không frozen lại không hash được?", "Object sửa được thì hash đổi, làm hỏng `dict`/`set`; nên `__hash__` bị đặt `None`."],
    ["`frozen=True` có làm object bất biến thật không?", "Không. `object.__setattr__` vẫn sửa được và field `list` vẫn sửa bên trong; nó chỉ chặn gán nhầm."],
  ],
});
