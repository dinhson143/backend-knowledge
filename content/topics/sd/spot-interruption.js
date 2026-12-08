BK.topic({
  id: "spot-interruption",
  track: "sd",
  section: "sd-core",
  title: "Spot Instance & Interruption",
  goal: "Chạy workload trên Spot an toàn: bắt tín hiệu thu hồi, drain kịp và trải đều capacity pool",
  needs: ["cost-awareness", "graceful-shutdown-drain"],
  tldr: {
    t: "**Spot** là capacity dư của cloud, có thể bị **thu hồi** sau một cảnh báo ngắn. Chỉ chạy workload stateless, chịu lỗi; bắt tín hiệu để drain và trải qua nhiều instance type, AZ.",
    why: "Khi chạy, Spot Instance giống hệt On-Demand; khác biệt duy nhất là EC2 có thể thu hồi nó với cảnh báo hai phút (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html). Spot không đảm bảo giữ instance đủ lâu để xong việc, cũng không đảm bảo luôn có capacity khi xin.",
  },
  story: {
    problem: "Batch job chạy trên Spot bị thu hồi giữa chừng, mất sáu giờ tính toán vì không checkpoint.",
    idea: "Coi mỗi instance là thứ sẽ mất: bắt cảnh báo, ngừng nhận việc, lưu tiến độ, để fleet tự thay.",
    tradeoff: "Phải viết code chịu gián đoạn và chấp nhận có lúc không đủ capacity Spot.",
  },
  diagrams: [
    {
      src: "content/svg/spot-interruption-handling.svg",
      caption: "Xử lý một lần Spot bị thu hồi trong khoảng hai phút sau cảnh báo: bắt tín hiệu, ngừng nhận việc, lưu tiến độ, để fleet tự thay instance.",
      source: "https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html",
    },
  ],
  table: {
    head: ["Workload", "Hợp với Spot?", "Lý do"],
    rows: [
      {
        cells: ["Web server stateless, container, CI/CD", "Hợp", "Mất một instance thì load balancer chuyển request sang instance khác."],
        why: "AWS liệt kê big data, containerized workload, CI/CD, stateless web server, HPC và rendering là loại hợp Spot (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html).",
      },
      {
        cells: ["Batch job có checkpoint", "Hợp", "Bị thu hồi thì chạy lại từ checkpoint gần nhất."],
        why: "AWS khuyên dùng EventBridge rule bắt cảnh báo rồi kích hoạt checkpoint tiến độ của workload (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html).",
      },
      {
        cells: ["Database, node stateful", "Không hợp", "Mất node là mất dữ liệu hoặc phải rebuild replica tốn thời gian."],
        why: "AWS ghi Spot không hợp workload cứng nhắc, stateful, không chịu lỗi hoặc gắn chặt giữa các node (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html).",
      },
      {
        cells: ["Workload cần đủ capacity mọi lúc", "Không hợp", "Spot có thể thiếu capacity cùng lúc ở cả pool."],
        why: "AWS không khuyên dùng Spot cho workload không chịu được những lúc thiếu target capacity, và không khuyên failover sang On-Demand để bù (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html).",
      },
    ],
  },
  sections: [
    {
      title: "Tín hiệu báo trước khi bị thu hồi",
      intro: "Hai nhà cung cấp lớn đều báo trước, nhưng thời gian và cách nhận khác nhau. Mọi tín hiệu đều là best effort.",
      table: {
        head: ["Tín hiệu", "Đến lúc nào", "Nhận ở đâu", "Nên làm"],
        rows: [
          {
            cells: ["AWS rebalance recommendation", "Có thể sớm hơn cảnh báo hai phút, hoặc đến cùng lúc.", "EventBridge và metadata `events/recommendations/rebalance`.", "Ngừng nhận việc mới, chạy instance thay thế trước."],
            why: "Tín hiệu báo instance có rủi ro bị thu hồi cao hơn; EC2 không phải lúc nào cũng gửi được nó trước cảnh báo hai phút (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/rebalance-recommendations.html). Event có `detail-type` là `EC2 Instance Rebalance Recommendation`.",
          },
          {
            cells: ["AWS interruption notice", "Hai phút trước khi stop hoặc terminate.", "EventBridge và metadata `spot/instance-action`.", "Drain, lưu checkpoint, deregister khỏi load balancer."],
            why: "`instance-action` chứa hành động và thời điểm dự kiến; chưa bị đánh dấu thì trả HTTP 404. AWS khuyên kiểm mỗi 5 giây. Chọn hibernate thì không có cảnh báo hai phút vì hibernate bắt đầu ngay (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html).",
          },
          {
            cells: ["GCP preemption notice", "Mặc định 0 giây; đặt được 120 giây khi tạo VM.", "Metadata `preempted`, rồi tín hiệu ACPI G2 Soft Off chạy shutdown script.", "Lưu trạng thái trong shutdown period."],
            why: "Shutdown period của Spot VM là best effort và tối đa 30 giây. Google khuyên đặt notice 120 giây nếu cần hơn 30 giây để xử lý (https://docs.cloud.google.com/compute/docs/instances/spot).",
          },
        ],
      },
    },
    {
      title: "Xử lý một lần bị thu hồi",
      flow: true,
      points: [
        {
          t: "**Bắt tín hiệu** — EventBridge rule hoặc agent trên máy poll metadata.",
          why: "Event cảnh báo có `detail-type` là `EC2 Spot Instance Interruption Warning`, `instance-action` là `hibernate`, `stop` hoặc `terminate` (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html).",
        },
        {
          t: "**Ngừng nhận việc mới** — rút khỏi load balancer, cordon node, dừng lấy message.",
          why: "AWS gợi ý ngừng xếp việc mới lên instance nhưng vẫn để việc đang chạy làm xong (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/rebalance-recommendations.html). Xem Graceful shutdown: drain traffic.",
        },
        {
          t: "**Lưu tiến độ** — checkpoint ra storage ngoài, đẩy log lên, trả message chưa xong.",
          why: "Ví dụ trong tài liệu AWS: upload log lên S3, tắt SQS worker, gỡ khỏi DNS, lưu công việc để chạy tiếp sau (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/rebalance-recommendations.html). Xem Graceful shutdown: worker & consumer.",
        },
        {
          t: "**Fleet thay instance** — Auto Scaling group hoặc EC2 Fleet giữ target capacity.",
          why: "Bật Capacity Rebalancing thì Auto Scaling group, EC2 Fleet tự chạy Spot thay thế ngay khi có rebalance recommendation (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/rebalance-recommendations.html).",
        },
        {
          t: "**Instance dừng theo interruption behavior** — mặc định là terminate.",
          why: "Có thể chọn stop hoặc hibernate; stop cần Spot request kiểu `persistent` (EC2 Fleet: `maintain`), EC2 tự start lại khi có capacity cùng AZ và instance type (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/interruption-behavior.html).",
        },
      ],
    },
    {
      title: "Giảm số lần bị thu hồi",
      points: [
        { t: "**Trải qua nhiều capacity pool**: pool là một cặp instance type và AZ.", why: "AWS gợi ý linh hoạt ít nhất 10 instance type cho mỗi workload và bật mọi AZ trong VPC. Chỉ scale ngang được thì thêm cả thế hệ cũ vì On-Demand ít tranh (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html)." },
        { t: "**Dùng allocation strategy `price-capacity-optimized`** cho Auto Scaling group hoặc EC2 Fleet.", why: "Chiến lược này lấy instance từ pool còn nhiều capacity nhất trong số pool giá thấp, nên giảm khả năng bị thu hồi (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html)." },
        { t: "**Chọn theo thuộc tính** như vCPU, memory thay vì liệt kê tay từng instance type.", why: "Attribute-based instance type selection tự dùng cả instance type mới ra. Spot placement score chấm 1 tới 10 cho từng region hoặc AZ, nhưng chỉ đúng tại thời điểm hỏi (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html)." },
        { t: "**Không đặt maximum price** trừ khi thật cần.", why: "Đặt maximum price làm instance bị thu hồi thường hơn so với không đặt (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-interruptions.html)." },
      ],
    },
    {
      title: "Spot trên Kubernetes",
      points: [
        { t: "**Karpenter xử lý interruption** khi cấu hình `--interruption-queue` trỏ tới một SQS queue.", why: "EventBridge rule chuyển event vào queue; nhận cảnh báo Spot thì Karpenter taint, drain, terminate node và chạy node thay thế song song (https://karpenter.sh/docs/concepts/disruption/)." },
        { t: "**Karpenter không drain theo rebalance recommendation**, chỉ phát Kubernetes event.", why: "Cần drain sớm hơn thì tài liệu Karpenter gợi ý AWS Node Termination Handler, nhưng cảnh báo nó làm node churn nhiều hơn (https://karpenter.sh/docs/concepts/disruption/)." },
        { t: "**Đặt PodDisruptionBudget và nhiều replica** để drain một node không làm mất cả service.", why: "Hai phút đủ để drain pod stateless nhưng không đủ cho pod cần dời nhiều dữ liệu. Đây là suy luận từ thời gian cảnh báo. Xem Chạy ổn định trên Kubernetes." },
      ],
    },
  ],
  tips: [
    { t: "Phỏng vấn: tối ưu chi phí compute thì tách tầng stateless, batch lên Spot, giữ tầng stateful ở On-Demand.", why: "Nói luôn cách xử lý cảnh báo hai phút và trải nhiều instance type, vì đó là chỗ người hỏi kiểm bạn hiểu rủi ro." },
  ],
  cards: [
    ["AWS báo trước bao lâu khi thu hồi Spot?", "Interruption notice hai phút trước stop hoặc terminate; rebalance recommendation có thể đến sớm hơn. Hibernate không có cảnh báo hai phút."],
    ["Vì sao không failover Spot sang On-Demand khi thiếu capacity?", "AWS không khuyên: nó có thể đẩy Spot khác bị thu hồi, và cặp instance type, AZ đó có thể cũng thiếu On-Demand."],
    ["Capacity pool là gì?", "Tập instance dư cùng instance type và cùng AZ; trải yêu cầu qua nhiều pool giảm rủi ro bị thu hồi cùng lúc."],
  ],
});
