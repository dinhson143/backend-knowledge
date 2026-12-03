BK.topic({
  id: "prod-profiling",
  track: "sd",
  section: "sd-core",
  title: "Production Profiling",
  goal: "Chọn on-CPU, off-CPU hay wall-clock profile và đọc flame graph trên service đang chạy",
  needs: ["observability", "code-complexity-perf"],
  tldr: {
    t: "CPU profile chỉ thấy thread đang chạy. Request chậm vì chờ lock, I/O hay pool cần **off-CPU** hoặc **wall-clock** profile. Lấy mẫu ngắn trên một replica, đọc **flame graph** theo độ rộng.",
    why: "Sampling CPU chỉ ghi stack của thread đang chạy trên CPU, nên thời gian bị chặn không xuất hiện. On-CPU và off-CPU cộng lại mới phủ hết thời gian của thread (https://www.brendangregg.com/offcpuanalysis.html).",
  },
  story: {
    problem: "p99 tăng gấp đôi nhưng CPU profile phẳng, không hàm nào nổi bật, vì request đang đứng chờ lock.",
    idea: "Xác định request chậm vì chạy hay vì chờ, rồi lấy đúng loại profile trên một replica.",
    tradeoff: "Profiler tốn CPU và cần quyền attach, nên phải giới hạn thời lượng và số replica.",
  },
  table: {
    head: ["Triệu chứng", "Loại profile", "Công cụ ví dụ"],
    rows: [
      {
        cells: ["CPU cao, latency tăng theo tải", "On-CPU sampling", "Go `cpu`, async-profiler mặc định, `py-spy record`"],
        why: "Profile CPU cho biết chương trình tiêu chu kỳ CPU ở đâu. Endpoint `/debug/pprof/profile` của Go chạy 30 giây nếu không truyền `seconds` (https://pkg.go.dev/net/http/pprof).",
      },
      {
        cells: ["CPU thấp mà request vẫn chậm", "Off-CPU hoặc wall-clock", "async-profiler `-e wall -t`, `py-spy record --idle`"],
        why: "Wall-clock lấy mẫu mọi thread dù đang chạy, ngủ hay bị chặn, nên hợp để tìm latency (https://github.com/async-profiler/async-profiler/blob/master/docs/ProfilingModes.md). py-spy mặc định lọc frame idle; `--idle` giữ lại (https://github.com/benfred/py-spy).",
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
    ],
  },
  sections: [
    {
      title: "Điều tra service chậm",
      intro: "Sáu bước từ alert tới bản sửa. Khoanh vùng trước, profile sau, vì profile toàn hệ thống vừa tốn vừa nhiễu.",
      flow: true,
      points: [
        {
          t: "**Khoanh route và service** — dùng metric RED và trace để biết route nào, service nào, từ lúc nào chậm.",
          why: "Trace chỉ ra span chiếm thời gian; profile chỉ có nghĩa khi đã biết process nào cần nhìn. Chậm sau một lần deploy thì so với version trước.",
        },
        {
          t: "**Quét tài nguyên bằng USE** — mỗi tài nguyên xem utilization, saturation và errors.",
          why: "Utilization là thời gian tài nguyên bận, saturation là việc đang chờ (thường là độ dài queue). Errors nhanh xem nhất nên xem trước. Áp được cho pool, lock, giới hạn fd (https://www.brendangregg.com/usemethod.html).",
        },
        {
          t: "**Phân biệt chạy hay chờ** — CPU gần bão hoà thì on-CPU; CPU thấp mà chậm thì off-CPU.",
          why: "Off-CPU là thời gian thread chờ I/O, lock, timer hoặc paging. Chọn sai loại thì profile không chứa nguyên nhân (https://www.brendangregg.com/offcpuanalysis.html).",
        },
        {
          t: "**Profile một replica, có thời hạn** — ví dụ `asprof -d 30 -f flame.html <pid>`, mỗi lần một loại profile.",
          why: "Go ghi rõ profile trong production an toàn nhưng tốn, nên lấy một replica ngẫu nhiên và chỉ một profile mỗi lần vì công cụ chẩn đoán có thể nhiễu nhau (https://go.dev/doc/diagnostics, https://github.com/async-profiler/async-profiler).",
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
      why: "Thread bị preempt khi hết time slice cho ra stack off-CPU khó hiểu. Lọc theo trạng thái sleep để tách phần chờ thật (https://www.brendangregg.com/offcpuanalysis.html).",
    },
    {
      t: "**Trace mọi sự kiện scheduler rất đắt**; tóm tắt trong kernel bằng eBPF và chạy ngắn trước.",
      why: "Context switch có thể lên hàng triệu sự kiện mỗi giây, mỗi sự kiện cộng thêm overhead. Đo ảnh hưởng lên throughput và latency trước khi chạy lâu (https://www.brendangregg.com/offcpuanalysis.html).",
    },
    {
      t: "**Go `block` và `mutex` profile tắt mặc định**; bật bằng `runtime.SetBlockProfileRate` và `runtime.SetMutexProfileFraction`.",
      why: "Hai profile này không bật sẵn như `cpu` hay `heap`; gọi hai hàm trên lúc khởi động để chọn tỉ lệ lấy mẫu (https://go.dev/doc/diagnostics).",
    },
    {
      t: "**Đặt `net/http/pprof` trên mux riêng ở port nội bộ**, không chung với API public.",
      why: "Import gói này đăng ký handler `/debug/pprof/` vào `DefaultServeMux`. Go diagnostics minh hoạ đăng ký handler trên mux và port riêng (https://pkg.go.dev/net/http/pprof, https://go.dev/doc/diagnostics).",
    },
    {
      t: "**Container cần quyền `SYS_PTRACE`** để py-spy attach vào process đang chạy.",
      why: "Kubernetes bỏ capability này mặc định: thêm vào `securityContext` hoặc dùng ephemeral debug container có quyền đó. py-spy chạy ngoài process, không cần sửa code hay restart (https://github.com/benfred/py-spy).",
    },
  ],
  tips: [
    "Hỏi \"API chậm, làm gì?\" thì nói thứ tự: trace khoanh service, USE, chạy hay chờ, rồi mới profile đúng loại.",
    "Nhắc off-CPU khi CPU thấp mà latency cao: đây là chỗ CPU profiler im lặng.",
  ],
  cards: [
    ["CPU 20% nhưng p99 cao gấp đôi, CPU profile không có gì lạ. Lấy profile gì?", "Off-CPU hoặc wall-clock: request đang chờ lock, I/O hay pool, phần mà CPU profiler không ghi."],
    ["Frame rộng nhất ở bên trái flame graph có nghĩa là nó chạy đầu tiên?", "Không. Trục ngang sắp theo alphabet; độ rộng mới là số mẫu."],
    ["Vì sao chỉ profile một replica mỗi lần?", "Profiler tốn CPU và nhiễu số đo; một replica đủ đại diện và giới hạn ảnh hưởng tới người dùng."],
  ],
});
