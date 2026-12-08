BK.topic({
  id: "ec2-auto-scaling",
  track: "cloud",
  section: "cloud-aws",
  title: "EC2 Auto Scaling Group",
  goal: "Giữ đúng số EC2 khoẻ, scale theo tải và thay AMI cuốn chiếu bằng Auto Scaling group",
  needs: ["horizontal-scaling", "lb-health-checks"],
  tldr: {
    t: "**Auto Scaling group** (ASG) giữ đúng `desired` EC2 trong khoảng `min`–`max`, rải đều các AZ. Instance hỏng health check thì bị thay; **scaling policy** đổi `desired` theo metric.",
    why: "Instance thay thế được tạo theo cấu hình hiện tại của ASG và **launch template** (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-health-checks.html). Không có policy thì ASG chỉ giữ cố định `desired` và thay instance hỏng (https://docs.aws.amazon.com/autoscaling/ec2/userguide/scaling-overview.html).",
  },
  story: {
    problem: "Một EC2 chết lúc 3 giờ sáng, không ai thay; giờ cao điểm thì phải tự bật thêm máy bằng tay.",
    idea: "Khai báo khuôn instance và số lượng mong muốn, để ASG tự thay máy hỏng và co giãn theo metric.",
    tradeoff: "Instance có thể bị thay bất cứ lúc nào nên state phải ra ngoài máy; boot chậm thì scale-out trễ.",
  },
  diagrams: [
    {
      src: "content/svg/ec2-auto-scaling-lifecycle.svg",
      caption: "Năm bước trong vòng đời một instance của ASG, từ launch qua lifecycle hook và InService tới Terminating:Wait, và instance hỏng được thay để giữ desired.",
      source: "https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html",
    },
  ],
  sections: [
    {
      title: "Cách đổi số instance",
      table: {
        head: ["Cách", "Đổi `desired` khi nào", "Hợp với"],
        rows: [
          {
            cells: ["Cố định", "Không đổi; chỉ thay instance hỏng", "Service cần đúng N máy, không theo tải."],
            why: "Đây là mặc định khi ASG không gắn policy hay lịch nào (https://docs.aws.amazon.com/autoscaling/ec2/userguide/scaling-overview.html).",
          },
          {
            cells: ["Scheduled", "Theo ngày giờ đã đặt", "Tải đổi theo lịch biết trước."],
            why: "AWS mô tả scheduled scaling là hành động scale chạy theo ngày giờ, dùng khi biết chính xác lúc cần tăng giảm (https://docs.aws.amazon.com/autoscaling/ec2/userguide/scaling-overview.html).",
          },
          {
            cells: ["Target tracking", "Giữ metric quanh giá trị đích, ví dụ CPU 50%", "Mặc định cho tải không đoán trước."],
            why: "ASG tự tạo và quản lý CloudWatch alarm; scale-out nhanh, scale-in từ từ để ưu tiên availability (https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html). Có nhiều policy thì scale-out khi một policy cần, scale-in chỉ khi mọi policy đồng ý.",
          },
          {
            cells: ["Step scaling", "Thêm bớt theo bậc khi alarm vượt ngưỡng", "Cần kiểm soát kỹ hơn target tracking."],
            why: "Bạn tự tạo CloudWatch alarm và bậc điều chỉnh theo độ vượt ngưỡng, ví dụ 60% thêm 10 máy, 85% thêm 40 máy (https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-simple-step.html). Chừa khoảng cách giữa ngưỡng scale-out và scale-in để tránh flapping.",
          },
          {
            cells: ["Predictive", "Tăng trước theo mẫu ngày hoặc tuần đã học", "Tải có chu kỳ và app boot lâu."],
            why: "Predictive dự báo từ dữ liệu tải quá khứ rồi thêm capacity trước giờ cao điểm (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-predictive-scaling.html). AWS gợi ý kết hợp predictive (chủ động) với dynamic scaling (phản ứng) (https://docs.aws.amazon.com/autoscaling/ec2/userguide/scaling-overview.html).",
          },
        ],
      },
      points: [
        {
          t: "**Metric tỉ lệ theo instance** — dùng `ALBRequestCountPerTarget`, không dùng tổng `RequestCount` hay latency.",
          why: "Tổng request của LB không đổi khi thêm instance, latency không giảm tỉ lệ (https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html). Với hàng đợi SQS, dùng metric tự tính số message trên mỗi instance.",
        },
      ],
    },
    {
      title: "Vòng đời một instance",
      flow: true,
      points: [
        {
          t: "**Launch** — ASG tạo EC2 từ launch template trong AZ đang thiếu.",
          why: "ASG cân số instance đều giữa các AZ đã khai báo, để mất một AZ không mất cả nhóm (https://docs.aws.amazon.com/autoscaling/ec2/userguide/what-is-amazon-ec2-auto-scaling.html).",
        },
        {
          t: "**Chờ khởi tạo** — launch lifecycle hook giữ instance ở trạng thái chờ tới khi script báo xong.",
          why: "Script gọi `complete-lifecycle-action` để đi tiếp. Heartbeat timeout mặc định 1 giờ; tối đa 48 giờ hoặc 100 lần heartbeat timeout, lấy số nhỏ hơn (https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html). Kết quả `ABANDON` thì instance bị thay.",
        },
        {
          t: "**Đăng ký rồi InService** — instance vào target group của LB, sang `InService`; grace period và warmup bắt đầu.",
          why: "Grace period hoãn việc thay instance khi health check của LB chưa qua. Mặc định 300 giây trên console, 0 giây qua CLI hay SDK (https://docs.aws.amazon.com/autoscaling/ec2/userguide/health-check-grace-period.html). Warmup hoãn việc tính metric của instance mới.",
        },
        {
          t: "**Health check định kỳ** — hỏng thì ASG đánh dấu `Unhealthy` và thay bằng instance mới.",
          why: "Instance rời trạng thái `running` bị thay ngay. Lỗi khác thì ASG thay tối đa 10% `desired` mỗi lượt, để health check cấu hình sai không xoá cả nhóm (https://docs.aws.amazon.com/autoscaling/ec2/userguide/health-checks-overview.html).",
        },
        {
          t: "**Terminate** — termination hook cho thời gian lấy log, rút việc dở trước khi tắt.",
          why: "Termination hook chỉ là best-effort: hết giờ hay `ABANDON` thì instance vẫn bị tắt (https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html). Nếu LB bật deregistration delay, ASG chờ request đang chạy xong rồi mới tắt instance hỏng.",
        },
      ],
    },
    {
      title: "Health check",
      table: {
        head: ["Loại", "Kiểm gì", "Bật"],
        rows: [
          {
            cells: ["EC2 status check", "Instance còn `running`, phần cứng và OS không hỏng", "Luôn bật, không tắt được."],
            why: "ASG chịu được status check hỏng thoáng qua: chờ vài phút cho AWS tự sửa trước khi đánh dấu `Unhealthy` (https://docs.aws.amazon.com/autoscaling/ec2/userguide/health-checks-overview.html).",
          },
          {
            cells: ["ELB health check", "Load balancer thấy app trả lời đúng", "Phải tự bật cho ASG."],
            why: "Mặc định ASG bỏ qua kết quả health check của ELB (https://docs.aws.amazon.com/autoscaling/ec2/userguide/health-checks-overview.html). Không bật thì app treo mà máy còn chạy sẽ không bao giờ bị thay.",
          },
          {
            cells: ["Custom health check", "Điều kiện riêng của app, gửi qua `set-instance-health`", "Tự gọi API."],
            why: "Dùng khi app có tín hiệu hỏng mà LB không thấy, ví dụ worker không đứng sau LB (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-health-checks.html).",
          },
        ],
      },
    },
    {
      title: "Đổi AMI và dùng Spot",
      points: [
        {
          t: "**Instance refresh** thay instance cuốn chiếu theo launch template mới, giữ `MinHealthyPercentage` (mặc định 90%).",
          why: "Mức 90% là mặc định khi ASG không có instance maintenance policy. Có checkpoint để dừng kiểm tra giữa chừng, alarm CloudWatch để dừng khi lỗi, và auto rollback; ba thứ này mặc định tắt (https://docs.aws.amazon.com/autoscaling/ec2/userguide/understand-instance-refresh-default-values.html).",
        },
        {
          t: "**Warm pool** giữ sẵn instance đã khởi tạo ở trạng thái dừng để scale-out nhanh khi boot lâu.",
          why: "Instance có thể ở `Stopped`, `Hibernated` hoặc `Running`; hết warm pool thì quay về cold start. Warm pool không dùng được với Spot trong mixed instances group (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-warm-pools.html).",
        },
        {
          t: "**Spot** có thể bị thu hồi sau thông báo 2 phút; lifecycle hook không giữ được instance đó.",
          why: "Bật Capacity Rebalancing để ASG thay sớm instance Spot có rủi ro bị thu hồi cao (https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html). Một ASG trộn được nhiều instance type, cả Spot lẫn On-Demand (https://docs.aws.amazon.com/autoscaling/ec2/userguide/what-is-amazon-ec2-auto-scaling.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Nói về ASG thì nói đủ bộ: launch template, ELB health check đã bật, target tracking, warmup, lifecycle hook.",
      why: "Default instance warmup mặc định không bật, AWS gợi ý bắt đầu với 300 giây rồi chỉnh (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-default-instance-warmup.html). Thiếu warmup thì metric lúc khởi động làm policy scale lệch.",
    },
  ],
  cards: [
    [
      "App treo trả 500 nhưng ASG không thay instance. Vì sao?",
      "ASG mặc định chỉ dùng EC2 status check; máy còn running nên coi là khoẻ. Phải bật ELB health check cho ASG.",
    ],
    [
      "Vì sao không target tracking theo tổng `RequestCount` của load balancer?",
      "Tổng request không giảm khi thêm instance nên policy không hội tụ. Dùng `ALBRequestCountPerTarget`, metric tính trên mỗi instance.",
    ],
    [
      "Vì sao dùng launch lifecycle hook thay vì grace period dài?",
      "Grace period chỉ hoãn việc thay instance. Hook giữ instance ngoài `InService` tới khi bootstrap xong, nên có hook thì grace period đặt 0 được.",
    ],
  ],
});
