BK.topic({
  id: "async-future-combinators",
  track: "cs",
  section: "cs-async",
  title: "Future Combinators",
  goal: "Gọi nhiều việc đồng thời và kiểm soát lỗi lan truyền",
  needs: ["async-callback-promise-await"],
  tldr: {
    t: "**Combinator** gộp nhiều Future/Promise: chờ tất cả, chờ cái xong đầu tiên, hay cái thành công đầu tiên. Câu hỏi chính: **một việc lỗi thì việc còn lại ra sao?**",
    why: "Hầu hết combinator chỉ ngừng **chờ**, không **huỷ** việc còn lại. Việc thua vẫn chạy, tốn kết nối và có thể ghi dữ liệu.",
  },
  story: {
    problem: "Trang chủ gọi 3 service bằng `Promise.all`; một service lỗi, trang trả 500 nhưng 2 lời gọi kia vẫn chạy hết.",
    idea: "Chọn combinator theo ý định: cần đủ, cần nhanh nhất, hay chấp nhận thiếu; rồi tự huỷ phần thừa.",
    tradeoff: "Huỷ đúng cần truyền signal/context xuống từng lời gọi, code dài hơn một dòng `all`.",
  },
  diagrams: [
    {
      src: "content/svg/async-future-combinators-outcomes.svg",
      caption: "Với cùng ba việc, mỗi combinator trả kết quả ở một thời điểm khác nhau, và chỉ TaskGroup huỷ việc còn lại khi có lỗi.",
      source: "https://docs.python.org/3/library/asyncio-task.html",
    },
  ],
  table: {
    head: ["Ý định", "JavaScript", "Python asyncio", "Java `CompletableFuture`"],
    rows: [
      {
        cells: ["Cần đủ, một lỗi là hỏng", "`Promise.all`", "`gather()`, `TaskGroup`", "`allOf(...)`"],
        why: "`all` reject khi một Promise reject (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise). `allOf` trả `CompletableFuture<Void>`; kết quả đọc từ từng future.",
      },
      {
        cells: ["Lấy đủ kết quả, kể cả lỗi", "`Promise.allSettled`", "`gather(return_exceptions=True)`", "`allOf` + `handle` từng cái"],
        why: "`return_exceptions=True` đặt exception vào list kết quả như giá trị thường (https://docs.python.org/3/library/asyncio-task.html).",
      },
      {
        cells: ["Cái đầu tiên xong, thành công hay lỗi", "`Promise.race`", "`wait(FIRST_COMPLETED)`", "`anyOf(...)`"],
        why: "`race` settle theo Promise settle đầu tiên, kể cả khi đó là lỗi.",
      },
      {
        cells: ["Cái đầu tiên thành công", "`Promise.any`", "Vòng `as_completed`, gặp thành công thì dừng", "Tự viết"],
        why: "`any` chỉ reject khi mọi Promise reject, với `AggregateError` chứa mọi lý do; input rỗng cũng reject.",
      },
      {
        cells: ["Xử lý theo thứ tự xong", "Tự viết", "`as_completed()`", "`thenAccept` trên từng future"],
        why: "`as_completed` không huỷ task còn lại khi timeout hay khi thoát vòng lặp (https://docs.python.org/3/library/asyncio-task.html).",
      },
    ],
  },
  points: [
    {
      t: "**`Promise.all` và `gather` không huỷ việc còn lại** khi một việc lỗi; `TaskGroup` (3.11+) thì huỷ.",
      why: "`gather` mặc định đẩy exception đầu tiên lên, các awaitable khác vẫn chạy (https://docs.python.org/3/library/asyncio-task.html). Chi tiết huỷ ở `async-structured-concurrency`.",
    },
    {
      t: "**Timeout bằng `race` chỉ bỏ chờ**, việc thua vẫn chạy tiếp.",
      why: "`Promise.race([fetch(url), sleep(2000)])` trả về sau 2 giây nhưng `fetch` không bị dừng, nên vẫn giữ kết nối và có thể ghi dữ liệu. Muốn dừng thật thì truyền `AbortSignal.timeout(ms)` vào `fetch` (`async-cancellation-timeout`).",
    },
    {
      t: "**`asyncio.wait` hết giờ không ném lỗi và không huỷ gì.**",
      why: "Việc chưa xong nằm trong tập `pending` và bạn tự huỷ. Khác `wait_for`, vốn huỷ việc khi hết giờ (https://docs.python.org/3/library/asyncio-task.html).",
    },
    {
      t: "**Java: `cancel` không ngắt việc đang chạy.** Nó chỉ hoàn thành future bằng `CancellationException`.",
      why: "Future không điều khiển phép tính đứng sau nó; `mayInterruptIfRunning` không có tác dụng (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html).",
    },
    {
      t: "**Phụ thuộc thì nối, độc lập thì gộp.** Java: `thenCompose` khi bước sau cần kết quả bước trước, `thenCombine` khi hai việc độc lập.",
      why: "Nối việc độc lập là tự biến chúng thành tuần tự, tổng thời gian cộng dồn thay vì lấy max.",
    },
    {
      t: "**Java: hàm `...Async` không truyền executor thì chạy trên `ForkJoinPool.commonPool()`.** Lời gọi blocking nên truyền executor riêng.",
      why: "Pool này dùng chung cả JVM (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html); vài lời gọi blocking giữ thread thì mọi `supplyAsync` khác xếp hàng.",
    },
    {
      t: "**Fan-out lớn thì thêm giới hạn**: combinator không tự giới hạn số việc đồng thời.",
      why: "`all` trên 100.000 phần tử là 100.000 lời gọi cùng lúc; dùng semaphore (`async-backpressure`).",
    },
  ],
  sections: [
    {
      title: "Python: `gather` để việc khác chạy tiếp, lấy thành công đầu tiên rồi huỷ phần thừa",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          "async def call(name, delay, fail=False, log=None):",
          "    try:",
          "        await asyncio.sleep(delay)",
          "        if fail: raise RuntimeError(name)",
          "        return name",
          "    except asyncio.CancelledError:",
          "        if log is not None: log.append(f\"huỷ {name}\")",
          ["        raise", "Dọn dẹp xong phải raise lại `CancelledError`."],
          "",
          "async def first_success(*coros):",
          "    tasks = [asyncio.create_task(c) for c in coros]",
          "    errors = []",
          "    try:",
          "        for fut in asyncio.as_completed(tasks):",
          "            try:",
          ["                return await fut", "Thành công đầu tiên: trả về ngay."],
          "            except Exception as e:",
          "                errors.append(e)",
          "        raise ExceptionGroup(\"mọi lời gọi đều lỗi\", errors)",
          "    finally:",
          ["        for t in tasks: t.cancel()", "`as_completed` không tự huỷ: phải huỷ phần còn lại."],
          "        await asyncio.gather(*tasks, return_exceptions=True)",
          "",
          "async def main():",
          "    log = []",
          "    slow = asyncio.create_task(call(\"chậm\", 0.3, log=log))",
          "    try:",
          "        await asyncio.gather(call(\"lỗi\", 0.05, fail=True), slow)",
          "    except RuntimeError:",
          "        pass",
          ["    assert not slow.done(), \"gather không huỷ việc còn lại\"", "Exception đã lên tới caller, `slow` vẫn đang chạy."],
          "    await slow",
          "",
          "    log = []",
          "    got = await first_success(call(\"A\", 0.05, fail=True), call(\"B\", 0.1, log=log), call(\"C\", 0.5, log=log))",
          "    assert got == \"B\" and log == [\"huỷ C\"], (got, log)",
          "    print(\"ok\", got, log)",
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Viết `Promise.all` hay `gather` thì nói luôn: một cái lỗi thì những cái còn lại có bị huỷ không, và ai huỷ.",
    "Hỏi \"lấy kết quả nhanh nhất trong 3 replica\" thì trả lời `any` kèm huỷ hai lời gọi thua.",
  ],
  cards: [
    ["`Promise.all` một Promise reject thì các Promise khác ra sao?", "Vẫn chạy tiếp; `all` chỉ ngừng chờ và reject ngay với lỗi đầu tiên."],
    ["`Promise.race` khác `Promise.any` thế nào?", "`race` lấy cái settle đầu tiên kể cả lỗi; `any` lấy cái thành công đầu tiên, chỉ reject khi mọi cái lỗi."],
    ["`asyncio.wait(timeout=…)` hết giờ thì sao?", "Không ném lỗi, không huỷ; trả về tập done và pending để bạn tự xử lý."],
  ],
});
