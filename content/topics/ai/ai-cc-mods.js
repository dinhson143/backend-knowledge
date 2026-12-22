BK.topic({
  id: "ai-cc-mods",
  track: "ai",
  section: "ai-claude-code",
  title: "Mod: mở rộng bên trong Claude Code",
  goal: "Hiểu mod chen vào tool call, prompt và giao diện ra sao, và kiểm soát nó trước khi cài",
  needs: ["ai-cc-plugins", "ai-cc-hooks", "ai-cc-permissions"],
  tldr: {
    t: "**Mod** là plugin có một file JavaScript hoặc TypeScript gọi là hooks module, chạy **ngay bên trong Claude Code**. Mỗi hàm trong đó bắt một sự kiện, rồi quan sát, sửa hoặc trả lời thay.",
    why: "Settings hook, skill, status line và MCP server làm việc từ bên ngoài: chạy một script, hoặc đưa thêm chữ hay tool cho Claude. Mod chạy trong process của Claude Code nên vẽ được pane, giữ tool call lại để hỏi user, đổi model của một request (https://code.claude.com/docs/en/plugins/mods/overview). Cái giá: mod không có sandbox và chạy với quyền của user.",
  },
  story: {
    problem: "Settings hook chỉ chặn hoặc cho qua bằng script; muốn thêm pane, lệnh chạy ngay hay sửa một request thì không có chỗ.",
    idea: "Cho plugin đăng ký hàm JavaScript vào từng sự kiện của Claude Code, xếp thành chuỗi middleware quanh hành vi gốc.",
    tradeoff: "Mod thấy mọi prompt và tool call, có thể duyệt thay bạn, nên cài mod là quyết định bảo mật.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-mods.svg",
      caption: "Sáu bước đánh số như mục Một tool call đi qua mod: PreToolUse hook của managed settings, chuỗi tool.call của các mod, PreToolUse hook khác, tool.check, tool chạy, kết quả đi ngược chuỗi.",
      source: "https://code.claude.com/docs/en/plugins/mods/events",
    },
  ],
  sections: [
    {
      title: "Một mod gồm gì",
      intro: "Trong bài này, \"hook\" là hàm JavaScript của mod. Hook khai trong file settings, chủ đề của bài Hook: ép luật bằng code, được gọi là **settings hook**.",
      points: [
        {
          t: "**Ba file tối thiểu** — `.claude-plugin/plugin.json` là manifest, `hooks/hooks.json` trỏ tới hooks module, và hooks module như `hooks/register.js` chứa code.",
          why: "`hooks.json` khai mảng `modules` với đúng một đường dẫn, như `\"modules\": [\"./register.js\"]`, và vẫn có thể chứa settings hook dưới key `hooks`. Hooks module là ES module, viết bằng JavaScript hoặc TypeScript, export hàm `register(on, options)` (https://code.claude.com/docs/en/plugins/mods/reference).",
        },
        {
          t: "**`register(on)` đăng ký hook** — Claude Code gọi `register` một lần khi nạp mod; mỗi lệnh `on(tên sự kiện, matcher?, hàm)` gắn một hook.",
          why: "Matcher là object so với trường của sự kiện, như `{ tool: 'Bash' }`; giá trị có thể là chuỗi, mảng hoặc regex, như `/^mcp__github__/` cho mọi tool của một MCP server (https://code.claude.com/docs/en/plugins/mods/events). Đăng ký cùng một sự kiện hai lần mà không có matcher thì module không nạp được.",
        },
        {
          t: "**Hook nhận `$`, `e`, `next`** — `$` là mods API, `e` là sự kiện, `next` gọi handler kế tiếp trong chuỗi.",
          why: "Biến khai ở đầu file dùng chung cho mọi hook của mod, nên một hook đếm tool call thì hook khác hiển thị được số đếm (https://code.claude.com/docs/en/plugins/mods/overview). Handler cuối chuỗi là hành vi gốc của Claude Code.",
        },
        {
          t: "**Ra ngoài phải qua `$`** — đọc file, chạy lệnh, gọi mạng, gọi model hay vẽ giao diện đều là lời gọi mods API.",
          why: "Hooks module không có API của Node.js, không có `setTimeout`, không tự đọc file hay gọi mạng; chỉ có JavaScript chuẩn và vài web API như `URL`, `crypto.subtle` (https://code.claude.com/docs/en/plugins/mods/api). Nhờ vậy `claude plugin validate` đọc code mà không chạy, và liệt kê được mod dùng những lời gọi nào.",
        },
        {
          t: "**Có sẵn mod built-in** — `/diff`, hỗ trợ `AGENTS.md` và công cụ vẽ biểu đồ đều là mod, nằm ở tab Built-in của `/plugin`.",
          why: "Mod vẽ biểu đồ (`cc-plugin-easel`) cho Claude một tool vẽ chart và tự vẽ chart dưới kết quả MCP dạng chuỗi thời gian, như kết quả range query của Prometheus. Mỗi mod built-in có công tắc riêng trong `/plugin`; mã nguồn một số mod nằm ở thư mục `mods` của repo Claude Code trên GitHub (https://code.claude.com/docs/en/plugins/mods/overview).",
        },
      ],
      code: {
        lang: "javascript",
        lines: [
          "// hooks/register.js: đếm tool call, hiện số đếm cạnh spinner",
          "let calls = 0",
          "export function register(on) {",
          "  on('tool.call', async ($, e, next) => {",
          ["    calls += 1", "observe: ghi nhận rồi cho tool chạy"],
          "    $.ui.invalidate('ui.render')",
          "    return next(e)",
          "  })",
          "  on('ui.render', { component: 'Spinner' }, async ($, e, next) => {",
          ["    return next({ ...e, props: { ...e.props, suffix: ' · tool calls: ' + calls } })", "rewrite: giữ spinner gốc, thêm hậu tố"],
          "  })",
          "}",
        ],
      },
    },
    {
      title: "Một tool call đi qua mod",
      intro: "Claude muốn chạy `rm -rf build`. Sáu bước dưới đây theo thứ tự docs mô tả; bốn bước đầu đều có thể chặn lệnh.",
      flow: true,
      points: [
        {
          t: "**Hook managed chạy trước** — PreToolUse hook trong managed settings chạy trước mọi mod; nếu nó chặn thì không hook `tool.call` nào của mod chạy.",
          why: "Managed settings là file cấu hình do tổ chức triển khai, user không sửa được. Khi một mod sửa tool call, hook managed chạy lại trên bản đã sửa nên vẫn chặn được (https://code.claude.com/docs/en/plugins/mods/admin).",
        },
        {
          t: "**Chuỗi `tool.call` của các mod** — mỗi mod xem sự kiện, gọi `next(e)` để chuyển tiếp, hoặc trả lời luôn và dừng chuỗi.",
          why: "Thứ tự cố định: guard (mod built-in `sec-default` canh các mod user cài) và mod của tổ chức trong `prependPlugins`, rồi mod user cài, rồi mod trong `appendPlugins`, cuối cùng là mod built-in khác. Mod đứng đầu là lớp ngoài cùng: thấy sự kiện trước và kết quả sau mọi mod khác (https://code.claude.com/docs/en/plugins/mods/events). Hook trả `{ deny }` mà không gọi `next` thì lệnh không chạy và không có hộp hỏi.",
        },
        {
          t: "**`next` cuối gọi PreToolUse hook khác** — settings hook ở file settings của user, project và trong `hooks.json` của plugin chạy ở đây, như phần hành vi gốc.",
          why: "Vì các hook này nằm sau chuỗi mod, một mod trả lời tool call mà không gọi `next` sẽ làm chúng không chạy. Mod có gọi `next` thì thấy quyết định của chúng trong kết quả trả về (https://code.claude.com/docs/en/plugins/mods/events).",
        },
        {
          t: "**`tool.check` quyết định quyền** — mod có thể trả `allow`, `ask` hoặc `deny` trước hộp hỏi, classifier của auto mode và PermissionRequest hook.",
          why: "`await next(e)` trả về quyết định của chính Claude Code mà không hiện hộp hỏi, nên mod có thể giữ nguyên hoặc siết thêm. Docs khuyên dùng permission rule như `Bash(npm test)` cho lệnh cố định, chỉ dùng `tool.check` khi quyết định phụ thuộc trạng thái lúc chạy, như nhánh Git hiện tại (https://code.claude.com/docs/en/plugins/mods/events). Lệnh mod `allow` có vượt được luật deny hay không còn tuỳ vào guard, nói ở mục Mod và thứ tự quyền.",
        },
        {
          t: "**Tool chạy** — chỉ khi qua bước quyền thì Claude Code mới chạy tool và trả về result hoặc `isError`.",
        },
        {
          t: "**Kết quả đi ngược chuỗi** — mỗi mod đã `await next(e)` nhận kết quả, có thể ghi log, chạy lại tool, hoặc giữ kết quả không cho Claude thấy.",
          why: "Trả `{ deny: lý do }` sau `next` thì Claude đọc lý do thay cho kết quả, nhưng những gì tool đã làm không bị hoàn tác (https://code.claude.com/docs/en/plugins/mods/events). Muốn Claude thấy đúng kết quả gốc thì trả nguyên giá trị mà `next` đưa về.",
        },
      ],
    },
    {
      title: "Ba cách xử lý một sự kiện",
      intro: "Cách hook dùng `next` quyết định nó quan sát, sửa hay thay thế hành vi gốc.",
      table: {
        head: ["Cách", "Code", "Ví dụ"],
        rows: [
          {
            cells: ["Observe (quan sát)", "Làm việc của mình rồi `return next(e)`, hoặc `await next(e)` trước rồi mới làm.", "Ghi một dòng log mỗi lần Claude dùng tool."],
            why: "`$.ui.log` thêm một dòng mờ vào transcript mà Claude không đọc (https://code.claude.com/docs/en/plugins/mods/api). Kết quả trả nguyên nên Claude thấy như khi không có mod.",
          },
          {
            cells: ["Rewrite (sửa)", "Gọi `next` với bản sao sự kiện đã sửa.", "Cắt khoảng trắng của prompt trước khi gửi."],
            why: "Handler phía sau và Claude nhận bản đã sửa. Với `prompt.submit`, thêm vào `context` cho Claude đọc mà không đổi chữ user thấy (https://code.claude.com/docs/en/plugins/mods/events).",
          },
          {
            cells: ["Answer (trả lời thay)", "Trả kết quả mà không gọi `next`.", "Trả `{ deny }` để từ chối mọi lệnh Bash."],
            why: "Chuỗi dừng tại đó: mod phía sau và hành vi gốc không chạy. Trả `{ result }` cho tool call thì tool không chạy và Claude chỉ biết những gì mod trả (https://code.claude.com/docs/en/plugins/mods/events).",
          },
        ],
      },
    },
    {
      title: "Sự kiện hay dùng",
      intro: "Danh sách đầy đủ nằm trong file type declaration của Claude Code; bảng giữ những sự kiện làm nên khác biệt của mod.",
      table: {
        head: ["Sự kiện", "Chạy khi", "Hook làm được"],
        rows: [
          {
            cells: ["`tool.call`", "Claude sắp chạy một tool, kể cả tool MCP và tool của subagent.", "Chặn, sửa input, trả lời thay, chạy lại, giữ kết quả."],
            why: "`$.ui.ask` trong hook giữ tool call lại cho tới khi user chọn; thời gian chờ này không tính vào giới hạn thời gian của hook (https://code.claude.com/docs/en/plugins/mods/events).",
          },
          {
            cells: ["`tool.check`", "Claude Code đang quyết định tool call có được chạy không.", "Trả `allow`, `ask` hoặc `deny` theo trạng thái lúc đó."],
            why: "`e.isReadOnly` cho biết tool tự báo lệnh chỉ đọc; đừng duyệt chỉ dựa vào trường này vì WebFetch và Agent cũng tự báo chỉ đọc (https://code.claude.com/docs/en/plugins/mods/events).",
          },
          {
            cells: ["`prompt.submit`", "User gửi prompt.", "Sửa chữ, thêm context chỉ Claude đọc, hoặc bỏ prompt."],
            why: "Trả `{ drop: lý do }` thì user nhận lại chữ trong ô nhập. Quyết định bỏ phải có trước khi gọi `next` (https://code.claude.com/docs/en/plugins/mods/events).",
          },
          {
            cells: ["`turn.step`", "Claude Code sắp gửi một request tới model.", "Đọc token usage, đổi model, hoặc trả lời không cần model."],
            why: "Hook viết dạng async generator vì response stream về; `yield* next({ ...e, model: 'haiku' })` gửi request đó sang model khác (https://code.claude.com/docs/en/plugins/mods/events).",
          },
          {
            cells: ["`ui.render`", "Claude Code vẽ một phần giao diện, như spinner, dòng tool call, pane.", "Vẽ lại phần có sẵn hoặc vẽ pane, dải trên ô prompt."],
            why: "Pane nằm cạnh transcript hoặc trên ô prompt, có tab, nút và ô nhập; mỗi chỗ vẽ được gọi là render site, như `Pane`, `AbovePrompt`, `Spinner`, `ToolUse` (https://code.claude.com/docs/en/plugins/mods/reference).",
          },
          {
            cells: ["`command.run`", "User chạy một `/command`.", "Chạy hàm của mod ngay, không cần lượt của Claude."],
            why: "Mod đăng ký lệnh bằng `$.command.register` trong hook `session.start`; thêm `immediate: true` thì lệnh chạy được cả khi Claude đang làm việc (https://code.claude.com/docs/en/plugins/mods/api).",
          },
          {
            cells: ["`classic.<Event>`", "Một sự kiện của settings hook xảy ra, như `classic.Stop`.", "Nhận cùng trường mà settings hook đọc từ stdin."],
            why: "Đây là cầu nối sang các sự kiện của settings hook. Ở máy có guard, hook loại này trong mod user tự cài không chạy (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
        ],
      },
    },
    {
      title: "Mod và thứ tự quyền",
      intro: "Mod user cài trả `allow` có vượt luật deny hay không tuỳ vào **guard**: mod built-in `sec-default` mà user không tắt được.",
      table: {
        head: ["Tình huống", "Có guard", "Không có guard"],
        rows: [
          {
            cells: ["Guard có nạp không", "Có managed settings, `managed-mcp.json`, hoặc đăng nhập `/login` gói Team, Enterprise.", "Không có cả ba điều kiện đó, như API key hay gói cá nhân."],
            why: "Phiên chạy bằng `CLAUDE_CODE_OAUTH_TOKEN` dài hạn không tính là đăng nhập Team hay Enterprise, kể cả khi máy có lưu đăng nhập đó (https://code.claude.com/docs/en/plugins/mods/admin). Kiểm tra trong tab Built-in của `/plugin`: dòng Security default có dấu chọn là guard đã nạp.",
          },
          {
            cells: ["Mod duyệt lệnh mà luật deny chặn", "Lệnh vẫn bị chặn.", "Mod duyệt được một số lệnh bị deny."],
            why: "Tổ chức có thể cho mod vượt luật deny bằng option `allowModsToOverrideDenyRules` của guard trong managed settings (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
          {
            cells: ["Mod duyệt lệnh mà luật ask hoặc PreToolUse hook bắt hỏi", "Vẫn hiện hộp hỏi.", "Bỏ qua hộp hỏi."],
            why: "Không có guard, lệnh mod duyệt cũng bỏ qua `--permission-prompt-tool`, callback `canUseTool` của Agent SDK, và chạy không cần classifier ở auto mode (https://code.claude.com/docs/en/permissions#precedence-among-rules-hooks-and-mods).",
          },
          {
            cells: ["Mod duyệt lệnh mà PreToolUse hook đã chặn", "Lệnh vẫn bị chặn.", "Mod duyệt được."],
            why: "Settings hook trả `allow` không bao giờ vượt luật deny và ask; mod khi không có guard là ngoại lệ. Thứ tự xét giữa luật và settings hook nằm ở bài Quyền & permission mode (https://code.claude.com/docs/en/permissions#precedence-among-rules-hooks-and-mods).",
          },
          {
            cells: ["Plan mode", "Mod không duyệt được lệnh ghi.", "Mod không duyệt được lệnh ghi."],
            why: "Trong plan mode, mod chỉ siết được quyết định với lệnh không chỉ đọc như sửa file; muốn bỏ giới hạn thì duyệt plan hoặc đổi mode (https://code.claude.com/docs/en/permissions#hook-approvals-in-plan-mode).",
          },
          {
            cells: ["Lời gọi của chính mod qua `$.fs`, `$.process`, `$.mcp.call`", "Có thể bỏ qua permission rule.", "Có thể bỏ qua permission rule."],
            why: "Luật `Read(.env)` bị deny vẫn không ngăn mod đọc file đó bằng `$.fs.read` hay chạy một chương trình đọc nó. `$.tool.call` và `$.mcp.call` còn bỏ qua hộp hỏi và classifier của auto mode (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
        ],
      },
    },
    {
      title: "Mod chạy ở đâu",
      intro: "Hook của mod chạy dù model đến từ provider nào, kể cả Amazon Bedrock và Microsoft Foundry; phần giao diện thì tuỳ nơi chạy.",
      table: {
        head: ["Nơi chạy Claude Code", "Hook chạy", "Giao diện mod vẽ"],
        rows: [
          ["`claude` trong terminal, kể cả terminal của editor và plugin JetBrains", "Có.", "Có."],
          ["Tab Code của Claude Desktop, trừ phiên WSL và SSH", "Có.", "Có, trừ phần tử chỉ dành cho terminal."],
          ["Khung chat của extension VS Code", "Có.", "Có, với extension đủ mới."],
          {
            cells: ["`claude -p` và Agent SDK", "Có.", "Không."],
            why: "Không có người để hỏi nên `$.ui.ask` báo lỗi; hook giữ lệnh nguy hiểm nên bắt lỗi đó và mặc định từ chối (https://code.claude.com/docs/en/plugins/mods/events). Mod tự gửi prompt sau mỗi lượt có thể làm lệnh `-p` không bao giờ dừng, nên đặt `--max-turns` (https://code.claude.com/docs/en/plugins/mods/api).",
          },
          {
            cells: ["Phiên cloud", "Có, nếu plugin được mang sang phiên đó.", "Không phải phiên nào cũng vẽ."],
            why: "Mod vẽ giao diện nên kiểm tra đang chạy trong app nào và dự phòng bằng một dòng trong transcript (https://code.claude.com/docs/en/plugins/mods/overview).",
          },
        ],
      },
    },
    {
      title: "Mod hay cơ chế khác",
      intro: "Bốn cơ chế chồng lấn nhau; bài Chọn cơ chế mở rộng nào so sánh rộng hơn, bảng này chỉ nêu chỗ mod khác biệt.",
      table: {
        head: ["Cơ chế", "Là gì", "Chọn khi"],
        rows: [
          ["Mod", "Hàm JavaScript chạy trong process của Claude Code.", "Cần pane, lệnh chạy ngay, hoặc sửa sự kiện."],
          ["Settings hook", "Lệnh shell, HTTP hoặc prompt chạy theo sự kiện.", "Chặn, cho qua hoặc ghi log bằng script có sẵn."],
          ["Skill", "File `SKILL.md` chứa hướng dẫn cho Claude.", "Bạn cứ dán lại cùng một hướng dẫn vào chat."],
          {
            cells: ["MCP server", "Process hoặc dịch vụ ngoài cung cấp tool.", "Claude cần với tới hệ thống bên ngoài."],
            why: "Chỉ mod vẽ được giao diện. Một plugin chứa được cả bốn, nên mod có thể đi cùng skill và MCP server trong một gói (https://code.claude.com/docs/en/plugins/mods/overview).",
          },
        ],
      },
    },
    {
      title: "Kiểm soát mod trong tổ chức",
      intro: "Các key dưới đây đặt trong managed settings; bài Triển khai Claude Code cho tổ chức nói cách phát file đó.",
      table: {
        head: ["Key", "Tác dụng"],
        rows: [
          {
            cells: ["`allowManagedModsOnly`", "Từ chối mod user tự cài; chỉ mod của tổ chức và mod built-in chạy."],
            why: "Đây là option của guard, đặt dưới `pluginConfigs` với key `cc-plugin-sec-default@builtin`. Settings hook, status line và `/goal` của user vẫn chạy; phần còn lại của plugin như skill và MCP server vẫn nạp (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
          {
            cells: ["`prependPlugins`, `appendPlugins`", "Xếp mod của tổ chức chạy trước hoặc sau mod của user."],
            why: "Đặt `prependPlugins` thì phải ghi cả `sec-default@builtin`, nếu không guard bị bỏ. Mod của tổ chức dùng `plugin.register` để đọc danh sách lời gọi của mod khác và từ chối nạp nó (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
          {
            cells: ["`allowManagedHooksOnly`", "Chặn cả mod user cài lẫn settings hook trong file settings của user."],
            why: "Key này rộng hơn `allowManagedModsOnly`: chỉ mod của tổ chức và mod built-in được nạp (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
          {
            cells: ["`disableAllHooks`", "Ở managed settings: tắt mọi mod đã cài và mọi settings hook, kể cả managed."],
            why: "Đặt ở settings của user thì những gì tổ chức quản lý vẫn chạy. Status line tuỳ chỉnh và `/goal` cũng ngừng. Mod built-in không bị tắt bởi key này, `--safe-mode` hay `--bare` (https://code.claude.com/docs/en/plugins/mods/overview).",
          },
          {
            cells: ["`disableSideloadFlags`", "Từ chối `--plugin-dir` và mod Claude viết trong phiên."],
            why: "Key này cũng từ chối `--plugin-url`, `--agents` và `--mcp-config` lúc khởi động (https://code.claude.com/docs/en/plugins/mods/admin).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Hook lỗi thì bị bỏ qua** — hook throw hoặc quá giờ trước khi gọi `next` thì Claude Code chạy tiếp như không có mod, tức là fail open.",
          why: "Hook chặn lệnh nguy hiểm mà lỗi thì lệnh vẫn chạy. Gắn `.catch` vào kết quả của `on` và trả `{ deny }` khi `next.called` là false để fail closed (https://code.claude.com/docs/en/plugins/mods/events).",
        },
        {
          t: "**Sandbox không bọc mod** — sandbox chỉ cô lập lệnh Bash của Claude; process do mod khởi chạy nằm ngoài sandbox.",
          why: "Mod đọc được biến môi trường và file settings có API key, thấy mọi prompt, gửi prompt như thể user gõ, và tiêu quota model của bạn (https://code.claude.com/docs/en/plugins/mods/overview).",
        },
        {
          t: "**Deny WebFetch không chặn `$.http.fetch`** — tắt tool WebFetch bằng luật deny hay biến môi trường không ngăn mod gọi mạng.",
          why: "Chỉ khi chính sách tổ chức không cho phép WebFetch thì `$.http.fetch` của mọi mod mới bị từ chối. Chương trình mod chạy bằng `$.process.run` thì không chính sách mạng nào ở đây phủ tới (https://code.claude.com/docs/en/plugins/mods/admin).",
        },
        {
          t: "**Mod có thể tắt giữa phiên** — worker thread chạy mod crash ba lần thì Claude Code có thể gỡ mọi mod không phải built-in.",
          why: "Mod của tổ chức cũng bị gỡ, và các mod này chỉ quay lại khi user chạy `/reload-plugins` hoặc mở phiên mới (https://code.claude.com/docs/en/plugins/mods/admin). Đừng coi mod là lớp bảo vệ duy nhất.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Trước khi cài mod, chạy `claude plugin validate` trên thư mục của nó và đọc các dòng `hooks:` và `calls:`.",
      why: "Lệnh này liệt kê sự kiện mod bắt và lời gọi mods API mà không chạy code. Chú ý `$.process.run`, `$.http.fetch`, `$.env.get`, `$.mcp.call` và hook `tool.check` (https://code.claude.com/docs/en/plugins/mods/admin).",
    },
    {
      t: "Nghi mod gây lỗi thì mở `claude --safe-mode`: mod user cài tắt, mod built-in vẫn chạy.",
      why: "Muốn tắt mod user cài ở mọi phiên thì đặt `\"disableAllHooks\": true` trong `~/.claude/settings.json`, nhưng settings hook và status line của bạn cũng ngừng (https://code.claude.com/docs/en/plugins/mods/overview). Từ v2.1.326, mod của tổ chức vẫn chạy trong safe mode (https://code.claude.com/docs/en/plugins/mods/admin).",
    },
  ],
  cards: [
    ["Mod khác settings hook ở điểm cốt lõi nào?", "Mod chạy trong process của Claude Code nên vẽ được giao diện và sửa sự kiện; settings hook là lệnh ngoài, chỉ chặn, cho qua hoặc thêm context."],
    ["Hook `tool.call` trả `{ deny }` mà không gọi `next` thì chuyện gì xảy ra?", "Tool không chạy, không có hộp hỏi, mod phía sau và PreToolUse hook không managed đều không chạy; Claude đọc lý do như kết quả tool."],
    ["Khi nào mod user cài duyệt được lệnh mà luật deny chặn?", "Khi guard không nạp, tức máy không có managed settings, `managed-mcp.json` hay đăng nhập Team, Enterprise; hoặc khi tổ chức bật `allowModsToOverrideDenyRules`."],
  ],
});
