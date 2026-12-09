BK.topic({
  id: "k8s-operators",
  track: "cloud",
  section: "cloud-k8s",
  title: "CRD & Operator Pattern",
  goal: "Thêm loại object mới bằng CRD, viết operator reconcile idempotent có status và finalizer",
  needs: ["k8s-core"],
  tldr: {
    t: "**CRD** (CustomResourceDefinition) thêm loại object mới vào Kubernetes API. **Operator** là controller theo dõi object đó và kéo hệ thống thật về đúng `spec`. Reconcile phải **idempotent**.",
    why: "Operator là client của Kubernetes API đóng vai controller cho một custom resource, nên mở rộng hành vi cluster mà không sửa code Kubernetes (https://kubernetes.io/docs/concepts/extend-kubernetes/operator/). Thường chạy như một Deployment bình thường, ngoài control plane. Xem Kubernetes căn bản.",
  },
  story: {
    problem: "Vận hành database trong cluster cần tạo, backup, nâng version; làm tay theo runbook thì chậm và dễ sai.",
    idea: "Ghi kiến thức vận hành thành code: người dùng khai một object `SampleDB`, operator tự tạo StatefulSet, PVC, Job backup.",
    tradeoff: "Operator là phần mềm phải tự viết, test, nâng cấp; reconcile sai có thể phá mọi object nó quản lý.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-operators-reconcile.svg",
      caption: "Operator nhận tên object qua informer cache và work queue, rồi chạy sáu bước của một vòng reconcile: đọc, dọn khi bị xoá, gắn finalizer, tạo object con, ghi status, requeue.",
      source: "https://book.kubebuilder.io/cronjob-tutorial/controller-overview",
    },
  ],
  sections: [
    {
      title: "ConfigMap hay custom resource?",
      table: {
        head: ["Tiêu chí", "ConfigMap", "Custom resource"],
        rows: [
          {
            cells: ["Ai đọc", "App trong pod, qua file hoặc biến môi trường.", "Controller và `kubectl`, qua Kubernetes API."],
            why: "Muốn `kubectl get my-object` và dùng client library của Kubernetes là dấu hiệu nên dùng custom resource (https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/).",
          },
          {
            cells: ["Định dạng", "File cấu hình sẵn có như `mysql.cnf`.", "`metadata`, `spec`, `status` theo quy ước API."],
          },
          {
            cells: ["Có automation phản ứng", "Không cần; đổi file thì rolling update.", "Có controller watch object rồi tạo object khác."],
            why: "Custom resource hợp khi nó là lớp trừu tượng trên một nhóm resource được điều khiển, ví dụ một `SampleDB` sinh ra StatefulSet và Service.",
          },
        ],
      },
    },
    {
      title: "Các phần của một CRD",
      table: {
        head: ["Trường", "Làm gì"],
        rows: [
          {
            cells: ["`group`, `names`, `scope`", "Đặt URL `/apis/<group>/<version>/<plural>`, tên `kind`, phạm vi namespace hay cluster."],
            why: "Tên object CRD phải là `<plural>.<group>`, ví dụ `crontabs.stable.example.com` (https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/).",
          },
          {
            cells: ["`schema.openAPIV3Schema`", "Bắt buộc; field lạ bị bỏ (prune) trước khi lưu vào etcd."],
            why: "Giống resource gốc như ConfigMap: field API server không biết sẽ bị xoá trước khi persist, và giá trị của field gõ sai tên sẽ mất. `kubectl` đọc schema đã publish nên thường từ chối field lạ trước khi gửi lên.",
          },
          {
            cells: ["`x-kubernetes-validations`", "Luật kiểm tra viết bằng CEL, chạy ngay trong API server."],
            why: "CEL (Common Expression Language) là ngôn ngữ biểu thức nhỏ. Validation rules stable từ 1.29, thay được nhiều webhook validate đơn giản.",
          },
          {
            cells: ["`subresources.status`", "Tách endpoint `/status`: người dùng ghi `spec`, controller ghi `status`."],
            why: "Ghi vào resource chính thì thay đổi `status` bị bỏ qua, ghi vào `/status` thì chỉ `status` được nhận. `metadata.generation` tăng với mọi thay đổi trừ `metadata` và `status`.",
          },
          {
            cells: ["`versions[]`", "Nhiều version cùng phục vụ; đúng một version có `storage: true`."],
            why: "Object lưu theo storage version; version khác schema thì cần conversion webhook, mặc định `None` chỉ đổi `apiVersion` (https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definition-versioning/).",
          },
        ],
      },
    },
    {
      title: "CRD có status subresource và luật CEL",
      intro: "Rút từ ví dụ `CronTab` của tài liệu Kubernetes; apply xong thì có lệnh `kubectl get ct`.",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: apiextensions.k8s.io/v1",
          "kind: CustomResourceDefinition",
          "metadata:",
          ["  name: crontabs.stable.example.com", "phải là <plural>.<group>"],
          "spec:",
          "  group: stable.example.com",
          "  scope: Namespaced",
          "  names:",
          "    plural: crontabs",
          "    singular: crontab",
          "    kind: CronTab",
          "    shortNames: [ct]",
          "  versions:",
          "    - name: v1",
          "      served: true",
          ["      storage: true", "đúng một version lưu vào etcd"],
          "      subresources:",
          ["        status: {}", "bật endpoint /status"],
          "      schema:",
          "        openAPIV3Schema:",
          "          type: object",
          "          properties:",
          "            spec:",
          "              type: object",
          "              x-kubernetes-validations:",
          ["                - rule: \"!has(self.replicas) || self.replicas <= 10\"", "replicas không bắt buộc nên kiểm has() trước"],
          "                  message: \"replicas must be at most 10\"",
          "              properties:",
          "                cronSpec:",
          "                  type: string",
          "                image:",
          "                  type: string",
          "                replicas:",
          "                  type: integer",
          "            status:",
          "              type: object",
          "              properties:",
          "                replicas:",
          "                  type: integer",
        ],
      },
    },
    {
      title: "Một vòng reconcile của operator",
      intro: "Sáu bước cho một object, lặp lại mỗi khi object hoặc object con đổi. Bước nào lỗi thì trả lỗi để chạy lại.",
      flow: true,
      points: [
        {
          t: "**Nhận tên object** — request chỉ có namespace và tên; đọc bản mới nhất của object từ cache.",
          why: "`Reconcile` xử lý một object theo tên và trả về có cần thử lại hay không (https://book.kubebuilder.io/cronjob-tutorial/controller-overview). Request không nói sự kiện gì đã xảy ra, nên code phải nhìn trạng thái hiện tại.",
        },
        {
          t: "**Đang bị xoá thì dọn dẹp** — có `deletionTimestamp` thì dọn tài nguyên ngoài, gỡ finalizer, dừng.",
          why: "Object có finalizer không biến mất khi bị xoá: API server chỉ đặt `deletionTimestamp`. Object chỉ bị xoá thật khi danh sách `finalizers` rỗng (https://kubernetes.io/docs/concepts/overview/working-with-objects/finalizers/).",
        },
        {
          t: "**Gắn finalizer nếu chưa có** — để lần xoá sau operator kịp dọn thứ nằm ngoài cluster.",
          why: "Sau khi đã có `deletionTimestamp` thì không thêm finalizer mới được, chỉ gỡ được. Ví dụ có sẵn là `kubernetes.io/pv-protection` giữ PV đang dùng.",
        },
        {
          t: "**Tạo hoặc sửa object con** — so với trạng thái mong muốn rồi create hoặc update, gắn `ownerReferences` về object cha.",
          why: "Có owner reference thì xoá object cha là garbage collector xoá luôn object con. Owner reference khác namespace bị cấm (https://kubernetes.io/docs/concepts/architecture/garbage-collection/).",
        },
        {
          t: "**Ghi `status`** — cập nhật conditions qua endpoint `/status` để người dùng thấy object đang ở đâu.",
          why: "Kubebuilder khuyên dùng status conditions theo quy ước Kubernetes API (https://book.kubebuilder.io/reference/good-practices). Status tách endpoint nên quyền RBAC ghi `spec` và ghi `status` chia riêng được.",
        },
        {
          t: "**Trả kết quả** — lỗi hoặc cần kiểm lại sau thì requeue; xong thì chờ thay đổi kế tiếp.",
          why: "Kết quả rỗng và không lỗi nghĩa là không cần chạy lại cho tới khi có gì đổi (https://book.kubebuilder.io/cronjob-tutorial/controller-overview). Muốn kiểm lại theo lịch thì trả `RequeueAfter`.",
        },
      ],
    },
    {
      title: "Bẫy khi viết và vận hành operator",
      points: [
        {
          t: "**Reconcile không idempotent**: chạy lại cùng object thì tạo trùng Job hay gửi trùng lệnh ra ngoài.",
          why: "Reconcile có thể chạy nhiều lần cho cùng trạng thái, nên vòng reconcile phải idempotent (https://book.kubebuilder.io/reference/good-practices). Đặt tên object con cố định theo object cha để lần sau tìm thấy thay vì tạo mới.",
        },
        {
          t: "**Một controller reconcile nhiều Kind**: code phình và lỗi một Kind kéo theo Kind khác.",
          why: "Kubebuilder khuyên tránh thiết kế một controller reconcile nhiều Kind; mỗi custom resource có controller riêng (https://book.kubebuilder.io/reference/good-practices). Logic tách theo Kind thì test và nâng cấp từng phần dễ hơn.",
        },
        {
          t: "**Lưu dữ liệu app vào CR**: custom resource nằm trong etcd, chiếm chỗ như ConfigMap.",
          why: "Tài liệu Kubernetes khuyên không dùng custom resource để lưu dữ liệu ứng dụng, người dùng hay monitoring; tạo quá nhiều có thể làm quá tải storage của API server (https://kubernetes.io/docs/concepts/extend-kubernetes/api-extension/custom-resources/).",
        },
        {
          t: "**Xoá CRD** là xoá luôn mọi custom object của loại đó.",
          why: "API server gỡ endpoint REST và xoá mọi object đang lưu trong nó (https://kubernetes.io/docs/tasks/extend-kubernetes/custom-resources/custom-resource-definitions/#delete-a-customresourcedefinition).",
        },
        {
          t: "**Gỡ operator trước khi xoá object** thì object có finalizer nằm `Terminating` mãi.",
          why: "Bình thường chỉ controller sở hữu finalizer gỡ nó; controller không còn chạy thì không ai làm danh sách `finalizers` rỗng. Sửa tay bằng cách xoá finalizer bỏ qua bước dọn tài nguyên ngoài.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi “operator là gì” thì nói: CRD là API mới, controller reconcile API đó, operator gói cả hai cùng kiến thức vận hành.",
    {
      t: "Chỉ viết operator khi có vận hành liên tục như failover, backup, nâng version; việc một lần thì Helm chart hay Job đủ.",
      why: "Ví dụ trong tài liệu Kubernetes liệt kê việc operator làm: deploy theo yêu cầu, backup và khôi phục, nâng version kèm đổi schema, chọn leader (https://kubernetes.io/docs/concepts/extend-kubernetes/operator/).",
    },
  ],
  cards: [
    ["Người dùng sửa `status` của custom resource có status subresource thì sao?", "Ghi vào resource chính thì thay đổi `status` bị bỏ qua. Chỉ ghi qua endpoint `/status` mới đổi được."],
    ["Vì sao reconcile phải idempotent?", "Nó có thể chạy nhiều lần cho cùng trạng thái. Không idempotent thì mỗi lần chạy lại tạo trùng object hay gửi trùng lệnh."],
    ["Object kẹt `Terminating` mãi, nghi gì đầu tiên?", "Finalizer chưa được gỡ: controller sở hữu nó đã bị gỡ, đang lỗi, hoặc chưa dọn xong tài nguyên ngoài."],
  ],
});
