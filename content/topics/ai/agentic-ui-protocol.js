BK.topic({
  id: "agentic-ui-protocol",
  track: "ai",
  section: "ai-agentic",
  title: "Giao diện agent: AG-UI, stream, duyệt",
  goal: "Thiết kế luồng event từ agent tới UI có tiến độ, chờ duyệt và đồng bộ lại",
  needs: ["agentic-harness-anatomy"],
  tldr: {
    t: "**AG-UI** là giao thức mở nối agent backend với UI: mỗi run là một POST và một stream event có kiểu. Cần người duyệt thì run đóng với **interrupt**, câu trả lời mở run mới.",
    why: "Trang giới thiệu định nghĩa AG-UI là giao thức mở, nhẹ, dựa trên event, chuẩn hoá cách agent kết nối với ứng dụng người dùng (https://docs.ag-ui.com/introduction). Các event được chia thành nhóm cho chữ, tool call, state và tiến độ. Agent chạy nhiều bước nên một response cuối không đủ: UI cần thấy từng bước lúc nó xảy ra. Khi event theo một hợp đồng chung, một frontend dùng được với nhiều framework agent khác nhau.",
  },
  story: {
    problem: "Agent chạy hàng phút; nếu UI chỉ nhận response cuối, người dùng nhìn màn hình trống và không chặn được hành động sai.",
    idea: "Backend phát một chuỗi event có kiểu theo hợp đồng chung; UI dựng chữ, tiến độ, state và form duyệt từ chính chuỗi đó.",
    tradeoff: "UI phải tự giữ state theo event và xử lý stream đứt; backend phải lưu state của thread giữa hai run.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-ui-protocol.svg",
      caption: "Bảy bước đánh số như mục Một run có bước chờ duyệt: POST, mở run và snapshot, chữ và tiến độ, đề xuất tool, đóng run với interrupt, run mới mang resume, rồi kết quả và delta; nét đứt là nhánh stream đứt.",
      source: "https://docs.ag-ui.com/concepts/interrupts",
    },
  ],
  sections: [
    {
      title: "Một run có bước chờ duyệt",
      intro: "Ví dụ: agent muốn gửi email và cần người duyệt. Bước 1 tới 5 là run thứ nhất; bước 6 và 7 là run thứ hai trên cùng thread.",
      flow: true,
      points: [
        {
          t: "**Gửi RunAgentInput** — UI gửi POST gồm `threadId`, `runId`, toàn bộ `messages` và `state` hiện có, rồi nhận về một stream SSE.",
          why: "Theo spec transport HTTP SSE, body là một object JSON; run bắt đầu thì server trả `200` với `Content-Type: text/event-stream`, và mỗi trường `data` chứa đúng một event JSON (https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse.md). `threadId` đặt tên cuộc hội thoại, `runId` đặt tên run được yêu cầu, còn `messages` là lịch sử mà agent phải coi là đầy đủ (https://docs.ag-ui.com/spec/1.0/basic/run-input.md). Vì `200` đã gửi trước khi agent chạy, lỗi về sau đi trong stream bằng `RUN_ERROR`, nên UI không được coi `200` là thành công.",
        },
        {
          t: "**Mở run và đặt mốc state** — Event đầu tiên là `RUN_STARTED`; agent gửi `STATE_SNAPSHOT` khi không chắc state của UI khớp với state của mình.",
          why: "Stream phải bắt đầu bằng `RUN_STARTED` hoặc `RUN_ERROR` (https://docs.ag-ui.com/spec/1.0/events/lifecycle.md). Snapshot thay toàn bộ state của UI; spec khuyên gửi nó sau lỗi, khi delta không diễn tả được thay đổi, hoặc khi run tiếp nối một thread cũ (https://docs.ag-ui.com/spec/1.0/basic/patterns/snapshots.md). Không có mốc chung thì các delta sau đó sẽ áp lên một state sai.",
        },
        {
          t: "**Stream chữ và tiến độ** — Chữ đi theo bộ ba start, content, end cùng `messageId`; event `STEP_*` và `ACTIVITY_*` cho UI vẽ tiến độ.",
          why: "`TEXT_MESSAGE_START` mở tin nhắn, nhiều `TEXT_MESSAGE_CONTENT` mang từng đoạn `delta`, `TEXT_MESSAGE_END` đóng lại; các event cùng id thuộc cùng một tin (https://docs.ag-ui.com/concepts/events). Step đánh dấu các pha của run để UI hiện tiến độ. Activity là tiến độ có cấu trúc, như một lần search đang chạy hay một checklist đang điền, không phải nội dung hội thoại (https://docs.ag-ui.com/spec/1.0/events/activity.md).",
        },
        {
          t: "**Stream đề xuất gọi tool** — `TOOL_CALL_START`, nhiều `TOOL_CALL_ARGS` rồi `TOOL_CALL_END` cho UI thấy agent định gọi tool nào, với tham số gì.",
          why: "Tham số đến dần theo `toolCallId`, nên UI hiện được đề xuất trước khi tool chạy. Riêng kết quả thì đến nguyên khối trong `TOOL_CALL_RESULT`, vì tool thường cho ra một output trọn vẹn (https://docs.ag-ui.com/concepts/events).",
        },
        {
          t: "**Đóng run để chờ người** — `RUN_FINISHED` mang outcome interrupt; mỗi interrupt có `id`, `reason`, và có `toolCallId` nếu gắn với một tool call.",
          why: "Outcome phân biệt run đã xong với run dừng lại chờ input từ bên ngoài (https://docs.ag-ui.com/spec/1.0/events/lifecycle.md). Reason `tool_call` là một tool call chờ quyết định; `input_required` xin dữ liệu có cấu trúc kèm `responseSchema`. Reason `confirmation` là câu hỏi có hoặc không, không gắn với tool nào; `expiresAt` tuỳ chọn đặt hạn trả lời (https://docs.ag-ui.com/concepts/interrupts). Run đóng hẳn, nên trong lúc người dùng suy nghĩ không có kết nối nào phải giữ mở.",
        },
        {
          t: "**Trả lời bằng run mới** — UI gửi run mới cùng `threadId`, kèm mảng `resume` trả lời mọi interrupt còn mở bằng `resolved` hoặc `cancelled`.",
          why: "Thread còn interrupt chưa trả lời thì mọi input mới phải có `resume`; thiếu `resume`, không trả lời đủ mọi interrupt, quá hạn hoặc `payload` sai `responseSchema` đều nhận `RUN_ERROR` (https://docs.ag-ui.com/concepts/interrupts). Từ chối nằm trong `payload`, ví dụ `{ approved: false }`, không phải một status riêng; duyệt kèm sửa thì `editedArgs` thay toàn bộ tham số cũ. Agent phải giữ state của thread ở backend giữa hai run; cách giữ bền nằm ở bài Agent chạy bền: checkpoint, resume.",
        },
        {
          t: "**Chạy tool và đóng run** — Agent chạy tool, gửi `TOOL_CALL_RESULT` theo `toolCallId` cũ, gửi `STATE_DELTA` cho phần state đổi, rồi `RUN_FINISHED`.",
          why: "Run sau không phát lại start, args, end của tool call, nên dấu vết kiểm toán gồm args ở run trước, `payload` của resume và kết quả ở run sau (https://docs.ag-ui.com/concepts/interrupts). `STATE_DELTA` là danh sách thao tác JSON Patch (https://www.rfc-editor.org/rfc/rfc6902) mà UI áp theo thứ tự lên state hiện có; nó nhẹ hơn snapshot vì chỉ gửi phần đổi (https://docs.ag-ui.com/concepts/state).",
        },
      ],
    },
    {
      title: "Các nhóm event và việc của UI",
      intro: "Mọi event có chung trường `type`; event cùng `messageId` hoặc `toolCallId` thuộc về cùng một tin nhắn hay một lần gọi tool.",
      table: {
        head: ["Nhóm", "Event", "UI làm gì"],
        rows: [
          {
            cells: ["Vòng đời", "`RUN_STARTED`, `RUN_FINISHED`, `RUN_ERROR`, `STEP_STARTED`, `STEP_FINISHED`", "Mở và đóng run, hiện pha đang chạy."],
            why: "Mọi run kết thúc bằng `RUN_FINISHED` hoặc `RUN_ERROR`; sau `RUN_ERROR` producer chỉ được phát `RUN_STARTED` của run mới, và client phải từ chối event tới sau khi run đã đóng (https://docs.ag-ui.com/spec/1.0/events/lifecycle.md).",
          },
          ["Chữ", "`TEXT_MESSAGE_START`, `TEXT_MESSAGE_CONTENT`, `TEXT_MESSAGE_END`", "Nối các đoạn `delta` thành một tin nhắn."],
          ["Tool call", "`TOOL_CALL_START`, `TOOL_CALL_ARGS`, `TOOL_CALL_END`, `TOOL_CALL_RESULT`", "Hiện tool đang gọi, tham số và kết quả."],
          {
            cells: ["State", "`STATE_SNAPSHOT`, `STATE_DELTA`, `MESSAGES_SNAPSHOT`", "Thay hoặc vá state chung; thay lịch sử hội thoại."],
            why: "Snapshot tin nhắn không mang tin nào của một role thì client giữ nguyên các tin đã có của role đó (https://docs.ag-ui.com/concepts/events).",
          },
          {
            cells: ["Activity", "`ACTIVITY_SNAPSHOT`, `ACTIVITY_DELTA`", "Vẽ widget tiến độ; không gửi lại cho agent."],
            why: "Activity là vật liệu để hiển thị, không phải hội thoại để agent làm tiếp, nên client phải bỏ activity khỏi `messages` trong run input. `activityType` là chuỗi mở do producer tự đặt, ví dụ `web_search` (https://docs.ag-ui.com/spec/1.0/events/activity.md).",
          },
          {
            cells: ["Reasoning", "Họ event `REASONING_*`", "Hiện bước suy nghĩ của model nếu agent gửi."],
            why: "Giá trị reasoning đã mã hoá được client lưu và chuyển tiếp nguyên trạng, không giải mã. Họ `THINKING_*` cũ đã được thay bằng `REASONING_*` (https://docs.ag-ui.com/concepts/events).",
          },
          ["Subagent", "Họ event `SUBAGENT_*` (started, finished, error)", "Gom event của agent con dưới agent cha."],
          {
            cells: ["Mở rộng", "`CUSTOM`, `RAW`", "Mang event riêng của ứng dụng, hoặc bọc event từ hệ thống ngoài."],
            why: "`RAW` là vỏ chứa event gốc từ hệ thống khác; `CUSTOM` có `name` và `value` cho nhu cầu giao thức chưa có (https://docs.ag-ui.com/concepts/events).",
          },
        ],
      },
    },
    {
      title: "Ba cách đưa người vào vòng",
      intro: "Ai được duyệt việc gì là chính sách, nằm ở bài Escalation & người duyệt. Bảng này chỉ so cách đưa câu hỏi tới UI.",
      table: {
        head: ["Cách", "Cơ chế", "Hợp khi"],
        rows: [
          {
            cells: ["Interrupt", "Run đóng với outcome interrupt; run mới mang `resume`.", "Duyệt hành động có hậu quả, cần dấu vết theo id."],
            why: "Interrupt có `id` làm khoá nối giữa interrupt, resume, idempotency và audit; tool chạy ở server thì client không được tự tạo kết quả tool từ quyết định duyệt (https://docs.ag-ui.com/concepts/interrupts).",
          },
          {
            cells: ["Frontend tool", "UI khai báo tool trong `tools`; agent gọi, UI hỏi người rồi trả tool message.", "Hỏi người dùng như gọi một tool, ví dụ `confirmAction`."],
            why: "`tools` trong run input chỉ chứa tool do ứng dụng cung cấp và ứng dụng tự chạy. Kết quả quay lại agent thành message `role: \"tool\"` theo `toolCallId`; tool lỗi phải đặt `error`, nếu không agent không phân biệt được với lần chạy thành công (https://docs.ag-ui.com/concepts/tools).",
          },
          {
            cells: ["Shared state", "Agent ghi việc định làm vào state; người sửa state để duyệt hoặc từ chối.", "UI kiểu bảng điều khiển, người chỉnh kế hoạch dần dần."],
            why: "Tài liệu state lấy ví dụ agent đăng một email định gửi để người duyệt, từ chối hoặc sửa trước khi chạy. Cả agent và UI cùng ghi state nên phải tính trước xung đột, và không đặt dữ liệu nhạy cảm vào state chung (https://docs.ag-ui.com/concepts/state).",
          },
        ],
      },
    },
    {
      title: "Dừng, lỗi và đứt kết nối",
      intro: "Năm tình huống trông giống nhau trên màn hình nhưng khác nhau ở event cuối mà UI nhận được.",
      table: {
        head: ["Tình huống", "UI nhận gì", "UI nên làm"],
        rows: [
          {
            cells: ["Agent tự dừng, không vì lỗi", "`RUN_FINISHED` với outcome cancelled.", "Báo run đã dừng; run này không chờ gì thêm."],
            why: "Producer dừng run vì lý do không phải lỗi thì phải đóng bằng `RUN_FINISHED` mang outcome cancelled (https://docs.ag-ui.com/spec/1.0/events/lifecycle.md).",
          },
          {
            cells: ["Agent gặp lỗi", "`RUN_ERROR` có `message`, `code` tuỳ chọn.", "Báo lỗi, không coi run là thành công."],
            why: "`code` là chuỗi mở, giao thức không định nghĩa bộ mã nào (https://docs.ag-ui.com/spec/1.0/events/lifecycle.md).",
          },
          {
            cells: ["Người dùng bấm dừng", "Client tự huỷ request; không có event cuối.", "Đánh dấu run bị cắt, không tự tạo `RUN_FINISHED`."],
            why: "`abortRun()` của client JavaScript huỷ HTTP request bằng `AbortController` (https://docs.ag-ui.com/sdk/js/client/http-agent.md). Spec transport nói producer có thể vẫn chạy tiếp sau khi client ngắt (https://docs.ag-ui.com/spec/1.0/basic/transports/index.md), nên backend phải tự phát hiện ngắt kết nối và dừng; tool đã chạy xong thì không tự hoàn tác.",
          },
          {
            cells: ["Mạng đứt giữa chừng", "Stream dừng, không có event cuối.", "Giữ phần đã nhận, mở run mới với `runId` mới."],
            why: "Run bị cắt không có outcome, nhưng các event nhận được trước lúc đứt vẫn có hiệu lực. AG-UI không dùng `Last-Event-ID` của SSE và không vào lại được stream đã đứt (https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse.md). SSE thuần có cơ chế nối lại theo event id, xem bài WebSocket & SSE trong FastAPI.",
          },
          {
            cells: ["Delta áp không được", "`STATE_DELTA` không khớp state hiện có.", "Bỏ cả patch, giữ state cũ, chờ snapshot."],
            why: "Client không được giữ kết quả áp dở và phải báo lỗi đủ rõ để chẩn đoán; producer biết có lệch, hoặc không loại trừ được khả năng lệch, thì nên gửi lại snapshot (https://docs.ag-ui.com/spec/1.0/basic/patterns/snapshots.md).",
          },
        ],
      },
    },
    {
      title: "AG-UI đứng ở đâu",
      intro: "Trang giới thiệu của AG-UI xếp ba giao thức theo thứ mà agent kết nối tới.",
      table: {
        head: ["Giao thức", "Agent nối với", "Đọc thêm"],
        rows: [
          {
            cells: ["MCP", "Tool, workflow và nguồn dữ liệu.", "Bài MCP: hỏi lại giữa chừng và tác vụ dài."],
            why: "MCP là chuẩn mở do Anthropic khởi xướng (https://docs.ag-ui.com/introduction). Khi chính MCP server cần hỏi người dùng giữa chừng, cơ chế nằm ở bài được nêu.",
          },
          {
            cells: ["A2A", "Agent khác, để chia việc.", "Bài A2A: giao thức giữa các agent."],
            why: "A2A là chuẩn mở do Google khởi xướng (https://docs.ag-ui.com/introduction).",
          },
          ["AG-UI", "Ứng dụng mà người dùng đang dùng.", "Bài này."],
          {
            cells: ["Spec generative UI", "Không phải kết nối; chỉ mô tả component agent muốn hiển thị.", "Bài MCP Apps: UI tương tác trong chat."],
            why: "AG-UI tự nhận không phải spec generative UI mà là kết nối lúc chạy, có thể chở các spec như A2UI, MCP-UI hoặc Open-JSON-UI (https://docs.ag-ui.com/concepts/generative-ui-specs.md).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi làm",
      points: [
        {
          t: "**Chỉ proxy stream chữ của model** — UI thấy chữ nhưng không thấy tool call, state hay chỗ chờ duyệt.",
          why: "Bài LLM Apps: RAG & Serving dạy stream token qua SSE cho chatbot. Agent nhiều bước cần thêm các nhóm event về tool, state và vòng đời; tự chế từng loại cho mỗi framework làm UI dính chặt vào framework đó.",
        },
        {
          t: "**Coi `200` là thành công** — Lỗi xảy ra sau khi stream mở chỉ đến dưới dạng `RUN_ERROR`.",
          why: "Status HTTP đã gửi trước khi agent chạy, nên spec cấm client suy ra thành công chỉ từ `200` (https://docs.ag-ui.com/spec/1.0/basic/transports/http-sse.md).",
        },
        {
          t: "**Không lưu event của thread** — Reload trang thì mất lịch sử và state, vì stream đứt không vào lại được.",
          why: "AG-UI mô tả việc lưu stream event theo kiểu append-only để dựng lại lịch sử và UI sau reload hay kết nối lại. `compactEvents` gộp các đoạn chữ thành một tin và gộp chuỗi delta thành một snapshot, nên log lưu trữ gọn hơn mà kết quả không đổi (https://docs.ag-ui.com/concepts/serialization.md).",
        },
        {
          t: "**Báo lỗi khi gặp reason lạ** — Client phải chấp nhận reason của interrupt mà nó không biết.",
          why: "Spec cho phép framework thêm reason riêng, đặt tên theo dạng `<framework>:<name>`, và cấm client báo lỗi với reason lạ (https://docs.ag-ui.com/concepts/interrupts). UI vẫn hiện được `message` của interrupt như phần dự phòng chung.",
        },
      ],
    },
  ],
  tips: [
    "Khi phỏng vấn, tách ba thứ UI của agent cần: stream chữ, stream hành động như tool call và state, và điểm chờ người.",
    {
      t: "Thiết kế endpoint agent chịu được stream đứt: state và event lưu ở backend, run mới bắt đầu bằng snapshot.",
      why: "Mạng di động hay đứt, và AG-UI không nối lại stream cũ; nếu state chỉ nằm trong kết nối thì mỗi lần đứt là mất việc.",
    },
  ],
  cards: [
    [
      "Stream AG-UI đứt giữa chừng thì UI nối lại bằng `Last-Event-ID` được không?",
      "Không. AG-UI không dùng `Last-Event-ID`; UI mở run mới với `runId` mới, và agent gửi snapshot để đồng bộ lại.",
    ],
    [
      "Interrupt khác người dùng bấm dừng ở chỗ nào?",
      "Interrupt là agent đóng run để chờ người, có id để trả lời. Bấm dừng là client huỷ request, run bị cắt và không có outcome.",
    ],
    [
      "Vì sao không gửi `STATE_SNAPSHOT` mỗi khi state đổi?",
      "Snapshot gửi toàn bộ state; `STATE_DELTA` dạng JSON Patch chỉ gửi phần đổi, nhẹ hơn cho cập nhật nhỏ và dày.",
    ],
  ],
});
