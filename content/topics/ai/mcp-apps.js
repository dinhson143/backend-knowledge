BK.topic({
  id: "mcp-apps",
  track: "ai",
  section: "ai-claude-code",
  title: "MCP Apps: UI tương tác trong chat",
  goal: "Trả UI tương tác từ MCP server mà vẫn giữ sandbox và fallback text",
  needs: ["ai-cc-mcp", "mcp-server-design"],
  tldr: {
    t: "**MCP Apps** là extension chính thức cho tool của MCP server trả về một trang HTML tương tác. Host render trang trong **iframe sandbox** ngay trong chat, và mọi message của trang đi qua host.",
    why: "Extension có định danh `io.modelcontextprotocol/ui` và đang ở giai đoạn Stable (https://modelcontextprotocol.io/extensions/overview). Tool trỏ tới một resource `ui://` qua `_meta.ui.resourceUri`; trang và host nói chuyện bằng JSON-RPC qua postMessage (https://modelcontextprotocol.io/extensions/apps/overview). Host hỗ trợ gồm Claude, Claude Desktop, VS Code GitHub Copilot, Microsoft 365 Copilot, Goose, Postman và một số host khác.",
  },
  story: {
    problem: "User hỏi doanh số theo vùng; tool chỉ trả được bảng chữ, muốn xem chi tiết một vùng thì phải gõ thêm câu hỏi.",
    idea: "Tool trỏ tới một trang HTML; host render bản đồ tương tác trong chat, user bấm vùng là trang tự gọi tool lấy số mới.",
    tradeoff: "Server phải viết và bảo trì thêm frontend; host phải sandbox, áp CSP và kiểm soát code HTML của bên thứ ba.",
  },
  diagrams: [
    {
      src: "content/svg/mcp-apps.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một lần gọi tool có UI\": host nạp trước HTML, render trong iframe, bắt tay, gọi tool, đẩy kết quả vào view, view gọi tool qua host, cập nhật context cho model.",
      source: "https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx",
    },
  ],
  sections: [
    {
      title: "Hai mảnh ghép: tool và resource ui://",
      intro: "MCP Apps không thêm primitive mới. Nó ghép một tool bình thường với một resource chứa HTML, rồi thêm metadata trong `_meta.ui` để host biết cách render.",
      table: {
        head: ["Thành phần", "Khai báo ở đâu", "Để làm gì"],
        rows: [
          {
            cells: ["`_meta.ui.resourceUri`", "Trong định nghĩa tool.", "Trỏ tool tới trang HTML sẽ hiện khi tool chạy."],
            why: "Dạng phẳng cũ `_meta[\"ui/resourceUri\"]` đã deprecated và sẽ bị bỏ (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx). Vì link nằm trong mô tả tool, host biết trước tool nào có UI mà chưa cần gọi.",
          },
          {
            cells: ["Resource `ui://`", "Server trả qua `resources/read`.", "Chứa trang HTML5, thường gói sẵn JavaScript và CSS."],
            why: "MIME type bắt buộc là `text/html;profile=mcp-app`; nội dung là `text` hoặc `blob` base64. Tiền tố `ui://` được dành riêng cho MCP Apps (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
          },
          {
            cells: ["`_meta.ui.csp`", "Trong metadata của resource.", "Liệt kê origin mà trang được gọi mạng, tải script hay nhúng iframe."],
            why: "Các khoá là `connectDomains` (fetch, XHR, WebSocket), `resourceDomains` (script, ảnh, style, font), `frameDomains` và `baseUriDomains`. Không khai báo `csp` thì `connect-src` là `'none'`, nghĩa là trang không gọi mạng được (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
          },
          {
            cells: ["`_meta.ui.permissions`", "Trong metadata của resource.", "Xin thêm quyền trình duyệt như camera, microphone, vị trí, ghi clipboard."],
            why: "Host có thể map các quyền này sang thuộc tính `allow` của iframe nhưng không bắt buộc cấp. Vì vậy trang phải tự kiểm tra tính năng có dùng được không, thay vì coi như đã được cấp (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
          },
          {
            cells: ["`visibility` của tool", "Trong `_meta.ui` của tool.", "Chọn ai được gọi tool: model, trang, hoặc cả hai."],
            why: "Giá trị là `\"model\"` và `\"app\"`, mặc định gồm cả hai. Tool thiếu `\"model\"` bị host bỏ khỏi danh sách tool của model; tool thiếu `\"app\"` thì host từ chối khi trang gọi. Trang không bao giờ gọi được tool chỉ dành cho app của server khác (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
          },
        ],
      },
    },
    {
      title: "Một lần gọi tool có UI",
      intro: "Spec gọi trang chạy trong iframe là **view**. Bảy bước khớp với số trên sơ đồ; view chỉ nói chuyện với host, không nói thẳng với server.",
      flow: true,
      points: [
        {
          t: "**Đọc tool, nạp trước HTML** — host thấy tool có `_meta.ui.resourceUri` rồi gọi `resources/read` để lấy trang trước khi tool chạy.",
          why: "Host chỉ làm vậy khi cả hai bên đã khai báo extension `io.modelcontextprotocol/ui`. Nạp trước cho phép host stream tham số tool vào view ngay trong lúc model còn sinh tham số (https://modelcontextprotocol.io/extensions/apps/overview).",
        },
        {
          t: "**Render trong iframe sandbox** — host đặt HTML vào iframe, áp CSP và quyền đã khai báo.",
          why: "Host desktop dùng iframe trực tiếp; host web dùng một sandbox proxy khác origin với host, bắt tay bằng `ui/notifications/sandbox-proxy-ready` rồi gửi HTML, CSP và quyền (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx). Khác origin thì trang không đọc được gì của trang host.",
        },
        {
          t: "**Bắt tay `ui/initialize`** — view gửi request khởi tạo, nhận ngữ cảnh của host, rồi báo `ui/notifications/initialized`.",
          why: "Ngữ cảnh gồm theme sáng hoặc tối, chế độ hiển thị (`inline`, `fullscreen`, `pip`), kích thước khung, locale và múi giờ. Host không được gửi gì cho view trước khi nhận `initialized` (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
        },
        {
          t: "**Model gọi tool** — host gửi `tools/call` tới server như mọi tool khác, và server trả kết quả.",
          why: "Kết quả vẫn phải có `content` dạng text đủ nghĩa, vì cùng tool đó có thể chạy trên host không hỗ trợ MCP Apps (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
        },
        {
          t: "**Đẩy input, kết quả vào view** — host gửi `ui/notifications/tool-input`, sau đó là `tool-result` hoặc `tool-cancelled`.",
          why: "Trong lúc model còn sinh tham số, host có thể gửi `tool-input-partial` nhiều lần, nhưng phải gửi `tool-input` đầy đủ đúng một lần trước kết quả. Bị huỷ vì bất kỳ lý do gì thì host bắt buộc gửi `tool-cancelled` (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
        },
        {
          t: "**View gọi tool qua host** — user thao tác trên view, view gửi `tools/call`, host kiểm `visibility` rồi chuyển tiếp tới server.",
          why: "View không có kết nối riêng tới server, nên không cần API, xác thực hay quản lý state riêng như một web app độc lập (https://modelcontextprotocol.io/extensions/apps/overview). Host phải kiểm tra và ghi log mọi RPC do view khởi tạo, và có thể bắt user duyệt trước khi chuyển tiếp.",
        },
        {
          t: "**Cập nhật context cho model** — view gửi `ui/update-model-context` để model biết user vừa làm gì trên giao diện.",
          why: "Mỗi lần gửi ghi đè context trước, và host có thể hoãn tới tin nhắn kế tiếp của user. Muốn chèn hẳn một tin nhắn vào cuộc chat thì view dùng `ui/message`. Khi đóng view, host gửi `ui/resource-teardown` và nên chờ view trả lời (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
        },
      ],
    },
    {
      title: "Ranh giới bảo mật",
      intro: "Host render HTML do server bên thứ ba viết. Mô hình bảo mật dựa trên việc cô lập trang và cho host quyền chặn từng hành động.",
      points: [
        {
          t: "**Sandbox cô lập trang** — view không đọc được DOM, cookie hay local storage của host, không điều hướng được trang cha.",
          why: "Iframe sandbox chặn truy cập cửa sổ cha, nên host render được app bên thứ ba mà không cần tin hoàn toàn tác giả server (https://modelcontextprotocol.io/extensions/apps/overview).",
        },
        {
          t: "**CSP chặn rò dữ liệu** — host bắt buộc áp CSP từ metadata và chặn mọi domain không khai báo.",
          why: "Không có CSP chặt, một trang độc có thể gửi dữ liệu user ra ngoài. Spec khuyên host cảnh báo user khi view cần domain ngoài và ghi log cấu hình CSP để rà soát (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
        },
        {
          t: "**Host giữ quyền quyết định** — host có thể giới hạn tool view được gọi, tắt việc mở link, hoặc bắt user duyệt.",
          why: "Mọi message đi qua postMessage nên host thấy và kiểm được từng message (https://modelcontextprotocol.io/extensions/apps/overview). Spec còn gợi ý rà HTML trước bằng hash, chữ ký hoặc allowlist; rủi ro còn lại là giao diện lừa user (social engineering) và trang ngốn tài nguyên.",
        },
      ],
    },
    {
      title: "Trả UI, text hay link web",
      intro: "MCP App tốn công viết frontend, nên chỉ đáng làm khi user cần thao tác chứ không chỉ đọc.",
      table: {
        head: ["Cách trả", "Hợp khi", "Không hợp khi"],
        rows: [
          {
            cells: ["Text hoặc dữ liệu có cấu trúc", "Câu trả lời đọc là xong, hoặc model cần xử lý tiếp.", "User phải hỏi đi hỏi lại để lọc, đổi góc nhìn."],
            why: "Đây cũng là fallback bắt buộc: host không hỗ trợ MCP Apps coi tool như tool text bình thường (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
          },
          {
            cells: ["MCP App", "Dữ liệu cần khám phá, form nhiều tuỳ chọn, media, dashboard sống, duyệt từng mục.", "Nội dung tĩnh mà text hay ảnh đã đủ."],
            why: "Tài liệu nêu năm trường hợp: khám phá dữ liệu phức tạp, cấu hình nhiều lựa chọn phụ thuộc nhau, xem PDF hay mô hình 3D. Hai trường hợp còn lại là theo dõi thời gian thực và quy trình nhiều bước như duyệt báo cáo chi phí (https://modelcontextprotocol.io/extensions/apps/overview).",
          },
          {
            cells: ["Link tới web app riêng", "Ứng dụng lớn, dùng độc lập, không cần gắn với cuộc chat.", "User cần giữ ngữ cảnh chat và để model thấy thao tác."],
            why: "Web app riêng phải tự lo API, xác thực và state, còn MCP App dùng lại kết nối MCP sẵn có. Nếu không cần những lợi ích đó, web app thường có thể đơn giản hơn (https://modelcontextprotocol.io/extensions/apps/overview).",
          },
        ],
      },
    },
    {
      title: "Cơ chế extension của MCP",
      intro: "MCP Apps là một extension: phần mở rộng tuỳ chọn nằm ngoài spec lõi. Cách đặt tên, khai báo và fallback dưới đây áp dụng cho mọi extension.",
      points: [
        {
          t: "**Định danh có vendor prefix** — dạng `{vendor-prefix}/{extension-name}`; extension chính thức dùng `io.modelcontextprotocol`.",
          why: "Bên thứ ba dùng tên miền đảo ngược của mình, ví dụ `com.example/my-extension`, để không trùng tên. Định danh giữ nguyên khi extension đổi giai đoạn Experimental, Beta, Stable (https://modelcontextprotocol.io/extensions/overview).",
        },
        {
          t: "**Hai bên cùng khai báo** — extension chỉ bật khi client và server đều liệt kê nó trong trường `extensions` của capability.",
          why: "Từ spec `2026-07-28`, client khai báo trong `_meta[\"io.modelcontextprotocol/clientCapabilities\"]` của từng request, còn server khai báo trong kết quả `server/discover`. Bản `2025-11-25` trở về trước trao đổi trong `initialize`. Extension luôn tắt mặc định (https://modelcontextprotocol.io/extensions/overview).",
        },
        {
          t: "**Fallback khi bên kia thiếu** — bên hỗ trợ quay về hành vi lõi, hoặc từ chối nếu extension là bắt buộc.",
          why: "Server có tool kèm UI vẫn phải trả text đủ nghĩa; server bắt buộc một extension xác thực thì được từ chối client không hỗ trợ (https://modelcontextprotocol.io/extensions/overview). Spec MCP Apps còn khuyên server kiểm capability của client trước khi đăng ký tool có UI (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
        },
        {
          t: "**Các extension chính thức khác** — Tasks cho tác vụ dài, Skills over MCP, Server Cards, Events, và hai extension xác thực như OAuth client credentials.",
          why: "Tasks ở Beta và sẽ vào spec lõi; Skills over MCP, Server Cards và Events đang Beta; OAuth Client Credentials và Enterprise-Managed Authorization đã Stable (https://modelcontextprotocol.io/extensions/overview). Tasks được giảng ở bài \"MCP: hỏi lại giữa chừng và tác vụ dài\".",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Viết text trả về trước, coi UI là lớp thêm: tool phải dùng được trên host không render MCP App.",
      why: "Host không hỗ trợ extension chỉ thấy `content` của tool; nếu `content` chỉ ghi \"xem giao diện\" thì model và user không có gì để đọc (https://modelcontextprotocol.io/extensions/overview).",
    },
    {
      t: "Đặt `visibility: [\"app\"]` cho tool chỉ phục vụ nút bấm trên view, như sang trang hay lọc dữ liệu, để model không gọi nhầm.",
      why: "Tool thiếu `\"model\"` bị bỏ khỏi danh sách tool của model, nên không tốn context và model không tự gọi được (https://github.com/modelcontextprotocol/ext-apps/blob/main/specification/2026-01-26/apps.mdx).",
    },
  ],
  cards: [
    ["View trong MCP App gọi tool của server bằng cách nào?", "View gửi `tools/call` qua postMessage tới host; host kiểm `visibility`, có thể hỏi user, rồi chuyển tiếp tới server."],
    ["Trang MCP App không khai báo `csp` thì gọi được API ngoài không?", "Không. CSP mặc định đặt `connect-src` là `'none'`, nên muốn gọi API ngoài thì phải liệt kê domain trong `connectDomains`."],
    ["Host không hỗ trợ MCP Apps thì tool có UI chạy ra sao?", "Host coi nó như tool text thường và chỉ hiện `content`, nên tool luôn phải trả text đủ nghĩa."],
  ],
});
