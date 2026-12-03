BK.topic({
  id: "k8s-operations",
  track: "cloud",
  section: "cloud-k8s",
  title: "Chạy ổn định trên Kubernetes",
  goal: "Đặt probe, requests/limits, rollout, StatefulSet để pod không chết oan",
  needs: ["k8s-core"],
  tldr: {
    t: "Pod “chết oan” thường do cấu hình: liveness quá gắt, thiếu readiness, memory limit thấp, thiếu requests, thiếu PodDisruptionBudget. Dữ liệu riêng từng bản thì dùng **StatefulSet**.",
    why: "Kubelet tin probe, scheduler tin requests, kernel áp limits, controller tôn trọng PDB. Liveness cài sai có thể gây cascading failure (https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/).",
  },
  story: {
    problem: "Black Friday tải gấp 5, liveness timeout 1 giây làm pod bị restart dây chuyền; HPA không scale vì thiếu CPU request.",
    idea: "Mỗi cơ chế một câu hỏi: khởi động xong chưa, nhận traffic chưa, kẹt phải restart chưa, cần bao nhiêu tài nguyên.",
    tradeoff: "Probe lỏng thì pod kẹt lâu, gắt thì restart oan; mỗi con số phải đo bằng metric thật.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-operations-probes-lifecycle.svg",
      caption: "Liveness và readiness chỉ chạy sau khi startup thành công, và mỗi probe thất bại dẫn tới một việc khác: kill, rút khỏi EndpointSlice, hoặc restart.",
      source: "https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/",
    },
  ],
  table: {
    head: ["Probe", "Thất bại thì", "Dùng để kiểm", "Đừng"],
    rows: [
      {
        cells: ["`startupProbe`", "Kill container, áp restart policy", "Đã khởi động xong (cache, migrate, JIT)", "Bù app chậm bằng liveness rất lỏng"],
        why: "Liveness và readiness chỉ chạy sau khi startup thành công (https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/). Cho 2 phút để lên (`periodSeconds: 5` × `failureThreshold: 24`) mà liveness vẫn bắt kẹt trong khoảng 30 giây.",
      },
      {
        cells: ["`readinessProbe`", "Rút khỏi EndpointSlice; **không** restart", "Nhận request được chưa", "Dùng chung endpoint với liveness"],
        why: "Chạy suốt vòng đời container (https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/). Pod tạm quá tải thì nghỉ nhận traffic rồi quay lại, không mất trạng thái.",
      },
      {
        cells: ["`livenessProbe`", "Kubelet restart container", "Kẹt không tự thoát (deadlock, event loop treo)", "Kiểm DB, service khác; timeout quá ngắn"],
        why: "Chỉ báo lỗi khi app hỏng không phục hồi được. Phụ thuộc DB thì DB chậm làm mọi pod cùng restart: cascading failure (https://kubernetes.io/docs/concepts/configuration/liveness-readiness-startup-probes/).",
      },
    ],
  },
  points: [
    {
      t: "**Mặc định của probe**: `periodSeconds` 10, `timeoutSeconds` 1, `failureThreshold` 3, `successThreshold` 1 (liveness và startup **bắt buộc** 1). HTTP 200–399 là thành công.",
      why: "Nguồn: https://kubernetes.io/docs/reference/kubernetes-api/workload-resources/pod-v1/ và https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/. Timeout 1 giây dễ vượt khi GC dừng hay CPU throttle, nên đặt theo p99 thật.",
    },
    {
      t: "**`requests` xếp lịch, `limits` chặn trần**: vượt CPU bị throttle dù node rảnh, vượt memory có thể bị **OOM kill**. Request thiếu thì bằng limit.",
      why: "OOM kill chỉ xảy ra khi kernel thấy memory pressure (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). Memory không nén được nên đặt request sát limit; cgroup bên dưới ở bài `container-basics`.",
    },
    {
      t: "**QoS class quyết định evict trước**: BestEffort → Burstable → Guaranteed (mọi container CPU và memory request = limit).",
      why: "Khi evict vì thiếu tài nguyên, chỉ pod vượt requests mới là ứng viên (https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/). Không khai requests là tự vào nhóm bị đuổi đầu tiên.",
    },
    {
      t: "**`CrashLoopBackOff`**: restart với độ trễ 10s, 20s, 40s… tối đa 300 giây, reset khi chạy ổn 10 phút.",
      why: "Nguồn: https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/. Sửa xong vẫn có thể chờ tới 5 phút; debug bằng `kubectl logs --previous`, exit code 137 thường là OOM.",
    },
    {
      t: "**Rollout an toàn**: `minReadySeconds` (mặc định 0), `progressDeadlineSeconds` (mặc định 600), CI chạy `kubectl rollout status` rồi rollback khi mã khác 0.",
      why: "Kubernetes **không tự rollback**, chỉ báo condition (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). `minReadySeconds: 0` thì pod ready rồi crash sau 3 giây vẫn tính thành công; xem thêm `k8s-core`, `deployment-safety`.",
    },
    {
      t: "**PodDisruptionBudget** giới hạn pod tắt cùng lúc khi **gián đoạn chủ động** (drain, nâng cấp node); không chặn node chết, rolling update, `kubectl delete pod`.",
      why: "PDB áp qua Eviction API như `kubectl drain`; xoá pod trực tiếp bỏ qua nó (https://kubernetes.io/docs/concepts/workloads/pods/disruptions/). Không có PDB, nâng cấp node pool có thể drain cả 3 replica trong vài phút.",
    },
    {
      t: "**HPA**: `ceil(currentReplicas × currentMetric / desiredMetric)`, mỗi 15 giây, bỏ lệch dưới 10%, scale down lấy đề xuất cao nhất trong 300 giây. Utilization tính **theo request**.",
      why: "Nguồn: https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/. Cùng trang khuyên **xoá `spec.replicas`** khỏi Deployment khi dùng HPA; scale node ở bài `eks`.",
    },
  ],
  sections: [
    {
      title: "Manifest mẫu: Deployment + HPA + PDB",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: apps/v1",
          "kind: Deployment",
          "metadata:",
          "  name: payment",
          "spec:",
          ["  minReadySeconds: 10", "Pod phải ready liên tục 10 giây mới được tính là available."],
          ["  progressDeadlineSeconds: 300", "Rollout không tiến triển trong 5 phút thì báo `ProgressDeadlineExceeded` để CI rollback."],
          "  selector:",
          "    matchLabels:",
          "      app: payment",
          "  template:",
          "    metadata:",
          "      labels:",
          "        app: payment",
          "    spec:",
          ["      terminationGracePeriodSeconds: 30", "Mặc định cũng là 30; đặt rõ để khớp thời gian drain request của app."],
          "      containers:",
          "        - name: app",
          "          image: registry.example.com/payment:1.42.0",
          "          ports:",
          "            - containerPort: 8080",
          "          resources:",
          "            requests:",
          ["              cpu: 500m", "Scheduler xếp pod theo con số này; HPA tính utilization theo nó."],
          "              memory: 512Mi",
          "            limits:",
          ["              memory: 512Mi", "Memory limit = request; không đặt CPU limit để tránh throttle (QoS: Burstable)."],
          "          startupProbe:",
          "            httpGet:",
          "              path: /healthz",
          "              port: 8080",
          "            periodSeconds: 5",
          ["            failureThreshold: 24", "Cho tối đa 5 × 24 = 120 giây để khởi động; liveness chỉ chạy sau khi startup thành công."],
          "          readinessProbe:",
          "            httpGet:",
          ["              path: /ready", "Kiểm được nhận traffic chưa (đã warm up, còn connection pool)."],
          "              port: 8080",
          "            periodSeconds: 5",
          "          livenessProbe:",
          "            httpGet:",
          ["              path: /healthz", "Chỉ kiểm process còn phản hồi; không gọi DB hay service khác."],
          "              port: 8080",
          "            periodSeconds: 10",
          "            timeoutSeconds: 2",
          "            failureThreshold: 3",
          "---",
          "apiVersion: autoscaling/v2",
          "kind: HorizontalPodAutoscaler",
          "metadata:",
          "  name: payment",
          "spec:",
          "  scaleTargetRef:",
          "    apiVersion: apps/v1",
          "    kind: Deployment",
          "    name: payment",
          ["  minReplicas: 3", "Deployment không khai `replicas`: HPA giữ con số này."],
          "  maxReplicas: 20",
          "  metrics:",
          "    - type: Resource",
          "      resource:",
          "        name: cpu",
          "        target:",
          "          type: Utilization",
          ["          averageUtilization: 70", "70% của CPU request trung bình trên các pod."],
          "---",
          "apiVersion: policy/v1",
          "kind: PodDisruptionBudget",
          "metadata:",
          "  name: payment",
          "spec:",
          ["  minAvailable: 2", "Drain node chỉ được evict khi còn ít nhất 2 pod available."],
          "  selector:",
          "    matchLabels:",
          "      app: payment",
        ],
      },
    },
    {
      title: "StatefulSet: khi mỗi pod có danh tính và dữ liệu riêng",
      table: {
        head: ["Đặc điểm", "Hành vi", "Hệ quả khi vận hành"],
        rows: [
          {
            cells: ["Tên và DNS cố định", "`db-0`, `db-1`, DNS `<pod>.<service>.<ns>.svc.cluster.local`", "Phải tự tạo headless Service"],
            why: "StatefulSet cần headless Service lo danh tính mạng và bạn tự tạo nó (https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/). Client nhờ đó gọi đúng primary `db-0`.",
          },
          {
            cells: ["Volume riêng theo pod", "`volumeClaimTemplates`: PVC mỗi pod, tạo lại giữ PVC", "Scale down, xoá **không** xoá PVC"],
            why: "Để bảo vệ dữ liệu. Scale 5 về 3 vẫn giữ PVC của pod 3, 4 (vẫn tốn dung lượng); scale lên lại thì nhận dữ liệu cũ.",
          },
          {
            cells: ["Thứ tự", "Tạo 0 tới N-1, xoá ngược lại (`OrderedReady`)", "Pod 0 kẹt thì cả StatefulSet kẹt"],
            why: "Pod sau chỉ tạo khi các pod trước Running và Ready (https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/). Không cần thứ tự thì `podManagementPolicy: Parallel` nhanh hơn.",
          },
          {
            cells: ["Rolling update", "Ordinal giảm dần; dưới `partition` giữ bản cũ", "`partition` làm canary; template lỗi phải xoá tay"],
            why: "Pod có ordinal ≥ `partition` mới được cập nhật. Với `OrderedReady`, sửa template chưa đủ, phải xoá pod đã chạy cấu hình lỗi (https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/).",
          },
        ],
      },
    },
    {
      title: "Migration database trước rollout",
      flow: true,
      points: [
        {
          t: "**Làm schema tương thích hai bản**: bản app cũ và mới chạy được trên cùng schema (expand, rồi contract).",
          why: "Rolling update có lúc pod cũ và mới cùng chạy, nên schema phải phục vụ cả hai. Không xoá hay đổi tên cột trong một lần phát hành: thêm cột và ghi cả hai, backfill, chuyển đọc, cuối cùng mới xoá cột cũ ở bản sau.",
        },
        {
          t: "**Chạy migration bằng Job riêng**, không chạy trong lúc app khởi động.",
          why: "Chạy lúc khởi động thì mỗi replica tranh nhau khoá schema, và lỗi DDL làm pod crash lặp. Job (`restartPolicy: Never` hoặc `OnFailure`) chạy một lần với `backoffLimit` mặc định 6 (https://kubernetes.io/docs/concepts/workloads/controllers/job/). Đặt `activeDeadlineSeconds` để Job treo không chặn mãi.",
        },
        {
          t: "**Chờ Job xong rồi mới rollout** bằng `kubectl wait --for=condition=complete job/<tên> --timeout=...`.",
          why: "Hết `--timeout` (mặc định 30s) thì lệnh bỏ chờ và báo `timed out waiting for the condition`; CI phải coi đó là lỗi để dừng pipeline, không deploy lên schema chưa sẵn sàng (https://kubernetes.io/docs/reference/kubectl/generated/kubectl_wait/). Job fail thì không rollout, pod cũ vẫn phục vụ.",
        },
        {
          t: "**Rollout app**: `kubectl set image` hoặc áp manifest mới, theo dõi bằng `kubectl rollout status`.",
          why: "Rollout chỉ khởi động khi Pod template (`.spec.template`) đổi (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). Đặt `ttlSecondsAfterFinished` cho Job để Kubernetes dọn Job và pod đã xong.",
        },
      ],
    },
    {
      title: "Rollback và schema database",
      points: [
        {
          t: "`kubectl rollout undo` chỉ quay Pod template, **không** hoàn tác schema.",
          why: "Lệnh đưa Deployment về revision trước, kể cả `--to-revision=N` (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). Vì schema đã tương thích hai bản, app cũ vẫn chạy được trên schema mới.",
        },
        {
          t: "Migration hỏng thì viết migration tiến mới, không sửa tay hay xoá ngược.",
          why: "Công cụ như Flyway lưu checksum từng migration đã chạy; sửa file đó làm `validate` báo lệch checksum (https://documentation.red-gate.com/flyway/reference/commands/validate). Dữ liệu hỏng thì khôi phục từ snapshot hoặc point-in-time recovery sang cluster tạm để kiểm tra trước.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Bật migration tự động khi app khởi động trên nhiều replica.",
          why: "Nhiều pod cùng chạy DDL trên bảng lớn gây khoá và timeout. Tách migration thành Job một lần như ở trên.",
        },
        {
          t: "Liveness và readiness dùng chung một endpoint kiểm cả DB.",
          why: "DB chậm thì readiness rút pod (đúng) nhưng liveness cũng restart pod (sai), chỉ dồn tải lên pod còn lại.",
        },
        {
          t: "Để `spec.replicas` trong manifest khi đã có HPA.",
          why: "Mỗi lần `kubectl apply` kéo số pod về giá trị trong file (ví dụ 3) giữa lúc HPA đang giữ 15.",
        },
        {
          t: "Không đặt requests cho container.",
          why: "Pod thành BestEffort, scheduler xếp quá tải, HPA theo CPU không có mẫu số.",
        },
        {
          t: "Chạy database trên StatefulSet mà không có kế hoạch backup và failover.",
          why: "StatefulSet chỉ giữ tên và volume, không biết replication hay bầu leader; phần đó do database hoặc operator lo.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Pod cứ bị restart: `kubectl describe pod` (OOMKilled, liveness failed, exit code), `kubectl logs --previous`, rồi xem probe và limits.",
      why: "OOM, liveness quá gắt, crash lúc khởi động đều hiện ra ở `describe` và log lần chạy trước.",
    },
    "Autoscaling có hai lớp: HPA thêm pod theo metric (cần requests), node autoscaler thêm node khi pod Pending.",
  ],
  cards: [
    [
      "Ba QoS class và thứ tự bị evict?",
      "BestEffort (không request/limit) trước, rồi Burstable, cuối cùng Guaranteed (mọi container request = limit cho cả CPU và memory).",
    ],
    [
      "HPA không scale dù CPU cao. Nguyên nhân hay gặp?",
      "Không khai CPU request, Metrics API chưa có (thường do metrics-server), hoặc đã chạm `maxReplicas`.",
    ],
    [
      "Rollout kẹt quá `progressDeadlineSeconds` thì Kubernetes có tự rollback không?",
      "Không. Nó chỉ đặt condition `ProgressDeadlineExceeded`; `kubectl rollout status` trả mã khác 0 để CI rollback.",
    ],
  ],
  related: ["k8s-reconcile", "eks-flow"],
});
