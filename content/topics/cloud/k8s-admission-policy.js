BK.topic({
  id: "k8s-admission-policy",
  track: "cloud",
  section: "cloud-k8s",
  title: "Admission Policy trên Kubernetes",
  goal: "Chặn manifest sai lúc apply bằng ValidatingAdmissionPolicy, Kyverno hoặc Gatekeeper",
  needs: ["k8s-security", "k8s-operators"],
  tldr: {
    t: "**Admission control** chạy trong API server sau authn, authz và trước khi lưu: mutating sửa object, validating chặn object sai. Luật riêng của tổ chức viết bằng **ValidatingAdmissionPolicy** hoặc policy engine như Kyverno, Gatekeeper.",
    why: "Pod Security Admission chỉ có ba profile cố định, nên luật như “image phải lấy từ registry nội bộ” hay “Deployment phải có label `owner`” cần policy tự viết. Bất kỳ admission controller nào từ chối thì cả request bị từ chối (https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/). Xem Kubernetes Security.",
  },
  story: {
    problem: "Review YAML bằng mắt bỏ sót image `latest`, pod thiếu limits, Service `LoadBalancer` mở ra internet.",
    idea: "Viết luật thành code chạy trong API server, mọi `kubectl apply` hay pipeline GitOps đều phải qua.",
    tradeoff: "Policy engine nằm trên đường ghi của cả cluster: chậm hay sập là mọi deploy chậm hay bị chặn.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-admission-policy-pipeline.svg",
      caption: "Sáu chặng của một request ghi trong API server: mutating sửa object trước, các lớp validate chặn sau, chỉ object qua hết mới vào etcd.",
      source: "https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/",
    },
  ],
  sections: [
    {
      title: "Request đi qua admission",
      intro: "Thứ tự trong API server cho một request tạo hoặc sửa object; đọc object không đi qua admission.",
      flow: true,
      points: [
        {
          t: "**Authn và authz** — request đã xác thực và RBAC cho phép mới tới admission.",
        },
        {
          t: "**Mutating admission** — mutating webhook sửa object, ví dụ gắn giá trị mặc định hay chèn sidecar.",
          why: "Mutating webhook có `reinvocationPolicy: IfNeeded` có thể bị gọi lại khi webhook sau sửa object, nên phải idempotent (https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/). MutatingAdmissionPolicy làm việc này bằng CEL ngay trong API server, stable từ 1.36 (https://kubernetes.io/docs/reference/access-authn-authz/mutating-admission-policy/).",
        },
        {
          t: "**Kiểm schema** — API server validate object theo schema của kind đó.",
        },
        {
          t: "**ValidatingAdmissionPolicy** — biểu thức CEL chạy ngay trong API server, không gọi ra ngoài.",
          why: "CEL (Common Expression Language) là ngôn ngữ biểu thức nhỏ; tính năng stable từ 1.30 (https://kubernetes.io/docs/reference/access-authn-authz/validating-admission-policy/). Sơ đồ admission của tài liệu Kubernetes đặt bước này sau mutating webhook và trước validating webhook.",
        },
        {
          t: "**Validating webhook** — API server gọi HTTPS tới service ngoài như Kyverno, Gatekeeper; một bên từ chối là hỏng cả request.",
          why: "Validating chạy sau khi mọi mutation xong, nên luật bắt buộc đặt ở đây mới thấy trạng thái cuối của object. Đặt ở mutating webhook thì webhook sau vẫn có thể sửa lại object.",
        },
        {
          t: "**Lưu vào etcd** — object qua hết admission mới được ghi.",
        },
      ],
    },
    {
      title: "Chọn cơ chế viết policy",
      table: {
        head: ["Tiêu chí", "ValidatingAdmissionPolicy", "Kyverno", "OPA Gatekeeper"],
        rows: [
          {
            cells: ["Chạy ở đâu", "Trong API server, không cần cài thêm.", "Pod Kyverno, nhận webhook.", "Pod Gatekeeper, nhận webhook."],
            why: "Kyverno chạy như dynamic admission controller, nhận callback từ validating và mutating webhook (https://kyverno.io/docs/introduction/how-kyverno-works/). Gatekeeper cũng là webhook dựa trên OPA (Open Policy Agent).",
          },
          {
            cells: ["Ngôn ngữ", "CEL.", "YAML; các loại policy mới viết bằng CEL.", "Rego, hoặc CEL."],
            why: "Từ Kyverno v1.19, `ClusterPolicy` kiểu cũ bị deprecated và dự kiến gỡ ở v1.20; thay bằng ValidatingPolicy, MutatingPolicy, GeneratingPolicy, DeletingPolicy, ImageValidatingPolicy (https://kyverno.io/docs/guides/migration-to-cel/). ConstraintTemplate của Gatekeeper chứa code Rego hoặc CEL.",
          },
          {
            cells: ["Làm được", "Chỉ validate.", "Validate, mutate, generate, xoá, kiểm image.", "Validate và mutate."],
            why: "Gatekeeper mutate qua các CRD Assign, AssignMetadata, ModifySet, AssignImage (https://open-policy-agent.github.io/gatekeeper/website/docs/mutation). GeneratingPolicy của Kyverno tạo object kèm theo khi có object khớp luật.",
          },
          {
            cells: ["Object có sẵn", "Không xét, chỉ xét request mới.", "Background scan, ghi Policy Report.", "Audit định kỳ, ghi vào `status` của constraint."],
            why: "Gatekeeper audit mặc định mỗi 60 giây (https://open-policy-agent.github.io/gatekeeper/website/docs/audit). Audit bắt được object tạo trước khi có policy, thứ admission không bao giờ thấy lại nếu không ai sửa nó.",
          },
        ],
      },
    },
    {
      title: "Ba object của ValidatingAdmissionPolicy",
      table: {
        head: ["Object", "Vai trò"],
        rows: [
          {
            cells: ["ValidatingAdmissionPolicy", "Logic: khớp resource nào, biểu thức CEL nào, `failurePolicy` ra sao."],
            why: "`failurePolicy` quyết định khi CEL lỗi hay cấu hình sai: `Fail` từ chối request, `Ignore` cho qua. Không ghi thì xử lý như `Fail`.",
          },
          {
            cells: ["ValidatingAdmissionPolicyBinding", "Gắn policy vào phạm vi và chọn `validationActions`."],
            why: "`validationActions` gồm `Deny` (từ chối), `Warn` (cảnh báo cho client), `Audit` (ghi vào audit log); không dùng `Deny` cùng `Warn`. Policy không có binding thì không có tác dụng.",
          },
          {
            cells: ["Parameter resource (tuỳ chọn)", "ConfigMap hoặc custom resource chứa tham số cho policy."],
            why: "Policy khai `paramKind`, binding trỏ tới object tham số; một policy dùng lại cho nhiều mức, ví dụ giới hạn replica khác nhau cho từng môi trường.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: giới hạn replica ở namespace test",
      intro: "Lấy từ tài liệu Kubernetes; Deployment có quá 5 replica trong namespace mang label `environment: test` bị từ chối.",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: admissionregistration.k8s.io/v1",
          "kind: ValidatingAdmissionPolicy",
          "metadata:",
          "  name: \"demo-policy.example.com\"",
          "spec:",
          ["  failurePolicy: Fail", "CEL lỗi thì từ chối"],
          "  matchConstraints:",
          "    resourceRules:",
          "    - apiGroups:   [\"apps\"]",
          "      apiVersions: [\"v1\"]",
          "      operations:  [\"CREATE\", \"UPDATE\"]",
          "      resources:   [\"deployments\"]",
          "  validations:",
          ["    - expression: \"object.spec.replicas <= 5\"", "false là vi phạm"],
          "---",
          "apiVersion: admissionregistration.k8s.io/v1",
          "kind: ValidatingAdmissionPolicyBinding",
          "metadata:",
          "  name: \"demo-binding-test.example.com\"",
          "spec:",
          "  policyName: \"demo-policy.example.com\"",
          ["  validationActions: [Deny]", "rollout đầu nên dùng [Warn, Audit]"],
          "  matchResources:",
          "    namespaceSelector:",
          "      matchLabels:",
          "        environment: test",
        ],
      },
    },
    {
      title: "Vận hành policy an toàn",
      points: [
        {
          t: "**Bật dần**: chạy chế độ cảnh báo hoặc audit, sửa object vi phạm, rồi mới chặn thật.",
          why: "Binding dùng `[Warn, Audit]` trước `[Deny]`; Gatekeeper có `enforcementAction` là `dryrun`, `warn`, `deny` (mặc định `deny`) (https://open-policy-agent.github.io/gatekeeper/website/docs/howto).",
        },
        {
          t: "**Webhook chết thì chặn ghi**: `failurePolicy` mặc định `Fail` nên mọi request ghi khớp luật bị từ chối.",
          why: "Chạy policy engine nhiều replica sau Service, timeout nhỏ. `timeoutSeconds` nằm trong 1–30 giây, mặc định 10 giây (https://kubernetes.io/docs/reference/access-authn-authz/extensible-admission-controllers/). Trang good practices khuyên mutating webhook “fail open” bằng `Ignore` và để validating kiểm trạng thái cuối (https://kubernetes.io/docs/concepts/cluster-administration/admission-webhooks-good-practices/).",
        },
        {
          t: "**Loại trừ `kube-system` và namespace của chính webhook** để webhook không tự chặn mình.",
          why: "Webhook chặn pod của chính nó thì khi node chết, pod webhook không được tạo lại ở node khác: deadlock (https://kubernetes.io/docs/concepts/cluster-administration/admission-webhooks-good-practices/). Dùng `namespaceSelector` để bỏ qua namespace đó.",
        },
        {
          t: "**Gatekeeper tách hai object**: ConstraintTemplate chứa logic và schema tham số, Constraint áp template vào resource cụ thể.",
          why: "Admin viết template một lần, rồi tạo nhiều Constraint với tham số khác nhau, ví dụ cùng một template đòi label khác nhau cho từng nhóm namespace.",
        },
        {
          t: "**Luật đơn giản dùng CEL trước**: ValidatingAdmissionPolicy hoặc validation rule của CRD, rồi mới tới webhook.",
          why: "CEL chạy trong API server nên không thêm hop mạng, không có service phải giữ sống. CRD tự viết thì đặt luật thẳng vào schema bằng `x-kubernetes-validations`. Xem CRD & Operator Pattern.",
        },
      ],
    },
  ],
  tips: [
    "Bắt mọi team tuân luật trên Kubernetes thì kể ba lớp: RBAC ai được ghi, admission chặn object sai, audit quét object cũ.",
    {
      t: "Nói rõ policy là một phần control plane: cần test, version, rollout có Warn trước Deny như code.",
      why: "Policy sai có thể chặn deploy của mọi team cùng lúc, kể cả bản sửa lỗi khẩn cấp.",
    },
  ],
  cards: [
    ["Vì sao luật bắt buộc nên ở validating chứ không ở mutating?", "Validating chạy sau mọi mutation nên thấy trạng thái cuối. Mutating webhook sau có thể sửa lại object đã kiểm."],
    ["Pod Security Admission khác ValidatingAdmissionPolicy thế nào?", "Pod Security Admission áp ba profile cố định theo label namespace. ValidatingAdmissionPolicy cho tự viết luật CEL cho resource bất kỳ."],
    ["Policy mới bật `Deny` thì pod vi phạm đang chạy có bị xoá không?", "Không. Admission chỉ xét request mới; object cũ cần audit để tìm, rồi sửa hay xoá tay."],
  ],
});
