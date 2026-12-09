BK.topic({
  id: "deploy-warmup-cold-start",
  track: "sd",
  section: "sd-core",
  title: "Warm-up & Cold Start khi Deploy",
  goal: "Làm ấm instance mới trước khi nhận traffic, tăng tải dần và rollout theo tốc độ ấm lên",
  needs: ["deployment-safety", "k8s-operations"],
  tldr: {
    t: "Instance vừa start còn **lạnh**: JIT chưa biên dịch code nóng, pool và cache rỗng. **Làm ấm trước khi báo ready**, **tăng traffic dần** ở load balancer, rollout đợt kế khi đợt trước đã ấm.",
    why: "JVM dành giai đoạn đầu để thu profile; trong lúc đó app chạy chậm hơn tới khi JIT biên dịch xong method nóng (https://openjdk.org/jeps/515). Cho instance lạnh nhận đủ phần traffic ngay thì p99 tăng vọt; rollout nhiều instance cùng lúc thì cả fleet cùng chậm và dồn tải xuống dependency.",
  },
  story: {
    problem: "Deploy xong, p99 vọt gấp mấy lần trong vài phút đầu và DB bị dồn query dù code mới không đổi gì về hiệu năng.",
    idea: "Chỉ báo ready sau khi tự chạy request mẫu, rồi cho load balancer tăng phần traffic của instance mới từ từ.",
    tradeoff: "Rollout chậm hơn, cần capacity dư trong lúc chờ ấm, và request mẫu phải không gây side effect.",
  },
  diagrams: [
    {
      src: "content/svg/deploy-warmup-cold-start-ramp.svg",
      caption: "Instance mới tự làm ấm khi readiness còn fail, rồi load balancer tăng phần traffic dần; đủ `minReadySeconds` mới tính là available.",
      source: "https://kubernetes.io/docs/concepts/workloads/controllers/deployment/",
    },
  ],
  sections: [
    {
      title: "Instance mới lạnh ở đâu",
      table: {
        head: ["Phần lạnh", "Biểu hiện", "Làm ấm"],
        rows: [
          {
            cells: ["JIT của JVM", "Code chạy bằng interpreter tới khi method nóng được biên dịch", "Request mẫu trước khi ready; AOT cache có profile"],
            why: "Tiered compilation dùng client compiler để có code nhanh sớm rồi mới tối ưu sâu (https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html). JEP 515 (JDK 25) đưa profile từ lần chạy huấn luyện vào AOT cache để JIT biên dịch ngay lúc start (https://openjdk.org/jeps/515).",
          },
          {
            cells: ["Class loading và lazy init", "Request đầu tiên phải nạp class, khởi tạo singleton", "Khởi tạo hết trong startup thay vì lúc gọi đầu"],
            why: "JEP 483 (JDK 24) dời việc đọc, parse, load, link class sang lúc tạo AOT cache bằng `-XX:AOTMode=record` rồi `create`; lần chạy sau dùng `-XX:AOTCache`. Mọi lần chạy phải cùng JDK, kiến trúc CPU và OS (https://openjdk.org/jeps/483).",
          },
          {
            cells: ["Pool kết nối", "Request đầu chờ mở kết nối TCP, TLS tới DB và service khác", "Mở sẵn số kết nối tối thiểu khi start"],
            why: "Mỗi kết nối mới tốn handshake TCP và TLS trước khi gửi được query. Pool rỗng cộng một đợt request cùng lúc thì nhiều request cùng chờ handshake.",
          },
          {
            cells: ["Cache local", "Mọi request đều miss, dồn xuống DB", "Nạp key nóng trước, hoặc dùng cache ngoài"],
            why: "Bài caching của AWS gọi đây là cold start của cache in-memory: server mới có cache rỗng gây một đợt request dồn xuống dependency, nặng nhất khi deploy làm rỗng cache cả fleet (https://builder.aws.com/content/3K9TeXp6strMiJ4vhakpRD7BQWO/caching-challenges-and-strategies). Xem Cache warming & refresh-ahead.",
          },
        ],
      },
    },
    {
      title: "Một instance mới vào fleet",
      flow: true,
      points: [
        {
          t: "**Start và chờ startupProbe** — readiness, liveness chưa chạy trong lúc khởi động.",
          why: "Kubernetes không chạy liveness và readiness tới khi startup probe thành công; startup probe thất bại quá ngưỡng thì kubelet kill container (https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/). Đặt ngưỡng đủ dài cho cả phần warm-up.",
        },
        {
          t: "**Làm ấm khi readiness còn fail**: gọi request mẫu, mở pool, nạp key nóng.",
          why: "Spring Boot chỉ coi app ready sau khi các `ApplicationRunner` và `CommandLineRunner` chạy xong, nên đặt warm-up trong runner là giữ readiness tới khi ấm (https://docs.spring.io/spring-boot/reference/features/spring-application.html). Request mẫu chỉ nên là request đọc.",
        },
        {
          t: "**Readiness pass**: pod được thêm vào EndpointSlice và bắt đầu nhận traffic.",
          why: "Readiness chạy suốt vòng đời container; fail thì pod bị rút khỏi EndpointSlice của mọi Service nhưng không bị restart (https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/).",
        },
        {
          t: "**Load balancer tăng traffic dần** cho instance mới trong cửa sổ slow start.",
          why: "ALB tăng tuyến tính số request gửi tới target trong slow start rồi mới gửi đủ phần (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Envoy tăng weight theo `slow_start_window` và `aggression` (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/slow_start).",
        },
        {
          t: "**Giữ ready đủ `minReadySeconds`** thì mới tính là available, rollout mới thay đợt kế.",
          why: "`minReadySeconds` mặc định 0: pod available ngay khi ready. `maxSurge` và `maxUnavailable` mặc định 25% quyết định mỗi đợt thay bao nhiêu pod (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). Đặt `minReadySeconds` gần thời gian ấm để rollout không chạy nhanh hơn tốc độ ấm.",
        },
      ],
    },
    {
      title: "Bật slow start ở đâu",
      table: {
        head: ["Nơi", "Cấu hình", "Giới hạn"],
        rows: [
          {
            cells: ["AWS ALB", "`slow_start.duration_seconds` của target group, 0 là tắt", "Chỉ với round robin"],
            why: "Không bật được khi dùng least outstanding requests hay weighted random. Target đăng ký vào target group rỗng không vào slow start; cần ít nhất một target khoẻ ngoài slow start (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html).",
          },
          {
            cells: ["Envoy", "`slow_start_config`: `slow_start_window`, `aggression`, `min_weight_percent`", "Round robin, least request"],
            why: "`aggression` mặc định 1.0 là tăng tuyến tính; `min_weight_percent` mặc định 10% (https://www.envoyproxy.io/docs/envoy/latest/api-v3/config/cluster/v3/cluster.proto). Có active health check thì host vào slow start khi chuyển từ unhealthy sang healthy; không có thì vào ngay khi gia nhập cluster (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/load_balancing/slow_start).",
          },
          {
            cells: ["EC2 Auto Scaling", "Default instance warmup của Auto Scaling group", "Chỉ ảnh hưởng metric scaling, không chia traffic"],
            why: "Instance mới chỉ góp vào metric tổng sau thời gian warmup, để scaling không phản ứng với CPU cao lúc khởi động. Mặc định không bật; AWS gợi ý bắt đầu từ 300 giây (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-default-instance-warmup.html). Xem EC2 Auto Scaling Group.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi làm ấm",
      points: [
        {
          t: "**Blue/green chuyển hết một lần**: cả fleet mới cùng lạnh và slow start không áp dụng.",
          why: "ALB không cho target vào slow start khi đăng ký vào target group rỗng, nên fleet mới nhận đủ traffic ngay (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html). Chuyển theo tỉ lệ bằng weighted target group, hoặc làm ấm fleet mới trước khi chuyển.",
        },
        {
          t: "**Warm-up dài mà startupProbe ngắn** thì pod bị kill giữa chừng và restart mãi.",
          why: "Startup probe thất bại quá `failureThreshold` thì kubelet kill container theo restart policy. Đặt `failureThreshold` × `periodSeconds` lớn hơn thời gian start cộng warm-up chậm nhất đo được.",
        },
        {
          t: "**Request mẫu có side effect** như ghi đơn, gửi email, tính phí sẽ chạy thật.",
          why: "Warm-up chạy trên code production với dependency thật. Dùng request đọc, user test riêng, hoặc endpoint warm-up chỉ chạm đường đọc.",
        },
        {
          t: "**Rollout cả fleet cùng lúc** làm rỗng cache local mọi nơi và dồn tải xuống DB.",
          why: "Cache miss đồng loạt có thể đẩy hệ vào trạng thái quá tải tự duy trì, kéo dài sau khi deploy xong. Xem Metastable Failures.",
        },
      ],
    },
    {
      title: "Deployment chờ instance ấm",
      intro: "Rolling update thêm 10% mỗi đợt, không rút pod cũ trước khi pod mới đã ready đủ 30 giây.",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: apps/v1",
          "kind: Deployment",
          "metadata:",
          "  name: api",
          "spec:",
          "  replicas: 10",
          ["  minReadySeconds: 30", "ready liên tục 30s mới tính available"],
          "  strategy:",
          "    type: RollingUpdate",
          "    rollingUpdate:",
          "      maxSurge: 10%",
          ["      maxUnavailable: 0", "giữ đủ capacity cũ trong lúc chờ"],
          "  selector:",
          "    matchLabels:",
          "      app: api",
          "  template:",
          "    metadata:",
          "      labels:",
          "        app: api",
          "    spec:",
          "      containers:",
          "      - name: api",
          "        image: example/api:2.0",
          "        ports:",
          "        - containerPort: 8080",
          "        startupProbe:",
          "          httpGet:",
          "            path: /healthz",
          "            port: 8080",
          "          periodSeconds: 5",
          ["          failureThreshold: 36", "tối đa 180s cho start và warm-up"],
          "        readinessProbe:",
          "          httpGet:",
          ["            path: /ready", "chỉ trả 200 sau khi warm-up xong"],
          "            port: 8080",
          "          periodSeconds: 5",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi \"p99 tăng sau mỗi lần deploy\": nói JIT, pool, cache lạnh, rồi nêu readiness chờ ấm, slow start và `minReadySeconds`.",
      why: "Câu trả lời chỉ có \"thêm instance\" bỏ sót nguyên nhân: instance thêm vào cũng lạnh. Người phỏng vấn muốn nghe cả cách đo thời gian ấm và cách rollout không nhanh hơn nó.",
    },
  ],
  cards: [
    [
      "Vì sao instance JVM mới chậm hơn instance đã chạy lâu dù cùng code?",
      "JVM chạy interpreter và thu profile lúc đầu; chỉ khi JIT biên dịch xong method nóng thì mới đạt tốc độ đỉnh.",
    ],
    [
      "Readiness probe và slow start bổ sung nhau thế nào?",
      "Readiness quyết định instance có nhận traffic chưa; slow start quyết định nhận bao nhiêu trong lúc đầu, tăng dần tới đủ phần.",
    ],
    [
      "Vì sao blue/green trên ALB không được slow start bảo vệ?",
      "Target đăng ký vào target group rỗng không vào slow start, nên cả fleet mới nhận đủ traffic ngay lúc chuyển.",
    ],
  ],
});
