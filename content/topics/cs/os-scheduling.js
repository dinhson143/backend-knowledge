BK.topic({
  id: "os-scheduling",
  track: "cs",
  section: "cs-os",
  title: "CPU Scheduling",
  goal: "So sánh preemptive và cooperative, nhận ra job bị đói CPU",
  needs: ["os-context-switch"],
  tldr: {
    t: "Scheduler (bộ lập lịch) chọn task nào chạy trên core nào. Kernel Linux **preemptive**: giành CPU bất cứ lúc nào. Event loop và coroutine **cooperative**: task phải tự nhường.",
    why: "Preemptive không để một task chiếm CPU mãi. Cooperative rẻ hơn nhưng một vòng lặp nặng làm treo cả loop.",
  },
  story: {
    problem: "Pod đặt `cpu.max` thấp: p99 latency vọt dù CPU trung bình 40%, vì bị throttle trong mỗi chu kỳ 100 ms.",
    idea: "Đo đúng chỗ: `nr_throttled`, PSI `cpu some`, cột `r` của `vmstat` nói task đang chờ CPU, không phải chờ I/O.",
    tradeoff: "Nâng limit hay thêm ưu tiên cho job này thì job khác trên cùng máy nhận ít CPU hơn.",
  },
  table: {
    head: ["Kiểu", "Ai quyết khi nào đổi task", "Ví dụ", "Rủi ro"],
    rows: [
      {
        cells: ["Preemptive", "Kernel, bằng timer interrupt", "Thread OS trên Linux", "Context switch tốn, có race condition"],
        why: "Task không cần hợp tác; kernel tự lấy lại CPU khi hết lượt hoặc task ưu tiên hơn sẵn sàng.",
      },
      {
        cells: ["Cooperative", "Task tự nhường ở `await`, `yield`", "asyncio, Node.js event loop", "Một task nặng chặn mọi task"],
        why: "Không có timer interrupt giành CPU giữa chừng, nên task chỉ đổi ở điểm nhường như `await` hay `yield`. Một vòng lặp nặng không có điểm nhường làm cả loop đứng, và request khác chờ theo (xem `async-blocking-in-loop`).",
      },
      {
        cells: ["Lai (runtime)", "Runtime chèn điểm nhường, có thể giành", "Goroutine từ Go 1.14", "Có thêm signal, syscall gặp `EINTR`"],
        why: "Từ Go 1.14 goroutine bị preempt async, vòng lặp không gọi hàm không còn treo scheduler (https://go.dev/doc/go1.14).",
      },
    ],
  },
  points: [
    {
      t: "**CFS**: mỗi task có `vruntime`; scheduler luôn chạy task có `vruntime` nhỏ nhất, tức task đã chạy ít nhất.",
      why: "Task runnable nằm trong cây đỏ đen theo `vruntime`, lấy task trái nhất (https://docs.kernel.org/scheduler/sched-design-CFS.html).",
    },
    {
      t: "**EEVDF** thay dần CFS từ Linux 6.6: task có lag ≥ 0 mới được chọn, trong đó chạy task có virtual deadline sớm nhất.",
      why: "Lag dương nghĩa là task đang bị nợ CPU. Task xin time slice ngắn được chạy sớm hơn (https://docs.kernel.org/scheduler/sched-eevdf.html).",
    },
    {
      t: "**nice** từ -20 (ưu tiên cao) tới +19 (thấp); mỗi bậc lệch khoảng 1,25 lần CPU.",
      why: "Nice chỉ áp cho policy thường `SCHED_OTHER`, `SCHED_BATCH`, `SCHED_IDLE`; task real-time không dùng nice mà dùng priority 1–99. Nice thấp hơn thì task được chia phần CPU lớn hơn khi nhiều task tranh nhau (https://man7.org/linux/man-pages/man7/sched.7.html).",
    },
    {
      t: "**Real-time** `SCHED_FIFO`, `SCHED_RR` (ưu tiên 1–99) luôn chạy trước task thường; mặc định để lại 5% CPU cho task thường.",
      why: "`sched_rt_runtime_us` 950.000 trên `sched_rt_period_us` 1.000.000 (https://man7.org/linux/man-pages/man7/sched.7.html). Task RT lặp vô hạn vẫn làm máy gần đứng.",
    },
    {
      t: "**Container bị throttle**: `cpu.max` mặc định `max 100000`; đặt quota thì dùng hết trong chu kỳ là phải chờ chu kỳ sau.",
      why: "Thread bị throttle không chạy được tới khi quota nạp lại (https://docs.kernel.org/scheduler/sched-bwc.html; https://docs.kernel.org/admin-guide/cgroup-v2.html).",
    },
    {
      t: "**Nhận ra đói CPU**: `nr_throttled` trong `cpu.stat` tăng, `/proc/pressure/cpu` dòng `some` cao, `vmstat` cột `r` lớn hơn số core.",
      why: "PSI `some` là phần trăm thời gian có task chờ CPU, tính trung bình 10, 60, 300 giây (https://docs.kernel.org/accounting/psi.html).",
    },
    {
      t: "**Đói trong cooperative**: một callback tính toán 2 giây thì mọi request khác trên loop chờ 2 giây.",
      why: "Đẩy việc CPU-bound sang process hoặc thread pool riêng (`thr-io-vs-cpu-bound`).",
    },
  ],
  sections: [
    {
      title: "Chọn công cụ theo triệu chứng",
      table: {
        head: ["Triệu chứng", "Xem gì", "Hướng sửa"],
        rows: [
          {
            cells: ["Latency giật theo nhịp 100 ms", "`cpu.stat`: `nr_throttled`, `throttled_usec`", "Nâng `cpu.max` hoặc giảm số thread"],
            why: "Nhiều thread cùng đốt quota thì hết sớm trong chu kỳ, phần còn lại của chu kỳ cả nhóm đứng chờ.",
          },
          {
            cells: ["Job batch làm chậm API", "`top` cột NI, PSI `cpu some`", "`nice -n 10` hoặc `SCHED_BATCH` cho batch"],
            why: "Hạ ưu tiên batch thì API được chia CPU nhiều hơn khi contention, batch vẫn chạy khi máy rảnh.",
          },
          {
            cells: ["Event loop trễ, CPU một core 100%", "Profiler, log callback chậm", "Tách việc nặng khỏi loop"],
            why: "Cooperative nên loop chỉ đổi task khi callback trả quyền.",
          },
        ],
      },
    },
  ],
  tips: [
    { t: "Hỏi preemptive vs cooperative: nói ai giành CPU và cái giá của từng kiểu.", why: "Preemptive tốn context switch; cooperative để một task chặn tất cả. Ví dụ: thread OS và event loop." },
    "CPU trung bình thấp mà latency cao trong container: nghĩ ngay tới **throttling**.",
  ],
  cards: [
    ["Preemptive khác cooperative ở đâu?", "Preemptive: kernel giành CPU bằng timer. Cooperative: task tự nhường ở `await`/`yield`, không nhường thì chặn mọi task khác."],
    ["CFS chọn task nào chạy tiếp?", "Task có `vruntime` nhỏ nhất, tức task đã chạy ít nhất so với phần được chia."],
    ["Dấu hiệu container bị throttle?", "`nr_throttled` trong `cpu.stat` tăng đều, latency giật theo chu kỳ dù CPU trung bình thấp."],
  ],
});
