BK.topic({
  id: "ebpf-observability",
  track: "sd",
  section: "sd-core",
  title: "eBPF cho Observability",
  goal: "Quan sát kernel và service đang chạy bằng eBPF mà không sửa code hay restart",
  needs: ["prod-profiling", "observability"],
  tldr: {
    t: "**eBPF** chạy chương trình nhỏ trong kernel khi một **hook** như syscall hay gói mạng xảy ra. **Verifier** kiểm an toàn trước khi nạp, nên quan sát được service đang chạy, không sửa code.",
    why: "eBPF chạy chương trình sandbox trong ngữ cảnh đặc quyền như kernel, theo sự kiện tại các hook có sẵn hoặc kprobe, uprobe tự gắn (https://ebpf.io/what-is-ebpf/). Chương trình chỉ gọi được helper ổn định của kernel, không gọi hàm kernel tuỳ ý. Kernel module thì không có ranh giới bảo mật nên có thể làm hỏng kernel, và mỗi bản kernel mới có thể làm vỡ nó (https://ebpf.io/what-is-ebpf/).",
  },
  story: {
    problem: "Service cũ chậm bất thường, không có metric hay trace, và không ai dám build lại để thêm log.",
    idea: "Gắn chương trình eBPF vào syscall và hàm của process đang chạy, gom số liệu ngay trong kernel.",
    tradeoff: "Cần kernel đủ mới và quyền cao, và chỉ thấy cái kernel thấy chứ không thấy ý nghĩa nghiệp vụ.",
  },
  diagrams: [
    {
      src: "content/svg/ebpf-observability-pipeline.svg",
      caption: "Chương trình eBPF đi qua verifier và JIT, gắn vào hook trong kernel, gom số liệu vào map để tool ở user space đọc.",
      source: "https://ebpf.io/what-is-ebpf/",
    },
  ],
  sections: [
    {
      title: "Từ chương trình tới số liệu",
      flow: true,
      points: [
        {
          t: "**Viết chương trình** bằng bpftrace, BCC hoặc libbpf, biên dịch ra bytecode eBPF.",
          why: "bpftrace là ngôn ngữ tracing cấp cao cho câu hỏi ad hoc (https://github.com/bpftrace/bpftrace). libbpf cùng BTF cho phép CO-RE: một binary chạy được trên nhiều phiên bản kernel vì libbpf tự chỉnh offset field theo BTF của kernel đang chạy (https://docs.kernel.org/bpf/libbpf/libbpf_overview.html).",
        },
        {
          t: "**Verifier kiểm** chương trình trước khi nạp: phải chạy xong, không đọc ngoài vùng nhớ.",
          why: "Verifier kiểm process nạp có đủ quyền, chương trình luôn kết thúc, không dùng biến chưa khởi tạo và chỉ có vòng lặp có giới hạn (https://ebpf.io/what-is-ebpf/). Nó mô phỏng từng lệnh trên các nhánh để theo dõi trạng thái thanh ghi và stack (https://docs.kernel.org/bpf/verifier.html).",
        },
        {
          t: "**JIT dịch** bytecode sang mã máy của CPU để chạy nhanh như code kernel biên dịch sẵn.",
          why: "Bước JIT đổi bytecode chung thành tập lệnh riêng của máy để tăng tốc. Nhờ vậy chương trình eBPF chạy hiệu quả như code kernel biên dịch sẵn hay kernel module (https://ebpf.io/what-is-ebpf/).",
        },
        {
          t: "**Gắn vào hook** — tracepoint, kprobe, uprobe, USDT hay điểm mạng; chương trình chạy mỗi lần hook kích hoạt.",
          why: "Tracepoint tắt chỉ tốn một lần kiểm điều kiện rẽ nhánh; khi gắn probe thì hàm được gọi mỗi lần tracepoint chạy (https://docs.kernel.org/trace/tracepoints.html). Chi phí vì vậy tỉ lệ với tần suất sự kiện.",
        },
        {
          t: "**Gom vào map** trong kernel; tool ở user space đọc map để in histogram, đếm hay xuất metric.",
          why: "Map là hash, array, LRU, ring buffer, stack trace mà cả chương trình eBPF và user space qua syscall đều truy cập được (https://ebpf.io/what-is-ebpf/). Tóm tắt trong kernel rồi mới đọc ra giữ overhead thấp. Xem Production Profiling.",
        },
      ],
    },
    {
      title: "Chọn hook",
      table: {
        head: ["Hook", "Gắn vào", "Độ ổn định"],
        rows: [
          {
            cells: ["Tracepoint", "Điểm tĩnh có sẵn trong kernel, như `syscalls:sys_enter_openat`", "Cố định, có thể là API ổn định và có tài liệu."],
            why: "bpftrace phân biệt static tracing (tracepoint, USDT) với dynamic tracing (kprobe, uprobe); điểm tĩnh cố định nên có thể thành API ổn định (https://github.com/bpftrace/bpftrace/blob/master/man/adoc/bpftrace.adoc).",
          },
          {
            cells: ["kprobe", "Hàm kernel, gắn động lúc chạy", "Không phải API ổn định; hàm có thể chỉ có tài liệu trong source."],
            why: "Dùng kprobe khi không có tracepoint cho chỗ cần đo. Script dựa trên tên hàm kernel có thể phải sửa khi đổi kernel (https://github.com/bpftrace/bpftrace/blob/master/man/adoc/bpftrace.adoc).",
          },
          {
            cells: ["uprobe", "Hàm trong binary hay thư viện ở user space", "Không ổn định; phụ thuộc symbol của bản build."],
            why: "uprobe cho thấy lúc hàm của app hay thư viện được gọi mà không sửa code. Binary build lại đổi symbol thì phải gắn lại (https://github.com/bpftrace/bpftrace/blob/master/man/adoc/bpftrace.adoc).",
          },
          {
            cells: ["USDT", "Điểm tĩnh mà phần mềm user space tự khai báo", "Ổn định nếu app giữ điểm đó qua các bản."],
            why: "Chỉ một số ứng dụng có sẵn USDT (https://github.com/bpftrace/bpftrace/blob/master/man/adoc/bpftrace.adoc). Khác uprobe, điểm USDT do chính tác giả phần mềm đặt nên không phụ thuộc tên hàm nội bộ.",
          },
        ],
      },
    },
    {
      title: "Công cụ theo câu hỏi",
      table: {
        head: ["Câu hỏi", "Công cụ", "Cho ra gì"],
        rows: [
          {
            cells: ["Ai đang mở file, gọi syscall gì?", "bpftrace: script một dòng chạy ngay", "Đếm, in hay histogram ngay trên terminal."],
            why: "bpftrace hỗ trợ kprobe, uprobe, USDT, tracepoint và perf event; hợp cho câu hỏi một lần lúc điều tra (https://github.com/bpftrace/bpftrace).",
          },
          {
            cells: ["Disk, run queue hay TCP có chậm không?", "BCC tools", "Tool viết sẵn: `biolatency`, `runqlat`, `tcpretrans`, `offcputime`."],
            why: "`biolatency` tóm tắt latency block I/O thành histogram, `runqlat` đo thời gian chờ scheduler, `tcpretrans` theo dõi retransmit TCP (https://github.com/iovisor/bcc). Xem Chẩn đoán một host Linux.",
          },
          {
            cells: ["Service không có instrumentation trả RED metric thế nào?", "OpenTelemetry eBPF Instrumentation (OBI)", "Span và RED metric cho HTTP, gRPC, SQL, Kafka, Redis."],
            why: "OBI dùng eBPF đọc executable và tầng mạng của workload Linux, không sửa code, không restart. Nó hỗ trợ Java, .NET, Go, Python, Ruby, Node.js, C, C++, Rust (https://opentelemetry.io/docs/zero-code/obi/).",
          },
          {
            cells: ["Pod nào gọi pod nào, bị drop ở đâu?", "Cilium Hubble", "Service map và flow L3, L4, L7 của cluster."],
            why: "Hubble tự dựng đồ thị phụ thuộc giữa các service ở L3/L4 và cả L7, một cách trong suốt với app; Hubble Relay mở rộng ra cả cluster (https://docs.cilium.io/en/stable/observability/hubble/). `hubble observe --verdict DROPPED` lọc flow bị drop, kèm lý do như `Policy denied` (https://docs.cilium.io/en/stable/observability/hubble/hubble-cli/).",
          },
        ],
      },
    },
    {
      title: "Giới hạn cần biết",
      points: [
        {
          t: "**Cần quyền cao**: `CAP_BPF`, `CAP_PERFMON` hoặc root, nên agent eBPF là thành phần nhạy cảm.",
          why: "`CAP_BPF` và `CAP_PERFMON` tách khỏi `CAP_SYS_ADMIN` từ Linux 5.8 (https://man7.org/linux/man-pages/man7/capabilities.7.html). OBI vẫn cần `CAP_SYS_ADMIN` cho tính năng ghi vào bộ nhớ process như truyền context ở mức thư viện Go (https://opentelemetry.io/docs/zero-code/obi/security/).",
        },
        {
          t: "**Phụ thuộc kernel**: tool hiện đại cần kernel đủ mới và có BTF.",
          why: "OBI cần Linux 5.8 trở lên, hoặc họ RHEL 4.18 có backport eBPF, cùng BTF; môi trường không có BTF không được hỗ trợ (https://opentelemetry.io/docs/zero-code/obi/). Kiểm kernel của node image trước khi chọn tool.",
        },
        {
          t: "**Không thay instrumentation nghiệp vụ**: eBPF không biết đơn hàng hay user id nằm ở đâu.",
          why: "Tài liệu OBI khuyên dùng language agent hoặc instrumentation thủ công khi cần span tuỳ biến hay telemetry nghiệp vụ (https://opentelemetry.io/docs/zero-code/obi/). eBPF hợp làm lớp nền cho service chưa được instrument.",
        },
        {
          t: "**Trace qua HTTPS đứt ở proxy**: không chèn header vào traffic đã mã hoá được.",
          why: "Với HTTPS, OBI chèn context ở mức gói tin; cách này chỉ tới được service cũng có OBI, và proxy hay load balancer L7 làm đứt chuỗi (https://opentelemetry.io/docs/zero-code/obi/distributed-traces/). Xem Observability: log, metric, trace.",
        },
      ],
    },
    {
      title: "Ba one-liner bpftrace",
      intro: "Lấy từ tutorial bpftrace (https://bpftrace.org/tutorial-one-liners); chạy bằng root trên host, Ctrl-C để in map. Thay `18644` bằng PID cần đo.",
      code: {
        lang: "bash",
        lines: [
          ["bpftrace -e 'tracepoint:syscalls:sys_enter_openat { printf(\"%s %s\\n\", comm, str(args.filename)); }'", "process nào mở file nào"],
          ["bpftrace -e 'tracepoint:raw_syscalls:sys_enter { @[comm] = count(); }'", "đếm syscall theo process"],
          ["bpftrace -e 'tracepoint:syscalls:sys_exit_read /pid == 18644/ { @bytes = hist(args.ret); }'", "histogram cỡ read() của một PID"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Nói eBPF thì nêu ba ý: hook, verifier, map gom trong kernel; rồi nói giới hạn quyền và kernel.",
      why: "Người phỏng vấn muốn biết vì sao chạy code trong kernel mà vẫn an toàn và vì sao overhead thấp; ba ý đó trả lời đúng hai câu này.",
    },
  ],
  cards: [
    [
      "Verifier chặn gì trước khi nạp chương trình eBPF?",
      "Process nạp thiếu quyền, chương trình không chắc kết thúc, dùng biến chưa khởi tạo hoặc đọc ngoài vùng nhớ.",
    ],
    [
      "Nên gắn vào tracepoint hay kprobe?",
      "Tracepoint nếu có, vì là điểm tĩnh ổn định. kprobe gắn động vào hàm kernel nhưng không phải API ổn định, có thể vỡ khi đổi kernel.",
    ],
    [
      "eBPF auto-instrumentation có thay được OpenTelemetry SDK không?",
      "Không hoàn toàn. Nó cho RED metric và span cơ bản không cần sửa code, nhưng span nghiệp vụ vẫn cần SDK.",
    ],
  ],
});
