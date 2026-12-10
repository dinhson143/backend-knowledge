BK.topic({
  id: "ai-cc-scheduled",
  track: "ai",
  section: "ai-claude-code",
  title: "Lịch chạy, goal & channel",
  goal: "Cho Claude Code tự chạy theo giờ, theo điều kiện hoặc theo sự kiện mà không cần người gõ",
  needs: ["ai-cc-headless"],
  tldr: {
    t: "Claude Code tự bắt đầu turn theo ba kiểu: **theo giờ** (cloud task, Desktop task, `/loop`), **theo điều kiện** (`/goal`), **theo sự kiện** (API, GitHub event, channel, Monitor).",
    why: "Cloud task tạo session mới trên hạ tầng cloud nên chạy cả khi máy tắt; Desktop task và `/loop` chạy trên máy bạn và đọc được file local (https://code.claude.com/docs/en/scheduled-tasks#compare-scheduling-options). `/goal` và channel chỉ thêm turn vào session đang mở, nên session tắt thì chúng dừng.",
  },
  story: {
    problem: "Theo dõi deploy, review PR mỗi sáng hay xử lý alert lúc nửa đêm đều cần người ngồi gõ prompt đúng lúc.",
    idea: "Lưu sẵn prompt và gắn nó với lịch, điều kiện dừng hoặc nguồn sự kiện để Claude tự bắt đầu turn.",
    tradeoff: "Không ai duyệt từng bước, nên quyền, nhánh được push và dữ liệu đầu vào phải được khoá từ trước.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-scheduled.svg",
      caption: "Bảy bước đánh số như mục Một lần cloud scheduled task chạy: trigger kích hoạt, clone repo, dựng environment, nạp prompt, chạy auto mode, đẩy nhánh claude/, xem run.",
      source: "https://code.claude.com/docs/en/routines",
    },
  ],
  sections: [
    {
      title: "Một lần cloud scheduled task chạy",
      intro: "Cloud scheduled task (trước gọi là routine) là bộ prompt, repo và connector được lưu trên tài khoản claude.ai. Mỗi lần trigger kích hoạt, task đi qua bảy bước.",
      flow: true,
      points: [
        {
          t: "**Trigger kích hoạt task** — lịch cron, lệnh POST tới endpoint `/fire` của task, hoặc GitHub event như PR mở; một task gắn được nhiều trigger.",
          why: "Giờ trong preset nhập theo múi giờ local, nhưng biểu thức cron năm trường tính theo UTC, trừ khi có tiền tố `CRON_TZ=`; biểu thức chạy dày hơn một lần mỗi giờ bị từ chối (https://code.claude.com/docs/en/routines#add-a-schedule-trigger). GitHub trigger cần Claude GitHub App cài trên repo và lọc được theo author, nhánh, label. Tạo task ở claude.ai/code/routines hoặc bằng `/schedule` trong CLI. Tính năng đang ở research preview nên giới hạn có thể đổi.",
        },
        {
          t: "**Tạo session mới và clone repo** — mỗi lần kích hoạt là một cloud session riêng, clone repo từ nhánh mặc định.",
          why: "Hai lần cập nhật cùng một PR sinh ra hai session độc lập, không session nào nhớ lần trước (https://code.claude.com/docs/en/routines#add-a-github-trigger). Run do PR event khởi động bắt đầu từ head commit của PR nếu đó là repo đầu tiên của task. Session không thấy file local của bạn, chỉ thấy bản clone mới.",
        },
        {
          t: "**Dựng cloud environment** — environment quyết định mạng ra ngoài, biến môi trường và setup script cài công cụ.",
          why: "Environment mặc định (Default) để mạng ở mức Limited: chỉ tới được allowlist mặc định như package registry và API của cloud provider; host khác bị chặn với lỗi như `403` (https://code.claude.com/docs/en/routines#environments-and-network-access). Biến môi trường hiện với mọi người dùng chung environment, nên key cho API nên để ở network secret. Kết quả setup script được cache, không chạy lại mỗi lần.",
        },
        {
          t: "**Nạp prompt đã lưu** — text gửi kèm `/fire` đến dưới dạng dữ liệu untrusted, không phải lệnh.",
          why: "Text được bọc trong khối `<routine-fire-payload>` đánh dấu là dữ liệu không tin cậy; Claude chỉ làm theo khi prompt đã lưu nói rõ phải xử lý khối đó (https://code.claude.com/docs/en/routines#trigger-a-scheduled-task). Nhờ vậy ai lấy được token cũng không ra lệnh trực tiếp cho task. Prompt đã lưu cũng không được coi là sự đồng ý cho hành động trong run.",
        },
        {
          t: "**Chạy ở auto mode với connector** — classifier duyệt thay bạn; connector đọc, ghi dịch vụ ngoài dưới tên tài khoản của bạn.",
          why: "Bạn không chọn permission mode khi tạo task: session mới bắt đầu ở auto mode nếu khả dụng (https://code.claude.com/docs/en/routines#permission-prompts-during-a-run). Hành động khớp luật ask vẫn hỏi; khi bị chặn lặp lại tới ngưỡng, run dừng ở một prompt chờ người trả lời. Task mặc định nhận mọi connector bạn đã nối, nên gỡ những connector task không cần để Claude ghi được vào ít chỗ hơn.",
        },
        {
          t: "**Đẩy thay đổi lên nhánh `claude/`** — Claude không push vào nhánh khác trừ khi prompt bảo.",
          why: "Commit và PR mang GitHub user của bạn (https://code.claude.com/docs/en/routines#repositories-and-branch-permissions). Muốn chặn chắc chắn thì dùng branch protection hoặc ruleset trên GitHub; nhưng luật nào tài khoản GitHub bạn đã nối được phép bỏ qua (bypass) thì cũng không chặn được lần push của run.",
        },
        {
          t: "**Xem run ở trang chi tiết** — trang liệt kê lịch sử run; prompt đang chờ duyệt được trả lời ở đó.",
          why: "Trạng thái Succeeded chỉ nghĩa là session kết thúc không báo lỗi; request mạng bị chặn hay việc làm dở nằm trong transcript (https://code.claude.com/docs/en/routines#view-and-interact-with-runs). Trong CLI, `/schedule list`, `/schedule update`, `/schedule run` quản lý task. Run cũng tính vào usage của tài khoản như session thường.",
        },
      ],
    },
    {
      title: "Gọi task từ alert hoặc pipeline",
      intro: "API trigger biến task thành một endpoint. Alert hay pipeline deploy gọi nó bằng request có bearer token và nhận lại URL của session mới.",
      code: {
        lang: "bash",
        lines: [
          ["curl -X POST https://api.anthropic.com/v1/claude_code/routines/$TASK_ID/fire \\", "Fire URL copy từ trang task"],
          ["  -H \"Authorization: Bearer $TASK_TOKEN\" \\", "token chỉ hiện một lần lúc tạo"],
          ["  -H \"anthropic-beta: experimental-cc-routine-2026-04-01\" \\", "header beta có ngày, sẽ đổi"],
          "  -H \"anthropic-version: 2023-06-01\" \\",
          "  -H \"Content-Type: application/json\" \\",
          ["  -d '{\"text\": \"Alert 5xx trên web-gateway, stack trace kèm theo\"}'", "text là chuỗi tự do, không được parse"],
        ],
      },
      points: [
        {
          t: "Mở URL session trong response để xem run hoặc tiếp tục hội thoại bằng tay.",
          why: "Mỗi task có token riêng, chỉ dùng để gọi task đó; Regenerate đổi token, Delete token gỡ hẳn API trigger (https://code.claude.com/docs/en/routines#add-an-api-trigger). Endpoint `/fire` chỉ dành cho người dùng claude.ai và đang sau header beta, nên shape request có thể đổi.",
        },
      ],
    },
    {
      title: "Chọn nơi chạy theo lịch",
      intro: "Ba cách chạy theo lịch khác nhau ở chỗ chạy, điều kiện để chạy và cách xử lý lần lỡ lịch.",
      table: {
        head: ["Cách", "Chạy ở đâu", "Cần gì để chạy", "Lỡ lịch thì sao"],
        rows: [
          {
            cells: ["Cloud scheduled task", "Cloud, trên bản clone mới của repo.", "Không cần máy bạn bật.", "Không lỡ vì máy tắt; vượt giới hạn số run mỗi giờ thì run chờ."],
            why: "Thêm được API và GitHub trigger, thứ mà hai cách kia không có (https://code.claude.com/docs/en/scheduled-tasks#compare-scheduling-options). Lịch dày nhất một giờ một lần, và mỗi tài khoản có giới hạn số run mỗi giờ (https://code.claude.com/docs/en/routines#usage-and-limits). Mất kết nối GitHub thì task bỏ qua run và sau một thời gian tự tắt.",
          },
          {
            cells: ["Desktop scheduled task", "Máy bạn, trong thư mục local đã chọn.", "App Desktop mở và máy thức.", "Bù đúng một run cho lần lỡ gần nhất trong bảy ngày."],
            why: "Desktop kiểm lịch mỗi phút và mở một session mới, độc lập với session bạn đang dùng (https://code.claude.com/docs/en/desktop-scheduled-tasks#missed-runs). Run bù có thể lệch xa giờ hẹn, nên prompt cần tự kiểm giờ. Mỗi task có permission mode riêng; prompt nằm trong `~/.claude/scheduled-tasks/<tên-task>/SKILL.md`.",
          },
          {
            cells: ["`/loop` trong session", "Máy bạn, trong session đang mở.", "Session còn mở và đang rảnh.", "Không bù; lỡ nhiều lần chỉ chạy một lần khi rảnh."],
            why: "Task thuộc về session: tắt terminal là dừng; resume bằng `--resume` hoặc `--continue` khôi phục task chưa hết hạn (https://code.claude.com/docs/en/scheduled-tasks#limitations). Task kế thừa MCP server và quyền của session. Muốn lịch bền mà không cần máy thì dùng cloud task hoặc GitHub Actions, xem bài Claude Code trong CI & review PR.",
          },
        ],
      },
    },
    {
      title: "/loop và cron trong session",
      points: [
        {
          t: "**Ba dạng `/loop`** — có khoảng thì chạy theo cron cố định; chỉ prompt thì Claude tự chọn khoảng; trống thì chạy prompt bảo trì.",
          why: "Khoảng như `5m` hay `every 2 hours` được đổi thành cron; giây làm tròn lên phút (https://code.claude.com/docs/en/scheduled-tasks#run-a-prompt-repeatedly-with-%2Floop). Khi tự chọn, Claude đặt lần sau từ một phút tới một giờ qua tool `ScheduleWakeup`. Prompt bảo trì làm tiếp việc dở, chăm PR của nhánh hiện tại rồi dọn code; file `.claude/loop.md` thay được prompt đó.",
        },
        {
          t: "**Chỉ chạy giữa các turn** — scheduler xếp prompt vào queue ưu tiên thấp và chờ turn hiện tại xong.",
          why: "Scheduler kiểm mỗi giây; giờ trong cron tính theo múi giờ local (https://code.claude.com/docs/en/scheduled-tasks#how-session-scoped-scheduled-tasks-run). Để nhiều session không cùng gọi API một lúc, task định kỳ bị đẩy trễ có chủ đích (jitter), task một lần đặt đúng :00 hoặc :30 có thể chạy sớm một chút.",
        },
        {
          t: "**Task định kỳ tự hết hạn** — sau một số ngày cố định, task chạy lần cuối rồi tự xoá để vòng lặp bị quên không chạy mãi.",
          why: "Docs hiện ghi 30 ngày; trước bản v2.1.330 là 7 ngày, và task tạo bằng các bản đó vẫn giữ hạn 7 ngày (https://code.claude.com/docs/en/scheduled-tasks#recurring-task-expiry). Cần chạy lâu hơn thì tạo lại trước khi hết hạn, hoặc chuyển sang cloud hay Desktop task.",
        },
        {
          t: "**Quản lý bằng lời** — Claude dùng `CronCreate`, `CronList`, `CronDelete`; nhắc giờ một lần cũng là một cron.",
          why: "Nói \"nhắc tôi lúc 3 giờ chiều push nhánh release\" tạo task một lần, chạy xong tự xoá (https://code.claude.com/docs/en/scheduled-tasks#set-a-one-time-reminder). Mỗi task có ID 8 ký tự để huỷ; một session giữ tối đa 50 task. Đặt `CLAUDE_CODE_DISABLE_CRON=1` tắt hẳn scheduler.",
        },
        {
          t: "**Dừng loop tuỳ dạng** — loop tự chọn khoảng dừng bằng `Esc` khi đang chờ; loop khoảng cố định phải bảo Claude huỷ.",
          why: "`Esc` và `Ctrl+C` không dừng loop khoảng cố định hay task bạn nhờ Claude tạo (https://code.claude.com/docs/en/scheduled-tasks#stop-a-loop). Ở chế độ tự chọn khoảng, Claude có thể tự kết thúc khi xong việc bằng `ScheduleWakeup` với `stop: true`.",
        },
        {
          t: "**Skill làm prompt của loop** — skill chỉ chạy khi Claude được phép tự gọi nó; lệnh có sẵn như `/model` đến dưới dạng chữ thường.",
          why: "Ví dụ `/loop 20m /review-pr 1234` chạy lại skill mỗi 20 phút (https://code.claude.com/docs/en/scheduled-tasks#run-a-prompt-repeatedly-with-%2Floop). Skill có `disable-model-invocation: true`, skill bị deny rule chặn và MCP prompt cũng chỉ đến dưới dạng chữ, không chạy. Cách đặt frontmatter cho skill ở bài Slash command & skill.",
        },
      ],
    },
    {
      title: "/goal: làm tới khi đạt điều kiện",
      intro: "`/goal` không theo đồng hồ mà theo điều kiện. Sau mỗi turn, một model khác chấm xem điều kiện đã đạt chưa.",
      flow: true,
      points: [
        {
          t: "**Đặt điều kiện** — `/goal <điều kiện>` bắt đầu turn ngay, lấy chính điều kiện làm chỉ dẫn; mỗi session chỉ có một goal.",
          why: "Điều kiện tốt có một trạng thái đo được, cách chứng minh như \"`npm test` thoát 0\", và ràng buộc không được phá; dài tối đa 4.000 ký tự (https://code.claude.com/docs/en/goal#write-an-effective-condition). Thêm \"hoặc dừng sau 20 turn\" để chặn trên. Đặt goal mới thì thay goal cũ.",
        },
        {
          t: "**Claude làm một turn** — permission mode giữ nguyên; muốn chạy không người duyệt thì bật auto mode trước.",
          why: "Auto mode chỉ bỏ prompt duyệt tool trong một turn, còn `/goal` bỏ prompt giữa các turn; hai thứ bổ sung cho nhau (https://code.claude.com/docs/en/goal#compare-ways-to-keep-a-session-running). Ở Manual mode, Claude vẫn hỏi trước tool chưa được allow. Các mode nằm ở bài Quyền & permission mode.",
        },
        {
          t: "**Model nhỏ chấm transcript** — cuối turn, Claude Code gửi điều kiện và hội thoại cho small fast model; model này không chạy tool.",
          why: "`/goal` thực chất là một Stop hook dạng prompt (Stop hook chạy khi turn kết thúc, xem bài Hook: ép luật bằng code), chỉ gắn với session hiện tại (https://code.claude.com/docs/en/goal#how-evaluation-works). Evaluator chỉ đọc những gì Claude đã in ra, nên điều kiện phải là thứ output của Claude chứng minh được. Lượt chấm tốn thêm token ngoài turn chính; nếu còn subagent hay lệnh nền đang chạy thì lượt chấm được hoãn.",
        },
        {
          t: "**Nhận phán quyết** — chưa đạt thì lý do thành gợi ý cho turn sau; đạt hoặc bất khả thì goal tự xoá.",
          why: "Lỗi phải người sửa như hết quyền đăng nhập hay context tràn cũng xoá goal; lỗi tạm như server quá tải thì goal còn và được thử lại (https://code.claude.com/docs/en/goal#when-a-turn-fails). Claude trả lời mà không dùng tool vài turn liền thì vòng lặp dừng, goal vẫn giữ. `/goal clear` xoá tay; `/goal` không tham số xem trạng thái. Với `claude -p \"/goal …\"`, vòng lặp chạy tới khi xong trong một lần gọi, xem bài Chạy không tương tác: CLI & -p.",
        },
      ],
    },
    {
      title: "Đưa sự kiện vào session",
      intro: "Ba cơ chế đưa sự kiện bên ngoài tới Claude Code trên máy bạn. Chỉ deep link vẫn cần người bấm Enter.",
      table: {
        head: ["Cơ chế", "Là gì", "Cần nhớ"],
        rows: [
          {
            cells: ["Channel", "MCP server đẩy sự kiện vào session đang mở; Claude trả lời ngược lại được.", "Bật từng session bằng `--channels`; session tắt thì sự kiện không tới."],
            why: "Telegram, Discord, iMessage là plugin có sẵn; fakechat là bản demo chạy trên localhost (https://code.claude.com/docs/en/channels). Có trong `.mcp.json` chưa đủ: server phải được nêu trong `--channels`. Plugin kiểm người gửi theo allowlist ghép qua mã pairing. Cách cấu hình MCP server ở bài MCP: nối Claude với hệ thống ngoài. Tính năng ở research preview; Team và Enterprise phải bật `channelsEnabled` trong managed settings.",
          },
          {
            cells: ["Monitor tool", "Claude chạy một script nền; mỗi dòng output về thành một sự kiện.", "Mỗi lần theo dõi (watch) có hạn chót; lệnh theo cùng luật quyền như Bash."],
            why: "Dùng để tail log, theo dõi CI hay PR, hoặc nghe WebSocket mà không phải hỏi lại theo chu kỳ (https://code.claude.com/docs/en/tools-reference#monitor-tool). Docs hiện ghi hạn mặc định 5 phút, tối đa 30 phút; hết hạn Claude nhận một thông báo để mở lại nếu cần. Trên Windows tool chỉ có khi cài Git Bash.",
          },
          {
            cells: ["Deep link", "URL `claude-cli://open` mở terminal mới với thư mục và prompt điền sẵn.", "Prompt chỉ được điền, người phải đọc rồi bấm Enter."],
            why: "Tham số `q` chứa prompt đã URL-encode, `cwd` là đường dẫn tuyệt đối, `repo` là `owner/name` của clone bạn từng mở (https://code.claude.com/docs/en/deep-links). Session hiện cảnh báo prompt đến từ link ngoài. Handler được đăng ký sau khi bạn gửi prompt đầu tiên trong session tương tác; `disableDeepLinkRegistration` tắt việc đăng ký.",
          },
        ],
      },
      points: [
        {
          t: "Channel tự đẩy sự kiện vào, còn MCP server thường chỉ trả lời khi Claude hỏi.",
          why: "Người được phép nhắn qua channel có relay quyền thì duyệt hoặc từ chối được tool trong session của bạn, nên chỉ đưa người tin cậy vào allowlist (https://code.claude.com/docs/en/channels#security). Nội dung đến từ ngoài vẫn có thể chứa prompt injection, xem bài Bảo mật agent: prompt injection.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Viết prompt của task chạy tự động như runbook: nói rõ phạm vi, việc được ghi, và việc làm khi không có gì mới.",
      why: "Run bù của Desktop có thể chạy lúc 11 giờ đêm thay vì 9 giờ sáng, và cloud run không có ai trả lời câu hỏi giữa chừng (https://code.claude.com/docs/en/desktop-scheduled-tasks#missed-runs). Prompt tự kiểm giờ và tự dừng thì run sai giờ cũng không gây hại.",
    },
    {
      t: "Chạy thử task bằng Run now trước khi bật lịch, rồi duyệt sẵn các prompt quyền hay gặp.",
      why: "Desktop lưu lựa chọn \"always allow\" cho task, nên các run sau không kẹt ở prompt đó (https://code.claude.com/docs/en/desktop-scheduled-tasks#permissions-for-scheduled-tasks). Với cloud task, Run now cho thấy connector hay host mạng nào còn thiếu.",
    },
  ],
  cards: [
    [
      "Cần review PR mỗi đêm khi laptop tắt, chọn cơ chế nào?",
      "Cloud scheduled task: chạy trên cloud với bản clone mới, không cần máy bật. `/loop` và Desktop task đều cần máy bạn chạy.",
    ],
    [
      "Vì sao text gửi qua `/fire` không ra lệnh được cho task?",
      "Nó được bọc trong `<routine-fire-payload>` và đánh dấu untrusted. Claude chỉ xử lý khối đó khi prompt đã lưu yêu cầu.",
    ],
    [
      "`/goal` khác `/loop` ở điểm nào?",
      "`/loop` chạy lại theo thời gian. `/goal` chạy turn tiếp ngay khi turn trước xong, tới khi model chấm thấy điều kiện đạt hoặc bất khả thi.",
    ],
  ],
});
