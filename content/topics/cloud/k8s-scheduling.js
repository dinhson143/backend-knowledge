BK.topic({
  id: "k8s-scheduling",
  track: "cloud",
  section: "cloud-k8s",
  title: "Scheduling nâng cao trên Kubernetes",
  goal: "Đặt pod đúng node, rải theo zone và ưu tiên pod quan trọng khi thiếu chỗ",
  needs: ["k8s-core", "k8s-operations"],
  tldr: {
    t: "Scheduler lọc node rồi chấm điểm. **Affinity** kéo pod về node, **taint** đẩy pod ra trừ khi có toleration, **topology spread** rải pod theo zone, PriorityClass quyết định ai được đuổi pod khác.",
    why: "Mỗi cơ chế là một điều kiện lọc (cứng) hoặc một điểm cộng (mềm) trong vòng xếp lịch (https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/). Không node nào qua bộ lọc thì pod `Pending`, và chỉ khi đó preemption mới chạy.",
  },
  story: {
    problem: "Ba replica rơi chung một zone, zone sập là service chết; job batch chiếm hết node GPU của model serving.",
    idea: "Khai ràng buộc đặt pod trong manifest: rải theo zone, dành node riêng, và đánh mức ưu tiên.",
    tradeoff: "Ràng buộc cứng càng nhiều thì càng dễ `Pending`; ràng buộc mềm thì không có gì bảo đảm.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-scheduling-preemption.svg",
      caption: "Scheduler lọc rồi chấm điểm node; khi không node nào qua lọc, preemption chọn node có pod priority thấp hơn, đuổi nạn nhân và xếp pod vào đó.",
      source: "https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/",
    },
  ],
  table: {
    head: ["Cơ chế", "Khai ở đâu", "Làm gì", "Cứng hay mềm"],
    rows: [
      {
        cells: ["`nodeSelector`", "Pod", "Chỉ xếp vào node có đủ các label đã ghi.", "Cứng"],
        why: "Cách đơn giản nhất để chọn node theo label (https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/). Không có toán tử nào ngoài khớp đúng mọi label.",
      },
      {
        cells: ["Node affinity", "Pod", "Chọn node theo biểu thức label như `In`, `NotIn`, `Exists`.", "`required…` cứng, `preferred…` mềm"],
        why: "Toán tử gồm `In`, `NotIn`, `Exists`, `DoesNotExist`, `Gt`, `Lt`. Luật `preferred` có `weight` 1–100, cộng vào điểm của node khớp (https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/).",
      },
      {
        cells: ["Pod affinity / anti-affinity", "Pod", "Đặt gần hoặc tránh pod khác trong cùng một topology domain.", "Cả hai dạng"],
        why: "Luật đọc label của pod đang chạy, không đọc label node. `topologyKey` chọn domain: `kubernetes.io/hostname` là từng node, `topology.kubernetes.io/zone` là từng zone.",
      },
      {
        cells: ["Taint + toleration", "Taint ở node, toleration ở pod", "Node đẩy mọi pod không có toleration khớp.", "Tuỳ effect"],
        why: "Toleration chỉ cho phép xếp vào node có taint, không bảo đảm pod sẽ vào đó (https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/). `operator` mặc định `Equal`; `Exists` khớp mọi value của key.",
      },
      {
        cells: ["Topology spread", "Pod", "Giữ chênh lệch số pod giữa các domain không quá `maxSkew`.", "`DoNotSchedule` cứng, `ScheduleAnyway` mềm"],
        why: "`whenUnsatisfiable` mặc định `DoNotSchedule` (https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/). Skew là số pod khớp `labelSelector` ở domain đó trừ số pod của domain ít nhất.",
      },
      {
        cells: ["PriorityClass", "Cluster, pod trỏ bằng `priorityClassName`", "Xếp pod ưu tiên cao trước, cho phép đuổi pod thấp hơn.", "Không lọc node"],
        why: "Priority không đổi node nào hợp lệ; nó đổi thứ tự trong hàng đợi và mở đường preemption khi pod không vừa node nào (https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/).",
      },
    ],
  },
  points: [
    {
      t: "**`IgnoredDuringExecution`**: đổi label node sau khi pod đã chạy thì pod vẫn ở lại.",
      why: "Affinity chỉ được xét lúc xếp lịch (https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/). Muốn đuổi pod khỏi node đang chạy thì dùng taint `NoExecute`, không dùng affinity.",
    },
    {
      t: "**Taint không kéo pod về**: node riêng cần taint để chặn pod lạ, cộng label và node affinity để pod của nhóm chỉ vào đó.",
      why: "Taint chỉ đẩy pod không có toleration; pod có toleration vẫn được xếp vào node khác (https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/). Trang taint gợi ý taint `dedicated=groupName:NoSchedule` cộng label `dedicated=groupName` và luật node affinity.",
    },
    {
      t: "**Ba effect của taint**: `NoSchedule` chặn pod mới, `PreferNoSchedule` cố tránh, `NoExecute` đuổi cả pod đang chạy.",
      why: "`NoSchedule` không đuổi pod đã chạy. Với `NoExecute`, pod có toleration kèm `tolerationSeconds` ở lại đúng chừng ấy giây rồi bị đuổi; không ghi `tolerationSeconds` thì ở lại mãi (https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/).",
    },
    {
      t: "**Node chết thì pod chờ 5 phút** mới bị đuổi, vì Kubernetes tự thêm toleration `not-ready` và `unreachable` với `tolerationSeconds: 300`.",
      why: "Node controller gắn taint `NoExecute` `node.kubernetes.io/not-ready` hoặc `node.kubernetes.io/unreachable` khi condition `Ready` là `False` hoặc `Unknown`. Pod của DaemonSet có toleration không giới hạn thời gian nên không bị đuổi (https://kubernetes.io/docs/concepts/scheduling-eviction/taint-and-toleration/).",
    },
    {
      t: "**Pod anti-affinity tốn CPU scheduler**: tài liệu không khuyên dùng ở cluster trên vài trăm node; rải replica thì dùng topology spread.",
      why: "Tài liệu ghi luật này cần xử lý nhiều và làm chậm scheduling đáng kể ở cluster lớn (https://kubernetes.io/docs/concepts/scheduling-eviction/assign-pod-node/). Khi cluster bật admission controller `LimitPodHardAntiAffinityTopology`, anti-affinity `required` chỉ được dùng `topologyKey` là `kubernetes.io/hostname`.",
    },
    {
      t: "**Topology spread có mặc định ngầm**: `maxSkew` 3 theo hostname và 5 theo zone, đều `ScheduleAnyway`, chỉ cho pod không tự khai constraint.",
      why: "Mặc định này chỉ áp cho pod thuộc Service, ReplicaSet, StatefulSet hoặc ReplicationController và chỉ cộng điểm, không chặn (https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/). Node thiếu label zone thì plugin không chấm điểm node đó.",
    },
    {
      t: "**Spread không tự cân lại**: scale down hay xoá pod có thể làm lệch, cần công cụ ngoài như Descheduler.",
      why: "Constraint chỉ được xét lúc xếp pod mới; tài liệu ghi rõ không bảo đảm vẫn thoả sau khi pod bị xoá (https://kubernetes.io/docs/concepts/scheduling-eviction/topology-spread-constraints/). Descheduler đuổi pod lệch để scheduler xếp lại.",
    },
  ],
  sections: [
    {
      title: "Preemption: pod ưu tiên cao chen chỗ",
      intro: "Preemption chỉ chạy khi pod không vừa node nào. Bốn bước dưới đây đi theo thứ tự.",
      flow: true,
      points: [
        {
          t: "**Tìm node khả thi** — scheduler tìm node mà nếu bỏ các pod priority thấp hơn thì pod mới vừa.",
          why: "Pod có `preemptionPolicy: Never` vào hàng đợi trước pod thấp hơn nhưng không được đuổi ai. Node chỉ được xét khi pod mới không có affinity với chính các pod thấp hơn sẽ bị bỏ (https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/).",
        },
        {
          t: "**Chọn nạn nhân** — ưu tiên nạn nhân không làm vỡ PodDisruptionBudget, nhưng không có thì vẫn đuổi.",
          why: "Tài liệu ghi PDB được hỗ trợ nhưng không bảo đảm. Preemption chỉ xét priority, không xét QoS class (https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/). PDB và QoS ở topic khác. Xem Chạy ổn định trên Kubernetes.",
        },
        {
          t: "**Đánh dấu `nominatedNodeName`** — pod mới ghi node dự kiến, nạn nhân tắt theo grace period của chúng.",
          why: "Có khoảng trễ giữa lúc đuổi và lúc pod mới chạy, bằng grace period của nạn nhân. Muốn ngắn thì đặt grace period nhỏ cho pod priority thấp (https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/).",
        },
        {
          t: "**Xếp pod** — scheduler thử node đã đánh dấu trước, nhưng có thể chọn node khác vừa trống.",
          why: "Nếu pod priority cao hơn chiếm node đó, scheduler xoá `nominatedNodeName` để pod mới preempt chỗ khác. Không có preemption xuyên node: pod ở node khác cùng zone không bị đuổi để thoả anti-affinity theo zone.",
        },
      ],
    },
    {
      title: "Trường của PriorityClass",
      table: {
        head: ["Trường", "Giá trị", "Cần nhớ"],
        rows: [
          {
            cells: ["`value`", "Số nguyên 32 bit, tối đa 1000000000", "Số lớn hơn dành cho class hệ thống."],
            why: "`system-cluster-critical` và `system-node-critical` có sẵn với giá trị 2000000000 và 2000001000. Tên class do người dùng tạo không được bắt đầu bằng `system-` (https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/).",
          },
          {
            cells: ["`globalDefault`", "`true` hoặc `false`", "Chỉ một class được làm mặc định cho pod không khai class."],
            why: "Không có class mặc định thì pod không khai `priorityClassName` có priority 0. Thêm class mặc định không đổi priority của pod đang chạy (https://kubernetes.io/docs/concepts/scheduling-eviction/pod-priority-preemption/).",
          },
          {
            cells: ["`preemptionPolicy`", "`PreemptLowerPriority` (mặc định) hoặc `Never`", "`Never` được xếp trước nhưng không đuổi pod khác."],
            why: "Pod `Never` vẫn có thể bị pod priority cao hơn đuổi. Hợp cho job quan trọng cần chạy sớm mà không được làm gián đoạn service đang chạy.",
          },
        ],
      },
    },
    {
      title: "Manifest mẫu: rải theo zone, node riêng, priority",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: scheduling.k8s.io/v1",
          "kind: PriorityClass",
          "metadata:",
          "  name: online-critical",
          ["value: 100000", "Cao hơn class của job batch; pod không khai class có priority 0."],
          "globalDefault: false",
          "description: \"Service phục vụ user, được đuổi job batch khi thiếu chỗ.\"",
          "---",
          "apiVersion: apps/v1",
          "kind: Deployment",
          "metadata:",
          "  name: checkout",
          "spec:",
          "  replicas: 6",
          "  selector:",
          "    matchLabels:",
          "      app: checkout",
          "  template:",
          "    metadata:",
          "      labels:",
          "        app: checkout",
          "    spec:",
          "      priorityClassName: online-critical",
          "      topologySpreadConstraints:",
          "        - maxSkew: 1",
          ["          topologyKey: topology.kubernetes.io/zone", "Mỗi zone là một domain; 6 replica qua 3 zone thành 2-2-2."],
          ["          whenUnsatisfiable: DoNotSchedule", "Cứng: thà `Pending` còn hơn dồn vào một zone."],
          "          labelSelector:",
          "            matchLabels:",
          "              app: checkout",
          "        - maxSkew: 1",
          "          topologyKey: kubernetes.io/hostname",
          ["          whenUnsatisfiable: ScheduleAnyway", "Mềm: cố rải theo node nhưng không chặn khi thiếu node."],
          "          labelSelector:",
          "            matchLabels:",
          "              app: checkout",
          "      tolerations:",
          "        - key: dedicated",
          "          operator: Equal",
          "          value: online",
          ["          effect: NoSchedule", "Cho phép vào node có taint `dedicated=online:NoSchedule`."],
          "      affinity:",
          "        nodeAffinity:",
          "          requiredDuringSchedulingIgnoredDuringExecution:",
          "            nodeSelectorTerms:",
          "              - matchExpressions:",
          "                  - key: dedicated",
          "                    operator: In",
          ["                    values: [\"online\"]", "Toleration chỉ cho phép; affinity mới buộc pod vào nhóm node này."],
          "      containers:",
          "        - name: app",
          "          image: registry.example.com/checkout:2.3.0",
          "          resources:",
          "            requests:",
          "              cpu: 250m",
          "              memory: 256Mi",
        ],
      },
    },
  ],
  tips: [
    "Hỏi “đảm bảo HA cho 3 replica” thì nói topology spread theo zone với `DoNotSchedule`, cộng PodDisruptionBudget cho lúc drain node.",
  ],
  cards: [
    [
      "Đã thêm toleration mà pod vẫn chạy ở node thường. Vì sao?",
      "Toleration chỉ cho phép vào node có taint, không kéo pod về đó. Cần thêm node affinity theo label của nhóm node.",
    ],
    [
      "Pod `Pending` vì topology spread `DoNotSchedule` không thoả. Sửa thế nào?",
      "Thêm node ở zone thiếu, nới `maxSkew`, hoặc đổi sang `ScheduleAnyway` nếu chấp nhận lệch.",
    ],
    [
      "PriorityClass `preemptionPolicy: Never` khác priority thấp thế nào?",
      "Pod vẫn được xếp trước pod priority thấp hơn trong hàng đợi, nhưng không đuổi pod nào để lấy chỗ.",
    ],
  ],
});
