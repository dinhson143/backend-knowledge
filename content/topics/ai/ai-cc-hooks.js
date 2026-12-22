BK.topic({
  id: "ai-cc-hooks",
  track: "ai",
  section: "ai-claude-code",
  title: "Hook: ép luật bằng code",
  goal: "Viết hook chặn, sửa hoặc bổ sung hành động của Claude ở đúng điểm trong vòng đời",
  needs: ["ai-cc-permissions"],
  tldr: {
    t: "Hook là code của bạn mà **Claude Code chạy ở một sự kiện** như PreToolUse hay Stop. Nó chạy mọi lần, nên dùng cho việc **phải xảy ra**.",
    why: "Docs gọi đây là điều khiển tất định: hành động luôn xảy ra thay vì chờ model tự chọn làm (https://code.claude.com/docs/en/hooks-guide). Lời dặn trong CLAUDE.md hay skill chỉ là chữ trong context, model có thể quên hoặc hiểu sai; hook do harness (phần chương trình bọc quanh model) gọi nên model không bỏ qua được.",
  },
  story: {
    problem: "Bạn dặn \"đừng đụng vào .env\", nhưng sau vài chục lượt Claude quên một lần, và một lần là đủ hỏng.",
    idea: "Gắn lệnh vào sự kiện: trước tool call thì chặn, sau tool call thì format, trước khi dừng thì kiểm tra việc đã xong.",
    tradeoff: "Hook chạy với quyền của user và thêm độ trễ; matcher hẹp thì bỏ sót đường khác như Bash, rộng thì chậm.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-hooks.svg",
      caption: "Sáu bước đánh số như mục Một hook chạy thế nào: sự kiện, lọc matcher và if, gửi input JSON, handler chạy song song, trả kết quả, Claude Code gộp rồi chặn, hỏi, sửa input hoặc thêm context.",
      source: "https://code.claude.com/docs/en/hooks",
    },
  ],
  sections: [
    {
      title: "Một hook chạy thế nào",
      intro: "Lấy ví dụ Claude sắp gọi Bash. Sáu bước dưới đây do Claude Code làm; model chỉ thấy kết quả cuối.",
      flow: true,
      points: [
        {
          t: "**Sự kiện xảy ra** — Claude Code tới một điểm trong vòng đời, ở đây là PreToolUse: tool call đã có tên và input nhưng chưa chạy.",
          why: "Mỗi sự kiện có thời điểm cố định, như SessionStart khi mở hoặc resume phiên, Stop khi Claude trả lời xong (https://code.claude.com/docs/en/hooks). Chọn sai sự kiện là lỗi hay gặp nhất: muốn chặn thì phải là PreToolUse, vì PostToolUse chạy khi tool đã chạy xong.",
        },
        {
          t: "**Lọc theo matcher rồi `if`** — matcher so với tên tool, `if` so với cả lệnh theo cú pháp luật quyền; không khớp thì hook không chạy.",
          why: "Matcher chỉ gồm chữ, số, `_`, `-`, dấu cách, `|` hay dấu phẩy thì so khớp nguyên chuỗi hoặc theo danh sách, như `Edit|Write`. Có ký tự khác thì matcher thành regex JavaScript không neo đầu cuối. Matcher phân biệt hoa thường (https://code.claude.com/docs/en/hooks). `if` chứa đúng một luật như `Bash(rm *)`. Trường này chỉ có tác dụng trên PreToolUse, PostToolUse, PostToolUseFailure, PermissionRequest, PermissionDenied, PreSkillShellCommand; đặt ở sự kiện khác thì hook không chạy (https://code.claude.com/docs/en/hooks-guide).",
        },
        {
          t: "**Gửi input JSON** — handler nhận một object JSON gồm trường chung như `session_id`, `cwd`, `permission_mode`, `hook_event_name` và trường riêng của sự kiện.",
          why: "PreToolUse có thêm `tool_name`, `tool_input`, `tool_use_id`; UserPromptSubmit có `prompt`; SessionStart có `source` là `startup`, `resume`, `clear`, `compact` hoặc `fork` (https://code.claude.com/docs/en/hooks). Command hook đọc từ stdin, http hook nhận qua body của POST, prompt và agent hook nhận qua chỗ `$ARGUMENTS` trong prompt.",
        },
        {
          t: "**Các handler khớp chạy song song** — mọi hook khớp cùng chạy; một handler giống hệt được khai báo ở nhiều file settings chỉ chạy một lần.",
          why: "Vì chạy song song, hook ghi log vẫn ghi xong dù hook khác chặn lệnh (https://code.claude.com/docs/en/hooks-guide). Mỗi handler có `timeout` riêng tính bằng giây; mặc định là 10 phút cho command, http, mcp_tool (30 giây trên UserPromptSubmit), 30 giây cho prompt, 60 giây cho agent. Riêng SessionEnd chỉ có tổng 1,5 giây cho mọi hook, trừ khi bạn đặt timeout dài hơn (https://code.claude.com/docs/en/hooks).",
        },
        {
          t: "**Trả kết quả** — command hook báo bằng exit code, JSON trên stdout và lý do trên stderr; http hook trả JSON trong body.",
          why: "Exit 0 mà stdout là một object JSON thì Claude Code đọc các trường quyết định. Exit 2 là chặn, stderr thành lý do. Exit khác là lỗi không chặn: việc vẫn chạy, trừ khi hook đặt `onFailure: \"block\"` (https://code.claude.com/docs/en/hooks). Chọn một cách cho mỗi hook: hoặc exit 2 kèm stderr, hoặc exit 0 kèm JSON (https://code.claude.com/docs/en/hooks-guide).",
        },
        {
          t: "**Gộp và áp dụng** — hook trả khác nhau thì deny thắng, rồi defer, ask, allow; sau đó tool call mới xét quyền.",
          why: "Hook trả `allow` chỉ bỏ hộp hỏi duyệt, không vượt luật deny và ask trong settings; hook trả `deny` thì chặn ở mọi permission mode, kể cả `bypassPermissions` (https://code.claude.com/docs/en/hooks-guide). Thứ tự xét giữa hook và luật nằm ở bài Quyền & permission mode.",
        },
      ],
    },
    {
      title: "Sự kiện hay dùng",
      intro: "Claude Code có hơn ba mươi lăm sự kiện, còn thêm theo phiên bản; bảng chỉ giữ những sự kiện dùng nhiều nhất. Danh sách đầy đủ ở https://code.claude.com/docs/en/hooks.",
      table: {
        head: ["Sự kiện", "Chạy khi", "Chặn được?", "Dùng cho"],
        rows: [
          {
            cells: ["`SessionStart`", "Mở, resume, `/clear` hoặc sau compact (tóm tắt hội thoại cho gọn context).", "Không.", "Nạp context động, đặt biến môi trường."],
            why: "Stdout dạng chữ của hook này được thêm vào context. Hook ghi `export NAME=value` vào file `$CLAUDE_ENV_FILE` thì các lệnh Bash sau đó trong phiên thấy biến đó (https://code.claude.com/docs/en/hooks). Matcher `compact` giúp nhắc lại quy ước sau khi compact đã tóm tắt mất chi tiết (https://code.claude.com/docs/en/hooks-guide).",
          },
          {
            cells: ["`UserPromptSubmit`", "Bạn gửi prompt, trước khi Claude xử lý.", "Có, bỏ prompt.", "Chặn prompt chứa secret, thêm context."],
            why: "`decision: \"block\"` bỏ prompt và cho user thấy `reason`; `additionalContext` hoặc stdout dạng chữ được thêm cạnh prompt (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`PreToolUse`", "Trước mỗi tool call.", "Có.", "Chặn lệnh nguy hiểm, sửa input, buộc hỏi."],
            why: "Chạy trước mọi kiểm tra permission mode, kể cả `dontAsk`, nên là chỗ đặt chính sách mà user không lách được bằng cách đổi mode (https://code.claude.com/docs/en/hooks-guide).",
          },
          {
            cells: ["`PermissionRequest`", "Claude Code sắp hiện hộp hỏi duyệt.", "Có, qua object `decision`.", "Tự duyệt hoặc từ chối thay người."],
            why: "Hook trả `decision.behavior` là `allow` hoặc `deny`; exit 2 không được đọc thành quyết định ở sự kiện này (https://code.claude.com/docs/en/hooks). Matcher rỗng hay `.*` sẽ tự duyệt mọi prompt, kể cả ghi file và lệnh shell, nên giữ matcher hẹp nhất có thể (https://code.claude.com/docs/en/hooks-guide).",
          },
          {
            cells: ["`PostToolUse`", "Sau khi tool chạy thành công.", "Không huỷ được việc đã làm.", "Format, lint, ghi log, báo lỗi cho Claude."],
            why: "`decision: \"block\"` chỉ gắn `reason` cạnh kết quả tool để Claude sửa tiếp; `updatedToolOutput` thay output trước khi Claude đọc, nhưng side effect đã xảy ra (https://code.claude.com/docs/en/hooks). Tool lỗi thì sự kiện là PostToolUseFailure.",
          },
          {
            cells: ["`Stop`, `SubagentStop`", "Claude hoặc subagent trả lời xong.", "Có, buộc làm tiếp.", "Kiểm tra test đã xanh trước khi dừng."],
            why: "Stop chạy mỗi khi Claude trả lời xong, không chỉ khi xong việc, và không chạy khi bạn ngắt; lỗi API thì chạy StopFailure (https://code.claude.com/docs/en/hooks-guide). Turn bị ngắt, như khi nhấn `Esc`, chạy sự kiện `Interrupt` (từ v2.1.335), chỉ để ghi log hoặc dọn dẹp vì output bị bỏ qua (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`SessionEnd`", "Phiên kết thúc, như `/clear`, logout hay thoát.", "Không.", "Dọn dẹp, ghi log cuối phiên."],
            why: "Matcher lọc theo `reason` như `clear`, `logout`, `prompt_input_exit`; JSON output bị bỏ qua. Mọi hook SessionEnd chung ngân sách 1,5 giây, nên việc nặng phải đẩy ra nền (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`Notification`", "Claude Code gửi thông báo, như khi chờ bạn duyệt.", "Không.", "Báo lên desktop hoặc chat của team."],
            why: "Sự kiện này phù hợp để biết Claude đang chờ input mà không phải nhìn terminal (https://code.claude.com/docs/en/hooks-guide).",
          },
        ],
      },
    },
    {
      title: "Cấu hình: sự kiện, matcher, handler",
      intro: "Khối `hooks` trong file settings có ba tầng: tên sự kiện, nhóm matcher, rồi danh sách handler. Ví dụ đặt trong `.claude/settings.json` của project.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"hooks\": {",
          "    \"PreToolUse\": [",
          "      {",
          ["        \"matcher\": \"Edit|Write\",", "chỉ tool Edit và Write, không gồm Bash"],
          "        \"hooks\": [",
          ["          { \"type\": \"command\",", "chạy script, input JSON trên stdin"],
          ["            \"command\": \"\\\"$CLAUDE_PROJECT_DIR\\\"/.claude/hooks/protect-files.sh\" }", "đường dẫn tuyệt đối theo gốc project"],
          "        ]",
          "      }",
          "    ],",
          "    \"PostToolUse\": [",
          "      {",
          "        \"matcher\": \"Edit|Write\",",
          "        \"hooks\": [",
          ["          { \"type\": \"command\",", "format file Claude vừa sửa"],
          "            \"command\": \"f=$(jq -r '.tool_input.file_path') && npx prettier --write --ignore-unknown \\\"$f\\\"\" }",
          "        ]",
          "      }",
          "    ]",
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "**Tool MCP có tên dạng `mcp__<server>__<tool>`** — matcher `mcp__memory__.*` bắt mọi tool của server `memory`.",
          why: "Tên có dấu chấm và sao nên matcher thành regex. Tool của MCP server đi kèm plugin có tên `mcp__plugin_<plugin>_<server>__<tool>` (https://code.claude.com/docs/en/hooks).",
        },
        {
          t: "**`$CLAUDE_PROJECT_DIR` trỏ tới gốc project** lúc mở phiên; thư mục hiện tại lấy từ `cwd` trong input.",
          why: "Đường dẫn tương đối hỏng khi Claude `cd` sang thư mục khác, nên docs khuyên dùng biến này hoặc đường dẫn tuyệt đối. Thêm `\"args\": []` để chạy script trực tiếp không qua shell, khỏi lo dấu nháy (https://code.claude.com/docs/en/hooks-guide).",
        },
        {
          t: "**`/hooks` mở danh sách chỉ đọc** các hook đang cấu hình, kèm nguồn: user, project, local, plugin hay session.",
          why: "Sửa file settings khi Claude Code đang chạy thì file watcher thường tự nạp lại. Hook không hiện thì kiểm tra JSON hợp lệ (không dấu phẩy thừa, không comment) và đúng vị trí file (https://code.claude.com/docs/en/hooks-guide).",
        },
      ],
    },
    {
      title: "Năm kiểu handler",
      intro: "Trường `type` quyết định ai đưa ra kết quả. Command hợp với luật cố định; prompt và agent dùng khi cần phán đoán.",
      table: {
        head: ["`type`", "Chạy gì", "Trả kết quả bằng", "Hợp khi"],
        rows: [
          ["`command`", "Lệnh shell hoặc script.", "Exit code, stdout, stderr.", "Luật cố định: chặn đường dẫn, format, ghi log."],
          {
            cells: ["`http`", "POST input JSON tới một URL.", "JSON trong body phản hồi.", "Dịch vụ audit chung của team."],
            why: "Status khác 2xx hoặc request lỗi là lỗi không chặn, trừ khi đặt `onFailure: \"block\"`. Header chỉ thay được biến môi trường có trong `allowedEnvVars` (https://code.claude.com/docs/en/hooks-guide).",
          },
          {
            cells: ["`mcp_tool`", "Gọi một tool trên MCP server đã cấu hình.", "Output của tool MCP.", "Tái dùng logic đã có trong MCP server."],
            why: "Trường `input` thay được giá trị từ input của hook, như `${tool_input.file_path}` (https://code.claude.com/docs/en/hooks). Cách cấu hình MCP server ở bài MCP: nối Claude với hệ thống ngoài.",
          },
          {
            cells: ["`prompt`", "Một lượt hỏi model Claude.", "JSON `{\"ok\": …, \"reason\": …}`.", "Phán đoán chỉ cần input của hook."],
            why: "Trên Stop, `ok: false` đưa `reason` về cho Claude để làm tiếp. Trên PreToolUse, `ok: false` từ chối call và mặc định kết thúc turn; đặt `continueOnBlock: true` để trả lý do cho Claude như lỗi tool (https://code.claude.com/docs/en/hooks-guide).",
          },
          {
            cells: ["`agent`", "Một subagent có tool như Read, Grep, Glob.", "JSON `ok`, `reason` như prompt.", "Cần kiểm tra trạng thái thật của code, như chạy test."],
            why: "Docs ghi agent hook đang ở mức thử nghiệm và khuyên dùng command hook cho production; mỗi lần chạy tối đa 50 lượt dùng tool (https://code.claude.com/docs/en/hooks-guide).",
          },
        ],
      },
    },
    {
      title: "Exit code và output JSON",
      intro: "Hook quyết định bằng exit code, hoặc bằng JSON trên stdout khi exit 0. Các trường quyết định của PreToolUse phải nằm trong `hookSpecificOutput`.",
      table: {
        head: ["Trả về", "Hiệu lực", "Ghi chú"],
        rows: [
          {
            cells: ["Exit 0", "Không phản đối; stdout là JSON thì được đọc.", "Không có nghĩa là duyệt: call vẫn qua luồng quyền."],
            why: "Trên UserPromptSubmit, SessionStart và vài sự kiện khác, stdout dạng chữ thành context; Claude không bao giờ thấy stderr khi exit 0 (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["Exit 2", "Chặn, stderr thành lý do.", "Sự kiện không chặn được thì chỉ hiện stderr cho user."],
            why: "Trên PreToolUse, exit 2 đi cùng đường với `deny`: Claude nhận stderr làm phản hồi và tự đổi cách làm (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["Exit khác", "Lỗi không chặn, việc vẫn chạy.", "Exit 1 không chặn; muốn chặn khi hook hỏng thì đặt `onFailure: \"block\"`."],
            why: "Một guard bị crash mà không có `onFailure: \"block\"` thì call đi tiếp vào luồng quyền như không có hook (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`permissionDecision`", "PreToolUse: `allow`, `deny`, `ask` hoặc `defer`.", "`defer` chỉ có khi chạy `-p`, để app bên ngoài tiếp tục call sau."],
            why: "`permissionDecisionReason` hiện cho user với `ask` và cho Claude với `deny` (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`updatedInput`", "Thay toàn bộ input của tool.", "Ghép với `allow` để duyệt luôn, hoặc `ask` để người xem bản sửa."],
            why: "Phải gửi cả các trường không đổi; luật quyền xét trên input mới. Nhiều hook cùng sửa một input thì không được gộp và không biết bản nào thắng (https://code.claude.com/docs/en/hooks-guide).",
          },
          {
            cells: ["`additionalContext`", "Thêm một đoạn chữ vào context của Claude.", "Viết như mô tả sự thật, không như lệnh."],
            why: "Đoạn chữ vào context dưới dạng system reminder; câu kiểu ra lệnh có thể kích hoạt lớp chống prompt injection. Mỗi chuỗi tối đa 10.000 ký tự (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`continue: false`", "Dừng Claude hẳn, `stopReason` hiện cho user.", "Một mình nó không chặn tool call; kèm `deny` để chặn."],
            why: "Trường dùng chung cho mọi sự kiện; `systemMessage` hiện cảnh báo cho user (https://code.claude.com/docs/en/hooks).",
          },
        ],
      },
    },
    {
      title: "Script chặn sửa file được bảo vệ",
      intro: "Script cho hook PreToolUse ở mục cấu hình. Nó đọc input JSON từ stdin, so đường dẫn với danh sách cấm và exit 2 để chặn.",
      code: {
        lang: "bash",
        lines: [
          "#!/bin/bash",
          ["INPUT=$(cat)", "input JSON tới qua stdin"],
          ["FILE=$(echo \"$INPUT\" | jq -er '.tool_input.file_path // \"\"') \\", "không đọc được input thì chặn"],
          "  || { echo \"Blocked: can't read hook input\" >&2; exit 2; }",
          "for p in \".env\" \"package-lock.json\" \".git/\"; do",
          "  if [[ \"$FILE\" == *\"$p\"* ]]; then",
          ["    echo \"Blocked: $FILE matches protected pattern '$p'\" >&2", "stderr thành phản hồi cho Claude"],
          "    exit 2",
          "  fi",
          "done",
          ["exit 0", "không phản đối, không phải duyệt"],
        ],
      },
      points: [
        {
          t: "**Thử script trước khi gắn**: `echo '{\"tool_input\":{\"file_path\":\".env\"}}' | ./protect-files.sh; echo $?` phải in ra 2.",
          why: "Docs khuyên pipe JSON mẫu vào script để xem exit code, và `chmod +x` nếu script không chạy (https://code.claude.com/docs/en/hooks-guide). Script này phỏng theo ví dụ trong hooks guide.",
        },
      ],
    },
    {
      title: "Hook nằm ở đâu và sống bao lâu",
      intro: "Hook khai báo trong file settings có hiệu lực suốt phiên. Hook gắn với một component như skill, subagent, plugin chỉ có hiệu lực khi component đó đang dùng.",
      table: {
        head: ["Nơi khai báo", "Hiệu lực", "Chia sẻ"],
        rows: [
          ["`~/.claude/settings.json`", "Mọi project trên máy bạn.", "Không."],
          ["`.claude/settings.json`", "Một project.", "Có, commit vào repo."],
          ["`.claude/settings.local.json`", "Một project, chỉ máy bạn.", "Không."],
          {
            cells: ["Managed settings", "Cả tổ chức.", "Admin đặt."],
            why: "`disableAllHooks` ở user hay project không tắt được hook managed. `allowManagedHooksOnly` trong managed settings chặn hook của user, project, local và plugin (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["Frontmatter của skill", "Từ lúc skill được gọi tới khi rời phiên, như `/clear`.", "Đi theo file skill."],
            why: "Trường `once: true` gỡ hook sau lần chạy thành công đầu tiên và chỉ có tác dụng trong frontmatter của skill (https://code.claude.com/docs/en/hooks). `/hooks` không liệt kê hook của skill chưa được gọi trong phiên (https://code.claude.com/docs/en/hooks-guide). Cách viết skill ở bài Slash command & skill.",
          },
          {
            cells: ["Frontmatter của subagent", "Trong lúc subagent chạy.", "Đi theo file subagent."],
            why: "Hook Stop khai báo ở đây được đổi thành SubagentStop, vì thứ dừng là subagent chứ không phải phiên chính (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["`hooks/hooks.json` của plugin", "Khi plugin được bật.", "Đi theo plugin."],
            why: "Hook của plugin được gộp với hook của user và project; script tham chiếu thư mục cài plugin qua `$CLAUDE_PLUGIN_ROOT` (https://code.claude.com/docs/en/hooks). Đóng gói và phân phối ở bài Plugin & marketplace.",
          },
          {
            cells: ["`hooks` trong options của Agent SDK", "Phiên `query()` đó.", "Trong code app của bạn."],
            why: "SDK nhận callback trong `options.hooks` theo cấu trúc sự kiện, matcher, danh sách callback, và vẫn nạp hook từ file settings khi `settingSources` bật như mặc định. Callback trả cùng định dạng JSON như hook shell; trả `{}` là không quyết định (https://code.claude.com/docs/en/agent-sdk/hooks). Cách dựng agent bằng SDK ở bài Claude Agent SDK.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Matcher `Edit|Write` không thấy Bash** — Claude vẫn sửa được file bằng `sed` hay `echo >`, và hook không chạy.",
          why: "Muốn thấy mọi thay đổi file thì thêm Stop hook quét cây thư mục mỗi turn, hoặc khớp cả `Bash|PowerShell` rồi đọc `git status --porcelain`; FileChanged bắt thay đổi của một file cụ thể dù ai ghi (https://code.claude.com/docs/en/hooks-guide). Với `.env`, thêm luật deny `Edit(/.env)` trong settings làm lớp chặn thứ hai.",
        },
        {
          t: "**`if` và matcher là bộ lọc gần đúng**, không phải ranh giới bảo mật; chặn cứng thì dùng luật quyền hoặc sandbox.",
          why: "Khi Claude Code không tách được lệnh Bash thành lệnh con, nó chạy hook bất kể pattern (https://code.claude.com/docs/en/hooks-guide). Ranh giới ở cấp hệ điều hành nằm ở bài Sandbox, bảo mật & dữ liệu.",
        },
        {
          t: "**Stop hook chặn mãi** — script phải đọc `stop_hook_active` và thoát 0 khi nó là `true`.",
          why: "`stop_hook_active` cho biết Claude đang chạy tiếp vì chính Stop hook đã chặn. Claude Code bỏ qua Stop hook sau tám lần chặn liên tiếp không có tool call ở giữa (https://code.claude.com/docs/en/hooks-guide).",
        },
        {
          t: "**JSON đúng mà vô hiệu** — thường do `permissionDecision` đặt ở tầng ngoài thay vì trong `hookSpecificOutput`, hoặc profile shell in chữ trước JSON.",
          why: "Output không bắt đầu bằng `{` bị đọc như chữ thường, và trường sai tầng bị bỏ qua không báo lỗi. Chạy `claude --debug` rồi tìm \"Hook JSON output had unrecognized keys\" trong debug log (https://code.claude.com/docs/en/hooks-guide).",
        },
        {
          t: "**Hook chạy với quyền của user** — hook của project trong repo lạ là code của người khác chạy trên máy bạn.",
          why: "Hook project tuân theo luật workspace trust, nhưng khi chạy `-p` chúng có thể chạy trong thư mục bạn chưa tin (https://code.claude.com/docs/en/hooks). Đọc lệnh hook trước khi thêm; `/hooks` cho xem từng lệnh và file khai báo nó.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Việc phải xảy ra mọi lần thì dùng hook; quy ước Claude nên biết thì dùng CLAUDE.md hoặc skill.",
      why: "Hook cho điều khiển tất định: hành động luôn xảy ra thay vì chờ model tự chọn làm (https://code.claude.com/docs/en/hooks-guide). Ví dụ: format sau mỗi lần sửa, chặn file, chạy test trước khi dừng. So sánh đầy đủ các cơ chế ở bài Chọn cơ chế mở rộng nào.",
    },
    {
      t: "Viết hook nhỏ, mỗi hook một việc, và để log ra stderr hay file, giữ stdout sạch cho JSON.",
      why: "Ví dụ trong claude-howto: một script PostToolUse chỉ quét secret trong file vừa ghi và báo cảnh báo qua `additionalContext`, không chặn (https://github.com/luongnv89/claude-howto/blob/main/06-hooks/security-scan.sh). Stdout có chữ lạ trước JSON làm Claude Code bỏ qua quyết định (https://code.claude.com/docs/en/hooks-guide).",
    },
  ],
  cards: [
    ["PreToolUse hook exit 0 không in gì: tool call có được duyệt không?", "Không. Exit 0 chỉ là không phản đối; call vẫn qua luật deny, ask, allow và permission mode như không có hook."],
    ["Phiên chạy `bypassPermissions`, PreToolUse hook trả `deny`: chuyện gì xảy ra?", "Call bị chặn. Deny của hook giữ ở mọi permission mode, nên dùng được cho chính sách user không lách được."],
    ["Muốn chặn sửa `.env`, nên dùng PreToolUse hay PostToolUse?", "PreToolUse. PostToolUse chạy khi tool đã chạy xong nên không huỷ được việc sửa."],
  ],
});
