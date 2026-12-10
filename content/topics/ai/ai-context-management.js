BK.topic({
  id: "ai-context-management",
  track: "ai",
  section: "ai-claude-api",
  title: "Quản lý context cho agent tự viết",
  goal: "Giữ agent chạy dài trong context window mà không mất fact quan trọng",
  needs: ["ai-messages-api", "ai-tool-use"],
  tldr: {
    t: "Context càng đầy, model nhớ càng kém (**context rot**). Agent tự viết giữ context gọn: lấy dữ liệu khi cần, xoá tool result cũ, tóm tắt lượt cũ (compaction), ghi điều phải nhớ vào memory.",
    why: "Context window là mọi thứ model đọc được khi sinh câu trả lời, kể cả câu trả lời đó. Số token tăng thì độ chính xác và khả năng nhớ lại giảm dần (https://platform.claude.com/docs/en/build-with-claude/context-windows). Bài viết về context engineering coi mỗi token là một phần của ngân sách chú ý có hạn, nên chỉ giữ tập token nhỏ nhất mà vẫn nhiều tín hiệu (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents).",
  },
  story: {
    problem: "Agent gọi tool hàng trăm lần thì lịch sử phình tới giới hạn, và model quên mã đơn hàng đã nói từ đầu.",
    idea: "Chỉ đưa vào context thứ lượt này cần; cái cũ thì xoá hoặc tóm tắt, cái phải nhớ thì ghi ra kho ngoài.",
    tradeoff: "Xoá và tóm tắt làm mất chi tiết, làm vỡ prompt cache, và bạn phải tự viết thêm phần lưu trữ.",
  },
  diagrams: [
    {
      src: "content/svg/ai-context-management.svg",
      caption: "Sáu bước đánh số như mục Một agent chạy dài giữ context gọn: gửi cả context, lấy dữ liệu khi cần, ghi memory, xoá tool result cũ, compaction, phiên mới đọc lại tiến độ.",
      source: "https://platform.claude.com/docs/en/build-with-claude/context-windows",
    },
  ],
  sections: [
    {
      title: "Một agent chạy dài giữ context gọn",
      intro: "Claude Code làm sẵn các việc này cho bạn. Khi tự viết agent trên Messages API, bạn ghép chúng từ sáu bước dưới đây.",
      flow: true,
      points: [
        {
          t: "**Gửi cả context mỗi lượt** — system prompt, định nghĩa tool và toàn bộ messages đều tính vào context window, cùng với output của lượt đó.",
          why: "API không lưu hội thoại, nên lượt sau mang theo mọi tool result, ảnh và tài liệu của các lượt trước (https://platform.claude.com/docs/en/build-with-claude/context-windows). Riêng input đã vượt context window thì API trả lỗi 400 `prompt is too long`. Giao thức request ở bài Messages API: request, stream & lỗi.",
        },
        {
          t: "**Lấy dữ liệu khi cần** — agent giữ đường dẫn, id hay query, rồi gọi tool đọc đúng phần cần thay vì nạp sẵn tất cả.",
          why: "Bài context engineering gọi đây là truy xuất just-in-time: chỉ giữ định danh nhẹ, nạp dữ liệu vào context lúc chạy bằng tool (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Nếu nạp sẵn cả kho tài liệu, phần lớn token không liên quan tới lượt đang làm mà vẫn chiếm chỗ và làm loãng chú ý.",
        },
        {
          t: "**Ghi điều phải nhớ ra memory** — Claude gọi memory tool, app của bạn lưu file dưới `/memories` vào kho do bạn chọn.",
          why: "Memory tool chạy phía client: Claude chỉ yêu cầu thao tác file, app thực thi và trả `tool_result`. Khi có tool này, Claude tự xem thư mục memory trước khi bắt đầu việc (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool). Điều đã ghi ra file vẫn còn sau khi context bị xoá hoặc tóm tắt.",
        },
        {
          t: "**Xoá tool result cũ** — context editing ở server thay kết quả tool cũ bằng một dòng đánh dấu giữ chỗ (placeholder) trước khi prompt tới Claude.",
          why: "Chiến lược `clear_tool_uses_20250919` xoá từ cũ nhất khi input vượt `trigger` (mặc định 100.000 token) và giữ `keep` cặp gần nhất (mặc định 3). App vẫn giữ lịch sử đầy đủ, vì việc sửa chỉ áp lên bản gửi tới model (https://platform.claude.com/docs/en/build-with-claude/context-editing). Bài context engineering gọi đây là dạng compaction nhẹ nhất.",
        },
        {
          t: "**Compaction khi gần ngưỡng** — API trả một compaction block tóm tắt; block đó thay các lượt cũ ở đầu lịch sử.",
          why: "Với compaction theo yêu cầu, bạn gửi `\"compaction\": {\"type\": \"summarize\"}`, nhận block có `content` và `signature`, rồi đặt nó đầu `messages` và bỏ đúng các message đã tóm tắt. Request tóm tắt này không được mang `context_management`, nên nó gửi lịch sử đầy đủ mà app đang giữ, và lịch sử đó vẫn phải vừa context window (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand). System prompt là trường riêng, không nằm trong phần bị thay.",
        },
        {
          t: "**Phiên mới đọc tiến độ trước** — agent đọc progress file, memory và git log trước khi làm tiếp, không phải dò lại từ đầu.",
          why: "Docs memory tool mô tả pattern nhiều phiên: phiên đầu tạo progress log và danh sách tính năng, mỗi phiên sau mở đầu bằng việc đọc chúng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool). Đọc git log để biết việc gần đây đến từ bài về harness cho agent chạy dài (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). Cách dựng ở mục Ghi tiến độ cho nhiều phiên.",
        },
      ],
    },
    {
      title: "Chọn primitive nào",
      intro: "Các cách này bổ sung cho nhau chứ không loại trừ. Bảng cho biết mỗi cách bỏ đi gì và ai quyết lúc nào bỏ.",
      table: {
        head: ["Cách", "Bỏ đi gì", "Ai quyết, lúc nào", "Chọn khi"],
        rows: [
          {
            cells: ["Lấy dữ liệu khi cần", "Không nạp sẵn; chỉ giữ đường dẫn, id, query.", "Claude, khi gọi tool đọc.", "Dữ liệu lớn mà mỗi lượt chỉ cần một phần."],
            why: "Bài context engineering khuyên chiến lược lai: nạp sẵn một ít thứ giá trị cao để nhanh, phần còn lại để agent tự tìm. Claude Code là ví dụ: CLAUDE.md nạp sẵn, còn file thì tìm bằng glob và grep khi cần (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents).",
          },
          {
            cells: ["Xoá tool result (`clear_tool_uses_20250919`)", "Kết quả tool cũ, thay bằng placeholder.", "API, khi input vượt `trigger`.", "Agent gọi nhiều tool mà kết quả cũ hết giá trị."],
            why: "`exclude_tools` giữ lại kết quả của tool bạn chỉ định; `clear_tool_inputs: true` xoá cả tham số gọi tool. Tool async đang ở `status: \"running\"` không bao giờ bị xoá (https://platform.claude.com/docs/en/build-with-claude/context-editing).",
          },
          {
            cells: ["Xoá thinking (`clear_thinking_20251015`)", "Thinking block của các lượt trước.", "API, giữ `keep` lượt gần nhất.", "Thinking cũ mà model giữ lại làm đầy context."],
            why: "Mặc định khi có chiến lược này là giữ một lượt; muốn giữ hết thì đặt `\"all\"`. Dùng cùng chiến lược xoá tool result thì đặt nó đứng đầu `edits`. Model nào mặc định giữ thinking cũ thay đổi theo đời model, xem docs (https://platform.claude.com/docs/en/build-with-claude/context-editing). Khái niệm thinking ở bài Thinking & effort.",
          },
          {
            cells: ["Compaction theo yêu cầu", "Các lượt cũ, thay bằng một bản tóm tắt.", "App, bằng một request riêng.", "Cần tự chọn lúc tóm tắt hoặc giữ nguyên vài lượt gần nhất."],
            why: "Docs khuyên dùng cách này ở mọi chỗ có hỗ trợ; nó có thể chạy nền trong khi hội thoại tiếp tục (https://platform.claude.com/docs/en/build-with-claude/compaction). Model nào hỗ trợ thì gọi Models API kèm header beta và đọc `capabilities.compaction` (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
          },
          {
            cells: ["Compaction theo ngưỡng (`compact_20260112`)", "Mọi nội dung đứng trước compaction block.", "API, khi input chạm `trigger`.", "Muốn API tự lo trong request thường."],
            why: "Cần header beta `compact-2026-01-12`, khác header của compaction theo yêu cầu. Đặt `{\"type\": \"compact_20260112\"}` trong `context_management.edits`; `trigger` mặc định 150.000 token, tối thiểu 50.000. Bạn nối cả response vào lịch sử như thường; API bỏ qua mọi block trước compaction block (https://platform.claude.com/docs/en/build-with-claude/compaction-threshold).",
          },
          {
            cells: ["Memory tool (`memory_20250818`)", "Không bỏ gì; ghi ra kho ngoài để đọc lại.", "Claude ghi, app của bạn lưu.", "Fact phải sống qua xoá, tóm tắt và phiên mới."],
            why: "Docs khuyên agent chạy dài dùng cả hai: compaction giữ context nhỏ, memory giữ thông tin phải sống qua tóm tắt (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: xoá tool result và bật memory",
      intro: "Request bật memory tool và xoá tool result cũ khi input vượt 30.000 token, nhưng không bao giờ xoá kết quả của memory.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"claude-opus-5-5\",", "model id đổi theo thời gian; xem Models API"],
          "  \"max_tokens\": 4096,",
          ["  \"system\": \"Xử lý ticket. FACT: khách C-1042, đơn #88123.\",", "fact của vụ việc nằm ngoài messages"],
          "  \"tools\": [",
          ["    { \"type\": \"memory_20250818\", \"name\": \"memory\" }", "name phải là memory"],
          "  ],",
          "  \"context_management\": {",
          "    \"edits\": [{",
          "      \"type\": \"clear_tool_uses_20250919\",",
          "      \"trigger\": { \"type\": \"input_tokens\", \"value\": 30000 },",
          ["      \"keep\": { \"type\": \"tool_uses\", \"value\": 3 },", "giữ 3 cặp gần nhất"],
          ["      \"clear_at_least\": { \"type\": \"input_tokens\", \"value\": 5000 },", "xoá ít hơn thì bỏ qua"],
          ["      \"exclude_tools\": [\"memory\"]", "không xoá kết quả memory"],
          "    }]",
          "  },",
          "  \"messages\": [ ... ]",
          "}",
        ],
      },
      points: [
        {
          t: "Context editing cần header beta `context-management-2025-06-27`; memory tool thì không cần header nào.",
          why: "Tên header beta có gắn ngày và có thể đổi khi tính năng ra bản chính thức, nên đối chiếu lại docs trước khi dùng (https://platform.claude.com/docs/en/build-with-claude/context-editing). Memory tool đã ổn định và có trên mọi model Claude 4 trở đi (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool).",
        },
        {
          t: "Response ghi lại việc đã xoá trong `context_management.applied_edits`, kèm số token đã bỏ.",
          why: "Khi stream, trường này tới trong event `message_delta` cuối. Endpoint đếm token trả cả `input_tokens` sau khi xoá và `context_management.original_input_tokens` trước khi xoá (https://platform.claude.com/docs/en/build-with-claude/context-editing).",
        },
      ],
    },
    {
      title: "Ví dụ: compaction theo yêu cầu",
      intro: "App gửi lại hội thoại hiện tại kèm tham số `compaction`; response chỉ có một compaction block, không có câu trả lời.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"model\": \"claude-opus-5-5\",",
          ["  \"max_tokens\": 8000,", "giới hạn cả lượt tóm tắt, kể cả thinking"],
          ["  \"system\": \"...\",", "cùng system và tools như các lượt khác"],
          "  \"messages\": [ ... ],",
          "  \"compaction\": {",
          "    \"type\": \"summarize\",",
          ["    \"instructions\": \"Giữ mọi mã đơn, quyết định đã chốt và yêu cầu còn mở. Không gọi tool.\"", "thay hẳn prompt tóm tắt mặc định"],
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "Gửi header beta `compact-2026-09-04` trên request tóm tắt và trên **mọi request sau** còn mang block.",
          why: "Thiếu header ở request sau thì API báo `compaction` không phải loại content block hợp lệ, và thông báo lỗi không nhắc tới header (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
        {
          t: "Giữ block **nguyên văn kèm `signature`**, đặt nó đầu `messages` và gửi đúng một block mỗi request.",
          why: "Sửa `content` hay `signature` bị lỗi 400; để message đã tóm tắt đứng trước block cũng lỗi 400. Hai lỗi không báo gì còn nguy hiểm hơn: quên gửi block thì Claude mất bản tóm tắt; để message đã tóm tắt sau block thì Claude đọc chúng lần nữa (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
        {
          t: "Kiểm tra `stop_reason` trước khi tìm block; không có bản tóm tắt thì chạy tiếp và compact ở lượt sau.",
          why: "Lượt tóm tắt có thể dừng vì `max_tokens`, `tool_use`, `refusal` hay `model_context_window_exceeded`; response vẫn là 200 với `content` rỗng. `\"compaction\"` là `stop_reason` khi có block. Compact lại một hội thoại đã có block thì block mới tóm tắt cả block cũ (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
      ],
    },
    {
      title: "Giữ fact của vụ việc qua tóm tắt",
      intro: "Bản tóm tắt do model viết nên có thể bỏ sót mã số hay điều kiện đã chốt. Đặt fact quan trọng ở nơi không bị tóm tắt.",
      points: [
        {
          t: "Fact chốt từ đầu như mã khách, mã đơn đặt trong **system prompt**, vì compaction chỉ thay messages; fact mới thì ghi memory.",
          why: "Compaction theo yêu cầu tóm tắt mọi message trong request và block thay đúng các message đó; system là trường riêng mà app gửi lại mỗi lượt (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand). Đừng sửa system giữa chừng: nó đứng đầu prefix nên mỗi lần sửa làm vỡ prompt cache từ đó (https://platform.claude.com/docs/en/build-with-claude/prompt-caching). Docs cũng xếp việc cần nhớ chính xác chi tiết đầu hội thoại vào nhóm ít hợp với compaction (https://platform.claude.com/docs/en/build-with-claude/context-editing).",
        },
        {
          t: "Viết `instructions` cho lượt tóm tắt nói rõ thứ phải giữ, vì chuỗi này **thay hẳn** prompt mặc định.",
          why: "Chuỗi dài tối đa 16.384 ký tự; docs khuyên ghi điều bản tóm tắt phải giữ và dặn model không gọi tool (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand). Với compaction theo ngưỡng, `instructions` cũng thay toàn bộ prompt mặc định (https://platform.claude.com/docs/en/build-with-claude/compaction-threshold).",
        },
        {
          t: "Nhắc lại chỉ dẫn đặt bằng message `role: \"system\"` giữa hội thoại, vì nó bị tóm tắt cùng các lượt cũ.",
          why: "Sau khi block thay chỗ, chữ của các message system đó hết hiệu lực, và mức effort riêng của từng message cũng không còn. Docs khuyên gửi lại một message system ngay sau lượt user mới kế tiếp (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
        {
          t: "Ảnh, tài liệu và URL đã fetch trong phần bị tóm tắt sẽ mất; gửi lại nếu lượt sau còn cần.",
          why: "Bản tóm tắt là văn bản, nên không mang theo được các block này (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand). Cách đưa tài liệu vào request ở bài File, PDF, ảnh & citations.",
        },
        {
          t: "Ghi fact vào memory trước khi tool result bị xoá; API tự nhắc Claude việc này khi gần ngưỡng.",
          why: "Khi dùng memory tool cùng context editing, Claude nhận cảnh báo tự động lúc context gần ngưỡng xoá để lưu thông tin quan trọng vào memory (https://platform.claude.com/docs/en/build-with-claude/context-editing).",
        },
      ],
    },
    {
      title: "Ghi tiến độ cho nhiều phiên",
      intro: "Việc kéo dài nhiều context window cần trạng thái nằm ngoài model. Ba bước này biến file tiến độ thành cơ chế khôi phục.",
      flow: true,
      points: [
        {
          t: "**Phiên khởi tạo** — phiên đầu chỉ dựng khung: progress log, danh sách tính năng, script chạy dự án và commit đầu tiên.",
          why: "Bài về harness cho agent chạy dài dùng `claude-progress.txt`, danh sách tính năng dạng JSON với mọi mục ban đầu là chưa đạt, và `init.sh` để khỏi mất thời gian tìm cách chạy app. JSON được chọn vì model ít ghi đè nhầm hơn Markdown (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents).",
        },
        {
          t: "**Mở phiên bằng việc đọc** — agent đọc git log, progress file, chọn tính năng chưa xong ưu tiên cao nhất, rồi chạy test cơ bản.",
          why: "Test lúc mở phiên bắt lỗi do phiên trước để lại trước khi làm thêm (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). Không có bước này, mỗi phiên tốn context để dò lại code và các quyết định cũ.",
        },
        {
          t: "**Cuối phiên cập nhật** — ghi đã xong gì, còn gì, rồi commit; tính năng chỉ đánh dấu xong khi đã kiểm tra end-to-end.",
          why: "Làm một tính năng mỗi lần và chỉ đánh dấu xong sau khi kiểm chứng giữ cho progress log đúng giữa các phiên (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool). Commit cho phép quay về trạng thái chạy được khi phiên sau làm hỏng.",
        },
      ],
    },
    {
      title: "Bẫy khi tự quản context",
      points: [
        {
          t: "Ước lượng cỡ request phải cộng `cache_read_input_tokens` và `cache_creation_input_tokens`, không chỉ `input_tokens`.",
          why: "Khi có prompt caching, `input_tokens` chỉ đếm phần sau breakpoint cache cuối (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand), nhưng cả ba con số đều tính vào context window (https://platform.claude.com/docs/en/build-with-claude/context-windows). Đếm thiếu thì app compact quá muộn.",
        },
        {
          t: "Compact trước khi vượt giới hạn, vì chính request tóm tắt cũng phải vừa context window.",
          why: "Docs nhắc rõ hội thoại gửi đi để tóm tắt vẫn phải vừa cửa sổ của model; hãy đặt ngưỡng của bạn thấp hơn context window (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
        {
          t: "Mỗi lần xoá tool result làm vỡ prompt cache; đặt `clear_at_least` để mỗi lần xoá bỏ đủ token, bù cho việc ghi lại cache.",
          why: "Prefix đổi thì phần phía sau phải xử lý và ghi cache lại (https://platform.claude.com/docs/en/build-with-claude/context-editing). Cơ chế cache ở bài Prompt caching, batch & chi phí.",
        },
        {
          t: "Tổng token của một lượt có compaction nằm trong `usage.iterations`; trường `input_tokens`, `output_tokens` cấp trên không đủ.",
          why: "Lượt tóm tắt được tính phí và tính rate limit như request thường; trường cấp trên bằng 0 vì không có câu trả lời. Gửi lại block ở các lượt sau không tốn thêm phí compaction (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
        {
          t: "Không gửi `compaction` và `context_management` trong cùng một request.",
          why: "API từ chối tổ hợp này, nên request tóm tắt luôn là request riêng, không có context editing. Compaction theo ngưỡng cũng không chạy trên request đang mang block đã ký từ compaction theo yêu cầu (https://platform.claude.com/docs/en/build-with-claude/compaction-on-demand).",
        },
        {
          t: "Handler của memory phải chặn mọi path ra ngoài `/memories`, giới hạn cỡ file và dọn file lâu không dùng.",
          why: "App thực thi mọi thao tác Claude yêu cầu, nên một path như `/memories/../../secrets.env` có thể chạm tới file khác nếu không kiểm tra. Docs khuyên chuẩn hoá path rồi kiểm tra nó vẫn nằm trong thư mục memory, kể cả chuỗi mã hoá URL như `%2e%2e%2f` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool).",
        },
        {
          t: "Việc dò tìm sinh nhiều output thừa nên giao cho subagent có context riêng, chỉ trả bản tóm tắt về agent chính.",
          why: "Bài context engineering xếp kiến trúc subagent cạnh compaction và ghi chú có cấu trúc như ba cách cho việc dài (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Cách chia việc và truyền context ở bài Multi-agent: coordinator & subagent.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Dùng compaction để giữ context nhỏ và memory để giữ điều phải sống qua tóm tắt; một trong hai là chưa đủ.",
      why: "Compaction làm mất chi tiết; memory không làm context nhỏ đi. Docs memory tool khuyên agent chạy dài dùng cả hai (https://platform.claude.com/docs/en/agents-and-tools/tool-use/memory-tool).",
    },
    {
      t: "Khi thiết kế agent chạy dài, nói rõ cái gì bị bỏ, ai quyết lúc nào, và fact nào giữ ở đâu.",
      why: "Ba câu đó phân biệt ngay xoá tool result, compaction và memory, đồng thời lộ ra chỗ fact có thể bị tóm tắt mất.",
    },
  ],
  cards: [
    [
      "Context editing khác compaction thế nào?",
      "Context editing xoá có chọn lọc tool result hoặc thinking cũ theo luật, app vẫn giữ bản đầy đủ. Compaction thay các lượt cũ bằng một bản tóm tắt.",
    ],
    [
      "Mã đơn hàng phải còn nguyên sau nhiều lần compaction. Đặt ở đâu?",
      "Trong system prompt, vì compaction chỉ thay messages; hoặc ghi vào memory. Thêm yêu cầu giữ mã đơn vào `instructions` của lượt tóm tắt.",
    ],
    [
      "Vì sao nên đặt `clear_at_least` khi xoá tool result?",
      "Mỗi lần xoá làm vỡ prompt cache từ chỗ xoá. Xoá quá ít thì phần tiết kiệm không bù được việc ghi lại cache.",
    ],
  ],
});
