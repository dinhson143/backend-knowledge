// Ranh giới: định nghĩa bounded context, aggregate và tiêu chí cắt service nằm ở service-decomposition.
// Bài này: workshop EventStorming (ký hiệu, quy trình) và cách đọc ra ứng viên bounded context từ tường sticky note.
BK.topic({
  id: "event-storming",
  track: "sd",
  section: "sd-core",
  title: "EventStorming tìm Bounded Context",
  goal: "Chạy workshop EventStorming với domain expert và đọc ra ứng viên bounded context",
  needs: ["service-decomposition"],
  tldr: {
    t: "**EventStorming** (hay Event Storming, workshop dán sticky note): domain expert và dev dán **domain event** lên một timeline chung. Các vùng event hình thành là ứng viên **bounded context**.",
    why: "EventStorming là workshop linh hoạt để cùng khám phá một business domain phức tạp; sách chính thức là của Alberto Brandolini (https://www.eventstorming.com/). AWS Well-Architected đưa event storming vào bước đầu: kỹ sư và stakeholder cùng tìm event, command, aggregate để có nguyên liệu vẽ bounded context (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel03-bp02.html).",
  },
  story: {
    problem: "Dev đoán ranh giới service từ bảng DB, nên mỗi tính năng nghiệp vụ lại chạm ba service.",
    idea: "Để người hiểu nghiệp vụ kể quy trình bằng event trên tường, rồi tìm chỗ quy trình đổi giai đoạn và đổi ngôn ngữ.",
    tradeoff: "Cần đúng người trong phòng nhiều giờ; kết quả là ứng viên, vẫn phải kiểm bằng tiêu chí tách service.",
  },
  sections: [
    {
      title: "Quy trình workshop Big Picture",
      intro: "Bước 2–5 là bốn bước trong cheat sheet của DDD Crew; bước 1 và 6 ghép từ phần chuẩn bị và phần Big Picture của cùng glossary.",
      flow: true,
      points: [
        {
          t: "**Mời đúng người** — người có kiến thức nghiệp vụ và người cần nó, thường là domain expert và kỹ sư.",
          why: "Big Picture chạy được với 10–30+ người trên một cuộn giấy. Phòng cần mặt tường dài khoảng 6–8 m, một legend ai cũng thấy, và không có ghế (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
        },
        {
          t: "**Chaotic exploration** — mỗi người tự viết domain event mình biết và dán theo thứ tự mình nghĩ.",
          why: "Mỗi người làm một mình để không ảnh hưởng nhau, facilitator tránh trả lời câu hỏi lúc này. Glossary gọi đây là phần quan trọng nhất, không nên làm vội (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
        },
        {
          t: "**Enforce the timeline** — cả nhóm xếp event thành một dòng thời gian thống nhất và bỏ event trùng.",
          why: "Hai sticky trông trùng có thể là cùng một từ cho hai khái niệm khác nhau, nên phải bàn trước khi bỏ. Thêm băng dính chia vùng quá sớm có thể làm mất thông tin (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
        },
        {
          t: "**Đánh dấu hotspot** — facilitator dán sticky hồng ở chỗ có xung đột, câu hỏi hoặc điểm đau.",
          why: "Hotspot ghi lại tranh cãi để nhóm đi tiếp thay vì sa vào một chỗ. Brandolini mô tả hotspot là vấn đề, rủi ro, vùng cần tìm hiểu thêm hoặc chỗ thiếu thông tin để quyết định (https://leanpub.com/introducing_eventstorming).",
        },
        {
          t: "**Thêm khái niệm khi cần** — actor, system, opportunity chỉ vào legend khi nhóm bắt đầu nói tới chúng.",
          why: "System và opportunity được thêm sau khi timeline đã thống nhất (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet). Giới thiệu dần giữ cho người không làm kỹ thuật vẫn theo kịp.",
        },
        {
          t: "**Tìm pivotal event và vùng** — chọn vài event then chốt, khoanh các vùng làm ứng viên bounded context.",
          why: "Pivotal event là vài event quan trọng nhất trong luồng, thường có nhiều người quan tâm nhất, như \"Order Placed\", \"Order Shipped\". Từ Big Picture ta thấy emerging bounded context: dấu hiệu đầu tiên để bắt đầu thiết kế sâu (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
        },
      ],
    },
    {
      title: "Ký hiệu sticky note",
      intro: "Màu theo glossary DDD Crew và sách Introducing EventStorming; nhóm có thể đổi màu, miễn legend treo trên tường.",
      table: {
        head: ["Khái niệm", "Màu", "Là gì"],
        rows: [
          {
            cells: ["Domain event", "Cam", "Việc nghiệp vụ đã xảy ra, viết động từ quá khứ: \"Order Placed\"."],
            why: "Đây là khái niệm chính của EventStorming và phải có nghĩa với domain expert (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet). Viết bằng ngôn ngữ nghiệp vụ như \"Submitted Order\", không phải \"Saved to Database\" (https://leanpub.com/eventstorming_handbook).",
          },
          {
            cells: ["Command", "Xanh dương", "Ý định hay quyết định gây ra event: `PlaceOrder`."],
            why: "Command do actor hoặc quy trình tự động khởi phát. Khi làm với người nghiệp vụ, chữ \"action\" dễ hiểu hơn \"command\" (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
          },
          ["Actor", "Vàng nhỏ", "Người, nhóm hay phòng ban liên quan tới event."],
          {
            cells: ["Policy", "Tím nhạt (lilac)", "Phản ứng \"mỗi khi X xảy ra thì làm Y\", nối event với command."],
            why: "Policy có thể tự động hoặc thủ công. Brandolini nhận ra policy qua chữ \"whenever\", như mỗi khi user đăng nhập từ máy mới thì gửi SMS cảnh báo (https://leanpub.com/introducing_eventstorming).",
          },
          ["Read model", "Xanh lá", "Thông tin actor cần xem để quyết định ra command."],
          {
            cells: ["External system", "Hồng, khổ rộng", "Hệ thống bên ngoài tham gia luồng: cổng thanh toán, CRM."],
            why: "System là hệ thống IT triển khai được, có thể là Excel hay một microservice (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
          },
          ["Hotspot", "Hồng neon (magenta)", "Xung đột, câu hỏi, rủi ro chưa giải quyết."],
          {
            cells: ["Aggregate", "Vàng nhạt, khổ lớn", "Khối giữ luật nghiệp vụ, nhận command và sinh event."],
            why: "Brandolini dùng màu vàng nhạt truyền thống cho aggregate (https://leanpub.com/introducing_eventstorming). Glossary DDD Crew gọi nó là constraint và coi \"aggregate\" là từ cũ, để tránh thuật ngữ DDD khi nói với người nghiệp vụ.",
          },
        ],
      },
    },
    {
      title: "Ba format",
      table: {
        head: ["Format", "Mục tiêu", "Đầu ra"],
        rows: [
          {
            cells: ["Big Picture", "Nhìn toàn bộ một mảng kinh doanh hoặc mô hình startup mới.", "Timeline, hotspot, emerging bounded context."],
            why: "Đầu ra dùng được để căn team và phần mềm theo luồng nghiệp vụ, theo tinh thần Conway's law (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
          },
          {
            cells: ["Process modelling", "Soi một quy trình đang chạy, tìm nút cổ chai.", "Luồng command, policy, read model; phần cần tách."],
            why: "Format này thêm luật màu chặt hơn: event, command, policy, read model nối với nhau theo thứ tự (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
          },
          {
            cells: ["Software Design", "Thiết kế phần mềm event-driven trong một bounded context.", "Aggregate (constraint), command, event để viết code."],
            why: "Nhóm cùng stakeholder nghiệp vụ chốt ngôn ngữ chung và một model trong phạm vi một bounded context (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Cùng một từ, hai nghĩa** — dấu hiệu mạnh rằng hai vùng thuộc hai bounded context.",
      why: "Bounded context là phạm vi mà một model và thuật ngữ có nghĩa nhất quán (https://martinfowler.com/bliki/BoundedContext.html). Trên tường, xung đột ngôn ngữ hiện thành hotspot hoặc event trông trùng mà nghĩa khác. Ghi lại nghĩa của từng vùng thay vì ép một nghĩa chung.",
    },
    {
      t: "**Pivotal event chia giai đoạn** — ranh giới ứng viên thường nằm quanh các event này.",
      why: "Glossary dùng pivotal event để chia luồng Big Picture thành các đoạn, dẫn chương \"Discovering Bounded Contexts with EventStorming\" của Brandolini (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet). Suy ra: trước và sau một mốc như \"Order Placed\" thường là việc của nhóm người khác, nên đáng xét làm ranh giới.",
    },
    {
      t: "**Swimlane** — chia luồng thành làn ngang theo actor hoặc phòng ban cho dễ đọc.",
      why: "Glossary gọi đây là lựa chọn hấp dẫn vì dễ đọc, quen nhất với người làm process modelling (https://github.com/ddd-crew/eventstorming-glossary-cheat-sheet). Suy ra: làn theo phòng ban là sơ đồ tổ chức, không chắc trùng ranh giới ngôn ngữ, nên vẫn kiểm bằng nghĩa của từ.",
    },
    {
      t: "**Vùng có lời giải sẵn** — mua hoặc dùng sẵn, không tự viết trừ khi cần khác biệt.",
      why: "Trong ví dụ startup của Brandolini, vài phần của luồng đã có giải pháp bán sẵn, không cần làm in-house trừ khi cần khác biệt (https://leanpub.com/introducing_eventstorming). Gọi vùng đó là generic subdomain là cách đọc theo DDD; phân loại core, supporting, generic xem Service Decomposition.",
    },
    {
      t: "**Kiểm ứng viên trước khi tách** — vùng trên tường chưa phải là service.",
      why: "AWS gọi đầu ra workshop là nguyên liệu; bước sau là gom entity có chung đặc điểm vào một context, như package, delivery vào shipping (https://docs.aws.amazon.com/wellarchitected/latest/framework/rel03-bp02.html). Áp tiếp các dấu hiệu tách sai của Service Decomposition.",
    },
  ],
  tips: [
    "Phỏng vấn hỏi tìm ranh giới service: kể workshop EventStorming, các vùng event hình thành và chỗ một từ đổi nghĩa.",
  ],
  cards: [
    [
      "Domain event trên tường viết thế nào cho đúng?",
      "Động từ quá khứ bằng ngôn ngữ nghiệp vụ, như \"Order Placed\", không phải thao tác kỹ thuật như \"Saved to Database\".",
    ],
    [
      "Vì sao chaotic exploration để mỗi người tự viết, không bàn?",
      "Để mỗi góc nhìn lên tường mà không bị người nói to dẫn dắt; xung đột lộ ra lúc xếp timeline.",
    ],
    [
      "Workshop xong có vùng \"Billing\". Đã là service chưa?",
      "Chưa. Đó là ứng viên bounded context; còn phải kiểm ngôn ngữ, dữ liệu, team sở hữu và các dấu hiệu tách sai.",
    ],
  ],
});
