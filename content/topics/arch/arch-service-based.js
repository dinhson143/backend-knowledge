BK.topic({
  id: "arch-service-based",
  track: "arch",
  section: "arch-main",
  title: "Service-based Architecture",
  goal: "Tách vài domain service thô dùng chung database mà không thành distributed monolith",
  needs: ["system-architecture", "modular-monolith"],
  tldr: {
    t: "**Service-based architecture**: chia hệ thống thành vài **domain service** thô, deploy riêng, thường dùng chung một database. Mỗi service làm trọn một quy trình nghiệp vụ và **không gọi service khác**.",
    why: "Mark Richards gọi service-based là một dạng lai của microservices (https://www.developertoarchitect.com/lessons/lesson163.html); chi tiết nằm ở chương 13 sách Fundamentals of Software Architecture của Richards và Ford (https://www.oreilly.com/library/view/fundamentals-of-software/9781492043447/ch13.html). Bài giảng của Richard Thomas (University of Queensland) định nghĩa: hệ thống chia theo business domain, mỗi domain deploy thành một service phân tán, UI gọi các domain service (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
  },
  story: {
    problem: "Monolith deploy chung đã chật, nhưng tách microservices thì phải tách dữ liệu, viết saga và dựng observability cùng lúc.",
    idea: "Tách vài service lớn theo domain để deploy và scale riêng, tạm giữ database chung để còn transaction ACID.",
    tradeoff: "Database chung gây data coupling: đổi bảng dùng chung buộc kiểm lại mọi service đọc bảng đó.",
  },
  diagrams: [
    {
      src: "content/svg/arch-service-based-topology.svg",
      caption: "UI gọi vài domain service thô qua service API, mỗi quy trình chạy trọn trong một service trên database chung chia bảng theo service.",
      source: "https://csse6400.uqcloud.net/handouts/service-based.pdf",
    },
  ],
  table: {
    head: ["Thành phần", "Vai trò", "Lưu ý"],
    rows: [
      {
        cells: ["User interface", "Process riêng, gọi domain service qua service API.", "Gọi qua mạng bằng REST, messaging hoặc RPC."],
        why: "UI thường dùng service locator để giữ danh sách service và API của chúng, nên thêm service mới không phải sửa nhiều chỗ ở UI (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
      },
      {
        cells: ["Domain service", "Service thô, làm trọn một quy trình nghiệp vụ độc lập.", "Bên trong vẫn chia layer hoặc component."],
        why: "Mỗi service là một phần lớn chức năng, ví dụ Product Purchasing gồm checkout, payment và trừ inventory. Bên trong chia theo kỹ thuật (API facade, business logic, persistence) hoặc theo domain con (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
      },
      {
        cells: ["Service API", "Facade giấu implementation của service.", "Mọi service thường dùng chung một protocol."],
        why: "UI chỉ phụ thuộc facade nên service đổi bên trong mà UI không biết. Web và mobile dùng chung một bộ API (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
      },
      {
        cells: ["Database", "Thường một database dùng chung cho mọi service.", "Chia bảng logic theo service để giảm coupling."],
        why: "Một service làm trọn quy trình nên tự quản transaction: thanh toán lỗi thì service đó rollback cả đơn (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
      },
    ],
  },
  sections: [
    {
      title: "Một đơn hàng đi qua service-based",
      flow: true,
      points: [
        {
          t: "UI tra service locator để biết service nào lo việc mua hàng.",
          why: "Service locator giữ danh sách service và API của chúng, nên thêm service mới không phải sửa nhiều chỗ ở UI (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
        },
        {
          t: "UI gọi service API của Product Purchasing.",
          why: "UI chỉ phụ thuộc facade, nên service đổi cài đặt bên trong mà UI không biết; web và mobile dùng chung một bộ API (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
        },
        {
          t: "Service chạy checkout, payment và trừ kho trong một transaction trên database chung.",
          why: "Product Purchasing là một phần lớn chức năng gồm cả ba việc, nên trọn quy trình nằm trong một service, không gọi sang service khác (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
        },
        {
          t: "Thanh toán lỗi thì chính service đó rollback cả đơn.",
          why: "Một service làm trọn quy trình nên tự quản transaction (https://csse6400.uqcloud.net/handouts/service-based.pdf). Microservices tách dữ liệu nên thao tác xuyên service phải dùng saga; xem Bản đồ Multi-step Processes.",
        },
      ],
    },
    {
      title: "Đứng ở đâu giữa monolith và microservices",
      table: {
        head: ["Tiêu chí", "Modular monolith", "Service-based", "Microservices"],
        rows: [
          {
            cells: ["Đơn vị deploy", "Một deployable cho mọi module.", "Mỗi domain service deploy riêng.", "Mỗi service nhỏ deploy riêng."],
            why: "Service-based có lợi của deploy riêng và chạy nhiều instance sau load balancer để tăng availability (https://csse6400.uqcloud.net/handouts/service-based.pdf). Xem Monolith hay Microservices?.",
          },
          {
            cells: ["Số service", "Không có service, chỉ module.", "Ít, thường khoảng 6 tới 12.", "Nhiều, mỗi bounded context một hoặc vài service."],
            why: "Bài giảng UQ ghi sáu tới mười hai và nói không có giới hạn cứng: nhiều service hơn thì UI và database chung đều rối hơn (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
          },
          {
            cells: ["Dữ liệu", "Module giữ bảng riêng trong một database.", "Database chung, chia bảng logic theo service.", "Database per service."],
            why: "Microservices giấu dữ liệu sau API hoặc event của service sở hữu; xem Database per Service & Data Ownership.",
          },
          {
            cells: ["Transaction", "ACID trong một process.", "ACID trong một service.", "Saga khi thao tác qua nhiều service."],
            why: "Service-based giữ ACID vì mỗi quy trình nằm trọn trong một service và một database. Microservices tách dữ liệu nên thao tác xuyên service dùng saga; xem Bản đồ Multi-step Processes.",
          },
        ],
      },
    },
    {
      title: "Giữ nó khác distributed monolith",
      intro: "Distributed monolith là nhiều service nhưng phải deploy cùng nhau. Service-based tránh được bằng các luật sau.",
      points: [
        {
          t: "**Service không gọi service**: domain service không phụ thuộc domain service khác.",
          why: "Bài giảng UQ gọi đây là independent service principle: service phụ thuộc service khác thì hoặc không deploy riêng được, hoặc phải thêm protocol giữa các service (https://csse6400.uqcloud.net/handouts/service-based.pdf). Cả hai đều tăng coupling.",
        },
        {
          t: "**Một quy trình nằm trọn trong một service**, kể cả transaction của nó.",
          why: "Quy trình cắt ngang hai service thì hai service phải gọi nhau hoặc phối hợp transaction. Lúc đó ranh giới domain đã sai, cần vẽ lại như Service Decomposition.",
        },
        {
          t: "**Bảng dùng chung tối thiểu**; bảng chỉ một service dùng thì thuộc riêng service đó.",
          why: "Đổi bảng riêng không ảnh hưởng ai. Bảng chung gói trong một thư viện persistence dùng chung, và chỉ được đổi sau khi xét hệ quả cho mọi service (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
        },
        {
          t: "**Theo dõi runtime coupling** của database chung: transaction dài của một service chặn service khác.",
          why: "Microservices.io liệt kê hai nhược điểm của shared database: phối hợp đổi schema lúc phát triển, và các service tranh tài nguyên của cùng database lúc chạy (https://microservices.io/patterns/data/shared-database.html).",
        },
      ],
    },
    {
      title: "Biến thể",
      table: {
        head: ["Biến thể", "Làm gì", "Chọn khi"],
        rows: [
          {
            cells: ["Database riêng", "Một số service có database hoặc schema riêng.", "Service có nhiều dữ liệu riêng hoặc database chung là bottleneck."],
            why: "Dữ liệu chung vẫn ở database chung; service có dữ liệu riêng đủ lớn mới đáng tách server database (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
          },
          {
            cells: ["UI riêng", "Mỗi nhóm người dùng một UI, như admin, web, mobile.", "Các nhóm người dùng cần giao diện khác nhau."],
            why: "UI admin gọi service admin; web và mobile cùng gọi chung một bộ service API (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
          },
          {
            cells: ["API layer", "Reverse proxy hoặc gateway đứng trước các service.", "Có client ngoài hoặc cần gom auth, log, discovery."],
            why: "API layer giấu cấu trúc mạng bên trong và gom cross-cutting concern ra khỏi UI. Gateway còn dịch protocol và gom nhiều request (https://csse6400.uqcloud.net/handouts/service-based.pdf). Xem API Gateway, BFF & API Composition.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Khi đề cần deploy riêng nhưng team nhỏ: đề xuất vài domain service thô, giữ database chung, nói rõ khi nào tách dữ liệu.",
      why: "Tín hiệu tách tiếp suy ra từ hai nhược điểm của database chung: bottleneck hiệu năng và data coupling khi đổi bảng chung (https://csse6400.uqcloud.net/handouts/service-based.pdf).",
    },
  ],
  cards: [
    ["Vì sao service-based giữ được transaction ACID?", "Mỗi quy trình nằm trọn trong một service dùng một database, nên service đó tự commit hoặc rollback."],
    ["Vì sao domain service không được gọi nhau?", "Gọi nhau thì phải deploy cùng nhau hoặc thêm protocol giữa service; cả hai tăng coupling, dễ thành distributed monolith."],
    ["Vì sao database chung giới hạn số service?", "Càng nhiều service thì thiết kế database chung càng rối và dễ thành bottleneck hiệu năng."],
  ],
});
