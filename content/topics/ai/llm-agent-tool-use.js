BK.topic({
  id: "llm-agent-tool-use",
  track: "ai",
  section: "ai-claude-api",
  title: "LLM Agent: tool use và vòng lặp",
  goal: "Thiết kế vòng lặp agent gọi tool: quyền tối thiểu, timeout, idempotency, người duyệt",
  needs: ["llm-app-architecture", "idempotency"],
  tldr: {
    t: "**Agent** là vòng lặp: model yêu cầu gọi tool, app chạy tool rồi gửi kết quả lại, lặp tới khi model dừng. Model chỉ đề xuất; **app giữ quyền**, giới hạn bước, người duyệt.",
    why: "Tool use (còn gọi là function calling) là hợp đồng: app khai báo tool và schema, model quyết định gọi tool nào, nhưng model không tự chạy gì cả (https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works). Mọi tác động thật lên hệ thống đi qua code của app, nên app là nơi đặt mọi kiểm soát.",
  },
  story: {
    problem: "Bot hỗ trợ có tool hoàn tiền với quyền admin; một email chứa lệnh ẩn khiến nó hoàn tiền sai, gửi dữ liệu ra ngoài.",
    idea: "Coi model như người gọi API không đáng tin: chỉ cấp tool cần, kiểm quyền ở hệ thống thật, việc rủi ro chờ người duyệt.",
    tradeoff: "Mỗi vòng thêm một lượt gọi model, nên chậm và tốn token hơn; thêm bước duyệt thì agent bớt tự động.",
  },
  diagrams: [
    {
      src: "content/svg/llm-agent-tool-use-loop.svg",
      caption: "Sáu bước đánh số như mục Một vòng agent: app gửi tool cho model, nhận tool_use, kiểm quyền và chờ duyệt, chạy tool có timeout, gửi tool_result, rồi lặp hoặc dừng (`search_orders`, `refund_order` chỉ là tên tool ví dụ).",
      source: "https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works",
    },
  ],
  sections: [
    {
      title: "Một vòng agent",
      intro: "Sáu bước, lặp lại cho tới khi model trả lời xong hoặc app tự chặn. Bước 3 và 4 là chỗ bạn đặt kiểm soát.",
      flow: true,
      points: [
        {
          t: "**Khai báo tool** — app gửi messages kèm danh sách tool, mỗi tool có `name`, `description` và `input_schema`.",
          why: "Model chỉ thấy schema và mô tả, không thấy code của tool (https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works). Mô tả rõ giúp model chọn đúng; tool thừa là thêm đường cho model làm sai hoặc bị lợi dụng. Cách viết mô tả, schema và số tool vừa đủ nằm ở bài Tool use & thiết kế tool; bài này chỉ giữ phần vòng lặp và kiểm soát.",
        },
        {
          t: "**Model trả `tool_use`** — response có `stop_reason: \"tool_use\"` và một hoặc nhiều khối gồm `id`, `name`, `input`.",
          why: "Một lượt có thể chứa nhiều khối `tool_use` (gọi song song). App phải trả đúng một `tool_result` cho mỗi khối, kể cả khi tool lỗi (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls).",
        },
        {
          t: "**Kiểm tra trước khi chạy** — validate input, kiểm quyền của user hiện tại, đếm bước; việc rủi ro thì dừng chờ người duyệt.",
          why: "`input` do model sinh ra nên phải kiểm như input từ client lạ. Quyền kiểm theo user đang dùng agent, không theo tài khoản dịch vụ của agent. OWASP khuyên đặt người duyệt (human-in-the-loop) cho hành động tác động lớn (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Spec MCP cũng nói nên luôn có người có thể từ chối một lần gọi tool (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Cách dựng bước dừng chờ người và chuyển cho người xử lý xem bài Escalation & người duyệt.",
        },
        {
          t: "**Chạy tool có giới hạn** — mỗi lần gọi có timeout; tool ghi kèm **idempotency key** để chạy lại không gây tác động hai lần.",
          why: "Spec MCP khuyên client đặt timeout cho tool call và ghi log để audit (https://modelcontextprotocol.io/specification/2026-07-28/server/tools). Timeout không cho biết tool đã chạy hay chưa, nên tool ghi phải chịu được chạy lại; cách làm key xem bài Idempotency.",
        },
        {
          t: "**Gửi `tool_result`** — mỗi kết quả mang `tool_use_id` của khối nó trả lời; tool lỗi thì đặt `is_error: true`.",
          why: "Các khối `tool_result` phải nằm ngay sau lượt có `tool_use` và đứng đầu message. Model đọc nội dung lỗi để quyết định gọi lại hay đổi hướng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls); cách viết lỗi có cấu trúc (loại lỗi, có thử lại được không) xem bài Tool use & thiết kế tool.",
        },
        {
          t: "**Lặp hoặc dừng** — `stop_reason` khác `tool_use` thì thoát; app cũng tự dừng khi chạm số bước hoặc ngân sách token.",
          why: "Vòng client thoát khi gặp `end_turn`, `max_tokens`, `stop_sequence` hoặc `refusal` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works). Model có thể gọi lại tool sau mỗi lỗi, nên phải giới hạn số lần thử. Anthropic khuyên đặt điều kiện dừng như số vòng tối đa (https://www.anthropic.com/engineering/building-effective-agents).",
        },
      ],
    },
    {
      title: "Vòng lặp tối giản",
      code: {
        lang: "python",
        lines: [
          ["for step in range(MAX_STEPS):", "app tự giới hạn số vòng"],
          "    resp = client.messages.create(model=M, tools=TOOLS, messages=msgs)",
          "    msgs.append({\"role\": \"assistant\", \"content\": resp.content})",
          ["    if resp.stop_reason != \"tool_use\":", "end_turn, max_tokens, refusal..."],
          "        return resp",
          "    results = []",
          "    for call in [b for b in resp.content if b.type == \"tool_use\"]:",
          ["        out, err = run_checked(call, user)", "kiểm quyền, duyệt, timeout, key"],
          "        results.append({\"type\": \"tool_result\", \"tool_use_id\": call.id,",
          "                        \"content\": out, \"is_error\": err})",
          "    msgs.append({\"role\": \"user\", \"content\": results})",
          ["raise StepLimitExceeded()", "chạm giới hạn: báo người, không lặp mãi"],
        ],
      },
      points: [
        {
          t: "Dựng theo vòng lặp mẫu trong tài liệu tool use; `run_checked` là phần kiểm soát bạn tự viết.",
          why: "Vòng lặp mẫu nằm ở https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works. `run_checked` và `StepLimitExceeded` là tên tự đặt để minh hoạ, không có trong SDK.",
        },
      ],
    },
    {
      title: "Phân loại tool theo rủi ro",
      intro: "Cùng một agent, mỗi tool cần mức kiểm soát khác nhau. App tự phân loại tool, không tin nhãn do bên khác gắn.",
      table: {
        head: ["Loại tool", "Ví dụ", "Kiểm soát tối thiểu"],
        rows: [
          {
            cells: ["Chỉ đọc", "Tìm đơn hàng, đọc tài liệu.", "Lọc theo quyền user; chạy không cần duyệt."],
            why: "Đọc không đổi trạng thái nên chạy lại vô hại, nhưng vẫn lộ dữ liệu nếu không lọc theo user.",
          },
          {
            cells: ["Ghi thêm mới", "Tạo ticket, thêm ghi chú.", "Idempotency key; rate limit."],
            why: "Model gọi lại sau timeout là tạo bản ghi trùng nếu tool không chống trùng.",
          },
          {
            cells: ["Ghi phá huỷ hoặc chuyển tiền", "Hoàn tiền, xoá dữ liệu, gửi email.", "Người duyệt; key; quyền hẹp ở hệ thống đích."],
            why: "Không hoàn tác được nên một lần sai đã đủ hỏng. OWASP gợi ý cho user xem lại và tự bấm gửi từng email do agent soạn (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/).",
          },
          {
            cells: ["Tool mở, chạm ra ngoài", "Fetch URL bất kỳ, chạy shell.", "Tránh nếu có tool hẹp hơn; chạy trong sandbox."],
            why: "OWASP khuyên dùng tool hẹp thay cho tool mở như chạy shell hay tải URL (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Kết quả của chúng là nội dung lạ, có thể chứa lệnh do kẻ tấn công cài vào.",
          },
        ],
      },
      points: [
        {
          t: "MCP có nhãn `readOnlyHint`, `destructiveHint`, `idempotentHint`, nhưng chỉ là gợi ý từ phía server tool.",
          why: "Mặc định `destructiveHint` là true và `idempotentHint` là false. Client phải coi các nhãn này là không đáng tin trừ khi server đáng tin, và không được dựa vào nhãn từ server lạ để quyết định gọi tool (https://modelcontextprotocol.io/specification/2026-07-28/schema). MCP (Model Context Protocol) là giao thức chuẩn để app kết nối tool cho model.",
        },
      ],
    },
    {
      title: "Giữ agent trong giới hạn",
      points: [
        {
          t: "**Quyền tối thiểu (least privilege)** — chỉ cấp tool, chức năng và quyền mà task cần.",
          why: "OWASP gọi lỗi này là excessive agency, với ba gốc: thừa chức năng, thừa quyền, thừa tự chủ (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Bot tóm tắt email chỉ cần quyền đọc thư; tool có thêm quyền gửi là cửa cho kẻ tấn công.",
        },
        {
          t: "**Kiểm quyền ở hệ thống đích** — API hoàn tiền tự kiểm user có được làm không, không để model quyết định.",
          why: "OWASP gọi là complete mediation (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/). Prompt có thể bị thao túng, còn kiểm quyền trong code của API thì không; gọi tool bằng danh tính của user với OAuth scope hẹp thay vì một tài khoản admin chung.",
        },
        {
          t: "**Kết quả tool không đáng tin** — trang web, email, file trả về có thể chứa lệnh nhằm đổi hành vi agent.",
          why: "Đây là indirect prompt injection (kẻ tấn công cài lệnh vào nội dung mà agent sẽ đọc), đã nói ở bài LLM Apps: RAG & Serving. Với agent, lệnh cài cắm đó có thể kích hoạt tool ghi, nên tài liệu khuyên để nội dung lạ trong `tool_result` chứ không đưa vào system prompt (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Các lớp phòng thủ chi tiết (cô lập, giới hạn mạng ra, chống jailbreak) xem bài Bảo mật agent: prompt injection.",
        },
        {
          t: "**Key theo ý định nghiệp vụ** — tạo idempotency key từ task và đối tượng, ví dụ `refund:{order_id}`, không từ `tool_use.id`.",
          why: "Tài liệu nói mỗi khối `tool_use` có `id` riêng, và sau một `tool_result` có `is_error` model có thể gọi lại tool bằng một khối `tool_use` mới (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-tool-calls). Từ đó suy ra: key lấy theo `tool_use.id` chỉ chặn được khi app tự chạy lại đúng khối cũ. Lần model gọi lại (ví dụ sau timeout) mang id mới, nên tiền vẫn bị hoàn lần hai. Lấy key theo nghiệp vụ là khuyến nghị thiết kế của bài này, không phải quy định của tài liệu.",
        },
        {
          t: "**Rate limit và log** — giới hạn số lần gọi tool ghi mỗi phút, lưu input, output, người duyệt.",
          why: "OWASP xếp rate limit và giám sát vào nhóm giảm thiệt hại chứ không ngăn được lỗi (https://genai.owasp.org/llmrisk/llm062025-excessive-agency/): chúng giới hạn số hành động sai trước khi có người phát hiện. Log còn để audit khi cần giải thích agent đã làm gì. Rate limit cũng chặn unbounded consumption (tiêu thụ không giới hạn), tức kẻ tấn công cố tình bắt app gọi model thật nhiều lượt để vắt kiệt tài nguyên hoặc đẩy hoá đơn lên cao. OWASP khuyên đặt quota theo user và timeout cho tác vụ tốn tài nguyên (https://genai.owasp.org/llmrisk/llm102025-unbounded-consumption/). Quota theo tenant xem bài LLM Gateway: routing, fallback, quota.",
        },
        {
          t: "**Không tin output của model** — coi nó như input của user: dùng parameterized query, không `eval`, encode theo nơi hiển thị.",
          why: "OWASP gọi lỗi bỏ qua bước này là improper output handling (xử lý output không an toàn) và khuyên coi model như mọi user khác, theo zero trust (https://genai.owasp.org/llmrisk/llm052025-improper-output-handling/). Ví dụ: SQL do model sinh chạy thẳng thì thành SQL injection, Markdown hay JavaScript render thẳng thì thành XSS, output đưa vào `exec` thì thành remote code execution (chạy mã từ xa). Cách chặn từng loại xem bài Secure Coding căn bản và OWASP Top 10: XSS, SSRF, IDOR.",
        },
        {
          t: "**System prompt không giữ bí mật** — không đặt credential hay quy tắc phân quyền vào đó, vì nó có thể bị lộ.",
          why: "OWASP gọi rủi ro này là system prompt leakage. Theo OWASP, system prompt không nên được coi là bí mật, cũng không được dùng làm cơ chế bảo mật (https://genai.owasp.org/llmrisk/llm072025-system-prompt-leakage/). Credential và connection string phải nằm ở hệ thống mà model không đọc trực tiếp. Câu \"đừng làm X\" trong prompt có thể bị prompt injection gỡ, nên phân quyền phải kiểm bằng code ngoài model, như ý kiểm quyền ở hệ thống đích bên trên.",
        },
      ],
    },
    {
      title: "Khi nào không cần agent",
      points: [
        {
          t: "Task có các bước cố định thì viết **workflow** bằng code, chỉ gọi model ở từng bước.",
          why: "Anthropic phân biệt workflow (code định sẵn đường đi) với agent (model tự chọn bước tiếp theo) và khuyên bắt đầu bằng giải pháp đơn giản nhất (https://www.anthropic.com/engineering/building-effective-agents). Agent đổi latency và chi phí lấy khả năng xử lý task mở, và lỗi có thể cộng dồn qua các vòng. Các pattern ở giữa hai đầu này và cách chọn xem bài Workflow hay agent: các pattern.",
        },
        {
          t: "Câu hỏi trả lời được từ văn bản, không có tác động phụ, thì không cần tool.",
          why: "Mỗi tool call thêm ít nhất một lượt gọi model; với việc nhẹ, phần tốn thêm có thể lớn hơn chính công việc (https://platform.claude.com/docs/en/agents-and-tools/tool-use/how-tool-use-works).",
        },
      ],
    },
  ],
  tips: [
    "Bài \"agent hỗ trợ khách hàng\": vẽ vòng lặp, tách tool đọc và ghi, nêu người duyệt, giới hạn bước, key cho hoàn tiền.",
    {
      t: "Khi được hỏi \"chặn prompt injection thế nào\", trả lời bằng quyền hẹp và kiểm quyền ở API, không chỉ bằng prompt.",
      why: "OWASP nói không có cách ngăn nào chắc chắn, nên mục tiêu là giới hạn thiệt hại khi model đã bị thao túng (https://genai.owasp.org/llmrisk/llm01-prompt-injection/). Phần phòng thủ cho agent tự viết xem bài Bảo mật agent: prompt injection.",
    },
  ],
  cards: [
    [
      "Ai chạy tool trong tool use phía client?",
      "App của bạn. Model chỉ trả khối `tool_use`; app chạy tool rồi gửi `tool_result` mang cùng `tool_use_id`.",
    ],
    [
      "Vì sao không dùng `tool_use.id` làm idempotency key cho tool hoàn tiền?",
      "Model gọi lại sau lỗi sinh khối mới với id mới; key phải theo nghiệp vụ, ví dụ theo `order_id`.",
    ],
    [
      "Ba gốc của excessive agency theo OWASP?",
      "Thừa chức năng, thừa quyền và thừa tự chủ. Sửa bằng tool hẹp, quyền hẹp, người duyệt việc tác động lớn.",
    ],
  ],
});
