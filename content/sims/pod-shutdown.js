BK.sim({
  id: "pod-shutdown",
  title: "Xoá pod không rớt request: preStop chờ LB cập nhật rồi mới SIGTERM",
  topics: ["graceful-shutdown-drain", "os-signals-shutdown"],
  scenario: "Rolling deploy xoá pod `api-1` trong lúc client vẫn gửi request; so pod có `preStop` sleep với pod không có.",
  context: "Xoá pod thì hai việc chạy **song song**: kubelet bắt đầu tắt pod, còn control plane rút pod khỏi EndpointSlice; kube-proxy và LB nhận thay đổi qua watch nên cập nhật **trễ** (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/). `preStop` chạy xong kubelet mới gửi `SIGTERM`; grace mặc định 30 giây tính cả `preStop` (https://kubernetes.io/docs/concepts/containers/container-lifecycle-hooks/).",
  nodes: [
    { id: "api", x: 110, y: 60, label: "API server", s: "api-1: Running" },
    { id: "kubelet", x: 110, y: 290, label: "kubelet" },
    { id: "eps", x: 400, y: 60, label: "EndpointSlice", s: "api-1 ready" },
    { id: "lb", x: 400, y: 175, label: "kube-proxy / LB", s: "gửi tới api-1" },
    { id: "pod", x: 690, y: 290, label: "Pod api-1", s: "đang phục vụ" },
    { id: "client", x: 690, y: 60, label: "Client" },
  ],
  h: 350,
  variants: [
    {
      name: "Có preStop sleep 10s",
      steps: [
        {
          note: "API server đặt `deletionTimestamp`; đồng hồ grace 30 giây bắt đầu, cùng lúc kubelet và EndpointSlice được báo.",
          msgs: [{ par: [["api", "kubelet", "pod đang xoá"], ["api", "eps", "pod đang xoá"]] }],
          set: { api: "api-1: Terminating · grace 30s", eps: "api-1 ready=false, terminating" },
          detail: "Endpoint chưa bị xoá ngay mà mang điều kiện `terminating`. Trong Kubernetes không cần tự làm fail readiness để rút pod.",
        },
        {
          note: "kubelet chạy **preStop sleep 10s**: app chưa nhận `SIGTERM`, vẫn mở listener.",
          msgs: [["kubelet", "pod", "preStop: sleep 10"]],
          set: { pod: "preStop · vẫn phục vụ" },
          detail: "Hook không chạy song song với signal: TERM chỉ được gửi khi hook kết thúc.",
        },
        {
          note: "LB chưa cập nhật kịp, vẫn gửi request mới tới api-1 — và pod vẫn trả lời được.",
          msgs: [["client", "lb", "GET /orders"], ["lb", "pod", "GET /orders"], ["pod", "client", "200", "ok"]],
          good: ["pod"],
          detail: "Độ trễ cập nhật tuỳ tải của API server và API của load balancer; AWS khuyên dùng `preStop` như `sleep 10` để hoãn `SIGTERM` tới khi các rule đã cập nhật (https://docs.aws.amazon.com/eks/latest/best-practices/load-balancing.html). Sleep giữ app mở trong khoảng này.",
        },
        {
          note: "LB nhận thay đổi và **ngừng gửi** tới api-1.",
          msgs: [["eps", "lb", "watch: api-1 terminating"]],
          set: { lb: "bỏ api-1 khỏi pool" },
        },
        {
          note: "Hết sleep, kubelet gửi `SIGTERM`: app đóng listener, chờ request dở với deadline rồi thoát mã 0.",
          msgs: [["kubelet", "pod", "SIGTERM"], ["pod", "kubelet", "exit 0 (sau 12s)", "ok"]],
          set: { pod: "đã thoát sạch", api: "api-1: xoá" },
          good: ["pod", "client"],
          detail: "Ngân sách: sleep 10 + drain + đóng tài nguyên phải nhỏ hơn grace 30 giây; hết grace thì `SIGKILL` và request dở thành lỗi.",
          lesson: "`preStop` sleep đổi vài giây lúc deploy lấy việc LB kịp ngừng gửi trước khi app đóng listener, nên không request nào rơi vào pod đã đóng.",
        },
      ],
    },
    {
      name: "Không có preStop",
      steps: [
        {
          note: "API server đánh dấu pod đang xoá; kubelet và EndpointSlice được báo cùng lúc.",
          msgs: [{ par: [["api", "kubelet", "pod đang xoá"], ["api", "eps", "pod đang xoá"]] }],
          set: { api: "api-1: Terminating", eps: "api-1 terminating" },
        },
        {
          note: "Không có hook nên kubelet gửi `SIGTERM` **gần như ngay**; app đóng listener.",
          msgs: [["kubelet", "pod", "SIGTERM"]],
          set: { pod: "listener đã đóng" },
          bad: ["pod"],
        },
        {
          note: "LB chưa cập nhật, vẫn gửi request tới api-1: kết nối bị từ chối, client nhận **502**.",
          msgs: [["client", "lb", "GET /orders"], ["lb", "pod", "GET /orders", "err"], ["lb", "client", "502", "err"]],
          bad: ["client", "pod"],
          detail: "AWS gọi đây là race condition: kube-proxy và LB cập nhật chậm hơn lúc container nhận tín hiệu tắt (https://docs.aws.amazon.com/eks/latest/best-practices/load-balancing.html). Lỗi chỉ xuất hiện lúc deploy nên hay bị bỏ qua như \"lỗi ngẫu nhiên\".",
        },
        {
          note: "Vài giây sau LB mới bỏ api-1 khỏi pool, khi lỗi đã xảy ra.",
          msgs: [["eps", "lb", "watch: api-1 terminating"]],
          set: { lb: "bỏ api-1 (quá muộn)" },
          lesson: "Rút endpoint và tắt app chạy song song; không có `preStop` chờ thì app đóng trước khi LB ngừng gửi, và mỗi lần deploy làm rơi một ít request.",
        },
      ],
    },
  ],
});
