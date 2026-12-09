BK.topic({
  id: "svc-catalog-golden-path",
  track: "sd",
  section: "sd-core",
  title: "Service Catalog & Golden Path",
  goal: "Ghi owner, API, phụ thuộc của mọi service và cho service mới đi một lối dựng sẵn",
  needs: ["service-decomposition", "twelve-factor-config"],
  tldr: {
    t: "**Service catalog** (danh mục service): mỗi service ghi owner, lifecycle, API, phụ thuộc trong file cạnh code. **Golden path** (lối đi được hỗ trợ): template dựng service mới đúng chuẩn và tự vào catalog.",
    why: "Backstage là framework mã nguồn mở để dựng developer portal, đang là project CNCF Incubation (https://backstage.io/docs/overview/what-is-backstage). Backstage mô tả catalog là hệ thống tập trung theo dõi ownership và metadata của mọi phần mềm, dựa trên file YAML nằm cùng code (https://backstage.io/docs/features/software-catalog/). Docs khuyên đặt tên file là `catalog-info.yaml` (https://backstage.io/docs/features/software-catalog/descriptor-format). White paper platforms của CNCF gọi gói workflow kèm project template và tài liệu là golden path (https://tag-app-delivery.cncf.io/whitepapers/platforms/).",
  },
  story: {
    problem: "Hệ có hàng trăm service; sự cố lúc nửa đêm mà không ai biết service đó của team nào, ai đang gọi nó.",
    idea: "Owner và phụ thuộc nằm trong file cạnh code; cách dựng service chuẩn thành lối tắt nhanh nhất.",
    tradeoff: "Platform team phải giữ template và catalog như sản phẩm; service sinh từ template cũ không tự cập nhật.",
  },
  diagrams: [
    {
      src: "content/svg/svc-catalog-golden-path-backstage.svg",
      caption: "Golden path trên Backstage: chọn template, điền form, sinh code từ skeleton, publish repo, và service mới tự đăng ký vào catalog với owner và lifecycle.",
      source: "https://backstage.io/docs/features/software-templates/",
    },
  ],
  table: {
    head: ["Trường của component", "Trả lời câu hỏi"],
    rows: [
      {
        cells: ["`owner` (bắt buộc), thường là một team", "Sự cố thì gọi ai, ai duyệt thay đổi?"],
        why: "Backstage định nghĩa `owner` là entity, thường là team, chịu trách nhiệm cuối cùng cho component; `type`, `lifecycle`, `owner` là ba trường bắt buộc của kind Component (https://backstage.io/docs/features/software-catalog/descriptor-format).",
      },
      {
        cells: ["`lifecycle`, ví dụ experimental, production, deprecated", "Service khác có nên phụ thuộc vào nó không?"],
        why: "Backstage gọi ba giá trị này là well-known values, nhưng catalog nhận mọi giá trị lifecycle (https://backstage.io/docs/features/software-catalog/descriptor-format). Đánh dấu deprecated trong catalog cho người dùng thấy trước khi service bị gỡ; đây là suy luận về cách dùng.",
      },
      {
        cells: ["`providesApis`, `consumesApis`", "Đổi API này thì service nào bị ảnh hưởng?"],
        why: "API là một kind riêng trong catalog, nên catalog nối được bên cung cấp với mọi bên tiêu thụ (https://backstage.io/docs/features/software-catalog/descriptor-format). Cách giữ chính contract đó: xem API Schema Governance.",
      },
      {
        cells: ["`dependsOn`, `system`", "Service dựa vào database, queue nào và thuộc hệ nào?"],
        why: "`dependsOn` trỏ tới component hoặc resource mà component phụ thuộc; `system` trỏ tới hệ mà component thuộc về (https://backstage.io/docs/features/software-catalog/descriptor-format).",
      },
    ],
  },
  sections: [
    {
      title: "Golden path dựng một service mới",
      intro: "Mỗi bước dùng kết quả của bước trước; người dùng chỉ điền form, phần còn lại chạy tự động.",
      flow: true,
      points: [
        {
          t: "**Chọn template** — mỗi loại phần mềm (backend service, website, data pipeline) có một template.",
          why: "Golden path là con đường có chủ kiến và được hỗ trợ để dựng một loại phần mềm, ví dụ backend service hay data pipeline (https://engineering.atspotify.com/2020/08/how-we-use-golden-paths-to-solve-fragmentation-in-our-software-ecosystem).",
        },
        {
          t: "**Điền form** — tên service, team sở hữu, hệ mà service thuộc về.",
          why: "Giá trị người dùng nhập qua form được chuyển vào bộ dựng template (https://backstage.io/docs/features/software-templates/).",
        },
        {
          t: "**Sinh code từ skeleton** — có sẵn CI, Dockerfile, config, log, metric, health check.",
          why: "Software Templates nạp skeleton code rồi điền biến vào (https://backstage.io/docs/features/software-templates/). Phần nền dùng chung cho mọi service nên là thư viện cập nhật được: xem Twelve-Factor & Externalized Config, mục microservice chassis.",
        },
        {
          t: "**Publish repo** — đẩy code đã sinh lên GitHub hoặc GitLab.",
          why: "Template chạy theo các bước, trong đó có bước publish sang nơi như GitHub hoặc GitLab (https://backstage.io/docs/features/software-templates/).",
        },
        {
          t: "**Đăng ký vào catalog** — service mới có owner và metadata ngay từ ngày đầu.",
          why: "Component tạo qua Software Templates được đăng ký tự động vào catalog (https://backstage.io/docs/features/software-catalog/). Nhờ vậy catalog không phụ thuộc người nhớ khai báo.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Ép buộc golden path** — team có nhu cầu khác phải lách hoặc chờ ngoại lệ.",
          why: "Spotify để golden path tuỳ chọn: được rời lối đó, chỉ là không nhận cùng mức hỗ trợ (https://engineering.atspotify.com/2020/08/how-we-use-golden-paths-to-solve-fragmentation-in-our-software-ecosystem). Lối chuẩn thắng nhờ nhanh nhất, không nhờ cấm.",
        },
        {
          t: "**Catalog nhập tay trên wiki** — lệch khỏi thực tế sau vài tháng.",
          why: "Backstage để team sở hữu sửa metadata trong repo bằng Git workflow thường ngày, nên metadata đổi cùng code (https://backstage.io/docs/features/software-catalog/).",
        },
        {
          t: "**Owner là một người** thay vì một team.",
          why: "Descriptor format ghi owner thường là team (https://backstage.io/docs/features/software-catalog/descriptor-format). Người chuyển team thì service mồ côi; đây là suy luận. Ghi CODEOWNERS cho từng thư mục: xem Code ownership & CODEOWNERS.",
        },
        {
          t: "**Platform không làm như sản phẩm** — team phải mở ticket chờ thay vì tự phục vụ.",
          why: "CNCF đặt platform as a product và self-service vào các thuộc tính của platform: người dùng phải tự yêu cầu và nhận capability một cách tự động (https://tag-app-delivery.cncf.io/whitepapers/platforms/). Vai trò platform team: xem Team Topologies & Inverse Conway.",
        },
      ],
    },
  ],
  tips: [
    "Khi bàn tổ chức nhiều service, nêu hai câu hỏi catalog trả lời: service này của ai, đổi API này ảnh hưởng ai.",
  ],
  cards: [
    [
      "Vì sao metadata của service nằm trong repo thay vì trên wiki?",
      "Team sở hữu sửa nó cùng code bằng Git workflow, nên catalog không lệch khỏi thực tế.",
    ],
    [
      "Vì sao golden path nên tuỳ chọn thay vì bắt buộc?",
      "Team có nhu cầu khác vẫn đi được, chỉ mất hỗ trợ; lối chuẩn thắng vì nhanh nhất, không vì bị cấm.",
    ],
    [
      "Vì sao vẫn cần chassis khi đã có template?",
      "Template chỉ sinh code một lần lúc tạo; chassis là thư viện, nâng phiên bản là service cũ nhận bản sửa.",
    ],
  ],
});
