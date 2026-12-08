BK.topic({
  id: "arch-ddd-context-map",
  track: "arch",
  section: "arch-main",
  title: "Context Map trong Strategic DDD",
  goal: "Vẽ quan hệ giữa các bounded context và chọn pattern tích hợp cho từng cặp",
  needs: ["service-decomposition", "strangler-fig"],
  tldr: {
    t: "**Context map** vẽ mọi bounded context và quan hệ giữa chúng: bên nào **upstream**, bên nào **downstream**, dịch model ở đâu. Mỗi quan hệ gắn một pattern: shared kernel, customer/supplier, conformist, ACL, open host service.",
    why: "Evans: xác định từng model, đặt tên bounded context, rồi mô tả điểm tiếp xúc giữa các model, ghi rõ chỗ dịch, chỗ chia sẻ, cơ chế cô lập và mức ảnh hưởng (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Không có bản đồ chung, team khác vô tình làm nhoè ranh giới và các context rò vào nhau.",
  },
  story: {
    problem: "Service Billing đọc thẳng model Order của team khác; team kia đổi một field là Billing hỏng.",
    idea: "Ghi rõ ai upstream, ai downstream và chọn cách tích hợp: theo model của họ, dịch qua lớp riêng, hay hợp tác.",
    tradeoff: "Pattern càng cô lập thì càng tốn công dịch và bảo trì; pattern càng chung thì càng phụ thuộc team kia.",
  },
  diagrams: [
    {
      src: "content/svg/arch-ddd-context-map-shop.svg",
      caption: "Context map của một shop với mỗi cạnh đi từ upstream sang downstream và gắn một pattern riêng.",
      source: "https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf",
    },
  ],
  table: {
    head: ["Pattern", "Quan hệ", "Chọn khi"],
    rows: [
      {
        cells: ["Partnership", "Hai team cùng lên kế hoạch và cùng tiến hoá interface.", "Một bên trễ thì cả hai cùng thất bại."],
        why: "Evans: khi thất bại ở một context làm cả hai thất bại, lập partnership với kế hoạch phối hợp và quản lý tích hợp chung; tính năng phụ thuộc nhau ra cùng một release (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
      },
      {
        cells: ["Shared kernel", "Hai context chung một phần model và code nhỏ; đổi phải hỏi bên kia.", "Hai team làm sát nhau, phần chung nhỏ."],
        why: "Evans: giữ kernel nhỏ, có ranh giới rõ, kèm phần code hoặc schema tương ứng; tích hợp liên tục để giữ ubiquitous language của hai team khớp nhau (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
      },
      {
        cells: ["Customer/supplier", "Upstream đưa nhu cầu của downstream vào kế hoạch của mình.", "Upstream có động lực phục vụ downstream."],
        why: "Evans: thương lượng và lên ngân sách cho yêu cầu của downstream; acceptance test viết chung chạy trong CI của upstream để upstream đổi mà không sợ phá downstream (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Xem Contract Testing.",
      },
      {
        cells: ["Conformist", "Downstream theo nguyên model của upstream, không dịch.", "Upstream không chịu đổi và model của họ đủ dùng."],
        why: "Evans: bỏ hẳn chi phí dịch bằng cách bám theo model upstream; model không lý tưởng cho app nhưng tích hợp đơn giản hơn rất nhiều và hai bên chung ngôn ngữ (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
      },
      {
        cells: ["Anticorruption layer", "Downstream dựng lớp cô lập dịch model upstream sang model của mình.", "Model upstream yếu hoặc không hợp nhưng vẫn phải tích hợp."],
        why: "Lớp này gọi hệ kia qua interface sẵn có, gần như không cần hệ kia sửa gì, và dịch một hoặc hai chiều (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Cách dựng khi chuyển hệ cũ xem Strangler Fig & Anti-Corruption Layer.",
      },
      {
        cells: ["Open host service", "Upstream mở một protocol chung cho mọi bên cần tích hợp.", "Nhiều context cùng tích hợp với một subsystem."],
        why: "Viết translator riêng cho từng bên làm team sa lầy; protocol chung được mở rộng cho nhu cầu mới, trừ nhu cầu riêng của một team thì dùng translator riêng để protocol giữ gọn (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
      },
      {
        cells: ["Published language", "Ngôn ngữ trao đổi có tài liệu, tách khỏi model nội bộ hai bên.", "Cần một định dạng chung, thường đi cùng open host service."],
        why: "Dùng thẳng model nội bộ làm định dạng trao đổi thì model đó bị đóng băng, không đổi theo nhu cầu mới được. Nhiều ngành có chuẩn trao đổi dữ liệu làm published language (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Xem API Schema Governance.",
      },
      {
        cells: ["Separate ways", "Không tích hợp; mỗi context tự giải bài của mình.", "Hai nhóm chức năng không có quan hệ đáng kể."],
        why: "Evans: tích hợp luôn tốn kém và đôi khi lợi ích nhỏ, nên tách hẳn để mỗi bên có lời giải đơn giản, chuyên biệt (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
      },
    ],
  },
  sections: [
    {
      title: "Ba kiểu phụ thuộc giữa hai context",
      table: {
        head: ["Kiểu", "Nghĩa", "Pattern thường đi kèm"],
        rows: [
          {
            cells: ["Upstream/downstream", "Việc của upstream ảnh hưởng downstream, chiều ngược lại thì không đáng kể.", "Customer/supplier, conformist, ACL, open host service."],
            why: "Evans ví hai thành phố bên một con sông: ô nhiễm ở thượng nguồn chủ yếu hại thành phố hạ nguồn. Upstream có thể thành công bất kể downstream ra sao (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
          },
          {
            cells: ["Mutually dependent", "Cả hai phải cùng giao xong thì mới tính là thành công.", "Partnership, shared kernel."],
            why: "Kể cả khi phụ thuộc kỹ thuật chỉ một chiều, hai dự án vẫn phụ thuộc lẫn nhau nếu hệ được dùng gần như vô giá trị khi thiếu hệ dùng nó (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
          },
          ["Free", "Việc ở context khác gần như không ảnh hưởng việc giao hàng.", "Separate ways."],
        ],
      },
    },
    {
      title: "Vẽ một context map",
      flow: true,
      points: [
        {
          t: "**Liệt kê model** — đặt tên mỗi bounded context, kể cả model ngầm trong hệ cũ.",
          why: "Evans yêu cầu tính cả model ngầm của subsystem không hướng đối tượng, và đưa tên context vào ubiquitous language (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Cách tìm ranh giới context nằm ở Service Decomposition; tìm ứng viên bằng workshop: xem EventStorming tìm Bounded Context.",
        },
        {
          t: "**Vẽ điểm tiếp xúc** — nối các context có trao đổi, ghi chiều upstream và downstream.",
          why: "Chiều phụ thuộc quyết định ai có quyền đổi model và ai phải chịu khi model đổi.",
        },
        {
          t: "**Gắn pattern cho từng cạnh** — ghi rõ chỗ dịch, chỗ chia sẻ, chỗ theo nguyên model.",
          why: "Một context có open host service vẫn có thể có quan hệ khác với context không phải client của nó, nên pattern gắn theo cạnh chứ không theo node (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
        },
        {
          t: "**Vẽ hiện trạng trước** — ghi đúng quan hệ đang có, cải tạo để sau.",
          why: "Evans: \"Map the existing terrain. Take up transformations later.\" Vẽ quan hệ mong muốn thay cho quan hệ thật thì bản đồ không giúp ra quyết định.",
        },
      ],
    },
    {
      title: "Chọn pattern và bẫy hay gặp",
      points: [
        {
          t: "**Upstream không hợp tác** — chọn conformist khi model của họ đủ tốt, ACL khi nó sẽ làm hỏng model của mình.",
          why: "Evans: hứa hẹn thiện chí của upstream khó thành hiện thực, downstream lên kế hoạch dựa vào đó sẽ trễ. Model hệ cũ thường yếu nên khó conform, đó là lúc ACL đáng chi phí (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
        },
        {
          t: "**Nhiều bên cùng tích hợp** — upstream mở open host service với published language thay vì làm adapter cho từng bên.",
          why: "Client của open host service là downstream; một số chọn conformist, số khác dựng ACL (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Suy luận: schema event có tài liệu và version trên broker đóng vai published language.",
        },
        {
          t: "**Shared kernel phình to** — phần chung lớn dần biến hai service thành distributed monolith.",
          why: "Evans nhấn mạnh giữ kernel nhỏ và mọi thay đổi phải hỏi team kia; khi kiểm soát hoặc giao tiếp giữa hai team không đủ thì không giữ nổi shared kernel (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf).",
        },
        {
          t: "**Big ball of mud** — khoanh ranh giới quanh vùng lộn xộn, không mô hình hoá tinh tế bên trong.",
          why: "Evans: đừng cố áp mô hình phức tạp trong context đó, và canh chừng nó lan sang context khác (https://www.domainlanguage.com/wp-content/uploads/2016/05/DDD_Reference_2015-03.pdf). Context mới nói chuyện với nó qua ACL.",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn: khi tích hợp hệ cũ hoặc bên thứ ba, nói rõ mình là downstream và chọn conformist hay ACL.",
  ],
  cards: [
    ["Conformist khác anticorruption layer ở đâu?", "Conformist dùng nguyên model upstream, không dịch; ACL dịch model upstream sang model riêng để giữ model mình sạch."],
    ["Khi nào dùng open host service?", "Khi nhiều context cùng tích hợp với một subsystem; mở một protocol chung, thường kèm published language."],
    ["Customer/supplier giữ upstream không phá downstream bằng cách nào?", "Acceptance test viết chung, chạy trong CI của upstream, cùng việc đưa nhu cầu downstream vào kế hoạch."],
  ],
});
