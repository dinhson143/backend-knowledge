BK.topic({
  id: "agentic-a2a",
  track: "ai",
  section: "ai-agentic",
  title: "A2A: giao thức giữa các agent",
  goal: "Cho agent của hai hệ thống giao việc cho nhau qua A2A và nhận kết quả an toàn",
  needs: ["agentic-frameworks", "mcp-server-design"],
  tldr: {
    t: "**A2A (Agent2Agent)** là giao thức mở để agent của bên A giao việc cho agent của bên B mà không cần thấy bên trong nó. MCP nối agent với tool; A2A nối agent với agent.",
    why: "Client đọc Agent Card, gửi message, theo dõi Task tới trạng thái kết thúc rồi nhận Artifact. Spec gọi các agent là hệ thống \"opaque\": chúng trao đổi thông tin mà không cần truy cập state, memory hay tool của nhau. Bản phát hành mới nhất là 1.0.0 (https://a2a-protocol.org/latest/specification/). Dự án do Google đóng góp, nay là dự án mã nguồn mở thuộc Linux Foundation, có SDK cho Python, Go, JavaScript/TypeScript, Java, .NET và Rust (https://github.com/a2aproject/A2A). Vì giao thức không phụ thuộc hãng nào, agent viết bằng framework khác nhau vẫn gọi được nhau.",
  },
  story: {
    problem: "Agent của bạn cần agent của hãng vận chuyển đổi lịch giao hàng, nhưng mỗi đối tác có API và cách báo kết quả riêng.",
    idea: "Bên B công bố Agent Card; bên A gửi message, theo dõi Task có vòng đời chuẩn và trả lời khi Task dừng chờ input.",
    tradeoff: "Bên B phải lưu Task, kiểm quyền và bảo vệ webhook; bên A phải coi kết quả của agent lạ là dữ liệu cần kiểm.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-a2a.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một lần giao việc qua A2A\": đọc Agent Card, lấy credential ngoài giao thức, gửi SendMessage, nhận cập nhật qua SSE, trả lời khi Task cần thêm input, nhận kết quả qua webhook; dải dưới là vòng đời Task.",
      source: "https://a2a-protocol.org/latest/specification/",
    },
  ],
  sections: [
    {
      title: "A2A hay MCP",
      intro: "Hai giao thức không cạnh tranh nhau mà nằm ở hai hướng. Cách thiết kế một MCP server xem bài MCP Server: tool cho agent.",
      table: {
        head: ["Tiêu chí", "MCP", "A2A"],
        rows: [
          {
            cells: ["Nối cái gì", "Một agent với tool và dữ liệu của chính nó.", "Agent này với agent khác, kể cả khác nhóm hay khác công ty."],
            why: "Trang so sánh của dự án gọi MCP là hướng \"dọc\": nó làm một agent mạnh hơn nhờ tool và resource. A2A là hướng \"ngang\": nó nối các agent qua ranh giới nhóm, phòng ban hay tổ chức (https://a2a-protocol.org/latest/topics/a2a-and-mcp/).",
          },
          {
            cells: ["Bên kia là gì", "Tool có input, output rõ ràng và thường không giữ state.", "Agent tự suy luận, dùng nhiều tool, giữ state và hội thoại nhiều lượt."],
            why: "Tool như máy tính bỏ túi, truy vấn database hay tra thời tiết thường làm một việc cố định và không giữ state. Agent thì tự lên kế hoạch và có thể hỏi lại, nên giao thức giữa hai agent cần khái niệm Task kéo dài và trạng thái chờ input (https://a2a-protocol.org/latest/topics/a2a-and-mcp/).",
          },
          {
            cells: ["Ví dụ", "Agent thợ máy gọi máy chẩn đoán và tra sổ tay sửa chữa.", "Agent thợ máy hỏi agent nhà cung cấp phụ tùng."],
            why: "Đây là ví dụ xưởng sửa xe trong tài liệu A2A: agent quản lý xưởng nói chuyện với khách qua A2A, còn agent thợ máy dùng MCP cho tool riêng. Tài liệu tóm lại: MCP cho mỗi agent chiều sâu, A2A cho cả hệ thống tầm với (https://a2a-protocol.org/latest/topics/a2a-and-mcp/).",
          },
        ],
      },
      points: [
        {
          t: "**Cùng process thì chưa cần A2A** — coordinator gọi subagent chạy cùng một harness không phải đi qua mạng hay xác thực.",
          why: "A2A giải quyết chuyện agent nằm ở hệ thống khác, có chủ sở hữu khác và không chia sẻ code với nhau. Khi các agent cùng một chương trình, cách chia việc giữa chúng xem bài Multi-agent: coordinator & subagent; chọn thư viện để dựng chúng xem bài Chọn framework agent ngoài Claude.",
        },
      ],
    },
    {
      title: "Một lần giao việc qua A2A",
      intro: "Sáu bước khớp với số trên sơ đồ. Bước 4 và bước 6 là hai cách nhận kết quả, tuỳ client có giữ được kết nối hay không.",
      flow: true,
      points: [
        {
          t: "**Đọc Agent Card** — client GET `https://{domain}/.well-known/agent-card.json` để biết agent có skill gì, endpoint ở đâu và đòi xác thực thế nào.",
          why: "Agent Card là tài liệu JSON mô tả danh tính, `capabilities` (`streaming`, `pushNotifications`, `extendedAgentCard`), skill, các interface hỗ trợ và yêu cầu xác thực `securitySchemes` (https://a2a-protocol.org/latest/specification/). Đường dẫn well-known theo nguyên tắc của RFC 8615; ngoài cách này còn registry và cấu hình tay, xem mục Khám phá agent (https://a2a-protocol.org/latest/topics/agent-discovery/).",
        },
        {
          t: "**Lấy credential ngoài A2A** — client chọn một scheme trên card, xin credential qua kênh riêng rồi gửi nó kèm mọi request.",
          why: "Spec để danh tính ở tầng giao thức vận chuyển chứ không nằm trong ngữ nghĩa A2A. Các scheme có thể khai báo là API key, HTTP auth, OAuth 2.0, OpenID Connect và mutual TLS; credential lấy out-of-band, nghĩa là qua một luồng ngoài A2A như OAuth (https://a2a-protocol.org/latest/specification/#7-authentication-and-authorization). Cách agent chứng minh danh tính và nhận token xem bài Danh tính agent: CIMD, ID-JAG, M2M.",
        },
        {
          t: "**Gửi `SendMessage`** — server trả về ngay một Task để theo dõi, hoặc trả thẳng một Message nếu việc xong trong một lượt.",
          why: "Mỗi request phải có header `A2A-Version` dạng `Major.Minor` như `1.0`; bỏ trống thì server hiểu là 0.3, phiên bản không hỗ trợ thì nhận `VersionNotSupportedError` (https://a2a-protocol.org/latest/specification/). Cùng một thao tác có ba binding chuẩn: JSON-RPC (method `SendMessage`), gRPC và HTTP+JSON (`POST /message:send`). Khi server tạo Task, thao tác phải trả về ngay thay vì giữ request tới lúc xong việc.",
        },
        {
          t: "**Theo dõi qua stream** — với `SendStreamingMessage`, client nhận `TaskStatusUpdateEvent` và `TaskArtifactUpdateEvent` qua SSE cho tới khi Task kết thúc.",
          why: "SSE (Server-Sent Events) là cách server đẩy nhiều event trên một HTTP response kiểu `text/event-stream`. Spec bắt mọi bản cài đặt giao event theo đúng thứ tự sinh ra, cho phép nhiều stream cùng theo một Task và đóng stream khi Task tới trạng thái kết thúc. Mất kết nối thì client gọi `SubscribeToTask` để nối lại. Server chỉ stream được khi card khai `capabilities.streaming` là true (https://a2a-protocol.org/latest/specification/).",
        },
        {
          t: "**Trả lời khi Task dừng chờ** — Task ở `INPUT_REQUIRED` thì client gửi message mới mang cùng `taskId` và `contextId`.",
          why: "`INPUT_REQUIRED` và `AUTH_REQUIRED` là hai trạng thái tạm dừng: agent cần thêm thông tin hoặc thêm quyền rồi mới chạy tiếp. Agent phải từ chối message có `taskId` và `contextId` không khớp nhau, và message gửi vào Task đã kết thúc bị trả `UnsupportedOperationError` (https://a2a-protocol.org/latest/specification/). Nếu người thật phải trả lời câu hỏi đó, cách chuyển câu hỏi tới người duyệt xem bài Escalation & người duyệt.",
        },
        {
          t: "**Nhận kết quả** — Task `COMPLETED` mang kết quả trong Artifact; client không giữ kết nối thì agent POST thông báo tới webhook.",
          why: "Push notification là HTTP POST với payload JSON tới `url` trong `TaskPushNotificationConfig`, dùng cho mọi binding và chỉ có khi card khai `capabilities.pushNotifications`. Agent phải thử giao ít nhất một lần; client phải trả 2xx, kiểm `taskId` và nên xử lý idempotent vì có thể nhận trùng (https://a2a-protocol.org/latest/specification/). Ngoài hai cách đẩy này, client có thể gọi `GetTask` định kỳ. Retry, ký và chống trùng cho webhook xem bài Webhook Delivery.",
        },
      ],
    },
    {
      title: "Mô hình dữ liệu",
      intro: "Năm khái niệm đủ để đọc mọi request và response của A2A.",
      table: {
        head: ["Khái niệm", "Là gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Message", "Một lượt nói của client (`ROLE_USER`) hoặc agent (`ROLE_AGENT`).", "Mỗi message có `messageId` và gồm một hay nhiều Part."],
            why: "Message còn có `taskId`, `contextId` để gắn vào việc đang làm, và `referenceTaskIds` để trỏ tới Task khác (https://a2a-protocol.org/latest/specification/).",
          },
          {
            cells: ["Part", "Một mẩu nội dung trong message hay artifact.", "Mỗi Part mang đúng một loại: `text`, `raw`, `url` hoặc `data`."],
            why: "`raw` là byte (mã base64 trong JSON), `url` trỏ tới file, `data` là JSON tuỳ ý; Part có thể kèm `filename` và `mediaType` để bên nhận biết cách đọc (https://a2a-protocol.org/latest/specification/).",
          },
          {
            cells: ["Task", "Đơn vị công việc có trạng thái, do agent nhận việc tạo ra.", "Có `id`, `contextId`, `status`, `artifacts` và `history`."],
            why: "Task tách việc khỏi kết nối: client có thể ngắt rồi hỏi lại bằng `GetTask`, hoặc nối lại stream bằng `SubscribeToTask`, vì trạng thái nằm ở server chứ không nằm trong request (https://a2a-protocol.org/latest/specification/).",
          },
          {
            cells: ["Artifact", "Sản phẩm của Task, như tài liệu, ảnh hay dữ liệu có cấu trúc.", "Có `artifactId` duy nhất trong Task và ít nhất một Part."],
            why: "Kết quả để riêng trong Artifact chứ không trộn vào lời nói của agent, nên client lấy sản phẩm mà không phải tách nó khỏi hội thoại. Artifact có thể tới dần qua `TaskArtifactUpdateEvent` khi stream (https://a2a-protocol.org/latest/specification/).",
          },
          {
            cells: ["contextId", "Mã gom các Task và Message cùng một cuộc trao đổi.", "Để server cấp, trừ khi client biết server dùng nó ra sao."],
            why: "Spec ghi client không nên tự cấp `contextId` nếu không hiểu cách server dùng nó (https://a2a-protocol.org/latest/specification/). Nhờ `contextId`, agent bên kia biết các Task liên tiếp thuộc cùng một mạch việc.",
          },
        ],
      },
    },
    {
      title: "Vòng đời Task",
      intro: "Trạng thái do agent nhận việc đặt. Client chỉ cần biết mỗi nhóm trạng thái đòi nó làm gì.",
      table: {
        head: ["Nhóm", "Trạng thái", "Client làm gì"],
        rows: [
          {
            cells: ["Đang chạy", "`SUBMITTED`, `WORKING`.", "Chờ event, hoặc gọi `CancelTask` nếu không cần nữa."],
            why: "Tên đầy đủ trong spec có tiền tố, ví dụ `TASK_STATE_WORKING`; REST gọi huỷ bằng `POST /tasks/{id}:cancel` (https://a2a-protocol.org/latest/specification/#413-taskstate).",
          },
          {
            cells: ["Tạm dừng", "`INPUT_REQUIRED`, `AUTH_REQUIRED`.", "Đọc status message, rồi gửi input hoặc cấp quyền để Task chạy tiếp."],
            why: "Với `AUTH_REQUIRED`, agent nên nhận credential out-of-band, ví dụ qua một luồng HTTPS riêng, và chỉ trao đổi trong message khi hai bên đã thoả thuận. Bản thân việc đổi trạng thái không cấp quyền cho thao tác nào (https://a2a-protocol.org/latest/specification/#7-authentication-and-authorization).",
          },
          {
            cells: ["Kết thúc", "`COMPLETED`, `FAILED`, `CANCELED`, `REJECTED`.", "Lấy artifact hoặc lý do lỗi; muốn làm tiếp thì tạo Task mới."],
            why: "Task đã kết thúc không nhận message nữa (`UnsupportedOperationError`) và stream của nó đóng lại. `REJECTED` là agent quyết định không làm việc này, còn `FAILED` là lỗi xảy ra trong lúc làm (https://a2a-protocol.org/latest/specification/#413-taskstate).",
          },
        ],
      },
    },
    {
      title: "Chọn cách nhận kết quả",
      intro: "Cả ba cách cùng đọc một Task; khác nhau ở chỗ ai giữ kết nối.",
      table: {
        head: ["Cách", "Hợp khi", "Cần lưu ý"],
        rows: [
          {
            cells: ["`SendMessage` rồi `GetTask`", "Việc ngắn, hoặc client chỉ cần hỏi lại thỉnh thoảng.", "Hỏi dày thì tốn request; hỏi thưa thì biết kết quả muộn."],
            why: "Đây là cách đơn giản nhất và không cần agent khai thêm capability nào (https://a2a-protocol.org/latest/specification/). Cách chọn giữa gọi đồng bộ và bất đồng bộ nói chung xem bài Sync vs Async Communication.",
          },
          {
            cells: ["Stream SSE", "Client cần thấy tiến độ ngay, như agent đang trò chuyện với người dùng.", "Phải giữ kết nối mở; rớt mạng thì gọi `SubscribeToTask`."],
            why: "Event tới đúng thứ tự nên client dựng lại được tiến độ mà không phải tự sắp xếp. Nhiều client có thể cùng theo một Task bằng nhiều stream (https://a2a-protocol.org/latest/specification/).",
          },
          {
            cells: ["Push notification", "Việc chạy hàng giờ, hoặc client là service không giữ kết nối được.", "Client phải mở một endpoint công khai và kiểm mọi request gọi tới."],
            why: "Spec khuyên agent đặt timeout 10–30 giây cho mỗi lần gọi webhook, retry theo exponential backoff và có thể ngừng sau một số lần lỗi liên tiếp (https://a2a-protocol.org/latest/specification/). Phần bảo vệ webhook ở mục Bảo mật khi mở A2A.",
          },
        ],
      },
    },
    {
      title: "Khám phá agent",
      intro: "Client cần Agent Card trước khi gọi. Spec mô tả ba cách lấy card.",
      table: {
        head: ["Cách", "Hợp khi", "Giới hạn"],
        rows: [
          {
            cells: ["Well-known URI", "Agent công khai, hoặc gắn với tên miền của bên cung cấp.", "Card có chi tiết nhạy cảm thì endpoint phải đòi xác thực."],
            why: "Client chỉ cần một HTTP GET tới `/.well-known/agent-card.json` trên tên miền của agent (https://a2a-protocol.org/latest/topics/agent-discovery/).",
          },
          {
            cells: ["Registry tuyển chọn", "Tổ chức có nhiều agent và cần tìm theo skill, tag hay nhà cung cấp.", "Phải tự dựng và vận hành; spec chưa định nghĩa API chuẩn cho registry."],
            why: "Registry cho phép quản trị, kiểm soát truy cập và trả card khác nhau theo danh tính người hỏi. Chuẩn hoá API registry đang là việc cộng đồng tìm hiểu cho tương lai (https://a2a-protocol.org/latest/topics/agent-discovery/).",
          },
          {
            cells: ["Cấu hình trực tiếp", "Hai hệ thống gắn chặt, ít thay đổi.", "Card đổi thì phải cấu hình lại từng client."],
            why: "Thông tin nằm trong code, file cấu hình hoặc biến môi trường; cách này đơn giản nhưng không linh hoạt (https://a2a-protocol.org/latest/topics/agent-discovery/).",
          },
        ],
      },
      points: [
        {
          t: "**Extended Agent Card** — card công khai chỉ ghi phần chung; client đã xác thực gọi `GetExtendedAgentCard` để lấy bản chi tiết hơn.",
          why: "Thao tác này bắt buộc xác thực theo scheme trên card công khai, và agent có thể trả nội dung khác nhau tuỳ quyền của client. Dù vậy, card mở rộng vẫn không nên chứa URL nội bộ hay credential (https://a2a-protocol.org/latest/specification/).",
        },
        {
          t: "**Ký và cache card** — card có thể ký bằng JWS; server nên gửi `Cache-Control` và `ETag` để client hỏi lại bằng `If-None-Match`.",
          why: "Chữ ký JWS (RFC 7515) tính trên card đã chuẩn hoá bằng JCS (RFC 8785), bỏ trường `signatures` ra trước khi ký; client nên kiểm ít nhất một chữ ký. Chữ ký cho client biết card không bị sửa trên đường đi. Cache giúp client không tải lại card mỗi lần gọi mà vẫn thấy khi card đổi (https://a2a-protocol.org/latest/specification/).",
        },
      ],
    },
    {
      title: "Bảo mật khi mở A2A",
      intro: "Mở A2A là mở một API cho agent lạ gọi vào, và để agent lạ gọi ngược về webhook của mình.",
      points: [
        {
          t: "**Kiểm quyền trên mọi thao tác** — `ListTasks`, `GetTask`, `CancelTask` và `SubscribeToTask` chỉ chạm tới Task mà client được phép thấy.",
          why: "Spec bắt server kiểm quyền trên từng request và giới hạn kết quả trong phạm vi của người gọi, kể cả khi không có bộ lọc nào. Việc kiểm phải chạy trước mọi truy vấn có thể để lộ rằng tài nguyên ngoài phạm vi có tồn tại (https://a2a-protocol.org/latest/specification/). Không kiểm thì client nào đoán được `taskId` cũng đọc được Task của người khác.",
        },
        {
          t: "**Chặn webhook trỏ vào nội bộ** — trước khi gọi webhook, agent từ chối URL tới localhost, link-local và các dải IP private.",
          why: "URL webhook do client gửi, nên kẻ xấu có thể đăng ký URL trỏ vào dịch vụ nội bộ để agent gọi hộ, tức là tấn công SSRF. Spec liệt kê các dải cần chặn (127.0.0.0/8, 10.0.0.0/8, 172.16.0.0/12, 192.168.0.0/16) và khuyên dùng allowlist khi có thể (https://a2a-protocol.org/latest/specification/).",
        },
        {
          t: "**Client kiểm webhook gọi tới** — xác minh credential đi kèm, đối chiếu `taskId` với Task mình tạo và rate limit endpoint.",
          why: "Endpoint webhook là công khai nên ai cũng có thể POST vào. Spec bắt client xác minh request bằng credential đã cấu hình, khuyên mỗi cấu hình push dùng một token riêng chỉ cho một mục đích, coi token là secret và xoay định kỳ (https://a2a-protocol.org/latest/specification/).",
        },
        {
          t: "**Kết quả lạ là dữ liệu** — đừng để artifact hay status message của bên kia thành lệnh cho agent của mình.",
          why: "Đây là khuyến nghị của bài này: spec chỉ bắt agent validate mọi input và giới hạn kích thước message, file (https://a2a-protocol.org/latest/specification/), còn nội dung bên kia gửi về vẫn có thể chứa prompt injection. Cách lọc và giới hạn quyền khi agent đọc dữ liệu ngoài xem bài Bản đồ rủi ro agent: OWASP Agentic.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Được hỏi hai agent khác công ty nói chuyện thế nào, hãy kể: Agent Card, OAuth, Task có vòng đời, stream hoặc webhook.",
      why: "Agent Card để khám phá, OAuth để lấy quyền, Task để theo dõi việc dài, stream hoặc webhook để nhận kết quả. Bốn ý này lần lượt trả lời bốn câu người phỏng vấn hay hỏi tiếp: làm sao biết agent kia làm được gì, ai được gọi, việc chạy lâu thì sao và kết quả về bằng đường nào.",
    },
  ],
  cards: [
    ["A2A và MCP khác nhau ở đâu?", "MCP nối một agent với tool và dữ liệu của nó. A2A nối các agent ngang hàng, có state và hội thoại nhiều lượt, qua ranh giới tổ chức."],
    ["Task đang ở `INPUT_REQUIRED`, client phải làm gì?", "Đọc status message để biết agent cần gì, rồi gửi message mới mang cùng `taskId` và `contextId`. Task chạy tiếp từ chỗ dừng chứ không tạo Task mới."],
    ["Vì sao agent phải kiểm URL webhook trước khi gọi?", "URL do client đăng ký, nên có thể trỏ vào localhost hay IP nội bộ để agent gọi hộ (SSRF). Spec khuyên chặn các dải private, link-local và dùng allowlist."],
  ],
});
