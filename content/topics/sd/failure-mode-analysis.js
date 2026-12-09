BK.topic({
  id: "failure-mode-analysis",
  track: "sd",
  section: "sd-core",
  title: "Failure Mode Analysis (FMA)",
  goal: "Liệt kê cách từng thành phần của luồng chính có thể hỏng, xếp ưu tiên và gắn mitigation",
  needs: ["availability-redundancy", "resilience"],
  tldr: {
    t: "**Failure mode analysis** (FMA): đi theo từng **critical flow**, hỏi mỗi thành phần hỏng kiểu gì và ảnh hưởng user ra sao. Xếp theo khả năng và tác động, rồi gắn mitigation và detection.",
    why: "Azure Well-Architected đặt FMA thành khuyến nghị RE:03: tìm dependency và điểm hỏng, rồi lập chiến lược giảm thiểu (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis). Tiền đề của nó: thêm bao nhiêu lớp resilience thì lỗi vẫn xảy ra, môi trường càng phức tạp càng nhiều kiểu lỗi.",
  },
  story: {
    problem: "Hệ có replica và retry đủ cả, nhưng certificate hết hạn làm sập checkout vì không ai liệt kê kiểu hỏng đó.",
    idea: "Đi qua từng thành phần của luồng với một danh sách câu hỏi cố định, ghi mọi kiểu hỏng nghĩ ra được.",
    tradeoff: "Tốn giờ của người hiểu hệ nhất; bảng FMA cũ dần nếu không cập nhật theo kiến trúc.",
  },
  diagrams: [
    {
      src: "content/svg/failure-mode-analysis-seems.svg",
      caption: "Một vòng FMA cho flow checkout: phủ flow lên kiến trúc, hỏi từng thành phần theo SEEMS, ghi tác động, mitigation, detection rồi kiểm bằng chaos test.",
      source: "https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis",
    },
  ],
  table: {
    head: ["Khái niệm", "Nghĩa"],
    rows: [
      {
        cells: ["Failure mode", "Một kiểu sự cố làm thành phần chạy kém đi hoặc ngừng hẳn."],
        why: "Một thành phần có thể gặp nhiều failure mode cùng lúc (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
      },
      {
        cells: ["Failure khác error", "Failure là sự cố bất ngờ cần thiết kế riêng; error là chuyện thường ngày."],
        why: "Phần cứng hỏng gây network partition là failure; input sai bị validation chặn là error, hệ vẫn chạy đủ công suất sau đó (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
      },
      {
        cells: ["Blast radius", "Phạm vi bị ảnh hưởng: service, khách hàng, region, quy trình nghiệp vụ nào."],
        why: "Định nghĩa theo Azure Well-Architected (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis). Giới hạn blast radius bằng cell xem Cell-based & Static Stability.",
      },
      {
        cells: ["Mitigation", "Việc làm trước hoặc sau sự cố để giảm tác động."],
        why: "Hai hướng: thêm resilience như redundancy, hoặc thiết kế để luồng chạy ở chế độ suy giảm (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
      },
      {
        cells: ["Detection", "Monitoring và alert cho biết failure mode đó đang xảy ra."],
        why: "Tự động hoá detection tối đa, và có dự phòng trong quy trình vận hành để alert luôn có người nhận kịp (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
      },
    ],
  },
  sections: [
    {
      title: "Chạy một vòng FMA",
      flow: true,
      points: [
        {
          t: "**Chọn critical flow** — luồng user hoặc hệ thống quan trọng nhất, như checkout.",
          why: "FMA giả định đã xác định và xếp hạng flow theo mức quan trọng; tác động luôn đánh giá trong bối cảnh của flow đó (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis). Xếp hạng flow xem Business Impact Analysis (BIA).",
        },
        {
          t: "**Phủ flow lên kiến trúc** — liệt kê mọi thành phần và dependency flow đi qua.",
          why: "Internal dependency nằm trong workload như API, secret store; external dependency nằm ngoài như identity provider (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis). Hộp ẩn như DNS, certificate cũng phải có tên.",
        },
        {
          t: "**Hỏi từng thành phần theo SEEMS** — ghi mọi failure mode, thành phần và nguồn gây ra.",
          why: "AWS khuyên hỏi hai góc: lỗi làm thành phần không phục vụ được flow thế nào, và làm hỏng tương tác với thành phần khác thế nào (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/applying-framework.html). Azure nhắc xét riêng lỗi đọc và lỗi ghi vì tác động và cách giảm khác nhau (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
        },
        {
          t: "**Ghi tác động và khả năng** — tác động viết theo điều user thấy, như \"không ai checkout được\".",
          why: "Bảng mẫu của Azure có cột thành phần, rủi ro, khả năng, tác động hoặc mitigation, mức outage (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
        },
        {
          t: "**Gắn mitigation và detection** — mỗi failure mode ưu tiên cao có cách giảm và cách phát hiện.",
          why: "Failure mode rất hiếm như mất nhiều region cùng lúc thường không đáng đầu tư thêm ngoài redundancy (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
        },
        {
          t: "**Kiểm và cập nhật định kỳ** — bảng FMA ban đầu chỉ là giả thuyết, chaos test xác nhận nó.",
          why: "Azure ghi tài liệu FMA lần đầu chủ yếu là lý thuyết; chaos test và sự cố thật giúp chỉnh lại. AWS gợi ý chạy hằng tuần hoặc hai tuần một lần, mỗi buổi tập trung một failure mode hoặc một thành phần (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/applying-framework.html). Xem Chaos Engineering & Fault Injection.",
        },
      ],
    },
    {
      title: "SEEMS: năm nhóm lỗi để hỏi",
      intro: "AWS gom failure mode thành năm nhóm, mỗi nhóm phá một thuộc tính mong muốn của hệ có availability cao.",
      table: {
        head: ["Nhóm lỗi", "Phá thuộc tính", "Câu hỏi mẫu"],
        rows: [
          {
            cells: ["Single point of failure", "Redundancy", "Thành phần này hỏng thì sao? Mất một AZ có chịu được không?"],
            why: "SPOF: một thành phần hỏng làm gián đoạn cả hệ vì nó không có bản dự phòng (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html). Xem High Availability & Redundancy.",
          },
          {
            cells: ["Excessive load", "Sufficient capacity", "Cái gì làm nó quá tải? Quota nào có thể chạm trần?"],
            why: "Gồm cả chạm limit và quota gây throttling (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html). Câu hỏi khác: có backlog không bao giờ xử lý hết, có hành vi bimodal không (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/applying-framework.html).",
          },
          {
            cells: ["Excessive latency", "Timely output", "Dependency chậm thì sao? Timeout và retry đã đặt đúng chưa?"],
            why: "Latency vượt mức kỳ vọng, SLO hoặc SLA (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html). Hỏi thêm: fail fast có vô tình dồn mọi traffic vào chỗ đang hỏng không (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/applying-framework.html). Xem Timeout, Retry & Circuit Breaker.",
          },
          {
            cells: ["Misconfiguration and bugs", "Correct output", "Rollback tự động được không? Credential, certificate nào sẽ hết hạn?"],
            why: "Bug hoặc cấu hình sai cho kết quả sai; kết quả sai có thể tệ hơn không trả lời (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html).",
          },
          {
            cells: ["Shared fate", "Fault isolation", "Ranh giới cô lập lỗi ở đâu? Thành phần này dùng chung với workload nào?"],
            why: "Lỗi thuộc bốn nhóm trên vượt ranh giới cô lập rồi lan sang phần khác hoặc khách hàng khác (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html). Hỏi thêm về partial failure và gray failure (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/applying-framework.html).",
          },
        ],
      },
    },
    {
      title: "Ghi kết quả: một dòng FMA",
      intro: "Ví dụ luồng checkout, rút gọn theo bảng mẫu của Azure Well-Architected.",
      table: {
        head: ["Thành phần", "Failure mode", "Khả năng", "Tác động và mitigation"],
        rows: [
          {
            cells: ["Identity provider", "Cấu hình sai", "Trung bình", "User không đăng nhập được; code bắt lỗi auth, không lan xuống dưới."],
            why: "Dòng mẫu trong tài liệu Azure ghi mức outage là chỉ ảnh hưởng người dùng ngoài (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
          },
          {
            cells: ["App server", "Mất một AZ", "Thấp", "Không ảnh hưởng nhờ triển khai zone-redundant."],
            why: "Dòng App Service trong bảng mẫu của Azure ghi rõ: không có zone redundancy thì có thể bị ảnh hưởng (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
          },
          {
            cells: ["Database", "Mất region", "Rất thấp", "Failover sang region phụ; RTO và RPO đo bằng reliability test."],
            why: "Có thể mất dịch vụ trong lúc failover, nên con số phải lấy từ diễn tập (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis). Xem DR Drill & Backup Restore Test.",
          },
          {
            cells: ["Recommendation service", "Service ngừng", "Tự đánh giá", "Ẩn gợi ý; user vẫn tìm và mua được."],
            why: "Dòng này lấy từ ví dụ chế độ suy giảm trong phần mitigation của Azure, không có trong bảng mẫu nên không có mức khả năng (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis).",
          },
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        { t: "**Strong dependency** phải có mục tiêu availability và recovery khớp với chính ứng dụng.", why: "Thiếu strong dependency thì ứng dụng không chạy; weak dependency chỉ làm mất một số tính năng. Giảm số dependency giúp kiểm soát reliability (https://learn.microsoft.com/en-us/azure/well-architected/reliability/failure-mode-analysis)." },
        { t: "**Ghi hết rồi mới lọc**: đừng giả định một failure mode đã được xử lý.", why: "AWS nhắc đừng mất công xếp lỗi vào đúng nhóm SEEMS; điều quan trọng là đã nghĩ tới và ghi lại (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/applying-framework.html)." },
        { t: "**Ưu tiên mitigation nằm trong tầm tay** của team, kể cả khi lỗi gốc ở dependency bên ngoài.", why: "Framework của AWS tập trung vào lỗi mà bạn phản ứng được bằng mitigation do mình kiểm soát (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/introduction.html)." },
      ],
    },
  ],
  tips: [
    { t: "Phỏng vấn: sau khi vẽ HLD, chọn luồng chính rồi đi từng hộp hỏi \"hộp này hỏng hoặc chậm thì user thấy gì?\".", why: "Cách này cho thấy bạn tìm SPOF và chế độ suy giảm có hệ thống, thay vì chỉ nói \"thêm replica\"." },
  ],
  cards: [
    ["FMA khác chaos engineering thế nào?", "FMA là phân tích trên giấy để liệt kê kiểu hỏng và mitigation; chaos engineering tiêm lỗi thật để kiểm giả thuyết đó."],
    ["SEEMS là năm nhóm nào?", "Single point of failure, excessive load, excessive latency, misconfiguration and bugs, shared fate."],
    ["Hai hướng mitigation chính?", "Thêm resilience như redundancy, hoặc thiết kế để luồng chạy ở chế độ suy giảm khi thành phần phụ hỏng."],
  ],
});
