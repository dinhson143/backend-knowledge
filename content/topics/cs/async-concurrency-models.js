BK.topic({
  id: "async-concurrency-models",
  track: "cs",
  section: "cs-async",
  title: "Thread, Event Loop, Coroutine, Actor",
  goal: "So sánh 4 mô hình concurrency cho server nhiều kết nối",
  needs: ["thr-thread-vs-process", "io-blocking-models"],
  tldr: {
    t: "Bốn mô hình khác nhau ở chỗ **ai giữ trạng thái việc đang chờ**: OS thread, callback của event loop, frame của coroutine, hay hàng đợi tin của actor. **Async** là không chặn thread khi chờ I/O.",
    why: "OS thread đắt: stack riêng và context switch kernel mỗi lần chờ. Virtual thread cho **scale** chứ không cho **speed** (https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html).",
  },
  story: {
    problem: "Pool 200 thread, mỗi request chờ 3 lời gọi 100 ms: request thứ 201 phải xếp hàng dù CPU rảnh.",
    idea: "Đừng để việc đang chờ chiếm OS thread: dùng event loop, coroutine, hoặc actor.",
    tradeoff: "Event loop và coroutine chỉ đổi ở điểm chờ, nên đoạn CPU nặng chặn mọi việc khác.",
  },
  table: {
    head: ["Mô hình", "Việc đang chờ nằm ở đâu", "Ví dụ", "Điểm mạnh", "Điểm yếu"],
    rows: [
      {
        cells: ["Thread-per-request", "OS thread bị kernel cho ngủ", "Servlet cổ điển, Flask/Django sync", "Code tuần tự, song song thật", "Mỗi việc chờ chiếm một thread"],
        why: "Thread chặn ở `read()` vẫn giữ stack và chỗ trong scheduler. Chạy lại là một context switch (xem `os-context-switch`).",
      },
      {
        cells: ["Event loop + callback", "Callback đăng ký sẵn, dữ liệu trong closure", "Node.js, Nginx, Redis", "Một thread nhiều kết nối, không race trong callback", "Callback lồng, một callback chậm chặn tất cả"],
        why: "`epoll` theo dõi nhiều file descriptor và scale tốt (https://man7.org/linux/man-pages/man7/epoll.7.html). Node.js chạy JavaScript trên một thread (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).",
      },
      {
        cells: ["Coroutine (async/await, goroutine, virtual thread)", "Frame hàm được runtime cất lại", "Python, JS, Kotlin, Go, Java 21", "Viết tuần tự, tạo được rất nhiều", "Chỉ đổi ở điểm chờ"],
        why: "Coroutine là phép tính tạm dừng được (https://kotlinlang.org/docs/coroutines-basics.html). Goroutine multiplex lên nhiều OS thread, một cái chặn thì cái khác vẫn chạy (https://go.dev/doc/effective_go).",
      },
      {
        cells: ["Actor", "Tin nhắn trong message queue", "Erlang/Elixir process", "Gửi tin thay vì sửa chung, ít lock", "Phải thiết kế tin nhắn, queue có thể đầy"],
        why: "Process Erlang giao tiếp bằng tín hiệu bất đồng bộ và lấy tin bằng `receive` (https://www.erlang.org/doc/system/ref_man_processes.html). Chỉ actor sửa trạng thái của nó; chi tiết ở topic Actor Model (sắp viết).",
      },
    ],
  },
  points: [
    {
      t: "**Concurrency khác parallelism.** Concurrency là xen kẽ, parallelism là chạy cùng lúc trên nhiều core. Event loop một thread chỉ có concurrency.",
      why: "Việc CPU-bound không có gì để xen kẽ, nên event loop không nhanh hơn thread thường.",
    },
    {
      t: "**Việc của bạn chờ hay tính?** I/O-bound dùng event loop/coroutine. CPU-bound cần nhiều core: thread pool cỡ số core hoặc nhiều process.",
      why: "Async chỉ tiết kiệm thời gian chờ. asyncio khuyên đưa CPU-bound ra process pool (https://docs.python.org/3/library/asyncio-eventloop.html).",
    },
    {
      t: "**Cooperative và preemptive.** Kernel giành CPU của thread bất cứ lúc nào; coroutine chỉ nhường ở `await`.",
      why: "Cooperative nên không race giữa hai `await`, nhưng đoạn không nhường chặn tất cả. Goroutine và virtual thread tự đổi khi chặn I/O (https://go.dev/doc/faq#goroutines).",
    },
    {
      t: "**Các mô hình hay trộn.** Node.js: event loop + worker pool của libuv. Python: asyncio + `to_thread`. Go: goroutine-per-request trên ít OS thread.",
      why: "asyncio không có file I/O async, nên đọc file đi thread pool. Node.js cũng làm vậy (https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop).",
    },
    "**Bộ nhớ mỗi việc chờ** quyết định số kết nối: OS thread có stack cấp sẵn (xem `ulimit -s`), goroutine stack nhỏ lớn dần, coroutine Python/JS chỉ giữ frame.",
  ],
  sections: [
    {
      title: "Chọn mô hình cho một service",
      table: {
        head: ["Tình huống", "Lựa chọn hợp lý", "Lý do"],
        rows: [
          ["API gọi nhiều service, nghìn kết nối", "Coroutine", "Chủ yếu chờ, code vẫn tuần tự"],
          ["Gateway, proxy, WebSocket giữ kết nối lâu", "Event loop", "Chi phí mỗi kết nối nhỏ nhất"],
          ["Xử lý ảnh, tính toán nặng", "Thread pool cỡ số core, nhiều process", "Cần song song thật"],
          ["Thực thể có trạng thái riêng (chat, IoT, game)", "Actor", "Xử lý tin lần lượt, không lock"],
          ["App nội bộ ít tải, team quen sync", "Thread-per-request", "Đơn giản, chi phí không đáng kể"],
        ],
      },
    },
  ],
  tips: [
    "\"Node.js single-thread sao chịu nhiều request?\": single-thread cho JavaScript, còn chờ I/O thì kernel (`epoll`) và worker pool làm thay.",
    "So sánh mỗi mô hình bằng hai trục: việc chờ cất ở đâu, và ai quyết định đổi việc.",
  ],
  related: ["ctx-switch"],
  cards: [
    ["Concurrency và parallelism khác nhau thế nào?", "Concurrency: xen kẽ, có thể một core. Parallelism: cùng lúc thật trên nhiều core."],
    ["Event loop có làm việc CPU-bound nhanh hơn không?", "Không, còn chặn mọi việc khác trên loop."],
    ["Virtual thread của Java làm request nhanh hơn không?", "Không. Cho throughput cao hơn, không cho latency thấp hơn."],
  ],
});
