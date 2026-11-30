// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); log in ra lấy từ lần chạy đó.
// Ranh giới: weak reference của task, cảnh báo "never awaited", gather/TaskGroup ở py-asyncio; bảng đưa việc
// blocking đi đâu ở async-blocking-in-loop. Bài này dạy cách thấy lỗi và các bẫy còn lại.
BK.topic({
  id: "py-asyncio-pitfalls",
  track: "py",
  section: "py-concurrency",
  title: "asyncio Pitfalls & Debug Mode",
  goal: "Tìm lời gọi blocking, task lỗi bị bỏ và thread pool đầy trong code asyncio bằng debug mode",
  needs: ["py-asyncio", "async-blocking-in-loop"],
  tldr: {
    t: "Lỗi asyncio thường **im lặng**: một lời gọi blocking làm chậm mọi request, task lỗi không ai `await` chỉ hiện log khi bị dọn. **Debug mode** chỉ thẳng chỗ hỏng.",
    why: "Debug mode log mọi callback chạy quá 100 ms và ghi traceback nơi task được tạo (https://docs.python.org/3/library/asyncio-dev.html).",
  },
  story: {
    problem: "p99 mọi endpoint tăng 300 ms mà không có exception: một thư viện đồng bộ được gọi trong `async def`.",
    idea: "Bật debug mode ở staging; loop log callback chậm kèm tên coroutine và dòng tạo task.",
    tradeoff: "Debug mode tốn thêm CPU và log nên chỉ bật ở dev, test, staging.",
  },
  table: {
    head: ["Triệu chứng", "Nguyên nhân", "Sửa"],
    rows: [
      {
        cells: ["Mọi request chậm cùng lúc", "Hàm blocking trong `async def`", "`to_thread` hoặc thư viện async"],
        why: "Debug mode in `Executing <Task ... handler()> took 0.301 seconds` ở logger `asyncio` (đo trên 3.14.6). Đưa việc đi đâu xem bài Đừng chặn event loop.",
      },
      {
        cells: ["Log `Task exception was never retrieved`", "Task lỗi không ai `await`", "`await` nó hoặc tạo trong `TaskGroup`"],
        why: "Exception không ai nhận chỉ được log khi Future bị GC (https://docs.python.org/3/library/asyncio-dev.html). Có thể muộn hoặc không bao giờ.",
      },
      {
        cells: ["`to_thread` chậm dần khi tải cao", "Default executor hết thread", "Executor riêng cho việc nặng"],
        why: "Pool mặc định có `min(32, process_cpu_count() + 4)` thread (https://docs.python.org/3/library/concurrent.futures.html). `getaddrinfo` cũng dùng pool này nên DNS chậm theo (https://docs.python.org/3/library/asyncio-eventloop.html).",
      },
      {
        cells: ["`RuntimeError`: `asyncio.run()` trong loop đang chạy", "Gọi `asyncio.run` bên trong loop", "`await` thẳng coroutine"],
        why: "`asyncio.run` tạo loop mới nên không chạy được khi thread đã có loop (https://docs.python.org/3/library/asyncio-runner.html). Hay gặp trong Jupyter hoặc handler async của framework.",
      },
      {
        cells: ["Hỏng ngẫu nhiên khi gọi từ thread khác", "API của loop không thread-safe", "`run_coroutine_threadsafe`, `call_soon_threadsafe`"],
        why: "Debug mode ném exception khi API không thread-safe như `call_soon` bị gọi từ thread khác (https://docs.python.org/3/library/asyncio-dev.html).",
      },
    ],
  },
  points: [
    {
      t: "Bật debug mode: `asyncio.run(main(), debug=True)`, `PYTHONASYNCIODEBUG=1`, `python -X dev`, hoặc `loop.set_debug(True)`.",
      why: "Bốn cách này nằm trong docs (https://docs.python.org/3/library/asyncio-dev.html). Log ra qua `logging`, nên app phải cấu hình logging để thấy.",
    },
    "`loop.slow_callback_duration` mặc định 0,1 s; hạ xuống để bắt chỗ chặn ngắn hơn (https://docs.python.org/3/library/asyncio-eventloop.html).",
    {
      t: "**`timeout()` không cắt được hàm blocking**: việc huỷ chỉ xảy ra ở `await`, nên `time.sleep(5)` trong khối vẫn chạy đủ 5 giây.",
      why: "Loop không giành lại được thread đang chạy code đồng bộ; nó chỉ ném `CancelledError` vào coroutine ở lần chạy kế tiếp của event loop (https://docs.python.org/3/library/asyncio-task.html).",
    },
    {
      t: "**Huỷ `to_thread` không dừng thread**: task nhận `TimeoutError` ngay, nhưng hàm trong thread vẫn chạy tới xong.",
      why: "Future của executor không huỷ được khi đang chạy, `cancel()` trả `False` (https://docs.python.org/3/library/concurrent.futures.html). Hàm dài phải tự kiểm một cờ dừng.",
    },
    {
      t: "Debug mode thêm traceback nơi tạo coroutine vào cảnh báo `never awaited`; bật `tracemalloc` để có thêm dòng cấp phát.",
      why: "Không có debug mode thì cảnh báo chỉ nói tên coroutine, không nói ai gọi (https://docs.python.org/3/library/asyncio-dev.html).",
    },
    "Task nền trong production: `t.add_done_callback(cb)` với `cb` đọc `t.exception()` và log ngay khi task xong, không chờ GC (https://docs.python.org/3/library/asyncio-task.html).",
  ],
  sections: [
    {
      title: "Debug mode bắt lời gọi blocking",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "import logging",
          "import time",
          "",
          ["logging.basicConfig(format=\"%(levelname)s %(name)s: %(message)s\")", "Không cấu hình logging thì vẫn in WARNING ra stderr, nhưng thiếu tên logger."],
          "",
          "async def handler():",
          ["    time.sleep(0.3)", "Blocking: giữ cả loop 0,3 s."],
          "",
          "async def fixed():",
          ["    await asyncio.to_thread(time.sleep, 0.3)", "Chạy trong thread của default executor, loop rảnh."],
          "",
          "async def main():",
          ["    asyncio.get_running_loop().slow_callback_duration = 0.2", "Ngưỡng mặc định 0,1 s."],
          ["    await asyncio.create_task(handler())", "`WARNING asyncio: Executing <Task finished name='Task-2' coro=<handler() ...> took 0.301 seconds`."],
          ["    await asyncio.create_task(fixed())", "Không có log."],
          "",
          "asyncio.run(main(), debug=True)",
        ],
      },
    },
    {
      title: "Task lỗi không ai await",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "import gc",
          "",
          "async def bad():",
          "    raise ValueError(\"mất dấu\")",
          "",
          "async def main():",
          ["    asyncio.create_task(bad())", "Không giữ, không `await`: lỗi không lên tới `main`."],
          "    await asyncio.sleep(0.1)",
          ["    gc.collect()", "Log chỉ hiện khi task bị dọn: `Task exception was never retrieved`."],
          ["    print(\"main vẫn chạy tiếp\")", "Với `debug=True` log có thêm `source_traceback` trỏ tới dòng `create_task`."],
          "",
          "asyncio.run(main(), debug=True)",
        ],
      },
    },
    {
      title: "Huỷ to_thread không dừng thread",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "import time",
          "",
          "done = []",
          "",
          "def work():",
          "    time.sleep(0.5)",
          "    done.append(\"thread xong\")",
          "",
          "async def main():",
          "    try:",
          "        async with asyncio.timeout(0.1):",
          "            await asyncio.to_thread(work)",
          "    except TimeoutError:",
          ["        print(\"timeout:\", done)", "`timeout: []` sau 0,1 s."],
          "    await asyncio.sleep(0.6)",
          ["    print(\"sau 0,6 s:\", done)", "`sau 0,6 s: ['thread xong']`: thread vẫn chạy hết."],
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Service async chậm không rõ lý do: bật debug mode ở staging, chuyển lời gọi chậm ra thread hoặc thư viện async.",
      why: "Debug mode log mọi callback chạy quá ngưỡng `slow_callback_duration` (mặc định 100 ms); log đó chỉ ra lời gọi blocking đang giữ event loop (https://docs.python.org/3/library/asyncio-dev.html).",
    },
    {
      t: "`create_task` rồi quên: task có thể bị GC, nên dùng `TaskGroup` hoặc giữ tham chiếu.",
      why: "Event loop chỉ giữ weak reference tới task, nên task không ai trỏ tới có thể bị dọn bất cứ lúc nào, kể cả trước khi xong (https://docs.python.org/3/library/asyncio-task.html). `TaskGroup` giữ strong reference tới từng task.",
    },
  ],
  cards: [
    ["`requests.get` trong `async def` gây gì?", "Giữ thread của loop tới khi có response; mọi task khác đứng chờ. Debug mode log nó là callback chậm."],
    ["Bọc hàm blocking bằng `asyncio.timeout` có cắt được không?", "Không. Huỷ chỉ xảy ra ở `await`; hàm đồng bộ chạy đủ rồi timeout mới có hiệu lực."],
    ["Bật debug mode bằng những cách nào?", "`asyncio.run(debug=True)`, `PYTHONASYNCIODEBUG=1`, `python -X dev`, `loop.set_debug(True)`."],
  ],
});
