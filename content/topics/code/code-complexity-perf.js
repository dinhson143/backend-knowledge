BK.topic({
  id: "code-complexity-perf",
  track: "code",
  section: "code-perf",
  title: "Hiệu năng ở mức code",
  goal: "Đo bằng profiler trước rồi mới tối ưu và chọn cấu trúc dữ liệu",
  needs: ["bigo"],
  tldr: {
    t: "**Đo trước, sửa sau**: profiler chỉ ra hàm tốn thời gian nhất, sửa đúng chỗ đó. Code chậm thường do sai cấu trúc dữ liệu hoặc I/O trong vòng lặp.",
    why: "Đoán chỗ chậm thường sai; sửa sai chỗ làm code khó đọc mà không nhanh hơn.",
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
      { cells: ["`x in list`", "O(n)", "`x in set`: O(1)"], why: "Bảng độ phức tạp chính thức (https://docs.python.org/3/builtins/time-complexity.html); bảng đầy đủ nằm ở bài list, dict, set: Internals & Big-O." },
      { cells: ["`list.pop(0)`, `list.insert(0, x)`", "O(n)", "`collections.deque`: O(1) hai đầu"], why: "List dời cả phần còn lại; deque thêm bớt hai đầu gần O(1) (https://docs.python.org/3/library/collections.html#collections.deque)." },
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
          why: "`tottime` là thời gian trong chính hàm, `cumtime` gồm cả hàm con (https://docs.python.org/3/library/profiling.html).",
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
    {
      title: "Giảm cấp phát khi GC là điểm nóng",
      intro: "Khi profile cho thấy GC tốn nhiều CPU, cách sửa ở mức code là tạo ít object hơn. Cơ chế GC và cách tìm leak: xem Memory & Garbage Collection.",
      points: [
        {
          t: "**Đo bằng allocation profile** — trong Go, xem view `alloc_space` của `pprof` và so số liệu trước với sau khi sửa.",
          why: "Docs GC của Go: tốc độ cấp phát quyết định GC chạy bao nhiêu lần (https://go.dev/doc/gc-guide#Eliminating_heap_allocations). `alloc_space` là tổng byte đã cấp phát từ lúc chạy, phản ánh trực tiếp tốc độ đó, nên chỉ ra chỗ sửa được lợi nhiều nhất. Còn `inuse_space` chỉ cho thấy các object đang còn sống trên heap.",
        },
        {
          t: "**Cấp phát sẵn theo kích thước** — `make([]T, 0, n)` trong Go, `new ArrayList<>(n)` hoặc `ensureCapacity` trong Java, `strings.Builder.Grow(n)`.",
          why: "Khi `append` hết capacity, Go cấp phát mảng nền (backing array) mới rồi chép dữ liệu sang (https://pkg.go.dev/builtin#append); `make([]int, 0, 10)` cấp sẵn mảng 10 phần tử (https://pkg.go.dev/builtin#make). Javadoc của ArrayList: gọi `ensureCapacity` trước khi thêm nhiều phần tử có thể giảm số lần cấp phát lại (https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/util/ArrayList.html).",
        },
        {
          t: "**Dùng lại buffer trong vòng lặp** — đặt độ dài về 0 (`buf = buf[:0]` trong Go) thay vì tạo buffer mới mỗi vòng.",
          why: "Mảng nền giữ nguyên capacity nên vòng sau ghi đè lên vùng nhớ cũ, không cấp phát thêm. Package `fmt` của Go làm đúng như vậy trước khi trả printer về pool (https://cs.opensource.google/go/go/+/master:src/fmt/print.go).",
        },
        {
          t: "**`sync.Pool` cho object tạm dùng chung** — lấy bằng `Get`, dùng xong trả bằng `Put`; pool có thể xoá object bất cứ lúc nào.",
          why: "Goroutine gọi `Get` để lấy object cũ; pool rỗng thì hàm `New` tạo object mới. Docs: pool cache object đã cấp phát nhưng chưa dùng để giảm áp lực cho GC (https://pkg.go.dev/sync#Pool). Nó hợp với object tạm mà nhiều client độc lập dùng đồng thời, như buffer output của `fmt`. Còn free list (danh sách object rảnh để dùng lại) nằm trong một object sống ngắn thì không hợp: docs khuyên để object đó tự quản free list riêng sẽ hiệu quả hơn. Object có thể biến mất không báo trước, nên đừng dùng pool để giữ thứ phải sống lâu như connection.",
        },
        {
          t: "**Giới hạn cỡ object trong pool** — đặt ngưỡng, buffer vượt ngưỡng thì bỏ cho GC thu hồi.",
          why: "Comment trong `fmt`: dùng `sync.Pool` đúng cách đòi mỗi phần tử tốn bộ nhớ xấp xỉ nhau, nên `fmt` bỏ buffer lớn hơn 64 KB (https://cs.opensource.google/go/go/+/master:src/fmt/print.go, https://github.com/golang/go/issues/23199). Nếu không, một request lớn hiếm hoi để lại buffer khổng lồ trong pool, và lần `Get` sau nhận lại nó, giữ cả vùng nhớ lớn đó dù chỉ cần vài byte.",
        },
        {
          t: "**Trả về pool là thôi dùng** — .NET `ArrayPool<T>`: `Rent` trả mảng dài **ít nhất** bằng số yêu cầu, `Return` xong không được đọc hay ghi mảng đó nữa.",
          why: "Docs coi việc trả một mảng hai lần hoặc dùng tiếp sau khi trả là lỗi bảo mật nghiêm trọng (double-free, use-after-free), có thể làm hỏng hoặc lộ dữ liệu. `clearArray: true` xoá nội dung để người thuê sau không đọc được (https://learn.microsoft.com/en-us/dotnet/api/system.buffers.arraypool-1.return). Mảng có thể dài hơn yêu cầu nên code phải tự giữ độ dài thật (https://learn.microsoft.com/en-us/dotnet/api/system.buffers.arraypool-1).",
        },
        {
          t: "**Trên JVM, đừng pool object thường** — cấp phát trong TLAB chỉ tốn vài lệnh; chỉ pool tài nguyên đắt như connection, thread, direct buffer lớn.",
          why: "TLAB (thread-local allocation buffer) là vùng heap riêng của từng thread; code đã biên dịch cấp phát bằng cách đẩy một con trỏ trong vùng đó, không cần đồng bộ (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html). Direct `ByteBuffer` thường nằm ngoài heap, cấp phát và giải phóng đắt hơn buffer thường, docs khuyên chỉ dùng cho buffer lớn sống lâu (https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/nio/ByteBuffer.html). Pool object nhỏ chỉ thêm code reset và rủi ro dùng object sau khi đã trả về pool. Pool cho tài nguyên đắt: xem Connection Pool và Thread Pool.",
        },
      ],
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
