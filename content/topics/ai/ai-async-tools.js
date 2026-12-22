BK.topic({
  id: "ai-async-tools",
  track: "ai",
  section: "ai-claude-api",
  title: "Async tool: tool chạy hàng phút",
  goal: "Trả running result cho tool chậm, giữ wait call và gửi late result đúng luật",
  needs: ["ai-tool-use"],
  tldr: {
    t: "**Async tool**: với tool chạy hàng phút, app trả ngay `tool_result` có `status: \"running\"`, Claude làm tiếp, rồi app gửi **late result** khi xong. App khai báo **wait tool** để Claude có cách chờ.",
    why: "API không giữ kết nối, không đo timeout và không báo call nào đang chạy; nó chỉ đọc trạng thái của call từ chính `messages` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools). Vì vậy app tự theo dõi job, tự chờ và tự gửi từng kết quả.",
  },
  story: {
    problem: "Agent chạy bộ test mất 4 phút; trong lúc đó Claude không nhận được kết quả nào, kể cả của tool nhanh gọi cùng lúc.",
    idea: "Trả lời tool chậm bằng kết quả \"đang chạy\" để hội thoại đi tiếp, rồi gửi kết quả thật trong một message sau.",
    tradeoff: "App phải tự giữ trạng thái job, giữ wait call, xử lý tin nhắn chen ngang và ép luật cho bước rủi ro bằng code.",
  },
  diagrams: [
    {
      src: "content/svg/ai-async-tools.svg",
      caption: "Bảy bước đánh số khớp với mục \"Một async call từ đầu tới cuối\": khai báo wait tool, Claude gọi tool chậm, app trả running result, hội thoại đi tiếp, Claude gọi wait, app gửi late result, Claude trả lời.",
      source: "https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools",
    },
  ],
  sections: [
    {
      title: "Một async call từ đầu tới cuối",
      intro: "Bảy bước khớp với sơ đồ, theo ví dụ `run_tests` chạy 4 phút trong tài liệu. Vòng tool use đồng bộ nằm ở bài Tool use & thiết kế tool.",
      flow: true,
      points: [
        {
          t: "**Khai báo wait tool** — thêm `{\"type\": \"wait_20261101\", \"name\": \"wait\"}` vào `tools` ngay từ request đầu và giữ nó ở mọi request sau.",
          why: "Request có running result hoặc late result mà thiếu wait tool thì bị lỗi 400, kể cả khi mọi call đã xong. Thêm wait tool giữa chừng làm đổi `tools`, nên mất prompt cache và có thể hỏng preserved thinking. Custom tool tên `wait` không được tính là wait tool và không được đứng chung với nó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Claude gọi tool chậm** — response dừng với `stop_reason: \"tool_use\"` và một khối `tool_use`, giống mọi lời gọi thường.",
          why: "Định nghĩa tool không có gì đánh dấu tool là async; app tự chọn cho từng lời gọi. App có thể trả running cho mọi lời gọi của tool chậm, chỉ trả running khi tool chưa xong sau vài giây, hoặc để Claude chọn qua một input riêng như `run_in_background` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Trả ngay running result** — app bắt đầu job rồi gửi `tool_result` có `status: \"running\"` kèm mã job, chưa kèm output.",
          why: "Running result là first result của call, nên call trở thành async call và còn mở để nhận kết quả sau. Mã job giúp Claude dùng tiếp với tool khác, ví dụ tool huỷ job. Nên viết ngắn, vì nội dung trông giống kết quả cuối có thể làm Claude coi call đã xong (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Hội thoại đi tiếp** — Claude gọi tool khác, báo người dùng, trả lời câu hỏi mới, hoặc kết thúc lượt bằng `end_turn`.",
          why: "Kết thúc lượt là chuyện bình thường chứ không phải hết việc: vòng lặp dừng ở `end_turn` sẽ không bao giờ gửi kết quả của call. Khi đó app chờ tới lúc có kết quả rồi gửi một user message chỉ chứa late result (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Gọi wait và giữ** — khi hết việc, Claude gọi `wait`; app giữ lời gọi này, chưa trả lời cho tới khi có kết quả.",
          why: "App thôi giữ khi một call có kết quả, khi người dùng nhắn, hoặc khi hết hạn, tuỳ điều nào tới trước. Hạn chờ là giá trị nhỏ hơn trong hai số: `timeout_seconds` do Claude tự đặt trong lời gọi `wait`, và `max_wait_seconds` do app khai báo rồi API báo lại cho Claude. API không ép số nào (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Gửi late result** — một user message chứa câu trả lời cho `wait` và `tool_result` cuối của job, không cần `status`.",
          why: "Câu trả lời cho wait là `tool_result` thường, không được là running result. Tài liệu khuyên ghi `A result arrived.` khi có kết quả, nhưng API không kiểm câu chữ này. Kết quả không có `status` là final result và đóng call (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Claude trả lời** — Claude đọc kết quả của job và báo người dùng, ví dụ test nào bị fail.",
          why: "Trong ví dụ của tài liệu, cả hội thoại cần ba request: giao việc, gửi running result, rồi gửi câu trả lời wait cùng kết quả sau 4 phút (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
      ],
    },
    {
      title: "Hai message app gửi cho một call",
      code: {
        lang: "json",
        lines: [
          ["{ \"role\": \"user\", \"content\": [", "bước 3: gửi ngay sau lời gọi"],
          "  { \"type\": \"tool_result\", \"tool_use_id\": \"toolu_01\",",
          "    \"content\": \"Started job 12. The tests are still running.\",",
          ["    \"status\": \"running\" } ] }", "first result là running nên call còn mở"],
          "",
          ["{ \"role\": \"user\", \"content\": [", "bước 6: gửi khi job xong, sau response gọi wait"],
          ["  { \"type\": \"tool_result\", \"tool_use_id\": \"toolu_02\",", "trả lời lời gọi wait"],
          "    \"content\": \"A result arrived.\" },",
          ["  { \"type\": \"tool_result\", \"tool_use_id\": \"toolu_01\",", "late result của run_tests"],
          ["    \"content\": \"227 passed, 1 failed: test_login\" } ] }", "không có status nên là final result"],
        ],
      },
    },
    {
      title: "Thuật ngữ",
      table: {
        head: ["Từ", "Nghĩa"],
        rows: [
          ["first result", "Kết quả nằm trong user message ngay sau lời gọi."],
          ["late result", "Mọi kết quả gửi sau đó cho cùng một lời gọi."],
          ["running result", "`tool_result` có `status: \"running\"`; call vẫn mở."],
          ["final result", "Mọi `tool_result` khác; kết quả này đóng call."],
          {
            cells: ["async call", "Lời gọi có first result là running result, chạy tới khi có final result."],
            why: "Các định nghĩa lấy từ mục Terms của tài liệu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools).",
          },
          ["progress update", "Late result cũng là running result, dùng để báo tiến độ."],
        ],
      },
    },
    {
      title: "Ba giá trị của status",
      table: {
        head: ["Giá trị", "Nghĩa"],
        rows: [
          ["`running`", "Call vẫn đang chạy và nhận thêm kết quả."],
          ["`completed`", "Call đã xong; khối không có cả `status` lẫn `is_error` cũng mang nghĩa này."],
          {
            cells: ["`failed`", "Call kết thúc bằng lỗi, giống `is_error: true`."],
            why: "Một khối không được có cả `status` và `is_error`, kể cả `is_error: false`. `content` của kết quả `failed` phải là text và không được rỗng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
          },
        ],
      },
    },
    {
      title: "Câu trả lời cho wait call",
      intro: "Câu chữ trong bảng là khuyến nghị của Anthropic; API không kiểm tra nó.",
      table: {
        head: ["Message trả lời wait", "Nội dung nên ghi"],
        rows: [
          ["Có late result, running hoặc final.", "`A result arrived.`"],
          ["Không có kết quả, vẫn còn call đang chạy.", "`No news. The wait ended after {seconds} seconds.`"],
          {
            cells: ["Không có kết quả, không còn call nào chạy.", "`No call is running.`"],
            why: "`{seconds}` là số giây nguyên app đã giữ wait call; không giữ thì ghi 0 (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
          },
        ],
      },
    },
    {
      title: "Giữ wait call hay trả lời ngay",
      points: [
        {
          t: "**Trả lời ngay** — không giữ wait call khi không còn call nào chạy, hoặc khi cùng response còn gọi tool khác.",
          why: "Không có call chạy thì không kết quả nào tới. Một message phải trả lời mọi lời gọi của response, nên giữ wait sẽ làm chậm first result của tool kia, kể cả server tool hay lời gọi MCP connector chưa có kết quả (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Người dùng nhắn giữa chừng** — app thôi giữ và trả lời wait call; late result đứng trước, tin nhắn của người dùng đứng cuối message.",
          why: "Nếu call vẫn chạy, tài liệu khuyên nối vào câu trả lời wait một đoạn dặn Claude trả lời người dùng ngay và không gọi `wait` trong response đó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
        {
          t: "**Text trước wait có thể ẩn** — text Claude viết trước khi gọi `wait` có thể về dạng khối `thinking` thay vì `text`.",
          why: "Trên một số model, khối đó rỗng ở chế độ hiển thị thinking mặc định. Nếu app cần đưa báo cáo giữa chừng tới người dùng, cho Claude một tool gửi tin nhắn, khai báo ngay request đầu và dặn trong system prompt chỉ dùng nó cho báo cáo (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-async-tool-calls).",
        },
      ],
    },
    {
      title: "Luật gửi late result",
      points: [
        {
          t: "**Có response của Claude ở giữa** — hai kết quả của cùng một call phải cách nhau ít nhất một response của Claude.",
          why: "API gộp các user message liền nhau, nên thêm một user message nữa không tách được hai kết quả. Kết quả xong trong lúc một request đang chạy thì gửi ở message sau response của request đó; vi phạm sẽ gặp lỗi `each tool_use must have a single result` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
        },
        {
          t: "**Một kết quả mỗi call** — mỗi message chỉ chứa một kết quả cho một call; output dồn lại thì gộp thành một khối.",
          why: "Khối gộp mang `status` của output mới nhất, các đoạn text nối bằng dấu xuống dòng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async). Progress update chỉ gửi phần output chưa gửi; mỗi update tốn một request và một response, nên gom những gì tới giữa hai request (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-async-tool-calls).",
        },
        {
          t: "**Kết quả đứng trước text** — các khối `tool_result` luôn đứng đầu user message; text của người dùng đi sau.",
          why: "Text đứng trước late result, kể cả khi nằm ở user message liền trước, gây lỗi `tool_result blocks must come before other content`, vì API gộp hai message đó lại (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
        },
        {
          t: "**Không gửi gì sau final result** — output tới muộn sau khi call đã đóng thì bỏ đi.",
          why: "Gửi tiếp gây lỗi `was sent after the call ended`; nếu Claude vẫn cần output đó, trả nó qua một tool khác, ví dụ tool báo trạng thái job. First result không có `status` là final dù text ghi \"đang chạy\", nên kết quả gửi sau gặp lỗi `unexpected tool_use_id` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
        },
        {
          t: "**Giữ lời gọi và tool** — không cắt lời gọi, các kết quả của nó hay định nghĩa tool khỏi các request sau.",
          why: "Call đang chạy cần lời gọi và mọi kết quả của nó trong `messages`; định nghĩa tool phải còn ở mọi request sau, kể cả khi call đã xong, nếu không request bị lỗi 400 (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async). Muốn Claude thôi gọi tool thì giữ định nghĩa và rút tool bằng khối `tool_removal`, tính năng còn ở bản beta; model chưa có tính năng này thì trả `failed` cho các lời gọi sau (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features).",
        },
        {
          t: "**Gọi lặp phải an toàn** — đôi khi Claude gọi lại tool chậm thay vì dùng late result; app trả job đang chạy, không chạy lại.",
          why: "Tài liệu nói trường hợp này hiếm, nhưng nếu chạy lần hai tốn tiền hoặc thay đổi dữ liệu thì tool phải trả job đang chạy hoặc kết quả đã lưu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async). Đây chính là idempotency như ở mọi API.",
        },
        {
          t: "**Bỏ response rỗng** — response kết thúc lượt mà không có khối nào thì không đưa vào `messages`.",
          why: "API vẫn nhận response rỗng có late result phía sau, nhưng Claude có thể gọi `wait` và không báo kết quả (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async). Khi bỏ response, kết quả mới vào chính user message cuối: thay running result đầu bằng final result, hoặc gộp với progress update (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-async-tool-calls).",
        },
      ],
    },
    {
      title: "Tiến độ, hạn chờ và kết thúc sớm",
      points: [
        {
          t: "**Progress update** — gửi late result có `status: \"running\"` để báo phần output mới trong lúc job vẫn chạy.",
          why: "Nội dung nên nói rõ việc vẫn đang chạy. Nếu running result cuối đã mang hết output, đóng call bằng final result ngắn như `Job 12 has finished.`; `completed` không có `content` vẫn hợp lệ nhưng Claude có thể gọi `wait` để chờ thêm (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-async-tool-calls).",
        },
        {
          t: "**Hạn chờ của app** — app tự đặt hạn dài hơn tool chậm nhất; quá hạn thì đóng các call còn chạy.",
          why: "Không có `timeout_seconds` lẫn `max_wait_seconds` thì một lần chờ không có hạn nào (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async). Vòng lặp mẫu của tài liệu chờ tối đa 30 phút sau `end_turn` rồi dừng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-loop).",
        },
        {
          t: "**Kết thúc sớm** — khi người dùng huỷ hoặc app tắt mà không còn gửi được kết quả thật, gửi `failed` result cho call.",
          why: "`content` mở đầu bằng mã job, thêm output chưa gửi, rồi kết bằng câu \"This tool call was stopped before it finished. Its outcome is unknown.\" Nếu không, lần sau gửi lại hội thoại thì call vẫn là `running` và Claude có thể chờ một kết quả không bao giờ tới (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-async-tool-calls).",
        },
        {
          t: "**`failed` không dừng job** — kết quả `failed` chỉ báo Claude rằng call đã đóng; app phải tự dừng job thật bằng code.",
          why: "API không điều khiển job của app: nó chỉ đọc trạng thái call từ `messages`. Job vẫn chạy thì vẫn tốn tài nguyên và có thể vẫn thay đổi dữ liệu (https://platform.claude.com/docs/en/agents-and-tools/tool-use/manage-async-tool-calls).",
        },
      ],
    },
    {
      title: "An toàn khi kết quả tới muộn",
      intro: "Chỉ ghi phần riêng của async tool. Prompt injection nói chung ở bài Bảo mật agent: prompt injection; quy trình duyệt ở bài Escalation & người duyệt.",
      points: [
        {
          t: "**Bước rủi ro ép bằng code** — deploy, hoàn tiền hay thanh toán chỉ chạy khi hồ sơ của app ghi rằng bước duyệt đã qua.",
          why: "Claude làm tiếp trong lúc call chạy, nên có thể gọi tool rủi ro trước khi bước duyệt hay bước kiểm tra xong. Hồ sơ duyệt phải do người duyệt hoặc hệ thống kiểm tra ghi, không lấy từ thứ Claude gửi hay text do tool chuyển tới (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-async-tool-output-safely).",
        },
        {
          t: "**Tra giá trị từ hồ sơ** — tool rủi ro nhận một ID rồi tự tra người nhận, số tiền hay địa chỉ.",
          why: "Ví dụ trong tài liệu: `issue_refund` chỉ nhận mã refund, và nếu không có bản duyệt thì trả `status: \"failed\"` mà không chi tiền (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-async-tool-output-safely). Giá trị lấy thẳng từ lời gọi của Claude có thể đã bị text độc hại lái đi.",
        },
        {
          t: "**Không tin output của tool** — first result, late result và output của tool khác khi call đang chạy đều có thể chứa prompt injection.",
          why: "Kết quả có thể tới rất lâu sau lời gọi, nên text trong output của tool khác dễ được viết cho giống kết quả đang chờ, và Claude đôi khi tin. Giữ output trong `tool_result`, ghi rõ nguồn của text bên thứ ba và đổi `<`, `>` thành `&lt;`, `&gt;` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-async-tool-output-safely).",
        },
        {
          t: "**Late result không phải lời duyệt** — message chỉ chứa late result do app tự gửi, người dùng không viết nó.",
          why: "Vì vậy đừng coi response tiếp theo là đã được người dùng đồng ý cho một bước rủi ro. Text bên ngoài như log người dùng dán hay tin nhắn app chuyển tiếp cũng có thể bị Claude coi là kết quả của call. Hãy ghi rõ nguồn và đừng gửi nó thành một user message riêng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/handle-async-tool-output-safely).",
        },
        {
          t: "**Mã tham chiếu không đáng tin** — API tự thêm text ngắn và một mã tham chiếu vào running result và late result.",
          why: "Mã này chỉ giúp Claude phân biệt các call, không phải `id` của lời gọi, và có thể hiện trong response hay thinking mà người dùng đọc được. Nó không chứng minh kết quả là thật. Text thêm vào tính vào input token, khoảng một hai token cho mỗi dòng output của late result (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
        },
      ],
    },
    {
      title: "Lời gọi nào có thể async, tính năng nào đi kèm",
      intro: "Tác vụ dài phía MCP server nằm ở bài MCP: hỏi lại giữa chừng và tác vụ dài.",
      table: {
        head: ["Lời gọi hoặc tính năng", "Với async tool"],
        rows: [
          {
            cells: ["Custom tool do request định nghĩa", "Có thể async; đây là loại lời gọi duy nhất làm được việc này."],
            why: "Tool phải còn được định nghĩa trong request suốt thời gian running result của nó nằm trong `messages` (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["Server tool, MCP connector", "Không thể async; API tự chạy các lời gọi này, app không gửi kết quả."],
            why: "Response có `server_tool_use` hoặc `mcp_tool_use` chưa có kết quả thì API chạy nó ở request sau; khi đó app không giữ wait call (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features).",
          },
          {
            cells: ["Bash, text editor, memory, computer use", "Không thể async; app trả một final result như với mọi lời gọi thường."],
            why: "Đây là client tool theo schema của Anthropic. Lời gọi tới wait tool và kết quả chứa khối `tool_reference` cũng không thể async. Agent chạy lệnh chậm qua bash tool thì nên có một custom tool riêng cho lệnh đó (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
          },
          {
            cells: ["Programmatic tool calling", "Lời gọi do code của Claude tạo ra không thể async."],
            why: "Code đó chỉ chờ kết quả khoảng 4 phút. Đặt `allowed_callers` của tool chậm là `[\"direct\"]` để Claude luôn gọi trực tiếp, vì lời gọi trực tiếp thì có thể async (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["Prompt caching", "Dùng được; late result nằm cuối `messages` nên thường không làm mất cache."],
            why: "Cache mất khi thêm wait tool giữa chừng, khi bỏ một response rỗng, hoặc khi một lần chờ dài hơn thời gian sống của cache. Muốn giữ cache lúc chờ lâu, gửi lại request trước đó với `max_tokens: 0` trước khi cache hết hạn (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features). Cơ chế cache nằm ở bài Prompt caching, batch & chi phí.",
          },
          {
            cells: ["Compaction", "Tham số `compaction` trả lỗi 400; compaction theo ngưỡng token vẫn dùng được."],
            why: "Lỗi xảy ra cả khi mọi call đã xong. Với compaction theo ngưỡng, nếu call còn chạy tại khối `compaction` thì giữ các message trước khối đó để call còn nhận được kết quả (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features).",
          },
          {
            cells: ["Message thread", "Dùng được nhưng thread sống ngắn, nên late result có thể nhận lỗi 404 `thread_not_found`."],
            why: "Khai báo wait tool ở create request vì continue request không gửi được `tools`. Late result đặt trong message đầu của continue request, trước mọi text. Gặp 404 thì phát lại hội thoại từ bản sao của app sang một thread mới (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features).",
          },
          {
            cells: ["Batch", "Không dùng được; request có wait tool hoặc `status` kết thúc với kết quả `errored`."],
            why: "Trong batch, lỗi này không phải 400 mà là kết quả `errored` của riêng request đó; gửi request ấy ngoài batch (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["Tool runner của SDK", "Không hỗ trợ; vòng lặp phải tự gọi Messages API."],
            why: "Tài liệu có bài mẫu tự viết vòng lặp async (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-loop). Muốn Anthropic chạy vòng lặp tool hộ app thì dùng async tool của Claude Managed Agents (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools).",
          },
          {
            cells: ["Structured outputs", "Dùng được, nhưng JSON trả về chưa chắc là kết quả cuối."],
            why: "Claude có thể kết thúc lượt khi call còn chạy. Thêm vào schema một trường báo việc đã xong, hoặc kiểm danh sách call đang chạy của app trước khi coi response là cuối (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features).",
          },
          {
            cells: ["Fallback model, advisor tool", "Mọi model fallback và model của advisor phải hỗ trợ async tool."],
            why: "Thiếu điều này thì request bị lỗi 400. Với `fallbacks: \"default\"`, API tự bỏ qua model fallback không hỗ trợ async tool (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools-with-other-features).",
          },
        ],
      },
    },
    {
      title: "Lỗi 400 hay gặp",
      intro: "Mọi lỗi dưới đây là `invalid_request_error`, trả về trước khi API gọi Claude. Thông báo thường mở đầu bằng đường dẫn tới khối gây lỗi.",
      table: {
        head: ["Thông báo (một phần)", "Nguyên nhân", "Cách sửa"],
        rows: [
          {
            cells: ["`needs an entry for the wait tool`", "Có running hoặc late result nhưng `tools` thiếu wait tool.", "Thêm wait tool; đổi tên custom tool đang tên `wait`."],
            why: "Nguyên nhân và cách sửa của các lỗi trong bảng lấy từ trang lỗi async tool (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["`only when the call's tool is a custom tool`", "Running result cho tool không phải custom, hoặc định nghĩa tool đã bị xoá.", "Trả một final result, hoặc đưa định nghĩa tool trở lại."],
            why: "Đường dẫn trong thông báo trỏ tới running result của call, có thể là một kết quả cũ dù request không gửi kết quả mới (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["`each tool_use must have a single result`", "Hai kết quả của một call không có response của Claude ở giữa.", "Gộp thành một khối, hoặc gửi phần sau ở message kế tiếp."],
            why: "Hai progress update liền nhau, hoặc một response bị bỏ vì rỗng hay bị `max_tokens` cắt, đều gây lỗi này (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["`unexpected tool_use_id`", "First result không có `status` nên call không async; kết quả sau bị thừa.", "Muốn gửi nhiều kết quả thì trả running result trước."],
            why: "Lỗi này cũng xảy ra khi app đã cắt các message chứa lời gọi, ví dụ lúc rút gọn lịch sử; khi đó đưa chúng trở lại từ bản sao của app (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["`status and is_error cannot be sent together`", "Một khối có cả hai trường, kể cả `is_error: false`.", "Giữ `status`, bỏ `is_error`; lỗi thì dùng `failed`."],
            why: "Nếu helper của SDK tự đặt `is_error`, hãy tự dựng khối `tool_result` thay vì dùng helper (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
          {
            cells: ["`does not support async tools`", "Model của request không hỗ trợ async tool.", "Đổi model, hoặc chuyển các async call về call thường."],
            why: "Trên Claude API, đọc `capabilities.async_tools.supported` từ Models API để kiểm model trước khi gửi (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools). Tổ chức bật HIPAA thì không dùng được async tool và gặp lỗi riêng (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tool-errors).",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Tool xong trong vài giây thì trả kết quả thường; async tool chỉ đáng dùng cho tool chạy hàng phút.",
      why: "Mỗi kết quả gửi sau thường tốn thêm một request và một response từ Claude (https://platform.claude.com/docs/en/agents-and-tools/tool-use/async-tools).",
    },
    {
      t: "Ghi mã job trong running result và lặp lại nó ở mọi late result khi nhiều call chạy cùng lúc.",
      why: "Mã job giúp Claude biết output thuộc call nào, và dùng được làm input cho tool khác như tool huỷ job (https://platform.claude.com/docs/en/agents-and-tools/tool-use/make-tool-calls-async).",
    },
  ],
  cards: [
    [
      "App trả `tool_result` không có `status` nhưng ghi \"đang chạy\". Gửi kết quả thật sau được không?",
      "Không. Kết quả không có `status` là final result, nên kết quả gửi sau bị lỗi `unexpected tool_use_id`. Phải trả `status: \"running\"` trước.",
    ],
    [
      "Claude gọi `wait` cùng lúc với một tool nhanh. App có giữ wait call không?",
      "Không. Một message phải trả lời mọi lời gọi của response, nên giữ wait sẽ làm chậm kết quả của tool nhanh.",
    ],
    [
      "Người dùng huỷ build đang chạy. App gửi gì cho call đó?",
      "Một `failed` result có mã job và câu báo call bị dừng, kết quả không rõ. App vẫn phải tự dừng build bằng code.",
    ],
  ],
});
