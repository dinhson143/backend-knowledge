BK.topic({
  id: "hld-spof-review",
  track: "sd",
  section: "sd-framework",
  title: "Rà SPOF trên HLD trước deep dive",
  goal: "Đi ba đường request, ghi và phụ thuộc ngoài để chỉ ra SPOF ẩn trước khi deep dive",
  needs: ["availability-redundancy", "delivery"],
  tldr: {
    t: "Trước deep dive, đi lại HLD theo **ba đường**: đường request, đường ghi, phụ thuộc ngoài. Mỗi hộp hỏi: chết một mình thì FR chính ngừng không? **Hộp ẩn** như NAT, cron hay bị sót.",
    why: "SPOF (single point of failure) là thành phần không có bản dự phòng nên hỏng một mình nó làm gián đoạn cả hệ (https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html). Cách gỡ chung, như thêm bản dự phòng và tách failure domain, đã ở High Availability & Redundancy. Topic này là danh sách chỗ hay sót khi rà.",
  },
  story: {
    problem: "HLD có ba app server và database Multi-AZ, nhưng một NAT gateway hay một cron instance vẫn làm cả luồng ngừng.",
    idea: "Rà theo từng đường dữ liệu đi qua, kể cả hộp không vẽ trên sơ đồ.",
    tradeoff: "Rà kỹ tốn vài phút của buổi phỏng vấn; chỉ nêu tên và cách gỡ, để chi tiết cho deep dive.",
  },
  diagrams: [
    {
      src: "content/svg/hld-spof-review-paths.svg",
      caption: "Ba đường cần rà trên HLD: đường request, đường ghi và phụ thuộc ngoài; hộp đỏ là SPOF hay bị sót vì trông như không phải thành phần chính.",
      source: "https://docs.aws.amazon.com/prescriptive-guidance/latest/resilience-analysis-framework/overview.html",
    },
  ],
  sections: [
    {
      title: "Rà ba đường theo thứ tự",
      flow: true,
      points: [
        {
          t: "**Đường request** — đi từ client qua cert, LB, app tới mọi service được gọi đồng bộ.",
          why: "Hộp nào trên đường này chết một mình là mọi request lỗi. Auth service gọi sync và LB chỉ bật một AZ là hai hộp hay bị bỏ qua vì trông như hạ tầng có sẵn.",
        },
        {
          t: "**Đường ghi** — đi từ app tới primary, ID generator, queue, consumer và cron.",
          why: "Đường ghi thường có đúng một bản nhận ghi. Cron và consumer chạy một instance chết lặng lẽ: không request nào lỗi, chỉ việc nền ngừng chạy.",
        },
        {
          t: "**Phụ thuộc ngoài** — kê thứ không vẽ trên sơ đồ: NAT, secret store, API bên thứ ba, control plane.",
          why: "Mỗi hộp hỏi cùng một câu: chết một mình thì FR chính có ngừng không. Có thì ghi tên hộp và một câu cách gỡ; so cái giá dự phòng với SLO trước khi gỡ.",
        },
      ],
    },
    {
      title: "Đường request: client tới app",
      table: {
        head: ["Hộp hay sót", "Hỏng thì sao", "Cách gỡ"],
        rows: [
          {
            cells: ["TLS certificate", "Cert hết hạn làm mọi client HTTPS lỗi cùng lúc.", "Dùng cert tự gia hạn và cảnh báo trước ngày hết hạn."],
            why: "ACM tự gia hạn cert do Amazon cấp khi dùng DNS validation, nhưng không gia hạn cert import. Cert ACM theo region, mỗi region gia hạn riêng (https://docs.aws.amazon.com/acm/latest/userguide/managed-renewal.html). Xem PKI & Certificate Lifecycle.",
          },
          {
            cells: ["Load balancer", "Bật một AZ thì mất AZ đó là mất cửa vào.", "Bật nhiều AZ, mỗi AZ có ít nhất một target."],
            why: "AWS khuyên bật nhiều AZ cho mọi load balancer, và ALB bắt buộc từ hai AZ (https://docs.aws.amazon.com/elasticloadbalancing/latest/userguide/how-elastic-load-balancing-works.html).",
          },
          {
            cells: ["Auth service", "Mọi request gọi sync sang nó nên nó chết là cả API chết.", "Verify token tại chỗ, chạy nhiều bản auth service."],
            why: "Suy luận của site: token có chữ ký như JWT kiểm được bằng public key ở gateway, nên request thường không cần gọi auth service. Xem Authentication & Authorization.",
          },
          {
            cells: ["NAT gateway", "Một NAT dùng chung nhiều AZ; AZ của nó chết là mất đường ra internet.", "Mỗi AZ một NAT, route theo AZ."],
            why: "NAT gateway là tài nguyên zonal; AWS khuyên tạo một NAT mỗi AZ và route tài nguyên tới NAT cùng AZ (https://docs.aws.amazon.com/vpc/latest/userguide/nat-gateway-basics.html). App gọi API bên ngoài qua NAT sẽ lỗi dù app vẫn sống.",
          },
        ],
      },
    },
    {
      title: "Đường ghi: app tới dữ liệu",
      table: {
        head: ["Hộp hay sót", "Hỏng thì sao", "Cách gỡ"],
        rows: [
          {
            cells: ["Primary database", "Chỉ một bản nhận ghi, nên nó chết là ngừng ghi.", "Standby Multi-AZ, đệm ghi qua queue khi cần."],
            why: "Well-Architected nêu primary ghi của database quan hệ là SPOF cho ghi. Gợi ý Multi-AZ, và đệm ghi vào SQS để vẫn nhận request khi primary tạm hỏng (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Xem Replication & Failover.",
          },
          {
            cells: ["ID generator trung tâm", "Mọi lệnh ghi xin ID từ một service hay một sequence.", "Sinh ID tại chỗ như Snowflake, hoặc cấp ID theo dải."],
            why: "Suy luận của site: service cấp ID nằm trên đường ghi nên nó chết là mọi lệnh ghi dừng dù database còn sống. Xem Distributed ID Generation.",
          },
          {
            cells: ["Cron một instance", "Instance chết là job định kỳ ngừng chạy, không ai biết.", "Scheduler có leader election hoặc dịch vụ managed."],
            why: "Cài cron trên nhiều instance thì job chạy trùng; giữ một instance thì thành SPOF. Xem Job Scheduling & Delayed Jobs.",
          },
          {
            cells: ["Consumer duy nhất", "Consumer chết thì queue dồn, việc async trễ mãi.", "Chạy nhiều consumer, cảnh báo theo tuổi message cũ nhất."],
            why: "Suy luận của site: queue giữ message an toàn nhưng không ai xử lý thì user vẫn thấy tính năng hỏng. Xem Message Queue.",
          },
        ],
      },
    },
    {
      title: "Phụ thuộc ngoài: thứ không nằm trên sơ đồ",
      table: {
        head: ["Phụ thuộc", "Hỏng thì sao", "Cách gỡ"],
        rows: [
          {
            cells: ["API bên thứ ba", "Payment, email, SMS gọi sync làm request treo theo họ.", "Timeout, gọi async khi được, có đường suy giảm."],
            why: "Well-Architected REL05-BP01 khuyên biến hard dependency thành soft khi có thể, như trả phần còn lại của trang khi một hệ upstream hỏng (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Xem Graceful Degradation & Fallback.",
          },
          {
            cells: ["Config và secret store", "App không khởi động được khi không đọc được config.", "Cache giá trị cuối, đóng sẵn mặc định trong image."],
            why: "Well-Architected coi việc không có cách khác để đọc parameter store trung tâm là anti-pattern. Họ gợi ý cache hoặc mặc định đóng trong image, và mặc định phải được test (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html).",
          },
          {
            cells: ["Control plane của cloud", "Phục hồi bằng cách tạo máy mới thì phụ thuộc API tạo máy.", "Cấp sẵn công suất dư ở AZ còn lại."],
            why: "AWS gọi đây là static stability: data plane chạy tiếp mà không cần control plane, và phục hồi không gọi control plane. Ví dụ cấp sẵn EC2 ở các AZ còn lại thay vì chờ Auto Scaling thay máy (https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/static-stability.html). Xem Cell-based & Static Stability.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**SPOF không nhất thiết phải gỡ** — so cái giá dự phòng với SLO và tác động lên FR chính.",
      why: "Hộp chỉ phục vụ tính năng phụ có thể chấp nhận một bản, miễn nói rõ nó hỏng thì user thấy gì. Theo cách hiểu của site, interviewer chấm lý do chọn hơn là số bản dự phòng.",
    },
    {
      t: "**Phân tích sâu để cho FMA** — trong phỏng vấn chỉ cần tên hộp và một câu cách gỡ.",
      why: "FMA đi từng thành phần, xếp theo khả năng và tác động, gắn detection; việc đó hợp thiết kế thật hơn buổi 45 phút. Xem Failure Mode Analysis (FMA).",
    },
  ],
  tips: [
    "Sau khi vẽ HLD, nói: \"Em rà nhanh SPOF theo ba đường\" rồi chỉ tay từng hộp; mỗi hộp một câu.",
    "Kết thúc lượt rà bằng câu hỏi: interviewer muốn đào SPOF nào trong deep dive.",
  ],
  cards: [
    ["Ba đường cần rà SPOF trên HLD là gì?", "Đường request từ client tới app, đường ghi từ app tới dữ liệu, và phụ thuộc ngoài không vẽ trên sơ đồ."],
    ["Vì sao một NAT gateway có thể là SPOF dù app chạy ba AZ?", "NAT là zonal; dùng chung một NAT thì AZ của nó chết làm mọi AZ mất đường ra internet."],
    ["Vì sao phục hồi bằng Auto Scaling tạo máy mới vẫn rủi ro?", "Nó phụ thuộc control plane; static stability cấp sẵn công suất dư để không cần gọi control plane khi phục hồi."],
  ],
});
