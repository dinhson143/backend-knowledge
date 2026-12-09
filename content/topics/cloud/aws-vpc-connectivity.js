BK.topic({
  id: "aws-vpc-connectivity",
  track: "cloud",
  section: "cloud-aws",
  title: "Nối nhiều VPC: peering, TGW, PrivateLink",
  goal: "Chọn VPC peering, Transit Gateway hay PrivateLink theo số VPC, CIDR và hướng truy cập",
  needs: ["vpc-network-cost", "aws-multi-account"],
  tldr: {
    t: "**VPC peering** nối thẳng hai VPC, không bắc cầu. **Transit Gateway** là router trung tâm cho nhiều VPC. **PrivateLink** chỉ mở một service, một chiều, chịu được CIDR chồng.",
    why: "Peering và Transit Gateway cho kết nối IP tầng 3 giữa các VPC; PrivateLink hợp kiểu client gọi server khi chỉ consumer được mở kết nối (https://docs.aws.amazon.com/whitepapers/latest/building-scalable-secure-multi-vpc-network-infrastructure/aws-privatelink.html).",
  },
  story: {
    problem: "Mỗi đội một account, một VPC; số VPC tăng thì lưới peering chồng chéo và CIDR bắt đầu trùng nhau.",
    idea: "Chọn theo bốn câu hỏi: có cần bắc cầu, CIDR có chồng, bao nhiêu VPC, ai được mở kết nối.",
    tradeoff: "Transit Gateway gom quản lý một chỗ nhưng tính phí theo attachment và GB xử lý; PrivateLink hẹp, an toàn nhưng chỉ cho từng service.",
  },
  diagrams: [
    {
      src: "content/svg/aws-vpc-connectivity-three-ways.svg",
      caption: "Ba cách nối VPC đặt cạnh nhau: peering không bắc cầu, Transit Gateway tách vùng bằng route table, PrivateLink mở một chiều tới một service kể cả khi CIDR chồng nhau.",
      source: "https://docs.aws.amazon.com/whitepapers/latest/building-scalable-secure-multi-vpc-network-infrastructure/vpc-peering.html",
    },
  ],
  sections: [
    {
      title: "So sánh theo tiêu chí",
      table: {
        head: ["Tiêu chí", "VPC peering", "Transit Gateway", "PrivateLink"],
        rows: [
          {
            cells: ["Mô hình", "Điểm nối điểm giữa hai VPC.", "Hub and spoke qua router vùng.", "Consumer tạo endpoint tới một service."],
            why: "Transit Gateway là router ảo theo Region, định tuyến tầng 3 tới attachment theo IP đích (https://docs.aws.amazon.com/vpc/latest/tgw/how-transit-gateways-work.html). PrivateLink tạo network interface trong subnet của consumer làm cửa vào service (https://docs.aws.amazon.com/vpc/latest/privatelink/concepts.html).",
          },
          {
            cells: ["Bắc cầu (transitive)", "Không; B không đi qua A để tới C.", "Có, theo route table của TGW.", "Không áp dụng; chỉ tới đúng service."],
            why: "Peering cũng không cho dùng internet gateway, NAT, VPN, Direct Connect hay gateway endpoint của VPC bên kia (https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html). TGW nối được VPC, VPN, Direct Connect gateway và TGW khác qua peering (https://docs.aws.amazon.com/vpc/latest/tgw/what-is-transit-gateway.html).",
          },
          {
            cells: ["CIDR chồng nhau", "Không tạo được peering.", "Không định tuyến được, trừ khi bật 1:1 NAT.", "Được; consumer chỉ thấy IP của endpoint."],
            why: "Peering từ chối nếu bất kỳ CIDR IPv4 hay IPv6 nào chồng, kể cả khi chỉ định dùng phần không chồng. TGW định tuyến theo IP đích nên hai VPC cùng dải là xung đột; 1:1 NAT của TGW dịch CIDR theo từng attachment (https://docs.aws.amazon.com/vpc/latest/tgw/tgw-nat.html).",
          },
          {
            cells: ["Số kết nối", "n(n-1)/2 cho full mesh; trần 125 mỗi VPC.", "Một attachment mỗi VPC; mặc định 5.000 attachment.", "Một endpoint mỗi service cần dùng."],
            why: "100 VPC full mesh cần 4.950 peering; AWS khuyên peering khi dưới 10 VPC (https://docs.aws.amazon.com/whitepapers/latest/building-scalable-secure-multi-vpc-network-infrastructure/vpc-peering.html). Quota peering mặc định 50, tăng tới 125 (https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-connection-quotas.html); quota TGW ở https://docs.aws.amazon.com/vpc/latest/tgw/transit-gateway-quotas.html.",
          },
          {
            cells: ["Hướng truy cập", "Hai chiều, cả hai VPC thêm route.", "Hai chiều, theo association và propagation.", "Một chiều: chỉ consumer mở kết nối."],
            why: "Peering cần chủ mỗi VPC tự thêm route trỏ sang dải của bên kia. Với PrivateLink, consumer gửi yêu cầu kết nối, provider chấp nhận hoặc từ chối (https://docs.aws.amazon.com/vpc/latest/privatelink/concepts.html). Chỉ client trong VPC consumer mở được kết nối tới service, không có chiều ngược lại (https://docs.aws.amazon.com/whitepapers/latest/building-scalable-secure-multi-vpc-network-infrastructure/aws-privatelink.html).",
          },
          {
            cells: ["Hiệu năng", "Hiệu năng tổng cao nhất trong ba cách.", "Băng thông có quota mỗi attachment mỗi AZ.", "Đi qua load balancer của provider."],
            why: "AWS ghi peering có chi phí thấp nhất và hiệu năng tổng cao nhất trong các cách nối VPC. TGW cho tới 100 Gbps mỗi chiều cho mỗi VPC attachment mỗi AZ (https://docs.aws.amazon.com/vpc/latest/tgw/transit-gateway-quotas.html). Endpoint service phải chỉ định một load balancer.",
          },
        ],
      },
    },
    {
      title: "Transit Gateway: chia vùng bằng route table",
      points: [
        {
          t: "**Mỗi attachment gắn đúng một route table**, nhưng propagate route vào được nhiều route table.",
          why: "Route table của TGW chọn next hop theo IP đích; route tĩnh thắng route propagate cùng đích (https://docs.aws.amazon.com/vpc/latest/tgw/how-transit-gateways-work.html). Nhiều route table cho phép cô lập từng nhóm attachment.",
        },
        {
          t: "**VPC cô lập, dùng chung service**: VPC prod và dev không thấy nhau nhưng cùng tới VPC shared.",
          why: "Mỗi VPC cô lập gắn vào route table riêng và propagate sang route table của shared services. VPC prod và dev không propagate cho nhau nên không có route qua lại, dù cùng một TGW.",
        },
        {
          t: "**VPC vẫn phải thêm route** trỏ dải đích tới TGW; gắn attachment thôi chưa đủ.",
          why: "Với VPC, AWS ghi phải tạo route tĩnh trong route table của VPC để gửi traffic tới TGW (https://docs.aws.amazon.com/vpc/latest/tgw/what-is-transit-gateway.html). Mỗi AZ bật cho attachment cần đúng một subnet, TGW đặt network interface ở đó.",
        },
        {
          t: "**Firewall stateful giữa các VPC** cần bật appliance mode trên attachment của VPC chứa firewall.",
          why: "Mặc định TGW giữ traffic trong AZ gốc, nên chiều về có thể tới firewall ở AZ khác và bị rơi vì firewall đó không thấy chiều đi. Appliance mode chọn một interface theo flow hash cho cả vòng đời flow (https://docs.aws.amazon.com/vpc/latest/tgw/how-transit-gateways-work.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Cấp CIDR không chồng ngay từ đầu** cho mọi VPC trong tổ chức; đổi CIDR sau rất tốn công.",
          why: "Peering và TGW đều cần dải không trùng để định tuyến. Khi đã trùng (ví dụ sáp nhập công ty), lựa chọn còn lại là PrivateLink cho từng service hoặc 1:1 NAT của TGW. 1:1 NAT chỉ dịch IPv4 và không bật cùng appliance mode trên một VPC attachment (https://docs.aws.amazon.com/vpc/latest/tgw/tgw-nat.html).",
        },
        {
          t: "**Không dùng DNS của VPC peer**: không truy vấn được Amazon DNS server của VPC bên kia.",
          why: "Hostname DNS công khai của instance bên kia mặc định phân giải ra IP public. Bật DNS resolution cho peering thì nó phân giải ra IP private (https://docs.aws.amazon.com/vpc/latest/peering/vpc-peering-basics.html).",
        },
        {
          t: "**Chuyển từ peering sang TGW** cần đổi cả hai VPC cùng lúc vì MTU khác nhau.",
          why: "Peering cùng Region cho MTU 9001 byte, TGW cho 8500 byte. Đổi lệch một bên thì gói jumbo của traffic bất đối xứng có thể bị rơi (https://docs.aws.amazon.com/vpc/latest/tgw/transit-gateway-quotas.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Trả lời theo thứ tự: chỉ cần một service thì PrivateLink; vài VPC thì peering; nhiều VPC hoặc có on-prem thì Transit Gateway.",
      why: "Kiến trúc thật thường trộn cả ba: PrivateLink cho API client-server, peering cho cặp cần băng thông cao, TGW gom kết nối VPC và hybrid ở quy mô lớn. Tham chiếu security group chéo VPC đã nói ở topic khác. Xem Security Group & Network ACL.",
    },
  ],
  cards: [
    [
      "VPC A peering với B và với C. B gọi được C không?",
      "Không. Peering không bắc cầu; B và C cần peering riêng hoặc cùng nối vào Transit Gateway.",
    ],
    [
      "Đối tác dùng cùng dải 10.0.0.0/16 với bạn và chỉ cần gọi một API. Chọn gì?",
      "PrivateLink: đối tác tạo interface endpoint tới endpoint service của bạn, không cần CIDR khác nhau.",
    ],
    [
      "Vì sao firewall stateful sau Transit Gateway rơi gói chiều về?",
      "TGW giữ traffic trong AZ gốc nên chiều về có thể tới firewall AZ khác. Bật appliance mode trên attachment của VPC firewall.",
    ],
  ],
});
