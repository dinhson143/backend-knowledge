BK.topic({
  id: "context-propagation",
  track: "sd",
  section: "sd-core",
  title: "Context Propagation qua Async và Thread",
  goal: "Giữ request id và trace qua async task, thread pool, queue và service khác",
  needs: ["observability", "thr-thread-pool", "async-event-loop"],
  tldr: {
    t: "Request id và trace nằm trong **context** gắn với task hoặc thread. Qua `await` nó tự đi theo; qua thread pool, queue hay service khác phải **copy hoặc inject** tường minh.",
    why: "Python `asyncio.create_task` chụp bản copy context hiện tại cho task mới (https://docs.python.org/3/library/asyncio-task.html#asyncio.create_task). Thread của pool được tạo sẵn và chạy task của nhiều request, nên không tự biết task đến từ request nào. Thiếu bước copy thì log ở worker mất request id và trace đứt làm hai.",
  },
  story: {
    problem: "Log của handler có `request_id`, nhưng log trong thread pool và worker ghi `-`; không ghép được một request.",
    idea: "Đọc context ở biên vào, giữ trong biến theo task, copy khi qua thread, inject khi ra mạng.",
    tradeoff: "Mỗi ranh giới phải nhớ bọc; quên một chỗ là đứt, quên dọn ThreadLocal là rò sang request khác.",
  },
  diagrams: [
    {
      src: "content/svg/context-propagation-request.svg",
      caption: "Context trong một request: extract ở biên vào, gắn vào context hiện tại, logger đọc ra, copy khi qua thread pool, inject khi gọi ra ngoài, dọn trong finally.",
      source: "https://opentelemetry.io/docs/specs/otel/context/",
    },
  ],
  table: {
    head: ["Runtime", "Chỗ giữ context", "Tự đi theo", "Phải tự làm"],
    rows: [
      {
        cells: ["Python", "`contextvars.ContextVar`", "`await`, `create_task`, `asyncio.to_thread`", "`run_in_executor`, `executor.submit`, `threading.Thread` mới"],
        why: "Docs của `asyncio.to_thread` nói context hiện tại được truyền sang thread (https://docs.python.org/3/library/asyncio-task.html#asyncio.to_thread). Docs của `run_in_executor` và `ThreadPoolExecutor` không hứa điều đó; mục code bên dưới đo trên 3.14.6 cho thấy cả hai mất context. Từ 3.14, `Thread` có tham số `context`; bản free-threaded mặc định copy context của người gọi `start()`, bản thường thì bắt đầu rỗng (https://docs.python.org/3/library/threading.html#threading.Thread).",
      },
      {
        cells: ["Node.js", "`AsyncLocalStorage`", "Promise, `await`, timer tạo bên trong `run()`", "Callback API tự giữ queue: bọc bằng `AsyncLocalStorage.bind` hoặc `snapshot`"],
        why: "Store có mặt trong mọi thao tác async tạo bên trong callback của `run()` (https://nodejs.org/api/async_context.html). Docs thừa nhận hiếm khi store bị mất ở một thao tác async; cách sửa là `util.promisify` hoặc bind bằng `AsyncResource`. Cách dò: log `getStore()` sau từng lời gọi nghi ngờ, chỗ đầu tiên ra `undefined` là thủ phạm.",
      },
      {
        cells: ["Java (platform thread)", "`ThreadLocal`, MDC của SLF4J và Logback", "Chỉ trong cùng một thread", "Copy vào task trước khi submit, xoá trong `finally`"],
        why: "Logback nói worker của `Executors` không luôn kế thừa MDC; chụp bằng `MDC.getCopyOfContextMap()` rồi `setContextMap()` ở đầu task (https://logback.qos.ch/manual/mdc.html). OpenTelemetry Java lưu context trong thread local và có `context.wrap(executorService)` để bọc sẵn (https://opentelemetry.io/docs/languages/java/api/).",
      },
      {
        cells: ["Java 25 `ScopedValue`", "Giá trị bất biến, sống trong `ScopedValue.where(...).run(...)`", "Thread con tạo bằng `StructuredTaskScope`", "Executor và `ForkJoinPool` cũ không kế thừa"],
        why: "Scoped value chính thức từ JDK 25 (https://openjdk.org/jeps/506). Thread con của `StructuredTaskScope` đọc binding của cha mà không copy, nhưng tới JDK 27 API này vẫn là preview, lần thứ bảy (https://openjdk.org/jeps/533). JEP 543 dự kiến đưa nó thành API chính thức ở JDK 28 (https://openjdk.org/jeps/543). JEP 506 nói các lớp quản lý thread cũ như `ForkJoinPool` không kế thừa vì không bảo đảm thread con kết thúc trước scope cha.",
      },
      {
        cells: ["Giữa các service", "Header `traceparent`, `tracestate`, `baggage`", "Khi client và server có instrumentation OpenTelemetry", "Queue, cron, outbox: inject vào message"],
        why: "Propagator **inject** ghi context vào carrier như header, **extract** đọc ra thành context mới; mặc định nên là W3C Trace Context cộng Baggage, nhưng API là no-op nếu chưa cấu hình (https://opentelemetry.io/docs/specs/otel/context/api-propagators/).",
      },
    ],
  },
  sections: [
    {
      title: "Context đi qua một request",
      intro: "Sáu bước từ lúc request vào tới lúc dọn; bỏ bước nào thì log hoặc trace đứt ở đó.",
      flow: true,
      points: [
        {
          t: "**Đọc ở biên vào** — middleware extract `traceparent` và `baggage`; không có thì bắt đầu trace mới.",
          why: "Extract không được ném lỗi khi header hỏng mà trả context không có giá trị đó (https://opentelemetry.io/docs/specs/otel/context/api-propagators/). `traceparent` sai định dạng phải bị bỏ qua (https://www.w3.org/TR/trace-context/).",
        },
        {
          t: "**Gắn vào context hiện tại** — `ContextVar.set`, `als.run(store, fn)`, `ScopedValue.where(...).run(...)` hoặc `makeCurrent()`.",
          why: "Context của OpenTelemetry bất biến: ghi trả về context mới, attach trả token để detach đúng thứ tự (https://opentelemetry.io/docs/specs/otel/context/). Ở Java, `makeCurrent()` trả `Scope` phải đóng bằng try-with-resources; quên đóng có thể rò bộ nhớ.",
        },
        {
          t: "**Logger đọc từ context** — filter hoặc MDC chép `trace_id`, `request_id` vào mọi dòng log.",
          why: "Python cookbook dùng `Filter` đọc `ContextVar` rồi gắn vào `LogRecord`; `contextvars` chạy đúng cho cả threading và asyncio nên hơn thread-local (https://docs.python.org/3/howto/logging-cookbook.html). Log record của OpenTelemetry có sẵn trường `TraceId`, `SpanId` (https://opentelemetry.io/docs/specs/otel/logs/data-model/).",
        },
        {
          t: "**Copy khi qua thread** — chụp context ở thread gửi, chạy task trong bản chụp ở thread nhận.",
          why: "Python: `copy_context()` rồi `ctx.run(fn)`, chi phí O(1) (https://docs.python.org/3/library/contextvars.html). Java: `context.wrap(executor)` của OpenTelemetry, hoặc chép map MDC. Một `Context` Python không được vào hai lần cùng lúc, nên mỗi task cần bản copy riêng.",
        },
        {
          t: "**Inject khi ra khỏi process** — HTTP client và producer ghi `traceparent` vào header hoặc thuộc tính message.",
          why: "Instrumentation HTTP làm việc này tự động; queue, outbox và job hẹn giờ thì thường phải tự inject. Chi tiết với queue và outbox: xem Observability: log, metric, trace.",
        },
        {
          t: "**Dọn khi xong** — `reset(token)`, `MDC.remove`, đóng `Scope` trong `finally`.",
          why: "ThreadLocal không xoá trong pool rò sang task không liên quan, JEP 506 gọi đây là lỗ hổng bảo mật tiềm ẩn (https://openjdk.org/jeps/506). Logback dặn mỗi `put` có một `remove` trong `finally`. Binding của `ScopedValue` tự huỷ khi `run` xong, không cần bước này.",
        },
      ],
    },
    {
      title: "Ví dụ: context mất ở thread pool (Python)",
      code: {
        lang: "python",
        lines: [
          "import asyncio, contextvars",
          "from concurrent.futures import ThreadPoolExecutor",
          "",
          "request_id = contextvars.ContextVar(\"request_id\", default=\"-\")",
          "pool = ThreadPoolExecutor(max_workers=4)",
          "",
          "def log(where):",
          "    print(where, request_id.get())",
          "",
          "async def handle():",
          "    token = request_id.set(\"req-42\")",
          "    try:",
          "        loop = asyncio.get_running_loop()",
          ["        await loop.run_in_executor(pool, log, \"run_in_executor\")", "In `run_in_executor -`: mất context."],
          ["        await asyncio.wrap_future(pool.submit(log, \"submit\"))", "In `submit -`: mất context."],
          ["        await asyncio.to_thread(log, \"to_thread\")", "In `to_thread req-42`."],
          "        ctx = contextvars.copy_context()",
          ["        await loop.run_in_executor(pool, ctx.run, log, \"copy_context\")", "In `copy_context req-42`."],
          "    finally:",
          ["        request_id.reset(token)", "Trả giá trị cũ; dùng `with request_id.set(...)` từ 3.14."],
          "",
          ["asyncio.run(handle())", "Đo trên CPython 3.14.6, bản thường (có GIL)."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**ThreadLocal không dọn trong pool** làm task sau đọc dữ liệu của request trước, không chỉ rò bộ nhớ.",
          why: "Giá trị ThreadLocal sống tới khi thread chết hoặc gọi `remove`; thread của pool sống lâu và chạy task của nhiều request (https://openjdk.org/jeps/506). Hệ quả có thể là log hoặc kiểm quyền dùng nhầm user của request trước.",
        },
        {
          t: "**`InheritableThreadLocal` chỉ copy lúc tạo thread**, không copy lúc submit task vào pool.",
          why: "Javadoc: thread con nhận giá trị ban đầu khi nó được tạo (https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/InheritableThreadLocal.html). Thread của pool tạo một lần rồi dùng lại, nên task sau vẫn thấy giá trị của request lúc thread được tạo.",
        },
        {
          t: "**`ScopedValue` hợp dữ liệu truyền một chiều** như request context; ThreadLocal còn hợp cache object đắt theo thread.",
          why: "JEP 506 nêu ba vấn đề của ThreadLocal: ai cũng `set` được, sống không giới hạn, kế thừa phải copy. Scoped value bất biến và hết hạn khi `run` kết thúc (https://openjdk.org/jeps/506). Chi phí ThreadLocal với triệu virtual thread: xem Goroutine & Virtual Thread.",
        },
        {
          t: "**Node `enterWith` đổi context cho toàn bộ phần đồng bộ còn lại**; dùng `run()` thay thế.",
          why: "Gọi `enterWith` trong một event handler làm các handler sau cũng chạy trong context đó; docs khuyên `run()` và đánh dấu `enterWith` là experimental (https://nodejs.org/api/async_context.html).",
        },
        {
          t: "**Baggage là input không tin cậy** và đi tới mọi hop phía sau, kể cả API bên thứ ba.",
          why: "Baggage không có kiểm toàn vẹn, ai cũng sửa được; không dùng cho phân quyền, không đặt credential hay dữ liệu cá nhân (https://opentelemetry.io/docs/concepts/signals/baggage/). Baggage không tự vào attribute của span hay log. W3C chỉ bắt buộc truyền đủ baggage có tối đa 64 mục và 8192 byte; vượt mức tối thiểu này thì được bỏ bớt mục (https://www.w3.org/TR/baggage/).",
        },
        {
          t: "**`traceparent` từ internet** không được tin mù quáng, nhất là cờ `sampled`.",
          why: "W3C cảnh báo kẻ gọi bật `sampled` trên API công khai để đẩy chi phí tracing hoặc giả trace id trùng (https://www.w3.org/TR/trace-context/). Cách giảm: phân biệt request đã xác thực, giới hạn tốc độ ghi; bắt đầu trace mới ở cổng vào là lựa chọn tường minh, không phải mặc định.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"trace đứt ở đâu\" thì liệt kê ranh giới: thread pool, callback, queue, cron; mỗi chỗ cần copy hoặc inject.",
    "Viết test gửi request có `traceparent` rồi kiểm log của worker mang cùng `trace_id`.",
  ],
  cards: [
    [
      "Vì sao log trong `executor.submit` mất request id dù đã set `ContextVar`?",
      "Thread của pool chạy trong context riêng và `submit` không copy context. Bọc bằng `copy_context().run` hoặc dùng `asyncio.to_thread`.",
    ],
    [
      "ThreadLocal không `remove()` trong thread pool gây ra gì?",
      "Task sau trên cùng thread đọc giá trị của request trước: log sai, có thể dùng nhầm user, và giữ bộ nhớ tới khi thread chết.",
    ],
    [
      "Có nên đặt user id hay role vào baggage để service sau kiểm quyền?",
      "Không. Baggage không có kiểm toàn vẹn, ai cũng sửa được, và đi tới cả bên thứ ba. Quyền lấy từ token đã xác thực.",
    ],
  ],
});
