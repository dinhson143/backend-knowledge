BK.topic({
  id: "cost-awareness",
  track: "sd",
  section: "sd-core",
  title: "Cloud Cost Awareness & FinOps",
  goal: "Gắn chi phí cloud vào team và service, đo unit cost và bắt chi phí bất thường sớm",
  needs: ["capacity-planning", "k8s-rightsizing"],
  tldr: {
    t: "**FinOps**: team tạo chi phí cloud thì thấy và chịu trách nhiệm cho nó. Gắn chi phí vào service bằng **tag**, theo dõi **unit cost** thay vì tổng, và alert khi chi phí bất thường.",
    why: "\"Everyone takes ownership for their technology usage\" là một trong sáu nguyên tắc FinOps (https://www.finops.org/framework/principles/). AWS Well-Architected đặt mục tiêu giảm chi phí trên mỗi kết quả kinh doanh theo thời gian, không chỉ giảm tổng (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/cost_govern_usage_goal_target.html).",
  },
  story: {
    problem: "Hoá đơn cloud tăng gấp đôi nhưng không ai biết service nào gây ra, vì nửa tài nguyên không có tag.",
    idea: "Tag mọi tài nguyên theo team và service, báo chi phí cho từng team, so chi phí với số giao dịch phục vụ.",
    tradeoff: "Tag, chia chi phí dùng chung và báo cáo đều tốn công duy trì; con số luôn trễ vài giờ tới một ngày.",
  },
  diagrams: [
    {
      src: "content/svg/cost-awareness-loop.svg",
      caption: "Vòng chi phí của một service: gắn và kích hoạt tag, chia phần dùng chung, showback cho team, đo unit cost, alert khi bất thường.",
      source: "https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-alloc-tags.html",
    },
  ],
  sections: [
    {
      title: "Vòng chi phí của một service",
      intro: "Sáu bước đưa một dòng trên hoá đơn về đúng team và biến nó thành việc cần làm. Thiếu bước đầu thì các bước sau không có dữ liệu.",
      flow: true,
      points: [
        {
          t: "**Gắn tag lúc tạo tài nguyên** — key cố định như team, service, môi trường, không chứa thông tin nhạy cảm.",
          why: "Tag là cặp key và value; mỗi key chỉ có một value trên một tài nguyên. AWS khuyên không đặt thông tin nhạy cảm vào tag (https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-alloc-tags.html). Tag gắn từ IaC thì tài nguyên mới không bị sót.",
        },
        {
          t: "**Kích hoạt cost allocation tag** — tag chưa kích hoạt không hiện trong báo cáo chi phí.",
          why: "Tag do AWS tạo và tag do user tạo đều phải kích hoạt riêng, và có thể mất tới 24 giờ mới hiện. Backfill áp trạng thái kích hoạt cho tối đa 12 tháng trước, nhưng chỉ cho tháng mà tài nguyên đã mang tag (https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-alloc-tags.html, https://docs.aws.amazon.com/awsaccountbilling/latest/aboutv2/cost-allocation-backfill.html).",
        },
        {
          t: "**Chia chi phí dùng chung** — cluster, NAT gateway, bucket chung được chia theo mức dùng của từng workload.",
          why: "Split cost allocation data chia chi phí EC2 cho pod EKS hoặc task ECS theo tỉ lệ CPU và memory chúng dùng, và tự tạo tag như `aws:eks:namespace` (https://docs.aws.amazon.com/cur/latest/userguide/split-cost-allocation-data.html). Xem Rightsizing Pod trên Kubernetes.",
        },
        {
          t: "**Showback cho từng team** — mỗi team thấy chi phí trong phạm vi của mình.",
          why: "FinOps Foundation coi showback là phần bắt buộc của mọi FinOps practice. Chargeback, tức ghi chi phí vào ngân sách chính thức của team, khác ở mức hình thức và tuỳ chính sách kế toán (https://www.finops.org/framework/capabilities/invoicing-chargeback/).",
        },
        {
          t: "**Đo unit cost** — chi phí chia cho số giao dịch, user hoặc request phục vụ được.",
          why: "AWS khuyên đặt chi phí cạnh chỉ số kinh doanh, vì chỉ số hạ tầng không cho biết hệ thống tạo ra bao nhiêu giá trị (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/cost_govern_usage_goal_target.html). Tổng chi phí tăng theo tăng trưởng vẫn có thể là tốt.",
        },
        {
          t: "**Alert khi chi phí bất thường** — anomaly detection theo service, account hoặc tag, gửi về kênh của team.",
          why: "AWS Cost Anomaly Detection học mùa vụ theo tuần, tháng để giảm báo động giả và xếp nguyên nhân theo service, account, Region, usage type (https://docs.aws.amazon.com/cost-management/latest/userguide/manage-ad.html).",
        },
      ],
    },
    {
      title: "Tín hiệu chi phí cần theo dõi",
      table: {
        head: ["Tín hiệu", "Trả lời câu hỏi", "Bẫy"],
        rows: [
          ["Tổng chi phí theo tag", "Team hay service nào tốn nhiều nhất?", "Tăng vì traffic tăng bị đọc nhầm là lãng phí."],
          ["Unit cost", "Mỗi giao dịch có rẻ dần không?", "Chọn đơn vị không gắn với giá trị kinh doanh."],
          {
            cells: ["Tỉ lệ chi phí chưa tag", "Bao nhiêu chi phí chưa có chủ?", "Báo cáo theo team trông đủ nhưng thiếu phần chưa tag."],
            why: "AWS đưa \"Untagged resources\" vào bảng KPI: lấy chi phí tài nguyên chưa tag trong Cost Explorer chia cho chi phí tháng (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/cost_govern_usage_goal_target.html).",
          },
          {
            cells: ["Anomaly alert", "Có gì vừa tăng bất thường không?", "Tới chậm tới 24 giờ, không thay được giới hạn cứng."],
            why: "Cost Explorer trễ tới 24 giờ nên anomaly có thể mất tới 24 giờ mới phát hiện; service mới cần 10 ngày lịch sử (https://docs.aws.amazon.com/cost-management/latest/userguide/manage-ad.html). Giới hạn cứng như max replica của autoscaling vẫn cần đặt riêng.",
          },
        ],
      },
    },
    {
      title: "Chặn chi phí trước khi phát sinh",
      intro: "Anomaly alert chỉ báo sau khi tiền đã tiêu. Hai kiểm soát dưới đây tác động trước: chặn khi sắp vượt ngưỡng, tắt tài nguyên lúc không ai dùng.",
      points: [
        {
          t: "**AWS Budgets kèm budget action** — alert theo cả chi phí dự báo; khi vượt ngưỡng thì áp policy chặn tạo tài nguyên mới hoặc dừng instance.",
          why: "Budget gửi alert cho chi tiêu thực tế (đã phát sinh) và chi tiêu dự báo (chưa phát sinh) (https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html). Budget action chạy tự động hoặc chờ người duyệt. Nó có thể áp một IAM policy hay SCP dạng deny, hoặc dừng một số instance EC2 hay RDS được chỉ định. SCP (service control policy) là policy giới hạn quyền cho cả account trong AWS Organizations (https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-controls.html). Đây không phải giới hạn cứng theo thời gian thực: dữ liệu Budgets chỉ cập nhật tối đa ba lần mỗi ngày, nên chi phí có thể vượt ngưỡng trước khi alert tới (https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html).",
        },
        {
          t: "**Tắt non-prod ngoài giờ** — dev, staging chỉ chạy khi có người dùng.",
          why: "Instance Scheduler on AWS dùng tag và Lambda để dừng rồi bật lại instance EC2 và RDS theo lịch, trên nhiều Region và account. Với instance chỉ cần trong giờ hành chính, số giờ chạy mỗi tuần giảm từ 168 xuống 50 (https://docs.aws.amazon.com/solutions/latest/instance-scheduler-on-aws/solution-overview.html). Đây là cách chủ động cho trường hợp \"môi trường test quên tắt\" ở mục tài nguyên mồ côi.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Chi phí là một NFR**: chọn service, cỡ instance, mô hình giá đều đổi unit cost của workload.",
      why: "Trụ cột cost optimization của Well-Architected có nhóm \"Cost-efficient resources\": đánh giá chi phí khi chọn service, chọn đúng loại, cỡ, số lượng tài nguyên và chọn mô hình giá (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html). Xem Spot Instance & Interruption.",
    },
    {
      t: "**Tài nguyên mồ côi** như volume, snapshot cũ, môi trường test quên tắt là nguồn lãng phí hay gặp.",
      why: "Well-Architected có mục \"Manage the lifecycle of resources\" để không tài nguyên nào chạy lâu hơn cần (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html). Tag owner và hạn dùng giúp tìm ra chúng.",
    },
    {
      t: "**Data transfer** là chi phí dễ bị bỏ sót tới lúc lên hoá đơn.",
      why: "Well-Architected đặt \"Plan for data transfer\" thành một mục riêng, cạnh mục quản lý vòng đời tài nguyên (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/welcome.html). Xem Mạng VPC và chi phí.",
    },
    {
      t: "**Telemetry cũng là chi phí**: cardinality của metric, mức log và tỉ lệ sampling trace quyết định nó.",
      why: "Đo chi phí telemetry theo service như mọi chi phí khác thì team mới thấy log debug quên tắt. Xem Observability: log, metric, trace. Xem Distributed Tracing chuyên sâu.",
    },
  ],
  tips: [
    "Bàn trade-off thiết kế thì nói chi phí bằng đơn vị: chi phí mỗi request, mỗi GB lưu, không đọc giá từ trí nhớ.",
    "Hỏi \"giảm chi phí cloud thế nào\": tag, showback, unit cost, budget, anomaly alert, tắt non-prod ngoài giờ, rightsizing, dọn tài nguyên mồ côi.",
  ],
  cards: [
    [
      "Hoá đơn tăng 30% trong quý. Đã đủ để kết luận lãng phí chưa?",
      "Chưa. So unit cost: nếu số giao dịch tăng nhanh hơn chi phí thì hệ thống đang hiệu quả hơn.",
    ],
    [
      "Vì sao tag mới gắn không hiện trong báo cáo chi phí?",
      "Cost allocation tag phải được kích hoạt, mất tới 24 giờ; tháng trước chỉ có số liệu nếu backfill và tài nguyên đã mang tag.",
    ],
    [
      "Nhiều team chung một cluster EKS. Chia chi phí thế nào?",
      "Bật split cost allocation data để chia chi phí node cho pod theo CPU và memory, rồi gom theo namespace hoặc workload.",
    ],
  ],
});
