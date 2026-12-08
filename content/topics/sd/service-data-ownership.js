BK.topic({
  id: "service-data-ownership",
  track: "sd",
  section: "sd-core",
  title: "Database per Service & Data Ownership",
  goal: "Giao mỗi bảng cho đúng một service và thay join, khoá ngoại, transaction xuyên service",
  needs: ["service-decomposition", "strangler-fig"],
  tldr: {
    t: "Mỗi bảng có **đúng một service sở hữu**; service khác lấy dữ liệu qua API, event hoặc bản sao chỉ đọc. Tách service mà **không tách dữ liệu** là anti-pattern.",
    why: "Nhiều service đọc ghi chung schema thì mỗi lần đổi schema phải phối hợp với mọi service đó, mất lợi ích deploy độc lập (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations). Không tách dữ liệu thì kiến trúc chưa phải microservices (https://martinfowler.com/articles/break-monolith-into-microservices.html).",
  },
  story: {
    problem: "Đã tách năm service nhưng cả năm vẫn đọc ghi chung một database, đổi một cột phải họp cả năm team.",
    idea: "Chọn chủ cho từng bảng, chỉ chủ được ghi, rồi chuyển mọi lối đọc từ ngoài sang API hoặc event.",
    tradeoff: "Mất JOIN, khoá ngoại và transaction ACID xuyên bảng; phải chấp nhận eventual consistency và tự viết phần thay thế.",
  },
  diagrams: [
    {
      src: "content/svg/service-data-ownership-split.svg",
      caption: "Tách bảng orders: trước, ba service cùng chạm một database; sau, Order là chủ duy nhất, Billing ghi qua API, Shipping giữ bản sao dựng từ event.",
      source: "https://microservices.io/patterns/data/database-per-service.html",
    },
  ],
  table: {
    head: ["Mức cách ly", "Mỗi service có", "Hợp khi"],
    rows: [
      {
        cells: ["Private tables", "Bộ bảng riêng, chỉ service đó truy cập", "Bước đầu, ít công vận hành"],
        why: "Ba mức này là ba cách hiện thực database per service với database quan hệ (https://microservices.io/patterns/data/database-per-service.html). Chặn bằng database user riêng cho mỗi service và quyền truy cập, không chỉ bằng quy ước.",
      },
      {
        cells: ["Schema per service", "Schema riêng trên cùng server", "Muốn ranh giới sở hữu rõ, chi phí thấp"],
        why: "Azure ghi rõ: dùng chung server vật lý vẫn an toàn; vấn đề chỉ đến khi chung schema hoặc cùng đọc ghi một bộ bảng (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
      },
      {
        cells: ["Database server per service", "Server riêng, có thể khác loại database", "Tải cao, yêu cầu tuân thủ riêng"],
        why: "AWS gợi ý pattern này khi service có yêu cầu compliance, bảo mật riêng hoặc cần scale riêng; database lỗi cũng không kéo cả hệ (https://docs.aws.amazon.com/prescriptive-guidance/latest/modernization-data-persistence/database-per-service.html).",
      },
    ],
  },
  sections: [
    {
      title: "Năm bước tách một bảng dùng chung",
      intro: "Bước sau dựa vào kết quả bước trước; làm từng bảng, không tách cả database một lần.",
      flow: true,
      points: [
        {
          t: "**Vẽ bản đồ đọc ghi** — liệt kê service nào đọc, service nào ghi từng bảng.",
          why: "Bản đồ lộ ra hot table: bảng nhiều service cùng ghi, chỗ AWS khuyên tránh ngay cả khi tạm dùng chung database (https://docs.aws.amazon.com/prescriptive-guidance/latest/modernization-data-persistence/shared-database.html). Thứ tự năm bước này là suy luận từ các nguồn trong topic, không phải quy trình của một tài liệu.",
        },
        {
          t: "**Chọn chủ** — service giữ business rule ghi bảng đó thành single source of truth.",
          why: "Azure: khi cần strong consistency, một service là nguồn sự thật cho entity và mở nó qua API; bản sao ở service khác chỉ eventually consistent (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
        },
        {
          t: "**Chỉ chủ được ghi** — chuyển mọi lệnh ghi từ ngoài thành lời gọi API của chủ.",
          why: "Nhiều service cùng ghi một bảng thì luật nghiệp vụ của bảng đó bị chép ở nhiều nơi; đây là suy luận, không phải câu trích tài liệu.",
        },
        {
          t: "**Chuyển lối đọc** — service khác đọc qua API, hoặc giữ bản sao dựng từ event.",
          why: "Dữ liệu của service chỉ được truy cập đồng bộ qua API hoặc bất đồng bộ qua messaging (https://learn.microsoft.com/en-us/dotnet/architecture/microservices/architect-microservice-container-applications/data-sovereignty-per-microservice). Chọn event mang id hay mang đủ dữ liệu: xem Event-Driven Architecture.",
        },
        {
          t: "**Tách vật lý** — dời bảng sang schema hoặc database riêng.",
          why: "Lúc này không còn ai ngoài chủ chạm vào bảng, nên dời đi không phá service khác. Cách copy, đồng bộ và cutover khi hệ vẫn chạy: xem Migrate dữ liệu sang kho mới.",
        },
      ],
    },
    {
      title: "Thay những việc database từng làm hộ",
      intro: "Tách database làm mất bốn tính năng; mỗi dòng là phần thay thế ở tầng ứng dụng.",
      table: {
        head: ["Mất gì", "Thay bằng", "Cái giá"],
        rows: [
          {
            cells: ["JOIN giữa bảng của hai service", "API composition hoặc read model gộp từ event", "Join trong bộ nhớ, hoặc view bị trễ"],
            why: "microservices.io nêu đúng hai cách: ứng dụng tự join qua API, hoặc CQRS giữ materialized view nghe event của nhiều service (https://microservices.io/patterns/data/database-per-service.html). Chi tiết: API Gateway, BFF & API Composition và CQRS & Read Model.",
          },
          {
            cells: ["Khoá ngoại", "Lưu id của entity bên kia, kiểm qua API khi cần", "Có thể trỏ tới bản ghi đã xoá"],
            why: "Database tách rời thì không tạo được integrity constraint giữa chúng (https://learn.microsoft.com/en-us/dotnet/architecture/microservices/architect-microservice-container-applications/data-sovereignty-per-microservice). Bên sở hữu phát event khi xoá để bên tham chiếu tự dọn hoặc đánh dấu.",
          },
          {
            cells: ["Transaction ACID qua nhiều bảng", "Saga có bước bù, hoặc gộp lại một service", "Thấy trạng thái trung gian"],
            why: "Business transaction xuyên service không còn đơn giản (https://microservices.io/patterns/data/database-per-service.html). Nếu một thay đổi luôn cần ACID qua hai service thì ranh giới có thể sai; xem Service Decomposition.",
          },
          {
            cells: ["Báo cáo SQL trên toàn bộ dữ liệu", "Đẩy dữ liệu các service về kho phân tích", "Thêm pipeline phải vận hành"],
            why: "Azure lấy ví dụ dữ liệu được lưu lần nữa cho analytics, reporting, archive; Azure coi dư thừa đó là thách thức về integrity và consistency phải quản lý (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations). Xem ETL/ELT & Data Pipeline.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Giữ database chung mãi** — hệ thành distributed monolith dù đã tách service.",
          why: "Zhamak Dehghani gọi đây là anti-pattern trong bài trên trang của Fowler: chỉ tách facade hoặc backend mà không bao giờ tách dữ liệu, nên team chỉ nhanh bằng phần chậm nhất là database chung (https://martinfowler.com/articles/break-monolith-into-microservices.html).",
        },
        {
          t: "**Đổi schema phá phiên bản cũ** khi còn dùng chung database.",
          why: "AWS: mọi thay đổi phải backward-compatible; chỉ xoá cột hay bảng khi phiên bản hiện tại và phiên bản trước của mọi service không còn tham chiếu (https://docs.aws.amazon.com/prescriptive-guidance/latest/modernization-data-persistence/shared-database.html).",
        },
        {
          t: "**Transaction dài khoá bảng của service khác** trong database chung.",
          why: "Đây là runtime coupling: transaction chạy lâu của service Customer khoá bảng order và chặn service Order (https://microservices.io/patterns/data/shared-database.html).",
        },
        {
          t: "**Chép nguyên entity** sang mọi service thay vì chỉ phần mình cần.",
          why: "Azure: Shipping chỉ cần biết khách nào nhận gói hàng, không cần địa chỉ thanh toán của Accounts (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations). Chép ít thì ít event phải nghe và ít chỗ lệch. Dữ liệu nhỏ, ít đổi mà nhiều service cùng đọc: xem Reference Data giữa các service.",
        },
        {
          t: "**Coi bản sao là gốc** — quyết định hoàn tiền dựa trên dữ liệu đã chép.",
          why: "Ví dụ của Azure: khách đòi hoàn tiền thì service Order, không phải service Recommendation, có đủ lịch sử giao dịch.",
        },
      ],
    },
  ],
  tips: [
    "Khi vẽ service trong phỏng vấn, ghi bảng nào thuộc service nào và luồng nào cần dữ liệu của service khác.",
  ],
  cards: [
    [
      "Hai service chung một database server có vi phạm database per service không?",
      "Không, nếu mỗi service có schema hoặc bảng riêng. Vi phạm là chung schema hoặc cùng đọc ghi một bộ bảng.",
    ],
    [
      "Sau khi tách, khoá ngoại order.customer_id thành gì?",
      "Một id trơn. Order kiểm khách qua API khi cần, và nghe event xoá khách để dọn hoặc đánh dấu.",
    ],
    [
      "Khi nào shared database chấp nhận được?",
      "Khi khó tách vì service phụ thuộc nhau; AWS đòi thay đổi schema backward-compatible và tránh bảng nhiều service cùng ghi.",
    ],
  ],
});
