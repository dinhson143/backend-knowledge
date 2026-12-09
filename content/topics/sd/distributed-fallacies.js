BK.topic({
  id: "distributed-fallacies",
  track: "sd",
  section: "sd-core",
  title: "Fallacies of Distributed Computing",
  goal: "Rà từng mũi tên trong thiết kế service theo tám ngộ nhận về mạng và chọn biện pháp",
  needs: ["sync-vs-async-comm"],
  tldr: {
    t: "**Fallacies of distributed computing** (tám ngộ nhận về mạng): mạng tin cậy, latency bằng 0, bandwidth vô hạn, mạng an toàn, topology không đổi, một administrator, transport cost bằng 0, mạng đồng nhất.",
    why: "Theo whitepaper của Arnon Rotem-Gal-Oz, Peter Deutsch ở Sun soạn bảy giả định mà người thiết kế hệ phân tán hay mắc và về lâu dài thành sai; James Gosling thêm cái thứ tám (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf). Tách service thay lời gọi hàm trong process bằng lời gọi mạng, nên cả tám đều áp vào (https://learn.microsoft.com/en-us/dotnet/architecture/cloud-native/communication-patterns).",
  },
  story: {
    problem: "Tách monolith xong, code vẫn gọi service khác như gọi hàm: không timeout, gọi tuần tự hàng chục lần.",
    idea: "Coi mỗi mũi tên trên sơ đồ là lời gọi có thể mất, chậm, trùng, bị nghe lén.",
    tradeoff: "Mỗi biện pháp thêm code và vận hành: retry cần idempotency, mTLS cần quản lý cert.",
  },
  diagrams: [
    {
      src: "content/svg/distributed-fallacies-unknown.svg",
      caption: "Request mất, server chết giữa chừng hay reply mất đều làm client timeout với kết quả UNKNOWN: client không biết server đã làm hay chưa.",
      source: "https://learn.microsoft.com/en-us/dotnet/architecture/cloud-native/communication-patterns",
    },
  ],
  table: {
    head: ["Ngộ nhận", "Thiết kế sai", "Thiết kế đúng"],
    rows: [
      {
        cells: ["Mạng tin cậy", "Gọi một lần, không timeout", "Timeout, retry có jitter, request idempotent"],
        why: "Request và reply có thể mất ở bất kỳ bước nào trên đường đi (https://builder.aws.com/content/3F08f7GPFiZMCgXD8gny6OjxR0Z/challenges-with-distributed-systems). Xem Timeout, Retry & Circuit Breaker và Idempotency.",
      },
      {
        cells: ["Latency bằng 0", "Chuỗi gọi tuần tự, chatty API", "Ít lời gọi hơn, gọi song song hoặc async"],
        why: "Coi lời gọi mạng như gọi local dẫn tới rất nhiều lời gọi nhỏ tới đối tượng ở xa (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf). Hai service trao đổi liên tục qua chatty API thì nên vẽ lại ranh giới (https://learn.microsoft.com/en-us/azure/architecture/microservices/design/data-considerations).",
      },
      {
        cells: ["Bandwidth vô hạn", "Trả nguyên entity lớn cho mọi lời gọi", "Phân trang, chỉ trả field cần, nén"],
        why: "Gộp lời gọi để giảm latency lại làm message to ra, nên phải cân hai ngộ nhận này với nhau (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf). Xem Serialization & kích thước payload.",
      },
      {
        cells: ["Mạng an toàn", "Tin mọi request trong mạng nội bộ", "Xác thực và mã hoá từng lời gọi"],
        why: "Mỗi microservice phải authenticate và authorize lời gọi đến, và mã hoá message trở nên quan trọng (https://learn.microsoft.com/en-us/dotnet/architecture/cloud-native/communication-patterns). Xem Service-to-Service Authentication.",
      },
      {
        cells: ["Topology không đổi", "Hard-code IP của service khác", "Gọi qua DNS hoặc service discovery"],
        why: "Không phụ thuộc endpoint cố định; dùng discovery hoặc tên DNS thay địa chỉ IP (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf). Instance trên cloud đến và đi liên tục; xem Service Discovery.",
      },
      {
        cells: ["Một administrator", "Lỗi xuyên team chỉ debug được bằng họp", "Trace, metric, log và contract tương thích ngược"],
        why: "Người vận hành thường không thuộc team phát triển nên cần công cụ chẩn đoán; các phần nâng cấp riêng nên contract phải tương thích ngược (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf). Xem Observability: log, metric, trace.",
      },
      {
        cells: ["Transport cost bằng 0", "Tách service cho việc rất nhỏ, gọi qua mạng liên tục", "Tính chi phí serialize và hạ tầng mạng"],
        why: "Mỗi message phải serialize rồi deserialize, việc này có thể tốn kém (https://learn.microsoft.com/en-us/dotnet/architecture/cloud-native/communication-patterns). Chi phí còn gồm thiết bị và vận hành mạng (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf).",
      },
      {
        cells: ["Mạng đồng nhất", "Giao thức riêng, buộc mọi bên cùng ngôn ngữ", "Giao thức chuẩn và contract mô tả bằng schema"],
        why: "Không dựa vào giao thức độc quyền vì sau này khó tích hợp; dùng công nghệ chuẩn được chấp nhận rộng (https://lasr.cs.ucla.edu/classes/188_winter15/readings/fallacies.pdf). Xem API Schema Governance.",
      },
    ],
  },
  sections: [
    {
      title: "Một lời gọi đi qua những bước nào",
      intro: "Bước nào cũng có thể hỏng; client chỉ biết kết quả khi tới bước cuối.",
      flow: true,
      points: [
        {
          t: "**Client gửi request** — mạng chuyển request tới server.",
          why: "AWS tách một vòng request-reply thành tám bước, bắt đầu bằng POST REQUEST và DELIVER REQUEST; request có thể mất hoặc không tới (https://builder.aws.com/content/3F08f7GPFiZMCgXD8gny6OjxR0Z/challenges-with-distributed-systems).",
        },
        {
          t: "**Server xử lý request** — kiểm tra, đổi trạng thái, có thể chết giữa chừng.",
          why: "Bước VALIDATE REQUEST và UPDATE SERVER STATE: request sai bị từ chối, cập nhật trạng thái có thể thất bại, server có thể crash ngay sau khi nhận (https://builder.aws.com/content/3F08f7GPFiZMCgXD8gny6OjxR0Z/challenges-with-distributed-systems).",
        },
        {
          t: "**Server gửi reply** — reply có thể mất dù server đã làm xong.",
          why: "Bước POST REPLY và DELIVER REPLY. Reply mất thì server đã đổi trạng thái mà client không biết.",
        },
        {
          t: "**Client chờ reply** — không có reply kịp lúc thì timeout, kết quả là **UNKNOWN**.",
          why: "AWS: không nhận được reply thì timeout, và timeout nghĩa là kết quả UNKNOWN, việc có thể đã xảy ra hoặc chưa; client không biết bước nào trước đó hỏng (https://builder.aws.com/content/3F08f7GPFiZMCgXD8gny6OjxR0Z/challenges-with-distributed-systems). Vì vậy chỉ retry an toàn khi request idempotent.",
        },
      ],
    },
  ],
  tips: [
    "Với mỗi mũi tên trên sơ đồ, tự hỏi: lời gọi này mất, chậm hoặc trùng thì sao?",
  ],
  cards: [
    [
      "Gọi Payment bị timeout, có retry ngay được không?",
      "Chỉ khi request idempotent. Timeout nghĩa là UNKNOWN: Payment có thể đã trừ tiền.",
    ],
    [
      "Vì sao không hard-code IP của service khác?",
      "Topology luôn đổi: instance đến và đi, nên gọi qua DNS hoặc service discovery."
    ],
    [
      "Vì sao gộp lời gọi không luôn tốt?",
      "Latency giảm vì ít vòng mạng hơn, nhưng message to ra và đụng giới hạn bandwidth.",
    ],
  ],
});
