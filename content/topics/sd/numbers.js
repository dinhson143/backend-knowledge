BK.topic({
  id: "numbers",
  track: "sd",
  section: "sd-core",
  title: "Numbers to Know",
  goal: "Ước lượng tải để biết khi nào cần cache, shard hay thêm máy",
  needs: ["delivery"],
  tldr: {
    t: "Thuộc con số **bậc độ lớn**: RAM ~100 ns, round trip trong datacenter ~0,5 ms, khác region 50–150 ms, cùng **giới hạn** của một máy và từng dịch vụ.",
    why: "Con số dùng để so phương án và tìm giới hạn nào đến trước, không để tính chính xác. Hello Interview nhắc dùng số phần cứng hiện đại, vì số trong sách cũ có thể lệch cả bậc (https://www.hellointerview.com/learn/system-design/core-concepts/numbers-to-know).",
  },
  story: {
    problem: "Không có con số trong đầu thì thấy \"1 triệu user\" là vội shard, thêm Kafka, thêm cache.",
    idea: "Thuộc vài con số bậc độ lớn rồi so tải với giới hạn của từng tầng là biết cần gì.",
    tradeoff: "Con số chỉ đúng bậc độ lớn, dùng để quyết định thô, không thay benchmark thật.",
  },
  diagrams: [
    {
      src: "content/svg/numbers-latency-ladder.svg",
      caption: "Thang latency theo log: từ đọc RAM ~100 ns tới round trip khác region 50–150 ms, mỗi vạch gấp 10 lần.",
      source: "https://www.hellointerview.com/learn/system-design/core-concepts/numbers-to-know",
    },
  ],
  sections: [
    {
      title: "Latency nền",
      intro: "Nhớ khoảng cách giữa các tầng: mỗi tầng xa hơn thường chậm hơn vài bậc.",
      table: {
        head: ["Thao tác", "Thời gian"],
        rows: [
          {
            cells: ["Đọc một ô nhớ RAM", "~100 ns"],
            why: "Bảng \"Numbers Everyone Should Know\" của Jeff Dean, 2009 (https://www.cs.cornell.edu/projects/ladis2009/talks/dean-keynote-ladis2009.pdf). Phần cứng đã nhanh hơn, nên nhớ tỉ lệ giữa các dòng hơn là giá trị tuyệt đối.",
          },
          {
            cells: ["Đọc tuần tự 1 MB từ RAM", "~250 µs"],
            why: "Cùng bảng của Jeff Dean. Đọc 1 MB tuần tự từ đĩa quay mất ~20 ms, chậm hơn khoảng 80 lần.",
          },
          {
            cells: ["Round trip trong một datacenter", "~0,5 ms"],
            why: "Jeff Dean ghi 500.000 ns. Hello Interview ghi dưới 1 ms trong một AZ (https://www.hellointerview.com/learn/system-design/core-concepts/numbers-to-know).",
          },
          {
            cells: ["Round trip khác AZ, cùng region", "1–2 ms"],
            why: "Theo Hello Interview. Chỉ vài ms, nên thiết kế trải trên nhiều AZ vẫn thực tế.",
          },
          {
            cells: ["Một I/O trên ổ SSD qua mạng (EBS gp3)", "Vài ms"],
            why: "AWS ghi gp3 có latency một chữ số ms; `io2a` trung bình dưới 500 µs cho I/O 16 KiB (https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html).",
          },
          {
            cells: ["Seek đĩa quay (HDD)", "~10 ms"],
            why: "Jeff Dean ghi 10.000.000 ns. Vì vậy hệ thống chạy trên HDD ưu tiên đọc ghi tuần tự.",
          },
          {
            cells: ["Round trip khác region", "50–150 ms"],
            why: "Theo Hello Interview; Jeff Dean ghi gói tin California → Hà Lan → California mất ~150 ms. Một request không nên đi qua region khác nhiều lần.",
          },
        ],
      },
    },
    {
      title: "Giới hạn của một máy và từng dịch vụ",
      table: {
        head: ["Thành phần", "Con số tham khảo"],
        rows: [
          {
            cells: ["Một máy lớn trên cloud", "512 GiB RAM, 128 vCPU; dòng lớn nhất tới 24 TB RAM."],
            why: "Ví dụ M6i.32xlarge và U-24tb1.metal của AWS. Ổ SSD local tới 60 TB trên i3en.24xlarge (https://www.hellointerview.com/learn/system-design/core-concepts/numbers-to-know).",
          },
          {
            cells: ["Mạng của một máy", "25 Gbps phổ biến; 50–100 Gbps với máy hiệu năng cao."],
            why: "Theo Hello Interview. Payload lớn nhân với số request mỗi giây có thể chạm trần này trước CPU.",
          },
          {
            cells: ["Redis một instance", "Khoảng 180.000 lệnh/s không pipeline; hơn 1,5 triệu khi pipeline 16 lệnh."],
            why: "Hai số lấy từ hai output mẫu trong docs, chạy trên hai máy khác nhau, không phải cam kết (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/benchmarks/). Docs nói throughput thường bị mạng chặn trước CPU.",
          },
          {
            cells: ["Ổ EBS gp3", "Nền 3.000 IOPS và 125 MiB/s; tối đa 80.000 IOPS, 2.000 MiB/s."],
            why: "Mức nền có sẵn theo ổ; phần trên mức nền phải cấp thêm, và ổ không dùng burst nên giữ được mức đã cấp lâu dài (https://docs.aws.amazon.com/ebs/latest/userguide/general-purpose.html).",
          },
          {
            cells: ["S3 mỗi prefix", "Ít nhất 3.500 ghi/s và 11.000 đọc/s."],
            why: "S3 tự tách prefix khi tải tăng nhưng tăng dần, trong lúc đó trả 503 Slow Down. Rải key qua nhiều prefix để tăng tổng (https://docs.aws.amazon.com/AmazonS3/latest/userguide/optimizing-performance.html).",
          },
          {
            cells: ["DynamoDB mỗi partition", "3.000 read unit/s và 1.000 write unit/s."],
            why: "Một read unit là một lần đọc strongly consistent item tới 4 KB; một write unit là một lần ghi item tới 1 KB. Item 20 KB thì một key chỉ chịu 600 lần đọc consistent mỗi giây (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
          },
          {
            cells: ["Đĩa: ghi tuần tự so với ngẫu nhiên", "Ghi tuần tự nhanh hơn ghi ngẫu nhiên hàng nghìn lần."],
            why: "Kafka docs đo mảng sáu đĩa SATA 7200 rpm: ghi tuần tự ~600 MB/s, ghi ngẫu nhiên chậm hơn trên 6.000 lần (https://kafka.apache.org/41/design/design/). Đó là lý do Kafka chỉ append vào log.",
          },
          {
            cells: ["PostgreSQL một node", "Không có con số chung; benchmark với tải giống thật."],
            why: "Throughput phụ thuộc truy vấn, index, phần cứng, và mỗi commit phải fsync WAL (https://www.postgresql.org/docs/current/wal-intro.html).",
          },
          {
            cells: ["Một ngày", "86.400 giây, làm tròn 10⁵; 1 triệu request/ngày ≈ 12 request/s."],
            why: "10⁶ / 86.400 ≈ 11,6. Tải đỉnh cao hơn trung bình, nên nhân thêm hệ số đỉnh.",
          },
        ],
      },
    },
    {
      title: "Dùng con số khi ước lượng",
      intro: "Phép tính QPS, dung lượng và số máy theo từng bước nằm ở topic Back-of-the-envelope Estimation.",
      points: [
        {
          t: "**So phương án theo bậc** — tính nhanh hai thiết kế rồi chọn, không cần đúng tới chữ số.",
          why: "Ví dụ của Jeff Dean: đọc 30 ảnh tuần tự mất ~560 ms, đọc song song ~18 ms, thực tế 30–60 ms vì dao động. Chênh một bậc là đủ để chọn.",
        },
        {
          t: "**Latency gọi tuần tự cộng dồn** — 100 lần gọi trong datacenter ≈ 50 ms.",
          why: "100 × 0,5 ms. Gộp lệnh (Redis pipeline), gọi song song hoặc cache L1 giảm số round trip.",
        },
        {
          t: "**Tìm giới hạn đến trước** — so tải với mạng, đĩa, partition, không chỉ CPU.",
          why: "Redis docs: ghi chuỗi 4 KB với 100.000 lệnh/s tốn 3,2 Gbit/s, vượt link 1 Gbit/s. Một partition DynamoDB hay một prefix S3 có trần riêng dù cả bảng còn dư.",
        },
        {
          t: "**Đừng shard sớm** — một máy hiện đại chứa được nhiều workload hơn trực giác.",
          why: "Hello Interview lấy ví dụ lời khuyên cũ tách DB ở 100 GB, nay đã lỗi thời. Shard là trả ngay chi phí truy vấn chéo shard và vận hành; read replica và cache thường đến trước.",
        },
      ],
    },
  ],
  cards: [
    [
      "100 triệu request/ngày đã cần shard Postgres chưa?",
      "Chưa chắc: trung bình ≈ 1.200 request/s, đỉnh cao hơn trung bình. Benchmark với tải thật; thường read replica và cache đủ trước khi shard.",
    ],
    [
      "Gọi Redis 100 lần tuần tự trong một request tốn bao lâu?",
      "Khoảng 50 ms chỉ cho round trip (100 × 0,5 ms). Dùng pipeline hoặc gom lệnh để còn một round trip.",
    ],
    [
      "S3 trả 503 Slow Down khi tải tăng đột ngột nghĩa là gì?",
      "Tải của prefix vượt mức S3 đang phục vụ (ít nhất 3.500 ghi/s, 11.000 đọc/s) và S3 đang tách partition. Rải key qua nhiều prefix.",
    ],
  ],
});
