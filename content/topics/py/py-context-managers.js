// Ví dụ code ngắn: một dòng chạy được trong câu, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
// Context manager nhiều dòng là khối code (D13, D201): thụt lề thật, "vì sao" thành chú thích dòng.
// Title không có backtick quanh `with` vì nhãn điều hướng không render markup (D160).
BK.topic({
  id: "py-context-managers",
  track: "py",
  section: "py-core",
  title: "Context Managers & with",
  goal: "Viết context manager mở/đóng resource an toàn và quản lý số resource không biết trước",
  needs: ["py-iterators-generators"],
  tldr: {
    t: "`with cm as x:` gọi `__enter__`, chạy khối, rồi **luôn** gọi `__exit__`, kể cả khi lỗi. `__exit__` trả truthy là **nuốt** exception. Viết nhanh bằng `@contextmanager`, nhiều resource dùng `ExitStack`.",
    why: "`with` thay cho try/finally (https://peps.python.org/pep-0343/). `__exit__` trả falsy thì exception được ném lại (https://docs.python.org/3/reference/compound_stmts.html).",
  },
  story: {
    problem: "Query lỗi làm dòng `pool.release(conn)` bị bỏ qua, vài giờ sau pool cạn và mọi request treo.",
    idea: "Gói lấy và trả connection vào context manager, trả trong `__exit__` trên mọi đường ra.",
    tradeoff: "`with` chỉ bảo vệ một khối; resource sống theo app cần lifespan, và nuốt lỗi sai chỗ làm bug biến mất.",
  },
  diagrams: [
    {
      src: "content/svg/py-context-managers-with-flow.svg",
      caption: "Câu lệnh with gọi __enter__, chạy khối rồi luôn gọi __exit__, và giá trị __exit__ trả về quyết định lỗi bị nuốt hay ném tiếp.",
      source: "https://docs.python.org/3/reference/compound_stmts.html#the-with-statement",
    },
  ],
  points: [
    {
      t: "**Viết bằng class** — `__enter__` mở và trả resource, `__exit__(self, exc_type, exc, tb)` đóng và trả `False`.",
      why: "`as` nhận giá trị `__enter__` trả; khối chạy bình thường thì `__exit__` nhận ba `None` (https://docs.python.org/3/reference/datamodel.html).",
    },
    {
      t: "**`__exit__` trả `True` là nuốt exception** — muốn bỏ qua lỗi có chủ đích thì dùng `contextlib.suppress(FileNotFoundError)`, ghi rõ loại lỗi.",
      why: "Một `return True` vô ý làm mất mọi lỗi trong khối (https://docs.python.org/3/reference/datamodel.html). `suppress` chỉ cho lỗi rất cụ thể (https://docs.python.org/3/library/contextlib.html).",
    },
    {
      t: "**`__enter__` lỗi thì `__exit__` không chạy** — `__enter__` phải tự dọn phần đã mở dở.",
      why: "`enter()` được gọi trước khối `try` chứa `exit` (https://docs.python.org/3/reference/compound_stmts.html).",
    },
    "**Nhiều context manager một dòng** — `with A() as a, B() as b:` đóng ngược thứ tự, như `with` lồng nhau (https://docs.python.org/3/reference/compound_stmts.html). 3.10+ cho bọc trong ngoặc.",
    {
      t: "**`ExitStack` quản resource số lượng động** — mở bao nhiêu thì đóng ngược thứ tự bấy nhiêu.",
      why: "`stack.enter_context(...)` mở a, b, c rồi đóng c, b, a; `stack.callback(fn)` đăng ký hàm dọn bất kỳ. Mở tới cái thứ 3 lỗi thì hai cái đầu vẫn được đóng. `pop_all()` giữ resource mở sau khối (https://docs.python.org/3/library/contextlib.html).",
    },
    "**`async with`** — dùng `__aenter__`/`__aexit__` khi mở/đóng cần `await` (https://peps.python.org/pep-0492/); viết nhanh bằng `@asynccontextmanager`, có từ 3.7 (https://docs.python.org/3/library/contextlib.html).",
    "**Có sẵn và dùng một lần** — `open()`, `threading.Lock`, `closing`, `nullcontext`, `mock.patch`. Object từ `@contextmanager` chỉ dùng một lần (https://docs.python.org/3/library/contextlib.html).",
  ],
  sections: [
    {
      title: "Một khối with chạy thế nào",
      flow: true,
      points: [
        {
          t: "**`__enter__` mở resource** — với `@contextmanager`, phần trước `yield` chạy (`BEGIN`) và giá trị yield gán cho `as`.",
          why: "`as` nhận giá trị `__enter__` trả (https://docs.python.org/3/reference/datamodel.html). `__enter__` được gọi trước khối `try` chứa `exit`, nên nó ném lỗi thì `__exit__` không chạy và phải tự dọn phần đã mở (https://docs.python.org/3/reference/compound_stmts.html).",
        },
        {
          t: "**Thân khối chạy** — lỗi ném trong khối không ra ngoài ngay mà được chuyển cho `__exit__`.",
          why: "`with` thay cho try/finally (https://peps.python.org/pep-0343/). Với `@contextmanager`, lỗi trong khối được ném lại tại chỗ `yield`, nên `yield` phải nằm trong `try` (https://docs.python.org/3/library/contextlib.html).",
        },
        {
          t: "**Luôn gọi `__exit__`** — không lỗi thì nhận ba `None` rồi `COMMIT`; có lỗi thì nhận loại lỗi, object lỗi, traceback rồi `ROLLBACK`.",
          why: "Khối chạy bình thường thì `__exit__` nhận ba `None` (https://docs.python.org/3/reference/datamodel.html). Đây là chỗ trả connection về pool trên mọi đường ra, kể cả khi query lỗi.",
        },
        {
          t: "**Truthy nuốt lỗi, falsy ném tiếp** — `__exit__` trả truthy thì lỗi bị nuốt; falsy thì lỗi ném tiếp ra ngoài `with`.",
          why: "`__exit__` trả falsy thì exception được ném lại (https://docs.python.org/3/reference/compound_stmts.html). Một `return True` vô ý làm mất mọi lỗi; muốn bỏ qua có chủ đích thì dùng `contextlib.suppress` với loại lỗi cụ thể (https://docs.python.org/3/library/contextlib.html).",
        },
      ],
    },
    {
      title: "@contextmanager cho transaction",
      code: {
        lang: "python",
        lines: [
          "import contextlib",
          "",
          ["@contextlib.contextmanager", "Biến generator function thành context manager."],
          ["def transaction(conn):", "Nhận resource cần bọc."],
          ["    conn.execute(\"BEGIN\")", "Phần trước `yield` = `__enter__`."],
          "    try:",
          ["        yield conn", "Yield **đúng một lần**; lỗi trong khối được ném lại tại đây (https://docs.python.org/3/library/contextlib.html). Thiếu `try` thì phần dọn không chạy khi lỗi."],
          "    except Exception:",
          "        conn.execute(\"ROLLBACK\")",
          ["        raise", "Phải **ném lại**, không thì `with` coi như lỗi đã xử lý (https://docs.python.org/3/library/contextlib.html)."],
          "    else:",
          ["        conn.execute(\"COMMIT\")", "Không lỗi thì commit."],
          "",
          ["class FakeConn:", "Connection giả ghi câu lệnh vào log."],
          "    def __init__(self):",
          "        self.log = []",
          "",
          "    def execute(self, sql):",
          "        self.log.append(sql)",
          "",
          "c = FakeConn()",
          "with transaction(c) as conn:",
          "    conn.execute(\"UPDATE\")",
          ["print(c.log)", "→ `['BEGIN', 'UPDATE', 'COMMIT']`."],
          "",
          "c = FakeConn()",
          "try:",
          "    with transaction(c):",
          "        raise KeyError(\"x\")",
          "except KeyError:",
          ["    print(c.log)", "→ `['BEGIN', 'ROLLBACK']`, `KeyError` vẫn ra ngoài."],
        ],
      },
    },
  ],
  tips: [
    "Viết context manager DB: `yield` trong `try`, `except` rollback rồi `raise`, `else` commit, `finally` close; quên `raise` là lỗi phổ biến nhất.",
    "Pool và client mở trong lifespan của app; session và transaction mở bằng `with` trong handler.",
  ],
  cards: [
    ["`__exit__` trả `True` nghĩa là gì?", "Exception trong khối bị chặn, chạy tiếp sau `with`. Trả `False`/`None` thì exception đi tiếp."],
    ["Viết context manager bằng generator cần lưu ý gì?", "Yield đúng một lần, bọc `yield` trong `try`, bắt lỗi thì phải `raise` lại."],
    ["`__enter__` ném exception thì `__exit__` có chạy không?", "Không. `__enter__` chạy trước `try`, phải tự dọn phần đã mở."],
  ],
});
