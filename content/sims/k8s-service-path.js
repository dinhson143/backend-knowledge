BK.sim({
  id: "k8s-service-path",
  title: "Pod gọi Service: CoreDNS trả ClusterIP, kube-proxy chọn pod ở node khác",
  topics: ["k8s-networking"],
  scenario: "App ở namespace `shop` gọi `http://orders`; xem gói tin đi tới pod ở node khác, rồi xem request sau đi đâu khi một pod `orders` bị xoá.",
  context: "CoreDNS đổi tên Service thành ClusterIP; kube-proxy trên node gửi theo dõi Service và EndpointSlice rồi ghi luật iptables, mặc định chọn **ngẫu nhiên** một pod (https://kubernetes.io/docs/reference/networking/virtual-ips/). Mạng pod do CNI dựng chở gói tới IP pod ở node khác không qua NAT (https://kubernetes.io/docs/concepts/services-networking/). ClusterIP và IP pod trong sim là ví dụ.",
  nodes: [
    { id: "app", x: 110, y: 160, label: "Pod app", s: "ns shop · node A" },
    { id: "dns", x: 110, y: 300, label: "CoreDNS", s: "Service kube-dns" },
    { id: "kp", x: 400, y: 50, label: "kube-proxy", s: "node A · iptables" },
    { id: "api", x: 400, y: 300, label: "kube-apiserver", w: 150, s: "EndpointSlice orders" },
    { id: "o1", x: 690, y: 160, label: "orders-1", s: "node B · ready" },
    { id: "o2", x: 690, y: 300, label: "orders-2", s: "node C · ready" },
  ],
  h: 360,
  variants: [
    {
      name: "Request bình thường",
      steps: [
        {
          note: "Resolver trong pod ghép `orders` với search domain rồi hỏi CoreDNS, nhận ClusterIP của Service.",
          msgs: [["app", "dns", "orders.shop.svc.cluster.local?"], ["dns", "app", "A 10.96.0.20", "ok"]],
          set: { app: "orders = 10.96.0.20" },
          detail: "kubelet ghi `/etc/resolv.conf` cho từng pod với `nameserver` là ClusterIP của DNS, search list `shop.svc.cluster.local svc.cluster.local cluster.local` và `ndots:5` (https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/). Service headless thì CoreDNS trả thẳng IP các pod.",
        },
        {
          note: "Gói tới ClusterIP bị luật iptables trên **chính node A** đổi đích sang IP của `orders-1`.",
          msgs: [["app", "kp", "SYN 10.96.0.20:80"]],
          set: { kp: "DNAT → orders-1" },
          detail: "ClusterIP là IP ảo, không gắn với máy nào; việc chọn pod diễn ra trên node gửi. Có session affinity thì chọn theo affinity, không thì chọn ngẫu nhiên trong các pod ready.",
        },
        {
          note: "Mạng pod chở gói từ node A sang node B, tới thẳng IP của `orders-1`, và pod trả lời.",
          msgs: [["kp", "o1", "tới 10.244.1.7:8080"], ["o1", "app", "200", "ok"]],
          good: ["o1", "app"],
          detail: "Container runtime gọi CNI plugin cấp IP khi tạo pod. Cách chở giữa node (overlay, định tuyến, IP VPC) do plugin chọn.",
          lesson: "Ba lớp tách rời: CoreDNS lo tên, service proxy lo chọn pod, CNI lo chở gói, nên debug đi lần lượt từng lớp.",
        },
      ],
    },
    {
      name: "Pod orders-1 bị xoá",
      steps: [
        {
          note: "`orders-1` bị xoá: control plane đánh dấu endpoint của nó `ready=false, terminating` trong EndpointSlice.",
          msgs: [["api", "o1", "pod đang xoá", "warn"]],
          set: { o1: "Terminating", api: "orders-1 terminating" },
          bad: ["o1"],
          detail: "Rút endpoint và tắt pod chạy song song. Pod nên chờ một lúc trước khi đóng listener để các node kịp ngừng gửi (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/).",
        },
        {
          note: "kube-proxy trên node A nhận thay đổi qua watch và ghi lại luật, chỉ còn `orders-2`.",
          msgs: [["api", "kp", "watch: EndpointSlice đổi"]],
          set: { kp: "DNAT → chỉ orders-2" },
          detail: "Cập nhật này **trễ** một khoảng; cluster lớn có hàng chục nghìn luật nên kube-proxy có thể mất lâu để ghi lại. `minSyncPeriod` gom nhiều thay đổi thành ít lần ghi.",
        },
        {
          note: "App hỏi lại DNS vẫn nhận đúng ClusterIP cũ, vì Service không đổi.",
          msgs: [["app", "dns", "orders.shop.svc.cluster.local?"], ["dns", "app", "A 10.96.0.20", "ok"]],
          detail: "Client không bao giờ thấy IP pod; pod lên xuống chỉ đổi EndpointSlice và luật trên node.",
        },
        {
          note: "Request mới tới ClusterIP được đổi đích sang `orders-2` ở node C và thành công.",
          msgs: [["app", "kp", "SYN 10.96.0.20:80"], ["kp", "o2", "tới 10.244.2.9:8080"], ["o2", "app", "200", "ok"]],
          good: ["o2", "app"],
          lesson: "Service giữ ClusterIP cố định còn kube-proxy đổi luật theo EndpointSlice, nên pod bị xoá chỉ cần control plane cập nhật, client không phải đổi gì.",
        },
      ],
    },
  ],
});
