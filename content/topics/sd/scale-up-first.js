BK.topic({
  id: "scale-up-first",
  track: "sd",
  section: "sd-core",
  title: "Khi nào Scale Up vẫn là đáp án",
  goal: "Bảo vệ lựa chọn máy to hơn bằng trần đo được và cái giá phối hợp của scale out",
  needs: ["horizontal-scaling", "universal-scalability-law"],
  tldr: {
    t: "**Scale up** vẫn đúng khi tải còn xa trần máy lớn nhất và phần khó chia là state, như database một primary. Scale out nâng trần nhưng thêm phối hợp và lỗi mạng.",
    why: "Azure Well-Architected nói vertical scaling hợp với workload khó chia nhỏ hoặc kiến trúc không hỗ trợ horizontal scaling (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Cùng tài liệu đó ghi partitioning làm thiết kế phức tạp hơn và sinh skew, query xuyên partition.",
  },
  story: {
    problem: "Database chạm 80% CPU; nhóm định shard ngay và mất nhiều tháng viết lại query, vận hành nhiều node.",
    idea: "So tải dự kiến với trần máy lớn nhất; còn xa thì nâng máy, để dành shard cho lúc gần trần.",
    tradeoff: "Một máy vẫn là SPOF, đổi cỡ máy cần dừng hoặc failover, và trần cứng sẽ tới.",
  },
  diagrams: [
    {
      src: "content/svg/scale-up-first-decision.svg",
      caption: "Bốn bước quyết định theo thứ tự cho database chạm 80% CPU, kèm điều scale up giữ được và cái giá phải đỡ.",
      source: "https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition",
    },
  ],
  table: {
    head: ["Dấu hiệu", "Vì sao scale up thắng"],
    rows: [
      {
        cells: ["Tải dự kiến còn xa trần của máy lớn nhất.", "Thêm CPU, RAM không cần sửa code hay đổi mô hình dữ liệu."],
        why: "Trên trang memory optimized của EC2, loại lớn nhất là `u8inh-48tb.516xlarge`: 2.064 vCPU và 49.152 GiB RAM; `u7in-32tb.224xlarge` có 896 vCPU, 32.768 GiB (https://docs.aws.amazon.com/ec2/latest/instancetypes/mo.html). Dòng `u-24tb1` cũ đã ngừng bán cho lần launch mới. Danh sách đổi theo thời gian, nên tra lại trước khi trích.",
      },
      {
        cells: ["State khó chia: một primary ghi, transaction xuyên nhiều bảng.", "Một máy giữ transaction cục bộ, không cần shard key hay commit phân tán."],
        why: "Azure Well-Architected nói workload có thành phần stateful thì vertical scaling có thể hợp hơn (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Chia ra cần shard key và xử lý query xuyên shard. Xem Sharding & Partitioning.",
      },
      {
        cells: ["Chi phí phối hợp giữa node cao.", "Thêm node có lúc làm throughput giảm, còn máy to hơn tránh được phối hợp."],
        why: "Trong USL, hệ số coherency β lớn làm đường throughput đi xuống khi thêm node. Azure khuyên đo scalability theo contention và coherency (https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/scale-out). Xem Universal Scalability Law (USL).",
      },
      {
        cells: ["Code một luồng viết tốt đã đủ nhanh.", "Hệ phân tán có overhead riêng, cần nhiều core mới vượt được một luồng."],
        why: "Bài COST (HotOS 2015) đo nhiều hệ xử lý dữ liệu song song cần tới hàng trăm core mới vượt một luồng viết tốt, có hệ không bao giờ vượt (https://www.usenix.org/conference/hotos15/workshop-program/presentation/mcsherry).",
      },
    ],
  },
  sections: [
    {
      title: "Cái giá của scale up",
      table: {
        head: ["Giới hạn", "Cách đỡ"],
        rows: [
          {
            cells: ["Trần cứng: mọi tài nguyên có giới hạn trên.", "Lên kế hoạch partition trước khi chạm trần."],
            why: "Azure viết: vượt scaling limit thì nên partition workload. Partition làm muộn khó hơn vì phải dời dữ liệu trong khi hệ vẫn chạy (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Xem Migrate dữ liệu sang kho mới.",
          },
          {
            cells: ["Đổi cỡ EC2 phải dừng instance.", "Có standby để failover, hoặc chọn cửa sổ bảo trì."],
            why: "AWS bắt stop instance trước khi đổi instance type; public IPv4 không phải Elastic IP sẽ đổi sau khi start lại (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/change-instance-type-of-ebs-backed-instance.html).",
          },
          {
            cells: ["Một máy là SPOF.", "Thêm standby đồng bộ ở AZ khác."],
            why: "RDS Multi-AZ DB instance deployment giữ một standby đồng bộ ở AZ khác; standby này không phục vụ đọc nên không phải cách scale đọc. Muốn đọc thêm thì AWS chỉ sang Multi-AZ DB cluster hoặc read replica (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html). Xem High Availability & Redundancy.",
          },
          {
            cells: ["Máy lớn tốn chi phí khi tải thấp.", "Scale out co giãn theo nhu cầu bằng máy nhỏ."],
            why: "Azure ghi tradeoff: vertical scaling có thể tốn hơn vì cần tài nguyên lớn, còn horizontal scaling thêm bớt máy nhỏ theo nhu cầu (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition).",
          },
        ],
      },
    },
    {
      title: "Ba cách dùng chung tài nguyên",
      intro: "Scale up chính là kiểu shared-memory: mọi CPU trong một máy dùng chung RAM và đĩa. Hai kiểu còn lại bớt dần phần dùng chung để thêm được nhiều máy.",
      table: {
        head: ["Kiến trúc", "Dùng chung gì", "Ví dụ, giới hạn"],
        rows: [
          {
            cells: ["**Shared-memory**", "Mọi CPU dùng chung RAM và mọi đĩa.", "Một máy lớn. Thêm CPU thì tranh chấp tăng; trần là máy lớn nhất."],
            why: "DeWitt và Gray (CACM 1992) định nghĩa ba kiểu theo phân loại của Stonebraker, và chỉ ra vấn đề gốc là tranh chấp (interference): mỗi CPU thêm vào làm các CPU còn lại chậm đi (https://courses.cs.washington.edu/courses/cse444/25wi/papers/dewitt-cacm92.pdf).",
          },
          {
            cells: ["**Shared-disk**", "Mỗi máy có RAM riêng nhưng cùng đọc ghi một kho lưu trữ chung.", "Aurora, Snowflake: thêm máy tính toán mà không phải chép dữ liệu."],
            why: "Khi thêm DB instance, Aurora không tạo bản sao mới của bảng; instance mới nối thẳng vào cluster volume dùng chung đã chứa toàn bộ dữ liệu (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.StorageReliability.html). Snowflake tự mô tả kiến trúc của mình là lai giữa shared-disk và shared-nothing (https://docs.snowflake.com/en/user-guide/intro-key-concepts). Chi tiết xem bài RDS & Aurora: Multi-AZ và failover, và bài OLAP, Column Store & Warehouse.",
          },
          {
            cells: ["**Shared-nothing**", "Không chung gì: mỗi node có CPU, RAM, đĩa và phần dữ liệu riêng.", "Database phân tán, MPP (massively parallel processing) như Teradata. Phải chọn cách partition."],
            why: "Shared-nothing ít tranh chấp vì các node ít dùng chung tài nguyên. Mỗi node tự đọc đĩa và RAM của mình, mạng chỉ chở câu hỏi và kết quả đã lọc chứ không chở dữ liệu thô, nên hệ thống mở rộng được tới hàng trăm node (https://courses.cs.washington.edu/courses/cse444/25wi/papers/dewitt-cacm92.pdf). Hệ MPP chạy một query song song trên nhiều node như vậy. Cái giá là phải chia dữ liệu thành partition, và query cần dữ liệu ở nhiều partition sẽ chậm hơn. Xem bài Sharding & Partitioning.",
          },
        ],
      },
    },
    {
      title: "Quyết định theo thứ tự",
      intro: "Bốn bước; bước sau chỉ làm khi bước trước không gỡ được bottleneck.",
      flow: true,
      points: [
        {
          t: "**Tìm bottleneck** — đo xem tầng nào đầy trước khi thêm máy.",
          why: "Azure nói database là bottleneck thì thêm web server không giúp gì; phần có state thường là thủ phạm (https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/scale-out).",
        },
        {
          t: "**Gỡ lãng phí** — sửa query chậm, thêm index, cache trước khi mua máy.",
          why: "Suy luận: lãng phí theo cả lên máy to lẫn sang nhiều máy, nên gỡ trước rẻ hơn. Xem EXPLAIN & Query Tuning.",
        },
        {
          t: "**Nâng máy kèm headroom** — chọn cỡ còn dư so với đỉnh dự kiến, có standby.",
          why: "Azure khuyên giữ buffer cho đột biến ở cả vertical lẫn horizontal scaling (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Mức headroom: xem Queueing Theory: utilization & latency.",
        },
        {
          t: "**Chuyển sang scale out** — khi đỉnh dự kiến gần trần máy lớn nhất hoặc cần chịu lỗi cả AZ.",
          why: "Scale out qua nhiều AZ tăng cả throughput lẫn khả năng chịu lỗi zone (https://learn.microsoft.com/en-us/azure/architecture/guide/design-principles/scale-out). Tầng app stateless thì scale out ngay từ đầu vì rẻ. Xem Horizontal Scaling & Stateless Service.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Scale out kéo theo việc mới** — session ngoài máy, service discovery, lỗi mạng, autoscaling dao động.",
      why: "Azure liệt kê phần lớn các việc này khi thiết kế cho horizontal scaling: session ở store ngoài, bỏ session affinity, service discovery, tránh flapping (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Xem Fallacies of Distributed Computing.",
    },
  ],
  tips: [
    "Bị hỏi \"sao không shard ngay\" thì đưa số: đỉnh dự kiến so với trần một máy, và mốc sẽ chuyển sang shard.",
  ],
  cards: [
    ["Khi nào scale up database hợp lý hơn shard?", "Khi đỉnh dự kiến còn xa trần máy lớn nhất và dữ liệu cần transaction xuyên bảng."],
    ["Đổi instance type EC2 có cần downtime không?", "Có: phải stop instance trước; giảm bằng cách failover sang standby."],
    ["Bài COST đo điều gì?", "Cấu hình phần cứng một hệ phân tán cần để vượt một luồng viết tốt; nhiều hệ cần hàng trăm core."],
  ],
});
