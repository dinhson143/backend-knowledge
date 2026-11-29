BK.topic({
  id: "async-callback-promise-await",
  track: "cs",
  section: "cs-async",
  title: "Callback, Promise, async/await",
  goal: "Viết code async không callback hell và chạy đồng thời đúng cách",
  needs: ["async-event-loop"],
  tldr: {
    t: "Ba cách viết cùng một việc trên event loop: **callback**, **Promise/Future**, **async/await**. Lỗi hay gặp là **thứ tự**: `await` lần lượt các việc độc lập, hoặc tạo việc không ai `await`.",
    why: "Code sau `await` tương đương một callback `.then` (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function). Hai `await` liên tiếp biến 100 ms + 100 ms thành 200 ms.",
  },
  story: {
    problem: "Trang profile gọi 3 service 100 ms: callback lồng 3 tầng, sửa thành `await` lần lượt mất 300 ms.",
    idea: "Dùng async/await cho một luồng lỗi, khởi động việc độc lập cùng lúc rồi chờ chung: 100 ms.",
    tradeoff: "async lây lên cả chuỗi gọi, và phải quyết định việc khác ra sao khi một việc lỗi.",
  },
  table: {
    head: ["Cách viết", "Ví dụ", "Ưu", "Nhược"],
    rows: [
      {
        cells: ["Callback", "`fs.readFile(path, (err, data) => …)`", "Đơn giản, không cần gì thêm", "Callback hell, kiểm tra lỗi mỗi tầng"],
        why: "Node.js dùng **error-first callback**: tham số đầu là lỗi, `null` nếu thành công (https://nodejs.org/en/learn/asynchronous-work/javascript-asynchronous-programming-and-callbacks). Quên kiểm tra `err` một chỗ là lỗi bị nuốt.",
      },
      {
        cells: ["Promise / Future", "`fetch(url).then(r => r.json()).catch(handle)`", "Chuỗi phẳng, một `.catch` cho cả chuỗi", "Quên `return` trong `.then` là đứt chuỗi"],
        why: "Promise có ba trạng thái pending, fulfilled, rejected (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise). Promise không được `return` thì trôi nổi, bước sau không chờ nó (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises).",
      },
      {
        cells: ["async/await", "`data = await fetch_user(id)`", "Đọc như tuần tự, `try/catch` thường", "Dễ vô tình chạy tuần tự"],
        why: "Python có từ 3.5 (https://peps.python.org/pep-0492/), JavaScript từ ES2017. Hàm `async` của JS luôn trả Promise; bên dưới vẫn là event loop.",
      },
    ],
  },
  points: [
    {
      t: "**Bước sau có cần kết quả bước trước không?** Cần thì `await` lần lượt. Không thì chờ chung: `Promise.all`, `asyncio.gather`, `TaskGroup`.",
      why: "3 lời gọi 100 ms độc lập: tuần tự khoảng 300 ms, đồng thời khoảng 100 ms. Thời gian bằng việc chậm nhất, không bằng tổng.",
    },
    {
      t: "**JS khởi động ngay, Python thì không.** Hàm `async` JS chạy tới `await` đầu tiên; `async def` Python chỉ tạo coroutine object, chưa chạy dòng nào.",
      why: "Coroutine không được `await` thì không chạy, kèm `RuntimeWarning` (https://docs.python.org/3/library/asyncio-task.html). Nên `a = fetch(); b = fetch(); await a; await b` trong Python vẫn **tuần tự**.",
    },
    {
      t: "**Việc đã tạo phải có người chờ.** Quên `await` Promise là unhandled rejection; Task bị bỏ mặc chỉ để lại log `Task exception was never retrieved`.",
      why: "Loop chỉ giữ **weak reference** tới Task, không lưu tham chiếu thì Task có thể biến mất (https://docs.python.org/3/library/asyncio-dev.html). An toàn nhất là `TaskGroup` hoặc `Promise.all`.",
    },
    {
      t: "**`await p1; await p2` vẫn có bẫy.** Nếu `p2` reject lúc đang chờ `p1` thì thành unhandled rejection, dù bên ngoài có `catch`.",
      why: "Lúc đó `p2` chưa có handler. `Promise.all` gắn handler cho mọi Promise ngay từ đầu.",
    },
    {
      t: "**Một việc lỗi:** `Promise.all` và `gather` để việc khác **chạy tiếp**; `TaskGroup` (3.11+) **huỷ** chúng. Lấy đủ kết quả: `Promise.allSettled`, `return_exceptions=True`.",
      why: "Việc chạy tiếp sau khi kết quả bị bỏ là tài nguyên phí và có thể sinh side effect (https://docs.python.org/3/library/asyncio-task.html). Chi tiết ở topic Future Combinators.",
    },
    "**Ngôn ngữ khác**: Java `CompletableFuture` là Promise, virtual thread thì viết blocking thường. Go không có `await`: goroutine + channel hoặc `errgroup`.",
  ],
  sections: [
    {
      title: "Cùng một việc, ba cách viết (Python)",
      table: {
        head: ["Cách", "Code", "Thời gian với 3 lời gọi 100 ms"],
        rows: [
          ["Tuần tự", "Ba dòng `await` liên tiếp", "≈ 300 ms"],
          ["`gather`", "`await asyncio.gather(get_user(id), get_orders(id), get_recs(id))`", "≈ 100 ms, việc khác chạy tiếp khi lỗi"],
          ["`TaskGroup`", "`async with asyncio.TaskGroup() as tg:` + `tg.create_task(…)`", "≈ 100 ms, lỗi thì huỷ, gom `ExceptionGroup`"],
        ],
      },
    },
  ],
  tips: [
    "Review code async thì tìm hai mẫu: nhiều `await` liền nhau không phụ thuộc nhau, và hàm async gọi mà không `await`.",
    "Hỏi \"`await` có chặn thread không?\": không, nó trả quyền về event loop và chạy tiếp khi có kết quả.",
  ],
  cards: [
    ["Gọi `async def fetch()` trong Python mà không `await` thì sao?", "Chỉ tạo coroutine object, không chạy, kèm cảnh báo `never awaited`."],
    ["`Promise.all` reject thì các Promise khác có dừng không?", "Không, chúng vẫn chạy; chỉ là kết quả bị bỏ."],
    ["`gather` khác `TaskGroup` thế nào khi một việc lỗi?", "`gather` ném lỗi đầu, việc khác chạy tiếp; `TaskGroup` huỷ việc còn lại, gom lỗi vào `ExceptionGroup`."],
  ],
});
