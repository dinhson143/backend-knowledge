BK.topic({
  id: "ai-human-in-loop",
  track: "ai",
  section: "ai-agents",
  title: "Escalation & người duyệt",
  goal: "Thiết kế chỗ agent dừng chờ người: hỏi lại, xin duyệt, chuyển ca có bàn giao",
  needs: ["ai-agent-sdk"],
  tldr: {
    t: "Agent dừng chờ người tại một **tool call**: hỏi lại khi mơ hồ, xin duyệt việc rủi ro, **escalate** khi khách đòi, chính sách không phủ hoặc kẹt.",
    why: "Quyết định chuyển dựa trên tín hiệu app đo được, không dựa vào cảm giác của model. Đặt điểm dừng ở tool call thì app chặn được bằng code, thay vì đọc câu trả lời của Claude để đoán nó muốn hỏi ai. Agent SDK gọi cùng một callback `canUseTool` cho cả xin quyền lẫn câu hỏi làm rõ (https://code.claude.com/docs/en/agent-sdk/user-input). Anthropic mô tả agent có thể dừng chờ phản hồi của người ở checkpoint hoặc khi gặp chỗ kẹt (https://www.anthropic.com/engineering/building-effective-agents).",
  },
  story: {
    problem: "Agent hỗ trợ khách tự hoàn tiền ngoài chính sách, hoặc giữ một khách đang bực thêm mười lượt thay vì chuyển người.",
    idea: "Định sẵn tín hiệu escalate (chuyển ca cho người), dừng ở tool call cho người duyệt, bàn giao bằng bản tóm tắt có cấu trúc.",
    tradeoff: "Chuyển quá nhiều thì người duyệt quá tải; chuyển quá ít thì agent làm sai mà không ai thấy.",
  },
  diagrams: [
    {
      src: "content/svg/ai-human-in-loop.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một lần dừng chờ người\": agent gọi tool cần người, luật quyền xét trước, app đưa câu hỏi hoặc bản bàn giao tới người, người quyết, app trả kết quả, agent làm tiếp hoặc dừng.",
      source: "https://code.claude.com/docs/en/agent-sdk/user-input",
    },
  ],
  sections: [
    {
      title: "Một lần dừng chờ người",
      intro: "Sáu bước khớp với sơ đồ, lấy ví dụ agent hỗ trợ khách viết bằng Agent SDK. Managed Agents đi cùng các bước, chỉ khác tên event.",
      flow: true,
      points: [
        {
          t: "**Agent gọi tool cần người** — Claude gọi `AskUserQuestion` khi yêu cầu còn mơ hồ, gọi một tool rủi ro, hoặc gọi tool `escalate` do bạn định nghĩa.",
          why: "Cả ba đều là tool call nên app xử lý ở cùng một chỗ. Nếu bạn truyền mảng `tools` để giới hạn tool, phải có `AskUserQuestion` trong mảng thì Claude mới hỏi được; subagent tạo qua Agent tool hiện chưa dùng được tool này (https://code.claude.com/docs/en/agent-sdk/user-input). Tool `escalate` là custom tool như mọi tool khác: tên, mô tả, input schema (bài Tool use & thiết kế tool).",
        },
        {
          t: "**Luật quyền xét trước** — deny rule, permission mode và allow rule quyết trước; chỉ call chưa được quyết mới dừng chờ người.",
          why: "`canUseTool` chỉ chạy khi các bước trước chưa cho phép hay từ chối, và ở mode `dontAsk` callback không được gọi (https://code.claude.com/docs/en/agent-sdk/user-input). Vì vậy callback không phải cổng soát được mọi call: muốn soát mọi call, kể cả đọc file trong thư mục làm việc, dùng hook PreToolUse. Thứ tự xét đầy đủ ở bài Quyền & permission mode. Trên Managed Agents, call dừng khi `evaluated_permission` là `ask`: tool đặt policy `always_ask` (call nào cũng chờ duyệt), hoặc `auto` mà server không kết luận được (https://platform.claude.com/docs/en/managed-agents/permission-policies).",
        },
        {
          t: "**Đưa tới người** — app hiển thị câu hỏi, input của tool hoặc bản bàn giao, rồi báo người qua UI, Slack hay queue.",
          why: "Hook PermissionRequest gửi được thông báo ra ngoài khi Claude đang chờ duyệt (https://code.claude.com/docs/en/agent-sdk/user-input). Một lần `AskUserQuestion` có 1–4 câu hỏi, mỗi câu 2–4 lựa chọn; nên thêm lựa chọn \"Khác\" cho người gõ tự do vì lựa chọn của Claude không phủ hết. App không chèn được câu hỏi của mình vào `AskUserQuestion`; muốn hỏi người dùng điều gì khác thì app tự hỏi ở phần logic riêng.",
        },
        {
          t: "**Chờ người quyết** — người chưa quyết thì session đứng yên tới khi có câu trả lời; không có timeout tự động.",
          why: "Callback `canUseTool` treo bao lâu thì agent dừng bấy lâu (https://code.claude.com/docs/en/agent-sdk/user-input). Nếu người có thể trả lời chậm hơn thời gian process được phép chạy, hãy cho hook PreToolUse trả `defer` để process thoát, rồi chạy `claude -p --resume <session-id>` khi có câu trả lời. `defer` chỉ có tác dụng ở chế độ `-p` và khi turn có đúng một tool call (https://code.claude.com/docs/en/hooks#defer-a-tool-call-for-later). Managed Agents chờ vô hạn (https://platform.claude.com/docs/en/managed-agents/secure-deployment) và phát `session.status_idle` với `stop_reason.type` là `requires_action` (https://platform.claude.com/docs/en/managed-agents/permission-policies).",
        },
        {
          t: "**Trả quyết định về agent** — cho phép (có thể sửa input), từ chối kèm lời giải thích, hoặc gửi câu trả lời.",
          why: "Agent SDK nhận `{ behavior: \"allow\", updatedInput }` hoặc `{ behavior: \"deny\", message }`; với `AskUserQuestion`, `updatedInput` chứa `questions` gốc và `answers` ánh xạ chữ của câu hỏi sang `label` đã chọn (https://code.claude.com/docs/en/agent-sdk/user-input). Managed Agents nhận event `user.tool_confirmation` có `tool_use_id`, `result` và `deny_message`; call mà `auto` đã từ chối thì gửi confirmation sẽ bị lỗi 400 (https://platform.claude.com/docs/en/managed-agents/permission-policies). Custom tool thì nhận `user.custom_tool_result` (https://platform.claude.com/docs/en/managed-agents/events-and-streaming).",
        },
        {
          t: "**Agent đi tiếp hoặc dừng** — Claude đọc quyết định như một tool result rồi làm tiếp, đổi cách làm, hoặc kết thúc ca.",
          why: "Claude đọc lời từ chối và có thể đổi hướng, nên \"không xoá, hãy nén thành archive\" hữu ích hơn \"User declined\" trơn (https://code.claude.com/docs/en/agent-sdk/user-input). Muốn đổi hẳn nhiệm vụ thì gửi tin nhắn mới qua streaming input thay vì nhồi vào lời từ chối. Sau khi chuyển ca, agent không nên hành động tiếp trên ca đó; cookbook của Anthropic dặn mỗi hồ sơ chỉ gọi `decide` hoặc `escalate` một lần (https://github.com/anthropics/claude-cookbooks/blob/main/managed_agents/CMA_gate_human_in_the_loop.ipynb).",
        },
      ],
    },
    {
      title: "Khi nào chuyển cho người",
      intro: "Năm tình huống hay gặp ở agent hỗ trợ khách. Mỗi dòng nêu tín hiệu app quan sát được, không dựa vào cảm giác của model.",
      table: {
        head: ["Tình huống", "Tín hiệu quan sát được", "Agent làm gì"],
        rows: [
          {
            cells: ["Khách đòi gặp người", "Khách nói rõ muốn nói chuyện với nhân viên.", "Chuyển ngay, không cố giải quyết thêm."],
            why: "Yêu cầu nói thẳng là tín hiệu chắc nhất; cố giữ khách lại làm mất lòng tin và kéo dài ca. Claude không tự có luật này, nên ghi vào system prompt, cho tool `escalate` lý do `customer_request`, rồi kiểm bằng eval.",
          },
          {
            cells: ["Chính sách không phủ", "Không điều khoản nào khớp, hoặc hai điều khoản mâu thuẫn.", "Escalate kèm câu hỏi cụ thể, không tự suy ra luật."],
            why: "Model lấp chỗ trống bằng suy đoán nghe hợp lý, và suy đoán đó thành cam kết với khách. Cookbook của Anthropic cho agent duyệt chi phí escalate các ca mơ hồ như gần ngưỡng, danh mục không rõ hay ghi chú đáng ngờ (https://github.com/anthropics/claude-cookbooks/blob/main/managed_agents/CMA_gate_human_in_the_loop.ipynb).",
          },
          {
            cells: ["Không tiến triển", "Cùng lỗi tool lặp lại, hoặc khách hỏi lại cùng ý nhiều lần.", "Dừng và bàn giao khi chạm ngưỡng đếm trong code."],
            why: "Anthropic nêu agent có thể dừng chờ người khi gặp chỗ kẹt, và nên có điều kiện dừng, ví dụ số vòng tối đa (https://www.anthropic.com/engineering/building-effective-agents). App đếm số lần lỗi, số lượt; không hỏi model \"đã kẹt chưa\", vì model đang kẹt thường không nhận ra.",
          },
          {
            cells: ["Việc không đảo ngược được", "Chuyển tiền, hoàn tiền, xoá dữ liệu, thay đổi ngoài sandbox.", "Dừng cho người duyệt từng call."],
            why: "Docs Managed Agents yêu cầu người duyệt mỗi call tới tool chuyển tiền: đặt `always_ask`, không dùng `always_allow` hay `auto` (https://platform.claude.com/docs/en/managed-agents/secure-deployment). Cách phân loại tool theo mức rủi ro ở bài LLM Agent: tool use và vòng lặp.",
          },
          {
            cells: ["Ý định mơ hồ", "Yêu cầu hiểu được theo hai cách cho kết quả khác nhau.", "Hỏi lại khách, chưa cần chuyển người."],
            why: "Khách là người biết câu trả lời, nên hỏi lại rẻ hơn chuyển ca. Claude dùng `AskUserQuestion` khi có nhiều cách làm hợp lý; tình huống này hay gặp ở plan mode, lúc Claude thu thập yêu cầu trước khi đề xuất kế hoạch (https://code.claude.com/docs/en/agent-sdk/user-input).",
          },
        ],
      },
    },
    {
      title: "Cơ chế dừng theo nơi chạy",
      intro: "Chọn theo nơi agent chạy. Các cơ chế đều trả quyết định về agent dưới dạng tool result.",
      table: {
        head: ["Cơ chế", "Agent dừng khi", "Người trả lời bằng"],
        rows: [
          {
            cells: ["`canUseTool` (Agent SDK)", "Call chưa được luật quyền quyết.", "Callback trả allow kèm `updatedInput`, hoặc deny kèm `message`."],
            why: "Muốn một custom tool luôn tới callback dù có trong `allowedTools`, TypeScript SDK (từ v0.3.301) cho đặt `permission_policy: \"always_ask\"` cho tool đó (https://code.claude.com/docs/en/agent-sdk/custom-tools#require-approval-for-specific-tools). Ở mode `auto` hoặc `plan`, đặt thêm `destructiveHint: true` để classifier của auto mode không duyệt thay callback.",
          },
          {
            cells: ["`AskUserQuestion`", "Claude tự hỏi vì có nhiều cách làm hợp lý.", "`answers` ánh xạ câu hỏi sang `label` đã chọn."],
            why: "Câu hỏi và lựa chọn do Claude sinh; app chỉ hiển thị và trả lựa chọn (https://code.claude.com/docs/en/agent-sdk/user-input). Người bỏ qua câu hỏi và gõ trả lời chung thì đặt trường `response`.",
          },
          {
            cells: ["Hook PreToolUse trả `defer`", "Turn kết thúc với `stop_reason: \"tool_deferred\"`.", "Chạy lại `claude -p --resume`; hook trả allow kèm câu trả lời."],
            why: "App đọc `deferred_tool_use` (id, tên, input của call) để hiện câu hỏi; process thoát được trong lúc chờ. Session nằm trên đĩa tới khi bị dọn theo `cleanupPeriodDays` (https://code.claude.com/docs/en/hooks#defer-a-tool-call-for-later). Chi tiết về hook ở bài Hook: ép luật bằng code.",
          },
          {
            cells: ["`always_ask` (Managed Agents)", "Event tool use mang `evaluated_permission: \"ask\"`.", "Event `user.tool_confirmation` với `allow` hoặc `deny`."],
            why: "Policy `auto` để server tự cho phép, từ chối hoặc hỏi; docs ghi rõ `auto` không phải chốt người, call được cho phép thì chạy luôn không ai xem (https://platform.claude.com/docs/en/managed-agents/permission-policies). Cookbook của Anthropic dùng webhook khi session idle để server không phải giữ kết nối mở trong lúc người suy nghĩ (https://github.com/anthropics/claude-cookbooks/blob/main/managed_agents/CMA_gate_human_in_the_loop.ipynb).",
          },
          {
            cells: ["Custom tool `escalate`", "App nhận call như mọi custom tool.", "Tool result do app gửi khi người xử lý xong."],
            why: "Đây là cách duy nhất mang được bản bàn giao có cấu trúc, vì input schema do bạn định nghĩa. Cookbook của Anthropic dựng agent duyệt chi phí với hai tool: `decide` cho ca rõ và `escalate` cho ca mơ hồ (https://github.com/anthropics/claude-cookbooks/blob/main/managed_agents/CMA_gate_human_in_the_loop.ipynb).",
          },
        ],
      },
    },
    {
      title: "Callback duyệt trong Agent SDK",
      intro: "Một callback xử lý cả câu hỏi cho khách lẫn duyệt việc rủi ro. `askCustomer` và `askReviewer` là UI của app bạn.",
      code: {
        lang: "ts",
        lines: [
          "import { query } from \"@anthropic-ai/claude-agent-sdk\";",
          "",
          "for await (const msg of query({",
          "  prompt: ticketText,",
          "  options: {",
          "    canUseTool: async (toolName, input) => {",
          ["      if (toolName === \"AskUserQuestion\") {", "Claude hỏi lại khách khi mơ hồ"],
          "        const answers = await askCustomer(input.questions);",
          ["        return { behavior: \"allow\", updatedInput: { questions: input.questions, answers } };", "phải gửi kèm questions gốc"],
          "      }",
          ["      const ok = await askReviewer(toolName, input);", "người duyệt xem input đầy đủ"],
          "      return ok",
          "        ? { behavior: \"allow\", updatedInput: input }",
          ["        : { behavior: \"deny\", message: \"Reviewer từ chối: vượt hạn mức hoàn tiền, hãy escalate.\" };", "Claude đọc lý do này"],
          "    },",
          "  },",
          "})) {",
          "  if (\"result\" in msg) console.log(msg.result);",
          "}",
        ],
      },
      points: [
        {
          t: "Lời từ chối nên nói **vì sao và nên làm gì**, vì Claude dùng nó để chọn bước tiếp theo.",
          why: "Docs liệt kê các kiểu trả lời: cho phép, cho phép kèm sửa input, cho phép và nhớ luật, từ chối, từ chối kèm gợi ý, đổi hướng hẳn qua streaming input (https://code.claude.com/docs/en/agent-sdk/user-input). \"Cho phép và nhớ\" trả lại một mục trong `suggestions` qua `updatedPermissions`, nên không dùng cho tool phải duyệt từng lần.",
        },
      ],
    },
    {
      title: "Bản bàn giao có cấu trúc",
      intro: "Người nhận ca không đọc lại cả transcript. Cho tool `escalate` một input schema để Claude điền đủ. Đây là dạng tool của Messages API; Managed Agents thêm `\"type\": \"custom\"`.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"name\": \"escalate_to_human\",",
          ["  \"description\": \"Chuyển ca cho nhân viên khi khách yêu cầu, chính sách không phủ hoặc không tiến triển. Gọi một lần, sau đó không hành động thêm trên ca này.\",", "mô tả nói khi nào gọi"],
          "  \"input_schema\": {",
          "    \"type\": \"object\",",
          "    \"properties\": {",
          "      \"case_id\": { \"type\": \"string\" },",
          ["      \"reason\": { \"type\": \"string\", \"enum\": [\"customer_request\", \"policy_gap\", \"no_progress\"] },", "app định tuyến theo lý do"],
          "      \"summary\": { \"type\": \"string\", \"description\": \"Khách cần gì, 2-3 câu\" },",
          ["      \"verified_facts\": { \"type\": \"array\", \"items\": { \"type\": \"string\" } },", "chỉ dữ kiện đã kiểm bằng tool"],
          ["      \"actions_taken\": { \"type\": \"array\", \"items\": { \"type\": \"string\" } },", "việc đã làm, để không làm lại"],
          ["      \"question_for_human\": { \"type\": \"string\" }", "một quyết định cụ thể"],
          "    },",
          "    \"required\": [\"case_id\", \"reason\", \"summary\", \"question_for_human\"]",
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "**Lý do là enum** — app đưa ca vào đúng queue và đếm được tỉ lệ từng loại lý do.",
          why: "Chuỗi tự do thì mỗi lần một cách viết, không gom nhóm được. Đếm theo `reason` cho biết chính sách nào hay thiếu, tool nào hay lỗi.",
        },
        {
          t: "**Tách dữ kiện đã kiểm** — người nhận biết điều gì đã xác minh bằng tool, điều gì chỉ là lời khách.",
          why: "Bản tóm tắt trộn hai loại khiến nhân viên tin nhầm điều chưa kiểm, hoặc kiểm lại điều đã chắc. Trường `actions_taken` còn chặn làm lại việc đã có tác dụng phụ như hoàn tiền lần hai.",
        },
        {
          t: "**Báo khách trạng thái thật** — agent nói ca đã chuyển và bước tiếp theo, không hứa kết quả thay nhân viên.",
          why: "Lời hứa của agent thành cam kết của công ty với khách. Câu báo nên do app ghép từ kết quả của tool `escalate`, như mã ca, để khách tra lại được.",
        },
      ],
    },
    {
      title: "Không dựa vào độ tự tin model tự báo",
      intro: "Chuyển ca có độ tin cậy thấp cho người là đúng; sai ở chỗ lấy độ tin cậy từ lời model tự nói.",
      points: [
        {
          t: "**Độ tự tin tự báo** — \"tôi chắc 90%\" chỉ là văn bản model sinh ra, chưa được hiệu chỉnh với tỉ lệ đúng thật.",
          why: "Con số đó được sinh ra như mọi token khác trong câu trả lời, nên không có gì bảo đảm nó khớp với tỉ lệ đúng thật. Nghiên cứu của Anthropic cho thấy model không phải lúc nào cũng nói thật về suy luận của chính nó. Trong thử nghiệm, Claude 3.7 Sonnet chỉ nhắc tới gợi ý mà nó đã dùng trong khoảng 25% số lần (https://www.anthropic.com/research/reasoning-models-dont-say-think).",
        },
        {
          t: "**Chuyển theo tín hiệu đo được** — validate thất bại, thiếu trích dẫn, trường `unknown`, các lần chạy lệch nhau, ngưỡng nghiệp vụ trong code.",
          why: "Docs khuyên cho Claude được nói \"không biết\", bắt mỗi khẳng định có trích dẫn, và coi kết quả lệch nhau giữa nhiều lần chạy là dấu hiệu bịa (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/reduce-hallucinations). Lối ra `unknown` trong schema ở bài Structured output & JSON schema.",
        },
        {
          t: "**Hiệu chỉnh bằng eval** — đo cả ca lẽ ra phải chuyển mà agent giữ lại, không chỉ ca đã chuyển.",
          why: "Docs hỗ trợ khách đề xuất chỉ số escalation: tỉ lệ ca chuyển đúng so với ca lẽ ra phải chuyển (https://platform.claude.com/docs/en/about-claude/use-case-guides/customer-support-chat). Cookbook human-in-the-loop của Anthropic cũng nhắc rằng agent chuyển mọi thứ làm người duyệt kiệt sức, còn agent không chuyển gì thì nguy hiểm. Cách dựng eval ở bài Eval cho prompt & agent Claude.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Người duyệt bấm cho phép mà không xem input thì cổng duyệt vô nghĩa; luôn hiện input đầy đủ và lý do.",
      why: "Docs Managed Agents ghi: client cho phép mọi call mà không đưa cho người xem thì tương đương `always_allow` (https://platform.claude.com/docs/en/managed-agents/secure-deployment).",
    },
    "Với agent hỗ trợ khách, nêu ba tín hiệu chuyển ca, một tool `escalate` có schema và `always_ask` cho hoàn tiền.",
  ],
  cards: [
    ["Vì sao không cho agent escalate khi `confidence < 0.7` do chính nó ghi?", "Con số đó là văn bản model sinh, chưa hiệu chỉnh. Dùng tín hiệu đo được: validate lỗi, thiếu trích dẫn, `unknown`, ngưỡng nghiệp vụ trong code."],
    ["Đã có `canUseTool` hỏi người, sao một lệnh vẫn chạy mà không hỏi?", "Deny rule, permission mode hoặc allow rule đã quyết trước callback. Muốn soát mọi call thì dùng hook PreToolUse."],
    ["Managed Agents: tool hoàn tiền nên đặt permission policy nào?", "`always_ask`. `auto` không phải chốt người: call được server cho phép sẽ chạy luôn mà không ai xem."],
  ],
});
