BK.topic({
  id: "service-decomposition",
  track: "sd",
  section: "sd-core",
  title: "Service Decomposition",
  goal: "Vẽ ranh giới service theo business capability hoặc subdomain và nhận ra khi tách sai",
  needs: ["system-architecture", "data-modeling"],
  tldr: {
    t: "Service decomposition (chia hệ thống thành service): cắt theo **business capability** hoặc **subdomain**, không theo tầng kỹ thuật. Mỗi service một team sở hữu, deploy độc lập.",
    why: "Thứ thay đổi cùng nhau nằm cùng một service, nên mỗi thay đổi chỉ chạm một service (https://microservices.io/patterns/decomposition/decompose-by-subdomain.html).",
  },
  story: {
    problem: "Tách theo tầng (service API, service DB) thì mỗi tính năng phải sửa và deploy nhiều service cùng lúc.",
    idea: "Cắt theo việc nghiệp vụ ổn định: catalog, inventory, order, delivery; mỗi service giữ dữ liệu của mình.",
    tradeoff: "Tìm đúng ranh giới cần hiểu nghiệp vụ, và truy vấn hay transaction xuyên service trở nên khó.",
  },
  diagrams: [
    {
      src: "content/svg/service-decomposition-layer-vs-capability.svg",
      caption: "Cắt theo tầng làm một tính năng chạm cả service API, logic và DB, cắt theo nghiệp vụ thì chỉ chạm service sở hữu nó; ba dấu hiệu tách sai nằm bên dưới.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries",
    },
  ],
  table: {
    head: ["Cách cắt", "Câu hỏi để cắt", "Ví dụ", "Điểm mạnh"],
    rows: [
      {
        cells: ["Business capability", "Doanh nghiệp làm gì để tạo giá trị?", "Order Management, Customer Management", "Ổn định vì capability ít đổi"],
        why: "Capability là \"something that a business does in order to generate value\" (https://microservices.io/patterns/decomposition/decompose-by-business-capability.html).",
      },
      {
        cells: ["Subdomain (DDD)", "Phần nào của bài toán nghiệp vụ?", "Core, supporting, generic", "Chỉ ra phần nào đáng tự viết"],
        why: "Core là lợi thế cạnh tranh nên tự viết; generic đã có lời giải sẵn nên mua hoặc dùng open source (https://www.oreilly.com/library/view/what-is-domain-driven/9781492057802/ch01.html).",
      },
      {
        cells: ["Service per team", "Team nào sở hữu?", "Mỗi service đúng một team sửa", "Team tự chủ, ít phối hợp"],
        why: "Đổi lại, tính năng xuyên nhiều service buộc các team phải phối hợp (https://microservices.io/patterns/decomposition/service-per-team.html).",
      },
    ],
  },
  points: [
    {
      t: "**Bắt đầu từ bounded context** — một service không nên trải qua hai bounded context; aggregate thường là ứng viên service tốt.",
      why: "Aggregate có độ gắn kết cao và là ranh giới persistence (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries). Service cắt ngang một aggregate thì một thay đổi cần transaction xuyên service. Tìm bounded context cùng domain expert: xem EventStorming tìm Bounded Context.",
    },
    {
      t: "**Tách sai: lockstep change** — hai service luôn phải deploy cùng nhau, mất lợi ích deploy độc lập.",
      why: "Richardson gọi đây là design-time coupling chặt, làm giảm năng suất (https://microservices.io/patterns/microservices.html). Thư viện dùng chung chứa model domain cũng gây lockstep; xem Shared Library hay Service riêng?",
    },
    {
      t: "**Tách sai: chatty** — hai service gọi nhau liên tục cho một thao tác thì có thể thuộc cùng một service.",
      why: "Azure dùng chính dấu hiệu này khi vẽ ranh giới service: hai chức năng tách ra mà gọi nhau quá nhiều thì nên gộp (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries).",
    },
    {
      t: "**Tách sai: transaction xuyên service** — một thay đổi dữ liệu cần ACID qua nhiều service; gom chức năng lại hoặc chấp nhận saga.",
      why: "Azure: đôi khi giữ consistency nghĩa là gom chức năng liên quan vào một service, nhưng không phải lúc nào cũng cần strong consistency (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries). Saga: xem Bản đồ Multi-step Processes.",
    },
    {
      t: "**Không chắc thì cắt thô trước** — tách một service làm hai dễ hơn dời chức năng qua lại giữa nhiều service.",
      why: "Lời khuyên trực tiếp của Azure: \"When in doubt, start with more coarse-grained microservices.\"",
    },
    {
      t: "**NFR cũng quyết ranh giới** — tải, dữ liệu hay yêu cầu bảo mật khác nhau có thể buộc tách thêm hoặc gộp lại.",
      why: "Ví dụ Drone Delivery tách Delivery History vì yêu cầu lưu trữ phân tích khác hẳn dữ liệu đang giao (https://learn.microsoft.com/en-us/azure/architecture/microservices/model/microservice-boundaries).",
    },
    {
      t: "**Database per service**: service khác chỉ đọc dữ liệu qua API hoặc event, không đọc thẳng bảng.",
      why: "Cách chọn service sở hữu từng bảng, và cách thay JOIN, khoá ngoại, transaction khi dữ liệu nằm ở nhiều service, có ở bài Database per Service & Data Ownership.",
    },
  ],
  sections: [
    {
      title: "DDD: bounded context, aggregate và các khái niệm đi kèm",
      intro: "Bộ từ vựng DDD dùng để vẽ ranh giới service; mỗi dòng một khái niệm để tra.",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Ubiquitous language", "Từ ngữ chung giữa business và code"],
            why: "Tên class, method dùng đúng thuật ngữ nghiệp vụ, nên trao đổi với chuyên gia domain chuyển thẳng thành code.",
          },
          {
            cells: ["Bounded context", "Phạm vi mà một model và thuật ngữ có nghĩa nhất quán"],
            why: "DDD chia model lớn thành nhiều bounded context, mỗi context một model thống nhất (https://martinfowler.com/bliki/BoundedContext.html). “Customer” ở Billing khác ở Shipping; một model Customer cho mọi nơi sẽ thành class khổng lồ.",
          },
          {
            cells: ["Context map", "Sơ đồ quan hệ giữa các bounded context"],
            why: "Phần strategic design của DDD: ai phụ thuộc ai, ai theo model của ai (https://martinfowler.com/bliki/BoundedContext.html). Lớp dịch giữa hai context xem Strangler Fig & Anti-Corruption Layer.",
          },
          ["Entity", "Có danh tính xuyên thời gian (Order #123)"],
          ["Value object", "Không danh tính, bất biến (Money 50 USD)"],
          {
            cells: ["Aggregate", "Cụm entity và value object, mọi tham chiếu từ ngoài đi qua root"],
            why: "Root giữ toàn vẹn cả cụm, nên luật bất biến (tổng đơn = tổng item) luôn được kiểm. Aggregate được nạp và lưu nguyên khối; transaction không vượt ranh giới aggregate (https://martinfowler.com/bliki/DDD_Aggregate.html).",
          },
          {
            cells: ["Domain event", "Sự kiện nghiệp vụ đã xảy ra (`OrderPlaced`)"],
            why: "Phần khác phản ứng mà aggregate không phải biết tới; nền tảng cho event-driven giữa các service.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Phỏng vấn: kể tên service theo nghiệp vụ, nói ai sở hữu dữ liệu nào, rồi nói luồng xuyên nhiều service chạy ra sao.",
      why: "Luồng xuyên nhiều service lộ ra chỗ khó nhất: nhất quán dữ liệu và xử lý lỗi giữa các service.",
    },
  ],
  cards: [
    [
      "Business capability khác subdomain ở đâu?",
      "Capability nhìn từ việc doanh nghiệp làm; subdomain nhìn từ bài toán DDD và phân loại core, supporting, generic.",
    ],
    [
      "Hai service luôn deploy cùng nhau nói lên điều gì?",
      "Ranh giới sai, coupling lúc thiết kế chặt. Gộp lại hoặc vẽ lại ranh giới.",
    ],
    [
      "Service quá nhỏ gây hại gì?",
      "Gọi nhau liên tục, latency cộng dồn, transaction xuyên service, mỗi tính năng sửa nhiều chỗ.",
    ],
  ],
  related: ["sys-arch-impact"],
});
