BK.topic({
  id: "scaling-evolution",
  track: "sd",
  section: "sd-framework",
  title: "Scale từ một server tới nhiều region",
  goal: "Kể thiết kế lớn dần theo tải, mỗi bước nêu được dấu hiệu, thứ thêm vào và cái giá mới",
  needs: ["horizontal-scaling", "pattern-scaling-reads", "multi-region"],
  tldr: {
    t: "Thiết kế lớn dần theo **dấu hiệu đo được**: tách database, load balancer với app stateless, cache và CDN, read replica, sharding, nhiều region. Mỗi bước gỡ một bottleneck và sinh **vấn đề mới**.",
    why: "Thứ tự này là cách site gom các pattern đã học, không phải quy trình chính thức của tài liệu nào. Mỗi bước có cơ chế riêng ghi nguồn ở node tương ứng. Bước sau thường đắt và khó lùi hơn bước trước, nên chỉ làm khi số đo cho thấy bước trước đã hết sức.",
  },
  story: {
    problem: "Vẽ ngay sharding và multi-region cho hệ vài nghìn user thì tốn công vận hành mà không gỡ bottleneck nào.",
    idea: "Bắt đầu đơn giản, mỗi lần chỉ thêm đúng thứ gỡ bottleneck hiện tại.",
    tradeoff: "Mỗi bước thêm một loại lỗi mới: dữ liệu cũ, lag replica, query xuyên shard, xung đột giữa region.",
  },
  diagrams: [
    {
      src: "content/svg/scaling-evolution-stages.svg",
      caption: "Kiến trúc sau bảy bước scale, mỗi hộp đánh số theo bước nó được thêm vào: tách DB, LB và app stateless, cache và CDN, read replica, shard, region thứ hai.",
      source: "https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html",
    },
  ],
  sections: [
    {
      title: "Bảy bước theo tải",
      intro: "Mỗi node ghi thứ thêm vào và dấu hiệu nên thêm; bước sau giả định bước trước đã có.",
      flow: true,
      points: [
        {
          t: "**Một server** — app và database chung máy, đủ cho bản đầu và tải nhỏ.",
          why: "Theo cách nhìn của site, ước lượng tải trước khi tách vì một máy thường gánh được nhiều hơn dự đoán. Xem Numbers to Know. Đây cũng là SPOF: máy chết là cả hệ ngừng.",
        },
        {
          t: "**Tách database** — khi app và database tranh CPU, RAM trên cùng máy.",
          why: "Tách ra thì scale và nâng cấp từng tầng riêng. Dùng database managed để giao backup, patch, failover cho nhà cloud. Xem Managed Service hay tự vận hành.",
        },
        {
          t: "**Load balancer và nhiều app server** — khi một app server quá tải hoặc cần deploy không downtime.",
          why: "Load balancer chỉ gửi request tới target khỏe; ALB bắt buộc bật ít nhất hai AZ (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html). App phải stateless, session ra Redis hoặc database. Xem Horizontal Scaling & Stateless Service.",
        },
        {
          t: "**Cache và CDN** — khi phần lớn tải là đọc lặp lại cùng dữ liệu.",
          why: "CloudFront trả ngay nếu edge đã có bản sao, chưa có thì lấy từ origin; mặc định giữ 24 giờ (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Introduction.html). Cache trước database đỡ đọc nóng. Xem Caching.",
        },
        {
          t: "**Read replica** — khi đọc trúng database vẫn vượt sức một instance.",
          why: "RDS copy thay đổi sang replica bất đồng bộ, replica chỉ nhận kết nối đọc và có thể trả dữ liệu cũ. RDS không tự thêm bớt replica theo tải (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html). Xem Scaling Reads.",
        },
        {
          t: "**Sharding** — khi ghi vượt sức một primary.",
          why: "Database quan hệ như RDS chỉ có một primary ghi, nên đó là SPOF của đường ghi và khó scale (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Chia dữ liệu theo key ra nhiều primary. Xem Sharding & Partitioning.",
        },
        {
          t: "**Nhiều region** — khi cần sống sót mất cả region hoặc user ở xa cần latency thấp.",
          why: "AWS xếp bốn chiến lược DR từ backup and restore tới multi-site active/active; active/active phức tạp và đắt nhất. Ghi có ba kiểu: write global, write local, write partitioned (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html). Xem Multi-region & DR.",
        },
      ],
    },
    {
      title: "Mỗi bước sinh vấn đề mới",
      intro: "Interviewer hay hỏi tiếp đúng vấn đề này sau khi bạn thêm một bước.",
      table: {
        head: ["Thành phần vừa thêm", "Vấn đề mới", "Cách xử lý thường gặp"],
        rows: [
          {
            cells: ["Nhiều app server", "State trong RAM một máy mất khi máy chết hoặc user sang máy khác.", "Đưa session ra store chung; tránh sticky session."],
            why: "Twelve-Factor yêu cầu process stateless, dữ liệu cần giữ nằm ở backing service (https://12factor.net/processes). Xem Horizontal Scaling & Stateless Service.",
          },
          {
            cells: ["Cache", "Dữ liệu cũ sau khi ghi; cache miss dồn về database.", "TTL hợp lý, xoá key khi ghi, chống stampede."],
            why: "Cache đổi độ tươi lấy tốc độ đọc. Xem Caching.",
          },
          {
            cells: ["Read replica", "Replication lag: vừa ghi xong đọc replica chưa thấy.", "Đọc primary ngay sau ghi cho chính user đó."],
            why: "RDS replicate bất đồng bộ nên replica luôn có thể chậm hơn primary (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html). Xem Scaling Reads.",
          },
          {
            cells: ["Sharding", "Query xuyên shard, hot key, chia lại khi thêm shard.", "Chọn shard key theo query chính, consistent hashing."],
            why: "Shard key quyết định query nào chạy trên một shard, query nào phải hỏi tất cả. Xem Sharding & Partitioning.",
          },
          {
            cells: ["Nhiều region", "Ghi đồng thời ở hai region xung đột; failover mất dữ liệu ghi cuối.", "Write global hoặc write partitioned; chấp nhận RPO lớn hơn 0."],
            why: "DynamoDB global tables cho ghi ở mọi region và giải xung đột bằng last writer wins (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html). Xem Multi-region & DR.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Theo số đo, không số user** — hệ đọc nhiều và hệ ghi nhiều cùng số user cần bước khác nhau.",
      why: "Suy luận của site: dấu hiệu là CPU, kết nối, QPS đọc và ghi của từng tầng. Hệ ghi nhiều có thể cần sharding trước cả CDN. Xem Back-of-the-envelope Estimation.",
    },
    {
      t: "**Queue thêm lúc nào cũng được** — khi có việc chậm hoặc cần nhận ghi lúc database hỏng.",
      why: "Well-Architected gợi ý đệm ghi vào SQS để vẫn nhận request khi primary tạm thời không dùng được (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Xem Message Queue.",
    },
  ],
  tips: [
    "Kể mỗi bước bằng ba vế: dấu hiệu đo được, thứ thêm vào, vấn đề mới nó sinh ra.",
    "Đừng mở đầu HLD bằng multi-region; nêu nó như bước tương lai khi NFR yêu cầu sống sót mất region.",
  ],
  cards: [
    ["Dấu hiệu nào cho thấy cần read replica thay vì sharding?", "Đọc vượt sức một instance còn ghi vẫn đủ; ghi vượt một primary mới cần sharding."],
    ["Thêm read replica sinh vấn đề gì?", "Replication lag: replica bất đồng bộ nên user vừa ghi có thể đọc ra dữ liệu cũ."],
    ["Vì sao phải đưa app server về stateless trước khi thêm máy?", "State trong RAM một máy mất khi máy chết hoặc khi load balancer gửi user sang máy khác."],
  ],
});
