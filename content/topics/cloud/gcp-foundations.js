BK.topic({
  id: "gcp-foundations",
  track: "cloud",
  section: "cloud-gcp",
  title: "Nền GCP: project, IAM, VPC toàn cục",
  goal: "Dựng nền GCP đúng cách: cây project, IAM kế thừa, VPC global và CI không dùng key",
  needs: ["aws-iam", "aws-multi-account", "vpc-network-cost"],
  tldr: {
    t: "GCP xếp tài nguyên thành cây **Organization → Folder → Project → resource**; policy gán ở nút cha áp xuống mọi nút con. **VPC là tài nguyên global**, subnet theo region. Workload ngoài GCP nên dùng **Workload Identity Federation** thay key JSON.",
    why: "Allow, deny và organization policy đều được kế thừa qua cây (https://docs.cloud.google.com/resource-manager/docs/cloud-platform-resource-hierarchy). VPC network cùng route và firewall rule của nó là tài nguyên global, còn subnet là tài nguyên theo region (https://docs.cloud.google.com/vpc/docs/vpc). Workload Identity Federation bỏ được gánh nặng bảo trì và rủi ro của key service account (https://docs.cloud.google.com/iam/docs/workload-identity-federation).",
  },
  story: {
    problem: "Người quen AWS gán quyền ở từng project, tạo mỗi region một VPC và phát key JSON cho CI, nên quyền rối và key rò rỉ.",
    idea: "Gán quyền một lần ở folder, dùng một VPC global chia subnet theo region, để CI đổi OIDC token lấy token ngắn hạn.",
    tradeoff: "Quyền gán ở nút cha lan xuống mọi project con, nên gán sai ở folder là lộ quyền trên cả nhánh.",
  },
  diagrams: [
    {
      src: "content/svg/gcp-foundations.svg",
      caption: "Một job GitHub Actions đổi ID token qua Security Token Service, mượn quyền service account rồi gọi API trên resource; IAM kiểm deny policy rồi allow policy trên resource và mọi nút cha.",
      source: "https://docs.cloud.google.com/iam/docs/workload-identity-federation",
    },
  ],
  sections: [
    {
      title: "Cây tài nguyên",
      intro: "Mọi resource thuộc đúng một project, project nằm dưới folder hoặc thẳng dưới organization. Cột cuối là thứ gần nhất bên AWS.",
      table: {
        head: ["Nút", "Vai trò", "Gần với AWS"],
        rows: [
          {
            cells: ["Organization", "Gốc của cây, cha của mọi folder và project.", "Organization và root của AWS Organizations."],
            why: "Organization policy gán ở gốc được mọi resource trong tổ chức kế thừa, nên đây là chỗ đặt luật chung cho cả công ty (https://docs.cloud.google.com/resource-manager/docs/cloud-platform-resource-hierarchy).",
          },
          {
            cells: ["Folder", "Nhóm project theo đội hoặc môi trường; lồng nhiều tầng được.", "OU (organizational unit)."],
            why: "Google mô tả folder như một tổ chức con và là ranh giới cô lập giữa các nhóm project; role gán ở folder được mọi project và folder bên trong kế thừa (https://docs.cloud.google.com/resource-manager/docs/cloud-platform-resource-hierarchy).",
          },
          {
            cells: ["Project", "Đơn vị bật API, gắn billing và chứa resource.", "AWS account."],
            why: "Mỗi project có project ID do người tạo đặt, project number do Google tự cấp, và tên hiển thị không phải là ID; phải có project mới tạo và dùng được dịch vụ, quản lý API và bật billing (https://docs.cloud.google.com/resource-manager/docs/cloud-platform-resource-hierarchy).",
          },
          {
            cells: ["Resource", "VM, bucket, service; thuộc đúng một project.", "Resource trong một account."],
            why: "Effective policy của resource là policy gán thẳng vào nó cộng với mọi policy kế thừa từ các nút cha (https://docs.cloud.google.com/resource-manager/docs/cloud-platform-resource-hierarchy).",
          },
        ],
      },
    },
    {
      title: "Ba loại policy đi xuống theo cây",
      intro: "IAM trả lời câu hỏi ai được làm gì, còn organization policy trả lời resource được cấu hình ra sao. Cả ba loại dưới đây đều gán ở một nút và áp xuống nút con.",
      table: {
        head: ["Policy", "Quyết định gì", "Khi nhiều tầng cùng có"],
        rows: [
          {
            cells: ["Allow policy", "Principal nào có role nào trên nút này.", "Effective policy là hợp của mọi tầng; nút con không thu hồi được quyền cha cấp."],
            why: "Allow policy hiệu lực của một resource là hợp của policy gán trên nó và trên mọi tổ tiên; request được chấp nhận nếu bất kỳ role binding nào ở tầng trên cho phép (https://docs.cloud.google.com/iam/docs/allow-policies). Vì vậy gán thêm binding ở project không thu hẹp được quyền đã cấp ở folder.",
          },
          {
            cells: ["Deny policy", "Principal nào bị cấm quyền nào, dù có role.", "Được kế thừa xuống và kiểm trước allow."],
            why: "IAM luôn kiểm deny policy trước allow policy; principal bị deny không dùng được quyền đó dù được cấp role nào, trừ principal nằm trong danh sách ngoại lệ (https://docs.cloud.google.com/iam/docs/deny-overview). Mỗi resource gắn tối đa 500 deny policy.",
          },
          {
            cells: ["Organization policy", "Resource được cấu hình thế nào, ví dụ chỉ tạo ở region cho phép.", "Nút con kế thừa mặc định, có thể đặt policy riêng để ghi đè."],
            why: "Mỗi organization policy áp đúng một constraint, ví dụ `gcp.resourceLocations` giới hạn nơi đặt resource mới hay `compute.vmExternalIpAccess` giới hạn VM nào được có IP ngoài (https://docs.cloud.google.com/resource-manager/docs/organization-policy/overview).",
          },
        ],
      },
      points: [
        {
          t: "Muốn đặt trần quyền như SCP bên AWS thì dùng deny policy hoặc organization policy ở nút cha.",
          why: "SCP của AWS chỉ giới hạn quyền tối đa chứ không cấp quyền (https://docs.aws.amazon.com/organizations/latest/userguide/orgs_manage_policies_scps.html). Allow policy của GCP chỉ cộng thêm quyền, nên việc chặn phải nhờ deny policy (chặn theo quyền) hoặc organization policy (chặn theo cấu hình). Cây OU và SCP được trình bày trong bài Multi-account AWS với Organizations.",
        },
      ],
    },
    {
      title: "Một job CI gọi GCP không cần key",
      intro: "Sáu bước khớp với sơ đồ: năm bước đầu đổi danh tính bên ngoài thành token ngắn hạn, bước cuối là IAM kiểm quyền dọc cây.",
      flow: true,
      points: [
        {
          t: "**GitHub cấp ID token** — job có quyền `id-token: write` nhận một ID token OIDC do GitHub ký, mô tả repo, nhánh và workflow.",
          why: "Token chứa các claim như `repository`, `repository_owner`, `repository_id`, `ref`; GitHub quyết định tên và giá trị của các claim này (https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).",
        },
        {
          t: "**Gửi token tới STS** — Security Token Service (STS) dùng provider của workload identity pool để kiểm token và attribute condition.",
          why: "Workload identity pool quản lý danh tính bên ngoài; provider mô tả quan hệ tin cậy giữa Google Cloud và IdP (nhà cung cấp danh tính); attribute condition là biểu thức CEL kiểm các thuộc tính của token (https://docs.cloud.google.com/iam/docs/workload-identity-federation). Với GitHub, condition là bắt buộc, vì mọi tổ chức GitHub dùng chung một issuer (https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).",
          note: "Ví dụ condition: `assertion.repository_owner=='ORGANIZATION' && assertion.ref=='refs/heads/main'`.",
        },
        {
          t: "**Nhận federated token** — STS xác minh danh tính rồi trả về một federated token ngắn hạn.",
          why: "Attribute mapping quyết định giá trị như `google.subject` lấy từ claim nào; tối thiểu phải map `google.subject` sang `assertion.sub`. Nên map các trường id dạng số thay vì tên repo, vì tên có thể bị người khác đăng ký lại sau khi repo bị xoá (https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).",
        },
        {
          t: "**Mượn quyền service account** — job đổi federated token lấy access token ngắn hạn của service account.",
          why: "Có hai cách: cấp role thẳng cho principal bên ngoài trên resource, hoặc cho nó mượn quyền (impersonate) một service account (https://docs.cloud.google.com/iam/docs/workload-identity-federation). Action `google-github-actions/auth` sinh file cấu hình credential để `gcloud`, `terraform` và client library tự đổi token (https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).",
        },
        {
          t: "**Gọi API trên resource** — job gọi API bằng access token, với danh tính là service account.",
          why: "Token chỉ sống ngắn, nên lộ token trong log thì kẻ tấn công cũng chỉ dùng được trong thời gian ngắn, khác với key JSON vốn sống tới khi bị xoá (https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys).",
        },
        {
          t: "**IAM kiểm quyền dọc cây** — IAM kiểm deny policy trước, rồi tìm một allow binding ở resource hoặc ở bất kỳ nút cha nào.",
          why: "Deny policy kế thừa từ organization, folder, project xuống resource và luôn được kiểm trước (https://docs.cloud.google.com/iam/docs/deny-overview). Trong sơ đồ, role gán cho `deployer@` ở folder prod đủ để gọi API vào project `shop-prod` bên dưới (https://docs.cloud.google.com/iam/docs/allow-policies).",
        },
      ],
    },
    {
      title: "Workload lấy danh tính bằng cách nào",
      intro: "Service account là danh tính của ứng dụng chứ không phải của người, định danh bằng email. Cách lấy credential tuỳ nơi workload chạy.",
      table: {
        head: ["Workload chạy ở", "Cách lấy credential", "Rủi ro còn lại"],
        rows: [
          {
            cells: ["Trong GCP (VM, service)", "Gắn service account vào resource; credential ngắn hạn tự có.", "Gắn service account quyền quá rộng."],
            why: "Gắn service account vào resource chạy ứng dụng là cách phổ biến nhất; credential ngắn hạn được lấy tự động, không phải tạo hay quản lý (https://docs.cloud.google.com/iam/docs/service-account-overview). Service account vừa là principal được cấp role, vừa là resource có allow policy riêng.",
          },
          {
            cells: ["Ngoài GCP (AWS, Azure, GitHub, on-prem)", "Workload Identity Federation đổi token của IdP lấy token ngắn hạn.", "Attribute condition quá lỏng."],
            why: "Provider có sẵn cho AWS, Microsoft Entra ID, GitHub, GitLab, Kubernetes, Okta, AD FS, Terraform, và bất kỳ IdP nào hỗ trợ OIDC hoặc SAML 2.0 (https://docs.cloud.google.com/iam/docs/workload-identity-federation).",
          },
          {
            cells: ["Bất kỳ đâu, dùng key JSON", "Tải key của service account về máy hoặc secret store.", "Key rò rỉ và không tự hết hạn."],
            why: "Key tải về không có thời hạn và còn hiệu lực tới khi bị xoá; Google liệt kê các rủi ro rò rỉ credential, leo thang quyền và lộ thông tin (https://docs.cloud.google.com/iam/docs/best-practices-for-managing-service-account-keys). Organization tạo từ ngày 3/5/2024 trở đi mặc định đã bật constraint cấm tạo và tải lên key.",
          },
        ],
      },
    },
    {
      title: "VPC global, subnet theo region",
      intro: "Khác biệt mạng dễ nhầm nhất khi chuyển từ AWS: một VPC của GCP trải qua mọi region.",
      table: {
        head: ["Khía cạnh", "GCP", "AWS"],
        rows: [
          {
            cells: ["Phạm vi VPC", "Global, kèm route và firewall rule.", "Một region, trải mọi AZ của region đó."],
            why: "VPC network của GCP cùng route và firewall rule đi kèm là tài nguyên global (https://docs.cloud.google.com/vpc/docs/vpc). VPC của AWS trải mọi Availability Zone trong một region (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-subnet-basics.html).",
          },
          {
            cells: ["Phạm vi subnet", "Một region.", "Một Availability Zone."],
            why: "Subnet của GCP là tài nguyên theo region (https://docs.cloud.google.com/vpc/docs/subnets); subnet của AWS phải nằm trọn trong một AZ (https://docs.aws.amazon.com/vpc/latest/userguide/configure-subnets.html).",
          },
          {
            cells: ["Nối hai region bằng IP nội bộ", "Cùng một VPC là đủ, chỉ cần firewall rule cho phép.", "Hai VPC, nối bằng peering hoặc Transit Gateway."],
            why: "Subnet route của GCP áp cho toàn bộ VPC network, và resource trong network nói chuyện bằng IP nội bộ nếu firewall rule cho phép (https://docs.cloud.google.com/vpc/docs/routes, https://docs.cloud.google.com/vpc/docs/vpc). Cách nối VPC bên AWS được trình bày trong bài Nối nhiều VPC: peering, TGW, PrivateLink.",
          },
          {
            cells: ["Network có sẵn", "Project mới có network `default` ở auto mode.", "Mỗi region có một default VPC."],
            why: "Auto mode tự tạo mỗi region một subnet trong dải `10.128.0.0/9`; custom mode để bạn tự chọn region và dải IP. Đổi được từ auto sang custom nhưng không đổi ngược, và organization policy có thể chặn tạo network `default` (https://docs.cloud.google.com/vpc/docs/vpc).",
          },
          {
            cells: ["Đổi dải IP của subnet", "Mở rộng được, không thu nhỏ hay thay.", "Theo luật CIDR của VPC bên AWS."],
            why: "Dải IPv4 chính của subnet GCP chỉ mở rộng được; dải của mọi subnet trong một network không được chồng nhau (https://docs.cloud.google.com/vpc/docs/subnets). Vì vậy nên quy hoạch dải IP chung cho mọi region ngay từ đầu.",
          },
        ],
      },
    },
    {
      title: "Shared VPC: một mạng cho nhiều project",
      intro: "Shared VPC tách quyền quản lý mạng khỏi quyền chạy ứng dụng: đội mạng giữ network, các đội khác đặt resource vào subnet được chia.",
      points: [
        {
          t: "**Host project** chứa Shared VPC network; **service project** là project được gắn vào host để dùng subnet của nó.",
          why: "Một project không thể vừa là host vừa là service project; mỗi service project chỉ gắn với một host, nhưng một organization có thể có nhiều host project (https://docs.cloud.google.com/vpc/docs/shared-vpc).",
        },
        {
          t: "Quyền dùng mạng được cấp theo project hoặc theo từng subnet qua role Network User.",
          why: "Shared VPC Admin (role `compute.xpnAdmin`) bật host project, gắn service project và chia subnet. Service Project Admin được cấp Network User ở mức project thì dùng mọi subnet, ở mức subnet thì chỉ dùng subnet đó (https://docs.cloud.google.com/vpc/docs/shared-vpc).",
        },
        {
          t: "Firewall rule nằm ở host project, còn chi phí của resource tính cho service project chứa nó.",
          why: "Firewall rule và các resource mạng khác được tạo và quản lý trong host project; billing của resource tham gia Shared VPC được tính cho service project nơi resource nằm (https://docs.cloud.google.com/vpc/docs/shared-vpc).",
        },
        {
          t: "Host và service project phải thuộc cùng một organization.",
          why: "Ngoại lệ duy nhất là trạng thái tạm trong lúc chuyển project sang organization khác (https://docs.cloud.google.com/vpc/docs/shared-vpc). Bên AWS, cách gần nhất là VPC subnet sharing: account sở hữu VPC chia subnet cho account khác trong cùng organization (https://docs.aws.amazon.com/vpc/latest/userguide/vpc-sharing.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Gán role cho group ở folder; cần chặn bớt thì dùng deny policy, vì allow ở project không thu hồi được quyền của folder.",
      why: "Effective allow policy là hợp của mọi tầng (https://docs.cloud.google.com/iam/docs/allow-policies).",
    },
    {
      t: "Pipeline CI dùng Workload Identity Federation, map id dạng số và luôn đặt attribute condition giới hạn theo tổ chức.",
      why: "Không có condition thì token của tổ chức GitHub khác cũng đổi được, vì mọi tổ chức dùng chung một issuer (https://docs.cloud.google.com/iam/docs/workload-identity-federation-with-deployment-pipelines).",
    },
  ],
  cards: [
    [
      "Role được gán ở folder prod; làm sao cấm một người dùng role đó trong một project con?",
      "Thêm allow ở project không có tác dụng vì quyền là hợp của mọi tầng. Dùng deny policy, hoặc bỏ binding ở folder.",
    ],
    [
      "VM ở hai region trong cùng một VPC cần gọi nhau bằng IP nội bộ: có cần peering không?",
      "Không. VPC của GCP là global và subnet route áp cho cả network; chỉ cần firewall rule cho phép.",
    ],
    [
      "Vì sao provider GitHub trong Workload Identity Federation phải có attribute condition?",
      "Mọi tổ chức GitHub dùng chung một issuer; thiếu condition thì repo của người khác cũng đổi được token.",
    ],
  ],
});
