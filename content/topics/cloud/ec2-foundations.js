BK.topic({
  id: "ec2-foundations",
  track: "cloud",
  section: "cloud-aws",
  title: "Nền EC2: Nitro, IMDS, EBS",
  goal: "Giải thích EC2 chạy trên Nitro, lấy credential qua IMDSv2 và chọn ổ EBS hay instance store",
  needs: ["aws-iam"],
  tldr: {
    t: "EC2 chạy trên **Nitro**: card riêng lo mạng và ổ, hypervisor mỏng. Code lấy credential role qua **IMDSv2**. Dữ liệu cần giữ đặt trên **EBS**; instance store mất khi stop.",
    why: "Nitro hypervisor chỉ quản lý CPU và bộ nhớ, cho hiệu năng gần như bare metal với đa số workload (https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-nitro-instances.html). Credential của role nằm ở `iam/security-credentials/<role>` trong IMDS và được xoay vòng tự động.",
  },
  story: {
    problem: "Dev lưu access key trong AMI, ghi dữ liệu lên ổ tạm, rồi một lỗ SSRF đọc được credential của máy.",
    idea: "Hiểu ba lớp nền của một instance: phần cứng Nitro, metadata service cấp danh tính, và loại ổ quyết định dữ liệu sống bao lâu.",
    tradeoff: "IMDSv2 bắt buộc token có thể làm hỏng agent cũ chỉ biết IMDSv1; EBS bền hơn instance store nhưng đi qua mạng.",
  },
  diagrams: [
    {
      src: "content/svg/ec2-foundations-nitro-imds.svg",
      caption: "Bên trong một host Nitro: SDK lấy credential role qua IMDSv2 bằng PUT rồi GET, Nitro card đưa EBS qua mạng thành ổ NVMe, còn instance store gắn thẳng trên host.",
      source: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html",
    },
  ],
  sections: [
    {
      title: "Nitro System",
      table: {
        head: ["Thành phần", "Làm gì"],
        rows: [
          {
            cells: ["Nitro card", "Phần cứng riêng lo mạng, ổ NVMe, quản lý, giám sát và bảo mật."],
            why: "Instance Nitro dùng ENA cho mạng và thấy volume EBS như thiết bị NVMe, nên AMI phải có driver NVMe và ENA (https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-nitro-instances.html).",
          },
          {
            cells: ["Nitro security chip", "Chip gắn trên bo mạch chủ, thuộc lớp bảo mật phần cứng."],
          },
          {
            cells: ["Nitro hypervisor", "Hypervisor nhẹ chỉ chia CPU và bộ nhớ cho instance."],
            why: "Mạng và ổ đã dời sang Nitro card, nên hypervisor còn ít việc và gần như không ăn hiệu năng. Bare metal bỏ luôn lớp ảo hoá cho workload cần truy cập phần cứng hoặc vì giấy phép.",
          },
        ],
      },
    },
    {
      title: "Lấy credential qua IMDSv2",
      flow: true,
      points: [
        {
          t: "**SDK gửi `PUT /latest/api/token`** kèm TTL, tối đa 6 giờ.",
          why: "Response mang hop limit mặc định 1 nên token không đi quá instance; SSRF thường chỉ điều khiển được một `GET` nên không lấy được token (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html).",
        },
        {
          t: "**SDK `GET` credential của role** kèm token trong header.",
          why: "Khi đặt `HttpTokens=required`, `GET` không token nhận `401`, nên kiểu tấn công IMDSv1 không còn chạy được (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html).",
        },
        {
          t: "**SDK cache credential tạm** và ký request tới AWS API.",
          why: "Credential tạm được xoay, bản mới có ít nhất năm phút trước khi bản cũ hết hạn; gọi IMDS mỗi request sẽ chạm trần 1024 gói mỗi giây của dịch vụ link-local (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html).",
        },
      ],
    },
    {
      title: "IMDS: danh tính của instance",
      points: [
        {
          t: "**IMDS** ở `169.254.169.254` trả metadata, user data và credential tạm của IAM role gắn vào instance.",
          why: "Credential là tạm thời, được xoay vòng, bản mới có ít nhất năm phút trước khi bản cũ hết hạn (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instance-metadata-security-credentials.html). AWS SDK tự lấy chúng, nên không cần access key trong AMI hay biến môi trường.",
        },
        {
          t: "**IMDSv2 dùng session**: `PUT /latest/api/token` kèm TTL, rồi gửi token trong header mọi `GET`.",
          why: "TTL tối đa 6 giờ (21.600 giây), token chỉ hợp lệ trên chính instance đó. `PUT` có header `X-Forwarded-For` bị từ chối; `HttpTokens=required` làm `GET` không token nhận `401` (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html).",
        },
        {
          t: "**Hop limit** là TTL IP của response `PUT`; mặc định 1, nên token không ra khỏi instance.",
          why: "Container sau một bridge tính là thêm một hop, nên hop limit 1 có thể làm SDK trong container không nhận được token. AWS gợi ý tăng lên 2 hoặc truyền cấu hình thẳng vào container (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html). Đổi lại, hop limit 2 cho mọi container trên node lấy được credential của node. AMI đặt `imds-support` là `v2.0` thì instance mặc định IMDSv2 và hop limit 2 (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-IMDS-new-instances.html).",
        },
        {
          t: "**Cache credential**, đừng gọi IMDS mỗi request: IMDS bị throttle theo instance.",
          why: "Các dịch vụ link-local (IMDS, DNS Resolver, NTP) chung trần 1024 gói mỗi giây (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html). Bị throttle thì retry với exponential backoff.",
        },
      ],
    },
    {
      title: "Ổ đĩa: EBS hay instance store",
      table: {
        head: ["Loại", "Dữ liệu sống tới khi", "Dùng cho"],
        rows: [
          {
            cells: ["EBS volume", "Volume bị xoá; terminate chỉ xoá volume có `DeleteOnTermination`.", "Ổ boot, database, mọi dữ liệu cần giữ."],
            why: "EBS tự nhân bản dữ liệu trên nhiều server trong một AZ; snapshot là bản sao lưu tại một thời điểm, khôi phục được sang AZ, Region hay account khác (https://docs.aws.amazon.com/ebs/latest/userguide/what-is-ebs.html). Root volume gắn lúc launch mặc định bị xoá khi terminate; muốn giữ thì đặt `DeleteOnTermination=false` (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/preserving-volumes-on-termination.html).",
          },
          {
            cells: ["Instance store", "Instance stop, hibernate hay terminate; reboot thì còn.", "Cache, buffer, dữ liệu tạm đã có bản ở nơi khác."],
            why: "Ổ gắn vật lý vào host, mọi block bị xoá mật mã khi instance stop, hibernate hoặc terminate; đổi loại instance cũng mất dữ liệu (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instance-store-lifetime.html).",
          },
        ],
      },
    },
    {
      title: "Chọn loại EBS SSD",
      table: {
        head: ["Loại", "Hiệu năng", "Hợp với"],
        rows: [
          {
            cells: ["`gp3`", "Nền 3.000 IOPS và 125 MiB/s, tăng riêng không cần tăng dung lượng.", "Mặc định cho đa số workload, ổ boot."],
            why: "`gp3` không dùng burst, giữ mức đã cấp liên tục; tối đa 80.000 IOPS và 2.000 MiB/s (https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html). Latency một chữ số mili giây, độ bền 99,8–99,9%.",
          },
          {
            cells: ["`gp2`", "IOPS theo dung lượng (3 IOPS mỗi GiB), ổ nhỏ burst bằng credit.", "Hệ cũ; nên chuyển sang `gp3`."],
            why: "Ổ dưới 1 TiB burst tới 3.000 IOPS bằng I/O credit; hết credit thì tụt về mức nền, theo dõi bằng metric `BurstBalance`. Chuyển sang `gp3` bằng Elastic Volumes không làm gián đoạn instance (https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html).",
          },
          {
            cells: ["`io2`", "IOPS cấp sẵn tới 256.000, latency trung bình dưới 500 µs.", "Database cần latency ổn định hoặc trên 80.000 IOPS."],
            why: "`io2` có độ bền 99,999% và hỗ trợ Multi-Attach vào nhiều instance cùng AZ (https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volume-types.html). Mức 256.000 IOPS cần instance Nitro.",
          },
        ],
      },
      points: [
        {
          t: "**Volume EBS thường nằm trong một AZ**; volume multi-AZ của `gp3` và `io2` nhân bản đồng bộ sang AZ thứ hai.",
          why: "Volume một AZ chỉ gắn được vào instance cùng AZ, nên pod Kubernetes dùng EBS bị trói vào AZ đó. Volume multi-AZ cộng thêm round trip giữa hai AZ vào latency ghi (https://docs.aws.amazon.com/ebs/latest/userguide/ebs-volume-types.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi nói về SSRF trên AWS, nêu IMDSv2 bắt buộc, hop limit 1 và role tối thiểu.",
      why: "SSRF thường chỉ điều khiển được URL của một `GET`, không gửi được `PUT` kèm header để lấy token. Egress proxy và các lớp chặn khác nằm ở topic bảo mật. Xem SSRF: egress proxy và metadata.",
    },
  ],
  cards: [
    [
      "Instance stop rồi start lại, dữ liệu trên instance store còn không?",
      "Không. Instance store chỉ giữ qua reboot; stop, hibernate hay terminate thì mọi block bị xoá.",
    ],
    [
      "Vì sao SDK trong container không lấy được credential dù IMDSv2 đang bật?",
      "Hop limit 1 làm response `PUT` không qua được hop tới container. Tăng lên 2 hoặc cấp credential riêng cho container.",
    ],
    [
      "Cần thêm IOPS cho `gp3` mà không cần thêm dung lượng thì làm gì?",
      "Cấp thêm IOPS và throughput riêng; `gp3` tách hiệu năng khỏi dung lượng, khác `gp2`.",
    ],
  ],
});
