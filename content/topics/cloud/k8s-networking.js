BK.topic({
  id: "k8s-networking",
  track: "cloud",
  section: "cloud-k8s",
  title: "Networking trong cluster Kubernetes",
  goal: "Lần theo request từ pod tới Service qua CoreDNS, kube-proxy hoặc eBPF và CNI",
  needs: ["k8s-core", "net-dns-deep"],
  tldr: {
    t: "Mỗi pod có IP riêng toàn cluster và gọi nhau không qua NAT; **CNI plugin** dựng mạng đó. **CoreDNS** đổi tên Service thành ClusterIP, rồi **kube-proxy** hoặc eBPF đổi ClusterIP thành IP một pod.",
    why: "Kubernetes chỉ định nghĩa network model; phần thực thi do pod network implementation và service proxy bên ngoài làm (https://kubernetes.io/docs/concepts/services-networking/). Service proxy theo dõi Service và EndpointSlice rồi lập trình data plane của node để chặn hoặc ghi lại gói tin.",
  },
  story: {
    problem: "Gọi giữa hai service lúc chậm lúc lỗi, mà không biết request hỏng ở DNS, ở Service hay ở mạng pod.",
    idea: "Tách ba lớp độc lập: tên (CoreDNS), địa chỉ Service (kube-proxy hoặc eBPF), mạng pod (CNI), rồi debug từng lớp.",
    tradeoff: "Mỗi lớp có nhiều bản thay thế nhau, nên hành vi thật phụ thuộc plugin mà cluster đang chạy.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-networking-request-path.svg",
      caption: "Bốn bước của một request từ pod tới Service: hỏi CoreDNS, nhận ClusterIP, service proxy trên node gửi chọn pod đích, mạng pod do CNI chở gói sang node khác.",
      source: "https://kubernetes.io/docs/concepts/services-networking/",
    },
  ],
  sections: [
    {
      title: "Một request từ pod tới Service",
      intro: "App trong namespace `shop` gọi `http://orders`; bốn bước dưới đây xảy ra trước khi gói tin tới pod đích.",
      flow: true,
      points: [
        {
          t: "**Phân giải tên** — resolver trong pod đọc `/etc/resolv.conf` rồi hỏi CoreDNS qua Service `kube-dns`.",
          why: "kubelet ghi file này cho từng pod, gồm `nameserver` là ClusterIP của DNS, search list `shop.svc.cluster.local svc.cluster.local cluster.local` và `options ndots:5` (https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/). Pod CoreDNS vẫn mang label `k8s-app=kube-dns` để tương thích kube-dns cũ.",
        },
        {
          t: "**CoreDNS trả ClusterIP** — `orders.shop.svc.cluster.local` trả về IP ảo của Service; Service headless trả thẳng IP các pod.",
          why: "Service thường có bản ghi A hoặc AAAA trỏ tới ClusterIP. Mỗi port có tên còn có bản ghi SRV `_port-name._port-protocol.<svc>.<ns>.svc.<domain>`.",
        },
        {
          t: "**Đổi đích ClusterIP** — luật kube-proxy hoặc chương trình eBPF trên node gửi gói tới IP một pod ready.",
          why: "Service proxy lập trình data plane để chặn hoặc ghi lại gói tin bằng API của hệ điều hành, nên việc chọn pod diễn ra ngay trên node gửi (https://kubernetes.io/docs/concepts/services-networking/). Với `internalTrafficPolicy: Local`, chỉ endpoint trên cùng node được chọn, không có thì gói bị bỏ (https://kubernetes.io/docs/reference/networking/virtual-ips/).",
        },
        {
          t: "**Mạng pod chở gói** — CNI plugin đã cấp IP cho pod; pod khác node vẫn nhận gói tới thẳng IP của nó.",
          why: "Container runtime gọi CNI plugin khi tạo pod sandbox; từ 1.24 kubelet không còn quản CNI (https://kubernetes.io/docs/concepts/extend-kubernetes/compute-storage-net/network-plugins/). Cách chở do plugin chọn: overlay, định tuyến, hoặc IP thật của VPC như VPC CNI trên EKS.",
        },
      ],
    },
    {
      title: "Data plane của Service: chọn mode nào",
      table: {
        head: ["Data plane", "Cách làm", "Chọn khi"],
        rows: [
          {
            cells: ["kube-proxy `iptables`", "Vài luật iptables cho mỗi Service và mỗi endpoint.", "Mặc định ở 1.37, hợp cluster vừa và nhỏ."],
            why: "Cluster hàng chục nghìn pod và Service sinh hàng chục nghìn luật, và mỗi lần EndpointSlice đổi kube-proxy có thể mất lâu để ghi lại. `minSyncPeriod` gom nhiều thay đổi thành ít lần ghi (https://kubernetes.io/docs/reference/networking/virtual-ips/).",
          },
          {
            cells: ["kube-proxy `nftables`", "Bản kế nhiệm iptables, xử lý thay đổi endpoint nhanh hơn.", "Kernel từ 5.13, cluster có rất nhiều Service."],
            why: "GA từ 1.33 (https://kubernetes.io/blog/2025/04/23/kubernetes-v1-33-release/). Khác iptables: NodePort mặc định chỉ nghe IP chính của node và kube-proxy không tự mở firewall cho dải NodePort.",
          },
          {
            cells: ["kube-proxy `ipvs`", "Bộ cân bằng tải IPVS trong kernel.", "Không chọn cho cluster mới."],
            why: "Deprecated từ 1.35. Theo kế hoạch, từ 1.40 sẽ tắt mặc định (bật lại bằng feature gate `KubeProxyIPVS`) và gỡ hẳn ở 1.43. Tài liệu khuyên chuyển sang `nftables` (https://kubernetes.io/docs/reference/networking/virtual-ips/).",
          },
          {
            cells: ["eBPF thay kube-proxy (ví dụ Cilium)", "CNI chạy chương trình eBPF xử lý Service, không cần kube-proxy.", "Muốn bỏ kube-proxy và dùng thêm tính năng của CNI."],
            why: "Cilium bật bằng Helm value `kubeProxyReplacement=true`; khi đó `iptables-save` không còn luật `KUBE-SVC` (https://docs.cilium.io/en/stable/network/kubernetes/kubeproxy-free/). Agent dừng hẳn nếu kernel thiếu tính năng cần.",
          },
        ],
      },
    },
    {
      title: "CoreDNS và `ndots`",
      points: [
        {
          t: "**`ndots:5`**: tên có ít hơn 5 dấu chấm được ghép lần lượt với từng search domain trước khi hỏi nguyên văn.",
          why: "Mặc định của glibc là `ndots:1`, trần 15 (https://man7.org/linux/man-pages/man5/resolv.conf.5.html). Vì vậy `api.stripe.com` (2 dấu chấm) được thử với ba search domain của cluster trước, mỗi lần là một câu hỏi tới CoreDNS.",
        },
        {
          t: "**Hạ `ndots`** bằng `dnsConfig.options` cho pod gọi nhiều tên bên ngoài.",
          why: "`dnsConfig` gộp vào cấu hình của `dnsPolicy`, và ví dụ chính thức đặt `ndots` là 2. Tên nội bộ ngắn như `orders` vẫn được ghép search domain vì có ít dấu chấm hơn ngưỡng.",
        },
        {
          t: "**`dnsPolicy` mặc định là `ClusterFirst`**, không phải `Default`; pod `hostNetwork` phải đặt `ClusterFirstWithHostNet`.",
          why: "`Default` lấy cấu hình DNS của node. Pod `hostNetwork` để `ClusterFirst` sẽ rơi về hành vi `Default`, nên không phân giải được tên Service (https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/).",
        },
        {
          t: "**NodeLocal DNSCache** chạy cache DNS trên từng node, bỏ qua DNAT và conntrack cho truy vấn DNS.",
          why: "Cache giảm conntrack race, tránh entry UDP của DNS làm đầy bảng conntrack, và kết nối từ cache tới CoreDNS có thể nâng lên TCP (https://kubernetes.io/docs/tasks/administer-cluster/nodelocaldns/). Gói UDP bị rơi thường gây timeout DNS tới 30 giây, gồm 3 lần thử và 10 giây timeout.",
        },
      ],
    },
    {
      title: "Debug DNS từng lớp",
      intro: "Theo trang Debugging DNS Resolution: thử từ một pod, rồi xem cấu hình, rồi tới CoreDNS.",
      code: {
        lang: "bash",
        lines: [
          ["kubectl apply -f https://k8s.io/examples/admin/dns/dnsutils.yaml", "Pod có sẵn nslookup và dig"],
          ["kubectl exec -i -t dnsutils -- nslookup kubernetes.default", "Lỗi ở đây mới là lỗi DNS của cluster"],
          ["kubectl exec -ti dnsutils -- cat /etc/resolv.conf", "Kiểm search list và ndots"],
          ["kubectl get pods --namespace=kube-system -l k8s-app=kube-dns", "Pod CoreDNS có Running không"],
          "kubectl logs --namespace=kube-system -l k8s-app=kube-dns",
          ["kubectl get endpointslice -l kubernetes.io/service-name=kube-dns --namespace=kube-system", "Service DNS có endpoint không"],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**NetworkPolicy không có tác dụng** khi CNI không hỗ trợ, dù tạo object vẫn thành công.",
          why: "Network policy do network plugin thực thi; không có controller thực thi thì object không làm gì (https://kubernetes.io/docs/concepts/services-networking/network-policies/). Xem Kubernetes Security.",
        },
        {
          t: "**Image Alpine 3.17 trở về trước**: câu trả lời DNS lớn hơn 512 byte bị lỗi.",
          why: "musl cũ không thử lại qua TCP khi câu trả lời UDP bị cắt; tài liệu khuyên lên Alpine 3.18 (https://kubernetes.io/docs/tasks/administer-cluster/dns-debugging-resolution/).",
        },
        {
          t: "**Node dùng systemd-resolved**: CoreDNS forward về stub `/etc/resolv.conf` của node và tạo vòng lặp.",
          why: "Sửa bằng cờ kubelet `--resolv-conf` trỏ tới `/run/systemd/resolve/resolv.conf`; kubeadm tự phát hiện và đặt cờ này.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Request giữa service lỗi thì hỏi theo lớp: tên có phân giải không, Service có endpoint không, pod có nhận gói không.",
      why: "Ba lớp do ba thành phần khác nhau lo (CoreDNS, service proxy, CNI), nên khoanh lớp trước giúp không đoán mò.",
    },
  ],
  cards: [
    ["Pod gọi `api.stripe.com` sinh nhiều truy vấn DNS thừa. Vì sao?", "`ndots:5` làm tên ít hơn 5 dấu chấm bị ghép với từng search domain trước. Hạ `ndots` qua `dnsConfig` hoặc dùng NodeLocal DNSCache."],
    ["Ai gọi CNI plugin khi tạo pod?", "Container runtime, khi dựng pod sandbox. Từ 1.24 kubelet không còn quản CNI."],
    ["Cluster mới nên chọn mode kube-proxy nào?", "`iptables` là mặc định; cluster nhiều Service và kernel từ 5.13 nên dùng `nftables`. Tránh `ipvs` vì đã deprecated."],
  ],
});
