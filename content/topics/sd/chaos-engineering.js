BK.topic({
  id: "chaos-engineering",
  track: "sd",
  section: "sd-core",
  title: "Chaos Engineering & Fault Injection",
  goal: "Thiết kế thí nghiệm chaos có giả thuyết, giới hạn blast radius và điều kiện dừng",
  needs: ["resilience", "observability"],
  tldr: {
    t: "**Chaos engineering** là thí nghiệm có kiểm soát: đo **steady state**, giả thuyết nó giữ nguyên khi tiêm lỗi, rồi tìm cách bác bỏ. Mỗi thí nghiệm cần phạm vi nhỏ và **stop condition**.",
    why: "Principles of Chaos có bốn bước: định nghĩa steady state đo được, giả thuyết nó giữ ở cả nhóm đối chứng lẫn nhóm thí nghiệm. Sau đó tiêm biến cố giống thật như sập server, đứt mạng, rồi tìm chênh lệch giữa hai nhóm (https://principlesofchaos.org/). Steady state ở đây là đầu ra đo được, khác nghĩa \"chạy lâu không cần dọn\" trong topic Antipattern làm sập hệ thống. Kiểm từng thao tác có đúng consistency model không: xem Deterministic Simulation & Jepsen.",
  },
  story: {
    problem: "Retry, failover, circuit breaker có trên thiết kế, nhưng chưa ai thấy chúng chạy khi phụ thuộc thật sự hỏng.",
    idea: "Tiêm lỗi thật vào phần nhỏ hệ thống, so metric khách thấy giữa nhóm thí nghiệm và nhóm đối chứng.",
    tradeoff: "Thí nghiệm có thể làm khách bị ảnh hưởng ngắn, nên cần guardrail, thông báo trước và cách khôi phục.",
  },
  diagrams: [
    {
      src: "content/svg/chaos-engineering-experiment.svg",
      caption: "Một vòng thí nghiệm chaos: tiêm lỗi vào nhóm thí nghiệm nhỏ, so metric khách thấy với nhóm đối chứng chạy cùng lúc, dừng ngay khi vượt stop condition.",
      source: "https://principlesofchaos.org/",
    },
  ],
  sections: [
    {
      title: "Một vòng thí nghiệm chaos",
      intro: "Sáu bước theo vòng khoa học: đo, đoán, rào chắn, tiêm, so sánh, khôi phục. Thí nghiệm đã qua thì thành bài kiểm tra chạy lặp lại.",
      flow: true,
      points: [
        {
          t: "**Đo steady state** — chọn metric đầu ra khách thấy: throughput, tỉ lệ lỗi, p99; không chọn CPU hay số thread.",
          why: "Principles of Chaos khuyên đo đầu ra của hệ thống thay vì thuộc tính bên trong, vì mục tiêu là chứng minh hệ thống vẫn chạy chứ không phải chạy thế nào (https://principlesofchaos.org/). Ví dụ của AWS: thanh toán 300 TPS, thành công 99%, round-trip 500 ms (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html). Steady state cho phép một tỉ lệ lỗi nhỏ đã thống nhất trước.",
        },
        {
          t: "**Viết giả thuyết** — \"nếu lỗi X, cơ chế Y giữ metric Z\"; ghi cả hạn alert phải kêu.",
          why: "Mẫu của AWS: mất 20% node trong node group EKS, API vẫn giữ p99 dưới 100 ms, node hồi trong năm phút và alert kêu trong ba phút. Giả thuyết phải nêu cơ chế giảm thiểu, nếu không thí nghiệm chỉ cho ra \"có vẻ ổn\" (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html).",
        },
        {
          t: "**Dựng guardrail** — giới hạn số target, đặt stop condition theo metric khách thấy, báo trước on-call và chăm sóc khách hàng.",
          why: "Trong AWS FIS (Fault Injection Service), stop condition là CloudWatch alarm; alarm kêu thì FIS dừng thí nghiệm và không thể chạy tiếp (https://docs.aws.amazon.com/fis/latest/userguide/stop-conditions.html). Mỗi template tối đa 5 stop condition, quota không nâng được (https://docs.aws.amazon.com/fis/latest/userguide/fis-quotas.html).",
        },
        {
          t: "**Tiêm lỗi** — chạy ở staging trước, rồi production giờ thấp điểm trên phần nhỏ traffic.",
          why: "AWS khuyên thử ở môi trường không phải production trước để kiểm stop condition kích hoạt đúng và observability bắt được lỗi. Ở production, chạy nhóm đối chứng và nhóm thí nghiệm như canary, hoặc dùng traffic tổng hợp nếu traffic thật quá rủi ro (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html).",
        },
        {
          t: "**So với nhóm đối chứng** chạy cùng lúc, không so trước và sau.",
          why: "Tải, cache và deploy khác thay đổi theo giờ, nên so với số liệu hôm qua dễ nhầm nhiễu thành kết luận. Principles of Chaos bác bỏ giả thuyết bằng chênh lệch steady state giữa hai nhóm (https://principlesofchaos.org/).",
        },
        {
          t: "**Khôi phục và ghi lại** — đưa hệ về trạng thái tốt, lưu kết quả, sửa rồi chạy lại.",
          why: "Thí nghiệm hỏng có thể để hệ ở trạng thái lỗi mà không tự lành, nên kết thúc phải đưa về trạng thái tốt đã biết (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html). Lưu thời điểm, điều kiện, ảnh dashboard để so xu hướng giữa các lần chạy.",
        },
      ],
    },
    {
      title: "Tiêm lỗi ở tầng nào",
      table: {
        head: ["Tầng", "Công cụ", "Lỗi tiêm được"],
        rows: [
          {
            cells: ["Request L7", "Envoy fault filter (`envoy.filters.http.fault`)", "Trả mã lỗi, thêm độ trễ, giới hạn băng thông response."],
            why: "Filter phải đứng trước mọi filter khác, kể cả router. Chỉ giả được lỗi thấy qua mạng; CPU hay đĩa của host thì không (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/fault_filter).",
          },
          {
            cells: ["Hạ tầng AWS", "AWS FIS actions", "Dừng EC2, failover Aurora, chặn mạng subnet, ngắt AZ."],
            why: "`aws:network:disrupt-connectivity` nhân bản network ACL, thêm luật deny trong 1 phút tới 12 giờ, rồi trả ACL cũ. `aws:rds:failover-db-cluster` ép failover Aurora (https://docs.aws.amazon.com/fis/latest/userguide/fis-actions-reference.html).",
          },
          {
            cells: ["Pod Kubernetes", "FIS `aws:eks:pod-*`, Chaos Mesh, LitmusChaos", "Xoá pod, ép CPU và bộ nhớ, thêm latency, mất gói."],
            why: "FIS điều phối được cùng Chaos Mesh và Litmus, ví dụ ép CPU pod trong lúc terminate một phần node (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html).",
          },
          {
            cells: ["Lời gọi AWS API", "FIS `aws:fis:inject-api-throttle-error`", "Lời gọi API EC2 hoặc Kinesis của một IAM role nhận lỗi throttle."],
            why: "Target là IAM role mà app dùng; tham số `service` hiện chỉ nhận `ec2` và `kinesis`, `percentage` từ 1 tới 100. Còn có `inject-api-internal-error` và `inject-api-unavailable-error` (https://docs.aws.amazon.com/fis/latest/userguide/fis-actions-reference.html). Dùng để xem code retry có backoff như Timeout, Retry & Circuit Breaker mô tả.",
          },
        ],
      },
    },
    {
      title: "Envoy: 1% lỗi 503, 5% chậm 2 giây",
      code: {
        lang: "yaml",
        lines: [
          "name: envoy.filters.http.fault",
          "typed_config:",
          "  \"@type\": type.googleapis.com/envoy.extensions.filters.http.fault.v3.HTTPFault",
          ["  upstream_cluster: payments", "Chỉ request gọi tới cluster payments"],
          "  delay:",
          "    fixed_delay: 2s",
          ["    percentage: { numerator: 5 }", "Mẫu số mặc định là 100"],
          "  abort:",
          "    http_status: 503",
          "    percentage: { numerator: 1 }",
          ["  max_active_faults: 50", "Trần số lỗi đang tiêm cùng lúc"],
        ],
      },
    },
    {
      title: "Chaos experiment, game day, DR drill",
      table: {
        head: ["Hoạt động", "Kiểm cái gì", "Ai tham gia"],
        rows: [
          {
            cells: ["Chaos experiment", "Giả thuyết về hành vi hệ thống khi một lỗi xảy ra.", "Đội sở hữu service; chạy tự động định kỳ."],
            why: "Thí nghiệm đã qua nên chạy tự động như regression test trong CI/CD và cả ngoài lúc deploy (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html).",
          },
          {
            cells: ["Game day", "Người, runbook và kênh giao tiếp khi có sự cố.", "On-call, CSKH, người ra quyết định nghiệp vụ."],
            why: "Lỗi hay gặp: không mời người quyết định nghiệp vụ, không báo đủ các bên, đổ lỗi, không đưa bài học vào quy trình. Mỗi game day kết thúc bằng retrospective có việc cần làm (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_game_days_resiliency.html).",
          },
          {
            cells: ["DR drill", "Failover region và restore backup có đạt RTO, RPO.", "Đội vận hành cùng đội sở hữu dữ liệu."],
            why: "Đường khôi phục ít được chạy thì hay hỏng đúng lúc cần (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/testing-disaster-recovery.html). Xem DR Drill & Backup Restore Test.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Chọn ngẫu nhiên một phần target**: FIS `selectionMode` là `COUNT(1)` hoặc `PERCENT(25)`, không `ALL`.",
      why: "Đây là cách thu nhỏ blast radius, tức phần khách bị ảnh hưởng nếu thí nghiệm gây lỗi; xem Cell-based & Static Stability. FIS chọn target lúc bắt đầu và giữ suốt thí nghiệm. `PERCENT` làm tròn xuống: 5 instance với 50% thì chọn 2; không khớp target nào thì thí nghiệm fail (https://docs.aws.amazon.com/fis/latest/userguide/targets.html).",
    },
    {
      t: "**Stop condition gồm metric khách thấy**, không chỉ metric của thành phần bị tiêm lỗi.",
      why: "Metric của DB chỉ cho biết DB lỗi, không cho biết khách có thấy lỗi không. AWS khuyên kèm synthetic monitor gọi API mà client dùng (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html).",
    },
    {
      t: "**Stop condition không hoàn tác lỗi đã gây**; chỉ post action của từng action mới đưa target về.",
      why: "FIS dừng thí nghiệm khi alarm kêu, nhưng instance đã terminate vẫn mất (https://docs.aws.amazon.com/fis/latest/userguide/action-sequence.html). Vì vậy chọn action có post action, như `aws:ec2:stop-instances` với `startInstancesAfterDuration`, cho lần đầu chạy ở production.",
    },
    {
      t: "**Biết chắc sẽ hỏng thì sửa trước**, đừng chạy thí nghiệm.",
      why: "Chaos dùng để tìm điều chưa biết; chạy trên hệ đã biết hỏng chỉ gây sự cố mà không dạy thêm gì (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html).",
    },
    {
      t: "**Header điều khiển lỗi chỉ mở cho traffic nội bộ**, kèm `max_active_faults`.",
      why: "Bật `header_abort` thì ai gửi được `x-envoy-fault-abort-request` cũng ép được lỗi. Envoy cảnh báo cơ chế này nguy hiểm khi client không tin cậy chạm tới được (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/fault_filter).",
    },
    {
      t: "**Chọn lỗi để tiêm từ postmortem** và FMEA, xếp theo tần suất nhân tác động.",
      why: "Postmortem cho biết lỗi nào đã xảy ra và đắt thế nào. FMEA (failure modes and effects analysis) liệt kê từng thành phần hỏng kiểu gì và ảnh hưởng ra sao (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_testing_resiliency_failure_injection_resiliency.html). Xem Failure Mode Analysis (FMA).",
    },
  ],
  tips: [
    "Hỏi \"làm sao biết failover chạy\" thì trả lời bằng thí nghiệm: steady state, giả thuyết, blast radius, stop condition.",
    "Lần đầu ở production: một target, giờ thấp điểm, action có post action, on-call biết trước.",
  ],
  cards: [
    [
      "Steady state trong chaos engineering là gì?",
      "Metric đầu ra khách thấy khi hệ khoẻ, như throughput, tỉ lệ lỗi, p99; dùng để so nhóm thí nghiệm với đối chứng.",
    ],
    [
      "Stop condition của FIS có rollback lỗi đã tiêm không?",
      "Không. Nó dừng thí nghiệm; chỉ action có post action mới trả target về, instance đã terminate thì mất.",
    ],
    [
      "Game day khác chaos experiment ở đâu?",
      "Game day kiểm người, runbook và giao tiếp; chaos experiment kiểm giả thuyết về hành vi hệ thống.",
    ],
  ],
  related: ["retry-storm", "split-brain"],
});
