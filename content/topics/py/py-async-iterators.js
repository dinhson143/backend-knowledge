// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); output lấy từ lần chạy đó.
// Câu ghi "chạy thử" là hành vi quan sát được, docs không nói thẳng (thứ tự cleanup khi không dùng aclosing).
// Ranh giới: iterator đồng bộ ở py-iterators-generators; event loop, Task, TaskGroup ở py-asyncio.
BK.topic({
  id: "py-async-iterators",
  track: "py",
  section: "py-concurrency",
  title: "Async Iterators & Async Generators",
  goal: "Viết async generator đọc dữ liệu từng trang và đóng resource đúng lúc bằng aclosing",
  needs: ["py-iterators-generators", "py-asyncio"],
  tldr: {
    t: "`async for` gọi `__aiter__` rồi await `__anext__` tới khi gặp `StopAsyncIteration`. **Async generator** là `async def` có `yield`. Thoát sớm bằng `break` thì bọc **`aclosing()`** để cleanup chạy ngay.",
    why: "`__anext__` phải trả awaitable nên mỗi bước lặp được phép chờ I/O (https://docs.python.org/3/reference/datamodel.html#asynchronous-iterators). Async generator có từ 3.6 và thay cho class tự viết `__anext__` (https://peps.python.org/pep-0525/).",
  },
  story: {
    problem: "Hàm stream kết quả API theo trang bằng async generator; `break` sớm làm connection chưa được trả về pool.",
    idea: "Bọc generator bằng `contextlib.aclosing` để `aclose()` chạy ngay khi rời khối `async with`.",
    tradeoff: "Thêm một tầng `async with`; quên bọc thì giờ cleanup phụ thuộc GC và event loop.",
  },
  diagrams: [
    {
      src: "content/svg/py-async-iterators-protocol-aclosing.svg",
      caption: "async for gọi __aiter__ một lần rồi await __anext__ mỗi vòng tới StopAsyncIteration, và chỉ aclosing() làm cleanup chạy ngay khi break.",
      source: "https://docs.python.org/3/reference/datamodel.html#asynchronous-iterators",
    },
  ],
  table: {
    head: ["Đồng bộ", "Bất đồng bộ", "Ghi chú"],
    rows: [
      ["`__iter__`, `__next__`", "`__aiter__`, `__anext__`", "`__anext__` trả awaitable"],
      ["`StopIteration`", "`StopAsyncIteration`", "Báo hết phần tử"],
      {
        cells: ["`iter()`, `next(it, default)`", "`aiter()`, `await anext(it, default)`", "Hai built-in có từ 3.10"],
        why: "`anext` có `default` thì trả `default` khi cạn, không có thì ném `StopAsyncIteration`; `aiter` không có dạng hai tham số như `iter` (https://docs.python.org/3/library/functions.html#anext).",
      },
      {
        cells: ["`close()`, `contextlib.closing`", "`await aclose()`, `contextlib.aclosing`", "`aclosing` có từ 3.10"],
        why: "`aclose()` trả awaitable ném `GeneratorExit` vào generator, nên cần event loop để chạy (https://peps.python.org/pep-0525/).",
      },
      {
        cells: ["`yield from`", "Không có", "Ghép generator con bằng `async for`"],
        why: "PEP 525 không hỗ trợ `yield from` trong async generator vì phải thiết kế lại phần cài đặt generator; `return` kèm giá trị là `SyntaxError` (https://peps.python.org/pep-0525/).",
      },
      {
        cells: ["`[x for x in it]`", "`[x async for x in ait]`", "Async comprehension, chỉ dùng trong `async def`"],
        why: "Async comprehension có từ 3.6 (https://peps.python.org/pep-0530/).",
      },
    ],
  },
  points: [
    {
      t: "**`__aiter__` trả thẳng async iterator**, không phải coroutine; trả thứ khác thì `TypeError`.",
      why: "Trước 3.7, `__aiter__` được phép trả awaitable; từ 3.7 thì không (https://docs.python.org/3/reference/datamodel.html#asynchronous-iterators). Vì vậy viết `def __aiter__`, chỉ `__anext__` là `async def`.",
    },
    {
      t: "**Không lặp bằng `for` thường**: `for x in agen()` với async generator ném `TypeError: 'async_generator' object is not iterable`.",
      why: "Async generator chỉ có `__aiter__`, không có `__iter__`. Chạy thử trên CPython 3.14: thông báo lỗi như trên.",
    },
    {
      t: "**`break` không đóng generator ngay**: `finally` chỉ chạy khi generator bị finalize, không biết trước lúc nào.",
      why: "`aclosing()` cho cleanup xác định khi thoát sớm bằng `break` hoặc exception, và chạy cleanup trong cùng context với các lần lặp (https://docs.python.org/3/library/contextlib.html#contextlib.aclosing). Chạy thử: `close A` in ra sau `sau break`, ở lần await kế tiếp.",
    },
    {
      t: "**`asyncio.run()` tự finalize async generator còn mở** trước khi đóng loop.",
      why: "Tự quản lý loop bằng `run_forever()` thì phải tự gọi `loop.shutdown_asyncgens()` trước `loop.close()` (https://docs.python.org/3/library/asyncio-runner.html, https://docs.python.org/3/library/asyncio-eventloop.html).",
    },
    {
      t: "**`async for` lấy phần tử tuần tự**: phần tử sau chỉ được hỏi khi thân vòng lặp xong phần tử trước.",
      why: "Mỗi vòng `async for` await đúng một lần `__anext__`. Muốn tải nhiều trang cùng lúc thì tạo nhiều Task; xem asyncio: Event Loop, Task, TaskGroup.",
    },
  ],
  sections: [
    {
      title: "Một vòng async for",
      flow: true,
      points: [
        {
          t: "**Lấy async iterator** — `async for` gọi `__aiter__` một lần; đó là `def` thường, trả thẳng iterator.",
          why: "Từ 3.7 `__aiter__` không được trả awaitable (https://docs.python.org/3/reference/datamodel.html#asynchronous-iterators). Trả thứ khác thì `TypeError`.",
        },
        {
          t: "**Await `__anext__` mỗi vòng** — generator chạy tới `yield` kế tiếp, được phép chờ I/O giữa chừng.",
          why: "`__anext__` phải trả awaitable nên mỗi bước lặp được phép chờ I/O (https://docs.python.org/3/reference/datamodel.html#asynchronous-iterators).",
        },
        {
          t: "**Thân vòng lặp chạy** — xong thân mới hỏi phần tử sau, nên `async for` lấy tuần tự.",
          why: "Mỗi vòng `async for` await đúng một lần `__anext__`. Muốn tải nhiều trang cùng lúc thì tạo nhiều Task.",
        },
        {
          t: "**Hết thì `StopAsyncIteration`** — `async for` bắt nó và thoát vòng; thoát sớm bằng `break` thì bọc `aclosing()`.",
          why: "`break` không đóng generator ngay: `finally` chỉ chạy khi generator bị finalize. `aclosing()` gọi `aclose()` khi rời khối nên cleanup xác định (https://docs.python.org/3/library/contextlib.html#contextlib.aclosing).",
        },
      ],
    },
    {
      title: "Class async iterator, async generator, aclosing",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "from contextlib import aclosing",
          "",
          "class Pages:",
          "    def __init__(self, n):",
          "        self.n, self.i = n, 0",
          ["    def __aiter__(self):", "`def` thường, trả chính nó."],
          "        return self",
          "    async def __anext__(self):",
          "        if self.i >= self.n:",
          "            raise StopAsyncIteration",
          ["        await asyncio.sleep(0)", "Chỗ gọi API lấy trang kế."],
          "        self.i += 1",
          "        return self.i",
          "",
          "async def rows(n, tag=\"r\"):",
          ["    print(\"open\", tag)", "Mở cursor, connection."],
          "    try:",
          "        for i in range(n):",
          "            await asyncio.sleep(0)",
          "            yield i",
          "    finally:",
          "        print(\"close\", tag)",
          "",
          "async def main():",
          ["    print([p async for p in Pages(3)])", "→ `[1, 2, 3]`."],
          "    it = aiter(rows(2))",
          ["    print(await anext(it), await anext(it), await anext(it, \"hết\"))", "→ in `open r`, `close r` rồi `0 1 hết`."],
          "",
          "    async for r in rows(5, \"A\"):",
          "        if r == 1:",
          "            break",
          ["    print(\"sau break\")", "→ `open A`, `sau break`: chưa có `close A`."],
          "",
          "    async with aclosing(rows(5, \"B\")) as rs:",
          "        async for r in rs:",
          "            if r == 1:",
          "                break",
          ["    print(\"sau aclosing\")", "→ `open B`, `close A`, `close B`, `sau aclosing`."],
          "",
          "    try:",
          "        for x in rows(1):",
          "            pass",
          "    except TypeError as e:",
          ["        print(e)", "→ `'async_generator' object is not iterable`."],
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Async generator giữ connection hoặc cursor thì luôn dùng `async with aclosing(gen) as g: async for ...`.",
  ],
  cards: [
    ["`__aiter__` có được là `async def` không?", "Không. Từ 3.7 `__aiter__` phải trả thẳng async iterator; chỉ `__anext__` trả awaitable."],
    ["`break` khỏi `async for` trên async generator thì `finally` chạy khi nào?", "Khi generator bị finalize, không xác định. Bọc `aclosing()` để chạy ngay khi rời khối."],
    ["Async generator có `yield from` và `return x` không?", "Không. Ghép generator con bằng `async for ... yield`; `return x` là `SyntaxError`."],
  ],
});
