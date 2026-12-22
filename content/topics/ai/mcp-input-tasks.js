BK.topic({
  id: "mcp-input-tasks",
  track: "ai",
  section: "ai-claude-code",
  title: "MCP: hỏi lại giữa chừng và tác vụ dài",
  goal: "Cho MCP server xin thêm input giữa chừng và trả handle cho việc chạy nhiều phút",
  needs: ["ai-cc-mcp", "mcp-server-design"],
  tldr: {
    t: "Từ MCP 2026-07-28, server cần hỏi thêm thì trả `input_required` để client gửi lại request kèm câu trả lời (**MRTR**). Việc chạy lâu thì server trả một **task** để client poll.",
    why: "MRTR (Multi Round-Trip Requests, request nhiều lượt đi về) thay hẳn cách cũ là server tự gửi request như `elicitation/create` sang client; spec gọi đây là breaking change (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Mỗi lượt là một request độc lập, nên server không cần store dùng chung hay load balancer giữ phiên. Task là extension `io.modelcontextprotocol/tasks`, đang ở giai đoạn Beta và được dự định đưa vào core (https://modelcontextprotocol.io/extensions/overview).",
  },
  story: {
    problem: "Tool xoá dữ liệu cần user xác nhận, còn job CI chạy nhiều phút; giữ kết nối mở để chờ thì timeout và khó scale.",
    idea: "Server trả ngay một kết quả tạm: danh sách câu cần hỏi, hoặc một `taskId`; client tự quay lại khi có câu trả lời.",
    tradeoff: "State phải đi qua client hoặc nằm trong store bền, nên server phải ký state, kiểm quyền mỗi lượt và dọn task hết hạn.",
  },
  diagrams: [
    {
      src: "content/svg/mcp-input-tasks.svg",
      caption: "Khung A khớp năm bước của mục \"Một vòng hỏi lại bằng MRTR\", khung B khớp năm bước của mục \"Vòng đời một task\"; nét đứt là phản hồi.",
      source: "https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr",
    },
  ],
  sections: [
    {
      title: "Một vòng hỏi lại bằng MRTR",
      intro: "Năm bước khớp khung A của sơ đồ. MRTR chỉ dùng được trên `tools/call`, `resources/read` và `prompts/get`; method khác không được trả `input_required`.",
      flow: true,
      points: [
        {
          t: "**Gửi request gốc** — client gọi `tools/call` với id 1 và khai báo capability của mình trong `_meta`.",
          why: "Capability cho server biết client trả lời được loại câu hỏi nào. Server không được gửi loại input request mà client chưa khai báo: client không có `elicitation` thì không nhận `elicitation/create` (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Vì sao mỗi request tự mang version và capability, xem bài MCP Server: tool cho agent.",
        },
        {
          t: "**Trả `input_required`** — server trả kết quả có `resultType: \"input_required\"` kèm `inputRequests`, `requestState` hoặc cả hai, và request id 1 kết thúc tại đây.",
          why: "`inputRequests` là map từ key do server đặt sang một request: `elicitation/create` hỏi user, `sampling/createMessage` nhờ model của client sinh văn bản, `roots/list` hỏi thư mục được phép dùng. Key phải duy nhất trong request đó. `requestState` là chuỗi chỉ server hiểu, client không được đọc hay sửa (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Từ bản này mọi kết quả đều có `resultType`; kết quả thường là `\"complete\"`, và client coi kết quả thiếu trường này của server cũ là `\"complete\"` (https://modelcontextprotocol.io/specification/2026-07-28/changelog).",
        },
        {
          t: "**Lấy câu trả lời** — client cho user điền form hoặc mở URL, rồi gom câu trả lời vào `inputResponses` theo đúng key.",
          why: "Câu hỏi loại sampling hay roots thì client tự trả lời, không cần user. Giá trị của mỗi key là kết quả tương ứng, ví dụ `ElicitResult` với `action` và `content`. Nếu server chỉ trả `requestState` mà không có `inputRequests`, client được gửi lại ngay (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). User có thể từ chối hoặc đóng hộp thoại, và server bắt buộc phải xử lý cả hai trường hợp đó (https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation).",
        },
        {
          t: "**Gửi lại với id mới** — client gửi lại đúng request gốc bằng id JSON-RPC mới, kèm `inputResponses` và chép nguyên `requestState`.",
          why: "Id phải khác vì spec coi lượt đầu và lượt gửi lại là hai request độc lập. Lượt đầu không có `requestState` thì lượt sau cũng không được gửi trường này. `inputRequests` và `requestState` chỉ dùng cho đúng lần gửi lại đó, không gắn vào request khác đang chạy cùng lúc (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Lượt gửi lại có thể rơi vào bất kỳ instance nào, vì nó mang đủ mọi thứ server cần.",
        },
        {
          t: "**Kiểm state rồi trả kết quả** — server kiểm `requestState`, ghép với câu trả lời rồi trả kết quả, hoặc trả `input_required` mới nếu còn thiếu.",
          why: "Thiếu thông tin bắt buộc thì spec khuyên hỏi lại bằng một `input_required` mới thay vì trả lỗi; trường thừa thì bỏ qua; dữ liệu sai dạng thì trả JSON-RPC error. Server không được giả định client sẽ trả lời hay sẽ gửi lại (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Các phép kiểm cụ thể nằm ở mục Bảo vệ requestState.",
        },
      ],
    },
    {
      title: "Bảo vệ requestState",
      intro: "`requestState` đi qua client, nên spec coi nó là input do kẻ tấn công kiểm soát. Mỗi dòng là một phép kiểm phía server và tấn công nó chặn.",
      table: {
        head: ["Server kiểm", "Mức trong spec", "Chặn được"],
        rows: [
          {
            cells: ["State có chữ ký HMAC hoặc được mã hoá AEAD.", "MUST khi state ảnh hưởng quyền, tài nguyên hay nghiệp vụ.", "Client sửa state để lách phép kiểm quyền."],
            why: "HMAC gắn mã xác thực tính bằng bí mật của server; AEAD vừa mã hoá vừa xác thực. State không qua được phép kiểm thì server phải từ chối. Spec chỉ cho bỏ bước này khi state bị sửa cũng không gây hại gì hơn một request lỗi (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr).",
          },
          {
            cells: ["Principal đã xác thực, ghi trong state.", "SHOULD, đặt trong phần payload đã ký.", "User khác dùng lại state của người này."],
            why: "Principal là danh tính server lấy từ token đã kiểm, không phải tên do client tự khai. Server so principal trong state với principal của request hiện tại và từ chối nếu lệch (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr).",
          },
          {
            cells: ["Hạn dùng ngắn (TTL) ghi trong state.", "SHOULD, đặt trong phần payload đã ký.", "Phát lại một state cũ sau nhiều giờ."],
            why: "TTL (time to live) là khoảng thời gian state còn hiệu lực. State quá hạn bị từ chối, nên state lộ ra ngoài chỉ dùng được trong một cửa sổ ngắn (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr).",
          },
          {
            cells: ["Method và digest các tham số chính của request gốc.", "SHOULD, đặt trong phần payload đã ký.", "Gắn state của request này vào request khác."],
            why: "Digest là giá trị hash của các tham số quan trọng. Server tính lại digest từ request đang nhận rồi so với digest trong state; lệch thì từ chối (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr).",
          },
          {
            cells: ["Bản ghi \"đã dùng\" lưu ở phía server.", "MUST khi state chỉ được dùng một lần.", "Đổi một mã thưởng hai lần bằng cùng state."],
            why: "Ba phép kiểm trên chỉ thu hẹp cửa sổ replay và chặn dùng chéo giữa user hay giữa request, chứ không bảo đảm dùng một lần (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Việc chỉ được làm một lần cần store phía server, giống cách làm ở bài Idempotency.",
          },
        ],
      },
    },
    {
      title: "Server xin được gì, cái nào sắp bỏ",
      intro: "Elicitation (server hỏi user qua client) vẫn dùng bình thường. Roots, Sampling, Logging bị deprecated từ 2026-07-28: vẫn chạy, nhưng server mới không nên dùng.",
      table: {
        head: ["Cơ chế", "Dùng để", "Trạng thái và hướng chuyển"],
        rows: [
          {
            cells: ["Elicitation, mode `form`", "Hỏi user dữ liệu có cấu trúc theo `requestedSchema`.", "Đang dùng; cấm xin mật khẩu, API key hay token."],
            why: "`requestedSchema` chỉ là object phẳng gồm string, number, boolean, enum; mảng chỉ dành cho enum chọn nhiều. Client phải cho thấy server nào đang hỏi, cho user xem lại, sửa và từ chối. Câu trả lời là `accept`, `decline` hoặc `cancel` (https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation). Hộp thoại phía Claude Code xem bài MCP: nối Claude với hệ thống ngoài.",
          },
          {
            cells: ["Elicitation, mode `url`", "Đưa user sang một URL bên ngoài; dữ liệu không đi qua client.", "Đang dùng; bắt buộc cho thông tin nhạy cảm."],
            why: "`accept` chỉ nghĩa là user đồng ý mở URL, chưa phải đã làm xong; server biết kết quả khi client gửi lại request gốc. Client phải hiện đủ URL và hỏi ý user trước khi mở. Server phải kiểm người mở URL đúng là người đã gọi tool, để chặn phishing (https://modelcontextprotocol.io/specification/2026-07-28/client/elicitation). Luồng OAuth với API bên thứ ba xem bài OAuth client: tích hợp API bên thứ ba.",
          },
          {
            cells: ["Sampling (`sampling/createMessage`)", "Nhờ model phía client sinh văn bản cho server.", "Deprecated; server gọi thẳng API của nhà cung cấp LLM."],
            why: "Roots, Sampling, Logging cùng bị deprecated theo SEP-2577 (SEP là đề xuất thay đổi spec) và vẫn chạy đầy đủ cho tới khi bị xoá. Sớm nhất chúng bị xoá ở bản spec đầu tiên phát hành từ 2027-07-28 trở đi (https://modelcontextprotocol.io/specification/2026-07-28/deprecated).",
          },
          {
            cells: ["Roots (`roots/list`)", "Hỏi thư mục hay file mà user cho server đụng tới.", "Deprecated; truyền path qua tham số tool, URI resource hoặc cấu hình."],
            why: "Hướng chuyển lấy từ bảng tính năng deprecated của spec (https://modelcontextprotocol.io/specification/2026-07-28/deprecated). Thông báo `notifications/roots/list_changed` đã bị xoá hẳn (https://modelcontextprotocol.io/specification/2026-07-28/changelog).",
          },
          {
            cells: ["Logging (`notifications/message`)", "Gửi log từ server về client.", "Deprecated; stdio ghi ra `stderr`, còn lại dùng OpenTelemetry."],
            why: "Logging không phải input request nhưng bị deprecated cùng đợt với Roots và Sampling; hướng chuyển lấy từ bảng tính năng deprecated của spec (https://modelcontextprotocol.io/specification/2026-07-28/deprecated).",
          },
        ],
      },
    },
    {
      title: "Vòng đời một task",
      intro: "Năm bước khớp khung B. Tasks là extension, tức phần tuỳ chọn ngoài core spec: chỉ áp cho `tools/call` và chỉ bật khi hai bên cùng khai báo.",
      flow: true,
      points: [
        {
          t: "**Khai báo extension** — client ghi `io.modelcontextprotocol/tasks` vào capability của từng request; server khai báo lại trong `server/discover`.",
          why: "Server không được trả task cho request không khai báo extension, dù trước đó client từng khai báo. Nếu request chỉ xử lý được bằng task mà client không khai báo extension, server trả lỗi `-32021` (Missing Required Client Capability). Client không xin task cho từng request; server tự quyết theo từng request (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
        {
          t: "**Trả handle task** — server ghi task vào store bền rồi mới trả `resultType: \"task\"` kèm `taskId`, `status`, `ttlMs`, `pollIntervalMs`.",
          why: "Spec cấm trả kết quả trước khi `tasks/get` với `taskId` đó tìm thấy task; nếu store chỉ nhất quán sau một lúc (eventually consistent), server phải chờ tới khi đọc được task. `ttlMs` tính từ lúc tạo, `null` là không giới hạn; quá hạn thì server được xoá task và trả lỗi `-32602`. Tool cần hỏi user trước khi tạo task thì nên xong vòng MRTR rồi mới trả task (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
        {
          t: "**Poll trạng thái** — client gọi `tasks/get` theo nhịp `pollIntervalMs` và lưu `taskId` bền để poll tiếp sau khi restart.",
          why: "Server được rate limit client poll nhanh hơn nhịp đã báo. Thay cho poll, client có thể gửi `subscriptions/listen` kèm `taskIds` để nhận `notifications/tasks` chứa toàn bộ trạng thái task. Qua Streamable HTTP, client đặt header `Mcp-Name` bằng `taskId` để load balancer chuyển request tới instance đang giữ task (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
        {
          t: "**Trả input giữa chừng** — khi `status` là `input_required`, client đọc `inputRequests` trong kết quả `tasks/get` rồi gửi `tasks/update` kèm `inputResponses`.",
          why: "Khác MRTR, request gốc không chạy lại và task vẫn sống. Mỗi key chỉ dùng một lần trong suốt đời task; server bỏ qua câu trả lời cho key lạ hoặc đã trả lời. Client mới trả lời một phần thì task vẫn ở `input_required` cho tới khi đủ câu trả lời. Host phải xử lý các câu hỏi này như một elicitation thường: task không phải kênh được tin hơn (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
        {
          t: "**Tới trạng thái cuối** — task dừng ở `completed` kèm `result`, `failed` kèm lỗi JSON-RPC, hoặc `cancelled`, và không đổi nữa.",
          why: "Tool trả `isError: true` vẫn là `completed`, lỗi nằm trong `result`; `failed` chỉ dành cho lỗi JSON-RPC. `tasks/cancel` mang tính hợp tác: server xác nhận ý định huỷ nhưng không buộc phải dừng, nên task vẫn có thể kết thúc ở `completed` (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
      ],
    },
    {
      title: "MRTR hay task",
      intro: "Hai cơ chế dùng chung kiểu `inputRequests` nhưng giải hai bài toán khác nhau. Câu hỏi để chọn: có trả lời được ngay khi đủ thông tin không?",
      table: {
        head: ["Tiêu chí", "MRTR", "Task"],
        rows: [
          {
            cells: ["Hợp khi", "Thiếu thông tin, nhưng đủ rồi thì trả lời được ngay.", "Việc chạy nhiều phút: CI, batch, job ngoài đã có job ID."],
            why: "Tài liệu Tasks liệt kê pipeline CI, xử lý batch, bước chờ người duyệt, API có sẵn job ID và mạng hay rớt (https://modelcontextprotocol.io/extensions/tasks/overview). Phía Claude API có cơ chế riêng cho tool chạy lâu, xem bài Async tool: tool chạy hàng phút.",
          },
          {
            cells: ["State nằm ở", "Trong `requestState` đi qua client; server không cần store.", "Trong store bền của server, tìm theo `taskId`."],
            why: "MRTR để server không phải giữ state giữa hai lượt (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Task thì phải sống qua lúc client mất kết nối, nên server cần store bền. Giữ cả agent sống qua crash là chuyện khác, xem bài Agent chạy bền: checkpoint, resume.",
          },
          {
            cells: ["Method áp dụng", "`tools/call`, `resources/read`, `prompts/get`.", "Chỉ `tools/call` trong bản extension hiện tại."],
            why: "Spec Tasks nói có thể mở rộng sang loại request khác ở bản sau, nên code nên chừa chỗ cho việc đó (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
          },
          ["Cách nộp input", "Gửi lại request gốc với id mới.", "Gửi `tasks/update`; request gốc không chạy lại."],
          {
            cells: ["Trạng thái", "Thuộc core spec từ 2026-07-28, thay request do server khởi tạo.", "Extension giai đoạn Beta, dự định đưa vào core."],
            why: "Ở giai đoạn Beta, extension vẫn có thể đổi; thay đổi phá tương thích thì hiếm và được ghi lại. Mọi extension đều tắt mặc định (https://modelcontextprotocol.io/extensions/overview). Bản Tasks này đã bỏ `tasks/result` và `tasks/list` của bản thử nghiệm 2025-11-25 (https://modelcontextprotocol.io/specification/2026-07-28/changelog).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi làm server",
      points: [
        {
          t: "**`taskId` là bearer** — ai cầm `taskId` cũng đọc được task, nên sinh nó đủ ngẫu nhiên và kiểm quyền ở mọi lời gọi về task.",
          why: "Bearer token là chuỗi mà ai cầm cũng dùng được. Spec cho phép dùng `taskId` như bearer token trỏ tới state, nên bắt buộc nó không đoán được, và bắt buộc kiểm xác thực, phân quyền trên mỗi request liên quan tới task. Extension không có `tasks/list`, nên không lộ task của người này cho người khác qua danh sách (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
        {
          t: "**Không chờ client quay lại** — client có thể bỏ ngang sau `input_required`, nên đừng giữ lock hay tài nguyên để chờ lượt gửi lại.",
          why: "Spec cấm server giả định client sẽ trả lời hoặc gửi lại (https://modelcontextprotocol.io/specification/2026-07-28/basic/patterns/mrtr). Việc không giữ lock là khuyến nghị của bài này: lock giữ chờ một lượt có thể không bao giờ tới sẽ chặn request khác.",
        },
        {
          t: "**Hai nghĩa của `input_required`** — trong MRTR đó là `resultType`; trong task đó là `status`, còn `tasks/get` luôn trả `resultType: \"complete\"`.",
          why: "Kết quả của `tasks/get`, `tasks/update`, `tasks/cancel` là kết quả thường của chính các method đó, nên `resultType` luôn là `\"complete\"`; trạng thái task nằm ở trường `status` (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md). Đọc nhầm hai trường này thì client hỏi user sai lúc.",
        },
        {
          t: "**Task không gửi progress** — báo tiến độ bằng `statusMessage` của task; bản Tasks này không hỗ trợ `notifications/progress`.",
          why: "Spec Tasks cấm gửi `notifications/progress` và `notifications/message` trên `subscriptions/listen` cho một task, và nói hai loại này không được hỗ trợ cho task nói chung. `statusMessage` là chuỗi tuỳ chọn có thể hiện cho user hoặc model (https://github.com/modelcontextprotocol/ext-tasks/blob/main/specification/2026-07-28/tasks.md).",
        },
        {
          t: "**Không còn `elicitationId`** — server nâng từ 2025-11-25 phải tự đặt id tương quan vào `requestState`.",
          why: "Bản 2026-07-28 xoá `notifications/elicitation/complete` và trường `elicitationId` của URL mode. Dưới MRTR, client biết kết quả việc làm ngoài kênh bằng cách gửi lại request gốc, nên server không còn tín hiệu báo xong để gửi (https://modelcontextprotocol.io/specification/2026-07-28/changelog).",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"tool cần user xác nhận thì làm sao\": nói MRTR với elicitation, rồi nói ngay cách ký và gắn principal cho `requestState`.",
    {
      t: "Server bọc API đã có job ID thì trả task lúc tạo job, và map `taskId` ngẫu nhiên sang job ID.",
      why: "Tài liệu Tasks gợi ý trả task khi tạo job và kết thúc task khi job xong (https://modelcontextprotocol.io/extensions/tasks/overview). Job ID tăng dần thì đoán được, mà `taskId` bắt buộc không đoán được.",
    },
  ],
  cards: [
    ["Vì sao lượt gửi lại trong MRTR phải dùng id JSON-RPC mới?", "Spec coi hai lượt là hai request độc lập: request đầu đã kết thúc khi server trả `input_required`."],
    ["Elicitation URL mode trả `accept` nghĩa là gì?", "User đồng ý mở URL, chưa phải đã làm xong. Server biết kết quả khi client gửi lại request gốc."],
    ["Tool trả `isError: true` trong một task thì task ở trạng thái nào?", "`completed`, với lỗi nằm trong `result`. `failed` chỉ dành cho lỗi JSON-RPC."],
  ],
});
