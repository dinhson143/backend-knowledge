BK.topic({
  id: "ai-cc-permissions",
  track: "ai",
  section: "ai-claude-code",
  title: "Quyền & permission mode",
  goal: "Viết luật allow, ask, deny và chọn permission mode hợp với từng phiên",
  needs: ["ai-cc-settings"],
  tldr: {
    t: "Mỗi tool call đi qua **hook, luật deny, luật ask, permission mode, luật allow**; bước đầu tiên quyết định thì dừng. Luật do Claude Code ép chứ không do model, và **deny luôn thắng**.",
    why: "Lời dặn trong prompt hay CLAUDE.md chỉ định hướng việc Claude thử làm, không đổi luật quyền (https://code.claude.com/docs/en/permissions). Luật được xét theo thứ tự deny, ask, allow; luật cụ thể hơn không được ưu tiên, nên allow không khoét được ngoại lệ trong deny.",
  },
  story: {
    problem: "Hỏi duyệt từng lệnh thì bạn bấm Yes theo phản xạ; tắt hết thì một `rm` hay `git push` sai chạy ngay.",
    idea: "Khai báo trước việc được làm, việc phải hỏi và việc cấm, rồi chọn mode theo mức tin cậy của từng phiên.",
    tradeoff: "Luật Bash khớp theo chữ của lệnh nên lách được; ranh giới cứng cần thêm hook hoặc sandbox.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-permissions.svg",
      caption: "Bảy bước đánh số như mục Một tool call được xét thế nào: hook, deny, ask, permission mode, allow, rồi mode quyết phần còn lại.",
      source: "https://code.claude.com/docs/en/agent-sdk/permissions",
    },
  ],
  sections: [
    {
      title: "Một tool call được xét thế nào",
      intro: "Claude Code xét bảy bước theo thứ tự cố định. Bước đầu tiên đưa ra quyết định thì các bước sau không chạy.",
      flow: true,
      points: [
        {
          t: "**Claude yêu cầu gọi tool** — model chỉ gửi tên tool và input; Claude Code quyết định có chạy hay không.",
          why: "Luật quyền do Claude Code ép, không do model (https://code.claude.com/docs/en/permissions). Viết \"đừng push\" trong CLAUDE.md chỉ làm Claude ít thử push hơn; muốn cấm thật thì cần luật deny hoặc hook. Luật phải dùng tên chuẩn của tool, như `TaskStop`, chứ không dùng nhãn hiển thị trong transcript.",
        },
        {
          t: "**PreToolUse hook chạy trước** — hook có thể chặn, buộc hỏi hoặc trả `allow`; hook đã chặn thì call dừng ở mọi mode.",
          why: "PreToolUse hook là lệnh hay script bạn khai trong settings, chạy trước mỗi tool call và trả quyết định. Hook trả `allow` không bỏ qua luật deny và ask: deny khớp vẫn chặn, ask khớp vẫn hỏi (https://code.claude.com/docs/en/permissions#precedence-among-rules-hooks-and-mods). Hook thoát với exit code 2 chặn call trước khi xét luật, nên chặn được cả lệnh mà allow rule cho qua. Cách viết hook nằm ở bài Hook: ép luật bằng code.",
        },
        {
          t: "**Luật deny** — khớp là chặn, ở mọi mode kể cả `bypassPermissions`; không tầng settings nào mở lại được.",
          why: "Claude Code gộp luật từ mọi file settings và cờ CLI rồi xét deny trước (https://code.claude.com/docs/en/permissions). Deny ở user chặn allow ở project; deny trong managed settings (tầng do admin tổ chức đặt) không bị `--allowedTools` vượt. Deny tên tool trần như `Bash` gỡ hẳn tool khỏi context; deny có pattern như `Bash(rm *)` giữ tool và chặn lệnh khớp.",
        },
        {
          t: "**Luật ask** — khớp là hỏi người, kể cả khi một allow cụ thể hơn cũng khớp hoặc phiên đang ở `bypassPermissions`.",
          why: "Ask được xét trước allow, và độ cụ thể không đổi thứ tự (https://code.claude.com/docs/en/permissions#manage-permissions). Ask nằm trong nhóm việc không mode nào tự duyệt, nên `Bash(git push *)` trong ask giữ một điểm duyệt ngay cả khi phần còn lại chạy auto mode (https://code.claude.com/docs/en/auto-mode-config).",
        },
        {
          t: "**Permission mode** — mode có thể duyệt thẳng: `bypassPermissions` duyệt gần như mọi việc, `acceptEdits` duyệt sửa file trong thư mục làm việc.",
          why: "Ở `plan`, lệnh sửa file bị giữ chờ duyệt dù allow rule khớp; `default` và `dontAsk` cho call đi tiếp tới allow rule (https://code.claude.com/docs/en/agent-sdk/permissions). Một số việc không mode nào tự duyệt: luật ask, tool `AskUserQuestion`, và `rm` nhắm vào đường dẫn hệ trọng như `rm -rf ~` (https://code.claude.com/docs/en/permission-modes).",
        },
        {
          t: "**Luật allow hoặc việc miễn duyệt** — allow khớp thì chạy; đọc file trong thư mục làm việc và lệnh read-only như `ls`, `grep` không cần luật.",
          why: "Mặc định, Bash ngoài tập lệnh read-only, sửa file, WebFetch và WebSearch đều phải hỏi; WebFetch tới một số domain tài liệu được duyệt sẵn (https://code.claude.com/docs/en/permissions#permission-system). Thư mục làm việc mở rộng bằng `--add-dir`, `/add-dir` hoặc `permissions.additionalDirectories`.",
        },
        {
          t: "**Chưa bước nào quyết** — mode chọn cách xử lý: Manual hỏi bạn, `auto` gửi classifier, `dontAsk` từ chối, Agent SDK gọi `canUseTool`.",
          why: "Classifier là một model riêng xét từng hành động thay bạn; `canUseTool` là callback duyệt do app của bạn cung cấp. Chọn \"Yes, and don't ask again\" cho lệnh Bash hay domain WebFetch thì Claude Code lưu luật vào `.claude/settings.local.json` ở gốc repo; duyệt sửa file chỉ kéo dài tới hết session (https://code.claude.com/docs/en/permissions#permission-system). Trong SDK, call đã được duyệt ở bước trước không bao giờ tới `canUseTool` (https://code.claude.com/docs/en/agent-sdk/permissions).",
        },
      ],
    },
    {
      title: "Sáu permission mode",
      intro: "Mỗi mode trả lời một câu: việc nào chạy không cần hỏi. Chọn theo mức bạn tin phiên này, không theo thói quen.",
      table: {
        head: ["Mode", "Chạy không hỏi", "Hợp khi"],
        rows: [
          {
            cells: ["`default` (Manual)", "Đọc file trong thư mục làm việc và các việc vốn miễn duyệt.", "Code lạ hoặc việc nhạy cảm."],
            why: "CLI, extension VS Code và JetBrains, app desktop gọi mode này là Manual; CLI nhận `manual` làm alias. Lệnh Bash ngoài tập read-only, sửa file và fetch web đều hỏi (https://code.claude.com/docs/en/permission-modes).",
          },
          {
            cells: ["`acceptEdits`", "Sửa file và lệnh như `mkdir`, `mv`, `cp` trong thư mục làm việc.", "Sửa đi sửa lại nhanh trên code bạn đang review."],
            why: "Lệnh được duyệt là `mkdir`, `touch`, `rm`, `rmdir`, `mv`, `cp`, `sed`. Vẫn hỏi khi đường dẫn nằm ngoài thư mục làm việc và `additionalDirectories`, khi ghi vào đường dẫn được bảo vệ như `.git`, `.claude`, `.vscode`, và với mọi lệnh Bash khác ngoài tập read-only (https://code.claude.com/docs/en/permission-modes).",
          },
          {
            cells: ["`plan`", "Đọc file và lệnh khám phá; sửa file chờ bạn duyệt plan.", "Khám phá codebase trước khi sửa."],
            why: "Khi auto mode khả dụng và `useAutoModeDuringPlan` bật (mặc định), classifier xét lệnh shell lúc lập plan; nếu không, lệnh ngoài tập read-only phải hỏi (https://code.claude.com/docs/en/permission-modes).",
          },
          {
            cells: ["`auto`", "Gần như mọi việc, sau khi classifier chạy nền xét từng hành động.", "Việc dài, muốn bớt prompt."],
            why: "Classifier là một model riêng, xét hành động trước khi chạy và chặn cái nó cho là rủi ro. Docs ghi rõ auto mode giảm prompt nhưng không bảo đảm an toàn. Model và gói dịch vụ hỗ trợ thay đổi theo thời gian, nên xem lại trang Permission modes (https://code.claude.com/docs/en/permission-modes).",
          },
          {
            cells: ["`dontAsk`", "Chỉ việc miễn duyệt và việc allow rule cho; còn lại bị từ chối.", "CI và script cần chặt chẽ."],
            why: "Mode này không nằm trong vòng Shift+Tab. Call khớp ask rule bị từ chối thay vì hỏi; call cần người tương tác như `AskUserQuestion` bị từ chối kể cả khi có allow rule (https://code.claude.com/docs/en/permission-modes).",
          },
          {
            cells: ["`bypassPermissions`", "Gần như mọi việc, kể cả ghi vào `.git` và `.claude`.", "Chỉ container hoặc VM cô lập."],
            why: "Phải bật lúc khởi động bằng `--permission-mode bypassPermissions` hoặc `--dangerously-skip-permissions`; trên Linux và macOS, Claude Code từ chối chạy mode này dưới root hay sudo. Deny, ask và hook vẫn chặn được. Admin tắt mode này bằng `permissions.disableBypassPermissionsMode: \"disable\"` (https://code.claude.com/docs/en/permission-modes).",
          },
        ],
      },
      points: [
        {
          t: "**Shift+Tab** đổi mode trong CLI theo vòng `default`, `acceptEdits`, `plan`; cờ `--permission-mode` đặt mode lúc khởi động.",
          why: "Từ `auto`, lần nhấn đầu về `default`. `dontAsk` không có trong vòng; `bypassPermissions` chỉ xuất hiện khi đã bật lúc khởi động (https://code.claude.com/docs/en/permission-modes).",
        },
        {
          t: "**Mode khởi đầu** lấy từ cờ CLI, rồi `permissions.defaultMode` trong settings, rồi mặc định có sẵn của từng nơi chạy.",
          why: "Giá trị `auto` hay `bypassPermissions` đặt trong `.claude/settings.json` hoặc `.claude/settings.local.json` không có hiệu lực. Từ v2.1.283, phiên tương tác trong terminal và VS Code mặc định là `auto`; từ v2.1.302, `claude -p` và Agent SDK mặc định là `default`; auto mode không khả dụng thì phiên bắt đầu ở Manual (https://code.claude.com/docs/en/permission-modes).",
        },
      ],
    },
    {
      title: "Plan mode khác làm thẳng ở đâu",
      points: [
        {
          t: "**Plan mode tách nghĩ và làm** — Claude đọc, chạy lệnh khám phá rồi viết plan; sửa file qua file tool phải chờ bạn duyệt.",
          why: "Vào plan bằng Shift+Tab, gõ `/plan` trước prompt, hoặc chạy `claude --permission-mode plan`. Nhấn `Ctrl+G` để sửa plan trong editor của bạn (https://code.claude.com/docs/en/permission-modes).",
        },
        {
          t: "**Duyệt plan cũng là chọn mode** — phần thực thi chạy bằng auto mode (hoặc auto-accept edits), bạn duyệt tay từng lần sửa, hoặc Claude lập plan tiếp.",
          why: "Ba lựa chọn là \"Yes, and use auto mode\", \"Yes, manually approve edits\" và \"No, keep planning\"; khi auto mode không khả dụng, lựa chọn đầu là \"Yes, auto-accept edits\". Ở màn duyệt, Shift+Tab duyệt luôn plan, nên muốn rời plan thì nhấn `Esc` trước (https://code.claude.com/docs/en/permission-modes).",
        },
        {
          t: "**Plan mode không phải sandbox** — lệnh shell chạy lúc lập plan vẫn có thể đổi file.",
          why: "Docs nói rõ chỉ file tool bị giữ lại, còn một lệnh shell chạy trong lúc lập plan có thể thay đổi file (https://code.claude.com/docs/en/permission-modes). Hook trả `allow` không duyệt được việc sửa file trong plan mode (https://code.claude.com/docs/en/permissions#hook-approvals-in-plan-mode). Trong Agent SDK, subagent vẫn ở plan dù định nghĩa của nó đặt `acceptEdits` (https://code.claude.com/docs/en/agent-sdk/permissions).",
        },
        {
          t: "**Chọn plan khi** việc chạm nhiều file, cách làm chưa rõ hoặc code lạ; việc nhỏ đã rõ thì làm thẳng.",
          why: "Làm thẳng nhanh hơn, nhưng Claude có thể sửa sai hướng nhiều file trước khi bạn kịp thấy. Plan tốn thêm một lượt đọc và duyệt, đổi lại bạn chỉnh hướng lúc chưa có thay đổi nào. Docs xếp plan mode cho việc khám phá codebase trước khi sửa (https://code.claude.com/docs/en/permission-modes).",
        },
      ],
    },
    {
      title: "Cú pháp luật",
      intro: "Luật có dạng `Tool` hoặc `Tool(specifier)`, trong đó specifier là phần thu hẹp phạm vi như lệnh, đường dẫn, domain. Tên tool trần khớp mọi lần dùng tool đó.",
      table: {
        head: ["Luật", "Khớp", "Lưu ý"],
        rows: [
          {
            cells: ["`Bash(npm run *)`", "Mọi lệnh bắt đầu bằng `npm run`, kể cả `npm run` trần.", "Không khớp `npm install`."],
            why: "Luật không có `*` chỉ khớp đúng một lệnh. Đặt `*` sau subcommand: `Bash(git log *)` chỉ cho `git log`, còn `Bash(git *)` cho mọi lệnh git (https://code.claude.com/docs/en/permissions#wildcard-patterns).",
          },
          {
            cells: ["`Bash(ls *)` và `Bash(ls*)`", "Bản có dấu cách chỉ khớp `ls`; bản liền khớp cả `lsof`.", "Dấu cách trước `*` là một phần của luật."],
            why: "`Bash(ls:*)` tương đương `Bash(ls *)`, nhưng dạng `:*` chỉ được hiểu khi đứng cuối pattern (https://code.claude.com/docs/en/permissions#wildcard-patterns).",
          },
          {
            cells: ["`Read(./.env)`, `Edit(/src/**)`", "Đường dẫn viết theo cú pháp gitignore.", "`//path` mới là đường dẫn tuyệt đối."],
            why: "`~/path` tính từ home; `/path` neo ở nguồn settings (thư mục làm việc chính với settings project, `~/.claude` với settings user); `path` hay `./path` tính từ thư mục hiện tại. Luật `Edit` phủ mọi tool ghi file; viết `Write(path)` hay `Grep(path)` thì không khớp gì (https://code.claude.com/docs/en/permissions#read-and-edit).",
          },
          {
            cells: ["`WebFetch(domain:example.com)`", "Fetch tới đúng domain đó.", "Subdomain cần thêm `domain:*.example.com`."],
            why: "`*.example.com` khớp subdomain ở mọi độ sâu nhưng không khớp `example.com` (https://code.claude.com/docs/en/permissions).",
          },
          {
            cells: ["`mcp__github__*`", "Mọi tool của MCP server tên `github`.", "Allow rule cho MCP không nhận specifier."],
            why: "Một tool cụ thể viết `mcp__<server>__<tool>`. Glob trong allow chỉ hợp lệ sau tiền tố `mcp__<server>__`, nên allow `mcp__*` bị bỏ qua; deny `mcp__*` thì chặn mọi tool MCP (https://code.claude.com/docs/en/permissions).",
          },
          {
            cells: ["`Agent(Explore)`, `Agent(model:opus)`", "Subagent tên Explore; call Agent xin model tier Opus.", "Dạng `param:value` chỉ dùng cho deny và ask."],
            why: "Dạng `Tool(param:value)` khớp một tham số cấp cao nhất theo giá trị literal. Không dùng được cho trường chính như `command` của Bash, vì lệnh ghép sẽ lách được (https://code.claude.com/docs/en/permissions#match-by-input-parameter).",
          },
        ],
      },
    },
    {
      title: "Một file settings mẫu",
      intro: "Đặt trong `.claude/settings.json` của project. Allow và `additionalDirectories` ở đây chỉ có hiệu lực sau khi bạn chấp nhận workspace trust (hộp thoại hỏi có tin thư mục này).",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"permissions\": {",
          ["    \"defaultMode\": \"acceptEdits\",", "không nhận auto, bypassPermissions ở file project"],
          ["    \"allow\": [\"Bash(npm run *)\", \"Bash(git commit *)\"],", "chạy không hỏi"],
          ["    \"ask\": [\"Bash(git push *)\"],", "luôn hỏi, kể cả auto mode"],
          ["    \"deny\": [\"Read(./.env)\", \"Read(./secrets/**)\"],", "chặn ở mọi mode"],
          ["    \"additionalDirectories\": [\"../shared-lib/\"]", "chỉ cấp quyền đọc ghi file"],
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "**Kiểm tra luật đang có hiệu lực** bằng `/permissions`: hộp thoại liệt kê mọi luật và file settings sinh ra nó.",
          why: "Thêm hay bỏ luật trong hộp thoại có tác dụng từ tool call kế tiếp (https://code.claude.com/docs/en/permissions#manage-permissions). Allow và `additionalDirectories` của project chờ workspace trust, còn deny và ask thì không, vì chúng chỉ hạn chế (https://code.claude.com/docs/en/permissions#project-allow-rules-and-workspace-trust).",
        },
      ],
    },
    {
      title: "Giới hạn của luật Bash và Read",
      points: [
        {
          t: "**Lệnh ghép bị tách** — với `&&`, `||`, `;`, `|`, mỗi lệnh con phải được allow; deny và ask khớp bất kỳ lệnh con nào.",
          why: "`Bash(safe-cmd *)` không cho `safe-cmd && other-cmd`; ask `Bash(git clean *)` vẫn hỏi với `cd /tmp && git clean -f` (https://code.claude.com/docs/en/permissions#compound-commands). Wrapper như `timeout`, `nice`, `nohup` được bóc trước khi so, còn `npx`, `docker exec`, `devbox run` thì không.",
        },
        {
          t: "**Luật khớp chữ của lệnh** — luật không khớp chương trình: deny `Bash(rm *)` không chặn `/bin/rm` hay `bash -c 'rm …'`.",
          why: "Luật Bash chỉ phủ cách gọi Claude hay viết, không phải ranh giới bảo mật quanh chương trình (https://code.claude.com/docs/en/permissions#bash-rule-limits). Ranh giới không phụ thuộc chữ của lệnh thì dùng sandbox, lớp cô lập file và mạng ở cấp hệ điều hành (bài Sandbox, bảo mật & dữ liệu), hoặc PreToolUse hook đọc toàn bộ lệnh.",
        },
        {
          t: "**Luật theo đối số dễ hụt** — `Bash(curl http://github.com/ *)` hụt khi đổi option, giao thức, redirect hay biến.",
          why: "Docs khuyên deny `curl`, `wget` rồi cho WebFetch theo `domain:`. WebFetch không ngăn truy cập mạng nếu Bash vẫn chạy được, nên cần thêm danh sách mạng của sandbox (https://code.claude.com/docs/en/permissions).",
        },
        {
          t: "**Deny `Read` không phủ script** — `Read(./.env)` chặn Read, Edit, Write và `cat`, nhưng script tự mở file thì vẫn đọc được.",
          why: "Claude Code cố áp deny `Read` cho Grep, Glob và `@file`, nhưng `grep -r` từ thư mục cha hay một script Python vẫn đọc được file. File `.claudeignore` không có tác dụng; chuyển nội dung của nó thành deny `Read` (https://code.claude.com/docs/en/permissions#read-and-edit).",
        },
      ],
    },
    {
      title: "Auto mode: classifier duyệt thay bạn",
      points: [
        {
          t: "**Thứ tự trong auto mode** — luật deny, ask, allow quyết trước; đọc và sửa file trong thư mục làm việc tự duyệt; phần còn lại tới classifier.",
          why: "Khi vào auto, allow rộng cho chạy code tùy ý như `Bash(*)`, `Bash(python*)` bị bỏ; luật hẹp như `Bash(npm test)` vẫn giữ (https://code.claude.com/docs/en/permission-modes). Đặt `autoMode.classifyAllShell: true` để tạm ngưng các allow rule cho Bash và PowerShell trong auto mode (và trong plan mode khi classifier xét lệnh), nhờ đó classifier xét cả những lệnh đó (https://code.claude.com/docs/en/auto-mode-config).",
        },
        {
          t: "**Classifier chặn mặc định** việc khó đảo ngược hoặc ra ngoài môi trường: `curl | bash`, force push, deploy production, gửi dữ liệu nhạy cảm ra ngoài.",
          why: "Mặc định cho thao tác file trong thư mục làm việc, cài dependency đã khai trong lock file, HTTP chỉ đọc. Classifier thấy tin nhắn của bạn, CLAUDE.md nạp lúc khởi động và tool call. Trong phiên tương tác, chặn 3 lần liên tiếp hoặc 20 lần tổng cộng thì auto mode tạm dừng và Claude Code quay lại hỏi. Với `-p` không có `--permission-prompt-tool`, hành động bị bỏ qua và lần chạy vẫn tiếp tục (https://code.claude.com/docs/en/permission-modes).",
        },
        {
          t: "**`autoMode.environment` khai hạ tầng tin cậy** — repo, bucket, domain nội bộ viết bằng câu văn; không khai thì chỉ repo hiện tại và remote của nó được tin.",
          why: "Classifier chỉ đọc `autoMode` từ `~/.claude/settings.json`, managed settings, cờ `--settings` hoặc SDK, không đọc từ settings project, vì repo có thể tự chèn luật allow. Thêm `\"$defaults\"` vào danh sách để giữ luật có sẵn; `claude auto-mode config` in cấu hình đang hiệu lực (https://code.claude.com/docs/en/auto-mode-config).",
        },
        {
          t: "**Ba mức trong classifier** — `hard_deny` chặn cả khi bạn yêu cầu; `soft_deny` chặn trừ khi bạn yêu cầu rõ; `allow` miễn `soft_deny`.",
          why: "Ý định rõ nghĩa là tin nhắn mô tả đúng hành động: \"dọn repo\" không cho force push, \"force-push nhánh này\" thì cho. Ranh giới chỉ nói trong hội thoại có thể mất khi context bị compaction (Claude Code tóm tắt hội thoại cũ cho gọn), nên ranh giới phải giữ thì viết thành ask hoặc deny (https://code.claude.com/docs/en/auto-mode-config).",
        },
      ],
    },
    {
      title: "Quyền khi chạy -p hoặc Agent SDK",
      points: [
        {
          t: "**`-p`, SDK khởi đầu ở `default`** — không có người để hỏi, nên call cần duyệt bị từ chối nếu không có allow rule, hook hay callback duyệt.",
          why: "Truyền `--permission-mode` để đổi, ví dụ `claude -p \"…\" --permission-mode auto` (https://code.claude.com/docs/en/permission-modes). Cờ `--allowedTools` và `--disallowedTools` thêm luật cho lần chạy đó, gộp với luật trong settings (https://code.claude.com/docs/en/permissions). Các cờ khác nằm ở bài Chạy không tương tác: CLI & -p.",
        },
        {
          t: "**Không có hộp thoại trust** — allow rule và `additionalDirectories` trong settings project không được dùng khi `-p` chạy ở thư mục chưa trust.",
          why: "Hook, khối `env` và server trong `.mcp.json` của repo thì vẫn chạy. Trước khi chạy `-p` trong repo lạ, dùng `--setting-sources user` hoặc `--bare` để không nạp cấu hình của project (https://code.claude.com/docs/en/permissions#what-runs-before-you-trust-a-folder).",
        },
        {
          t: "**`allowedTools` không giới hạn `bypassPermissions`** — tool không liệt kê vẫn được duyệt; muốn cấm thì dùng `disallowedTools`.",
          why: "Agent chặt chẽ thì ghép `allowedTools` với `permissionMode: \"dontAsk\"`. Call đã được duyệt sớm không bao giờ tới `canUseTool`, nên muốn kiểm tra mọi call thì đặt logic trong PreToolUse hook (https://code.claude.com/docs/en/agent-sdk/permissions). Cách dùng SDK nằm ở bài Claude Agent SDK.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bắt đầu bằng allowlist hẹp cho lệnh đọc và test, rồi nới dần theo những prompt bạn gặp lặp lại.",
      why: "Script mẫu trong claude-howto ghi một baseline chỉ đọc vào `~/.claude/settings.json` và cho bật thêm sửa file, test, git theo từng cờ (https://github.com/luongnv89/claude-howto/blob/main/09-advanced-features/setup-auto-mode-permissions.py).",
    },
    "Câu hỏi kiểu \"chắc chắn ngăn agent làm X\": trả lời bằng deny rule, hook hoặc sandbox, không bằng lời dặn trong prompt.",
  ],
  cards: [
    ["Allow `Bash(aws s3 ls)` và deny `Bash(aws *)` cùng khớp một lệnh: kết quả?", "Lệnh bị chặn. Deny được xét trước allow, và luật cụ thể hơn không được ưu tiên."],
    ["Vì sao phiên `bypassPermissions` vẫn hỏi trước `git push`?", "Có ask rule như `Bash(git push *)`. Ask nằm trong nhóm việc không mode nào tự duyệt."],
    ["Deny `Bash(rm *)` có chặn được mọi lần xoá file không?", "Không. Luật khớp chữ của lệnh nên `/bin/rm` hay `bash -c` lọt qua; cần PreToolUse hook hoặc sandbox."],
  ],
});
