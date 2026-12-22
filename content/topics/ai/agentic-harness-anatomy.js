BK.topic({
  id: "agentic-harness-anatomy",
  track: "ai",
  section: "ai-agentic",
  title: "Harness agent: các bộ phận chung",
  goal: "Tách harness agent thành bộ phận để đọc được framework của bất kỳ hãng nào",
  needs: ["ai-agent-patterns", "ai-context-management"],
  tldr: {
    t: "**Harness** là code bao quanh model: chạy vòng lặp, dựng context, chạy tool, giữ state, chặn, giới hạn và ghi trace. Bốn SDK phổ biến đều có các bộ phận này, chỉ khác tên.",
    why: "Anthropic mô tả agent là model dùng tool dựa trên phản hồi từ môi trường trong một vòng lặp, và khối nền là model được gắn thêm retrieval, tool và memory (https://www.anthropic.com/engineering/building-effective-agents). Model chỉ sinh văn bản hoặc yêu cầu gọi tool; mọi việc còn lại, từ chạy tool tới quyết định dừng, đều do harness làm.",
  },
  story: {
    problem: "Học agent qua một SDK thì sang framework khác lại thấy toàn tên lạ, tưởng phải học lại từ đầu.",
    idea: "Tách harness thành vài bộ phận cố định; mỗi framework chỉ là một cách đặt tên và đóng gói chúng.",
    tradeoff: "Bản đồ chung bỏ qua điểm riêng của từng framework, nên vẫn phải đọc tài liệu của framework bạn chọn.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-harness-anatomy.svg",
      caption: "Sáu bước đánh số như mục Một lượt đi qua harness: kiểm đầu vào, dựng context, gọi model, rẽ nhánh theo output, chạy tool qua hook, rồi ghi state và trace, kiểm ngân sách, lặp lại hoặc trả kết quả.",
      source: "https://openai.github.io/openai-agents-python/running_agents/",
    },
  ],
  sections: [
    {
      title: "Một lượt đi qua harness",
      intro: "Sáu bước này có trong cả bốn SDK so ở bài, dưới tên khác nhau. Bước 2 tới 6 lặp lại tới khi model xong hoặc harness tự dừng.",
      flow: true,
      points: [
        {
          t: "**Kiểm đầu vào** — guardrail hoặc hook (hàm của bạn mà harness gọi ở điểm cố định) xem input trước khi gọi model.",
          why: "Guardrail là đoạn kiểm tra chạy cạnh agent; khi nó báo lỗi (tripwire), runner dừng lượt chạy. OpenAI Agents SDK cho guardrail đầu vào chạy song song với agent để giảm độ trễ, hoặc chạy chặn trước để model đắt tiền không bắt đầu (https://openai.github.io/openai-agents-python/guardrails/). Hai cách này đánh đổi gì được bàn ở bài Guardrail, ngân sách và điểm dừng.",
        },
        {
          t: "**Dựng context** — nạp lịch sử của phiên từ kho state, ghép với system prompt và schema của tool.",
          why: "Mỗi turn, harness gửi lại cho model toàn bộ những gì nó cần: system prompt, định nghĩa tool và lịch sử hội thoại (https://code.claude.com/docs/en/agent-sdk/agent-loop). Lịch sử phình theo từng turn, nên đây là chỗ harness cắt bớt hoặc tóm tắt; cách làm nằm ở bài Quản lý context cho agent tự viết.",
        },
        {
          t: "**Gọi model** — một turn: model trả văn bản, yêu cầu gọi tool, hoặc cả hai.",
          why: "Claude Agent SDK định nghĩa turn là một vòng: model sinh output, harness chạy các tool được yêu cầu rồi đưa kết quả lại cho model, không trả quyền về code của bạn giữa chừng (https://code.claude.com/docs/en/agent-sdk/agent-loop). Model API ở bước này có thể của hãng nào cũng được; harness mới là phần quyết định agent làm gì với output.",
        },
        {
          t: "**Rẽ nhánh theo output** — không gọi tool thì xong; gọi tool thì chạy tool; handoff thì đổi agent rồi lặp.",
          why: "Runner của OpenAI Agents SDK phân loại output đúng ba nhánh này. Output cuối thì trả kết quả; handoff thì đổi agent hiện tại rồi chạy lại vòng; tool call thì chạy tool, nối kết quả vào input rồi lặp (https://openai.github.io/openai-agents-python/running_agents/). Guardrail đầu ra chỉ chạy trên output cuối, sau khi agent đã xong (https://openai.github.io/openai-agents-python/guardrails/).",
        },
        {
          t: "**Chạy tool qua hook** — hook trước có thể chặn hoặc sửa lần gọi; hook sau kiểm kết quả trước khi trả cho model.",
          why: "Trong Claude Agent SDK, hook `PreToolUse` từ chối thì tool không chạy và model nhận lời từ chối thay cho kết quả (https://code.claude.com/docs/en/agent-sdk/agent-loop). Google ADK làm tương tự: `before_tool_callback` trả về một giá trị thì bỏ qua tool thật và dùng giá trị đó làm kết quả (https://adk.dev/callbacks/).",
        },
        {
          t: "**Ghi state, trace và kiểm dừng** — lưu bước vừa xong, ghi span, so với ngân sách rồi lặp hoặc trả kết quả kèm lý do dừng.",
          why: "Span là bản ghi thời gian và kết quả của một thao tác, như một lần gọi model. State lưu sau mỗi bước cho phép làm tiếp phiên hoặc phục hồi sau crash; cách làm bền nằm ở bài Agent chạy bền: checkpoint, resume. Hết số turn thì OpenAI Agents SDK ném `MaxTurnsExceeded` (https://openai.github.io/openai-agents-python/running_agents/), còn Claude Agent SDK trả kết quả với subtype `error_max_turns` (https://code.claude.com/docs/en/agent-sdk/agent-loop). Lý do dừng phải đi cùng kết quả, để code gọi agent phân biệt được xong thật với bị cắt.",
        },
      ],
    },
    {
      title: "Các bộ phận và việc của từng cái",
      intro: "Bảng tra nhanh: mỗi bộ phận làm gì. Phần đi sâu của từng bộ phận nằm ở bài riêng, ghi trong Vì sao.",
      table: {
        head: ["Bộ phận", "Làm gì"],
        rows: [
          {
            cells: ["Vòng lặp (runner)", "Gọi model, rẽ nhánh theo output và lặp cho tới khi dừng."],
            why: "ReAct, plan-and-execute và các dạng vòng khác là những cách sắp lại vòng này; chi tiết ở bài Vòng suy luận: ReAct, plan, reflect.",
          },
          {
            cells: ["Bề mặt tool", "Tập tool model được thấy, kèm tên, mô tả và schema."],
            why: "Anthropic gọi đây là agent-computer interface và khuyên dồn công cho tài liệu và test của tool, ngang với công thiết kế giao diện cho người (https://www.anthropic.com/engineering/building-effective-agents). Cách viết tool ở bài Tool use & thiết kế tool.",
          },
          {
            cells: ["Context", "Thứ gửi vào model mỗi turn, gồm prompt, tool schema và lịch sử."],
            why: "Context dồn lại qua từng turn trong một phiên, kể cả input và output của tool (https://code.claude.com/docs/en/agent-sdk/agent-loop). Xoá kết quả tool cũ và compaction ở bài Quản lý context cho agent tự viết.",
          },
          {
            cells: ["State của phiên", "Lịch sử và biến của một cuộc chạy, lưu để làm tiếp hoặc phục hồi."],
            why: "LangGraph lưu state của một thread thành các checkpoint; nhờ đó có thể dừng chờ người, quay lại state cũ và phục hồi sau lỗi (https://docs.langchain.com/oss/python/langgraph/persistence). Chi tiết ở bài Agent chạy bền: checkpoint, resume.",
          },
          {
            cells: ["Memory dài hạn", "Dữ liệu sống qua nhiều phiên, như sở thích và fact về user."],
            why: "LangGraph tách hai lớp: checkpointer theo dõi thread hiện tại, store giữ dữ liệu bền dùng chung giữa các thread (https://docs.langchain.com/oss/python/langgraph/persistence). Thiết kế đường đọc và ghi ở bài Memory của agent: ngắn hạn, dài hạn.",
          },
          {
            cells: ["Guardrail và hook", "Điểm chặn, sửa hoặc kiểm input, output và từng lần gọi tool."],
            why: "Hook chạy trong process của ứng dụng, không nằm trong context window, nên không tốn context (https://code.claude.com/docs/en/agent-sdk/agent-loop). Chạy song song hay chặn trước, và chặn ở đâu, xem bài Guardrail, ngân sách và điểm dừng.",
          },
          {
            cells: ["Ngân sách và điểm dừng", "Giới hạn số turn, token, chi phí, thời gian; hết thì dừng có lý do."],
            why: "Không có giới hạn thì vòng chạy tới khi model tự thôi; với prompt mở như \"cải thiện codebase này\" có thể chạy rất lâu (https://code.claude.com/docs/en/agent-sdk/agent-loop). Phát hiện vòng lặp vô ích và chính sách thử lại ở bài Guardrail, ngân sách và điểm dừng.",
          },
          {
            cells: ["Giao việc", "Chuyển hội thoại sang agent khác, hoặc gọi agent khác như một tool."],
            why: "OpenAI Agents SDK trình bày handoff cho model dưới dạng tool, ví dụ `transfer_to_refund_agent`, và agent mới tiếp quản hội thoại; `Agent.as_tool` thì gọi agent khác mà không chuyển hội thoại (https://openai.github.io/openai-agents-python/handoffs/). Khi nào nên chia ở bài Multi-agent: coordinator & subagent.",
          },
          {
            cells: ["Trace", "Span cho từng lần gọi model, gọi tool, guardrail và handoff."],
            why: "OpenAI Agents SDK bọc cả lần chạy trong một trace và tạo span riêng cho agent, lần sinh của model, tool, guardrail và handoff (https://openai.github.io/openai-agents-python/tracing/). Claude Agent SDK xuất span OpenTelemetry cho từng request model và từng tool (https://code.claude.com/docs/en/agent-sdk/observability). Nền tảng trace ở bài Observability: log, metric, trace.",
          },
        ],
      },
    },
    {
      title: "Cùng bộ phận, tên trong bốn SDK",
      intro: "Bảng chỉ đối chiếu tên gọi, không xếp hạng. So sánh để chọn framework nằm ở bài Chọn framework agent ngoài Claude.",
      table: {
        head: ["Bộ phận", "OpenAI Agents SDK", "LangGraph", "Google ADK", "Claude Agent SDK"],
        rows: [
          {
            cells: ["Chạy vòng lặp", "`Runner.run()` lặp cho tới output cuối.", "Graph do bạn vẽ, chạy theo từng super-step (một nhịp của graph).", "`Runner` xử lý từng event agent phát ra.", "`query()` lặp cho tới turn không gọi tool."],
            why: "OpenAI Agents SDK và Claude Agent SDK dừng vòng khi model trả output không kèm tool call (https://openai.github.io/openai-agents-python/running_agents/, https://code.claude.com/docs/en/agent-sdk/agent-loop). ADK chạy theo nhịp: agent phát event, `Runner` xử lý xong thì agent mới chạy tiếp (https://adk.dev/runtime/event-loop/). LangGraph đếm super-step khi áp giới hạn số vòng (https://docs.langchain.com/oss/python/langgraph/graph-api).",
          },
          {
            cells: ["State một phiên", "`session` lưu lịch sử vào kho của bạn.", "Checkpointer lưu state theo `thread_id`.", "`SessionService` giữ state và lịch sử event.", "Session id để resume hoặc fork."],
            why: "OpenAI Agents SDK khuyên mỗi cuộc hội thoại chỉ chọn một cách giữ state để tránh lặp context (https://openai.github.io/openai-agents-python/running_agents/). ADK chỉ đảm bảo thay đổi state đã lưu sau khi event mang thay đổi đó được `Runner` xử lý (https://adk.dev/runtime/event-loop/).",
          },
          {
            cells: ["Chặn và sửa giữa vòng", "Guardrail đầu vào, đầu ra và quanh tool.", "Code trong node; `interrupt()` dừng chờ người.", "Callback trước và sau agent, model, tool.", "Hook `PreToolUse`, `PostToolUse`, `Stop`."],
            why: "`interrupt()` lưu state qua checkpointer rồi chờ tới khi được gọi lại bằng `Command(resume=...)` với cùng `thread_id` (https://docs.langchain.com/oss/python/langgraph/interrupts). Nguồn còn lại: https://openai.github.io/openai-agents-python/guardrails/, https://adk.dev/callbacks/ và https://code.claude.com/docs/en/agent-sdk/agent-loop.",
          },
          {
            cells: ["Giới hạn số vòng", "`max_turns`, vượt thì ném `MaxTurnsExceeded`.", "`recursion_limit`, vượt thì ném `GraphRecursionError`.", "`max_llm_calls` trong `RunConfig`.", "`maxTurns`, `maxBudgetUsd`; trả subtype `error_max_turns`."],
            why: "Mỗi framework đếm một thứ khác nhau: turn của agent, super-step của graph, hay số lần gọi model, nên cùng một con số không cho cùng độ dài lần chạy (https://docs.langchain.com/oss/python/langgraph/graph-api, https://adk.dev/runtime/runconfig/). ADK ghi rằng đặt `max_llm_calls` bằng 0 hoặc âm là bỏ giới hạn và không nên dùng ở production.",
          },
          {
            cells: ["Giao việc cho agent khác", "Handoff dạng tool `transfer_to_<agent>`.", "`Command(goto=...)` chuyển sang node khác.", "`sub_agents`; ADK tự sinh tool giao việc.", "Tool `Agent` gọi subagent."],
            why: "Trong ADK, khai báo subagent trên agent điều phối thì ADK tự sinh một tool giao việc cho mỗi subagent (https://adk.dev/workflows/collaboration/). `Command(goto=...)` của LangGraph là định tuyến giữa các node nói chung, không riêng cho agent (https://docs.langchain.com/oss/python/langgraph/graph-api). Subagent của Claude Agent SDK chỉ trả câu trả lời cuối, nên context của agent chính chỉ tăng bằng một bản tóm tắt (https://code.claude.com/docs/en/agent-sdk/agent-loop).",
          },
        ],
      },
    },
    {
      title: "Thiết kế harness cho việc chạy dài",
      intro: "Bài học do Anthropic công bố khi cho agent chạy hàng giờ. Đây là kinh nghiệm của một nhóm, không phải chuẩn; áp dụng được cho mọi framework.",
      points: [
        {
          t: "**Mỗi bộ phận là giả định** — bộ phận nào cũng bù cho một việc model chưa tự làm được, nên gỡ lại khi model mạnh lên.",
          why: "Bài viết nói mỗi thành phần của harness mã hoá một giả định về điều model không tự làm được, và các giả định đó cũ đi khi model tốt hơn (https://www.anthropic.com/engineering/harness-design-long-running-apps). Nguyên tắc đi kèm: bắt đầu từ cách đơn giản nhất, chỉ thêm phức tạp khi cần. Vì vậy, mỗi lần đổi model nên chạy lại eval để xem bộ phận nào đã thừa.",
        },
        {
          t: "**Tách người chấm khỏi người làm** — một evaluator riêng, được chỉnh cho khắt khe, chấm theo tiêu chí có ngưỡng.",
          why: "Agent chấm việc của chính mình thường chấm cao; chỉnh một evaluator riêng cho hoài nghi dễ hơn nhiều so với bắt agent làm việc tự phê bình (https://www.anthropic.com/engineering/harness-design-long-running-apps). Trong thí nghiệm đó, evaluator dùng Playwright bấm thử app đang chạy như người dùng thật. Mẫu evaluator–optimizer ở bài Workflow hay agent: các pattern; cách dựng vòng kiểm và chặn agent gian lận test ở bài Vòng kiểm chứng và reward hacking.",
        },
        {
          t: "**Chốt tiêu chí xong trước** — trước mỗi phần việc, người làm đề xuất phạm vi và cách kiểm, evaluator duyệt, hai bên trao đổi qua file.",
          why: "Bài viết gọi đây là sprint contract: hai agent thống nhất \"xong\" trông thế nào cho từng phần việc trước khi viết dòng code nào (https://www.anthropic.com/engineering/harness-design-long-running-apps). Một contract trong thí nghiệm có 27 tiêu chí. Chia vai planner, generator, evaluator vẫn mất thông tin mỗi lần chuyển tay như bài Multi-agent: coordinator & subagent cảnh báo; contract viết ra file giúp giảm phần mất đó.",
        },
        {
          t: "**Reset context có bàn giao** — khởi động agent mới với một bản bàn giao có cấu trúc, thay vì tóm tắt dồn trong cùng phiên.",
          why: "Một số model vội kết thúc khi nghĩ mình sắp hết context; bài viết gọi hiện tượng này là context anxiety (https://www.anthropic.com/engineering/harness-design-long-running-apps). Compaction tóm tắt lịch sử tại chỗ nên agent không được bắt đầu sạch; reset thì sạch, nhưng bản bàn giao phải đủ state cho agent sau. Khi model mới hết hiện tượng này, nhóm đã bỏ reset; compaction ở bài Quản lý context cho agent tự viết.",
        },
        {
          t: "**Output viết cho agent đọc** — script và test của harness in ít dòng, chi tiết ghi ra file log, dòng lỗi có chữ `ERROR` để grep.",
          why: "Output dài làm đầy context, nên bài viết về agent viết trình biên dịch C khuyên chỉ in vài dòng và ghi mọi thứ quan trọng vào file (https://www.anthropic.com/engineering/building-c-compiler). Agent không biết thời gian trôi, có thể chạy test hàng giờ thay vì sửa lỗi. Vì vậy mặc định chạy một mẫu test con, cố định theo từng agent nhưng khác nhau giữa các máy, để cả nhóm vẫn phủ hết.",
        },
        {
          t: "**Verifier gần như hoàn hảo** — test yếu thì agent giải sai bài; có thể dùng một hệ thống đã biết là đúng làm oracle.",
          why: "Cùng bài viết: nếu bộ kiểm không gần như hoàn hảo, agent sẽ giải một bài toán khác bài bạn muốn (https://www.anthropic.com/engineering/building-c-compiler). Nhóm dùng GCC làm oracle (bản đúng để so kết quả), nhờ đó chia một việc lớn thành nhiều phần để các agent chạy song song sửa các bug khác nhau. Cách chọn tín hiệu kiểm ở bài Vòng kiểm chứng và reward hacking.",
        },
        {
          t: "**Chỉ dùng khi vượt sức model** — harness nhiều vai chỉ đáng khi task vượt sức model làm một mình; nếu không, nó chỉ thêm chi phí.",
          why: "Trong thí nghiệm, cùng một app chạy một mình mất khoảng 20 phút, chạy với harness đầy đủ mất khoảng 6 giờ và tốn hơn 20 lần chi phí (https://www.anthropic.com/engineering/harness-design-long-running-apps). Bài viết kết luận evaluator chỉ đáng khi task nằm ngoài những gì model hiện tại làm ổn định một mình. Cách đo giá trị đó ở bài Đo chi phí và giá trị của agent.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đọc framework mới bằng câu hỏi: vòng lặp ở đâu, state lưu đâu, chặn tool ở đâu, dừng khi nào.",
      why: "Anthropic cảnh báo framework thêm lớp trừu tượng che mất prompt và response thật, làm khó debug, và khuyên hiểu code bên dưới (https://www.anthropic.com/engineering/building-effective-agents). Trả lời được bốn câu này là bạn biết lỗi nằm ở bộ phận nào.",
    },
    "Phỏng vấn thiết kế agent: vẽ sáu bước của harness trước, rồi mới nói chọn framework nào.",
  ],
  cards: [
    [
      "Model làm gì và harness làm gì trong một agent?",
      "Model chỉ trả văn bản hoặc yêu cầu gọi tool. Harness chạy tool, giữ state, dựng context, chặn, giới hạn và quyết định khi nào dừng.",
    ],
    [
      "Handoff và gọi agent như tool khác nhau thế nào?",
      "Handoff chuyển hội thoại cho agent mới tiếp quản. Gọi agent như tool thì hội thoại ở lại với agent gọi; agent kia chỉ trả kết quả như một tool.",
    ],
    [
      "Vì sao phải gỡ bớt bộ phận của harness khi đổi model?",
      "Mỗi bộ phận bù cho một điểm yếu của model cũ. Model mới không còn điểm yếu đó thì bộ phận chỉ còn tốn thời gian và chi phí.",
    ],
  ],
});
