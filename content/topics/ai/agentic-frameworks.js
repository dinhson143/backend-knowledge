BK.topic({
  id: "agentic-frameworks",
  track: "ai",
  section: "ai-agentic",
  title: "Chọn framework agent ngoài Claude",
  goal: "So các framework agent theo khối chung và chọn bậc đơn giản nhất đủ dùng",
  needs: ["agentic-harness-anatomy"],
  tldr: {
    t: "Framework agent nào cũng có cùng vài khối: agent, giao việc, đường đi cố định, state, guardrail, tracing. Chỉ dùng framework khi hàm thường và gọi API trực tiếp không còn đủ.",
    why: "Tên gọi khác nhau nhưng việc giống nhau: OpenAI Agents SDK gọi là handoff và guardrail, Microsoft Agent Framework gọi là workflow và middleware, LangGraph gọi là graph và checkpointer. Biết khối nào mình cần thì so framework theo khối đó, không theo độ nổi tiếng. Anthropic khuyên bắt đầu bằng gọi API trực tiếp vì framework thêm tầng che prompt và response (https://www.anthropic.com/engineering/building-effective-agents).",
  },
  story: {
    problem: "Mỗi framework đặt tên riêng cho cùng một khái niệm, nên người mới so sai và chọn theo độ nổi tiếng.",
    idea: "Đặt mọi framework lên cùng bộ khối chung, rồi leo bậc từ hàm thường tới harness có sẵn.",
    tradeoff: "Framework bớt code lặp nhưng che prompt, đổi API nhanh và buộc bạn vào khái niệm riêng của nó.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-frameworks.svg",
      caption: "Sáu bậc đánh số khớp mục \"Leo bậc: hàm, API, framework hay harness\", còn cột phải là sáu khối chung mà framework nào cũng có dưới tên khác nhau.",
      source: "https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview",
    },
  ],
  sections: [
    {
      title: "Leo bậc: hàm, API, framework hay harness",
      intro: "Chỉ lên bậc kế khi bậc dưới không đủ cho việc của bạn. Sáu bậc khớp số trên sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Thử một hàm thường** — nếu viết được hàm xác định cho việc đó, dùng hàm thay cho agent.",
          why: "Trang tổng quan của Microsoft Agent Framework ghi thẳng: nếu viết được một function để xử lý việc thì làm vậy, đừng dùng AI agent (https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview). Hàm cho cùng kết quả mỗi lần, test được và không tốn lượt gọi model. Agent thêm độ trễ, chi phí và kết quả thay đổi giữa các lần chạy.",
        },
        {
          t: "**Gọi API model trực tiếp** — khi một lần gọi model, có thể kèm tool, là đủ, tự viết vài dòng gọi API.",
          why: "Anthropic khuyên bắt đầu bằng gọi API LLM trực tiếp vì nhiều pattern chỉ cần vài dòng code (https://www.anthropic.com/engineering/building-effective-agents). Framework làm dễ việc gọi model, khai báo tool và nối các lần gọi, nhưng tầng trừu tượng của nó che prompt và response nên khó debug hơn. Bài viết cũng cảnh báo hiểu sai điều framework làm ngầm là nguồn lỗi hay gặp.",
        },
        {
          t: "**Code điều phối bước cố định** — khi các bước biết trước, code quyết thứ tự, còn model chỉ làm việc trong từng bước.",
          why: "OpenAI gọi cách này là orchestrating via code và nêu nó dễ đoán hơn về tốc độ, chi phí và chất lượng so với để model quyết đường đi (https://openai.github.io/openai-agents-python/multi_agent/). Bảng của Microsoft cũng chọn workflow khi quy trình có bước rõ, cần kiểm soát thứ tự, hoặc nhiều agent và hàm phải phối hợp. Các hình workflow thường gặp nằm ở bài \"Workflow hay agent: các pattern\".",
        },
        {
          t: "**Vòng agent của framework** — khi việc mở và model phải tự chọn tool, dùng vòng agent mà framework dựng sẵn.",
          why: "Vòng của OpenAI Agents SDK gọi model; gặp output cuối thì dừng, gặp handoff thì đổi agent, gặp tool call thì chạy tool, nối kết quả rồi lặp (https://openai.github.io/openai-agents-python/running_agents/). Vượt `max_turns` thì vòng ném `MaxTurnsExceeded`. Pydantic AI, CrewAI và Microsoft Agent Framework đều có vòng tương tự, nên bạn không phải tự viết lại phần lặp, giao việc và tracing. Các bộ phận của vòng lặp nằm ở bài \"Harness agent: các bộ phận chung\".",
        },
        {
          t: "**Graph khi cần giữ state** — khi phải dừng, resume hay sửa state giữa chừng, dựng graph hoặc workflow tường minh.",
          why: "LangGraph tự mô tả là framework và runtime orchestration mức thấp cho agent có state, chạy lâu; nó không che prompt và không ép một kiến trúc agent cố định (https://docs.langchain.com/oss/python/langgraph/overview). Docs khuyên dùng LangGraph khi cần kiểm soát tường minh state và đường đi, còn muốn vòng agent dựng sẵn thì dùng LangChain agents. Checkpointer lưu state của từng thread, nhờ đó có human-in-the-loop, time travel và fault tolerance (https://docs.langchain.com/oss/python/langgraph/persistence). Cách resume và dọn checkpoint nằm ở bài \"Agent chạy bền: checkpoint, resume\".",
        },
        {
          t: "**Harness có sẵn hoặc được host** — khi không muốn tự vận hành vòng lặp, context và sandbox, dùng harness dựng sẵn.",
          why: "Microsoft có Harness Agent cho việc dài nhiều bước, kèm sẵn lập kế hoạch và todo, nén context, truy cập file và memory, duyệt tool và observability (https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview). Google ADK có managed agents do Google host, kèm tool chạy phía server như web search và chạy code (https://adk.dev/agents/). Phía Claude, lựa chọn tương ứng nằm ở bài \"Claude Agent SDK\" và \"Claude Managed Agents\". Đổi lại, bạn theo cách làm của nhà cung cấp và ít quyền chỉnh từng bước hơn.",
        },
      ],
    },
    {
      title: "Khối chung, mỗi framework một tên",
      intro: "Đọc tài liệu framework mới, hãy tìm sáu khối này trước. Chi tiết từng khối nằm ở bài riêng.",
      table: {
        head: ["Khối", "Làm gì", "Tên ở vài framework"],
        rows: [
          {
            cells: ["Agent", "Gói model, instructions và tool thành một đơn vị gọi được.", "`Agent` ở OpenAI Agents SDK, ADK, Microsoft Agent Framework, Pydantic AI."],
            why: "OpenAI Agents SDK định nghĩa agent là LLM có instructions và tool (https://openai.github.io/openai-agents-python/). ADK mô tả agent là đơn vị tự chạy để đạt mục tiêu, gồm model, instructions và tool tuỳ chọn (https://adk.dev/agents/).",
          },
          {
            cells: ["Giao việc", "Một agent chuyển cuộc hội thoại hoặc gọi agent khác như tool.", "Handoff và `as_tool()` ở OpenAI, coordinator với sub-agent ở ADK."],
            why: "Với agent-as-tool, agent quản lý giữ cuộc hội thoại và chỉ nhờ chuyên gia làm một việc con; với handoff, chuyên gia thành agent đang hoạt động cho phần còn lại của lượt (https://openai.github.io/openai-agents-python/multi_agent/). ADK gọi kiểu một agent điều phối nhiều sub-agent là collaborative workflow (https://adk.dev/workflows/). Cách chia việc và viết lời giao việc nằm ở bài \"Multi-agent: coordinator & subagent\".",
          },
          {
            cells: ["Đường đi cố định", "Code quyết thứ tự các bước; model chỉ làm việc trong từng bước.", "Graph ở LangGraph và ADK, Flow ở CrewAI, workflow ở Microsoft và LlamaIndex."],
            why: "Graph workflow của ADK trộn agent với node code xác định trong cùng một graph (https://adk.dev/workflows/). Workflow của Microsoft nối agent và function qua đường chạy tường minh, dạng hàm hoặc graph (https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview).",
          },
          {
            cells: ["State và session", "Giữ hội thoại và trạng thái giữa các lượt và qua lần crash.", "Session ở OpenAI và Microsoft, checkpointer ở LangGraph, `@persist` ở CrewAI."],
            why: "OpenAI Agents SDK coi session là lớp memory bền giữ context trong vòng agent (https://openai.github.io/openai-agents-python/). Cách lưu, resume và rẽ nhánh state nằm ở bài \"Agent chạy bền: checkpoint, resume\"; memory qua nhiều phiên nằm ở bài \"Memory của agent: ngắn hạn, dài hạn\".",
          },
          {
            cells: ["Chặn và kiểm", "Kiểm input, output hoặc lời gọi tool trước khi chạy tiếp.", "Guardrail ở OpenAI Agents SDK, middleware ở Microsoft Agent Framework."],
            why: "OpenAI có guardrail cho input, cho output và cho từng lần gọi tool; khi tripwire bật, lần chạy dừng bằng exception (https://openai.github.io/openai-agents-python/guardrails/). Microsoft dùng middleware để chặn hành động của agent (https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview). Đặt chốt chặn, ngân sách và điểm dừng ở đâu nằm ở bài \"Guardrail, ngân sách và điểm dừng\".",
          },
          {
            cells: ["Tracing", "Ghi mỗi lần gọi model, gọi tool và giao việc thành span.", "Trace và span ở OpenAI, OpenTelemetry ở Pydantic AI, LangSmith cho LangGraph."],
            why: "OpenAI Agents SDK bật tracing mặc định: một trace là một lần chạy trọn vẹn, gồm các span cho lần chạy agent, lần sinh của LLM, tool, guardrail và handoff (https://openai.github.io/openai-agents-python/tracing/). Pydantic AI ghi trace theo chuẩn OpenTelemetry nên gửi được tới backend OTel bất kỳ (https://pydantic.dev/docs/ai/overview/). LangGraph để phần trace và đánh giá cho LangSmith (https://docs.langchain.com/oss/python/langgraph/overview).",
          },
        ],
      },
    },
    {
      title: "Bảy framework trên cùng bản đồ",
      intro: "Cột giữa cho biết bạn viết đường đi cố định bằng gì, vì đó là chỗ các framework khác nhau nhiều nhất.",
      table: {
        head: ["Framework", "Đơn vị trung tâm", "Đường đi cố định viết bằng", "Hợp khi"],
        rows: [
          {
            cells: ["OpenAI Agents SDK", "Ít primitive: agent, handoff hoặc agent-as-tool, guardrail.", "Code Python thường gọi và nối các agent.", "Cần vòng agent nhẹ, học nhanh, có tracing sẵn."],
            why: "Trang chủ nêu ba primitive: agent, agent-as-tool hoặc handoff, và guardrail; session và tracing là tính năng đi kèm (https://openai.github.io/openai-agents-python/). Nguyên tắc thiết kế là đủ tính năng để đáng dùng nhưng ít primitive để học nhanh. SDK dùng chính tính năng của Python để điều phối thay vì bắt học abstraction mới.",
          },
          {
            cells: ["Google ADK", "Agent gồm model, instructions và tool; có cả managed agent.", "Graph workflow trộn agent với node code xác định.", "Cần cả agent điều phối sub-agent lẫn graph tường minh."],
            why: "Sequential, Loop và Parallel là template workflow chạy theo logic định sẵn, không hỏi model để quyết thứ tự (https://adk.dev/agents/workflow-agents/). Docs đánh dấu các template này là deprecated và khuyên chuyển sang graph workflow. ADK còn có agent routing ở mức thử nghiệm để chọn agent lúc chạy, dùng cho fallback và A/B test (https://adk.dev/workflows/).",
          },
          {
            cells: ["LangGraph", "Runtime mức thấp cho agent có state, chạy lâu.", "Graph gồm node và cạnh; checkpointer lưu state.", "Cần kiểm soát tường minh state và đường đi."],
            why: "LangGraph không che prompt và chạy được không cần LangChain; LangChain là lớp cao hơn với abstraction cho model, tool và vòng agent (https://docs.langchain.com/oss/python/langgraph/overview). Docs khuyên bắt đầu bằng LangChain agents hoặc Deep Agents nếu chỉ cần vòng agent dựng sẵn.",
          },
          {
            cells: ["CrewAI", "Crew là nhóm agent; Flow điều phối crew theo event.", "Decorator `@start`, `@listen`, `@router` trên method của Flow.", "Ghép nhóm agent vào quy trình có nhánh và state."],
            why: "`@listen` chạy một method khi method khác xong; `@router` rẽ nhánh theo nhãn mà method trả về; `or_` và `and_` gộp nhiều điều kiện kích hoạt (https://docs.crewai.com/en/concepts/flows). State của Flow là dict tự do hoặc model Pydantic có kiểu. `@persist` lưu state, mặc định vào SQLite, để chạy tiếp sau khi restart.",
          },
          {
            cells: ["Microsoft Agent Framework", "Kế thừa trực tiếp AutoGen và Semantic Kernel.", "Workflow dạng hàm hoặc graph nối agent với function.", "Dùng .NET hoặc Python, cần middleware và telemetry."],
            why: "Docs nói framework do chính hai nhóm AutoGen và Semantic Kernel làm, gộp abstraction agent đơn giản của AutoGen với tính năng doanh nghiệp của Semantic Kernel như session, type safety và telemetry (https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview). Framework có bốn mảng: agent, Harness Agent, workflow và integration; dự án AutoGen hay Semantic Kernel cũ có hướng dẫn migration riêng.",
          },
          {
            cells: ["Pydantic AI", "Vòng agent có kiểu chặt, đổi model bằng một chuỗi.", "Pydantic Graph khi một vòng agent không đủ.", "Cần output validate theo schema và dependency injection có kiểu."],
            why: "Output được kiểm theo model Pydantic, nên lần chạy trả đúng kiểu đã khai báo; dependency đi vào tool và instructions qua `RunContext` (https://pydantic.dev/docs/ai/overview/). Agent chạy được trên engine durable execution như Temporal, DBOS hay Prefect để sống qua restart.",
          },
          {
            cells: ["LlamaIndex Workflows", "Ứng dụng chia thành step, chạy theo event.", "Step nhận một event, trả event; kiểu event quyết step kế.", "Đã dùng LlamaIndex và cần luồng xử lý gồm nhiều step rõ ràng."],
            why: "`StartEvent` mang input của lần chạy, còn trả `StopEvent` thì workflow dừng ngay và trả kết quả (https://developers.llamaindex.ai/python/framework/understanding/workflows/). Event là object Pydantic do bạn định nghĩa; state dùng chung trong một lần chạy nằm ở context.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi chọn framework",
      points: [
        {
          t: "**Không thấy prompt thật** — framework tự ghép prompt và parse response, nên lỗi nằm ở chỗ bạn không đọc tới.",
          why: "Anthropic nêu tầng trừu tượng của framework che prompt và response bên dưới nên khó debug, và dễ khiến người dùng thêm độ phức tạp không cần (https://www.anthropic.com/engineering/building-effective-agents). Bật tracing và đọc request thật gửi tới model trước khi tin vào hành vi mặc định.",
        },
        {
          t: "**Mặc định không như bạn nghĩ** — đọc kỹ guardrail chạy ở đâu và khi nào trước khi dựa vào nó.",
          why: "Ở OpenAI Agents SDK, input guardrail mặc định chỉ chạy cho agent đầu tiên, và output guardrail chỉ chạy cho agent cuối cùng (https://openai.github.io/openai-agents-python/guardrails/). Input guardrail mặc định chạy song song với agent, nên khi tripwire bật thì agent có thể đã tốn token hoặc đã gọi tool. Muốn chặn trước, đặt `run_in_parallel=False`.",
        },
        {
          t: "**API đổi nhanh** — abstraction của framework bị đổi tên hoặc deprecated trong vài phiên bản.",
          why: "ADK đã đánh dấu các template workflow Sequential, Loop và Parallel là deprecated để chuyển sang graph (https://adk.dev/agents/workflow-agents/). AutoGen và Semantic Kernel được thay bằng Microsoft Agent Framework, kèm hướng dẫn migration (https://learn.microsoft.com/en-us/agent-framework/overview/agent-framework-overview). Ghim phiên bản và đọc changelog trước mỗi lần nâng cấp.",
        },
        {
          t: "**Bị buộc vào khái niệm riêng** — càng dùng nhiều khối riêng của framework, đổi framework sau này càng tốn.",
          why: "Tool, prompt và logic nghiệp vụ là phần đắt nhất để viết lại. Giữ tool là hàm thường, prompt là chuỗi tách riêng, và để framework chỉ lo phần nối các bước. Khi đó đổi framework chủ yếu là viết lại lớp điều phối mỏng.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bắt đầu bằng vòng gọi API tự viết; chuyển sang framework khi thấy mình đang tự viết lại checkpoint, giao việc hay tracing.",
      why: "Lúc đó bạn đã biết mình cần khối nào, nên chọn được framework mạnh ở đúng khối đó. Chọn trước khi biết thì dễ mang theo abstraction không dùng tới.",
    },
    {
      t: "Bị hỏi \"dùng framework nào\", hãy trả lời bằng các khối việc đó cần, rồi mới nêu tên framework.",
      why: "Ba câu nên trả lời trước: đường đi do code hay model quyết, state lưu ở đâu để resume, và kiểm gì trước khi gọi tool. Tên framework chỉ là chỗ các khối đó đã có sẵn.",
    },
  ],
  cards: [
    [
      "Handoff khác agent-as-tool ở điểm nào?",
      "Với agent-as-tool, agent quản lý giữ cuộc hội thoại và nhận lại kết quả. Với handoff, chuyên gia nắm phần còn lại của lượt.",
    ],
    [
      "Theo Microsoft, khi nào chọn workflow thay vì agent?",
      "Khi quy trình có bước rõ, cần kiểm soát thứ tự, hoặc nhiều agent và hàm phải phối hợp. Viết được hàm thì dùng hàm.",
    ],
    [
      "LangGraph khác LangChain agents thế nào?",
      "LangGraph là runtime mức thấp để tự dựng graph và kiểm soát state. LangChain agents cho vòng agent dựng sẵn ở mức cao hơn.",
    ],
  ],
});
