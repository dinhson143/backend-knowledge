BK.topic({
  id: "aws-security-groups-nacl",
  track: "cloud",
  section: "cloud-aws",
  title: "Security Group & Network ACL",
  goal: "Chặn traffic trong VPC bằng security group tham chiếu nhau và network ACL làm lớp chặn thô",
  needs: ["vpc-network-cost"],
  tldr: {
    t: "**Security group** là firewall stateful gắn vào network interface, chỉ có rule allow. **Network ACL** là firewall stateless ở subnet, có allow và deny, xét rule theo số thứ tự.",
    why: "AWS khuyên dùng security group làm cơ chế chính và network ACL làm lớp phụ hoặc guard rail cho cả subnet (https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html). Security group mạnh hơn vì lọc stateful và tham chiếu được security group khác.",
  },
  story: {
    problem: "Rule mở theo dải IP phải sửa mỗi lần instance đổi IP, và dễ bị mở rộng thành `0.0.0.0/0` cho nhanh.",
    idea: "Mỗi tầng một security group; tầng sau chỉ nhận traffic từ security group của tầng trước, network ACL chặn thô ở subnet.",
    tradeoff: "Network ACL stateless nên phải tự mở port trả về, sai một rule là đứt kết nối khó dò.",
  },
  diagrams: [
    {
      src: "content/svg/aws-security-groups-nacl-packet-path.svg",
      caption: "Năm chặng của một request HTTPS qua network ACL stateless và security group stateful, và vì sao chiều về phải mở dải ephemeral port ở network ACL.",
      source: "https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html",
    },
  ],
  sections: [
    {
      title: "Security group hay network ACL",
      table: {
        head: ["Tiêu chí", "Security group", "Network ACL"],
        rows: [
          {
            cells: ["Gắn vào", "Network interface của instance, task, pod.", "Subnet; mỗi subnet đúng một network ACL."],
            why: "Một network ACL gắn được nhiều subnet, nhưng một subnet chỉ gắn một network ACL tại một thời điểm; subnet không gắn rõ thì dùng network ACL mặc định (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html). Một resource gắn được nhiều security group, rule của chúng được gộp lại.",
          },
          {
            cells: ["Loại rule", "Chỉ allow.", "Allow và deny."],
            why: "Không có deny trong security group, nên muốn chặn riêng một dải IP xấu thì phải dùng network ACL (https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html).",
          },
          {
            cells: ["Cách xét rule", "Xét mọi rule rồi mới quyết định.", "Xét từ số nhỏ nhất, gặp rule khớp đầu tiên thì dừng."],
            why: "Rule network ACL đánh số 1 tới 32766; AWS khuyên đánh cách 10 hoặc 100 để chèn rule sau (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html). Rule `*` cuối cùng từ chối mọi gói không khớp và không xoá được (https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html).",
          },
          {
            cells: ["Traffic trả về", "Tự cho qua (stateful).", "Phải có rule cho chiều về (stateless)."],
            why: "Security group dùng connection tracking để nhận ra gói trả lời của kết nối đã cho phép. Network ACL không nhớ gì về gói trước, nên request vào được nhưng response vẫn bị chặn nếu thiếu rule chiều ra.",
          },
          {
            cells: ["Mặc định khi tạo mới", "Không có inbound; outbound mở hết.", "Network ACL tự tạo từ chối hết tới khi thêm rule."],
            why: "Security group mới có một rule outbound cho mọi traffic, xoá đi thì không gói nào ra được. Network ACL mặc định của VPC cho mọi traffic vào ra (https://docs.aws.amazon.com/vpc/latest/userguide/default-network-acl.html), còn network ACL tự tạo chỉ có rule `*` deny (https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html).",
          },
        ],
      },
    },
    {
      title: "Một request đi qua hai lớp",
      intro: "Client trên internet gọi HTTPS tới instance trong subnet; gói đi vào rồi đi ra qua năm chặng.",
      flow: true,
      points: [
        {
          t: "**Route table đưa gói** — router của VPC chuyển gói từ internet gateway tới đúng subnet.",
          why: "Network ACL chỉ xét gói khi vào hoặc ra khỏi subnet, không xét gói đi lại trong cùng subnet (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html).",
        },
        {
          t: "**Network ACL inbound** — rule số nhỏ nhất khớp port 443 quyết định gói được vào subnet.",
          why: "Không rule nào khớp thì rule `*` từ chối. Deny đặt số nhỏ hơn allow mới có tác dụng, vì xét tới rule khớp đầu tiên là dừng.",
        },
        {
          t: "**Security group inbound** — một rule allow bất kỳ khớp nguồn và port thì gói tới instance.",
          why: "Rule của mọi security group gắn trên network interface được gộp thành một tập (https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html). Kết nối thường được track để nhận ra gói trả lời; ngoại lệ là rule mở `0.0.0.0/0` mà chiều ngược lại mở mọi port cho mọi IP, khi đó flow không track (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-connection-tracking.html).",
        },
        {
          t: "**Security group cho response ra** — gói trả lời đi ra mà không cần rule outbound.",
          why: "Security group stateful: response của traffic inbound đã cho phép được ra bất kể rule outbound (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-security-groups.html).",
        },
        {
          t: "**Network ACL outbound** — phải mở dải ephemeral port của client, không phải port 443.",
          why: "Client chọn ephemeral port theo hệ điều hành: nhiều kernel Linux dùng 32768–61000, Windows Server 2008 trở lên dùng 49152–65535, ELB và NAT gateway dùng 1024–65535. Vì vậy tài liệu gợi ý mở 1024–65535 cho subnet nhận traffic công khai, rồi đặt deny port xấu ở số nhỏ hơn (https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html).",
        },
      ],
    },
    {
      title: "Tham chiếu security group thay dải IP",
      intro: "Mẫu ba tầng trong tài liệu AWS: mỗi tầng một security group, nguồn của tầng sau là security group tầng trước.",
      table: {
        head: ["Security group", "Inbound cho phép", "Nguồn"],
        rows: [
          ["`sg-alb`", "HTTP, HTTPS từ internet.", "`0.0.0.0/0`"],
          ["`sg-web`", "HTTP, HTTPS chỉ từ load balancer.", "`sg-alb`"],
          ["`sg-db`", "Port database chỉ từ web server.", "`sg-web`"],
        ],
      },
      points: [
        {
          t: "**Rule tham chiếu mở cho private IP** của mọi network interface đang gắn security group được tham chiếu.",
          why: "Instance mới vào nhóm là được phép ngay, instance rời nhóm là mất quyền, không phải sửa rule khi IP đổi (https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html). Rule của security group được tham chiếu không bị chép sang.",
        },
        {
          t: "**Một rule tham chiếu tính là một rule**, dù security group kia gắn bao nhiêu instance.",
          why: "Ngược lại, rule dùng customer-managed prefix list tính bằng kích thước tối đa của prefix list, nên prefix list lớn ăn quota rule nhanh (https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html).",
        },
        {
          t: "**Tham chiếu chéo VPC** chỉ được khi có VPC peering, hoặc transit gateway cho rule inbound.",
          why: "Rule outbound chỉ tham chiếu được qua peering hoặc cùng VPC. Xoá peering hay xoá security group bên kia thì rule thành stale và phải tự dọn.",
        },
        {
          t: "**Đi qua middlebox** thì rule tham chiếu không có tác dụng; phải mở theo private IP hoặc CIDR subnet.",
          why: "Khi route ép traffic giữa hai subnet đi qua một appliance, AWS ghi rõ rule nguồn là security group của bên kia không cho traffic qua (https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Gỡ rule security group không cắt kết nối đang mở**; muốn cắt ngay thì thêm deny ở network ACL.",
          why: "Kết nối được track vẫn đi tiếp tới khi hết timeout (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-connection-tracking.html). Ngoại lệ: flow mở `0.0.0.0/0` cả hai chiều không được track, nên đổi rule là đứt ngay. Network ACL stateless nên rule chặn mới làm đứt cả kết nối cũ.",
        },
        {
          t: "**Bảng connection tracking có trần** theo loại instance; đầy thì gói của kết nối mới bị rơi.",
          why: "Theo dõi bằng metric `conntrack_allowance_exceeded` và `conntrack_allowance_available`. Kết nối nhàn rỗi giữ chỗ tới hết timeout: TCP established mặc định 432000 giây, riêng Nitro v6 là 350 giây, nên kết nối sống lâu cần TCP keepalive dưới 5 phút (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/security-group-connection-tracking.html).",
        },
        {
          t: "**Network ACL không lọc** DNS tới Route 53 Resolver, DHCP và instance metadata.",
          why: "Security group cũng không chặn được DNS tới Resolver (https://docs.aws.amazon.com/vpc/latest/userguide/security-group-rules.html). Muốn lọc truy vấn DNS thì dùng Route 53 Resolver DNS Firewall (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-network-acls.html). Truy cập IMDS chỉnh bằng tuỳ chọn metadata của instance.",
        },
        {
          t: "**Network ACL deny cả CIDR subnet** làm load balancer không health check được target.",
          why: "AWS ghi rõ: subnet backend có network ACL deny mọi traffic từ `0.0.0.0/0` hoặc từ CIDR của subnet thì load balancer không health check được instance (https://docs.aws.amazon.com/vpc/latest/userguide/custom-network-acl.html). Target bị đánh dấu unhealthy dù app vẫn chạy. Xem LB Health Check & Outlier Detection.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Nói firewall trên AWS theo hai lớp: security group tham chiếu nhau cho từng tầng, network ACL chặn thô ở subnet.",
      why: "Network ACL áp cho cả subnet nên vẫn chặn được khi ai đó lỡ tạo instance với security group sai (https://docs.aws.amazon.com/vpc/latest/userguide/infrastructure-security.html).",
    },
    {
      t: "Request vào được mà không thấy response: kiểm rule outbound ephemeral port của network ACL trước.",
      why: "Reachability Analyzer chỉ ra thành phần chặn trên đường đi, kể cả rule network ACL thiếu hoặc sai.",
    },
  ],
  cards: [
    ["Vì sao DB nên nhận traffic từ `sg-app` thay vì CIDR subnet app?", "Rule theo dõi đúng các network interface gắn `sg-app`; instance đổi IP hay thêm bớt không phải sửa rule, và máy khác cùng subnet không vào được."],
    ["Muốn chặn một IP đang tấn công thì dùng security group hay network ACL?", "Network ACL, vì security group không có deny. Đặt rule deny số nhỏ hơn các rule allow."],
    ["Đã gỡ rule SSH trong security group mà phiên SSH cũ vẫn chạy. Vì sao?", "Kết nối đã được track nên tiếp tục tới khi timeout. Thêm deny ở network ACL để cắt ngay."],
  ],
});
