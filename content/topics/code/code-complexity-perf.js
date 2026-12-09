BK.topic({
  id: "code-complexity-perf",
  track: "code",
  section: "code-perf",
  title: "Hiệu năng ở mức code",
  goal: "Đo bằng profiler trước rồi mới tối ưu và chọn cấu trúc dữ liệu",
  needs: ["bigo"],
  tldr: {
    t: "**Đo trước, sửa sau**: profiler chỉ ra hàm tốn thời gian nhất, sửa đúng chỗ đó. Code chậm thường do sai cấu trúc dữ liệu hoặc I/O trong vòng lặp.",
    why: "Đoán chỗ chậm thường sai; sửa sai chỗ làm code khó đọc mà không nhanh hơn. Với n lớn, đổi O(n) thành O(1) thường lợi hơn mọi tinh chỉnh vi mô.",
  },
  story: {
    problem: "Dev viết lại vòng lặp bằng mẹo khó đọc, API vẫn chậm vì mỗi request gọi DB 300 lần.",
    idea: "Chạy profiler, thấy 90% thời gian ở truy vấn lặp, gộp thành một truy vấn.",
    tradeoff: "Đo tốn công dựng dữ liệu giống thật; tối ưu thường đổi lấy code phức tạp hơn hoặc tốn bộ nhớ hơn.",
  },
  diagrams: [
    {
      src: "content/svg/code-complexity-perf-measure-loop.svg",
      caption: "Năm bước đo trước rồi mới sửa: profiler chỉ ra 90% thời gian ở truy vấn DB lặp, sửa theo thứ tự lợi ích, đo lại và ghi số vào PR.",
      source: "https://docs.python.org/3/library/profiling.html",
    },
  ],
  table: {
    head: ["Thao tác Python", "Trung bình", "Thay bằng khi chậm"],
    rows: [
      { cells: ["`x in list`", "O(n)", "`x in set`: O(1)"], why: "Bảng độ phức tạp chính thức (https://docs.python.org/3/builtins/time-complexity.html); xem thêm `py-builtin-types-complexity`." },
      { cells: ["`list.pop(0)`, `list.insert(0, x)`", "O(n)", "`collections.deque`: O(1) hai đầu"], why: "List dời cả phần còn lại; deque thêm bớt hai đầu gần O(1) (https://docs.python.org/3/library/collections.html#collections.deque)." },
      ["`d[key]`, `d.get(key)`", "O(1)", "Đã tốt; thay cho vòng lặp tìm"],
      ["`list.append(x)`", "O(1) khấu hao", "Đã tốt"],
      { cells: ["`s += t` trong vòng lặp (chuỗi)", "Không được đảm bảo", "`\"\".join(parts)`"], why: "PEP 8: tối ưu nối chuỗi tại chỗ của CPython mong manh, implementation khác không có; dùng `''.join()` (https://peps.python.org/pep-0008/#programming-recommendations)." },
    ],
  },
  points: [
    {
      t: "**Python 3.15 thêm `profiling.sampling`**: lấy mẫu call stack, gắn vào process đang chạy theo PID, overhead gần như không có.",
      why: "Lấy mẫu đọc bộ nhớ process từ ngoài, không cần sửa hay restart process (https://docs.python.org/3/library/profiling.sampling.html). Docs khuyên `profiling.sampling` cho debug production, `profiling.tracing` cho dev và test; `cProfile` thành alias của `profiling.tracing` (https://docs.python.org/3/library/profile.html).",
    },
  ],
  sections: [
    {
      title: "Đo trước, sửa sau",
      flow: true,
      points: [
        {
          t: "**Đo cả chương trình bằng profiler** — `python -m cProfile -s cumtime app.py` liệt kê hàm theo thời gian cộng dồn.",
          why: "`tottime` là thời gian trong chính hàm, `cumtime` gồm cả hàm con (https://docs.python.org/3/library/profiling.html). Đoán chỗ chậm thường sai, nên đo trước khi sửa.",
        },
        {
          t: "**Tìm điểm nóng** — chỗ chiếm phần lớn thời gian, thường là I/O trong vòng lặp như truy vấn DB lặp.",
          why: "Ví dụ đầu bài: 90% thời gian ở truy vấn lặp, nên viết lại vòng lặp bằng mẹo không làm API nhanh hơn.",
        },
        {
          t: "**Sửa theo thứ tự lợi ích** — bỏ I/O lặp (N+1 query), đổi cấu trúc dữ liệu, thêm cache, cuối cùng mới tối ưu vi mô.",
          why: "Bỏ một round-trip DB lợi hơn mọi tối ưu CPU trong vòng lặp; với n lớn, đổi O(n) thành O(1) lợi hơn tinh chỉnh vi mô. Bảng độ phức tạp ở trên cho biết đổi cấu trúc nào.",
        },
        {
          t: "**Đo lại trên dữ liệu thật** — dữ liệu cỡ production; đoạn nhỏ thì dùng `timeit`, lấy `min` của nhiều lần lặp.",
          why: "Docs: số nhỏ nhất là cận dưới máy chạy được; số lớn hơn thường do process khác chen vào (https://docs.python.org/3/library/timeit.html). O(n²) với 100 phần tử không ai thấy, với 100 000 phần tử thì timeout. Runtime có JIT cần thêm warmup và chống dead-code elimination: xem Microbenchmark: JIT, JMH & Go bench.",
        },
        {
          t: "**Ghi số trước và sau vào mô tả PR**.",
          why: "Không có số thì không biết đã nhanh hơn, và reviewer không kiểm lại được.",
        },
      ],
    },
    {
      title: "Ví dụ Python: đo trước, đổi cấu trúc dữ liệu, đo lại",
      code: {
        lang: "python",
        lines: [
          "import timeit",
          "",
          "ids = list(range(20_000))",
          "wanted = list(range(0, 40_000, 2))",
          "",
          ["def find_slow():", "Mỗi `in` trên list là O(n), tổng O(n·m)."],
          "    return [w for w in wanted if w in ids]",
          "",
          "def find_fast():",
          ["    s = set(ids)", "Dựng set một lần O(n), mỗi lần tra O(1)."],
          "    return [w for w in wanted if w in s]",
          "",
          ["assert find_slow() == find_fast()", "Đổi cấu trúc dữ liệu không được đổi kết quả."],
          "slow = min(timeit.repeat(find_slow, number=1, repeat=3))",
          ["fast = min(timeit.repeat(find_fast, number=1, repeat=3))", "Lấy `min`, theo khuyến nghị của docs `timeit`."],
          ["print(f\"slow={slow:.3f}s fast={fast:.4f}s x{slow / fast:.0f}\")", "Đo trên CPython 3.14.6 ở máy viết bài: khoảng 5 s so với 3 ms; số đổi theo máy."],
        ],
      },
    },
  ],
  tips: [
    "Vòng coding: nói độ phức tạp trước khi viết, rồi đề xuất cấu trúc dữ liệu tốt hơn nếu interviewer hỏi tối ưu.",
    "Câu hỏi \"API chậm, bạn làm gì\": trả lời đo (profiler, trace) trước khi nói cách sửa; xem Observability: log, metric, trace.",
  ],
  cards: [
    ["`tottime` khác `cumtime` thế nào?", "`tottime` chỉ tính thời gian trong chính hàm; `cumtime` gồm cả các hàm nó gọi."],
    ["Vì sao `timeit` nên lấy `min` thay vì trung bình?", "Số nhỏ nhất gần tốc độ thật; số lớn hơn thường do process khác chen vào."],
    ["Profiler cho thấy 90% thời gian ở truy vấn DB lặp trong vòng for; sửa gì trước?", "Gộp N+1 query thành một truy vấn; bỏ I/O lặp lợi hơn mọi tối ưu CPU trong vòng lặp."],
  ],
});
