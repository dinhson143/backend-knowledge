BK.topic({
  id: "prod-leak-hunting",
  track: "sd",
  section: "sd-core",
  title: "Săn memory leak trên production",
  goal: "Phân biệt leak thật với cache và fragmentation, rồi so hai snapshot tìm chỗ giữ tham chiếu",
  needs: ["prod-profiling", "code-memory-gc"],
  tldr: {
    t: "**Memory leak** là bộ nhớ **còn sống sau GC** tăng mãi. RSS tăng chưa chắc là leak. Xác nhận bằng đường heap sau GC, rồi **so hai snapshot** để thấy cái đang lớn.",
    why: "RSS gồm mọi object C++ và JavaScript cùng code của process, không riêng heap (https://nodejs.org/api/process.html). Với heap chính của glibc, `free()` chỉ trả bộ nhớ cho OS khi vùng trống liền ở đỉnh heap vượt `M_TRIM_THRESHOLD` (https://man7.org/linux/man-pages/man3/mallopt.3.html). Một snapshot chỉ cho thấy cái lớn; hiệu của hai snapshot mới chứa phần đang rò (https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot).",
  },
  story: {
    problem: "Pod bị OOMKilled mỗi ba ngày; đội tăng memory limit gấp đôi và giờ pod chết mỗi sáu ngày.",
    idea: "Đọc hình dạng đường bộ nhớ để phân loại, rồi so hai snapshot trên một replica để tìm đường giữ tham chiếu.",
    tradeoff: "Heap dump dừng process và tốn thêm RAM, nên phải rút replica khỏi load balancer trước khi lấy.",
  },
  diagrams: [
    {
      src: "content/svg/prod-leak-hunting-snapshots.svg",
      caption: "Săn leak bằng hai snapshot trên một replica đã rút khỏi traffic: so theo kiểu tìm delta lớn nhất, đi ngược retainer tới root, sửa rồi xem heap sau GC phẳng.",
      source: "https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot",
    },
  ],
  table: {
    head: ["Đường đo được", "Nhiều khả năng là", "Bước tiếp"],
    rows: [
      {
        cells: ["Heap sau GC tăng đều, không chững lại", "Leak trong heap của runtime", "So hai heap snapshot"],
        why: "GC chỉ dọn object không còn với tới, nên phần sống sau GC tăng mãi nghĩa là có chỗ vẫn trỏ tới (https://go.dev/doc/gc-guide). Đo sau GC vì trước GC heap luôn có rác chưa dọn.",
      },
      {
        cells: ["Heap sau GC tăng rồi phẳng ở một mức", "Cache, pool hoặc warm-up đầy tới giới hạn", "Kiểm cache có giới hạn kích thước"],
        why: "Đây là suy luận từ hình dạng đường: leak không có trần, còn cache có giới hạn dừng ở trần. Cache không giới hạn thì trông như leak và phải sửa như leak.",
      },
      {
        cells: ["Heap sau GC phẳng, RSS vẫn tăng", "Native memory hoặc fragmentation của allocator", "Đo native memory, xem `MALLOC_ARENA_MAX`"],
        why: "Node tách `heapUsed` của V8 khỏi `external`, phần C++ và `Buffer` (https://nodejs.org/api/process.html). JVM có Native Memory Tracking cho bộ nhớ ngoài heap (https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html).",
      },
      {
        cells: ["Số goroutine hoặc thread tăng theo thời gian", "Đơn vị chạy bị kẹt, không thoát", "Dump stack, gom theo dòng đang chờ"],
        why: "Trường `Threads` trong `/proc/<pid>/status` là số thread của process (https://man7.org/linux/man-pages/man5/proc_pid_status.5.html). Go có profile `goroutine` và `threadcreate` (https://pkg.go.dev/runtime/pprof); JVM có `jcmd <pid> Thread.print` (https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html).",
      },
      {
        cells: ["Số fd tăng, socket `CLOSE_WAIT` dồn lại", "Code quên đóng socket hoặc file", "Đếm fd theo loại, tìm nhánh không đóng"],
        why: "`CLOSE-WAIT` nghĩa là bên kia đã đóng, kernel đang chờ chính app gọi close (https://www.rfc-editor.org/rfc/rfc9293#section-3.3.2). Cách đếm fd theo loại: xem File Descriptor & ulimit.",
      },
    ],
  },
  sections: [
    {
      title: "Quy trình so hai snapshot",
      intro: "Bắt đầu khi đường heap sau GC đã cho thấy leak trong runtime. Mỗi bước dùng kết quả bước trước.",
      flow: true,
      points: [
        {
          t: "**Rút một replica khỏi traffic** — snapshot dừng process và tốn thêm RAM.",
          why: "Snapshot của Node chặn main thread, có thể quá một phút, và có thể làm bộ nhớ dùng tăng gấp đôi (https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot). `GC.heap_dump` của JVM ghi impact High (https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html).",
        },
        {
          t: "**Snapshot lần một sau warm-up** — tránh nhầm cache đang nạp với leak.",
          why: "Trước khi cache, pool và JIT ổn định, mọi thứ đều đang tăng. Lấy mốc sau warm-up thì hiệu giữa hai snapshot chủ yếu là phần rò.",
        },
        {
          t: "**Snapshot lần hai sau tải thật** — chờ đủ lâu để phần rò vượt nhiễu.",
          why: "Node hướng dẫn lấy snapshot, tái hiện leak, lấy snapshot thứ hai; hiệu giữa hai cái chủ yếu là phần rò (https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot). Có thể trả replica vào traffic giữa hai lần lấy.",
        },
        {
          t: "**So theo kiểu và số lượng** — tìm kiểu có delta dương lớn nhất, không phải kiểu lớn nhất.",
          why: "Chrome DevTools có chế độ Comparison, nạp snapshot cũ trước rồi tìm delta dương lớn (https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot). Go dùng `go tool pprof -diff_base`; JVM so hai lần `GC.class_histogram` (https://github.com/google/pprof/blob/main/doc/README.md).",
        },
        {
          t: "**Đi ngược retainer tới root** — dòng code giữ tham chiếu mới là chỗ cần sửa.",
          why: "Biết kiểu `byte[]` tăng chưa đủ; cần biết map, listener hay closure nào giữ nó. DevTools hiện đường tham chiếu ở panel dưới khi chọn object (https://nodejs.org/en/learn/diagnostics/memory/using-heap-snapshot).",
        },
        {
          t: "**Sửa rồi theo dõi vài ngày** — heap sau GC phải phẳng dưới cùng tải.",
          why: "Leak chậm chỉ lộ sau nhiều giờ, nên một lần test ngắn không chứng minh đã sửa xong. Đặt alert trên xu hướng heap sau GC thay cho RSS.",
        },
      ],
    },
    {
      title: "Lệnh lấy và so snapshot",
      code: {
        lang: "bash",
        lines: [
          ["jcmd 1234 GC.class_histogram > h1.txt", "JVM: đếm instance theo class, lấy hai lần rồi diff"],
          ["jcmd 1234 GC.heap_dump /tmp/heap.hprof", "JVM: mặc định full GC trước, chỉ ghi object còn với tới"],
          ["node --heapsnapshot-signal=SIGUSR2 server.js", "Node: bật lúc khởi động"],
          ["kill -USR2 <pid>", "Node: ghi file .heapsnapshot, chặn main thread"],
          ["curl -o heap1.pb.gz http://localhost:6060/debug/pprof/heap", "Go: lấy hai lần cách nhau"],
          ["go tool pprof -diff_base heap1.pb.gz heap2.pb.gz", "Go: mặc định xem inuse_space, phần đang sống"],
          ["grep Threads /proc/1234/status", "Mọi runtime: số thread của process"],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Go: leak xem `inuse_space`, không phải `alloc_space`**; cái sau đếm cả byte đã được GC dọn.",
      why: "`inuse_space` là object đang sống, `alloc_space` là tổng cấp phát từ lúc chạy và hợp để giảm chi phí GC (https://go.dev/doc/gc-guide). Heap profile tính tới lần GC gần nhất và chỉ lấy mẫu (https://pkg.go.dev/runtime/pprof).",
    },
    {
      t: "**JVM `GC.heap_dump` mặc định chỉ chứa object còn với tới**; `-all` mới ghi cả rác chưa dọn.",
      why: "Không có `-all` thì lệnh yêu cầu full GC trước khi dump, nên dump to hay nhỏ không phụ thuộc lúc GC chạy. `GC.class_histogram` có cùng tùy chọn `-all` (https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html).",
    },
    {
      t: "**JVM native leak đo bằng NMT**: bật `-XX:NativeMemoryTracking=summary`, lấy `baseline`, sau đó `summary.diff`.",
      why: "Lệnh là `jcmd <pid> VM.native_memory baseline` rồi `summary.diff`. NMT làm JVM chậm 5–10% nên bật có chủ đích (https://docs.oracle.com/en/java/javase/21/troubleshoot/diagnostic-tools.html).",
    },
    {
      t: "**RSS cao do glibc arena không phải leak**; `MALLOC_ARENA_MAX` giới hạn số arena.",
      why: "Mỗi arena là một pool cho `malloc`; nhiều arena giảm tranh chấp giữa thread nhưng tốn nhiều bộ nhớ hơn. Trần mặc định thường tính theo bội số của số CPU (https://man7.org/linux/man-pages/man3/mallopt.3.html).",
    },
    {
      t: "**Cảnh báo `MaxListenersExceededWarning` là dấu hiệu leak**; đừng nâng `setMaxListeners` để tắt nó.",
      why: "Quá 10 listener cho một event, Node vẫn thêm listener nhưng in cảnh báo \"possible EventEmitter memory leak\". `--trace-warnings` in stack nơi thêm listener (https://nodejs.org/api/events.html).",
    },
    {
      t: "**Listener gắn vào object sống lâu giữ mọi thứ closure của nó bắt**, kể cả request đã xong.",
      why: "Emitter sống lâu trỏ tới listener, listener trỏ tới biến nó bắt, nên GC thấy chuỗi này còn với tới. Gỡ bằng `off` hoặc `removeListener` khi request kết thúc (https://nodejs.org/api/events.html).",
    },
    {
      t: "**Từ Go 1.27, profile `goroutineleak` có sẵn** trong `runtime/pprof`, không cần cờ build; Go 1.26 chỉ có dạng thử nghiệm qua `GOEXPERIMENT=goroutineleakprofile`.",
      why: "Runtime dùng GC tìm goroutine chặn trên primitive mà không goroutine chạy được nào với tới. Nó có thể bỏ sót primitive với tới qua biến global hoặc biến cục bộ của goroutine đang chạy được. `net/http/pprof` phục vụ profile này ở endpoint `/debug/pprof/goroutineleak` (https://go.dev/doc/go1.27).",
    },
  ],
  tips: [
    "Hỏi \"memory tăng mãi\" thì nói thứ tự: heap sau GC hay RSS, leak hay cache, hai snapshot, retainer.",
    "Đừng đề xuất tăng memory limit làm bản sửa; nó chỉ kéo dài chu kỳ OOM.",
  ],
  cards: [
    ["RSS tăng đều nhưng heap sau GC phẳng. Leak ở đâu?", "Ngoài heap của runtime: native memory, `Buffer`, thread stack, hoặc fragmentation của allocator."],
    ["Vì sao so hai snapshot thay vì đọc một?", "Một snapshot chỉ cho thấy cái lớn; delta giữa hai lần mới cho thấy cái đang lớn lên."],
    ["Go heap profile nên xem `inuse_space` hay `alloc_space` khi tìm leak?", "`inuse_space`: object còn sống. `alloc_space` đếm cả byte đã được dọn."],
  ],
});
