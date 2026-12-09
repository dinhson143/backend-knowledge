BK.topic({
  id: "k8s-rbac",
  track: "cloud",
  section: "cloud-k8s",
  title: "RBAC chuyên sâu trên Kubernetes",
  goal: "Cấp quyền tối thiểu cho người và controller, nhận ra quyền ngầm cho leo thang",
  needs: ["k8s-security", "k8s-operators"],
  tldr: {
    t: "RBAC chỉ **cộng quyền**: Role liệt kê verb trên resource, binding gán cho subject. API server **chặn leo quyền** khi tạo role hay binding, trừ khi có verb `escalate` hoặc `bind`.",
    why: "Không có luật deny nên quyền chỉ hẹp lại bằng cách cấp ít hơn (https://kubernetes.io/docs/reference/access-authn-authz/rbac/). Một số quyền trông vô hại như `list` Secret hay `create` pod thực chất mở đường lấy quyền khác. Verb `impersonate` cho mượn danh người khác nên cũng là đường leo quyền. Phần căn bản về Role và binding xem Kubernetes căn bản.",
  },
  story: {
    problem: "CI và operator được cấp `cluster-admin` cho nhanh; một token bị lộ là kẻ tấn công điều khiển cả cluster.",
    idea: "Cấp đúng verb, resource và namespace cần, và tránh những quyền ngầm cho phép tự nâng quyền.",
    tradeoff: "Quyền hẹp thì app cần thêm resource là phải sửa role, và lỗi Forbidden khó đoán hơn.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-rbac-authorization.svg",
      caption: "API server kiểm quyền một request: xác thực, RBAC tìm binding của subject, theo roleRef lấy rules, khớp thì cho qua tới admission, không thì 403.",
      source: "https://kubernetes.io/docs/reference/access-authn-authz/rbac/",
    },
  ],
  sections: [
    {
      title: "API server kiểm quyền một request",
      flow: true,
      points: [
        {
          t: "**Xác thực** — API server xác định request là ai: user và các group.",
          why: "Kiểm quyền đi sau xác thực: authorizer chỉ làm việc với danh tính đã xác thực, nên credential bị lộ mang theo đúng quyền của chủ nó (https://kubernetes.io/docs/concepts/security/controlling-access/).",
        },
        {
          t: "**Tìm binding** — RBAC lấy mọi RoleBinding trong namespace của request và mọi ClusterRoleBinding có subject này.",
          why: "Subject có thể là user, group hoặc ServiceAccount; quyền đến từ group nên một binding cho group áp cho mọi thành viên (https://kubernetes.io/docs/reference/access-authn-authz/rbac/).",
        },
        {
          t: "**Theo `roleRef` lấy rules** của Role hoặc ClusterRole, rồi cộng các rules lại.",
          why: "RoleBinding trỏ tới ClusterRole chỉ cho quyền trong namespace của binding; vì RBAC chỉ cộng, càng nhiều binding thì quyền càng rộng (https://kubernetes.io/docs/reference/access-authn-authz/rbac/).",
        },
        {
          t: "**So rule** — có rule khớp verb, resource và namespace thì cho, không có thì `403 Forbidden`.",
          why: "RBAC không có luật deny, nên muốn chặn chỉ có cách không cấp; nhóm `system:masters` bỏ qua bước này hoàn toàn (https://kubernetes.io/docs/concepts/security/rbac-good-practices/).",
        },
        {
          t: "**Qua admission** rồi mới ghi vào etcd.",
          why: "Được phép chưa đủ: admission còn có thể từ chối hoặc sửa object; tạo Role hay binding thì API server còn kiểm `escalate` và `bind` để chặn leo quyền (https://kubernetes.io/docs/reference/access-authn-authz/rbac/).",
        },
      ],
    },
    {
      title: "Role, ClusterRole và binding",
      table: {
        head: ["Object", "Phạm vi", "Dùng khi"],
        rows: [
          {
            cells: ["Role", "Một namespace.", "Quyền của app trong chính namespace của nó."],
          },
          {
            cells: ["ClusterRole", "Không thuộc namespace.", "Resource cấp cluster như Node, hoặc bộ quyền dùng lại ở nhiều namespace."],
            why: "ClusterRole định nghĩa được quyền trên resource có namespace rồi gán theo từng namespace, gán cho mọi namespace, hoặc quyền trên resource cấp cluster (https://kubernetes.io/docs/reference/access-authn-authz/rbac/).",
          },
          {
            cells: ["RoleBinding", "Một namespace; trỏ tới Role hoặc ClusterRole.", "Dùng bộ quyền chung nhưng chỉ trong namespace của binding."],
            why: "RoleBinding trỏ tới ClusterRole `secret-reader` chỉ cho đọc Secret trong namespace của binding. Trang RBAC Good Practices khuyên dùng RoleBinding thay ClusterRoleBinding khi được.",
          },
          {
            cells: ["ClusterRoleBinding", "Toàn cluster.", "Chỉ cho quyền thật sự cần ở mọi namespace."],
          },
        ],
      },
      points: [
        {
          t: "**`roleRef` không đổi được**: muốn gán role khác thì xoá binding rồi tạo lại.",
          why: "Nhờ vậy có thể cho ai đó quyền `update` binding để sửa danh sách subject mà không đổi được role (https://kubernetes.io/docs/reference/access-authn-authz/rbac/). Tạo lại cũng buộc người làm xem lại mọi subject có nên nhận role mới không.",
        },
        {
          t: "**`resourceNames`** giới hạn quyền theo tên object, nhưng không chặn được `create` và `deletecollection`.",
          why: "Lúc kiểm quyền `create`, object chưa có tên để so. Subresource viết dạng `pods/log`, tách khỏi quyền trên `pods`.",
        },
      ],
    },
    {
      title: "Aggregated ClusterRole",
      points: [
        {
          t: "**`aggregationRule`** chọn các ClusterRole khác theo label; control plane gộp `rules` của chúng vào role này.",
          why: "Control plane ghi đè mọi `rules` bạn tự viết trong role gộp, nên bỏ hẳn trường này khỏi manifest (https://kubernetes.io/docs/reference/access-authn-authz/rbac/). Đặt cả `rules: []` với server-side apply là giành quyền sở hữu field, và GitOps force apply sẽ xoá rồi control plane điền lại liên tục.",
        },
        {
          t: "**`admin`, `edit`, `view`** là role gộp: thêm quyền cho CRD bằng label `rbac.authorization.k8s.io/aggregate-to-<role>: \"true\"`.",
          why: "Cài CRD xong, người có `edit` chưa thao tác được custom resource cho tới khi có ClusterRole mang label này. Ví dụ chính thức cho `admin` và `edit` toàn quyền với CronTab, còn `view` chỉ đọc. Xem CRD & Operator Pattern.",
        },
      ],
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: rbac.authorization.k8s.io/v1",
          "kind: ClusterRole",
          "metadata:",
          "  name: aggregate-cron-tabs-view",
          "  labels:",
          ["    rbac.authorization.k8s.io/aggregate-to-view: \"true\"", "quyền dưới đây được gộp vào role view mặc định"],
          "rules:",
          "  - apiGroups: [\"stable.example.com\"]",
          "    resources: [\"crontabs\"]",
          "    verbs: [\"get\", \"list\", \"watch\"]",
        ],
      },
    },
    {
      title: "API server chặn leo quyền thế nào",
      points: [
        {
          t: "**Tạo hoặc sửa role** chỉ được khi bạn đã có mọi quyền trong role ở cùng phạm vi, hoặc có verb `escalate`.",
          why: "Luật này nằm ở tầng API nên áp dụng cả khi không dùng RBAC authorizer (https://kubernetes.io/docs/reference/access-authn-authz/rbac/). Ví dụ user không `list` được Secret toàn cluster thì không tạo được ClusterRole chứa quyền đó.",
        },
        {
          t: "**Tạo hoặc sửa binding** chỉ được khi bạn đã có mọi quyền của role được trỏ, hoặc có verb `bind` trên đúng role đó.",
          why: "Cách cho trưởng nhóm cấp quyền mà không giữ quyền: role có `create` trên `rolebindings` và `bind` trên `clusterroles` với `resourceNames: [admin, edit, view]`.",
        },
        {
          t: "**Nhóm `system:masters`** bỏ qua mọi kiểm tra RBAC, và xoá binding không thu hồi được quyền đó.",
          why: "Thành viên nhóm này luôn là superuser, kể cả bỏ qua authorization webhook (https://kubernetes.io/docs/concepts/security/rbac-good-practices/). Quyền đến từ group trong credential, nên phải thu hồi chính credential.",
        },
      ],
    },
    {
      title: "Quyền ngầm cho leo thang",
      intro: "Trang RBAC Good Practices liệt kê những quyền nhìn hẹp nhưng mở đường lấy quyền khác.",
      table: {
        head: ["Quyền", "Mở đường tới"],
        rows: [
          {
            cells: ["`escalate` trên roles, clusterroles", "Viết role chứa quyền mình chưa có."],
          },
          {
            cells: ["`bind` trên role", "Gán cho mình role mạnh hơn quyền đang có."],
          },
          {
            cells: ["`impersonate` trên users, groups, serviceaccounts", "Gửi request mang danh người khác và nhận quyền của họ."],
            why: "Request mang header `Impersonate-User`, `Impersonate-Group`; `kubectl --as` và `--as-group` đặt các header này (https://kubernetes.io/docs/reference/access-authn-authz/user-impersonation/). Được impersonate group tuỳ ý là đặt được `system:masters`; giới hạn bằng `resourceNames`.",
          },
          {
            cells: ["`list` hoặc `watch` Secret", "Đọc nội dung mọi Secret, không chỉ tên."],
            why: "Response của list chứa toàn bộ object, như `kubectl get secrets -A -o yaml` (https://kubernetes.io/docs/concepts/security/rbac-good-practices/).",
          },
          {
            cells: ["`create` pod hoặc workload", "Mount Secret và chạy dưới mọi ServiceAccount trong namespace."],
            why: "Vì vậy role `edit` mặc định, dù không đọc được role hay binding, vẫn lấy được quyền API của mọi ServiceAccount trong namespace. Người tạo được pod privileged còn có thể chiếm node.",
          },
          {
            cells: ["`get` trên `nodes/proxy`", "Gọi thẳng kubelet API để exec vào pod trên node."],
            why: "Đường này bỏ qua audit log và admission control. Request websocket chỉ cần verb `get`, nên `get` ở đây không phải quyền chỉ đọc.",
          },
          {
            cells: ["`create` trên `serviceaccounts/token`", "Phát token cho ServiceAccount có sẵn."],
          },
        ],
      },
    },
    {
      title: "Quyền tối thiểu cho controller",
      points: [
        {
          t: "**Liệt kê verb theo đúng việc**: theo dõi object cần `get`, `list`, `watch`; ghi status cần quyền riêng trên `<resource>/status`.",
          why: "Tutorial Kubebuilder sinh RBAC từ marker như `+kubebuilder:rbac:groups=batch,resources=jobs,verbs=get;list;watch;create;update;patch;delete` và `cronjobs/status` với `get;update;patch` (https://book.kubebuilder.io/cronjob-tutorial/controller-implementation.html). Marker không đặt `namespace` thì sinh ClusterRole.",
        },
        {
          t: "**Đặt `blockOwnerDeletion`** cần quyền `update` trên `<owner>/finalizers` khi cluster bật `OwnerReferencesPermissionEnforcement`.",
          why: "Admission plugin này chỉ cho người có quyền đó đổi trường `blockOwnerDeletion`, nhưng nó không nằm trong danh sách bật mặc định của 1.37 (https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/). Tutorial Kubebuilder cấp sẵn `update` trên `cronjobs/finalizers`, nên controller chạy được cả khi plugin bật.",
        },
        {
          t: "**Chỉ quản vài namespace** thì dùng Role và RoleBinding ở từng namespace thay cho ClusterRoleBinding.",
          why: "Marker Kubebuilder có tham số `namespace` để sinh Role thay vì ClusterRole. Client của controller cũng phải chỉ watch các namespace đó, vì lệnh list toàn cluster cần quyền toàn cluster.",
        },
        {
          t: "**Pod không gọi API** thì đặt `automountServiceAccountToken: false`.",
          why: "Mặc định RBAC không cấp quyền gì cho ServiceAccount ngoài `kube-system`, trừ quyền API discovery (https://kubernetes.io/docs/reference/access-authn-authz/rbac/), và token không dùng thì không nên nằm trong pod. Đặt trường này ở pod sẽ ghi đè cài đặt của ServiceAccount (https://kubernetes.io/docs/concepts/security/rbac-good-practices/).",
        },
        {
          t: "**Kiểm bằng `kubectl auth can-i`** với `--as=system:serviceaccount:<ns>:<tên>` trước khi deploy.",
          why: "`--list` in mọi hành động được phép trong namespace; dùng `--as` thì chính bạn cần quyền impersonate (https://kubernetes.io/docs/reference/kubectl/generated/kubectl_auth/kubectl_auth_can-i/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi RBAC thì đừng dừng ở Role và binding: nêu `escalate`, `bind`, `impersonate` và vì sao `create` pod đủ để đọc Secret.",
  ],
  cards: [
    ["User có `create` rolebindings nhưng không có quyền đọc Secret. Họ gán được ClusterRole `secret-reader` cho mình không?", "Không, trừ khi có verb `bind` trên role đó. Tạo binding đòi người tạo đã có mọi quyền của role được trỏ."],
    ["Vì sao role `view` mặc định không đọc được Secret?", "Đọc Secret là lấy được token ServiceAccount, tức dùng được quyền của mọi ServiceAccount trong namespace."],
    ["Sửa `rules` của một aggregated ClusterRole thì sao?", "Control plane ghi đè lại. Phải thêm quyền vào ClusterRole khác có label khớp `aggregationRule`."],
  ],
});
