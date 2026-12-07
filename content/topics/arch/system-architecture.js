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
        why: "Broker giữ event khi consumer chậm, hấp thụ traffic đột biến. Phải xử lý trùng, thứ tự, schema event.",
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
