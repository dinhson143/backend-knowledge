BK.topic({
  id: "service-discovery",
  track: "sd",
  section: "sd-core",
  title: "Service Discovery",
  goal: "Cho service tìm instance đang sống của nhau bằng registry, load balancer hoặc DNS",
  needs: ["lb-gateway-cdn", "sync-vs-async-comm"],
  tldr: {
    t: "Instance lên xuống liên tục, mỗi lần IP mới. Registry giữ danh sách instance sống; tra theo **client-side** (client tự chọn) hoặc **server-side** (qua router). Kubernetes có sẵn cả hai.",
    why: "Registry là \"a database of services, their instances and their locations\" và phải HA (https://microservices.io/patterns/service-registry.html). Không có nó thì IP viết cứng, đổi IP là gọi vào chỗ trống.",
  },
  story: {
    problem: "Payment autoscale từ 6 lên 12 pod, deploy vài lần mỗi ngày; IP viết trong config chết ngay sau lần deploy đầu.",
    idea: "Tách **ghi nhận** instance (đăng ký, xoá khi health check hỏng) khỏi **tra cứu** ngay trước khi gọi.",
    tradeoff: "Registry phải chạy HA, cache ở client luôn có thể cũ vài giây nên caller vẫn phải chịu lời gọi lỗi.",
  },
  diagrams: [
    {
      src: "content/svg/service-discovery-client-vs-server.svg",
      caption: "Client-side discovery: client tra registry rồi gọi thẳng pod (một hop); server-side: client gọi router, router tra registry rồi chọn pod (hai hop).",
      source: "https://microservices.io/patterns/client-side-discovery.html",
    },
  ],
  table: {
    head: ["", "Client-side discovery", "Server-side discovery"],
    rows: [
      {
        cells: ["Ai tra registry", "Client (thư viện trong app)", "Router / LB đứng giữa"],
        why: "Server-side thì client code đơn giản hơn vì không phải lo discovery (https://microservices.io/patterns/client-side-discovery.html, https://microservices.io/patterns/server-side-discovery.html).",
      },
      {
        cells: ["Số hop mạng", "Một: client → instance", "Hai: qua router"],
        why: "Router ở giữa thêm latency và phải nhân bản để không thành SPOF.",
      },
      {
        cells: ["Thuật toán chia tải", "Client chọn theo latency, least-request", "Router chọn"],
        why: "gRPC gọi đây là client-side load balancing; client phức tạp hơn, cài cho từng ngôn ngữ (https://grpc.io/blog/grpc-load-balancing/).",
      },
      ["Ràng buộc", "Gắn với registry; thư viện mỗi ngôn ngữ", "Router phải hiểu giao thức, phải scale"],
      {
        cells: ["Ví dụ", "Eureka + Spring Cloud LoadBalancer, gRPC với headless Service", "AWS ELB, Kubernetes Service (kube-proxy)"],
        why: "Spring Cloud LoadBalancer là bộ chia tải phía client của Spring, lấy danh sách instance từ discovery client như Eureka (https://docs.spring.io/spring-cloud-commons/reference/spring-cloud-commons/loadbalancer.html).",
      },
    ],
  },
  points: [
    {
      t: "**Self-registration hay third-party** — instance tự đăng ký, hoặc registrar đăng ký hộ theo health check.",
      why: "Self-registration: instance gia hạn định kỳ và tự huỷ khi tắt; Kubernetes theo kiểu third-party. Instance treo thường không tự huỷ đăng ký được (https://microservices.io/patterns/self-registration.html). Third-party giữ code service sạch (https://microservices.io/patterns/3rd-party-registration.html).",
    },
    {
      t: "**Registry phải HA** — client nên cache kết quả tra để chịu được lúc registry lỗi.",
      why: "Registry chết thì các service không tìm được nhau. Cache ở client chỉ đỡ tạm, vì danh sách instance trong cache cũ dần. Registry thường gặp: Consul, Eureka, etcd, ZooKeeper; Kubernetes và AWS ELB có registry ngầm.",
    },
    {
      t: "**DNS round-robin chưa đủ** — bản ghi bị cache lâu, nên danh sách instance cũ vẫn được dùng.",
      why: "Ba lý do: DNS hay bị cache quá TTL, có app tra một lần rồi giữ mãi, TTL thấp thì tải DNS lớn. Kubernetes nêu ba lý do này và chọn virtual IP + proxy (https://kubernetes.io/docs/reference/networking/virtual-ips/).",
    },
    {
      t: "**Kubernetes có sẵn discovery** — EndpointSlice là registry, Service có **ClusterIP** và tên DNS, kube-proxy chuyển gói tới pod.",
      why: "Tên DNS dạng `my-svc.my-namespace.svc.cluster.local`. Mode `iptables` chọn backend ngẫu nhiên khi kết nối; nó là mặc định trên Linux ở 1.37, và docs nói một bản sau sẽ đổi sang `nftables` nhưng chưa nêu bản nào (https://kubernetes.io/docs/reference/networking/virtual-ips/). Pod chưa ready bị rút khỏi EndpointSlice (https://kubernetes.io/docs/concepts/services-networking/service/).",
    },
    {
      t: "**Tên DNS ngắn** — chỉ tìm trong namespace của pod gọi; khác namespace thì phải thêm tên namespace.",
      why: "`/etc/resolv.conf` của pod có `search` bắt đầu bằng `<namespace>.svc.cluster.local`, nên tên ngắn chỉ được thử trong namespace đó. Từ `test` gọi Service `data` ở `prod` thì dùng `data.prod` hoặc `data.prod.svc.cluster.local` (https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/).",
    },
    {
      t: "**Headless Service** (`clusterIP: None`) — DNS trả thẳng IP từng pod, không có virtual IP.",
      why: "Dùng cho client-side LB hoặc gọi đúng một pod StatefulSet. Client tự dùng cả tập IP hoặc round-robin trong đó (https://kubernetes.io/docs/concepts/services-networking/dns-pod-service/).",
    },
    {
      t: "**gRPC dồn vào một pod** — ClusterIP chọn pod lúc kết nối, mà gRPC giữ một kết nối HTTP/2 dài.",
      why: "Dấu hiệu: scale 3 lên 10 pod mà chỉ 3 pod bận CPU. Sửa phía discovery bằng headless Service + client-side LB (https://grpc.io/blog/grpc-load-balancing/); cơ chế L4 và các cách sửa khác ở Load Balancing Algorithms.",
    },
  ],
  sections: [
    {
      title: "Client-side discovery tối giản (Python)",
      code: {
        lang: "python",
        lines: [
          "import itertools, socket",
          "",
          "def resolve(host, port):",
          ["    infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)", "Với headless Service, tên DNS trả về IP của mọi pod đang ready; đây là bước \"tra registry\"."],
          "    return sorted({info[4][0] for info in infos})",
          "",
          "class RoundRobin:",
          "    def __init__(self, host, port):",
          "        self.host, self.port = host, port",
          "        self.refresh()",
          "",
          "    def refresh(self):",
          ["        self.ips = resolve(self.host, self.port)", "Tra lại định kỳ hoặc khi gọi lỗi: danh sách trong cache luôn có thể cũ."],
          "        self.cycle = itertools.cycle(self.ips)",
          "",
          "    def pick(self):",
          ["        return next(self.cycle), self.port", "Client tự chọn instance cho từng request: không có hop qua router."],
          "",
          ["lb = RoundRobin(\"localhost\", 8080)", "Trong cluster: \"payment.prod.svc.cluster.local\" của một headless Service."],
          "print(lb.ips, lb.pick())",
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Pod đang tắt vẫn nhận request trong vài giây.",
          why: "Rút khỏi EndpointSlice và gửi `SIGTERM` diễn ra cùng lúc, kube-proxy cập nhật sau. App phải phục vụ thêm một lúc hoặc dùng `preStop` (xem Zero-downtime Deployment).",
        },
        "Registry chỉ dựa vào liveness (process còn sống) thì instance chưa sẵn sàng vẫn nhận tải; phải dựa vào **readiness**.",
      ],
    },
  ],
  tips: [
    "Nói đủ ba phần: ai cập nhật **registry**, ai tra nó, registry chết thì sao.",
    "Trên Kubernetes, nói thẳng Service + DNS đã là server-side discovery; chỉ thêm khi gọi gRPC hoặc cần chia tải theo request.",
  ],
  cards: [
    [
      "Client-side và server-side discovery khác nhau ở đâu?",
      "Client-side: tự tra registry, gọi thẳng, cần thư viện mỗi ngôn ngữ. Server-side: qua router, client đơn giản, thêm một hop.",
    ],
    [
      "Vì sao gRPC qua ClusterIP hay dồn tải vào một pod?",
      "ClusterIP chọn pod khi mở kết nối, gRPC dùng một kết nối HTTP/2 dài. Dùng headless + client-side LB, hoặc proxy L7.",
    ],
  ],
  related: ["lb", "k8s-reconcile"],
});
