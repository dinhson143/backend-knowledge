BK.topic({
  id: "thr-green-threads",
  track: "cs",
  section: "cs-os",
  title: "Goroutine & Virtual Thread",
  goal: "Giải thích M:N scheduling và vì sao goroutine rẻ hơn OS thread",
  needs: ["os-context-switch"],
  tldr: {
    t: "**Green thread**: runtime chạy M việc trên N OS thread ≈ số core (**M:N**). Stack nhỏ, chuyển trong user space nên rẻ. Không nhanh hơn, chỉ chờ được nhiều việc.",
    why: "Goroutine bắt đầu với stack vài KB, nên hàng trăm nghìn cái là thực tế (https://go.dev/doc/faq#goroutines). Virtual thread tăng throughput, không giảm latency (https://openjdk.org/jeps/444).",
  },
  story: {
    problem: "10.000 request đồng thời cần 10.000 OS thread; stack và context switch làm máy nghẹt trước khi CPU bận.",
    idea: "Giữ code tuần tự một thread mỗi request, nhưng runtime gỡ thread đang chờ khỏi OS thread.",
    tradeoff: "Có chỗ runtime không gỡ được, CPU-bound không lợi gì, và giới hạn DB vẫn phải tự đặt.",
  },
  diagrams: [
    {
      src: "content/svg/thr-green-threads-mount.svg",
      caption: "Virtual thread chặn I/O thì unmount khỏi carrier, carrier chạy việc khác, và khi I/O xong nó chạy tiếp trên carrier nào đang rảnh.",
      source: "https://openjdk.org/jeps/444",
    },
  ],
  table: {
    head: ["", "OS thread (platform thread)", "Goroutine (Go)", "Virtual thread (Java 21+)", "Coroutine `asyncio` (Python)"],
    rows: [
      {
        cells: ["Ai lập lịch", "Kernel (1:1)", "Runtime Go, M:N, `GOMAXPROCS`", "ForkJoinPool lên carrier thread, M:N", "Event loop trên một thread"],
        why: "`GOMAXPROCS` mặc định bằng số core, từ Go 1.25 xét CPU limit của cgroup (https://go.dev/doc/go1.25; https://go.dev/doc/faq). Scheduler của virtual thread có parallelism bằng số processor. Cách cả hai chia việc giữa các thread: xem Work-stealing Scheduler.",
      },
      {
        cells: ["Chuyển việc ở đâu", "Bất kỳ lúc nào (timer interrupt)", "Điểm chặn; preempt vòng lặp từ Go 1.14", "Khi chặn I/O, lock, `sleep`", "Chỉ ở `await`"],
        why: "Go 1.14 preempt async (https://go.dev/doc/go1.14). Virtual thread chưa có time sharing; asyncio không `await` thì không nhường.",
      },
      {
        cells: ["Viết code", "Blocking, tuần tự", "Blocking, tuần tự; channel", "Blocking, API `Thread` như cũ", "`async`/`await` xuyên suốt"],
        why: "Goroutine và virtual thread chạy được code blocking cũ, không phải \"tô màu\" mọi hàm thành async.",
      },
    ],
  },
  points: [
    {
      t: "**Rẻ vì stack**: OS thread giữ sẵn stack cỡ MB, goroutine bắt đầu vài KB rồi co giãn. Virtual thread để stack chunk trong heap.",
      why: "Trên Linux, stack thread mặc định lấy theo `RLIMIT_STACK` (`ulimit -s`); chỉ khi giới hạn này là unlimited mới dùng 2 MB trên đa số kiến trúc (https://man7.org/linux/man-pages/man3/pthread_create.3.html). Goroutine tự lớn khi gọi sâu, nên một process chứa được hàng trăm nghìn cái (https://go.dev/doc/faq#goroutines).",
    },
    {
      t: "**Rẻ vì chuyển trong user space**: runtime lưu vài thanh ghi, không syscall, không scheduler kernel.",
      why: "Khi runtime cần thêm OS thread cho syscall chặn thì vẫn có context switch thật.",
    },
    {
      t: "**Khi green thread chặn**: Go dời goroutine khác sang thread khác; Java **unmount** virtual thread khỏi carrier.",
      why: "Một số thao tác filesystem không unmount được, JDK bù bằng cách tạm thêm platform thread.",
    },
    {
      t: "**Pinning**: virtual thread bị ghim vào carrier thread nên không unmount được. **JDK 24 (JEP 491)** gỡ ghim `synchronized`.",
      why: "JDK 21 ghim khi trong `synchronized` hoặc native. Từ JDK 24 vẫn ghim khi native callback Java rồi chặn, khi nạp class và trong class initializer. Lời khuyên thay `synchronized` bằng `ReentrantLock` chỉ còn đúng với JDK 21–23 (https://openjdk.org/jeps/444; https://openjdk.org/jeps/491).",
    },
    {
      t: "**Không phải thread nhanh hơn**: thêm green thread vượt số core không tăng throughput cho việc CPU-bound.",
    },
    {
      t: "**Không pool, giới hạn bằng semaphore**: mỗi task một virtual thread; Go dùng channel có buffer N làm semaphore.",
      why: "Pool tồn tại vì platform thread đắt; giới hạn tài nguyên phía sau vẫn phải làm. Một triệu virtual thread cũng là một triệu bản `ThreadLocal`. Goroutine chờ channel mãi không tự chết: xem Goroutine & channel.",
    },
    {
      t: "**Python không có green thread chuẩn**: `asyncio` là coroutine hợp tác, phải viết `async`/`await`, hàm blocking chặn cả loop.",
      why: "Java đời đầu có green thread M:1, không dùng được nhiều core; virtual thread là M:N.",
    },
  ],
  sections: [
    {
      title: "Virtual thread chặn I/O thì sao",
      flow: true,
      points: [
        {
          t: "**Scheduler mount** virtual thread lên một carrier, tức một platform thread của ForkJoinPool.",
          why: "Code trong virtual thread vẫn viết blocking, tuần tự; JDK lo phần còn lại (https://openjdk.org/jeps/444). Số carrier mặc định bằng số processor, nên N nhỏ dù M lớn.",
        },
        {
          t: "**Gọi I/O chặn**: JDK gọi bản non-blocking, unmount virtual thread và chép stack frame vào heap.",
          why: "Nhờ unmount, carrier không bị giữ trong lúc chờ (https://openjdk.org/jeps/444). Nếu thread bị pin, ví dụ chặn trong `synchronized` ở JDK 21–23, thì carrier đứng chờ cùng.",
        },
        {
          t: "**Carrier rảnh** lấy virtual thread khác từ hàng đợi và chạy ngay.",
          why: "Đây là chỗ M:N có lợi: vài carrier phục vụ hàng nghìn việc đang chờ. Việc CPU-bound không có lúc chờ nên không lợi gì.",
        },
        {
          t: "**I/O sẵn sàng** thì virtual thread vào lại hàng đợi của scheduler.",
          why: "JDK được báo khi thao tác non-blocking xong rồi đưa virtual thread trở lại scheduler (https://openjdk.org/jeps/444). Không có báo này thì phải có thread ngồi chờ, mất hết lợi ích.",
        },
        {
          t: "**Mount lại** trên carrier nào đang rảnh và chạy tiếp từ chỗ dừng.",
          why: "Carrier lần này có thể khác lần trước nhưng code không thấy: `Thread.currentThread()` luôn trả về chính virtual thread, và `ThreadLocal` của virtual thread đi theo nó, tách khỏi `ThreadLocal` của carrier (https://openjdk.org/jeps/444). Stack chép từ heap về nên code thấy như chưa từng dừng.",
        },
      ],
    },
  ],
  tips: [
    "Nói **M:N** và giải thích hai số, rồi nêu điều kiện có lợi: việc chủ yếu là chờ.",
    "Nhắc pinning kèm phiên bản: JDK 21–23 ghim trong `synchronized`, từ 24 thì không.",
  ],
  related: ["ctx-switch"],
  cards: [
    ["Vì sao goroutine rẻ hơn OS thread?", "Stack vài KB co giãn, chuyển trong user space, nhiều goroutine trên ít thread."],
    ["Virtual thread làm request nhanh hơn không?", "Không. Tăng throughput, không giảm latency; CPU-bound không lợi gì."],
    ["Giới hạn 20 lời gọi đồng thời khi dùng virtual thread?", "Semaphore 20 permit, không dùng pool virtual thread cỡ 20."],
  ],
});
