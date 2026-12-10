BK.sim({
  id: "asg-lifecycle",
  title: "Vòng đời instance trong ASG: lifecycle hook khi scale out, health check hỏng, scale in",
  topics: ["ec2-auto-scaling"],
  scenario: "ASG `min 2, desired 4, max 10` theo target tracking CPU 50%; xem một instance mới qua `Pending:Wait`, một instance hỏng bị thay, và một lần scale in qua `Terminating:Wait`.",
  context: "Có launch hook thì instance đi `Pending` → `Pending:Wait` → `Pending:Proceed` → `InService`. Có termination hook thì `Terminating` → `Terminating:Wait` → `Terminating:Proceed` → `Terminated` (https://docs.aws.amazon.com/autoscaling/ec2/userguide/ec2-auto-scaling-lifecycle.html). Hook chờ mặc định 1 giờ, kết thúc bằng `complete-lifecycle-action` với kết quả `CONTINUE` hoặc `ABANDON` (https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html).",
  nodes: [
    { id: "cw", x: 110, y: 60, label: "CloudWatch alarm", w: 150, s: "CPU trung bình" },
    { id: "asg", x: 400, y: 60, label: "Auto Scaling group", w: 170, s: "desired 4" },
    { id: "new", x: 690, y: 60, label: "Instance mới", s: "chưa có" },
    { id: "hook", x: 110, y: 250, label: "Script của hook", w: 150, s: "bootstrap, lấy log" },
    { id: "tg", x: 400, y: 250, label: "Target group ALB", w: 160, s: "ELB health check bật" },
    { id: "i3", x: 690, y: 250, label: "Instance i-3", s: "InService" },
  ],
  h: 320,
  variants: [
    {
      name: "Scale out có launch hook",
      steps: [
        {
          note: "CPU trung bình vượt 50%, alarm do target tracking tạo báo ASG, và `desired` tăng từ 4 lên 5.",
          msgs: [["cw", "asg", "CPU > 50%", "warn"]],
          set: { cw: "CPU 72%", asg: "desired 5" },
          detail: "Target tracking tự tạo và quản lý CloudWatch alarm; scale out nhanh, scale in từ từ (https://docs.aws.amazon.com/autoscaling/ec2/userguide/as-scaling-target-tracking.html).",
        },
        {
          note: "ASG launch instance từ launch template; launch hook giữ nó ở `Pending:Wait`.",
          msgs: [["asg", "new", "launch từ template"], ["asg", "hook", "EC2_INSTANCE_LAUNCHING"]],
          set: { new: "Pending:Wait" },
          detail: "Trong lúc chờ, instance chưa vào target group nên chưa nhận traffic. Instance được tính tiền ngay từ lúc launch.",
        },
        {
          note: "Script cài xong app rồi gọi `complete-lifecycle-action` với `CONTINUE`.",
          msgs: [["hook", "new", "cài app, nạp config"], ["hook", "asg", "complete-lifecycle-action CONTINUE", "ok"]],
          set: { new: "Pending:Proceed" },
          detail: "Kết quả `ABANDON` ở hook launch nghĩa là khởi tạo hỏng: ASG tắt và thay instance. Nếu hook thất bại liên tục, ASG giới hạn tốc độ launch instance mới (https://docs.aws.amazon.com/autoscaling/ec2/userguide/lifecycle-hooks.html).",
        },
        {
          note: "ASG đăng ký instance vào target group rồi chuyển sang `InService`; grace period và warmup bắt đầu.",
          msgs: [["asg", "tg", "register instance mới"], ["tg", "new", "health check"], ["new", "tg", "200", "ok"]],
          set: { new: "InService", asg: "desired 5 · đủ 5" },
          good: ["new"],
          detail: "Có launch hook thì health check grace period (khoảng thời gian ASG chưa xét kết quả health check) bắt đầu tính từ lúc instance tới `InService`. Instance chỉ được tính vào metric gộp của nhóm khi đã `InService` và hết warmup.",
          lesson: "Launch hook giữ instance ngoài target group tới khi bootstrap xong, nên LB không gửi request tới máy chưa sẵn sàng.",
        },
      ],
    },
    {
      name: "Health check hỏng",
      steps: [
        {
          note: "App trên `i-3` treo; ELB health check thất bại và ASG đánh dấu `i-3` là `Unhealthy`.",
          msgs: [["tg", "i3", "health check", "err"], ["tg", "asg", "i-3 unhealthy", "err"]],
          set: { i3: "Unhealthy" },
          bad: ["i3"],
          detail: "Mặc định ASG bỏ qua kết quả health check của ELB; không bật thì app treo mà máy còn chạy sẽ không bị thay (https://docs.aws.amazon.com/autoscaling/ec2/userguide/health-checks-overview.html).",
        },
        {
          note: "ASG rút `i-3` khỏi target group và termination hook giữ nó ở `Terminating:Wait`.",
          msgs: [["asg", "tg", "deregister i-3"], ["asg", "hook", "EC2_INSTANCE_TERMINATING"]],
          set: { i3: "Terminating:Wait" },
          detail: "Request mới đi sang instance khác; kết nối đang có được chạy tiếp tới hết deregistration delay.",
        },
        {
          note: "Script lấy log của `i-3` rồi gọi `complete-lifecycle-action`, và instance bị tắt.",
          msgs: [["hook", "i3", "tải log"], ["hook", "asg", "complete-lifecycle-action CONTINUE"]],
          set: { i3: "Terminated" },
          detail: "Mặc định termination hook chỉ là best-effort: hết thời gian chờ hay `ABANDON` thì instance vẫn bị tắt ngay. Muốn giữ lại instance khi `ABANDON` thì phải cấu hình thêm instance lifecycle policy (https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-lifecycle-policy.html).",
        },
        {
          note: "ASG launch một instance thay thế để giữ `desired` 4.",
          msgs: [["asg", "new", "launch thay thế"], ["asg", "tg", "register instance mới"]],
          set: { new: "InService", asg: "desired 4 · đủ 4" },
          good: ["new"],
          lesson: "ASG giữ số máy khoẻ bằng cách thay instance hỏng theo launch template, nên máy không chứa state nào cần giữ lại.",
        },
      ],
    },
    {
      name: "Scale in có termination hook",
      steps: [
        {
          note: "CPU giảm dưới đích, `desired` hạ từ 4 xuống 3 và termination policy chọn `i-3`.",
          msgs: [["cw", "asg", "CPU < 50%"]],
          set: { cw: "CPU 21%", asg: "desired 3" },
          detail: "Có nhiều policy thì scale in chỉ xảy ra khi mọi policy đồng ý. Instance đã vào `Terminating` thì không đưa lại vào service được.",
        },
        {
          note: "ASG rút `i-3` khỏi target group; termination hook giữ nó ở `Terminating:Wait`.",
          msgs: [["asg", "tg", "deregister i-3"], ["asg", "hook", "EC2_INSTANCE_TERMINATING"]],
          set: { i3: "Terminating:Wait" },
        },
        {
          note: "Script rút việc dở và lấy log, báo `CONTINUE`, rồi `i-3` sang `Terminated`.",
          msgs: [["hook", "i3", "rút việc dở, tải log"], ["hook", "asg", "complete-lifecycle-action CONTINUE", "ok"]],
          set: { i3: "Terminated", asg: "desired 3 · đủ 3" },
          detail: "Ở hook terminate, cả `CONTINUE` lẫn `ABANDON` đều cho instance tắt; `ABANDON` bỏ luôn các hook còn lại. Spot bị thu hồi thì hook không giữ được instance.",
          lesson: "Termination hook cho thời gian dọn dẹp nhưng mặc định không giữ được máy, nên việc dở phải chịu được việc instance mất bất cứ lúc nào.",
        },
      ],
    },
  ],
});
