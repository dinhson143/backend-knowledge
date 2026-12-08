BK.topic({
  id: "vpc-network-cost",
  track: "cloud",
  section: "cloud-containers",
  title: "Mạng VPC và chi phí",
  goal: "Thiết kế VPC 3 tầng và chọn đường đi traffic để giảm chi phí và bề mặt tấn công",
  needs: ["net-ip-subnet-nat", "lb-gateway-cdn"],
  tldr: {
    t: "Đặt LB ở subnet public, app ở private, dữ liệu ở isolated. Traffic tới dịch vụ AWS đi qua **endpoint** thay vì **NAT gateway**, và giữ traffic trong cùng AZ.",
    why: "NAT gateway tính phí theo giờ tồn tại và theo GB xử lý (https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html), nên traffic lớn tới S3 hay registry qua NAT thành chi phí lặp mỗi tháng.",
  },
  story: {
    problem: "Mọi traffic ra ngoài đi qua NAT, kể cả tải image và gọi S3, nên hoá đơn mạng tăng theo lưu lượng.",
    idea: "Tách subnet theo mức phơi bày, rồi cho từng loại traffic đi đường rẻ và hẹp nhất có thể.",
    tradeoff: "Thêm endpoint và subnet nghĩa là thêm thứ phải quản lý; chi phí cố định theo giờ của endpoint chỉ đáng khi traffic đủ lớn.",
  },
  diagrams: [
    {
      src: "content/svg/vpc-network-cost-three-tier.svg",
      caption: "VPC ba tầng trong một AZ và năm chặng của một request, với S3 đi qua gateway endpoint và chỉ API bên ngoài mới đi qua NAT.",
      source: "https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html",
    },
  ],
  sections: [
    {
      title: "Một request đi qua ba tầng",
      flow: true,
      intro: "Ví dụ request đặt hàng: vào qua ALB, app đọc S3, ghi DB, gọi API thanh toán bên ngoài.",
      points: [
        {
          t: "**Client vào qua internet gateway** tới ALB ở subnet public.",
          why: "Subnet public là subnet có route tới internet gateway; chỉ thứ phải nhận traffic từ internet mới đặt ở đây (https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html).",
        },
        {
          t: "**ALB gọi app** ở subnet private, cùng AZ.",
          why: "Traffic khác AZ tính phí theo GB cả hai chiều, nên giữ chặng LB tới app trong cùng AZ khi có thể (https://docs.aws.amazon.com/prescriptive-guidance/latest/eks-cost-optimization/network-cost-reduction.html).",
        },
        {
          t: "**App đọc S3 qua gateway endpoint**, không qua NAT.",
          why: "Gateway endpoint đi theo route table và thường không có phí endpoint; nếu đi qua NAT thì mỗi GB tải về bị tính phí xử lý (https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html).",
        },
        {
          t: "**App ghi DB** ở subnet isolated.",
          why: "Route table của subnet isolated chỉ có route nội bộ, nên DB không có đường rò dữ liệu ra ngoài hay vô tình đi qua NAT.",
        },
        {
          t: "**App gọi API bên ngoài qua NAT gateway**.",
          why: "NAT cho kết nối đi ra nhưng không nhận kết nối khởi tạo từ ngoài vào, và tính phí theo giờ cộng theo GB xử lý (https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html).",
        },
      ],
    },
    {
      title: "VPC 3 tầng",
      table: {
        head: ["Tầng", "Chứa gì", "Route ra ngoài"],
        rows: [
          {
            cells: ["Public", "Load balancer, NAT gateway", "Có route tới internet gateway"],
            why: "Subnet public là subnet có route tới internet gateway (https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html). Chỉ đặt thứ phải nhận traffic từ internet.",
          },
          {
            cells: ["Private (app)", "Pod, task, instance chạy ứng dụng", "Ra internet qua NAT, tới AWS qua endpoint"],
            why: "NAT cho phép kết nối đi ra nhưng không nhận kết nối khởi tạo từ ngoài vào (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-nat-gateway.html).",
          },
          {
            cells: ["Isolated (data)", "Database, cache", "Chỉ route nội bộ, không có đường ra"],
            why: "Không có route ra ngoài thì DB không thể rò dữ liệu hay vô tình đi qua NAT. Cần thứ gì từ AWS thì dùng endpoint riêng. Ai được gọi vào tầng nào thì chặn bằng firewall. Xem Security Group & Network ACL.",
          },
        ],
      },
    },
    {
      title: "Đường đi của traffic và chi phí",
      table: {
        head: ["Cách", "Cơ chế tính phí", "Dùng khi"],
        rows: [
          {
            cells: ["NAT gateway", "Theo giờ và theo GB xử lý", "Gọi internet công cộng không có endpoint"],
            why: "Chi tiết ở https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-pricing.html. Một NAT mỗi AZ tăng độ sẵn sàng nhưng nhân chi phí giờ; môi trường dev thường dùng ít NAT hơn production.",
          },
          {
            cells: ["Gateway endpoint (S3, DynamoDB)", "Không phí endpoint", "Truy cập S3 và DynamoDB từ private subnet"],
            why: "Gateway endpoint hoạt động qua route table, chỉ hỗ trợ S3 và DynamoDB (https://docs.aws.amazon.com/vpc/latest/privatelink/gateway-endpoints.html). Nên bật mặc định vì thường không có phí thêm.",
          },
          {
            cells: ["Interface endpoint (PrivateLink)", "Theo giờ và theo GB", "Dịch vụ AWS khác như registry, KMS, queue"],
            why: "Mỗi endpoint tạo ENI trong subnet của bạn (https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html). Break-even: phí giờ cố định chia cho chênh lệch giá mỗi GB giữa NAT và endpoint.",
          },
        ],
      },
      points: [
        {
          t: "**Kéo image từ ECR** cần cả interface endpoint ECR và gateway endpoint S3.",
          why: "ECR lưu layer trên S3 nên cần endpoint `ecr.api`, `ecr.dkr` và S3 gateway khi không có NAT (https://docs.aws.amazon.com/AmazonECR/latest/userguide/vpc-endpoints.html). Lần pull đầu qua pull-through cache vẫn cần đường ra internet.",
        },
      ],
    },
    {
      title: "Kết nối private tới DB SaaS bên ngoài",
      table: {
        head: ["Cách", "Điều kiện", "Hạn chế"],
        rows: [
          {
            cells: ["Public endpoint", "Cần đường ra internet", "Mọi byte qua NAT và qua mạng công cộng"],
          },
          {
            cells: ["VPC peering", "CIDR hai bên không chồng nhau, thêm route", "Không bắc cầu; quản lý khi số VPC tăng"],
            why: "Peering cần CIDR không trùng, không hỗ trợ transitive routing, và cả hai phía phải thêm route (https://docs.aws.amazon.com/vpc/latest/peering/what-is-vpc-peering.html).",
          },
          {
            cells: ["PrivateLink", "Nhà cung cấp mở dịch vụ endpoint", "Một chiều, chỉ tới dịch vụ đó"],
            why: "Bạn tạo interface endpoint tới dịch vụ của nhà cung cấp mà không cần so khớp CIDR (https://docs.aws.amazon.com/vpc/latest/privatelink/what-is-privatelink.html). Cần nhà cung cấp hỗ trợ. So sánh đủ ba cách: xem Nối nhiều VPC: peering, TGW, PrivateLink.",
          },
        ],
      },
    },
    {
      title: "Cross-AZ và topology-aware routing",
      points: [
        {
          t: "**Traffic giữa các AZ bị tính phí** theo GB, nên chuỗi gọi hay đọc DB chéo AZ cộng dồn.",
          why: "Cùng AZ thường không tính phí; khác AZ tính phí theo GB truyền, cả hai chiều (https://docs.aws.amazon.com/prescriptive-guidance/latest/eks-cost-optimization/network-cost-reduction.html). Chéo AZ cũng thêm độ trễ nên đọc từ reader cùng AZ là cả hai lợi.",
        },
        {
          t: "**Topology-aware routing** của Kubernetes ưu tiên endpoint cùng zone khi đặt annotation `service.kubernetes.io/topology-mode: Auto`.",
          why: "Control plane gắn hint theo zone cho EndpointSlice (https://kubernetes.io/docs/concepts/services-networking/topology-aware-routing/). Thiếu endpoint mỗi zone hoặc phân bổ lệch thì nó không gắn hint và quay về định tuyến toàn cụm. Đánh đổi: zone sinh nhiều traffic hơn số pod của nó thì pod zone đó quá tải.",
        },
      ],
    },
    {
      title: "TLS và định tuyến tại cửa vào",
      points: [
        {
          t: "**Kết thúc TLS tại load balancer**: LB giải mã, hạ tầng nội bộ nói HTTP trong private subnet.",
          why: "Việc bắt tay TLS rời khỏi CPU app. LB thêm `X-Forwarded-For`, `X-Forwarded-Proto` và `X-Forwarded-Port` (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/x-forwarded-headers.html); app vẫn phải tự kiểm Host khi cô lập tenant.",
        },
        {
          t: "**SNI chọn cert trên một listener**: LB chọn cert theo tên miền client gửi lúc bắt tay.",
          why: "ALB chọn cert trong certificate list theo hostname client gửi qua SNI, không khớp thì dùng cert mặc định; thêm domain của khách không cần restart gateway (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/https-listener-certificates.html). Wildcard `*.example.com` chỉ phủ subdomain một cấp; domain riêng của khách cần cert riêng.",
        },
        {
          t: "**Shared ingress**: nhiều Ingress dùng chung một LB bằng group, giảm chi phí LB cố định.",
          why: "AWS Load Balancer Controller gộp Ingress cùng `alb.ingress.kubernetes.io/group.name` vào một ALB (https://kubernetes-sigs.github.io/aws-load-balancer-controller/latest/guide/ingress/annotations/). Đổi lại, một ALB lỗi cấu hình ảnh hưởng mọi dịch vụ trong group.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Nói chi phí mạng theo hai loại phí: theo giờ và theo GB.",
      why: "NAT, interface endpoint, LB tính theo giờ; NAT xử lý và traffic chéo AZ tính theo GB. Interface endpoint là trả phí giờ để bớt phí GB qua NAT, nên chỉ đáng khi traffic đủ lớn.",
    },
  ],
  cards: [
    [
      "Vì sao DB đặt ở subnet isolated thay vì private?",
      "Route table chỉ có route nội bộ, nên DB không thể rò dữ liệu ra ngoài hay đi qua NAT; cần dịch vụ AWS thì dùng endpoint.",
    ],
    [
      "Pod ở private subnet kéo image ECR không có NAT cần endpoint nào?",
      "Interface endpoint `ecr.api` và `ecr.dkr`, cộng gateway endpoint S3 vì layer image nằm trên S3.",
    ],
    [
      "Vì sao topology-aware routing có thể không bật dù đã đặt annotation?",
      "Control plane bỏ hint khi thiếu endpoint mỗi zone hoặc dự đoán một zone quá tải; khi đó traffic định tuyến toàn cụm.",
    ],
  ],
});
