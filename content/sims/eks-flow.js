BK.sim({
  id: "eks-flow",
  title: "EKS: deploy, scale 2 lớp và Pod Identity",
  topics: ["eks", "k8s-ingress-gateway"],
  scenario: "Deployment `web` chạy trên 2 node EC2; ingress là ALB qua AWS Load Balancer Controller.",
  context: "Mọi thay đổi trên EKS là ghi object vào API server, rồi các controller làm cụm khớp với object đó. Theo dõi chữ dưới API server và dưới từng node: khác ECS trên Fargate, scale có **hai lớp** là số pod và số node.",
  h: 360,
  nodes: [
    { id: "dev", x: 90, y: 60, label: "ArgoCD / kubectl", w: 150 },
    { id: "api", x: 250, y: 170, label: "EKS control plane", w: 170, s: "API server · etcd · scheduler" },
    { id: "karp", x: 90, y: 300, label: "Karpenter" },
    { id: "n1", x: 560, y: 60, label: "Node A (EC2)", s: "pod v1 ×2" },
    { id: "n2", x: 560, y: 180, label: "Node B (EC2)", s: "pod v1 ×2" },
    { id: "n3", x: 560, y: 300, label: "Node C", s: "(chưa có)" },
    { id: "alb", x: 720, y: 200, label: "ALB", w: 120, s: "targets: pod IP" },
  ],
  links: [
    ["dev", "api"],
    ["api", "n1"],
    ["api", "n2"],
    ["api", "n3"],
    ["karp", "api"],
    ["karp", "n3"],
    ["n1", "alb"],
    ["n2", "alb"],
    ["n3", "alb"],
  ],
  variants: [
    {
      name: "Rolling deploy",
      steps: [
        {
          note: "ArgoCD (GitOps) apply Deployment `web` image `v2` lên **API server**, lưu vào etcd.",
          msgs: [["dev", "api", "apply Deployment web:v2"]],
          set: { api: "Deployment web · ReplicaSet v2" },
          detail: "Deployment controller thấy pod template đổi nên tạo ReplicaSet v2 và giữ v1 để scale dần về 0. Git là source of truth: ai `kubectl edit` tay thì ArgoCD kéo về bản trong Git, rollback là revert commit.",
        },
        {
          note: "Scheduler chọn node theo **resource requests**; kubelet trên Node A kéo image và chạy pod.",
          msgs: [["api", "n1", "bind pod web-v2"]],
          set: { n1: "pod v1 ×2 + v2 (starting)" },
          detail: "Scheduler lọc node theo requests chứ không theo mức dùng thực tế. Request quá thấp thì pod nhồi một node và tranh CPU/RAM; quá cao thì node trống mà pod vẫn không xếp được.",
        },
        {
          note: "**VPC CNI** cấp cho pod một IP thật trong VPC; readiness probe pass.",
          set: { n1: "v2 · 10.0.12.44 · Ready" },
          good: ["n1"],
          detail: "ALB gọi thẳng IP pod (`10.0.12.44`), không qua overlay hay NAT; đổi lại số pod mỗi node bị giới hạn bởi số ENI × IP của instance type (bật prefix delegation để nới). Readiness pass thì pod vào EndpointSlice; fail liveness thì kubelet restart container.",
        },
        {
          note: "**AWS Load Balancer Controller** thấy endpoint mới và đăng ký IP pod vào ALB.",
          msgs: [["api", "alb", "endpoint 10.0.12.44"], ["alb", "n1", "health check", "ok"]],
          detail: "Controller watch EndpointSlice rồi gọi ELB API (target type `ip`); mũi tên vẽ từ API server sang ALB nhưng thực chất controller đứng giữa. Bật **pod readiness gate** để pod chỉ Ready khi ALB thấy target healthy, tránh rút pod cũ quá sớm.",
        },
        {
          note: "ReplicaSet cũ giảm dần theo `maxSurge` / `maxUnavailable` tới khi tất cả là v2.",
          msgs: [["api", "n2", "terminate pod v1", "warn"]],
          set: { n2: "pod v2 ×2 · Ready", n1: "pod v2 ×2 · Ready" },
          lesson: "Rolling deploy giống ECS, nhưng GitOps, CNI và ingress controller là add-on bạn tự cài và nâng cấp.",
          detail: "`maxSurge` và `maxUnavailable` mặc định 25%; pod v1 nhận `SIGTERM`, chờ `terminationGracePeriodSeconds` 30 giây rồi `SIGKILL`. Thêm `preStop` sleep vài giây để ALB kịp deregister trước khi app đóng.",
        },
      ],
    },
    {
      name: "Scale: HPA + Karpenter",
      steps: [
        {
          note: "Tải tăng: **HPA** thấy CPU 85%, vượt target 60%, tăng replicas 4 → 6.",
          set: { api: "HPA: replicas 4 → 6", n1: "CPU 90% · đầy", n2: "CPU 88% · đầy" },
          bad: ["n1", "n2"],
          detail: "HPA tính `desiredReplicas = ceil(currentReplicas × current/target)` = `ceil(4 × 85/60)` = `ceil(5,67)` = **6** (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). HPA tính CPU theo % **requests**, không đặt request thì HPA không chạy.",
        },
        {
          note: "Không node nào đủ chỗ nên 2 pod mới nằm **Pending**.",
          set: { api: "2 pod Pending" },
          detail: "Event `FailedScheduling: Insufficient cpu`: HPA chỉ thêm pod, không biết gì về máy. Trong lúc đó 4 pod cũ gánh tải ở CPU ~90%; không có node autoscaler thì pod Pending mãi.",
        },
        {
          note: "**Karpenter** thấy pod Pending, chọn instance vừa khít (có thể Spot) và tạo node trong khoảng một phút.",
          msgs: [["karp", "api", "watch Pending pods"], ["karp", "n3", "launch c7g.xlarge (Spot)"]],
          set: { n3: "Node C · Ready" },
          detail: "Karpenter gọi thẳng EC2 Fleet API (không qua ASG như Cluster Autoscaler) để bật `c7g.xlarge` Spot. `c7g` là **arm64** nên image phải multi-arch; Spot có thể bị thu hồi với 2 phút báo trước.",
        },
        {
          note: "Scheduler xếp pod lên node mới; ALB nhận thêm target.",
          msgs: [["api", "n3", "bind 2 pods"], ["n3", "alb", "2 pod IP", "ok"]],
          set: { n3: "pod v2 ×2 · Ready", api: "6/6 Ready", n1: "CPU 57%", n2: "CPU 56%" },
          good: ["n3"],
          lesson: "EKS scale hai lớp: HPA cho pod, Karpenter cho node; ECS + Fargate chỉ cần lớp thứ nhất.",
          detail: "6 pod chia cùng tải (4 × 85% ≈ 6 × 57%), CPU về dưới target 60% của HPA. Khi tải giảm, HPA chờ 5 phút stabilization rồi giảm pod, sau đó Karpenter **consolidation** xoá node thừa.",
        },
      ],
    },
    {
      name: "Pod gọi S3 (Pod Identity)",
      steps: [
        {
          note: "Pod cần đọc S3: gắn **IAM role vào ServiceAccount** `web-sa` qua EKS Pod Identity thay vì đặt access key trong code.",
          set: { n1: "pod web · SA web-sa → role s3-read" },
          detail: "Key tĩnh không hết hạn, lộ một lần là lộ mãi. Role `s3-read` tin principal `pods.eks.amazonaws.com`, association nối nó với `web-sa`, EKS inject credential endpoint vào pod và SDK tự dùng mà không đổi code.",
        },
        {
          note: "SDK trong pod xin credential tạm qua Pod Identity Agent trên node.",
          msgs: [["n1", "api", "AssumeRoleForPodIdentity"], ["api", "n1", "credential tạm", "ok"]],
          good: ["n1"],
          detail: "SDK gọi **Pod Identity Agent** (DaemonSet, `169.254.170.23`), agent gọi `AssumeRoleForPodIdentity` của **EKS Auth** (AWS API, không phải Kubernetes API server như animation gợi ý) (https://docs.aws.amazon.com/eks/latest/userguide/pod-id-how-it-works.html). Credential tạm được cache và refresh; lộ thì thiệt hại giới hạn trong thời gian sống ngắn.",
        },
        {
          note: "Pod khác trên cùng node không dùng được role này vì quyền gắn theo ServiceAccount.",
          set: { n2: "pod khác · không có quyền S3" },
          lesson: "ECS dùng task role, EKS dùng Pod Identity (hoặc IRSA): cả hai cấp credential tạm theo workload.",
          detail: "Instance role của node thì mọi pod đều thừa hưởng; đặt `HttpPutResponseHopLimit=1` để chặn pod lấy nó qua IMDS. Ranh giới thật là ai được chỉ định `web-sa` trong namespace.",
        },
      ],
    },
  ],
});
