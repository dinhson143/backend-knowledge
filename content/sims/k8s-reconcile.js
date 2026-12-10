BK.sim({
  id: "k8s-reconcile",
  title: "Reconcile loop: pod chết thì ai dựng lại?",
  topics: ["k8s-core", "k8s-operators"],
  scenario: "Deployment `web` khai báo `replicas: 3`, selector `app=web`; Service `web` chọn pod theo cùng label, ba pod chạy trên hai node.",
  context: "Không ai ra lệnh \"tạo lại pod\": mỗi **controller** lặp mãi, so `spec` với trạng thái thật qua **API server** rồi ghi phần lệch trở lại (https://kubernetes.io/docs/concepts/architecture/controller/). Theo dõi chữ dưới API server (pod mong muốn/đang có), dưới từng node và dưới Service (endpoint).",
  h: 380,
  nodes: [
    { id: "api", x: 400, y: 50, label: "API server + etcd", w: 190, s: "web: muốn 3 · có 3" },
    { id: "rs", x: 120, y: 170, label: "ReplicaSet controller", w: 190 },
    { id: "sch", x: 170, y: 300, label: "Scheduler", w: 150 },
    { id: "n1", x: 690, y: 140, label: "Node 1 · kubelet", w: 170, s: "web-a, web-b" },
    { id: "n2", x: 630, y: 270, label: "Node 2 · kubelet", w: 170, s: "web-c" },
    { id: "svc", x: 360, y: 330, label: "Service web", w: 160, s: "endpoint: a, b, c" },
  ],
  links: [["api", "rs"], ["api", "sch"], ["api", "n1"], ["api", "n2"], ["api", "svc"], ["svc", "n1"], ["svc", "n2"]],
  variants: [
    {
      name: "Pod bị xoá",
      steps: [
        {
          note: "Ai đó chạy `kubectl delete pod web-c` (hoặc pod bị evict), kubelet trên Node 2 dừng container.",
          msgs: [["api", "n2", "xoá web-c", "err"]],
          set: { n2: "(trống)", api: "web: muốn 3 · có 2" },
          bad: ["n2"],
          detail: "Kubernetes không sửa pod cũ mà thay bằng pod mới, tên mới, IP mới (https://kubernetes.io/docs/concepts/workloads/pods/). Kubelet gửi `SIGTERM`, chờ grace period rồi dọn.",
        },
        {
          note: "EndpointSlice controller thấy pod không còn nên rút `web-c` khỏi Service.",
          msgs: [["api", "svc", "bỏ endpoint c", "warn"]],
          set: { svc: "endpoint: a, b" },
          detail: "Controller quét pod khớp selector và cập nhật EndpointSlice (https://kubernetes.io/docs/concepts/services-networking/service/). kube-proxy đọc EndpointSlice nên traffic mới không còn tới `web-c`.",
        },
        {
          note: "ReplicaSet controller thấy muốn 3 mà đang có 2 nên tạo object pod mới `web-d` (chưa có node).",
          msgs: [["api", "rs", "watch: 2/3"], ["rs", "api", "tạo pod web-d", "ok"]],
          set: { api: "web: muốn 3 · có 3 (web-d Pending)" },
          detail: "Controller không chạy container nào, chỉ ghi object Pod mới với `nodeName` trống. Toàn bộ \"tự chữa lành\" là vòng lặp so số pod khớp selector với `replicas`.",
        },
        {
          note: "Scheduler thấy pod chưa có node nên chọn Node 2 (đủ CPU/RAM theo `requests`) và ghi `nodeName`.",
          msgs: [["api", "sch", "pod Pending"], ["sch", "api", "bind web-d → Node 2", "ok"]],
          detail: "Scheduler lọc node theo `requests`, nodeSelector, taint rồi chấm điểm các node còn lại (https://kubernetes.io/docs/concepts/scheduling-eviction/kube-scheduler/). Không node nào hợp thì pod nằm `Pending`.",
        },
        {
          note: "Kubelet trên Node 2 thấy pod được gán cho mình, kéo image qua CRI, chạy container, readiness probe pass.",
          msgs: [["api", "n2", "web-d gán cho bạn"], ["n2", "api", "web-d Running, Ready", "ok"]],
          set: { n2: "web-d · Ready" },
          good: ["n2"],
          detail: "Kubelet watch pod có `nodeName` của nó, chạy qua CRI rồi báo trạng thái lên API server. Pod chỉ `Ready` khi readiness probe pass, nên app khởi động chậm không nhận traffic sớm.",
        },
        {
          note: "EndpointSlice cập nhật: Service có lại 3 endpoint.",
          msgs: [["api", "svc", "thêm endpoint d", "ok"], ["svc", "n2", "traffic → web-d", "ok"]],
          set: { svc: "endpoint: a, b, d", api: "web: muốn 3 · có 3" },
          good: ["svc"],
          lesson: "Mỗi controller đọc API server, sửa phần lệch của mình rồi ghi lại, không ai gọi ai, nên hệ thống tự phục hồi mà không cần kịch bản cho từng sự cố.",
          detail: "Client gọi tên DNS của Service nên không biết `web-c` đã thành `web-d`. Cùng vòng lặp này xử lý pod crash, node chết, scale tay hay deploy bản mới.",
        },
      ],
    },
    {
      name: "Đổi label của pod",
      steps: [
        {
          note: "Để debug, bạn sửa label pod `web-c` thành `app=web-debug`.",
          msgs: [["api", "n2", "label web-c → web-debug", "warn"]],
          set: { n2: "web-c (app=web-debug)" },
          detail: "Pod vẫn chạy bình thường. Kubernetes nối mọi thứ bằng **label selector**, không bằng tên, nên đổi label là đổi chủ của pod.",
        },
        {
          note: "ReplicaSet đếm pod khớp `app=web`: chỉ còn 2 nên tạo pod mới.",
          msgs: [["api", "rs", "watch: 2/3"], ["rs", "api", "tạo pod web-d", "ok"]],
          set: { api: "web: muốn 3 · có 2 khớp selector" },
          detail: "ReplicaSet đếm pod khớp selector, không nhớ theo tên. `web-c` không còn khớp nên bị coi như không tồn tại.",
        },
        {
          note: "Service cũng rút `web-c`; pod mới được xếp lịch và chạy.",
          msgs: [{ par: [["api", "svc", "bỏ c, thêm d", "warn"], ["api", "n1", "web-d gán cho bạn"]] }],
          set: { svc: "endpoint: a, b, d", n1: "web-a, web-b, web-d", api: "web: muốn 3 · có 3 khớp selector" },
          lesson: "Đổi label là cách tách một pod khỏi ReplicaSet và Service để debug mà không giảm công suất: ReplicaSet tạo pod thay thế, còn pod cũ thành mồ côi và bạn phải tự xoá sau.",
          detail: "Giờ có 4 pod chạy nhưng chỉ 3 nhận traffic. ReplicaSet và EndpointSlice cùng dùng label nên cùng phản ứng; tài liệu Kubernetes ghi đúng cách này để tách pod ra debug (https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/#isolating-pods-from-a-replicaset). Chiều ngược lại thì nguy hiểm: tạo pod khác có label trùng selector thì ReplicaSet nhận nó làm của mình và xoá ngay vì vượt số `replicas` (https://kubernetes.io/docs/concepts/workloads/controllers/replicaset/#non-template-pod-acquisitions).",
        },
      ],
    },
  ],
});
