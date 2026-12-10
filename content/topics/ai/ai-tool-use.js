BK.topic({
  id: "ai-tool-use",
  track: "ai",
  section: "ai-claude-api",
  title: "Tool use & thiết kế tool",
  goal: "Khai báo và thiết kế tool để Claude gọi đúng, trả tool_result đúng định dạng",
  needs: ["ai-messages-api", "llm-agent-tool-use"],
  tldr: {
    t: "**Tool use** là hợp đồng: bạn khai báo `name`, `description`, `input_schema`, Claude trả khối `tool_use`. **Client tool** do app chạy, **server tool** do Anthropic chạy. Mô tả tool quyết định Claude gọi đúng hay sai.",
    why: "Claude chỉ thấy định nghĩa tool chứ không thấy code; nó gọi tool khi yêu cầu khớp năng lực được mô tả và câu trả lời chưa có sẵn trong context (https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview). Tài liệu gọi mô tả chi tiết là yếu tố quan trọng nhất cho hiệu quả tool (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
  },
  story: {
    problem: "Agent có `search_orders` và `get_order` mô tả một dòng; Claude chọn nhầm tool, đoán tham số, rồi đọc kết quả hàng nghìn dòng.",
    idea: "Coi tool như API mà người dùng là model: mô tả kỹ, schema chặt, kết quả gọn, lỗi nói rõ cách sửa.",
    tradeoff: "Mỗi định nghĩa tool tốn input token ở mọi request, nên nhiều tool và mô tả dài cần gộp tool hoặc tool search.",
  },
  diagrams: [
    {
      src: "content/svg/ai-tool-use.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một lượt tool use qua Messages API\": gửi tools, Claude chọn, server tool chạy tại chỗ, app chạy client tool, gom tool_result, gửi lại cùng tools.",
      source: "https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview",
    },
  ],
  sections: [
    {
      title: "Một lượt tool use qua Messages API",
      intro: "Sáu bước khớp với sơ đồ, nhìn từ request và response. Kiểm quyền, giới hạn bước và người duyệt nằm ở bài LLM Agent: tool use và vòng lặp.",
      flow: true,
      points: [
        {
          t: "**Gửi tools và tool_choice** — request mang mảng `tools`, tham số `tool_choice` và lịch sử `messages`.",
          why: "Khi có `tools`, API tự dựng một system prompt riêng từ định nghĩa tool, cấu hình tool và system prompt của bạn (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Vì vậy tên, mô tả và schema của mọi tool đều tính vào input token ở mỗi request (https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview).",
        },
        {
          t: "**Claude chọn cách đáp** — với `auto`, Claude tự quyết trả lời thẳng hay trả một hoặc nhiều khối `tool_use`.",
          why: "Mỗi khối `tool_use` có `id`, `name` và `input` theo schema, thường kèm một khối text nói Claude sắp làm gì (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Câu trong system prompt như \"Use the tools to investigate before responding.\" làm Claude gọi tool nhiều hơn. Khi thiếu tham số bắt buộc, model mạnh thường hỏi lại, model khác có thể tự đoán giá trị (https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview).",
        },
        {
          t: "**Server tool chạy tại chỗ** — API tự chạy server tool và trả `server_tool_use` cùng khối kết quả trong chính response đó.",
          why: "Khối `server_tool_use` có id dạng `srvtoolu_` và app không trả `tool_result` cho nó. Turn chạy lâu có thể dừng với `stop_reason: \"pause_turn\"`: gửi lại nguyên response làm assistant message, giữ cùng `tools` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). Nếu Claude gọi server tool cùng lúc với client tool, server tool chờ tới request sau mới chạy.",
        },
        {
          t: "**App chạy client tool** — response dừng với `stop_reason: \"tool_use\"`; app chạy từng khối theo `name` và `input`.",
          why: "Request tiếp giữ các message cũ và thêm nguyên `content` của response làm assistant message, không sửa gì (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). API không quy định thứ tự chạy: app có thể chạy các khối song song hoặc lần lượt (https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use).",
        },
        {
          t: "**Gom mọi tool_result** — một user message chứa đúng một `tool_result` cho mỗi `tool_use`, đứng trước mọi text.",
          why: "Message này phải nằm ngay sau assistant message có `tool_use`; text đứng trước kết quả gây lỗi 400 (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Tách kết quả ra nhiều user message là lỗi hay gặp nhất, vì nó \"dạy\" Claude bớt gọi song song (https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use). `content` có thể là chuỗi hoặc các khối text, image, document.",
        },
        {
          t: "**Gửi lại cùng tools** — request tiếp giữ nguyên mảng `tools`; Claude gọi thêm tool hoặc trả lời và dừng với `end_turn`.",
          why: "Tài liệu yêu cầu gửi cùng `tools` như request đầu; nếu `stop_reason` vẫn là `tool_use` thì lặp lại các bước (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Bỏ mất một server tool đang chờ chạy thì request lỗi 400 (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools).",
        },
      ],
    },
    {
      title: "Request có một tool",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"MODEL_ID\",", "id model đổi theo thời gian, tra ở Models API"],
          "  \"max_tokens\": 1024,",
          ["  \"tool_choice\": {\"type\": \"auto\"},", "mặc định khi có tools"],
          "  \"tools\": [{",
          ["    \"name\": \"orders_get_status\",", "tiền tố theo dịch vụ"],
          ["    \"description\": \"Tra trạng thái giao hàng của một đơn theo mã đơn. Dùng khi khách hỏi đơn đang ở đâu. Không trả thông tin thanh toán.\",", "làm gì, khi nào dùng, giới hạn"],
          "    \"input_schema\": {",
          "      \"type\": \"object\",",
          "      \"properties\": {",
          "        \"order_id\": {\"type\": \"string\", \"description\": \"Mã đơn, ví dụ ORD-123456\"}",
          "      },",
          "      \"required\": [\"order_id\"]",
          "    }",
          "  }],",
          "  \"messages\": [{\"role\": \"user\", \"content\": \"Đơn ORD-123456 tới đâu rồi?\"}]",
          "}",
        ],
      },
      points: [
        {
          t: "Request này gửi tới `POST /v1/messages`; header và cách gọi qua SDK xem bài Messages API: request, stream & lỗi.",
          why: "Định nghĩa tool gồm `name` khớp `^[a-zA-Z0-9_-]{1,128}$`, `description` và `input_schema` là một JSON Schema (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Tên model đổi theo thời gian, nên lấy id hiện hành từ Models API hoặc trang https://platform.claude.com/docs/en/models/overview thay vì chép cứng.",
        },
      ],
    },
    {
      title: "Các trường của một định nghĩa tool",
      table: {
        head: ["Trường", "Dùng để", "Lưu ý"],
        rows: [
          {
            cells: ["`name`", "Định danh tool trong `tool_use`; app dựa vào nó để chọn hàm cần chạy.", "Chỉ gồm chữ, số, `_`, `-`; tối đa 128 ký tự."],
            why: "Regex chính thức là `^[a-zA-Z0-9_-]{1,128}$` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Claude dùng đúng chuỗi này trong trường `name` của `tool_use`, nên app tra theo nó để gọi hàm tương ứng (dispatch).",
          },
          {
            cells: ["`description`", "Nói tool làm gì, khi nào dùng và khi nào không.", "Viết ít nhất 3–4 câu; tool phức tạp viết dài hơn."],
            why: "Tài liệu khuyên mô tả cả ý nghĩa từng tham số và giới hạn, ví dụ tool không trả loại thông tin nào (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
          },
          {
            cells: ["`input_schema`", "JSON Schema của tham số, kèm `description` và `enum`.", "Trường bắt buộc khai trong `required`."],
            why: "`enum` thu hẹp giá trị hợp lệ, ví dụ `celsius` hoặc `fahrenheit`, nên model ít đoán sai định dạng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
          },
          {
            cells: ["`input_examples`", "Vài input mẫu cho tool có object lồng hoặc định dạng khó.", "Mỗi mẫu phải hợp lệ theo schema và tốn thêm token."],
            why: "Mẫu sai schema thường bị API trả 400; mỗi mẫu tốn khoảng 100 token nếu phẳng, khoảng 200 nếu lồng nhau (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
          },
          {
            cells: ["`strict`", "Bắt input của `tool_use` luôn khớp schema.", "Chi tiết ở bài Structured output & JSON schema."],
            why: "Với `strict: true`, input luôn khớp schema nên không còn thiếu tham số hay sai kiểu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls).",
          },
          {
            cells: ["`defer_loading`", "Giữ tool ngoài context cho tới khi tool search tìm thấy.", "Bản thân tool search không bao giờ được defer."],
            why: "Tool có `defer_loading: true` không được đồng thời mang `cache_control`, nếu không API trả 400; đặt cache breakpoint lên tool không defer (https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool).",
          },
          {
            cells: ["`allowed_callers`", "Cho phép gọi tool trực tiếp, từ code execution, hoặc cả hai.", "Mặc định là `[\"direct\"]`."],
            why: "Thêm phiên bản code execution vào danh sách là cách bật programmatic tool calling cho tool đó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling).",
          },
        ],
      },
    },
    {
      title: "Ai chạy tool",
      intro: "Tool khác nhau chủ yếu ở chỗ code chạy ở đâu. Điều đó quyết định app phải gửi lại gì.",
      table: {
        head: ["Loại", "Ví dụ", "Ai chạy", "App phải làm"],
        rows: [
          {
            cells: ["Tool tự định nghĩa", "`orders_get_status`, API nội bộ.", "App của bạn.", "Chạy rồi gửi `tool_result`."],
            why: "Bạn viết schema và mô tả, app chạy từng lời gọi (https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview).",
          },
          {
            cells: ["Client tool có schema của Anthropic", "Bash, text editor, memory, computer use.", "App của bạn.", "Khai báo bằng `type` có ngày, rồi chạy như tool thường."],
            why: "Anthropic công bố schema và đã huấn luyện Claude trên schema đó, nhưng app vẫn chạy và trả `tool_result` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/overview).",
          },
          {
            cells: ["Server tool", "Web search, web fetch, code execution, tool search.", "Hạ tầng của Anthropic.", "Không gửi `tool_result`; gặp `pause_turn` thì gửi lại response."],
            why: "Server tool chạy trong một vòng lặp phía server; lỗi của nó nằm trong khối kết quả chứ app không gửi `is_error` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools). MCP connector cũng nằm nhóm này: API tự nối tới MCP server từ xa mà không cần MCP client riêng (https://platform.claude.com/docs/en/agents-and-tools/mcp-connector).",
          },
        ],
      },
    },
    {
      title: "tool_choice: để Claude chọn hay ép gọi",
      table: {
        head: ["Giá trị", "Claude làm gì", "Lưu ý"],
        rows: [
          {
            cells: ["`auto`", "Tự chọn gọi tool hay trả lời thẳng.", "Mặc định khi có `tools`."],
            why: "Muốn Claude giải thích rồi mới gọi một tool cụ thể thì giữ `auto` và nói rõ trong user message, ví dụ \"dùng tool get_weather\" (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
          },
          {
            cells: ["`any`", "Phải gọi một trong các tool, không trả lời thẳng.", "Response bắt đầu ngay bằng `tool_use`, không có text hay thinking trước."],
            why: "Với `any` và `tool`, API buộc response mở đầu bằng lời gọi tool nên Claude bỏ qua bước thinking (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Kết hợp `any` với `strict: true` thì vừa chắc có lời gọi vừa chắc input đúng schema.",
          },
          {
            cells: ["`tool`", "Phải gọi đúng tool có `name` chỉ định.", "Cùng giới hạn với `any`."],
            why: "Extended thinking bật thủ công (`thinking: {type: \"enabled\"}`) không nhận `any` và `tool`. Một số model mới nhất trả 400 cho cả hai; tài liệu khuyên dùng `auto` kèm strict tool use. Danh sách model đổi theo thời gian, nên tra mục Forcing tool use trên https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools.",
          },
          {
            cells: ["`none`", "Không gọi tool nào.", "Mặc định khi request không có `tools`."],
            why: "Đổi `tool_choice` giữa các request làm mất cache của phần messages, còn định nghĩa tool và system prompt vẫn giữ cache (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
          },
        ],
      },
    },
    {
      title: "Gọi song song và báo lỗi",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"type\": \"tool_result\",",
          "  \"tool_use_id\": \"toolu_01A09q90qw90lq917835lq9\",",
          ["  \"is_error\": true,", "báo cho Claude biết lời gọi hỏng"],
          ["  \"content\": \"{\\\"error\\\": \\\"order_not_found\\\", \\\"retryable\\\": false, \\\"hint\\\": \\\"Hỏi lại khách mã đơn dạng ORD-123456\\\"}\"", "loại lỗi, có thử lại được không, nên làm gì"],
          "}",
        ],
      },
      points: [
        {
          t: "**Song song là mặc định** — Claude có thể trả nhiều `tool_use` trong một response khi các việc độc lập nhau.",
          why: "Từ Claude 4, model tự gọi song song khi request có lợi; câu trong system prompt như \"invoke all relevant tools simultaneously\" tăng khả năng đó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use).",
        },
        {
          t: "**Tắt song song** — đặt `disable_parallel_tool_use: true` bên trong `tool_choice`, không phải ở cấp request.",
          why: "Với `auto`, Claude gọi tối đa một tool mỗi response; với `any` hoặc `tool`, đúng một tool (https://platform.claude.com/docs/en/agents-and-tools/tool-use/parallel-tool-use). Bài này gợi ý tắt khi các tool phụ thuộc thứ tự, ví dụ tool sau cần id do tool trước tạo.",
        },
        {
          t: "**Lỗi khi chạy** — trả `tool_result` có `is_error: true` và thông báo nói sai gì, nên thử gì tiếp.",
          why: "Claude đọc lỗi rồi có thể gọi lại tool bằng khối `tool_use` mới, hoặc báo người dùng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Thông báo kiểu \"Rate limit exceeded. Retry after 60 seconds.\" giúp Claude không phải đoán; chuỗi \"failed\" thì không.",
        },
        {
          t: "**Lỗi có cấu trúc** — đặt loại lỗi, cờ có thử lại được không và gợi ý sửa vào `content` của kết quả lỗi.",
          why: "Đây là khuyến nghị thiết kế của bài này, dựa trên lời khuyên nói rõ chuyện gì xảy ra và nên thử gì (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Cờ `retryable: false` cho Claude biết gọi lại vô ích, nên nó hỏi người dùng thay vì lặp. Tên trường do bạn tự đặt, API không quy định.",
        },
        {
          t: "**Gọi sai schema** — thiếu tham số bắt buộc thường do mô tả chưa đủ; sửa mô tả hoặc bật `strict`.",
          why: "Trong lúc phát triển, tài liệu khuyên thử lại với `description` chi tiết hơn; khi đang chạy vẫn có thể trả `is_error` để Claude gọi lại với đủ tham số (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls).",
        },
        {
          t: "**Lỗi của server tool** — lỗi nằm trong khối kết quả do API trả; app không gửi `is_error` cho server tool.",
          why: "Ví dụ web search gặp sự cố mạng thì mã lỗi nằm trong khối kết quả, và Claude thường đổi cách làm hoặc giải thích cho người dùng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls).",
        },
      ],
    },
    {
      title: "Thiết kế tool cho model đọc",
      intro: "Người dùng tool là model, và mọi định nghĩa lẫn kết quả đều chiếm context. Phía server MCP có thêm luật riêng ở bài MCP Server: tool cho agent.",
      points: [
        {
          t: "**Mô tả quan trọng nhất** — nói tool làm gì, khi nào dùng, khi nào không, từng tham số nghĩa gì.",
          why: "Tài liệu so sánh mô tả tốt (nói rõ sàn giao dịch, đơn vị tiền, khi nào dùng, không trả gì) với mô tả một câu khiến Claude phải đoán (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Hai tool giống nhau càng cần câu \"dùng tool này khi…, không dùng khi…\".",
        },
        {
          t: "**Gộp theo việc, không theo endpoint** — một tool làm trọn một việc thay vì bọc từng API riêng lẻ.",
          why: "Tài liệu gợi ý gộp `create_pr`, `review_pr`, `merge_pr` thành một tool có tham số `action`, vì ít tool hơn thì bớt nhầm lẫn khi chọn (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Anthropic cũng gợi ý `schedule_event` tự tìm giờ trống rồi đặt lịch, thay cho hai tool liệt kê và tạo (https://www.anthropic.com/engineering/writing-tools-for-agents).",
        },
        {
          t: "**Tên có tiền tố rõ nghĩa** — đặt `github_list_prs`, `slack_send_message`; dùng `user_id` thay vì `user`.",
          why: "Tiền tố theo dịch vụ giúp chọn đúng khi thư viện tool lớn dần, nhất là khi dùng tool search (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Ví dụ `user_id` lấy từ https://www.anthropic.com/engineering/writing-tools-for-agents.",
        },
        {
          t: "**Trả ít mà đủ** — chỉ trả trường cần cho bước sau; ưu tiên tên dễ đọc, kèm id ổn định khi cần gọi tiếp.",
          why: "Tài liệu khuyên dùng định danh có nghĩa và ổn định thay vì tham chiếu nội bộ mờ (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools). Anthropic thấy tên dễ đọc làm Claude ít bịa (hallucination) hơn so với UUID, và gợi ý tham số `response_format` để chọn `concise` hoặc `detailed` (https://www.anthropic.com/engineering/writing-tools-for-agents).",
        },
        {
          t: "**Pagination và cắt bớt** — mặc định trả ít; khi cắt thì nói cách thu hẹp truy vấn.",
          why: "Anthropic khuyên dùng pagination, lọc, chọn khoảng hoặc cắt bớt, và cho biết Claude Code mặc định giới hạn mỗi tool response ở 25.000 token (https://www.anthropic.com/engineering/writing-tools-for-agents). Kết quả thừa đẩy phần quan trọng ra khỏi context; quản lý context dài xem bài Quản lý context cho agent tự viết.",
        },
        {
          t: "**Không xin chuỗi suy luận** — tham số kiểu \"vì sao gọi\" chỉ nên xin một câu giải thích ngắn hoặc bằng chứng.",
          why: "Tham số đòi model viết suy nghĩ từng bước có thể khiến Claude từ chối trả lời (refusal) loại `reasoning_extraction`; suy luận nên để trong khối thinking (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
        },
        {
          t: "**Đo bằng eval** — chạy bộ task thật, đọc transcript, sửa mô tả rồi đo lại trên một tập test giữ riêng.",
          why: "Anthropic dùng eval dựa trên task thực tế để đo tool, và cho Claude phân tích transcript để đề xuất sửa tool, giữ một tập test riêng để tránh overfit (https://www.anthropic.com/engineering/writing-tools-for-agents). Cách dựng eval xem bài Eval cho prompt & agent Claude.",
        },
      ],
    },
    {
      title: "Khi tool và lượt gọi tăng lên",
      intro: "Theo tài liệu tool search, Claude chọn tool kém chính xác hơn khi có quá 30–50 tool. Ba cơ chế dưới đây giải quyết ba vấn đề khác nhau.",
      table: {
        head: ["Cơ chế", "Giải quyết", "Bật thế nào", "Không hợp khi"],
        rows: [
          {
            cells: ["Tool search", "Định nghĩa tool chiếm nhiều context và làm Claude chọn nhầm.", "Thêm tool search; đặt `defer_loading: true` cho tool ít dùng.", "Dưới 10 tool, hoặc tool nào cũng dùng mỗi request."],
            why: "Claude tìm theo tên, mô tả và tham số, API trả `tool_reference` (mặc định tối đa 5) rồi tự mở thành định nghĩa đầy đủ. Có hai biến thể: regex và BM25; giữ 3–5 tool hay dùng ở dạng không defer (https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-search-tool). Bạn cũng tự làm được tìm kiếm bằng embedding, chỉ cần trả `tool_reference` trong `tool_result`.",
          },
          {
            cells: ["Programmatic tool calling", "Nhiều lượt gọi và kết quả trung gian lớn tốn context.", "Thêm code execution; thêm nó vào `allowed_callers` của tool.", "Chuỗi tuần tự mà bước nào cũng cần Claude suy luận."],
            why: "Claude viết code Python gọi tool như hàm trong container; kết quả trung gian không vào context, chỉ output cuối vào (https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling). Mỗi `tool_use` có trường `caller` chỉ ra lời gọi từ code; request trả kết quả chỉ được chứa `tool_result` và phải mang id container. Tool có `strict: true` và tool qua MCP connector không gọi theo cách này được.",
          },
          {
            cells: ["Tool runner (SDK)", "Phải tự viết vòng gửi `tool_result` lặp đi lặp lại.", "Dùng helper beta của SDK, ví dụ `@beta_tool` và `tool_runner` trong Python.", "Cần người duyệt, log riêng hoặc chạy có điều kiện."],
            why: "Runner chạy tool, quản lý hội thoại và dừng khi Claude không gọi tool nữa hoặc chạm `max_iterations` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/tool-runner). Tool ném exception thì runner gửi `is_error: true` kèm thông báo lỗi, không kèm stack trace. Cần kiểm soát từng lời gọi thì quay về vòng tự viết.",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Claude chọn nhầm giữa hai tool giống nhau: sửa mô tả và tên trước, chưa vội ép `tool_choice`.",
      why: "Mô tả là yếu tố quan trọng nhất; ép tool thì Claude bỏ thinking, và một số model mới không nhận `any` hoặc `tool` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools).",
    },
    {
      t: "Tool trả hàng nghìn dòng: lọc ngay trong tool, hoặc dùng programmatic tool calling để code lọc trước khi vào context.",
      why: "Kết quả của lời gọi từ code không vào context của Claude, chỉ output cuối của script vào (https://platform.claude.com/docs/en/agents-and-tools/tool-use/programmatic-tool-calling).",
    },
  ],
  cards: [
    [
      "Server tool khác client tool ở đâu?",
      "Server tool do Anthropic chạy, kết quả nằm sẵn trong response. Client tool do app chạy rồi gửi lại `tool_result`.",
    ],
    [
      "Claude trả hai khối `tool_use` trong một response. Gửi kết quả thế nào?",
      "Một user message chứa hai `tool_result`, mỗi cái mang đúng `tool_use_id`, đặt trước mọi text.",
    ],
    [
      "`tool_choice` loại `any` khác `tool` thế nào?",
      "`any` bắt gọi một tool bất kỳ, `tool` bắt gọi đúng tool được nêu tên. Cả hai bỏ text và thinking trước lời gọi.",
    ],
  ],
});
