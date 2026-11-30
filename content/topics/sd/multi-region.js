BK.topic({
  id: "multi-region",
  track: "sd",
  section: "sd-core",
  title: "Multi-region & DR",
  goal: "Chọn chiến lược DR theo RPO/RTO và chạy hệ thống trên nhiều region",
  needs: ["replication", "lb-gateway-cdn"],
  tldr: {
    t: "Multi-region để sống sót khi mất region hoặc giảm latency toàn cầu. **RPO**: mất bao nhiêu dữ liệu; **RTO**: ngừng bao lâu. Bốn mức: backup, pilot light, warm standby, active/active.",
    why: "Gọi chéo region chậm theo khoảng cách, nên không thể đồng bộ mọi lần ghi mà vẫn nhanh. Phải chọn: ghi chờ region khác (RPO gần 0, chậm) hay bất đồng bộ (nhanh, mất vài giây dữ liệu).",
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
      t: "**RTO** (AWS): tối đa bao lâu từ gián đoạn tới phục hồi. **RPO**: tối đa bao lâu kể từ điểm khôi phục gần nhất (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html).",
      why: "Nghiệp vụ quyết định hai con số: thanh toán cần RPO gần 0, thống kê nội bộ chịu mất một ngày. Đừng chọn DR đắt hơn thiệt hại nó phòng.",
    },
    {
      t: "**Ghi active/active**: write global (mọi ghi về một region), write local (ghi gần, giải xung đột), write partitioned (bản ghi có region \"nhà\" theo `user_id`).",
      why: "Global nhất quán nhưng user xa ghi chậm. Local nhanh nhưng cần last-writer-wins; partitioned tránh xung đột vì mỗi bản ghi chỉ một nơi ghi.",
    },
    {
      t: "**Async quyết định RPO.** Aurora Global Database: ghi một region, tối đa 10 region phụ, trễ thường < 1 giây. DynamoDB MREC ghi mọi region, LWW.",
      why: "Region chết trước khi kịp gửi thì mất phần đó: RPO bằng replication lag, MREC thường vài giây (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database.html, https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/V2globaltables_HowItWorks.html).",
    },
    {
      t: "**RPO bằng 0 có giá**: DynamoDB MRSC ghi đồng bộ sang ít nhất một region, cần đúng 3 region (hoặc 2 + witness), không có transaction.",
      why: "Mỗi lần ghi chịu ít nhất một round-trip chéo region. Hai nơi thì không phân biệt được \"bên kia chết\" với \"mạng đứt\".",
    },
    {
      t: "**Transaction không qua region nguyên khối**: với MREC, `TransactWriteItems` chỉ atomic trong region gọi; region khác có thể thấy một phần.",
      why: "Replication gửi theo từng item, không theo transaction.",
    },
    {
      t: "**Chuyển traffic**: DNS failover (Route 53), anycast (Global Accelerator), origin failover ở CDN. Chỉ dùng data plane, **bấm tay** rồi các bước tự chạy.",
      why: "Control plane có thể hỏng cùng region. Failover nhầm vì báo động giả cũng làm mất dữ liệu chưa kịp sang.",
    },
    {
      t: "**Replication không thay backup; DR chưa test là chưa có**: vẫn cần backup point-in-time ở account khác, và chạy game day định kỳ.",
      why: "Replication chép cả lệnh xoá nhầm trong vài giây. Lỗi hay gặp: thiếu quota, secret chưa có ở region DR, DNS TTL dài.",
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
      "Vì sao replication bất đồng bộ có RPO khác 0?",
      "Ghi được xác nhận trước khi region khác nhận. Region chết lúc đó thì mất phần đang trên đường.",
    ],
    [
      "Đã replicate liên tục, còn cần backup không?",
      "Cần. Replication chép cả xoá nhầm; backup point-in-time ở account khác mới quay lại được trước lỗi.",
    ],
  ],
  related: ["replica-lag"],
});
