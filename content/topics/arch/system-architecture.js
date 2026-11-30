BK.topic({
  id: "system-architecture",
  track: "arch",
  section: "arch-main",
  title: "Monolith hay Microservices?",
  goal: "Biết khi nào giữ modular monolith, khi nào tách service",
  needs: ["code-architecture", "queue"],
  tldr: {
    t: "Bắt đầu bằng **Modular Monolith**, chỉ tách **Microservice** khi có lý do cụ thể: scale riêng, team deploy độc lập, công nghệ khác hẳn. Event-driven và Serverless dùng kết hợp được.",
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
          "Phát event (`OrderPlaced`) lên broker, ai cần thì nghe",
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
          "Cold start, vendor lock-in, đắt khi tải cao",
          "Tải lẻ tẻ, glue code, MVP",
        ],
        why: "Môi trường được tái dùng; cold start chỉ khi tạo môi trường mới (lần đầu, scale ra, sau thời gian rảnh). Tải cao liên tục thì trả theo lần chạy đắt hơn máy chạy sẵn (https://docs.aws.amazon.com/lambda/latest/dg/lambda-runtime-environment.html).",
      },
    ],
  },
  sections: [
    {
      title: "Những điều hay bị hỏi",
      points: [
        {
          t: "**Distributed monolith**: nhiều service nhưng chung DB hoặc phải deploy cùng lúc. Chịu đủ cái khó, không có cái lợi.",
          why: "Đổi schema phải phối hợp mọi service, không team nào deploy độc lập.",
        },
        {
          t: "**Conway’s Law**: kiến trúc phản chiếu cấu trúc giao tiếp của tổ chức; ranh giới service nên khớp ranh giới team.",
          why: "Hai team phải thống nhất mỗi lần đổi sẽ tạo ra hai module dính chặt.",
        },
        {
          t: "**Database per service**: service khác lấy dữ liệu qua API hoặc event, không đọc thẳng bảng.",
          why: "Đọc thẳng bảng thì đổi schema phá họ mà không ai biết.",
        },
        {
          t: "**Transaction xuyên service**: không có ACID; dùng Saga + compensating action, hoặc outbox để phát event tin cậy.",
          why: "ACID cần một DB điều phối khoá và commit. Hai DB thì mỗi bên chỉ commit được phần mình, nên phải có bước bù khi một bên lỗi.",
        },
        {
          t: "**CQRS**: tách mô hình ghi và đọc, thường đi cùng event-driven để dựng read model riêng.",
          why: "Mô hình tốt cho ghi (chuẩn hoá) thường tệ cho đọc (join, aggregate). Đổi lại, read model trễ hơn write model một chút.",
        },
        {
          t: "+ **Strangler Fig**: tách monolith dần: tính năng mới viết bên ngoài, rồi chuyển từng phần hành vi cũ sang, không viết lại một lần.",
          why: "Mỗi phần nhỏ nên rủi ro thấp và có giá trị sớm; viết lại toàn bộ một lần thường thất bại (https://martinfowler.com/bliki/StranglerFigApplication.html).",
        },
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
