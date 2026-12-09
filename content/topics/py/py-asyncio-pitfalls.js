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
  diagrams: [
    {
      src: "content/svg/py-asyncio-pitfalls-blocking-loop.svg",
      caption: "`time.sleep` trong `async def` giữ cả event loop 0,3 s và bị debug mode log, còn `to_thread` đẩy việc sang default executor để loop rảnh.",
      source: "https://docs.python.org/3/library/asyncio-dev.html",
    },
  ],
  table: {
    head: ["Triệu chứng", "Nguyên nhân", "Sửa"],
    rows: [
      {
        cells: ["Mọi request chậm cùng lúc", "Hàm blocking trong `async def`", "`to_thread` hoặc thư viện async"],
        why: "Hàm blocking giữ luôn thread của event loop, nên mọi task khác phải đứng chờ nó xong. Cách đưa việc này sang thread, process hoặc thay bằng thư viện async: xem bài Đừng chặn event loop.",
      },
      {
        cells: ["Log `Task exception was never retrieved`", "Task lỗi không ai `await`", "`await` nó hoặc tạo trong `TaskGroup`"],
        why: "Exception không ai nhận chỉ được log khi Future bị GC (https://docs.python.org/3/library/asyncio-dev.html). Có thể muộn hoặc không bao giờ. Gắn `add_done_callback` để log ngay: xem Async Error Handling.",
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
      why: "Bốn cách cùng bật một debug mode, chỉ khác chỗ đặt: trong code, biến môi trường hay cờ dòng lệnh (https://docs.python.org/3/library/asyncio-dev.html).",
    },
    {
      t: "**`timeout()` không cắt được hàm blocking**: việc huỷ chỉ xảy ra ở `await`, nên `time.sleep(5)` trong khối vẫn chạy đủ 5 giây.",
      why: "Loop không giành lại được thread đang chạy code đồng bộ. Huỷ chỉ là ném `CancelledError` vào coroutine ở lần nó chạy lại trên event loop, tức là sau khi hàm đồng bộ đã chạy xong (https://docs.python.org/3/library/asyncio-task.html).",
    },
    {
      t: "**Huỷ `to_thread` không dừng thread**: task nhận `TimeoutError` ngay, nhưng hàm trong thread vẫn chạy tới xong.",
      why: "Future của executor không huỷ được khi đang chạy, `cancel()` trả `False` (https://docs.python.org/3/library/concurrent.futures.html). Hàm dài phải tự kiểm một cờ dừng.",
    },
    {
      t: "Debug mode thêm traceback nơi tạo coroutine vào cảnh báo `never awaited`; bật `tracemalloc` để có thêm dòng cấp phát.",
      why: "Không có debug mode thì cảnh báo chỉ nói tên coroutine, không nói ai gọi (https://docs.python.org/3/library/asyncio-dev.html).",
    },
  ],
  sections: [
    {
      title: "Một lời gọi blocking làm chậm cả loop",
      flow: true,
      points: [
        {
          t: "**Code đồng bộ chiếm loop** — `time.sleep(0.3)` trong `async def` chạy thẳng trên thread của event loop.",
          why: "Loop không giành lại được thread đang chạy code đồng bộ (https://docs.python.org/3/library/asyncio-task.html).",
        },
        {
          t: "**Task khác phải chờ** — request đã sẵn sàng cũng chỉ chạy sau 0,3 s, nên mọi endpoint chậm cùng lúc.",
          why: "Không có exception nào, chỉ p99 tăng. Vì vậy lỗi này khó thấy nếu chỉ nhìn log lỗi.",
        },
        {
          t: "**Debug mode chỉ chỗ hỏng** — callback chạy quá `slow_callback_duration` bị log `took 0.301 seconds` kèm tên coroutine.",
          why: "Ngưỡng `loop.slow_callback_duration` mặc định 0,1 s, hạ xuống để bắt chỗ chặn ngắn hơn (https://docs.python.org/3/library/asyncio-eventloop.html). Log đi qua logger `asyncio`, nên app phải cấu hình logging mới thấy (https://docs.python.org/3/library/asyncio-dev.html).",
        },
        {
          t: "**`to_thread` giải phóng loop** — hàm blocking chạy trong thread của default executor, loop rảnh cho task khác.",
          why: "`to_thread` chạy hàm trong thread riêng rồi await kết quả, nên loop chỉ chờ chứ không chạy hàm (https://docs.python.org/3/library/asyncio-task.html). Pool này có số thread giới hạn và dùng chung cho mọi lời gọi `to_thread`, nên việc nặng có thể làm nó nghẽn: xem dòng \"`to_thread` chậm dần\" trong bảng triệu chứng.",
        },
      ],
    },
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
    "Service async chậm không rõ lý do: bật debug mode ở staging, chuyển lời gọi chậm ra thread hoặc thư viện async.",
  ],
  cards: [
    ["`requests.get` trong `async def` gây gì?", "Giữ thread của loop tới khi có response; mọi task khác đứng chờ. Debug mode log nó là callback chậm."],
    ["Bọc hàm blocking bằng `asyncio.timeout` có cắt được không?", "Không. Huỷ chỉ xảy ra ở `await`; hàm đồng bộ chạy đủ rồi timeout mới có hiệu lực."],
    ["Vì sao `to_thread` chậm dần khi tải cao?", "Default executor chỉ có `min(32, process_cpu_count() + 4)` thread, dùng chung cả cho DNS; hết thread thì việc mới xếp hàng."],
  ],
});
