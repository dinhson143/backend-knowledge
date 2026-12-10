BK.sim({
  id: "iam-eval",
  title: "IAM đánh giá một request: explicit deny, SCP, identity policy, permissions boundary",
  topics: ["aws-iam"],
  scenario: "Role `app-api` gọi `s3:GetObject` trên bucket `orders` cùng account; xem IAM đi qua từng lớp policy khi boundary cho phép và khi boundary thiếu action.",
  context: "IAM bắt đầu từ **mặc định từ chối**, rồi xét theo thứ tự: explicit deny ở mọi policy, RCP và SCP phải có Allow, resource-based hoặc identity-based phải Allow, rồi boundary và session policy nếu có (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html). Lớp nào nói không thì dừng ở Deny. Cùng account, một trong hai policy resource-based hoặc identity-based cho phép là đủ (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html).",
  nodes: [
    { id: "app", x: 110, y: 70, label: "Role app-api", s: "s3:GetObject" },
    { id: "s3", x: 110, y: 250, label: "Bucket orders", s: "bucket policy" },
    { id: "iam", x: 400, y: 160, label: "IAM đánh giá", w: 150, s: "mặc định: Deny" },
    { id: "scp", x: 690, y: 45, label: "SCP và RCP", s: "của OU" },
    { id: "idp", x: 690, y: 120, label: "Identity policy", s: "gắn vào role" },
    { id: "bnd", x: 690, y: 195, label: "Boundary", s: "trần quyền role" },
    { id: "ses", x: 690, y: 270, label: "Session policy", s: "không truyền" },
  ],
  h: 320,
  variants: [
    {
      name: "Được Allow",
      steps: [
        {
          note: "Role `app-api` gọi `s3:GetObject` trên `orders/42.json`; IAM bắt đầu từ kết quả mặc định là Deny.",
          msgs: [["app", "s3", "GetObject orders/42.json"], ["s3", "iam", "đánh giá request"]],
          set: { iam: "implicit deny", bnd: "cho phép s3:Get*, s3:Put*" },
          detail: "Không policy nào cho phép thì request bị từ chối, trừ root user. Đây là implicit deny: quên cấp quyền là lỗi `AccessDenied`, không có quyền ngầm nào.",
        },
        {
          note: "IAM quét mọi policy liên quan tìm câu `Deny` khớp với request, và không thấy câu nào.",
          msgs: [{ par: [["iam", "scp", "có Deny khớp?"], ["iam", "s3", "có Deny khớp?"], ["iam", "idp", "có Deny khớp?"], ["iam", "bnd", "có Deny khớp?"]] }],
          set: { iam: "không có explicit deny" },
          detail: "Một câu `Deny` khớp ở bất kỳ loại nào (SCP, RCP, resource-based, identity-based, boundary, session) là dừng ở Deny ngay. Vì vậy luật không được phá, như cấm tắt CloudTrail, viết bằng Deny.",
        },
        {
          note: "SCP của OU có câu Allow cho `s3:*`, nên guardrail tổ chức cho request đi tiếp.",
          msgs: [["iam", "scp", "có Allow?"], ["scp", "iam", "Allow s3:*", "ok"]],
          set: { scp: "Allow s3:*" },
          detail: "SCP và RCP không cấp quyền mà chỉ đặt trần; thiếu Allow ở đây là Deny. AWS tự gắn `RCPFullAWSAccess` khi bật RCP nên RCP luôn có một Allow mặc định.",
        },
        {
          note: "Identity policy của role cho `s3:GetObject` trên `orders/*`, đủ cho request cùng account.",
          msgs: [["iam", "idp", "có Allow?"], ["idp", "iam", "Allow GetObject orders/*", "ok"]],
          set: { idp: "Allow GetObject orders/*" },
          detail: "Bucket policy không cần nhắc tới `app-api`, vì cùng account chỉ cần một bên cho phép. Khác account thì cả hai phía đều phải cho phép.",
        },
        {
          note: "Boundary có `s3:Get*` và role không mang session policy, nên kết quả cuối là Allow.",
          msgs: [["iam", "bnd", "có Allow?"], ["bnd", "iam", "Allow s3:Get*", "ok"], ["iam", "s3", "Allow", "ok"], ["s3", "app", "200 + object", "ok"]],
          set: { iam: "Allow" },
          good: ["iam", "app"],
          detail: "Session policy chỉ được xét khi có truyền lúc gọi STS lấy credential tạm. Có truyền mà nó không cho phép action thì request bị từ chối.",
          lesson: "Request chỉ được Allow khi không lớp nào có Deny và mọi lớp đang áp dụng đều có câu cho phép.",
        },
      ],
    },
    {
      name: "Boundary thiếu action",
      steps: [
        {
          note: "Cùng request, nhưng boundary của role chỉ cho `s3:PutObject` và `s3:ListBucket`.",
          msgs: [["app", "s3", "GetObject orders/42.json"], ["s3", "iam", "đánh giá request"]],
          set: { iam: "implicit deny", bnd: "chỉ PutObject, ListBucket" },
          detail: "Boundary đặt trần quyền cho role; tự nó không cấp quyền nào. Dev được tạo role nhưng không vượt trần là cách dùng thường gặp.",
        },
        {
          note: "Không có explicit deny và SCP có Allow, nên request qua hai lớp đầu.",
          msgs: [{ par: [["iam", "scp", "Deny? Allow?"], ["iam", "idp", "có Deny khớp?"], ["iam", "bnd", "có Deny khớp?"]] }, ["scp", "iam", "Allow s3:*", "ok"]],
          set: { scp: "Allow s3:*" },
        },
        {
          note: "Identity policy vẫn cho `s3:GetObject` trên `orders/*`.",
          msgs: [["iam", "idp", "có Allow?"], ["idp", "iam", "Allow GetObject orders/*", "ok"]],
          set: { idp: "Allow GetObject orders/*" },
          detail: "Nhìn riêng identity policy thì tưởng request phải qua. Đây là chỗ dễ bỏ sót khi debug `AccessDenied`.",
        },
        {
          note: "Boundary không có câu nào cho `s3:GetObject`, nên IAM trả **implicit deny** và S3 báo `AccessDenied`.",
          msgs: [["iam", "bnd", "có Allow?"], ["bnd", "iam", "không có Allow", "err"], ["iam", "s3", "Deny", "err"], ["s3", "app", "AccessDenied", "err"]],
          set: { iam: "Deny ở lớp boundary" },
          bad: ["bnd", "app"],
          detail: "Quyền thực tế là giao của identity policy và boundary. Ngoại lệ: trong cùng account, bucket policy cấp thẳng cho ARN của role session (không phải ARN của role) thì không bị implicit deny của boundary chặn (https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_boundaries.html).",
          lesson: "Debug `AccessDenied` theo đúng thứ tự IAM đánh giá, vì identity policy cho phép vẫn có thể bị boundary, SCP hay session policy chặn.",
        },
      ],
    },
  ],
});
