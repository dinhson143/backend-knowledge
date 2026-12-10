BK.topic({
  id: "k8s-rightsizing",
  track: "cloud",
  section: "cloud-k8s",
  title: "Rightsizing Pod trên Kubernetes",
  goal: "Đặt requests, limits từ số đo thật, đọc CPU throttling và OOMKilled, dùng VPA",
  needs: ["k8s-operations"],
  tldr: {
    t: "**Rightsizing** là đặt `requests` và `limits` theo số đo thật, không đoán. CPU vượt limit thì bị **throttle**, memory vượt limit thì bị **OOMKilled**; hai lỗi cần hai metric khác nhau.",
    why: "Request quá cao làm node trống mà scheduler vẫn báo hết chỗ; quá thấp làm pod bị evict hoặc OOM kill trước. CPU là tài nguyên nén được nên chỉ chậm đi; memory không nén được nên process bị giết (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/).",
  },
  story: {
    problem: "Dashboard báo CPU trung bình 30% limit, nhưng p99 latency tăng gấp ba mỗi khi có burst.",
    idea: "Đo throttling theo chu kỳ quota, đặt request theo usage thật, memory limit theo đỉnh cộng headroom.",
    tradeoff: "Số đo đúng cần một chu kỳ tải đầy đủ và phải đo lại sau mỗi thay đổi lớn của code.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-rightsizing-cfs-throttling.svg",
      caption: "Limit 1 CPU với bốn thread bận: quota 100 ms cạn sau 25 ms và container chờ 75 ms, dù CPU trung bình ba chu kỳ chỉ 40% limit.",
      source: "https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/",
    },
  ],
  sections: [
    {
      title: "Vòng rightsizing theo dữ liệu",
      intro: "Năm bước, lặp lại sau mỗi release lớn. Bỏ bước đo thì mọi con số sau chỉ là đoán.",
      flow: true,
      points: [
        {
          t: "**Đo một chu kỳ tải đủ** — lấy CPU usage, memory working set, throttling và OOM theo từng container, gồm cả giờ cao điểm.",
          why: "cAdvisor xuất `container_cpu_usage_seconds_total`, `container_memory_working_set_bytes`, `container_cpu_cfs_throttled_periods_total`, `container_oom_events_total` (https://github.com/google/cadvisor/blob/master/docs/storage/prometheus.md). Chỉ đo ngày thường thì thiếu đỉnh cuối tuần, cuối tháng hay batch đêm.",
        },
        {
          t: "**CPU request theo usage thường gặp** — request là trọng số chia CPU khi tranh chấp và là mẫu số của HPA.",
          why: "Khi nhiều container cùng muốn CPU, container có request lớn hơn được nhiều thời gian CPU hơn (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). HPA tính utilization theo request, nên request phóng đại làm HPA scale muộn hơn.",
        },
        {
          t: "**Memory limit theo đỉnh cộng headroom** — memory request đặt sát limit cho service quan trọng.",
          why: "Khi node thiếu memory, kubelet evict trước pod có usage vượt request (https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/). Request sát limit giữ pod khỏi nhóm bị evict trước và làm scheduler xếp đúng chỗ.",
        },
        {
          t: "**Chỉnh runtime theo limit** — heap JVM, `GOMEMLIMIT`, số thread phải khớp với limit của container.",
          why: "Runtime không biết limit thì cấp phát theo RAM hoặc số core của node, rồi bị OOM kill hay throttle.",
        },
        {
          t: "**Kiểm lại sau thay đổi** — so throttling, OOM, p99 latency trước và sau, rồi mới hạ tiếp.",
          why: "Hạ request từng bước và nhìn p99 cùng lúc vì throttling ít khi hiện trên CPU trung bình. Có VPA ở chế độ `Off` thì dùng gợi ý của nó làm điểm khởi đầu, không làm đáp án.",
        },
      ],
    },
    {
      title: "CPU và memory vượt ngưỡng khác nhau",
      table: {
        head: ["Tiêu chí", "CPU", "Memory"],
        rows: [
          {
            cells: ["Vượt limit thì", "Bị throttle tới chu kỳ quota sau.", "Có thể bị kernel OOM kill."],
            why: "Container runtime không giết container vì dùng nhiều CPU; memory limit được áp phản ứng, chỉ kill khi kernel thấy memory pressure (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/).",
          },
          {
            cells: ["Request dùng để", "Xếp lịch và chia trọng số CPU.", "Xếp lịch, xếp hạng evict, tính `oom_score_adj`."],
          },
          {
            cells: ["Metric cần xem", "Tỉ lệ chu kỳ bị throttle.", "Working set và số OOM event."],
          },
          {
            cells: ["Triệu chứng", "Latency tăng, CPU trung bình vẫn thấp.", "Restart, `OOMKilled`, exit code 137."],
          },
        ],
      },
    },
    {
      title: "CPU throttling của CFS quota",
      points: [
        {
          t: "**CPU limit là quota**: `cpu.max` cho dùng tối đa `$MAX` micro giây trong mỗi `$PERIOD`, mặc định 100 ms.",
          why: "Mặc định của `cpu.max` là `max 100000`: không giới hạn, chu kỳ 100 ms (https://docs.kernel.org/admin-guide/cgroup-v2.html); cgroup nói chung ở bài Container là gì?. Dùng hết quota trước khi chu kỳ kết thúc thì kernel bắt cgroup chờ sang chu kỳ sau mới chạy tiếp; đó là throttling (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). Limit `500m` tương ứng 50 ms CPU trong mỗi 100 ms, tính gộp mọi thread.",
        },
        {
          t: "**Nhiều thread dễ bị throttle**: dù CPU trung bình thấp, các thread đốt hết quota ở đầu chu kỳ rồi cùng chờ.",
          why: "Ví dụ: limit 1 CPU với 4 thread bận có thể hết 100 ms quota sau khoảng 25 ms, rồi đứng yên 75 ms. Metric trung bình theo phút vẫn thấp, còn request đúng lúc đó chịu thêm độ trễ.",
        },
        {
          t: "**Đo throttling bằng tỉ lệ**: số chu kỳ bị throttle chia tổng số chu kỳ, không nhìn CPU usage trung bình.",
          why: "cgroup v2 ghi `nr_periods`, `nr_throttled`, `throttled_usec` trong `cpu.stat` (https://docs.kernel.org/admin-guide/cgroup-v2.html); cAdvisor xuất chúng thành `container_cpu_cfs_periods_total` và `container_cpu_cfs_throttled_periods_total`. Tài liệu chính thức không cho ngưỡng chung; đặt ngưỡng theo SLO latency của service. Xem Monitoring hạ tầng Kubernetes.",
        },
        {
          t: "**Số thread runtime theo CPU limit**: Go 1.25 đặt `GOMAXPROCS` theo CPU limit, không theo request.",
          why: "Từ Go 1.25, trên Linux runtime đọc CPU bandwidth limit của cgroup và cập nhật khi limit đổi; đặt `GOMAXPROCS` thủ công thì tắt hành vi này (https://go.dev/doc/go1.25). JVM có `-XX:ActiveProcessorCount` để ghi đè số CPU khi tự nhận sai (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html).",
        },
        {
          t: "**Bỏ CPU limit là đánh đổi**: hết throttle, nhưng pod có thể ăn CPU dư của pod khác trên node.",
          why: "Không limit thì container vẫn được chia theo trọng số request khi tranh chấp, nên request đúng quan trọng hơn. Bài Chạy ổn định trên Kubernetes chọn bỏ CPU limit, giữ memory limit; cái giá là pod mất QoS Guaranteed và hiệu năng thay đổi theo hàng xóm.",
        },
      ],
    },
    {
      title: "Truy vấn throttling bằng PromQL",
      code: {
        lang: "promql",
        lines: [
          ["sum by (namespace, pod, container) (", "Gộp theo container, vì limit đặt cho từng container."],
          ["  rate(container_cpu_cfs_throttled_periods_total{container!=\"\"}[5m])", "Số chu kỳ bị throttle mỗi giây."],
          ")",
          ["/", "Chia cho tổng số chu kỳ để ra tỉ lệ 0 tới 1."],
          "sum by (namespace, pod, container) (",
          "  rate(container_cpu_cfs_periods_total{container!=\"\"}[5m])",
          ")",
        ],
      },
    },
    {
      title: "OOMKilled: ai giết và vì sao",
      points: [
        {
          t: "**Kernel OOM kill khác kubelet evict**: OOM giết container trong pod, evict đuổi cả pod khỏi node.",
          why: "Container bị OOM kill thì kubelet restart theo `restartPolicy`; pod bị evict thì controller phải tạo pod mới ở chỗ khác (https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/). Phân biệt hai cái trước khi tăng limit.",
        },
        {
          t: "**Node hết RAM thì QoS quyết định ai chết trước** qua `oom_score_adj`.",
          why: "Kubelet đặt -997 cho Guaranteed, 1000 cho BestEffort; Burstable nằm giữa, càng gần 2 khi memory request càng lớn so với RAM node (https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/). Vì vậy container trong pod QoS thấp dùng nhiều memory so với request bị giết trước.",
        },
        {
          t: "**Heap JVM mặc định 25% limit**: phải đặt `MaxRAMPercentage`, chừa chỗ cho phần ngoài heap.",
          why: "`UseContainerSupport` bật mặc định nên JVM đọc memory limit, rồi `MaxRAMPercentage` mặc định 25 lấy một phần tư làm heap tối đa (https://docs.oracle.com/en/java/javase/21/docs/specs/man/java.html). Đặt quá cao thì metaspace, thread stack, direct buffer đẩy container vượt limit.",
        },
        {
          t: "**Node: tự đặt trần old space thấp hơn limit; CPython: không có cờ giới hạn heap**, nên memory limit của container là trần duy nhất.",
          why: "Old space là vùng heap V8 giữ object sống lâu, trần của nó đặt bằng `--max-old-space-size` (MiB) hoặc `--max-old-space-size-percentage` (phần trăm bộ nhớ hệ thống). Tài liệu không ghi giá trị mặc định, nên hãy đặt rõ và chừa chỗ cho `Buffer` cùng bộ nhớ ngoài heap V8 (https://nodejs.org/api/cli.html). Nếu heap cộng phần ngoài heap vượt memory limit, kernel có thể kill container (OOM kill) trước khi app kịp báo hết heap (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). Cách đọc dấu hiệu heap gần trần nằm ở bài Đọc GC log và tinh chỉnh GC. Heap của CPython do trình thông dịch tự quản lý và cấp phát theo nhu cầu, người dùng không điều khiển được heap đó (https://docs.python.org/3/c-api/memory.html).",
        },
        {
          t: "**`GOMEMLIMIT` thấp hơn limit 5–10%**: đây là limit mềm, Go GC cố giữ dưới nó nhưng không cam kết.",
          why: "Go GC guide khuyên chừa 5–10% headroom cho memory runtime không thấy, và nói rõ memory limit là soft (https://go.dev/doc/gc-guide). Guide khuyên dùng memory limit khi Go là chương trình duy nhất trong một vùng memory dành riêng, như container có memory limit.",
        },
        {
          t: "**Memory limit đặt bằng request cho service I/O nặng** để tránh evict oan vì page cache.",
          why: "Kubelet coi `active_file` (page cache vừa dùng) là không thu hồi được, nên I/O nhiều có thể kích hoạt memory pressure và evict (https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/). Tài liệu khuyên đặt request bằng limit cho container loại này.",
        },
      ],
    },
    {
      title: "VPA: gợi ý hay tự áp",
      table: {
        head: ["`updateMode`", "VPA làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["`Off`", "Chỉ ghi gợi ý vào `.status`, không đổi pod.", "Bắt đầu rightsizing, cần số để duyệt tay."],
            why: "Recommender vẫn phân tích usage và ghi target, lower bound, upper bound vào `.status.recommendation` (https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/).",
          },
          {
            cells: ["`Initial`", "Chỉ áp gợi ý khi pod được tạo.", "Muốn tự áp nhưng không muốn pod bị đuổi."],
          },
          {
            cells: ["`Recreate`", "Evict pod khi request lệch xa gợi ý.", "Workload chịu được restart, có PDB."],
            why: "Pod bị evict rồi admission controller của VPA gắn request mới cho pod thay thế (https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/). `Auto` đã deprecated từ VPA 1.4.0 và là alias của `Recreate`.",
          },
          {
            cells: ["`InPlaceOrRecreate`", "Resize tại chỗ, không được thì evict.", "Cluster có in-place resize, muốn ít restart."],
            why: "In-place resize của CPU và memory stable từ Kubernetes 1.35 qua subresource `/resize` (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). `resizePolicy` quyết định container có phải restart khi đổi không.",
          },
        ],
      },
      points: [
        {
          t: "**VPA là add-on**, cài riêng qua CRD và cần nguồn metric như metrics-server.",
          why: "Khác HPA nằm trong API lõi, VerticalPodAutoscaler là Custom Resource phải cài thêm (https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/).",
        },
        {
          t: "**Không dùng VPA và HPA trên cùng metric** CPU hoặc memory.",
          why: "Tài liệu VPA cấm dùng chung trên cùng metric CPU hoặc memory (https://github.com/kubernetes/autoscaler/blob/master/vertical-pod-autoscaler/docs/known-limitations.md). HPA tính utilization theo request, mà VPA lại đổi chính request đó. Được phép: VPA cho memory và HPA cho CPU, hoặc HPA theo custom metric.",
        },
        {
          t: "**Chặn biên bằng `minAllowed`, `maxAllowed`**, và chọn `controlledValues: RequestsOnly` nếu muốn tự giữ limit.",
          why: "Mặc định `RequestsAndLimits` co giãn limit theo tỉ lệ request/limit trong spec (https://kubernetes.io/docs/concepts/workloads/autoscaling/vertical-pod-autoscale/). Không có `maxAllowed`, gợi ý có thể lớn hơn node lớn nhất và pod `Pending`.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi latency tăng mà CPU thấp: nhắc CPU throttling, tỉ lệ chu kỳ bị throttle, rồi bàn bỏ CPU limit hay tăng limit.",
      why: "Ứng viên thường nhìn CPU trung bình rồi kết luận không thiếu CPU. Nêu được quota theo chu kỳ 100 ms cho thấy đã từng debug trên production.",
    },
  ],
  cards: [
    [
      "Pod CPU trung bình 30% limit mà p99 latency cao, nghi gì?",
      "CPU throttling: thread đốt hết quota đầu chu kỳ rồi chờ. Xem tỉ lệ `nr_throttled` trên `nr_periods`, không xem CPU trung bình.",
    ],
    [
      "JVM trong container 2 GiB, không đặt cờ nào, heap tối đa bao nhiêu?",
      "Khoảng 512 MiB, vì `MaxRAMPercentage` mặc định 25% của memory limit mà JVM đọc từ container.",
    ],
    [
      "Vì sao không chạy VPA và HPA cùng trên CPU?",
      "HPA tính utilization theo request, VPA đổi request đó. Hai vòng điều khiển kéo nhau; tách VPA cho memory, HPA cho CPU.",
    ],
  ],
});
