BK.topic({
  id: "py-metaprogramming",
  track: "py",
  section: "py-oop",
  title: "Metaclasses & __init_subclass__",
  goal: "Dùng __init_subclass__ và __set_name__ thay metaclass khi hook tạo class",
  needs: ["py-descriptors-properties"],
  tldr: {
    t: "Class cũng là object, do `type` tạo ra. **Metaclass** là class của class. `__init_subclass__` và `__set_name__` đủ cho hầu hết hook lúc tạo class, hiếm khi cần metaclass.",
    why: "PEP 487 thêm hai hook này vì tuỳ biến tạo class bằng metaclass dễ xung đột khi kết hợp nhiều class (https://peps.python.org/pep-0487/).",
  },
  story: {
    problem: "ORM khai báo cột bằng thuộc tính class (`email = Field()`), nhưng `Field` không biết mình tên là `email`.",
    idea: "Python gọi `__set_name__` lúc tạo class và `__init_subclass__` lúc có subclass, đủ để đăng ký cột và model.",
    tradeoff: "Metaclass can thiệp sâu hơn nhưng gắn chặt vào class và dễ xung đột metaclass khi đa kế thừa.",
  },
  diagrams: [
    {
      src: "content/svg/py-metaprogramming-class-creation.svg",
      caption: "Câu lệnh class User(Model, table=\"users\") chọn metaclass, chạy thân class, để type.__new__ tạo class rồi gọi __set_name__ trước __init_subclass__.",
      source: "https://docs.python.org/3/reference/datamodel.html#customizing-class-creation",
    },
  ],
  table: {
    head: ["Hook", "Chạy khi nào", "Dùng cho"],
    rows: [
      {
        cells: ["`__set_name__`", "Class chứa descriptor được tạo", "Descriptor biết tên thuộc tính"],
        why: "`type.__new__` quét biến class và gọi `__set_name__(owner, name)` (https://docs.python.org/3/reference/datamodel.html).",
      },
      {
        cells: ["`__init_subclass__`", "Có class kế thừa class này", "Đăng ký, kiểm tra subclass"],
        why: "Nó chỉ áp dụng cho subclass tương lai, khác class decorator chỉ tác động đúng class được trang trí (https://docs.python.org/3/reference/datamodel.html).",
      },
      ["Metaclass", "Mỗi lần định nghĩa class", "Đổi cách dựng class, namespace, MRO"],
    ],
  },
  points: [
    {
      t: "**Class là instance của metaclass**: mặc định class dựng bằng `type(name, bases, namespace)`. Truyền `metaclass=...` để đổi (https://docs.python.org/3/reference/datamodel.html).",
      why: "Vì class cũng là object nên có class của riêng nó; `type(type)` là `type`.",
    },
    {
      t: "**`__init_subclass__`** là classmethod ngầm định; keyword argument ở dòng `class` chuyển vào đó. Lấy tham số cần dùng, chuyển phần còn lại cho `super().__init_subclass__` (https://docs.python.org/3/reference/datamodel.html).",
      why: "`object.__init_subclass__` lỗi nếu nhận tham số lạ, nên không chuyển tiếp thì tham số sai bị bắt sớm.",
    },
    "**Thứ tự**: `__set_name__` chạy trước `__init_subclass__`, nên hook của subclass thấy descriptor đã khởi tạo xong (https://peps.python.org/pep-0487/).",
    "**Gán sau khi tạo class** (`A.x = c`) thì `__set_name__` không tự gọi; phải gọi tay `c.__set_name__(A, 'x')` (https://docs.python.org/3/reference/datamodel.html).",
    {
      t: "**Xung đột metaclass**: chọn metaclass là metaclass dẫn xuất nhất trong các candidate; không có cái nào là subtype của tất cả thì `TypeError` (https://docs.python.org/3/reference/datamodel.html).",
      why: "Hai thư viện mỗi bên một metaclass thì không kế thừa chung được; hook của PEP 487 tránh vấn đề này.",
    },
    "**Khi nào cần metaclass**: chỉ khi phải đổi quá trình dựng class (`__prepare__`, namespace đặc biệt). Docs liệt kê enum, interface checking, proxy, automatic property (https://docs.python.org/3/reference/datamodel.html).",
  ],
  sections: [
    {
      title: "Một câu lệnh class chạy thế nào",
      flow: true,
      points: [
        {
          t: "**Chọn metaclass** — không ghi `metaclass=` thì lấy metaclass của lớp cha `Model`, ở đây là `type`.",
          why: "Docs liệt kê thứ tự: giải MRO entries, chọn metaclass, chuẩn bị namespace, chạy thân class, tạo class object (https://docs.python.org/3/reference/datamodel.html). Hai lớp cha có metaclass không cùng nhánh thì `TypeError`.",
        },
        {
          t: "**Chạy thân class** — namespace nhận `{'id': Field(), 'email': Field()}`; lúc này `Field` chưa biết tên mình.",
          why: "Thân class chạy như một khối code thường trong namespace riêng. `Field()` chỉ là object vừa tạo, chưa gắn với tên thuộc tính nào.",
        },
        {
          t: "**`type.__new__` tạo class** — class `User` thành một object, `type(User) is type`.",
          why: "Class là instance của metaclass; mặc định class dựng bằng `type(name, bases, namespace)` (https://docs.python.org/3/reference/datamodel.html).",
        },
        {
          t: "**Gọi `__set_name__` cho từng Field** — `Field.__set_name__(User, 'id')` rồi `(User, 'email')`.",
          why: "`type.__new__` gom mọi thuộc tính có `__set_name__` trong namespace rồi gọi với class đang tạo và tên được gán (https://docs.python.org/3/reference/datamodel.html). Gán sau khi class đã tạo thì bước này không tự chạy.",
        },
        {
          t: "**Gọi `__init_subclass__` của lớp cha** — `Model` nhận `table=\"users\"`, đặt `columns` và ghi `User` vào `registry`.",
          why: "Hook này chạy trên lớp cha liền kề trong MRO, sau `__set_name__`, nên lúc quét cột mỗi `Field` đã biết tên (https://docs.python.org/3/reference/datamodel.html).",
        },
      ],
    },
    {
      title: "Ví dụ: model khai báo cột bằng class attribute (Python 3.14)",
      code: {
        lang: "python",
        lines: [
            "class Field:",
            ["    def __set_name__(self, owner, name):", "Gọi lúc class được tạo, cho field biết tên thuộc tính của nó."],
            "        self.name = name",
            "",
            "    def __get__(self, obj, owner=None):",
            "        return self if obj is None else obj.__dict__[self.name]",
            "",
            "    def __set__(self, obj, value):",
            "        obj.__dict__[self.name] = value",
            "",
            "class Model:",
            "    registry = {}",
            "",
            ["    def __init_subclass__(cls, /, table=None, **kwargs):", "Chạy mỗi khi có subclass, không cần metaclass."],
            "        super().__init_subclass__(**kwargs)",
            "        cls.table = table or cls.__name__.lower()",
            "        cls.columns = [k for k, v in vars(cls).items() if isinstance(v, Field)]",
            "        Model.registry[cls.table] = cls",
            "",
            "class User(Model, table=\"users\"):",
            "    id = Field()",
            "    email = Field()",
            "",
            "class Order(Model):",
            "    id = Field()",
            "",
            "assert User.columns == [\"id\", \"email\"]",
            "assert User.id.name == \"id\"",
            "assert Model.registry == {\"users\": User, \"order\": Order}",
            "u = User()",
            "u.email = \"a@example.com\"",
            "assert u.__dict__ == {\"email\": \"a@example.com\"}",
            "",
            ["Meta = type(\"Meta\", (type,), {})", "Metaclass là class của class; mặc định là `type`."],
            "Tmp = Meta(\"Tmp\", (), {})",
            "assert type(User) is type and type(Tmp) is Meta",
            "late = Field()",
            ["User.extra = late", "Gán sau khi class đã tạo thì `__set_name__` không tự gọi."],
            "assert not hasattr(late, \"name\")",
            "late.__set_name__(User, \"extra\")",
            "assert late.name == \"extra\"",
        ],
      },
    },
  ],
  tips: [
    "Gặp câu ORM khai báo cột: nói `__set_name__` cho descriptor biết tên, `__init_subclass__` đăng ký model; metaclass là phương án cuối.",  ],
  cards: [
    ["Metaclass là gì?", "Class của class; mặc định là `type`. Nó quyết định cách dựng class lúc định nghĩa."],
    ["Khi nào `__init_subclass__` đủ thay metaclass?", "Khi chỉ cần đăng ký, kiểm tra hoặc gán thuộc tính cho subclass; không cần đổi namespace hay MRO."],
    ["`__set_name__` được gọi lúc nào?", "Lúc class chứa descriptor được tạo, kèm owner và tên thuộc tính; gán sau đó thì không tự gọi."],
  ],
});
