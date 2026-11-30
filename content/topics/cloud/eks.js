BK.topic({
  id: "eks",
  track: "cloud",
  section: "cloud-containers",
  title: "EKS chuyên sâu",
  goal: "Hiểu EKS quản lý gì, bạn quản lý gì và scale 3 lớp",
  needs: ["ecs", "k8s-core"],
  tldr: {
    t: "EKS là **Kubernetes do AWS quản lý**: AWS chạy control plane đa AZ, tính phí theo giờ mỗi cluster. Mạnh ở hệ sinh thái và chạy được ngoài AWS, đổi lại vận hành phức tạp hơn ECS.",
    why: "API server và etcd là thành phần riêng của mỗi cluster nên AWS tính phí. API chuẩn nên manifest, Helm chart mang sang GKE/AKS được, kèm toàn bộ độ phức tạp của Kubernetes.",
  },
  story: {
    problem: "Tự cài Kubernetes là tự vận hành etcd, backup, HA API server, xoay certificate; sự cố etcd mất cả cluster.",
    idea: "AWS lo control plane, bạn lo workload và (tuỳ mức) node; hệ sinh thái CNCF dùng nguyên vẹn.",
    tradeoff: "Vẫn phải nâng version, tự lắp add-on, học pod, RBAC, CRD; có phí cố định mỗi cluster.",
  },
  sections: [
    {
      title: "Kiến trúc: control plane và data plane",
      table: {
        head: ["Thành phần", "Ai quản lý", "Cần nhớ"],
        rows: [
          {
            cells: [
              "Control plane",
              "AWS, chạy đa AZ",
              "Phí theo giờ; extended support đắt hơn nhiều",
            ],
            why: "etcd cần quorum nên AWS chạy trên ít nhất 3 AZ. Hết standard support mà chưa nâng thì tự chuyển extended support, phí cao hơn nhiều lần (https://aws.amazon.com/eks/pricing/).",
          },
          {
            cells: [
              "Managed node group",
              "EKS quản ASG; bạn chọn instance, cập nhật AMI",
              "Vẫn trả EC2; rolling update tự động",
            ],
            why: "EKS tạo node mới, cordon, evict pod theo PodDisruptionBudget, rồi xoá node cũ.",
          },
          {
            cells: ["Self-managed nodes", "Bạn tự quản ASG", "Linh hoạt nhất, tốn công nhất"],
            why: "Dùng được AMI tuỳ chỉnh, kernel đặc biệt; drain, nâng cấp, vá đều tự làm.",
          },
          {
            cells: ["Fargate", "AWS, mỗi pod một micro-VM", "Không DaemonSet, GPU, privileged, EBS, Spot, Arm"],
            why: "Không có node chung nên DaemonSet vô nghĩa; chỉ gắn EFS. Không có IMDS và Pod Identity Agent nên dùng IRSA (https://docs.aws.amazon.com/eks/latest/userguide/fargate.html).",
          },
          {
            cells: [
              "Auto Mode",
              "AWS quản cả node (dựa trên Karpenter)",
              "Ít vận hành nhất; có phí quản lý thêm",
            ],
            why: "AWS chạy sẵn Karpenter, VPC CNI, CoreDNS, tự chọn, vá, thay node. Phí tính thêm theo mỗi instance, trên giá EC2.",
          },
          {
            cells: [
              "Karpenter",
              "Bạn cài (có sẵn trong Auto Mode)",
              "Tạo node vừa khít pod Pending trong khoảng một phút",
            ],
            why: "Cluster Autoscaler chỉ tăng size node group có sẵn; Karpenter đọc yêu cầu pod rồi gọi EC2 Fleet API chọn instance. Nó cũng gom pod để xoá node thừa (consolidation).",
          },
        ],
      },
    },
    {
      title: "Object Kubernetes: phần riêng trên AWS",
      points: [
        "Object chuẩn hoạt động như mọi cluster, xem **Kubernetes cốt lõi** (`k8s-core`). Bảng dưới chỉ giữ chỗ EKS khác hoặc thêm.",
      ],
      table: {
        head: ["Object", "Trên EKS"],
        rows: [
          {
            cells: ["Service `type: LoadBalancer`", "Tạo NLB qua AWS Load Balancer Controller"],
            why: "Controller đọc Service, tạo NLB, đăng ký IP pod làm target (target type `ip`).",
          },
          {
            cells: ["Ingress / Gateway", "Tạo ALB qua AWS Load Balancer Controller"],
            why: "Ingress chỉ khai báo luật HTTP (host, path); controller biến nó thành ALB với listener rule.",
          },
          {
            cells: ["Secret", "Từ 1.28, envelope-encrypt bằng KMS"],
            why: "Kubernetes gốc chỉ lưu base64 trong etcd; EKS từ 1.28 mặc định mã hoá mọi dữ liệu API bằng KMS (https://docs.aws.amazon.com/eks/latest/userguide/envelope-encryption.html). Secrets Manager qua CSI driver vẫn hữu ích khi cần xoay vòng tập trung.",
          },
          {
            cells: ["HPA", "Tăng giảm pod theo CPU hoặc metric tuỳ chỉnh"],
            why: "Mặc định mỗi 15 giây tính `desired = ceil(current × metric / target)` (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). HPA thường không về 0, nên KEDA lo scale theo queue và scale-to-zero.",
          },
          {
            cells: ["DaemonSet", "Không chạy trên Fargate"],
          },
          {
            cells: ["StatefulSet + PVC", "EBS qua CSI driver, gắn với 1 AZ"],
            why: "Mỗi pod tên cố định (`db-0`) và PVC riêng đi theo. EBS nằm trong một AZ nên pod chỉ lên lại node cùng AZ.",
          },
        ],
      },
    },
    {
      title: "Networking & phân quyền",
      points: [
        {
          t: "**VPC CNI**: mỗi pod có IP thật trong VPC, nhưng **tốn IP** subnet và số pod/node giới hạn theo ENI.",
          why: "`m5.large` tối đa 29 pod. Prefix delegation cấp cả khối /28 mỗi slot nên tăng mạnh mật độ pod.",
        },
        {
          t: "**Ingress**: AWS Load Balancer Controller tạo ALB/NLB, target type `ip` đăng ký thẳng IP pod.",
          why: "Traffic không qua NodePort và kube-proxy, health check phản ánh đúng từng pod.",
        },
        {
          t: "**Hai lớp quyền**: IAM quyết ai gọi được API EKS; **RBAC** quyết ai làm gì trong cluster. Access Entries thay ConfigMap `aws-auth`.",
          why: "Access Entries quản qua EKS API nên không lo sửa nhầm `aws-auth` rồi khoá cả admin ra ngoài.",
        },
        {
          t: "**Pod gọi AWS**: gắn IAM role cho ServiceAccount qua **EKS Pod Identity** hoặc **IRSA**. Không đặt access key trong pod.",
          why: "Pod Identity không cần OIDC provider và trust policy từng cluster như IRSA. Agent là DaemonSet nên pod Fargate phải dùng IRSA (https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html).",
        },
        {
          t: "**NetworkPolicy**: giới hạn pod nào gọi pod nào; cần bật trong VPC CNI hoặc dùng Calico/Cilium.",
          why: "Mặc định mọi pod gọi được nhau, nên một pod bị chiếm có thể tấn công database pod.",
        },
      ],
    },
    {
      title: "Scaling 3 lớp",
      points: [
        {
          t: "**HPA** chỉnh số pod theo metric; **KEDA** scale theo sự kiện (độ dài SQS, Kafka lag), kể cả về 0.",
          why: "HPA phản ứng sau khi tải đã tăng. KEDA đọc thẳng nguồn sự kiện nên scale trước khi CPU tăng.",
        },
        {
          t: "**VPA**: gợi ý hoặc tự chỉnh CPU/RAM requests.",
          why: "Requests cao thì phí node, thấp thì OOMKill/throttle. Không dùng VPA auto cùng HPA trên cùng metric CPU vì chỉnh đè nhau.",
        },
        {
          t: "**Node**: Karpenter (hoặc Cluster Autoscaler) thêm node khi có pod Pending, gom pod và xoá node thừa.",
          why: "HPA tạo pod mà node đầy thì pod nằm Pending, nên cần lớp thứ ba.",
        },
      ],
    },
    {
      title: "Cái giá vận hành",
      points: [
        {
          t: "**Nâng version** khoảng mỗi năm (standard support ~14 tháng/version), kèm add-on CoreDNS, kube-proxy, VPC CNI, LB Controller.",
          why: "Upstream ra minor version khoảng mỗi 4 tháng. Nâng control plane mà quên add-on có thể hỏng DNS hoặc networking.",
        },
        {
          t: "**Tự lắp ghép**: ingress, autoscaler, GitOps, monitoring là các component riêng.",
          why: "Kubernetes chỉ là nhân điều phối; mỗi component tự cài là thêm một thứ có thể hỏng.",
        },
        {
          t: "**Chi phí**: phí control plane + node; bin packing và Spot qua Karpenter có thể rẻ hơn ECS ở quy mô lớn.",
          why: "Spot giảm tới 90% so với on-demand (https://aws.amazon.com/ec2/spot/). Ở hàng trăm node, khoản này vượt xa phí control plane.",
        },
      ],
    },
    {
      title: "Câu hỏi hay bị hỏi sâu",
      points: [
        {
          t: "**Pod Pending**: thiếu CPU/RAM, hết IP subnet, hoặc nodeSelector/taint không khớp.",
          why: "Scheduler chỉ đặt pod lên node đủ `requests` và khớp điều kiện. `kubectl describe pod` cho biết lý do.",
        },
        {
          t: "**Noisy neighbor**: luôn đặt `requests` và `limits`; ResourceQuota theo namespace.",
          why: "Scheduler xếp theo `requests`, còn `limits` chặn mức dùng thật. Thiếu cả hai thì một pod có thể ăn hết node.",
        },
        {
          t: "**Multi-tenant**: namespace + RBAC + NetworkPolicy + ResourceQuota; cần cách ly mạnh thì tách cluster.",
          why: "Đó chỉ là cách ly mềm: chung kernel và control plane, container escape vẫn chạm tenant khác.",
        },
        {
          t: "**Stateful**: EBS chỉ gắn trong 1 AZ; cân nhắc EFS hoặc dịch vụ managed (RDS, MSK).",
          why: "Pod lên node AZ khác sẽ không mount được và nằm Pending. EFS đa AZ; RDS tự lo HA.",
        },
      ],
    },
  ],
  tips: [
    "Nói EKS thì nói luôn compute (managed node group + Karpenter, Fargate, Auto Mode) và vì sao; chi phí và giới hạn nằm ở lớp đó.",
    {
      t: "Đừng chọn EKS chỉ vì “chuẩn ngành”: nêu được thứ chỉ Kubernetes cho bạn.",
      why: "Operator, Helm, đa cloud, platform cho nhiều team. Không nêu được thì ECS rẻ hơn.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/eks-control-data-plane.svg",
      caption: "AWS chạy control plane riêng mỗi cluster trên 3 AZ; data plane là node EC2 hoặc Fargate trong VPC của bạn.",
      source: "https://docs.aws.amazon.com/eks/latest/userguide/eks-architecture.html",
    },
  ],
  cards: [
    [
      "AWS quản lý phần nào của EKS, bạn quản lý phần nào?",
      "AWS: control plane (API server, etcd, scheduler) đa AZ. Bạn: node (trừ Fargate/Auto Mode), add-on, nâng version, workload, RBAC.",
    ],
    [
      "Pod trên EKS lấy quyền AWS thế nào cho an toàn?",
      "Gắn IAM role vào ServiceAccount qua EKS Pod Identity hoặc IRSA; pod nhận credential tạm, không có access key trong code.",
    ],
    [
      "HPA và Karpenter khác nhau thế nào?",
      "HPA đổi số pod theo metric. Karpenter đổi số node: pod Pending thì tạo node vừa khít, thừa thì gom và xoá.",
    ],
  ],
});
