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
      why: "ZGC chạy phần lớn công việc song song với app để giữ pause ngắn, nên trả bằng một phần throughput và CPU. Parallel làm ngược lại: dừng app lâu hơn nhưng dùng hết core để dọn nhanh (https://docs.oracle.com/en/java/javase/21/gctuning/available-collectors.html).",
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
