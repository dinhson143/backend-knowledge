BK.topic({
  id: "availability-redundancy",
  track: "sd",
  section: "sd-core",
  title: "High Availability & Redundancy",
  goal: "Đổi số 9 ra downtime, tìm SPOF và chọn active-passive hay active-active cho từng tầng",
  needs: ["horizontal-scaling"],
  tldr: {
    t: "**Availability** là tỉ lệ thời gian hệ thống dùng được. Tăng bằng: hỏng ít đi, **phát hiện nhanh hơn**, sửa nhanh hơn. **Redundancy** song song chỉ giúp khi các bản hỏng độc lập.",
    why: "AWS định nghĩa A = MTBF / (MTBF + MTTR): MTBF là thời gian trung bình giữa hai lần hỏng, MTTR là thời gian sửa, trong đó có MTTD là thời gian phát hiện (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/understanding-availability.html). Luật 1 của tài liệu đó: hỏng ít hơn, phát hiện nhanh hơn, sửa nhanh hơn là ba yếu tố để tăng availability.",
  },
  story: {
    problem: "Đề ghi 99.99% mà sơ đồ chỉ có một database và một cache; một máy hỏng là cả hệ thống ngừng.",
    idea: "Đổi số 9 ra phút downtime, tìm từng SPOF, thêm bản dự phòng đặt ở failure domain khác nhau.",
    tradeoff: "Mỗi bản dự phòng tốn thêm máy, thêm đồng bộ dữ liệu, thêm logic failover có thể tự hỏng.",
  },
  diagrams: [
    {
      src: "content/svg/availability-redundancy-spof.svg",
      caption: "Trước và sau khi gỡ SPOF: mỗi tầng một bản so với app trải 3 AZ × 5 instance và Postgres có standby ở AZ khác; số trên hình theo năm bước gỡ SPOF.",
      source: "https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html",
    },
  ],
  table: {
    head: ["Availability", "Downtime mỗi năm", "Downtime mỗi 30 ngày"],
    rows: [
      ["99%", "Khoảng 3,65 ngày.", "Khoảng 7,2 giờ."],
      ["99.9%", "Khoảng 8,76 giờ.", "Khoảng 43,2 phút."],
      {
        cells: ["99.99%", "Khoảng 52,56 phút.", "Khoảng 4,3 phút."],
        why: "Google SRE book: mục tiêu 99.99% cho phép ngừng tối đa 52,56 phút một năm (https://sre.google/sre-book/embracing-risk/). Các dòng khác là phép tính (1 − A) × thời gian.",
      },
      {
        cells: ["99.999%", "Khoảng 5,26 phút.", "Khoảng 26 giây."],
        why: "Suy luận từ phép tính: ngân sách vài chục giây mỗi tháng nhỏ hơn thời gian một người kịp nhận cảnh báo, nên chỉ failover tự động mới giữ được mức này.",
      },
    ],
  },
  sections: [
    {
      title: "Ghép thành phần: nối tiếp và song song",
      table: {
        head: ["Cách ghép", "Availability tổng", "Hệ quả"],
        rows: [
          {
            cells: ["Nối tiếp (hard dependency)", "Nhân availability của từng thành phần.", "Mỗi dependency thêm vào làm tổng giảm."],
            why: "AWS gọi tích này là availability tối đa lý thuyết, và rút ra luật: giảm dependency giúp tăng availability (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-dependencies.html). Xem Sync vs Async Communication cho ví dụ 5 service sync nối tiếp.",
          },
          {
            cells: ["Song song (redundancy)", "1 trừ tích xác suất hỏng của từng bản.", "Hai bản 99% độc lập cho 99.99%."],
            why: "Hệ chỉ ngừng khi mọi bản cùng hỏng, nên xác suất ngừng là tích (1 − a) của từng bản: 1% × 1% = 0,01% (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html).",
          },
          {
            cells: ["Soft dependency", "Không nhân vào tổng.", "Hỏng thì hệ chạy kém đi, không ngừng."],
            why: "AWS tách hard dependency (thiếu thì không chạy) với soft dependency (thiếu một lúc vẫn chịu được) (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-dependencies.html). Suy luận: cache, giá trị mặc định hoặc xử lý async biến một hard dependency thành soft.",
          },
        ],
      },
    },
    {
      title: "Active-passive hay active-active",
      table: {
        head: ["Kiểu", "Cách chạy", "Mất gì khi failover", "Hợp với"],
        rows: [
          {
            cells: ["Active-passive", "Một bản phục vụ, bản standby chờ thay.", "Ngừng trong lúc promote standby, RDS Multi-AZ thường 1–2 phút.", "Database một leader, thành phần khó chia ghi."],
            why: "RDS Multi-AZ giữ standby đồng bộ ở AZ khác và standby không phục vụ đọc (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html). Failover thường mất 60–120 giây và đổi DNS sang standby; AWS khuyên JVM cache DNS không quá 60 giây (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html).",
          },
          {
            cells: ["Active-active", "Mọi bản cùng phục vụ, load balancer chia tải.", "Chỉ request đang chạy trên bản hỏng.", "Tầng app stateless, cache, CDN."],
            why: "Suy luận từ cách load balancer chạy: không có bước promote, chỉ bỏ bản không qua health check, nên các bản còn lại phải dư công suất. Xem Replication & Failover cho ghi active-active ở database, nơi phải giải xung đột.",
          },
        ],
      },
    },
    {
      title: "Tìm và gỡ SPOF trong HLD",
      intro: "Đi theo đường một request từ client tới dữ liệu; bước sau dựa trên danh sách bước trước tìm ra.",
      flow: true,
      points: [
        {
          t: "**Liệt kê mọi hộp** — đi từ DNS, load balancer, app, cache, queue tới database.",
          why: "SPOF (single point of failure) là thành phần mà hỏng một mình nó thì cả hệ ngừng. Hộp ẩn như DNS, secret store, service cấp config cũng là dependency.",
        },
        {
          t: "**Đánh dấu hard dependency** — hộp nào hỏng thì request thất bại.",
          why: "Chỉ hard dependency nhân vào availability tổng. Hộp có đường dự phòng như cache miss rơi xuống DB vẫn là soft.",
        },
        {
          t: "**Thêm bản dự phòng** — stateless thì thêm instance, có state thì thêm replica và failover.",
          why: "Tầng stateless thành active-active sau load balancer. Xem Horizontal Scaling & Stateless Service. Tầng có state cần replication và cơ chế chọn leader mới. Xem Replication & Failover.",
        },
        {
          t: "**Tách failure domain** — đặt bản dự phòng khác máy, khác AZ, khác region theo mục tiêu.",
          why: "AZ là ranh giới cô lập lỗi, nên cả AZ có thể hỏng cùng lúc; 10 instance trong một AZ không phải 10 bản dự phòng độc lập (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html). Xem Multi-region & DR khi mất cả region.",
        },
        {
          t: "**Dư công suất sẵn** — mất một failure domain thì phần còn lại phải gánh đủ tải đỉnh.",
          why: "Ví dụ của AWS: cần 10 instance lúc đỉnh thì 3 AZ × 5 instance chịu được mất một AZ, rẻ hơn 2 AZ × 10 instance (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html). Xem Cell-based & Static Stability.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Correlated failure phá phép nhân** — các bản chung code, config hoặc AZ thì hỏng cùng lúc (lỗi tương quan).",
      why: "Công thức song song giả định các bản hỏng độc lập (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html). Suy luận: một bản deploy lỗi hay một config sai chạm mọi bản cùng lúc, nên cần deploy theo đợt để lỗi không lan hết.",
    },
    {
      t: "**Dự phòng lãi giảm dần** — chi phí tăng tuyến tính, downtime giảm không đáng kể sau vài bản.",
      why: "AWS tính: thành phần 99.5% với hai bản dự phòng còn khoảng 3,94 giây downtime mỗi năm. Khi mỗi bản đạt ít nhất 99%, hơn ba bản dự phòng gần như không lợi thêm (https://docs.aws.amazon.com/whitepapers/latest/availability-and-beyond-improving-resilience/availability-with-redundancy.html).",
    },
    {
      t: "**Đo bằng request thành công** — với hệ phân tán, đếm phút uptime ít ý nghĩa.",
      why: "Google SRE book nói availability theo thời gian thường không có nghĩa với dịch vụ phân tán toàn cầu, nên đo theo tỉ lệ request thành công (https://sre.google/sre-book/embracing-risk/). Xem SLO & Alerting thực chiến.",
    },
  ],
  tips: [
    "Đề có \"99.99%\" thì đổi ngay ra khoảng 52 phút mỗi năm, rồi chỉ từng SPOF trên sơ đồ và cách gỡ.",
    "Nói rõ failover tự động hay bấm tay, mất bao lâu, mất bao nhiêu dữ liệu ghi cuối.",
  ],
  cards: [
    ["99.99% cho phép ngừng bao lâu mỗi năm?", "Khoảng 52,56 phút; mỗi 30 ngày khoảng 4,3 phút."],
    ["Hai bản 99% chạy song song cho availability bao nhiêu?", "99.99%, vì hệ chỉ ngừng khi cả hai cùng hỏng: 1% × 1%. Chỉ đúng khi hai bản hỏng độc lập."],
    ["Active-passive khác active-active ở đâu khi hỏng?", "Active-passive phải promote standby, ngừng một lúc (RDS Multi-AZ thường 60–120 giây); active-active chỉ bỏ bản hỏng khỏi load balancer."],
  ],
});
