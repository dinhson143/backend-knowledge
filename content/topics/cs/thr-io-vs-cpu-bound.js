BK.topic({
  id: "thr-io-vs-cpu-bound",
  track: "cs",
  section: "cs-os",
  title: "I/O-bound hay CPU-bound?",
  goal: "Chọn thread, process hay async theo loại tải",
  needs: ["thr-thread-vs-process"],
  tldr: {
    t: "**CPU-bound** chỉ nhanh hơn khi thêm core, nên worker ≈ số core. **I/O-bound** nhanh hơn bằng cách chờ nhiều việc cùng lúc.",
    why: "Thêm thread vượt số core không giúp việc tính toán (https://openjdk.org/jeps/444). Runtime có global lock như CPython thì thread không chạy song song việc tính: xem GIL & Free-threading.",
  },
  story: {
    problem: "Thêm 32 thread: phần gọi service nhanh hẳn, phần thumbnail chậm như cũ và CPU chỉ lên một core.",
    idea: "Tách việc theo loại tải: phần chờ dùng thread hoặc async, phần tính đưa sang process pool cỡ số core.",
    tradeoff: "Process tốn RAM và phải serialize dữ liệu; async cần thư viện async từ đầu đến cuối.",
  },
  diagrams: [
    {
      src: "content/svg/thr-io-vs-cpu-bound-timeline.svg",
      caption: "Việc tính 10 ms chờ 90 ms cần khoảng 10 thread mỗi core mới làm core bận, còn việc CPU-bound thêm thread quá số core chỉ thêm chờ.",
      source: "https://openjdk.org/jeps/444",
    },
  ],
  table: {
    head: ["Loại tải", "Dấu hiệu", "Công cụ", "Cỡ pool"],
    rows: [
      {
        cells: ["CPU-bound", "CPU gần 100%, CPU ≈ thời gian thực", "Thread hoặc process chạy song song thật", "≈ số core; Go `GOMAXPROCS`"],
        why: "Thread thứ (số core + 1) chỉ thêm context switch. Runtime có global lock (CPython) thì phải dùng process; API Python xem threading, multiprocessing, futures.",
      },
      {
        cells: ["I/O-bound", "CPU thấp, thời gian thực ≫ CPU", "Nhiều thread, event loop, virtual thread, goroutine", "Theo giới hạn phía sau, không theo core"],
        why: "Việc đang chờ không dùng CPU, nên nhiều việc chờ chồng lên nhau được. Trần thật là DB connection hay rate limit của service kia.",
      },
      {
        cells: ["Lẫn lộn (gọi API rồi xử lý nặng)", "Có cả hai pha", "I/O ở loop hoặc thread, phần nặng sang pool riêng", "Hai pool, cỡ theo loại việc"],
        why: "Một pool cho cả hai thì cỡ nào cũng sai: cỡ theo core thì thiếu chỗ chờ, cỡ theo I/O thì tranh CPU.",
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
      t: "**Bẫy container**: `os.cpu_count()` trả CPU **hệ thống**, không phải CPU limit của pod.",
      why: "Pod 2 CPU trên node 64 core vẫn thấy 64, nên pool cỡ `cpu_count()` quá lớn. Sửa bằng `PYTHON_CPU_COUNT`; tài liệu không nói hàm nào đọc cgroup (https://docs.python.org/3/library/os.html). Go 1.25 tự theo CPU limit, không theo CPU request (https://go.dev/doc/go1.25).",
    },
    {
      t: "**Async không giúp CPU-bound**: coroutine tính 2 giây làm mọi request chờ 2 giây. Việc blocking đưa ra thread, việc nặng đưa sang process hoặc worker.",
      why: "Event loop chạy mọi coroutine trên một thread, nên một bước tính dài chặn cả loop. Xem Đừng chặn event loop.",
    },
    "**Python**: GIL làm thread chỉ giúp I/O-bound; CPU-bound cần process. Xem GIL & Free-threading và threading, multiprocessing, futures.",
  ],
  tips: [
    "Hỏi làm sao nhanh hơn: hỏi lại thời gian đi đâu, **CPU hay chờ**, rồi mới chọn công cụ.",
    "Tính cỡ pool thì nhắc **giới hạn phía sau** (DB connection, rate limit), không chỉ số core.",
  ],
  cards: [
    ["Phân biệt CPU-bound và I/O-bound bằng gì?", "So `process_time()` với `perf_counter()`: gần bằng là CPU-bound, chênh nhiều là đang chờ."],
    ["Pool cho việc CPU-bound nên cỡ bao nhiêu?", "Khoảng số core; thêm nữa chỉ thêm context switch, không thêm tốc độ."],
    ["App async có bước tính 2 giây thì sao?", "Đẩy sang process hoặc worker riêng; để trong coroutine thì event loop đứng 2 giây."],
  ],
});
