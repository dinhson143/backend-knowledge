BK.topic({
  id: "arch-c4-model",
  track: "arch",
  section: "arch-main",
  title: "C4 Model: vẽ sơ đồ kiến trúc",
  goal: "Vẽ sơ đồ kiến trúc theo các mức zoom của C4 để mỗi nhóm người đọc đều hiểu",
  needs: ["system-architecture"],
  tldr: {
    t: "**C4 model** vẽ kiến trúc theo **mức zoom**: system context, container, component, code. Phần lớn team chỉ cần **hai mức đầu**. Mỗi sơ đồ có tiêu đề, chú giải và nhãn trên mọi đường nối.",
    why: "Bốn mức zoom kể các câu chuyện khác nhau cho các nhóm người đọc khác nhau. C4 ghi rõ không cần vẽ đủ bốn mức, chỉ vẽ mức nào thêm giá trị (https://c4model.com/diagrams).",
  },
  story: {
    problem: "Sơ đồ trên wiki trộn server, class và queue trong một hình; mỗi người đọc hiểu một kiểu.",
    idea: "Tách theo mức zoom, mỗi mức trả lời một câu hỏi cho một nhóm người đọc, cùng một bộ khái niệm.",
    tradeoff: "Phải giữ sơ đồ khớp với hệ thống; sơ đồ mức thấp vẽ tay lỗi thời rất nhanh.",
  },
  diagrams: [
    {
      src: "content/svg/arch-c4-model-zoom.svg",
      caption: "Ba mức zoom đầu của C4 cho một hệ thống đặt hàng, mỗi phần tử ghi loại và technology, đường nối giữa container ghi protocol.",
      source: "https://c4model.com/diagrams",
    },
  ],
  table: {
    head: ["Mức", "Trả lời câu hỏi", "Ai đọc", "Có nên vẽ"],
    rows: [
      {
        cells: ["System context", "Hệ thống phục vụ ai và nói chuyện với hệ thống nào khác?", "Mọi người, kể cả người không làm kỹ thuật.", "Nên, với mọi team."],
        why: "Phạm vi là một software system; tâm điểm là người dùng và các hệ thống khác. Sơ đồ bỏ qua technology, protocol và chi tiết mức thấp để đưa được cho người không làm kỹ thuật (https://c4model.com/diagrams/system-context).",
      },
      {
        cells: ["Container", "Hệ thống gồm những ứng dụng và kho dữ liệu nào, gọi nhau bằng gì?", "Architect, developer và người vận hành.", "Nên, với mọi team."],
        why: "Phạm vi là một software system, phần tử chính là các container bên trong nó. Clustering, load balancer, replication, failover không vẽ ở đây vì chúng đổi theo môi trường (https://c4model.com/diagrams/container).",
      },
      {
        cells: ["Component", "Một container chia thành những khối trách nhiệm nào?", "Architect và developer.", "Chỉ khi thêm giá trị."],
        why: "Phạm vi là một container. C4 khuyên chỉ vẽ khi thấy có ích, và nên sinh tự động nếu là tài liệu sống lâu (https://c4model.com/diagrams/component).",
      },
      {
        cells: ["Code", "Một component gồm những class, interface nào?", "Architect và developer.", "Không, IDE sinh được khi cần."],
        why: "Phạm vi là một component. C4 không khuyên vẽ cho tài liệu sống lâu, vì phần lớn IDE sinh được mức chi tiết này theo yêu cầu (https://c4model.com/diagrams/code).",
      },
    ],
  },
  sections: [
    {
      title: "Bốn khối dựng sơ đồ",
      table: {
        head: ["Khối", "Là gì", "Ví dụ"],
        rows: [
          ["Person", "Người hoặc vai trò dùng hệ thống.", "Khách hàng, nhân viên kho."],
          ["Software system", "Hệ thống phần mềm mà người dùng sử dụng, gồm một hoặc nhiều container.", "Hệ thống đặt hàng, cổng thanh toán bên ngoài."],
          {
            cells: ["Container", "Ứng dụng hoặc kho dữ liệu chạy riêng, có ranh giới runtime của nó.", "API server, SPA, Lambda, PostgreSQL, bucket S3."],
            why: "C4 định nghĩa container là ranh giới runtime quanh code đang chạy hoặc dữ liệu đang lưu, và ghi rõ không phải Docker. Hai container là hai process space gọi nhau qua inter-process hoặc remote, thường là JSON qua HTTPS (https://c4model.com/abstractions/container).",
          },
          {
            cells: ["Component", "Khối trách nhiệm bên trong một container, do code hiện thực.", "Module thanh toán, `OrderRepository`."],
            why: "Một container chứa một hoặc nhiều component, mỗi component do một hoặc nhiều phần tử code hiện thực như class, interface, function (https://c4model.com/abstractions).",
          },
        ],
      },
    },
    {
      title: "Sơ đồ phụ",
      table: {
        head: ["Sơ đồ", "Cho thấy gì", "Khi nào vẽ"],
        rows: [
          {
            cells: ["System landscape", "Mọi software system trong một tổ chức hoặc phòng ban.", "Tổ chức lớn có nhiều hệ thống."],
            why: "Về bản chất là system context không xoay quanh một hệ thống cụ thể; C4 khuyên dùng, nhất là ở tổ chức lớn (https://c4model.com/diagrams/system-landscape).",
          },
          {
            cells: ["Dynamic", "Các phần tử phối hợp lúc chạy cho một use case.", "Luồng phức tạp hoặc pattern lặp lại."],
            why: "Sơ đồ bố trí tự do, các tương tác được đánh số. Phạm vi là một tính năng hay use case; C4 khuyên dùng tiết chế, cho tương tác thú vị hoặc lặp lại (https://c4model.com/diagrams/dynamic).",
          },
          {
            cells: ["Deployment", "Container instance chạy trên deployment node nào trong một môi trường.", "Nên vẽ, mỗi môi trường một sơ đồ."],
            why: "Deployment node là nơi một instance chạy: máy vật lý, VM, container hạ tầng hoặc môi trường thực thi, lồng nhau được. Đây là chỗ vẽ load balancer, replica, failover (https://c4model.com/diagrams/deployment).",
          },
        ],
      },
    },
    {
      title: "Luật ký hiệu",
      points: [
        {
          t: "**Tiêu đề và chú giải**: tiêu đề nêu loại và phạm vi sơ đồ; chú giải giải thích hình, màu, kiểu viền, kiểu đường.",
          why: "Ví dụ tiêu đề \"System Context diagram for My Software System\". Viết tắt nghiệp vụ hay kỹ thuật phải hiểu được với mọi người đọc, hoặc giải nghĩa trong chú giải (https://c4model.com/diagrams/notation).",
        },
        {
          t: "**Mỗi phần tử** ghi loại, một câu trách nhiệm, và technology nếu là container hoặc component.",
          why: "Loại là Person, Software System, Container hoặc Component. Thiếu technology thì người đọc không biết container là SPA hay API server (https://c4model.com/diagrams/notation).",
        },
        {
          t: "**Mỗi đường nối một chiều**, nhãn cụ thể theo đúng chiều; giữa hai container ghi protocol.",
          why: "C4 khuyên tránh nhãn một chữ như \"Uses\". Đường giữa container thường là giao tiếp liên process nên cần ghi technology hoặc protocol, ví dụ JSON/HTTPS (https://c4model.com/diagrams/notation).",
        },
        {
          t: "**C4 không quy định ký hiệu**: dùng hình hộp, UML hay ArchiMate đều được, miễn có chú giải.",
          why: "Màu tuỳ chọn nhưng phải nhất quán giữa các sơ đồ, và nên đọc được khi in đen trắng hoặc với người mù màu (https://c4model.com/diagrams/notation).",
        },
      ],
    },
  ],
  tips: [
    { t: "Phỏng vấn system design: vẽ HLD như container diagram và ghi protocol trên mỗi mũi tên.", why: "Replica và load balancer thuộc deployment diagram. Để dành chúng tới lúc bàn scale hoặc failover, đừng nhồi vào sơ đồ đầu tiên." },
    {
      t: "Chọn công cụ lưu sơ đồ dạng text trong git cạnh source để review được trong PR.",
      why: "Trang tooling của C4 đặt câu hỏi chọn công cụ: dữ liệu có nằm trong git cạnh source không, có diff dễ trong pull request không (https://c4model.com/tooling).",
    },
  ],
  cards: [
    ["Container trong C4 có phải Docker container không?", "Không. Container là ứng dụng hoặc kho dữ liệu có ranh giới runtime riêng, như web app, database, Lambda; đôi khi trùng với một Docker container."],
    ["Team mới nên vẽ những mức nào?", "System context và container: C4 khuyên mọi team vẽ hai mức này; component chỉ khi thêm giá trị, code thì để IDE sinh."],
    ["Load balancer và replica vẽ ở sơ đồ nào?", "Deployment diagram, mỗi môi trường một sơ đồ, vì chúng đổi theo môi trường; container diagram không vẽ chúng."],
  ],
});
