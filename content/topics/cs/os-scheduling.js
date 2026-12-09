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
  diagrams: [
    {
      src: "content/svg/os-scheduling-cfs-throttle.svg",
      caption: "CFS chạy task trái nhất trong cây vruntime, còn cgroup có 4 thread bận đốt hết quota 20 ms trong 5 ms rồi đứng chờ 95 ms.",
      source: "https://docs.kernel.org/scheduler/sched-bwc.html",
    },
  ],
  table: {
    head: ["Kiểu", "Ai quyết khi nào đổi task", "Ví dụ", "Rủi ro"],
    rows: [
      {
        cells: ["Preemptive", "Kernel, bằng timer interrupt", "Thread OS trên Linux", "Context switch tốn, có race condition"],
        why: "Task không cần hợp tác; kernel tự lấy lại CPU khi hết lượt hoặc task ưu tiên hơn sẵn sàng.",
      },
      {
        cells: ["Cooperative", "Task tự nhường ở `await`, `yield`", "asyncio, Node.js event loop", "Một task nặng chặn mọi task"],
        why: "Không có timer interrupt giành CPU giữa chừng, nên task chỉ đổi ở điểm nhường như `await` hay `yield`. Một vòng lặp nặng không có điểm nhường làm cả loop đứng, và request khác chờ theo. Xem Đừng chặn event loop.",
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
  ],
  sections: [
    {
      title: "Một chu kỳ của cpu.max",
      flow: true,
      points: [
        {
          t: "**Đầu chu kỳ** 100 ms, cgroup được nạp quota, ví dụ 20 ms thời gian CPU.",
          why: "Trong mỗi period, task group được cấp tới quota micro giây thời gian CPU (https://docs.kernel.org/scheduler/sched-bwc.html). `cpu.max` ghi hai số theo thứ tự quota và period, ví dụ `20000 100000`.",
        },
        {
          t: "**Thread chạy song song** lấy quota theo từng lát; 4 thread bận đốt hết 20 ms trong 5 ms đồng hồ.",
          why: "Quota chia thành slice cho run queue của từng CPU khi thread trong cgroup runnable (https://docs.kernel.org/scheduler/sched-bwc.html). Quota cộng trên mọi core, nên càng nhiều thread bận thì càng hết sớm.",
        },
        {
          t: "**Hết quota**: mọi thread của cgroup bị throttle tới hết chu kỳ, `nr_throttled` tăng.",
          why: "Thread bị throttle không chạy lại được tới chu kỳ sau, khi quota được nạp lại (https://docs.kernel.org/scheduler/sched-bwc.html). `cpu.stat` ghi `nr_throttled` và `throttled_usec` để thấy điều này.",
        },
        {
          t: "**Chu kỳ mới** nạp lại quota; request rơi vào khoảng chờ thì latency giật theo nhịp 100 ms.",
          why: "CPU trung bình vẫn thấp vì cả chu kỳ chỉ dùng 20 ms. Vì vậy phải nhìn `nr_throttled` chứ không nhìn CPU trung bình; nâng `cpu.max` hoặc giảm số thread bận cùng lúc.",
        },
      ],
    },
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
            why: "Một callback tính 2 giây thì mọi request khác trên loop chờ 2 giây. Đẩy việc CPU-bound sang process hoặc thread pool riêng; xem I/O-bound hay CPU-bound?",
          },
        ],
      },
    },
  ],
  tips: [
    "CPU trung bình thấp mà latency cao trong container: nghĩ ngay tới **throttling**.",
  ],
  cards: [
    ["Preemptive khác cooperative ở đâu?", "Preemptive: kernel giành CPU bằng timer. Cooperative: task tự nhường ở `await`/`yield`, không nhường thì chặn mọi task khác."],
    ["CFS chọn task nào chạy tiếp?", "Task có `vruntime` nhỏ nhất, tức task đã chạy ít nhất so với phần được chia."],
    ["Dấu hiệu container bị throttle?", "`nr_throttled` trong `cpu.stat` tăng đều, latency giật theo chu kỳ dù CPU trung bình thấp."],
  ],
});
