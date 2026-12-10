BK.topic({
  id: "prod-profiling",
  track: "sd",
  section: "sd-core",
  title: "Production Profiling",
  goal: "Chọn on-CPU, off-CPU hay wall-clock profile và đọc flame graph trên service đang chạy",
  needs: ["prod-troubleshooting", "code-complexity-perf"],
  tldr: {
    t: "CPU profile chỉ thấy thread đang chạy. Request chậm vì chờ lock, I/O hay pool cần **off-CPU** hoặc **wall-clock** profile. Lấy mẫu ngắn trên một replica, đọc **flame graph** theo độ rộng.",
    why: "Sampling CPU chỉ ghi stack của thread đang chạy trên CPU, nên thời gian bị chặn không xuất hiện. On-CPU và off-CPU cộng lại mới phủ hết thời gian của thread (https://www.brendangregg.com/offcpuanalysis.html).",
  },
  story: {
    problem: "p99 tăng gấp đôi nhưng CPU profile phẳng, không hàm nào nổi bật, vì request đang đứng chờ lock.",
    idea: "Xác định request chậm vì chạy hay vì chờ, rồi lấy đúng loại profile trên một replica.",
    tradeoff: "Profiler tốn CPU và cần quyền attach, nên phải giới hạn thời lượng và số replica.",
  },
  diagrams: [
    {
      src: "content/svg/prod-profiling-decision.svg",
      caption: "Điều tra service chậm: chọn on-CPU hay off-CPU theo mức CPU, profile một replica có thời hạn, đọc flame graph, sửa rồi đo lại cùng điều kiện.",
      source: "https://www.brendangregg.com/offcpuanalysis.html",
    },
  ],
  table: {
    head: ["Triệu chứng", "Loại profile", "Công cụ ví dụ"],
    rows: [
      {
        cells: ["CPU cao, latency tăng theo tải", "On-CPU sampling", "Go `cpu`, async-profiler `-e cpu`, `py-spy record`"],
        why: "Profile CPU cho biết chương trình tiêu chu kỳ CPU ở đâu. Endpoint `/debug/pprof/profile` của Go chạy 30 giây nếu không truyền `seconds` (https://pkg.go.dev/net/http/pprof).",
      },
      {
        cells: ["CPU thấp mà request vẫn chậm", "Off-CPU hoặc wall-clock", "async-profiler `-e wall -t`, `py-spy record --idle`"],
        why: "Wall-clock lấy mẫu mọi thread như nhau, bất kể thread đang chạy, ngủ hay bị chặn, và hữu ích nhất ở chế độ theo thread `-t` (https://github.com/async-profiler/async-profiler/blob/master/docs/ProfilingModes.md). py-spy mặc định lọc frame idle; `--idle` giữ lại (https://github.com/benfred/py-spy).",
      },
      {
        cells: ["Nghi tranh lock", "Lock hoặc mutex profile", "Go `mutex`, `block`; async-profiler `lock`"],
        why: "Profile `block` cho biết goroutine chờ ở primitive đồng bộ nào, `mutex` cho biết lock nào bị tranh (https://go.dev/doc/diagnostics).",
      },
      {
        cells: ["Heap tăng, GC chạy dày", "Allocation profile", "Go `heap`, async-profiler `alloc`"],
        why: "async-profiler lấy mẫu cấp phát theo TLAB, không chèn bytecode; `--alloc 500k` lấy trung bình một mẫu mỗi 500 KB (https://github.com/async-profiler/async-profiler/blob/master/docs/ProfilingModes.md).",
      },
      {
        cells: ["Số thread hay goroutine tăng mãi", "Dump stack mọi thread", "Go `goroutine`, `py-spy dump`"],
        why: "Stack của mọi goroutine cho thấy chúng kẹt ở cùng một chỗ nào (https://go.dev/doc/diagnostics). `py-spy dump` in stack hiện tại của từng thread (https://github.com/benfred/py-spy).",
      },
      {
        cells: ["Sự cố Java đã qua, cần dữ liệu lúc đó", "Recording JFR chạy liên tục rồi dump", "`-XX:StartFlightRecording`, `jcmd <pid> JFR.dump`"],
        why: "JDK Flight Recorder (JFR) nằm sẵn trong JVM với overhead rất nhỏ, nên bật thường trực trong production được. Recording liên tục ghi event vào buffer, đầy thì bỏ dữ liệu cũ nhất, và chỉ ghi ra file khi có lệnh dump (https://docs.oracle.com/en/java/javase/25/troubleshoot/diagnostic-tools.html). Chưa bật lúc khởi động thì `jcmd <pid> JFR.start` bật ngay trên process đang chạy. `JFR.dump` nhận `begin=-15m` để chỉ lấy mười lăm phút gần nhất (https://docs.oracle.com/en/java/javase/25/docs/specs/man/jcmd.html). File `.jfr` mở bằng JDK Mission Control (JMC), công cụ phải tải riêng vì không đi kèm bản cài JDK.",
      },
      {
        cells: ["Service Node.js CPU cao hoặc heap tăng", "On-CPU hoặc heap profile của V8", "`node --cpu-prof`, `--heap-prof`; inspector qua `SIGUSR1`"],
        why: "Hai cờ này bật profiler của V8 từ lúc khởi động và chỉ ghi file `.cpuprofile`, `.heapprofile` khi process thoát, nên hợp với lần chạy tái hiện lỗi (https://nodejs.org/api/cli.html). Với process đang chạy, gửi `SIGUSR1` để bật inspector rồi attach Chrome DevTools và lấy profile (https://nodejs.org/en/learn/getting-started/debugging). Inspector cho phép chạy code tuỳ ý, nên chỉ bind `127.0.0.1` và đi qua SSH tunnel, không mở ra IP public.",
      },
    ],
  },
  sections: [
    {
      title: "Điều tra service chậm",
      intro: "Bốn bước, bắt đầu khi trace và USE đã chỉ ra service và route chậm. Profile toàn hệ thống vừa tốn vừa nhiễu.",
      flow: true,
      points: [
        {
          t: "**Phân biệt chạy hay chờ** — CPU gần bão hoà thì on-CPU; CPU thấp mà chậm thì off-CPU.",
          why: "Off-CPU là thời gian thread chờ I/O, lock, timer hoặc paging. Chọn sai loại thì profile không chứa nguyên nhân (https://www.brendangregg.com/offcpuanalysis.html). Cách khoanh service và soi tài nguyên trước đó: xem Troubleshooting sự cố production.",
        },
        {
          t: "**Profile một replica, có thời hạn** — ví dụ `asprof -d 30 -f flamegraph.html <pid>`, mỗi lần một loại profile.",
          why: "Go ghi rõ profile trong production an toàn nhưng tốn, nên định kỳ lấy một replica ngẫu nhiên. Mỗi lần chỉ một profile vì các profile có thể nhiễu nhau (https://go.dev/doc/diagnostics). Lệnh `asprof` mẫu lấy từ https://github.com/async-profiler/async-profiler.",
        },
        {
          t: "**Đọc flame graph theo độ rộng** — frame rộng là xuất hiện trong nhiều mẫu; cạnh trên là hàm đang chạy.",
          why: "Trục dọc là độ sâu stack, đọc từ gốc lên lá. Trong off-CPU flame graph, độ rộng là tổng thời gian bị chặn (https://www.brendangregg.com/flamegraphs.html, https://www.brendangregg.com/offcpuanalysis.html).",
        },
        {
          t: "**Sửa rồi lấy lại cùng loại profile** ở cùng route và cùng tải, kèm p99 trước và sau.",
          why: "Chỉ so được độ rộng frame khi điều kiện giống nhau. p99 từ metric xác nhận bản sửa có tác dụng với người dùng, không chỉ đẹp trên profile.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Trục ngang của flame graph không phải thời gian**; frame được sắp theo alphabet để gộp.",
      why: "Vị trí trái phải không cho biết cái gì chạy trước. Muốn xem theo thời gian thì dùng flame chart, có trục ngang là thời gian (https://www.brendangregg.com/flamegraphs.html).",
    },
    {
      t: "**Off-CPU gồm cả chờ CPU trong run queue**, nên CPU quá tải cũng hiện như đang chờ.",
      why: "Context switch không tự nguyện vì CPU quá tải cho ra stack off-CPU khó hiểu. Trên Linux, lọc theo trạng thái `TASK_UNINTERRUPTIBLE` để chỉ giữ phần bị chặn thật (https://www.brendangregg.com/offcpuanalysis.html).",
    },
    {
      t: "**Trace mọi sự kiện scheduler rất đắt**; tóm tắt trong kernel bằng eBPF và chạy ngắn trước.",
      why: "Context switch có thể lên hàng triệu sự kiện mỗi giây, mỗi sự kiện cộng thêm overhead. Đo ảnh hưởng lên throughput và latency trước khi chạy lâu (https://www.brendangregg.com/offcpuanalysis.html). Xem eBPF cho Observability.",
    },
    {
      t: "**Go `block` và `mutex` profile tắt mặc định**; bật bằng `runtime.SetBlockProfileRate` và `runtime.SetMutexProfileFraction`.",
      why: "Go diagnostics ghi rõ hai profile này không bật mặc định, phải gọi hai hàm trên để bật (https://go.dev/doc/diagnostics).",
    },
    {
      t: "**Đặt `net/http/pprof` trên mux riêng ở port nội bộ**, không chung với API public.",
      why: "Import gói này đăng ký handler `/debug/pprof/` vào `DefaultServeMux`. Go diagnostics minh hoạ đăng ký handler trên mux và port riêng (https://pkg.go.dev/net/http/pprof, https://go.dev/doc/diagnostics).",
    },
    {
      t: "**Container cần quyền `SYS_PTRACE`** để py-spy attach vào process đang chạy.",
      why: "Kubernetes bỏ capability này mặc định: thêm vào `securityContext` hoặc dùng ephemeral debug container có quyền đó. py-spy chạy ngoài process, không cần sửa code hay restart (https://github.com/benfred/py-spy).",
    },
    {
      t: "**Safepoint bias**: profiler chỉ lấy mẫu khi thread Java dừng ở safepoint sẽ gán thời gian CPU cho sai frame.",
      why: "Safepoint là điểm JVM đọc được stack của thread một cách an toàn, nhưng đoạn code chạy nhiều có thể nằm xa mọi safepoint nên ít khi hiện trong mẫu. Vì vậy JFR lấy mẫu bất đồng bộ; từ JDK 25 nó ghi program counter ngay lúc dừng thread, rồi dựng stack ở safepoint kế tiếp và hiệu chỉnh phần lớn bias (https://openjdk.org/jeps/518). async-profiler ghi rõ không mắc lỗi này (https://github.com/async-profiler/async-profiler). Safepoint hoạt động thế nào: xem Bên trong JVM.",
    },
  ],
  tips: [
    "Hỏi \"service chậm, profile thế nào?\" thì nói thứ tự: chạy hay chờ, loại profile, một replica có thời hạn, flame graph.",
    "Nhắc off-CPU khi CPU thấp mà latency cao: đây là chỗ CPU profiler im lặng.",
  ],
  cards: [
    ["CPU 20% nhưng p99 cao gấp đôi, CPU profile không có gì lạ. Lấy profile gì?", "Off-CPU hoặc wall-clock: request đang chờ lock, I/O hay pool, phần mà CPU profiler không ghi."],
    ["Frame rộng nhất ở bên trái flame graph có nghĩa là nó chạy đầu tiên?", "Không. Trục ngang sắp theo alphabet; độ rộng mới là số mẫu."],
    ["Vì sao chỉ profile một replica mỗi lần?", "Profile tốn thêm CPU; lấy một replica ngẫu nhiên giới hạn ảnh hưởng vào một phần nhỏ traffic."],
  ],
});
