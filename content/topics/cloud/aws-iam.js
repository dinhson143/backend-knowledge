BK.topic({
  id: "aws-iam",
  track: "cloud",
  section: "cloud-aws",
  title: "AWS IAM: Policy, Role & Least Privilege",
  goal: "Giải thích IAM cho phép hay từ chối một request và cấp quyền tối thiểu bằng role",
  needs: ["auth", "devsecops-pipeline"],
  tldr: {
    t: "IAM **mặc định từ chối**; request chỉ qua khi có policy cho phép và **không có explicit deny** nào. Người và workload nhận quyền qua **role** với credential tạm.",
    why: "Explicit deny ở bất kỳ policy nào thắng mọi allow (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html). AWS khuyến nghị người dùng đi qua federation và workload dùng role để chỉ cầm credential tạm (https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html).",
  },
  story: {
    problem: "Service chạy bằng access key admin dán trong biến môi trường: lộ một lần là kẻ tấn công điều khiển cả account.",
    idea: "Mỗi workload một role chỉ có đúng quyền cần, credential tạm tự xoay, guardrail tổ chức chặn phần còn lại.",
    tradeoff: "Policy hẹp viết và bảo trì tốn công; thiếu một action là lỗi `AccessDenied` lúc chạy.",
  },
  diagrams: [
    {
      src: "content/svg/aws-iam-evaluation.svg",
      caption: "IAM đi qua năm lớp theo thứ tự cho một request; lớp nào nói không thì dừng ở Deny, qua hết mới là Allow.",
      source: "https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html",
    },
    {
      src: "content/svg/aws-iam-assume-role.svg",
      caption: "Assume role chéo account qua bốn bước: caller xin STS, STS kiểm trust policy, trả credential tạm, caller gọi S3 chỉ bằng quyền của role.",
      source: "https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html",
    },
  ],
  sections: [
    {
      title: "Các loại policy",
      table: {
        head: ["Loại", "Gắn vào", "Làm gì"],
        rows: [
          {
            cells: ["Identity-based policy", "User, group, role", "Cho phép principal gọi action trên resource."],
            why: "Đây là permissions policy của role. Principal là thực thể gọi API: root user, IAM user hoặc role (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html).",
          },
          {
            cells: ["Resource-based policy", "Resource như S3 bucket, SQS queue, KMS key", "Cho phép principal, kể cả account khác, dùng resource này."],
            why: "Trong cùng account, quyền là hợp của identity-based và resource-based: một bên allow là đủ, trừ khi có explicit deny (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html).",
          },
          {
            cells: ["Trust policy", "Role", "Quy định ai được assume role."],
            why: "Trust policy là resource-based policy bắt buộc của role (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html). Nó trả lời ai được dùng role, còn permissions policy trả lời role làm được gì.",
          },
          {
            cells: ["Permissions boundary", "User hoặc role", "Đặt trần quyền; tự nó không cấp quyền nào."],
            why: "Quyền thực tế là giao của identity-based policy và boundary (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic.html). Dùng khi giao cho dev tự tạo role mà không vượt trần.",
          },
          {
            cells: ["SCP và RCP", "Account, OU trong AWS Organizations", "Guardrail cho principal (SCP) và resource (RCP) của cả tổ chức."],
            why: "SCP và RCP không cấp quyền; vẫn phải có identity-based hoặc resource-based policy cho phép (https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html). Cách chia account theo OU xem Multi-account AWS với Organizations.",
          },
          {
            cells: ["Session policy", "Một lần assume role", "Thu hẹp thêm quyền của phiên đó."],
            why: "Truyền khi gọi STS lấy credential tạm. Có session policy mà nó không cho phép action thì request bị từ chối (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html).",
          },
        ],
      },
    },
    {
      title: "IAM quyết định một request",
      intro: "AWS đi qua các lớp theo thứ tự; lớp nào nói Deny thì dừng ngay.",
      flow: true,
      points: [
        {
          t: "**Mặc định từ chối** — request nào cũng bị từ chối nếu không có allow, trừ root user.",
          why: "Đây là implicit deny (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html). Quên cấp quyền thì lỗi `AccessDenied`, không có quyền ngầm nào.",
        },
        {
          t: "**Tìm explicit deny** — một câu `Deny` khớp ở bất kỳ policy nào là kết quả Deny.",
          why: "AWS quét mọi loại: SCP, RCP, resource-based, identity-based, boundary, session policy. Vì vậy dùng Deny cho luật không được phá, ví dụ cấm tắt CloudTrail.",
        },
        {
          t: "**Guardrail tổ chức** — RCP và SCP áp lên request phải có câu allow.",
          why: "Không có allow trong SCP hay RCP thì Deny. AWS tự gắn `RCPFullAWSAccess` khi bật RCP, nên RCP luôn có một allow mặc định (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html).",
        },
        {
          t: "**Allow từ resource hoặc identity** — cùng account thì một trong hai cho phép là đủ.",
          why: "Trust policy của role và key policy của KMS là ngoại lệ: chúng phải tự cho phép principal. Request khác account phải được cả hai account cho phép (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic-cross-account.html).",
        },
        {
          t: "**Boundary và session policy** — nếu có, chúng cũng phải cho phép action.",
          why: "Hai lớp này chỉ thu hẹp quyền. Thiếu action trong boundary thì bị implicit deny dù identity-based policy cho phép. Ngoại lệ: resource-based policy cấp thẳng cho IAM user hoặc role session cùng account không bị implicit deny của boundary chặn (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html).",
        },
      ],
    },
    {
      title: "Assume role: đổi danh tính lấy credential tạm",
      flow: true,
      points: [
        {
          t: "**Gọi `sts:AssumeRole`** — caller cần quyền gọi action này trên ARN của role.",
          why: "Với cross-account, đây là nửa quyền ở account của caller; nửa còn lại là trust policy ở account chứa role (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html).",
        },
        {
          t: "**Trust policy kiểm caller** — principal và điều kiện như `sts:ExternalId` phải khớp.",
          why: "Trust policy không cho dùng wildcard `*` trong ARN ở phần principal (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html). Điều kiện thu hẹp thêm, ví dụ chỉ token CI của đúng repo và nhánh.",
        },
        {
          t: "**STS trả credential tạm** — access key, secret và session token, hết hạn theo `DurationSeconds`.",
          why: "`DurationSeconds` tối đa 43200 giây (12 giờ), tuỳ max session duration của role. Role chaining (dùng role này assume role khác) giới hạn phiên còn một giờ (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles.html).",
        },
        {
          t: "**Gọi API bằng quyền của role** — caller tạm bỏ quyền của mình, chỉ còn quyền của role.",
          why: "Lambda, ECS task, EC2 nhận credential tạm của role; app dùng AWS SDK tự tìm và dùng chúng (https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html). Pod trên EKS dùng Pod Identity hoặc IRSA. Xem EKS chuyên sâu.",
        },
      ],
    },
    {
      title: "Trust policy cho bên thứ ba",
      intro: "Bên ngoài assume role trong account của bạn chỉ khi gửi đúng external ID mà họ cấp riêng cho bạn.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"Version\": \"2012-10-17\",",
          "  \"Statement\": {",
          "    \"Effect\": \"Allow\",",
          ["    \"Principal\": { \"AWS\": \"arn:aws:iam::111122223333:root\" },", "Account của bên thứ ba được tin."],
          "    \"Action\": \"sts:AssumeRole\",",
          ["    \"Condition\": { \"StringEquals\": { \"sts:ExternalId\": \"12345\" } }", "Chặn confused deputy: khách khác không đặt được ID này."],
          "  }",
          "}",
        ],
      },
    },
    {
      title: "Đi tới least privilege",
      points: [
        {
          t: "**Least privilege**: chỉ cấp action cần, trên resource cụ thể, kèm điều kiện; bắt đầu rộng rồi thu hẹp dần.",
          why: "AWS managed policy dùng chung cho mọi khách nên thường rộng hơn nhu cầu; chuyển sang customer managed policy riêng khi workload ổn định (https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html).",
        },
        {
          t: "**IAM Access Analyzer** sinh policy từ hoạt động thật trong CloudTrail, rồi kiểm policy trước khi lưu.",
          why: "Nó xem role đã gọi service và action nào để đề xuất policy hẹp; phần validation có hơn 100 kiểm tra (https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html).",
        },
        {
          t: "**Last accessed information** chỉ ra role, policy, quyền lâu không dùng để gỡ.",
          why: "Quyền không dùng vẫn là bề mặt tấn công. Rà định kỳ giúp giảm số thứ phải giám sát (https://docs.aws.amazon.com/IAM/latest/UserGuide/best-practices.html).",
        },
        {
          t: "**Giới hạn `iam:PassRole`** theo ARN role cụ thể và `iam:PassedToService`.",
          why: "Ai pass được role mạnh cho Lambda hay EC2 thì gián tiếp có quyền của role đó. `PassRole` là permission, không phải API call, nên CloudTrail không ghi riêng (https://docs.aws.amazon.com/IAM/latest/UserGuide/id_roles_use_passrole.html).",
        },
        {
          t: "**Chặn confused deputy**: `sts:ExternalId` cho bên thứ ba, `aws:SourceArn` hoặc `aws:SourceAccount` khi cấp cho service principal.",
          why: "Confused deputy là bên không có quyền lừa một bên có quyền làm hộ. Bucket tin `cloudtrail.amazonaws.com` mà không có điều kiện thì nhận log từ cả account lạ (https://docs.aws.amazon.com/IAM/latest/UserGuide/confused-deputy.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi “service gọi S3 thế nào” thì trả lời: role gắn vào workload, credential tạm, policy chỉ cho đúng bucket và prefix.",
    {
      t: "Debug `AccessDenied` theo thứ tự đánh giá: explicit deny, RCP, SCP, resource policy, identity policy, boundary, session policy.",
      why: "Mỗi lớp đều có thể là chỗ chặn. Đi đúng thứ tự IAM đánh giá thì không bỏ sót lớp nào (https://docs.aws.amazon.com/IAM/latest/UserGuide/reference_policies_evaluation-logic_policy-eval-denyallow.html).",
    },
  ],
  cards: [
    [
      "Vì sao identity policy cho phép `s3:GetObject` mà request vẫn bị từ chối khi SCP của OU không cho?",
      "SCP là guardrail: không có allow trong SCP thì request bị từ chối, dù identity policy cho phép.",
    ],
    [
      "Vì sao một role cần cả trust policy lẫn permissions policy?",
      "Trust policy nói ai được assume role; permissions policy nói role làm được gì sau khi assume. Thiếu một trong hai thì không dùng được.",
    ],
    [
      "Vì sao bên thứ ba yêu cầu `sts:ExternalId` trong trust policy?",
      "Chặn confused deputy: khách khác biết ARN role của bạn cũng không gửi được ID họ cấp riêng cho bạn.",
    ],
  ],
});
