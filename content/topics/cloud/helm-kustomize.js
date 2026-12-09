BK.topic({
  id: "helm-kustomize",
  track: "cloud",
  section: "cloud-k8s",
  title: "Helm & Kustomize",
  goal: "Đóng gói manifest bằng Helm, vá theo môi trường bằng Kustomize, rollback release",
  needs: ["k8s-core", "image-delivery"],
  tldr: {
    t: "**Helm** đóng gói manifest thành chart có template và `values`, cài thành **release** có revision để rollback. **Kustomize** không template: giữ base YAML thuần, vá theo môi trường bằng overlay.",
    why: "Helm render template rồi lưu mỗi lần cài hay nâng cấp thành một revision (https://helm.sh/docs/intro/using_helm/). Kustomize đọc `kustomization.yaml` rồi sinh YAML cuối, có sẵn trong `kubectl` từ 1.14 (https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/).",
  },
  story: {
    problem: "Ba môi trường chép ba bộ YAML; sửa probe ở dev mà quên prod, và không biết prod đang chạy cấu hình nào.",
    idea: "Một nguồn manifest chung, khác biệt từng môi trường tách ra thành values hoặc overlay.",
    tradeoff: "Template Helm khó đọc và khó review; Kustomize không có vòng đời release, rollback phải nhờ Git.",
  },
  diagrams: [
    {
      src: "content/svg/helm-kustomize-release.svg",
      caption: "Helm render, upgrade rồi ghi revision vào Secret của release; lỗi thì rollback tạo revision mới trỏ về cấu hình cũ, còn Kustomize chỉ vá base bằng overlay.",
      source: "https://helm.sh/docs/intro/using_helm/",
    },
  ],
  table: {
    head: ["Tiêu chí", "Helm", "Kustomize"],
    rows: [
      {
        cells: ["Cách tuỳ biến", "Template Go điền từ `values`.", "Patch lên YAML thuần, không có biến."],
        why: "Base của Kustomize vẫn là manifest hợp lệ, apply thẳng được. Template Helm chỉ thành YAML sau khi render, nên lỗi thụt dòng hay sai kiểu chỉ lộ khi chạy `helm template`.",
      },
      {
        cells: ["Đơn vị quản lý", "Release có tên và số revision.", "Không có; chỉ là YAML đã sinh."],
        why: "Helm lưu thông tin release trong Secret ở namespace của release (https://helm.sh/docs/topics/advanced/). Kustomize không giữ trạng thái, nên lịch sử nằm ở Git.",
      },
      {
        cells: ["Rollback", "`helm rollback <release> <revision>`.", "Revert commit rồi apply lại."],
        why: "Revision bắt đầu từ 1 và tăng sau mỗi install, upgrade, rollback (https://helm.sh/docs/intro/using_helm/). `helm upgrade` mặc định chỉ giữ 10 revision (`--history-max`).",
      },
      {
        cells: ["Phân phối", "Chart đóng gói, có version, cài từ repository.", "Thư mục hoặc URL Git, ghim bằng tag."],
        why: "Phần mềm bên thứ ba (ingress controller, operator) thường phát hành dưới dạng chart. Kustomize kéo base từ Git; trỏ vào nhánh đang đổi thì manifest có thể đổi nghĩa (https://argo-cd.readthedocs.io/en/stable/user-guide/best_practices/).",
      },
      {
        cells: ["Chọn khi", "Phát hành gói cho nhiều người cài, nhiều tuỳ chọn.", "Tự quản app của team, khác biệt môi trường ít."],
        why: "Hai thứ ghép được: post-renderer cho Kustomize vá YAML Helm vừa render mà không fork chart. Từ Helm 4, `--post-renderer` nhận tên một plugin loại postrenderer, không nhận đường dẫn file chạy (https://helm.sh/docs/helm/helm_upgrade/).",
      },
    ],
  },
  sections: [
    {
      title: "Helm: chart, values, release",
      points: [
        {
          t: "**Chart** là thư mục có `Chart.yaml`, `values.yaml`, `templates/`, `charts/` cho dependency và `crds/`.",
          why: "Chart cho Helm 3 trở lên đặt `apiVersion: v2` (https://helm.sh/docs/topics/charts/). Dependency khai trong `Chart.yaml`, `helm dependency update` tải về `charts/`.",
        },
        {
          t: "**`version` là version của chart, `appVersion` là version của app**; hai số độc lập.",
          why: "`version` nên theo SemVer 2 và nằm trong tên file gói; `appVersion` chỉ để thông tin, nên đặt trong dấu nháy để YAML đọc là chuỗi (https://helm.sh/docs/topics/charts/).",
        },
        {
          t: "**Thứ tự ghi đè values**: `values.yaml` của chart, rồi các file `-f` (file bên phải thắng), rồi `--set` thắng tất cả.",
          why: "Tài liệu ghi `--set` được merge vào `--values` với độ ưu tiên cao hơn, và nhiều `-f` thì file phải cùng thắng (https://helm.sh/docs/intro/using_helm/). Giá trị `--set` được lưu trong Secret của release, xem lại bằng `helm get values`.",
        },
        {
          t: "**CRD chỉ tạo lúc install**: Helm không nâng cấp, không xoá CRD trong thư mục `crds/`.",
          why: "File trong `crds/` không template được và không được cài lại khi upgrade hay rollback (https://helm.sh/docs/topics/charts/). Xoá CRD làm mất mọi resource của nó trên cả cluster, nên tài liệu khuyên nâng cấp CRD bằng tay.",
        },
      ],
    },
    {
      title: "Nâng cấp và rollback một release",
      intro: "Một lần deploy bằng Helm đi qua bốn bước theo thứ tự; bước sau dựa vào kết quả bước trước.",
      flow: true,
      points: [
        {
          t: "**Render thử** — `helm template` hoặc `helm lint` để thấy YAML cuối trước khi đụng cluster.",
          why: "`helm lint` báo `[ERROR]` cho lỗi làm hỏng cài đặt và `[WARNING]` cho chỗ trái quy ước (https://helm.sh/docs/helm/helm_lint/). Lỗi template và values sai kiểu lộ ra ở bước này. Đưa YAML render ra vào review giúp người duyệt thấy đúng thứ sẽ apply.",
        },
        {
          t: "**Upgrade có chờ** — `helm upgrade --install <release> <chart> -f values-prod.yaml --wait`; quá `--timeout` thì release thành `FAILED`.",
          why: "`--install` tạo release nếu chưa có. `--wait` chờ pod ready, PVC bound, Service có IP, tới `--timeout` mặc định `5m0s` (https://helm.sh/docs/intro/using_helm/).",
        },
        {
          t: "**Tự quay lại khi lỗi** — `--rollback-on-failure` đưa release về bản thành công gần nhất.",
          why: "Helm 4 đổi tên `--atomic` thành `--rollback-on-failure`; tên cũ vẫn chạy nhưng báo deprecated (https://helm.sh/docs/overview/). Bật cờ này thì `--wait` mặc định thành chế độ `watcher` (https://helm.sh/docs/helm/helm_upgrade/).",
        },
        {
          t: "**Rollback tay** — `helm history` tìm revision tốt, `helm rollback <release> <revision>` tạo revision mới.",
          why: "Rollback không xoá lịch sử mà ghi thêm một revision trỏ về cấu hình cũ (https://helm.sh/docs/intro/using_helm/). Rollback không quay CRD và không hoàn tác migration database. Xem Chạy ổn định trên Kubernetes.",
        },
      ],
    },
    {
      title: "Kustomize: base và overlay",
      table: {
        head: ["Thành phần", "Làm gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Base", "Thư mục có `kustomization.yaml` và bộ manifest chung.", "Base không biết overlay nào dùng nó."],
            why: "Một base dùng được cho nhiều overlay (https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/). Overlay trỏ tới base trong `resources`, ví dụ `- ../../base`.",
          },
          {
            cells: ["`patches`", "Vá một hoặc nhiều resource bằng strategic merge hoặc JSON 6902.", "JSON 6902 bắt buộc có `target`."],
            why: "Patch chạy theo thứ tự khai báo; tài liệu khuyên patch nhỏ, mỗi patch làm một việc (https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/). Không phải field nào cũng hỗ trợ strategic merge, khi đó dùng JSON 6902.",
          },
          {
            cells: ["`images`", "Đổi tên, tag hoặc digest image mà không viết patch.", "CI chỉ cần sửa một dòng."],
            why: "Mỗi mục đổi `newName`, `newTag` hoặc `digest` cho một image (https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/). Ghi digest thay vì tag để image không đổi dưới chân. Xem Build, tag, push, deploy.",
          },
          {
            cells: ["`configMapGenerator`", "Sinh ConfigMap kèm hậu tố hash nội dung.", "Đổi nội dung thì tên đổi, Deployment rollout lại."],
            why: "Hash bảo đảm đổi nội dung thì sinh ConfigMap mới, và Kustomize tự thay tên trong Deployment tham chiếu nó (https://kubernetes.io/docs/tasks/manage-kubernetes-objects/kustomization/). Tên đổi làm pod template đổi, nên Deployment tạo pod mới đọc cấu hình mới.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: base và overlay prod",
      code: {
        lang: "yaml",
        lines: [
          "# base/kustomization.yaml",
          "resources:",
          ["  - deployment.yaml", "Deployment tên `api`, image `api`, `replicas: 1`, đọc `api-config` qua `envFrom`."],
          "configMapGenerator:",
          "  - name: api-config",
          "    literals:",
          ["      - LOG_LEVEL=info", "Tên sinh ra có hậu tố hash, ví dụ `api-config-<hash>`."],
          "---",
          "# overlays/prod/kustomization.yaml",
          "resources:",
          ["  - ../../base", "Overlay kéo base; base không cần biết overlay."],
          "namePrefix: prod-",
          "images:",
          "  - name: api",
          "    newName: registry.example.com/api",
          ["    newTag: \"1.8.2\"", "CI chỉ sửa dòng này khi promote bản mới."],
          "patches:",
          "  - target:",
          "      kind: Deployment",
          "      name: api",
          "    patch: |-",
          "      - op: replace",
          "        path: /spec/replicas",
          ["        value: 4", "JSON 6902: phải có `target`; prod chạy 4 replica thay vì 1."],
          "---",
          "# Xem YAML cuối: kubectl kustomize overlays/prod",
          "# Áp vào cluster: kubectl apply -k overlays/prod",
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Values ghi tag đổi được như `latest`, nên cùng một revision Helm có thể chạy image khác nhau.",
          why: "Rollback về revision cũ chỉ quay values, không quay nội dung image nếu tag đã bị ghi đè. Ghi tag bất biến hoặc digest vào values. Xem Build, tag, push, deploy.",
        },
        {
          t: "Helm 4 dùng server-side apply cho release mới; release tạo từ Helm 3 vẫn giữ client-side apply.",
          why: "Upgrade và rollback giữ cách apply của release trước; muốn đổi thì truyền `--server-side` (https://helm.sh/docs/overview/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi “Helm hay Kustomize” thì nói: Helm cho gói phát hành, Kustomize cho app của team; hai thứ ghép được qua post-renderer.",
  ],
  cards: [
    [
      "`-f a.yaml -f b.yaml --set replicas=3`: giá trị nào thắng?",
      "`--set` thắng; giữa hai file thì `b.yaml` (bên phải) thắng; `values.yaml` của chart thấp nhất.",
    ],
    [
      "Vì sao `configMapGenerator` thêm hậu tố hash vào tên?",
      "Đổi nội dung thì tên ConfigMap đổi, pod template đổi theo, nên Deployment rollout pod mới đọc cấu hình mới.",
    ],
    [
      "Nâng chart có CRD mới mà CRD trên cluster không đổi. Vì sao?",
      "Helm chỉ tạo CRD trong `crds/` lúc install, không nâng cấp khi upgrade; phải áp CRD mới bằng tay.",
    ],
  ],
});
