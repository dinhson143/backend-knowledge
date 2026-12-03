BK.topic({
  id: "thr-thread-vs-process",
  track: "cs",
  section: "cs-os",
  title: "Thread hay Process?",
  goal: "Chọn thread hay process theo chi phí, bộ nhớ chung và cô lập lỗi",
  needs: ["os-process-lifecycle"],
  tldr: {
    t: "Thread trong một process **dùng chung** heap, global, fd; chỉ riêng stack, thanh ghi. Thread rẻ, nhưng một thread crash thì **cả process** chết. Cần cô lập thì chọn process.",
    why: "Mọi khác biệt đến từ việc thread chung bảng trang (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-intro.pdf). Chung thì không copy, cũng không có ranh giới chặn con trỏ hỏng.",
  },
  story: {
    problem: "Mỗi request một process thì nặng; mỗi request một thread thì một segfault kéo sập cả server.",
    idea: "Chia theo ranh giới tin cậy: phần có thể crash chạy process riêng, bên trong dùng thread hoặc event loop.",
    tradeoff: "Process an toàn nhưng tốn bộ nhớ, IPC chậm; thread rẻ nhưng phải tự đồng bộ.",
  },
  diagrams: [
    {
      src: "content/svg/thr-thread-vs-process-memory.svg",
      caption: "Hai process mỗi bên một bộ nhớ, trao đổi qua IPC; các thread chung heap, chỉ riêng stack và thanh ghi.",
      source: "https://man7.org/linux/man-pages/man7/pthreads.7.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "Process", "Thread (cùng process)"],
    rows: [
      {
        cells: ["Bộ nhớ", "Không gian riêng, copy-on-write sau `fork`", "Chung heap, global; stack riêng"],
        why: "Thread riêng stack, thread ID, signal mask, `errno` (https://man7.org/linux/man-pages/man7/pthreads.7.html). Heap chung nên object chia sẻ cần đồng bộ.",
      },
      {
        cells: ["Chi phí tạo", "Chép page table, bảng fd", "Chỉ cấp stack, không chép page table"],
        why: "Cả hai qua `clone()`; thread dùng `CLONE_VM | CLONE_FILES | CLONE_SIGHAND | CLONE_THREAD` để chia sẻ (https://man7.org/linux/man-pages/man2/clone.2.html).",
      },
      {
        cells: ["Context switch", "Đổi thanh ghi + bảng trang", "Chỉ đổi thanh ghi và stack"],
        why: "Đổi bảng trang làm TLB miss một lúc (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf).",
      },
      {
        cells: ["Giao tiếp", "IPC: pipe, socket, shared memory", "Ghi thẳng biến chung (cần lock)"],
        why: "IPC phải serialize và qua kernel; thread chỉ truyền con trỏ nhưng dễ race condition.",
      },
      {
        cells: ["Cô lập lỗi", "Process crash, process khác vẫn chạy", "Một thread segfault, cả process chết"],
        why: "Handler signal thuộc về **process**, `SIGSEGV` mặc định kết thúc process (https://man7.org/linux/man-pages/man7/signal.7.html).",
      },
      {
        cells: ["Bảo mật", "Có thể khác user, quyền, namespace", "Cùng quyền, cùng bộ nhớ"],
        why: "MMU cưỡng chế ranh giới process; trình duyệt tách trang web vào process riêng vì lý do này.",
      },
    ],
  },
  points: [
    {
      t: "**Trên Linux thread cũng là task**: mô hình 1:1, mỗi thread có TID riêng nhưng `getpid()` trả cùng PID. Xem bằng `ps -eLf`.",
      why: "Scheduler chia CPU theo thread, nên process 8 thread chạy song song được trên 8 core.",
    },
    {
      t: "**Thread không miễn phí**: mỗi thread giữ một stack cỡ MB, một task kernel, và bị giới hạn bởi `RLIMIT_NPROC`, `threads-max`, `pid_max`.",
      why: "Stack mặc định lấy theo `RLIMIT_STACK` (`ulimit -s`); 2 MB chỉ là giá trị khi giới hạn đó unlimited. Vượt giới hạn thì `pthread_create` trả `EAGAIN` (https://man7.org/linux/man-pages/man3/pthread_create.3.html). Vì vậy server nhiều kết nối dùng event loop hay green thread.",
    },
    {
      t: "**Ví dụ thật**: Nginx có master và nhiều worker process chạy event loop; PostgreSQL mỗi kết nối một backend process.",
      why: "Worker crash thì master vẫn còn (https://nginx.org/en/docs/beginners_guide.html). Kết nối Postgres nặng nên app cần connection pool (https://www.postgresql.org/docs/current/connect-estab.html).",
    },
    {
      t: "**`fork` process nhiều thread**: con chỉ có thread gọi `fork`, lock của thread khác bị giữ mãi. Muốn chạy chương trình khác thì `exec` ngay.",
      why: "Trộn thread và fork là nguồn deadlock khó tái hiện (https://man7.org/linux/man-pages/man2/fork.2.html).",
    },
  ],
  sections: [
    {
      title: "Mỗi ngôn ngữ chọn gì",
      table: {
        head: ["Ngôn ngữ", "Song song CPU bằng", "Ghi chú"],
        rows: [
          {
            cells: ["Python (CPython có GIL)", "`multiprocessing`, `ProcessPoolExecutor`", "Thread hợp I/O-bound; 3.13 có free-threading"],
            why: "Process chạy song song thật nhưng dữ liệu qua lại phải pickle (https://docs.python.org/3/library/multiprocessing.html). Chi tiết GIL xem GIL & Free-threading.",
          },
          {
            cells: ["Node.js", "`worker_threads`; `cluster`/`child_process`", "Chia sẻ chỉ qua `SharedArrayBuffer`"],
            why: "Worker hợp việc JS nặng CPU, không giúp I/O (https://nodejs.org/api/worker_threads.html).",
          },
          {
            cells: ["Java", "OS thread 1:1; virtual thread từ 21", "Một JVM, nhiều thread chung heap"],
            why: "Platform thread có stack `-Xss` mặc định 1024 KB trên Linux/x64 (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html), nên mười nghìn thread là khoảng 10 GB địa chỉ stack.",
          },
          {
            cells: ["Go", "Goroutine trên tối đa `GOMAXPROCS` thread", "Stack vài KB, tự lớn"],
            why: "Hàng trăm nghìn goroutine trong một process là bình thường (https://go.dev/doc/faq#goroutines).",
          },
        ],
      },
    },
  ],
  tips: [
    "Trả lời bằng **một câu gốc**: thread chung không gian địa chỉ, process thì không; mọi khác biệt suy ra từ đó.",
    {
      t: "Một thread crash: segfault thì **cả process** chết; exception trong Java hay Python thường chỉ kết thúc thread đó.",
      why: "Signal áp lên process, exception là chuyện runtime. Ngoại lệ: Go `panic` không `recover` làm cả chương trình dừng (https://go.dev/ref/spec#Handling_panics).",
    },
  ],
  cards: [
    ["Thread cùng process chung gì, riêng gì?", "Chung heap, global, code, fd, PID, handler signal. Riêng stack, thanh ghi, thread ID, `errno`."],
    ["Vì sao một thread segfault làm chết cả process?", "Handler signal thuộc process, `SIGSEGV` mặc định kết thúc process; thread chung bộ nhớ nên không có ranh giới."],
    ["Python dùng 8 core cho việc nặng CPU thế nào?", "Nhiều process (`ProcessPoolExecutor`) vì GIL chặn thread chạy bytecode song song."],
  ],
});
