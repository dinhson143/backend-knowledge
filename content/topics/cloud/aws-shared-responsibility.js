BK.topic({
  id: "aws-shared-responsibility",
  track: "cloud",
  section: "cloud-aws",
  title: "Shared responsibility & phạm vi dịch vụ",
  goal: "Chia phần bảo mật AWS lo và phần bạn lo, rồi đọc phạm vi lỗi zonal, regional, global",
  needs: ["availability-redundancy"],
  tldr: {
    t: "AWS lo **security of the cloud**, bạn lo **security in the cloud** tuỳ dịch vụ. Mỗi dịch vụ hỏng trong phạm vi zonal, regional hoặc global; dịch vụ global có **control plane ở một region**.",
    why: "Định nghĩa hai phía lấy từ trang Shared Responsibility Model (https://aws.amazon.com/compliance/shared-responsibility-model/). Phạm vi lỗi và vị trí control plane lấy từ whitepaper AWS Fault Isolation Boundaries (https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/global-services.html).",
  },
  story: {
    problem: "Team nghĩ dịch vụ managed là AWS lo hết, rồi để bucket public hoặc cho failover phụ thuộc thao tác tạo tài nguyên.",
    idea: "Hỏi hai câu cho mỗi dịch vụ: phần nào mình phải cấu hình, và nó hỏng trong phạm vi AZ, region hay toàn cầu.",
    tradeoff: "Dịch vụ càng trừu tượng thì việc vận hành càng ít nhưng quyền kiểm soát và khả năng tự sửa khi lỗi càng ít.",
  },
  diagrams: [
    {
      src: "content/svg/aws-shared-responsibility-scope.svg",
      caption: "Phần bạn lo co lại khi đi từ EC2 sang S3, DynamoDB (trái), và phạm vi lỗi lồng nhau từ AZ, region tới dịch vụ global có control plane ở us-east-1 (phải).",
      source: "https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/global-services.html",
    },
  ],
  sections: [
    {
      title: "Ai lo phần nào, theo loại dịch vụ",
      intro: "Trang của AWS so hai đầu: EC2 là IaaS, S3 và DynamoDB là dịch vụ trừu tượng.",
      table: {
        head: ["Phần", "EC2 (IaaS)", "S3, DynamoDB"],
        rows: [
          {
            cells: ["Phần cứng, mạng, cơ sở vật chất", "AWS lo.", "AWS lo."],
            why: "AWS chịu trách nhiệm bảo vệ hạ tầng chạy mọi dịch vụ: phần cứng, phần mềm, mạng và cơ sở vật chất (https://aws.amazon.com/compliance/shared-responsibility-model/).",
          },
          {
            cells: ["Hệ điều hành, phần mềm cài thêm", "Bạn cập nhật và vá.", "AWS vận hành tầng OS và platform."],
            why: "EC2 đòi khách làm mọi việc cấu hình và quản lý bảo mật, gồm guest OS và phần mềm cài trên đó. Với dịch vụ trừu tượng, khách chỉ gọi endpoint để lưu và lấy dữ liệu.",
          },
          {
            cells: ["Firewall", "Bạn cấu hình security group.", "Bạn quyết ai gọi được endpoint."],
            why: "Security group của instance nằm trong phần việc của khách. Xem Security Group & Network ACL.",
          },
          {
            cells: ["Dữ liệu, mã hoá, quyền IAM", "Bạn lo.", "Bạn lo."],
            why: "Ở cả hai đầu, khách quản lý dữ liệu, tuỳ chọn mã hoá, phân loại tài sản và quyền IAM. Bucket public vì policy sai là lỗi phía khách. Xem AWS IAM: Policy, Role & Least Privilege.",
          },
        ],
      },
    },
    {
      title: "Ba loại control",
      table: {
        head: ["Loại", "Nghĩa", "Ví dụ trên trang AWS"],
        rows: [
          ["Inherited", "Khách thừa hưởng trọn từ AWS.", "Kiểm soát vật lý và môi trường."],
          {
            cells: ["Shared", "Cả hai cùng làm, mỗi bên trong phạm vi của mình.", "Patch, cấu hình, đào tạo nhân viên."],
            why: "AWS vá hạ tầng, khách vá OS và ứng dụng của mình; AWS cấu hình thiết bị hạ tầng, khách cấu hình guest OS, database và ứng dụng (https://aws.amazon.com/compliance/shared-responsibility-model/).",
          },
          ["Customer-specific", "Chỉ khách chịu, tuỳ ứng dụng triển khai.", "Chia vùng bảo mật cho dữ liệu."],
        ],
      },
    },
    {
      title: "Phạm vi lỗi: zonal, regional, global",
      table: {
        head: ["Phạm vi", "Ví dụ", "Hỏng thì ảnh hưởng", "Bạn làm gì"],
        rows: [
          {
            cells: ["Zonal", "EC2, EBS.", "Thường chỉ một AZ.", "Chạy bản sao nhiều AZ, cắt AZ hỏng ra."],
            why: "Data plane zonal chạy và hỏng độc lập trong từng AZ, không phụ thuộc AZ khác hay dịch vụ regional (https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/zonal-services.html). AWS gọi mẫu này là Availability Zone Independence. Dịch chuyển traffic khỏi AZ hỏng dùng zonal shift của ARC.",
          },
          {
            cells: ["Regional", "S3 và các dịch vụ dựng trên nhiều AZ.", "Một region; region khác không bị kéo theo.", "Cần hơn thế thì multi-region."],
            why: "S3 mặc định rải request và dữ liệu qua nhiều AZ và tự phục hồi khi mất một AZ (https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/regional-services.html). Multi-region đổi lấy chi phí, công sức, độ trễ và khó giữ dữ liệu nhất quán. Xem Multi-region & DR.",
          },
          {
            cells: ["Global", "IAM, Route 53, CloudFront.", "Control plane ở một region; data plane rải khắp.", "Không đặt control plane vào đường phục hồi."],
            why: "Tài nguyên của dịch vụ global không gắn với region nào. Mỗi partition (ví dụ `aws`) có bản riêng, nên lỗi data plane ở partition này không lan sang partition khác.",
          },
        ],
      },
    },
    {
      title: "Control plane và data plane",
      points: [
        {
          t: "**Control plane** là API tạo, đọc, sửa, xoá, liệt kê tài nguyên, như launch EC2 hay tạo bucket.",
          why: "Control plane là luồng điều phối phức tạp, nhiều phụ thuộc: launch một instance phải tìm host, cấp network interface, chuẩn bị EBS, sinh credential IAM, thêm rule security group. Một bước hỏng là cả lần launch hỏng (https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/control-planes-and-data-planes.html).",
        },
        {
          t: "**Data plane** là chức năng chính đang chạy: instance chạy, đọc ghi EBS, get/put object, trả lời DNS.",
          why: "Data plane cố ý đơn giản hơn, ít phụ thuộc hơn, nên AWS nói phụ thuộc vào data plane thường có availability cao hơn. Thuộc tính `IsDataPlane` trong Service Authorization Reference cho biết action nào thuộc data plane.",
        },
        {
          t: "**Phục hồi chỉ dựa data plane**: capacity dựng sẵn, không chờ tạo tài nguyên lúc sự cố.",
          why: "Cách này là static stability: dự phòng sẵn đủ cho mất một AZ thay vì launch mới khi hỏng, đánh đổi bằng chi phí. Xem Cell-based & Static Stability.",
        },
      ],
    },
    {
      title: "Dịch vụ global: control plane nằm ở đâu",
      intro: "Bảng trích whitepaper Fault Isolation Boundaries cho partition `aws`.",
      table: {
        head: ["Dịch vụ", "Control plane", "Data plane"],
        rows: [
          {
            cells: ["IAM", "`us-east-1`", "Trong từng region của partition."],
            why: "Region chứa control plane gặp sự cố thì có thể không tạo hay sửa role, policy được, nhưng xác thực và phân quyền vẫn chạy ở data plane từng region.",
          },
          ["Route 53", "`us-east-1`", "Trong các region và mạng PoP."],
          ["CloudFront", "`us-east-1`", "Trong các region và mạng PoP."],
          {
            cells: ["Organizations", "`us-east-1`", "Không có; chỉ là control plane."],
            why: "Organizations, cũng như Network Manager, không có data plane riêng mà khách dùng trực tiếp. Xem Multi-account AWS với Organizations.",
          },
          ["Global Accelerator", "`us-west-2`", "Trong mạng PoP."],
        ],
      },
      points: [
        {
          t: "**Tạo, xoá bucket S3** ở mọi region đều phụ thuộc `us-east-1` để giữ tên bucket duy nhất toàn cầu.",
          why: "Nhiều action cấu hình bucket như `PutBucketPolicy`, `PutBucketVersioning` cũng phụ thuộc `us-east-1` (https://docs.aws.amazon.com/whitepapers/latest/aws-fault-isolation-boundaries/global-services.html). Luồng tạo bucket quan trọng không nên trông vào một tên bucket theo mẫu đoán được.",
        },
        {
          t: "**Tạo load balancer cũng là thao tác control plane Route 53**, vì ELB tạo bản ghi DNS và health check.",
          why: "Bản ghi dạng `name-id.elb.us-east-2.amazonaws.com` dựa vào control plane Route 53 ở `us-east-1`. Public hosted zone bật **accelerated recovery** từ trước thì khi `us-east-1` sập lâu, Route 53 chuyển control plane sang `us-west-2` trong khoảng 60 phút. Private hosted zone không có tính năng này (https://docs.aws.amazon.com/Route53/latest/DeveloperGuide/accelerated-recovery.html).",
        },
        {
          t: "**Dùng endpoint theo region** của STS thay endpoint global.",
          why: "Endpoint global như STS, Console, Sign-In được host ở một region. Credential lấy từ endpoint STS của một region vẫn dùng được ở mọi region, nên endpoint regional không mất gì mà bớt một phụ thuộc chéo region.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"managed thì ai lo bảo mật\": trả lời AWS lo hạ tầng, mình lo dữ liệu, IAM, cấu hình mạng và mã hoá.",
      why: "Phần của khách co giãn theo dịch vụ: EC2 thêm OS và phần mềm, S3 chỉ còn dữ liệu, quyền và mã hoá.",
    },
    {
      t: "Vẽ kế hoạch failover thì đánh dấu từng bước là control plane hay data plane.",
      why: "Bước nào cần tạo, sửa tài nguyên hoặc dùng console của dịch vụ global là điểm có thể hỏng đúng lúc cần.",
    },
  ],
  cards: [
    ["Ai vá OS trên EC2, ai vá OS dưới DynamoDB?", "EC2: khách vá guest OS. DynamoDB: AWS vận hành tầng OS và platform; khách lo dữ liệu, mã hoá và IAM."],
    ["Vì sao EC2 là zonal còn S3 là regional?", "Data plane EC2 chạy và hỏng độc lập trong từng AZ; S3 rải dữ liệu qua nhiều AZ và tự chịu mất một AZ."],
    ["Region `us-east-1` gặp sự cố, ứng dụng ở `eu-west-1` còn xác thực IAM được không?", "Được, vì data plane IAM chạy ở từng region. Chỉ thao tác sửa role, policy qua control plane có thể hỏng."],
  ],
});
