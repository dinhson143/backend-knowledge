BK.topic({
  id: "agentic-durable-state",
  track: "ai",
  section: "ai-agentic",
  title: "Agent chạy bền: checkpoint, resume",
  goal: "Giữ agent chạy dài sống qua crash, deploy và nhiều giờ chờ người duyệt",
  needs: ["agentic-harness-anatomy", "durable-execution"],
  tldr: {
    t: "Agent chạy dài phải giữ state ở **store bền** theo thread id, không ở RAM của worker. Khi resume, cần biết **phần nào chạy lại**: cả node đang dở hay chỉ lệnh gọi đang dở.",
    why: "LangGraph lưu một snapshot ở mỗi super-step (một lượt chạy các node đã lên lịch), nên node đang dở lúc crash sẽ chạy lại từ đầu (https://docs.langchain.com/oss/python/langgraph/checkpointers). Engine durable như Temporal hay DBOS ghi từng lần gọi model và tool, replay phần đã xong rồi chỉ retry phần đang dở (https://pydantic.dev/docs/ai/integrations/durable_execution/overview/). Ở cả hai cách, một tool vẫn có thể chạy hai lần, nên tool có side effect phải idempotent.",
  },
  story: {
    problem: "Agent đã chạy 40 phút, gọi 30 tool rồi chờ người duyệt qua đêm; worker bị deploy lại và mọi thứ trong RAM biến mất.",
    idea: "Ghi state sau mỗi bước vào store bền theo thread id, để worker nào cũng nạp lại được và chạy tiếp từ bước cuối.",
    tradeoff: "Phải vận hành store, dọn checkpoint cũ, giữ code điều phối deterministic và làm tool idempotent vì bước dở có thể chạy hai lần.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-durable-state.svg",
      caption: "Bảy bước đánh số như mục Một run sống qua crash và chờ duyệt: mở run theo thread id, ghi từng bước, worker A chết lúc gọi tool, worker B nạp state chạy tiếp, dừng chờ người duyệt, resume bằng câu trả lời, rồi fork từ checkpoint cũ.",
      source: "https://docs.langchain.com/oss/python/langgraph/checkpointers",
    },
  ],
  sections: [
    {
      title: "Một run sống qua crash và chờ duyệt",
      intro: "Bảy bước theo đúng số trên hình. Bước 1–3 chạy trên worker A, bước 4–6 trên worker B sau khi A chết, bước 7 dùng khi debug.",
      flow: true,
      points: [
        {
          t: "**Mở run theo thread id** — mỗi run có một id ổn định; kết quả của từng bước được lưu và tìm lại theo id đó.",
          why: "LangGraph dùng `thread_id` làm key chính của checkpointer; thiếu nó thì không lưu được state và không resume được sau interrupt (https://docs.langchain.com/oss/python/langgraph/checkpointers). Temporal dùng Workflow Id, CrewAI dùng `state.id` của flow (https://docs.crewai.com/en/concepts/flows). Gửi input mới vào thread cũ không phải là resume: LangGraph áp input vào state đã lưu rồi chạy lại từ điểm vào của graph.",
        },
        {
          t: "**Ghi lại từng bước** — bước nào xong thì harness ghi kết quả vào store bền, không chỉ giữ trong RAM của worker.",
          why: "Mức chi tiết khác nhau theo cách làm. LangGraph lưu snapshot ở mỗi super-step, tức sau mỗi lượt các node được lên lịch chạy xong (https://docs.langchain.com/oss/python/langgraph/checkpointers). Engine durable ghi riêng từng lần gọi model và từng tool được bọc thành activity, step hay task vào một journal, tức nhật ký các lần gọi theo thứ tự (https://pydantic.dev/docs/ai/integrations/durable_execution/overview/).",
        },
        {
          t: "**Gọi tool kèm idempotency key** — tool có side effect gửi kèm một key ổn định, để lần gọi lặp không gây tác dụng hai lần.",
          why: "Engine durable giao mỗi bước theo kiểu at-least-once: crash sau khi tool đã chạy nhưng trước khi kết quả kịp ghi thì bước đó chạy lại (https://pydantic.dev/docs/ai/integrations/durable_execution/overview/). Cách dựng key từ id của run và id của bước: xem Durable Execution. Trên hình, worker A chết đúng ở bước này.",
        },
        {
          t: "**Worker mới chạy tiếp** — worker B nạp state theo thread id; bước đã ghi không chạy lại, phần đang dở thì chạy lại.",
          why: "Với journal, engine lấy kết quả các lần gọi đã xong từ bản ghi; lệnh gọi model là activity nên không bị gọi lại khi replay (https://docs.temporal.io/develop/python/integrations/openai-agents). Với checkpoint theo super-step, LangGraph giữ pending writes của các node cùng super-step đã chạy xong, nhưng node bị lỗi chạy lại từ đầu, kể cả lệnh gọi model bên trong nó (https://docs.langchain.com/oss/python/langgraph/checkpointers).",
        },
        {
          t: "**Dừng chờ người duyệt** — harness lưu checkpoint rồi nhả worker; cuộc chờ dài bao lâu cũng không giữ process nào.",
          why: "Trong LangGraph, `interrupt()` dừng graph, trả payload ra ngoài và chờ vô hạn tới khi có câu trả lời (https://docs.langchain.com/oss/python/langgraph/interrupts). Trên Temporal, workflow chờ một Signal hoặc Update (https://docs.temporal.io/develop/python/integrations/openai-agents). OpenAI Agents SDK cho serialize `RunState` bằng `to_json()` để cất vào database rồi nạp lại ở process khác (https://openai.github.io/openai-agents-python/human_in_the_loop/). Khi nào nên chuyển cho người: xem Escalation & người duyệt.",
        },
        {
          t: "**Resume bằng câu trả lời** — câu trả lời được đưa về đúng chỗ đã dừng; trong LangGraph, node chứa interrupt chạy lại từ đầu.",
          why: "LangGraph resume bằng `Command(resume=...)`, và giá trị này thành kết quả trả về của `interrupt()` (https://docs.langchain.com/oss/python/langgraph/interrupts). Vì node chạy lại từ đầu, side effect đặt trước `interrupt()` sẽ chạy thêm một lần, nên phải idempotent hoặc dời ra sau. Nhiều interrupt trong một node được khớp theo thứ tự gọi, nên đổi thứ tự giữa hai lần chạy làm câu trả lời rơi nhầm chỗ.",
        },
        {
          t: "**Fork từ checkpoint cũ** — chọn một checkpoint trong lịch sử, sửa state rồi chạy tiếp thành nhánh mới; lịch sử gốc giữ nguyên.",
          why: "LangGraph liệt kê checkpoint bằng `get_state_history()`; `update_state()` không lùi thread mà tạo checkpoint mới rẽ nhánh từ điểm đã chọn (https://docs.langchain.com/oss/python/langgraph/use-time-travel). Các node sau checkpoint thực sự chạy lại, kể cả gọi model và API, nên kết quả có thể khác lần đầu. CrewAI làm tương tự bằng `restore_from_state_id`, và nhánh mới nhận `state.id` mới (https://docs.crewai.com/en/concepts/flows).",
        },
      ],
    },
    {
      title: "Ba cách giữ state của agent",
      intro: "Ba cách khác nhau ở thứ được lưu và phần phải chạy lại khi resume. Chọn theo độ dài run và chi phí của một bước chạy lại.",
      table: {
        head: ["Cách", "Lưu gì", "Resume chạy lại gì", "Hợp khi"],
        rows: [
          {
            cells: ["Tự lưu hội thoại hoặc run state", "Lịch sử message, hoặc run state đã serialize.", "Cả lượt đang dở; logic nạp lại do bạn viết.", "Agent ngắn, điểm dừng duy nhất là lúc chờ duyệt."],
            why: "OpenAI Agents SDK có session: lấy lịch sử trước mỗi lần chạy và lưu message mới sau đó (https://openai.github.io/openai-agents-python/running_agents/). Retry, timeout và crash giữa lượt vẫn do bạn tự xử lý. Tài liệu khuyên mỗi hội thoại chỉ chọn một cách lưu, vì trộn lịch sử tự giữ với state do server giữ có thể lặp ngữ cảnh.",
          },
          {
            cells: ["Checkpointer của framework", "Snapshot state ở ranh giới mỗi bước của graph.", "Node đang dở, chạy lại từ đầu.", "Agent dạng graph, cần interrupt và time travel."],
            why: "Ví dụ: checkpointer của LangGraph, `@persist` của CrewAI với backend SQLite mặc định (https://docs.crewai.com/en/concepts/flows). Production cần checkpointer bền như `PostgresSaver` (https://docs.langchain.com/oss/python/langgraph/persistence). Chỉ resume được từ ranh giới super-step, không từ giữa một node.",
          },
          {
            cells: ["Durable execution engine", "Journal từng lần gọi model và tool.", "Chỉ lệnh gọi đang dở.", "Run dài, tool tốn kém, chờ người nhiều ngày."],
            why: "Temporal, DBOS, Restate và nhiều engine khác có tích hợp với Pydantic AI và OpenAI Agents SDK (https://pydantic.dev/docs/ai/integrations/durable_execution/overview/, https://openai.github.io/openai-agents-python/running_agents/). Đổi lại phải vận hành thêm engine và giữ code điều phối deterministic. Event history và determinism: xem Durable Execution và Temporal Deep Dive. Chọn framework cụ thể: xem Chọn framework agent ngoài Claude.",
          },
        ],
      },
    },
    {
      title: "Phần nằm ngoài vùng bền",
      intro: "Engine chỉ khôi phục được những gì nó ghi lại. Bốn chỗ dưới đây hay bị tưởng là bền.",
      points: [
        {
          t: "**Tool không bọc thành bước bền** — tool chạy thẳng trong code điều phối không được ghi lại, nên I/O bên trong nó không bền.",
          why: "Với tích hợp Temporal của OpenAI Agents SDK, `@function_tool` chạy trong Workflow trừ khi bạn bọc nó bằng activity qua `activity_as_tool()` (https://docs.temporal.io/develop/python/integrations/openai-agents). Pydantic AI yêu cầu tool đặt `durable=False` phải deterministic: không I/O, không đọc đồng hồ, không random (https://pydantic.dev/docs/ai/integrations/durable_execution/overview/).",
        },
        {
          t: "**MCP server** — server chạy độc lập với workflow, nên engine không khôi phục state bên trong server.",
          why: "Tài liệu Temporal ghi rõ tính bền không mở rộng sang MCP server (https://docs.temporal.io/develop/python/integrations/openai-agents). Nếu server giữ state theo phiên thì việc khôi phục phần đó là của server.",
        },
        {
          t: "**Sandbox cục bộ** — sandbox Docker hay Unix-local nằm trên worker đã tạo nó, nên run chuyển sang worker khác thì không mang sandbox theo.",
          why: "Temporal chỉ khuyên dùng `UnixLocalSandboxClient` khi phát triển cục bộ với prompt tin cậy (https://docs.temporal.io/develop/python/integrations/openai-agents). Run cần sống qua crash thì đặt sandbox ở nơi không gắn với một worker.",
        },
        {
          t: "**Callback duyệt** — callback chạy trong code điều phối, nên phải deterministic và chờ câu trả lời qua Signal hoặc Update.",
          why: "Với `HostedMCPTool` có `require_approval`, callback chạy trong ngữ cảnh Workflow (https://docs.temporal.io/develop/python/integrations/openai-agents). Gọi API hay đọc giờ trực tiếp trong callback khiến replay đi lệch khỏi history.",
        },
      ],
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Saver trong RAM ở production** — `InMemorySaver` mất toàn bộ checkpoint khi process restart.",
          why: "Tài liệu LangGraph khuyên dùng checkpointer bền như `PostgresSaver` cho production và `SqliteSaver` khi phát triển (https://docs.langchain.com/oss/python/langgraph/persistence).",
        },
        {
          t: "**Bọc `interrupt()` trong try/except rộng** — khối except bắt luôn exception mà `interrupt()` dùng để dừng graph.",
          why: "`interrupt()` dừng graph bằng cách ném một exception đặc biệt; bắt nó thì graph không dừng được ở chỗ cần chờ (https://docs.langchain.com/oss/python/langgraph/interrupts).",
        },
        {
          t: "**Payload không serialize được** — giá trị truyền vào `interrupt()` phải là JSON.",
          why: "Tài liệu LangGraph yêu cầu payload là giá trị JSON như chuỗi, object hay mảng (https://docs.langchain.com/oss/python/langgraph/interrupts). Object tự định nghĩa hay connection tới database thì không truyền qua được; hãy gửi id hoặc dữ liệu thô.",
        },
        {
          t: "**Checkpoint phình mãi** — hội thoại dài tích luỹ checkpoint, làm tăng độ trễ và dung lượng lưu trữ.",
          why: "LangGraph khuyên dọn checkpoint cũ định kỳ hoặc đặt chính sách giữ lại, ví dụ cron xoá checkpoint cũ hơn N ngày (https://docs.langchain.com/oss/python/langgraph/persistence).",
        },
        {
          t: "**Event history quá dài** — phiên chat dài trên Temporal có thể chạm giới hạn history của một workflow.",
          why: "Cách xử lý là Continue-As-New: mở execution mới cùng Workflow Id, Run Id mới, mang theo phần state cần giữ (https://docs.temporal.io/workflow-execution/continue-as-new). Giới hạn cụ thể: xem Temporal Deep Dive.",
        },
        {
          t: "**Nạp snapshot không kiểm chứng** — `RunState.from_json()` không xác thực snapshot hay người gửi nó.",
          why: "Snapshot chứa tool call đang chờ, tham số tool và quyết định duyệt (https://openai.github.io/openai-agents-python/human_in_the_loop/). Ai sửa được snapshot thì đổi được việc agent sắp làm, nên chỉ nạp từ storage tin cậy.",
        },
        {
          t: "**Nhét memory dài hạn vào checkpoint** — checkpoint chỉ thuộc một thread; dữ liệu dùng chung giữa các thread phải để ở store riêng.",
          why: "LangGraph tách checkpointer (state ngắn hạn của một thread) khỏi store (dữ liệu dài hạn dùng qua nhiều thread) (https://docs.langchain.com/oss/python/langgraph/persistence). Thiết kế memory dài hạn: xem Memory của agent: ngắn hạn, dài hạn.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"agent crash giữa chừng thì sao\", trả lời ba ý: state ở đâu, resume chạy lại phần nào, tool nào phải idempotent.",
    {
      t: "Đặt side effect sau `interrupt()` hoặc trong node riêng, để lần resume không gọi lại tool đã chạy.",
      why: "Node chứa `interrupt()` chạy lại từ đầu khi resume (https://docs.langchain.com/oss/python/langgraph/interrupts), còn node đã xong thì không chạy lại.",
    },
  ],
  cards: [
    ["Agent LangGraph chết khi đang gọi model trong một node. Resume chạy lại gì?", "Cả node đó chạy lại từ đầu, kể cả lệnh gọi model. Các node cùng super-step đã xong thì không chạy lại nhờ pending writes."],
    ["Vì sao email gửi trước `interrupt()` có thể bị gửi hai lần?", "Khi resume, node chứa `interrupt()` chạy lại từ đầu, nên mọi lệnh đứng trước nó chạy thêm một lần."],
    ["Trên Temporal, vì sao lệnh gọi model phải là activity?", "Kết quả activity được ghi vào history, nên replay lấy lại kết quả cũ thay vì gọi model lần nữa."],
  ],
});
