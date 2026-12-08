BK.topic({
  id: "aws-multi-account",
  track: "cloud",
  section: "cloud-aws",
  title: "Multi-account AWS với Organizations",
  goal: "Chia môi trường AWS thành nhiều account theo OU và đặt guardrail chung bằng SCP",
  needs: ["aws-iam"],
  tldr: {
    t: "**AWS account** là ranh giới cô lập: quyền, dữ liệu, quota và hoá đơn tách riêng. Organizations gom account vào **OU**, gắn **SCP** làm trần quyền; management account chỉ dùng để quản trị.",
    why: "Sự cố, cấu hình sai hay kẻ tấn công trong một account bị giữ trong account đó, không lan sang workload ở account khác (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
  },
  story: {
    problem: "Dev, staging, prod chung một account: một script dọn dẹp chạy nhầm môi trường xoá luôn bảng production.",
    idea: "Mỗi môi trường và nhóm workload một account, gom theo OU, luật chung đặt một lần ở OU.",
    tradeoff: "Thêm account nghĩa là thêm mạng nối chéo, role chéo account và tự động hoá việc tạo account.",
  },
  diagrams: [
    {
      src: "content/svg/aws-multi-account-ou-scp.svg",
      caption: "Cây OU gợi ý của AWS và đường quyền của một role trong account prod: phải được Allow ở mọi tầng SCP từ root xuống rồi mới tới IAM policy trong account.",
      source: "https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html",
    },
  ],
  sections: [
    {
      title: "Vì sao tách account",
      table: {
        head: ["Lý do", "Account cho gì"],
        rows: [
          {
            cells: ["Giới hạn blast radius", "Lỗi hay bị chiếm quyền ở một account không lan sang account khác."],
            why: "AWS gọi đây là lợi ích chính của chiến lược nhiều account: lỗi ứng dụng, cấu hình sai hay hành vi độc hại được giữ trong account (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
          },
          {
            cells: ["Kiểm soát theo môi trường", "Prod siết chặt, dev và sandbox thoáng hơn."],
            why: "Tách account thì resource và dữ liệu của mỗi môi trường mặc định đã cách nhau, không cần policy chi tiết để ngăn (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
          },
          {
            cells: ["Vành đai dữ liệu nhạy cảm", "Dữ liệu nhạy cảm nằm ở account riêng, ít người chạm tới."],
            why: "Cấp quyền ở mức account thô dễ đạt least privilege hơn quản lý quyền chi tiết trong một account rộng (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
          },
          {
            cells: ["Quota và rate limit", "Mỗi account có Service Quotas và giới hạn gọi API riêng."],
            why: "Quota và rate limit tính theo account, nên một workload ồn không ăn hết hạn mức của workload khác (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
          },
          {
            cells: ["Phân bổ chi phí", "Hoá đơn tách theo account, gộp lại ở organization."],
            why: "Account là đơn vị phân bổ chi phí mặc định của AWS; cần chi tiết hơn thì gắn cost allocation tag (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
          },
        ],
      },
    },
    {
      title: "OU gợi ý",
      table: {
        head: ["OU", "Chứa account gì"],
        rows: [
          {
            cells: ["Security", "Log Archive giữ log bất biến; Security Tooling chạy công cụ bảo mật chung."],
            why: "Security Tooling vận hành dịch vụ bảo mật, giám sát các account, tự động hoá cảnh báo và phản ứng (https://docs.aws.amazon.com/prescriptive-guidance/latest/security-reference-architecture/security-tooling.html). Log Archive nhận mọi log bảo mật, phải bất biến và chỉ truy cập qua cơ chế tự động có giám sát (https://docs.aws.amazon.com/prescriptive-guidance/latest/security-reference-architecture/log-archive.html).",
          },
          {
            cells: ["Infrastructure", "Mạng và dịch vụ hạ tầng dùng chung cho cả tổ chức."],
            why: "Danh sách OU lấy từ whitepaper của AWS; không cần tạo đủ ngay, mở rộng dần theo nhu cầu (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/recommended-ous-and-accounts.html).",
          },
          {
            cells: ["Workloads", "Account của ứng dụng, tách prod và non-prod."],
          },
          {
            cells: ["Sandbox", "Account thử nghiệm, không nối vào dữ liệu nội bộ."],
            why: "Sandbox thoáng nhất nhưng tách khỏi dịch vụ và dữ liệu của công ty; AWS vẫn khuyên đặt guardrail và ngân sách (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html).",
          },
          {
            cells: ["Policy Staging", "Account để thử SCP mới trước khi gắn cho production."],
          },
          {
            cells: ["Suspended", "Account tạm khoá vì sự cố bảo mật hay vi phạm."],
          },
        ],
      },
    },
    {
      title: "Quyền của một role đi qua các tầng SCP",
      flow: true,
      points: [
        {
          t: "**Root** gắn `FullAWSAccess` để có Allow, cộng Deny chung như cấm rời tổ chức.",
          why: "Allow phải có ở mọi tầng; gỡ `FullAWSAccess` mà không thay thì mọi account bên dưới bị chặn hết (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html).",
        },
        {
          t: "**OU Workloads** vẫn phải có Allow; Deny ở đây chặn mọi account trong nhánh.",
          why: "SCP xét từng tầng trên đường từ root tới account, nên luật đặt ở OU áp một lần cho mọi account con thay vì lặp ở từng account (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html).",
        },
        {
          t: "**OU Prod** thêm guardrail chặt hơn cho production.",
          why: "Allow ở tầng thấp không gỡ được Deny ở tầng cao, nên prod chỉ có thể chặt hơn OU cha, không thoáng hơn.",
        },
        {
          t: "**Account `orders-prod`**: IAM policy của role mới cấp quyền thật, trong trần SCP để lại.",
          why: "SCP không cấp quyền; quyền thật là giao của SCP với identity-based và resource-based policy. Management account đứng ngoài SCP nên không chạy workload ở đó (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html).",
        },
      ],
    },
    {
      title: "Guardrail bằng SCP",
      points: [
        {
          t: "**SCP không cấp quyền**; nó đặt trần cho mọi IAM user và role của member account, kể cả root user.",
          why: "Quyền thật là giao của SCP, RCP với identity-based và resource-based policy (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html). Thứ tự đánh giá đầy đủ xem AWS IAM: Policy, Role & Least Privilege.",
        },
        {
          t: "**Allow phải có ở mọi tầng** từ root qua từng OU tới account; **Deny ở một tầng** là chặn cả nhánh dưới.",
          why: "Vì vậy Organizations gắn sẵn `FullAWSAccess` vào mọi root, OU và account; gỡ nó mà không thay thì mọi account bên dưới bị chặn hết (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps_evaluation.html).",
        },
        {
          t: "**SCP không áp lên management account** và service-linked role.",
          why: "Đó là lý do AWS khuyên không chạy workload trong management account: hành động ở đó có đặc quyền mà không guardrail nào chặn (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html).",
        },
        {
          t: "**Thử SCP ở OU riêng** rồi chuyển dần account vào; không gắn thẳng vào root khi chưa thử.",
          why: "AWS cảnh báo SCP chưa thử ở root có thể khoá người dùng khỏi dịch vụ quan trọng; dùng service last accessed data hoặc CloudTrail để xem account dùng gì (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html).",
        },
        {
          t: "**Chặn account tự rời tổ chức** bằng SCP ở root deny `organizations:LeaveOrganization` và `account:CloseAccount`.",
          why: "Account tự rời hay tự đóng làm gián đoạn governance, billing và kiểm soát bảo mật. Organization tạo bằng console sau ngày 10/7/2026 có sẵn SCP này; tạo bằng CLI, SDK, CloudFormation thì tự gắn (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html).",
        },
      ],
    },
    {
      title: "Vận hành nhiều account",
      points: [
        {
          t: "**Người vào qua IAM Identity Center** — permission set theo vai trò, gán cho nhóm trên từng account.",
          why: "Permission set tạo quyền cho một vai trò như admin rồi cấp xuống nhiều account; chỉ có ở organization instance, đặt tại management account (https://docs.aws.amazon.com/singlesignon/latest/userguide/what-is.html).",
        },
        {
          t: "**Giao quản trị dịch vụ cho delegated administrator** thay vì làm mọi việc ở management account.",
          why: "Nhóm làm việc trong account của họ mà không cần quyền vào management account (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_best-practices_mgmt-acct.html). Lưu ý SCP vẫn áp lên member account được giao quyền delegated administrator (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html).",
        },
        {
          t: "**Control Tower dựng landing zone** — môi trường nhiều account có sẵn OU, control và Account Factory cấp account mới.",
          why: "Preventive control chặn hành động bằng SCP và RCP; detective control phát hiện bằng AWS Config rule; proactive control kiểm template CloudFormation trước khi tạo resource (https://docs.aws.amazon.com/controltower/latest/userguide/how-controls-work.html). Account Factory chuẩn hoá cấu hình mỗi account mới (https://docs.aws.amazon.com/controltower/latest/userguide/what-is-control-tower.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi về cô lập môi trường trên AWS: trả lời account riêng cho prod trước, rồi mới tới VPC hay IAM policy.",
      why: "Tách account thì resource và dữ liệu mỗi môi trường mặc định đã cách nhau, kèm quota và hoá đơn riêng (https://docs.aws.amazon.com/whitepapers/latest/organizing-your-aws-environment/benefits-of-using-multiple-aws-accounts.html). VPC chỉ tách mạng trong cùng một account.",
    },
  ],
  cards: [
    [
      "Root có Deny S3, OU con lại có Allow S3. Vì sao account trong OU vẫn không dùng được S3?",
      "Deny ở bất kỳ tầng nào trên đường từ root xuống chặn cả nhánh dưới; Allow ở tầng thấp không gỡ được Deny ở tầng cao.",
    ],
    [
      "Vì sao không chạy workload trong management account?",
      "SCP không áp lên management account, nên không guardrail nào chặn được hành động ở đó; lộ account này là lộ cả tổ chức.",
    ],
    [
      "Vì sao log bảo mật nằm ở Log Archive account riêng thay vì account workload?",
      "Account riêng giữ log bất biến, chỉ mở qua cơ chế tự động có giám sát; ai chiếm được account workload cũng không sửa được log.",
    ],
  ],
});
