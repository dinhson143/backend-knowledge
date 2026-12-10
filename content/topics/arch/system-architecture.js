BK.topic({
  id: "system-architecture",
  track: "arch",
  section: "arch-main",
  title: "Monolith hay Microservices?",
  goal: "Biết khi nào giữ modular monolith, khi nào tách service",
  needs: ["code-architecture", "queue"],
  tldr: {
    t: "Bắt đầu bằng **Modular Monolith**, chỉ tách **Microservice** khi có lý do: scale riêng, team deploy độc lập, công nghệ khác hẳn. Event-driven và Serverless dùng kết hợp được.",
    why: "Tách service cho deploy và scale độc lập nhưng biến mọi tương tác thành gọi qua mạng. Modular monolith có ranh giới mà chưa trả chi phí phân tán.",
  },
  story: {
    problem: "Monolith lớn: memory leak một module sập cả hệ thống, deploy chờ 40 team; tách vội thì lỗi network, saga.",
    idea: "Giữ một deployable khi còn nhỏ, chia module rõ, chỉ tách khi có lý do scale hoặc team độc lập.",
    tradeoff: "Mỗi lần tách đổi lời gọi hàm lấy lời gọi mạng (chậm, có thể lỗi) và mất transaction chung.",
  },
  table: {
    head: ["Kiến trúc", "Ý tưởng chính", "Lợi", "Bất lợi", "Hợp khi"],
    rows: [
      {
        cells: [
          "Monolith",
          "Một app, một deploy, thường một DB",
          "Debug, transaction, deploy đều dễ",
          "Scale cả khối; một lỗi sập tất cả",
          "Sản phẩm mới, đội nhỏ",
        ],
        why: "Chung process nên gọi nhau là gọi hàm, ACID có sẵn. Nhưng chung số phận: một module hỏng hay cần scale là cả khối bị ảnh hưởng.",
      },
      {
        cells: [
          "Modular Monolith",
          "Một deployable, module có API và schema riêng",
          "Đơn giản mà vẫn có ranh giới",
          "Cần kỷ luật; vẫn scale, deploy chung",
          "Mặc định cho đa số đội",
        ],
        why: "Ranh giới module chuẩn bị sẵn đường tách mà chưa tốn chi phí mạng hay saga. Thiếu kỷ luật thì module gọi tắt vào nhau, quay về monolith rối.",
      },
      {
        cells: [
          "Microservices",
          "Mỗi service một nghiệp vụ, DB riêng",
          "Scale riêng, deploy độc lập, cô lập lỗi",
          "Network lỗi, saga, cần observability mạnh",
          "Nhiều team, ranh giới ổn định",
        ],
        why: "Process và DB riêng nên scale, deploy, lỗi tách biệt. Cái giá: dữ liệu ở nhiều DB nên mất transaction chung, và cần tracing để biết request đi đâu.",
      },
      {
        cells: [
          "Event-driven",
          "Phát event (`OrderPlaced`) lên broker, ai cần nghe",
          "Thêm consumer không sửa producer",
          "Khó theo dõi luồng; eventual consistency",
          "Nhiều bên phản ứng cùng sự kiện",
        ],
        why: "Broker giữ event khi consumer chậm, hấp thụ traffic đột biến. Phải xử lý trùng, thứ tự, schema event. Có hai topology: broker, nơi các service tự nghe và phát event tiếp (choreography), và mediator, nơi một thành phần điều phối từng bước (orchestration); so sánh ở Event-Driven Architecture.",
      },
      {
        cells: [
          "Serverless",
          "Viết function, nền tảng lo scale (Lambda)",
          "Không quản server; scale về 0",
          "Cold start, vendor lock-in, giới hạn thời gian chạy",
          "Tải lẻ tẻ, glue code, MVP",
        ],
        why: "Môi trường được tái dùng; cold start chỉ khi tạo môi trường mới (lần đầu, scale ra, sau thời gian rảnh). Mỗi lần chạy có timeout, tối đa 30 phút, nên việc dài phải chia bước (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html, https://docs.aws.amazon.com/lambda/latest/dg/configuration-timeout.html).",
      },
    ],
  },
  sections: [
    {
      title: "Các kiểu kiến trúc khác",
      intro: "Mỗi kiểu mạnh ở một vài đặc tính và yếu ở đặc tính khác. Cách xếp hạng đặc tính trước khi chọn kiểu có ở Architecture Characteristics & Trade-off.",
      table: {
        head: ["Kiến trúc", "Ý tưởng chính", "Mạnh ở", "Bẫy hay gặp", "Hợp khi"],
        rows: [
          {
            cells: [
              "N-tier (layered)",
              "Chia layer theo trách nhiệm, đặt các layer lên những tier máy riêng.",
              "Dễ hiểu, đưa hệ thống on-premise lên cloud mà ít phải sửa.",
              "Tier giữa chỉ chuyển tiếp CRUD; không deploy riêng được từng tính năng.",
              "Ứng dụng doanh nghiệp truyền thống, ít khi cập nhật.",
            ],
            why: "Layer trên chỉ gọi layer dưới: closed layer chỉ gọi layer liền dưới, open layer gọi được mọi layer bên dưới (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/n-tier). Tách tier ra máy riêng giúp scale và chịu lỗi (fault tolerance) tốt hơn, nhưng mỗi tier thêm một lần gọi mạng. Tier giữa chỉ chuyển tiếp CRUD xuống DB thì thêm latency mà không thêm logic nào. Một thay đổi thường chạm nhiều layer ngang, nên kiểu này hợp với domain ít đổi. Chia layer bên trong một codebase: xem Kiến trúc code: Layered đến Clean.",
          },
          {
            cells: [
              "Web-Queue-Worker",
              "Web front end nhận request, đẩy việc nặng qua queue cho worker.",
              "Đơn giản, scale front end và worker độc lập với nhau.",
              "Ghi DB xong mà chưa gửi được message thì worker không bao giờ chạy.",
              "Domain đơn giản nhưng có việc nặng, chạy lâu hoặc batch.",
            ],
            why: "Front end và worker đều stateless; worker chạy khi có message hoặc theo lịch (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/web-queue-worker). Front end ghi DB rồi chết trước khi gửi message thì phần việc của worker mất, nên Microsoft khuyên dùng transactional outbox (xem Outbox & CDC). Thiếu thiết kế cẩn thận, cả hai phần phình thành khối monolith, và schema hay code dùng chung tạo phụ thuộc ngầm.",
          },
          {
            cells: [
              "Pipes and filters (pipeline)",
              "Chia xử lý thành các filter nối nhau bằng pipe, mỗi filter làm một việc.",
              "Thêm, thay hoặc đổi thứ tự bước; scale riêng từng filter.",
              "Filter chậm nhất quyết định throughput; retry làm một bước chạy hai lần.",
              "Xử lý nhiều bước như resize ảnh, không cần trả lời đồng bộ.",
            ],
            why: "Throughput của pipeline bị chặn bởi filter, pipe hoặc tài nguyên chung có năng lực thấp nhất (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters). Filter có thể gửi kết quả đi rồi chết trước khi báo xong, nên retry gửi lại lần nữa; vì vậy mỗi filter phải idempotent. Kiểu này không hợp khi cần một transaction atomic xuyên nhiều filter. Cài đặt ở mức code: xem Chain & Pipeline.",
          },
          {
            cells: [
              "Microkernel (plug-in)",
              "Core nhỏ giữ luồng chính, tính năng thêm bằng plug-in qua extension point.",
              "Thêm tính năng mới mà không phải sửa và release lại core.",
              "Hợp đồng plug-in khó đổi; plug-in chạy chung process có thể làm hỏng core.",
              "Sản phẩm cần khách hàng hoặc bên thứ ba tự mở rộng.",
            ],
            why: "Đây là cùng ý với Plug-in Architecture & Extension Point, chỉ áp cho cả hệ thống thay vì một module. Cách core tìm, nạp, kiểm version và cô lập plug-in nằm ở bài đó.",
          },
          {
            cells: [
              "Space-based",
              "Mỗi processing unit giữ dữ liệu trong data grid trên RAM, DB được ghi sau.",
              "Chịu tải đột biến rất lớn vì request không phải chờ DB.",
              "DB được ghi bất đồng bộ, node chết trước khi flush là mất cập nhật.",
              "Tải đột biến cực cao, khó đoán trước, mà DB không theo kịp.",
            ],
            why: "Tên và mô hình lấy từ sách Fundamentals of Software Architecture (https://www.oreilly.com/library/view/fundamentals-of-software/9781492043447/). Processing unit là một bản app chạy độc lập; data grid là vùng nhớ RAM dùng chung của nhiều node. Data grid như Apache Ignite đứng trước DB: đọc bằng read-through, ghi bằng write-behind, tức gom update rồi flush bất đồng bộ (https://ignite.apache.org/docs/latest/persistence/external-storage). Tài liệu Ignite cảnh báo write-behind có thể mất update khi node chết. Nhờ vậy DB không còn là nút cổ chai, đổi lại DB không còn giữ bản dữ liệu mới nhất.",
          },
          {
            cells: [
              "SOA với ESB",
              "Service chia theo nghiệp vụ, ESB đứng giữa định tuyến và đổi định dạng.",
              "Nối nhiều hệ thống cũ khác giao thức qua một điểm chung.",
              "ESB là single point of failure; service dần dính chặt vào nhau.",
              "Tích hợp nhiều hệ thống doanh nghiệp đã có sẵn.",
            ],
            why: "SOA là service-oriented architecture; ESB (enterprise service bus) là bus tích hợp trung tâm. ESB nhận request, định tuyến tới service đích và chuyển sang định dạng service đó hiểu được; ESB chết thì client và service không gọi được nhau (https://aws.amazon.com/what-is/service-oriented-architecture/). AWS coi microservices là bước tiến hoá của SOA: service nhỏ hơn, tự công bố API nhẹ và chấp nhận nhân bản dữ liệu thay vì dùng chung, nên không cần bus trung tâm.",
          },
        ],
      },
    },
    {
      title: "Những điều hay bị hỏi",
      points: [
        {
          t: "**Distributed monolith**: nhiều service nhưng chung DB hoặc phải deploy cùng lúc. Chịu đủ cái khó, không có cái lợi.",
          why: "Đổi schema phải phối hợp mọi service, không team nào deploy độc lập. Chung DB có chủ đích mà service vẫn deploy riêng: xem Service-based Architecture.",
        },
        {
          t: "**Conway’s Law**: kiến trúc phản chiếu cấu trúc giao tiếp của tổ chức; ranh giới service nên khớp ranh giới team.",
          why: "Conway (1968): tổ chức thiết kế hệ thống sẽ tạo ra bản sao cấu trúc giao tiếp của chính nó (https://www.melconway.com/Home/Committees_Paper.html). Hai team phải thống nhất mỗi lần đổi sẽ tạo ra hai module dính chặt. Xem Team Topologies & Inverse Conway.",
        },
        {
          t: "**Database per service**: service khác lấy dữ liệu qua API hoặc event, không đọc thẳng bảng.",
          why: "Đọc thẳng bảng thì schema thành contract ngầm: đổi cột là phá service khác mà không ai biết. Xem Service Decomposition.",
        },
        "**Transaction xuyên service**: không có ACID, dùng saga. Xem Bản đồ Multi-step Processes.",
        "**CQRS**: tách mô hình ghi và đọc, read model trễ hơn một chút. Xem CQRS & Read Model.",
        "**Strangler Fig**: tách monolith dần từng phần, không viết lại một lần. Xem Strangler Fig & Anti-Corruption Layer.",
      ],
    },
  ],
  tips: [
    "Đừng mở đầu bằng microservices trừ khi đề cần; nêu rõ lý do tách từng service.",
    {
      t: "Tách theo bounded context (DDD), không theo tầng kỹ thuật (“service DB”, “service API”).",
      why: "Tách theo tầng thì mỗi tính năng phải sửa nhiều service cùng lúc, đúng loại coupling cần tránh.",
    },
  ],
  related: ["saga"],
  cards: [
    [
      "Modular monolith khác monolith thường ở đâu?",
      "Vẫn một deployable nhưng module có API nội bộ và dữ liệu riêng, nên khi cần tách thành service được.",
    ],
    [
      "Distributed monolith là gì?",
      "Nhiều service nhưng chung DB hoặc deploy cùng nhau: chịu phức tạp phân tán mà không deploy, scale độc lập.",
    ],
    [
      "Khi nào nên tách microservice?",
      "Một phần cần scale khác hẳn, team cần deploy độc lập, hoặc cần công nghệ khác; và ranh giới nghiệp vụ đã ổn định.",
    ],
  ],
});
