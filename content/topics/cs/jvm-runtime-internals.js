// Đã chạy trên OpenJDK 25.0.3 (Corretto, Windows x64): jcmd VM.native_memory, VM.metaspace, VM.classloader_stats,
// Compiler.codecache, JFR.start, -XX:+PrintFlagsFinal; -XX:+PrintCompilation và -Xlog:safepoint với một vòng lặp gọi
// hàm nóng. Thread.print, Compiler.CodeHeap_Analytics và System.map (chỉ Linux) chưa chạy; mô tả lấy từ man jcmd. Hành vi được dẫn từ tài liệu JDK 25, JVMS/JLS SE 25.
BK.topic({
  id: "jvm-runtime-internals",
  track: "cs",
  section: "cs-lang",
  title: "Bên trong JVM",
  goal: "Giải thích vùng nhớ, nạp class, JIT và safepoint của JVM, rồi soi chúng bằng jcmd",
  needs: ["pl-compile-vs-interpret", "pl-compiler-optimizations", "code-memory-gc"],
  tldr: {
    t: "Process JVM có **Java heap** và nhiều vùng ngoài heap: Metaspace, code cache, thread stack, direct buffer. Method chạy bằng interpreter trước; method nóng được **C1 rồi C2** dịch, giả định sai thì deoptimize.",
    why: "Vì có các vùng ngoài heap, bộ nhớ process luôn lớn hơn `-Xmx`. Tiered compilation bật mặc định trên JDK 25: client compiler (C1) cho mã chạy sớm và thu profile, server compiler (C2) dùng profile đó để tối ưu sâu (https://docs.oracle.com/en/java/javase/25/vm/java-hotspot-virtual-machine-performance-enhancements.html).",
  },
  story: {
    problem: "Pod Java bị OOMKilled trong khi dashboard heap chỉ báo dùng 60%.",
    idea: "Bật Native Memory Tracking để thấy từng vùng ngoài heap: Metaspace, code cache, thread stack, GC.",
    tradeoff: "NMT làm JVM chậm khoảng 5–10% và không thấy bộ nhớ do thư viện native ngoài JVM cấp phát.",
  },
  diagrams: [
    {
      src: "content/svg/jvm-runtime-internals.svg",
      caption: "Một method đi từ file .class qua ClassLoader, Metaspace và interpreter, được C1 rồi C2 dịch vào code cache, và bị deoptimize về interpreter khi giả định sai; các vùng nhớ khác cùng nằm trong process.",
      source: "https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html",
    },
  ],
  table: {
    head: ["Vùng", "Chứa gì", "Giới hạn bằng", "Khi đầy"],
    rows: [
      {
        cells: ["Java heap", "Object do code tạo ra, GC quản lý.", "`-Xmx` hoặc `-XX:MaxRAMPercentage`.", "`OutOfMemoryError: Java heap space`."],
        why: "Lỗi này nghĩa là không cấp phát được object trong heap, chưa chắc là leak: heap có thể chỉ đặt quá nhỏ (https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html). Không đặt `-Xmx` thì heap tối đa mặc định là 25% bộ nhớ JVM thấy (https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html); cách chọn số này trong container nằm ở bài Rightsizing Pod trên Kubernetes. Đọc log và chỉnh GC nằm ở bài Đọc GC log và tinh chỉnh GC.",
      },
      {
        cells: ["Metaspace", "Metadata của class: bản biểu diễn class bên trong JVM.", "`-XX:MaxMetaspaceSize`, mặc định không giới hạn.", "`OutOfMemoryError: Metaspace` khi đã đặt trần."],
        why: "Metaspace nằm trong native memory chứ không nằm trong heap. Lỗi `OutOfMemoryError: Metaspace` xảy ra khi dùng hết `MaxMetaspaceSize` (https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html). Không đặt cờ thì Metaspace không có trần riêng (https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html), nên khi rò, compressed class space hoặc native memory sẽ cạn trước.",
      },
      {
        cells: ["Compressed class space", "Phần `klass` của metadata: cấu trúc mô tả từng class.", "`-XX:CompressedClassSpaceSize`.", "`OutOfMemoryError: Compressed class space`."],
        why: "Cờ `UseCompressedClassPointers` bật mặc định, và khi bật thì chỗ cho `klass` cố định bằng `CompressedClassSpaceSize`; metadata còn lại nằm ở Metaspace (https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html). Trên JDK 25.0.3, `-XX:+PrintFlagsFinal` cho thấy mặc định 1 GB.",
      },
      {
        cells: ["Code cache", "Mã máy do JIT sinh ra, chia thành ba code heap.", "`-XX:ReservedCodeCacheSize`, mặc định 240 MB.", "JVM có thể tắt JIT compiler."],
        why: "Mặc định 240 MB khi bật tiered compilation, 48 MB khi tắt, trần 2 GB. Cờ `UseCodeCacheFlushing` (bật mặc định) dọn code cache trước khi tắt compiler, và log `-Xlog:codecache=Debug` cho xem trạng thái khi \"CodeCache full\" (https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html).",
      },
      {
        cells: ["Thread stack", "Frame của các method đang chạy trên một thread.", "`-Xss`, mặc định 1024 KB trên Linux x64.", "`StackOverflowError` trong thread đó."],
        why: "Mỗi thread có stack riêng, nên 500 thread nghĩa là 500 stack (https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html). Thread cần stack lớn hơn mức cho phép thì JVM ném `StackOverflowError` (https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-2.html#jvms-2.5.2).",
      },
      {
        cells: ["Direct buffer", "Buffer NIO nằm ngoài heap, tạo bằng `ByteBuffer.allocateDirect`.", "`-XX:MaxDirectMemorySize`; không đặt thì JVM tự chọn.", "Cấp phát buffer mới thất bại."],
        why: "Cờ này giới hạn tổng direct buffer của package `java.nio` (https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html). Buffer này không nằm trong Java heap, nên `-Xmx` không giới hạn nó.",
      },
      {
        cells: ["GC và nội bộ JVM", "Dữ liệu phụ của GC, bảng symbol, bộ nhớ compiler dùng khi dịch.", "Không có cờ chung; đo bằng NMT.", "Native OOM, log ghi `Out of swap space?`."],
        why: "NMT tách các mục GC, Symbol, Compiler, Code, Class, Thread; danh mục có thể đổi theo bản JDK (https://docs.oracle.com/en/java/javase/25/troubleshoot/diagnostic-tools.html). Thông điệp `Out of swap space?` nghĩa là cấp phát từ native heap thất bại (https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html).",
      },
    ],
  },
  points: [
    {
      t: "**Bộ nhớ process lớn hơn `-Xmx`** vì còn các vùng ngoài heap; NMT cho thấy từng vùng JVM đã cấp phát.",
      why: "Bật bằng `-XX:NativeMemoryTracking=summary` rồi gọi `jcmd <pid> VM.native_memory summary` (https://docs.oracle.com/en/java/javase/25/troubleshoot/diagnostic-tools.html). Cách lấy `baseline` rồi `summary.diff` để tìm vùng đang tăng nằm ở bài Săn memory leak trên production.",
    },
    {
      t: "**NMT không đếm hết RSS**: nó bỏ qua cấp phát của code native ngoài JVM, và `reserved` khác `committed`.",
      why: "NMT chỉ theo dõi cấp phát của chính JVM (https://docs.oracle.com/en/java/javase/25/troubleshoot/diagnostic-tools.html). `reserved` là vùng địa chỉ đã giữ, `committed` là phần đã xin OS cấp; còn phần nào thật sự nằm trong RAM thì OS quyết định, xem bài Virtual Memory & Paging.",
    },
  ],
  sections: [
    {
      title: "Từ file .class tới mã máy",
      intro: "Sáu bước ứng với sáu số trên sơ đồ: hai bước đầu đưa class vào JVM, bốn bước sau cho thấy method được chạy rồi được dịch ra sao.",
      flow: true,
      points: [
        {
          t: "**Nạp theo delegation** — ClassLoader hỏi loader cha trước; cha không thấy thì nó mới tự tìm file `.class`.",
          why: "`loadClass` mặc định gọi `findLoadedClass`, rồi `loadClass` của parent, rồi mới `findClass`. JDK có ba loader dựng sẵn: bootstrap, platform và system (còn gọi là application) (https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ClassLoader.html). Loader không tìm thấy class thì ném `ClassNotFoundException`, và JVM báo lỗi nạp bằng `NoClassDefFoundError` với nguyên nhân là exception đó (https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html).",
        },
        {
          t: "**Link rồi khởi tạo** — JVM verify bytecode, gán giá trị mặc định cho field static; `<clinit>` chạy khi class được dùng lần đầu.",
          why: "Resolve, tức đổi tham chiếu tượng trưng sang class hay method thật, có thể hoãn tới lần đầu một lệnh cần đến nó (https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html). Lần dùng đầu là khi gặp `new`, `getstatic`, `putstatic` hoặc `invokestatic` trỏ tới class. Đọc field static kế thừa chỉ khởi tạo class khai báo field, không khởi tạo class con. Giá trị trong initializer của field static chỉ được gán ở bước khởi tạo (https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html).",
        },
        {
          t: "**Interpreter chạy và thu profile** — method bắt đầu ở level 0: interpreter chạy bytecode, đếm lời gọi và vòng lặp.",
          why: "Profile được ghi vào một object `MethodData` gắn với method (https://github.com/openjdk/jdk/blob/jdk-25%2B36/src/hotspot/share/compiler/compilationPolicy.hpp). Vòng lặp chạy lâu có thể được chuyển sang mã đã dịch ngay giữa chừng; HotSpot gọi đó là on-stack replacement (OSR) (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html).",
        },
        {
          t: "**C1 dịch kèm profile** — method nóng được C1 dịch ở level 3 vào profiled code heap; mã này vẫn ghi profile.",
          why: "C1 dịch nhanh, tối ưu nhẹ. Khi queue biên dịch của C2 dài, policy có thể chọn level 2 (C1 chỉ đếm, không profile đầy đủ) để method chạy nhanh hơn trong lúc chờ (https://github.com/openjdk/jdk/blob/jdk-25%2B36/src/hotspot/share/compiler/compilationPolicy.hpp). Cờ `-XX:+PrintCompilation` in mỗi lần dịch kèm level.",
        },
        {
          t: "**C2 dịch tối ưu sâu** — đủ profile thì C2 dịch lại ở level 4 vào non-profiled code heap, bản C1 bị bỏ.",
          why: "C2 inline mạnh và tối ưu theo giả định lạc quan dựa trên profile (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html). Chạy thử trên JDK 25.0.3 với `-XX:+PrintCompilation`: hàm nóng hiện ở level 3, rồi level 4, rồi bản level 3 được ghi `made not entrant`. Inlining và escape analysis nằm ở bài Compiler Optimization & IR.",
        },
        {
          t: "**Deoptimize khi giả định sai** — nạp một class mới làm sai giả định của mã C2, JVM bỏ mã đó và method quay về interpreter.",
          why: "Ví dụ: C2 giả định một class chưa có subclass để gọi method trực tiếp; nạp subclass làm giả định sai, mã phụ thuộc bị bỏ và frame đang chạy chuyển về dạng interpreter. Method sau đó thường được dịch lại theo hành vi mới (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html).",
        },
      ],
    },
    {
      title: "Class loader và rò Metaspace khi redeploy",
      points: [
        {
          t: "**Định danh class** gồm tên và loader định nghĩa nó: cùng tên mà khác loader là hai class khác nhau.",
          why: "Sau khi tạo, class được nhận diện bằng cặp tên nhị phân và defining loader. JVM giữ ràng buộc giữa các loader; vi phạm thì ném `LinkageError` (https://docs.oracle.com/javase/specs/jvms/se25/html/jvms-5.html).",
        },
        {
          t: "**Class chỉ được unload khi GC thu hồi được loader của nó**; class do bootstrap loader nạp không bao giờ unload.",
          why: "Đây là quy tắc của JLS §12.7 (https://docs.oracle.com/javase/specs/jls/se25/html/jls-12.html). Mỗi object `Class` giữ tham chiếu tới loader đã định nghĩa nó (https://docs.oracle.com/en/java/javase/25/docs/api/java.base/java/lang/ClassLoader.html), nên chỉ cần một object còn sống là cả loader và mọi class của nó còn sống.",
        },
        {
          t: "**Redeploy trong cùng JVM làm rò Metaspace** khi một chỗ sống lâu hơn app còn giữ object của bản cũ.",
          why: "Object cũ giữ `Class`, `Class` giữ loader cũ, loader giữ mọi class của bản cũ; mỗi lần redeploy thêm một bộ metadata cho tới khi Metaspace chạm `MaxMetaspaceSize` hoặc compressed class space đầy. Dấu hiệu là `VM.classloader_stats` cho thấy số loader cùng kiểu tăng dần (https://docs.oracle.com/en/java/javase/25/troubleshoot/troubleshooting-memory-leaks.html).",
        },
      ],
    },
    {
      title: "Safepoint: pause không phải do GC",
      intro: "GC cần mọi thread Java đứng yên ở điểm an toàn, nhưng nhiều thao tác khác của JVM cũng cần như vậy.",
      points: [
        {
          t: "**Safepoint** là điểm dừng mà ở đó JVM biết chắc mọi tham chiếu tới object; pause stop-the-world của GC chờ mọi thread Java tới đó.",
          why: "Tại mỗi safepoint JIT ghi GC map, tức bảng cho biết ô nào trong frame đang giữ tham chiếu; phần lớn lời gọi method là safepoint. Thread đang chạy code JNI vẫn chạy tiếp vì chỉ chạm object gián tiếp qua handle (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html). G1 làm phần việc dài như marking đồng thời với app, chỉ pha ngắn mới dừng (https://docs.oracle.com/en/java/javase/25/gctuning/garbage-first-g1-garbage-collector1.html); xem bài Đọc GC log và tinh chỉnh GC.",
        },
        {
          t: "**Nhiều VM operation khác cũng dừng mọi thread**, nên có pause dù GC log không ghi gì.",
          why: "VM operation do VM thread chạy tuần tự, và nhiều loại cần đưa JVM tới safepoint (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html). JEP 312 (JDK 10) thêm thread-local handshake để thao tác trên từng thread mà không cần safepoint toàn cục, với mục tiêu giảm số lần dừng cả JVM (https://openjdk.org/jeps/312).",
        },
        {
          t: "**Time-to-safepoint** là thời gian chờ thread cuối cùng tới safepoint; trong lúc đó các thread đã dừng chỉ ngồi chờ.",
          why: "Log `-Xlog:safepoint` (https://docs.oracle.com/en/java/javase/25/docs/specs/man/java.html) ghi riêng từng phần. Ví dụ trên JDK 25.0.3: `Safepoint \"G1CollectFull\", ... Reaching safepoint: 5700 ns, At safepoint: 14951500 ns`. `Reaching` lớn nghĩa là có thread chạy lâu mới tới điểm dừng, không phải VM operation chậm.",
        },
      ],
    },
    {
      title: "Lệnh soi từng phần (JDK 25)",
      code: {
        lang: "bash",
        lines: [
          ["java -XX:NativeMemoryTracking=summary -Xlog:safepoint -jar app.jar", "Bật NMT lúc khởi động; NMT tốn khoảng 5–10% hiệu năng."],
          ["jcmd <pid> VM.native_memory summary", "Từng vùng: Java Heap, Class, Thread, Code, GC, Metaspace, kèm reserved và committed."],
          ["jcmd <pid> VM.metaspace", "Metaspace và class space: used, committed, reserved."],
          ["jcmd <pid> VM.classloader_stats", "Mỗi loader: parent, số class, kiểu loader. Loader cùng kiểu tăng sau redeploy là dấu hiệu rò."],
          ["jcmd <pid> Compiler.codecache", "Ba code heap và dòng `Compilation: enabled, stopped_count=0`: JIT đã từng bị tắt chưa."],
          ["jcmd <pid> Compiler.CodeHeap_Analytics", "Phân tích code heap: chỗ trống đi đâu, vì sao JIT tắt rồi bật lại."],
          ["jcmd <pid> Thread.print", "Stack của mọi thread."],
          ["jcmd <pid> JFR.start duration=60s filename=rec.jfr", "JFR có event `jdk.Deoptimization`, `jdk.CodeCacheFull`, `jdk.SafepointBegin`, `jdk.ClassLoad`; xem bằng `jfr metadata`."],
          ["jcmd <pid> System.map", "Chỉ có trên Linux: bản đồ bộ nhớ process kèm chú thích của JVM."],
        ],
      },
    },
  ],
  tips: [
    "Pod Java bị OOMKilled mà heap còn trống: bật NMT và so `committed` từng vùng với memory limit trước khi đổi `-Xmx`.",
    {
      t: "Có pause dài mà GC log không ghi GC tương ứng: bật `-Xlog:safepoint` và xem `Reaching safepoint`.",
      why: "Pause có thể đến từ VM operation khác GC, hoặc từ một thread tới safepoint chậm (https://openjdk.org/groups/hotspot/docs/HotSpotGlossary.html).",
    },
  ],
  cards: [
    ["Vì sao bộ nhớ process JVM lớn hơn `-Xmx`?", "`-Xmx` chỉ giới hạn Java heap; Metaspace, code cache, thread stack, direct buffer và bộ nhớ của GC nằm ngoài heap."],
    ["HotSpot deoptimize khi nào?", "Khi giả định mà C2 dùng để dịch không còn đúng, ví dụ nạp subclass mới; mã đó bị bỏ, method quay về interpreter rồi dịch lại."],
    ["Vì sao redeploy nhiều lần trong một JVM làm Metaspace tăng mãi?", "Một object cũ còn sống giữ class loader cũ, nên mọi class của bản cũ không unload được và metadata cộng dồn."],
  ],
});
