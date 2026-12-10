BK.topic({
  id: "mcp-server-design",
  track: "sd",
  section: "sd-deep",
  title: "MCP Server: tool cho agent",
  goal: "Thiết kế MCP server: chọn tool, transport, OAuth theo từng user, kết quả vừa context",
  needs: ["llm-agent-tool-use", "auth", "api-design"],
  tldr: {
    t: "**MCP server** đưa tool, resource, prompt của backend cho app AI qua JSON-RPC. Thiết kế nó như một API công khai: ít tool nhưng đúng việc, OAuth theo từng user, kết quả gọn.",
    why: "MCP (Model Context Protocol) là giao thức mở để app LLM nối với nguồn dữ liệu và tool bên ngoài; bản hiện hành là 2026-07-28 (https://modelcontextprotocol.io/specification/versioning). Người gọi tool là model, nên input có thể sai hoặc bị thao túng. Vì vậy server phải tự kiểm quyền và kiểm input như với một client lạ.",
  },
  story: {
    problem: "Mỗi app AI tự viết connector riêng cho CRM; một connector dùng token admin chung nên user này đọc được khách của user khác.",
    idea: "Viết một MCP server dùng chung: nhận token OAuth cấp riêng cho nó, lọc dữ liệu theo user, chỉ mở vài tool đúng nghiệp vụ.",
    tradeoff: "Phải vận hành thêm một service, làm luồng OAuth và tự giữ state bằng handle vì giao thức không có session.",
  },
  diagrams: [
    {
      src: "content/svg/mcp-server-design.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một tool call có xác thực\": nhận 401, lấy token đúng audience, gửi tools/call qua gateway, server kiểm quyền, gọi API nội bộ bằng token riêng, trả kết quả, ghi audit.",
      source: "https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization",
    },
  ],
  sections: [
    {
      title: "Vai trò và ba primitive",
      intro: "MCP tách app AI thành host và client, còn backend của bạn là server. Server mở ra ba loại primitive, mỗi loại do một bên khác điều khiển.",
      points: [
        {
          t: "**Host** — app AI mà user mở, ví dụ IDE hay chat; host tạo các client và xin user đồng ý.",
          why: "Spec giao cho host việc áp chính sách bảo mật, xin đồng ý và gom context từ nhiều client (https://modelcontextprotocol.io/specification/2026-07-28/architecture). Toàn bộ hội thoại nằm ở host, server không đọc được.",
        },
        {
          t: "**Client** — connector nằm trong host, mỗi client nối đúng một server.",
          why: "Quan hệ 1:1 giữ ranh giới giữa các server: server A không nhìn vào server B, mọi tương tác chéo do host điều phối (https://modelcontextprotocol.io/specification/2026-07-28/architecture).",
        },
        {
          t: "**Server** — service của bạn, chạy như process cục bộ hoặc service từ xa, mỗi server lo một việc rõ ràng.",
          why: "Nguyên tắc thiết kế của MCP là server dễ viết và ghép được với nhau; phần điều phối phức tạp để host lo (https://modelcontextprotocol.io/specification/2026-07-28/architecture).",
        },
      ],
      table: {
        head: ["Primitive", "Ai điều khiển", "Ví dụ trong backend"],
        rows: [
          {
            cells: ["Tool", "Model tự quyết định gọi khi cần.", "Tạo ticket, tra đơn hàng, chạy truy vấn có giới hạn."],
            why: "Spec gọi tool là model-controlled và khuyên luôn có người có thể từ chối lời gọi tool (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Đây là primitive có tác động thật nên cần kiểm soát kỹ nhất.",
          },
          {
            cells: ["Resource", "App gắn vào context theo URI.", "Nội dung file, schema bảng, tài liệu sản phẩm."],
            why: "Resource là application-controlled: client quyết định đưa dữ liệu nào cho model, ví dụ nội dung file hay lịch sử git (https://modelcontextprotocol.io/specification/2026-07-28/server).",
          },
          {
            cells: ["Prompt", "User chọn, ví dụ slash command.", "Mẫu \"tóm tắt sự cố\" có sẵn tham số."],
            why: "Prompt là user-controlled: template chỉ chạy khi user bấm chọn trong menu hoặc gõ lệnh (https://modelcontextprotocol.io/specification/2026-07-28/server).",
          },
        ],
      },
    },
    {
      title: "Một tool call có xác thực",
      intro: "Bảy bước của một `tools/call` qua Streamable HTTP tới server có OAuth. Bước 4 và 5 là chỗ server tự bảo vệ dữ liệu.",
      flow: true,
      points: [
        {
          t: "**Gọi không token, nhận 401** — server trả 401 với header `WWW-Authenticate` chứa `resource_metadata`.",
          why: "MCP server bắt buộc có Protected Resource Metadata theo RFC 9728; tài liệu metadata đó cho client biết authorization server nào cấp token (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). Server nên kèm `scope` tối thiểu trong header để client không xin thừa quyền.",
        },
        {
          t: "**Lấy token đúng audience** — client đi OAuth 2.1 có PKCE, gửi `resource` là URI chuẩn của MCP server.",
          why: "Audience là server mà token được cấp để dùng. Tham số `resource` theo RFC 8707 gắn token vào đúng một server, nên token lộ ở server này không dùng được ở server khác (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). PKCE và cách chọn luồng OAuth xem bài Authentication & Authorization.",
        },
        {
          t: "**Gửi `tools/call`** — mỗi request là một POST kèm `Authorization: Bearer`, `MCP-Protocol-Version`, `Mcp-Method`, `Mcp-Name`.",
          why: "Token phải có trong mọi HTTP request, không đặt trong query string (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). Header `Mcp-Method` và `Mcp-Name` chép từ body để load balancer hay gateway route mà không cần đọc body (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).",
        },
        {
          t: "**Kiểm token, quyền và input** — server từ chối token cấp cho nơi khác, kiểm scope theo tool rồi validate input theo `inputSchema`.",
          why: "Token sai hoặc hết hạn trả 401; thiếu scope trả 403 với `error=\"insufficient_scope\"` để client xin thêm quyền (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization). Server còn phải kiểm header khớp body, lệch thì trả 400 `HeaderMismatch` (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). Spec yêu cầu server validate mọi input và rate limit lời gọi tool (https://modelcontextprotocol.io/specification/2026-07-28/server/tools).",
        },
        {
          t: "**Gọi API bằng token riêng** — server xin token riêng cho API phía sau, không chuyển tiếp token của client.",
          why: "Khi gọi API upstream, MCP server là một OAuth client riêng với token do authorization server của upstream cấp (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization/security-considerations). Chuyển tiếp token (token passthrough) bị cấm vì nó lách rate limit, làm log của API phía sau sai danh tính và biến server thành proxy lấy dữ liệu (https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices). Khuyến nghị của bài này: dù token gọi API phía sau mang quyền gì, server vẫn chỉ trả dữ liệu mà user ở bước 4 được xem.",
        },
        {
          t: "**Trả kết quả hoặc `isError`** — kết quả nằm trong `content`, thêm `structuredContent` nếu tool có `outputSchema`; lỗi nghiệp vụ đặt `isError: true`.",
          why: "Spec tách hai loại lỗi. Lỗi giao thức như tool không tồn tại hay request sai dạng trả JSON-RPC error. Lỗi khi chạy tool như API lỗi hay input ngoài khoảng trả trong kết quả để model đọc và tự sửa (https://modelcontextprotocol.io/specification/2026-07-28/server/tools).",
        },
        {
          t: "**Ghi audit** — lưu user, tool, tham số (đã che dữ liệu nhạy cảm) và kết quả cho mỗi lời gọi.",
          why: "Đây là khuyến nghị thiết kế của bài này. Spec bảo client log việc dùng tool để audit (https://modelcontextprotocol.io/specification/2026-07-28/server/tools) và bảo server log các lần nâng scope kèm correlation ID (https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices). Cách làm log chống chỉnh sửa xem bài Audit log và log bảo mật.",
        },
      ],
    },
    {
      title: "Chọn transport",
      intro: "Spec định nghĩa hai transport chuẩn. Server cục bộ cho một người dùng chọn stdio; server dùng chung cho nhiều user chọn Streamable HTTP.",
      table: {
        head: ["Tiêu chí", "stdio", "Streamable HTTP"],
        rows: [
          {
            cells: ["Chạy ở đâu", "Process con do client khởi động trên máy user.", "Service độc lập, nhận nhiều client cùng lúc."],
            why: "Với stdio, server đọc JSON-RPC từ `stdin`, ghi ra `stdout`, mỗi message một dòng (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/stdio). Với Streamable HTTP, server có một MCP endpoint duy nhất nhận POST (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).",
          },
          {
            cells: ["Xác thực", "Lấy credential từ biến môi trường.", "OAuth 2.1, server là resource server."],
            why: "Spec nói rõ transport stdio không nên đi theo luồng OAuth mà lấy credential từ môi trường; phần OAuth chỉ dành cho transport HTTP (https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization).",
          },
          {
            cells: ["Kết quả dài", "Chung một kênh `stdout` cho mọi message.", "Trả JSON hoặc một SSE stream riêng cho request."],
            why: "SSE stream của request mang `notifications/progress` rồi tới response cuối. Proxy như nginx có thể giữ buffer, nên server nên gửi `X-Accel-Buffering: no` (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http).",
          },
          {
            cells: ["Rủi ro chính", "Lệnh khởi động chứa mã độc chạy với quyền của user.", "DNS rebinding nếu không kiểm `Origin`."],
            why: "Server HTTP phải kiểm header `Origin`, sai thì trả 403; chạy cục bộ thì nên chỉ bind 127.0.0.1 (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). Với server cục bộ, spec khuyên client chạy chúng trong sandbox với quyền tối thiểu (https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices).",
          },
        ],
      },
    },
    {
      title: "Không có session: state đi bằng handle",
      intro: "Từ bản 2026-07-28, MCP là stateless. Mọi request tự mang đủ thông tin, nên server scale ngang như một HTTP API thường.",
      points: [
        {
          t: "**Mỗi request tự đủ** — version và capability của client nằm trong `_meta` của từng request, không còn bước `initialize`.",
          why: "Bản 2026-07-28 bỏ handshake `initialize`, bỏ header `Mcp-Session-Id`, bỏ GET stream và bỏ resume stream bằng `Last-Event-ID` (https://modelcontextprotocol.io/specification/2026-07-28/changelog). Load balancer vì thế không cần sticky session; client cũ vẫn dùng bản 2025-11-25 nên server có thể phải hỗ trợ cả hai.",
        },
        {
          t: "**Giữ state bằng handle** — tool tạo trả về một id như `basket_id`, các tool sau nhận lại id đó làm tham số.",
          why: "Spec gợi ý server tự cấp handle và lưu state theo key đó, vì giao thức không có session để giữ state ngầm (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Model chịu trách nhiệm mang handle sang lần gọi sau, vì vậy mô tả tool nên ghi rõ handle hết hạn sau bao lâu.",
        },
        {
          t: "**Handle không phải quyền** — mỗi lần gọi, server kiểm handle có thuộc user trong token hay không.",
          why: "Spec cấm coi việc cầm handle là đã xác thực và khuyên lưu state theo key `<user_id>:<handle>`, với user ID lấy từ token đã kiểm chứ không do client gửi (https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices). Kẻ đoán được handle vẫn không đọc được state của người khác.",
        },
        {
          t: "**Tool ghi chịu được gửi lại** — stream đứt thì request mất và client gửi lại bằng request mới.",
          why: "Bản 2026-07-28 bỏ cơ chế resume stream: stream đứt làm mất request đang chạy, client phải gửi lại với request ID mới (https://modelcontextprotocol.io/specification/2026-07-28/changelog). Server không phân biệt được đó là lần gửi lại, nên tool ghi cần idempotency key theo nghiệp vụ; cách làm xem bài Idempotency.",
        },
      ],
    },
    {
      title: "Thiết kế tool cho model đọc",
      intro: "Người dùng tool là model, mỗi token kết quả chiếm chỗ trong context. Các ý dưới đây lấy từ spec và từ bài viết của Anthropic về tool cho agent.",
      points: [
        {
          t: "**Ít tool, theo việc** — gộp một quy trình thành một tool như `schedule_event` thay vì bọc từng endpoint.",
          why: "Anthropic nói thêm tool không chắc làm kết quả tốt hơn, và bọc nguyên từng endpoint API là lỗi hay gặp; nên ưu tiên `search_contacts` thay cho `list_contacts` (https://www.anthropic.com/engineering/writing-tools-for-agents). Bọc từng endpoint buộc model gọi nhiều lượt, đọc nhiều dữ liệu thừa.",
        },
        {
          t: "**Tên và mô tả rõ** — tên tool có tiền tố theo dịch vụ; tham số đặt `user_id` thay vì `user`.",
          why: "Tên tool trong spec nên dài 1–128 ký tự, phân biệt hoa thường và chỉ gồm chữ, số, `_`, `-`, `.` (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Client gom tool từ nhiều server có thể gặp hai tool `search`, nên spec khuyên thêm tiền tố theo server. Gợi ý tiền tố theo dịch vụ và tên tham số `user_id` lấy từ https://www.anthropic.com/engineering/writing-tools-for-agents.",
        },
        {
          t: "**Kết quả gọn, vừa context** — mặc định trả ít dòng, có lọc và con trỏ trang tiếp; trả tên dễ đọc thay vì UUID.",
          why: "Anthropic khuyên dùng pagination, lọc, cắt bớt với giá trị mặc định hợp lý, và cho chọn kiểu trả `concise` hoặc `detailed` (https://www.anthropic.com/engineering/writing-tools-for-agents). Kết quả quá dài đẩy phần hội thoại quan trọng ra khỏi context và tốn token mỗi vòng.",
        },
        {
          t: "**Lỗi chỉ cách sửa** — thông báo `isError` nói sai ở đâu và nên thử gì, không trả stack trace.",
          why: "Spec nói lỗi khi chạy tool chứa phản hồi để model tự sửa tham số rồi gọi lại, ví dụ \"ngày khởi hành phải ở tương lai\" (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Stack trace vừa vô ích cho model vừa lộ chi tiết nội bộ.",
        },
        {
          t: "**Lọc tool theo quyền** — `tools/list` chỉ trả tool mà scope của token cho phép, theo thứ tự cố định.",
          why: "Spec cho phép danh sách tool khác nhau theo authorization của request nhưng cấm khác nhau theo kết nối (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Thứ tự cố định giúp client cache danh sách và tăng tỉ lệ trúng prompt cache.",
        },
      ],
    },
    {
      title: "Quyền và nhiều tenant",
      points: [
        {
          t: "**Scope nhỏ, xin thêm khi cần** — bắt đầu bằng scope chỉ đọc; tool ghi trả 403 kèm scope còn thiếu.",
          why: "Spec liệt kê lỗi hay gặp: đưa mọi scope vào `scopes_supported` hoặc dùng scope `*` (https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices). Token bị lộ mà mang scope rộng thì mở được cả những tool không liên quan. Nâng quyền từng bước (step-up) giới hạn thiệt hại và giúp log thể hiện rõ ý định của từng thao tác.",
        },
        {
          t: "**Lọc tenant ở tầng dữ liệu** — mọi truy vấn của tool lấy tenant và user từ token, không từ tham số model gửi.",
          why: "Đây là khuyến nghị thiết kế của bài này, dựa trên yêu cầu server tự kiểm quyền (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Tham số do model sinh có thể bị prompt injection (lệnh độc giấu trong dữ liệu mà model đọc) thay đổi; token thì không. Các mô hình quyền xem bài RBAC, ABAC & ReBAC.",
        },
        {
          t: "**Output không đáng tin** — mô tả tool, annotation và kết quả đều có thể chứa lệnh prompt injection.",
          why: "Spec yêu cầu server làm sạch output và yêu cầu client coi annotation của tool là không đáng tin trừ khi server đáng tin (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Phía agent xử lý việc này thế nào xem bài LLM Agent: tool use và vòng lặp.",
        },
      ],
    },
    {
      title: "Gateway trước nhiều MCP server",
      intro: "Khi công ty có nhiều MCP server, một gateway chung gom phần auth, rate limit và log. Đây là thiết kế gợi ý, spec không bắt buộc.",
      points: [
        {
          t: "**Route và rate limit theo header** — gateway đọc `Mcp-Method`, `Mcp-Name` để chọn server và đếm quota theo user, theo tool.",
          why: "Spec chép các giá trị này ra header chính là để load balancer, gateway và công cụ quan sát xử lý request mà không cần đọc body (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). Thuật toán đếm quota xem bài Rate Limiting.",
        },
        {
          t: "**Chỉ tin header của bản mới** — request có version cũ hoặc thiếu version thì gateway từ chối thay vì route theo header.",
          why: "Spec nói nơi trung gian áp chính sách theo header nên kiểm `MCP-Protocol-Version` có thuộc bản bắt buộc kiểm header khớp body không; nếu không thì từ chối (https://modelcontextprotocol.io/specification/2026-07-28/basic/transports/streamable-http). Nếu không, kẻ tấn công ghi header một đằng, body một nẻo để lách chính sách.",
        },
        {
          t: "**Header không chứa bí mật** — tham số gắn `x-mcp-header` hiện rõ với mọi proxy trên đường đi.",
          why: "`x-mcp-header` trong `inputSchema` cho phép chép một tham số ra header `Mcp-Param-{name}` để route, ví dụ theo region; spec khuyên không gắn nó cho mật khẩu, token hay dữ liệu cá nhân (https://modelcontextprotocol.io/specification/2026-07-28/server/tools).",
        },
      ],
    },
  ],
  tips: [
    "Bài \"cho agent đọc CRM nội bộ\": vẽ host, gateway, MCP server, nêu OAuth theo user, tool chỉ đọc trước, tool ghi có key.",
    {
      t: "Bị hỏi \"sao không đưa luôn token của user xuống API\": trả lời token passthrough bị cấm và lý do audience.",
      why: "Token phải cấp riêng cho MCP server; API phía sau cần token riêng để rate limit, audit và ranh giới tin cậy còn đúng (https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices).",
    },
  ],
  cards: [
    [
      "Vì sao MCP server phải kiểm audience của access token?",
      "Để chỉ nhận token cấp riêng cho nó. Token cấp cho service khác bị từ chối, và server không được chuyển token đó xuống API phía sau.",
    ],
    [
      "Lỗi \"ngày phải ở tương lai\" nên trả kiểu gì trong `tools/call`?",
      "Trả trong kết quả với `isError: true` và lời dặn cách sửa, để model đọc rồi gọi lại. JSON-RPC error dành cho lỗi giao thức.",
    ],
    [
      "Bản 2026-07-28 không có session, giỏ hàng qua nhiều lần gọi giữ thế nào?",
      "Tool tạo trả `basket_id`, các tool sau nhận id đó. Server lưu state theo `<user_id>:<handle>` và kiểm chủ sở hữu mỗi lần gọi.",
    ],
  ],
});
