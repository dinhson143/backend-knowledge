BK.topic({
  id: "arch-team-topologies",
  track: "arch",
  section: "arch-main",
  title: "Team Topologies & Inverse Conway",
  goal: "Chia team theo bốn loại và ba kiểu tương tác để ranh giới team dẫn ranh giới service",
  needs: ["system-architecture", "service-decomposition"],
  tldr: {
    t: "**Inverse Conway maneuver**: đổi cấu trúc team trước để kiến trúc mong muốn tự hình thành. **Team Topologies** cho bốn loại team và ba kiểu tương tác để giảm **cognitive load** của stream-aligned team.",
    why: "Conway's Law: tổ chức thiết kế hệ thống sẽ tạo ra thiết kế sao chép cấu trúc giao tiếp của nó; inverse Conway cố ý đổi tổ chức để khuyến khích kiến trúc mong muốn (https://martinfowler.com/bliki/ConwaysLaw.html). Team Topologies được thiết kế dựa trên ảnh hưởng của Conway's Law (https://martinfowler.com/bliki/TeamTopologies.html).",
  },
  story: {
    problem: "Muốn tách service order và payment, nhưng một team giữ cả hai nên code lại dính vào nhau.",
    idea: "Vẽ team theo luồng giá trị trước; mỗi team sở hữu một phần hệ thống, giao tiếp với team khác qua interface rõ.",
    tradeoff: "Đổi tổ chức chậm và tốn kém; chia team sai thì kiến trúc sai theo.",
  },
  diagrams: [
    {
      src: "content/svg/arch-team-topologies-shop.svg",
      caption: "Bốn bước inverse Conway cho một shop online, với đủ bốn loại team và ba kiểu tương tác của Team Topologies.",
      source: "https://teamtopologies.com/key-concepts",
    },
  ],
  table: {
    head: ["Loại team", "Việc chính", "Dấu hiệu làm đúng"],
    rows: [
      {
        cells: ["Stream-aligned", "Giao trọn một luồng giá trị, thường theo một mảng nghiệp vụ.", "Tự build, deploy, vận hành phần của mình."],
        why: "Đây là loại team chính; mỗi team full-stack và full-lifecycle, chịu trách nhiệm cả luồng giá trị cho khách hàng của mình (https://martinfowler.com/bliki/TeamTopologies.html). Fowler ghi lý tưởng mỗi team là một two-pizza team.",
      },
      {
        cells: ["Platform", "Cung cấp sản phẩm nội bộ giúp stream-aligned team giao hàng nhanh hơn.", "Team khác tự dùng dịch vụ, không cần mở ticket."],
        why: "Lợi ích chính của platform là giảm cognitive load cho stream-aligned team, nên platform team phải làm dịch vụ của mình như một sản phẩm (https://martinfowler.com/bliki/TeamTopologies.html).",
      },
      {
        cells: ["Enabling", "Giúp stream-aligned team vượt trở ngại và học kỹ năng còn thiếu.", "Team được giúp tự làm được sau một thời gian."],
        why: "Enabling team không đi viết và ép chuẩn, mà dạy và coach để team khác tự chủ hơn (https://martinfowler.com/bliki/TeamTopologies.html). Trang Team Topologies thêm việc phát hiện năng lực còn thiếu (https://teamtopologies.com/key-concepts).",
      },
      {
        cells: ["Complicated-subsystem", "Giữ phần cần chuyên môn sâu như toán, thuật toán phức tạp.", "Stream-aligned team dùng được mà không cần hiểu bên trong."],
        why: "Mục tiêu của loại team này là giảm cognitive load cho các stream-aligned team dùng subsystem đó (https://martinfowler.com/bliki/TeamTopologies.html).",
      },
    ],
  },
  sections: [
    {
      title: "Ba kiểu tương tác giữa các team",
      table: {
        head: ["Kiểu", "Là gì", "Hợp khi"],
        rows: [
          {
            cells: ["Collaboration", "Hai team làm sát nhau trong thời gian định trước.", "Cần khám phá cái mới, interface chưa rõ."],
            why: "Collaboration là kiểu hợp tác chặt nhất; với platform, nên coi nó là tạm thời cho tới khi platform đủ chín để chuyển sang X-as-a-Service (https://martinfowler.com/bliki/TeamTopologies.html).",
          },
          {
            cells: ["X-as-a-Service", "Một team cung cấp, team kia dùng như một dịch vụ.", "Interface đã ổn định, cần ít trao đổi."],
            why: "Một team cung cấp và một team dùng thứ gì đó \"as a Service\", với tương tác tối thiểu nên chi phí phối hợp thấp và ranh giới rõ (https://teamtopologies.com/key-concepts).",
          },
          {
            cells: ["Facilitating", "Một team giúp và mentor team khác.", "Enabling team đưa kỹ năng mới vào stream-aligned team."],
            why: "Facilitating mang vai trò coaching để team được giúp tự chủ hơn, không phải ép chuẩn (https://martinfowler.com/bliki/TeamTopologies.html). Trang Key Concepts dùng cả tên facilitation (https://teamtopologies.com/key-concepts).",
          },
        ],
      },
    },
    {
      title: "Áp dụng inverse Conway maneuver",
      intro: "Bốn bước đi từ kiến trúc mong muốn tới cấu trúc team, rồi để giao tiếp giữa team giữ ranh giới.",
      flow: true,
      points: [
        {
          t: "**Vẽ kiến trúc đích** — xác định service hoặc module theo nghiệp vụ mà bạn muốn có.",
          why: "Ranh giới đích nên theo bounded context hoặc business capability. Xem Service Decomposition.",
        },
        {
          t: "**Chia team theo ranh giới đó** — mỗi stream-aligned team sở hữu trọn một phần.",
          why: "Fowler: tổ chức các team tự chủ như vậy là dùng Conway's Law để khuyến khích service tự chủ tương ứng (https://martinfowler.com/bliki/ConwaysLaw.html).",
        },
        {
          t: "**Chọn kiểu tương tác** — ghi rõ cặp team nào collaboration, cặp nào X-as-a-Service.",
          why: "Kiểu tương tác quyết định lượng giao tiếp giữa hai team, và theo Conway, quyết định hai phần code dính nhau tới đâu.",
        },
        {
          t: "**Xem lại khi đổi** — chuyển collaboration sang X-as-a-Service khi interface đã ổn định.",
          why: "Nếu để collaboration kéo dài, hai team phải giao tiếp dày đặc, và theo Conway's Law code của hai bên sẽ dần dính vào nhau.",
        },
      ],
    },
    {
      title: "Áp vào dữ liệu: Data Mesh",
      intro: "Data Mesh chia việc dữ liệu phân tích theo domain; hai vai chính của nó khớp với hai loại team trong Team Topologies.",
      points: [
        {
          t: "**Domain team giữ data product** — team nghiệp vụ tự phục vụ dữ liệu phân tích của mình, giống stream-aligned team.",
          why: "Data product là bộ dữ liệu phân tích được phục vụ như một sản phẩm: có chủ, có cam kết chất lượng. Data Mesh để domain sở hữu và phục vụ dữ liệu này, mỗi domain team có thể phục vụ một hoặc nhiều data product (https://martinfowler.com/articles/data-mesh-principles.html). Team có thêm vai data product owner, chịu các thước đo chất lượng và hiểu rõ ai dùng dữ liệu. Vai data product developer xây, vận hành code biến đổi dữ liệu từ hệ thống nghiệp vụ thành data product.",
        },
        {
          t: "**Self-serve data platform là platform team** — cung cấp hạ tầng để domain team tự tạo data product, không mở ticket.",
          why: "Kỹ năng dựng hạ tầng dữ liệu rất chuyên sâu, khó nhân bản ở mọi domain, nên platform gom nó lại và giấu độ phức tạp của vòng đời data product (https://martinfowler.com/articles/data-mesh-principles.html). Domain team dùng abstraction của platform để tự tạo và dùng data product, đúng kiểu X-as-a-Service. Đó cũng là việc giảm cognitive load mà Team Topologies giao cho platform team.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Coi inverse Conway là phép màu** — đổi sơ đồ tổ chức không tự sửa code đã dính.",
          why: "Fowler viết inverse Conway maneuver hữu ích nhưng không vạn năng (https://martinfowler.com/bliki/ConwaysLaw.html). Code cũ vẫn phải tách dần; xem Strangler Fig & Anti-Corruption Layer.",
        },
        {
          t: "**Tách service khi chỉ một team** — một nhóm nói chuyện dày đặc sẽ tạo ra monolith.",
          why: "Fowler: một hai chục người vẫn giao tiếp sâu và không chính thức được, nên Conway's Law cho thấy họ sẽ tạo ra monolith (https://martinfowler.com/bliki/ConwaysLaw.html). Xem Monolith hay Microservices?.",
        },
        "**Platform không làm như sản phẩm** — team dùng phải mở ticket chờ, cognitive load không giảm.",
        {
          t: "**Ép mọi team vào bốn khuôn** — tổ chức phức tạp có những team không vừa loại nào.",
          why: "Fowler nói rõ tổ chức phức tạp không chia gọn được thành bốn loại team và ba kiểu tương tác; mô hình là điểm khởi đầu (https://martinfowler.com/bliki/TeamTopologies.html).",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn senior: khi đề xuất tách service, nói luôn team nào sở hữu và hai team tương tác theo kiểu nào.",
  ],
  cards: [
    ["Inverse Conway maneuver là gì?", "Cố ý đổi cấu trúc team và đường giao tiếp trước để kiến trúc phần mềm mong muốn hình thành theo."],
    ["Platform team và enabling team khác nhau ở đâu?", "Platform cung cấp dịch vụ nội bộ để dùng kiểu X-as-a-Service; enabling dạy kỹ năng rồi rút ra."],
    ["Vì sao collaboration nên là tạm thời?", "Nó tốn giao tiếp nhiều; khi interface ổn định, chuyển sang X-as-a-Service để hai team độc lập."],
  ],
});
