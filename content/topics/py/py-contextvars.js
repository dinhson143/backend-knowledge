// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows).
// Ranh giới: context qua thread pool, queue, service khác và so với Node, Java ở context-propagation (nhánh sd).
// Bài này chỉ dạy API contextvars và quy tắc kế thừa riêng của Python.
BK.topic({
  id: "py-contextvars",
  track: "py",
  section: "py-concurrency",
  title: "contextvars: ContextVar & Context",
  goal: "Giữ request id, user theo từng task asyncio bằng ContextVar mà không rò sang request khác",
  needs: ["py-asyncio", "context-propagation"],
  tldr: {
    t: "`ContextVar` giữ giá trị theo **context** hiện tại thay vì theo thread. Mỗi Task asyncio chạy trong **bản copy** context lúc tạo, nên task con `set` không làm đổi giá trị của cha.",
    why: "`create_task` không truyền `context` thì Task copy context hiện tại rồi chạy coroutine trong bản copy (https://docs.python.org/3/library/asyncio-task.html#asyncio.Task). Một event loop chạy nhiều request trên cùng một thread, nên `threading.local` không tách được hai request; `ContextVar` thì tách được.",
  },
  story: {
    problem: "Biến global `current_user` bị request B ghi đè khi request A đang `await`, log và kiểm quyền dùng nhầm user.",
    idea: "Đặt user vào `ContextVar`: mỗi Task thấy giá trị của request mình, `await` không làm lẫn.",
    tradeoff: "Giá trị chỉ copy nông và chỉ đi theo Task; thread mới, `executor.submit` phải tự copy context.",
  },
  diagrams: [
    {
      src: "content/svg/py-contextvars-task-copy.svg",
      caption: "Request A chạy trong Task riêng: middleware set, await giữ nguyên context, Task con nhận bản copy, reset trong finally; request B cùng thread nhưng khác context.",
      source: "https://docs.python.org/3/library/asyncio-task.html#asyncio.Task",
    },
  ],
  table: {
    head: ["API", "Làm gì", "Lưu ý"],
    rows: [
      {
        cells: ["`ContextVar(\"name\", default=...)`", "Khai báo biến context, tạo một lần ở cấp module.", "Tạo trong closure thì không được thu gom."],
        why: "Docs dặn tạo ở cấp module, không tạo trong closure, vì `Context` giữ tham chiếu mạnh tới biến nên biến không được garbage collect (https://docs.python.org/3/library/contextvars.html).",
      },
      {
        cells: ["`var.get()`", "Đọc giá trị trong context hiện tại.", "Chưa set và không có default thì ném `LookupError`."],
        why: "Thứ tự tra: giá trị đã set, rồi `default` truyền vào `get()`, rồi `default` lúc khai báo; không có cái nào thì `LookupError` (https://docs.python.org/3/library/contextvars.html).",
      },
      {
        cells: ["`var.set(v)`", "Ghi giá trị, trả `Token` để hoàn tác.", "Chỉ đổi context hiện tại, không đổi context khác."],
      },
      {
        cells: ["`var.reset(token)`", "Trả biến về giá trị trước lần `set` tạo token.", "Token dùng một lần; từ 3.14 dùng được `with var.set(v):`."],
        why: "Docs: một token không reset được hai lần (https://docs.python.org/3/library/contextvars.html). Đo trên 3.14.6: dùng lại token ném `RuntimeError`; token tạo trong Task khác ném `ValueError` \"created in a different Context\".",
      },
      {
        cells: ["`copy_context()`", "Chụp bản copy context hiện tại.", "O(1), không phụ thuộc số biến."],
        why: "Docs ghi rõ độ phức tạp O(1) (https://docs.python.org/3/library/contextvars.html). PEP 567 dựng `Context` trên mapping bất biến (HAMT) nên copy không phải chép từng biến (https://peps.python.org/pep-0567/).",
      },
      {
        cells: ["`ctx.run(fn, ...)`", "Chạy `fn` trong `ctx`; `set` bên trong ở lại `ctx`.", "Vào một `ctx` đang chạy thì ném `RuntimeError`."],
        why: "Vào context đã được vào, kể cả ở thread khác, ném `RuntimeError`; thoát ra rồi thì vào lại được từ bất kỳ thread nào (https://docs.python.org/3/library/contextvars.html).",
      },
      {
        cells: ["`create_task(coro, context=ctx)`", "Cho Task chạy trong `ctx` có sẵn thay vì bản copy.", "Từ 3.11; nhiều Task dùng chung `ctx` thì thấy `set` của nhau."],
        why: "Tham số `context` thêm ở 3.11; không truyền thì Task tạo bản copy context hiện tại (https://docs.python.org/3/library/asyncio-task.html#asyncio.create_task). `Task.get_context()` từ 3.12 trả context của Task.",
      },
    ],
  },
  sections: [
    {
      title: "Giá trị đi qua một request asyncio",
      intro: "Bốn bước từ lúc middleware nhận request tới lúc trả response; đảo bước reset lên trước thì log cuối mất request id.",
      flow: true,
      points: [
        {
          t: "**Set ở biên vào** — middleware gọi `token = request_id.set(rid)` trước khi gọi handler.",
          why: "Giá trị chỉ thấy trong context hiện tại và các Task tạo ra sau đó. Hai request chạy trong hai Task khác nhau thì không thấy giá trị của nhau.",
        },
        {
          t: "**`await` giữ nguyên context** — coroutine được `await` chạy trong cùng context với coroutine gọi nó.",
          why: "`await` không tạo Task mới nên không copy; hàm con đọc được giá trị và `set` của nó cũng thấy ở hàm cha. Các API tạo Task như `create_task`, `TaskGroup.create_task`, `gather` với coroutine mới copy.",
        },
        {
          t: "**Task con nhận bản copy** — đọc được giá trị của cha, `set` trong task con không chảy ngược về cha.",
          why: "`set` trong task con chỉ đổi bản copy của nó, cha không thấy. Muốn trả kết quả từ task con về cha thì dùng giá trị return của task, không dùng `ContextVar`.",
        },
        {
          t: "**Reset trong `finally`** — `request_id.reset(token)` hoặc `with request_id.set(rid):` từ 3.14.",
          why: "Code chạy ngoài Task riêng, như callback đồng bộ hoặc thread tái dùng với `ctx.run`, có thể giữ giá trị cũ. Token dạng context manager thêm ở 3.14 (https://docs.python.org/3/library/contextvars.html).",
        },
      ],
    },
    {
      title: "Ví dụ: kế thừa, bản copy và bẫy giá trị mutable",
      code: {
        lang: "python",
        lines: [
          "import asyncio, contextvars",
          "",
          ["user = contextvars.ContextVar(\"user\")", "Tạo ở cấp module."],
          "tags = contextvars.ContextVar(\"tags\", default=None)",
          "",
          "try:",
          "    user.get()",
          "except LookupError:",
          ["    print(\"LookupError\")", "→ `LookupError`: chưa set, không có default."],
          ["print(user.get(\"anon\"))", "→ `anon`: default truyền lúc đọc."],
          "",
          "async def child():",
          "    user.set(\"bob\")",
          "    return user.get()",
          "",
          "async def main():",
          "    user.set(\"alice\")",
          ["    print(await asyncio.create_task(child()), user.get())", "→ `bob alice`: task con đổi bản copy của nó."],
          "",
          "    ctx = contextvars.copy_context()",
          "    ctx.run(user.set, \"carol\")",
          ["    print(ctx[user], user.get())", "→ `carol alice`: `set` trong `ctx.run` ở lại `ctx`."],
          "",
          "    tags.set([])",
          "    async def add():",
          ["        tags.get().append(\"x\")", "Sửa object, không gọi `set`."],
          "    await asyncio.create_task(add())",
          ["    print(tags.get())", "→ `['x']`: copy nông, list dùng chung."],
          "",
          "    token = user.set(\"dave\")",
          "    user.reset(token)",
          "    try:",
          "        user.reset(token)",
          "    except RuntimeError:",
          ["        print(\"token đã dùng\")", "→ `token đã dùng`."],
          "",
          ["asyncio.run(main())", "Đo trên CPython 3.14.6."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Giá trị mutable bị dùng chung** giữa cha và mọi task con; lưu giá trị bất biến hoặc `set` bản mới.",
          why: "Copy context chỉ chép tham chiếu, không chép object (đo trên 3.14.6 trong ví dụ trên). Muốn thêm tag thì `tags.set(tags.get() + [\"x\"])` để chỉ đổi context hiện tại.",
        },
        {
          t: "**Thread mới, `run_in_executor` và `executor.submit`** không mang context theo trên bản dựng mặc định; `asyncio.to_thread` thì có.",
          why: "Docs `to_thread` nói context hiện tại được truyền sang thread (https://docs.python.org/3/library/asyncio-task.html#asyncio.to_thread). Đo từng cách và cách bọc `copy_context().run`: xem Context Propagation qua Async và Thread. Từ 3.14, `Thread(context=...)` nhận context tường minh; không truyền thì cờ `sys.flags.thread_inherit_context` quyết định, cờ này bật sẵn trên bản free-threaded nên ở đó thread mới nhận bản copy (https://docs.python.org/3/library/threading.html).",
        },
        {
          t: "**`ContextVar` không thay cho tham số hàm**; chỉ dùng cho dữ liệu cắt ngang như request id, trace, locale.",
          why: "Giá trị ẩn trong context làm hàm khó test và khó đọc: chữ ký không cho biết hàm cần gì. Phần business logic nên nhận user hay tenant qua tham số.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"thread-local trong asyncio\": nói mọi request chạy chung một thread, nên dùng `ContextVar`, và mỗi Task giữ bản copy.",
    "Test middleware bằng hai request chạy đồng thời rồi kiểm mỗi response mang đúng request id của nó.",
  ],
  cards: [
    [
      "Task con gọi `var.set(\"x\")`, task cha thấy giá trị gì?",
      "Giá trị cũ. Task con chạy trong bản copy context lúc tạo, `set` chỉ đổi bản copy đó.",
    ],
    [
      "Vì sao `threading.local` không dùng được cho request id trong asyncio?",
      "Event loop chạy nhiều request xen kẽ trên cùng một thread, nên mọi request thấy chung một giá trị thread-local.",
    ],
    [
      "`ContextVar` chứa list, task con `append`, cha có thấy không?",
      "Có. Copy context chỉ chép tham chiếu, list là cùng một object; muốn tách thì `set` một list mới.",
    ],
  ],
});
