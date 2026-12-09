BK.topic({
  id: "ecs-vs-eks",
  track: "cloud",
  section: "cloud-containers",
  title: "ECS hay EKS?",
  goal: "Chọn ECS hay EKS theo team, hệ sinh thái và chi phí vận hành",
  needs: ["eks"],
  tldr: {
    t: "Team nhỏ, chỉ AWS: mặc định **ECS + Fargate**. Chọn **EKS** khi quen Kubernetes, cần hệ sinh thái K8s, chạy ngoài AWS hoặc có platform team. Fargate hay EC2 chọn sau.",
    why: "ECS không có control plane tính phí và không có version cluster phải nâng. Fargate/EC2 dùng chung cho cả hai nên quyết định tách riêng.",
  },
  story: {
    problem: "Team 5 người chọn EKS, mất một người lo nâng version; công ty 20 team chọn ECS, tự xây lại Helm, ArgoCD.",
    idea: "Chọn orchestrator theo năng lực team và nhu cầu thật; compute chọn riêng theo tải và chi phí.",
    tradeoff: "ECS đổi tính di động và hệ sinh thái lấy đơn giản; EKS đổi công vận hành lấy linh hoạt.",
  },
  table: {
    head: ["Tiêu chí", "ECS", "EKS"],
    rows: [
      {
        cells: ["Bản chất", "Orchestrator riêng của AWS", "Kubernetes chuẩn (CNCF)"],
        why: "EKS chạy Kubernetes upstream được CNCF chứng nhận, nên dùng được mọi công cụ viết cho Kubernetes.",
      },
      {
        cells: ["Phí control plane", "Không tính", "Theo giờ mỗi cluster; extended support cao hơn"],
        why: "EKS dựng API server và etcd riêng cho mỗi cluster, nên dev, staging, prod nhân phí lên. Bảng giá: https://aws.amazon.com/eks/pricing/, https://aws.amazon.com/ecs/pricing/.",
      },
      {
        cells: ["Độ khó học", "Thấp: task, service, cluster", "Cao: pod, ingress, RBAC, Helm, CRD"],
        why: "ECS có vài khái niệm gắn sẵn với IAM, ALB. Kubernetes có hàng chục loại object và mở rộng bằng CRD.",
      },
      {
        cells: ["Vận hành", "Ít, không có version cluster", "Nâng version K8s + add-on định kỳ"],
        why: "Mỗi lần nâng EKS phải kiểm API deprecated và nâng add-on.",
      },
      {
        cells: [
          "Compute",
          "Fargate, EC2, Managed Instances, ECS Anywhere",
          "Managed/self-managed node, Fargate, Auto Mode, hybrid nodes",
        ],
        why: "ECS Anywhere chạy task ngoài AWS nhưng control plane vẫn ở AWS. ECS Managed Instances tương ứng EKS Auto Mode: mọi loại EC2 (GPU, Arm), AWS lo cấp máy và vá OS (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ManagedInstances.html).",
      },
      {
        cells: ["Tính di động", "Gắn với AWS", "Manifest chạy được trên GKE, AKS, on-prem"],
        why: "Manifest dùng API chuẩn, chỉ đổi phần đặc thù cloud (storage class, ingress annotation). Task definition thì không nơi nào khác hiểu.",
      },
      {
        cells: [
          "Hệ sinh thái",
          "CodeDeploy, Service Connect, CloudWatch",
          "Helm, ArgoCD, KEDA, Istio, operator",
        ],
        why: "CRD + controller cho phép có operator Postgres, Kafka và GitOps. ECS dựa vào dịch vụ AWS, đủ dùng nhưng ít lựa chọn.",
      },
      {
        cells: ["Scaling", "Service Auto Scaling + capacity provider", "HPA/KEDA + Karpenter, linh hoạt hơn"],
        why: "Karpenter chọn instance theo từng pod, KEDA scale theo hàng chục event source. ECS chỉ chỉnh số task và ASG.",
      },
      {
        cells: ["Phân quyền", "IAM task role", "IAM + RBAC + Pod Identity"],
        why: "Nhiều team cùng thao tác Kubernetes API nên EKS thêm RBAC: mạnh hơn nhưng phải quản hai hệ quyền.",
      },
      {
        cells: [
          "Hợp với",
          "Vài team, vài chục service, ship nhanh",
          "Platform team, nhiều team, workload đa dạng",
        ],
        why: "Chi phí cố định của EKS chỉ đáng khi chia cho nhiều team.",
      },
    ],
  },
  sections: [
    {
      title: "Tình huống → lựa chọn",
      table: {
        head: ["Tình huống", "Chọn", "Vì sao"],
        rows: [
          {
            cells: [
              "Startup 5 dev, 10 microservice web/API",
              "ECS + Fargate",
              "Không trực hạ tầng, không phí control plane",
            ],
            why: "Bỏ cả nâng version lẫn vá node, hai việc 5 dev không có thời gian làm.",
          },
          {
            cells: [
              "Platform team, 200 service, 20 team",
              "EKS",
              "Namespace/RBAC, GitOps, chuẩn hoá bằng Helm",
            ],
            why: "Namespace + RBAC + ResourceQuota cho 20 team tự deploy không đạp nhau. Chi phí vận hành chia cho 200 service.",
          },
          {
            cells: [
              "Chạy cả on-prem và cloud",
              "EKS (hoặc Kubernetes nói chung)",
              "Cùng manifest, cùng công cụ",
            ],
            why: "ECS Anywhere chạy task trên máy ngoài AWS nhưng control plane vẫn nằm ở AWS, không có bản chạy on-prem độc lập. Kubernetes thì cùng manifest chạy được ở mọi nơi.",
          },
          {
            cells: ["Cần operator Kafka/Postgres trong cluster", "EKS", "Operator là khái niệm của Kubernetes"],
            why: "Operator là controller theo dõi CRD (ví dụ `KafkaCluster`) và tự failover. ECS không có CRD.",
          },
          {
            cells: [
              "ML training cần GPU, scale theo job",
              "EKS + Karpenter (hoặc AWS Batch)",
              "Tạo node GPU theo nhu cầu, Spot",
            ],
            why: "Karpenter tạo node GPU khi có job, xoá khi xong. Fargate không có GPU nên ECS phải dùng EC2; AWS Batch là lựa chọn managed cho batch thuần.",
          },
          {
            cells: ["Container hoá monolith lần đầu", "ECS + Fargate", "Ít khái niệm mới nhất"],
            why: "Dockerfile, registry, health check đã đủ mới; thêm Kubernetes là quá nhiều một lúc.",
          },
          {
            cells: [
              "Traffic lẻ tẻ, job ngắn theo sự kiện",
              "Lambda trước tiên",
              "Không cần container thường trực",
            ],
            why: "Lambda tính theo request và thời gian chạy theo mili giây; container thường trực vẫn trả tiền lúc rảnh. Xem AWS Lambda & Serverless.",
          },
        ],
      },
    },
    {
      title: "Trả lời trong phỏng vấn",
      points: [
        {
          t: "**Hỏi ba câu** — team quen Kubernetes, cần chạy ngoài AWS, cần công cụ chỉ K8s có? Cả ba không thì ECS.",
          why: "Đừng dừng ở “tuỳ”. Đây là ba lý do duy nhất khiến Kubernetes đáng tiền: kỹ năng sẵn, portability, hệ sinh thái.",
        },
        {
          t: "**Image giống hệt nhau**: bắt đầu ECS rồi chuyển EKS khi cần là hướng an toàn.",
          why: "Cả hai chạy OCI image chuẩn, chỉ viết lại cấu hình triển khai (task definition sang manifest).",
        },
        {
          t: "**Chi phí** — quy mô nhỏ thì ECS rẻ hơn; quy mô lớn thì EKS có thể rẻ hơn.",
          why: "EKS rẻ hơn nhờ bin packing và Spot, nhưng phải tính cả chi phí con người. Lương một kỹ sư platform vẫn có thể lớn hơn khoản tiết kiệm compute.",
        },
      ],
    },
  ],
  tips: [
    "Trong system design, “container service trên ECS/EKS” thường chỉ cần một dòng; đi sâu khi được hỏi về hạ tầng.",
    {
      t: "Tách 2 quyết định: orchestrator (ECS/EKS) và compute (Fargate/EC2).",
      why: "Cả hai orchestrator đều chạy trên Fargate và EC2. Gộp chung dễ ra lập luận sai kiểu “chọn EKS vì cần GPU”.",
    },
  ],
  cards: [
    [
      "3 câu hỏi để chọn giữa ECS và EKS?",
      "Team quen Kubernetes? Cần chạy ngoài AWS? Cần công cụ chỉ K8s có (Helm, operator, ArgoCD, KEDA)? Cả ba không thì ECS.",
    ],
    [
      "Fargate có phải là lựa chọn thay cho ECS/EKS không?",
      "Không. Fargate là kiểu compute, dùng được cho cả ECS và EKS.",
    ],
    [
      "Vì sao ECS ít tốn công vận hành hơn EKS?",
      "Không có version cluster phải nâng, không add-on, không RBAC/CRD; networking và load balancer tích hợp sẵn.",
    ],
  ],
});
