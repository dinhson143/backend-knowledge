BK.topic({
  id: "os-context-switch",
  track: "cs",
  section: "cs-os",
  title: "Context Switch",
  goal: "Ước lượng chi phí context switch giữa process, thread, coroutine",
  needs: ["thr-thread-vs-process"],
  tldr: {
    t: "Kernel **lưu** thanh ghi của task đang chạy rồi **nạp** của task khác. Phần đắt là cache và TLB lạnh. Process đắt nhất, thread trung bình, coroutine rẻ nhất.",
    why: "Phần cơ học chỉ là lưu vài thanh ghi (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-mechanisms.pdf). Đổi process còn phải xoá TLB hoặc tách bằng ASID (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf).",
  },
  story: {
    problem: "2.000 thread trên 8 core: thêm thread không tăng throughput, `vmstat` báo hàng trăm nghìn `cs` mỗi giây.",
    idea: "Giảm số lần chuyển: thread ≈ số core cho CPU-bound, event loop hoặc coroutine cho I/O-bound.",
    tradeoff: "Ít thread thì lời gọi blocking chặn nhiều việc; async thì code phức tạp và đoạn CPU nặng chặn event loop.",
  },
  diagrams: [
    {
      src: "content/svg/os-context-switch-cost.svg",
      caption: "Thang chi phí tương đối: coroutine không qua kernel, thread giữ page table, process đổi page table nên TLB lạnh.",
      source: "https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-mechanisms.pdf",
    },
  ],
  table: {
    head: ["Chuyển giữa", "Phải làm gì", "Chi phí tương đối"],
    rows: [
      {
        cells: ["Hai process", "Vào kernel, lưu thanh ghi, **đổi bảng trang**", "Cao nhất"],
        why: "Bản dịch trong TLB không còn đúng cho process mới. Dữ liệu của process mới cũng chưa nằm trong cache.",
      },
      {
        cells: ["Hai thread cùng process", "Vào kernel, lưu thanh ghi, **giữ bảng trang**", "Trung bình"],
        why: "Chung không gian địa chỉ nên TLB vẫn dùng được (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-intro.pdf). Vẫn phải vào kernel và chạy scheduler.",
      },
      {
        cells: ["Hai coroutine / goroutine / virtual thread", "Runtime đổi thanh ghi trong user space", "Thấp nhất"],
        why: "Không syscall, không scheduler kernel (https://go.dev/doc/faq#goroutines; https://openjdk.org/jeps/444). Đổi lại chỉ chuyển ở điểm runtime kiểm soát.",
      },
    ],
  },
  points: [
    {
      t: "**Voluntary** khi task chờ I/O, lock, `sleep`; **involuntary** khi hết time slice hoặc task ưu tiên cao hơn sẵn sàng.",
      why: "Timer interrupt bảo đảm kernel luôn lấy lại CPU, kể cả khi task lặp vô hạn.",
    },
    {
      t: "**Lưu gì**: thanh ghi, PC, con trỏ stack; process còn đổi con trỏ bảng trang.",
      why: "Thanh ghi user được lưu lên kernel stack khi vào kernel, rồi thanh ghi kernel lưu vào cấu trúc task (PCB) lúc đổi task (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-mechanisms.pdf). Bộ nhớ của task vẫn nằm nguyên trong RAM.",
    },
    {
      t: "**Chi phí trực tiếp** dưới 1 µs trên máy nay, nên tần suất chuyển quan trọng hơn chi phí mỗi lần.",
      why: "lmbench 1996 đo khoảng 6 µs trên CPU 200 MHz (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-mechanisms.pdf). Nhiều thao tác OS phụ thuộc băng thông bộ nhớ, không tăng nhanh như CPU. Muốn số cụ thể thì đo trên máy của bạn.",
    },
    {
      t: "**Chi phí gián tiếp**: task mới bị cache miss, TLB miss tới khi ấm lại; bị dời sang core khác thì mất hết cache cũ.",
      why: "Cache của core cũ chứa dữ liệu của task, core mới phải nạp lại từ RAM nên chậm hơn hẳn. Scheduler vì thế cố giữ cache affinity, tức giữ task ở core cũ (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched-multi.pdf).",
    },
    {
      t: "**Đo trên Linux**: `vmstat 1` (cột `cs`, `r`, `sy`); `pidstat -w 1` hoặc `voluntary_ctxt_switches` trong `/proc/<pid>/status`.",
      why: "Voluntary cao là chờ nhiều (I/O, lock); nonvoluntary cao là thiếu CPU (https://man7.org/linux/man-pages/man8/vmstat.8.html; https://man7.org/linux/man-pages/man5/proc_pid_status.5.html).",
    },
    {
      t: "**Syscall không phải context switch**: `read()` vào kernel rồi về **cùng task**; chỉ khi phải chờ mới chuyển task.",
      why: "Mode switch cũng tốn, lmbench 1996 đo syscall khoảng 4 µs, nhưng không làm lạnh cache (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-mechanisms.pdf).",
    },
  ],
  sections: [
    {
      title: "Giảm context switch trong thực tế",
      table: {
        head: ["Tình huống", "Cách giảm", "Vì sao hiệu quả"],
        rows: [
          {
            cells: ["Việc CPU-bound", "Số thread ≈ số core (`GOMAXPROCS`)", "Thêm thread không thêm core"],
            why: "Thread thứ 9 trên 8 core chỉ chạy được bằng cách giành CPU của thread khác.",
          },
          {
            cells: ["I/O-bound, nhiều kết nối", "Event loop hoặc green thread", "Chờ I/O không chiếm OS thread"],
            why: "Event loop gom nhiều socket vào một lần chờ (epoll); green thread chuyển trong user space.",
          },
          {
            cells: ["Lock contention cao", "Thu hẹp, chia nhỏ hoặc bỏ lock", "Thread không ngủ chờ lock"],
            why: "Mỗi lần chờ mutex là một voluntary switch. `voluntary_ctxt_switches` tăng vọt là dấu hiệu lock contention.",
          },
          {
            cells: ["Latency rất thấp", "Ghim thread vào core (`taskset`)", "Không dời core, cache luôn ấm"],
            why: "Core đó không làm việc khác được, nên chỉ đáng khi latency tính bằng micro giây.",
          },
        ],
      },
    },
  ],
  tips: [
    "Hỏi vì sao nghìn thread làm chậm: nói 3 lớp (stack, switch trực tiếp, cache/TLB lạnh), cách đo, rồi giải pháp theo loại tải.",
  ],
  related: [],
  cards: [
    ["Vì sao chuyển process đắt hơn thread?", "Phải đổi bảng trang, nên TLB không dùng được và cache không chứa dữ liệu process mới."],
    ["Voluntary và involuntary khác gì?", "Voluntary: task tự nhường vì chờ I/O, lock, sleep. Involuntary: bị giành CPU khi hết time slice."],
    ["Syscall có phải context switch không?", "Không nhất thiết. Syscall vào kernel rồi về cùng task; chỉ khi phải chờ mới chuyển task."],
  ],
});
