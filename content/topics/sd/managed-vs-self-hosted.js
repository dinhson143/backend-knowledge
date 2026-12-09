BK.topic({
  id: "managed-vs-self-hosted",
  track: "sd",
  section: "sd-tech",
  title: "Managed Service hay tự vận hành",
  goal: "Chọn managed service hay tự chạy trên VM theo TCO, quyền kiểm soát và compliance",
  needs: ["tech-cheatsheet"],
  tldr: {
    t: "**Managed service** là dịch vụ nhà cloud vận hành giúp OS, patch, backup, failover; **self-managed** là tự cài trên VM và gánh hết phần đó. Mặc định managed, chỉ tự vận hành khi requirement buộc.",
    why: "Well-Architected có nguyên tắc dùng managed service để giảm gánh vận hành (https://docs.aws.amazon.com/wellarchitected/latest/framework/ops-design-principles.html). Tài liệu RDS khuyên chọn RDS làm mặc định cho đa số database quan hệ (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html).",
  },
  story: {
    problem: "Tự chạy database trên VM thì team tự patch, backup, failover, và cập nhật tay dễ gây downtime.",
    idea: "Giao phần vận hành không tạo khác biệt cho nhà cloud, team giữ phần gắn với sản phẩm.",
    tradeoff: "Mất quyền vào host và một số tính năng, phải theo lịch bảo trì và giới hạn của dịch vụ.",
  },
  diagrams: [
    {
      src: "content/svg/managed-vs-self-hosted-responsibility.svg",
      caption: "Chia việc vận hành database giữa bạn và AWS khi chạy on-premises, tự chạy trên EC2 và dùng Amazon RDS.",
      source: "https://aws.amazon.com/compliance/shared-responsibility-model/",
    },
  ],
  table: {
    head: ["Việc", "On-premises", "Tự chạy trên EC2", "Amazon RDS"],
    rows: [
      {
        cells: ["Tối ưu ứng dụng và query", "Khách hàng", "Khách hàng", "Khách hàng"],
        why: "RDS lo phần mềm và hạ tầng của DB instance; query tuning và monitoring vẫn là việc của bạn (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Welcome.html).",
      },
      ["Scaling, high availability, backup", "Khách hàng", "Khách hàng", "AWS"],
      ["Cài và patch database software", "Khách hàng", "Khách hàng", "AWS"],
      {
        cells: ["Cài và patch OS", "Khách hàng", "Khách hàng", "AWS"],
        why: "Tài liệu RDS nêu nhược điểm của EC2: cập nhật OS hay database bằng tay dễ vô tình gây downtime cho ứng dụng.",
      },
      ["Bảo trì server, vòng đời phần cứng", "Khách hàng", "AWS", "AWS"],
      ["Điện, mạng, làm mát", "Khách hàng", "AWS", "AWS"],
    ],
  },
  sections: [
    {
      title: "Chọn bên nào",
      intro: "Mỗi dòng là một tiêu chí; trả lời bằng điều kiện của bài, không bằng sở thích công nghệ.",
      table: {
        head: ["Tiêu chí", "Nghiêng về managed khi", "Nghiêng về tự vận hành khi"],
        rows: [
          {
            cells: ["TCO", "Công patch, backup, trực vượt phần phí trả thêm cho dịch vụ.", "Team đã có người vận hành và quy mô đủ chia công."],
            why: "TCO là phí dịch vụ cộng công vận hành và bảo trì. Well-Architected coi việc bỏ công bảo mật khỏi TCO khi so với managed là anti-pattern (https://docs.aws.amazon.com/wellarchitected/latest/framework/sec01-bp04.html). Vế tự vận hành là suy luận của site.",
          },
          {
            cells: ["Quyền và tuỳ biến", "Cấu hình qua API và parameter group là đủ.", "Cần vào host, quyền cao hoặc tính năng dịch vụ không hỗ trợ."],
            why: "RDS for PostgreSQL không cho SSH vào host và hạn chế các system procedure cần quyền cao (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_PostgreSQL.html).",
          },
          {
            cells: ["Compliance", "Muốn chuyển bớt control sang nhà cloud.", "Cần control mà dịch vụ không cho cấu hình hoặc kiểm tra."],
            why: "Managed service chuyển một phần yêu cầu compliance sang AWS; audit report trong AWS Artifact dùng làm bằng chứng cho kiểm toán viên (https://docs.aws.amazon.com/wellarchitected/latest/framework/sec01-bp04.html).",
          },
          {
            cells: ["Phụ thuộc nhà cung cấp", "Chấp nhận gắn với API của một cloud.", "Phải chạy giống nhau trên nhiều cloud hoặc on-premises."],
            why: "Suy luận của site: managed chạy engine mở như PostgreSQL vẫn dùng client chuẩn nên dễ chuyển; dịch vụ có API riêng như DynamoDB gắn chặt hơn.",
          },
        ],
      },
    },
    {
      title: "Managed vẫn để lại việc cho bạn",
      points: [
        {
          t: "**Chọn lúc cập nhật** — dịch vụ có thể tự nâng version, nhưng chọn thời điểm và hiểu ảnh hưởng là việc của bạn.",
          why: "Well-Architected nêu ví dụ nâng engine version trên RDS hay runtime ngôn ngữ của function (https://docs.aws.amazon.com/wellarchitected/latest/framework/sec01-bp04.html). Major version cũ không được giữ mãi: qua ngày hết standard support, RDS tự chuyển instance sang **Extended Support** có tính phí. Gia hạn này kéo dài tối đa 3 năm, sau đó RDS tự nâng major version; tắt Extended Support khi đã quá hạn cũng làm instance được nâng ngay (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/extended-support.html).",
        },
        {
          t: "**Bảo trì vẫn gây gián đoạn** — RDS có **cửa sổ bảo trì** hằng tuần; patch bắt buộc có thể làm instance offline ngắn.",
          why: "Cửa sổ dài 30 phút, RDS tự gán nếu bạn không chọn; việc bảo trì có thể chạy quá giờ kết thúc. Với Multi-AZ, RDS vá OS ở standby trước rồi failover, thường dưới một phút. Nâng engine version thì primary và standby cùng ngừng tới khi xong. Update bắt buộc tự áp sau apply date (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_UpgradeDBInstance.Maintenance.html).",
        },
        {
          t: "**Không có superuser thật** — user quản trị của RDS for PostgreSQL chỉ mang role `rds_superuser`, không có quyền `SUPERUSER` của PostgreSQL.",
          why: "User này được tạo với thuộc tính `NOSUPERUSER` và không vào được host OS. `rds_superuser` vẫn cài extension RDS hỗ trợ, tạo role, xem `pg_stat_activity` và ngắt connection. Việc cần superuser thật do RDS tự làm qua role nội bộ `rdsadmin`, nên thao tác hay extension ngoài danh sách thì bạn không tự làm được (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Appendix.PostgreSQL.CommonDBATasks.Roles.rds_superuser.html).",
        },
        {
          t: "**Khó nhìn vào bên trong** — không vào OS nên không chạy được `top` hay `vmstat`; bạn chỉ thấy metric và log dịch vụ cung cấp.",
          why: "CloudWatch lấy CPU của DB instance từ hypervisor, tức lớp phần mềm chạy các máy ảo. Muốn thấy CPU theo từng process thì bật **Enhanced Monitoring**, metric do agent trên instance thu (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_Monitoring.OS.html). Suy luận của site: lỗi nằm ở host, mạng hay cơ chế replication nội bộ thì thường chỉ support của nhà cloud chẩn đoán được.",
        },
        {
          t: "**Phần của bạn tuỳ dịch vụ** — đọc shared responsibility model của từng dịch vụ trước khi dùng.",
          why: "Với EC2 bạn patch guest OS; với S3 và DynamoDB, AWS lo cả OS lẫn platform, bạn lo dữ liệu, mã hoá và IAM (https://aws.amazon.com/compliance/shared-responsibility-model/).",
        },
      ],
    },
  ],
  tips: [
    "Trong phỏng vấn, mặc định dùng managed (RDS, S3, SQS) kèm một câu vì sao; chỉ đổi khi requirement buộc.",
    "So chi phí thì cộng cả công patch, backup, trực vào phía tự vận hành, không chỉ so tiền máy.",
  ],
  cards: [
    ["Chạy PostgreSQL trên EC2 thay vì RDS thì bạn gánh thêm gì?", "Cài và patch OS, database software, backup, high availability và scaling; AWS chỉ lo phần cứng."],
    ["Dùng RDS rồi thì còn việc gì của bạn?", "Query tuning, schema, quyền truy cập, chọn lúc nâng version và chịu gián đoạn khi bảo trì."],
    ["Khi nào tự vận hành hợp lý hơn managed?", "Khi cần quyền vào host hay tính năng dịch vụ không hỗ trợ, hoặc phải chạy giống nhau ngoài một cloud."],
  ],
});
