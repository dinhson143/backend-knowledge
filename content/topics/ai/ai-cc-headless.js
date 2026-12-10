BK.topic({
  id: "ai-cc-headless",
  track: "ai",
  section: "ai-claude-code",
  title: "Chạy không tương tác: CLI & -p",
  goal: "Gọi Claude Code từ script với quyền, giới hạn và output đọc được bằng máy",
  needs: ["ai-cc-permissions"],
  tldr: {
    t: "`claude -p` chạy một agent loop trọn vẹn rồi thoát, không có ai trả lời prompt. Vì vậy **quyền, giới hạn và định dạng output** phải khai trước bằng cờ; script đọc stdout và exit code.",
    why: "Cờ `-p` (hay `--print`) đưa Claude Code vào chế độ non-interactive: cùng tool, cùng agent loop như phiên gõ tay, nhưng chạy một lần rồi thoát (https://code.claude.com/docs/en/headless). Không có người ngồi trước terminal nên tool call cần duyệt mà không có luật nào cho qua sẽ bị từ chối. Đây cũng là nền của GitHub Actions, GitLab CI và Agent SDK.",
  },
  story: {
    problem: "Bạn muốn Claude review diff hay sửa lint trong pipeline, nhưng phiên tương tác chờ người gõ và bấm duyệt.",
    idea: "Gọi `claude -p` như một lệnh Unix: nhận prompt và stdin, chạy loop, in kết quả ra stdout, trả exit code.",
    tradeoff: "Không ai giám sát giữa chừng, nên mọi quyền, giới hạn lượt và cách kiểm kết quả phải nghĩ trước.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-headless.svg",
      caption: "Bảy bước đánh số khớp với mục “Một lần chạy claude -p”: gọi lệnh, nạp cấu hình, dựng context, loop gọi model, kiểm quyền, dừng, trả kết quả.",
      source: "https://code.claude.com/docs/en/headless",
    },
  ],
  sections: [
    {
      title: "Một lần chạy `claude -p`",
      intro: "Từ lúc script gọi lệnh tới lúc nhận exit code có bảy bước. Bước 2 và 5 là nơi lần chạy không người trông khác phiên tương tác nhiều nhất.",
      flow: true,
      points: [
        {
          t: "**Script gọi lệnh** — truyền prompt làm đối số, cộng các cờ quyền, giới hạn và định dạng output.",
          why: "Không phải cờ nào cũng đi được với `-p`: Claude Code từ chối `--bg`, và báo lỗi ra stderr trước khi chạy nếu cờ sai (https://code.claude.com/docs/en/headless#basic-usage). Prompt bắt đầu bằng `/tên-skill` thì chạy skill hay command do người dùng gọi; lệnh chỉ có trong giao diện terminal như `/login` thì không dùng được.",
        },
        {
          t: "**Nạp cấu hình** — mặc định nạp settings, CLAUDE.md, hook, skill, MCP như phiên tương tác; `--bare` bỏ phần tự dò này.",
          why: "Không có `--bare`, `claude -p` chạy hook trong `.claude/settings.json` và nối MCP server trong `.mcp.json` của repo, kể cả thư mục chưa từng được tin, mà không hiện hộp thoại trust (https://code.claude.com/docs/en/headless#start-faster-with-bare-mode). Với `--bare`, settings và luật quyền vẫn được đọc, nhưng hook không chạy và chỉ MCP truyền bằng `--mcp-config` mới nối. Bare mode không đọc OAuth hay keychain, nên khi gọi Anthropic API phải đặt `ANTHROPIC_API_KEY` hoặc khai `apiKeyHelper`.",
        },
        {
          t: "**Dựng context** — ghép system prompt (mặc định, nối thêm hoặc thay hẳn), prompt và nội dung pipe vào stdin.",
          why: "Chế độ `-p` đọc stdin, nên `git diff main | claude -p \"...\"` đưa diff vào mà Claude không cần quyền Bash để tự đọc. Stdin pipe vào bị giới hạn 10MB; vượt thì Claude Code thoát với mã khác 0, nên dữ liệu lớn hơn hãy ghi ra file và nêu đường dẫn trong prompt (https://code.claude.com/docs/en/headless#pipe-data-through-claude).",
        },
        {
          t: "**Loop gọi model** — Claude trả lời, hoặc xin gọi tool rồi nhận kết quả và lặp lại tới khi xong.",
          why: "Mỗi lượt (turn) là một lần model trả lời, kèm tool call nếu có; loop kết thúc khi model trả lời mà không gọi tool nào (https://code.claude.com/docs/en/agent-sdk/agent-loop). Cơ chế loop chung được giải thích ở bài Claude Code chạy thế nào; ở đây chỉ cần biết loop không dừng để hỏi người.",
        },
        {
          t: "**Kiểm quyền từng tool call** — luật allow, deny và permission mode quyết định; tool call cần duyệt mà không có gì cho qua sẽ bị từ chối.",
          why: "Từ v2.1.302, lần chạy `-p` không đặt mode sẽ bắt đầu ở Manual (`default`); tool call cần duyệt sẽ bị từ chối trừ khi allow rule, hook `PermissionRequest`, hoặc `--permission-prompt-tool` cho qua (https://code.claude.com/docs/en/permission-modes). Lần gọi tool bị từ chối được trả về Claude dưới dạng kết quả lỗi, nên Claude thường thử cách khác hoặc báo không làm được. Thứ tự xét luật nằm ở bài Quyền & permission mode.",
        },
        {
          t: "**Loop dừng** — dừng khi Claude xong việc, hoặc sớm hơn khi chạm `--max-turns` hay `--max-budget-usd`.",
          why: "Cả hai cờ chỉ dùng ở print mode và mặc định không giới hạn (https://code.claude.com/docs/en/cli-reference). Ngân sách được so với chi phí ước tính phía client sau mỗi response, nên chi tiêu có thể vượt mức đặt một chút; hãy chừa khoảng dư (https://code.claude.com/docs/en/agent-sdk/agent-loop#budget-headroom). Nếu Claude đã mở việc chạy nền, lần chạy chờ việc đó: lệnh nền chờ tới khi xong hoặc hết hạn riêng, còn subagent nền bị dừng sau 10 phút chờ liên tục (https://code.claude.com/docs/en/headless#background-tasks-at-exit).",
        },
        {
          t: "**Trả kết quả** — in ra stdout theo `--output-format`, thoát với mã 0 khi thành công và khác 0 khi thất bại.",
          why: "Lỗi xảy ra bên trong lần chạy, như thiếu xác thực, được in thành kết quả trên stdout chứ không chỉ ra stderr, nên script phải xem cả exit code lẫn nội dung (https://code.claude.com/docs/en/headless#basic-usage). Dừng bằng SIGTERM thì thoát với mã 143 và lượt đang dở không có kết quả; muốn kết thúc lượt cho gọn thì gửi SIGINT trước.",
        },
      ],
    },
    {
      title: "Ba định dạng output",
      intro: "`--output-format` quyết định script nhận gì. Chọn theo việc script cần đọc kết quả cuối hay theo dõi từng sự kiện.",
      table: {
        head: ["Định dạng", "Stdout chứa gì", "Chọn khi"],
        rows: [
          {
            cells: ["`text` (mặc định)", "Chỉ văn bản trả lời cuối cùng.", "Người đọc kết quả, hoặc ghi thẳng ra file."],
            why: "Khi việc chạy nền mở thêm lượt mới, định dạng `text` in kết quả của từng lượt, còn `json` chỉ in lượt cuối (https://code.claude.com/docs/en/headless#background-tasks-at-exit). Text không có `session_id` nên khó nối tiếp đúng phiên.",
          },
          {
            cells: ["`json`", "Một object: `result`, `session_id`, usage, chi phí ước tính và các metadata khác.", "Script cần một kết quả cuối và metadata để rẽ nhánh."],
            why: "Object này có cùng dạng result message mà Agent SDK mô tả: trường `subtype` là `success` hoặc lỗi như `error_max_turns`, `error_max_budget_usd`; trường `result` chỉ có khi thành công (https://code.claude.com/docs/en/agent-sdk/agent-loop#handle-the-result). Thêm `--json-schema` thì đầu ra đúng schema nằm ở `structured_output`. Cách thiết kế schema nằm ở bài Structured output & JSON schema.",
          },
          {
            cells: ["`stream-json`", "Mỗi dòng một sự kiện JSON: `system/init`, assistant, user, `result`.", "Hiện tiến độ trực tiếp, hoặc CI kiểm tra plugin, MCP có nạp được."],
            why: "Ví dụ trong docs luôn kèm `--verbose`; thêm `--include-partial-messages` thì nhận cả từng đoạn chữ đang sinh (https://code.claude.com/docs/en/headless#stream-responses). Sự kiện `system/init` liệt kê model, tool, MCP server và plugin, kèm `mcp_server_errors` khi một mục `--mcp-config` bị bỏ qua. Tìm message `result` theo `type` vì có thể có sự kiện đến sau nó.",
          },
        ],
      },
    },
    {
      title: "Script mẫu: kiểm diff và lấy JSON đúng schema",
      intro: "Script chạy trong CI, đưa diff qua stdin, chỉ cho đọc file, giới hạn lượt và đòi output theo schema để bước sau đọc được.",
      code: {
        lang: "bash",
        lines: [
          "#!/usr/bin/env bash",
          ["set -euo pipefail", "claude thoát mã khác 0 thì script dừng luôn"],
          ["git diff main | claude --bare -p \"Liệt kê lỗi chính tả trong diff này\" \\", "--bare: không chạy hook, MCP của repo; cần ANTHROPIC_API_KEY"],
          ["  --allowedTools \"Read\" \\", "chỉ duyệt trước tool Read"],
          ["  --max-turns 5 \\", "chặn loop chạy quá lâu"],
          "  --output-format json \\",
          "  --json-schema '{\"type\":\"object\",\"properties\":{\"typos\":{\"type\":\"array\",\"items\":{\"type\":\"string\"}}},\"required\":[\"typos\"]}' \\",
          "  > out.json",
          ["jq -e '.structured_output' out.json > typos.json", "-e: trường thiếu hoặc null thì jq thoát mã 1"],
        ],
      },
      points: [
        {
          t: "Luôn kiểm `structured_output` có tồn tại trước khi dùng, vì lần chạy không tạo được output hợp lệ sẽ không có trường này.",
          why: "Docs lấy ví dụ Claude từ chối yêu cầu: response vẫn có metadata nhưng thiếu `structured_output` (https://code.claude.com/docs/en/headless#get-structured-output). Schema không hợp lệ thì `claude` thoát ngay với lỗi `--json-schema is not a valid JSON Schema`. Từ khoá `format` như `\"format\": \"email\"` chỉ là chú thích, Claude Code không ép.",
        },
      ],
    },
    {
      title: "Cờ hay dùng khi chạy từ script",
      intro: "Bảng gom các cờ theo câu hỏi script phải trả lời trước khi chạy. Danh sách đầy đủ nằm ở trang CLI reference.",
      table: {
        head: ["Nhóm", "Cờ", "Tác dụng"],
        rows: [
          {
            cells: ["Nạp gì", "`--bare`, `--settings`, `--mcp-config`, `--strict-mcp-config`, `--add-dir`", "Quyết định cấu hình và MCP server nào có mặt trong lần chạy."],
            why: "`--settings` nhận file hoặc chuỗi JSON và đè các key cùng tên, còn phần lớn danh sách được gộp (https://code.claude.com/docs/en/cli-reference). `--strict-mcp-config` bỏ server trong `.mcp.json`, `~/.claude.json` hay plugin, chỉ dùng server truyền qua `--mcp-config`. Khi truyền `--mcp-config` cùng `-p`, Claude Code chờ các server còn đang kết nối trước lượt đầu, tối đa bằng `MCP_TIMEOUT` (mặc định 30 giây).",
          },
          {
            cells: ["Được làm gì", "`--allowedTools`, `--disallowedTools`, `--tools`, `--permission-mode`", "Duyệt trước, cấm, hoặc giới hạn hẳn bộ tool mà Claude nhìn thấy."],
            why: "`--allowedTools` duyệt trước nhưng không ẩn tool khác; `--tools` mới giới hạn bộ tool built-in, và không áp cho MCP tool (https://code.claude.com/docs/en/cli-reference). `--disallowedTools` với tên trần gỡ tool khỏi context, với pattern như `Bash(rm *)` thì chỉ chặn lệnh khớp. Cú pháp luật giống luật trong settings.",
          },
          {
            cells: ["Không ai duyệt", "`--permission-prompts none`, `--permission-prompt-tool`", "Từ chối ngay các prompt quyền, hoặc giao chúng cho một MCP tool trả lời."],
            why: "Khi có nơi trả lời prompt (callback `canUseTool` của SDK hay `--permission-prompt-tool`), lần chạy chờ nơi đó trả lời từng prompt. Cờ `--permission-prompts none` bỏ chờ và từ chối mọi thứ mà luật, hook và mode chưa quyết (https://code.claude.com/docs/en/headless#turn-off-permission-prompts-in-unattended-runs). Cờ này cũng gỡ tool cần người như `AskUserQuestion`. Muốn áp lâu dài thì đặt `permissions.denyInsteadOfPrompting`.",
          },
          {
            cells: ["Dừng khi nào", "`--max-turns`, `--max-budget-usd`", "Chặn loop chạy quá số lượt hoặc quá mức chi tiêu ước tính."],
            why: "Chạm giới hạn thì result có `subtype` là `error_max_turns` hoặc `error_max_budget_usd` và không có trường `result` (https://code.claude.com/docs/en/agent-sdk/agent-loop#turns-and-budget). Chi tiêu của subagent cũng tính vào ngân sách. Khi chọn số cho `--max-turns`, đếm các lượt có tool call rồi cộng thêm một lượt cho câu trả lời cuối. Thiếu lượt đó thì lần chạy dừng ở `error_max_turns` mà không có câu trả lời.",
          },
          {
            cells: ["Nối phiên", "`--continue`, `--resume <id>`, `--no-session-persistence`", "Tiếp phiên gần nhất, tiếp đúng phiên theo ID, hoặc không lưu phiên."],
            why: "Lấy `session_id` từ output `json` rồi truyền vào `--resume` để tiếp đúng cuộc hội thoại, kể cả từ thư mục khác trên cùng máy (https://code.claude.com/docs/en/headless#continue-conversations). `claude -c` gõ tay bỏ qua phiên tạo bằng `-p`, còn `claude -p --continue` thì tính cả chúng. Session nói chung nằm ở bài Session, checkpoint & rewind.",
          },
          {
            cells: ["Model nào", "`--model`, `--fallback-model`", "Chọn model theo alias hoặc tên đầy đủ, kèm chuỗi model dự phòng."],
            why: "`--model` đè setting `model` và biến `ANTHROPIC_MODEL`; `--fallback-model` nhận danh sách cách nhau bởi dấu phẩy, thử lần lượt khi model chính quá tải hoặc không còn (https://code.claude.com/docs/en/cli-reference). Tên và alias model thay đổi theo thời gian, nên kiểm trang Model configuration trước khi ghim vào script.",
          },
        ],
      },
    },
    {
      title: "Nối thêm hay thay system prompt",
      intro: "Bốn cờ chỉnh system prompt chia hai cách. Hỏi một câu: Claude có còn là trợ lý viết code trong việc này không?",
      table: {
        head: ["Cách", "Cờ", "Giữ lại gì", "Chọn khi"],
        rows: [
          {
            cells: ["Nối thêm", "`--append-system-prompt`, `--append-system-prompt-file`", "Toàn bộ prompt mặc định: hướng dẫn tool, an toàn, quy ước code.", "Claude vẫn viết code, chỉ thêm vai, định dạng hay luật riêng."],
            why: "Ví dụ trong docs nối \"You are a security engineer\" để review diff mà vẫn giữ mọi hướng dẫn mặc định (https://code.claude.com/docs/en/headless#customize-the-system-prompt). Dùng cả bản chữ và bản file thì nội dung file đứng trước, bất kể thứ tự cờ.",
          },
          {
            cells: ["Thay hẳn", "`--system-prompt`, `--system-prompt-file`", "Không giữ gì; bạn tự lo hướng dẫn tool và an toàn.", "Agent không làm code, chạy trong pipeline không ai xem."],
            why: "Thay prompt thì mất cả hướng dẫn tool lẫn chỉ dẫn an toàn, và lần chạy cũng không có ảnh chụp git status (https://code.claude.com/docs/en/headless#customize-the-system-prompt). Hai cách dùng chung được: thay prompt mặc định rồi nối thêm phần riêng bằng cờ append. Quy ước luôn đúng cho project thì đặt trong CLAUDE.md, xem bài CLAUDE.md, rule & auto memory.",
          },
        ],
      },
      points: [
        {
          t: "Tiếp phiên bằng `--resume` hay `--continue` thì Claude Code dùng lại system prompt đã ghi ở lượt đầu, nên cờ mới chưa áp ngay.",
          why: "Prompt được dựng một lần ở request đầu và ghi vào session; text mới chỉ áp sau khi hội thoại được compact hoặc ở phiên mới (https://code.claude.com/docs/en/cli-reference#system-prompt-flags-in-resumed-conversations). Muốn dựng lại mỗi request, ví dụ khi đang thử câu chữ, thì truyền `--system-prompt-snapshot off`.",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Repo lạ mà thiếu `--bare`** — hook và MCP server do repo khai sẽ chạy ngay, không qua hộp thoại tin cậy nào.",
          why: "Chế độ `-p` không hiện workspace trust dialog hay prompt duyệt từng MCP server (https://code.claude.com/docs/en/headless#start-faster-with-bare-mode). Docs khuyên dùng `--bare` cho script và SDK không cần hook, và cho biết nó sẽ thành mặc định của `-p` trong bản sau.",
        },
        {
          t: "**Viết `Bash(git diff*)` thiếu dấu cách** — pattern khớp cả `git diff-index`; viết `Bash(git diff *)` mới khớp đúng lệnh.",
          why: "Dấu cách trước `*` tạo ranh giới từ, nên `Bash(git diff *)` khớp `git diff` có hoặc không có đối số (https://code.claude.com/docs/en/headless#create-a-commit). Thiếu dấu cách, mọi lệnh bắt đầu bằng chuỗi `git diff` đều được duyệt.",
        },
        {
          t: "**Coi exit code 0 là xong** — Claude có thể từ chối, bị chặn quyền hoặc trả lời không đủ mà lần chạy vẫn thành công.",
          why: "Exit code chỉ báo lần chạy có hỏng hay không; tool bị từ chối được trả về Claude như một kết quả, và với `stream-json` các lần từ chối nằm trong `permission_denials` của result (https://code.claude.com/docs/en/headless#turn-off-permission-prompts-in-unattended-runs). Hãy kiểm `subtype`, `structured_output` hay test của chính bạn.",
        },
        {
          t: "**Liệt kê `Bash` trần trong `--allowedTools`** — Claude chạy được mọi lệnh shell mà không hỏi; chỉ liệt kê đúng lệnh cần.",
          why: "Tên tool trần là luật allow rộng nhất cho tool đó (https://code.claude.com/docs/en/headless#auto-approve-tools). Riêng khi lần chạy bắt đầu ở auto mode, Claude Code bỏ mục `Bash` trần và để classifier xét từng lệnh. Ranh giới cứng hơn cho máy CI nằm ở bài Sandbox, bảo mật & dữ liệu.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi cờ nào cho Claude Code chạy không tương tác trong CI thì đáp `-p`, kèm `--output-format json` để máy đọc được.",
      why: "Không có `-p`, lệnh `claude` mở phiên tương tác và chờ input, nên job CI treo tới khi hết thời gian. Phần tích hợp với PR và GitHub Actions nằm ở bài Claude Code trong CI & review PR.",
    },
    { t: "Cần callback duyệt quyền hay message có kiểu thì dùng Agent SDK thay vì bọc `claude -p` bằng shell.", why: "SDK chạy cùng agent loop nhưng trả message dạng object và nhận callback `canUseTool` trong code của bạn; chi tiết ở bài Claude Agent SDK." },
  ],
  cards: [
    ["Vì sao một lần chạy `claude -p` báo thành công mà file không được sửa?", "Tool call Edit cần duyệt nhưng không có luật, hook hay mode nào cho qua nên bị từ chối; Claude nhận lỗi rồi kết thúc bình thường."],
    ["Lấy kết quả đúng một JSON schema từ CLI thế nào?", "Dùng `--output-format json` cùng `--json-schema`, rồi đọc trường `structured_output` sau khi kiểm nó tồn tại."],
    ["Khi nào nên dùng `--bare`?", "Khi script không cần hook, skill hay MCP của repo: khởi động nhanh hơn và không tự chạy cấu hình lạ; nhớ đặt `ANTHROPIC_API_KEY`."],
  ],
});
