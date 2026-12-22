// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6, Windows.
// Ranh giới (D112): bài này so sánh cơ chế GC giữa các ngôn ngữ; chi tiết CPython ở py-memory-gc.
BK.topic({
  id: "code-memory-gc",
  track: "cs",
  section: "cs-os",
  title: "Memory & Garbage Collection",
  goal: "Tìm memory leak trong ngôn ngữ có GC và hiểu stop-the-world pause",
  needs: ["os-memory-layout"],
  tldr: {
    t: "**Garbage collection** (GC) chỉ dọn object **không còn với tới** từ root. Còn tham chiếu thì không dọn dù app không dùng nữa: đó là memory leak khi có GC.",
    why: "GC đi theo con trỏ từ root (biến cục bộ, biến global), đánh dấu object sống rồi dọn phần còn lại (https://go.dev/doc/gc-guide).",
  },
  story: {
    problem: "Service Go chạy ổn một tuần rồi bị OOM kill; heap tăng đều theo số request đã phục vụ.",
    idea: "So hai heap profile cách nhau vài giờ, tìm chỗ giữ tham chiếu: cache không giới hạn, goroutine kẹt, slice con.",
    tradeoff: "GC đổi CPU lấy bộ nhớ: chạy thưa thì tốn RAM, chạy dày thì tốn CPU và thêm pause.",
  },
  diagrams: [
    {
      src: "content/svg/code-memory-gc-reachability.svg",
      caption: "GC đánh dấu object tới được từ root và dọn phần còn lại, kể cả vòng a, b trỏ lẫn nhau, nhưng cache không giới hạn giữ bởi biến global vẫn tới được nên thành leak.",
      source: "https://go.dev/doc/gc-guide",
    },
  ],
  table: {
    head: ["Cơ chế", "Cách làm", "Dùng ở", "Điểm yếu"],
    rows: [
      {
        cells: ["Reference counting", "Đếm tham chiếu, về 0 thì giải phóng", "CPython (kèm cyclic GC)", "Không dọn được vòng tham chiếu"],
        why: "CPython có thêm cyclic GC bổ sung cho refcount để dọn vòng (https://docs.python.org/3/library/gc.html). Chi tiết: xem Reference Counting & GC.",
      },
      {
        cells: ["Tracing mark-sweep", "Đánh dấu từ root, quét phần còn lại", "Go (concurrent, không di chuyển object)", "Cần CPU định kỳ, vẫn có pause ngắn"],
        why: "GC của Go chạy phần lớn song song với app, không hoàn toàn stop-the-world (https://go.dev/doc/gc-guide).",
      },
      {
        cells: ["Generational", "Chia heap theo tuổi, dọn vùng trẻ thường", "Java (G1, ZGC)", "Old generation đầy thì dọn cả heap"],
        why: "Đa số object chết trẻ; minor collection chỉ tốn công theo số object còn sống (https://docs.oracle.com/en/java/javase/26/gctuning/garbage-collector-implementation.html).",
      },
    ],
  },
  points: [
    {
      t: "**Stop-the-world (STW)**: mọi thread app dừng để GC làm phần việc không chạy song song được. Pause dài thì p99 latency vọt.",
      why: "GC concurrent rút ngắn STW chứ không bỏ hẳn: Go vẫn dừng ngắn khi chuyển pha mark sang sweep (https://go.dev/doc/gc-guide).",
    },
    {
      t: "**Java chọn collector theo mục tiêu**: G1 mặc định, cân pause với throughput; ZGC pause dưới 1 ms bất kể heap lớn; Parallel cho throughput.",
      why: "ZGC chạy phần lớn công việc song song với app để giữ pause ngắn, nên trả bằng một phần throughput và CPU. Parallel làm ngược lại: dừng app lâu hơn nhưng dùng hết core để dọn nhanh (https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html). Trước JDK 27, máy chỉ 1 CPU hoặc dưới 1792 MB RAM thì JVM tự chọn Serial, nên pod 1 CPU không chạy G1 nếu không ghi `-XX:+UseG1GC`; JEP 523 bỏ ngoại lệ này (https://openjdk.org/jeps/523).",
    },
    {
      t: "**Go chỉnh bằng `GOGC` và `GOMEMLIMIT`**: `GOGC=100` cho heap mới tăng bằng phần đang sống trước lần GC kế tiếp.",
      why: "Gấp đôi `GOGC` thì gấp đôi bộ nhớ thêm và giảm khoảng nửa CPU cho GC. `GOMEMLIMIT` là trần mềm, nên chừa 5–10% (https://go.dev/doc/gc-guide).",
    },
    {
      t: "**Leak hay gặp**: cache hoặc map toàn cục không giới hạn, listener không gỡ, goroutine/thread kẹt chờ mãi, slice con giữ cả mảng lớn.",
      why: "Mỗi thứ là một đường tham chiếu từ root, nên GC coi object là còn sống.",
    },
    {
      t: "**Stack hay heap**: object không thoát khỏi hàm có thể nằm trên stack, không tốn công GC. Go xem bằng `go build -gcflags=-m`.",
      why: "Giảm cấp phát heap là cách rẻ nhất giảm GC (https://go.dev/doc/gc-guide). Xem Stack & Heap.",
    },
    {
      t: "**Tìm leak**: lấy heap profile hai lần cách nhau, so phần tăng; Go dùng `pprof`, Java dùng heap dump, Python dùng `tracemalloc`.",
      why: "Một ảnh chụp chỉ cho thấy cái lớn; so hai ảnh mới cho thấy cái **đang lớn lên**.",
    },
    {
      t: "**GC và fork**: CPython có `gc.freeze()` để object cũ không bị GC đụng tới, giữ trang nhớ chung giữa process cha và con.",
      why: "GC ghi vào object khiến copy-on-write chép trang (https://docs.python.org/3/library/gc.html). Xem Process: fork, exec, zombie.",
    },
  ],
  sections: [
    {
      title: "Refcount và vòng tham chiếu, chạy thử",
      points: [
        "Không vòng: `del` xong là object biến mất. Có vòng: object còn sống tới khi cyclic GC chạy.",
      ],
      code: {
        lang: "python",
        lines: [
          "import gc, weakref",
          "",
          "class Node:",
          "    pass",
          "",
          "a = Node()",
          ["r = weakref.ref(a)", "weak reference không giữ object sống"],
          "del a",
          ["print(\"không vòng, sau del:\", r())", "None: refcount về 0, giải phóng ngay"],
          "",
          ["gc.disable()", "tắt cyclic GC để thấy rõ"],
          "a, b = Node(), Node()",
          ["a.peer, b.peer = b, a", "vòng tham chiếu"],
          "r = weakref.ref(a)",
          "del a, b",
          ["print(\"có vòng, sau del:\", r() is not None)", "True: refcount chưa về 0"],
          ["print(\"gc.collect() dọn:\", gc.collect(), \"object\")", "tracing tìm ra vòng không ai trỏ tới"],
          ["print(\"có vòng, sau collect:\", r())", "None"],
          "gc.enable()",
        ],
      },
    },
    {
      title: "Giảm cấp phát trên hot path",
      intro: "Allocation rate (byte cấp phát mỗi giây) quyết định phần lớn tần suất GC, nên bớt cấp phát ở hot path (đoạn code chạy nhiều nhất) giảm GC rõ nhất (https://go.dev/doc/gc-guide#Eliminating_heap_allocations).",
      points: [
        {
          t: "**Đo trước khi sửa** — chỉ tối ưu chỗ mà allocation profile chỉ ra là hot spot, đừng dùng pool hay cấp phát trước theo cảm tính.",
          why: "Trong Go, view `alloc_space` của heap profile cộng dồn số byte đã cấp phát theo từng stack trace. Vì vậy nó khớp thẳng với allocation rate và chỉ ra chỗ sửa mang lại lợi ích lớn nhất (https://go.dev/doc/gc-guide#Heap_profiling). Cách lấy profile trên production: xem Production Profiling.",
        },
        {
          t: "**Cấp phát trước dung lượng** — biết trước khoảng bao nhiêu phần tử thì đặt capacity ngay: Go `make([]T, 0, n)`, Java `new ArrayList<>(n)`.",
          why: "Mỗi lần mảng bên dưới đầy, runtime cấp phát mảng lớn hơn rồi chép sang, và mảng cũ thành rác cho GC. Javadoc của `ArrayList` nói `ensureCapacity` trước khi thêm nhiều phần tử giúp giảm số lần cấp phát lại (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html). Vì sao resize vẫn O(1) amortized: xem Amortized analysis.",
        },
        {
          t: "**Nối chuỗi trong vòng lặp bằng `StringBuilder`**, không bằng `+=`: `String` của Java là bất biến, nên mỗi lần `+=` tạo một chuỗi mới.",
          why: "`StringBuilder` giữ một buffer có thể sửa; chừng nào độ dài chưa vượt capacity thì không cần cấp phát buffer mới, và constructor `StringBuilder(int capacity)` cho đặt sẵn capacity (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/lang/StringBuilder.html).",
        },
        {
          t: "**Tái dùng buffer** — giữ buffer qua nhiều lần dùng, chỉ đặt lại độ dài về 0 thay vì cấp phát buffer mới.",
          why: "Trong Go là `buf = buf[:0]`: đặt độ dài về 0 giữ nguyên mảng bên dưới, nên lần ghi sau dùng lại vùng nhớ cũ mà không tạo rác. Package `fmt` của Go làm đúng như vậy với buffer của nó trước khi đưa vào pool (https://go.dev/src/fmt/print.go).",
        },
        {
          t: "**Object pool (`sync.Pool` của Go)** — kho object tạm đã cấp phát nhưng đang rảnh, để dùng lại thay vì cấp phát mới.",
          why: "Lấy ra bằng `Get`, trả lại bằng `Put`; mục đích là giảm áp lực lên GC. Tài liệu `sync` lấy `fmt` làm ví dụ dùng đúng: nhiều goroutine cùng in, mỗi lần mượn một printer tạm rồi trả lại. Ngược lại, tài liệu cũng nói một free list (danh sách object rảnh để dùng lại) nằm trong một object sống ngắn thì không hợp dùng `Pool` (https://pkg.go.dev/sync#Pool).",
        },
        {
          t: "**Pool có thể tự xoá item** — chỉ pool object tạm, không pool thứ cần đóng như connection hay file.",
          why: "Mọi item trong `Pool` có thể bị gỡ tự động mà không báo trước (https://pkg.go.dev/sync#Pool), nên một connection nằm trong đó có thể bị GC dọn mà không ai gọi `Close`. Giữ và giới hạn connection là việc của Connection Pool.",
        },
        {
          t: "**Trả object sạch, vừa cỡ** — reset state trước khi `Put`, và bỏ hẳn buffer đã phình quá một ngưỡng thay vì trả vào pool.",
          why: "Object không reset mang dữ liệu của request trước sang request sau. Buffer lớn mà trả vào pool thì chiếm RAM mãi không nhả; `fmt` đặt ngưỡng 64 KiB vì pool cần các phần tử có chi phí bộ nhớ gần bằng nhau (https://go.dev/src/fmt/print.go, https://golang.org/issue/23199).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi memory leak trong Java/Go: nói GC chỉ dọn object không với tới, rồi cách so hai heap profile.",
      why: "Kể thêm ba nguồn hay giữ tham chiếu ngoài ý muốn: cache không giới hạn, listener không gỡ, goroutine kẹt.",
    },
    "Hỏi GC pause: nói STW là gì, collector concurrent rút ngắn nó, và đánh đổi pause với throughput hoặc RAM.",
  ],
  cards: [
    ["Vì sao ngôn ngữ có GC vẫn leak?", "GC chỉ dọn object không còn với tới từ root. Cache, listener, goroutine kẹt vẫn giữ tham chiếu nên object sống mãi."],
    ["Refcount yếu ở đâu so với tracing?", "Không dọn được vòng tham chiếu và tốn chi phí ở mỗi phép gán; tracing dọn được vòng nhưng chạy theo đợt, có pause."],
    ["Vì sao generational GC hiệu quả?", "Đa số object chết trẻ, nên dọn riêng vùng trẻ nhanh: chi phí tỉ lệ với số object còn sống."],
  ],
});
