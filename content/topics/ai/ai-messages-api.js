BK.topic({
  id: "ai-messages-api",
  track: "ai",
  section: "ai-claude-api",
  title: "Messages API: request, stream & lỗi",
  goal: "Gọi Messages API đúng giao thức, đọc stream và xử lý lỗi cho bền",
  needs: ["ai-claude-models"],
  tldr: {
    t: "Messages API **không giữ trạng thái**: mỗi request gửi lại cả hội thoại dạng content block. Đọc `stop_reason` để biết vì sao dừng, bật stream cho response dài, retry lỗi 429, 5xx có backoff.",
    why: "Backoff là chờ lâu dần giữa các lần thử lại. Content block là các khối nội dung có `type` riêng (text, ảnh, tool_use…) tạo nên một message. Mặc định API là stateless nên app tự giữ lịch sử và nối nguyên `content` của Claude vào `messages` trước lượt sau (https://platform.claude.com/docs/en/build-with-claude/working-with-messages#multiple-conversational-turns). `stop_reason` nằm trong response HTTP 200 thành công, còn lỗi là mã 4xx, 5xx; hai thứ này được xử lý ở hai chỗ khác nhau trong code (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons).",
  },
  story: {
    problem: "App chỉ gửi câu mới nên Claude quên ngữ cảnh; response bị cắt mà code không biết; 429 giờ cao điểm làm hỏng tính năng.",
    idea: "Coi mỗi lượt gọi như một hàm: vào là cả hội thoại, ra là content block kèm `stop_reason`; lỗi tạm thời thì retry.",
    tradeoff: "Gửi lại cả lịch sử làm input phình theo hội thoại, nên tốn token và chạm rate limit sớm nếu không cache hay cắt bớt.",
  },
  diagrams: [
    {
      src: "content/svg/ai-messages-api.svg",
      caption: "Bảy bước đánh số như mục Một lượt gọi từ đầu tới cuối: app gửi cả lịch sử, API kiểm tra rồi stream các sự kiện SSE theo thứ tự, app rẽ nhánh theo stop_reason, còn nét đứt là đường lỗi.",
      source: "https://platform.claude.com/docs/en/build-with-claude/streaming",
    },
  ],
  sections: [
    {
      title: "Một lượt gọi từ đầu tới cuối",
      intro: "Bảy bước theo đúng số trên hình, với `stream: true`. Không stream thì bước 3–6 gộp thành một response JSON chứa cùng các trường.",
      flow: true,
      points: [
        {
          t: "**Gửi cả lịch sử** — app POST tới `/v1/messages` với `model`, `max_tokens` và `messages` chứa mọi lượt trước đó.",
          why: "Ba trường này bắt buộc; `system` là tuỳ chọn và nằm ở cấp ngoài cùng của request, cạnh `messages` (https://platform.claude.com/docs/en/api/messages/create). Các lượt `user` hoặc `assistant` đứng liền nhau bị gộp thành một lượt. Header gồm `x-api-key`, `anthropic-version` và `content-type` như ví dụ curl trong tài liệu (https://platform.claude.com/docs/en/build-with-claude/working-with-messages). Tính năng message threads (beta) cho API giữ hội thoại trong thời gian ngắn, nhưng app vẫn phải lưu bản đầy đủ.",
        },
        {
          t: "**API kiểm tra trước khi chạy** — sai key, vượt rate limit hoặc request hỏng thì API trả lỗi HTTP thay vì response.",
          why: "Lỗi lúc này có mã 4xx hoặc 5xx và body JSON gồm `error.type`, `error.message` cùng `request_id` (https://platform.claude.com/docs/en/api/errors). Rate limit đo theo số request mỗi phút (RPM), input token mỗi phút (ITPM) và output token mỗi phút (OTPM) cho từng nhóm model. API dùng thuật toán token bucket nên dung lượng hồi dần liên tục chứ không reset theo từng phút (https://platform.claude.com/docs/en/api/rate-limits).",
        },
        {
          t: "**`message_start` mở stream** — sự kiện đầu tiên mang một Message có `content` rỗng và `usage` của phần input.",
          why: "Stream dùng SSE (Server-Sent Events): server đẩy từng sự kiện qua một kết nối HTTP giữ mở. Mỗi sự kiện SSE có tên (ví dụ `event: message_stop`) và JSON mang cùng `type` (https://platform.claude.com/docs/en/build-with-claude/streaming#event-types). Sự kiện `ping` có thể chen vào bất cứ lúc nào. Tài liệu báo trước rằng sau này có thể có thêm loại sự kiện mới, nên code phải bỏ qua loại lạ thay vì báo lỗi.",
        },
        {
          t: "**Từng content block chảy về** — mỗi block có `content_block_start`, nhiều `content_block_delta`, rồi `content_block_stop`, đánh `index` theo vị trí.",
          why: "Delta có nhiều loại: `text_delta` cho chữ, `input_json_delta` cho input của tool, `thinking_delta` và `signature_delta` cho thinking (https://platform.claude.com/docs/en/build-with-claude/streaming#content-block-delta-types). `input_json_delta` là chuỗi JSON dở dang, nên chỉ parse sau `content_block_stop`. Một số block đến nguyên khối không có delta, như kết quả của server tool.",
        },
        {
          t: "**`message_delta` báo cách kết thúc** — sự kiện này mang `stop_reason` và `usage`; số token trong đó là số cộng dồn.",
          why: "Vì `usage` cộng dồn nên cộng các `message_delta` lại sẽ đếm trùng; hãy lấy giá trị cuối (https://platform.claude.com/docs/en/build-with-claude/streaming#event-types). Response không stream mang cùng thông tin ở trường `stop_reason` và `usage` của Message.",
        },
        {
          t: "**`message_stop` đóng stream** — chỉ khi nhận sự kiện này app mới chắc response đã trọn vẹn.",
          why: "Kết nối có thể đứt giữa chừng; ở một số SDK stream chỉ kết thúc mà không báo lỗi, nên tài liệu dặn kiểm tra đã có `message_stop` (https://platform.claude.com/docs/en/api/errors). Không cần xử lý từng sự kiện thì dùng helper gom thành Message, như `stream.get_final_message()` trong Python hay `stream.finalMessage()` trong TypeScript (https://platform.claude.com/docs/en/build-with-claude/streaming).",
        },
        {
          t: "**Rẽ nhánh rồi nối lịch sử** — xử lý theo `stop_reason`, rồi thêm nguyên `content` làm message `assistant` trước lượt `user` mới.",
          why: "`content` có thể chứa block `thinking` và `tool_use`; trong lúc tool use, các block đó phải gửi lại đúng như đã nhận (https://platform.claude.com/docs/en/build-with-claude/working-with-messages#multiple-conversational-turns). Tìm block `text` theo `type` chứ không theo vị trí, vì block thinking có thể đứng trước nó.",
        },
      ],
    },
    {
      title: "Request tối thiểu",
      intro: "Model ID trong ví dụ sẽ đổi theo thời gian; lấy ID hiện hành ở trang Models overview hoặc Models API, như bài Họ model Claude & cách chọn.",
      code: {
        lang: "bash",
        lines: [
          "curl https://api.anthropic.com/v1/messages \\",
          ["  -H \"x-api-key: $ANTHROPIC_API_KEY\" \\", "key đọc từ biến môi trường"],
          ["  -H \"anthropic-version: 2026-10-21\" \\", "phiên bản API, không phải model"],
          "  -H \"content-type: application/json\" \\",
          "  -d '{",
          ["    \"model\": \"claude-opus-5-5\",", "đổi theo model hiện hành"],
          ["    \"max_tokens\": 1024,", "trần output; token thinking cũng tính vào"],
          "    \"system\": \"Trả lời ngắn gọn.\",",
          "    \"messages\": [",
          "      {\"role\": \"user\", \"content\": \"Xin chào\"},",
          ["      {\"role\": \"assistant\", \"content\": \"Chào bạn!\"},", "lượt trước, gửi lại nguyên văn"],
          ["      {\"role\": \"user\", \"content\": \"SSE là gì?\"}", "lượt mới nằm cuối"],
          "    ]",
          "  }'",
        ],
      },
      points: [
        {
          t: "**Prefill tuỳ model** — prefill là message `assistant` đặt cuối để Claude viết tiếp; chỉ Claude 4.5 trở về trước nhận, model mới hơn trả 400.",
          why: "Prefill từng dùng để ép response mở đầu theo định dạng cố định (https://platform.claude.com/docs/en/build-with-claude/working-with-messages#putting-words-in-claudes-mouth). Thay thế được khuyên dùng là structured outputs khi cần JSON theo schema, xem bài Structured output & JSON schema. Muốn định dạng khác thì mô tả trong system prompt, rồi tự kiểm tra text trong code vì system prompt không đảm bảo cách mở đầu.",
        },
        {
          t: "**Bỏ tham số lấy mẫu** — `temperature`, `top_p`, `top_k` không được hỗ trợ từ Claude 4.7 trở đi; hãy điều khiển bằng prompt.",
          why: "Trên các model đó, đặt giá trị khác mặc định trả lỗi 400; với API version `2026-10-21` thì bất kỳ giá trị nào cũng lỗi (https://platform.claude.com/docs/en/build-with-claude/working-with-messages#basic-request-and-response). Code cũ thường hỏng đúng chỗ này khi chuyển sang model mới, nên hãy xoá hẳn các trường đó khỏi payload.",
        },
      ],
    },
    {
      title: "Response trả về",
      intro: "Response không stream là một Message; khi stream, SDK gom các sự kiện thành đúng object này.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"id\": \"msg_018gCsTGsXkYJVqYPxTgDHBU\",",
          "  \"type\": \"message\",",
          ["  \"role\": \"assistant\",", "luôn là assistant"],
          ["  \"content\": [{\"type\": \"text\", \"text\": \"SSE là...\"}],", "luôn là mảng block"],
          ["  \"stop_reason\": \"end_turn\",", "đọc trước khi dùng output"],
          ["  \"stop_sequence\": null,", "chuỗi dừng đã khớp, nếu có"],
          ["  \"usage\": {\"input_tokens\": 30, \"output_tokens\": 309}", "token đã dùng cho lượt này"],
          "}",
        ],
      },
    },
    {
      title: "Content block hay gặp",
      intro: "Trong request, `content` là chuỗi hoặc mảng block; trong response nó luôn là mảng block. Mỗi loại có bài riêng đi sâu.",
      table: {
        head: ["Block", "Ai tạo ra", "Dùng để"],
        rows: [
          ["`text`", "Cả người dùng lẫn Claude đều tạo.", "Chữ thường; một response có thể có nhiều block text."],
          {
            cells: ["`image`, `document`", "App gửi kèm trong lượt user.", "Đưa ảnh và PDF cho Claude đọc."],
            why: "Nguồn ảnh có thể là `base64`, `url` hoặc `file` từ Files API; định dạng ảnh hỗ trợ là JPEG, PNG, GIF, WebP (https://platform.claude.com/docs/en/build-with-claude/working-with-messages#vision). Giới hạn và citations nằm ở bài File, PDF, ảnh & citations.",
          },
          {
            cells: ["`tool_use`", "Claude tạo khi muốn gọi tool.", "Chứa tên tool và `input` dạng object."],
            why: "Response có block này thì `stop_reason` là `tool_use`; app chạy tool rồi trả `tool_result` ở lượt user kế tiếp. Cách định nghĩa tool, `tool_choice` và gọi nhiều tool một lượt nằm ở bài Tool use & thiết kế tool.",
          },
          ["`tool_result`", "App gửi lại sau khi chạy tool.", "Trả kết quả tool về cho Claude, khớp theo ID."],
          {
            cells: ["`thinking`", "Claude tạo khi thinking đang bật.", "Chứa suy luận trước câu trả lời, kèm chữ ký."],
            why: "Token thinking tính như output và tính vào `max_tokens` (https://platform.claude.com/docs/en/build-with-claude/working-with-messages#alternatives-to-a-prefill). Khi bật, khi nào giữ block thinking và cách điều chỉnh effort nằm ở bài Thinking & effort.",
          },
        ],
      },
    },
    {
      title: "stop_reason: vì sao dừng và làm gì tiếp",
      intro: "`stop_reason` nằm trong response thành công, nên kiểm tra nó sau mọi lần gọi chứ không chỉ khi có lỗi.",
      table: {
        head: ["Giá trị", "Nghĩa là", "App làm gì"],
        rows: [
          ["`end_turn`", "Claude trả lời xong một cách tự nhiên.", "Dùng response như bình thường."],
          {
            cells: ["`max_tokens`", "Output chạm trần `max_tokens` bạn đặt.", "Tăng `max_tokens` hoặc gọi tiếp; đánh dấu output bị cắt."],
            why: "Nếu response bị cắt giữa một block `tool_use` thì input của tool không dùng được; gửi lại với `max_tokens` cao hơn (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons). Response có thể không có block `text` nào nếu thinking dùng hết trần.",
          },
          ["`stop_sequence`", "Claude sinh ra một chuỗi trong `stop_sequences`.", "Đọc trường `stop_sequence` để biết chuỗi nào khớp."],
          {
            cells: ["`tool_use`", "Claude muốn gọi một hoặc nhiều tool.", "Chạy tool, gửi `tool_result` về ở lượt sau."],
            why: "Tài liệu dặn không thêm chữ sau các block `tool_result`, vì việc đó có thể khiến Claude trả về `end_turn` rỗng (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons). Vòng lặp tool đầy đủ nằm ở bài Tool use & thiết kế tool.",
          },
          {
            cells: ["`pause_turn`", "Vòng lặp server tool chạm giới hạn số vòng.", "Gửi nguyên `content` làm message assistant để chạy tiếp."],
            why: "Gửi lại với cùng `tools` và không thêm message user; nếu response có `container` thì gửi kèm ID của nó (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons). Server tool như web search do API tự chạy, khác client tool do app chạy.",
          },
          {
            cells: ["`refusal`", "Claude từ chối trả lời, nhưng HTTP vẫn là 200.", "Đọc `stop_details`, có thể thử lại bằng model khác."],
            why: "`stop_details` cho biết nhóm chính sách đã kích hoạt; riêng loại `reasoning_extraction` thì phải sửa prompt chứ đổi model không giúp gì (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons). Vì là HTTP 200, khối try/catch quanh lời gọi sẽ không bắt được trường hợp này.",
          },
          {
            cells: ["`model_context_window_exceeded`", "Response lấp đầy context window của model.", "Coi output là bị cắt, giống trường hợp `max_tokens`."],
            why: "Giá trị này cho biết giới hạn là context window chứ không phải trần bạn đặt (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons). Cắt, tóm tắt hay dọn lịch sử để không chạm trần nằm ở bài Quản lý context cho agent tự viết.",
          },
        ],
      },
    },
    {
      title: "Mã lỗi HTTP: sửa, chờ hay retry",
      intro: "Lỗi 4xx thường do request sai, gửi lại y nguyên chỉ lặp lại lỗi; 429 và 5xx là lỗi tạm thời, retry được nhưng có giới hạn.",
      table: {
        head: ["Mã", "error.type", "Nên làm gì"],
        rows: [
          {
            cells: ["400", "`invalid_request_error`", "Sửa định dạng hoặc nội dung request rồi mới gửi lại."],
            why: "API cũng trả 400 khi usage chạm spend limit do chính bạn đặt cho tổ chức hoặc workspace (https://platform.claude.com/docs/en/api/errors). Message lỗi nói rõ nguyên nhân, nên log nguyên văn thay vì chỉ log mã.",
          },
          ["401", "`authentication_error`", "Kiểm tra API key: sai định dạng, bị thu hồi hay hết hạn."],
          ["403", "`permission_error`", "Key thiếu quyền với tài nguyên; xem lại quyền của workspace."],
          ["404", "`not_found_error`", "Sửa đường dẫn endpoint hoặc ID tài nguyên trong URL."],
          {
            cells: ["413", "`request_too_large`", "Request vượt giới hạn byte của endpoint; cắt bớt input."],
            why: "Giới hạn là 128 MB cho Messages API và Token Counting API, 256 MB cho Batch API (https://platform.claude.com/docs/en/api/errors#request-size-limits). Cách đưa file lớn vào request nằm ở bài File, PDF, ảnh & citations.",
          },
          {
            cells: ["429", "`rate_limit_error`", "Chờ đúng `retry-after` rồi retry; thiếu header này thì kiểm tra spend cap."],
            why: "Spend cap là trần chi tiêu hằng tháng của usage tier. 429 do chạm spend cap không có `retry-after` và hỏng tới khi quyền truy cập mở lại; `error.details.error_code` là `enforced_spend_limit_reached` (https://platform.claude.com/docs/en/api/rate-limits#reaching-your-spend-cap). 429 do ramp limit mang mã `ramp_limit_exceeded`. Phân biệt bằng mã này, đừng so khớp chuỗi message.",
          },
          ["500", "`api_error`", "Lỗi phía Anthropic; retry trừ khi header `x-should-retry` là `false`."],
          {
            cells: ["504", "`timeout_error`", "Request xử lý quá lâu; việc dài nên chuyển sang stream."],
            why: "`timeout_error` cũng có thể đi kèm mã khác, ví dụ 500 khi request chạm giới hạn thời gian của server trước khi response bắt đầu (https://platform.claude.com/docs/en/api/errors). Vì vậy code nên xét cả `error.type` chứ không chỉ mã HTTP.",
          },
          {
            cells: ["529", "`overloaded_error`", "API tạm quá tải chung; retry có backoff và giới hạn số lần."],
            why: "529 là quá tải phía API chứ không phải bạn vượt hạn mức; một 503 mang `overloaded_error` được tính là 5xx (https://platform.claude.com/docs/en/api/errors). Cách chuyển sang provider hoặc model dự phòng khi quá tải kéo dài nằm ở bài LLM Gateway: routing, fallback, quota.",
          },
        ],
      },
    },
    {
      title: "Gọi cho bền: retry, rate limit, request dài",
      points: [
        {
          t: "**SDK đã retry sẵn** — mặc định SDK thử lại tối đa hai lần, có backoff, và tôn trọng header `x-should-retry`, `retry-after`.",
          why: "Không có `x-should-retry` thì SDK retry lỗi kết nối, timeout, các mã 408, 409, 429 và từ 500 trở lên; thiếu `retry-after` thì dùng exponential backoff từ 0,5 tới 8 giây (https://platform.claude.com/docs/en/api/errors#retries). Đổi số lần bằng `max_retries`, đặt 0 để tắt. Tự gọi HTTP thì phải tự làm đủ các việc đó; lý thuyết backoff và jitter ở bài Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "**Lỗi giữa stream không tự retry** — stream đã trả HTTP 200 nên lỗi đến dưới dạng sự kiện `error`, và SDK không thử lại.",
          why: "Ví dụ trong tài liệu là `overloaded_error` gửi giữa stream lúc tải cao (https://platform.claude.com/docs/en/build-with-claude/streaming#error-events). Từ Claude 4.6, cách khôi phục là gửi message user chứa phần đã nhận kèm lời dặn viết tiếp; Claude 4.5 trở về trước thì đặt phần đó vào message assistant. Block `tool_use` và `thinking` không khôi phục dở được, chỉ nối tiếp từ block text gần nhất (https://platform.claude.com/docs/en/build-with-claude/streaming#error-recovery).",
        },
        {
          t: "**Đọc header rate limit** — response có `anthropic-ratelimit-*` cho số request, input token, output token còn lại và lúc hồi đầy.",
          why: "Giới hạn input (ITPM) chỉ tính token chưa cache; token đọc từ cache không bị tính, nên cache tốt là cách tăng thông lượng (https://platform.claude.com/docs/en/api/rate-limits#cache-aware-itpm). OTPM tính token thật sự sinh ra, nên đặt `max_tokens` cao không làm tốn hạn mức. Cách đặt cache nằm ở bài Prompt caching, batch & chi phí.",
        },
        {
          t: "**Tăng tải từ từ** — traffic tăng vọt có thể gặp 429 do ramp limit dù chưa chạm rate limit.",
          why: "Ramp limit bằng mức dùng cao nhất gần đây cộng một bước, và chỉ nhích lên khi bạn dùng thành công (https://platform.claude.com/docs/en/api/rate-limits#ramp-limits). Khi gặp nó, hãy chờ theo `retry-after`, giữ tải ở mức đang chạy ổn, rồi tăng tối đa một bước mỗi phút. Job định kỳ nên khởi động chậm và rải đều request thay vì bắn cùng lúc.",
        },
        {
          t: "**Việc dài thì stream** — request có thể vượt 10 phút thì bật stream hoặc dùng Message Batches thay vì chờ một response.",
          why: "Một số mạng cắt kết nối im lặng lâu, làm request hỏng mà không nhận được response (https://platform.claude.com/docs/en/api/errors#long-requests). SDK từ chối request không stream nếu ước tính vượt timeout 10 phút, và tự bật TCP keep-alive. Stream SSE tới trình duyệt người dùng là chuyện khác, nằm ở bài LLM Apps: RAG & Serving.",
        },
        {
          t: "**Đếm token trước khi gửi** — endpoint `/v1/messages/count_tokens` nhận cùng input như Messages API và trả `input_tokens` ước lượng.",
          why: "Con số là ước lượng và đếm theo tokenizer của `model` truyền vào; model khác nhau có thể cho số khác cho cùng một văn bản, nên đếm lại khi đổi model (https://platform.claude.com/docs/en/build-with-claude/token-counting). Endpoint này không nhận server tool, MCP connector hay ảnh, PDF dạng `url` hoặc `file`. Nó có rate limit riêng, tách khỏi việc tạo message.",
        },
        {
          t: "**Ghi lại request-id** — mọi response có header `request-id`; lưu nó vào log để tra cứu và gửi kèm khi báo lỗi cho support.",
          why: "Cùng ID đó xuất hiện ở trường `request_id` của body lỗi; Python và TypeScript SDK đưa ra qua thuộc tính `_request_id` (https://platform.claude.com/docs/en/api/errors#request-id). Trường `usage.service_tier` cho biết tier được gán; service tier nay là cơ chế cũ và Priority Tier không còn bán mới (https://platform.claude.com/docs/en/api/service-tiers).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Kiểm tra `stop_reason` trước khi dùng output: `max_tokens` và `refusal` đều trả HTTP 200 nên try/catch không bắt được.",
      why: "Tài liệu tách rõ hai đường: `stop_reason` thuộc response thành công, lỗi thuộc mã 4xx, 5xx (https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons). Bỏ qua nó thì câu trả lời bị cắt hoặc bị từ chối vẫn được hiển thị như kết quả bình thường.",
    },
    {
      t: "Giới hạn số lần retry và log `request-id`: 429 do spend cap thì retry bao nhiêu cũng hỏng.",
      why: "Spend cap 429 không có `retry-after` và kéo dài tới khi quyền truy cập mở lại, kể cả retry tự động của SDK (https://platform.claude.com/docs/en/api/rate-limits#reaching-your-spend-cap). Vì vậy vòng retry không giới hạn chỉ treo request mà không bao giờ thành công.",
    },
  ],
  cards: [
    ["Vì sao lượt thứ hai phải gửi lại câu hỏi đầu tiên?", "Messages API mặc định stateless: server không nhớ lượt trước, nên `messages` phải chứa cả lịch sử, kể cả `content` của assistant giữ nguyên văn."],
    ["Stream trả HTTP 200 nhưng chữ dừng giữa câu; kiểm tra gì?", "Xem có sự kiện `error` hay thiếu `message_stop` không, rồi đọc `stop_reason` trong `message_delta`; `max_tokens` nghĩa là output chạm trần."],
    ["429 không kèm `retry-after` thường nghĩa là gì?", "Tổ chức đã chạm spend cap của tier: `error.details.error_code` là `enforced_spend_limit_reached`, retry sẽ hỏng tới khi quyền truy cập mở lại."],
  ],
});
