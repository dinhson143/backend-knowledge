BK.topic({
  id: "service-mesh",
  track: "sd",
  section: "sd-core",
  title: "Sidecar & Service Mesh",
  goal: "Quyết định có đưa retry, mTLS, metrics, traffic split ra sidecar proxy hay không",
  needs: ["service-discovery", "k8s-core"],
  tldr: {
    t: "Service mesh: mọi traffic vào ra service đi qua proxy (**data plane**), **control plane** đẩy cấu hình xuống. App không cần thư viện retry, mTLS, metrics cho từng ngôn ngữ.",
    why: "Mesh \"mediates all communication in and out of each service\", thường cài bằng sidecar (https://microservices.io/patterns/deployment/service-mesh.html).",
  },
  story: {
    problem: "Ba mươi service viết bằng bốn ngôn ngữ, mỗi team tự cài retry, TLS, tracing theo cách riêng và lệch nhau.",
    idea: "Đặt một proxy cạnh mỗi instance; chính sách mạng cấu hình một chỗ, áp đồng loạt.",
    tradeoff: "Thêm một hop proxy mỗi lời gọi, thêm tài nguyên mỗi pod, và một hệ thống phức tạp phải vận hành.",
  },
  diagrams: [
    {
      src: "content/svg/service-mesh-sidecar-mtls.svg",
      caption: "Mỗi pod có app và sidecar proxy, hai sidecar nói chuyện bằng mTLS, còn control plane chỉ đẩy cấu hình và chứng chỉ xuống, không chạm traffic.",
      source: "https://istio.io/latest/docs/ops/deployment/architecture/",
    },
  ],
  table: {
    head: ["Việc", "Mesh làm", "Vẫn là việc của app"],
    rows: [
      {
        cells: ["mTLS giữa service", "Cấp chứng chỉ, mã hoá tự động", "Quyết định ai được gọi gì"],
        why: "istiod đóng vai CA, cấp chứng chỉ cho mTLS ở data plane (https://istio.io/latest/docs/ops/deployment/architecture/).",
      },
      {
        cells: ["Retry, timeout", "Retry lỗi tạm, áp timeout", "Idempotency, deadline nghiệp vụ"],
        why: "Proxy không biết thao tác nào gửi lại an toàn; xem Idempotency.",
      },
      {
        cells: ["Traffic split", "Chia theo trọng số 90/10", "Feature flag theo user"],
        why: "Istio chia traffic theo \"weight\" cho canary và A/B (https://istio.io/latest/docs/concepts/traffic-management/).",
      },
      ["Metrics, trace", "Đo latency, lỗi mỗi hop", "Truyền trace header qua code"],
      ["Service discovery", "Proxy biết instance sống", "Gọi theo tên service"],
    ],
  },
  points: [
    {
      t: "**Sidecar** — process hoặc container chạy cạnh app, chung vòng đời; mesh dùng nó làm data plane.",
      why: "Envoy là ví dụ: nó chạy cạnh mỗi app server và \"works with any application language\" (https://www.envoyproxy.io/docs/envoy/latest/intro/what_is_envoy).",
    },
    {
      t: "**Control plane không chạm traffic** — nó dịch luật routing cấp cao thành cấu hình proxy, đẩy xuống lúc chạy, và cấp chứng chỉ.",
      why: "Trong Istio, chỉ các proxy Envoy chạm vào traffic; istiod đứng ngoài đường đi của request (https://istio.io/latest/docs/ops/deployment/architecture/).",
    },
    {
      t: "**Retry hai tầng nhân nhau**: app thử 3 lần, mỗi lần mesh thử 3 lần là 9 request vào service đang quá tải.",
      why: "Istio mặc định retry HTTP **hai lần** trước khi trả lỗi (https://istio.io/latest/docs/concepts/traffic-management/). Azure khuyên tầng dưới fail fast, tầng trên quyết định (https://learn.microsoft.com/en-us/azure/architecture/patterns/retry).",
    },
    {
      t: "**Istio tắt timeout mặc định** — timeout HTTP của Envoy không bật, nên không cấu hình thì mesh không cắt request treo.",
      why: "Istio ghi rõ timeout HTTP bị tắt mặc định (https://istio.io/latest/docs/concepts/traffic-management/). Chính sách của app và mesh chạy độc lập nên có thể xung đột.",
    },
    {
      t: "**Ambient mode** của Istio bỏ sidecar: ztunnel mỗi node lo L4 và mTLS, waypoint proxy chỉ thêm khi cần L7.",
      why: "Sidecar buộc mỗi pod chạy thêm một proxy riêng. Ambient dời phần L4 và mTLS sang ztunnel dùng chung trên node, nên pod không cần sidecar vẫn vào mesh được. Proxy L7 tốn hơn nên chỉ dựng waypoint cho workload thật sự cần (https://istio.io/latest/docs/ambient/overview/).",
    },
    {
      t: "**Mesh không đáng** khi ít service, một ngôn ngữ đã có thư viện tốt, hoặc nền tảng đã có sẵn tính năng.",
      why: "Azure: app nhỏ thì tài nguyên sidecar mỗi instance lớn hơn lợi ích cô lập (https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar).",
    },
  ],
  tips: [
    "Nói rõ mesh **không** thay idempotency và deadline: proxy chỉ thấy request HTTP, không thấy nghĩa nghiệp vụ.",
  ],
  cards: [
    [
      "Service mesh giải bài gì mà library không giải?",
      "Cùng một chính sách mTLS, retry, metrics cho mọi ngôn ngữ, đổi cấu hình không phải build lại app.",
    ],
    [
      "Chi phí của sidecar?",
      "Thêm một hop proxy mỗi lời gọi, thêm CPU và RAM mỗi pod, thêm control plane phải vận hành.",
    ],
    [
      "Retry ở cả app và mesh gây gì?",
      "Số request nhân nhau: 3 × 3 = 9 vào service đang lỗi. Chọn một tầng retry, tầng kia fail fast.",
    ],
  ],
  related: ["retry-storm"],
});
