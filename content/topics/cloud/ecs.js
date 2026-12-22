BK.topic({
  id: "ecs",
  track: "cloud",
  section: "cloud-containers",
  title: "ECS chuyên sâu",
  goal: "Triển khai, scale và tự phục hồi service trên ECS",
  needs: ["lb-gateway-cdn", "container-basics"],
  tldr: {
    t: "ECS là orchestrator **riêng của AWS**, control plane **không tính phí**. Chạy trên Fargate, EC2 hoặc ECS Managed Instances.",
    why: "ECS là dịch vụ đa tenant do AWS vận hành, nên bạn chỉ trả compute. Tích hợp sâu IAM, ALB, CloudWatch có sẵn, nhưng cũng khoá bạn vào AWS. ECS Managed Instances là EC2 do AWS chọn, vá và thay sau 14 ngày (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/ManagedInstances.html).",
  },
  story: {
    problem: "`docker run` trên EC2: container chết không ai bật lại, deploy phải SSH từng máy.",
    idea: "Khai báo trạng thái mong muốn (image, N bản, ALB), AWS liên tục so với thực tế rồi sửa lệch.",
    tradeoff: "API riêng của AWS, rời đi phải viết lại cấu hình; không có Helm hay operator.",
  },
  sections: [
    {
      title: "Khái niệm cốt lõi",
      table: {
        head: ["Khái niệm", "Là gì", "So với Kubernetes"],
        rows: [
          {
            cells: [
              "Cluster",
              "Nhóm logic chứa service và capacity",
              "Cluster, không có control plane trả phí",
            ],
            why: "Cluster chỉ là namespace logic trong control plane chung, nên tạo miễn phí và không có node master.",
          },
          {
            cells: [
              "Task Definition",
              "Image, CPU/RAM, port, secret, IAM role; có revision",
              "Pod spec",
            ],
            why: "Mỗi lần sửa tạo revision bất biến (`my-app:7`), nên rollback là trỏ service về revision cũ.",
          },
          {
            cells: ["Task", "Một bản đang chạy, 1 hoặc nhiều container", "Pod"],
            why: "Container cùng task đặt cùng chỗ, chung network (sidecar log, proxy). Task chết không tự sống lại; việc đó do Service lo.",
          },
          {
            cells: ["Service", "Giữ N task, gắn ALB, rolling deploy, scaling", "Deployment + Service"],
            why: "Scheduler liên tục so số task chạy với `desiredCount`, thiếu thì bù. Nó cũng đăng ký task vào target group của ALB.",
          },
          {
            cells: [
              "Capacity provider",
              "Chạy ở Fargate, Fargate Spot hoặc EC2 ASG",
              "Node group / Karpenter",
            ],
            why: "Fargate Spot chạy trên năng lực dư nên có thể bị thu hồi, chỉ hợp task chịu được gián đoạn (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/fargate-capacity-providers.html). Trộn tỉ lệ bằng base và weight.",
          },
          {
            cells: [
              "Task role, Execution role",
              "Task role cho **app**; execution role cho **ECS**",
              "ServiceAccount + Pod Identity",
            ],
            why: "**Execution role**: agent ECS kéo image từ ECR, đọc Secrets Manager, ghi log trước khi app chạy. **Task role**: credential app dùng khi gọi S3.",
          },
        ],
      },
    },
    {
      title: "Fargate hay EC2?",
      table: {
        head: ["", "Fargate", "EC2"],
        rows: [
          {
            cells: ["Quản máy chủ", "Không, mỗi task một micro-VM", "Có: ASG, AMI, vá OS"],
          },
          {
            cells: ["Tính tiền", "Theo vCPU/RAM task mỗi giây", "Theo instance, kể cả phần trống"],
            why: "EC2 dùng 40% vẫn trả cả instance, nên chỉ rẻ hơn khi bin packing tốt và dùng Reserved/Savings Plan.",
          },
          {
            cells: [
              "Giới hạn",
              "Không GPU, không daemon host, khởi động chậm",
              "GPU, instance đặc thù, daemon, Reserved/Spot",
            ],
            why: "Mỗi task Fargate có môi trường riêng nên phải kéo image, không dùng được image đã cache trên host như EC2; image càng lớn thì khởi động càng chậm. Daemon host phải chuyển thành sidecar trong task.",
          },
          {
            cells: [
              "Chọn khi",
              "Mặc định cho web/API, team nhỏ",
              "Tải lớn ổn định, GPU, host đặc biệt",
            ],
            why: "Tải lớn và ổn định thì phần trả thêm cho Fargate đủ lớn để EC2 + Reserved đáng công vận hành.",
          },
        ],
      },
    },
    {
      title: "Networking, deploy, scaling",
      points: [
        {
          t: "**awsvpc mode**: mỗi task có ENI, IP riêng, security group riêng. ALB dùng target type `ip`.",
          why: "Không còn port mapping qua host, nên ALB đăng ký thẳng IP task.",
        },
        {
          t: "**Service discovery**: Service Connect hoặc Cloud Map cho service gọi nhau bằng tên.",
          why: "IP task đổi mỗi lần khởi động. Cloud Map đăng ký DNS name; Service Connect thêm proxy sidecar lo retry và metric.",
        },
        {
          t: "**Rolling deploy**: `minimumHealthyPercent` / `maximumPercent` điều khiển tốc độ; **deployment circuit breaker** tự rollback. Blue/green có sẵn hoặc qua CodeDeploy.",
          why: "`minimumHealthyPercent: 50` cho tắt nửa task cũ trước, `maximumPercent: 200` cho chạy gấp đôi khi deploy. Circuit breaker đếm task mới không healthy rồi rollback.",
        },
        {
          t: "**Dừng task êm**: ECS gửi `SIGTERM`, chờ `stopTimeout` (mặc định 30 giây, tối đa 120 giây) rồi mới `SIGKILL`.",
          why: "App phải bắt `SIGTERM` để làm xong request dở và đóng kết nối trong khoảng chờ này; không bắt thì bị kill giữa chừng mỗi lần deploy hay scale in (https://docs.aws.amazon.com/AmazonECS/latest/APIReference/API_StopTask.html, https://docs.aws.amazon.com/AmazonECS/latest/developerguide/task_definition_parameters.html).",
        },
        {
          t: "**Service Auto Scaling**: target tracking theo CPU, RAM hoặc request trên ALB; scheduled scaling cho cao điểm biết trước.",
          why: "Application Auto Scaling chỉnh `desiredCount` để giữ metric quanh mục tiêu (ví dụ CPU 60%). Scale theo metric luôn trễ vài phút nên cao điểm biết trước thì tăng sẵn.",
        },
        {
          t: "**Trên EC2** còn phải scale máy: managed scaling của capacity provider cho ASG tự thêm instance.",
          why: "Managed scaling bật thì ECS tự scale ASG theo lượng task đang chờ chỗ. Không có nó, instance hết chỗ thì task kẹt ở PROVISIONING.",
        },
        {
          t: "**Quan sát**: log qua `awslogs` hoặc FireLens; metric qua Container Insights.",
          why: "`awslogs` đẩy stdout/stderr vào CloudWatch Logs; FireLens dùng Fluent Bit sidecar để route sang nơi khác.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "ECS không có version cluster để nâng cấp, lý do lớn khiến nó ít tốn công vận hành.",
      why: "AWS cập nhật control plane trong suốt; chỉ phải cập nhật ECS agent/AMI nếu chạy EC2.",
    },
  ],
  cards: [
    [
      "Task role khác execution role thế nào?",
      "Task role: quyền cho code trong container gọi AWS (S3, DynamoDB). Execution role: quyền cho ECS agent kéo image, đọc secret, ghi log.",
    ],
    [
      "Khi nào chọn ECS trên EC2 thay vì Fargate?",
      "Cần GPU, instance đặc thù, daemon trên host; hoặc tải lớn ổn định muốn tối ưu bằng Reserved/Spot và bin packing.",
    ],
    [
      "ECS tự xử lý thế nào khi một task chết?",
      "Scheduler thấy running < desired count, ALB rút task khỏi target group, ECS khởi động task thay thế.",
    ],
  ],
});
