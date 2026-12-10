BK.topic({
  id: "ai-thinking-effort",
  track: "ai",
  section: "ai-claude-api",
  title: "Thinking & effort",
  goal: "Bật thinking, chọn mức effort và chặn chi phí suy nghĩ trong request API",
  needs: ["ai-messages-api"],
  tldr: {
    t: "Thinking là phần Claude suy nghĩ trong `thinking` block trước khi trả lời. **Effort** là nút chính để chỉnh Claude nghĩ nhiều hay ít; chỉ `max_tokens` là trần cứng.",
    why: "Thinking token tính như output token và nằm trong `max_tokens`, kể cả khi bạn không thấy chữ nào (https://platform.claude.com/docs/en/build-with-claude/thinking). Với adaptive thinking, Claude tự quyết từng request có nghĩ hay không; effort là gợi ý mềm, không phải số token cố định (https://platform.claude.com/docs/en/build-with-claude/effort).",
  },
  story: {
    problem: "Trả lời ngay, không có bản nháp: bài toán nhiều bước, bug khó hay agent chạy dài dễ sai ngay từ hướng đầu.",
    idea: "Cho Claude nghĩ trước và giữa các tool call, rồi chỉnh độ sâu bằng effort thay vì sửa prompt.",
    tradeoff: "Nghĩ nhiều tốn output token và độ trễ; đổi cấu hình giữa hội thoại có thể làm trượt prompt cache.",
  },
  diagrams: [
    {
      src: "content/svg/ai-thinking-effort.svg",
      caption: "Bảy bước đánh số như mục Một turn có thinking và tool: gửi cấu hình, Claude tự quyết có nghĩ, trả thinking block rồi tool_use, app chạy tool, gửi lại turn nguyên vẹn, nghĩ xen giữa, trả text và usage.",
      source: "https://platform.claude.com/docs/en/build-with-claude/thinking",
    },
  ],
  sections: [
    {
      title: "Một turn có thinking và tool",
      intro: "Ví dụ app hỏi thời tiết qua một tool. Bảy bước khớp số trên sơ đồ; cả vòng gọi tool vẫn là một assistant turn.",
      flow: true,
      points: [
        {
          t: "**Gửi cấu hình** — request mang `thinking`, `output_config.effort` và `max_tokens`; model đời mới bật thinking sẵn khi thiếu trường `thinking`.",
          why: "Model nào bật sẵn, model nào cần `thinking: {type: \"adaptive\"}`, model nào từ chối `disabled` thay đổi theo đời model; bảng đầy đủ ở https://platform.claude.com/docs/en/build-with-claude/thinking. Đọc `capabilities.thinking.types` từ Models API để kiểm tra trước khi gửi. Effort đặt trong `output_config`, không nằm trong object `thinking`; `adaptive` là chế độ thinking, không phải mức effort.",
        },
        {
          t: "**Claude tự quyết có nghĩ** — với adaptive thinking, Claude đánh giá độ khó của từng request; câu dễ có thể không có thinking block nào.",
          why: "Effort đặt xu hướng: mức cao bật thinking thường hơn và nghĩ sâu hơn, mức thấp bỏ qua thinking với việc đơn giản (https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost). Không mức nào bảo đảm request nào cũng có thinking block, nên code không được giả định assistant turn luôn mở đầu bằng nó.",
        },
        {
          t: "**Trả thinking block rồi tool_use** — response có `thinking` block mang `signature`, tiếp theo là `tool_use` với `stop_reason: \"tool_use\"`.",
          why: "Chữ trong `thinking` là bản tóm tắt, không phải chuỗi suy nghĩ gốc; `display: \"omitted\"` trả trường rỗng và là mặc định trên nhiều model mới. `signature` chứa bản mã hoá của toàn bộ suy nghĩ để API kiểm tra block do Claude sinh ra (https://platform.claude.com/docs/en/build-with-claude/thinking). Phần bị lọc vì lý do an toàn đến dưới dạng `redacted_thinking` với trường `data` mã hoá.",
        },
        {
          t: "**App chạy tool** — code của bạn chạy tool và giữ nguyên assistant message vừa nhận, kể cả block có trường `thinking` rỗng.",
          why: "Thiết kế tool và vòng gọi tool nằm ở bài Tool use & thiết kế tool. Ở bước này chỉ cần nhớ: đừng lọc content theo `block.type == \"thinking\"`, vì cách đó làm rơi `redacted_thinking` và làm hỏng bước sau (https://platform.claude.com/docs/en/build-with-claude/thinking).",
        },
        {
          t: "**Gửi lại turn nguyên vẹn** — request tiếp theo chứa lại thinking block và `tool_use` đúng như đã nhận, rồi thêm `tool_result`.",
          why: "Claude đang dựng dở cùng một response, nên suy nghĩ dẫn tới tool call phải còn đó để nó nghĩ tiếp. Trong assistant message mới nhất, không được sắp lại, sửa hay bỏ bớt thinking block. Ngoài tool use thì được bỏ thinking của turn cũ, nhưng không được bỏ một block nằm giữa hai block bạn giữ (https://platform.claude.com/docs/en/build-with-claude/thinking).",
        },
        {
          t: "**Nghĩ xen giữa tool call** — Claude đọc `tool_result`, có thể nghĩ thêm (interleaved thinking) rồi gọi tool tiếp hoặc trả lời.",
          why: "Với adaptive thinking, interleaved thinking tự bật, không cần beta header. Cả turn chạy một chế độ thinking: đổi cấu hình giữa tool call và tool_result thì API không báo lỗi mà lặng lẽ tắt thinking cho request đó (https://platform.claude.com/docs/en/build-with-claude/thinking). Muốn đổi thì đổi ở turn sau.",
        },
        {
          t: "**Trả text và usage** — response cuối có `text` với `stop_reason: \"end_turn\"`; `usage.output_tokens_details.thinking_tokens` cho biết phần output là suy nghĩ.",
          why: "Phí tính trên toàn bộ thinking token Claude sinh ra, không phải bản tóm tắt bạn thấy, nên số token hiển thị không khớp số tính phí. Khi stream, phần tách này chỉ có ở event `message_delta` cuối (https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost).",
        },
      ],
    },
    {
      title: "Bốn nút điều khiển",
      intro: "Chỉ một nút là trần cứng. Ba nút còn lại là công tắc hoặc gợi ý mà Claude tự cân nhắc.",
      table: {
        head: ["Nút", "Đặt ở", "Cứng hay mềm", "Phạm vi"],
        rows: [
          {
            cells: ["`thinking`", "Trường `thinking` của request.", "Công tắc: bật, tắt hoặc chọn chế độ.", "Cả assistant turn, không đổi giữa chừng."],
            why: "Giá trị gồm `adaptive`, `disabled`, `between_tools` (chỉ vài model) và `enabled` kèm `budget_tokens` (kiểu cũ). Model đời mới từ chối `enabled` với lỗi 400, và một số model không cho tắt thinking (https://platform.claude.com/docs/en/build-with-claude/thinking).",
          },
          {
            cells: ["`output_config.effort`", "Object `output_config` của request.", "Mềm: gợi ý, không phải số token.", "Mọi output token: thinking, text và tool call."],
            why: "Effort thấp còn làm Claude gọi ít tool hơn, gộp thao tác và bỏ lời dẫn; effort cao thì giải thích kế hoạch và tóm tắt kỹ hơn (https://platform.claude.com/docs/en/build-with-claude/effort). Vì áp lên mọi token, effort vẫn có tác dụng khi không có thinking.",
          },
          {
            cells: ["`max_tokens`", "Trường gốc của request.", "Cứng: chạm trần là bị cắt.", "Một request, gồm thinking cộng text."],
            why: "Chạm trần thì `stop_reason` là `max_tokens`. Trong tool-use loop mỗi request có `max_tokens` riêng, nên nó không chặn tổng chi tiêu của cả turn. Gặp trần thì tăng `max_tokens` nếu câu đó cần suy nghĩ, hoặc hạ effort nếu Claude nghĩ quá mức (https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost).",
          },
          {
            cells: ["`output_config.task_budget`", "Object `output_config`, kèm beta header.", "Mềm: Claude tự căn để kết thúc gọn.", "Cả agentic loop qua nhiều request."],
            why: "Đây là beta (header `task-budgets-2026-03-13`), chỉ một số model hỗ trợ, và `total` tối thiểu là 20.000 token. Ngân sách đếm thinking, tool call, tool result và output; chỉ model thấy bộ đếm lùi, response không trả số còn lại (https://platform.claude.com/docs/en/build-with-claude/task-budgets).",
          },
        ],
      },
    },
    {
      title: "Các mức effort",
      intro: "Đa số model mặc định `high`, một số model mới mặc định `medium`. Mức có sẵn và mặc định đổi theo model, nên tra bảng trong docs.",
      table: {
        head: ["Mức", "Thinking", "Hợp với"],
        rows: [
          {
            cells: ["`low`", "Nghĩ ít nhất, bỏ qua với việc đơn giản.", "Chat, việc khối lượng lớn, subagent."],
            why: "Docs ghi nhận ở một model: với prompt agent dài, mức thấp dễ bỏ một lần tìm kiếm, bỏ một bước kiểm tra hoặc dừng sớm. Dùng eval xác nhận chất lượng còn giữ được (https://platform.claude.com/docs/en/build-with-claude/effort).",
          },
          ["`medium`", "Nghĩ vừa phải, có thể bỏ qua câu dễ.", "Agent cần cân bằng tốc độ và chất lượng."],
          ["`high`", "Nghĩ với đa số request cần suy luận.", "Code khó, suy luận phức tạp, agent."],
          {
            cells: ["`xhigh`", "Bật thinking thường hơn và sâu hơn `high`.", "Code và agent chạy dài; không phải model nào cũng có."],
            why: "Docs mô tả mức này cho việc agent và code kéo dài, ngân sách token rất lớn (https://platform.claude.com/docs/en/build-with-claude/effort). Có model hỗ trợ `max` mà không có `xhigh`.",
          },
          {
            cells: ["`max`", "Không giới hạn độ dài suy nghĩ.", "Bài khó nhất, khi thời gian và token không quan trọng."],
            why: "Ở `max` model tối ưu năng lực bất kể token, chạy chậm hơn và tốn hơn, thường chỉ để được thêm chút ít chất lượng (https://platform.claude.com/docs/en/build-with-claude/effort). Với việc ra structured output, mức này có thể nghĩ quá mức. Ở `xhigh` và `max` nên đặt `max_tokens` lớn, trang task budgets khuyên ít nhất 64k (https://platform.claude.com/docs/en/build-with-claude/task-budgets).",
          },
        ],
      },
    },
    {
      title: "Request mẫu",
      intro: "Body JSON bật adaptive thinking có tóm tắt, effort `high` và ngân sách cho cả vòng agent. Header không ghi ở đây.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"<model id>\",", "tra Models API; tên model đổi theo thời gian"],
          ["  \"max_tokens\": 64000,", "trần cứng mỗi request, gồm cả thinking"],
          ["  \"thinking\": { \"type\": \"adaptive\", \"display\": \"summarized\" },", "nhiều model mặc định omitted"],
          "  \"output_config\": {",
          ["    \"effort\": \"high\",", "giữ cố định suốt hội thoại để cache không trượt"],
          ["    \"task_budget\": { \"type\": \"tokens\", \"total\": 200000 }", "beta: anthropic-beta: task-budgets-2026-03-13"],
          "  },",
          "  \"messages\": [",
          "    { \"role\": \"user\", \"content\": \"Rà repo và đề xuất kế hoạch refactor.\" }",
          "  ]",
          "}",
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**`display: \"omitted\"` không giảm phí** — nó chỉ làm text đầu tiên đến sớm hơn; thinking token vẫn tính đủ.",
          why: "Server không stream chữ thinking mà chỉ gửi signature, nên lợi ích là time-to-first-text-token. Chữ bạn đặt vào trường `thinking` của block omitted khi gửi lại sẽ bị bỏ qua (https://platform.claude.com/docs/en/build-with-claude/thinking).",
        },
        {
          t: "**Đổi effort giữa hội thoại** — effort và cấu hình thinking nằm trong prompt đã render, nên đổi giữa các request có thể làm trượt prompt cache.",
          why: "Chọn một cấu hình cho mỗi hội thoại và giữ nguyên; đặt effort đúng bằng mặc định thì tương đương bỏ trống, không làm vỡ cache. Trên model có per-message effort (beta), bạn đổi mức cho từng message mà vẫn giữ cache (https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost). Cơ chế cache theo prefix ở bài Prompt caching, batch & chi phí.",
        },
        {
          t: "**Ép tool bằng `tool_choice`** — `any` hay `tool` không chạy cùng `budget_tokens`, và một số model mới từ chối hẳn.",
          why: "Ở nơi được chấp nhận, response mở đầu bằng tool call và không có thinking block. Muốn Claude nghĩ trước khi gọi tool thì để `tool_choice` là `auto` và nói trong prompt khi nào dùng tool; cần output đúng schema thì dùng strict tool use hoặc structured outputs (https://platform.claude.com/docs/en/build-with-claude/thinking). Hai cách này ở bài Structured output & JSON schema.",
        },
        {
          t: "**Đòi lập luận trong text** — prompt bắt Claude viết suy nghĩ vào câu trả lời có thể bị từ chối; hãy đọc `thinking` block với `display: \"summarized\"`.",
          why: "Một số model từ chối yêu cầu như vậy, kèm `stop_details.category` là `reasoning_extraction` (https://platform.claude.com/docs/en/build-with-claude/thinking). Không giá trị `display` nào trả chuỗi suy nghĩ gốc.",
        },
        {
          t: "**Task budget quá nhỏ** — ngân sách rõ ràng không đủ khiến Claude từ chối, thu hẹp việc hoặc dừng sớm với kết quả dở dang.",
          why: "Đo token mỗi task khi chưa đặt ngân sách, lấy khoảng p99 làm điểm xuất phát (https://platform.claude.com/docs/en/build-with-claude/task-budgets). Đừng tự trừ `remaining` sau mỗi request khi vẫn gửi lại cả lịch sử, vì bộ đếm sẽ tụt nhanh hơn thực tế. Chỉ truyền `remaining` khi chính code của bạn đã nén lịch sử.",
        },
        {
          t: "**Dặn trong prompt để bớt nghĩ** — câu như \"trả lời ngay\" có hiệu quả tuỳ cách diễn đạt; hãy hạ effort trước.",
          why: "Trên vài model mới, lời dặn trong prompt không làm giảm thinking một cách tin cậy (https://platform.claude.com/docs/en/build-with-claude/thinking-steering-and-cost). Prompt hợp để chỉnh từng lượt sau khi effort đã đúng; cách viết prompt nói chung ở bài Prompt cho Claude.",
        },
        {
          t: "**Thinking cũ chiếm context** — trên nhiều model đời mới, thinking của các turn trước được giữ lại và tính như input token.",
          why: "Model đời cũ tự bỏ thinking của turn trước, model mới giữ hết (https://platform.claude.com/docs/en/build-with-claude/thinking). Bạn vẫn gửi lại đầy đủ, API tự lọc và chỉ tính block thực sự đưa cho Claude. Xoá thinking cũ để lấy lại chỗ nằm ở bài Quản lý context cho agent tự viết.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đặt effort tường minh và chạy eval ở vài mức trước khi chọn; đừng mang mức của model cũ sang model mới.",
      why: "Mỗi đời model hiệu chỉnh mức effort khác nhau, nên cùng một mức có thể nghĩ nhiều hoặc ít hơn (https://platform.claude.com/docs/en/build-with-claude/effort). Cách dựng eval ở bài Eval cho prompt & agent Claude.",
    },
    "Cần chặn chi phí thì ghép ba thứ: effort cho độ sâu, `task_budget` cho cả vòng, `max_tokens` làm trần cứng.",
  ],
  cards: [
    ["Đặt effort `low` có bảo đảm thinking token dưới một ngưỡng không?", "Không. Effort là gợi ý mềm; chỉ `max_tokens` là trần cứng, và trần đó tính cho từng request."],
    ["Vì sao phải gửi lại thinking block nguyên vẹn khi trả tool_result?", "Claude đang dựng dở cùng một response, cần suy nghĩ đã dẫn tới tool call; API kiểm tra block bằng `signature`."],
    ["Chuyển code cũ dùng `budget_tokens` sang model mới thế nào?", "Bỏ `budget_tokens`, đặt `thinking: {type: \"adaptive\"}` và chỉnh độ sâu bằng `output_config.effort`."],
  ],
});
