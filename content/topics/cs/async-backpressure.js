BK.topic({
  id: "async-backpressure",
  track: "cs",
  section: "cs-async",
  title: "Backpressure trong code",
  goal: "Giới hạn số việc đồng thời và dùng queue có giới hạn",
  needs: ["async-event-loop"],
  tldr: {
    t: "Backpressure: bên nhận báo bên gửi chậm lại. Async tạo việc gần như miễn phí, nên phải **giới hạn số việc đồng thời** và dùng **queue có giới hạn**.",
    why: "Thiếu giới hạn thì phần dư dồn vào bộ nhớ. Ví dụ của Node.js: bỏ qua backpressure làm bộ nhớ tối đa tăng hơn một bậc độ lớn (https://nodejs.org/en/learn/modules/backpressuring-in-streams).",
  },
  story: {
    problem: "`gather` 200.000 lời gọi cùng lúc: hết file descriptor, pool tràn, service phía sau trả 429 hàng loạt.",
    idea: "Chỉ cho 50 lời gọi chạy cùng lúc (semaphore), hoặc queue `maxsize=1000` với 50 worker.",
    tradeoff: "Job chạy lâu hơn, và giới hạn phải đo: thấp thì phí công suất, cao thì vẫn quá tải.",
  },
  table: {
    head: ["Công cụ", "Python asyncio", "JS / Node.js", "Go", "Java"],
    rows: [
      {
        cells: ["Giới hạn số việc đồng thời", "`asyncio.Semaphore(50)`", "`p-limit` hoặc pool N worker", "`make(chan struct{}, 50)`", "`java.util.concurrent.Semaphore`"],
        why: "Semaphore là bộ đếm, về 0 thì `acquire()` chờ (https://docs.python.org/3/library/asyncio-sync.html). Go phải chặn **trước khi tạo goroutine** (https://go.dev/doc/effective_go); virtual thread dùng `Semaphore` thay pool (https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html).",
      },
      {
        cells: ["Queue có giới hạn", "`asyncio.Queue(maxsize=1000)`", "`write()` trả `false`, chờ `'drain'`", "Channel đầy thì bên gửi bị chặn", "`ArrayBlockingQueue`: `put` chờ, `offer` trả `false`"],
        why: "asyncio: `maxsize <= 0` là vô hạn (https://docs.python.org/3/library/asyncio-queue.html). Node.js: vượt `highWaterMark` thì `write()` trả `false`, `.pipe()` tự xử lý (https://nodejs.org/en/learn/modules/backpressuring-in-streams); Java: https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/BlockingQueue.html.",
      },
      {
        cells: ["Bên nhận xin dữ liệu (pull)", "Async iterator", "Stream chế độ paused, async iterator", "Consumer tự đọc channel", "`java.util.concurrent.Flow`: `request(n)`"],
        why: "Reactive Streams cấm Publisher gửi nhiều hơn số Subscriber đã `request` (https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md). Bên nhận nắm nhịp nên không bị đẩy quá sức. Xem Reactive Streams.",
      },
    ],
  },
  points: [
    {
      t: "**\"Bắn hết một lượt\" là anti-pattern.** `gather`/`Promise.all` trên input không giới hạn: số việc đồng thời do kích thước input quyết định.",
      why: "Event loop chạy mọi Task được tạo, không tự giới hạn. Giới hạn phải nằm trong code, theo năng lực khâu chậm nhất.",
    },
    {
      t: "**Queue đầy có bốn cách.** Chặn bên gửi (pipeline nội bộ), từ chối 429/503 (client ngoài), bỏ bớt (metric, GPS), tràn ra đĩa/broker (cấm mất).",
      why: "Chặn HTTP request chỉ dời việc xếp hàng vào socket backlog rồi client timeout. Không chọn gì là queue vô hạn, tức chết vì hết bộ nhớ.",
    },
    "**Giới hạn tài nguyên khan hiếm**: DB theo cỡ pool, API ngoài theo rate limit, CPU theo số core. Mỗi tài nguyên một semaphore.",
    {
      t: "**Mẫu chuẩn: bounded queue + N worker.** Worker `get()`, xử lý, `task_done()`; producer xong thì `await queue.join()`.",
      why: "Giới hạn cả số việc đang chạy (N) lẫn số việc đang chờ (maxsize). Mỗi `get()` cần đúng một `task_done()` (https://docs.python.org/3/library/asyncio-queue.html).",
    },
    {
      t: "**Mức hệ thống cùng ý tưởng**: Kafka consumer tự `poll`, TCP/HTTP/2 có flow control, API trả 429 kèm `Retry-After`. Xem `queue`.",
      why: "Một buffer vô hạn ở giữa sẽ nuốt mất backpressure. Code async của bạn là mắt xích cuối (https://www.reactive-streams.org/).",
    },
  ],
  sections: [
    {
      title: "Dấu hiệu thiếu backpressure",
      table: {
        head: ["Triệu chứng", "Nguyên nhân thường gặp", "Sửa"],
        rows: [
          ["Bộ nhớ tăng dần rồi OOM", "Queue vô hạn, tạo Task vượt xử lý", "Queue có `maxsize`, semaphore quanh lời gọi chậm"],
          ["Batch làm phía sau trả 429/503", "Fan-out cả danh sách", "Semaphore theo rate limit, xử lý theo lô"],
          ["p99 tăng vọt dù CPU thấp", "Queue ẩn (pool, backlog)", "Đo độ dài queue, từ chối sớm"],
          ["`Too many open files`", "Mỗi việc một socket, không giới hạn", "Giới hạn đồng thời, dùng chung pool"],
        ],
      },
    },
  ],
  tips: [
    "Viết fan-out thì hỏi: \"N lớn nhất là bao nhiêu, ai quyết định?\" Nếu là kích thước input thì thêm semaphore.",
    "Nói queue trong System Design thì nêu luôn: **có giới hạn**, và đầy thì chặn, từ chối hay bỏ.",
  ],
  related: ["queue"],
  cards: [
    ["Vì sao thêm queue vô hạn ở giữa không giải quyết quá tải?", "Nó nuốt mất tín hiệu backpressure: bên gửi không chậm lại, phần dư dồn vào RAM tới khi OOM."],
    ["Vì sao không chặn bên gửi khi client là HTTP từ ngoài?", "Chặn chỉ dời hàng đợi vào socket backlog rồi client timeout. Từ chối sớm bằng 429/503 kèm `Retry-After`."],
    ["Go giới hạn số goroutine đồng thời bằng gì?", "Buffered channel làm semaphore, chặn **trước** khi tạo goroutine."],
  ],
});
