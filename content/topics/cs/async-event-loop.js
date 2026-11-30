BK.topic({
  id: "async-event-loop",
  track: "cs",
  section: "cs-async",
  title: "Event Loop",
  goal: "Giải thích một thread phục vụ nhiều request nhờ event loop",
  needs: ["async-concurrency-models"],
  tldr: {
    t: "**Event loop** là vòng `while` một thread: hỏi kernel socket nào sẵn sàng, xếp hàng việc đó, chạy **từng việc** tới `await`. Request chờ I/O chỉ là mục trong kernel.",
    why: "Trong lúc một Task chạy, không Task nào khác chạy được trên cùng thread (https://docs.python.org/3/library/asyncio-dev.html). Gọi `read()` chặn thì mọi request khác phải đợi.",
  },
  story: {
    problem: "Chat server mỗi kết nối một thread: 20.000 thread gần như luôn ngủ mà vẫn giữ stack.",
    idea: "Đăng ký 20.000 socket với một `epoll`; một thread chỉ xử lý vài socket có dữ liệu.",
    tradeoff: "Một callback mất 200 ms làm **mọi** kết nối trễ 200 ms: không bao giờ được chặn.",
  },
  sections: [
    {
      title: "Một vòng event loop",
      intro: "Mỗi vòng chờ kernel báo I/O, xếp việc sẵn sàng vào hàng đợi, rồi chạy từng việc trên một thread.",
      as: "flow",
      flow: true,
      table: {
        head: ["Bước trong một vòng", "Việc làm", "Nếu thiếu thì hỏng gì"],
        rows: [
          {
            cells: ["Chờ I/O (poll)", "Gọi `epoll_wait` với timeout tới timer gần nhất.", "Loop đốt CPU vì busy loop, hoặc kẹt ở một socket."],
            why: "`epoll` chỉ trả về fd sẵn sàng, nên kết nối im lặng không tốn gì (https://man7.org/linux/man-pages/man7/epoll.7.html). Timeout theo timer gần nhất để `setTimeout` không bị trễ.",
          },
          {
            cells: ["Đưa việc vào ready queue", "Socket sẵn sàng hoặc timer hết hạn thì việc đó chạy được.", "Loop không biết chạy việc gì tiếp."],
            why: "Loop chỉ nối sự kiện của kernel với việc đã đăng ký chờ sự kiện đó (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).",
          },
          {
            cells: ["Chạy từng việc", "Chạy một việc tới khi trả về hoặc gặp `await`.", "Việc chen nhau, phải có lock như multi-thread."],
            why: "Giữa hai điểm nhường, việc chạy liền nên không có race. Cũng vì vậy một việc chạy lâu chặn cả loop.",
          },
        ],
      },
    },
    {
      title: "Hiểu đúng event loop",
      points: [
        {
          t: "**Readiness, không phải kết quả**: `epoll` báo \"đọc được rồi\", rồi loop tự `read()` không chặn.",
          why: "Socket phải non-blocking: hết dữ liệu thì `read()` trả `EAGAIN` thay vì chặn loop. libuv giấu epoll, kqueue, IOCP sau một API chung (https://docs.libuv.org/en/v1.x/design.html).",
        },
        {
          t: "**File trên đĩa khác**: không có file I/O async chung, nên phải chạy ở thread riêng.",
          why: "Node.js chạy fs, `dns.lookup()`, một số `crypto` và `zlib` trên **worker pool**; asyncio bảo dùng `run_in_executor`. Nên \"Node.js single-thread\" chỉ đúng với code JavaScript (https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop, https://docs.python.org/3/library/asyncio-eventloop.html).",
        },
        {
          t: "**Trình duyệt: task rồi microtask**: mỗi vòng chạy một task, rồi chạy hết microtask queue.",
          why: "Microtask gồm `Promise.then` và phần sau `await`, kể cả microtask mới sinh. Nên `Promise.then` luôn chạy trước `setTimeout(g, 0)` (https://html.spec.whatwg.org/multipage/webappapis.html#event-loop-processing-model). Microtask đăng ký mãi sẽ chặn task kế (https://developer.mozilla.org/en-US/docs/Web/API/HTML_DOM_API/Microtask_guide).",
        },
        {
          t: "**Node.js có phase**: timers, pending callbacks, idle/prepare, poll, check, close.",
          why: "`setImmediate` chạy ở phase check; `process.nextTick` chạy ngay sau thao tác hiện tại. Trong callback I/O, `setImmediate` luôn trước `setTimeout(…, 0)`; ở module chính thì không xác định. `nextTick` đệ quy có thể bỏ đói I/O.",
        },
        {
          t: "**asyncio lấy Task làm đơn vị**: `asyncio.run(main())` tạo loop và chờ socket qua `selectors`.",
          why: "Gọi từ thread khác phải dùng `call_soon_threadsafe`, vì đối tượng asyncio không thread-safe (https://docs.python.org/3/library/asyncio-dev.html).",
        },
        {
          t: "**Đo loop bị chặn**: asyncio debug mode log callback chậm, Node có `monitorEventLoopDelay()`.",
          why: "asyncio coi callback quá `slow_callback_duration` (mặc định 100 ms) là chậm. Loop bị chặn hiện ra là p99 tăng cho mọi endpoint cùng lúc, không phải CPU cao (https://nodejs.org/api/perf_hooks.html).",
        },
      ],
    },
    {
      title: "Event loop trong các runtime",
      table: {
        head: ["Runtime", "Cơ chế chờ I/O", "Việc không có readiness đi đâu", "Đơn vị việc"],
        rows: [
          ["Trình duyệt", "Do trình duyệt quản lý", "Web Worker", "Task + microtask"],
          ["Node.js", "libuv: epoll / kqueue / IOCP", "Worker pool của libuv", "Callback theo phase, nextTick, microtask"],
          ["Python asyncio", "`selectors`; Windows mặc định `ProactorEventLoop`", "`run_in_executor`, `to_thread`", "Task bọc coroutine"],
          ["Go", "Runtime tự chờ, code không thấy loop", "Runtime chạy goroutine khác", "Goroutine"],
        ],
      },
      points: [
        "Nguồn của bảng: Node.js (https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop), asyncio trên các nền tảng (https://docs.python.org/3/library/asyncio-platforms.html), `selectors.DefaultSelector` (https://docs.python.org/3/library/selectors.html), Go FAQ (https://go.dev/doc/faq#goroutines).",
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/async-event-loop-node-phases.svg",
      caption: "Event loop của Node.js đi qua sáu phase trên một thread; poll chờ kernel báo socket sẵn sàng và nhận kết quả từ worker pool.",
      source: "https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick",
    },
  ],
  tips: [
    "Vẽ vòng 4 bước rồi nói ngay giới hạn: việc chạy lâu chặn cả vòng, nên CPU nặng hay blocking phải ra thread/process khác.",
    "Phân biệt **non-blocking** (trả về ngay, như `EAGAIN`) với **async** (kết quả đến sau qua callback/await).",
  ],
  cards: [
    ["Vì sao một callback chậm làm chậm mọi request?", "Loop chạy một việc tại một thời điểm trên một thread, không giành lại được giữa chừng."],
    ["Vì sao Node.js cần worker pool?", "File, `dns.lookup`, một số crypto/zlib không có readiness hoặc là việc CPU."],
    ["`Promise.then` và `setTimeout(…, 0)` cái nào chạy trước?", "`Promise.then`: microtask chạy hết ngay sau task hiện tại."],
  ],
});
