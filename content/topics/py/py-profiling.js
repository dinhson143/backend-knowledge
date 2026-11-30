// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); con số trong chú thích là
// "đo trên 3.14.6" (D202). `profiling.sampling`/`profiling.tracing` (3.15) và `perf` (Linux) chỉ viết bằng lời (D391).
BK.topic({
  id: "py-profiling",
  track: "py",
  section: "py-perf",
  title: "Profiling & Benchmarking",
  goal: "Đo bằng timeit, cProfile, tracemalloc và sampling profiler trước khi tối ưu code Python",
  needs: ["py-builtin-types-complexity", "code-complexity-perf"],
  tldr: {
    t: "**Đo trước, sửa sau.** `timeit` so hai đoạn nhỏ, `cProfile` chỉ ra hàm tốn thời gian, `tracemalloc` chỉ ra dòng cấp phát bộ nhớ. Production dùng **sampling profiler**.",
    why: "Deterministic profiler theo dõi mọi lần gọi và trả về; sampling profiler lấy mẫu định kỳ nên ít overhead hơn (https://docs.python.org/3/library/profile.html).",
  },
  story: {
    problem: "Endpoint chậm, team đoán do JSON và viết lại serializer, nhưng 90% thời gian nằm ở một vòng `x not in list`.",
    idea: "Chạy profiler trên request thật, sắp theo `cumtime` để tìm nhánh tốn, rồi `tottime` để tìm hàm tự tốn.",
    tradeoff: "Deterministic profiler làm chậm code đang đo và lệch số; sampling profiler nhẹ nhưng chỉ cho tỉ lệ tương đối.",
  },
  table: {
    head: ["Câu hỏi", "Công cụ", "Lưu ý"],
    rows: [
      {
        cells: ["Đoạn nhỏ nào nhanh hơn?", "`timeit`, `python -m timeit`", "Lấy min; GC tắt khi đo"],
        why: "Giá trị thấp nhất là cận dưới của máy; giá trị cao hơn thường do process khác chen vào (https://docs.python.org/3/library/timeit.html).",
      },
      {
        cells: ["Hàm nào ăn thời gian?", "`cProfile` + `pstats`", "Deterministic, overhead trên mỗi lời gọi"],
        why: "Từ 3.15 `cProfile` là alias của `profiling.tracing`; `profile` thuần Python bị deprecated, bỏ ở 3.17 (https://docs.python.org/3/library/profile.html).",
      },
      {
        cells: ["Process production đang chậm?", "`profiling.sampling` (3.15)", "Sampling, gắn được vào process đang chạy"],
        why: "PEP 799 gom hai profiler vào package `profiling`; profiler sampling không chèn code vào từng lời gọi (https://peps.python.org/pep-0799/).",
      },
      {
        cells: ["Thời gian nằm trong C, kernel?", "`perf` với `python -X perf`", "Từ 3.12; Linux, macOS một số kiến trúc"],
        why: "Không bật thì `perf` chỉ thấy `_PyEval_EvalFrameDefault`; bật thì thấy tên hàm Python (https://docs.python.org/3/howto/perf_profiling.html).",
      },
      {
        cells: ["Bộ nhớ tăng ở dòng nào?", "`tracemalloc`", "So hai snapshot theo `lineno`"],
        why: "`get_traced_memory()` trả `(current, peak)`; lưu nhiều frame thì tốn CPU và bộ nhớ hơn (https://docs.python.org/3/library/tracemalloc.html).",
      },
    ],
  },
  points: [
    {
      t: "Đọc `pstats`: **`cumtime`** gồm hàm con, tìm nhánh tốn; **`tottime`** chỉ tính thân hàm, tìm chỗ tự tốn.",
      why: "Phép `in` trên list là bytecode, không phải lời gọi hàm, nên chỉ hiện thành `tottime` lớn của hàm chứa nó.",
    },
    "Chạy cả script: `python -m cProfile -s cumtime app.py`; lưu file bằng `-o out.prof` để mở lại bằng `pstats`.",
    {
      t: "Tracing profiler có thể **tắt tối ưu** của interpreter, nên số đo lệch với lúc chạy thật.",
      why: "PEP 799 nêu tracing profiler làm mất specializing adaptive interpreter (PEP 659); sampling không chèn code nên không bị (https://peps.python.org/pep-0799/).",
    },
    {
      t: "Benchmark phải giống thật: dữ liệu cùng cỡ, chạy nhiều lần, so trên cùng máy và cùng phiên bản Python.",
      why: "Dict 10 phần tử và 10 triệu phần tử có hành vi cache CPU khác nhau; một lần chạy dính nhiễu của process khác.",
    },
    "Tìm leak: chụp snapshot trước và sau N request, `compare_to(old, \"lineno\")` liệt kê dòng tăng nhiều nhất (https://docs.python.org/3/library/tracemalloc.html).",
    "Bật `tracemalloc` từ đầu bằng `python -X tracemalloc=25` để lưu 25 frame mỗi traceback (https://docs.python.org/3/library/tracemalloc.html).",
  ],
  sections: [
    {
      title: "timeit: x in list với x in set",
      code: {
        lang: "python",
        lines: [
          "import timeit",
          "",
          ["setup = \"data = list(range(10_000)); s = set(data)\"", "Setup chạy một lần, không tính vào thời gian."],
          "for stmt in (\"9_999 in data\", \"9_999 in s\"):",
          ["    best = min(timeit.repeat(stmt, setup, number=1_000, repeat=5))", "Lấy min của 5 lần, không lấy trung bình."],
          ["    print(f\"{stmt:14} {best / 1_000 * 1e6:8.2f} µs/lần\")", "Đo trên 3.14.6: list 57–98 µs, set 0,02–0,03 µs, chênh hàng nghìn lần."],
        ],
      },
    },
    {
      title: "cProfile: tìm hàm tự tốn thời gian",
      code: {
        lang: "python",
        lines: [
          "import cProfile",
          "import pstats",
          "",
          "def dedupe(items):",
          "    seen, out = [], []",
          "    for x in items:",
          ["        if x not in seen:", "O(n) mỗi lần: cả hàm thành O(n²)."],
          "            seen.append(x)",
          "            out.append(x)",
          "    return out",
          "",
          "def handler():",
          "    rows = [i % 2_000 for i in range(20_000)]",
          "    return len(dedupe(rows)), sorted(rows)[:1]",
          "",
          ["with cProfile.Profile() as pr:", "Context manager từ 3.8."],
          "    handler()",
          ["pstats.Stats(pr).sort_stats(\"cumulative\").print_stats(4)", "Đo trên 3.14.6: `dedupe` chiếm gần hết tổng thời gian (0,13–0,21 s tuỳ lần chạy); `sorted` gần 0."],
        ],
      },
    },
    {
      title: "tracemalloc: dòng nào cấp phát nhiều nhất",
      code: {
        lang: "python",
        lines: [
          "import tracemalloc",
          "",
          "tracemalloc.start()",
          "before = tracemalloc.take_snapshot()",
          "cache = [str(i) * 10 for i in range(100_000)]",
          "after = tracemalloc.take_snapshot()",
          "for stat in after.compare_to(before, \"lineno\")[:1]:",
          ["    print(stat)", "`...:5: size=9560 KiB (+9560 KiB), count=100001 (+100001)` (đo trên 3.14.6)."],
          "current, peak = tracemalloc.get_traced_memory()",
          "print(f\"current={current / 1e6:.1f} MB, peak={peak / 1e6:.1f} MB\")",
        ],
      },
    },
  ],
  tips: [
    {
      t: "API chậm: đo bằng tracing hoặc metric trước, rồi mới profile phần CPU.",
      why: "Tracing hoặc metric cho biết thời gian nằm ở DB, mạng hay CPU; profile CPU vô ích khi thời gian nằm ở chờ I/O.",
    },
    "Phân biệt rõ: deterministic đếm chính xác số lần gọi nhưng nặng; sampling nhẹ, hợp production, cho tỉ lệ tương đối.",
  ],
  cards: [
    ["`tottime` khác `cumtime`?", "`tottime` chỉ tính thân hàm; `cumtime` cộng cả hàm con. Tìm nhánh bằng `cumtime`, tìm chỗ tự tốn bằng `tottime`."],
    ["Vì sao `timeit` khuyên lấy min?", "Min là cận dưới của máy; số cao hơn thường do process khác chen vào, không phải do code."],
    ["Đo bộ nhớ của một đoạn code thế nào?", "`tracemalloc.start()`, chụp snapshot trước và sau, `compare_to(..., \"lineno\")`; hoặc `get_traced_memory()` lấy peak."],
  ],
});
