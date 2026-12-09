BK.topic({
  id: "k8s-security",
  track: "cloud",
  section: "cloud-k8s",
  title: "Kubernetes Security",
  goal: "Siết pod, mạng và quyền workload thành nhiều lớp để một container bị chiếm không lan rộng",
  needs: ["k8s-core"],
  tldr: {
    t: "Bảo mật container là **nhiều lớp**: pod chạy non-root và bỏ capability, mạng mặc định chặn, mỗi workload một identity nhỏ, secret chỉ vào lúc chạy. Một lớp hỏng thì lớp sau vẫn chặn.",
    why: "Mặc định Kubernetes mở: pod nói chuyện được với mọi pod và chạy với quyền rộng hơn cần thiết (https://kubernetes.io/docs/concepts/services-networking/network-policies/). Hardening là thu hẹp từng mặc định đó.",
  },
  story: {
    problem: "Pod dính lỗ hổng mà chạy root, gọi được mọi pod và giữ credential rộng thì kẻ tấn công đi khắp hệ thống.",
    idea: "Giới hạn ba thứ độc lập: container làm được gì trên node, gọi được ai trên mạng, và cầm quyền gì với dịch vụ khác.",
    tradeoff: "Mỗi lớp thêm cấu hình và dễ làm app lỗi lúc đầu, nên bật dần bằng chế độ warn trước khi enforce.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-security-layers.svg",
      caption: "Một pod bị chiếm và bốn hướng lan: mỗi hướng bị một lớp riêng chặn, gồm securityContext, NetworkPolicy, IAM role theo ServiceAccount và secret chỉ vào lúc chạy.",
      source: "https://kubernetes.io/docs/concepts/security/pod-security-standards/",
    },
  ],
  table: {
    head: ["Cấu hình", "Tác dụng", "Có trong Restricted?"],
    rows: [
      {
        cells: ["`runAsNonRoot: true`", "Kubelet không chạy container có UID 0", "Có"],
        why: "Root trong container vẫn là UID 0 trên node, nên lỗ hổng thoát container nguy hiểm hơn nhiều. Image phải đặt `USER` số khác 0 hoặc pod đặt `runAsUser`.",
      },
      {
        cells: ["`allowPrivilegeEscalation: false`", "Tiến trình không lấy thêm quyền, ví dụ qua setuid", "Có"],
        why: "Cờ này đặt `no_new_privs` cho tiến trình (https://kubernetes.io/docs/tasks/configure-pod-container/security-context/). Mặc định là `true` nếu không khai báo, nên phải đặt tường minh.",
      },
      {
        cells: ["`capabilities.drop: [\"ALL\"]`", "Bỏ mọi Linux capability, chỉ thêm lại thứ cần", "Có"],
        why: "Restricted chỉ cho thêm lại `NET_BIND_SERVICE` (https://kubernetes.io/docs/concepts/security/pod-security-standards/).",
      },
      {
        cells: ["`seccompProfile: RuntimeDefault`", "Chặn các syscall nguy hiểm theo profile mặc định của runtime", "Có"],
      },
      {
        cells: ["`readOnlyRootFilesystem: true`", "Root filesystem chỉ đọc, ghi phải qua volume như `emptyDir`", "Không"],
        why: "Đây là khuyến nghị hardening chứ không phải yêu cầu của Restricted. Ghi file tạm thì mount `emptyDir` vào `/tmp`; app ghi lung tung vào root filesystem sẽ lỗi.",
      },
    ],
  },
  sections: [
    {
      title: "Pod Security Standards",
      intro: "Ba profile chuẩn do Kubernetes định nghĩa, áp theo namespace.",
      table: {
        head: ["Profile", "Ý nghĩa", "Dùng cho"],
        rows: [
          {
            cells: ["Privileged", "Không giới hạn, cho phép leo quyền đã biết", "Workload hệ thống đáng tin"],
          },
          {
            cells: ["Baseline", "Chặn leo quyền đã biết, cho phép cấu hình pod mặc định", "Mặc định tối thiểu cho app thường"],
            why: "Baseline cấm `hostNetwork`, `hostPID`, `hostIPC`, container `privileged` và volume `hostPath` (https://kubernetes.io/docs/concepts/security/pod-security-standards/).",
          },
          {
            cells: ["Restricted", "Theo thực hành hardening hiện hành: non-root, drop ALL, seccomp", "App mới, workload không cần quyền đặc biệt"],
          },
        ],
      },
      points: [
        {
          t: "**Pod Security Admission** áp profile bằng label trên namespace, với ba mode: `enforce` từ chối pod, `audit` ghi log, `warn` cảnh báo.",
          why: "Label có dạng `pod-security.kubernetes.io/<mode>: <level>`; tính năng stable từ Kubernetes 1.25 và thay PodSecurityPolicy (https://kubernetes.io/docs/concepts/security/pod-security-admission/). Mỗi mode đặt level riêng được, nên có thể `enforce: baseline` đồng thời `warn: restricted`. Xem Admission Policy trên Kubernetes.",
        },
        "Rollout an toàn: `warn` và `audit` trước, sửa pod vi phạm, rồi mới `enforce`.",
      ],
    },
    {
      title: "Phân đoạn mạng",
      intro: "Lớp mạng của cloud và lớp mạng của cluster bổ sung nhau.",
      table: {
        head: ["Lớp", "Làm gì", "Ở đâu"],
        rows: [
          {
            cells: ["Subnet theo tầng", "Public chỉ cho load balancer; app và database ở subnet private", "VPC"],
            why: "Không workload hay database nào có IP public; traffic vào đi qua load balancer, CDN hoặc API gateway có WAF. Bố cục subnet chi tiết xem Mạng VPC và chi phí.",
          },
          {
            cells: ["Security group nối chuỗi", "Tầng sau chỉ nhận traffic từ security group của tầng trước", "VPC"],
            why: "Quy tắc tham chiếu security group thay vì dải IP, nên không cần `0.0.0.0/0` ở subnet private và không phải sửa khi IP đổi.",
          },
          {
            cells: ["`NetworkPolicy`", "Giới hạn pod nào gọi pod nào bằng label", "Cluster"],
            why: "Pod mặc định không bị cô lập; một policy chọn pod mới cô lập pod đó theo hướng đã khai (https://kubernetes.io/docs/concepts/services-networking/network-policies/). Policy chỉ có tác dụng khi CNI hỗ trợ, và các policy cộng dồn nhau, không có luật cấm.",
          },
          {
            cells: ["Security group cho pod", "Gắn security group của VPC thẳng cho từng pod", "EKS"],
            why: "Hợp khi pod cần vào database qua đúng luật security group đã có. Chỉ chạy trên một số instance Nitro, không dùng cho họ `t`, và có thể làm pod khởi động chậm (https://docs.aws.amazon.com/eks/latest/userguide/security-groups-for-pods.html).",
          },
        ],
      },
      points: [
        {
          t: "Mẫu cơ bản: một `NetworkPolicy` default-deny ingress cho cả namespace, rồi mở từng đường cần thiết.",
          why: "`podSelector: {}` chọn mọi pod trong namespace, và `policyTypes: [Ingress]` không kèm rule nào nghĩa là chặn toàn bộ traffic vào. Nếu cũng chặn egress thì phải mở rõ cổng DNS, nếu không pod không phân giải được tên.",
        },
      ],
    },
    {
      title: "Quyền và secret của workload",
      table: {
        head: ["Vai trò", "Dùng để", "Nguyên tắc"],
        rows: [
          {
            cells: ["Quyền hạ tầng", "Kéo image, đọc secret để khởi động", "Tách khỏi quyền ứng dụng"],
            why: "Trên ECS đây là task execution role; trên Kubernetes tương ứng là quyền của node hoặc kubelet. Ứng dụng không nên thừa hưởng nó.",
          },
          {
            cells: ["Quyền ứng dụng", "Code gọi SQS, S3, DynamoDB lúc chạy", "Một identity nhỏ cho mỗi workload"],
            why: "Trên EKS gắn IAM role cho ServiceAccount qua Pod Identity hoặc IRSA; pod nhận credential tạm (https://docs.aws.amazon.com/eks/latest/userguide/pod-identities.html). Role chỉ liệt kê đúng resource cần, không dùng `Action: *` hay `Resource: *`.",
          },
          {
            cells: ["Quyền CI deploy", "Pipeline đẩy image và cập nhật hạ tầng", "OIDC, không access key tĩnh"],
            why: "Trust policy kiểm `aud` và `sub` của token OIDC nên chỉ đúng repo mới assume được role (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_providers_oidc.html).",
          },
        ],
      },
      points: [
        {
          t: "**Secret** nằm trong secret manager, vào container lúc chạy; không ở Git, Dockerfile hay file `.env`.",
          why: "Cách đưa secret từ store vào pod và xoay vòng không restart tay có topic riêng. Xem Kubernetes Secrets: ESO & CSI Driver.",
        },
        {
          t: "**Quét cấu hình** Dockerfile, Terraform và manifest Kubernetes để bắt pod chạy root hay thiếu `securityContext` trước khi apply.",
          why: "Scanner như Trivy có check cấu hình sai (`misconfig`) cho cả ba loại file (https://trivy.dev/docs/latest/scanner/misconfiguration/). Quét CVE trong image xem Build, tag, push, deploy.",
        },
      ],
    },
  ],
  tips: [
    { t: "Hỏi bảo mật Kubernetes thì đi ba lớp: pod làm gì trên node, mạng cho gọi ai, workload cầm quyền gì.", why: "Hướng dẫn hardening Kubernetes của NSA/CISA cũng có mục Kubernetes Pod security và Network separation and hardening (https://kubernetes.io/blog/2021/10/05/nsa-cisa-kubernetes-hardening-guidance/). Phần PodSecurityPolicy trong đó đã lỗi thời, nay dùng Pod Security Admission." },
  ],
  cards: [
    ["Restricted profile đòi những gì ở container?", "Chạy non-root, `allowPrivilegeEscalation: false`, drop ALL capability và seccomp `RuntimeDefault`. Root filesystem chỉ đọc không bắt buộc."],
    ["Vì sao cần `NetworkPolicy` default-deny?", "Pod mặc định gọi được mọi pod. Default-deny đảo mặc định, rồi mở từng đường cần, và chỉ có tác dụng khi CNI hỗ trợ policy."],
    ["Pod cần gọi S3 thì cấp quyền thế nào?", "Gắn IAM role tối thiểu cho ServiceAccount qua Pod Identity hoặc IRSA. Pod nhận credential tạm, không có access key trong code."],
  ],
});
