BK.topic({
  id: "code-architecture",
  track: "arch",
  section: "arch-main",
  title: "Kiến trúc code: Layered đến Clean",
  goal: "Chọn cách tổ chức code theo hướng phụ thuộc",
  needs: ["solid"],
  tldr: {
    t: "Mọi kiểu đều trả lời: **code nào được phụ thuộc code nào**. Hexagonal, Onion, Clean **đảo ngược** để phụ thuộc hướng vào domain. Vertical Slice cắt theo tính năng.",
    why: "Layered cho tầng business biết tầng data access, vì gọi từ trên xuống là cách tự nhiên nhất. Hexagonal/Onion/Clean dùng Dependency Inversion: core định nghĩa interface, hạ tầng cài đặt.",
  },
  story: {
    problem: "Sau một năm, service gọi thẳng ORM, controller chứa luật; test một luật giảm giá phải dựng cả DB.",
    idea: "Luật nghiệp vụ không biết DB, web, framework; phần hay đổi phụ thuộc phần ít đổi.",
    tradeoff: "Thêm interface, mapping, thư mục; với CRUD nhỏ thường lỗ hơn lời.",
  },
  table: {
    head: ["Kiến trúc", "Ý tưởng chính", "Lợi", "Bất lợi", "Hợp khi"],
    rows: [
      {
        cells: [
          "Layered (N-tier)",
          "Presentation → Business → Data Access → DB",
          "Dễ hiểu, framework hỗ trợ sẵn",
          "Business dính ORM, khó test thuần",
          "CRUD, app nhỏ–vừa, deadline gấp",
        ],
        why: "Business gọi thẳng Repository cụ thể nên test hay đổi lưu trữ đều kéo theo DB. Thêm tính năng phải chạm mọi tầng.",
      },
      {
        cells: [
          "Hexagonal (Ports & Adapters)",
          "Core gọi qua **port**; **adapter** cài đặt port",
          "Đổi hạ tầng không chạm core",
          "Nhiều interface, mapping DTO",
          "Nhiều tích hợp, cần test nghiệp vụ kỹ",
        ],
        why: "Thay Postgres bằng Mongo là viết adapter mới, core không biết gì. REST, gRPC, consumer dùng chung một use case; test core bằng adapter in-memory.",
      },
      {
        cells: [
          "Onion",
          "Vòng đồng tâm, Domain Model ở giữa",
          "Domain hoàn toàn thuần",
          "Ranh giới vòng trong dễ mơ hồ",
          "Domain phức tạp, enterprise sống lâu",
        ],
        why: "Cùng ý với Hexagonal, nhưng lõi được chia thành nhiều vòng: Domain Model, Domain Services, Application Services; vòng ngoài cùng là Infrastructure, UI, Tests. Nếu team không thống nhất quy ước, khó biết một luật nghiệp vụ nên đặt ở vòng nào.",
      },
      {
        cells: [
          "Clean Architecture",
          "**Dependency Rule**: phụ thuộc chỉ hướng vào trong",
          "Độc lập framework; mỗi use case một class",
          "Nhiều boilerplate, dễ over-engineer",
          "Nghiệp vụ dày, đội lớn",
        ],
        why: "Bốn vòng từ trong ra: Entities, Use Cases, Interface Adapters, Frameworks & Drivers. Dữ liệu qua mỗi ranh giới phải đổi thành DTO để use case không thấy object của framework, nên phải viết nhiều mapper.",
      },
      {
        cells: [
          "Vertical Slice",
          "Mỗi tính năng một lát dọc đủ tầng",
          "Thêm tính năng không chạm cái khác",
          "Dễ trùng lặp giữa các slice",
          "Nhiều tính năng độc lập, CQRS",
        ],
        why: "Đổi một tính năng chỉ chạm một thư mục, không chạm `OrderService` chung. Phần dùng chung dễ bị copy nếu không ai chủ động rút ra.",
      },
    ],
  },
  sections: [
    {
      title: "Hexagonal, Onion, Clean khác nhau ở đâu?",
      table: {
        head: ["Kiểu", "Điểm riêng", "Nguồn gốc"],
        rows: [
          {
            cells: [
              "Nguyên lý chung",
              "Core định nghĩa interface, lớp ngoài cài đặt, core không `import` DB hay web.",
              "Dependency Inversion",
            ],
            why: "Interface nằm trong core nên core biên dịch được mà không cần thư viện DB.",
          },
          {
            cells: [
              "Hexagonal",
              "Chia trong và ngoài, tách adapter **driving** khỏi adapter **driven**.",
              "Alistair Cockburn, 2005",
            ],
            why: "Driving là REST, CLI, consumer; driven là DB, payment, email. Driving gọi use case, use case gọi driven qua port, nên test thay được cả hai đầu bằng đồ giả (https://alistair.cockburn.us/hexagonal-architecture).",
          },
          {
            cells: [
              "Onion",
              "Chia lõi thành domain model, domain services, application services.",
              "Jeffrey Palermo, 2008",
            ],
            why: "Domain services chứa luật áp lên nhiều entity; application services chứa code điều phối một use case (mở transaction, gọi repository). Nguồn: https://jeffreypalermo.com/2008/07/the-onion-architecture-part-1/",
          },
          {
            cells: [
              "Clean",
              "Vòng đặt tên theo vai trò, use case là interactor, qua ranh giới bằng DTO.",
              "Robert C. Martin, 2012",
            ],
            why: "Clean dựa trên hai kiểu trước. Use case nhận thẳng entity ORM hay request HTTP là lại phụ thuộc framework (https://blog.cleancoder.com/uncle-bob/2012/08/13/the-clean-architecture.html).",
          },
          {
            cells: [
              "Thực tế",
              "Gộp thành `domain`, `application` (use cases, ports), `adapters` và cấu hình hạ tầng.",
              "Gọi chung \"Clean/Hexagonal\"",
            ],
          },
          {
            cells: [
              "MVC",
              "Khác loại: pattern cho tầng giao diện, nằm trong Presentation hoặc driving adapter.",
              "Pattern giao diện",
            ],
            why: "MVC chỉ chia trách nhiệm hiển thị, không nói business có được biết DB hay không.",
          },
        ],
      },
    },
    {
      title: "Cấu trúc thư mục ví dụ",
      table: {
        head: ["Kiến trúc", "Thư mục"],
        rows: [
          {
            cells: ["Layered", "`controllers/` `services/` `repositories/` `models/`"],
            why: "Theo loại kỹ thuật, nên một tính năng rải ra 3–4 thư mục.",
          },
          {
            cells: [
              "Hexagonal",
              "`domain/` `application/ports/in|out` `adapters/in/web` `adapters/out/postgres`",
            ],
            why: "`domain`/`application` không được import gì từ `adapters`.",
          },
          ["Onion", "`Domain.Model/` `Domain.Services/` `Application/` `Infrastructure/` `Web/`"],
          {
            cells: [
              "Clean",
              "`entities/` `usecases/` `interface_adapters/` `frameworks/`",
            ],
            why: "Luật import chỉ vào trong kiểm tự động được (ArchUnit, import-linter).",
          },
          {
            cells: [
              "Vertical Slice",
              "`features/place_order/` `features/cancel_order/` `shared/`",
            ],
            why: "Xoá một tính năng là xoá một thư mục.",
          },
        ],
      },
    },
    {
      title: "Logic nghiệp vụ nằm đâu: bốn mẫu của Fowler",
      intro: "Bốn mẫu trong sách Patterns of Enterprise Application Architecture (PoEAA) của Fowler cho biết luật nghiệp vụ đặt ở đâu và object đọc ghi DB ra sao.",
      table: {
        head: ["Mẫu", "Ý tưởng", "Hợp khi"],
        rows: [
          {
            cells: [
              "Transaction Script",
              "Mỗi request là một thủ tục chạy từ đầu đến cuối.",
              "CRUD, luật ít, mỗi use case gần như độc lập",
            ],
            why: "Fowler định nghĩa đây là cách tổ chức logic theo thủ tục, mỗi thủ tục xử lý một request từ tầng giao diện (https://martinfowler.com/eaaCatalog/transactionScript.html). Một service theo kiến trúc Layered mà mỗi method đọc bảng, kiểm tra điều kiện rồi ghi lại chính là mẫu này. Khi luật bắt đầu lặp giữa nhiều thủ tục, đó là dấu hiệu nên chuyển sang Domain Model.",
          },
          {
            cells: [
              "Domain Model",
              "Object vừa giữ dữ liệu vừa giữ luật của khái niệm nghiệp vụ.",
              "Luật dày, nhiều trường hợp đan xen",
            ],
            why: "Fowler định nghĩa đây là mô hình object của domain gồm cả hành vi lẫn dữ liệu (https://martinfowler.com/eaaCatalog/domainModel.html). Nếu entity chỉ có getter/setter còn mọi luật nằm ở service thì đó là anemic domain model: có object domain nhưng object không có hành vi. Cách viết entity tự giữ invariant (điều kiện luôn phải đúng) có ở bài Tactical DDD trong code.",
          },
          {
            cells: [
              "Active Record",
              "Object bọc một dòng của bảng, tự đọc ghi chính nó và chứa luật.",
              "Object khớp gần một-một với bảng",
            ],
            why: "Fowler định nghĩa đây là object bọc một dòng trong bảng hoặc view, gói luôn việc truy cập DB và thêm logic nghiệp vụ trên dữ liệu đó (https://martinfowler.com/eaaCatalog/activeRecord.html). Django model theo mẫu này (https://docs.djangoproject.com/en/5.2/misc/design-philosophies/), Rails cũng vậy (https://guides.rubyonrails.org/active_record_basics.html). Vì mỗi object chính là một dòng của bảng, đổi schema là đổi luôn domain. Muốn tách core khỏi DB đúng kiểu Hexagonal thì phải viết thêm một lớp object domain riêng cùng code mapping qua lại.",
          },
          {
            cells: [
              "Data Mapper",
              "Một lớp mapper chuyển dữ liệu giữa object và DB; object không biết schema.",
              "Domain Model phức tạp, cần core độc lập DB",
            ],
            why: "Fowler định nghĩa đây là lớp mapper chuyển dữ liệu giữa object và DB mà giữ hai bên độc lập (https://martinfowler.com/eaaCatalog/dataMapper.html). SQLAlchemy ORM xem class, metadata của bảng và mapping là ba thứ tách rời (https://www.sqlalchemy.org/features.html), nên gần mẫu này hơn Django model. Trong Hexagonal, adapter driven nối với DB thường là một Data Mapper đặt sau port repository.",
          },
        ],
      },
    },
    {
      title: "Chọn thế nào",
      points: [
        {
          t: "**Mặc định Layered** cho CRUD; chuyển Hexagonal/Clean khi cần test nghiệp vụ mà không dựng DB.",
          why: "Code chủ yếu đọc/ghi bảng thì không có luật dày để bảo vệ. Nghiệp vụ dày, nhiều tích hợp ngoài thì interface và mapping mới đáng chi phí.",
        },
        {
          t: "**Transaction đặt ở use case** (application), qua port kiểu Unit of Work; domain không mở transaction.",
          why: "Use case biết thao tác nào phải cùng commit. Unit of Work gom các thay đổi rồi ghi một lần (https://martinfowler.com/eaaCatalog/unitOfWork.html); adapter cài nó bằng transaction của DB.",
        },
        {
          t: "**Vertical Slice** khi nhiều tính năng độc lập; bên trong slice phức tạp vẫn dùng port/adapter được.",
          why: "Slice giảm xung đột giữa tính năng, port/adapter giảm phụ thuộc hạ tầng.",
        },
        "**Hướng phụ thuộc mới là kiến trúc**, không phải tên thư mục: use case `import` ORM thì vẫn là Layered.",
      ],
    },
  ],
  tips: [
    "Vẽ mũi tên phụ thuộc: Layered đi xuống tới DB; Hexagonal/Clean mọi mũi tên chỉ vào domain.",
    "Nêu tình huống cụ thể (“đổi Stripe sang Adyen chỉ viết adapter mới”) và thừa nhận Clean cho CRUD là over-engineering.",
  ],
  cards: [
    [
      "Hexagonal, Onion, Clean giống nhau ở điểm nào?",
      "Cùng Dependency Inversion: core định nghĩa interface, lớp ngoài cài đặt, mọi phụ thuộc hướng vào domain.",
    ],
    [
      "Port và adapter là gì?",
      "Port là interface core định nghĩa (use case vào, repository ra). Adapter cài đặt port cho một công nghệ (REST controller, Postgres repository).",
    ],
    [
      "Vì sao Layered khó unit test business logic?",
      "Service gọi thẳng repository/ORM cụ thể, nên test phải dựng DB hoặc mock sâu vào ORM.",
    ],
  ],
});
