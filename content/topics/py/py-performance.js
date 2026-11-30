// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows) với NumPy 2.5.1; thời gian
// trong chú thích là "đo trên 3.14.6" (D202). Cython, PyO3 và bản free-threaded chỉ viết bằng lời có trích docs (D391).
BK.topic({
  id: "py-performance",
  track: "py",
  section: "py-perf",
  title: "Making Python Fast",
  goal: "Chọn cách tăng tốc code Python: thuật toán, builtin, NumPy, extension hay nhiều process",
  needs: ["py-profiling"],
  tldr: {
    t: "Mỗi bytecode tốn chi phí thông dịch, nên nhanh là **ít bytecode trên mỗi phần tử**: sửa thuật toán trước, rồi đẩy vòng lặp xuống **code C** (builtin, NumPy, extension).",
    why: "NumPy nhanh vì vòng lặp chạy trong code C biên dịch sẵn, trên mảng cùng kiểu (https://numpy.org/doc/stable/user/whatisnumpy.html).",
  },
  story: {
    problem: "Job tính điểm 10 triệu dòng chạy 40 phút bằng vòng `for`; team định viết lại cả service bằng Go.",
    idea: "Profile tìm vòng nóng, đổi cấu trúc dữ liệu, vectorize bằng NumPy; chỉ phần còn chậm mới viết bằng Rust.",
    tradeoff: "Mỗi bậc xuống C thêm build, thêm ngôn ngữ, và gỡ lỗi khó hơn.",
  },
  table: {
    head: ["Bậc", "Cách", "Hợp khi"],
    rows: [
      {
        cells: ["Thuật toán", "`set` thay list, bỏ vòng lồng", "Luôn thử trước"],
        why: "O(n²) thành O(n) thắng mọi tối ưu hằng số. Xem bảng Big-O ở list, dict, set: Internals & Big-O.",
      },
      {
        cells: ["Nâng phiên bản Python", "3.11+ có specializing interpreter", "Rẻ nhất, không sửa code"],
        why: "3.11 nhanh hơn 3.10 trung bình 1,25 lần, tuỳ workload 10–60% (https://docs.python.org/3/whatsnew/3.11.html).",
      },
      {
        cells: ["Builtin, stdlib bằng C", "`sorted`, `dict`, `collections`, `itertools`", "Việc nằm gọn trong một lời gọi C"],
        why: "Chỉ lợi khi việc của từng phần tử cũng chạy trong C. `sum(x * x for x in xs)` vẫn chạy bytecode mỗi phần tử.",
      },
      {
        cells: ["NumPy vectorize", "Phép toán trên cả mảng", "Dữ liệu số, cùng kiểu"],
        why: "Phần tử cùng kiểu và cùng kích thước trong bộ nhớ; vòng lặp nằm trong C (https://numpy.org/doc/stable/user/whatisnumpy.html).",
      },
      {
        cells: ["Cython", "Thêm khai báo kiểu, dịch ra C", "Vòng lặp nóng, muốn giữ cú pháp Python"],
        why: "Cython gần như superset của Python; tốc độ đến từ khai báo kiểu tĩnh tuỳ chọn (https://cython.readthedocs.io/en/latest/src/quickstart/overview.html).",
      },
      {
        cells: ["Rust qua PyO3", "Extension module, build bằng maturin", "Logic nặng CPU, cần an toàn bộ nhớ"],
        why: "PyO3 là binding Rust cho Python, có công cụ tạo native extension module (https://pyo3.rs/).",
      },
      {
        cells: ["Nhiều core", "`ProcessPoolExecutor`, bản free-threaded", "CPU-bound, chia được việc"],
        why: "Bản free-threaded tốn thêm khoảng 1–8% khi chạy một thread; extension chưa hỗ trợ sẽ bật lại GIL (https://docs.python.org/3/howto/free-threading-python.html).",
      },
    ],
  },
  points: [
    {
      t: "**`for` trên mảng NumPy chậm hơn trên list.** NumPy chỉ nhanh khi vòng lặp nằm trong NumPy.",
      why: "Mỗi phần tử bị bọc thành object Python khi lặp bằng `for`. Đo trên 3.14.6 cho 10⁶ phần tử: list khoảng 40 ms, mảng NumPy khoảng 80 ms, vectorize 0,5 ms.",
    },
    {
      t: "Gọi sang C tốn chi phí cố định mỗi lần; gọi cho từng phần tử nhỏ thì mất hết lợi. Gom lô, gọi một lần.",
      why: "Cùng lý do NumPy cần phép toán trên cả mảng thay vì từng phần tử.",
    },
    "Kết quả tính lại nhiều lần với cùng input: `functools.cache` (xem Decorators) thường rẻ hơn mọi cách tăng tốc khác.",
    {
      t: "**I/O-bound không cần tối ưu CPU.** Sửa query, batching, cache hoặc async.",
      why: "Ví dụ request chờ DB 200 ms còn code Python 5 ms: tăng tốc Python không đổi được phần chờ. Profile trước để biết thời gian nằm ở đâu (xem Profiling & Benchmarking).",
    },
    {
      t: "Specializing adaptive interpreter chỉ tối ưu code \"nóng\" có kiểu ổn định; code quá động bị bỏ specialization.",
      why: "Interpreter thay thao tác chung bằng bản chuyên biệt khi thấy kiểu lặp lại (https://docs.python.org/3/whatsnew/3.11.html).",
    },
    "CPU-bound trên bản có GIL: thread không chạy song song bytecode, dùng process hoặc extension nhả GIL (xem GIL & Free-threading).",
  ],
  sections: [
    {
      title: "Cùng một phép tính, bốn cách viết",
      code: {
        lang: "python",
        lines: [
          "import timeit",
          "",
          "import numpy as np",
          "",
          "N = 1_000_000",
          "xs = list(range(N))",
          "arr = np.arange(N, dtype=np.int64)",
          "",
          "def loop():",
          "    total = 0",
          "    for x in xs:",
          "        total += x * x",
          ["    return total", "Đo trên 3.14.6: khoảng 40 ms."],
          "",
          "def builtin():",
          ["    return sum(x * x for x in xs)", "Khoảng 60 ms: generator vẫn chạy bytecode mỗi phần tử."],
          "",
          "def numpy_loop():",
          "    total = 0",
          ["    for x in arr:", "Khoảng 80 ms: mỗi phần tử bị bọc thành object."],
          "        total += x * x",
          "    return total",
          "",
          "def vectorized():",
          ["    return int(np.dot(arr, arr))", "0,5 ms: cả vòng lặp nằm trong C."],
          "",
          "assert loop() == builtin() == vectorized()",
          "for f in (loop, builtin, numpy_loop, vectorized):",
          "    best = min(timeit.repeat(f, number=1, repeat=5))",
          "    print(f\"{f.__name__:11} {best * 1e3:7.1f} ms\")",
        ],
      },
    },
  ],
  tips: [
    { t: "Được hỏi vòng lặp 10⁸ phép tính: profile, đổi thuật toán, vectorize bằng NumPy, cuối cùng mới Cython hoặc Rust.", why: "Cần nhiều core thì chia process (`ProcessPoolExecutor`). Mỗi bậc xuống C thêm build và khó gỡ lỗi hơn." },
    { t: "Viết extension Rust khi profile chỉ ra một hàm CPU-bound chiếm phần lớn thời gian.", why: "Chỉ khi NumPy không biểu diễn được hàm đó; nếu được thì vectorize rẻ hơn." },
  ],
  cards: [
    ["Vì sao NumPy nhanh?", "Mảng cùng kiểu nằm liền trong bộ nhớ, vòng lặp chạy trong C biên dịch sẵn thay vì từng bytecode Python."],
    ["Lặp `for` trên mảng NumPy có nhanh không?", "Không. Mỗi phần tử bị bọc thành object Python, còn chậm hơn list. Phải dùng phép toán trên cả mảng."],
    ["Việc chờ DB chiếm 95% thời gian request thì tối ưu gì?", "Query, index, batching, cache hoặc async. Tăng tốc code Python không đổi được 95% đó."],
  ],
});
