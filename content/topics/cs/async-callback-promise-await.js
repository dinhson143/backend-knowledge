BK.topic({
  id: "async-callback-promise-await",
  track: "cs",
  section: "cs-async",
  title: "Callback, Promise, async/await",
  goal: "Viết code async không callback hell và chạy đồng thời đúng cách",
  needs: ["async-event-loop"],
  tldr: {
    t: "Ba cách viết cùng việc trên event loop: callback, Promise/Future, async/await. Lỗi hay gặp là **thứ tự**: `await` lần lượt việc độc lập, hoặc tạo việc không ai `await`.",
    why: "Code sau `await` tương đương một callback `.then` (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function). Hai `await` liên tiếp biến 100 ms + 100 ms thành 200 ms.",
  },
  story: {
    problem: "Trang profile gọi 3 service 100 ms: callback lồng 3 tầng, sửa thành `await` lần lượt mất 300 ms.",
    idea: "Dùng async/await cho một luồng lỗi, khởi động việc độc lập cùng lúc rồi chờ chung: 100 ms.",
    tradeoff: "async lây lên cả chuỗi gọi, và phải quyết định việc khác ra sao khi một việc lỗi.",
  },
  diagrams: [
    {
      src: "content/svg/async-callback-promise-await-timing.svg",
      caption: "Ba lời gọi 100 ms độc lập mất khoảng 300 ms khi `await` lần lượt và khoảng 100 ms khi khởi động hết rồi chờ chung.",
      source: "https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Promise/all",
    },
  ],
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
      t: "**Bước sau có cần kết quả bước trước không?** Cần thì `await` lần lượt, không thì khởi động hết rồi chờ chung (`Promise.all`, `asyncio.gather`).",
      why: "3 lời gọi 100 ms độc lập: tuần tự khoảng 300 ms, đồng thời khoảng 100 ms. Thời gian bằng việc chậm nhất, không bằng tổng.",
    },
    {
      t: "**JS khởi động ngay, Python thì không.** Hàm `async` JS chạy tới `await` đầu; `async def` Python chỉ tạo coroutine object, chưa chạy dòng nào.",
      why: "Nên `a = fetch(); b = fetch(); await a; await b` trong Python vẫn **tuần tự**, còn trong JS thì hai việc đã chạy chồng nhau. API Python (`create_task`, cảnh báo quên `await`): xem asyncio: Event Loop, Task, TaskGroup.",
    },
    {
      t: "**Việc đã tạo phải có người chờ.** Quên `await` Promise là unhandled rejection; Task bỏ mặc chỉ để lại log `Task exception was never retrieved`.",
      why: "Lỗi của việc không ai chờ đi đâu: xem Async Error Handling. Gom việc vào một scope để không việc nào mồ côi: xem Structured Concurrency.",
    },
    {
      t: "**`await p1; await p2` vẫn có bẫy.** Nếu `p2` reject lúc đang chờ `p1` thì thành unhandled rejection, dù bên ngoài có `catch`.",
      why: "Lúc đó `p2` chưa có handler. `Promise.all` gắn handler cho mọi Promise ngay từ đầu.",
    },
    "Một việc lỗi thì việc còn lại chạy tiếp hay bị huỷ tuỳ combinator: xem Future Combinators.",
    "**Ngôn ngữ khác**: Java `CompletableFuture` là Promise, virtual thread thì viết blocking thường. Go không có `await`: goroutine + channel hoặc `errgroup`.",
  ],
  sections: [
    {
      title: "Cùng ba việc độc lập, ba cách chờ",
      table: {
        head: ["Cách", "Ví dụ", "Thời gian với 3 lời gọi 100 ms"],
        rows: [
          ["Tuần tự", "Ba dòng `await` liên tiếp", "≈ 300 ms"],
          ["Chờ chung", "`Promise.all([...])`, `asyncio.gather(...)`", "≈ 100 ms; một việc lỗi thì việc khác vẫn chạy"],
          ["Scope có huỷ", "`TaskGroup` (Python), `errgroup` (Go)", "≈ 100 ms; một việc lỗi thì huỷ phần còn lại"],
        ],
      },
    },
  ],
  tips: [
    "Review code async thì tìm hai mẫu: nhiều `await` liền nhau không phụ thuộc nhau, và hàm async gọi mà không `await`.",
  ],
  cards: [
    ["Gọi hàm async mà chưa `await`: JS và Python khác nhau thế nào?", "JS chạy ngay tới `await` đầu và trả Promise; Python chỉ tạo coroutine object, chưa chạy dòng nào."],
    ["`const a = f(); const b = g(); await a; await b;` có bẫy gì?", "`b` reject lúc đang chờ `a` thì thành unhandled rejection vì chưa có handler. Dùng `Promise.all([a, b])`."],
    ["`await` có chặn thread không?", "Không. Nó trả quyền về event loop; coroutine chạy tiếp khi kết quả có."],
  ],
});
