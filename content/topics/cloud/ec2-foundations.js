BK.topic({
  id: "ec2-foundations",
  track: "cloud",
  section: "cloud-aws",
  title: "Nền EC2: Nitro, IMDS, EBS",
  goal: "Giải thích Nitro và IMDSv2, chọn loại instance và chọn ổ EBS hay instance store",
  needs: ["aws-iam"],
  tldr: {
    t: "EC2 chạy trên **Nitro**: card riêng lo mạng và ổ, hypervisor mỏng. Code lấy credential role qua **IMDSv2**. Dữ liệu cần giữ đặt trên **EBS**; instance store mất khi stop.",
    why: "Nitro hypervisor chỉ quản lý CPU và bộ nhớ, cho hiệu năng gần như bare metal với đa số workload (https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-nitro-instances.html). Credential của role nằm ở `iam/security-credentials/<role>` trong IMDS.",
  },
  story: {
    problem: "Dev lưu access key trong AMI, ghi dữ liệu lên ổ tạm, rồi một lỗ SSRF đọc được credential của máy.",
    idea: "Hiểu ba lớp nền của một instance: phần cứng Nitro, metadata service cấp danh tính, và loại ổ quyết định dữ liệu sống bao lâu.",
    tradeoff: "IMDSv2 bắt buộc token có thể làm hỏng agent cũ chỉ biết IMDSv1; EBS bền hơn instance store nhưng đi qua mạng.",
  },
  diagrams: [
    {
      src: "content/svg/ec2-foundations-nitro-imds.svg",
      caption: "Trong host Nitro, SDK lấy credential qua IMDSv2 (PUT rồi GET), Nitro card đưa EBS qua mạng thành ổ NVMe, còn instance store gắn thẳng trên host.",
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
      title: "Chọn loại instance",
      intro: "Tên như `c7gn.xlarge` gồm series, thế hệ, tuỳ chọn và kích thước sau dấu chấm. Đọc được tên là biết máy hợp workload nào.",
      table: {
        head: ["Phần trong tên", "Nghĩa", "Ví dụ hay gặp"],
        rows: [
          {
            cells: ["Series (chữ đầu)", "Loại tài nguyên mà máy mạnh hơn mức thường.", "`m` cân bằng, `c` nhiều CPU, `r` nhiều RAM, `i` ổ local, `t` burstable."],
            why: "Burstable nghĩa là CPU được vượt mức nền bằng credit (giải thích bên dưới). Chọn sai series nghĩa là trả tiền cho tài nguyên không dùng: service giữ cache lớn trong RAM hợp `r` hơn `c` cùng số vCPU (https://docs.aws.amazon.com/ec2/latest/instancetypes/instance-type-names.html).",
          },
          {
            cells: ["Thế hệ (chữ số)", "Số càng lớn thì phần cứng càng mới.", "`m7`, `m8`."],
          },
          {
            cells: ["Bộ xử lý (tuỳ chọn)", "Hãng CPU của máy.", "`g` là Graviton (ARM), `a` là AMD, `i` là Intel."],
            why: "Graviton là CPU ARM do AWS thiết kế, nên mọi binary và image chạy trên máy `g` phải build cho `arm64` (https://docs.aws.amazon.com/ec2/latest/instancetypes/instance-type-names.html).",
          },
          {
            cells: ["Năng lực thêm (tuỳ chọn)", "Phần cứng bổ sung so với bản thường.", "`d` có instance store, `n` tối ưu mạng và EBS, `e` thêm RAM hoặc ổ."],
            why: "Với series như `m`, `c`, `r`, chữ `d` (ví dụ `m6gd`) cho biết máy có instance store, còn bản không có `d` chỉ dùng EBS. Series `i` là ngoại lệ: tên không có `d` nhưng máy vẫn có instance store vì được thiết kế cho ổ local. Chữ `e` thêm RAM ở series RAM, thêm ổ ở series ổ (https://docs.aws.amazon.com/ec2/latest/instancetypes/instance-type-names.html).",
          },
        ],
      },
      points: [
        {
          t: "**Graviton cần image `arm64`**: AMI và container image phải khớp kiến trúc của CPU.",
          why: "AMI phải tương thích với loại instance, trong đó có kiến trúc bộ xử lý (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ComponentsAMIs.html). Image chỉ build cho `amd64` sẽ không chạy trên node Graviton, nên trộn x86 và Graviton trong một node group cần image multi-arch (xem Build, tag, push, deploy).",
        },
        {
          t: "**Instance `t` chạy bằng CPU credit**: dưới mức baseline thì tích credit, vượt baseline thì tiêu credit.",
          why: "Một CPU credit bằng một vCPU chạy 100% trong một phút. Baseline là mức CPU mà credit nhận vào bằng credit tiêu đi, ví dụ `t3.large` có baseline 30% mỗi vCPU; credit tích tối đa bằng lượng nhận trong 24 giờ (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-credits-baseline-concepts.html).",
        },
        {
          t: "**Chế độ `standard` hết credit thì CPU bị hạ dần về baseline**, nên service chạy chậm hẳn sau vài giờ tải cao liên tục.",
          why: "Khi không còn credit tích luỹ, instance `standard` không vượt baseline được cho tới khi tích thêm credit (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-standard-mode.html). Triệu chứng là latency tăng trong khi `CPUUtilization` đứng yên ở mức baseline; xem metric `CPUCreditBalance` về 0 để xác nhận.",
        },
        {
          t: "**Chế độ `unlimited` không bị hạ CPU** nhưng tính thêm tiền nếu CPU trung bình 24 giờ vượt baseline.",
          why: "T3, T3a, T4g và các thế hệ T mới mặc định chạy `unlimited`; T2 mặc định `standard`. Hết credit, instance tiêu surplus credit và trả dần khi CPU xuống dưới baseline; phần chưa trả được tính phí theo vCPU-giờ, theo dõi bằng `CPUSurplusCreditsCharged` (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-unlimited-mode-concepts.html).",
        },
        {
          t: "**Service chạy CPU cao liên tục thì dùng instance có CPU cố định** như `m` hoặc `c`, không dùng `t`.",
          why: "AWS so `t3.large` với `m5.large`: nếu CPU trung bình 24 giờ trên 42,5% thì `t3.large` ở chế độ `unlimited` đắt hơn máy `m` cùng cỡ mà hiệu năng như nhau (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/burstable-performance-instances-unlimited-mode-concepts.html). `t` hợp với tải thường thấp, thỉnh thoảng tăng vọt: web nhỏ, môi trường dev, job thưa.",
        },
      ],
    },
    {
      title: "Lấy credential qua IMDSv2",
      flow: true,
      points: [
        {
          t: "**SDK gửi `PUT /latest/api/token`** kèm TTL, tối đa 6 giờ.",
          why: "TTL tối đa 21.600 giây; token chỉ hợp lệ trên chính instance đó, và `PUT` có header `X-Forwarded-For` bị từ chối. SSRF thường chỉ điều khiển được một `GET` nên không lấy được token (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html).",
        },
        {
          t: "**SDK `GET` credential của role** kèm token trong header.",
          why: "Khi đặt `HttpTokens=required`, `GET` không token nhận `401`, nên kiểu tấn công IMDSv1 không còn chạy được (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-instance-metadata-service.html).",
        },
        {
          t: "**SDK cache credential tạm** và ký request tới AWS API.",
          why: "Gọi IMDS mỗi request sẽ chạm trần 1024 gói mỗi giây mà IMDS, DNS Resolver và NTP dùng chung (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html). Bị throttle thì retry với exponential backoff.",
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
          t: "**Hop limit** là TTL IP của response `PUT`; mặc định 1, nên token không ra khỏi instance.",
          why: "Container sau một bridge tính là thêm một hop, nên hop limit 1 có thể làm SDK trong container không nhận được token. AWS gợi ý tăng lên 2 hoặc truyền cấu hình thẳng vào container (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/instancedata-data-retrieval.html). Đổi lại, hop limit 2 cho mọi container trên node lấy được credential của node. AMI đặt `imds-support` là `v2.0` thì instance mặc định IMDSv2 và hop limit 2 (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/configuring-IMDS-new-instances.html).",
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
      why: "SSRF thường chỉ gửi được một `GET` nên không lấy được token IMDSv2; hop limit 1 giữ token trong instance; role tối thiểu giới hạn thiệt hại nếu credential vẫn lộ. Egress proxy và các lớp chặn khác xem SSRF: egress proxy và metadata.",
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
