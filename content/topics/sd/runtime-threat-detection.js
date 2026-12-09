BK.topic({
  id: "runtime-threat-detection",
  track: "sd",
  section: "sd-core",
  title: "Runtime Security & Threat Detection",
  goal: "Phát hiện xâm nhập trên host và container đang chạy bằng rule trên syscall và audit log",
  needs: ["ebpf-observability", "k8s-security"],
  tldr: {
    t: "Hardening giảm chỗ bị tấn công nhưng không báo khi đã bị vào. **Runtime detection** theo dõi syscall, process, file, mạng của workload đang chạy và báo khi hành vi khớp **rule**.",
    why: "Falco đọc syscall từ kernel lúc chạy, so với rule YAML và gửi alert ra stdout, file, syslog hay HTTP (https://falco.org/docs/). Falco chỉ phát hiện và báo; chặn hay giết process là việc của hệ nhận alert hoặc công cụ enforcement như Tetragon. Hardening như seccomp, non-root nằm ở Kubernetes Security.",
  },
  story: {
    problem: "Kẻ tấn công khai thác lỗ RCE, mở shell trong pod và đọc token service account; không log ứng dụng nào ghi lại.",
    idea: "Agent trên mỗi node bắt syscall, gắn tên container và báo ngay khi có shell hay đọc file nhạy cảm.",
    tradeoff: "Agent cần quyền kernel cao, tốn CPU theo lượng syscall, và rule thô sinh nhiều alert giả cần tinh chỉnh.",
  },
  diagrams: [
    {
      src: "content/svg/runtime-threat-detection-falco.svg",
      caption: "Falco từ syscall tới alert: driver trong kernel bắt sự kiện, gắn ngữ cảnh container, so rule, phát alert rồi phản ứng.",
      source: "https://falco.org/docs/concepts/event-sources/kernel/",
    },
  ],
  sections: [
    {
      title: "Từ syscall tới alert",
      flow: true,
      points: [
        {
          t: "**Driver bắt syscall** trong kernel: modern eBPF probe hoặc kernel module.",
          why: "Modern eBPF probe là mặc định, đóng gói sẵn trong binary nhờ CO-RE; thường cần kernel từ 5.8. Kernel module cần kernel từ 3.10 trên x86_64 và aarch64 (https://falco.org/docs/concepts/event-sources/kernel/). Kernel cũ hơn có thể đã backport tính năng cần cho eBPF.",
        },
        {
          t: "**Gắn ngữ cảnh** container và process cha vào từng sự kiện.",
          why: "Rule và output dùng được trường như `container.id`, `container.name`, `proc.pname`, `proc.cmdline` (https://falco.org/docs/concepts/rules/basic-elements/). Thiếu ngữ cảnh thì alert chỉ có PID trên node, không biết workload nào bị tấn công.",
        },
        {
          t: "**So với rule**: mỗi sự kiện chạy qua `condition` của các rule đã nạp.",
          why: "Rule có `rule`, `desc`, `condition`, `output`, `priority`; macro và list gom điều kiện dùng lại. Mặc định Falco chỉ nạp rule mức `stable`; rule `incubating` và `sandbox` phải bật thêm (https://falco.org/docs/reference/rules/default-rules/).",
        },
        {
          t: "**Phát alert** kèm ngữ cảnh ra stdout, file, syslog, program hoặc HTTP.",
          why: "Falcosidekick là proxy nhận HTTP output của nhiều Falco và đẩy tiếp sang SIEM, chat hay response engine (https://falco.org/docs/concepts/outputs/forwarding/). Priority theo kiểu syslog, từ `EMERGENCY` tới `DEBUG`, dùng để định tuyến alert.",
        },
        {
          t: "**Phản ứng**: người trực hoặc tự động cô lập pod, rồi chạy quy trình sự cố bảo mật.",
          why: "Tự động giết pod mất luôn bằng chứng trong memory, nên thường chỉ tự động với rule ít báo giả. Xem Security Incident Response.",
        },
      ],
    },
    {
      title: "Nguồn tín hiệu",
      table: {
        head: ["Nguồn", "Thấy gì", "Lấy bằng"],
        rows: [
          {
            cells: ["Syscall trên node", "Process chạy, file mở, kết nối mạng trong mọi container", "Falco driver, Tetragon, auditd"],
            why: "Syscall là cửa duy nhất để process nhờ kernel làm việc, nên không cần sửa ứng dụng. Đổi lại lượng sự kiện rất lớn. Xem eBPF cho Observability.",
          },
          {
            cells: ["Kubernetes audit log", "Ai gọi API server làm gì: tạo pod, đọc secret, `exec` vào pod", "`--audit-policy-file` trên API server"],
            why: "Level `Metadata` ghi user, thời điểm, resource, verb; `Request` ghi thêm request body, `RequestResponse` ghi cả response body. Không truyền `--audit-policy-file` thì không ghi sự kiện nào (https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/).",
          },
          {
            cells: ["Audit log của cloud", "Lời gọi API cloud: tạo key, đổi IAM, mở security group", "CloudTrail, qua plugin Falco hoặc SIEM"],
            why: "Falco mở rộng sang nguồn ngoài syscall bằng plugin, trong đó có CloudTrail và Kubernetes Audit (https://falco.org/docs/). Credential bị lộ thường chỉ lộ ra ở tầng này, không ở node.",
          },
        ],
      },
    },
    {
      title: "Chọn công cụ",
      table: {
        head: ["Công cụ", "Làm được", "Không làm"],
        rows: [
          {
            cells: ["Falco", "Phát hiện theo rule YAML, có bộ rule mặc định", "Không tự chặn syscall"],
            why: "Falco là project graduated của CNCF, ban đầu do Sysdig tạo (https://falco.org/docs/). Muốn phản ứng thì nối output sang response engine qua Falcosidekick.",
          },
          {
            cells: ["Tetragon", "Quan sát và **chặn ngay trong kernel**, kể cả giết process", "Policy chặn sai thì giết luôn workload hợp lệ"],
            why: "Tetragon lọc, chặn và phản ứng với sự kiện ngay trong kernel; policy có thể giết process trước khi syscall hoàn tất (https://tetragon.io/docs/overview/).",
          },
          {
            cells: ["Linux audit (auditd)", "Ghi log syscall theo rule, gắn key để tra bằng `ausearch`", "Nhiều rule syscall làm chậm cả máy"],
            why: "Rule syscall được kiểm ở mọi syscall của mọi chương trình, nên nhiều rule làm chậm máy; dạng watch `-w` đã deprecated vì hiệu năng kém (https://man7.org/linux/man-pages/man8/auditctl.8.html).",
          },
        ],
      },
    },
    {
      title: "Rule mặc định nên biết",
      intro: "Vài rule trong bộ `stable` của Falco, mô tả theo tài liệu rule mặc định.",
      table: {
        head: ["Rule", "Bắt hành vi"],
        rows: [
          ["Terminal shell in container", "Shell có terminal được dùng làm entrypoint hoặc exec vào container"],
          ["Read sensitive file untrusted", "Đọc file nhạy cảm chứa thông tin user, mật khẩu, xác thực"],
          ["Contact K8S API Server From Container", "Container gọi API server bởi user chưa được khai báo"],
          ["Drop and execute new binary in container", "Chạy file thực thi không thuộc image gốc của container"],
          {
            cells: ["Find AWS Credentials", "Dùng `grep` hoặc `find` tìm file credential AWS"],
            why: "Mô tả và trạng thái bật của từng rule ở https://falco.org/docs/reference/rules/default-rules/. Theo suy luận: container immutable hiếm khi cần shell hay binary mới, nên hai rule đó ít báo giả nhất.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Alert giả quá nhiều** làm người trực bỏ qua cả alert thật.",
          why: "Rule có khoá `exceptions` để liệt kê trường hợp không báo, như job debug hay image được phép có shell (https://falco.org/docs/concepts/rules/basic-elements/). Tinh chỉnh bằng exceptions thay vì tắt cả rule.",
        },
        {
          t: "**Agent là thành phần quyền cao**: bị chiếm thì kẻ tấn công nắm kernel của node.",
          why: "Nạp chương trình eBPF cần `CAP_BPF` và `CAP_PERFMON` (từ kernel 5.8) hoặc `CAP_SYS_ADMIN` (https://man7.org/linux/man-pages/man7/capabilities.7.html). Giữ agent cập nhật và hạn chế ai sửa được rule. Xem eBPF cho Observability.",
        },
        {
          t: "**Alert không ai nhận** thì phát hiện vô nghĩa: phải định tuyến theo priority và có runbook.",
          why: "Alert `WARNING` đổ vào file log không ai đọc thì kẻ tấn công vẫn có nhiều ngày. Đẩy qua Falcosidekick tới SIEM và kênh trực, gắn runbook cho từng rule quan trọng.",
        },
      ],
    },
    {
      title: "Rule Falco bắt shell trong container",
      intro: "Ví dụ trong tài liệu Falco; ghi rule vào file rule tuỳ chỉnh mà Falco nạp.",
      code: {
        lang: "yaml",
        lines: [
          "- rule: shell_in_container",
          "  desc: notice shell activity within a container",
          "  condition: >",
          ["    (evt.type in (execve, execveat)) and", "process mới được chạy"],
          ["    container.id != host and", "chỉ trong container, bỏ host"],
          "    (proc.name = bash or",
          "     proc.name = ksh)",
          "  output: >",
          "    shell in a container |",
          "    user=%user.name container_id=%container.id container_name=%container.name",
          "    shell=%proc.name parent=%proc.pname cmdline=%proc.cmdline",
          ["  priority: WARNING", "dùng để định tuyến alert"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Nói runtime security thì tách ba lớp: hardening chặn trước, detection báo khi bị vào, response cô lập và điều tra.",
      why: "Người phỏng vấn hay hỏi \"seccomp rồi thì cần Falco làm gì\": seccomp chỉ chặn syscall đã liệt kê, còn kẻ tấn công dùng syscall hợp lệ như `execve` một shell vẫn qua được.",
    },
  ],
  cards: [
    [
      "Falco khác Tetragon ở điểm chính nào?",
      "Falco phát hiện và gửi alert theo rule, không chặn. Tetragon chặn được ngay trong kernel, kể cả giết process trước khi syscall xong.",
    ],
    [
      "Vì sao alert runtime cần tên container và process cha?",
      "Syscall chỉ có PID trên node. Không có ngữ cảnh container thì không biết workload nào bị chiếm để cô lập.",
    ],
    [
      "Kubernetes audit log bắt được gì mà syscall trên node không thấy?",
      "Lời gọi API server như đọc secret, tạo pod, `exec` vào pod: ai gọi, lúc nào, trên resource nào.",
    ],
  ],
});
