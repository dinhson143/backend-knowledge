BK.topic({
  id: "code-git-history",
  track: "code",
  section: "code-collab",
  title: "Git: merge, rebase và squash",
  goal: "Chọn merge, rebase hay squash và sửa lịch sử nhánh mà không xoá việc của người khác",
  needs: ["code-commit-pr"],
  tldr: {
    t: "**Merge** giữ lịch sử thật và thêm merge commit; **rebase** chép commit lên base mới thành lịch sử thẳng; **squash** gộp cả nhánh thành một commit. Luật vàng: không rebase commit đã chia sẻ.",
    why: "Pro Git: \"Do not rebase commits that exist outside your repository and that people may have based work on.\" Sách kết luận: rebase việc local trước khi push, không rebase thứ đã push (https://git-scm.com/book/en/v2/Git-Branching-Rebasing).",
  },
  story: {
    problem: "Một người rebase nhánh chung rồi `push --force`; commit đồng đội vừa đẩy lên biến mất khỏi remote.",
    idea: "Chỉ rebase commit chưa ai dựa vào; cần ghi đè thì dùng `--force-with-lease`, lỡ tay thì lấy lại qua reflog.",
    tradeoff: "Lịch sử thẳng dễ đọc nhưng mọi commit được chép có SHA mới; ai đã lấy bản cũ phải rebase theo.",
  },
  diagrams: [
    {
      src: "content/svg/code-git-history-merge-methods.svg",
      caption: "Nhánh feature D, E gộp vào main theo bốn cách (merge commit, fast-forward khi main chưa có C, rebase rồi merge, squash) và lịch sử mỗi cách để lại.",
      source: "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github",
    },
    {
      src: "content/svg/code-git-history-rebase-steps.svg",
      caption: "Bốn bước rebase feature lên main: tìm ancestor B, lưu diff của D và E, đặt nhánh về C, áp lại thành D′ và E′ có SHA mới.",
      source: "https://git-scm.com/book/en/v2/Git-Branching-Rebasing",
    },
  ],
  table: {
    head: ["Cách gộp", "Lịch sử sau khi gộp", "Mất gì", "Hợp khi"],
    rows: [
      {
        cells: ["Merge commit (`--no-ff`)", "Giữ mọi commit, thêm một merge commit có hai parent.", "Lịch sử rẽ nhánh, khó đọc theo một đường.", "Muốn giữ dấu vết nhánh và thời điểm gộp."],
        why: "Merge commit ghi kết quả cùng tên hai parent. `--no-ff` luôn tạo merge commit kể cả khi fast-forward được (https://git-scm.com/docs/git-merge). Nút merge mặc định của GitHub dùng `--no-ff` (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github).",
      },
      {
        cells: ["Fast-forward", "Chỉ dời con trỏ nhánh đích, không tạo commit mới.", "Không còn dấu vết là đã có nhánh.", "Nhánh đích chưa có commit mới từ lúc tách nhánh."],
        why: "Fast-forward chỉ cập nhật con trỏ nhánh, được khi lịch sử gộp vào là hậu duệ của lịch sử hiện tại. `--ff-only` từ chối gộp và thoát mã khác 0 nếu không fast-forward được (https://git-scm.com/docs/git-merge).",
      },
      {
        cells: ["Rebase rồi merge", "Từng commit được chép lên đầu nhánh đích, lịch sử thẳng.", "SHA gốc của các commit trên nhánh.", "Mỗi commit trong PR là một bước có nghĩa riêng."],
        why: "GitHub luôn ghi lại commit khi rebase and merge, nên cập nhật committer và tạo SHA mới. Commit vốn rỗng bị bỏ, và commit mới không được xác minh chữ ký (GitHub không có khoá riêng của người viết) (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github).",
      },
      {
        cells: ["Squash", "Cả nhánh thành một commit trên nhánh đích.", "Commit trung gian, SHA, thời điểm và tác giả gốc.", "PR là một thay đổi logic."],
        why: "`git merge --squash` dựng working tree như đã merge nhưng không commit và không ghi `MERGE_HEAD`; commit sau đó là commit thường (https://git-scm.com/docs/git-merge). GitHub ghi rằng squash làm mất timestamp và tác giả gốc (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github).",
      },
    ],
  },
  sections: [
    {
      title: "Rebase làm gì bên trong",
      intro: "Rebase không di chuyển commit cũ mà tạo commit mới qua bốn bước. Hiểu bốn bước này thì hiểu vì sao SHA đổi.",
      flow: true,
      points: [
        "**Tìm common ancestor** của nhánh đang đứng và nhánh đích.",
        "**Lấy diff của từng commit** trên nhánh đang đứng kể từ ancestor, lưu tạm.",
        "**Đặt nhánh đang đứng** về đúng commit đầu của nhánh đích.",
        {
          t: "**Áp lần lượt từng diff** thành commit mới; gặp conflict thì dừng chờ bạn sửa.",
          why: "Sửa xong chạy `git rebase --continue`; `--skip` bỏ commit đang áp; `--abort` đưa HEAD về chỗ cũ trước rebase (https://git-scm.com/docs/git-rebase). Bốn bước này lấy từ Pro Git (https://git-scm.com/book/en/v2/Git-Branching-Rebasing).",
        },
      ],
    },
    {
      title: "Dọn nhánh trước khi mở PR",
      flow: true,
      points: [
        {
          t: "**Sửa commit cũ** bằng `git commit --fixup=<commit>` thay vì thêm commit \"fix typo\".",
          why: "Commit tạo ra có tiêu đề bắt đầu bằng `fixup! ` kèm tiêu đề commit đích. Tài liệu git khuyên tạo commit đánh dấu bằng `--fixup` hoặc `--squash` của `git commit` (https://git-scm.com/docs/git-rebase).",
        },
        {
          t: "**Gộp tự động**: `git rebase -i --autosquash origin/main` dời mỗi commit `fixup!` về sau commit đích và gộp vào.",
          why: "Trong todo list, `pick` của commit `fixup!` đổi thành `fixup` và commit được dời ngay sau commit nó sửa. Đặt `rebase.autoSquash=true` để bật mặc định cho rebase interactive (https://git-scm.com/docs/git-rebase).",
        },
        {
          t: "**Kiểm từng commit**: thêm `--exec \"<lệnh test>\"` để chạy test sau mỗi commit được chép.",
          why: "Tài liệu `git rebase` có ví dụ `git rebase -i --exec \"make test\"`. Mỗi commit qua test thì `git bisect` sau này không dừng ở commit hỏng giữa chừng (https://git-scm.com/docs/git-rebase).",
        },
        {
          t: "**Đẩy bằng `git push --force-with-lease`**: chỉ ghi đè khi nhánh trên remote vẫn ở commit bạn đã thấy.",
          why: "`--force` mù sẽ xoá commit người khác vừa đẩy. Tiến trình chạy `git fetch` ngầm làm lease mất tác dụng; thêm `--force-if-includes` để Git từ chối nếu chưa tích hợp phần remote mới (https://git-scm.com/docs/git-push).",
        },
      ],
      code: {
        lang: "bash",
        lines: [
          "git switch -c feature main",
          "# ... commit \"Thêm hàm total\", commit \"Gọi total từ main\"",
          ["git commit -am \"fixup! Thêm hàm total\"", "Sửa lỗi của commit đầu, đánh dấu để gộp."],
          ["GIT_SEQUENCE_EDITOR=: git rebase -i --autosquash main", "`:` nhận todo list tự sinh, không mở editor."],
          ["git log --oneline main..feature", "Còn hai commit; bản sửa đã nằm trong \"Thêm hàm total\"."],
          ["git reset --hard \"feature@{1}\"", "Hoàn tác: quay về đầu nhánh trước rebase."],
        ],
      },
    },
    {
      title: "Bẫy và cách cứu",
      points: [
        {
          t: "**Nhánh nền bị rebase**: người khác viết lại nhánh bạn dựa vào thì cập nhật bằng `git pull --rebase`.",
          why: "Pull merge thường tạo merge commit chứa cả bản cũ lẫn bản mới của cùng thay đổi. Rebase dùng patch-id (checksum theo nội dung patch) để chỉ chép commit của riêng bạn; `pull.rebase=true` đặt làm mặc định (https://git-scm.com/book/en/v2/Git-Branching-Rebasing).",
        },
        {
          t: "**Lỡ rebase sai**: reflog còn giữ đầu nhánh cũ, `git reset --hard <nhánh>@{1}` quay lại.",
          why: "Reflog ghi lại mỗi lần đầu nhánh đổi trong repo local; ngay sau rebase, trước khi nhánh đổi tiếp, đầu nhánh cũ là `@{1}` (https://git-scm.com/docs/git-rebase). Mục reflog không còn với tới được mặc định hết hạn sau 30 ngày (https://git-scm.com/docs/git-gc).",
        },
        {
          t: "**Sửa cùng một conflict nhiều lần**: bật `rerere.enabled` để Git nhớ và tự áp cách sửa cũ.",
          why: "rerere ghi lại kết quả conflict và cách bạn sửa tay, lần sau gặp conflict giống thế thì áp lại (https://git-scm.com/docs/git-rerere).",
        },
        {
          t: "**Nhánh chồng lên nhánh**: `git rebase --update-refs` dời luôn các nhánh trỏ vào commit đang chép.",
          why: "Không có tuỳ chọn này thì nhánh con vẫn trỏ vào commit cũ. Nhánh đang checkout ở worktree khác không được cập nhật (https://git-scm.com/docs/git-rebase).",
        },
        {
          t: "**Làm tiếp trên nhánh đã squash merge** thì PR mới hiện lại các commit đã gộp.",
          why: "Nhánh đích chỉ có commit squash mới, không có commit gốc, nên Git coi chúng chưa được gộp. GitHub cảnh báo có thể phải sửa cùng conflict nhiều lần (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/about-merge-methods-on-github).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Giữ nhánh sống ngắn và merge vào trunk ít nhất mỗi ngày; nhánh ngắn thì rebase ít conflict.",
      why: "DORA khuyên nhánh trong trunk-based development thường chỉ sống vài giờ và có tối đa ba nhánh đang hoạt động (https://dora.dev/capabilities/trunk-based-development/). Cần vá bản đã phát hành thì xem Release branch, cherry-pick, backport.",
    },
  ],
  cards: [
    ["Khi nào không được rebase?", "Khi commit đã đẩy lên remote và người khác có thể đã làm tiếp trên đó; rebase tạo SHA mới làm lịch sử của họ lệch."],
    ["`--force-with-lease` khác `--force` thế nào?", "Chỉ ghi đè khi nhánh trên remote còn ở commit bạn đã thấy; ai vừa đẩy thêm thì lệnh thất bại thay vì xoá việc của họ."],
    ["Rebase xong mới thấy sai, lấy lại bản cũ thế nào?", "Tra `git reflog`; đầu nhánh trước rebase là `<nhánh>@{1}`, chạy `git reset --hard` về đó."],
  ],
});
