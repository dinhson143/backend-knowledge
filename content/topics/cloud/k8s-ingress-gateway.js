BK.topic({
  id: "k8s-ingress-gateway",
  track: "cloud",
  section: "cloud-k8s",
  title: "Đưa traffic vào cluster Kubernetes",
  goal: "Mở service ra ngoài bằng Ingress controller, Gateway API hoặc AWS Load Balancer Controller",
  needs: ["k8s-networking", "lb-gateway-cdn"],
  tldr: {
    t: "Ingress và Gateway chỉ là khai báo; **controller** đọc chúng rồi dựng proxy hoặc load balancer thật. Trên EKS, **AWS Load Balancer Controller** tạo ALB cho route HTTP và NLB cho traffic L4.",
    why: "Ingress chỉ chạy khi cluster có ít nhất một ingress controller (https://kubernetes.io/docs/concepts/services-networking/ingress-controllers/). Gateway API cũng không có sẵn: nó là CRD, phải cài CRD và một implementation (https://kubernetes.io/docs/concepts/services-networking/gateway/).",
  },
  story: {
    problem: "Tạo Ingress xong không thấy địa chỉ, hoặc mỗi Service một load balancer riêng làm số LB tăng theo số service.",
    idea: "Tách khai báo route khỏi controller thực thi, rồi chọn controller dựng đúng loại load balancer cần.",
    tradeoff: "Mỗi controller có annotation và hành vi riêng, nên đổi controller thường phải viết lại cấu hình.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-ingress-gateway-alb.svg",
      caption: "AWS Load Balancer Controller dựng ALB từ một Ingress qua năm bước, và request của client đi listener, rule, target group tới thẳng IP pod.",
      source: "https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/how-it-works/",
    },
  ],
  sections: [
    {
      title: "Chọn cửa vào",
      intro: "Ba cách mở service ra ngoài trên EKS, so theo load balancer mà mỗi cách tạo ra.",
      table: {
        head: ["Cách", "Trên EKS tạo ra", "Chọn khi"],
        rows: [
          {
            cells: ["Service `type: LoadBalancer`", "Một NLB cho mỗi Service.", "Traffic TCP, UDP hoặc một service riêng lẻ."],
            why: "AWS Load Balancer Controller nhận Service khi `spec.loadBalancerClass: service.k8s.aws/nlb`; không đặt gì thì controller có sẵn trong cloud provider xử lý (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/guide/service/nlb/).",
          },
          {
            cells: ["Ingress, `ingressClassName: alb`", "Một ALB, rule theo host và path.", "Nhiều service HTTP, đã có Ingress sẵn."],
            why: "ALB cân bằng ở L7; muốn L4 thì dùng Service `LoadBalancer` để có NLB (https://docs.aws.amazon.com/eks/latest/userguide/alb-ingress.html).",
          },
          {
            cells: ["Gateway API", "HTTPRoute, GRPCRoute ra ALB; TCPRoute, UDPRoute, TLSRoute ra NLB.", "Việc mới, cần chia quyền giữa đội hạ tầng và đội app."],
            why: "Trang Gateway của controller ghi bản tối thiểu là v2.13.3 cho route L4 và 2.14.0 cho route L7 (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/guide/gateway/gateway/). Controller tự bật khi CRD có mặt. Khác biệt API giữa Ingress và Gateway API nằm ở topic tổng quan. Xem Kubernetes căn bản.",
          },
        ],
      },
    },
    {
      title: "Từ Ingress tới ALB",
      intro: "AWS Load Balancer Controller biến một Ingress thành ALB qua năm bước.",
      flow: true,
      points: [
        {
          t: "**Theo dõi Ingress** — controller watch API server và nhận Ingress có `ingressClassName: alb`.",
          why: "Một cluster chạy được nhiều ingress controller; trường `ingressClassName` chọn controller và thay cho annotation cũ. Ingress không ghi class thì nhận IngressClass có annotation `ingressclass.kubernetes.io/is-default-class: \"true\"`, nếu cluster có đúng một cái (https://kubernetes.io/docs/concepts/services-networking/ingress-controllers/).",
        },
        {
          t: "**Tạo ALB** trong subnet đã gắn tag, ít nhất hai subnet ở hai AZ.",
          why: "Subnet public cần tag `kubernetes.io/role/elb`, private cần `kubernetes.io/role/internal-elb`, trừ khi ghi thẳng subnet ID bằng annotation. Controller không xem route table để đoán, và mỗi subnet cần ít nhất 8 IP trống (https://docs.aws.amazon.com/eks/latest/userguide/alb-ingress.html).",
        },
        {
          t: "**Tạo target group và listener** — mỗi Service một target group, mỗi port một listener.",
          why: "Port không ghi trong annotation thì mặc định 80 hoặc 443 (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/how-it-works/).",
        },
        {
          t: "**Tạo rule theo path** — mỗi path của Ingress thành một rule chuyển tới đúng target group.",
        },
        {
          t: "**Đăng ký target** — node qua NodePort ở chế độ `instance`, hoặc IP pod ở chế độ `ip`.",
          why: "Xong thì địa chỉ ALB hiện ở cột `ADDRESS` của `kubectl get ingress`; ALB internal có tiền tố `internal-`. Lỗi thì xem log của controller trong `kube-system`.",
        },
      ],
    },
    {
      title: "Target type: instance hay ip",
      table: {
        head: ["", "`instance` (mặc định)", "`ip`"],
        rows: [
          {
            cells: ["Đường đi", "ALB tới NodePort của node, kube-proxy chuyển tiếp tới pod.", "ALB gửi thẳng tới IP pod."],
            why: "Chọn bằng annotation `alb.ingress.kubernetes.io/target-type`. Chế độ `ip` cần CNI cấp cho pod IP định tuyến được trong VPC, như VPC CNI dùng IP phụ trên ENI (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/how-it-works/).",
          },
          ["Service cần", "Kiểu `NodePort` hoặc `LoadBalancer`.", "Không đòi kiểu `NodePort`."],
          {
            cells: ["Bắt buộc khi", "Không có trường hợp bắt buộc.", "Pod chạy Fargate, Hybrid Nodes, hoặc cân bằng qua IPv6."],
            why: "EKS chỉ cân bằng IPv6 tới IP target, không tới instance target (https://docs.aws.amazon.com/eks/latest/userguide/alb-ingress.html).",
          },
          {
            cells: ["Readiness gate", "Không dùng được.", "Giữ pod cũ tới khi pod mới healthy trong target group."],
            why: "Gắn label `elbv2.k8s.aws/pod-readiness-gate-inject: enabled` cho namespace; condition có tiền tố `target-health.elbv2.k8s.aws` (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/deploy/pod_readiness_gate/). Thiếu nó, rolling update có thể xoá pod cũ khi target mới còn `initial`.",
          },
        ],
      },
    },
    {
      title: "Ingress tối thiểu cho ALB",
      code: {
        lang: "yaml",
        lines: [
          "apiVersion: networking.k8s.io/v1",
          "kind: Ingress",
          "metadata:",
          "  name: shop",
          "  namespace: shop",
          "  annotations:",
          ["    alb.ingress.kubernetes.io/scheme: internet-facing", "Mặc định là internal"],
          ["    alb.ingress.kubernetes.io/target-type: ip", "Gửi thẳng tới IP pod"],
          "spec:",
          ["  ingressClassName: alb", "Chọn AWS Load Balancer Controller"],
          "  rules:",
          "    - http:",
          "        paths:",
          "          - path: /orders",
          "            pathType: Prefix",
          "            backend:",
          "              service:",
          "                name: orders",
          "                port:",
          "                  number: 80",
        ],
      },
    },
    {
      title: "Gateway API: bắt tay qua ranh giới namespace",
      points: [
        {
          t: "**Gateway mặc định chỉ nhận Route cùng namespace**; mở cho namespace khác bằng `allowedRoutes` trên listener.",
          why: "Route trỏ tới Gateway bằng `parentRefs`, còn chủ Gateway phải cho phép rõ, tạo thành mô hình tin cậy hai chiều (https://kubernetes.io/docs/concepts/services-networking/gateway/).",
        },
        {
          t: "**ReferenceGrant** đặt ở namespace đích, cho phép Route trỏ tới Service hay Gateway trỏ tới Secret ở đó.",
          why: "Mỗi lần vượt ranh giới namespace, Gateway API đòi một lần bắt tay giữa hai namespace (https://gateway-api.sigs.k8s.io/docs/concepts/security/). Không có nó, đội A không thể trỏ route vào Service của đội B.",
        },
        {
          t: "**RBAC theo vai**: đội app chỉ ghi Route; vận hành ghi Gateway; hạ tầng ghi GatewayClass.",
          why: "Đây là mô hình ba tầng trong trang Security của Gateway API. Mô hình bốn tầng cho thêm vai Application Admin ghi Gateway trong namespace được chỉ định.",
        },
        {
          t: "**Chuyển từ Ingress** phải đổi một lần: Gateway API không chứa kind Ingress.",
          why: "Gateway API là bản kế nhiệm Ingress nhưng không đọc object Ingress, nên phải chuyển từng resource theo hướng dẫn migration (https://kubernetes.io/docs/concepts/services-networking/gateway/).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Ingress NGINX ngừng bảo trì** từ tháng 3/2026 theo thông báo của SIG Network: không còn bản vá bảo mật.",
          why: "Deployment đang chạy không bị hỏng và Helm chart, image vẫn tải được, nhưng repo chuyển read-only (https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/). SIG Network khuyên chuyển sang Gateway API hoặc ingress controller khác ngay.",
        },
        {
          t: "**IngressGroup** gộp nhiều Ingress vào một ALB, chỉ an toàn khi mọi người sửa Ingress cùng ranh giới tin cậy.",
          why: "Ai có quyền tạo Ingress cũng có thể gắn cùng `group.name` và chèn rule ưu tiên cao hơn, ghi đè rule có sẵn (https://docs.aws.amazon.com/eks/latest/userguide/alb-ingress.html). Lợi ích chi phí của việc gộp ALB nằm ở topic khác. Xem Mạng VPC và chi phí.",
        },
        {
          t: "**NLB do controller tạo mặc định là internal**; cần `aws-load-balancer-scheme: internet-facing` để mở ra internet.",
          why: "Mặc định này có từ v2.2.0; annotation đầy đủ là `service.beta.kubernetes.io/aws-load-balancer-scheme`. Tài liệu cảnh báo không thêm hay đổi annotation `aws-load-balancer-type` trên Service đã có (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/guide/service/nlb/).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi mở service trên EKS: HTTP thì Ingress hoặc HTTPRoute ra ALB, TCP thì NLB, và nói target type `ip`.",
      why: "Target type `ip` bỏ chặng NodePort, dùng được readiness gate và là lựa chọn bắt buộc với Fargate.",
    },
  ],
  cards: [
    ["Tạo Ingress xong mà cột `ADDRESS` trống. Kiểm gì trước?", "Cluster có ingress controller chạy chưa, `ingressClassName` đúng chưa, subnet đã gắn tag role chưa, rồi xem log controller."],
    ["Vì sao pod trên Fargate phải dùng target type `ip`?", "Tài liệu EKS bắt buộc target type `ip` cho pod Fargate: ALB đăng ký chính pod làm target thay vì node qua NodePort."],
    ["Đội A muốn HTTPRoute trỏ tới Service của đội B ở namespace khác. Cần gì?", "Đội B tạo ReferenceGrant ở namespace của mình cho phép HTTPRoute từ namespace A."],
  ],
});
