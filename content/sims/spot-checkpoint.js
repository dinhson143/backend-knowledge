BK.sim({
  id: "spot-checkpoint",
  title: "Spot bị thu hồi: bắt cảnh báo hai phút, checkpoint lên S3, chạy tiếp ở instance khác",
  topics: ["spot-interruption"],
  scenario: "Batch job đã chạy sáu giờ trên Spot instance `i-1` thì EC2 thu hồi instance; so worker có checkpoint với worker không checkpoint.",
  context: "EC2 có thể thu hồi Spot Instance với cảnh báo hai phút, gửi qua EventBridge (`EC2 Spot Instance Interruption Warning`) và metadata `spot/instance-action` (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html). AWS khuyên dùng cảnh báo để checkpoint tiến độ của workload (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html).",
  nodes: [
    { id: "ec2", x: 100, y: 60, label: "EC2", s: "capacity Spot" },
    { id: "sig", x: 470, y: 60, label: "EventBridge / metadata", w: 180 },
    { id: "asg", x: 700, y: 60, label: "Auto Scaling group", w: 160, s: "giữ 1 instance" },
    { id: "w1", x: 100, y: 240, label: "Worker i-1 (Spot)", w: 150, s: "job: giờ thứ 6" },
    { id: "s3", x: 470, y: 240, label: "S3", s: "chưa có checkpoint" },
    { id: "w2", x: 700, y: 240, label: "Worker i-2", s: "chưa chạy" },
  ],
  h: 300,
  variants: [
    {
      name: "Có checkpoint",
      steps: [
        {
          note: "EC2 đánh dấu `i-1` sẽ bị thu hồi và phát cảnh báo **hai phút**.",
          msgs: [["ec2", "sig", "Interruption Warning: terminate"]],
          set: { sig: "instance-action: terminate", ec2: "thu hồi i-1 sau 2 phút" },
          detail: "Trước đó có thể đã có rebalance recommendation, nhưng EC2 không phải lúc nào cũng gửi được nó trước cảnh báo hai phút; cả hai tín hiệu đều chỉ là best effort (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/rebalance-recommendations.html).",
        },
        {
          note: "Worker poll metadata thấy `instance-action` và **ngừng nhận việc mới**.",
          msgs: [["w1", "sig", "GET spot/instance-action"], ["sig", "w1", "terminate", "warn"]],
          set: { w1: "ngừng nhận việc" },
          detail: "Khi EC2 chưa định stop hay terminate instance, mục `instance-action` không tồn tại và lời gọi nhận HTTP 404. AWS khuyên kiểm mỗi 5 giây để không bỏ lỡ phần lớn hai phút (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html).",
        },
        {
          note: "Worker **checkpoint** tiến độ job lên S3 trước khi hết hai phút.",
          msgs: [["w1", "s3", "PUT checkpoint giờ 6", "ok"]],
          set: { s3: "checkpoint: giờ thứ 6" },
          good: ["s3"],
          detail: "Ví dụ của AWS: upload log lên S3, tắt các worker đọc message từ SQS, lưu công việc ra bộ lưu trữ ngoài để chạy tiếp sau (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/rebalance-recommendations.html).",
        },
        {
          note: "EC2 terminate `i-1`; Auto Scaling group chạy `i-2` để giữ target capacity.",
          msgs: [["ec2", "w1", "terminate", "err"], ["asg", "w2", "launch i-2"]],
          set: { w1: "đã terminate", w2: "đang khởi động" },
          bad: ["w1"],
          detail: "Interruption behavior mặc định là terminate; muốn stop hay hibernate thì phải cấu hình riêng, và với hibernate thì không có hai phút cảnh báo vì instance hibernate ngay (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-instance-termination-notices.html).",
        },
        {
          note: "`i-2` đọc checkpoint từ S3 và chạy tiếp từ giờ thứ 6.",
          msgs: [["w2", "s3", "GET checkpoint"], ["s3", "w2", "giờ thứ 6", "ok"]],
          set: { w2: "job: chạy tiếp từ giờ 6" },
          good: ["w2", "s3"],
          lesson: "Coi mỗi Spot instance là thứ sẽ mất và lưu tiến độ ra ngoài trong hai phút cảnh báo, thì bị thu hồi chỉ tốn thời gian khởi động instance mới.",
        },
      ],
    },
    {
      name: "Không checkpoint",
      steps: [
        {
          note: "EC2 phát cảnh báo hai phút, nhưng worker không bắt tín hiệu nào.",
          msgs: [["ec2", "sig", "Interruption Warning: terminate"]],
          set: { sig: "instance-action: terminate", ec2: "thu hồi i-1 sau 2 phút" },
        },
        {
          note: "Hết hai phút, EC2 terminate `i-1` khi tiến độ job vẫn chỉ nằm trên instance.",
          msgs: [["ec2", "w1", "terminate", "err"]],
          set: { w1: "đã terminate · mất tiến độ" },
          bad: ["w1"],
          detail: "Spot không đảm bảo giữ instance đủ lâu để xong việc (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/spot-best-practices.html).",
        },
        {
          note: "Auto Scaling group chạy `i-2`, nhưng S3 không có checkpoint nên job chạy lại từ đầu.",
          msgs: [["asg", "w2", "launch i-2"], ["w2", "s3", "GET checkpoint"], ["s3", "w2", "không có", "err"]],
          set: { w2: "job: chạy lại từ giờ 0" },
          bad: ["w2", "s3"],
          lesson: "Fleet tự thay instance nhưng không thay được tiến độ; việc dài hơn hai phút mà không checkpoint thì mỗi lần thu hồi mất trọn phần đã làm.",
        },
      ],
    },
  ],
});
