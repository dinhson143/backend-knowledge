BK.topic({
  id: "async-structured-concurrency",
  track: "cs",
  section: "cs-async",
  title: "Structured Concurrency",
  goal: "Dùng TaskGroup để việc con không chạy mồ côi",
  needs: ["async-cancellation-timeout"],
  tldr: {
    t: "**Structured concurrency**: việc con chỉ sống **trong khối** tạo ra nó. Thoát khối là mọi con đã xong; một con lỗi thì anh em bị huỷ, lỗi đi lên cha.",
    why: "Thời gian sống của việc khớp với cấu trúc code, như biến cục bộ khớp với khối `{}`. Không còn task mồ côi chạy sau khi request đã trả lời.",
  },
  story: {
    problem: "Handler gọi `findUser` và `fetchOrder` đồng thời; `findUser` lỗi, handler trả lỗi, `fetchOrder` vẫn chạy trong thread riêng.",
    idea: "Gom việc con vào một scope: chỉ đóng khi mọi con xong, tự huỷ phần còn lại khi một con lỗi.",
    tradeoff: "Việc thật sự cần sống lâu hơn request phải đưa vào scope dài hạn có chủ rõ ràng, không fire-and-forget được nữa.",
  },
  diagrams: [
    {
      src: "content/svg/async-structured-concurrency.svg",
      caption: "TaskGroup huỷ việc con còn lại khi một con lỗi và chỉ đóng khối khi mọi con xong, còn gather trả lỗi đầu tiên ngay và để việc kia chạy mồ côi.",
      source: "https://docs.python.org/3/library/asyncio-task.html",
    },
  ],
  table: {
    head: ["Runtime", "Scope", "Một con lỗi", "Ghi chú"],
    rows: [
      {
        cells: ["Python 3.11+", "`async with asyncio.TaskGroup()`", "Huỷ các con còn lại, ném `ExceptionGroup`", "Thay cho `gather` khi cần huỷ"],
        why: "Sau lỗi đầu tiên, group không nhận thêm task; chờ mọi con xong rồi gom lỗi (https://docs.python.org/3/library/asyncio-task.html). API, `except*` và so với `gather`: xem asyncio: Event Loop, Task, TaskGroup.",
      },
      {
        cells: ["Kotlin", "`coroutineScope { launch { … } }`", "Huỷ cả cây con", "Coroutine chỉ được tạo trong một `CoroutineScope`"],
        why: "Coroutine tạo thành cây cha con; cha chờ con, cha lỗi hay bị huỷ thì con bị huỷ đệ quy (https://kotlinlang.org/docs/coroutines-basics.html).",
      },
      {
        cells: ["Java", "`StructuredTaskScope.open()` + `fork` + `join`", "Huỷ phần còn lại, `join` ném lỗi", "Preview JDK 21–27; dự kiến chính thức ở JDK 28 (JEP 543)"],
        why: "JEP 533 (JDK 27) là lần preview thứ bảy (https://openjdk.org/jeps/533). JEP 543 dự kiến đưa API vào chính thức ở JDK 28 mà không đổi gì thêm; với bản JDK còn preview phải bật `--enable-preview` (https://openjdk.org/jeps/543). Thread mở scope là chủ, và `join` phải do chính thread đó gọi.",
      },
      {
        cells: ["Go", "`errgroup.WithContext(ctx)`", "Huỷ context chung; `Wait` trả lỗi đầu tiên", "Gói `golang.org/x/sync`, không phải stdlib"],
        why: "Group zero value không huỷ khi lỗi; phải dùng `WithContext`, và goroutine phải tự nghe `ctx.Done()` (https://pkg.go.dev/golang.org/x/sync/errgroup).",
      },
    ],
  },
  points: [
    {
      t: "**Ba bảo đảm**: cha không xong trước con; con lỗi thì anh em bị huỷ; cha bị huỷ thì mọi con bị huỷ.",
      why: "Thiếu bảo đảm đầu là thread leak: việc con chạy tiếp, giữ tài nguyên và có thể ghi đè kết quả mới (https://openjdk.org/jeps/533).",
    },
    {
      t: "**`gather`, `Promise.all` thiếu cấu trúc**: lỗi đầu tiên lên tới caller, các việc khác vẫn chạy.",
      why: "Tài liệu asyncio nói TaskGroup an toàn hơn `gather` vì nó huỷ các task còn lại, kể cả task con của task con (https://docs.python.org/3/library/asyncio-task.html).",
    },
    "**Scope chỉ gửi yêu cầu huỷ**: việc con không có điểm dừng thì chạy tới hết và scope phải chờ nó (xem Cancellation, Timeout & Deadline).",
    {
      t: "**Timeout bọc ngoài scope**: hết giờ thì huỷ cả nhóm, không chỉ một việc con.",
      why: "Một deadline cho cả cây việc, thay vì mỗi việc con một timeout riêng. Python viết `async with asyncio.timeout(2):` quanh `TaskGroup`, như khối code bên dưới.",
    },
    {
      t: "**Việc nền cần scope dài hạn**: một scope sống cùng app (lifespan, supervisor), đóng khi app tắt.",
      why: "Shutdown chỉ cần huỷ scope đó rồi chờ; không có task nào bị bỏ quên khi process dừng (`os-signals-shutdown`).",
    },
    {
      t: "**JavaScript chưa có scope dựng sẵn.** Tự ghép: một `AbortController` cho cả nhóm, `abort()` khi một việc lỗi.",
      why: "`AbortSignal.any([...])` gộp tín hiệu huỷ của cha với timeout riêng (`async-cancellation-timeout`).",
    },
  ],
  sections: [
    {
      title: "Python: một con lỗi, anh em bị huỷ, không task nào sót",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          "log = []",
          "",
          "async def find_user():",
          "    await asyncio.sleep(0.05)",
          "    raise LookupError(\"không có user\")",
          "",
          "async def fetch_order():",
          "    try:",
          "        await asyncio.sleep(1)",
          "        return \"order\"",
          "    except asyncio.CancelledError:",
          ["        log.append(\"fetch_order bị huỷ\")", "Dọn dẹp ở đây: trả kết nối, xoá file tạm."],
          "        raise",
          "",
          "async def handle():",
          ["    async with asyncio.timeout(2):", "Một deadline cho cả cây việc."],
          "        async with asyncio.TaskGroup() as tg:",
          "            user = tg.create_task(find_user())",
          "            order = tg.create_task(fetch_order())",
          ["    return user.result(), order.result()", "Tới đây thì mọi con đã xong và thành công."],
          "",
          "async def main():",
          "    try:",
          "        await handle()",
          "    except* LookupError as eg:",
          "        log.append(f\"lỗi: {eg.exceptions[0]}\")",
          ["    others = asyncio.all_tasks() - {asyncio.current_task()}", "Không còn task mồ côi nào."],
          "    assert not others, others",
          "    assert log == [\"fetch_order bị huỷ\", \"lỗi: không có user\"], log",
          "    print(\"ok\", log)",
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"fire-and-forget có vấn đề gì?\" thì nói: lỗi không ai nhận, không huỷ được, và vẫn chạy khi shutdown.",
    "Thiết kế handler gọi nhiều service đồng thời thì nêu: một scope, một deadline, lỗi đầu tiên huỷ phần còn lại.",
  ],
  cards: [
    ["Structured concurrency bảo đảm gì?", "Cha không xong trước con; con lỗi thì anh em bị huỷ; cha bị huỷ thì con bị huỷ."],
    ["Vì sao `gather` hay `Promise.all` chưa phải structured concurrency?", "Lỗi đầu tiên lên caller nhưng không huỷ việc khác, nên chúng chạy mồ côi sau khi caller đã trả lời."],
    ["Go dùng gì cho structured concurrency?", "`errgroup.WithContext`: lỗi đầu tiên huỷ context chung, `Wait` chờ mọi goroutine và trả lỗi đó."],
  ],
});
