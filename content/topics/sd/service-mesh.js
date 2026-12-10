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
  sections: [
    {
      title: "Request đi qua Envoy",
      intro: "Envoy là proxy làm data plane của Istio. Cấu hình của nó gồm năm khối, và một request đi qua đúng năm khối đó theo thứ tự này.",
      flow: true,
      points: [
        {
          t: "**Listener chọn filter chain** — listener nghe một port và chọn filter chain khớp với kết nối, theo IP đích, SNI hoặc ALPN.",
          why: "Một listener có nhiều filter chain, mỗi chain khớp theo tổ hợp \"destination IP CIDR range, SNI, ALPN, source ports\". SNI do TLS inspector cung cấp: listener filter này đọc gói đầu tiên của bắt tay TLS và lấy ra tên server (https://www.envoyproxy.io/docs/envoy/latest/intro/life_of_a_request). Nếu không chain nào khớp, kết nối không có đường xử lý.",
        },
        {
          t: "**Chạy chuỗi HTTP filter** — HTTP connection manager chạy lần lượt authn, rate limit, ext_authz; router filter luôn đứng cuối.",
          why: "HTTP connection manager (HCM) là network filter cuối của chain, có nhiệm vụ dựng các byte nhận được thành request HTTP. Các HTTP filter chạy theo thứ tự khai báo ở chiều request và chạy ngược lại ở chiều response (https://www.envoyproxy.io/docs/envoy/latest/intro/life_of_a_request). Vì thế đặt filter từ chối request lên trước để request bị chặn không tốn công ở filter sau.",
        },
        {
          t: "**Route chọn cluster** — route khớp host rồi path, và trỏ tới một cluster hoặc chia theo trọng số cho nhiều cluster.",
          why: "HCM chọn route trong RouteConfiguration, route trỏ tới tên một upstream cluster (https://www.envoyproxy.io/docs/envoy/latest/intro/life_of_a_request). `weighted_clusters` chia traffic theo tỷ lệ trọng số giữa các cluster; canary 90/10 của Istio là cấu hình này (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_conn_man/traffic_splitting).",
        },
        {
          t: "**Cluster kiểm tra circuit breaker** — cluster kiểm tra giới hạn kết nối và request đồng thời trước khi cho request đi tiếp.",
          why: "Khi circuit breaker về số kết nối tối đa của cluster đã bật, Envoy không mở thêm kết nối mới; giới hạn số request đồng thời tới cluster cũng được kiểm tra ở bước này (https://www.envoyproxy.io/docs/envoy/latest/intro/life_of_a_request). Nhờ vậy, khi service phía sau quá tải, request bị từ chối ngay thay vì xếp hàng chờ.",
        },
        {
          t: "**Load balancer chọn endpoint** — load balancer của cluster chọn một endpoint, rồi lấy kết nối từ pool của endpoint đó.",
          why: "Envoy hỗ trợ nhiều thuật toán, ví dụ weighted round-robin, Maglev, least-loaded, random (https://www.envoyproxy.io/docs/envoy/latest/intro/life_of_a_request). Endpoint trả lỗi liên tục bị outlier detection loại khỏi tập healthy (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/upstream/outlier); cơ chế này được giải thích kỹ ở bài LB Health Check & Outlier Detection.",
        },
      ],
    },
    {
      title: "xDS: control plane đẩy cấu hình",
      intro: "xDS là bộ API gRPC mà control plane dùng để gửi cấu hình xuống Envoy lúc chạy. Mỗi khối ở mục \"Request đi qua Envoy\" có một API riêng.",
      table: {
        head: ["API", "Đẩy xuống", "Dùng ở bước"],
        rows: [
          ["LDS", "Listener và filter chain của nó.", "Listener chọn filter chain."],
          ["RDS", "Bảng route: host, path, cluster đích, trọng số.", "Route chọn cluster."],
          ["CDS", "Cluster: thuật toán LB, circuit breaker, outlier detection.", "Cluster kiểm tra circuit breaker."],
          {
            cells: ["EDS", "Danh sách IP của từng endpoint trong cluster.", "Load balancer chọn endpoint."],
            why: "EDS giúp Envoy \"circumvent the limitations of DNS\" và mang thêm thông tin như zone, trạng thái canary (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/operations/dynamic_configuration).",
          },
          {
            cells: ["SDS", "Chứng chỉ, private key và root CA cho mTLS.", "Bắt tay TLS ở listener và cluster."],
            why: "SDS cho Envoy nhận \"certificate plus private key\" và root tin cậy lúc chạy (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/operations/dynamic_configuration). Nhờ đó istiod xoay chứng chỉ mà không cần restart sidecar.",
          },
        ],
      },
      points: [
        {
          t: "**Đẩy theo thứ tự make-before-break** — CDS, rồi EDS, rồi LDS, rồi RDS; cái cũ chỉ xoá sau cùng.",
          why: "Nếu route trỏ tới một cluster mà Envoy chưa có, request sẽ bị rớt, nên cluster và endpoint phải tới trước. Cluster cũ không còn được tham chiếu chỉ bị xoá ở bước cuối. ADS (Aggregated Discovery Service) gửi mọi loại qua một gRPC stream để control plane giữ được thứ tự này (https://www.envoyproxy.io/docs/envoy/latest/api-docs/xds_protocol). Cluster mới chỉ dùng được sau khi nhận EDS, và listener dùng RDS chỉ dùng được sau khi nhận route.",
        },
        {
          t: "**State-of-the-world và delta** — kiểu đầu gửi lại toàn bộ tài nguyên mỗi lần, kiểu delta chỉ gửi phần thay đổi.",
          why: "Với state-of-the-world, listener và cluster luôn được gửi trọn, kể cả cái không đổi (https://www.envoyproxy.io/docs/envoy/latest/api-docs/xds_protocol). Trong mesh có hàng nghìn service, mỗi lần thêm hoặc bớt một service, control plane phải gửi lại cả nghìn cluster. Delta chỉ gửi cluster thay đổi, nên giảm tải cho cả control plane lẫn proxy.",
        },
        {
          t: "**Proxy giữ cấu hình cuối** — mất control plane thì traffic vẫn chạy, nhưng EDS cũ nghĩa là proxy vẫn gửi tới pod đã chết.",
          why: "Envoy giữ cấu hình cuối cùng nhận được cho tới khi nối lại management server (https://www.envoyproxy.io/docs/envoy/latest/api-docs/xds_protocol). Endpoint đã chết không bị xoá khỏi danh sách, nên chỉ còn health check và outlier detection loại nó. `istioctl proxy-status` báo STALE khi istiod đã gửi cấu hình mà chưa nhận được xác nhận (ACK) từ Envoy (https://istio.io/latest/docs/ops/diagnostic-tools/proxy-cmd/).",
        },
        {
          t: "**Debug routing bằng `istioctl proxy-config`** — xem listener, route, cluster, endpoint mà một pod thật sự đang giữ.",
          why: "`proxy-config routes` cho biết request tới một port đi vào cluster nào. `proxy-config endpoints` cho biết proxy đang thấy IP của những pod nào, kèm trạng thái health và kết quả outlier check của từng IP (https://istio.io/latest/docs/ops/diagnostic-tools/proxy-cmd/). So cấu hình proxy đang giữ với YAML đã apply là cách nhanh nhất để tìm chỗ routing bị lệch.",
        },
      ],
    },
  ],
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
