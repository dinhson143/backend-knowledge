BK.topic({
  id: "aws-rds-aurora",
  track: "cloud",
  section: "cloud-aws",
  title: "RDS & Aurora: Multi-AZ và failover",
  goal: "So sánh RDS Multi-AZ, read replica và Aurora theo thời gian failover và độ trễ replica",
  needs: ["replication", "availability-redundancy", "managed-vs-self-hosted"],
  tldr: {
    t: "**Multi-AZ** là để chịu lỗi, **read replica** là để scale đọc. Aurora tách storage khỏi instance: dữ liệu luôn có 6 bản trên 3 AZ, nên failover chỉ là promote một replica.",
    why: "Mỗi lần ghi, Aurora sao chép đồng bộ tới sáu storage node của cluster volume (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html), và volume này nằm trên ba AZ (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.StorageReliability.html). Multi-AZ DB instance failover thường 60–120 giây (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html), Multi-AZ DB cluster thường dưới 35 giây (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/multi-az-db-clusters-concepts-failover.html). Aurora có replica thì thường dưới 60 giây, hay dưới 30 giây (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html).",
  },
  story: {
    problem: "Primary RDS chết lúc cao điểm; read replica bất đồng bộ có sẵn nhưng không tự lên thay, và có thể thiếu lệnh ghi cuối.",
    idea: "Chọn đúng mô hình: standby đồng bộ để chịu lỗi, replica để đọc, hoặc Aurora để có cả hai trên storage chung.",
    tradeoff: "Sao chép đồng bộ làm commit chậm hơn, thêm instance là thêm tiền, và client vẫn phải reconnect khi failover.",
  },
  diagrams: [
    {
      src: "content/svg/aws-rds-aurora-failover.svg",
      caption: "Năm bước của Aurora: ghi qua cluster endpoint, commit khi 4/6 bản storage ack, replica đọc chung volume, promote replica theo priority, endpoint trỏ sang writer mới.",
      source: "https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html",
    },
  ],
  sections: [
    {
      title: "Bốn cách dựng database quan hệ trên AWS",
      intro: "Cùng một câu hỏi \"primary chết thì sao\", bốn kiểu triển khai cho bốn câu trả lời khác nhau về thời gian và việc phải làm.",
      table: {
        head: ["Kiểu", "Sao chép", "Đọc từ bản phụ", "Khi primary chết"],
        rows: [
          {
            cells: ["RDS read replica", "Bất đồng bộ, dùng replication của engine.", "Có, kết nối chỉ đọc.", "Không tự failover; bạn promote tay, mất vài phút."],
            why: "RDS chụp snapshot của nguồn rồi áp thay đổi bất đồng bộ (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html). Promote làm RDS dừng replication và reboot replica thành instance độc lập, không quay lại làm replica được. AWS khuyên dừng ghi và chờ `ReplicaLag` về 0 trước khi promote, vì lệnh ghi chưa tới replica sẽ không có trên instance mới (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.Promote.html).",
          },
          {
            cells: ["Multi-AZ DB instance", "Đồng bộ tới một standby ở AZ khác.", "Không, standby chỉ chờ thay.", "Tự failover qua đổi DNS, thường 60–120 giây."],
            why: "Standby đồng bộ nên commit chậm hơn Single-AZ (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html). Transaction lớn hoặc recovery dài làm failover lâu hơn mức thường (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZ.Failover.html). Cơ chế đổi DNS và cache DNS phía client đã nói ở High Availability & Redundancy.",
          },
          {
            cells: ["Multi-AZ DB cluster", "Semi-sync: một writer, hai reader ở ba AZ.", "Có, hai reader phục vụ đọc.", "Tự failover sang reader mới nhất, thường dưới 35 giây."],
            why: "Semi-sync (bán đồng bộ) nghĩa là commit chỉ cần ít nhất một reader xác nhận đã nhận, không cần mọi reader áp xong (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/multi-az-db-clusters-concepts.html). Vì không chờ cả hai, độ trễ ghi thường thấp hơn Multi-AZ DB instance. Đây không phải Aurora cluster.",
          },
          {
            cells: ["Aurora", "Storage 6 bản trên 3 AZ; tối đa 15 replica.", "Có, qua reader endpoint.", "Promote replica, thường dưới 60 giây; không replica thì tới 10 phút."],
            why: "Không có replica, Aurora phải khôi phục host primary ngay trong AZ đó, thường dưới 10 phút; promote replica nhanh hơn nhiều (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html). Cluster chỉ có một instance mà AZ đó sập thì bạn phải tự tạo instance ở AZ khác.",
          },
        ],
      },
    },
    {
      title: "Aurora: một lần ghi và một lần failover",
      intro: "Năm bước khớp với hình. Ba bước đầu là đường ghi bình thường, hai bước sau là khi writer hỏng.",
      flow: true,
      points: [
        {
          t: "**Ghi qua cluster endpoint** — ứng dụng gửi lệnh ghi và DDL tới cluster endpoint, không tới tên instance.",
          why: "Cluster endpoint luôn đại diện cho primary hiện tại, còn instance endpoint thì không đổi khi failover (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.Endpoints.html). Hardcode instance endpoint thì sau failover ứng dụng vẫn gọi vào máy cũ.",
        },
        {
          t: "**Commit khi đủ 4/6 ack** — writer gửi redo log tới 6 storage node, hai node mỗi AZ.",
          why: "Redo log là bản ghi thay đổi dùng để dựng lại trang dữ liệu. Ghi cần 4/6, đọc cần 3/6, nên mất cả một AZ vẫn ghi được, và mất một AZ cộng thêm một node vẫn không mất dữ liệu. Volume chia thành đoạn 10 GB, mỗi đoạn sao chép độc lập nên sửa nhanh (https://aws.amazon.com/blogs/database/amazon-aurora-under-the-hood-quorum-and-correlated-failure/).",
        },
        {
          t: "**Replica đọc chung volume** — replica không giữ bản dữ liệu riêng, nên lag thường dưới 100 ms.",
          why: "Writer và mọi replica cùng thấy một volume logic, nên thêm replica không phải chép lại dữ liệu (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Replication.html). Replica vẫn bất đồng bộ: lúc ghi dồn dập thì lag tăng, nên đọc ngay sau ghi phải đi writer.",
        },
        {
          t: "**Promote theo priority** — writer hỏng thì Aurora chọn replica có priority cao nhất làm writer mới.",
          why: "Priority từ 0 (cao nhất) tới 15; cùng priority thì chọn instance lớn nhất, cùng cỡ thì chọn bất kỳ (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html). Vì vậy replica priority 0 nên cùng cỡ với writer và nằm ở AZ khác.",
        },
        {
          t: "**Endpoint đổi, client reconnect** — cluster endpoint trỏ sang writer mới; kết nối đang mở bị lỗi và phải mở lại.",
          why: "Trong lúc chuyển, lệnh đọc và ghi trả exception; dịch vụ thường hồi lại dưới 60 giây, hay dưới 30 giây. Với Aurora MySQL, chỉ writer và replica được promote restart, các replica khác vẫn phục vụ đọc qua reader endpoint (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html).",
        },
      ],
    },
    {
      title: "Aurora Serverless v2 hay provisioned",
      intro: "Storage giữ nguyên; hai lựa chọn chỉ khác ở compute. Provisioned dùng instance class cố định, còn Serverless v2 (`db.serverless`) tự co giãn trong khoảng bạn đặt.",
      points: [
        {
          t: "**Capacity đo bằng ACU**: mỗi writer và reader tự scale trong khoảng min–max của cluster, mỗi bước nhỏ nhất 0,5 ACU và không cắt kết nối.",
          why: "Tài liệu AWS nay gọi Serverless v2 là Aurora serverless, bỏ chữ v2. ACU (Aurora capacity unit) là khoảng 2 GiB bộ nhớ kèm CPU và mạng tương ứng; khoảng cho phép từ 0 tới 384 ACU tuỳ phiên bản engine. Việc scale diễn ra ngay cả khi transaction đang mở hay bảng đang bị khoá; capacity hiện tại càng lớn thì mỗi bước tăng càng lớn (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.how-it-works.html). AWS khuyên đặt min đủ để buffer pool giữ được working set, vì khi scale xuống, bộ nhớ dành cho buffer cache cũng bị thu nhỏ theo.",
        },
        {
          t: "**Min 0 ACU bật auto-pause**: hết kết nối đủ lâu thì instance tự dừng; có kết nối mới thì nó chạy lại sau khoảng 15 giây.",
          why: "Khoảng chờ trước khi pause đặt được từ 300 giây (cũng là mặc định) tới 86.400 giây (một ngày); nếu instance đã pause quá 24 giờ, lần resume có thể mất 30 giây trở lên. AWS khuyên đặt connect timeout của client trên 15 giây và retry kết nối. Instance không pause nếu còn kết nối mở, nếu cluster gắn RDS Proxy (proxy luôn giữ kết nối), hay nếu là primary của global database. Job của `pg_cron` hoặc MySQL event scheduler có giờ chạy rơi vào lúc pause sẽ bị bỏ qua, Aurora không tự đánh thức instance để chạy chúng (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2-auto-pause.html). Vì vậy auto-pause hợp với dev/test và app nội bộ, không hợp với workload cần latency ổn định.",
        },
        {
          t: "**Reader tier 0–1 bám theo writer**: min capacity của các reader này bằng capacity hiện tại của writer, nên chúng luôn đủ lớn để thay writer khi failover.",
          why: "Reader tier 2–15 scale độc lập: có thể co nhỏ hoặc tự pause trong lúc writer bận, nhưng nếu được promote thì phải scale lên mới đủ sức nhận toàn bộ tải ghi (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.how-it-works.html). Promotion tier chính là priority đã nói ở bước \"Promote theo priority\" phía trên. Một cluster cũng có thể trộn hai loại: writer provisioned rất lớn với reader serverless, hoặc writer serverless với reader provisioned khi tải đọc đều.",
        },
        {
          t: "**Khi nào chọn**: serverless hợp tải thất thường, dev/test, hệ nhiều tenant hay app mới chưa rõ tải; tải đều thì chọn provisioned.",
          why: "AWS mô tả serverless dành cho workload biến động mạnh, còn provisioned hợp workload ổn định, nơi bạn đổi instance class trước khi tải đổi và chấp nhận gián đoạn ngắn lúc đổi (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.html). Một instance có sẵn có thể chuyển qua lại giữa provisioned và serverless mà không cần tạo cluster mới, nên bạn có thể thêm một reader serverless vào cluster đang chạy để thử trước.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Read replica không phải HA**: nó không tự lên thay primary, và có thể thiếu các lệnh ghi cuối.",
          why: "Replica nhận thay đổi bất đồng bộ, nên lúc primary chết có thể còn thay đổi chưa tới. Promote là thao tác tay, RDS reboot replica và mất vài phút (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.Promote.html). Cần tự failover thì bật Multi-AZ.",
        },
        {
          t: "**Standby của Multi-AZ DB instance** không đọc được; muốn vừa HA vừa đọc thì dùng Multi-AZ DB cluster hoặc Aurora.",
          why: "Tài liệu RDS nói rõ standby không phục vụ đọc và Multi-AZ instance không phải giải pháp scale đọc (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/Concepts.MultiAZSingleStandby.html).",
        },
        {
          t: "**Replica lag kéo dài failover** của Multi-AZ DB cluster, vì reader phải áp hết transaction còn tồn trước khi lên writer.",
          why: "Với MySQL, cả hai reader phải áp xong; với PostgreSQL, reader lag thấp nhất phải áp xong. RDS có flow control chèn độ trễ vào cuối transaction để giữ lag dưới ngưỡng, mặc định 120 giây với MySQL và hai phút với PostgreSQL (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/multi-az-db-clusters-concepts.html).",
        },
        {
          t: "**Reader endpoint cân bằng theo kết nối**, không theo query; ngay sau failover nó có thể trỏ tạm vào writer mới.",
          why: "Reader endpoint chia từng kết nối cho các replica chứ không chia từng query; muốn trải đều từng query thì phải mở kết nối mới (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Endpoints.Reader.html). Trong lúc failover, reader endpoint có thể đưa kết nối tới writer vừa được promote trong một thời gian ngắn (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Aurora.Overview.Endpoints.html). Suy ra từ hai điều trên: pool giữ kết nối rất lâu sẽ không tự chia sang replica mới thêm vào, và kết nối mở trúng writer lúc failover sẽ ở lại đó. Vì vậy nên đặt thời gian sống tối đa cho kết nối trong pool, để chúng được mở lại và chia đều.",
        },
        {
          t: "**RDS Proxy rút ngắn failover** vì giữ kết nối của ứng dụng và tự chuyển sang instance mới, không chờ DNS.",
          why: "AWS nêu RDS Proxy bỏ qua cache DNS và giảm thời gian failover tới 66% cho Aurora Multi-AZ (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/Concepts.AuroraHighAvailability.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"RDS chịu lỗi AZ thế nào\" thì tách hai câu: Multi-AZ để tự failover, read replica để scale đọc.",
      why: "Nhầm hai thứ này là lỗi hay gặp: read replica bất đồng bộ và phải promote tay, còn standby Multi-AZ đồng bộ nhưng không đọc được (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_ReadRepl.html).",
    },
    "Chọn Aurora khi cần failover nhanh và nhiều replica đọc; workload nhỏ, ổn định thì RDS Multi-AZ thường đủ.",
  ],
  cards: [
    [
      "Vì sao thêm một replica Aurora nhanh hơn thêm read replica RDS?",
      "Replica Aurora gắn vào cluster volume dùng chung, không chép dữ liệu. Read replica RDS phải dựng từ snapshot rồi bắt kịp bằng replication.",
    ],
    [
      "Aurora mất cả một AZ thì còn ghi được không?",
      "Còn. Mất một AZ chỉ mất 2 trong 6 bản storage, vẫn đủ 4 bản cần cho mỗi lần ghi.",
    ],
    [
      "Aurora cluster chỉ có một writer, không replica, thì writer hỏng mất bao lâu?",
      "Không có replica để promote, Aurora khôi phục host trong cùng AZ, thường dưới 10 phút thay vì dưới 60 giây.",
    ],
  ],
});
