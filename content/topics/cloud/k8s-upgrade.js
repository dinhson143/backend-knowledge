BK.topic({
  id: "k8s-upgrade",
  track: "cloud",
  section: "cloud-k8s",
  title: "Nâng version cluster Kubernetes",
  goal: "Nâng cluster từng minor version đúng thứ tự và gỡ API deprecated trước khi nâng",
  needs: ["k8s-core", "k8s-operations"],
  tldr: {
    t: "Nâng **từng minor version**, theo thứ tự **control plane trước, node sau**, vì kubelet không được mới hơn API server. Trước khi nâng, sửa mọi manifest và client còn gọi **API sắp bị gỡ**.",
    why: "Version skew policy cho kubelet cũ hơn kube-apiserver tối đa ba minor nhưng không cho mới hơn (https://kubernetes.io/releases/version-skew-policy/). Dự án chỉ giữ nhánh vá cho ba minor gần nhất, mỗi minor từ 1.19 có khoảng một năm vá, nên cluster không nâng sẽ sớm hết bản vá.",
  },
  story: {
    problem: "Cluster để yên hai năm thì hết bản vá; nâng dồn một lần thì manifest và Helm release dùng API đã gỡ cùng hỏng.",
    idea: "Nâng đều từng minor: kiểm API deprecated, nâng control plane, rồi drain và nâng node theo đợt.",
    tradeoff: "Mỗi năm phải nâng vài lần và kiểm thử mỗi lần; bỏ qua thì lần sau phải nâng nhiều bước liền.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-upgrade-order.svg",
      caption: "Thứ tự nâng một minor: kiểm trước, API server từng instance, rồi controller-manager và scheduler, rồi node theo đợt, cuối cùng add-on và client.",
      source: "https://kubernetes.io/releases/version-skew-policy/",
    },
  ],
  sections: [
    {
      title: "Version skew: thành phần nào được lệch bao nhiêu",
      intro: "Mọi giới hạn tính theo minor version, so với kube-apiserver.",
      table: {
        head: ["Thành phần", "So với kube-apiserver", "Hệ quả khi nâng"],
        rows: [
          {
            cells: ["kube-apiserver (HA)", "Instance mới nhất và cũ nhất lệch tối đa 1 minor.", "Nâng lần lượt từng instance, không nhảy minor."],
            why: "Chính sách deprecation buộc kube-apiserver không bỏ qua minor nào, kể cả cluster chỉ có một instance (https://kubernetes.io/releases/version-skew-policy/). Muốn từ 1.35 lên 1.37 thì phải qua 1.36.",
          },
          {
            cells: ["controller-manager, scheduler, cloud-controller-manager", "Không mới hơn; cũ hơn tối đa 1 minor.", "Nâng sau khi mọi API server đã lên bản mới."],
            why: "Ba thành phần này nâng theo thứ tự nào cũng được, kể cả cùng lúc. Nếu chúng gọi API server qua load balancer thì phải chờ mọi instance API server xong.",
          },
          {
            cells: ["kubelet", "Không mới hơn; cũ hơn tối đa 3 minor.", "Nâng minor phải drain node trước."],
            why: "kubelet dưới 1.25 chỉ được cũ hơn 2 minor. Kubernetes không hỗ trợ nâng minor kubelet tại chỗ. Node bị bỏ lại đủ 3 minor thì phải nâng node trước lần nâng control plane kế tiếp.",
          },
          {
            cells: ["kube-proxy", "Không mới hơn; cũ hơn tối đa 3 minor.", "Lệch kubelet cùng node tối đa 3 minor."],
          },
          {
            cells: ["kubectl", "Lệch tối đa 1 minor, cũ hơn hoặc mới hơn.", "Nâng `kubectl` của CI sau cluster."],
          },
        ],
      },
    },
    {
      title: "Thứ tự một lần nâng",
      intro: "Năm bước cho một minor version; muốn lên hai minor thì chạy lại cả vòng.",
      flow: true,
      points: [
        {
          t: "**Kiểm trước khi nâng** — đọc release notes, gỡ API deprecated, kiểm cluster khoẻ và lên bản patch mới nhất của minor hiện tại.",
          why: "Trang skew policy khuyên lên patch mới nhất của minor hiện tại rồi nâng thẳng tới patch mới nhất của minor đích. Admission webhook cũng phải xử lý được dữ liệu mà API server mới gửi tới. Hướng dẫn kubeadm khuyên backup dù `kubeadm upgrade` không đụng workload (https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-upgrade/).",
        },
        {
          t: "**Nâng kube-apiserver** — lên đúng minor kế tiếp; cluster HA thì nâng từng instance.",
          why: "Với kubeadm: chạy `kubeadm upgrade plan` rồi `kubeadm upgrade apply v1.37.x` trên node control plane đầu tiên, các node control plane còn lại chạy `kubeadm upgrade node`. Lệnh idempotent nên lỗi giữa chừng thì chạy lại được.",
        },
        {
          t: "**Nâng controller-manager và scheduler** — sau khi mọi instance API server đã chạy bản mới.",
          why: "Chúng không được mới hơn API server mà chúng gọi. Với kubeadm, bước này nằm trong `kubeadm upgrade apply` vì các thành phần chạy dạng static pod trên cùng node.",
        },
        {
          t: "**Nâng node theo đợt** — `kubectl drain`, nâng kubelet, khởi động lại kubelet, rồi `kubectl uncordon`.",
          why: "Drain đi qua Eviction API nên tôn trọng PodDisruptionBudget; xem Chạy ổn định trên Kubernetes. Hướng dẫn kubeadm khuyên nâng một hoặc vài node một lúc để không tụt dưới capacity tối thiểu.",
        },
        {
          t: "**Nâng add-on và client** — CNI, CoreDNS, kube-proxy, autoscaler và `kubectl` lên bản khớp minor mới.",
          why: "kubeadm yêu cầu tự nâng CNI plugin; từ 1.28 kubeadm chỉ nâng CoreDNS và kube-proxy khi mọi node control plane đã xong. EKS liệt kê VPC CNI, CoreDNS, kube-proxy và Cluster Autoscaler theo minor của cluster (https://docs.aws.amazon.com/eks/latest/userguide/update-cluster.html).",
        },
      ],
    },
    {
      title: "Lệnh kubeadm trên node control plane đầu tiên",
      intro: "Rút từ hướng dẫn nâng kubeadm 1.36 lên 1.37 trên Debian/Ubuntu; thay `x` bằng bản patch. Node control plane khác thay `upgrade plan` và `apply` bằng `kubeadm upgrade node`.",
      code: {
        lang: "bash",
        lines: [
          ["sudo apt-mark unhold kubeadm", "Cần bật repo pkgs.k8s.io của minor 1.37 trước"],
          "sudo apt-get update && sudo apt-get install -y kubeadm='1.37.x-*'",
          "sudo apt-mark hold kubeadm",
          ["sudo kubeadm upgrade plan", "Chỉ trên node control plane đầu: kiểm điều kiện, liệt kê version đích"],
          ["sudo kubeadm upgrade apply v1.37.x", "Node control plane đầu; node control plane khác dùng `kubeadm upgrade node`"],
          ["kubectl drain <node> --ignore-daemonsets", "Đuổi pod qua Eviction API, tôn trọng PDB"],
          "sudo apt-mark unhold kubelet kubectl",
          "sudo apt-get update && sudo apt-get install -y kubelet='1.37.x-*' kubectl='1.37.x-*'",
          "sudo apt-mark hold kubelet kubectl",
          "sudo systemctl daemon-reload",
          "sudo systemctl restart kubelet",
          ["kubectl uncordon <node>", "Cho pod vào lại node"],
          ["kubectl get nodes", "Cột VERSION của mọi node phải là bản mới"],
        ],
      },
    },
    {
      title: "API deprecated: tìm và gỡ trước khi nâng",
      table: {
        head: ["Mức API", "Được giữ bao lâu"],
        rows: [
          {
            cells: ["GA (`v1`)", "Có thể bị deprecated nhưng không bị gỡ trong cùng major version."],
            why: "Kubernetes hiện không có kế hoạch ra major version mới để gỡ API GA (https://kubernetes.io/docs/reference/using-api/deprecation-policy/).",
          },
          {
            cells: ["Beta (`v1beta1`…)", "Ngừng phục vụ sau 9 tháng hoặc 3 minor kể từ khi deprecated."],
            why: "Hai mốc lấy mốc nào dài hơn. Ví dụ đã gỡ: Ingress `extensions/v1beta1` ở 1.22; PodSecurityPolicy `policy/v1beta1` và CronJob `batch/v1beta1` ở 1.25 (https://kubernetes.io/docs/reference/using-api/deprecation-guide/).",
          },
          {
            cells: ["Alpha (`v1alpha1`…)", "Có thể bị gỡ ở bất kỳ release nào, không báo trước."],
          },
        ],
      },
      points: [
        {
          t: "**Tìm client còn gọi API cũ** qua header `Warning`, metric `apiserver_requested_deprecated_apis` và annotation audit `k8s.io/deprecated`.",
          why: "Ba tín hiệu này có từ 1.19; metric có label `removed_release` cho biết bản nào gỡ (https://kubernetes.io/docs/reference/using-api/deprecation-policy/). Metric chỉ thấy request đã gửi, nên vẫn phải quét manifest trong Git. EKS upgrade insights quét việc gọi API deprecated trong cửa sổ 30 ngày.",
        },
        {
          t: "**Object đã lưu không mất** khi resource có version thay thế; thứ hỏng là manifest, chart và client còn gọi version cũ.",
          why: "Trang migration ghi object Ingress đã lưu vẫn đọc được qua `networking.k8s.io/v1`. Resource bị gỡ hẳn không có version thay thế, như PodSecurityPolicy, thì phải chuyển sang cơ chế khác trước khi nâng. `kubectl convert` đổi file sang version mới nhưng là plugin cài riêng và có thể điền giá trị mặc định chưa tối ưu.",
        },
        {
          t: "**Helm release** lưu manifest có API đã gỡ thì `helm upgrade` báo `current release manifest contains removed kubernetes api(s)`.",
          why: "Helm không parse được object đó nữa nên không quản lý release được (https://helm.sh/docs/topics/kubernetes_apis/). Cách đúng là nâng chart sang API mới trước khi nâng cluster; lỡ rồi thì sửa manifest đã lưu bằng plugin `mapkubeapis`. Xem Helm & Kustomize.",
        },
      ],
    },
    {
      title: "Bẫy khi nâng",
      points: [
        {
          t: "**Bỏ node lại quá lâu**: kubelet cũ hơn đủ 3 minor thì lần nâng control plane kế tiếp bị chặn.",
          why: "Trang skew policy cảnh báo node lệch 3 minor thường xuyên phải được nâng trước khi nâng control plane. EKS yêu cầu node managed và Fargate cùng minor với control plane trước khi nâng, dù cùng trang cũng nêu kubelet từ 1.25 được giữ lại tới ba minor.",
        },
        {
          t: "**Không ghi rõ mode kube-proxy**: bản sau có thể đổi mặc định từ iptables sang nftables.",
          why: "Ở 1.37 mặc định vẫn là `iptables`, và tài liệu nói một bản tương lai sẽ đổi sang `nftables` (https://kubernetes.io/docs/reference/networking/virtual-ips/). Đặt `mode` tường minh để lần nâng không âm thầm đổi data plane. Xem Networking trong cluster Kubernetes.",
        },
        {
          t: "**Coi nâng EKS là bấm nút**: đã bắt đầu thì không dừng được, và cần IP trống trong subnet của cluster.",
          why: "EKS cần tới năm IP trống trong các subnet đã chọn lúc tạo cluster; health check lỗi thì EKS tự quay về version cũ. Sau khi nâng có bảy ngày để rollback, quá hạn thì phải tạo cluster mới (https://docs.aws.amazon.com/eks/latest/userguide/update-cluster.html).",
        },
        {
          t: "**Node chỉ có cgroup v1**: kubelet 1.37 mặc định từ chối chạy.",
          why: "Ở 1.37 cờ `FailCgroupV1` mặc định `true`, nên trên Linux kubelet chỉ hỗ trợ cgroup v2 nếu không cấu hình khác (https://kubernetes.io/docs/tasks/administer-cluster/kubeadm/kubeadm-upgrade/). Release notes là nơi bắt các thay đổi kiểu này trước khi nâng.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi nâng cluster thì nói ba ý: từng minor một, control plane trước node sau, gỡ API deprecated trước khi bấm nâng.",
  ],
  cards: [
    ["Cluster 1.35, muốn lên 1.37 trong một lần được không?", "Không. kube-apiserver không được bỏ qua minor, nên phải nâng 1.35 lên 1.36 rồi mới lên 1.37."],
    ["Vì sao nâng control plane trước node?", "kubelet được cũ hơn API server tới 3 minor nhưng không được mới hơn, nên node mới chạy trước sẽ vi phạm version skew."],
    ["Version API bị gỡ thì object đang lưu trong cluster có mất không?", "Không, nếu resource có version thay thế: object đọc được qua version mới. Hỏng là manifest, Helm release và client còn gọi version cũ."],
  ],
});
