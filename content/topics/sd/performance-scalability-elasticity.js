BK.topic({
  id: "performance-scalability-elasticity",
  track: "sd",
  section: "sd-core",
  title: "Performance, Scalability, Elasticity",
  goal: "Phân biệt performance, scalability, elasticity bằng định nghĩa và con số đo được",
  needs: ["latency-throughput", "horizontal-scaling"],
  tldr: {
    t: "**Performance**: nhanh tới đâu ở một mức tải. **Scalability**: thêm tài nguyên thì chịu thêm tải được không. **Elasticity**: tài nguyên tự tăng giảm bám theo tải nhanh tới đâu.",
    why: "ISO 25010 định nghĩa performance efficiency là thực hiện chức năng trong giới hạn thời gian và throughput đã định (https://iso25000.com/en/iso-25000-standards/iso-25010). Azure định nghĩa scalability là khả năng đổi giới hạn capacity theo mức tải (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). NIST gọi rapid elasticity là cấp và trả tài nguyên nhanh, có khi tự động, theo nhu cầu (https://csrc.nist.gov/glossary/term/rapid_elasticity).",
  },
  story: {
    problem: "Ứng viên nói \"hệ thống scalable\" nhưng chỉ đưa ra p99 của một máy, interviewer không biết hệ chịu gấp mười tải hay không.",
    idea: "Gắn mỗi từ với một câu hỏi và một con số đo riêng, rồi nói cơ chế đạt được con số đó.",
    tradeoff: "Ba thuộc tính kéo nhau: tối ưu một máy, thêm máy và tự co giãn mỗi thứ tốn công và chi phí riêng.",
  },
  diagrams: [
    {
      src: "content/svg/performance-scalability-elasticity-three.svg",
      caption: "Ba câu hỏi, ba đồ thị minh hoạ: latency ở một mức tải, throughput theo số node, và capacity bám demand trong ngày.",
      source: "https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition",
    },
  ],
  table: {
    head: ["Thuộc tính", "Câu hỏi", "Đo bằng", "Hỏng trông thế nào"],
    rows: [
      {
        cells: ["Performance", "Một request mất bao lâu ở tải hiện tại?", "p50, p99 latency; throughput một instance.", "Chậm cả khi chỉ có một user."],
        why: "Percentile và throughput: xem Latency, Throughput & Percentile. Suy luận: lỗi performance hiện ra ngay ở tải thấp, nên sửa bằng tối ưu code, query, cache chứ không bằng thêm máy.",
      },
      {
        cells: ["Scalability", "Gấp đôi tài nguyên thì chịu gần gấp đôi tải không?", "Throughput theo số node, giữ đúng SLO latency.", "Nhanh với ít user, chậm dần khi tải tăng dù thêm máy."],
        why: "Azure phân biệt vertical scaling (máy to hơn) và horizontal scaling (thêm instance) (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Đường cong throughput theo N đi ngang hay đi xuống: xem Universal Scalability Law (USL).",
      },
      {
        cells: ["Elasticity", "Tải đổi thì capacity bám theo nhanh và sát tới đâu?", "Thời gian scale out, scale in; capacity dư hoặc thiếu theo giờ.", "Đỉnh tải bị lỗi trong lúc chờ máy mới, hoặc đêm vẫn chạy đủ máy."],
        why: "AWS mô tả workload elastic là tự thêm bớt tài nguyên để capacity bám theo demand, và chỉ tin được khi scaling tự động, metric phản ánh tải thật, giới hạn đã được test (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel07.html).",
      },
    ],
  },
  sections: [
    {
      title: "Trả lời khi bị hỏi \"hệ của bạn scale thế nào?\"",
      flow: true,
      points: [
        {
          t: "**Chốt con số** — tải mục tiêu và SLO latency, ví dụ peak QPS và p99 dưới 300 ms.",
          why: "Suy luận: không có SLO thì không nói được hệ còn scale hay đã gãy, vì throughput luôn tăng nếu chấp nhận latency vô hạn. Cách viết SLO: xem Latency, Throughput & Percentile.",
        },
        {
          t: "**Nói performance một đơn vị** — một instance chịu bao nhiêu QPS ở SLO đó, đo bằng load test.",
          why: "Azure khuyên load test và stress test trong môi trường giống production, đo response time, throughput, CPU, bộ nhớ, error rate theo từng mức tải (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Xem Load testing.",
        },
        {
          t: "**Nói scalability** — tầng nào thêm instance được, tầng nào có state và scale cách khác.",
          why: "Azure nêu phần có state như database là nguyên nhân phổ biến nhất của vấn đề hiệu năng ở phụ thuộc khi scale, cần optimistic concurrency hoặc partition dữ liệu (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Xem Horizontal Scaling & Stateless Service.",
        },
        {
          t: "**Nói elasticity** — metric kích hoạt, giới hạn min, max và headroom chờ máy mới.",
          why: "AWS cảnh báo đặt target sát mức dùng đầy làm capacity cạn trước khi máy mới phục vụ được, nên cần headroom cho burst trong lúc chờ (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel07.html). Xem Capacity Planning & Headroom.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Scalable chưa chắc elastic**: thêm máy được nhưng nếu phải làm tay thì không bám kịp tải.",
      why: "NIST nhấn mạnh elasticity là cấp và trả tài nguyên nhanh, scale ra và vào theo nhu cầu (https://csrc.nist.gov/glossary/term/rapid_elasticity). Suy luận: scalability là thuộc tính kiến trúc, elasticity cần thêm tự động hoá và thời gian khởi động ngắn.",
    },
    {
      t: "**Elasticity gồm cả co lại**: không scale in thì chỉ là over-provisioning tự động.",
      why: "AWS nêu lỗi hay gặp là metric không bám tải theo cả hai chiều, như bộ nhớ, nên workload scale out rồi không scale in (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel07.html). Azure cảnh báo scaling vẫn có thể làm tổng chi phí tăng khi tải cao kéo dài.",
    },
    {
      t: "**Ngưỡng scale out và scale in phải cách xa nhau** để tránh flapping.",
      why: "Azure định nghĩa flapping là vòng lặp: scale in làm CPU máy còn lại tăng, kích hoạt scale out, rồi CPU giảm lại kích hoạt scale in (https://learn.microsoft.com/en-us/azure/well-architected/performance-efficiency/scale-partition). Cơ chế cụ thể trên AWS: xem EC2 Auto Scaling Group.",
    },
  ],
  tips: [
    "Đừng dùng ba từ thay nhau; mỗi từ đi với một con số: p99, throughput theo số node, thời gian scale out.",
  ],
  cards: [
    ["Hệ chậm cả khi chỉ có một user là lỗi performance hay scalability?", "Performance. Lỗi scalability chỉ lộ ra khi tải tăng; thêm máy không chữa được lỗi performance."],
    ["Scalability khác elasticity thế nào?", "Scalability: thêm tài nguyên thì chịu thêm tải. Elasticity: tài nguyên tự tăng giảm bám theo tải, gồm cả co lại khi tải giảm."],
    ["Vì sao nói scalability phải kèm SLO latency?", "Throughput còn tăng nếu chấp nhận latency vô hạn; chỉ khi giữ cố định SLO mới thấy hệ còn scale hay đã gãy."],
  ],
});
