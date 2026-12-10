BK.topic({
  id: "k8s-operations",
  track: "cloud",
  section: "cloud-k8s",
  title: "Chạy ổn định trên Kubernetes",
  goal: "Đặt probe, requests/limits, rollout, StatefulSet để pod không chết oan",
  needs: ["k8s-core"],
  tldr: {
    t: "Pod “chết oan” thường do cấu hình: liveness quá gắt, thiếu readiness, memory limit thấp, thiếu requests, thiếu PodDisruptionBudget. Dữ liệu riêng từng bản thì dùng **StatefulSet**.",
    why: "Kubelet tin probe, scheduler tin requests, kernel áp limits, controller tôn trọng PDB. Liveness cài sai có thể gây cascading failure (https://kubernetes.io/docs/concepts/workloads/pods/probes/).",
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
    {
      src: "content/svg/k8s-operations-migration-job.svg",
      caption: "Migration trước rollout: schema expand, Job chạy riêng, CI chờ Job complete rồi mới rollout; Job lỗi thì dừng và pod cũ vẫn phục vụ.",
      source: "https://kubernetes.io/docs/concepts/workloads/controllers/job/",
    },
  ],
  table: {
    head: ["Probe", "Thất bại thì", "Dùng để kiểm", "Đừng"],
    rows: [
      {
        cells: ["`startupProbe`", "Kill container, áp restart policy", "Đã khởi động xong (cache, migrate, JIT)", "Bù app chậm bằng liveness rất lỏng"],
        why: "Liveness và readiness chỉ chạy sau khi startup thành công (https://kubernetes.io/docs/concepts/workloads/pods/probes/). Cho 2 phút để lên (`periodSeconds: 5` × `failureThreshold: 24`) mà liveness vẫn bắt kẹt trong khoảng 30 giây.",
      },
      {
        cells: ["`readinessProbe`", "Rút khỏi EndpointSlice; **không** restart", "Nhận request được chưa", "Dùng chung endpoint với liveness"],
        why: "Chạy suốt vòng đời container (https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/). Pod tạm quá tải thì nghỉ nhận traffic rồi quay lại, không mất trạng thái.",
      },
      {
        cells: ["`livenessProbe`", "Kubelet restart container", "Kẹt không tự thoát (deadlock, event loop treo)", "Kiểm DB, service khác; timeout quá ngắn"],
        why: "Chỉ báo lỗi khi app hỏng không phục hồi được. Phụ thuộc DB thì DB chậm làm mọi pod cùng restart: cascading failure (https://kubernetes.io/docs/concepts/workloads/pods/probes/).",
      },
    ],
  },
  points: [
    {
      t: "**Mặc định của probe**: `periodSeconds` 10, `timeoutSeconds` 1, `failureThreshold` 3, `successThreshold` 1 (liveness và startup **bắt buộc** 1). HTTP 200–399 là thành công.",
      why: "Timeout 1 giây dễ vượt khi GC dừng hay CPU throttle, nên đặt theo p99 thật (https://kubernetes.io/docs/reference/kubernetes-api/core/pod-v1/, https://kubernetes.io/docs/tasks/configure-pod-container/configure-liveness-readiness-startup-probes/).",
    },
    {
      t: "**`requests` xếp lịch, `limits` chặn trần**: vượt CPU bị throttle dù node rảnh, vượt memory có thể bị **OOM kill**. Request thiếu thì bằng limit.",
      why: "OOM kill chỉ xảy ra khi kernel thấy memory pressure (https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/). Chọn con số từ metric thật, đọc throttling và OOMKilled: xem Rightsizing Pod trên Kubernetes.",
    },
    {
      t: "**QoS class quyết định evict trước**: BestEffort → Burstable → Guaranteed (mọi container CPU và memory request = limit).",
      why: "Khi evict vì thiếu tài nguyên, chỉ pod vượt requests mới là ứng viên (https://kubernetes.io/docs/concepts/workloads/pods/pod-qos/). Không khai requests là tự vào nhóm bị đuổi đầu tiên.",
    },
    {
      t: "**`CrashLoopBackOff`**: restart với độ trễ 10s, 20s, 40s… tối đa 300 giây, reset khi chạy ổn 10 phút.",
      why: "Sửa xong vẫn có thể chờ tới 5 phút; debug bằng `kubectl logs --previous`, exit code 137 thường là OOM (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/).",
    },
    {
      t: "**Rollout an toàn**: `minReadySeconds` (mặc định 0), `progressDeadlineSeconds` (mặc định 600), CI chạy `kubectl rollout status` rồi rollback khi mã khác 0.",
      why: "Kubernetes **không tự rollback**, chỉ báo condition (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). `minReadySeconds: 0` thì pod ready rồi crash sau 3 giây vẫn tính thành công; xem thêm Kubernetes căn bản, Zero-downtime Deployment.",
    },
    {
      t: "**PodDisruptionBudget** giới hạn pod tắt cùng lúc khi **gián đoạn chủ động** (drain, nâng cấp node); không chặn node chết, rolling update, `kubectl delete pod`.",
      why: "PDB áp qua Eviction API như `kubectl drain`; xoá pod trực tiếp bỏ qua nó (https://kubernetes.io/docs/concepts/workloads/pods/disruptions/). Không có PDB, nâng cấp node pool có thể drain cả 3 replica trong vài phút.",
    },
    {
      t: "**HPA** tính số replica bằng `ceil(currentReplicas × currentMetric / desiredMetric)`; utilization tính **theo request**.",
      why: "HPA chạy mỗi 15 giây, bỏ qua lệch dưới 10%, và khi scale down lấy đề xuất cao nhất trong 300 giây (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). Không khai CPU request thì HPA theo CPU không có mẫu số để tính; scale node ở bài EKS chuyên sâu.",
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
            why: "Để bảo vệ dữ liệu. Scale 5 về 3 vẫn giữ PVC của pod 3, 4 (vẫn tốn dung lượng); scale lên lại thì nhận dữ liệu cũ. Xem Kubernetes Storage: PV, PVC, CSI.",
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
          why: "Rolling update có lúc pod cũ và mới cùng chạy, nên schema phải phục vụ cả hai. Các bước expand/contract xem Zero-downtime Deployment.",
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
      title: "Job: ba kiểu chạy, giới hạn retry và dọn dẹp",
      intro: "Job thay pod lỗi bằng pod mới tới khi đủ `completions` pod thành công, chạy cùng lúc tối đa `parallelism` pod; hai trường này quyết định kiểu Job (https://kubernetes.io/docs/concepts/workloads/controllers/job/).",
      table: {
        head: ["Kiểu", "Khai báo", "Xong khi", "Dùng cho"],
        rows: [
          {
            cells: ["Không song song", "Bỏ trống cả hai, mặc định đều là 1", "Một pod thành công", "Migration, backfill một lần"],
            why: "Job chỉ tạo pod mới khi pod trước lỗi, nên lúc chạy bình thường cả Job chỉ có một pod.",
          },
          {
            cells: ["Số lần hoàn thành cố định", "`completions: N`, `parallelism` mặc định 1", "Đủ N pod thành công", "Việc chia sẵn được thành N phần"],
            why: "Số pod chạy cùng lúc không vượt số lần hoàn thành còn thiếu, nên `parallelism` lớn hơn bị bỏ qua. Thêm `completionMode: Indexed` thì mỗi pod nhận một chỉ số để tự chọn shard; cách chia shard và retry theo chỉ số xem Job Scheduling & Delayed Jobs.",
          },
          {
            cells: ["Work queue", "Bỏ trống `completions`, đặt `parallelism`", "Một pod thành công và mọi pod đã dừng", "Nhiều worker cùng rút việc từ queue"],
            why: "Pod tự hỏi queue hay service ngoài để biết lấy việc gì và khi nào hết việc. Sau khi một pod thành công, Job không tạo pod mới, nên pod chỉ được thoát thành công khi queue đã thật sự cạn.",
          },
        ],
      },
      points: [
        {
          t: "**`activeDeadlineSeconds` được ưu tiên hơn `backoffLimit`**: hết thời hạn thì Job Failed với lý do `DeadlineExceeded`, dù còn lượt retry.",
          why: "Mọi pod đang chạy bị dừng. Job đang retry pod lỗi cũng không tạo thêm pod khi đã chạm thời hạn (https://kubernetes.io/docs/concepts/workloads/controllers/job/). Với Job migration ở mục trên, đây là cách chắc chắn để CI nhận kết quả Failed thay vì chờ một pod kẹt.",
        },
        {
          t: "**`podFailurePolicy` tách lỗi vĩnh viễn**: exit code của lỗi logic thì dừng Job ngay (`FailJob`), pod bị evict khi drain node thì không trừ lượt retry (`Ignore`).",
          why: "Không có luật này, lỗi logic bị retry đủ `backoffLimit` lần, còn một đợt nâng cấp node có thể làm Job hết lượt retry dù code không lỗi (https://kubernetes.io/docs/tasks/job/pod-failure-policy/). Chi tiết luật và `backoffLimitPerIndex` xem Job Scheduling & Delayed Jobs.",
        },
        {
          t: "**Cùng một việc có thể chạy hai lần**, kể cả khi `parallelism` và `completions` đều là 1 và `restartPolicy: Never`.",
          why: "Trang Job ghi rõ chương trình đôi khi được khởi động hai lần, và pod mới phải tự xử lý file tạm, lock, output dở dang của lần trước (https://kubernetes.io/docs/concepts/workloads/controllers/job/). Vì vậy migration và backfill phải idempotent: chạy lại không ghi trùng hay hỏng dữ liệu.",
        },
        {
          t: "**Job xong không tự xoá**: đặt `ttlSecondsAfterFinished` để controller xoá Job cùng pod của nó sau N giây kể từ khi Job Complete hoặc Failed.",
          why: "Bỏ trống thì Job và pod nằm lại mãi; `0` nghĩa là xoá ngay khi xong, nên mất cơ hội đọc log của pod lỗi. Controller so timestamp lưu trong Job để biết đã hết TTL chưa, nên lệch đồng hồ trong cluster có thể làm xoá sớm hoặc muộn (https://kubernetes.io/docs/concepts/workloads/controllers/ttlafterfinished/). Job do CronJob tạo thì CronJob tự dọn theo giới hạn lịch sử của nó.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Để `spec.replicas` trong manifest khi đã có HPA.",
          why: "Mỗi lần `kubectl apply` kéo số pod về giá trị trong file (ví dụ 3) giữa lúc HPA đang giữ 15. Trang HPA khuyên xoá trường này khỏi manifest (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/).",
        },
        {
          t: "Chạy database trên StatefulSet mà không có kế hoạch backup và failover.",
          why: "StatefulSet chỉ giữ tên và volume, không biết replication hay bầu leader; phần đó do database hoặc operator lo.",
        },
      ],
    },
  ],
  tips: [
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
