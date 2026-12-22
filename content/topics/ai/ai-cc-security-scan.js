BK.topic({
  id: "ai-cc-security-scan",
  track: "ai",
  section: "ai-claude-code",
  title: "Rà lỗ hổng bằng Claude Code",
  goal: "Xếp các lớp rà lỗ hổng từ lúc Claude viết code tới CI và biết ranh giới của từng lớp",
  needs: ["ai-cc-ci-review", "ai-cc-plugins", "ai-cc-hooks"],
  tldr: {
    t: "Hai plugin chính thức rà lỗ hổng: **security-guidance** tự review code Claude vừa viết, **Claude Security** quét sâu repo hoặc diff khi bạn gọi. security-guidance không chặn ghi, Claude Security không tự áp patch.",
    why: "security-guidance chạy ở ba thời điểm: mỗi lần sửa file, cuối mỗi turn và khi Claude commit hay push (https://code.claude.com/docs/en/security-guidance#what-the-plugin-checks). Claude Security dùng nhiều agent săn lỗi, cho agent khác kiểm chứng từng phát hiện, rồi viết patch để bạn tự áp (https://code.claude.com/docs/en/claude-security). Cả hai bổ sung cho Code Review trên PR và các scanner sẵn có trong CI, không thay chúng.",
  },
  story: {
    problem: "Agent viết code nhanh hơn người review kịp đọc, nên injection hay lỗi phân quyền dễ lọt tới PR.",
    idea: "Rà ngay khi code được viết, quét sâu trước khi merge, và giữ người làm bước áp patch cuối cùng.",
    tradeoff: "Review bằng model tốn thêm usage, có thể bỏ sót và cho kết quả khác nhau giữa các lần quét.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-security-scan.svg",
      caption: "Bảy bước đánh số như mục Một thay đổi đi qua bảy lớp rà: ba lớp của security-guidance trong session, quét sâu và patch của Claude Security, review trên PR, rồi scanner trong CI.",
      source: "https://code.claude.com/docs/en/claude-security#how-the-plugin-fits-with-other-security-tools",
    },
  ],
  sections: [
    {
      title: "Một thay đổi đi qua bảy lớp rà",
      intro: "Bảy bước theo đúng số trên hình. Bước 1–3 tự chạy khi cài security-guidance; bước 4–5 chỉ chạy khi bạn gọi Claude Security.",
      flow: true,
      points: [
        {
          t: "**Khớp pattern khi sửa file** — mỗi lần Claude ghi file, plugin dò các lệnh rủi ro như `eval(`, `pickle`, `.innerHTML =` mà không gọi model.",
          why: "Đây là so khớp chuỗi nên không tốn usage. Cảnh báo được gắn vào context để Claude thấy ở bước kế tiếp. Mỗi pattern chỉ báo một lần cho mỗi file trong một session. Sửa file dưới `.github/workflows/` cũng bị cảnh báo, vì workflow có thể cấp quyền cấp repo (https://code.claude.com/docs/en/security-guidance#on-each-file-edit). Lớp này chạy cả ngoài git repo.",
        },
        {
          t: "**Review diff cuối turn** — hết mỗi turn, một Claude call riêng đọc diff của cả turn và tìm lỗi mà so khớp chuỗi không thấy.",
          why: "Turn là một vòng: bạn gửi tin, Claude làm và trả lời. Diff gồm thay đổi từ tool sửa file, lệnh Bash và subagent. Review chạy nền nên không làm chậm câu trả lời; có phát hiện thì Claude được nhắc sửa tiếp. Nó bắt được authorization bypass, IDOR (truy cập thẳng object của người khác qua id), SSRF và mã hoá yếu (https://code.claude.com/docs/en/security-guidance#at-the-end-of-each-turn). Mỗi turn xét tối đa 30 file và nhắc liên tiếp tối đa ba lần.",
        },
        {
          t: "**Review agentic khi Claude commit** — `git commit` hoặc `git push` do Claude chạy qua tool Bash kích hoạt một review sâu hơn, đọc cả code xung quanh.",
          why: "Reviewer đọc caller, hàm làm sạch input và file liên quan để quyết định phát hiện có thật không. Nhờ vậy nó ít báo nhầm với code trông nguy hiểm nhưng thực ra an toàn trong repo của bạn. Commit bạn tự chạy, kể cả qua `!` trong session, không được review. Giới hạn 20 lần mỗi giờ (cửa sổ trượt), và phát hiện trùng với review cuối turn thì không nhắc lại (https://code.claude.com/docs/en/security-guidance#on-each-commit-or-push-claude-makes).",
        },
        {
          t: "**Quét sâu trước khi merge** — gọi `/claude-security` để quét cả repo, một vùng, hoặc chỉ diff của nhánh, PR hay một commit.",
          why: "Khi quét cả repo, các agent dựng bản đồ kiến trúc, săn lỗ hổng, rồi agent kiểm chứng độc lập xét từng phát hiện trước khi viết báo cáo. Phát hiện chưa qua kiểm chứng không vào báo cáo (https://code.claude.com/docs/en/claude-security#read-the-scan-results). Báo cáo có bản Markdown, JSONL và SARIF 2.1.0 (định dạng chuẩn cho kết quả phân tích tĩnh, GitHub code scanning đọc được), mỗi phát hiện gắn loại CWE. Quét diff cần commit phần muốn quét và `git stash -u` phần còn lại.",
        },
        {
          t: "**Patch được review, bạn tự áp** — chọn phát hiện cần sửa; plugin viết patch, cho agent khác review, rồi để bạn `git apply`.",
          why: "Patch được viết trong bản sao nháp của repo. Agent review chạy test khi có thể và phải xác nhận ba điều: sửa đúng một phát hiện, không thêm lỗ hổng mới, không đổi hành vi khác. Thiếu một điều thì plugin chỉ ghi note giải thích thay vì patch (https://code.claude.com/docs/en/claude-security#fix-findings). Mỗi patch là `patches/F<n>.patch` kèm note `F<n>.md`; tài liệu khuyên áp mỗi patch trong một PR riêng để review và test tách biệt.",
        },
        {
          t: "**Review trên PR** — Code Review (gói Team, Enterprise) hoặc job GitHub Actions của Claude Security review diff; job này chặn merge được.",
          why: "Job Actions post review kèm fix gợi ý, và có thể quét cả repo theo lịch (https://code.claude.com/docs/en/claude-security#scan-pull-requests-in-github-actions). Nó cần runner Linux do GitHub host và API key hoặc cloud provider, không đăng nhập bằng gói trả phí. Với workflow mẫu, PR draft và PR của Dependabot đi qua mà không bị quét. Cách cài Code Review xem bài Claude Code trong CI & review PR.",
        },
        {
          t: "**Scanner sẵn có trong CI** — SAST (phân tích tĩnh mã nguồn) và dependency scanner vẫn chạy, vì hai plugin không thay chúng.",
          why: "Scanner tất định lo rule riêng của từng ngôn ngữ, kiểm tra chuỗi cung ứng và ép policy, là những thứ plugin không làm. Claude Security suy luận về code như một nhà nghiên cứu bảo mật, nên bổ sung chứ không trùng với kiểm tra tất định (https://code.claude.com/docs/en/claude-security#how-the-plugin-fits-with-other-security-tools). Tổ chức gói Enterprise còn có sản phẩm Claude Security dạng managed, theo dõi liên tục các repo đã kết nối.",
        },
      ],
    },
    {
      title: "Chạy Claude Security ở đâu",
      intro: "Ba nơi chạy cùng một bản quét nhưng khác nhau ở cách đăng nhập và ranh giới tin cậy.",
      table: {
        head: ["Nơi chạy", "Đăng nhập và model", "Ranh giới cần nhớ", "Chọn khi"],
        rows: [
          {
            cells: ["Session Claude Code", "Model của session; gói trả phí, API hoặc cloud provider.", "Quyền và setting của session áp dụng như mọi việc khác.", "Muốn quét và sửa ngay, giữ phát hiện ở máy mình."],
            why: "Plugin không tự gọi model, nên agent săn lỗi, kiểm chứng và viết patch chạy trên model đang chọn bằng `/model`; vài bước phụ dùng alias `sonnet` (https://code.claude.com/docs/en/claude-security#models-and-providers). Quét dùng dynamic workflow để điều phối agent, và chạy tốt nhất ở auto mode vì khỏi phải duyệt quyền ở từng bước. Quét bị dừng giữa chừng có thể tiếp tục nếu giữ nguyên checkout và thư mục báo cáo.",
          },
          {
            cells: ["Lệnh shell `claude-security`", "Login Claude Code hoặc biến môi trường của provider.", "Không nạp setting và hook trong `.claude/` của repo.", "Quét trên Linux trong sandbox, không mở session."],
            why: "Vì không nạp `.claude/`, deny rule của repo không có tác dụng; trong sandbox, server-managed settings của tổ chức cũng không áp dụng (https://code.claude.com/docs/en/claude-security#scan-from-your-shell). Sandbox chỉ chạy trên Linux kernel 5.19 trở lên với user không phải root. Trên Windows phải thêm `--no-sandbox`, khi đó quét chạy ở auto mode với toàn quyền của user; macOS và WSL 2 không hỗ trợ lệnh này.",
          },
          {
            cells: ["Job GitHub Actions", "API key hoặc cloud provider riêng cho job.", "Ai push được vào nhánh PR thì điều khiển được bản quét.", "Repo riêng tư mà bạn tin mọi người có quyền push."],
            why: "Text hay code thêm vào nhánh PR có thể điều khiển bản quét, khiến nó chạy code đó và gửi request model bằng credential của job; mặc định job fail với PR từ fork (https://code.claude.com/docs/en/claude-security#scan-pull-requests-in-github-actions). Ở repo public, review, job summary hay artifact báo cáo có thể làm lộ một lỗ hổng chưa vá, nên tài liệu khuyên quét trong session để giữ kín phát hiện.",
          },
        ],
      },
    },
    {
      title: "Việc của plugin Claude Security",
      intro: "Menu `/claude-security` gom các việc dưới đây; bạn cũng có thể gọi bằng câu thường như \"fix finding F3\".",
      table: {
        head: ["Việc", "Gọi bằng", "Kết quả"],
        rows: [
          {
            cells: ["Quét codebase", "`/claude-security`, chọn Scan codebase.", "Thư mục `CLAUDE-SECURITY-<timestamp>/` chứa báo cáo và dấu commit đã quét."],
            why: "Mức effort `low` bỏ bước dựng bản đồ kiến trúc, `medium` là mặc định, `high` săn lỗi kỹ hơn trên cùng phần code; cả ba qua cùng một bước kiểm chứng độc lập (https://code.claude.com/docs/en/claude-security#choose-a-scan-effort). Chi phí token tăng theo kích thước repo, effort và model. Repo lớn thì quét từng vùng như API hay phần xác thực; mục coverage của báo cáo ghi rõ phần nào đã và chưa xét.",
          },
          {
            cells: ["Quét thay đổi", "`/claude-security scan my branch` hoặc `scan commit <sha>`.", "Báo cáo chỉ về diff của nhánh hay commit."],
            why: "Muốn quét PR thì checkout nhánh của PR trước. `--change-scan-effort high` cho nhiều agent đọc thay đổi hơn mức `high` thường, chạy lâu hơn và tốn gấp vài lần, và liệt kê cả lỗ hổng có từ trước thay đổi (https://code.claude.com/docs/en/claude-security#run-a-more-thorough-change-scan).",
          },
          {
            cells: ["Đề xuất patch", "Chọn Suggest patches, rồi chọn phát hiện.", "Thư mục `patches/` với một patch và một note cho mỗi phát hiện."],
            why: "Báo cáo cũ vẫn dùng được sau commit mới, miễn commit đã quét còn trong lịch sử hiện tại; nếu không, plugin đề nghị quét lại (https://code.claude.com/docs/en/claude-security#patch-from-an-older-report). Agent vẫn có thể lỡ sửa file thật, nên chạy `git status` sau khi job xong.",
          },
          {
            cells: ["Kiểm lại phát hiện có sẵn", "`/claude-security triage results.sarif`.", "`FINDINGS-TRIAGE.md` chia phát hiện đứng vững và phát hiện bị loại."],
            why: "Đầu vào là file SARIF của scanner khác hoặc thư mục báo cáo cũ (https://code.claude.com/docs/en/claude-security#triage-findings-you-already-have). Phát hiện chỉ được mô tả vài chữ dễ bị loại nhầm, nên tự xem mục Not validated. Chỉ triage danh sách từ nguồn bạn tin.",
          },
          {
            cells: ["Lập threat model", "`/claude-security:threat-model`.", "File `.claude-security/threat-model.md` để đưa cho các lần quét sau."],
            why: "Threat model là bản mô tả hệ thống: tài sản cần bảo vệ, ai được tin và kẻ tấn công có thể vào từ đâu. Claude đọc code, báo cáo quét và hỏi thêm; nếu cho đọc connector thì từ khoá tìm kiếm rời khỏi máy (https://code.claude.com/docs/en/claude-security#create-a-threat-model). Cách lập threat model nói chung xem bài Threat Modeling (STRIDE).",
          },
          {
            cells: ["Phân tích attack surface", "`/claude-security:attack-surface-analysis`.", "Báo cáo các phần kẻ tấn công chạm tới được, kèm đề xuất thu hẹp."],
            why: "Attack surface là mọi chỗ kẻ tấn công gửi được input tới. Bản phân tích tìm code mà cấu hình mặc định chạm tới nhưng không tính năng nào dùng, và code nhạy cảm chạy được trước khi đăng nhập. Nó cũng tìm tổ hợp option lặng lẽ tắt một cơ chế bảo mật (https://code.claude.com/docs/en/claude-security#analyze-your-attack-surface). Bản phân tích không thay một lần quét lỗ hổng.",
          },
        ],
      },
    },
    {
      title: "Thêm luật riêng của repo",
      intro: "Cả hai plugin nhận thêm kiến thức về hệ thống của bạn, nhưng luật thêm vào chỉ bổ sung, không tắt được kiểm tra có sẵn.",
      table: {
        head: ["File", "Lớp dùng nó", "Tác dụng"],
        rows: [
          {
            cells: ["`.claude/claude-security-guidance.md`", "Review cuối turn và khi commit của security-guidance.", "Mô tả threat model và checklist bằng văn xuôi cho reviewer."],
            why: "Plugin nạp và nối file ở ba cấp: user `~/.claude/`, project `.claude/` và bản `.local.md` cho riêng bạn, tổng tối đa 8 KB (https://code.claude.com/docs/en/security-guidance#rule-file-lookup-locations). Câu bảo bỏ qua một loại lỗ hổng không tắt được phát hiện loại đó. Admin có thể đẩy file cấp user qua công cụ quản lý thiết bị để áp luật cho cả tổ chức.",
          },
          {
            cells: ["`.claude/security-patterns.yaml`", "Khớp pattern khi sửa file.", "Thêm rule regex hoặc substring, có thể giới hạn theo glob path."],
            why: "Mỗi rule có `rule_name`, `reminder` tối đa 1 KB, và `regex` hoặc `substrings`; tuỳ chọn `paths` và `exclude_paths` (https://code.claude.com/docs/en/security-guidance#add-custom-per-edit-patterns). Plugin nạp tối đa 50 rule và bỏ qua regex có nguy cơ catastrophic backtracking (thời gian khớp tăng theo hàm mũ). Bản YAML cần PyYAML mà plugin không tự cài; thiếu thì file bị bỏ qua, nên dùng `.json` cho chắc.",
          },
          {
            cells: ["File hoặc ghi chú đưa vào lệnh quét", "Mọi lần quét của Claude Security.", "Cho bản quét biết sự thật về kiến trúc và người dùng tin cậy."],
            why: "Bạn đưa tối đa 10 file trong thư mục quét, hoặc gõ ghi chú, ví dụ \"read docs/arch.md first\" (https://code.claude.com/docs/en/claude-security#tell-a-scan-about-your-system). Một câu sai trong đó có thể che mất lỗ hổng. Bản quét cũng cân nhắc README và `SECURITY.md`, nên giữ chúng cập nhật.",
          },
        ],
      },
    },
    {
      title: "Ranh giới tin cậy cần nhớ",
      intro: "Bốn điều quyết định bạn có thể tin kết quả tới đâu.",
      points: [
        {
          t: "**Reviewer không phải người viết** — review cuối turn và khi commit là một Claude call riêng, context mới, chỉ được giao tìm lỗi.",
          why: "Reviewer bắt đầu từ diff và không gắn với cách làm ban đầu, nên không có chuyện instance vừa viết code tự chấm điểm mình (https://code.claude.com/docs/en/security-guidance#review-independence-and-limits). Lớp pattern thì hoàn toàn tất định, không có model. Mặc định cả hai review chạy trên model Opus; `SECURITY_REVIEW_MODEL` và `SG_AGENTIC_MODEL` đổi model cho từng lớp.",
        },
        {
          t: "**Phát hiện chỉ là chỉ dẫn** — security-guidance không chặn ghi hay commit; muốn chặn cứng thì cần hook hoặc check CI.",
          why: "Phát hiện tới Claude dưới dạng chỉ dẫn, Claude sửa trong hội thoại, và model review vẫn có thể bỏ sót. Tài liệu gợi ý ghép plugin với hook chặn sửa file được bảo vệ hoặc một check CI (https://code.claude.com/docs/en/security-guidance#add-guidance-for-the-model-backed-reviews). Cách viết hook chặn xem bài Hook: ép luật bằng code.",
        },
        {
          t: "**Quét không tất định** — hai lần quét cùng một code có thể ra phát hiện khác nhau, nên cần quét định kỳ.",
          why: "Tài liệu ghi rõ bản quét không tất định và khuyên quét đều đặn (https://code.claude.com/docs/en/claude-security#read-the-scan-results). Khi quét repo lớn thấy ít hơn mong đợi, tài liệu khuyên chọn effort `high`, quét thêm một lần, hoặc cả hai.",
        },
        {
          t: "**Bản quét chỉ đọc mã nguồn** — nó không thử site đang chạy, và chỉ nên quét code bạn sở hữu hoặc được phép kiểm thử.",
          why: "Cả hai plugin đọc source trong checkout, không phải service đã deploy (https://code.claude.com/docs/en/security-guidance#how-this-fits-with-other-security-tools). Thay đổi duy nhất bản quét để lại là thư mục báo cáo, có `.gitignore` riêng để `git add` không lỡ đưa vào commit. Một số công cụ đóng gói không đọc file đó, nên chuyển báo cáo ra ngoài trước khi đóng gói hay deploy.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Bật security-guidance cho cả team bằng `enabledPlugins` trong `.claude/settings.json`, rồi mỗi người cài một lần cho mỗi bản clone.",
      why: "Lệnh cài là `claude plugin install security-guidance@claude-plugins-official --scope project`; admin bật cho cả tổ chức qua managed settings (https://code.claude.com/docs/en/security-guidance#enable-for-your-team-in-local-sessions). Cơ chế scope và marketplace xem bài Plugin & marketplace.",
    },
    "Trước khi quét để lấy patch, commit hoặc `git stash -u` mọi thay đổi để patch áp sạch lên đúng commit đã quét.",
  ],
  cards: [
    ["Lớp nào của security-guidance không tốn usage, và vì sao?", "Lớp khớp pattern mỗi lần sửa file, vì nó chỉ so khớp chuỗi, không gọi model."],
    ["Vì sao chạy lệnh shell `claude-security` cần cẩn thận hơn quét trong session?", "Lệnh không nạp setting và hook trong `.claude/` của repo, nên deny rule ở đó không có tác dụng."],
    ["Ai áp patch của Claude Security?", "Bạn. Plugin chỉ ghi patch và note vào `patches/`; bạn đọc note rồi `git apply`, mỗi patch một PR."],
  ],
});
