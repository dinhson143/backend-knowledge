BK.topic({
  id: "thr-io-vs-cpu-bound",
  track: "cs",
  section: "cs-os",
  title: "I/O-bound hay CPU-bound?",
  goal: "Chọn thread, process hay async theo loại tải",
  needs: ["thr-thread-vs-process"],
  tldr: {
    t: "**CPU-bound** chỉ nhanh hơn khi thêm core, nên worker ≈ số core. **I/O-bound** nhanh hơn bằng cách chờ nhiều việc cùng lúc. Python: thread giúp I/O, CPU-bound cần process.",
    why: "Thêm thread vượt số core không giúp việc tính toán (https://openjdk.org/jeps/444). CPython có GIL nên chỉ một thread chạy code Python tại một thời điểm (https://docs.python.org/3/library/threading.html).",
  },
  story: {
    problem: "Thêm 32 thread: phần gọi service nhanh hẳn, phần thumbnail chậm như cũ và CPU chỉ lên một core.",
    idea: "Tách việc theo loại tải: phần chờ dùng thread hoặc async, phần tính đưa sang process pool cỡ số core.",
    tradeoff: "Process tốn RAM và phải pickle dữ liệu; async cần thư viện async từ đầu đến cuối.",
  },
  table: {
    head: ["Loại tải", "Dấu hiệu", "Python", "Java / Go"],
    rows: [
      {
        cells: ["CPU-bound", "CPU gần 100%, CPU ≈ thời gian thực", "`ProcessPoolExecutor` cỡ số core", "Pool cỡ số core; Go `GOMAXPROCS`"],
        why: "Thread thứ (số core + 1) chỉ thêm context switch. `ProcessPoolExecutor` tránh GIL nhưng chỉ gửi được object pickle được (https://docs.python.org/3/library/concurrent.futures.html).",
      },
      {
        cells: ["I/O-bound", "CPU thấp, thời gian thực ≫ CPU", "`ThreadPoolExecutor` hoặc `asyncio`", "Nhiều thread, virtual thread, goroutine"],
        why: "GIL luôn được nhả khi thread làm I/O nên các thread chờ song song. Chỉ phần code Python giữa các lời gọi I/O mới tranh nhau GIL (https://docs.python.org/3/glossary.html#term-global-interpreter-lock).",
      },
      {
        cells: ["Lẫn lộn (gọi API rồi xử lý nặng)", "Có cả hai pha", "I/O ở loop, phần nặng `run_in_executor`", "Hai pool, cỡ theo loại việc"],
        why: "Một pool cho cả hai thì cỡ nào cũng sai. Truyền `ProcessPoolExecutor` vào `run_in_executor` (https://docs.python.org/3/library/asyncio-eventloop.html).",
      },
    ],
  },
  points: [
    {
      t: "**Đo trước khi đoán**: `process_time()` gần bằng `perf_counter()` là CPU-bound, nhỏ hơn nhiều là đang chờ.",
      why: "`time.process_time()` chỉ cộng thời gian CPU của process và không tính lúc ngủ, còn `time.perf_counter()` đo thời gian thực. Nếu CPU nhỏ hơn nhiều thì thời gian đang đi vào chờ I/O hoặc lock (https://docs.python.org/3/library/time.html).",
    },
    {
      t: "**Số thread cho I/O-bound** ≈ `N × (1 + W/C)`: chờ 90 ms, tính 10 ms, 8 core thì khoảng 80 thread.",
      why: "Đây là phép chia thời gian; trần thật thường là DB connection hay giới hạn của service kia.",
    },
    {
      t: "**Little's Law**: đồng thời = throughput × latency. Latency 50 ms, 2.000 request/giây thì cần 100 request cùng lúc.",
      why: "Với I/O-bound, số thread hết trước CPU; đó là lý do có async và virtual thread (https://openjdk.org/jeps/444).",
    },
    {
      t: "**Mặc định của executor** phản ánh loại tải: thread pool thừa thread cho I/O, process pool bằng số core.",
      why: "`ThreadPoolExecutor` dùng `min(32, (os.process_cpu_count() or 1) + 4)`, `ProcessPoolExecutor` dùng `os.process_cpu_count()`. +4 giữ ít nhất 5 worker cho I/O, trần 32 tránh dùng quá tài nguyên (https://docs.python.org/3/library/concurrent.futures.html). Từ 3.13 có bản free-threaded nhưng không mặc định.",
    },
    {
      t: "**Bẫy container**: `os.cpu_count()` trả CPU **hệ thống**, không phải CPU limit của pod.",
      why: "Pod 2 CPU trên node 64 core vẫn thấy 64, nên pool cỡ `cpu_count()` quá lớn. Sửa bằng `PYTHON_CPU_COUNT`; tài liệu không nói hàm nào đọc cgroup (https://docs.python.org/3/library/os.html). Go 1.25 tự theo CPU limit, không theo CPU request (https://go.dev/doc/go1.25).",
    },
    {
      t: "**Async không giúp CPU-bound**: coroutine tính 2 giây làm mọi request chờ 2 giây. Blocking đưa ra `asyncio.to_thread`, việc nặng đưa sang process pool.",
      why: "Thread vẫn vướng GIL với code Python thuần, nên process pool mới chạy trên core khác (https://docs.python.org/3/library/asyncio-task.html).",
    },
  ],
  sections: [
    {
      title: "Chọn công cụ theo tải (Python)",
      table: {
        head: ["Code", "Dùng khi", "Vì sao"],
        rows: [
          {
            cells: ["`with ThreadPoolExecutor(max_workers=50) as ex: list(ex.map(fetch, urls))`", "Gọi 1.000 URL", "50 lời gọi chờ cùng lúc"],
            why: "Cỡ 50 do giới hạn của server kia quyết định, không phải số core.",
          },
          {
            cells: ["`with ProcessPoolExecutor() as ex: list(ex.map(resize, paths))`", "Resize 10.000 ảnh bằng Python", "Mỗi process có GIL riêng"],
            why: "Hàm và tham số phải pickle được: lambda hay hàm lồng không gửi được.",
          },
          {
            cells: ["`await asyncio.gather(*(client.get(u) for u in urls))`", "Hàng nghìn kết nối, thư viện async", "Một thread giữ mọi kết nối"],
            why: "Event loop dùng epoll chờ nhiều socket. Một lời gọi blocking chặn cả loop.",
          },
          {
            cells: ["`await loop.run_in_executor(proc_pool, render_pdf, data)`", "App async có bước tính nặng", "Loop vẫn phục vụ request khác"],
            why: "Truyền `None` thì dùng thread pool mặc định, chỉ hợp cho blocking I/O.",
          },
        ],
      },
    },
  ],
  tips: [
    "Hỏi làm sao nhanh hơn: hỏi lại thời gian đi đâu, **CPU hay chờ**, rồi mới chọn công cụ.",
    "Tính cỡ pool thì nhắc **giới hạn phía sau** (DB connection, rate limit), không chỉ số core.",
  ],
  cards: [
    ["Phân biệt CPU-bound và I/O-bound bằng gì?", "So `process_time()` với `perf_counter()`: gần bằng là CPU-bound, chênh nhiều là đang chờ."],
    ["Vì sao thêm thread không giúp Python thuần CPU-bound?", "GIL chỉ cho một thread chạy code Python; cần process hoặc thư viện C nhả GIL."],
    ["App async có bước tính 2 giây thì sao?", "Đưa sang process pool bằng `run_in_executor`; để trong coroutine thì loop đứng 2 giây."],
  ],
});
