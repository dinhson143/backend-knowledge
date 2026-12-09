BK.topic({
  id: "os-memory-layout",
  track: "cs",
  section: "cs-os",
  title: "Stack & Heap",
  goal: "Biết biến nằm ở stack hay heap và vì sao đệ quy sâu tràn stack",
  tldr: {
    t: "Process chia thành text, data/bss, **heap**, vùng mmap, **stack**. Stack rẻ, tự dọn nhưng nhỏ; heap linh hoạt nhưng phải có người dọn. Đệ quy quá sâu làm tràn stack.",
    why: "Cấp phát stack chỉ là dịch con trỏ theo thứ tự LIFO (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-api.pdf). Dữ liệu cần sống lâu hơn lời gọi hàm phải lên heap.",
  },
  story: {
    problem: "Cây lệch sâu 100.000 tầng làm DFS đệ quy chết: `StackOverflowError`, `RecursionError` hay segfault.",
    idea: "Stack cho dữ liệu trong một lời gọi, heap cho dữ liệu sống lâu; đệ quy sâu thì dùng stack tường minh.",
    tradeoff: "Heap chậm hơn, có thể phân mảnh và phải dọn: tự `free` dễ leak, GC thì có pause.",
  },
  diagrams: [
    {
      src: "content/svg/os-memory-layout-regions.svg",
      caption: "Từ thấp lên cao: text, data/BSS, heap mọc lên, vùng mmap, stack mọc xuống, kernel space trên cùng.",
      source: "https://man7.org/linux/man-pages/man5/proc_pid_maps.5.html",
    },
  ],
  table: {
    head: ["Vùng", "Chứa gì", "Sống bao lâu"],
    rows: [
      {
        cells: ["Text", "Mã máy của chương trình", "Suốt đời process, chỉ đọc + thực thi"],
        why: "Vùng này chỉ đọc nên ghi nhầm vào code là segfault ngay; nhiều process chạy cùng chương trình dùng chung các trang này nên tiết kiệm RAM. Trong maps vùng này hiện là dòng `r-xp`, tức đọc và thực thi, không ghi (https://man7.org/linux/man-pages/man5/proc_pid_maps.5.html).",
      },
      {
        cells: ["Data / BSS", "Biến global và `static`", "Suốt đời process"],
        why: "BSS không chiếm chỗ trong file thực thi, chỉ ghi \"cần N byte toàn 0\".",
      },
      {
        cells: ["Heap", "`malloc`/`new`, object Java, Python, JS", "Tới khi `free` hoặc GC thu hồi"],
        why: "Bộ cấp phát phải tìm khối trống và ghi sổ, nên chậm hơn stack và có thể phân mảnh.",
      },
      {
        cells: ["Vùng mmap", "`.so`, file map, khối lớn, stack thread phụ", "Tới khi `munmap`"],
        why: "Khối lớn lấy bằng `mmap` riêng để trả thẳng về OS khi giải phóng. Xem Memory Allocator & Fragmentation.",
      },
      {
        cells: ["Stack", "Tham số, biến cục bộ, return address", "Tới khi hàm trả về"],
        why: "Đúng thứ tự LIFO nên chỉ cần một con trỏ. Mỗi thread có stack riêng.",
      },
    ],
  },
  points: [
    {
      t: "**Một dòng C**: `int *p = malloc(sizeof(int));` đặt `p` trên stack, 4 byte nó trỏ tới trên heap. Hàm trả về mà không `free` là leak.",
      why: "Phân biệt biến với thứ biến trỏ tới là chìa khoá cho mọi câu \"nằm ở đâu\".",
    },
    {
      t: "**Đệ quy sâu tràn stack**: mỗi tầng thêm một frame, chạm `RLIMIT_STACK` (`ulimit -s`) thì kernel gửi `SIGSEGV`.",
      why: "Vượt giới hạn là truy cập trang không được map (https://man7.org/linux/man-pages/man2/getrlimit.2.html). Handler phải chạy trên `sigaltstack`.",
    },
    {
      t: "**Sửa đệ quy sâu**: vòng lặp với stack tường minh (`deque`, `ArrayDeque`). Tăng `-Xss` hay `setrecursionlimit` chỉ là chữa cháy.",
      why: "Stack tường minh nằm trên heap, giới hạn bởi RAM. Đặt recursion limit quá cao có thể làm Python crash (https://docs.python.org/3/library/sys.html#sys.setrecursionlimit).",
    },
    {
      t: "**Stack thread phụ cố định**: pthread lấy theo `ulimit -s`, JVM `-Xss` mặc định 1024 KB (Linux/x64). Đệ quy sâu dễ tràn trong thread pool.",
      why: "glibc lấy soft limit `RLIMIT_STACK` lúc chương trình khởi động làm cỡ stack thread; chỉ khi limit là unlimited mới dùng 2 MB trên đa số kiến trúc (https://man7.org/linux/man-pages/man3/pthread_create.3.html). JVM đặt cỡ stack mỗi thread bằng `-Xss` (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html).",
    },
    {
      t: "**Lỗi heap hay gặp**: leak, use-after-free, double free, trả con trỏ tới biến cục bộ.",
      why: "GC loại được use-after-free và double free, nhưng vẫn leak nếu còn giữ tham chiếu không dùng.",
    },
    {
      t: "**Xem trên Linux**: `/proc/<pid>/maps`, `VmStk`/`VmData`/`VmRSS` trong `/proc/<pid>/status`, `pmap -x <pid>`.",
      why: "RSS tăng cùng `[heap]` là leak heap; vùng cỡ thread-stack tăng là leak thread (https://man7.org/linux/man-pages/man5/proc_pid_status.5.html).",
    },
  ],
  sections: [
    {
      title: "Mỗi ngôn ngữ đặt dữ liệu ở đâu",
      table: {
        head: ["Ngôn ngữ", "Stack chứa", "Heap chứa", "Tràn stack thì"],
        rows: [
          {
            cells: ["C / C++", "Biến cục bộ, mảng cố định", "Mọi thứ từ `malloc`/`new`", "`SIGSEGV`, process chết"],
            why: "Không có runtime kiểm tra độ sâu lời gọi, nên chạm biên stack là truy cập trang không map. Kernel gửi `SIGSEGV` và process chết ngay, không có exception để bắt.",
          },
          {
            cells: ["Java", "Kiểu nguyên thuỷ và **tham chiếu**", "Mọi object, mọi mảng", "`StackOverflowError`"],
            why: "`List<String> xs` chỉ là tham chiếu trên stack; `ArrayList` nằm trên heap.",
          },
          {
            cells: ["Go", "Biến không thoát khỏi hàm", "Biến thoát khỏi hàm, biến rất lớn", "Stack tự lớn, vượt 1 GB thì crash"],
            why: "Escape analysis đặt biến lên heap khi không chứng minh được nó hết dùng (https://go.dev/doc/faq#stack_or_heap). Xem bằng `go build -gcflags=-m`; giới hạn ở `debug.SetMaxStack` (https://pkg.go.dev/runtime/debug#SetMaxStack).",
          },
          {
            cells: ["Python (CPython)", "Frame của interpreter", "Mọi object, kể cả `int`", "`RecursionError`, mặc định 1000 tầng"],
            why: "Giới hạn để đệ quy vô hạn không tràn C stack của interpreter (https://docs.python.org/3/library/sys.html#sys.getrecursionlimit).",
          },
          {
            cells: ["JavaScript (Node / V8)", "Frame của hàm", "Object, closure, mảng", "`RangeError: Maximum call stack size exceeded`"],
            why: "Độ sâu tối đa phụ thuộc kích thước frame, không cố định.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi \"object nằm ở đâu\" thì tách biến với thứ nó trỏ tới.",
      why: "Java, Python, JS gần như luôn để tham chiếu trên stack và object trên heap.",
    },
    "Viết DFS thì nói luôn: cây có thể sâu 10⁵ tầng thì dùng **stack tường minh**.",
  ],
  cards: [
    ["Vì sao cấp phát stack nhanh hơn heap?", "Chỉ dịch con trỏ theo LIFO. Heap phải tìm khối trống, ghi sổ, có thể phân mảnh."],
    ["Vì sao đệ quy sâu làm C segfault?", "Mỗi tầng thêm frame; chạm `RLIMIT_STACK` là truy cập trang không map, kernel gửi `SIGSEGV`."],
    ["Ngôn ngữ có GC vẫn leak vì sao?", "GC chỉ thu thứ không ai tham chiếu. Cache không giới hạn, listener không gỡ thì GC không dọn được."],
  ],
});
