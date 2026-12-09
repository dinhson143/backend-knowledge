// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6 (Windows, start method `spawn`).
// Không chạy được `fork`/`forkserver` trên máy này: hành vi của chúng lấy từ docs, ghi rõ nguồn.
// Ranh giới (D112): chọn thread hay process là bài CS (thr-thread-vs-process, thr-io-vs-cpu-bound);
// pool có giới hạn và deadlock `result()` ở thr-thread-pool; `count += 1` ở conc-race-condition.
BK.topic({
  id: "py-threading-multiprocessing",
  track: "py",
  section: "py-concurrency",
  title: "threading, multiprocessing, futures",
  goal: "Dùng đúng threading, multiprocessing, concurrent.futures và tránh lỗi pickle, fork",
  needs: ["thr-gil"],
  tldr: {
    t: "**`threading`** cho I/O-bound. **`multiprocessing`** cho CPU-bound: mỗi process một GIL, dữ liệu phải pickle. `concurrent.futures` bọc cả hai sau `submit()` và `Future`.",
    why: "Process \"side-step[s] the GIL\" nhưng chỉ chạy được object picklable (https://docs.python.org/3/library/concurrent.futures.html). Thread vẫn hợp cho I/O-bound (https://docs.python.org/3/library/threading.html).",
  },
  story: {
    problem: "Resize ảnh bằng thread không nhanh hơn; đổi sang process thì worker trên Linux thỉnh thoảng treo lúc khởi động.",
    idea: "Resize cần process; treo do `fork` chép process có thread giữ lock, nên chọn `spawn` hoặc `forkserver` tường minh.",
    tradeoff: "Process dùng mọi core nhưng khởi động chậm, tốn RAM và pickle; thread rẻ nhưng không tăng tốc CPU-bound.",
  },
  diagrams: [
    {
      src: "content/svg/py-threading-multiprocessing-process-pool.svg",
      caption: "ProcessPoolExecutor pickle hàm theo tên và đối số sang worker có GIL riêng, rồi pickle kết quả hoặc exception về Future.",
      source: "https://docs.python.org/3/library/concurrent.futures.html",
    },
  ],
  table: {
    head: ["API", "Dùng khi", "Điều cần biết"],
    rows: [
      {
        cells: ["`threading.Thread` + `queue.Queue`", "Worker sống lâu, producer–consumer", "Dừng bằng sentinel hoặc `Event`, tránh daemon"],
        why: "Daemon thread bị dừng đột ngột lúc shutdown, file và transaction có thể không được giải phóng (https://docs.python.org/3/library/threading.html).",
      },
      {
        cells: ["`ThreadPoolExecutor`", "Nhiều lời gọi I/O ngắn: HTTP, DB", "`max_workers = min(32, (os.process_cpu_count() or 1) + 4)` từ 3.13"],
        why: "Máy 16 core → 20 worker; queue không giới hạn (https://docs.python.org/3/library/concurrent.futures.html).",
      },
      {
        cells: ["`ProcessPoolExecutor`", "CPU-bound viết bằng Python", "`os.process_cpu_count()` worker (Windows tối đa 61); phải pickle"],
        why: "Hàm định nghĩa trong REPL hoặc lambda không chạy được; `__main__` phải import được (https://docs.python.org/3/library/concurrent.futures.html).",
      },
      {
        cells: ["`multiprocessing.Process`, `Pool`, `Queue`, `Manager`", "Process sống lâu, `Pool.imap`, object chia sẻ", "Queue pickle mọi thứ; proxy `Manager` chậm"],
        why: "Mọi object bỏ vào queue đều bị serialize (https://docs.python.org/3/library/multiprocessing.html). Docs khuyên tránh chia sẻ trạng thái.",
      },
      {
        cells: ["`multiprocessing.shared_memory` (3.8+)", "Mảng NumPy lớn dùng chung, không pickle", "Đúng một process `unlink()`; tự biết shape/dtype"],
        why: "`unlink()` chỉ gọi một lần mỗi block; trên Windows không có tác dụng (https://docs.python.org/3/library/multiprocessing.shared_memory.html).",
      },
      {
        cells: ["`InterpreterPoolExecutor` (3.14)", "CPU-bound, rẻ hơn process", "Subinterpreter mỗi cái một GIL; vẫn pickle"],
        why: "Callable, đối số và kết quả đều được pickle khi chuyển giữa các interpreter (https://docs.python.org/3/library/concurrent.futures.html). Xem Subinterpreters (PEP 734).",
      },
    ],
  },
  table2Title: "Start method: process con được tạo thế nào",
  table2: {
    head: ["Start method", "Cách tạo", "Mặc định ở đâu", "Rủi ro / giới hạn"],
    rows: [
      {
        cells: ["`spawn`", "Interpreter mới, import lại module chính", "Windows; macOS (từ 3.8)", "Chậm nhất; cần guard `__main__`"],
        why: "Con chỉ nhận resource cần cho `run()`. Thiếu guard thì module chạy với `spawn` hoặc `forkserver` ném `RuntimeError` (https://docs.python.org/3/library/multiprocessing.html).",
      },
      {
        cells: ["`fork`", "`os.fork()` chép process cha", "Linux, POSIX **tới 3.13**", "Cha đa thread dễ hỏng; 3.12 cảnh báo"],
        why: "Con chỉ có thread gọi `fork`, lock thread khác giữ bị khoá vĩnh viễn (https://pubs.opengroup.org/onlinepubs/9799919799/functions/fork.html). Trộn thread với `os.fork()` chưa bao giờ an toàn trên POSIX (https://docs.python.org/3/library/os.html).",
      },
      {
        cells: ["`forkserver`", "Server đơn thread dựng trước, fork ra con", "POSIX trừ macOS **từ 3.14**", "Như `spawn`; 3.15.1: thiếu thư mục tạm → `spawn`"],
        why: "Server đơn thread nên fork an toàn; 3.14 đổi mặc định để giữ hiệu năng (https://docs.python.org/3/library/multiprocessing.html; https://docs.python.org/3/whatsnew/3.14.html).",
      },
    ],
  },
  points: [
    {
      t: "**Chọn start method tường minh** — `ctx = multiprocessing.get_context(\"spawn\")` rồi `ProcessPoolExecutor(mp_context=ctx)`; không đổi trạng thái toàn cục như `set_start_method()`.",
      why: "`get_context()` là cách được ưu tiên (https://docs.python.org/3/whatsnew/3.14.html). `set_start_method()` gọi lần hai ném `RuntimeError` (https://docs.python.org/3/library/multiprocessing.html).",
    },
    {
      t: "**Pickle là hợp đồng ngầm** — hàm phải ở mức module; `submit(lambda x: x, 1)` → `PicklingError`. Gửi id hoặc đường dẫn thay vì dữ liệu lớn.",
      why: "Hàm được pickle \"by fully qualified name, not by value\" (https://docs.python.org/3/library/pickle.html). Pickle với dữ liệu ngoài: xem Serialization: json, orjson & pickle.",
    },
    {
      t: "**Exception đi theo `Future`** — `future.result()` ném lại đúng exception, kể cả qua process. Không gọi `result()` thì lỗi nằm im.",
      why: "\"this method will raise the same exception\" (https://docs.python.org/3/library/concurrent.futures.html). `as_completed` trả theo thứ tự xong trước.",
    },
    "**Dừng pool sớm** — `shutdown(cancel_futures=True)` (3.9+) chỉ huỷ việc chưa bắt đầu; việc đang chạy phải tự kiểm `Event` (https://docs.python.org/3/library/concurrent.futures.html).",
    "**Deadlock của `multiprocessing.Queue`** — con `put` object lớn, cha `join()` trước `get()` thì treo. Lấy hết dữ liệu rồi mới `join()` (https://docs.python.org/3/library/multiprocessing.html).",
    "**Primitive nhỏ nhất đủ dùng** — `Lock`, `RLock`, `Event`, `Condition.wait_for`, `BoundedSemaphore`; dữ liệu riêng từng thread dùng `threading.local()` (https://docs.python.org/3/library/threading.html).",
  ],
  sections: [
    {
      title: "Một lần submit qua ProcessPoolExecutor",
      flow: true,
      points: [
        {
          t: "**`submit()` pickle hàm và đối số** — `checksum` được pickle theo tên đầy đủ, đường dẫn theo giá trị; caller nhận `Future` ngay.",
          why: "Hàm được pickle \"by fully qualified name, not by value\" (https://docs.python.org/3/library/pickle.html). Vì vậy lambda hoặc hàm định nghĩa trong REPL không chạy được.",
        },
        {
          t: "**Worker sống cùng pool** — tạo bằng `spawn` thì worker là interpreter mới, import lại module chính.",
          why: "Mặc định `max_tasks_per_child=None` nên worker sống bằng tuổi pool (https://docs.python.org/3/library/concurrent.futures.html). Thiếu guard `__main__` thì module chạy với `spawn` ném `RuntimeError` (https://docs.python.org/3/library/multiprocessing.html).",
        },
        {
          t: "**Worker chạy trên GIL riêng** — mỗi process một GIL, nên nhiều worker dùng được nhiều core cho CPU-bound.",
          why: "Process \"side-step[s] the GIL\" (https://docs.python.org/3/library/concurrent.futures.html). Đổi lại phải trả chi phí khởi động process và pickle.",
        },
        {
          t: "**Kết quả hoặc exception đi về** — giá trị trả về, hoặc exception nếu hàm lỗi, được pickle gửi lại process chính.",
          why: "Gửi id hoặc đường dẫn thay vì dữ liệu lớn để pickle rẻ; ví dụ của bài chỉ gửi tên file.",
        },
        {
          t: "**`result()` trả hoặc ném lại** — `future.result()` ném lại đúng exception của worker; không gọi thì lỗi nằm im.",
          why: "\"this method will raise the same exception\" (https://docs.python.org/3/library/concurrent.futures.html). `as_completed` trả `Future` theo thứ tự xong trước.",
        },
      ],
    },
    {
      title: "Producer–consumer bằng threading và queue.Queue",
      code: {
        lang: "python",
        lines: [
          "import queue",
          "import threading",
          "",
          ["jobs = queue.Queue(maxsize=100)", "Có giới hạn: đầy thì producer bị chặn, tạo backpressure."],
          "results = []",
          "results_lock = threading.Lock()",
          ["STOP = object()", "Sentinel không trùng dữ liệu thật."],
          "",
          "def worker():",
          "    while True:",
          "        item = jobs.get()",
          "        if item is STOP:",
          "            break",
          ["        with results_lock:", "Khoá tường minh vẫn đúng trên bản free-threaded."],
          "            results.append(item * item)",
          "",
          "threads = [threading.Thread(target=worker) for _ in range(4)]",
          "for t in threads:",
          "    t.start()",
          "for n in range(10):",
          "    jobs.put(n)",
          ["for _ in threads:", "Mỗi worker nhận một sentinel rồi thoát."],
          "    jobs.put(STOP)",
          "for t in threads:",
          "    t.join()",
          ["print(sorted(results))", "`[0, 1, 4, 9, 16, 25, 36, 49, 64, 81]`; phải sort vì thứ tự tuỳ lịch chạy."],
        ],
      },
    },
    {
      title: "ProcessPoolExecutor với start method tường minh",
      code: {
        lang: "python",
        lines: [
          "import multiprocessing as mp",
          "from concurrent.futures import ProcessPoolExecutor, as_completed",
          "",
          ["def checksum(path):", "Mức module để con import lại được."],
          "    total = 0",
          "    for ch in path:",
          "        total = (total * 31 + ord(ch)) % 1_000_003",
          "    return path, total",
          "",
          ["if __name__ == \"__main__\":", "Thiếu guard thì con cũng tạo pool, lỗi `RuntimeError`."],
          ["    ctx = mp.get_context(\"spawn\")", "Giống nhau trên mọi OS."],
          ["    paths = [f\"img_{i}.jpg\" for i in range(8)]", "Gửi đường dẫn, pickle rẻ."],
          "    with ProcessPoolExecutor(max_workers=4, mp_context=ctx) as ex:",
          "        futures = [ex.submit(checksum, p) for p in paths]",
          ["        for fut in as_completed(futures):", "Theo thứ tự xong trước."],
          ["            path, value = fut.result()", "Exception của con được ném lại ở đây."],
          "            print(path, value)",
        ],
      },
    },
  ],
  tips: [
    "Câu \"resize 10.000 ảnh\": process cỡ số core, gửi đường dẫn; phần tải từ S3 là I/O-bound nên dùng thread hoặc asyncio, pool riêng.",
    "Câu \"vì sao `fork` có thread nguy hiểm\": con nhận lock đang giữ mà không thread nào nhả; 3.14 bỏ `fork` khỏi mặc định.",
  ],
  cards: [
    ["Vì sao lambda không gửi được sang `ProcessPoolExecutor`?", "Hàm được pickle theo tên để con import lại; lambda không có tên tra được, nên `PicklingError`."],
    ["Start method mặc định ở 3.14?", "Linux (POSIX trừ macOS): `forkserver`; macOS và Windows: `spawn`. Trước 3.14 Linux dùng `fork`."],
    ["Vì sao cần `if __name__ == \"__main__\":` với multiprocessing?", "Con import lại module chính; thiếu guard thì code tạo process chạy lại và ném `RuntimeError`."],
  ],
  related: ["fork-exec", "deadlock"],
});
