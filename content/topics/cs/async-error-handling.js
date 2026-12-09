BK.topic({
  id: "async-error-handling",
  track: "cs",
  section: "cs-async",
  title: "Async Error Handling",
  goal: "Không để exception bị nuốt hay unhandled rejection làm chết process",
  needs: ["async-callback-promise-await"],
  tldr: {
    t: "Trong code async, exception đi theo **Future/Promise**, không theo call stack. Không ai `await` thì lỗi bị nuốt (Python) hoặc thành **unhandled rejection** làm chết process (Node.js).",
    why: "Lúc việc lỗi, hàm tạo ra nó đã trả về từ lâu; `try/catch` quanh lời gọi không còn trên stack. Chỉ chỗ `await` mới nhận được lỗi.",
  },
  story: {
    problem: "Gửi email bằng `create_task` rồi quên; SMTP lỗi cả tuần, log chỉ có một dòng cảnh báo lúc GC.",
    idea: "Mọi việc tạo ra phải có chủ: được `await`, nằm trong TaskGroup, hoặc có callback ghi lỗi.",
    tradeoff: "Phải viết thêm handler ở mỗi chỗ fire-and-forget, và quyết định lỗi nào đáng làm chết process.",
  },
  diagrams: [
    {
      src: "content/svg/async-error-handling-where-error-goes.svg",
      caption: "Exception được cất trong Task hay Promise và chỉ ném lại ở chỗ `await`, nên việc không ai chờ thì lỗi bị nuốt (Python) hoặc làm chết process (Node.js).",
      source: "https://docs.python.org/3/library/asyncio-dev.html",
    },
  ],
  table: {
    head: ["Runtime", "Lỗi không ai nhận thì", "Lưới cuối cùng"],
    rows: [
      {
        cells: ["Node.js", "Unhandled rejection: mặc định ném thành uncaught exception", "`process.on('unhandledRejection')`"],
        why: "Từ v15 chế độ mặc định là `throw`: không có hook thì rejection thành uncaught exception (https://nodejs.org/api/cli.html). Đổi bằng `--unhandled-rejections`.",
      },
      {
        cells: ["Python asyncio", "Log `Task exception was never retrieved` lúc GC", "`loop.set_exception_handler()`"],
        why: "Không bật debug mode thì log không chỉ ra task được tạo ở đâu (https://docs.python.org/3/library/asyncio-dev.html).",
      },
      {
        cells: ["Java `CompletableFuture`", "Exception nằm im trong future", "`exceptionally`, `handle`, `whenComplete`"],
        why: "`handle` nhận cả kết quả lẫn exception; `whenComplete` chỉ quan sát, để lỗi đi tiếp (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html).",
      },
      {
        cells: ["Go", "Panic trong goroutine làm chết cả chương trình", "`recover` trong `defer` của chính goroutine đó"],
        why: "Panic chạy hết `defer` lên tới hàm đầu của goroutine rồi kết thúc chương trình (https://go.dev/ref/spec). Goroutine cha không bắt hộ được.",
      },
    ],
  },
  points: [
    {
      t: "**`try/catch` chỉ bắt được Promise có `await` bên trong khối.** Gọi hàm async không `await` thì lỗi thoát ra ngoài.",
      why: "Không `await` thì khối `try` kết thúc trước khi Promise reject.",
    },
    {
      t: "**Node.js: đừng chạy tiếp sau `uncaughtException`.** Dọn tài nguyên đồng bộ rồi thoát, để process manager khởi động lại.",
      why: "Trạng thái có thể đã hỏng giữa chừng; tài liệu Node.js nói chạy tiếp là không an toàn (https://nodejs.org/api/process.html).",
    },
    {
      t: "**Việc fire-and-forget phải có chủ**: giữ tham chiếu tới nó và gắn callback ghi lỗi khi xong.",
      why: "Không ai đọc kết quả thì lỗi chỉ còn là một dòng log, hoặc mất hẳn. Python còn có bẫy weak reference: xem asyncio: Event Loop, Task, TaskGroup.",
    },
    {
      t: "**Nhiều việc cùng lỗi thì gom lỗi lại**, không chỉ giữ lỗi đầu. Python 3.11+ gom vào `ExceptionGroup`.",
      why: "Python chỉ lan truyền một exception mỗi lúc; group cho biết **tất cả** việc nào lỗi (https://peps.python.org/pep-0654/). Cú pháp `except*` với `TaskGroup`: xem asyncio: Event Loop, Task, TaskGroup.",
    },
    "**Không nuốt `CancelledError`**: dọn dẹp rồi `raise` lại; xem Cancellation, Timeout & Deadline.",
    {
      t: "**Bật debug mode khi phát triển**: `PYTHONASYNCIODEBUG=1` hoặc `asyncio.run(main(), debug=True)`.",
      why: "Debug mode in thêm nơi tạo task có lỗi bị bỏ quên và cảnh báo coroutine chưa bao giờ được `await` (https://docs.python.org/3/library/asyncio-dev.html).",
    },
    {
      t: "**Ghi lỗi một lần, ở tầng biết ngữ cảnh.** Tầng dưới thêm thông tin rồi ném tiếp; tầng trên cùng ghi log và trả lỗi.",
      why: "Log ở mọi tầng làm một lỗi thành năm dòng log, khó đếm và khó tìm gốc.",
    },
  ],
  sections: [
    {
      title: "Exception đi đâu trong code async",
      flow: true,
      points: [
        {
          t: "**Coroutine ném lỗi** khi hàm tạo ra nó đã trả về từ lâu.",
          why: "`try/catch` quanh lời gọi tạo việc đã chạy xong trước khi lỗi xảy ra. Vì vậy call stack lúc lỗi không còn chứa code xử lý lỗi của bạn.",
        },
        {
          t: "**Lỗi được cất** trong Task hoặc Promise như một kết quả.",
          why: "Future giữ hoặc giá trị, hoặc exception. Lỗi nằm im ở đó cho tới khi có ai đọc kết quả.",
        },
        {
          t: "**Chỗ `await` ném lại lỗi**, nên `try/except` quanh `await` bắt được.",
          why: "Đây là chỗ duy nhất lỗi quay về luồng code của bạn. `await` nhiều việc cùng lúc thì dùng `TaskGroup` để nhận mọi lỗi trong một `ExceptionGroup` (https://peps.python.org/pep-0654/).",
        },
        {
          t: "**Không ai `await`**: Python chỉ log lúc GC, Node.js biến thành uncaught exception và thoát.",
          why: "Python log `Task exception was never retrieved` và không chỉ nơi tạo task nếu chưa bật debug mode (https://docs.python.org/3/library/asyncio-dev.html). Node.js từ v15 mặc định ném unhandled rejection thành uncaught exception (https://nodejs.org/api/cli.html).",
        },
      ],
    },
    {
      title: "Python: fire-and-forget có chủ và gom lỗi từ TaskGroup",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          ["background = set()", "Giữ tham chiếu mạnh, để Task không bị GC giữa chừng."],
          "errors = []",
          "",
          "def fire_and_forget(coro):",
          "    task = asyncio.create_task(coro)",
          "    background.add(task)",
          "    def done(t):",
          "        background.discard(t)",
          ["        if not t.cancelled() and t.exception() is not None:", "Đọc exception ở đây nên không còn log \"never retrieved\"."],
          "            errors.append(repr(t.exception()))",
          "    task.add_done_callback(done)",
          "",
          "async def send_email(to, fail):",
          "    await asyncio.sleep(0.01)",
          "    if fail: raise ConnectionError(f\"SMTP lỗi: {to}\")",
          "",
          "async def main():",
          "    fire_and_forget(send_email(\"a@x\", fail=True))",
          "    await asyncio.sleep(0.05)",
          "    assert errors and \"SMTP\" in errors[0]",
          "",
          "    try:",
          "        async with asyncio.TaskGroup() as tg:",
          "            tg.create_task(send_email(\"b@x\", fail=True))",
          "            tg.create_task(send_email(\"c@x\", fail=False))",
          ["            tg.create_task(asyncio.sleep(1))", "Bị huỷ khi việc đầu tiên lỗi."],
          ["    except* ConnectionError as eg:", "`except*` bắt phần `ConnectionError` trong ExceptionGroup."],
          "        assert len(eg.exceptions) == 1",
          "        print(\"ok\", errors[0], \"|\", eg.exceptions[0])",
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"exception trong task không ai await đi đâu?\" thì trả lời theo runtime: Python ghi log lúc GC, Node.js làm chết process.",
    "Review code async thì tìm mọi `create_task`, `.then` không `.catch`, và goroutine không `recover`: mỗi chỗ phải có chủ nhận lỗi.",
  ],
  cards: [
    ["Vì sao process Node.js chết vì unhandled rejection?", "Từ v15 chế độ mặc định là `throw`: rejection không có handler thành uncaught exception."],
    ["Python Task lỗi mà không ai `await` thì sao?", "Exception bị giữ trong Task; lúc GC asyncio log `Task exception was never retrieved`."],
    ["Panic trong goroutine con có bắt được ở goroutine cha không?", "Không. Chỉ `recover` trong `defer` của chính goroutine đó; không thì cả chương trình dừng."],
  ],
});
