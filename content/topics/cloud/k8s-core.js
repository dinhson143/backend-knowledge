BK.topic({
  id: "k8s-core",
  track: "cloud",
  section: "cloud-k8s",
  title: "Kubernetes căn bản",
  goal: "Giải thích reconcile loop và vai trò Pod, Deployment, Service, Ingress",
  needs: ["container-basics"],
  tldr: {
    t: "Bạn **khai báo trạng thái mong muốn** cho API server. **Controller** lặp mãi để sửa phần lệch, scheduler chọn node, kubelet chạy container. Object nối nhau bằng label/selector.",
    why: "Không ai “ra lệnh”: controller chỉ kéo trạng thái về gần `spec`, nên pod chết, node chết, scale tay đều là sửa lệch (https://kubernetes.io/docs/concepts/architecture/controller/). Pod đổi tên và IP mỗi lần tạo lại, còn label nằm trong template.",
  },
  story: {
    problem: "`docker run` trên vài chục máy: container chết không ai bật lại, deploy phải SSH, client phải biết IP từng container.",
    idea: "Gom máy thành cluster một API; khai “3 bản image `web`”, hệ thống tự đặt, tự thay, cập nhật địa chỉ.",
    tradeoff: "Nhiều khái niệm, phải nâng version; vài service đơn giản trên một cloud thì ECS ít việc hơn (xem ECS hay EKS?).",
  },
  sections: [
    {
      title: "Kiến trúc: control plane và node",
      table: {
        head: ["Thành phần", "Ở đâu", "Làm gì"],
        rows: [
          {
            cells: ["kube-apiserver", "Control plane", "Cửa vào duy nhất cho mọi đọc/ghi"],
            why: "Thành phần khác chỉ nói chuyện với API server, nên xác thực, RBAC, admission nằm một chỗ.",
          },
          {
            cells: ["etcd", "Control plane", "Key-value nhất quán lưu trạng thái cluster"],
            why: "Raft cần **đa số** node sống mới ghi được, nên chạy 3 hoặc 5 bản trên nhiều AZ (xem CAP & Consistency Models). Tự vận hành thì backup etcd là việc số một.",
          },
          {
            cells: ["kube-scheduler", "Control plane", "Gán node cho pod chưa có node"],
            why: "Chỉ ghi `nodeName`, không chạy container. Lọc node đủ `requests`, khớp affinity, chịu được taint, rồi chấm điểm; không node nào qua thì pod `Pending`. Xem Scheduling nâng cao trên Kubernetes.",
          },
          {
            cells: ["kube-controller-manager", "Control plane", "Chạy Deployment, ReplicaSet, Node, Job controller…"],
            why: "Mỗi controller là một vòng lặp độc lập, chỉ phối hợp qua API server.",
          },
          {
            cells: ["cloud-controller-manager", "Control plane (tuỳ chọn)", "Tạo load balancer, gắn node với cloud"],
            why: "Service `type: LoadBalancer` có load balancer thật là nhờ nó (hoặc AWS Load Balancer Controller trên EKS).",
          },
          {
            cells: ["kubelet", "Mỗi node", "Chạy pod trên node, probe, báo trạng thái"],
            why: "Gọi runtime qua **CRI** (https://kubernetes.io/docs/concepts/containers/cri/). Heartbeat là Lease trong namespace `kube-node-lease`.",
          },
          {
            cells: ["kube-proxy", "Mỗi node (tuỳ chọn)", "Cài luật để IP Service tới pod"],
            why: "ClusterIP là IP ảo; kube-proxy biến nó thành luật iptables/IPVS theo EndpointSlice. Plugin eBPF có thể làm thay (https://kubernetes.io/docs/concepts/overview/components/).",
          },
          {
            cells: ["Container runtime", "Mỗi node", "containerd, CRI-O tạo container thật"],
          },
        ],
      },
    },
    {
      title: "Reconcile loop: khai báo thay vì ra lệnh",
      points: [
        {
          t: "Object có `spec` (muốn gì) và `status` (đang thế nào). Controller thấy lệch thì **ghi thay đổi vào API server**; thành phần khác làm tiếp.",
          why: "Như máy điều hoà kéo nhiệt độ phòng về mức đặt (https://kubernetes.io/docs/concepts/architecture/controller/). Job controller không chạy pod: nó bảo API server tạo pod, scheduler và kubelet lo tiếp.",
        },
        {
          t: "Xoá một pod của Deployment thì ReplicaSet thấy còn 2/3 và tạo pod mới; các thành phần khác làm tiếp.",
          why: "Scheduler gán node, kubelet chạy container, rồi EndpointSlice cập nhật. Controller phản ứng với trạng thái chứ không với sự kiện, nên lỡ một sự kiện thì lần lặp sau vẫn sửa.",
        },
        {
          t: "`kubectl apply -f` thay vì `kubectl run/scale/set image`; lưu YAML trong Git, để Argo CD hay Flux apply.",
          why: "Sửa tay tạo trạng thái không ai ghi lại; GitOps phát hiện lệch so với Git và kéo về.",
        },
      ],
    },
    {
      title: "Pod: đơn vị chạy nhỏ nhất",
      points: [
        {
          t: "Pod là **một hoặc nhiều container** chung network namespace (một IP, gọi nhau qua `localhost`), có thể chung volume.",
          why: "Container trong pod chung IP và dải port (https://kubernetes.io/docs/concepts/workloads/pods/), nên không được nghe cùng port.",
        },
        {
          t: "**Sidecar** chạy cạnh app (proxy mesh, agent log); init container chạy xong trước khi app khởi động.",
          why: "Cần chung vòng đời, chung `localhost` và volume với app. Sidecar khai báo đúng kiểu khởi động trước app và chạy tới khi pod tắt. Xem Init container và native sidecar.",
        },
        {
          t: "Pod **dùng một lần**: chết thì thay bằng pod mới. Gần như không tạo pod trực tiếp; dùng Deployment, Job, StatefulSet.",
          why: "Pod tạo tay không có controller trông, node chết là mất luôn.",
        },
      ],
    },
    {
      title: "Deployment → ReplicaSet → Pod",
      points: [
        {
          t: "**ReplicaSet** giữ N pod khớp selector. **Deployment** tạo ReplicaSet mới mỗi lần `spec.template` đổi và chuyển dần pod sang.",
          why: "Rolling update và rollback chỉ là đổi replica giữa hai ReplicaSet. Scale không tạo revision mới (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/).",
        },
        {
          t: "`maxSurge` và `maxUnavailable` **mặc định đều 25%**. Rollback bằng `kubectl rollout undo`; giữ 10 ReplicaSet cũ (`revisionHistoryLimit`).",
          why: "4 replica thì tối đa 5 pod cùng lúc, tối thiểu 3 sẵn sàng. ReplicaSet cũ còn đó nên rollback nhanh.",
        },
        {
          t: "Không sửa ReplicaSet do Deployment tạo, không tạo pod khác mang label trùng selector.",
          why: "Pod lạ bị đếm vào N và có thể khiến ReplicaSet xoá pod thật. Label `pod-template-hash` giữ các ReplicaSet của Deployment không giẫm nhau.",
        },
      ],
    },
    {
      title: "Service: địa chỉ ổn định cho một nhóm pod",
      table: {
        head: ["Kiểu", "Truy cập từ", "Dùng khi"],
        rows: [
          {
            cells: ["ClusterIP (mặc định)", "Trong cluster", "Gọi service nội bộ"],
            why: "IP ảo và DNS `<service>.<namespace>.svc.cluster.local`; **EndpointSlice** cập nhật theo pod khớp selector (https://kubernetes.io/docs/concepts/services-networking/service/).",
          },
          {
            cells: ["NodePort", "Port mọi node (30000–32767)", "Lớp dưới của LoadBalancer; ít dùng thẳng"],
          },
          {
            cells: ["LoadBalancer", "Internet / VPC", "Đưa service ra ngoài"],
            why: "Mỗi Service một load balancer thật, nên nhiều service HTTP thường gom qua Gateway/Ingress.",
          },
          {
            cells: ["Headless (`clusterIP: None`)", "Trong cluster", "Gọi thẳng từng pod (database)"],
            why: "DNS trả thẳng IP từng pod, client tự chọn, ví dụ đúng primary.",
          },
          {
            cells: ["ExternalName", "Trong cluster", "Tên nội bộ cho DNS bên ngoài"],
            why: "Chỉ là bản ghi CNAME.",
          },
        ],
      },
    },
    {
      title: "Ingress hay Gateway API",
      table: {
        head: ["", "Ingress", "Gateway API"],
        rows: [
          {
            cells: ["Trạng thái", "GA nhưng **đóng băng**", "Được khuyến nghị cho việc mới"],
            why: "Ingress vẫn GA, không có kế hoạch gỡ, nhưng không phát triển thêm (https://kubernetes.io/docs/concepts/services-networking/ingress/).",
          },
          {
            cells: ["Object", "Một Ingress (host, path → Service)", "GatewayClass → Gateway → HTTPRoute/GRPCRoute"],
            why: "Hạ tầng định nghĩa GatewayClass, vận hành tạo Gateway, đội app gắn HTTPRoute (https://kubernetes.io/docs/concepts/services-networking/gateway/). Ingress gom một object nên khó chia quyền.",
          },
          {
            cells: ["Tính năng nâng cao", "Annotation riêng từng controller", "Có sẵn: match header, chia trọng số"],
            why: "Annotation không chuẩn nên đổi controller phải viết lại; canary theo trọng số của Gateway API mang được.",
          },
          {
            cells: ["Cần controller", "Có", "Có (implementation của GatewayClass)"],
            why: "Cả hai chỉ là khai báo; trên EKS, AWS Load Balancer Controller tạo ALB. Xem Đưa traffic vào cluster Kubernetes.",
          },
        ],
      },
    },
    {
      title: "ConfigMap và Secret",
      points: [
        {
          t: "**ConfigMap** giữ cấu hình thường, **Secret** giữ mật khẩu, token; gắn vào pod dạng env hoặc file.",
          why: "Volume thì file **dần dần** cập nhật (trễ tới một chu kỳ sync kubelet cộng cache); env phải restart pod; `subPath` **không** cập nhật (https://kubernetes.io/docs/concepts/configuration/configmap/).",
        },
        {
          t: "Secret mặc định **không mã hoá** trong etcd (chỉ base64). Ai tạo được pod trong namespace thì đọc được mọi Secret ở đó.",
          why: "Pod mount được mọi Secret trong namespace (https://kubernetes.io/docs/concepts/configuration/secret/). Phòng bằng mã hoá at rest, RBAC tối thiểu, secret store ngoài; EKS từ 1.28 mã hoá sẵn bằng KMS (xem EKS chuyên sâu).",
        },
      ],
    },
    {
      title: "Namespace và RBAC",
      points: [
        {
          t: "**Namespace** là phạm vi tên; Node, PersistentVolume, StorageClass thuộc cả cluster.",
          why: "Là chỗ gắn ResourceQuota, RBAC, nhưng chỉ là ranh giới **mềm**: chung node, chung kernel, gọi được nhau nếu không có NetworkPolicy (https://kubernetes.io/docs/concepts/overview/working-with-objects/namespaces/).",
        },
        {
          t: "Role / ClusterRole **liệt kê quyền**; RoleBinding / ClusterRoleBinding **gán** cho user, group hoặc ServiceAccount.",
          why: "RBAC chỉ cộng quyền, không có “deny” (https://kubernetes.io/docs/reference/access-authn-authz/rbac/). RoleBinding trỏ tới ClusterRole chỉ cấp quyền trong namespace của binding. Xem RBAC chuyên sâu trên Kubernetes.",
        },
      ],
    },
    {
      title: "Các workload khác",
      table: {
        head: ["Object", "Khác Deployment ở đâu"],
        rows: [
          {
            cells: ["StatefulSet", "Tên cố định (`db-0`), volume riêng từng pod"],
            why: "Database, broker cần danh tính ổn định; Deployment coi mọi pod như nhau.",
          },
          {
            cells: ["DaemonSet", "Đúng một pod mỗi node (log, monitoring)"],
            why: "Node mới tham gia thì tự có pod.",
          },
          {
            cells: ["Job / CronJob", "Chạy xong thì dừng; CronJob theo lịch"],
            why: "Deployment khởi động lại pod thoát; batch thì chạy xong là xong, lỗi thì thử lại tới giới hạn.",
          },
        ],
      },
    },
  ],
  tips: [
    "Mở đầu bằng reconcile loop rồi mới kể object; hiểu vòng lặp là giải thích được tự chữa lành, rolling update, scale.",
    {
      t: "Tách hai luồng: request đi từ client qua Gateway, Service tới pod; thay đổi đi từ `kubectl apply` qua API server, controller tới kubelet.",
      why: "Control plane không nằm trên đường traffic: nó sập thì pod vẫn phục vụ, chỉ không ai sửa lệch.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/k8s-core-components.svg",
      caption: "Mọi thay đổi đi qua kube-apiserver, chỉ nó đọc ghi etcd; traffic giữa pod theo luật kube-proxy, không qua control plane.",
      source: "https://kubernetes.io/docs/concepts/overview/components/",
    },
    {
      src: "content/svg/k8s-core-deployment-service-gateway.svg",
      caption: "Giữa rolling update, Service chọn cả pod v1 lẫn v2 theo `app=web`, chỉ endpoint ready nhận traffic.",
      source: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    },
  ],
  cards: [
    [
      "Service tìm pod bằng cách nào? Đổi label của pod thì sao?",
      "Qua label selector và EndpointSlice. Đổi label thì pod bị rút khỏi Service, ReplicaSet tạo pod thay thế; pod cũ thành mồ côi.",
    ],
    [
      "Ai tạo được Deployment trong namespace thì có đọc được Secret không?",
      "Có. Pod mount được mọi Secret trong namespace, nên quyền tạo pod (kể cả qua Deployment) là quyền đọc Secret.",
    ],
    [
      "Control plane sập thì app đang chạy có sập không?",
      "Không ngay. Pod và luật mạng vẫn chạy; chỉ không deploy, scale, tự chữa lành được.",
    ],
  ],
  related: ["eks-flow"],
});
