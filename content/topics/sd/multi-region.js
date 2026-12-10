BK.topic({
  id: "multi-region",
  track: "sd",
  section: "sd-core",
  title: "Multi-region & DR",
  goal: "Chọn chiến lược DR theo RPO/RTO và chạy hệ thống trên nhiều region",
  needs: ["replication", "lb-gateway-cdn"],
  tldr: {
    t: "Multi-region để sống sót khi mất region hoặc giảm latency toàn cầu. **RPO**: mất bao nhiêu dữ liệu; **RTO**: ngừng bao lâu. Bốn mức: backup, pilot light, warm standby, active/active.",
    why: "Gọi chéo region chậm theo khoảng cách, nên không thể đồng bộ mọi lần ghi mà vẫn nhanh. Phải chọn: ghi chờ region khác (RPO gần 0, chậm) hay bất đồng bộ (nhanh, mất vài giây dữ liệu). Dự phòng trong một region theo AZ: xem High Availability & Redundancy.",
  },
  story: {
    problem: "Hệ thống 3 AZ vẫn sập khi cả region hỏng vài giờ, và dữ liệu mới nhất chỉ nằm ở đó.",
    idea: "Sao dữ liệu sang region khác, dựng sẵn hạ tầng theo RTO, chuyển traffic bằng DNS hoặc anycast.",
    tradeoff: "RPO/RTO càng thấp càng tốn hạ tầng thường trực; nhiều hệ thống chỉ cần multi-AZ.",
  },
  diagrams: [
    {
      src: "content/svg/multi-region-dr-ladder.svg",
      caption: "Bốn chiến lược DR xếp từ backup đến active/active: region dự phòng có sẵn càng nhiều (dữ liệu, ứng dụng, traffic) thì RPO và RTO càng thấp.",
      source: "https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html",
    },
  ],
  table: {
    head: ["Chiến lược", "Region DR có gì", "RPO / RTO (tương đối)", "Khi nào chọn"],
    rows: [
      {
        cells: ["Backup & restore", "Backup + hạ tầng dạng code", "Bằng chu kỳ backup / dài nhất", "Hệ thống chịu được ngừng lâu"],
        why: "Mọi thứ ghi sau bản backup cuối đều mất. Phải dựng lại hạ tầng, nên AWS nhấn mạnh dùng infrastructure as code (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html).",
      },
      {
        cells: ["Pilot light", "DB replicate sẵn, app chưa bật", "Độ trễ replication / chờ bật app", "Cần RPO thấp"],
        why: "Phần khó làm nhanh (dữ liệu) luôn sẵn. Pilot light **chưa xử lý được request** khi chưa bật app.",
      },
      {
        cells: ["Warm standby", "Cả stack chạy, quy mô nhỏ", "Độ trễ replication / chờ scale", "Cần RTO thấp, test DR thường"],
        why: "Nhận traffic ngay ở công suất thấp rồi scale lên. Gửi được ít traffic thật sang để chắc nó chạy.",
      },
      {
        cells: ["Multi-site active/active", "Mọi region phục vụ traffic thật", "Gần 0 / gần 0 (trừ lỗi dữ liệu)", "Latency toàn cầu, gần như không ngừng"],
        why: "Chỉ cần chuyển traffic khỏi region hỏng. Xoá nhầm hay bị mã hoá vẫn phải khôi phục từ backup, RPO khác 0.",
      },
    ],
  },
  points: [
    {
      t: "**RTO và RPO** — RTO là thời gian tối đa từ gián đoạn tới phục hồi; RPO là khoảng dữ liệu tối đa chấp nhận mất.",
      why: "RPO tính từ điểm khôi phục gần nhất (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html). Nghiệp vụ quyết định hai con số: thanh toán cần RPO gần 0, thống kê nội bộ chịu mất một ngày. Đừng chọn DR đắt hơn thiệt hại nó phòng.",
    },
    {
      t: "**Ghi active/active** — chọn write global, write local hoặc write partitioned.",
      why: "Global: mọi ghi về một region, nhất quán nhưng user xa ghi chậm. Local: ghi gần, nhanh nhưng cần giải xung đột như last-writer-wins. Partitioned: mỗi bản ghi có region \"nhà\" theo `user_id`, nên chỉ một nơi ghi và tránh xung đột. Xem Geo-partitioning & Data Residency.",
    },
    {
      t: "**Async quyết định RPO** — RPO bằng độ trễ replication của bản sao bất đồng bộ.",
      why: "Region chết trước khi kịp gửi thì mất phần đó. Aurora Global Database ghi một region, tối đa 10 region phụ, trễ thường < 1 giây; DynamoDB MREC ghi mọi region theo LWW, thường trễ dưới một giây và AWS ước RPO vài giây (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database.html, https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html).",
    },
    {
      t: "**RPO bằng 0 có giá** — phải ghi đồng bộ sang ít nhất một region khác.",
      why: "DynamoDB MRSC ghi đồng bộ, cần đúng 3 region (hoặc 2 + witness), không có transaction (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html). Mỗi lần ghi chịu ít nhất một round-trip chéo region; hai nơi thì không phân biệt được \"bên kia chết\" với \"mạng đứt\".",
    },
    {
      t: "**Transaction không qua region nguyên khối** — với MREC, `TransactWriteItems` chỉ atomic trong region gọi.",
      why: "Replication gửi theo từng item chứ không theo transaction, nên region khác có thể thấy một phần transaction.",
    },
    {
      t: "**Chuyển traffic** — DNS failover, anycast hoặc origin failover ở CDN; bấm tay rồi các bước tự chạy.",
      why: "Ví dụ Route 53, Global Accelerator. Chỉ dựa vào data plane vì control plane có thể hỏng cùng region. Failover nhầm vì báo động giả cũng làm mất dữ liệu chưa kịp sang.",
    },
    {
      t: "**Replication không thay backup** — vẫn cần backup point-in-time ở account khác.",
      why: "Replication chép cả lệnh xoá nhầm sang region kia trong vài giây; chỉ backup mới quay lại được trước lỗi (chi tiết ở bài Replication & Failover). DR chưa test là chưa có: chạy game day định kỳ, kiểm quota ở region DR đủ scale lên mức production và cache DNS làm chậm chuyển traffic (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html).",
    },
  ],
  sections: [
    {
      title: "Multi-leader giữa các region",
      intro: "Mỗi region có một leader nhận ghi thì phải chọn topology, tức các đường chuyển ghi giữa các leader.",
      table: {
        head: ["Topology", "Ghi lan đi thế nào", "Điểm yếu"],
        rows: [
          {
            cells: ["Vòng (circular)", "Mỗi leader nhận ghi từ một leader rồi chuyển tiếp sang leader kế.", "Một leader chết làm đứt vòng."],
            why: "Ghi phải qua nhiều leader mới tới đủ, nên leader chuyển tiếp cả ghi của nơi khác và phải tránh ghi chạy vòng mãi. MySQL mặc định bỏ sự kiện mang `server_id` của chính replica; với GTID, transaction đã áp được bỏ qua (https://dev.mysql.com/doc/refman/8.4/en/replication-options-replica.html). Leader chết thì thường phải nối lại vòng bằng tay.",
          },
          {
            cells: ["Sao (star)", "Một leader gốc nhận ghi từ mọi nơi rồi phát lại cho tất cả.", "Leader gốc chết thì các nhánh không thấy ghi của nhau."],
            why: "Sao nhiều tầng thành cây. Ghi vẫn đi qua leader trung gian nên cũng cần đánh dấu nguồn gốc để không quay về nơi đã ghi.",
          },
          {
            cells: ["All-to-all", "Mỗi leader gửi ghi thẳng tới mọi leader khác.", "Ghi có thể tới sai thứ tự."],
            why: "Nhiều đường đi nên một leader chết không chặn các leader còn lại; đây là dạng tổng quát và chịu lỗi tốt nhất. Đổi lại đường mạng nhanh chậm khác nhau làm ghi sau vượt ghi trước, và số kết nối tăng theo bình phương số region.",
          },
        ],
      },
      points: [
        {
          t: "**Ghi tới sai thứ tự** — region C có thể nhận `UPDATE` một dòng trước `INSERT` tạo ra dòng đó.",
          why: "Client ghi `INSERT` ở region A, client khác thấy dòng đó và `UPDATE` ở region B, mà đường B tới C nhanh hơn A tới C. PostgreSQL logical replication gọi đây là `update_missing`: ghi log rồi bỏ qua thay đổi, không báo lỗi (https://www.postgresql.org/docs/current/logical-replication-conflicts.html). Gắn timestamp không sửa được vì đồng hồ các máy lệch; cần thứ tự nhân quả như version vector, xem Conflict Resolution & CRDT.",
        },
        {
          t: "**Region nhà tránh xung đột** — mọi ghi của một bản ghi chỉ đi qua region nhà của nó.",
          why: "Với từng bản ghi, hệ thống chạy như single-leader nên không có hai nơi cùng sửa. AWS gọi là chế độ write to your Region cho DynamoDB global tables MREC: region nhà mất hoặc user đi xa thì gán region nhà khác (https://docs.aws.amazon.com/prescriptive-guidance/latest/dynamodb-global-tables/write-to-your-region.html). Lúc đổi, ghi cũ chưa kịp replicate có thể đụng ghi mới ở region mới, nên vẫn cần luật giải xung đột như LWW. Cách gán region nhà: xem Geo-partitioning & Data Residency.",
        },
      ],
    },
    {
      title: "Object storage sang region khác",
      intro: "Object S3 không tự sang region khác: phải bật Cross-Region Replication (CRR), một rule tự chép object mới sang bucket ở region khác. Độ bền trong region: xem Blob Storage.",
      points: [
        {
          t: "**CRR chạy bất đồng bộ** — RPO của blob bằng độ trễ replication, và object lớn có thể mất vài giờ mới sang.",
          why: "S3 chép object tự động và bất đồng bộ sang bucket đích, giữ nguyên metadata và version ID (https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication.html). Không bật gì thêm thì bảng so sánh của AWS chỉ hứa CRR chép xong trong 24–48 giờ, không có SLA (cùng trang trên). Object càng lớn thì chép càng lâu (https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-requirements.html).",
        },
        {
          t: "**RTC cho RPO đo được** — S3 Replication Time Control chép phần lớn object trong vài giây và 99,9% trong vòng 15 phút, có SLA cam kết.",
          why: "Bật RTC thì rule tự bật thêm replication metrics: số thao tác và tổng dung lượng đang chờ chép, thời gian chép lâu nhất. Nhờ đó biết RPO thật trước khi quyết định failover. Event `OperationMissedThreshold` báo khi có object chưa chép xong sau 15 phút. SLA không áp dụng khi tốc độ chép vượt quota mặc định 1 Gbps, hoặc khi số request mỗi giây vượt mức hướng dẫn của S3 (https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-time-control.html).",
        },
        {
          t: "**Cả hai bucket phải bật versioning** — rule chỉ chép object tạo sau khi bật; object có từ trước phải chạy S3 Batch Replication.",
          why: "Tắt versioning ở bucket đích làm replication lỗi với trạng thái `FAILED` (https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-requirements.html). Batch Replication là job chạy theo yêu cầu, dùng cho object có trước rule, object chép lỗi, hoặc chép lại sang một đích mới; RTC không áp cho job này (https://docs.aws.amazon.com/AmazonS3/latest/userguide/s3-batch-replication-batch.html). Quên bước này thì region DR thiếu toàn bộ dữ liệu cũ.",
        },
        {
          t: "**Lệnh xoá mặc định không sang** — delete marker không được chép, còn xoá theo version ID thì không bao giờ được chép.",
          why: "Rule có phần tử `Filter` (cấu hình replication bản mới) không chép delete marker trừ khi bật delete marker replication. `DELETE` kèm version ID chỉ xoá version đó ở nguồn, để chống xoá ác ý (https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-what-is-isnot-replicated.html). Bật delete marker replication thì hai bucket giống nhau hơn khi failover, nhưng xoá nhầm cũng lan sang.",
        },
        {
          t: "**Replication không thay backup** — bản ghi đè bị hỏng hay file bị ransomware mã hoá vẫn được chép sang đích thành version mới.",
          why: "Muốn không ai xoá được version cũ trong một thời hạn thì dùng S3 Object Lock; bucket nguồn bật Object Lock thì bucket đích cũng phải bật, và thông tin retention được chép theo object (https://docs.aws.amazon.com/AmazonS3/latest/userguide/replication-requirements.html). Cách dựng backup bất biến: xem Backup Strategy & Immutable Backup.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"cả region sập thì sao\" thì hỏi lại **RPO/RTO** trước rồi mới chọn chiến lược, đừng nhảy thẳng vào active/active.",
    "Nói rõ dữ liệu ghi ở đâu: \"ghi về region nhà theo `user_id`, đọc ở region gần nhất, chấp nhận trễ vài giây\".",
  ],
  cards: [
    [
      "Pilot light khác warm standby ở đâu?",
      "Pilot light chỉ chạy sẵn DB, app chưa bật. Warm standby chạy cả stack quy mô nhỏ, nhận traffic ngay rồi scale.",
    ],
    [
      "Vì sao ghi đồng bộ RPO 0 cần region thứ ba hoặc witness?",
      "Hai region không phân biệt được bên kia chết hay mạng đứt; bên thứ ba tạo đa số để một phía tiếp tục ghi mà không split-brain.",
    ],
  ],
  related: ["replica-lag"],
});
