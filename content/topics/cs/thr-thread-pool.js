BK.topic({
  id: "thr-thread-pool",
  track: "cs",
  section: "cs-os",
  title: "Thread Pool",
  goal: "Chọn kích thước pool, queue và cách từ chối khi đầy",
  needs: ["thr-io-vs-cpu-bound"],
  tldr: {
    t: "Pool gồm **worker**, **task queue** và **rejection policy**. Ba câu phải trả lời: bao nhiêu worker, queue dài bao nhiêu (phải có giới hạn), đầy thì làm gì.",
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
      t: "**Thứ tự của `ThreadPoolExecutor`**: dưới `corePoolSize` thì tạo thread; đủ core thì **vào queue**; queue đầy mới tạo thêm tới `maximumPoolSize`; vẫn đầy thì từ chối.",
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
      why: "Pool chung thì phụ thuộc chậm nhất giữ hết worker. Kết hợp timeout và circuit breaker ở bài `resilience`.",
    },
    {
      t: "**Exception bị nuốt** trong `Future`: không ai gọi `result()` thì không ai thấy lỗi. Đọc kết quả hoặc gắn `add_done_callback` để log.",
    },
    {
      t: "**Dừng pool**: `shutdown(wait=True, cancel_futures=True)` huỷ task chưa bắt đầu, task đang chạy chạy tới hết (từ 3.9).",
      why: "Đây là bước drain của graceful shutdown khi nhận `SIGTERM`.",
    },
    {
      t: "**Không pool virtual thread**: mỗi task một cái, giới hạn bằng semaphore (https://openjdk.org/jeps/444).",
      why: "Pool tồn tại vì platform thread đắt; thread rẻ thì chỉ còn nhu cầu giới hạn.",
    },
  ],
  sections: [
    {
      title: "Python: pool có backpressure",
      table: {
        head: ["Code", "Làm gì", "Vì sao"],
        rows: [
          {
            cells: ["`pool = ThreadPoolExecutor(max_workers=20)`", "20 worker gọi API", "Cỡ theo sức chịu của API"],
            why: "Để mặc định thì số worker theo số CPU, không liên quan tới API.",
          },
          {
            cells: ["`slots = threading.BoundedSemaphore(100)`", "Tối đa 100 việc: 20 chạy, 80 chờ", "Thay queue giới hạn Python không có"],
            why: "`BoundedSemaphore` ném `ValueError` khi release nhiều hơn acquire (https://docs.python.org/3/library/threading.html).",
          },
          {
            cells: ["`if not slots.acquire(timeout=0.5): raise Overloaded()`", "Đầy quá 0,5 giây thì từ chối", "Tương đương `AbortPolicy`"],
            why: "Bỏ `timeout` thì producer tự chậm lại, giống `CallerRunsPolicy`.",
          },
          {
            cells: ["`fut = pool.submit(job); fut.add_done_callback(lambda f: slots.release())`", "Trả chỗ khi xong, kể cả lỗi", "Callback chạy cả khi task lỗi"],
            why: "Quên release thì sau 100 việc pool coi như đầy vĩnh viễn.",
          },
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
    "Sự cố OOM hay latency tăng dần: nhắc `newFixedThreadPool` dùng queue không giới hạn.",
  ],
  cards: [
    ["`ThreadPoolExecutor` vượt `corePoolSize` khi nào?", "Chỉ khi queue đầy. Queue vô hạn thì không bao giờ."],
    ["Python giới hạn queue của pool thế nào?", "Không có tham số; dùng `BoundedSemaphore`: acquire trước `submit`, release trong `add_done_callback`."],
    ["Deadlock trong thread pool xảy ra thế nào?", "Mọi worker chờ task khác cùng pool, nên task được chờ không có worker chạy."],
  ],
});
