BK.topic({
  id: "thr-thread-pool",
  track: "cs",
  section: "cs-os",
  title: "Thread Pool",
  goal: "Chọn kích thước pool, queue và cách từ chối khi đầy",
  needs: ["thr-io-vs-cpu-bound"],
  tldr: {
    t: "Pool gồm worker, **task queue** và **rejection policy**. Ba câu phải trả lời: bao nhiêu worker, queue dài bao nhiêu (phải có giới hạn), đầy thì làm gì.",
    why: "Queue không đáy dồn tải vào RAM tới khi OOM, latency tăng theo độ dài queue. Queue có giới hạn tránh cạn tài nguyên (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html).",
  },
  story: {
    problem: "`newFixedThreadPool(20)` gọi API chậm lên 5 giây: queue vô hạn chứa vài triệu task, heap đầy, cả service OOM.",
    idea: "Giới hạn queue, chọn hành vi khi đầy, và tách pool riêng cho từng phụ thuộc.",
    tradeoff: "Queue ngắn thì từ chối sớm; queue dài thì latency xấu và che mất sự cố.",
  },
  table: {
    head: ["Thành phần", "Chọn thế nào", "Sai thì sao"],
    rows: [
      {
        cells: ["Số worker", "CPU-bound ≈ số core; I/O-bound theo chờ/tính", "Ít: việc xếp hàng. Nhiều: dồn tải DB"],
        why: "Giới hạn phía sau thường thắng: 200 worker gọi DB 50 connection thì 150 worker chỉ đứng chờ.",
      },
      {
        cells: ["Task queue", "Có giới hạn, theo latency chấp nhận được", "Vô hạn: hết RAM, `maximumPoolSize` vô tác dụng"],
        why: "Queue vô hạn thì không bao giờ quá `corePoolSize` thread. `newFixedThreadPool` dùng đúng loại queue này (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html).",
      },
      {
        cells: ["Rejection policy", "Báo lỗi, chạy ở thread gọi, hoặc bỏ", "Bỏ âm thầm thì mất dữ liệu"],
        why: "`AbortPolicy` mặc định; `CallerRunsPolicy` làm chậm producer (backpressure); `DiscardPolicy` chỉ khi không ai cần việc đó xong.",
      },
    ],
  },
  points: [
    {
      t: "**Thứ tự `ThreadPoolExecutor`**: dưới `corePoolSize` thì tạo thread; đủ core thì **vào queue**; queue đầy mới tạo thêm tới `maximumPoolSize`; vẫn đầy thì từ chối.",
      why: "Pool không tăng lên max khi bận, chỉ khi **queue đầy**.",
    },
    {
      t: "**Python `ThreadPoolExecutor` không giới hạn queue**: `submit()` luôn nhận việc. Tự giới hạn bằng `threading.BoundedSemaphore` quanh `submit`.",
      why: "Chỉ từ chối sau `shutdown()` hoặc khi `initializer` lỗi; `map()` có `buffersize` từ 3.14 (https://docs.python.org/3/library/concurrent.futures.html).",
    },
    {
      t: "**Deadlock trong pool**: mọi worker chờ kết quả của task khác **cùng pool**, nên task được chờ không ai chạy.",
      why: "Không chờ trong pool, hoặc dùng pool riêng cho việc con.",
    },
    {
      t: "**Bulkhead**: mỗi phụ thuộc chậm một pool riêng, API thanh toán chậm chỉ làm cạn pool thanh toán.",
      why: "Pool chung thì phụ thuộc chậm nhất giữ hết worker. Kết hợp timeout và circuit breaker ở bài Timeout, Retry & Circuit Breaker.",
    },
    {
      t: "**Không pool virtual thread** (Java 21+): mỗi task một virtual thread qua `newVirtualThreadPerTaskExecutor()`, còn giới hạn đồng thời thì dùng semaphore.",
      why: "Pool sinh ra để chia sẻ thứ đắt là platform thread; virtual thread rẻ nên không cần. Dùng pool cỡ 20 để chặn 20 request tới service là thói quen cũ, JEP 444 khuyên thay bằng semaphore (https://openjdk.org/jeps/444).",
    },
    {
      t: "**Exception bị nuốt** trong `Future`: không ai gọi `result()` thì không ai thấy lỗi. Đọc kết quả hoặc gắn `add_done_callback` để log.",
    },
    {
      t: "**Dừng pool**: `shutdown(wait=True, cancel_futures=True)` huỷ task chưa bắt đầu, task đang chạy chạy tới hết (từ 3.9).",
      why: "Đây là bước drain của graceful shutdown khi nhận `SIGTERM`.",
    },
  ],
  sections: [
    {
      title: "Python: pool có backpressure",
      code: {
        lang: "python",
        lines: [
          "import threading",
          "from concurrent.futures import ThreadPoolExecutor",
          "",
          "class Overloaded(Exception):",
          "    pass",
          "",
          ["pool = ThreadPoolExecutor(max_workers=20)", "20 worker, cỡ theo sức chịu của API. Để mặc định thì số worker theo số CPU, không liên quan tới API."],
          ["slots = threading.BoundedSemaphore(100)", "Tối đa 100 việc: 20 chạy, 80 chờ. Thay queue giới hạn mà Python không có; release thừa thì ném `ValueError` (https://docs.python.org/3/library/threading.html)."],
          "",
          "def submit(job):",
          ["    if not slots.acquire(timeout=0.5):", "Đầy quá 0,5 giây thì từ chối, tương đương `AbortPolicy`. Bỏ `timeout` thì producer tự chậm lại, giống `CallerRunsPolicy`."],
          "        raise Overloaded()",
          "    fut = pool.submit(job)",
          ["    fut.add_done_callback(lambda f: slots.release())", "Trả chỗ khi xong, kể cả khi task lỗi. Quên release thì sau 100 việc pool coi như đầy vĩnh viễn."],
          "    return fut",
          "",
          "gate = threading.Event()",
          ["def slow_api():", "Giả lập API chậm: mọi việc chờ tới khi `gate` mở."],
          "    gate.wait()",
          "",
          "futs = [submit(slow_api) for _ in range(100)]",
          "try:",
          "    submit(slow_api)",
          "except Overloaded:",
          ["    print(\"việc thứ 101 bị từ chối\")", "In ra sau 0,5 giây."],
          "gate.set()",
          "pool.shutdown()",
          ["assert all(slots.acquire(blocking=False) for _ in range(100))", "Sau `shutdown()` mọi callback đã chạy: đủ 100 chỗ được trả lại."],
          "print(\"ok\")",
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/thr-thread-pool-execute.svg",
      caption: "ThreadPoolExecutor chỉ tạo thêm thread vượt corePoolSize khi queue đầy, và chỉ gọi rejection policy khi đã đủ maximumPoolSize.",
      source: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html",
    },
  ],
  tips: [
    "Hỏi cỡ pool thì nói **ba con số**: worker, độ dài queue, hành vi khi đầy, kèm lý do.",
  ],
  cards: [
    ["`ThreadPoolExecutor` vượt `corePoolSize` khi nào?", "Chỉ khi queue đầy. Queue vô hạn thì không bao giờ."],
    ["Python giới hạn queue của pool thế nào?", "Không có tham số; dùng `BoundedSemaphore`: acquire trước `submit`, release trong `add_done_callback`."],
    ["Deadlock trong thread pool xảy ra thế nào?", "Mọi worker chờ task khác cùng pool, nên task được chờ không có worker chạy."],
  ],
});
