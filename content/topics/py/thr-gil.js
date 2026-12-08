// Id giữ tiền tố `thr-` (D112): bài từng được lên kế hoạch ở Nền tảng CS, chuyển sang nhánh Python.
// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6 bản mặc định (có GIL, Windows, 16 core).
// Máy này không có bản free-threaded: hành vi của bản đó lấy từ docs, ghi rõ nguồn.
BK.topic({
  id: "thr-gil",
  track: "py",
  section: "py-concurrency",
  title: "GIL & Free-threading",
  goal: "Biết khi nào multithreading Python có ích và khi nào không",
  needs: ["thr-io-vs-cpu-bound"],
  tldr: {
    t: "**GIL** cho **một thread chạy bytecode** mỗi lúc. Thread vẫn có ích cho I/O-bound; CPU-bound Python thuần không nhanh hơn. Bản free-threaded chính thức từ 3.14 nhưng chưa mặc định.",
    why: "\"the GIL is always released when doing I/O\" (https://docs.python.org/3/glossary.html). Free-threading ở 3.14 \"officially supported but still optional\" (https://peps.python.org/pep-0779/).",
  },
  story: {
    problem: "Job checksum Python thuần bọc trong 16 thread vẫn chạy 40 phút, CPU tổng chỉ quanh một core.",
    idea: "Vòng lặp Python cần GIL nên các thread chờ nhau; dùng process, `hashlib` nhả GIL, hoặc bản free-threaded.",
    tradeoff: "GIL làm code đơn thread nhanh; bỏ GIL thì chậm vài phần trăm, tốn RAM, extension C phải viết lại.",
  },
  diagrams: [
    {
      src: "content/svg/thr-gil-timeline.svg",
      caption: "CPU-bound thì các thread thay phiên giữ GIL nên không nhanh hơn, còn I/O-bound thì thread nhả GIL khi chờ nên các lần chờ chồng lên nhau.",
      source: "https://docs.python.org/3/library/sys.html#sys.setswitchinterval",
    },
  ],
  table: {
    head: ["Tình huống", "Bản mặc định (có GIL)", "Bản free-threaded (3.13t, 3.14t)"],
    rows: [
      {
        cells: ["Vòng lặp Python thuần, CPU-bound, 4 thread", "≈ tuần tự (0,71 s so với 0,69 s)", "Song song thật trên nhiều core"],
        why: "Đo bằng khối code bên dưới trên 3.14.6. Do GIL \"only one thread can execute Python code at once\" (https://docs.python.org/3/library/threading.html).",
      },
      {
        cells: ["I/O-bound: chờ network, disk, `time.sleep`", "Song song: 4 × 0,5 s mất 0,50 s", "Như bản mặc định"],
        why: "Thread nhả GIL khi chờ I/O (https://docs.python.org/3/glossary.html), nên `ThreadPoolExecutor` hợp với HTTP client, driver DB đồng bộ.",
      },
      {
        cells: ["Thư viện C tính nặng: `hashlib`, `zlib`, NumPy", "Song song nếu thư viện nhả GIL", "Song song; extension không hỗ trợ bật GIL"],
        why: "`hashlib` nhả GIL với dữ liệu trên 2047 byte (https://docs.python.org/3/library/hashlib.html). Extension chưa đánh dấu làm GIL bật lại kèm cảnh báo (https://docs.python.org/3/howto/free-threading-python.html).",
      },
      {
        cells: ["`count += 1` từ nhiều thread", "Vẫn race: nhiều lệnh bytecode không atomic", "Vẫn race; cần `threading.Lock`"],
        why: "`dict`, `list`, `set` có lock nội bộ chống hỏng cấu trúc, nhưng docs khuyên dùng `Lock` (https://docs.python.org/3/howto/free-threading-python.html).",
      },
      {
        cells: ["Code đơn thread", "Nhanh nhất", "Chậm vài phần trăm, tốn RAM hơn"],
        why: "Biased reference counting, lock từng object, mimalloc tốn chi phí cả khi một thread (https://peps.python.org/pep-0703/).",
      },
    ],
  },
  points: [
    {
      t: "**Vì sao có GIL** — refcount đổi mỗi phép gán; hai thread sửa không lock thì đếm sai. Lock chung rẻ nhất cho code đơn thread.",
      why: "Lock chung \"simplifies the CPython implementation\" (https://docs.python.org/3/glossary.html). PEP 703 phải thay phần này bằng biased reference counting (https://peps.python.org/pep-0703/).",
    },
    {
      t: "**GIL chuyển giữa thread** — sau mỗi switch interval (`sys.getswitchinterval()` → `0.005` trên 3.14.6) hoặc khi vào I/O. Hệ điều hành chọn thread chạy tiếp.",
      why: "\"The interpreter doesn't have its own scheduler\" (https://docs.python.org/3/library/sys.html). Hàm C chạy lâu không nhả GIL làm mọi thread khác đứng.",
    },
    {
      t: "**Free-threading theo phiên bản** — 3.13 thử nghiệm; 3.14 chính thức (PEP 779, phase II), xong phần PEP 703. Chưa bản nào mặc định.",
      why: "Installer macOS/Windows có tuỳ chọn cài từ 3.13 (https://docs.python.org/3/howto/free-threading-python.html). 3.14 bật lại specializing interpreter (https://docs.python.org/3/whatsnew/3.14.html).",
    },
    {
      t: "**Cái giá khác nhau theo nguồn** — chậm tối đa 15% (PEP 779), 5–10% (What's New 3.14), 1–8% (HOWTO docs 3.15).",
      why: "PEP 779 đặt ngưỡng chấp nhận chậm ≤ 15% và RAM ≤ 20%; hai tài liệu kia là số đo ở hai thời điểm khác nhau (https://peps.python.org/pep-0779/, https://docs.python.org/3/whatsnew/3.14.html, https://docs.python.org/3/howto/free-threading-python.html). Trả lời \"vài phần trăm\" kèm phiên bản.",
    },
    {
      t: "**Kiểm tra bản đang chạy** — `sysconfig.get_config_var(\"Py_GIL_DISABLED\")` cho build, `sys._is_gil_enabled()` cho trạng thái thật. Ép bằng `PYTHON_GIL` hoặc `-X gil`.",
      why: "Hai giá trị có thể khác khi extension bật lại GIL (https://docs.python.org/3/howto/free-threading-python.html). `-X gil` thắng biến môi trường, có từ 3.13 (https://docs.python.org/3/using/cmdline.html).",
    },
    {
      t: "**Free-threaded không tự thread-safe** — code \"đúng nhờ GIL\" cần lock tường minh.",
      why: "Bỏ GIL thì khoảng chen ngang giữa các thread nhiều hơn hẳn, nên iterator dùng chung giữa thread có thể sót hoặc lặp phần tử. Điều này nằm trong \"Known limitations\" của HOWTO (https://docs.python.org/3/howto/free-threading-python.html).",
    },
    {
      t: "**Cách khác dùng nhiều core** — process, subinterpreter mỗi cái một GIL qua `InterpreterPoolExecutor` (3.14), hoặc thư viện C nhả GIL.",
      why: "PEP 684 cho mỗi interpreter một GIL (https://peps.python.org/pep-0684/). Subinterpreter còn tốn RAM, nhiều extension chưa tương thích (https://docs.python.org/3/whatsnew/3.14.html).",
    },
  ],
  sections: [
    {
      title: "GIL chuyển giữa các thread",
      flow: true,
      points: [
        {
          t: "**Một thread giữ GIL** — thread 1 chạy bytecode; thread 2 muốn chạy code Python phải chờ.",
          why: "Do GIL \"only one thread can execute Python code at once\" (https://docs.python.org/3/library/threading.html). Lock chung giữ refcount đúng mà không cần lock từng object (https://docs.python.org/3/glossary.html).",
        },
        {
          t: "**Hết switch interval thì đổi lượt** — sau khoảng `0.005` giây GIL được chuyển; hệ điều hành chọn thread chạy tiếp.",
          why: "\"The interpreter doesn't have its own scheduler\" (https://docs.python.org/3/library/sys.html). Hàm C chạy lâu không nhả GIL làm mọi thread khác đứng.",
        },
        {
          t: "**CPU-bound chỉ thay phiên** — 4 thread chạy vòng lặp Python thuần mất 0,69 s, chạy tuần tự 0,71 s.",
          why: "Đo bằng khối code của bài trên 3.14.6. Muốn nhiều core thì dùng process, thư viện C nhả GIL hoặc bản free-threaded.",
        },
        {
          t: "**I/O-bound nhả GIL khi chờ** — thread vào I/O thì nhả GIL, thread khác chạy ngay.",
          why: "\"the GIL is always released when doing I/O\" (https://docs.python.org/3/glossary.html). Xong I/O, thread phải giành lại GIL mới chạy tiếp code Python.",
        },
        {
          t: "**Các lần chờ chồng lên nhau** — 4 thread, mỗi thread chờ 0,5 s, chỉ mất 0,50 s tổng.",
          why: "Đo bằng khối code của bài trên 3.14.6. Vì vậy `ThreadPoolExecutor` hợp với HTTP client và driver DB đồng bộ.",
        },
      ],
    },
    {
      title: "Đo GIL: CPU-bound với thread, process; I/O-bound với thread",
      code: {
        lang: "python",
        lines: [
          "import sys",
          "import sysconfig",
          "import time",
          "from concurrent.futures import ProcessPoolExecutor, ThreadPoolExecutor",
          "",
          ["def cpu(n):", "Python thuần: phải giữ GIL."],
          "    while n:",
          "        n -= 1",
          "",
          ["def io(_):", "`time.sleep` nhả GIL như chờ socket."],
          "    time.sleep(0.5)",
          "",
          "def bench(label, pool_cls, fn, arg):",
          "    t0 = time.perf_counter()",
          "    with pool_cls(max_workers=4) as pool:",
          "        list(pool.map(fn, [arg] * 4))",
          "    print(f\"{label}: {time.perf_counter() - t0:.2f}s\")",
          "",
          ["if __name__ == \"__main__\":", "Bắt buộc với `spawn`/`forkserver`."],
          "    print(\"free-threaded build:\", sysconfig.get_config_var(\"Py_GIL_DISABLED\") == 1)",
          "    print(\"GIL enabled now:\", sys._is_gil_enabled())",
          "    t0 = time.perf_counter()",
          "    for _ in range(4):",
          "        cpu(10_000_000)",
          "    print(f\"cpu sequential: {time.perf_counter() - t0:.2f}s\")",
          ["    bench(\"cpu 4 threads\", ThreadPoolExecutor, cpu, 10_000_000)", "0,71 s tuần tự, 0,69 s với 4 thread; số tuỳ máy."],
          ["    bench(\"cpu 4 processes\", ProcessPoolExecutor, cpu, 10_000_000)", "0,41 s, dù tốn khởi động process và pickle."],
          ["    bench(\"io 4 threads\", ThreadPoolExecutor, io, None)", "Khoảng 0,5 s: các thread chờ cùng lúc."],
        ],
      },
    },
  ],
  tips: [
    "Câu \"Python có thread thật không?\": có thread OS thật nhưng một thread chạy bytecode; I/O-bound dùng thread/asyncio, CPU-bound dùng process hoặc free-threaded.",
    "Câu \"bỏ GIL hết lo race?\": ngược lại, GIL chỉ bảo vệ interpreter, bỏ GIL làm race lộ ra nhiều hơn.",
  ],
  cards: [
    ["GIL là gì?", "Lock của CPython cho một thread chạy bytecode tại một thời điểm; luôn nhả khi làm I/O."],
    ["Thread có giúp code Python thuần CPU-bound không?", "Không trên bản mặc định. Dùng process, thư viện C nhả GIL, hoặc bản free-threaded."],
    ["Free-threaded Python có từ bản nào, đã mặc định chưa?", "Thử nghiệm từ 3.13, chính thức từ 3.14 (PEP 779), chưa mặc định."],
  ],
  related: ["ctx-switch"],
});
