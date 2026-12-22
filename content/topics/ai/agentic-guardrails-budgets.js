BK.topic({
  id: "agentic-guardrails-budgets",
  track: "ai",
  section: "ai-agentic",
  title: "Guardrail, ngân sách và điểm dừng",
  goal: "Đặt guardrail, trần ngân sách, phát hiện lặp và thử lại đúng loại lỗi cho agent",
  needs: ["agentic-harness-anatomy"],
  tldr: {
    t: "Harness đặt **điểm kiểm tra** quanh vòng lặp agent: guardrail, **trần ngân sách**, phát hiện lặp và thử lại theo loại lỗi. Chạm điểm nào thì **dừng có trật tự**, kèm lý do.",
    why: "Anthropic nhắc rằng agent chạy nhiều bước thì lỗi cộng dồn, nên thường cần điều kiện dừng như số vòng tối đa để giữ quyền kiểm soát (https://www.anthropic.com/engineering/building-effective-agents). Các điểm kiểm tra chạy bằng code của app, nên không phụ thuộc vào việc model có làm theo lời dặn hay không. Guardrail nằm ở đầu vào, quanh tool và ở đầu ra. Mỗi SDK đặt tên khác nhau, nhưng điểm đặt giống nhau: trước khi tốn token, trước khi tool gây tác dụng phụ và trước khi trả lời.",
  },
  story: {
    problem: "Agent gọi đi gọi lại một tool hỏng suốt đêm, đốt hết token, sáng ra chỉ còn lại một exception.",
    idea: "Đặt điểm kiểm tra cố định trên vòng lặp; điểm nào chặn thì dừng, trả phần đã làm và lý do dừng.",
    tradeoff: "Trần chặt cắt ngang việc hợp lệ; guardrail chặn trước thêm độ trễ, chạy song song thì có thể tốn trước khi bị huỷ.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-guardrails-budgets.svg",
      caption: "Bảy bước đánh số khớp với mục \"Các điểm kiểm tra trên một lượt chạy\": guardrail đầu vào, kiểm ngân sách, gọi model, guardrail tool và phát hiện lặp, chạy tool, guardrail đầu ra, dừng có trật tự.",
      source: "https://openai.github.io/openai-agents-python/guardrails/",
    },
  ],
  sections: [
    {
      title: "Các điểm kiểm tra trên một lượt chạy",
      intro: "Bảy bước khớp với sơ đồ. Một turn là một lần model trả lời cùng các tool call nó yêu cầu; bước 2 đến 5 lặp lại mỗi turn.",
      flow: true,
      points: [
        {
          t: "**Guardrail đầu vào** — một bộ kiểm tra xét yêu cầu trước khi agent bắt đầu; vi phạm thì bật **tripwire** để dừng cả lượt chạy.",
          why: "Guardrail là hàm kiểm tra chạy bên cạnh agent, có thể là luật hoặc một model nhỏ; tripwire là cờ báo vi phạm khiến runner ném exception, như `InputGuardrailTripwireTriggered` của OpenAI Agents SDK (https://openai.github.io/openai-agents-python/guardrails/). Ở SDK này guardrail đầu vào chỉ chạy cho agent đầu tiên; muốn xét cả input sau handoff thì phải bật thêm `run_handoff_input_guardrails`. Guardrail ở đây lọc yêu cầu lạc đề hoặc trái chính sách; chống prompt injection thuộc bài Bảo mật agent: prompt injection.",
        },
        {
          t: "**Kiểm ngân sách đầu mỗi turn** — harness so số turn, token, chi phí và thời gian đã dùng với trần; chạm trần thì không gọi model nữa.",
          why: "Kiểm trước khi gọi model thì call bị chặn chưa tốn gì. Token và chi phí chỉ biết sau khi response về, vì API trả số token đã dùng kèm mỗi response. Claude Agent SDK ghi rõ chi tiêu có thể vượt trần, tối đa bằng chi phí của response chạm trần (https://code.claude.com/docs/en/agent-sdk/agent-loop). Từng loại trần nằm trong bảng \"Các loại ngân sách\".",
        },
        {
          t: "**Gọi model có thử lại** — lỗi mạng, timeout hay lỗi 5xx được harness thử lại có backoff; hết số lần thử thì chuyển sang dừng.",
          why: "Backoff là chờ lâu dần giữa các lần thử, thêm jitter (độ lệch ngẫu nhiên) để nhiều client không thử lại cùng lúc; LangChain `ModelRetryMiddleware` cho cấu hình số lần thử, backoff và jitter (https://docs.langchain.com/oss/python/langchain/middleware/built-in). OpenAI Agents SDK không thử lại model request nếu bạn không bật `ModelSettings(retry=...)`, và không thử lại khi stream đã trả output vì phát lại lúc đó không an toàn (https://openai.github.io/openai-agents-python/models/).",
        },
        {
          t: "**Guardrail tool và phát hiện lặp** — trước khi tool chạy, harness xét tham số và so với các call gần nhất; vi phạm thì bỏ call hoặc dừng.",
          why: "Đây là chỗ cuối cùng trước tác dụng phụ (side effect: ghi file, gửi email, trừ tiền). Guardrail tool của OpenAI Agents SDK có ba cách xử lý input: bỏ qua call, thay output bằng một thông báo, hoặc bật tripwire; nó không áp cho handoff và hosted tool (https://openai.github.io/openai-agents-python/guardrails/). Cách phát hiện lặp nằm ở mục \"Phát hiện lặp\"; xin người duyệt tool rủi ro thuộc bài Escalation & người duyệt.",
        },
        {
          t: "**Chạy tool, phân loại lỗi** — lỗi model sửa được thì trả về như tool result; lỗi tạm thời thì thử lại; lỗi còn lại thì dừng.",
          why: "Tool result mang thông báo lỗi cho model cơ hội sửa tham số ở turn sau; `ToolRetryMiddleware` của LangChain với `on_failure=\"continue\"` làm đúng vậy (https://docs.langchain.com/oss/python/langchain/middleware/built-in). Thử lại tool có tác dụng phụ có thể làm một việc hai lần: LangGraph nói retry chạy lại cả node, tức là at-least-once, nên cần idempotency key (https://docs.langchain.com/oss/python/langgraph/fault-tolerance). Lưu và chạy tiếp sau sự cố thuộc bài Agent chạy bền: checkpoint, resume.",
        },
        {
          t: "**Guardrail đầu ra** — khi model trả lời mà không còn tool call, guardrail xét câu trả lời cuối trước khi đưa ra ngoài.",
          why: "Ở OpenAI Agents SDK, guardrail đầu ra chỉ chạy cho agent cuối cùng và chạy sau khi agent xong, nên không có chế độ song song (https://openai.github.io/openai-agents-python/guardrails/). `PIIMiddleware` của LangChain là một ví dụ: bật `apply_to_output` thì nó che email, số thẻ bằng redact, mask hoặc hash (https://docs.langchain.com/oss/python/langchain/middleware/built-in). Kiểm tra kết quả có đúng không, như chạy test, thuộc bài Vòng kiểm chứng và reward hacking.",
        },
        {
          t: "**Dừng có trật tự** — trả phần đã làm, lý do dừng và chỗ để chạy tiếp, thay vì chỉ ném exception.",
          why: "OpenAI Agents SDK ném `MaxTurnsExceeded` khi vượt `max_turns`, nhưng cho đăng ký error handler `max_turns` để trả một `final_output` có kiểm soát (https://openai.github.io/openai-agents-python/running_agents/). `ModelCallLimitMiddleware` của LangChain có `exit_behavior` là `end` (kết thúc êm) hoặc `error` (ném exception). Lý do dừng cần ở dạng máy đọc được để app chọn bước tiếp: chạy lại với trần cao hơn, chuyển cho người, hay báo lỗi. Cách Claude Agent SDK báo lý do dừng nằm ở bài Claude Agent SDK.",
        },
      ],
    },
    {
      title: "Guardrail chặn trước hay chạy song song",
      intro: "Hai cách chạy guardrail đầu vào đổi độ trễ lấy chi phí lãng phí. Guardrail đầu ra luôn chạy sau, nên không có lựa chọn này.",
      table: {
        head: ["Cách chạy", "Độ trễ", "Khi guardrail chặn", "Chọn khi"],
        rows: [
          {
            cells: ["Chặn trước (blocking)", "Cộng thời gian của guardrail vào mỗi yêu cầu.", "Agent chưa chạy nên chưa tốn token, chưa gọi tool.", "Agent có tool gây tác dụng phụ hoặc tốn kém."],
            why: "Với `run_in_parallel=False` trong OpenAI Agents SDK, guardrail xong rồi agent mới bắt đầu (https://openai.github.io/openai-agents-python/guardrails/). Nếu dùng session, input bị từ chối vẫn được lưu vào lịch sử theo mặc định, kể cả ở chế độ này. Muốn loại hẳn thì kiểm ở app trước khi gọi agent.",
          },
          {
            cells: ["Song song (parallel)", "Thấp nhất, vì guardrail và agent chạy cùng lúc.", "Agent có thể đã tốn token và đã chạy tool trước khi bị huỷ.", "Agent chỉ đọc, hoặc độ trễ quan trọng hơn phần tốn thêm."],
            why: "Đây là mặc định cho guardrail đầu vào của OpenAI Agents SDK (`run_in_parallel=True`) (https://openai.github.io/openai-agents-python/guardrails/). Anthropic mô tả cùng ý dưới dạng parallelization: một model xử lý yêu cầu trong khi một model khác sàng lọc nó (https://www.anthropic.com/engineering/building-effective-agents).",
          },
        ],
      },
    },
    {
      title: "Các loại ngân sách",
      intro: "Mỗi trần chặn một kiểu chạy quá đà khác nhau, nên agent chạy thật thường đặt vài trần cùng lúc.",
      table: {
        head: ["Trần", "Đếm gì", "Chặn được gì", "Ví dụ"],
        rows: [
          {
            cells: ["Số turn", "Số lần model trả lời trong một lượt chạy.", "Vòng lặp không hội tụ.", "`max_turns` của OpenAI Agents SDK, `maxTurns` của Claude Agent SDK."],
            why: "Đặt trần bằng số turn mà việc hợp lệ cần, cộng thêm khoảng dư. Claude Agent SDK tính cả turn cuối chỉ có chữ; thiếu turn đó thì lượt chạy dừng trước khi kịp trả lời (https://code.claude.com/docs/en/agent-sdk/agent-loop).",
          },
          {
            cells: ["Số model call, tool call", "Số lần gọi model hoặc một tool, theo lượt chạy hay cả hội thoại.", "Một tool đắt bị gọi quá nhiều.", "`ModelCallLimitMiddleware`, `ToolCallLimitMiddleware` của LangChain."],
            why: "`run_limit` đếm lại từ đầu mỗi khi người dùng gửi tin mới; `thread_limit` đếm qua mọi lượt chạy của hội thoại và cần checkpointer. `ToolCallLimitMiddleware` mặc định `exit_behavior=\"continue\"`: call vượt trần bị chặn bằng thông báo lỗi và model tự quyết khi nào dừng (https://docs.langchain.com/oss/python/langchain/middleware/built-in).",
          },
          {
            cells: ["Super-step của graph", "Số bước thực thi của graph, không phải số turn của agent.", "Graph có cạnh vòng chạy mãi.", "`recursion_limit` của LangGraph."],
            why: "Vượt trần thì LangGraph ném `GraphRecursionError`; trần đặt bằng biến môi trường hoặc key `recursion_limit` ở cấp cao nhất của config (https://docs.langchain.com/oss/python/langgraph/graph-api). Trong graph agent thường gặp, node model và node tool là hai bước riêng, nên số super-step lớn hơn số turn.",
          },
          {
            cells: ["Token và chi phí", "Token vào, ra cộng dồn, quy ra tiền.", "Lượt chạy tốn nhiều hơn giá trị của việc.", "`maxBudgetUsd` của Claude Agent SDK; SDK khác thì app tự cộng."],
            why: "Chi phí chỉ biết sau khi response về, nên trần có thể bị vượt một response; với Claude Agent SDK, chi tiêu của subagent cũng tính vào trần (https://code.claude.com/docs/en/agent-sdk/agent-loop). Chọn mức trần theo giá trị của việc thuộc bài Đo chi phí và giá trị của agent.",
          },
          {
            cells: ["Thời gian thực", "Thời gian đồng hồ trôi qua kể từ lúc bắt đầu.", "Tool treo, model chậm, chờ không có hạn.", "`timeout` của node trong LangGraph."],
            why: "`run_timeout` là trần cứng cho một lần chạy node; `idle_timeout` đếm lại mỗi khi node báo có tiến triển; vượt trần thì LangGraph ném `NodeTimeoutError` và retry policy quyết có thử lại (https://docs.langchain.com/oss/python/langgraph/fault-tolerance). Trần này tính theo node, nên trần cho cả lượt chạy thường do app bọc ngoài và huỷ khi hết giờ.",
          },
        ],
      },
    },
    {
      title: "Thử lại theo loại lỗi",
      intro: "Cùng là lỗi nhưng cách xử lý đúng khác nhau. Thử lại sai loại thì hoặc tốn vô ích, hoặc làm một việc hai lần.",
      table: {
        head: ["Loại lỗi", "Ví dụ", "Xử lý"],
        rows: [
          {
            cells: ["Lỗi tạm thời của API model", "Mạng rớt, timeout, 429, 5xx.", "Harness thử lại có backoff và jitter; model không thấy lỗi."],
            why: "Mặc định, `RetryPolicy` của LangGraph với `requests` và `httpx` chỉ thử lại mã 5xx, và không thử lại `ValueError`, `TypeError` (https://docs.langchain.com/oss/python/langgraph/fault-tolerance). OpenAI Agents SDK có policy `retry_after()` chờ đúng thời gian provider gợi ý (https://openai.github.io/openai-agents-python/models/).",
          },
          {
            cells: ["Lỗi tool mà model sửa được", "Sai tham số, file không tồn tại, query sai cú pháp.", "Trả lỗi về model như tool result để nó sửa ở turn sau."],
            why: "Thông báo lỗi cụ thể giúp model sửa đúng chỗ; nếu ném exception thì cả lượt chạy dừng vì một lỗi model tự sửa được. Vẫn cần trần số lần gọi tool, vì model có thể sửa sai mãi.",
          },
          {
            cells: ["Lỗi không thử lại được", "Hết quyền, tài nguyên đã bị xoá, guardrail chặn, hết ngân sách.", "Dừng có trật tự và trả lý do."],
            why: "Thử lại không đổi kết quả mà chỉ tốn thêm. OpenAI Agents SDK cũng không bao giờ thử lại lỗi do bị huỷ (abort) (https://openai.github.io/openai-agents-python/models/).",
          },
          {
            cells: ["Lỗi tạm thời ở tool có tác dụng phụ", "Gọi API thanh toán bị timeout, không rõ đã trừ tiền chưa.", "Chỉ thử lại khi có idempotency key; không có thì kiểm trạng thái trước."],
            why: "LangGraph khuyên coi trạng thái bị thiếu là \"chưa biết\", không phải bằng chứng việc chưa xảy ra, và hỏi lại provider trước khi làm tiếp (https://docs.langchain.com/oss/python/langgraph/fault-tolerance). Key nên lấy từ state bền như mã đơn hàng, không sinh mới trong lần chạy đó.",
          },
        ],
      },
    },
    {
      title: "Phát hiện lặp",
      intro: "Agent lặp khi gọi đi gọi lại mà không tiến gần mục tiêu. Trần ngân sách cuối cùng cũng chặn được, nhưng phát hiện sớm thì đỡ tốn.",
      points: [
        {
          t: "**Lặp nguyên văn** — cùng tool, cùng tham số lặp lại nhiều lần liền nhau; harness hash hai thứ này để so với các call trước.",
          why: "Gemini CLI tạo key bằng SHA-256 của tên tool cùng tham số đã serialize, rồi xét chuỗi call gần nhất (https://github.com/google-gemini/gemini-cli/blob/main/packages/core/src/services/loopDetectionService.ts). Tham số khác một ký tự là key khác, nên cách này không bắt được lặp có biến thể nhỏ.",
        },
        {
          t: "**Lặp theo chu kỳ** — chuỗi A, B, A, B lặp lại nhiều lần cũng là lặp, dù không có hai call liền nhau giống nhau.",
          why: "Cùng file nguồn đó của Gemini CLI xét cả chu kỳ dài vài call chứ không chỉ một call lặp lại. Ví dụ hay gặp: sửa file, chạy test, test hỏng, rồi sửa lại đúng chỗ cũ.",
        },
        {
          t: "**Lặp nội dung** — model sinh đi sinh lại cùng một đoạn chữ trong một response.",
          why: "Gemini CLI hash từng đoạn chữ ngắn của stream và báo lặp khi một đoạn xuất hiện dày đặc. Nó bỏ qua bên trong code block và bảng, vì ở đó lặp chữ là bình thường.",
        },
        {
          t: "**Không tiến triển** — các call khác nhau nhưng không đến gần mục tiêu; luật so khớp không thấy, phải nhờ một model chấm.",
          why: "Sau một số turn trong cùng prompt, Gemini CLI gửi lịch sử gần nhất cho một model chấm mức \"không tiến triển\". Nó chỉ kết luận lặp khi độ tin cao và một model thứ hai đồng ý. Cách này tốn thêm call nên chỉ chạy định kỳ chứ không chạy mỗi turn.",
        },
        {
          t: "**Phản ứng khi thấy lặp** — hoặc chặn call và báo cho model để nó đổi hướng, hoặc dừng có trật tự ngay.",
          why: "`ToolCallLimitMiddleware` của LangChain có cả hai: `continue` chặn call bằng thông báo lỗi và để model chạy tiếp, còn `error` và `end` dừng ngay (https://docs.langchain.com/oss/python/langchain/middleware/built-in). Báo cho model rẻ hơn dừng, nhưng nếu model vẫn lặp thì trần ngân sách là chốt chặn cuối.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Đặt trần từ số liệu: xem số turn và chi phí của các lượt chạy thành công trong eval, rồi cộng khoảng dư.",
      why: "Trần đoán mò hoặc cắt ngang việc hợp lệ, hoặc lỏng tới mức không chặn được gì. Cách dựng bộ eval nằm ở bài Eval cho prompt & agent Claude.",
    },
    {
      t: "Thử guardrail và trần trong sandbox trước khi bật cho người dùng thật.",
      why: "Anthropic khuyên agent tự chủ cần thử nghiệm kỹ trong môi trường sandbox cùng guardrail phù hợp, vì chi phí cao và lỗi cộng dồn (https://www.anthropic.com/engineering/building-effective-agents).",
    },
  ],
  cards: [
    ["Guardrail đầu vào chạy song song với agent thì rủi ro gì?", "Khi tripwire bật, agent có thể đã tốn token và đã chạy tool. Agent có tool gây tác dụng phụ thì nên chạy chặn trước."],
    ["Tool báo sai tham số: thử lại, trả về model hay dừng?", "Trả lỗi về model như tool result để nó sửa ở turn sau. Thử lại nguyên call chỉ lặp lại đúng lỗi đó."],
    ["Vì sao trần chi phí có thể bị vượt?", "Chi phí chỉ biết khi response về, nên response chạm trần vẫn được tính. Hãy chừa khoảng dư khi đặt trần."],
  ],
});
