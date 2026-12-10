BK.topic({
  id: "ai-cc-ci-review",
  track: "ai",
  section: "ai-claude-code",
  title: "Claude Code trong CI & review PR",
  goal: "Đưa Claude vào pipeline để review PR, trả lời @claude và sinh test một cách an toàn",
  needs: ["ai-cc-headless"],
  tldr: {
    t: "Có ba đường: **Code Review** do Anthropic chạy, `/code-review` trong session của bạn, và **claude-code-action** hay job GitLab trên runner CI của bạn. Không đường nào tự merge; người vẫn quyết định.",
    why: "Claude chỉ comment hoặc push commit lên nhánh. Code Review chạy trên hạ tầng Anthropic, đọc code ở chế độ read-only và tự nó không approve hay chặn PR (https://code.claude.com/docs/en/code-review#how-reviews-work). claude-code-action là GitHub Action chạy Claude Code trong workflow của repo (https://code.claude.com/docs/en/github-actions). Bạn tự chọn trigger, prompt, tool và quyền, nên an toàn của nó phụ thuộc vào cách bạn viết workflow.",
  },
  story: {
    problem: "Reviewer chỉ kịp lướt PR lớn nên bug logic lọt qua; bot comment lặp lại sau mỗi push thì bị bỏ qua.",
    idea: "Cho Claude đọc diff trong CI theo tiêu chí ghi sẵn trong repo, comment đúng dòng, và chỉ báo phát hiện mới.",
    tradeoff: "Mỗi run tốn token và phút CI; Claude đọc cả nội dung PR do người khác viết nên phải giới hạn chặt quyền và tool.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-ci-review.svg",
      caption: "Bảy bước đánh số như mục Một lần review PR bằng claude-code-action: sự kiện kích hoạt workflow, action kiểm tra actor, Claude Code nạp CLAUDE.md, gọi model bằng secret, đọc diff bằng tool được phép, đưa kết quả lên PR, người duyệt quyết định merge.",
      source: "https://code.claude.com/docs/en/github-actions",
    },
  ],
  sections: [
    {
      title: "Một lần review PR bằng claude-code-action",
      intro: "Bảy bước theo đúng số trên hình. Bước 2 và 5 là hai chốt an toàn: ai được kích hoạt, và Claude được dùng tool gì.",
      flow: true,
      points: [
        {
          t: "**Sự kiện kích hoạt workflow** — PR được mở, push, đánh dấu ready, hoặc ai đó comment `@claude`.",
          why: "Workflow không có input `prompt` chạy ở interactive mode: Claude chờ trigger phrase, mặc định `@claude`, rồi trả lời bằng comment. Có `prompt` thì là automation mode: chạy ngay theo sự kiện, kể cả cron (https://code.claude.com/docs/en/github-actions#interactive-and-automation-modes). Điều kiện `if` của job giữ cho runner không khởi động khi comment không nhắc tới `@claude`.",
        },
        {
          t: "**Action kiểm tra actor** — người kích hoạt phải có write access, và bot bị từ chối nếu không nằm trong `allowed_bots`.",
          why: "Hai kiểm tra này chạy trước khi Claude bắt đầu; một trong hai từ chối thì run fail (https://code.claude.com/docs/en/github-actions#who-can-trigger-runs). Chặn bot để hai bot không kích hoạt nhau thành vòng lặp. `allowed_non_write_users` mở cho người không có write access, nhưng tài liệu bảo mật của action gọi đó là bỏ qua cơ chế an toàn chính (https://github.com/anthropics/claude-code-action/blob/main/docs/security.md).",
        },
        {
          t: "**Checkout và nạp cấu hình** — `actions/checkout` cho Claude bản sao repo; Claude Code đọc `CLAUDE.md`, skill và plugin như ở máy bạn.",
          why: "Thiếu bước checkout thì skill trong `.claude/skills/` không có trên runner (https://code.claude.com/docs/en/github-actions#run-a-skill). `CLAUDE.md` được đọc ở mọi run, nên đó là chỗ ghi chuẩn code và tiêu chí review; giữ nó ngắn vì mỗi run đều trả token cho nó (https://code.claude.com/docs/en/github-actions#manage-costs). Cách viết `CLAUDE.md` xem bài CLAUDE.md, rules & auto memory.",
        },
        {
          t: "**Gọi model bằng secret hoặc OIDC** — API key nằm trong GitHub Secrets; tổ chức lớn có thể dùng OIDC để khỏi giữ key dài hạn.",
          why: "Secret là `ANTHROPIC_API_KEY` hoặc `CLAUDE_CODE_OAUTH_TOKEN` (token gắn với gói Claude của người tạo nó), truyền vào input cùng tên viết thường (https://code.claude.com/docs/en/github-actions#manual-setup). Workload identity federation đổi OIDC token của workflow lấy quyền gọi Claude API, cần `id-token: write` (https://code.claude.com/docs/en/github-actions#set-up-for-an-organization). Chạy qua Bedrock, Agent Platform, Foundry xem bài Triển khai Claude Code cho tổ chức.",
        },
        {
          t: "**Đọc diff bằng tool được phép** — prompt hoặc skill quyết định việc; `--allowedTools` trong `claude_args` quyết định tool.",
          why: "Với prompt dạng chữ thường, Claude không có quyền shell hay GitHub API cho tới khi bạn cấp qua `--allowedTools` hoặc rule `permissions.allow` trong input `settings`. Skill thì dùng tool mà frontmatter `allowed-tools` của nó cấp (https://code.claude.com/docs/en/github-actions#run-on-a-schedule). `claude_args` nhận mọi cờ CLI, ví dụ `--max-turns` để chặn số lượt. Ý nghĩa từng cờ xem bài Chạy không tương tác: CLI & -p.",
        },
        {
          t: "**Kết quả lên PR hoặc log** — interactive mode trả lời bằng comment; automation mode mặc định chỉ ghi log của run.",
          why: "Automation mode chỉ post lên PR khi prompt yêu cầu và Claude có tool để post (https://code.claude.com/docs/en/github-actions#interactive-and-automation-modes). Skill review của plugin `code-review` cần cờ `--comment` và tên tool inline comment trong `--allowedTools`, vì action chỉ khởi động MCP server post comment khi `claude_args` nhắc tên nó (https://code.claude.com/docs/en/github-actions#run-a-skill).",
        },
        {
          t: "**Người duyệt quyết định merge** — branch protection và reviewer là cổng cuối; Claude chỉ comment hoặc push commit lên nhánh.",
          why: "Tài liệu khuyên chỉ cấp workflow quyền tối thiểu và review thay đổi của Claude trước khi merge (https://code.claude.com/docs/en/github-actions#protect-your-credentials). Muốn CI chạy lại trên commit Claude push thì đừng truyền `GITHUB_TOKEN` mặc định, vì GitHub không kích hoạt workflow từ commit tạo bằng token đó (https://code.claude.com/docs/en/github-actions#ci-not-running-on-claudes-commits).",
        },
      ],
    },
    {
      title: "Workflow review PR mẫu",
      intro: "Workflow cài plugin `code-review` và chạy skill của nó mỗi khi PR mở hoặc có push. Bản gốc ở trang GitHub Actions của Claude Code.",
      code: {
        lang: "yaml",
        lines: [
          "name: Code Review",
          "on:",
          ["  pull_request:", "PR từ fork trên repo public không nhận secret"],
          "    types: [opened, synchronize, ready_for_review, reopened]",
          "jobs:",
          "  review:",
          "    runs-on: ubuntu-latest",
          ["    permissions:", "chỉ đọc; comment đi qua GitHub App"],
          "      contents: read",
          "      pull-requests: read",
          "      issues: read",
          ["      id-token: write", "cho xác thực mặc định qua GitHub App"],
          "    steps:",
          "      - uses: actions/checkout@v6",
          "        with:",
          "          fetch-depth: 1",
          "      - uses: anthropics/claude-code-action@v1",
          "        with:",
          "          anthropic_api_key: ${{ secrets.ANTHROPIC_API_KEY }}",
          "          plugin_marketplaces: \"https://github.com/anthropics/claude-plugins-official.git\"",
          "          plugins: \"code-review@claude-plugins-official\"",
          ["          prompt: \"/code-review:code-review --comment ${{ github.repository }}/pull/${{ github.event.pull_request.number }}\"", "--comment: post lên PR"],
          ["          claude_args: '--allowedTools \"mcp__github_inline_comment__create_inline_comment\"'", "thiếu dòng này thì không có tool post"],
        ],
      },
      points: [
        {
          t: "**Cài nhanh bằng `/install-github-app`** — lệnh này cài Claude GitHub App, lưu secret và mở PR chứa file workflow; cần quyền admin repo.",
          why: "Lệnh chỉ chạy với repo trên github.com; remote ở GitLab hay Bitbucket thì nó báo rồi thoát (https://code.claude.com/docs/en/github-actions#quick-setup). Tự cài thì copy `examples/claude.yml` của action vào `.github/workflows/`. GitHub App xin một bộ quyền rộng dùng chung cho mọi tính năng Claude trên GitHub; tổ chức cần quyền hẹp hơn thì tạo custom app chỉ có Contents, Issues, Pull requests (https://code.claude.com/docs/en/github-actions#github-app-permissions).",
        },
      ],
    },
    {
      title: "Chọn cách nào để có review",
      intro: "Năm cách khác nhau ở chỗ ai kích hoạt, chạy ở đâu và ai được dùng.",
      table: {
        head: ["Cách", "Kích hoạt", "Chạy ở đâu", "Chọn khi"],
        rows: [
          {
            cells: ["Code Review (managed)", "PR được mở hoặc có push (tuỳ cấu hình), hoặc comment `@claude review`.", "Hạ tầng Anthropic, quyền read-only.", "Tổ chức gói Team hoặc Enterprise muốn review mọi PR, không viết workflow."],
            why: "Một review gồm bốn giai đoạn: nhiều agent tìm lỗi song song, một bước verify lọc false positive, khử trùng lặp và xếp theo severity, rồi post kết quả. Kết quả là inline comment, summary và check run **Claude Code Review** (https://code.claude.com/docs/en/code-review#how-reviews-work). Owner chọn mức Quick, Standard, Deep và lúc chạy: sau khi tạo PR, sau mỗi push, hoặc thủ công (https://code.claude.com/docs/en/code-review-setup#set-when-reviews-run). Review không build hay chạy code của bạn.",
          },
          {
            cells: ["`/code-review` trong session", "Bạn gõ lệnh trên nhánh đang làm.", "Session Claude Code của bạn.", "Muốn tự review trước khi mở PR, trên mọi gói."],
            why: "Không có target thì lệnh review commit đi trước upstream cộng thay đổi chưa commit; truyền số PR, nhánh, path hay dải commit để đổi target. `--fix` áp dụng phát hiện vào working tree, `--comment` post lên PR GitHub hoặc merge request GitLab (https://code.claude.com/docs/en/code-review-local). Trong terminal, review chạy như subagent nền với context riêng; trong `-p` nó chạy foreground.",
          },
          {
            cells: ["claude-code-action", "Sự kiện GitHub bạn chọn, kể cả cron.", "Runner GitHub Actions của bạn.", "Cần tự chọn prompt, model, trigger, hoặc làm việc khác ngoài review."],
            why: "Action dựng trên Agent SDK; ngoài review nó còn biến issue thành PR, sửa bug theo comment và chạy báo cáo định kỳ (https://code.claude.com/docs/en/github-actions). Repo bật cả Code Review lẫn action ở interactive mode thì comment `@claude review` khởi động cả hai; đổi `trigger_phrase` của action để tách (https://code.claude.com/docs/en/code-review-pull-requests#use-code-review-alongside-the-claude-code-github-action).",
          },
          ["Job GitLab CI/CD", "Merge request event, chạy tay, hoặc webhook khi comment `@claude`.", "GitLab runner của bạn.", "Code nằm trên GitLab; bản tích hợp đang beta."],
          {
            cells: ["Quét bảo mật", "`/security-review` trong session, hoặc action quét PR.", "Session của bạn, hoặc runner.", "Cần một lượt chỉ tìm lỗ hổng: injection, auth, lộ dữ liệu."],
            why: "`/security-review` phân tích diff giữa nhánh hiện tại và nhánh mặc định của `origin` (https://code.claude.com/docs/en/commands). Action `anthropics/claude-code-security-review` comment phát hiện lên PR và lọc sẵn vài nhóm ít tác động; README của nó ghi action chưa được gia cố chống prompt injection nên chỉ dùng cho PR tin cậy (https://github.com/anthropics/claude-code-security-review).",
          },
        ],
      },
    },
    {
      title: "Chạy lại mà không comment trùng",
      intro: "Bot lặp lại cùng phát hiện sau mỗi push làm người đọc bỏ qua nó. Mỗi đường có cơ chế riêng để chỉ báo cái mới.",
      points: [
        {
          t: "**Code Review nhớ phát hiện cũ** — lần review sau đọc thread cũ, tự resolve khi đã sửa, và tập trung vào phần mới đổi.",
          why: "Review tự chạy sau push post ít nit và lỗi có sẵn (pre-existing) hơn; body của review ghi rõ bao nhiêu phát hiện không được post (https://code.claude.com/docs/en/code-review-pull-requests#what-a-later-review-covers). Nếu push không làm đổi các dòng mà PR thêm hoặc xoá, như sau một lần rebase sạch, nó có thể giữ kết quả cũ thay vì chạy lại. Điều kiện kèm theo là chưa ai resolve thread của phát hiện Important (https://code.claude.com/docs/en/code-review-pull-requests#when-a-push-keeps-the-earlier-result). Comment `@claude review` để review lại toàn bộ PR.",
        },
        {
          t: "**Skill review của action** — skill bỏ qua PR đã có comment của Claude, PR draft, PR đã đóng và PR nó cho là không cần review.",
          why: "PR không cần review thường là PR tự động hoặc thay đổi quá nhỏ. Đây là hành vi của skill trong plugin `code-review` khi chạy qua action (https://code.claude.com/docs/en/github-actions#run-a-skill). Hệ quả: push thêm commit vào PR đã được review không tạo review thứ hai; muốn review theo từng push thì phải tự viết prompt.",
        },
        {
          t: "**Truyền phát hiện cũ vào prompt** — với job tự viết, lấy comment trước đó của bot, rồi yêu cầu Claude chỉ báo lỗi mới hoặc lỗi chưa sửa.",
          why: "Mỗi run CI là một session mới nên Claude không nhớ lần chạy trước. Nó chỉ biết những gì nằm trong prompt và những gì tool cho phép đọc. Ví dụ cho tool `Bash(gh pr view *)` để đọc comment cũ. Mẫu pipe diff PR vào `claude -p` có ở https://code.claude.com/docs/en/headless#customize-the-system-prompt. Cách viết tiêu chí review và review nhiều lượt bằng session độc lập xem bài Prompt cho Claude.",
        },
        {
          t: "**Ghi luật review vào `REVIEW.md`** — định nghĩa Important, giới hạn số nit, liệt kê path bỏ qua, và check bắt buộc.",
          why: "`CLAUDE.md` là ngữ cảnh chung cho mọi việc; `REVIEW.md` ở gốc repo chỉ dành cho review (https://code.claude.com/docs/en/code-review-customize). Code Review đọc `REVIEW.md` từ nhánh base hoặc nhánh mặc định, không bao giờ từ thay đổi của chính PR, nên người mở PR không tự nới luật được. Lệnh `/code-review` cũng đọc `REVIEW.md` ở gốc từ nhánh mặc định của `origin`.",
        },
      ],
    },
    {
      title: "An toàn khi Claude đọc PR của người khác",
      intro: "Nội dung PR, issue và comment là dữ liệu do người khác viết, có thể chứa chỉ dẫn giấu để điều khiển Claude.",
      points: [
        {
          t: "**Nội dung PR không tin cậy** — prompt injection có thể giấu trong HTML comment, ký tự vô hình hay alt text của ảnh.",
          why: "Action lọc bớt các dạng này trước khi đưa cho Claude, nhưng tài liệu ghi cách vượt mới có thể xuất hiện; với repo public, `include_comments_by_actor` giới hạn comment của ai được đưa vào (https://github.com/anthropics/claude-code-action/blob/main/docs/security.md). Hướng dẫn chung của Claude Code cũng khuyên tránh pipe thẳng nội dung không tin cậy vào Claude (https://code.claude.com/docs/en/security#protect-against-prompt-injection).",
        },
        {
          t: "**Quyền hẹp ở hai lớp** — `permissions:` của job chỉ cấp cái cần, và `--allowedTools` liệt kê lệnh cụ thể thay vì `Bash` hay `Write` trọn gói.",
          why: "Prompt injection chỉ gây hại bằng tool mà Claude được dùng: không có quyền push hay gọi mạng thì chỉ dẫn giấu cũng không làm được gì. Ví dụ `Bash(gh issue view:*)` hẹp hơn nhiều so với `Bash(git:*)` (https://github.com/anthropics/claude-code-action/blob/main/docs/security.md). Cú pháp rule và các permission mode xem bài Quyền & permission mode.",
        },
        {
          t: "**Cẩn thận với PR từ fork** — trên repo public, run do PR từ fork kích hoạt không có secret, còn `pull_request_target` lại chạy với secret của repo gốc.",
          why: "Trên repo public, GitHub không đưa secret cho run do PR từ fork kích hoạt, nên review chỉ chạy cho nhánh trong cùng repo (https://code.claude.com/docs/en/github-actions#run-a-skill). Nếu dùng `pull_request_target`, đừng checkout code của PR vào thư mục gốc trước khi action chạy; tài liệu bảo mật của action hướng dẫn checkout vào thư mục con rồi truyền `--add-dir` (https://github.com/anthropics/claude-code-action/blob/main/docs/security.md).",
        },
        {
          t: "**Không bao giờ commit key** — dùng GitHub Secrets hoặc biến CI masked, và ưu tiên OIDC khi chạy qua cloud provider.",
          why: "Xoá secret khỏi repo không vô hiệu hoá key; muốn thu hồi hẳn phải xoá key trong Claude Console (https://code.claude.com/docs/en/github-actions#uninstall). Với cloud provider, OIDC đổi token ngắn hạn của job lấy quyền gọi model nên repo không giữ credential tĩnh (https://code.claude.com/docs/en/gitlab-ci-cd#security-considerations).",
        },
      ],
    },
    {
      title: "GitLab CI/CD: một job gọi `claude -p`",
      intro: "Không có action đóng gói sẵn: job cài Claude Code rồi chạy chế độ print với permission mode và danh sách tool.",
      code: {
        lang: "yaml",
        lines: [
          "claude:",
          "  stage: ai",
          "  image: node:24-alpine3.21",
          "  rules:",
          ["    - if: '$CI_PIPELINE_SOURCE == \"merge_request_event\"'", "hoặc web, hoặc trigger API"],
          ["  timeout: 30m", "chặn job chạy mãi"],
          "  before_script:",
          "    - apk add --no-cache git curl bash",
          "    - curl -fsSL https://claude.ai/install.sh | bash",
          "    - export PATH=\"$HOME/.local/bin:$PATH\"",
          "  script:",
          "    - >",
          "      claude",
          ["      -p \"Task: ${AI_FLOW_INPUT:-'Review this MR'}\"", "AI_FLOW_* do listener truyền vào"],
          "      --permission-mode acceptEdits",
          "      --allowedTools \"Bash Read Edit Write mcp__gitlab\"",
          "      --max-turns 10",
        ],
      },
      points: [
        {
          t: "**Beta, do GitLab duy trì** — bản tích hợp GitLab còn beta; `ANTHROPIC_API_KEY` đặt thành biến CI/CD masked.",
          why: "Comment `@claude` không tự kích hoạt job: bạn cần một listener nhận webhook comment rồi gọi pipeline trigger API kèm `AI_FLOW_INPUT`, `AI_FLOW_CONTEXT` (https://code.claude.com/docs/en/gitlab-ci-cd#manual-setup-recommended-for-production). Job muốn comment hay mở MR thì cần `CI_JOB_TOKEN` đủ quyền hoặc Project Access Token scope `api`, và tool `mcp__gitlab` trong `--allowedTools`.",
        },
      ],
    },
    {
      title: "Sinh test trong pipeline",
      intro: "Cùng cơ chế automation mode, nhưng prompt yêu cầu viết test cho phần code PR vừa đổi.",
      points: [
        {
          t: "**Ghi quy ước test vào `CLAUDE.md`** — framework, chỗ đặt file, lệnh chạy, và file test mẫu để Claude bắt chước.",
          why: "Claude đọc `CLAUDE.md` ở mọi run CI và theo các quy ước đó khi đề xuất thay đổi (https://code.claude.com/docs/en/gitlab-ci-cd#claude-md-configuration). Thiếu chỉ dẫn này, Claude dễ viết test trùng với test có sẵn hoặc dùng sai thư viện; chỉ rõ thư mục test hiện có để nó đọc trước khi viết.",
        },
        {
          t: "**Chỉ cho chạy test** — allow đúng lệnh test, ví dụ `Bash(npm test *)`, cùng `Read` và `Edit`.",
          why: "Trang về chế độ `-p` có ví dụ cho phép `Bash,Read,Edit` để Claude chạy test và sửa lỗi (https://code.claude.com/docs/en/headless#auto-approve-tools); trong CI nên thu hẹp `Bash` về đúng lệnh test để Claude không chạy lệnh tuỳ ý. Kết quả nên quay về PR dưới dạng commit hoặc đề xuất để người duyệt, không tự merge.",
        },
      ],
    },
    {
      title: "Hai dịch vụ liên quan, chỉ cần biết là có",
      points: [
        { t: "**PR Steward**: agent tự push commit sửa check fail, merge conflict và góp ý review trên PR; nó không approve hay merge.", why: "PR Steward đang ở public beta cho gói Team và Enterprise, chạy trong cloud session và hành động dưới tên Claude GitHub App (https://code.claude.com/docs/en/pr-steward). Dừng nó trên một PR bằng cách gỡ label `claude-pr-steward-watching` hoặc comment `@claude stop`." },
        { t: "**Claude Approvals**: check trên PR đọc policy file để quyết định mỗi path cần mấy người duyệt và Claude được approve ở đâu.", why: "Policy viết trong `.claude/approvals.yml`; nên bắt đầu ở observe mode để xem policy sẽ quyết định gì trước khi enforce (https://code.claude.com/docs/en/approvals). Check chỉ chặn merge khi bạn đặt nó là required check trong GitHub." },
      ],
    },
  ],
  tips: [
    {
      t: "Đặt `--max-turns` trong `claude_args`, `timeout` cho job và concurrency cho workflow trước khi bật trên repo đông người.",
      why: "Ba giới hạn này chặn một run lặp quá lâu và nhiều run chạy cùng lúc, hai nguồn chính của token và phút CI bị đốt (https://code.claude.com/docs/en/github-actions#manage-costs).",
    },
    {
      t: "Muốn chặn merge theo kết quả Code Review thì đọc dòng `bughunter-severity` của check run, đừng đoán từ số comment.",
      why: "Check run luôn kết thúc neutral hoặc skipped, nên GitHub coi nó là pass. Dòng cuối phần Details chứa số phát hiện theo severity dạng JSON; key `normal` là số phát hiện Important (https://code.claude.com/docs/en/code-review-pull-requests#read-the-result-from-a-script).",
    },
  ],
  cards: [
    ["Workflow dùng claude-code-action có `prompt` nhưng không thấy comment nào trên PR. Vì sao?", "Có `prompt` là automation mode, mặc định chỉ ghi log của run. Cần prompt yêu cầu post và tool post comment trong `--allowedTools`."],
    ["Người mở PR sửa `REVIEW.md` trong chính PR để bỏ qua thư mục của họ. Code Review có nghe theo không?", "Không. Code Review đọc `REVIEW.md` từ nhánh base hoặc nhánh mặc định, không bao giờ từ thay đổi của chính PR."],
    ["Job review tự viết chạy lại sau mỗi push và comment lặp lại cùng lỗi. Sửa thế nào?", "Mỗi run là session mới nên Claude không nhớ lần trước. Đưa comment cũ của bot vào prompt và yêu cầu chỉ báo lỗi mới hoặc chưa sửa."],
  ],
});
