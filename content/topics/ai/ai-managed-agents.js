BK.topic({
  id: "ai-managed-agents",
  track: "ai",
  section: "ai-agents",
  title: "Claude Managed Agents",
  goal: "Chạy agent dài hạn trên hạ tầng Anthropic bằng agent, environment, session và event",
  needs: ["ai-agent-sdk"],
  tldr: {
    t: "Managed Agents là harness agent do **Anthropic chạy**: bạn khai báo agent và environment, mở session, rồi điều khiển bằng event. Vòng lặp, sandbox (container cô lập chạy lệnh) và lịch sử nằm phía Anthropic.",
    why: "Harness là phần mềm bao quanh model: gọi model, chạy tool, ghi kết quả và lặp tới khi xong. Với Messages API bạn tự viết harness; với Agent SDK bạn chạy harness của Claude Code trong process của mình; với Managed Agents, Anthropic chạy nó và lưu session ở server (https://code.claude.com/docs/en/agent-sdk/overview). Tính năng đang beta: endpoint agent, session, environment cần header beta ghi ở trang tổng quan, và các chuỗi có ngày như header hay tên toolset có thể đổi (https://platform.claude.com/docs/en/managed-agents/overview).",
  },
  story: {
    problem: "Agent chạy hàng giờ cần vòng lặp, container cô lập, lưu lịch sử và retry; tự dựng đủ là cả một hệ thống.",
    idea: "Khai báo agent một lần, mỗi task mở một session; Anthropic chạy vòng lặp và sandbox, app chỉ gửi và nhận event.",
    tradeoff: "Lịch sử session nằm ở Anthropic tới khi bạn xoá, tính năng còn beta, và bạn không chỉnh được từng bước của vòng lặp.",
  },
  diagrams: [
    {
      src: "content/svg/ai-managed-agents.svg",
      caption: "Bảy bước đánh số như mục Một task từ đầu tới cuối: app tạo agent, environment, session, gửi event qua stream, harness chạy tool trong container, còn nét đứt là lời gọi MCP kèm token lấy từ vault.",
      source: "https://platform.claude.com/docs/en/managed-agents/overview",
    },
  ],
  sections: [
    {
      title: "Một task từ đầu tới cuối",
      intro: "Bảy bước theo đúng số trên hình. Bước 1 và 2 làm một lần; bước 3 tới 7 lặp lại cho mỗi task.",
      flow: true,
      points: [
        {
          t: "**Tạo agent** — `POST /v1/agents` lưu model, system prompt, tools, MCP server và skill thành một cấu hình có version.",
          why: "Agent chỉ là cấu hình, chưa chạy gì; tạo một lần rồi dùng id của nó cho nhiều session (https://platform.claude.com/docs/en/managed-agents/agent-setup). `version` bắt đầu từ 1 và tăng mỗi khi update làm đổi cấu hình. Gửi kèm `version` đã đọc thì update chỉ áp dụng khi chưa ai sửa agent; nếu đã có người sửa, API trả 409. Archive làm agent chỉ đọc: session cũ chạy tiếp, session mới không tham chiếu được.",
        },
        {
          t: "**Tạo environment** — `POST /v1/environments` chọn nơi chạy tool: container cloud của Anthropic hoặc `self_hosted`, kèm luật mạng và package.",
          why: "Nhiều session dùng chung một environment, nhưng mỗi session có container Linux riêng và không chia filesystem (https://platform.claude.com/docs/en/managed-agents/environments). `networking` là `limited` (chỉ tới host trong `allowed_hosts`) hoặc `unrestricted`. `packages` cài sẵn gói qua apt, pip, npm và các trình quản lý khác; với `limited` phải bật `allow_package_managers`. Environment không có version, nên tự ghi lại mỗi lần sửa.",
        },
        {
          t: "**Mở session** — `POST /v1/sessions` ghép agent với `environment_id`, kèm vault và memory store nếu cần; container bắt đầu khởi tạo ngay.",
          why: "Truyền id agent dạng chuỗi thì session lấy version mới nhất; truyền object có `version` để ghim version và rollout dần (https://platform.claude.com/docs/en/managed-agents/sessions). Dạng `agent_with_overrides` đổi `model`, `system`, `tools`, `mcp_servers` hoặc `skills` cho riêng session đó mà không tạo version mới. Session tạo xong ở trạng thái `idle`, trừ khi có `initial_events`.",
        },
        {
          t: "**Mở stream rồi gửi việc** — app mở SSE stream của session trước, sau đó POST event `user.message` vào `/v1/sessions/{id}/events`.",
          why: "Stream chỉ giao event phát ra sau khi nó mở, nên gửi việc trước rồi mới mở stream sẽ lỡ event đầu (https://platform.claude.com/docs/en/managed-agents/events-and-streaming). Stream nằm ở `/v1/sessions/{id}/events/stream`. Muốn gộp bước 3 và 4, truyền `initial_events` khi tạo session: session vào thẳng `running`. Mất kết nối thì mở stream mới, lấy lịch sử event rồi bỏ qua các id đã thấy.",
        },
        {
          t: "**Harness chạy vòng lặp** — Anthropic gọi model, chạy `bash` và file tool trong container, rồi đẩy từng bước lên stream thành event `agent.*`.",
          why: "Toolset `agent_toolset_20260401` gồm `bash`, `read`, `write`, `edit`, `glob`, `grep`, `web_fetch`, `web_search`, bật hết khi thêm vào agent (https://platform.claude.com/docs/en/managed-agents/tools). `web_search`, `web_fetch` và kết nối tới MCP server đều chạy phía Anthropic, không trong container (https://platform.claude.com/docs/en/managed-agents/choosing-an-environment). Output của tool vượt 100.000 ký tự được ghi ra file, model chỉ nhận bản cắt kèm đường dẫn. `agent.message` đến khi mỗi lượt gọi model xong, không theo từng token.",
        },
        {
          t: "**Dừng chờ app trả lời** — gặp custom tool hoặc lệnh cần duyệt, session phát `session.status_idle` với `requires_action` và chờ event của bạn.",
          why: "Custom tool là tool bạn tự định nghĩa và tự chạy trong app: chạy xong thì gửi `user.custom_tool_result` kèm `custom_tool_use_id` (https://platform.claude.com/docs/en/managed-agents/events-and-streaming#answer-tool-calls-that-pause-the-session). Lệnh cần duyệt thì gửi `user.tool_confirmation` với `result` là `allow` hoặc `deny`. `stop_reason.event_ids` liệt kê các lệnh còn chờ; trả lời hết thì session tự chạy tiếp. Khi nào nên bắt người duyệt nằm ở bài Escalation & người duyệt.",
        },
        {
          t: "**Idle thì lấy kết quả** — `session.status_idle` với `end_turn` nghĩa là lượt đã xong; app tải file trong `/mnt/session/outputs/` qua Files API.",
          why: "Lọc Files API theo `scope_id` bằng id session để thấy file session tạo ra; file có thể hiện ra chậm vài giây sau khi idle (https://platform.claude.com/docs/en/managed-agents/define-outcomes). Session giữ lịch sử tới khi bị xoá, nên gửi `user.message` mới để làm tiếp. Khi idle, sandbox được checkpoint, nhưng trạng thái chỉ giữ 30 ngày kể từ lúc tạo sandbox (https://platform.claude.com/docs/en/managed-agents/events-and-streaming#resume-an-idle-session).",
        },
      ],
    },
    {
      title: "Agent tối thiểu có permission policy",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"name\": \"Repo Fixer\",",
          ["  \"model\": \"MODEL_ID\",", "id model đổi theo thời gian, tra ở Models API"],
          "  \"system\": \"Bạn sửa lỗi trong repo và luôn viết test.\",",
          "  \"tools\": [{",
          ["    \"type\": \"agent_toolset_20260401\",", "tên có ngày, tra ở trang Tools"],
          ["    \"default_config\": {\"permission_policy\": {\"type\": \"auto\"}},", "server xét từng lệnh"],
          "    \"configs\": [",
          ["      {\"name\": \"bash\", \"permission_policy\": {\"type\": \"always_ask\"}},", "bash luôn chờ duyệt"],
          ["      {\"name\": \"web_fetch\", \"enabled\": false}", "tắt hẳn tool"],
          "    ]",
          "  }]",
          "}",
        ],
      },
      points: [
        {
          t: "Gửi body này tới `POST /v1/agents` kèm header beta; response trả thêm `id`, `version` và các giá trị mặc định đã điền.",
          why: "`default_config` đặt nền cho mọi tool trong toolset, còn mỗi mục trong `configs` ghi đè cho một tool theo `name` (https://platform.claude.com/docs/en/managed-agents/tools#configuring-the-toolset). Muốn chỉ bật vài tool thì đặt `default_config.enabled` là `false` rồi bật từng tool. Id model hiện hành lấy từ Models API hoặc https://platform.claude.com/docs/en/models/overview thay vì chép cứng.",
        },
      ],
    },
    {
      title: "Permission policy: lệnh nào được chạy",
      intro: "Policy đặt cho cả toolset qua `default_config`, hoặc cho từng tool qua `configs`. Muốn agent không có tool đó thì tắt bằng `enabled: false`.",
      table: {
        head: ["Policy", "Hành vi", "Mặc định cho"],
        rows: [
          ["`always_allow`", "Lệnh chạy ngay, không kiểm tra.", "Agent toolset và custom tool."],
          ["`always_ask`", "Mỗi lệnh chờ app gửi `user.tool_confirmation`.", "MCP toolset."],
          {
            cells: ["`auto`", "Server xét từng lệnh: cho chạy, từ chối, hoặc hỏi bạn.", "Bạn tự bật; tài liệu khuyên dùng cho đa số tool."],
            why: "Server xét tool, input, các lệnh trước đó và ý định bạn nêu trong `user.message` (https://platform.claude.com/docs/en/managed-agents/permission-policies#let-the-server-evaluate-each-call-with-auto). Lệnh bị từ chối vì rủi ro cao trả tool result lỗi cho agent, và app không ghi đè được. Kết quả tool, trang web hay tin nhắn giữa các thread không được tính là ý định của bạn. Mỗi event `agent.tool_use` ghi `evaluated_permission` là `allow`, `ask` hoặc `deny`.",
          },
        ],
      },
    },
    {
      title: "Gắn thêm gì vào agent và session",
      intro: "Năm thành phần tuỳ chọn. Mỗi dòng chỉ nói nó gắn ở đâu và làm gì; thiết kế chi tiết nằm ở bài riêng.",
      table: {
        head: ["Thành phần", "Làm gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Vault", "Giữ credential của từng end user, chèn vào khi gọi MCP hoặc gọi ra ngoài.", "Phạm vi workspace; truyền `vault_ids` khi tạo session."],
            why: "Credential MCP (`mcp_oauth`, `static_bearer`) gắn theo `mcp_server_url`, và Anthropic tự refresh token OAuth nếu có khối `refresh` (https://platform.claude.com/docs/en/managed-agents/vaults). Loại `environment_variable` để placeholder trong sandbox, chỉ thay bằng secret thật khi request đi ra, nên agent không thấy giá trị. API không bao giờ trả lại giá trị secret. Mỗi vault giữ tối đa 20 credential.",
          },
          {
            cells: ["Memory store", "Thư mục văn bản sống qua nhiều session, mount dưới `/mnt/memory/`.", "Gắn trong `resources` lúc tạo session; mặc định `read_write`."],
            why: "Agent đọc và ghi store bằng chính file tool, nên cần agent toolset; mỗi thay đổi tạo một memory version để audit và khôi phục (https://platform.claude.com/docs/en/managed-agents/memory). Một session gắn tối đa 8 store; API quản lý store dùng header beta riêng, ghi ở cùng trang. Tài liệu khuyên `read_only` cho store tham khảo: prompt injection có thể ghi nội dung độc vào store, và session sau sẽ tin nó.",
          },
          {
            cells: ["Multiagent", "Agent giao việc cho subagent, chạy dynamic workflow, hoặc hỏi một advisor.", "Chung sandbox và vault; mỗi agent một thread riêng."],
            why: "Cấu hình trong khối `multiagent` của agent; với type `multiagent_20261001`, `subagents` và `workflows` bật sẵn, advisor tắt sẵn (https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration). Giao việc cho subagent chỉ sâu một tầng. Khi nào nên tách thành nhiều agent nằm ở bài Multi-agent: coordinator & subagent.",
          },
          {
            cells: ["Outcome", "Event `user.define_outcome` kèm rubric; grader chấm, agent sửa tới khi đạt.", "`max_iterations` mặc định 3, tối đa 20."],
            why: "Grader dùng context riêng để không bị cách làm của agent dẫn dắt (https://platform.claude.com/docs/en/managed-agents/define-outcomes). Kết quả nằm ở event `span.outcome_evaluation_end`: `satisfied`, `needs_revision`, `max_iterations_reached`, `failed` hoặc `interrupted`. Cách viết rubric và chấm agent nằm ở bài Eval cho prompt & agent Claude.",
          },
          {
            cells: ["Budget", "Trần chi tiêu của một session; chạm trần thì session idle với `budget_reached`.", "Chỉ gắn được lúc tạo session."],
            why: "Trần được kiểm giữa các lượt gọi model, nên lượt đang chạy vẫn hoàn tất rồi mới dừng (https://platform.claude.com/docs/en/managed-agents/sessions#set-a-session-budget). Gửi event nào cũng không làm session chạy tiếp; phải nâng hoặc bỏ trần, khi đó session tự chạy lại.",
          },
        ],
      },
    },
    {
      title: "Messages API, Agent SDK hay Managed Agents?",
      intro: "Ba cách dựng agent trên Claude khác nhau ở chỗ ai chạy vòng lặp, tool chạy ở đâu và ai giữ state.",
      table: {
        head: ["Tiêu chí", "Messages API", "Agent SDK", "Managed Agents"],
        rows: [
          {
            cells: ["Ai chạy vòng lặp", "Code của bạn tự lặp gọi model và tool.", "Thư viện chạy trong process bạn vận hành.", "Harness của Anthropic."],
            why: "Bảng so sánh chính thức tách các lựa chọn theo ai chạy agent: Client SDK để bạn tự viết vòng lặp tool. Agent SDK nhúng harness Claude Code vào process của bạn, còn Managed Agents để Anthropic host (https://code.claude.com/docs/en/agent-sdk/overview). Cách viết vòng lặp tool bằng Messages API nằm ở bài Tool use & thiết kế tool.",
          },
          ["Tool chạy ở đâu", "Trong app của bạn, trừ server tool (như web search) do Anthropic chạy.", "Trên máy hoặc container chạy SDK.", "Container của Anthropic, hoặc worker `self_hosted` của bạn."],
          ["Ai giữ lịch sử", "App gửi lại cả hội thoại mỗi request.", "Process SDK do bạn vận hành.", "Server lưu event tới khi bạn xoá session."],
          ["Chọn khi", "Cần kiểm soát từng bước của vòng lặp.", "Muốn harness Claude Code nhúng trong app.", "Task dài, chạy nền, không muốn vận hành sandbox."],
        ],
      },
    },
    {
      title: "Cloud hay self-hosted sandbox?",
      intro: "Định nghĩa agent không đổi khi đổi nơi chạy; chỉ environment đổi. Bắt đầu với cloud trừ khi tool phải chạy trên hạ tầng của bạn.",
      table: {
        head: ["Tiêu chí", "Cloud (mặc định)", "Self-hosted sandbox"],
        rows: [
          {
            cells: ["Tool chạy ở đâu", "Container Linux Anthropic tạo cho mỗi session.", "Worker trên hạ tầng của bạn, poll hàng đợi việc."],
            why: "Environment `self_hosted` là một hàng đợi: worker nhận session, chạy từng lệnh tool tại chỗ rồi gửi kết quả lên, còn Claude vẫn chạy phía Anthropic (https://platform.claude.com/docs/en/managed-agents/self-hosted-sandboxes). Worker chỉ cần HTTPS đi ra. Không có worker thì session nằm chờ trong hàng đợi chứ không lỗi.",
          },
          {
            cells: ["Dữ liệu tới Anthropic", "Lịch sử, tool result, file và trạng thái sandbox.", "Lịch sử, tool result, skill, memory store; file sandbox ở lại."],
            why: "Dù chọn cách nào, lịch sử và tool result vẫn qua service Managed Agents để model nhận kết quả, và web tool vẫn chạy phía Anthropic (https://platform.claude.com/docs/en/managed-agents/choosing-an-environment). Bản self-hosted Claude Managed Agents chạy cả service trên hạ tầng của bạn, nhưng mặc định mỗi lượt gọi model vẫn gửi lịch sử tới Anthropic. Thời gian lưu dữ liệu và ZDR nằm ở bài System card, AUP & dữ liệu.",
          },
          ["Bạn vận hành", "Không có gì; chỉ đặt luật mạng và package.", "Host worker, hardening, giới hạn mạng, environment key."],
          ["Mất tính năng", "Không mất tính năng nào.", "Resource `file`, `github_repository`, credential biến môi trường, runtime cài sẵn."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp khi vận hành",
      points: [
        {
          t: "**Quên đặt `networking`** — request tạo environment thiếu trường này nhận `unrestricted`, không phải `limited`.",
          why: "Form trong Console bắt đầu ở Limited, nhưng API thì ngược lại (https://platform.claude.com/docs/en/managed-agents/environments#networking). Với `unrestricted`, `bash` gửi được request tới mọi host, và toolset mặc định `always_allow` nên không có gì chặn lại. Phòng thủ prompt injection nằm ở bài Bảo mật agent: prompt injection.",
        },
        {
          t: "**Xong việc là `idle`** — session làm xong nằm ở `idle`; `terminated` chỉ xảy ra khi lỗi không phục hồi hoặc bị archive.",
          why: "Bốn trạng thái là `idle`, `running`, `rescheduling` (lỗi tạm, tự retry) và `terminated` (https://platform.claude.com/docs/en/managed-agents/session-operations#session-statuses). Code chờ `terminated` để biết việc xong sẽ treo mãi. Hãy đọc `stop_reason.type` của `session.status_idle` để biết vì sao dừng.",
        },
        {
          t: "**Override thay thế, không gộp** — `tools` trong override hay update session phải liệt kê đủ mọi tool cần giữ.",
          why: "Override chỉ áp cho session đó và không tạo version mới (https://platform.claude.com/docs/en/managed-agents/sessions#override-agent-configuration-for-a-session). Update `tools`, `mcp_servers` của session cũng thay cả mảng, và chỉ làm được khi session `idle` (https://platform.claude.com/docs/en/managed-agents/session-operations). Update custom tool mà quên `permission_policy` thì policy quay về `always_allow`.",
        },
        {
          t: "**Sửa agent không đổi session cũ** — session giữ cấu hình lúc tạo; agent mới chỉ áp cho session tạo sau.",
          why: "Permission policy cũng vậy: muốn đổi cho session đang chạy phải update chính session đó (https://platform.claude.com/docs/en/managed-agents/permission-policies#set-a-policy-for-a-toolset). Agent trong `predefined_agents` cũng bị ghim version lúc agent cha được tạo hoặc update, nên không tự theo bản mới.",
        },
        {
          t: "**Đổi hướng bằng `user.interrupt`** — gửi interrupt rồi một `user.message` mới; xoá hay archive session đang `running` đều bị từ chối.",
          why: "Interrupt dừng ngay lượt gọi model, nhưng có thể chậm hơn khi tool đang chạy; lượt bị ngắt kết thúc bằng idle với `end_turn` (https://platform.claude.com/docs/en/managed-agents/events-and-streaming#interrupt-the-agent). Xoá session là vĩnh viễn và xoá cả file session tạo ra, nên tải output về trước (https://platform.claude.com/docs/en/managed-agents/session-operations#deleting-a-session).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Agent đọc nội dung không tin cậy thì dùng `limited` với `allowed_hosts` cụ thể, và để `bash` ở `auto` hoặc `always_ask`.",
      why: "Environment cấp mạng theo host chứ không theo thao tác, nên một prompt injection có thể dùng host được phép để đẩy file ra ngoài (https://platform.claude.com/docs/en/managed-agents/environments#risks-of-allowed-hosts). Policy trên `bash` tạo thêm một chốt chặn trước mỗi lệnh.",
    },
    {
      t: "Ở production, ghim version agent khi tạo session; chỉ dùng id trơn khi muốn luôn chạy bản mới nhất.",
      why: "Ghim version cho phép rollout bản mới cho một phần session trước, rồi mới chuyển hết (https://platform.claude.com/docs/en/managed-agents/sessions#creating-a-session). Id trơn lấy version mới nhất ngay lúc tạo session, nên một update vội vàng ảnh hưởng mọi session mới.",
    },
  ],
  cards: [
    ["Managed Agents khác Agent SDK ở điểm nào?", "Agent SDK là thư viện chạy vòng lặp trong process bạn vận hành; với Managed Agents, Anthropic chạy vòng lặp, sandbox và lưu session ở server."],
    ["Session phát `session.status_idle` với `requires_action`; app phải làm gì?", "Trả lời từng lệnh trong `stop_reason.event_ids`: `user.tool_confirmation` cho lệnh cần duyệt, `user.custom_tool_result` cho custom tool đã chạy xong."],
    ["Vì sao file trong sandbox có thể mất dù session vẫn còn?", "Trạng thái sandbox chỉ giữ 30 ngày kể từ lúc tạo; sau đó session chạy trên sandbox mới, nên ghi kết quả vào outputs và tải về."],
  ],
});
