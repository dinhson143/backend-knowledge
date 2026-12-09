BK.topic({
  id: "modular-monolith",
  track: "arch",
  section: "arch-main",
  title: "Modular monolith: giữ ranh giới module",
  goal: "Cưỡng chế ranh giới module bằng công cụ và tách một module thành service khi cần",
  needs: ["system-architecture", "code-architecture"],
  tldr: {
    t: "Modular monolith là một deployable chia module theo nghiệp vụ: mỗi module lộ **API công khai**, giấu phần internal, **sở hữu dữ liệu** của mình. Ranh giới chỉ sống khi **CI cưỡng chế**.",
    why: "Shopify đặt mục tiêu mỗi component có API công khai riêng và độc quyền dữ liệu của nó (https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity). Class `public` trong package internal vẫn import được, nên compiler không chặn; cần công cụ kiểm (https://docs.spring.io/spring-modulith/reference/fundamentals.html).",
  },
  story: {
    problem: "Module `order` import thẳng repository của `inventory` và join bảng của nhau; hai năm sau không tách nổi.",
    idea: "Mỗi module chỉ lộ API và event, giữ bảng riêng; CI đỏ khi có import vượt ranh giới.",
    tradeoff: "Phải viết API nội bộ, map DTO, bỏ join tiện tay; vẫn deploy và scale chung một khối.",
  },
  diagrams: [
    {
      src: "content/svg/modular-monolith-extract.svg",
      caption: "Sáu bước tách module billing khỏi monolith, khớp với các bước trong phần tách module thành service.",
      source: "https://martinfowler.com/articles/break-monolith-into-microservices.html",
    },
  ],
  table: {
    head: ["Luật ranh giới", "Làm gì", "Sai thường gặp"],
    rows: [
      {
        cells: ["API công khai", "Module chỉ lộ facade, DTO và event ở package API.", "Import class trong `internal` vì nó để `public`."],
        why: "Spring Modulith coi package gốc của module là API, sub-package như `order.internal` là internal. Compiler không chặn được khi type là `public`, nên cần bước verify (https://docs.spring.io/spring-modulith/reference/fundamentals.html).",
      },
      {
        cells: ["Gọi qua API nội bộ", "Module gọi hàm API của module khác, nhận DTO.", "Trả entity ORM của module mình cho module khác dùng."],
        why: "Entity mang hình dạng bảng; module nhận nó sẽ phụ thuộc schema của bên kia. Khi tách service, lời gọi hàm API đổi thành client mạng, còn entity dùng chung thì không đổi được.",
      },
      {
        cells: ["Dữ liệu riêng", "Mỗi module sở hữu bảng hoặc schema của mình.", "Join hoặc foreign key sang bảng của module khác."],
        why: "Công cụ Wedge của Shopify coi association xuyên component luôn là vi phạm (https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity). microservices.io liệt kê bảng riêng, schema riêng, server riêng cho mỗi service (https://microservices.io/patterns/data/database-per-service.html). Trang này ghi hai mức đầu tốn ít công vận hành nhất, hợp với module trong một deployable.",
      },
      {
        cells: ["Không vòng phụ thuộc", "Đồ thị phụ thuộc giữa các module là DAG.", "`order` gọi `billing`, `billing` lại gọi `order`."],
        why: "Đây là luật đầu tiên `verify()` của Spring Modulith kiểm (https://docs.spring.io/spring-modulith/reference/verification.html). Cách cắt vòng phổ biến: đổi một chiều gọi thành event, vì bên phát không phụ thuộc bên nghe.",
      },
      {
        cells: ["Phản ứng qua event", "Module báo việc đã xảy ra bằng event; module khác tự nghe.", "Module phát gọi thẳng từng module quan tâm."],
        why: "Bên phát không cần biết ai nghe, nên thêm hành vi là thêm listener, không sửa bên phát (https://docs.spring.io/spring-modulith/reference/events.html).",
      },
    ],
  },
  sections: [
    {
      title: "Công cụ cưỡng chế ranh giới",
      table: {
        head: ["Ngôn ngữ", "Công cụ", "Chặn được gì"],
        rows: [
          {
            cells: ["Java/Spring", "Spring Modulith: `ApplicationModules.of(App.class).verify()`", "Vòng giữa module, truy cập internal, dependency ngoài `allowedDependencies`."],
            why: "Ba luật lấy từ trang Verification; `allowedDependencies` khai trong `package-info.java` bằng `@ApplicationModule` và là tuỳ chọn (https://docs.spring.io/spring-modulith/reference/verification.html).",
          },
          {
            cells: ["Java", "ArchUnit: luật viết như unit test", "Vòng giữa slice (`beFreeOfCycles`), slice phụ thuộc nhau (`notDependOnEachOther`)."],
            why: "Chạy bằng JUnit với `@AnalyzeClasses` và `@ArchTest`. `FreezingArchRule` ghi vi phạm cũ vào file, lần sau chỉ báo vi phạm mới (https://www.archunit.org/userguide/html/000_Index.html).",
          },
          {
            cells: ["Python", "import-linter: lệnh `lint-imports`", "Contract `independence`, `layers`, `forbidden`, `protected` trên import."],
            why: "`independence` cấm import theo mọi chiều giữa các module, kể cả gián tiếp qua module thứ ba. Cấu hình nằm trong `setup.cfg`, `.importlinter` hoặc `pyproject.toml` (https://import-linter.readthedocs.io/en/stable/contract_types/independence/).",
          },
          {
            cells: ["Go", "Thư mục `internal/`", "Package ngoài cây cha của `internal` không import được."],
            why: "`a/b/c/internal/d` chỉ import được từ code trong cây `a/b/c`. Go 1.4 đưa luật này vào cho repo lõi, từ Go 1.5 lệnh `go` cưỡng chế cho mọi repo, không cần công cụ ngoài (https://go.dev/doc/go1.5).",
          },
          {
            cells: ["Ruby/Rails", "Packwerk", "Tham chiếu hằng tĩnh giữa các package."],
            why: "Packwerk bỏ qua mọi method call và object truyền qua lại, chấp nhận vài false negative để tránh false positive. Kiểm API công khai nằm ở gói bên thứ ba `packwerk-extensions` (https://github.com/Shopify/packwerk).",
          },
        ],
      },
    },
    {
      title: "Tách một module thành service",
      intro: "Phần route từ client vào hệ mới xem Strangler Fig & Anti-Corruption Layer. Các bước dưới đây là phía trong code.",
      flow: true,
      points: [
        {
          t: "**Làm sạch ranh giới**: `verify` xanh, không import internal, không join sang bảng module khác.",
          why: "Mỗi vi phạm còn lại sẽ thành một lời gọi mạng mới hoặc một DB dùng chung sau khi tách. Sửa trong process rẻ hơn sửa xuyên mạng.",
        },
        {
          t: "**Chọn module ít gọi ngược** về phần còn lại của monolith.",
          why: "Service mới phụ thuộc monolith thì bị buộc theo nhịp release chậm của monolith. Dehghani gợi ý tách promotions trước buy: buy gọi promotions, nên tách promotions trước thì service mới không gọi ngược về monolith (https://martinfowler.com/articles/break-monolith-into-microservices.html).",
        },
        {
          t: "**Giữ interface API, thay cài đặt** bằng client HTTP hoặc gRPC; code gọi không đổi.",
          why: "Đây là Branch by Abstraction: mọi client đi qua một lớp trừu tượng, rồi đổi bên cung cấp phía sau (https://martinfowler.com/bliki/BranchByAbstraction.html). Client mới cần timeout, retry và xử lý lỗi mạng mà lời gọi hàm không có.",
        },
        {
          t: "**Đẩy event ra broker** qua outbox thay cho event trong process.",
          why: "Spring Modulith có `@Externalized` gửi event sang Kafka, AMQP hoặc JMS, được Event Publication Registry ghi lại (https://docs.spring.io/spring-modulith/reference/events.html). Thiếu outbox thì ghi DB xong mà gửi broker lỗi là mất event. Xem Outbox & CDC.",
        },
        {
          t: "**Chuyển dữ liệu cùng service**: bảng của module sang DB của service, consumer đọc qua API.",
          why: "Dehghani: không tách dữ liệu thì kiến trúc chưa phải microservices (https://martinfowler.com/articles/break-monolith-into-microservices.html). Transaction từng ghi bảng hai module giờ không còn ACID chung; cần saga hoặc gộp lại.",
        },
        {
          t: "**Chuyển hết consumer, rồi xoá đường cũ** trong monolith.",
          why: "Một bước chỉ xong khi service mới chạy, mọi consumer đã chuyển và code cũ đã gỡ; để lại code cũ là anti-pattern (https://martinfowler.com/articles/break-monolith-into-microservices.html).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Module theo tầng kỹ thuật** (`controllers`, `services`) không phải module; cắt theo nghiệp vụ.",
          why: "Shopify chuyển từ bố cục Rails models, views, controllers sang component theo nghiệp vụ như orders, shipping, inventory, billing (https://shopify.engineering/deconstructing-monolith-designing-software-maximizes-developer-productivity).",
        },
        {
          t: "**Listener đồng bộ** làm lỗi ở module nghe rollback giao dịch của module phát.",
          why: "Spring publish event đồng bộ mặc định nên listener chạy trong transaction gốc. `@ApplicationModuleListener` chạy async, sau commit, transaction mới; Event Publication Registry ghi lại event listener chưa xử lý xong để thử lại hoặc publish lại (https://docs.spring.io/spring-modulith/reference/events.html).",
        },
        {
          t: "**Bật luật trên codebase cũ**: đóng băng vi phạm hiện có, chỉ chặn vi phạm mới.",
          why: "ArchUnit có `FreezingArchRule`, import-linter có `ignore_imports`, Spring Modulith có module `OPEN` cho codebase đang chuyển dần sang cấu trúc module (https://docs.spring.io/spring-modulith/reference/fundamentals.html).",
        },
        {
          t: "**Module test phải mock nhiều bean** của module khác là dấu hiệu coupling cao.",
          why: "Tài liệu Spring Modulith gợi ý khi đó đổi lời gọi trực tiếp thành domain event (https://docs.spring.io/spring-modulith/reference/testing.html).",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn: đề xuất modular monolith có luật kiểm trong CI, kèm điều kiện cụ thể để tách module đầu tiên.",
    "Vẽ đồ thị module, chỉ chỗ event cắt vòng phụ thuộc và bảng nào thuộc module nào.",
  ],
  cards: [
    [
      "Vì sao đặt class vào package `internal` vẫn chưa đủ giữ ranh giới?",
      "Class `public` vẫn import được từ module khác; cần Spring Modulith, ArchUnit hoặc import-linter kiểm trong CI. Go là ngoại lệ: lệnh `go` chặn import `internal/`.",
    ],
    [
      "Module A cần dữ liệu của module B thì lấy thế nào?",
      "Gọi API của B và nhận DTO, hoặc nghe event của B rồi giữ bản sao; không join bảng của B.",
    ],
    [
      "Bước nào hay bị bỏ khi tách module thành service?",
      "Tách dữ liệu và xoá đường cũ: service mới vẫn đọc DB monolith, hoặc code cũ còn chạy song song mãi.",
    ],
  ],
  related: ["arch-dependency", "outbox"],
});
