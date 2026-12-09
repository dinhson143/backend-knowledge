// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6 (Windows): chỉ thể hiện hành vi lúc chạy.
// mypy và pyright không có trên máy viết bài: lỗi checker chỉ viết bằng lời, theo docs typing và mypy.
BK.topic({
  id: "py-type-narrowing",
  track: "py",
  section: "py-oop",
  title: "Type Narrowing & Exhaustiveness",
  goal: "Thu hẹp kiểu bằng `TypeIs` và để checker bắt nhánh quên xử lý bằng `assert_never`",
  needs: ["py-typing"],
  tldr: {
    t: "**Type narrowing**: trong một nhánh, checker thu hẹp `int | str` còn `str` sau `isinstance` hoặc hàm `TypeIs`. **Exhaustiveness**: `assert_never` biến nhánh quên xử lý thành lỗi checker.",
    why: "Checker chỉ thu hẹp trong nhánh `if` và chỉ theo từng biến, không theo quan hệ giữa hai biến (https://mypy.readthedocs.io/en/stable/type_narrowing.html). Lúc chạy, các công cụ này gần như không làm gì: kiểm tra nằm ở checker.",
  },
  story: {
    problem: "Thêm `Op.REFUND` vào enum nhưng quên một `match` ở module khác; đơn hoàn tiền rơi vào nhánh mặc định im lặng.",
    idea: "Kết `match` bằng `case _: assert_never(op)` để checker báo đúng chỗ chưa xử lý `REFUND`.",
    tradeoff: "Chỉ có tác dụng khi CI chạy checker; code thiếu hint hoặc dùng `Any` thì checker không thấy gì.",
  },
  diagrams: [
    {
      src: "content/svg/py-type-narrowing-flow.svg",
      caption: "Checker thu hẹp v theo nhánh của hàm TypeIs, và mỗi case loại một member cho tới khi op còn Never thì assert_never mới qua.",
      source: "https://typing.python.org/en/latest/guides/unreachable.html",
    },
  ],
  table: {
    head: ["Công cụ", "Dùng khi", "Từ bản", "Lúc chạy"],
    rows: [
      {
        cells: ["`TypeIs[T]`", "Hàm kiểm tra tự viết cần thu hẹp cả nhánh `True` và `False`.", "3.13", "Chỉ trả `bool`."],
        why: "PEP 742 thêm `TypeIs` vì `TypeGuard` không thu hẹp nhánh `False`, trái với kỳ vọng của người dùng (https://peps.python.org/pep-0742/).",
      },
      {
        cells: ["`TypeGuard[T]`", "Kiểu đích không phải kiểu con, như `list[object]` sang `list[str]`.", "3.10", "Chỉ trả `bool`."],
        why: "Checker tin hàm mà không kiểm, nên mypy cảnh báo `TypeGuard` dễ phá type safety (https://mypy.readthedocs.io/en/stable/type_narrowing.html).",
      },
      {
        cells: ["`assert_never(x)`", "Đánh dấu nhánh không được phép tới được.", "3.11", "Ném `AssertionError` nếu bị gọi."],
        why: "Lời gọi qua được checker chỉ khi kiểu của đối số là `Never`, kiểu không có giá trị nào (https://docs.python.org/3/library/typing.html#typing.assert_never).",
      },
      {
        cells: ["`@overload`", "Kiểu trả về phụ thuộc kiểu đối số.", "3.5", "Bản cuối không decorator mới chạy."],
        why: "Các bản `@overload` chỉ dành cho checker và bị bản cài đặt cuối ghi đè; từ 3.11 đọc lại được bằng `get_overloads` (https://docs.python.org/3/library/typing.html#typing.overload).",
      },
      {
        cells: ["`Self`", "Method trả về instance của đúng lớp đang gọi, kể cả lớp con.", "3.11", "Không kiểm."],
        why: "Không dùng `Self` nếu method không chắc trả instance của lớp con khi bị kế thừa (https://docs.python.org/3/library/typing.html#typing.Self).",
      },
      {
        cells: ["`Final`, `@final`", "Hằng không được gán lại; class hoặc method không được kế thừa hay override.", "3.8", "Không kiểm; `@final` đặt `__final__`."],
        why: "Docs ghi rõ không có kiểm tra lúc chạy; từ 3.11 `@final` gắn `__final__ = True` nếu object cho phép (https://docs.python.org/3/library/typing.html#typing.final).",
      },
      {
        cells: ["`@override`", "Method lớp con phải thật sự ghi đè method lớp cha.", "3.12", "Không kiểm; đặt `__override__`."],
        why: "Lớp cha đổi tên method thì lớp con có `@override` bị checker báo, thay vì âm thầm thành method mới không ai gọi (https://docs.python.org/3/library/typing.html#typing.override).",
      },
    ],
  },
  sections: [
    {
      title: "Exhaustiveness với assert_never",
      flow: true,
      points: [
        {
          t: "**Bắt đầu với cả enum** — trước `match`, checker coi `op` có thể là `Op.PAY` hoặc `Op.REFUND`.",
          why: "Checker theo dõi kiểu của từng biến và thu hẹp theo nhánh (https://mypy.readthedocs.io/en/stable/type_narrowing.html). Với enum, mỗi member là một khả năng riêng.",
        },
        {
          t: "**Mỗi case loại một member** — sau `case Op.PAY`, kiểu còn lại của `op` chỉ là `Op.REFUND`.",
          why: "Ở nhánh sau, checker đã loại các member được xử lý ở case trước (https://typing.python.org/en/latest/guides/unreachable.html). Chuỗi `if`/`elif`/`else` cũng thu hẹp như vậy.",
        },
        {
          t: "**Hết member thì còn `Never`** — tới `case _`, `op` không còn giá trị nào, nên `assert_never(op)` qua checker.",
          why: "`assert_never` chỉ qua được checker khi kiểu của đối số là `Never`, kiểu không có giá trị nào (https://docs.python.org/3/library/typing.html#typing.assert_never).",
        },
        {
          t: "**Quên nhánh thì checker báo** — xoá `case Op.REFUND` thì `op` tới `case _` vẫn là `Op.REFUND`, lỗi hiện đúng chỗ.",
          why: "Thêm member vào enum mà quên một `match` ở module khác cũng bị báo như vậy. Lúc chạy không ai kiểm: `handle(\"PAY\")` lọt tới `assert_never` và ném `AssertionError`.",
        },
      ],
    },
    {
      title: "TypeIs hay TypeGuard",
      table: {
        head: ["Tiêu chí", "`TypeIs[T]`", "`TypeGuard[T]`"],
        rows: [
          ["Nhánh `True`", "Kiểu cũ giao với `T`, chính xác hơn.", "Đúng bằng `T`."],
          ["Nhánh `False`", "Bỏ `T` khỏi kiểu cũ.", "Không thu hẹp."],
          {
            cells: ["Ràng buộc `T`", "`T` phải tương thích kiểu đầu vào.", "Không ràng buộc."],
            why: "PEP 742 lấy ví dụ `def is_str(x: int) -> TypeIs[str]` là lỗi, vì `str` không tương thích `int` (https://peps.python.org/pep-0742/).",
          },
          ["Chọn khi", "Mặc định cho hàm kiểm tra kiểu.", "Cần đổi sang kiểu không phải kiểu con."],
        ],
      },
    },
    {
      title: "Ví dụ: hành vi lúc chạy",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "from enum import Enum",
          "from typing import Final, Self, TypeIs, assert_never, get_overloads, overload, override",
          "",
          "class Op(Enum):",
          "    PAY = 1",
          "    REFUND = 2",
          "",
          "def handle(op: Op) -> str:",
          "    match op:",
          "        case Op.PAY:",
          "            return \"pay\"",
          ["        case Op.REFUND:", "Xoá nhánh này thì checker báo lỗi ở `assert_never`."],
          "            return \"refund\"",
          "        case _:",
          "            assert_never(op)",
          "",
          "try:",
          "    handle(\"PAY\")",
          "except AssertionError as e:",
          ["    print(e)", "→ `Expected code to be unreachable, but got: 'PAY'`: chuỗi lọt qua vì lúc chạy không ai kiểm hint."],
          "",
          "def is_str(x: object) -> TypeIs[str]:",
          "    return isinstance(x, str)",
          "",
          "def show(v: int | str) -> str:",
          "    if is_str(v):",
          ["        return v.upper()", "Checker coi `v` là `str`."],
          ["    return str(v + 1)", "Nhánh `False`: checker coi `v` là `int` nhờ `TypeIs`."],
          "",
          ["print(show(\"ab\"), show(1))", "→ `AB 2`."],
          "",
          "@overload",
          "def parse(raw: str) -> int: ...",
          "@overload",
          "def parse(raw: bytes) -> str: ...",
          "def parse(raw: str | bytes) -> int | str:",
          "    return int(raw) if isinstance(raw, str) else raw.decode()",
          "",
          ["print(parse(\"42\"), parse(b\"ok\"), len(get_overloads(parse)))", "→ `42 ok 2`."],
          "",
          "@dataclass",
          "class Query:",
          "    limit: int = 10",
          ["    def with_limit(self, n: int) -> Self:", "Lớp con gọi `with_limit` vẫn nhận đúng kiểu lớp con."],
          "        self.limit = n",
          "        return self",
          "",
          "class Base:",
          "    def save(self) -> None: ...",
          "",
          "class Child(Base):",
          "    @override",
          "    def save(self) -> None: ...",
          "",
          "MAX: Final = 3",
          ["MAX = 4", "Checker báo gán lại `Final`; lúc chạy vẫn chạy."],
          ["print(Query().with_limit(5), Child.save.__override__, MAX)", "→ `Query(limit=5) True 4`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Biểu thức thu hẹp có sẵn**: `isinstance`, `issubclass`, `type(x) is C`, `callable(x)`, `x is not None`.",
      why: "`assert`, `return` sớm và `raise` cũng thu hẹp phần code phía sau (https://mypy.readthedocs.io/en/stable/type_narrowing.html). Thu hẹp chỉ sống trong nhánh, ra khỏi `if` thì kiểu trở lại như cũ.",
    },
    {
      t: "**Exhaustiveness với enum** — `match` phủ hết member thì `assert_never` không tới được; thêm member mà quên nhánh thì checker báo lỗi.",
      why: "Ở nhánh `case _`, checker đã loại mọi member nên kiểu còn lại là `Never`. Chuỗi `if`/`elif`/`else` cũng dùng được cách này (https://typing.python.org/en/latest/guides/unreachable.html).",
    },
    {
      t: "**`cast` không kiểm gì lúc chạy** — cần kiểm thật thì dùng `isinstance` hoặc `assert`.",
      why: "`cast` chỉ là gợi ý cho checker, giá trị sai kiểu vẫn đi tiếp (https://mypy.readthedocs.io/en/stable/type_narrowing.html). Hàm `TypeIs` vừa kiểm thật lúc chạy vừa cho checker thu hẹp.",
    },
    {
      t: "**Dữ liệu từ ngoài** (JSON, request) cần validate thật lúc chạy; `TypeIs` viết sai thì checker vẫn tin.",
      why: "Checker không đọc thân hàm `TypeIs` để kiểm logic, chỉ tin kiểu trả về. Với input từ mạng, dùng thư viện validate như Pydantic. Kiểu chung và variance: xem Generics: Variance, Bound & Constraint.",
    },
  ],
  tips: [
    "Hỏi về enum hay trạng thái đơn hàng, nói thêm `match` kèm `assert_never` để thêm trạng thái mới không bị quên chỗ xử lý.",
  ],
  cards: [
    ["`TypeIs` khác `TypeGuard` ở đâu?", "`TypeIs` thu hẹp cả hai nhánh và `T` phải tương thích kiểu vào; `TypeGuard` chỉ thu hẹp nhánh `True`."],
    ["`assert_never` làm gì lúc chạy?", "Ném `AssertionError`. Giá trị chính của nó là để checker báo nhánh còn tới được."],
    ["Lớp cha đổi tên method, `@override` giúp gì?", "Checker báo method lớp con không còn ghi đè gì, thay vì để nó thành method mồ côi."],
  ],
});
