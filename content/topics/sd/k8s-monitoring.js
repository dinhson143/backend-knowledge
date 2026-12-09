BK.topic({
  id: "k8s-monitoring",
  track: "sd",
  section: "sd-core",
  title: "Monitoring hạ tầng Kubernetes",
  goal: "Ghép node_exporter, kube-state-metrics, cAdvisor và chọn alert hạ tầng đáng đặt",
  needs: ["k8s-rightsizing", "slo-alerting"],
  tldr: {
    t: "Monitoring Kubernetes cần bốn nguồn: **node_exporter** đo máy, cAdvisor trong kubelet đo container, **kube-state-metrics** đo trạng thái object, control plane đo chính Kubernetes. Page theo triệu chứng; alert hạ tầng phần lớn là ticket.",
    why: "Mỗi nguồn trả lời một câu khác nhau: máy còn tài nguyên không, container dùng bao nhiêu, object có đạt trạng thái mong muốn không, API server có chậm không. Thiếu một nguồn thì có câu không trả lời được. SRE book khuyên page theo triệu chứng, còn nguyên nhân chỉ khi chắc chắn và sắp xảy ra (https://sre.google/sre-book/monitoring-distributed-systems/).",
  },
  story: {
    problem: "Dashboard CPU node xanh nhưng một Deployment chỉ còn 1 trên 3 pod Ready từ hai giờ trước mà không ai biết.",
    idea: "Thêm kube-state-metrics để so trạng thái mong muốn với thực tế, và alert khi lệch kéo dài.",
    tradeoff: "Bộ alert cộng đồng có hàng chục rule; bật hết mà không chọn mức page thì on-call bị ngập.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-monitoring-sources.svg",
      caption: "Bốn nguồn metric của Kubernetes đổ về Prometheus, rồi rule chia ra page khi user bị ảnh hưởng và ticket khi lệch kéo dài.",
      source: "https://kubernetes.io/docs/concepts/cluster-administration/system-metrics/",
    },
  ],
  table: {
    head: ["Nguồn", "Đo gì", "Chạy ở đâu"],
    rows: [
      {
        cells: ["node_exporter", "CPU, RAM, đĩa, mạng, filesystem của máy.", "Mỗi node một instance, cổng mặc định 9100."],
        why: "node_exporter thiết kế để đo host; chạy trong container phải mount root của host, bật host network và PID namespace, đặt `--path.rootfs`, nếu không nó đo chính container (https://github.com/prometheus/node_exporter).",
      },
      {
        cells: ["cAdvisor trong kubelet", "CPU, memory, throttling của từng container.", "Sẵn trong kubelet, endpoint `/metrics/cadvisor`."],
        why: "Kubelet còn có `/metrics/resource` và `/metrics/probes`; các endpoint này không theo cùng vòng đời ổn định với metric của component (https://kubernetes.io/docs/concepts/cluster-administration/system-metrics/). Metric throttling và OOM: xem Rightsizing Pod trên Kubernetes.",
      },
      {
        cells: ["kube-state-metrics", "Trạng thái object: replica, phase, restart, điều kiện node.", "Một service đọc API server, cổng mặc định 8080."],
        why: "KSM nghe API server và xuất trạng thái object nguyên văn, không xử lý như `kubectl`, nên có thể khác cách `kubectl` hiển thị. Object bị xoá thì biến khỏi `/metrics` (https://github.com/kubernetes/kube-state-metrics).",
      },
      {
        cells: ["Control plane", "Latency và lỗi của API server, scheduler, controller.", "Endpoint `/metrics` của từng component."],
        why: "Component xuất metric dạng Prometheus; component không mở endpoint mặc định thì bật bằng `--bind-address`. Đọc `/metrics` cần quyền RBAC (https://kubernetes.io/docs/concepts/cluster-administration/system-metrics/).",
      },
    ],
  },
  points: [
    {
      t: "**metrics-server chỉ phục vụ autoscaling** và `kubectl top`, không phải nguồn cho hệ monitoring.",
      why: "README ghi rõ không dùng metrics-server để chuyển metric sang hệ monitoring; cần thì scrape thẳng `/metrics/resource` của kubelet. Nó lấy số mỗi 15 giây và chỉ giữ giá trị mới nhất trong RAM (https://github.com/kubernetes-sigs/metrics-server). `kubectl top` đọc Metrics API do metrics-server cung cấp (https://kubernetes.io/docs/tasks/debug/debug-cluster/resource-metrics-pipeline/).",
    },
    {
      t: "**Join theo label** để nối usage của cAdvisor với request, limit, owner từ kube-state-metrics.",
      why: "cAdvisor biết container dùng bao nhiêu, KSM biết request và Deployment sở hữu pod. Ghép hai bên theo `namespace`, `pod`, `container` mới ra tỉ lệ usage trên request theo từng workload. Đây là cách làm phổ biến, không phải yêu cầu của tài liệu.",
    },
    {
      t: "**Giám sát chính hệ monitoring**: alert khi target scrape chết hoặc Prometheus không gửi được alert.",
      why: "Exporter chết thì metric biến mất, và rule dựa trên metric đó im lặng thay vì kêu. Metric `up` bằng 0 khi scrape thất bại (https://prometheus.io/docs/concepts/jobs_instances/). Đường alert end-to-end: xem SLO & Alerting thực chiến.",
    },
  ],
  sections: [
    {
      title: "Từ bốn nguồn tới page hoặc ticket",
      flow: true,
      points: [
        {
          t: "**node_exporter đo máy** — mỗi node một instance, cổng 9100.",
          why: "Nó xuất CPU, RAM, đĩa, mạng, filesystem của host (https://github.com/prometheus/node_exporter). Thiếu nó thì thấy container nhưng không thấy đĩa node sắp đầy.",
        },
        {
          t: "**cAdvisor trong kubelet đo container** — CPU, memory, throttling.",
          why: "cAdvisor có sẵn trong kubelet; Prometheus scrape `/metrics/cadvisor` của từng node (https://kubernetes.io/docs/concepts/cluster-administration/system-metrics/).",
        },
        {
          t: "**kube-state-metrics đọc API server** — xuất replica, phase, restart của object.",
          why: "Nó sinh metric từ trạng thái object, không đo tài nguyên dùng thật (https://github.com/kubernetes/kube-state-metrics). Join với usage của cAdvisor theo `namespace` và `pod` mới so được usage với request, limit.",
        },
        {
          t: "**Page khi user bị ảnh hưởng** — burn rate tăng, đĩa database sắp đầy.",
          why: "SRE book: chỉ lo nguyên nhân khi nó rất chắc chắn và sắp xảy ra (https://sre.google/sre-book/monitoring-distributed-systems/). Một node NotReady thường chỉ làm pod bị dời sang node khác.",
        },
        {
          t: "**Ticket cho lệch kéo dài** — rule có `for: 15m` để rollout bình thường không kêu.",
          why: "Phần lớn rule apps của kubernetes-mixin có `for: 15m` (https://github.com/kubernetes-monitoring/kubernetes-mixin/blob/master/alerts/apps_alerts.libsonnet). Rollout bình thường cũng làm replica lệch tạm thời.",
        },
      ],
    },
    {
      title: "Alert hạ tầng đáng đặt",
      intro: "Tên, điều kiện và mức lấy từ kubernetes-mixin và node-mixin, hai bộ rule cộng đồng.",
      table: {
        head: ["Alert", "Điều kiện", "Mức mặc định"],
        rows: [
          {
            cells: ["`KubePodCrashLooping`", "Container ở trạng thái chờ `CrashLoopBackOff` liên tục 15 phút.", "`warning`"],
            why: "Dựa trên `kube_pod_container_status_waiting_reason{reason=\"CrashLoopBackOff\"}` của KSM (https://github.com/kubernetes-monitoring/kubernetes-mixin/blob/master/alerts/apps_alerts.libsonnet). Cách chẩn đoán: xem Debugging pod trên Kubernetes.",
          },
          {
            cells: ["`KubeDeploymentReplicasMismatch`", "Replica available ít hơn spec và rollout không tiến triển, kéo dài 15 phút.", "`warning`"],
            why: "\"Không tiến triển\" nghĩa là số replica updated không đổi trong 10 phút, nên rollout đang chạy không bị tính. Cùng nhóm có `KubeDeploymentRolloutStuck`, `KubeStatefulSetReplicasMismatch`, `KubeHpaReplicasMismatch` (https://github.com/kubernetes-monitoring/kubernetes-mixin/blob/master/alerts/apps_alerts.libsonnet).",
          },
          {
            cells: ["`KubeNodeNotReady`", "Node có điều kiện `Ready` khác true trong 15 phút, trừ node đã cordon.", "`warning`"],
            why: "Điều kiện lấy từ `kube_node_status_condition` và loại node có `kube_node_spec_unschedulable` để bảo trì không gây alert (https://github.com/kubernetes-monitoring/kubernetes-mixin/blob/master/alerts/kubelet.libsonnet).",
          },
          {
            cells: ["`KubeNodePressure`", "Node báo `MemoryPressure`, `DiskPressure` hoặc `PIDPressure` trong 10 phút.", "`info`"],
            why: "Điều kiện bật khi tài nguyên chạm ngưỡng eviction của kubelet; mặc định Linux là `memory.available<100Mi`, `nodefs.available<10%`, `imagefs.available<15%`, `nodefs.inodesFree<5%` (https://kubernetes.io/docs/concepts/scheduling-eviction/node-pressure-eviction/).",
          },
          {
            cells: ["`NodeFilesystemSpaceFillingUp`", "Còn dưới 40% trống và dự báo đầy trong 24 giờ.", "`warning`; `critical` khi dưới 20% và đầy trong 4 giờ."],
            why: "Dùng `predict_linear` trên `node_filesystem_avail_bytes` với cửa sổ 6 giờ, bỏ filesystem chỉ đọc (https://github.com/prometheus/node_exporter/blob/master/docs/node-mixin/alerts/alerts.libsonnet, ngưỡng ở config.libsonnet cùng thư mục).",
          },
          {
            cells: ["`KubePersistentVolumeFillingUp`", "Volume còn dưới 15% và dự báo đầy trong 4 ngày.", "`warning`; `critical` khi còn dưới 3%."],
            why: "Dựa trên `kubelet_volume_stats_available_bytes`, cửa sổ dự báo 6 giờ (https://github.com/kubernetes-monitoring/kubernetes-mixin/blob/master/alerts/storage_alerts.libsonnet). Suy luận, không phải câu trích: PV chứa database đầy thì ghi thất bại, nên cân nhắc nâng alert này lên page.",
          },
          {
            cells: ["`CPUThrottlingHigh`", "Container bị throttle trên 25% số chu kỳ CFS trong 15 phút.", "`info`"],
            why: "Runbook nói alert chỉ mang tính thông tin, không tăng CPU limit trừ khi app có triệu chứng khác; kube-prometheus mặc định chặn nó, chỉ gửi khi có alert khác cùng namespace đang kêu (https://runbooks.prometheus-operator.dev/runbooks/kubernetes/cputhrottlinghigh/).",
          },
        ],
      },
    },
    {
      title: "Chọn mức page cho alert hạ tầng",
      points: [
        {
          t: "**Page khi user bị ảnh hưởng** — user đã hoặc sắp gặp lỗi: SLO burn rate tăng, đĩa database sắp đầy.",
          why: "Một node NotReady thường chỉ làm pod bị dời sang node khác; đây là suy luận, không phải câu trích tài liệu. SRE book: chỉ lo nguyên nhân khi nó rất chắc chắn và sắp xảy ra (https://sre.google/sre-book/monitoring-distributed-systems/).",
        },
        {
          t: "**Ticket cho lệch kéo dài** — replica mismatch, pod crash loop ở service có dư replica.",
          why: "Suy luận: các rule này cần người xem trong giờ làm việc, không cần đánh thức ai. Mỗi alert của prometheus-operator có runbook công khai tại runbooks.prometheus-operator.dev. Xem On-call, runbook & Toil. Mức `warning` và `info` của mixin ứng với hướng này; tự nâng lên page cho workload quan trọng.",
        },
        {
          t: "**Dùng `for` và cửa sổ dài** để rule không kêu khi pod restart một lần hay rollout bình thường.",
          why: "Phần lớn rule apps của kubernetes-mixin có `for: 15m` (https://github.com/kubernetes-monitoring/kubernetes-mixin/blob/master/alerts/apps_alerts.libsonnet). Suy luận: rollout bình thường cũng làm replica lệch tạm thời, cửa sổ ngắn sẽ biến mỗi deploy thành một alert.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi monitoring Kubernetes thì kể bốn nguồn metric, rồi nói page theo SLO, alert hạ tầng phần lớn là ticket.",
    "Nhắc metrics-server chỉ cho HPA và `kubectl top`; hệ monitoring scrape kubelet, node_exporter và kube-state-metrics.",
  ],
  cards: [
    [
      "Vì sao chỉ có node_exporter thì không thấy Deployment thiếu pod?",
      "node_exporter đo máy, không biết object Kubernetes. Cần kube-state-metrics để so replica mong muốn với replica sẵn sàng.",
    ],
    [
      "Vì sao không page cho `CPUThrottlingHigh`?",
      "Throttle tự nó không chứng minh user bị ảnh hưởng; runbook coi nó là thông tin và chỉ hành động khi có triệu chứng khác.",
    ],
    [
      "Vì sao alert đĩa dùng `predict_linear` thay vì ngưỡng cố định?",
      "Ngưỡng cố định kêu muộn với đĩa đầy nhanh và kêu thừa với đĩa đầy chậm. Dự báo theo xu hướng cho biết còn bao lâu.",
    ],
  ],
});
