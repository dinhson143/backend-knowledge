BK.topic({
  id: "shared-library-vs-service",
  track: "sd",
  section: "sd-core",
  title: "Shared Library hay Service riêng?",
  goal: "Chọn chia sẻ code bằng thư viện, service, sidecar hay chép lại theo coupling triển khai",
  needs: ["service-decomposition"],
  tldr: {
    t: "Code dùng chung giữa service đi qua **shared library**, **service riêng**, sidecar hoặc chép lại. Thư viện hợp code hạ tầng ít đổi; logic nghiệp vụ nằm trong service sở hữu nó.",
    why: "Azure Architecture Center xếp việc chia sẻ thư viện chung giữa microservice vào antipattern vì nó tạo coupling chặt, làm thay đổi rủi ro và lan rộng (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices). Cùng trang đó vẫn khuyên đặt chuẩn chung cho logging, monitoring, deployment, tức là code hạ tầng có chỗ để dùng chung.",
  },
  story: {
    problem: "Thư viện `common` chứa cả model `Order`; đổi một field là mười service phải nâng version và deploy cùng lúc.",
    idea: "Chỉ chia sẻ code hạ tầng ổn định qua thư viện; logic nghiệp vụ đưa về một service, gọi qua API.",
    tradeoff: "Service riêng thêm network hop và điểm lỗi; chép lại thì sửa lỗi phải sửa nhiều chỗ.",
  },
  diagrams: [
    {
      src: "content/svg/shared-library-vs-service-decision.svg",
      caption: "Năm câu hỏi theo thứ tự quyết định một đoạn code dùng chung nằm ở service sở hữu, service riêng, sidecar, shared library hay chép lại.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices",
    },
  ],
  table: {
    head: ["Cách", "Đổi một chỗ thì", "Hợp với", "Cái giá"],
    rows: [
      {
        cells: ["Shared library", "Mỗi service nâng version rồi build, deploy lại.", "Code hạ tầng ổn định: logging, tracing, client SDK.", "Coupling theo version, khoá vào một ngôn ngữ."],
        why: "Thư viện chạy trong process của service nên bản sửa chỉ có hiệu lực khi từng service build lại. Azure ghi thư viện theo ngôn ngữ tích hợp sâu hơn và ít overhead mạng hơn sidecar (https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar). Khung dựng service mới bằng thư viện chung là microservice chassis; xem Twelve-Factor & Externalized Config.",
      },
      {
        cells: ["Service riêng", "Deploy một lần, mọi caller thấy bản mới ngay.", "Logic nghiệp vụ có dữ liệu riêng, đổi thường xuyên.", "Thêm network hop, latency, một điểm lỗi mới."],
        why: "Service giấu cài đặt sau API, nên đổi bên trong không buộc caller build lại, miễn API giữ tương thích (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices). Chuỗi gọi A → B → C dài thì latency cộng dồn; caller phải có timeout, retry, circuit breaker (xem Timeout, Retry & Circuit Breaker).",
      },
      {
        cells: ["Sidecar", "Thay container sidecar, không build lại ứng dụng.", "Hạ tầng dùng chung cho service viết bằng nhiều ngôn ngữ.", "Overhead IPC, tài nguyên cho mỗi instance."],
        why: "Sidecar chạy cạnh mỗi instance, cùng vòng đời, cho một interface thống nhất bất kể ngôn ngữ; không hợp khi cần scale thành phần đó riêng (https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar). Xem Sidecar & Service Mesh.",
      },
      {
        cells: ["Chép lại", "Sửa từng bản ở từng service.", "Đoạn nhỏ mà mỗi service có thể đổi theo hướng riêng.", "Lỗi phải vá ở nhiều nơi, các bản trôi khác nhau."],
        why: "Azure khuyên tránh chia sẻ code và data schema giữa service (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices). Chép lại là cách giữ độc lập rẻ nhất khi đoạn code nhỏ; khi bản chép phình lên và luôn đổi cùng nhau, đó là dấu hiệu nên gom lại.",
      },
    ],
  },
  sections: [
    {
      title: "Chọn đường cho một đoạn code",
      intro: "Hỏi lần lượt, dừng ở câu đầu tiên trả lời có.",
      flow: true,
      points: [
        {
          t: "**Là logic nghiệp vụ hay model domain?** Có thì đặt trong service sở hữu, không vào thư viện.",
          why: "Model nằm trong thư viện chung thì mỗi lần nghiệp vụ đổi, mọi service dùng nó phải nâng version, đó là lockstep change. Azure: chức năng hay đổi cùng nhau nên được đóng gói và deploy cùng nhau (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices).",
        },
        {
          t: "**Có dữ liệu hoặc trạng thái riêng?** Có thì tách thành service có API.",
          why: "Mỗi service tự giữ dữ liệu và schema của mình (https://learn.microsoft.com/en-us/azure/architecture/guide/architecture-styles/microservices). Thư viện truy cập thẳng bảng của service khác là chia sẻ database qua cửa sau.",
        },
        {
          t: "**Cần scale hoặc deploy theo nhịp riêng?** Có thì tách thành service.",
          why: "Azure ghi sidecar không hợp khi phải scale thành phần khác với ứng dụng chính; khi đó deploy nó thành service riêng (https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar).",
        },
        {
          t: "**Hạ tầng dùng chung cho nhiều ngôn ngữ?** Có thì cân nhắc sidecar.",
          why: "Sidecar cho một cài đặt dùng cho ứng dụng viết bằng nhiều ngôn ngữ; ví dụ service mesh proxy lo retry, mTLS, telemetry mà không sửa code ứng dụng (https://learn.microsoft.com/en-us/azure/architecture/patterns/sidecar).",
        },
        {
          t: "**Hạ tầng ổn định, một ngôn ngữ?** Dùng shared library, giữ nhỏ và tương thích ngược.",
          why: "Ví dụ thư viện log có cấu trúc, middleware tracing, client sinh từ OpenAPI. Thư viện càng nhỏ và càng ít dependency thì càng ít lần buộc mọi service nâng version.",
        },
      ],
    },
    {
      title: "Versioning thư viện dùng chung",
      points: [
        {
          t: "**SemVer**: MAJOR khi phá API, MINOR khi thêm tương thích ngược, PATCH khi sửa lỗi tương thích.",
          why: "Bản `0.y.z` là giai đoạn phát triển đầu, mọi thứ có thể đổi bất cứ lúc nào (https://semver.org/). Sách Software Engineering at Google coi số version SemVer chỉ là ước lượng mức tương thích, không chứng minh được tương thích thật (https://abseil.io/resources/swe-book/html/ch21.html).",
        },
        {
          t: "**Diamond dependency**: hai thư viện cần hai bản không tương thích của cùng một thư viện nền.",
          why: "Service dùng liba và libb, cả hai cùng dựa vào libbase; liba đòi libbase 2.x còn libb đòi 1.x thì không build được (https://abseil.io/resources/swe-book/html/ch21.html). Thư viện chung kéo theo nhiều dependency thì xác suất gặp bài này tăng theo.",
        },
        {
          t: "**Mọi service phải nâng cùng lúc** là dấu hiệu thư viện đang chứa thứ không nên chia sẻ.",
          why: "Lúc đó lợi ích deploy độc lập mất, hệ thành distributed monolith; xem Service Decomposition. Cách sửa: tách phần hay đổi ra service, hoặc giữ nhiều bản MAJOR song song để service nâng dần.",
        },
        {
          t: "**Chia sẻ schema thay vì class**: dùng OpenAPI hoặc protobuf, mỗi service tự sinh code.",
          why: "Chia sẻ schema và sinh client cho phép kiểm breaking change ngay ở pull request; xem API Schema Governance. Class domain dùng chung thì mọi field nội bộ cũng thành hợp đồng.",
        },
      ],
    },
  ],
  tips: [
    { t: "Phỏng vấn: nói rõ thứ gì vào thư viện (log, tracing, auth middleware) và thứ gì không bao giờ vào (model domain).", why: "Người phỏng vấn thường hỏi tiếp: thư viện đổi breaking thì rollout thế nào; trả lời bằng SemVer, giữ MAJOR cũ song song và nâng dần từng service." },
  ],
  cards: [
    ["Vì sao không đặt model `Order` vào thư viện chung?", "Nghiệp vụ đổi thì mọi service dùng thư viện phải nâng version và deploy cùng lúc, mất deploy độc lập."],
    ["Diamond dependency là gì?", "Hai dependency của một service cần hai bản không tương thích của cùng một thư viện nền, nên không build được."],
    ["Khi nào chọn sidecar thay cho shared library?", "Khi phần hạ tầng phải dùng cho service viết bằng nhiều ngôn ngữ hoặc cần thay mà không build lại ứng dụng."],
  ],
});
