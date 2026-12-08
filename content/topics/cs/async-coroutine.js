BK.topic({
  id: "async-coroutine",
  track: "cs",
  section: "cs-async",
  title: "Coroutine",
  goal: "Giải thích suspend/resume và coroutine khác thread ở đâu",
  needs: ["async-callback-promise-await"],
  tldr: {
    t: "**Coroutine** là hàm dừng được giữa chừng rồi chạy tiếp đúng chỗ đó, biến cục bộ còn nguyên. Khác thread: **runtime đổi việc ở `await`**, và đổi không vào kernel.",
    why: "`await` tạm dừng coroutine tới khi awaitable xong (https://peps.python.org/pep-0492/). Trạng thái nằm trong đối tượng trên heap, không cần stack OS thread đứng giữ.",
  },
  story: {
    problem: "Gọi 10.000 URL: 10.000 thread thì tốn stack, callback thì logic thử lại bị cắt thành năm mảnh.",
    idea: "Mỗi URL một coroutine viết tuần tự; ở mỗi `await` nó nhả thread cho cái khác.",
    tradeoff: "Đoạn không có `await` chặn mọi coroutine khác, và `async` lan lên cả chuỗi gọi.",
  },
  diagrams: [
    {
      src: "content/svg/async-coroutine-suspend-resume.svg",
      caption: "Coroutine A dừng ở `await`, để frame trên heap và trả thread cho B, rồi chạy tiếp đúng chỗ cũ khi socket có dữ liệu.",
      source: "https://peps.python.org/pep-0492/",
    },
  ],
  table: {
    head: ["", "OS thread", "Coroutine (async/await)", "Goroutine / virtual thread"],
    rows: [
      {
        cells: ["Ai quyết định đổi việc", "Kernel, bất kỳ lúc nào", "Code của bạn, ở `await`", "Runtime, khi chặn I/O, lock, channel"],
        why: "Go runtime tự chuyển goroutine khi một cái chặn syscall (https://go.dev/doc/faq#goroutines). Virtual thread tự gỡ khỏi carrier khi chặn I/O (https://docs.oracle.com/en/java/javase/21/core/virtual-threads.html).",
      },
      {
        cells: ["Trạng thái khi dừng nằm ở đâu", "Stack riêng của thread", "Frame trên heap", "Stack nhỏ do runtime quản lý"],
        why: "Goroutine có stack bắt đầu nhỏ, lớn dần trên heap (https://go.dev/doc/effective_go). Coroutine Python dùng chung cơ chế generator.",
      },
      {
        cells: ["Có chạy song song trên nhiều core", "Có", "Không, nếu cùng event loop", "Có"],
        why: "Một event loop là một thread. Goroutine multiplex lên nhiều OS thread.",
      },
      {
        cells: ["Chi phí đổi việc", "Context switch của kernel", "Lưu frame, về loop, không syscall", "Đổi trong user space"],
        why: "Phần đắt của context switch là vào kernel và cache/TLB lạnh (xem `os-context-switch`). Coroutine bỏ được phần vào kernel.",
      },
    ],
  },
  points: [
    {
      t: "**Suspend/resume**: `await x` chưa xong thì coroutine về loop; `x` xong thì nó chạy tiếp sau `await`.",
      why: "Coroutine đăng ký \"gọi tôi khi `x` xong\" rồi trả quyền cho loop. Lúc chờ chỉ còn đối tượng coroutine và một mục đăng ký trong loop, nên một thread giữ được hàng nghìn coroutine.",
    },
    {
      t: "**Gốc gác: generator.** PEP 342 cho generator nhận giá trị, PEP 380 thêm `yield from`, PEP 492 (Python 3.5) thêm `async def`/`await`.",
      why: "`await` dùng hiện thực của `yield from`, thêm kiểm tra awaitable (https://peps.python.org/pep-0492/).",
    },
    {
      t: "**Stackless** chỉ dừng ở `await` trong chính nó; **stackful** dừng được ở mọi độ sâu.",
      why: "Coroutine Python, JS, Kotlin là stackless; goroutine và virtual thread có stack riêng nên là stackful. Vì vậy `await` ngoài `async def` là `SyntaxError`, Kotlin chỉ gọi `suspend` từ `suspend` (https://kotlinlang.org/docs/coroutines-basics.html), và hàm chia hai \"màu\".",
    },
    {
      t: "**Không race giữa hai `await`, nhưng có race qua `await`.** `x = await read(); await write(x + 1)`: coroutine khác có thể đổi dữ liệu lúc chờ.",
      why: "Đây là check-then-act, cần `asyncio.Lock` hoặc thao tác nguyên tử. Xem Lock trong code async.",
    },
    {
      t: "**Nhẹ, nhưng không miễn phí.** Ví dụ của Kotlin chạy 50.000 coroutine cùng lúc, nhưng mỗi cái đang chờ vẫn giữ frame, buffer, kết nối.",
      why: "Vẫn phải giới hạn số việc đồng thời (xem Backpressure trong code).",
    },
  ],
  sections: [
    {
      title: "Suspend và resume trên một loop",
      flow: true,
      points: [
        {
          t: "**Loop chạy coroutine A** như hàm thường tới `await` đầu tiên.",
          why: "Từ đầu hàm tới `await` không có chỗ nào nhường, nên đoạn này chạy liền một mạch. Đoạn tính nặng ở đây chặn mọi coroutine khác.",
        },
        {
          t: "**`await` việc chưa xong**: A đăng ký chờ rồi trả quyền về loop; trạng thái nằm trong frame trên heap.",
          why: "`await` tạm dừng coroutine tới khi awaitable xong (https://peps.python.org/pep-0492/). Không cần stack OS thread đứng giữ, nên một thread giữ được hàng nghìn coroutine đang chờ.",
        },
        {
          t: "**Loop chạy coroutine B** trên cùng thread, không vào kernel để đổi việc.",
          why: "Đổi việc chỉ là gọi tiếp một đối tượng khác trong user space. Phần đắt của context switch là vào kernel và làm nguội cache, coroutine bỏ được phần vào kernel.",
        },
        {
          t: "**Socket có dữ liệu**: loop chạy tiếp A ngay sau `await`, biến cục bộ còn nguyên.",
          why: "Loop biết socket sẵn sàng qua cơ chế như `epoll`. Giữa hai lần chạy, coroutine khác có thể đã đổi dữ liệu chung, nên vẫn có race qua `await`.",
        },
      ],
    },
    {
      title: "Coroutine trong các ngôn ngữ",
      table: {
        head: ["Ngôn ngữ", "Cú pháp", "Ai chạy coroutine", "Ghi chú"],
        rows: [
          ["Python", "`async def`, `await`", "Event loop `asyncio`", "Phải `await` hoặc tạo Task mới chạy"],
          ["JavaScript", "`async function`, `await`", "Event loop trình duyệt / Node.js", "Chạy ngay tới `await` đầu, trả Promise"],
          ["Kotlin", "`suspend fun`, `launch`, `async`", "Dispatcher (thread pool)", "Chạy tiếp được trên thread khác"],
          ["Go", "`go f()`", "Go runtime, nhiều OS thread", "Không có `await`, runtime tự đổi"],
          ["Java 21", "`Thread.ofVirtual()`", "JVM, trên carrier thread", "Trước JDK 24, `synchronized` ghim vào carrier (JEP 491)"],
        ],
      },
      points: [
        "Nguồn bảng: MDN async function (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Statements/async_function), asyncio (https://docs.python.org/3/library/asyncio-task.html), Kotlin coroutines basics, Go FAQ, Oracle virtual threads, JEP 491 (https://openjdk.org/jeps/491).",
      ],
    },
  ],
  tips: [
    { t: "\"Coroutine khác thread thế nào?\": trả lời theo **ai đổi việc** và **trạng thái nằm đâu**.", why: "Rồi nêu hệ quả: coroutine rẻ hơn thread, nhưng đoạn code không có `await` chặn mọi coroutine khác." },  ],
  related: ["ctx-switch"],
  cards: [
    ["Coroutine `await` việc chưa xong, thread làm gì?", "Quay về event loop chạy việc khác; coroutine chỉ còn là đối tượng chờ đánh thức."],
    ["Stackful coroutine là gì?", "Có stack riêng, dừng được ở mọi độ sâu chuỗi gọi. Ví dụ goroutine, virtual thread."],
    ["Vì sao `await` chỉ dùng được trong hàm `async`?", "Coroutine stackless chỉ dừng được ở frame của chính nó, nên mọi hàm trên đường chờ phải là async: hàm chia hai \"màu\"."],
  ],
});
