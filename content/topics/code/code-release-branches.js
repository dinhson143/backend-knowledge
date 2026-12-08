BK.topic({
  id: "code-release-branches",
  track: "code",
  section: "code-collab",
  title: "Release branch, cherry-pick, backport",
  goal: "Vá lỗi cho bản đã phát hành bằng release branch và cherry-pick mà không mất bản sửa",
  needs: ["code-git-history"],
  tldr: {
    t: "Release branch giữ bản đã phát hành để vá lỗi mà không kéo theo tính năng mới. Sửa **trên trunk trước**, rồi **cherry-pick** sang release branch; việc này gọi là backport.",
    why: "Trunk Based Development khuyên không sửa trên release branch rồi mới cherry-pick về trunk: vội thì dễ quên bước đưa về, và bản sau có lại đúng lỗi đó. Release branch cũng không merge ngược về trunk (https://trunkbaseddevelopment.com/branch-for-release/).",
  },
  story: {
    problem: "Hotfix sửa thẳng trên release branch rồi quên đưa về trunk; bản phát hành sau có lại đúng lỗi cũ.",
    idea: "Sửa và test trên trunk, rồi cherry-pick bản sửa sang từng release branch còn hỗ trợ.",
    tradeoff: "Mỗi release branch còn hỗ trợ là thêm một lượt cherry-pick, giải conflict và chạy CI.",
  },
  diagrams: [
    {
      src: "content/svg/code-release-branches-backport.svg",
      caption: "Backport một bản sửa: commit F nằm trên main trước, được cherry-pick -x sang release-1.0 thành commit mới, qua CI của nhánh đó rồi gắn tag v1.0.1; release branch không merge ngược về main.",
      source: "https://trunkbaseddevelopment.com/branch-for-release/",
    },
  ],
  table: {
    head: ["Cách tổ chức nhánh", "Sửa lỗi bản đang chạy", "Hợp khi"],
    rows: [
      {
        cells: ["Release từ trunk, không nhánh", "Sửa trên trunk rồi phát hành bản mới (roll forward).", "Continuous delivery, chỉ một bản đang chạy."],
        why: "Một số đội release từ tag trên trunk và chỉ tạo nhánh từ tag đó khi cần vá; đội continuous delivery thường bỏ hẳn release branch (https://trunkbaseddevelopment.com/branch-for-release/).",
      },
      {
        cells: ["Trunk cộng release branch ngắn", "Sửa trên trunk, cherry-pick sang release branch.", "Cần giữ bản đã cắt ổn định trong khi trunk vẫn nhận code."],
        why: "Dev vẫn commit vào trunk như thường, không đóng băng; dev nói chung không commit vào release branch. Nhánh bị xoá một thời gian sau khi bản đó thôi chạy (https://trunkbaseddevelopment.com/branch-for-release/).",
      },
      {
        cells: ["Nhiều nhánh bảo trì", "Backport sang từng nhánh của bản còn hỗ trợ.", "Phần mềm có version mà người dùng tự chọn lúc nâng cấp."],
        why: "Kubernetes giữ release branch cho ba minor release gần nhất, mỗi bản có khoảng 1 năm patch support (https://kubernetes.io/releases/). Càng nhiều nhánh còn hỗ trợ thì mỗi bản sửa càng nhiều lượt backport.",
      },
      {
        cells: ["GitFlow", "Nhánh `hotfix-*` tách từ `master`, merge về cả `master` và `develop`.", "Phần mềm đánh version rõ ràng, cần nhiều bản song song."],
        why: "Tác giả GitFlow ghi thêm năm 2020: đội làm continuous delivery nên dùng luồng đơn giản hơn; GitFlow hợp với phần mềm có version rõ ràng (https://nvie.com/posts/a-successful-git-branching-model/).",
      },
    ],
  },
  sections: [
    {
      title: "Backport một bản sửa",
      flow: true,
      points: [
        {
          t: "**Tái hiện và sửa trên trunk** kèm test, chờ CI của trunk qua.",
          why: "Bản sửa nằm trên trunk trước nên mọi bản phát hành sau đều có nó. Chỉ khi lỗi không tái hiện được trên trunk mới sửa trên release branch trước, và chấp nhận rủi ro regression (https://trunkbaseddevelopment.com/branch-for-release/).",
        },
        {
          t: "**Quyết định có backport không** theo tiêu chí viết sẵn, không theo ai hỏi to nhất.",
          why: "Kubernetes chỉ backport bản sửa bảo mật, regression, lỗi nghiêm trọng như mất dữ liệu hay crash, và test sửa flaky. Patch release phải an toàn để dùng, với rủi ro regression tối thiểu (https://github.com/kubernetes/community/blob/master/contributors/devel/sig-release/cherry-picks.md).",
        },
        {
          t: "**Cherry-pick với `-x`** sang từng release branch còn hỗ trợ, mỗi nhánh một PR.",
          why: "`-x` thêm dòng \"(cherry picked from commit …)\" vào message; tài liệu git khuyên dùng khi cherry-pick giữa hai nhánh công khai như backport, và dòng này chỉ thêm khi không có conflict (https://git-scm.com/docs/git-cherry-pick).",
        },
        {
          t: "**Chạy CI của release branch** rồi phát hành bản patch.",
          why: "Code nền của release branch khác trunk nên bản sửa qua CI trunk vẫn có thể hỏng ở đây (https://trunkbaseddevelopment.com/branch-for-release/). SemVer tăng PATCH cho bản sửa lỗi tương thích ngược (https://semver.org/). Changelog và lộ trình bỏ API: xem Library Release & Deprecation.",
        },
        {
          t: "**Gắn tag rồi mới xoá nhánh** khi bản đó thôi chạy trên production.",
          why: "Commit không còn ref nào trỏ tới sẽ bị Git dọn, nên tag giữ lại đúng bản đã phát hành. Xoá nhánh vô hại vì tạo lại được từ tag (https://trunkbaseddevelopment.com/branch-for-release/).",
        },
      ],
    },
    {
      title: "Cherry-pick: lệnh và bẫy",
      points: [
        {
          t: "**Kiểm đã backport chưa** bằng `git cherry -v <release> <trunk>`: dấu `-` là đã có, `+` là chưa.",
          why: "`git cherry` so commit theo diff sau khi bỏ khoảng trắng và số dòng, không theo SHA. Vì vậy nó nhận ra commit đã được chép sang bằng cherry-pick, `git am` hay rebase (https://git-scm.com/docs/git-cherry).",
        },
        {
          t: "**Cherry-pick merge commit** phải thêm `-m <số parent>` để chọn nhánh chính.",
          why: "Merge commit có hai parent nên Git không biết diff tính theo phía nào; `-m 1` lấy parent đầu làm mainline (https://git-scm.com/docs/git-cherry-pick).",
        },
        {
          t: "**Gặp conflict**: sửa xong chạy `--continue`, bỏ commit đang áp bằng `--skip`, huỷ cả lượt bằng `--abort`.",
          why: "`--abort` đưa nhánh về trạng thái trước khi bắt đầu chuỗi cherry-pick. Commit thành rỗng vì nhánh đã có thay đổi đó thì lệnh dừng lại theo mặc định `--empty=stop` (https://git-scm.com/docs/git-cherry-pick).",
        },
        {
          t: "**Git project làm ngược lại**: sửa ở nhánh cũ nhất cần bản sửa, rồi merge dần lên nhánh mới hơn.",
          why: "gitworkflows gọi đây là luật \"merge upwards\": commit bản sửa vào nhánh còn hỗ trợ cũ nhất cần nó, rồi định kỳ merge các nhánh tích hợp lên nhau. Cách này hợp khi các nhánh nối tiếp nhau như `maint`, `master` (https://git-scm.com/docs/gitworkflows).",
        },
      ],
      code: {
        lang: "bash",
        lines: [
          "git init -q -b main demo && cd demo",
          ["git commit -q --allow-empty -m \"Bản 1.0\" && git tag v1.0", "Cần sẵn `user.name`, `user.email`."],
          ["git switch -q -c release-1.0 v1.0 && git switch -q main", "Cắt release branch từ tag."],
          ["echo fix > fix.txt && git add fix.txt && git commit -q -m \"Sửa lỗi tính tổng\"", "Sửa trên trunk trước."],
          ["git switch -q release-1.0 && git cherry-pick -x main", "Backport commit mới nhất của `main`."],
          ["git log -1 --format=%B", "Message có thêm dòng \"(cherry picked from commit …)\"."],
          ["git cherry -v release-1.0 main", "In \"- <sha> Sửa lỗi tính tổng\": đã có ở release."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi về hotfix: sửa trên trunk kèm test, cherry-pick `-x` sang release branch, chạy CI nhánh đó, phát bản patch.",
  ],
  cards: [
    ["Vì sao sửa trên trunk trước rồi mới cherry-pick sang release branch?", "Sửa trên release rồi quên đưa về trunk thì bản sau có lại lỗi đó; sửa trên trunk trước thì không có bước nào để quên."],
    ["`git cherry-pick -x` thêm gì, dùng khi nào?", "Thêm dòng \"(cherry picked from commit …)\" vào message; dùng khi chép giữa hai nhánh công khai như backport."],
    ["Làm sao biết một bản sửa đã được backport chưa?", "Chạy `git cherry -v <release> <trunk>`: dấu `-` là release đã có bản tương đương theo diff, `+` là chưa."],
  ],
});
