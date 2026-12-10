BK.topic({
  id: "iac-terraform",
  track: "cloud",
  section: "cloud-k8s",
  title: "Infrastructure as Code (Terraform)",
  goal: "Quản lý hạ tầng bằng Terraform: state, plan rồi apply, module và phát hiện drift",
  needs: ["devsecops-pipeline"],
  tldr: {
    t: "**Infrastructure as Code** (IaC): hạ tầng khai báo trong file có version, review như code. Terraform so cấu hình với **state** để ra **plan**; apply đúng plan đã duyệt.",
    why: "State là bản đồ nối resource trong cấu hình với object thật, kèm metadata (https://developer.hashicorp.com/terraform/language/state). Mất hoặc sai state thì Terraform không biết object nào là của mình, nên có thể tạo trùng hoặc xoá nhầm.",
  },
  story: {
    problem: "Hạ tầng tạo bằng tay trên console: không ai nhớ ai đổi gì, môi trường staging và production lệch nhau dần.",
    idea: "Ghi hạ tầng thành code trong Git, mọi thay đổi đi qua plan được review rồi mới apply.",
    tradeoff: "State thành tài sản quan trọng phải khoá, mã hoá và backup; sửa tay ngoài Terraform tạo drift.",
  },
  diagrams: [
    {
      src: "content/svg/iac-terraform-plan-apply.svg",
      caption: "Vòng plan rồi apply: CI kiểm tĩnh, plan khoá state và đọc object thật, người duyệt đọc plan, apply chạy đúng file plan đó.",
      source: "https://developer.hashicorp.com/terraform/cli/commands/plan",
    },
  ],
  sections: [
    {
      title: "Vòng plan rồi apply",
      intro: "Một thay đổi hạ tầng đi qua năm bước. Plan lưu ra file là thứ được review; apply chạy đúng file đó.",
      flow: true,
      points: [
        {
          t: "**Sửa cấu hình** — đổi file `.tf` trên nhánh riêng và mở PR.",
          why: "Cấu hình là trạng thái mong muốn, giống manifest Kubernetes. Mọi người đọc được hạ tầng đang là gì ngay trong Git, không phải đoán từ console.",
        },
        {
          t: "**Init và kiểm tĩnh** — `terraform init`, `fmt -check`, `validate` trong CI.",
          why: "`init` tải provider và module, cấu hình backend. `validate` kiểm cú pháp, tên thuộc tính và kiểu giá trị mà không gọi remote state hay API của provider (https://developer.hashicorp.com/terraform/cli/commands/validate).",
        },
        {
          t: "**Plan ra file** — `terraform plan -out=tfplan` đọc object thật, so với cấu hình, liệt kê thay đổi.",
          why: "Mặc định plan đọc trạng thái hiện tại của object đã có để cập nhật state trước khi so (https://developer.hashicorp.com/terraform/cli/commands/plan). File plan có thể chứa dữ liệu nhạy cảm nên giữ như secret.",
        },
        {
          t: "**Review plan** — người duyệt đọc kết quả `terraform show tfplan`, chú ý dòng destroy và replace.",
          why: "Thuộc tính không sửa tại chỗ được thì Terraform thay object, mặc định xoá cái cũ trước (https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle). Dòng replace trên database nghĩa là mất dữ liệu nếu không ai để ý.",
        },
        {
          t: "**Apply đúng plan** — `terraform apply tfplan` chạy đúng các thay đổi đã duyệt rồi ghi state mới.",
          why: "Với file plan, apply chạy các thao tác đã chốt trong file và coi việc truyền file là đã duyệt (https://developer.hashicorp.com/terraform/cli/commands/apply). Chạy `apply` không có file thì Terraform plan lại, có thể khác bản đã duyệt.",
        },
      ],
    },
    {
      title: "State: giữ ở đâu, bảo vệ thế nào",
      table: {
        head: ["Vấn đề", "Cách làm", "Vì sao cần"],
        rows: [
          {
            cells: ["Nhiều người cùng apply", "Remote backend có **state locking**", "Hai apply cùng lúc ghi đè state của nhau."],
            why: "Locking của S3 backend là tuỳ chọn phải bật bằng `use_lockfile = true`; khoá bằng DynamoDB đã deprecated (https://developer.hashicorp.com/terraform/language/backend/s3).",
          },
          {
            cells: ["State bị ghi hỏng hoặc xoá", "Bật versioning cho bucket chứa state", "Có bản cũ để khôi phục."],
            why: "Tài liệu S3 backend khuyến nghị mạnh bật Bucket Versioning để khôi phục state (https://developer.hashicorp.com/terraform/language/backend/s3).",
          },
          {
            cells: ["State chứa secret", "Không commit state; backend mã hoá, giới hạn quyền đọc", "Ai đọc được state là đọc được secret."],
            why: "Secret đưa vào cấu hình được lưu trong state và file plan; state local là file plaintext. Đánh dấu `sensitive` chỉ ẩn khỏi output, vẫn lưu trong state (https://developer.hashicorp.com/terraform/language/manage-sensitive-data). Không giữ state trong version control (https://developer.hashicorp.com/terraform/language/state).",
          },
          {
            cells: ["Một state cho mọi thứ", "Tách state theo môi trường và thành phần", "Plan nhanh hơn, apply lỗi ảnh hưởng ít hơn."],
            why: "Đây là suy luận từ cơ chế: lock và plan áp lên cả state, nên state lớn bắt mọi team chờ nhau và mỗi plan đọc lại mọi object.",
          },
        ],
      },
    },
    {
      title: "Drift: thực tế lệch khỏi code",
      intro: "Drift xảy ra khi ai đó sửa hạ tầng ngoài Terraform, ví dụ thêm security group trên console.",
      table: {
        head: ["Việc", "Lệnh hoặc cách", "Tác dụng"],
        rows: [
          {
            cells: ["Phát hiện", "`terraform plan -refresh-only`", "Liệt kê thay đổi bên ngoài, không sửa gì."],
            why: "Refresh-only chỉ cập nhật state và output theo object thật (https://developer.hashicorp.com/terraform/cli/commands/plan). Chạy định kỳ với `-detailed-exitcode`: mã 2 nghĩa là có drift.",
          },
          {
            cells: ["Chấp nhận thay đổi", "Sửa code cho khớp, rồi `apply -refresh-only`", "State và code cùng ghi nhận thực tế mới."],
            why: "`apply -refresh-only` ghi giá trị mới vào state mà không đổi hạ tầng (https://developer.hashicorp.com/terraform/tutorials/state/resource-drift). Không sửa code thì lần plan sau vẫn đòi đổi ngược lại.",
          },
          {
            cells: ["Huỷ thay đổi", "`plan` và `apply` thường", "Đưa hạ tầng về đúng như code."],
            why: "Plan thường coi code là chuẩn nên đề xuất hoàn tác thay đổi tay (https://developer.hashicorp.com/terraform/tutorials/state/resource-drift).",
          },
        ],
      },
    },
    {
      title: "Module và phiên bản",
      points: [
        {
          t: "**Module** đóng gói một nhóm resource dùng lại được, ví dụ VPC chuẩn của công ty, nhận input và trả output.",
          why: "Module gọi bằng `source`; chỉ module trên registry mới dùng được tham số `version` (https://developer.hashicorp.com/terraform/language/modules/syntax). Module từ Git thì ghim bằng tham số `ref` trong `source`, ví dụ một tag (https://developer.hashicorp.com/terraform/language/modules/sources).",
        },
        {
          t: "**Ghim version** cho module và provider để plan hôm nay giống plan tuần sau.",
          why: "HashiCorp khuyến nghị ràng buộc version module rõ ràng để tránh thay đổi ngoài ý muốn (https://developer.hashicorp.com/terraform/language/modules/syntax).",
        },
        {
          t: "**Commit `.terraform.lock.hcl`**: file này khoá phiên bản provider, không khoá module.",
          why: "Lock file chỉ ghi provider; module vẫn lấy bản mới nhất khớp ràng buộc nếu không ghim chính xác. Nâng provider bằng `terraform init -upgrade` để thay đổi đi qua review (https://developer.hashicorp.com/terraform/language/files/dependency-lock).",
        },
      ],
    },
    {
      title: "Đổi cấu trúc mà không xoá hạ tầng",
      table: {
        head: ["Tình huống", "Dùng", "Nếu không dùng"],
        rows: [
          {
            cells: ["Đổi tên resource hoặc chuyển vào module", "Block `moved`", "Terraform xoá object cũ, tạo object mới."],
            why: "Đổi địa chỉ resource bị hiểu là lệnh destroy rồi create; `moved` đổi địa chỉ trong state mà giữ nguyên object (https://developer.hashicorp.com/terraform/language/modules/develop/refactoring).",
          },
          {
            cells: ["Đưa resource tạo tay vào Terraform", "Block `import`", "Apply sẽ tạo trùng hoặc báo lỗi đã tồn tại."],
            why: "Block `import` đưa object có sẵn vào state (https://developer.hashicorp.com/terraform/language/block/import). Viết trong code nên import cũng đi qua plan và review.",
          },
          {
            cells: ["Resource không được phép xoá", "`lifecycle { prevent_destroy = true }`", "Một plan sai có thể xoá database."],
            why: "Terraform từ chối plan nào phá object đó. Nhưng xoá luôn block resource khỏi code thì không còn gì chặn (https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle).",
          },
          {
            cells: ["Thay object mà không gián đoạn", "`create_before_destroy = true`", "Mặc định xoá trước, tạo sau nên có khoảng trống."],
            why: "Thiết lập này đảo thứ tự thay thế và lan sang các resource phụ thuộc (https://developer.hashicorp.com/terraform/language/meta-arguments/lifecycle).",
          },
          {
            cells: ["Tạo nhiều bản từ một danh sách, mỗi phần tử một bản", "`for_each` với map hoặc set, mỗi bản có key riêng", "Với `count`, xoá một phần tử giữa list làm các bản sau bị sửa."],
            why: "`count` đánh địa chỉ bản theo chỉ số như `aws_instance.server[0]`, `[1]` (https://developer.hashicorp.com/terraform/language/meta-arguments/count); `for_each` nhận diện bản theo key của map hoặc phần tử của set (https://developer.hashicorp.com/terraform/language/meta-arguments/for_each). Suy ra từ cơ chế: bỏ phần tử thứ hai của list ba phần tử thì `[1]` nhận giá trị của phần tử thứ ba và `[2]` bị xoá. Với `for_each`, chỉ bản có key bị bỏ mới bị xoá. Key phải biết được lúc plan, nên không dùng được ID do API sinh sau apply. Đổi từ `count` sang `for_each` cần block `moved` nối từng chỉ số sang key (https://developer.hashicorp.com/terraform/language/modules/develop/refactoring).",
          },
        ],
      },
    },
    {
      title: "Kiểm tra và chặn trước khi apply",
      intro: "`validate` chỉ bắt lỗi cú pháp và kiểu. Các cơ chế dưới đây kiểm tra điều kiện nghiệp vụ, mỗi cái chạy và chặn ở thời điểm riêng.",
      table: {
        head: ["Cơ chế", "Chạy lúc nào", "Khi sai thì sao"],
        rows: [
          {
            cells: ["Block `validation` trong `variable`", "Trước khi tạo plan.", "Báo lỗi với `error_message` và dừng cả lần chạy."],
            why: "Dùng để chặn input sai ngay từ đầu, ví dụ `instance_type` không nằm trong danh sách cho phép (https://developer.hashicorp.com/terraform/language/validate).",
          },
          {
            cells: ["`precondition` trong `lifecycle`", "Lúc plan, trước khi tạo resource, data source hoặc output.", "Báo lỗi và chặn thay đổi của object đó."],
            why: "Precondition kiểm tra giả định mà resource cần, ví dụ AMI phải là x86_64; trong lúc apply nó cũng chặn các hành động đã plan cho resource đó (https://developer.hashicorp.com/terraform/language/validate).",
          },
          {
            cells: ["`postcondition` trong `lifecycle`", "Sau khi plan và apply một resource hoặc đọc xong data source.", "Chặn bước phụ thuộc phía sau, không hoàn tác việc đã làm."],
            why: "Vì không rollback, object đã tạo vẫn còn và state vẫn ghi nhận nó; postcondition chỉ ngăn lỗi lan sang resource phụ thuộc (https://developer.hashicorp.com/terraform/language/validate).",
          },
          {
            cells: ["Block `check`", "Bước cuối của plan hoặc apply.", "Chỉ cảnh báo, không chặn."],
            why: "Hợp cho kiểm tra sức khoẻ sau triển khai, ví dụ gọi endpoint xem trả 200, vì một lần kiểm tra thất bại không nên làm hỏng cả lần apply (https://developer.hashicorp.com/terraform/language/validate).",
          },
          {
            cells: ["`terraform test` với file `.tftest.hcl`", "Khi chạy lệnh test, thường trong CI của module.", "Assertion sai thì test fail."],
            why: "Mỗi file có các block `run` chạy lần lượt, mỗi `run` có `assert`. Mặc định `command = apply` tạo hạ tầng thật, rồi Terraform cố xoá mọi resource đã tạo khi chạy xong file; `command = plan` không tạo gì nên chạy như unit test. Từ Terraform 1.7 có thể mock dữ liệu provider trả về (https://developer.hashicorp.com/terraform/language/tests).",
          },
          {
            cells: ["Policy-as-code trên plan JSON", "Sau plan, trước apply, như một cổng trong CI.", "Plan vi phạm policy thì không được apply."],
            why: "`terraform show -json tfplan` đổi file plan sang JSON để công cụ policy đọc (https://developer.hashicorp.com/terraform/cli/commands/show). Ví dụ của Open Policy Agent đọc `resource_changes`, từ chối plan đổi IAM hoặc có quá nhiều thay đổi (https://www.openpolicyagent.org/docs/latest/terraform/). HCP Terraform chạy policy Sentinel, OPA hoặc Terraform policy trên plan của mỗi run (https://developer.hashicorp.com/terraform/cloud-docs/policy-enforcement).",
          },
        ],
      },
    },
    {
      title: "Các lệnh trong CI",
      code: {
        lang: "bash",
        lines: [
          ["terraform init -input=false", "Tải provider theo lock file, cấu hình backend."],
          ["terraform fmt -check -recursive", "Fail nếu code chưa format."],
          "terraform validate",
          ["terraform plan -input=false -out=tfplan -detailed-exitcode", "Mã thoát 0: không đổi, 2: có thay đổi, 1: lỗi."],
          ["terraform show -no-color tfplan > plan.txt", "Đăng nội dung plan lên PR để review."],
          ["terraform show -json tfplan > plan.json", "Đưa cho công cụ policy, ví dụ OPA, chặn plan vi phạm."],
          ["terraform apply -input=false tfplan", "Sau khi duyệt: áp đúng plan đã lưu."],
          ["terraform plan -refresh-only -input=false -detailed-exitcode", "Job định kỳ: mã 2 nghĩa là có drift."],
        ],
      },
    },
    {
      title: "Terraform hay công cụ IaC khác?",
      intro: "Câu hỏi hay gặp là chọn Terraform, CloudFormation hay CDK. Khác biệt chính nằm ở ngôn ngữ viết, ai giữ state và phạm vi cloud.",
      table: {
        head: ["Công cụ", "Viết bằng", "State và xem trước thay đổi", "Hợp khi"],
        rows: [
          {
            cells: ["Terraform", "HCL, khai báo.", "Tự giữ state ở backend bạn chọn; xem trước bằng `plan`.", "Hạ tầng trải nhiều cloud và dịch vụ ngoài AWS qua provider."],
            why: "Từ ngày 10/8/2023 HashiCorp chuyển Terraform từ giấy phép mã nguồn mở MPL 2.0 sang Business Source License (BSL, còn viết BUSL) (https://www.hashicorp.com/en/license-faq).",
          },
          {
            cells: ["OpenTofu", "HCL, gần như Terraform.", "Như Terraform; đọc được state do Terraform tới 1.5.x tạo.", "Muốn công cụ kiểu Terraform nhưng giữ giấy phép mã nguồn mở."],
            why: "OpenTofu là bản fork của Terraform, ra đời để phản ứng với việc HashiCorp đổi sang BSL, và thuộc Linux Foundation (https://opentofu.org/faq/).",
          },
          {
            cells: ["CloudFormation", "Template YAML hoặc JSON.", "AWS giữ trạng thái của stack; xem trước bằng change set.", "Chỉ dùng AWS và không muốn tự giữ state."],
            why: "Change set liệt kê resource sẽ thêm, sửa, xoá hoặc thay, và stack chỉ đổi khi bạn execute nó (https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-updating-stacks-changesets.html). Drift detection so giá trị thật với template và chỉ báo cáo, không tự sửa (https://docs.aws.amazon.com/AWSCloudFormation/latest/UserGuide/using-cfn-stack-drift.html).",
          },
          {
            cells: ["AWS CDK", "TypeScript, JavaScript, Python, Java, C#, Go.", "Sinh template CloudFormation rồi triển khai qua CloudFormation.", "Team AWS muốn dùng vòng lặp, kế thừa và test của ngôn ngữ lập trình."],
            why: "CDK triển khai qua CloudFormation nên thừa hưởng rollback khi lỗi của CloudFormation (https://docs.aws.amazon.com/cdk/v2/guide/home.html). Cần hiểu khái niệm CloudFormation để đọc lỗi khi triển khai.",
          },
          {
            cells: ["Pulumi", "TypeScript, Python, Go, .NET, Java, cả YAML.", "Giữ state ở backend; engine so state với chương trình để ra thao tác.", "Muốn ngôn ngữ lập trình thật mà không gắn với CloudFormation."],
            why: "Vòng lặp và hàm của ngôn ngữ chỉ dựng nên trạng thái mong muốn; việc tạo, sửa, xoá do engine quyết định, giống plan của Terraform. Pulumi Cloud là backend quản lý sẵn nhưng không bắt buộc (https://www.pulumi.com/docs/iac/concepts/).",
          },
        ],
      },
    },
  ],
  tips: [
    "Kể vòng IaC theo thứ tự: code trong Git, plan trong PR, người duyệt, apply đúng plan, state remote có lock.",
    {
      t: "Với `-detailed-exitcode`, mã 2 là thành công có thay đổi; script chạy `set -e` phải xử lý riêng mã này.",
      why: "Mã 0 là không đổi, 1 là lỗi, 2 là có thay đổi (https://developer.hashicorp.com/terraform/cli/commands/plan). Coi mọi mã khác 0 là lỗi thì job dừng đúng lúc có việc cần làm.",
    },
  ],
  cards: [
    [
      "Vì sao nên apply bằng file plan đã lưu thay vì chạy `terraform apply` trực tiếp?",
      "Apply không có file sẽ plan lại; hạ tầng hoặc code có thể đã đổi. File plan bảo đảm áp đúng những gì người duyệt đã đọc.",
    ],
    [
      "Vì sao đổi tên một resource trong code cần thêm block `moved`?",
      "Không có `moved`, Terraform hiểu là xoá object cũ, tạo object mới. `moved` chỉ đổi địa chỉ trong state, giữ nguyên object.",
    ],
    [
      "Vì sao dò drift bằng `terraform plan -refresh-only` thay vì `plan` thường?",
      "Refresh-only chỉ liệt kê thay đổi bên ngoài Terraform. Plan thường trộn chúng với thay đổi của code và đề xuất hoàn tác luôn.",
    ],
  ],
});
