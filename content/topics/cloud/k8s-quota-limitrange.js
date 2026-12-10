BK.topic({
  id: "k8s-quota-limitrange",
  track: "cloud",
  section: "cloud-k8s",
  title: "ResourceQuota và LimitRange",
  goal: "Chia tài nguyên theo namespace bằng ResourceQuota và đặt request mặc định bằng LimitRange",
  needs: ["k8s-core", "k8s-rightsizing"],
  tldr: {
    t: "**ResourceQuota** đặt trần tổng cho một namespace: tổng request, limit, số object. **LimitRange** đặt mặc định và biên cho từng container. Cả hai chỉ kiểm lúc tạo object, trong admission của API server.",
    why: "Admission là chặng API server kiểm và sửa object trước khi ghi vào etcd. LimitRanger là admission controller vừa mutating vừa validating, ResourceQuota chỉ validating; cả hai bật mặc định (https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/). Vì chỉ chạy lúc tạo, đổi quota hay LimitRange không đụng tới Pod đang chạy.",
  },
  story: {
    problem: "Hai mươi team chung một cluster, một team deploy nhầm 200 replica và chiếm hết CPU còn trống.",
    idea: "Mỗi team một namespace có trần tổng, và mọi container tự nhận request mặc định nếu quên ghi.",
    tradeoff: "Quota tính theo số khai báo, không theo usage thật, nên đặt sai thì team bị chặn dù node còn trống.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-quota-limitrange-admission.svg",
      caption: "Pod chưa có request đi qua LimitRanger để nhận mặc định, rồi bị ResourceQuota chặn bằng 403 vì 9900m cộng 250m vượt trần 10 CPU.",
      source: "https://kubernetes.io/docs/concepts/policy/resource-quotas/",
    },
  ],
  sections: [
    {
      title: "Pod đi qua admission",
      intro: "Sáu bước từ lúc controller gửi Pod tới lúc scheduler nhận nó. LimitRange luôn chạy trước quota, nên quota thấy giá trị đã điền.",
      flow: true,
      points: [
        {
          t: "**Gửi Pod tới API server** — ReplicaSet controller tạo Pod theo template; container có thể chưa ghi `requests`.",
          why: "Người dùng tạo Deployment, nhưng Pod do controller tạo, nên lỗi quota hiện ở Pod chứ không ở lệnh `kubectl apply` (xem Kubernetes căn bản). Authn và authz chạy trước admission.",
        },
        {
          t: "**LimitRanger điền mặc định** — container thiếu request hay limit nhận `defaultRequest` và `default` của LimitRange.",
          why: "Đây là pha mutating, chạy trước mọi validating admission (https://kubernetes.io/docs/reference/access-authn-authz/admission-controllers/). Chỉ ghi limit thì request được lấy bằng limit, không lấy `defaultRequest`; chỉ ghi request thì limit lấy `default` (https://kubernetes.io/docs/tasks/administer-cluster/manage-resources/memory-default-namespace/).",
        },
        {
          t: "**LimitRanger kiểm biên** — giá trị cuối phải nằm trong `min`, `max` và tỉ lệ limit trên request cho phép.",
          why: "Vi phạm thì API server trả 403 Forbidden kèm ràng buộc bị vi phạm (https://kubernetes.io/docs/concepts/policy/limit-range/). LimitRange không kiểm mặc định có khớp spec không: request 700m gặp default limit 500m thì Pod hỏng với lỗi `Invalid value` vì request lớn hơn limit.",
        },
        {
          t: "**ResourceQuota cộng dồn** — phần đã dùng cộng phần của Pod mới phải không vượt `hard` của mọi quota trong namespace.",
          why: "Quota cộng request và limit đã khai của mọi Pod chưa ở trạng thái kết thúc, không đo usage thật (https://kubernetes.io/docs/concepts/policy/resource-quotas/). Vượt thì 403 với thông báo `exceeded quota`, và Pod không được tạo.",
        },
        {
          t: "**Lưu và tăng `status.used`** — Pod được ghi vào etcd, quota cập nhật phần đã dùng cho lần kiểm sau.",
          why: "`kubectl describe quota` in hai cột Used và Hard, nên đây là chỗ đầu tiên xem khi Pod không lên (https://kubernetes.io/docs/concepts/policy/resource-quotas/).",
        },
        {
          t: "**Scheduler chọn node** — dựa vào request đã điền; quota không giữ chỗ trên node nào.",
          why: "Quota tính bằng đơn vị tuyệt đối, độc lập với dung lượng cluster. Tổng quota các namespace lớn hơn cluster thì ai tạo trước được trước, và Pod vẫn có thể `Pending` dù còn quota (https://kubernetes.io/docs/concepts/policy/resource-quotas/).",
        },
      ],
    },
    {
      title: "ResourceQuota đếm những gì",
      table: {
        head: ["Nhóm", "Khoá ví dụ", "Đếm gì"],
        rows: [
          {
            cells: ["Compute", "`requests.cpu`, `limits.memory`", "Tổng request hoặc limit của Pod chưa kết thúc."],
            why: "Pod ở phase `Failed` hay `Succeeded` không còn bị tính. Có quota cho `cpu` hoặc `memory` thì mọi Pod mới phải ghi request hoặc limit cho tài nguyên đó, nếu không sẽ bị từ chối (https://kubernetes.io/docs/concepts/policy/resource-quotas/).",
          },
          {
            cells: ["Storage", "`requests.storage`, `persistentvolumeclaims`", "Tổng dung lượng và số PVC, có thể tách theo StorageClass."],
            why: "Khoá dạng `gold.storageclass.storage.k8s.io/requests.storage` cho trần riêng từng StorageClass, ví dụ disk SSD đắt hơn disk thường (https://kubernetes.io/docs/concepts/policy/resource-quotas/).",
          },
          {
            cells: ["Số object", "`pods`, `services.loadbalancers`, `count/deployments.apps`", "Số object mỗi loại tồn tại trong namespace."],
            why: "`services.loadbalancers` chặn mỗi team tạo load balancer thật tuỳ ý. Cú pháp `count/<resource>.<group>` dùng được cho mọi resource có namespace (https://kubernetes.io/docs/concepts/policy/resource-quotas/).",
          },
          {
            cells: ["Extended", "`requests.nvidia.com/gpu`", "Tổng request của tài nguyên mở rộng như GPU."],
            why: "Tài nguyên mở rộng không cho overcommit, tức request luôn bằng limit, nên quota chỉ nhận khoá tiền tố `requests.` (https://kubernetes.io/docs/concepts/policy/resource-quotas/).",
          },
        ],
      },
    },
    {
      title: "LimitRange đặt những gì",
      table: {
        head: ["Trường", "Tác dụng"],
        rows: [
          {
            cells: ["`defaultRequest`", "Request gán cho container không ghi request."],
            why: "Đây là lý do LimitRange đi cặp với quota compute: Pod quên request vẫn được nhận thay vì bị quota từ chối (https://kubernetes.io/docs/concepts/policy/limit-range/).",
          },
          {
            cells: ["`default`", "Limit gán cho container không ghi limit."],
          },
          {
            cells: ["`min`, `max`", "Biên dưới và trên cho request, limit của mỗi container hoặc Pod."],
            why: "`max` dùng để từ chối ngay Pod xin nhiều hơn node lớn nhất có thể đáp ứng, ví dụ node chỉ có 2 GiB memory thì không nhận Pod xin quá 2 GiB (https://kubernetes.io/docs/tasks/administer-cluster/manage-resources/memory-constraint-namespace/). `min` thì theo suy luận: request quá nhỏ khiến scheduler tưởng node còn nhiều chỗ và xếp quá nhiều Pod lên cùng một node, nên đặt sàn để tránh điều đó.",
          },
          {
            cells: ["`maxLimitRequestRatio`", "Giới hạn limit chia request, tức mức burst tối đa."],
            why: "Khi đặt trường này, cả request và limit phải khác 0 và thương của chúng không vượt giá trị khai báo (https://kubernetes.io/docs/reference/kubernetes-api/policy-resources/limit-range-v1/).",
          },
          {
            cells: ["`type`", "Áp cho `Container`, `Pod` hoặc `PersistentVolumeClaim`."],
            why: "Với `PersistentVolumeClaim`, `min` và `max` giới hạn dung lượng storage mà một PVC được xin (https://kubernetes.io/docs/concepts/policy/limit-range/).",
          },
        ],
      },
    },
    {
      title: "Cặp object cho một namespace",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: v1",
          "kind: LimitRange",
          "metadata: { name: defaults, namespace: team-a }",
          "spec:",
          "  limits:",
          "  - type: Container",
          ["    defaultRequest: { cpu: 250m, memory: 256Mi }", "Container quên request nhận giá trị này."],
          ["    default: { memory: 512Mi }", "Chỉ đặt memory limit; CPU limit để trống."],
          ["    max: { cpu: \"2\", memory: 2Gi }", "Chặn một container xin quá lớn."],
          "---",
          "apiVersion: v1",
          "kind: ResourceQuota",
          "metadata: { name: compute, namespace: team-a }",
          "spec:",
          "  hard:",
          ["    requests.cpu: \"10\"", "Tổng request CPU của mọi Pod chưa kết thúc."],
          "    requests.memory: 20Gi",
          "    limits.memory: 40Gi",
          ["    pods: \"50\"", "Trần số Pod, chặn replica chạy loạn."],
          ["    services.loadbalancers: \"2\"", "Mỗi Service LoadBalancer là một load balancer thật."],
        ],
      },
    },
    {
      title: "Lỗi hay gặp khi vận hành",
      points: [
        {
          t: "**Deployment tạo được mà thiếu Pod**: quota chặn Pod, không chặn Deployment.",
          why: "Lệnh apply thành công, nhưng ReplicaSet không tạo đủ Pod và `status` của Deployment ghi `exceeded quota` (https://kubernetes.io/docs/tasks/administer-cluster/manage-resources/quota-pod-namespace/). Rolling update cũng có thể kẹt: tài liệu Deployment liệt kê thiếu quota và LimitRange trong các nguyên nhân khiến ReplicaSet mới không bao giờ triển khai xong, khi đó condition `ReplicaFailure` ghi `exceeded quota` (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/#failed-deployment). Lý do dễ gặp khi namespace sát trần là Pod tạo thêm theo `maxSurge` cũng phải lọt quota.",
        },
        {
          t: "**Hai LimitRange trong một namespace** cho mặc định không xác định được.",
          why: "Tài liệu nói rõ không biết default của object nào được áp (https://kubernetes.io/docs/concepts/policy/limit-range/). Giữ một LimitRange mỗi namespace, quản lý bằng GitOps.",
        },
        {
          t: "**Sửa quota không đuổi Pod**: hạ `hard` dưới `used` không xoá Pod đang chạy, chỉ chặn Pod mới.",
          why: "Thay đổi quota và LimitRange không ảnh hưởng object đã tạo (https://kubernetes.io/docs/concepts/policy/resource-quotas/). Namespace có thể nằm trên trần nhiều ngày, tới lần deploy sau mới vỡ.",
        },
        {
          t: "**Scope tách trần theo loại Pod**: `BestEffort`, `NotBestEffort`, `Terminating` hay `PriorityClass`.",
          why: "Quota có `scopeSelector` chỉ đếm Pod khớp scope, ví dụ trần riêng cho Pod priority `high` (https://kubernetes.io/docs/concepts/policy/resource-quotas/). `Terminating` khớp Pod có `.spec.activeDeadlineSeconds`, `NotTerminating` khớp Pod không đặt trường này.",
        },
        {
          t: "**Mặc định là lưới an toàn**, không thay rightsizing; request đúng vẫn phải đo theo bài Rightsizing Pod trên Kubernetes.",
          why: "`defaultRequest` 250m áp như nhau cho service nhẹ và service nặng. Service nặng bị throttle hoặc OOM kill, còn service nhẹ giữ chỗ quota không dùng tới.",
        },
      ],
    },
    {
      title: "Khi nào chưa đủ",
      points: [
        {
          t: "**Không cô lập node**: Pod của nhiều namespace vẫn chung node, chung kernel.",
          why: "Quota chia tổng tài nguyên, không tạo ràng buộc nào về node (https://kubernetes.io/docs/concepts/policy/resource-quotas/). Cần tách node thì dùng taint và node affinity ở bài Scheduling nâng cao trên Kubernetes.",
        },
        {
          t: "**Luật ngoài tài nguyên** như cấm image `latest` thuộc về admission policy, xem bài Admission Policy trên Kubernetes.",
        },
        {
          t: "**Quota co giãn theo nhu cầu** phải tự viết controller đọc `used` rồi sửa `hard`.",
          why: "Tài liệu gợi ý dùng ResourceQuota làm khối xây dựng cho chính sách như chia theo tỉ lệ cluster hay tăng quota khi thêm node (https://kubernetes.io/docs/concepts/policy/resource-quotas/). Công bằng giữa tenant ở tầng ứng dụng nằm ở bài Noisy Neighbor & Tenant Quota.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi cluster nhiều team: nói namespace mỗi team, ResourceQuota cho tổng, LimitRange cho mặc định, rồi nêu quota không giữ chỗ trên node.",
      why: "Câu chốt về dung lượng cho thấy hiểu quota là trần kế toán: tổng quota có thể vượt cluster, nên vẫn cần autoscaler và giám sát Pod `Pending`.",
    },
  ],
  cards: [
    [
      "Namespace có quota `requests.cpu`, Pod không ghi request và không có LimitRange thì sao?",
      "API server từ chối Pod bằng 403. Thêm LimitRange có `defaultRequest` để Pod quên request vẫn được nhận.",
    ],
    [
      "LimitRange có default limit 500m, Pod ghi request 700m mà không ghi limit thì sao?",
      "Pod bị từ chối với lỗi `Invalid value` vì request lớn hơn limit được điền. LimitRange không kiểm mặc định có khớp spec không.",
    ],
    [
      "Hạ `hard` của quota xuống dưới `used` thì Pod đang chạy có bị xoá không?",
      "Không. Quota chỉ kiểm lúc tạo, nên chỉ Pod mới bị chặn cho tới khi `used` giảm dưới `hard`.",
    ],
  ],
});
