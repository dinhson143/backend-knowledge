BK.topic({
  id: "async-concurrency-models",
  track: "cs",
  section: "cs-async",
  title: "Thread, Event Loop, Coroutine, Actor",
  goal: "So sánh 4 mô hình concurrency cho server nhiều kết nối",
  needs: ["thr-thread-vs-process", "io-blocking-models"],
  tldr: {
    t: "Bốn mô hình khác nhau ở **ai giữ trạng thái việc đang chờ**: OS thread, callback event loop, frame coroutine, hay hộp thư actor. **Async**: chờ I/O không chặn thread.",
    why: "OS thread đắt: stack riêng và context switch kernel mỗi lần chờ. Virtual thread cho **scale** chứ không cho **speed** (https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html).",
  },
  story: {
    problem: "Pool 200 thread, mỗi request chờ 3 lời gọi 100 ms: request thứ 201 phải xếp hàng dù CPU rảnh.",
    idea: "Đừng để việc đang chờ chiếm OS thread: dùng event loop, coroutine, hoặc actor.",
    tradeoff: "Event loop và coroutine chỉ đổi ở điểm chờ, nên đoạn CPU nặng chặn mọi việc khác.",
  },
  diagrams: [
    {
      src: "content/svg/async-concurrency-models-where-waiting.svg",
      caption: "Cùng ba request đang chờ I/O, bốn mô hình cất chúng ở bốn chỗ khác nhau: OS thread, closure của callback, frame coroutine trên heap, hay mailbox của actor.",
      source: "https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html",
    },
  ],
  table: {
    head: ["Mô hình", "Việc đang chờ nằm ở đâu", "Ví dụ", "Điểm mạnh", "Điểm yếu"],
    rows: [
      {
        cells: ["Thread-per-request", "OS thread bị kernel cho ngủ", "Servlet cổ điển, Flask/Django sync", "Code tuần tự, song song thật", "Mỗi việc chờ chiếm một thread"],
        why: "Thread chặn ở `read()` vẫn giữ stack và chỗ trong scheduler. Chạy lại là một context switch (xem `os-context-switch`).",
      },
      {
        cells: ["Event loop + callback", "Callback đăng ký sẵn, dữ liệu trong closure", "Node.js, Nginx, Redis", "Một thread nhiều kết nối, callback không race", "Callback lồng, một callback chậm chặn tất cả"],
        why: "`epoll` theo dõi nhiều file descriptor và scale tốt (https://man7.org/linux/man-pages/man7/epoll.7.html). Node.js chạy JavaScript trên một thread (https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick).",
      },
      {
        cells: ["Coroutine (async/await, goroutine, virtual thread)", "Frame hàm được runtime cất lại", "Python, JS, Kotlin, Go, Java 21", "Viết tuần tự, tạo được rất nhiều", "Chỉ đổi ở điểm chờ"],
        why: "Coroutine là phép tính tạm dừng được (https://kotlinlang.org/docs/coroutines-basics.html). Goroutine multiplex lên nhiều OS thread, một cái chặn thì cái khác vẫn chạy (https://go.dev/doc/effective_go).",
      },
      {
        cells: ["Actor", "Tin nhắn trong message queue", "Erlang/Elixir process", "Gửi tin thay vì sửa chung, ít lock", "Thiết kế tin nhắn, queue có thể đầy"],
        why: "Process Erlang giao tiếp bằng tín hiệu async và lấy tin bằng `receive` (https://www.erlang.org/doc/system/ref_man_processes.html). Chỉ actor sửa trạng thái của nó; xem Actor Model.",
      },
    ],
  },
  points: [
    {
      t: "**Async chỉ cho concurrency**: event loop và coroutine hợp I/O-bound; CPU-bound cần parallelism trên nhiều core.",
      why: "Async chỉ tiết kiệm thời gian chờ; việc CPU-bound không có gì để xen kẽ. Xem Concurrency, Parallelism & Amdahl và I/O-bound hay CPU-bound?",
    },
    {
      t: "**Cooperative và preemptive.** Kernel giành CPU của thread bất cứ lúc nào; coroutine chỉ nhường ở `await`.",
      why: "Cooperative nên không race giữa hai `await`, nhưng đoạn không nhường chặn tất cả. Goroutine và virtual thread tự đổi khi chặn I/O (https://go.dev/doc/faq#goroutines).",
    },
    {
      t: "**Các mô hình hay được trộn** trong cùng một runtime.",
      why: "Node.js: event loop + worker pool của libuv. Python: asyncio + `to_thread`. Go: goroutine-per-request trên ít OS thread (https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop).",
    },
    "**Bộ nhớ mỗi việc chờ** giới hạn kết nối: OS thread cấp sẵn stack (`ulimit -s`), goroutine stack nhỏ lớn dần, coroutine Python/JS giữ frame.",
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
          ["Thực thể giữ trạng thái (chat, IoT, game)", "Actor", "Xử lý tin lần lượt, không lock"],
          ["App nội bộ ít tải, team quen sync", "Thread-per-request", "Đơn giản, chi phí không đáng kể"],
        ],
      },
    },
  ],
  tips: [
    "\"Node.js single-thread sao chịu nhiều request?\": single-thread cho JavaScript, còn chờ I/O thì kernel (`epoll`) và worker pool làm thay.",
  ],
  related: ["ctx-switch"],
  cards: [
    ["So bốn mô hình concurrency theo hai trục nào?", "Việc đang chờ cất ở đâu (stack thread, closure, frame, mailbox) và ai quyết định đổi việc (kernel, runtime hay code)."],
    ["Event loop có làm việc CPU-bound nhanh hơn không?", "Không, còn chặn mọi việc khác trên loop."],
    ["Virtual thread của Java làm request nhanh hơn không?", "Không. Cho throughput cao hơn, không cho latency thấp hơn."],
  ],
});
