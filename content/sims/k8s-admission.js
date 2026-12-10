BK.sim({
  id: "k8s-admission",
  title: "Admission control: kubectl apply đi qua mutating, CEL policy, validating webhook rồi mới vào etcd",
  topics: ["k8s-admission-policy"],
  scenario: "Team áp Deployment `web` với 8 replica vào namespace `environment: test`; xem từng chặng admission làm gì, và chuyện gì xảy ra khi webhook của policy engine chết.",
  context: "API server xử lý theo thứ tự: authn (xác thực người gọi), authz (kiểm quyền, thường bằng RBAC), **mutating** admission, kiểm schema, **ValidatingAdmissionPolicy** (CEL, chạy ngay trong API server), **validating webhook**, rồi lưu etcd. Bất kỳ chặng nào từ chối là hỏng cả request (https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/). Luật ví dụ lấy từ tài liệu Kubernetes: namespace test tối đa 5 replica.",
  nodes: [
    { id: "kubectl", x: 65, y: 150, label: "kubectl", w: 100 },
    { id: "apis", x: 430, y: 150, label: "API server", w: 150, s: "authn · authz · CEL" },
    { id: "mut", x: 690, y: 50, label: "Mutating webhook", w: 160, s: "chèn label mặc định" },
    { id: "val", x: 690, y: 250, label: "Kyverno (validating)", w: 170, s: "image từ registry nội bộ" },
    { id: "etcd", x: 430, y: 280, label: "etcd" },
  ],
  h: 330,
  variants: [
    {
      name: "Bị CEL policy chặn",
      steps: [
        {
          note: "`kubectl apply` gửi Deployment `web` (8 replica); API server xác thực và RBAC cho phép.",
          msgs: [["kubectl", "apis", "create Deployment web · replicas 8"]],
          set: { apis: "authn ✓ · authz ✓" },
          detail: "Request chưa xác thực hoặc RBAC từ chối thì không bao giờ tới admission.",
        },
        {
          note: "**Mutating webhook** gắn label `owner` mặc định vào object.",
          msgs: [["apis", "mut", "AdmissionReview"], ["mut", "apis", "patch: + label owner", "ok"]],
          detail: "Webhook có `reinvocationPolicy: IfNeeded` có thể bị gọi lại khi một plugin mutating chạy sau sửa object, nên webhook phải idempotent: gọi lại nhiều lần vẫn cho cùng kết quả.",
        },
        {
          note: "**ValidatingAdmissionPolicy** chạy CEL `replicas <= 5` cho namespace test: 8 > 5, **từ chối**.",
          msgs: [["apis", "kubectl", "denied: replicas phải ≤ 5", "err"]],
          set: { apis: "CEL: replicas 8 > 5 ✗" },
          bad: ["apis"],
          detail: "CEL chạy ngay trong API server, không gọi ra ngoài, nên không có rủi ro mạng hay timeout. Binding dùng `validationActions: [Deny]`; chạy thử trước bằng `[Warn, Audit]`.",
        },
        {
          note: "Lần apply đầu không ghi gì vào etcd; người dùng sửa còn 4 replica, apply lại và object được lưu.",
          msgs: [["kubectl", "apis", "replicas 4"], ["apis", "val", "AdmissionReview"], ["val", "apis", "allowed", "ok"], ["apis", "etcd", "lưu Deployment web", "ok"]],
          set: { apis: "CEL ✓ · webhook ✓" },
          good: ["etcd"],
          lesson: "Luật bắt buộc đặt ở validating (CEL hoặc webhook) vì chỉ ở đó object đã qua mọi mutation; một chặng từ chối là cả request không được lưu.",
        },
      ],
    },
    {
      name: "Webhook chết, failurePolicy: Fail",
      steps: [
        {
          note: "Mọi pod Kyverno đang restart; một request apply hợp lệ (4 replica) tới API server.",
          msgs: [["kubectl", "apis", "create Deployment web · replicas 4"], ["apis", "mut", "AdmissionReview"], ["mut", "apis", "patch", "ok"]],
          set: { val: "💥 không phản hồi" },
          bad: ["val"],
        },
        {
          note: "API server gọi validating webhook và chờ tới `timeoutSeconds` (mặc định 10 giây).",
          msgs: [["apis", "val", "AdmissionReview", "err"]],
          set: { apis: "chờ webhook… 10s" },
          detail: "`timeoutSeconds` nằm trong 1–30 giây. Trong lúc webhook không phản hồi, mỗi request ghi khớp luật của webhook đều phải chờ hết khoảng này rồi mới bị xử lý theo `failurePolicy`.",
        },
        {
          note: "`failurePolicy` mặc định **`Fail`**: request hợp lệ vẫn bị **từ chối**.",
          msgs: [["apis", "kubectl", "failed calling webhook", "err"]],
          bad: ["kubectl", "apis"],
          detail: "Webhook chết thì mọi lệnh ghi khớp luật bị chặn, kể cả deploy bản sửa lỗi. Chạy policy engine nhiều replica sau Service, timeout nhỏ, và loại namespace hệ thống khỏi phạm vi webhook.",
          lesson: "Validating webhook nằm trên đường ghi của cả cluster: `Fail` giữ luật chặt nhưng biến sự cố của webhook thành sự cố deploy, nên webhook phải được vận hành như service production.",
        },
      ],
    },
  ],
});
