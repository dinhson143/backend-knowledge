BK.topic({
  id: "aws-elb",
  track: "cloud",
  section: "cloud-aws",
  title: "Elastic Load Balancing: ALB, NLB, GWLB",
  goal: "Chọn ALB, NLB hay GWLB và cấu hình cross-zone, client IP, idle timeout cho đúng",
  needs: ["vpc-network-cost", "lb-health-checks", "ec2-auto-scaling"],
  tldr: {
    t: "**ALB** đọc HTTP và chọn target group theo host, path. **NLB** chuyển kết nối TCP/UDP và có IP tĩnh mỗi AZ. **GWLB** đưa mọi gói tin qua appliance như firewall.",
    why: "ALB xét listener rule theo priority rồi chọn target trong target group, mặc định round robin. NLB chọn target bằng flow hash và giữ cả kết nối TCP trên một target. GWLB dùng 5-tuple flow hash và trao đổi với appliance qua GENEVE cổng 6081 (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html). Lỗi vận hành hay gặp nằm ở cross-zone, cách mang IP client và idle timeout.",
  },
  story: {
    problem: "Thêm instance mà một AZ vẫn quá tải, log app chỉ thấy IP của LB, và client nhận 502 rải rác không rõ lý do.",
    idea: "Chọn đúng loại LB theo tầng cần đọc, rồi chỉnh ba thứ: cross-zone, cách mang IP client, idle timeout.",
    tradeoff: "ALB đọc HTTP nên thêm một chặng kết nối; NLB nhanh và có IP tĩnh nhưng không định tuyến theo path.",
  },
  diagrams: [
    {
      src: "content/svg/aws-elb.svg",
      caption: "Sáu bước một request qua ALB: hỏi DNS lấy IP node, nối tới listener, xét rule theo priority, forward vào target group, chọn target healthy, health check chạy liên tục.",
      source: "https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html",
    },
  ],
  sections: [
    {
      title: "Một request đi qua ALB",
      intro: "Sáu bước khớp với hình. Bước 1–2 giống mọi loại ELB; bước 3–5 là phần riêng của ALB vì nó đọc được HTTP.",
      flow: true,
      points: [
        {
          t: "**Hỏi DNS lấy IP node** — tên LB phân giải ra IP của các node LB, mỗi AZ được bật có một node.",
          why: "DNS của LB do AWS quản lý, TTL 60 giây để đổi IP nhanh khi LB scale; client tự chọn một IP trong danh sách. Target ở AZ chưa bật trên LB thì không nhận traffic dù đã đăng ký (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html). ALB bắt buộc ít nhất hai AZ.",
        },
        {
          t: "**Nối tới listener** — listener là cổng và giao thức LB nghe; listener HTTPS kết thúc TLS bằng certificate gắn trên nó.",
          why: "ALB chỉ có listener HTTP và HTTPS. Muốn target tự giải mã TLS thì AWS hướng dẫn dùng NLB với listener TCP cổng 443, vì ALB luôn giải mã để đọc request (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-listeners.html).",
        },
        {
          t: "**Xét rule theo priority** — rule có số priority nhỏ được xét trước; không rule nào khớp thì chạy default rule.",
          why: "Điều kiện gồm `host-header`, `path-pattern`, `http-header`, `http-request-method`, `query-string`, `source-ip` (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/rule-condition-types.html). `source-ip` so với IP nguồn của kết nối, không đọc `X-Forwarded-For`, nên sau proxy khác nó chỉ thấy IP proxy.",
        },
        {
          t: "**Chạy action** — `forward` gửi vào target group; `redirect` và `fixed-response` trả lời luôn mà không cần target.",
          why: "Mỗi rule có đúng một action định tuyến và action này chạy sau cùng; trên listener HTTPS có thể đặt trước nó action xác thực OIDC hoặc Cognito và `jwt-validation`. `forward` chia được cho nhiều target group theo weight 0–999, hợp để chuyển dần traffic sang bản mới (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/rule-action-types.html).",
        },
        {
          t: "**Chọn target và gửi request** — target group chọn một target healthy, mặc định round robin, rồi ALB gửi kèm `X-Forwarded-For`.",
          why: "Target group còn có `least_outstanding_requests` và `weighted_random` (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html). ALB giữ hai kết nối riêng, một với client và một với target, và gộp request của nhiều client lên một kết nối back-end (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html).",
        },
        {
          t: "**Health check liên tục** — LB kiểm tra từng target trong target group đang được rule dùng; target trượt thì không được chọn nữa.",
          why: "Ngưỡng, slow start, draining và fail open đã nói ở LB Health Check & Outlier Detection. Riêng ALB, target group dưới ngưỡng healthy có thể làm DNS bỏ node của AZ đó ra (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html).",
        },
      ],
    },
    {
      title: "ALB, NLB hay GWLB",
      intro: "Chọn loại nào phụ thuộc vào việc LB cần đọc tới tầng nào của gói tin. Classic Load Balancer là thế hệ cũ, không dùng cho hệ thống mới.",
      table: {
        head: ["Loại", "Đọc tới đâu", "Điểm riêng", "Chọn khi"],
        rows: [
          {
            cells: ["ALB", "Tầng 7: đọc HTTP, HTTP/2, gRPC.", "Rule theo host, path, header; target có thể là Lambda.", "Nhiều service HTTP sau một tên miền, cần định tuyến theo path."],
            why: "Front-end hỗ trợ HTTP/1.1 và HTTP/2, nhưng HTTP/2 chỉ có trên listener HTTPS; upgrade sang WebSocket thì rule và WAF thôi áp dụng cho kết nối đó (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html). Target type `lambda` nhận đúng một function (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html).",
          },
          {
            cells: ["NLB", "Tầng 4: TCP, UDP, TLS, QUIC.", "Một IP tĩnh mỗi AZ, gắn được Elastic IP; giữ được IP client.", "Cần IP cố định cho allowlist, giao thức không phải HTTP, hoặc TLS passthrough."],
            why: "NLB tạo một network interface mỗi AZ để có IP tĩnh, và bạn gắn được một Elastic IP cho mỗi subnet; không gắn thì xoá subnet rồi thêm lại sẽ nhận IP khác (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html). Listener TCP cổng 443 chuyển nguyên gói đã mã hoá tới target (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/load-balancer-listeners.html).",
          },
          {
            cells: ["GWLB", "Tầng 3: mọi gói IP trên mọi cổng.", "Bọc gói trong GENEVE gửi tới appliance, giữ một flow trên cùng appliance.", "Bắt mọi traffic đi qua firewall, IDS/IPS của bên thứ ba."],
            why: "Gateway Load Balancer endpoint là VPC endpoint đặt trong VPC của ứng dụng; route table trỏ next hop vào endpoint, nên traffic đi vòng qua appliance rồi quay về mà app không biết (https://docs.aws.amazon.com/elasticloadbalancing/latest/gateway/introduction.html). GENEVE là giao thức đóng gói định nghĩa trong RFC 8926 (https://datatracker.ietf.org/doc/html/rfc8926).",
          },
        ],
      },
    },
    {
      title: "Cross-zone load balancing",
      intro: "Mỗi node LB nằm trong một AZ. Cross-zone quyết định node đó chỉ chia cho target cùng AZ hay cho mọi target.",
      points: [
        {
          t: "**Mặc định khác nhau**: ALB luôn bật ở mức LB, chỉ tắt được ở mức target group; NLB và GWLB mặc định tắt.",
          why: "NLB bật hay tắt cross-zone lúc nào cũng được, và target group có thể ghi đè cấu hình của LB; target group type `alb` thì luôn theo LB (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html). Mặc định của ALB nêu ở https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html.",
        },
        {
          t: "**Tắt cross-zone thì target lệch tải** khi số target mỗi AZ không đều: mỗi AZ nhận phần traffic bằng nhau bất kể số target.",
          why: "Ví dụ của AWS: AZ A có 2 target, AZ B có 8, mỗi node nhận 50% traffic. Tắt cross-zone thì mỗi target ở A nhận 25%, mỗi target ở B nhận 6,25%; bật thì cả 10 target đều nhận 10% (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html). Vì vậy Auto Scaling Group sau NLB nên giữ số instance đều giữa các AZ.",
        },
        {
          t: "**Bật cross-zone trên NLB thì phát sinh phí data transfer** giữa các AZ, vì node gửi traffic sang target ở AZ khác.",
          why: "AWS ghi rõ phí EC2 data transfer áp dụng khi bật cross-zone cho NLB (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html). Tắt cross-zone thì sự cố ở một AZ không kéo theo AZ khác, vì mỗi AZ là một failure domain riêng. Đổi lại, mỗi AZ phải tự có đủ target để gánh phần traffic của mình; AZ không có target bị coi là unhealthy. Phí cross-AZ nói chung xem Mạng VPC và chi phí.",
        },
      ],
    },
    {
      title: "Target nhìn thấy IP nào",
      intro: "LB đứng giữa nên IP nguồn của gói tin tới target thường là IP của LB. Mỗi loại LB mang IP client theo một cách.",
      table: {
        head: ["Trường hợp", "IP nguồn target thấy", "Lấy IP client bằng"],
        rows: [
          {
            cells: ["ALB", "IP của node ALB.", "Header `X-Forwarded-For`, ALB mặc định nối IP client vào cuối."],
            why: "`routing.http.xff_header_processing.mode` mặc định `append`; đặt `preserve` thì giữ nguyên header client gửi, `remove` thì xoá (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/application-load-balancers.html). Client tự gửi được `X-Forwarded-For` giả, nên app chỉ tin phần do proxy của mình thêm vào. Header có quá 30 IP thì ALB trả 463 (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html).",
          },
          {
            cells: ["NLB, target type `instance`", "IP client, vì tính năng giữ IP client (client IP preservation) bật sẵn.", "Đọc thẳng IP nguồn của kết nối."],
            why: "Bật preservation thì target phải nằm cùng VPC hoặc VPC peer cùng Region, và không đi qua Transit Gateway (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html). Security group của target vì vậy phải cho phép IP client, không chỉ IP của NLB.",
          },
          {
            cells: ["NLB, target type `ip`, TCP hoặc TLS", "IP của NLB, vì preservation mặc định tắt.", "Bật `preserve_client_ip.enabled`, hoặc bật Proxy Protocol v2."],
            why: "Proxy Protocol v2 là header nhị phân NLB chèn vào đầu dữ liệu TCP, chứa IP và cổng nguồn. App phải parse được header này, nếu không request hỏng và cả health check cũng trượt vì header có trong kết nối health check (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html).",
          },
          {
            cells: ["NLB sau PrivateLink", "Luôn là IP private của NLB.", "Proxy Protocol v2, header còn mang ID của VPC endpoint."],
            why: "Client IP preservation không có tác dụng với traffic qua PrivateLink (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html). PrivateLink là cách chia sẻ service giữa các VPC, xem Nối nhiều VPC: peering, TGW, PrivateLink.",
          },
        ],
      },
    },
    {
      title: "Timeout và lỗi 502, 504",
      intro: "Phần lớn lỗi rải rác ở LB đến từ hai bên giữ kết nối với hai mốc thời gian khác nhau.",
      points: [
        {
          t: "**Keep-alive của app phải dài hơn idle timeout của ALB** (mặc định 60 giây), nếu không client nhận 502 rải rác.",
          why: "App đóng kết nối idle trước thì ALB có thể gửi request vào kết nối vừa đóng trước khi nhận được gói báo đóng, và trả 502 cho client (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-load-balancer-attributes.html). Hãy kiểm tra mặc định keep-alive của web server đang dùng: nhiều server chỉ đặt vài giây, ngắn hơn 60 giây. Idle timeout của ALB chỉnh được 1–4000 giây.",
        },
        {
          t: "**504 thường do phía target**: ALB không mở được kết nối trong 10 giây, hoặc target không trả lời trước idle timeout.",
          why: "Network ACL chặn cổng ephemeral 1024–65535 từ target về LB cũng gây 504 (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html). Với thao tác dài như upload file, phải có ít nhất 1 byte đi qua kết nối trước khi hết mỗi chu kỳ idle timeout; nếu không thì tăng idle timeout. Cách đặt rule NACL xem Security Group & Network ACL.",
        },
        {
          t: "**NLB ngừng theo dõi kết nối không có dữ liệu quá 350 giây** (mặc định); gói gửi sau mốc đó khiến client nhận TCP RST.",
          why: "Idle timeout TCP của NLB chỉnh được 60–6000 giây, TCP keepalive của client hoặc target làm mới bộ đếm; listener TLS cố định 350 giây; flow UDP là 120 giây (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/network-load-balancers.html). Connection pool tới DB qua NLB nên bật TCP keepalive với chu kỳ ngắn hơn mốc này.",
        },
        {
          t: "**Draining khi deregister** cũng gây 502 nếu request dài hơn `deregistration_delay` (mặc định 300 giây).",
          why: "Hết delay mà target còn xử lý request thì ALB trả 502 (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html). Cách phối delay với preStop và tắt app xem Graceful shutdown: drain traffic.",
        },
      ],
    },
    {
      title: "Chọn target type",
      intro: "Target type đặt lúc tạo target group và không đổi được sau đó, nên chọn đúng từ đầu.",
      table: {
        head: ["Target type", "Đăng ký bằng", "Dùng khi"],
        rows: [
          {
            cells: ["`instance`", "Instance ID; LB gửi tới IP private chính của instance.", "EC2 trong Auto Scaling Group, ASG tự đăng ký instance mới."],
            why: "Gắn target group vào Auto Scaling Group thì ASG đăng ký và gỡ instance thay bạn (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html). Instance ở VPC peer không đăng ký bằng ID được, phải dùng `ip`.",
          },
          {
            cells: ["`ip`", "IP private trong dải VPC hoặc dải RFC 1918, RFC 6598.", "Pod EKS, task ECS awsvpc, máy on-premises qua Direct Connect hoặc VPN."],
            why: "Mỗi pod hoặc task có IP riêng nên LB gửi thẳng tới nó, không qua cổng của node. Không đăng ký được IP public (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-target-groups.html).",
          },
          {
            cells: ["`lambda`", "Một Lambda function, chỉ với ALB.", "Endpoint HTTP ít traffic mà không muốn chạy server."],
            why: "Request hay response vượt 1 MB thì ALB trả 413 hoặc 502; function lỗi, bị throttle hoặc quá timeout cũng thành 502 (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/load-balancer-troubleshooting.html).",
          },
          {
            cells: ["`alb`", "Một ALB làm target của NLB.", "Cần IP tĩnh của NLB mà vẫn muốn rule HTTP của ALB."],
            why: "NLB giữ IP client và chuyển cho ALB, ALB nối IP đó vào `X-Forwarded-For` trước khi gửi tới target (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html). Target group type `alb` luôn theo cấu hình cross-zone của NLB.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi \"ALB hay NLB\" thì trả lời theo nhu cầu: cần đọc HTTP thì ALB; cần IP tĩnh, TCP/UDP hay TLS passthrough thì NLB.",
      why: "Hai nhu cầu cùng lúc thì đặt ALB làm target của NLB (https://docs.aws.amazon.com/elasticloadbalancing/latest/network/edit-target-group-attributes.html).",
    },
    "Gặp 502 rải rác trên ALB, kiểm tra keep-alive timeout của app trước tiên: nó phải dài hơn idle timeout của ALB.",
  ],
  cards: [
    [
      "AZ A có 2 target, AZ B có 8, NLB để mặc định. Mỗi target ở A nhận bao nhiêu traffic?",
      "25%. NLB mặc định tắt cross-zone, mỗi node nhận 50% và chỉ chia cho target cùng AZ.",
    ],
    [
      "NLB với target type `ip` và listener TCP: app thấy IP nào, lấy IP client thế nào?",
      "Thấy IP của NLB. Bật `preserve_client_ip.enabled` nếu target cùng VPC hoặc ở VPC peer cùng Region, hoặc bật Proxy Protocol v2 và parse header.",
    ],
    [
      "Vì sao app đặt keep-alive 5 giây sau ALB lại sinh 502?",
      "App đóng kết nối idle trước mốc 60 giây của ALB; ALB gửi request vào kết nối đã đóng và trả 502.",
    ],
  ],
});
