BK.sim({
  id: "git-rebase-lease",
  title: "Rebase nhánh feature rồi đẩy bằng --force-with-lease",
  topics: ["code-git-history"],
  scenario: "Dev A rebase nhánh `feature` (D, E) lên `main` vừa có commit C, sửa conflict rồi ghi đè nhánh trên remote; so lúc không ai đẩy thêm với lúc Dev B vừa đẩy F.",
  context: "Rebase không dời commit cũ mà chép từng diff thành commit mới có SHA mới, gặp conflict thì dừng chờ sửa (https://git-scm.com/docs/git-rebase). Nhánh đã rebase không còn là hậu duệ của bản trên remote nên phải đẩy cưỡng bức. `--force-with-lease` chỉ ghi đè khi ref trên remote còn đúng giá trị remote-tracking của bạn, còn `--force` tắt mọi kiểm tra và có thể làm remote mất commit (https://git-scm.com/docs/git-push).",
  nodes: [
    { id: "da", x: 110, y: 70, label: "Dev A", s: "feature: D, E (từ B)" },
    { id: "db", x: 110, y: 230, label: "Dev B" },
    { id: "main", x: 430, y: 70, label: "origin/main", s: "A, B, C" },
    { id: "feat", x: 430, y: 230, label: "origin/feature", w: 150, s: "B, D, E" },
  ],
  links: [["da", "main"], ["da", "feat"], ["db", "feat"]],
  h: 300,
  variants: [
    {
      name: "Không ai đẩy thêm: lease hợp lệ",
      steps: [
        {
          note: "Dev A chạy `git fetch` và thấy `main` đã có commit C mà nhánh `feature` chưa có.",
          msgs: [["main", "da", "fetch: main = C", "ok"], ["feat", "da", "fetch: feature = E", "ok"]],
          set: { da: "remote-tracking: E" },
          detail: "Giá trị remote-tracking `origin/feature = E` chính là thứ `--force-with-lease` sẽ đem ra so lúc đẩy.",
        },
        {
          note: "`git rebase origin/main` áp D thành D' trên C, tới E thì gặp **conflict** và dừng lại.",
          set: { da: "D' xong · E conflict" },
          bad: ["da"],
          detail: "Git tìm common ancestor B, lấy diff của D và E, đặt nhánh về C rồi áp lần lượt (https://git-scm.com/book/en/v2/Git-Branching-Rebasing). `--abort` đưa HEAD về chỗ cũ trước rebase.",
        },
        {
          note: "Dev A sửa file, `git add`, rồi `git rebase --continue`: E thành E' và nhánh nằm thẳng trên C.",
          set: { da: "feature: C, D', E'" },
          good: ["da"],
          detail: "D' và E' có SHA mới, nên bản trên remote (D, E) không còn là tổ tiên của nhánh local và `git push` thường bị từ chối.",
        },
        {
          note: "`git push --force-with-lease` thành công vì `origin/feature` vẫn ở E như Dev A đã thấy.",
          msgs: [["da", "feat", "push --force-with-lease"], ["feat", "da", "cập nhật E → E'", "ok"]],
          set: { feat: "C, D', E'" },
          good: ["feat"],
          detail: "Một process chạy `git fetch` ngầm sẽ cập nhật remote-tracking và làm lease mất tác dụng; thêm `--force-if-includes` để Git từ chối khi chưa tích hợp phần remote mới (https://git-scm.com/docs/git-push).",
          lesson: "Rebase cho lịch sử thẳng, còn `--force-with-lease` biến việc ghi đè thành có điều kiện: remote phải còn đúng như lần cuối bạn thấy.",
        },
      ],
    },
    {
      name: "Dev B vừa đẩy F: lease bị từ chối",
      steps: [
        {
          note: "Dev A đã fetch thấy `origin/feature = E`, rebase xong thành D', E' trên C.",
          msgs: [["feat", "da", "fetch: feature = E", "ok"]],
          set: { da: "C, D', E' · lease = E" },
        },
        {
          note: "Trong lúc đó Dev B đẩy commit F lên `origin/feature`.",
          msgs: [["db", "feat", "push F", "ok"]],
          set: { db: "đã đẩy F", feat: "B, D, E, F" },
        },
        {
          note: "`git push --force-with-lease` của Dev A **thất bại** vì remote giờ ở F, không còn là E.",
          msgs: [["da", "feat", "push --force-with-lease"], ["feat", "da", "từ chối: ref đã đổi", "err"]],
          set: { feat: "giữ nguyên F" },
          good: ["feat"],
          bad: ["da"],
          detail: "Lease yêu cầu giá trị hiện tại trên remote bằng remote-tracking của Dev A, nên push không ghi gì (https://git-scm.com/docs/git-push). Dev A cần fetch, rebase thêm F rồi mới đẩy lại.",
        },
        {
          note: "Nếu Dev A đổi sang `git push --force`, remote bị ghi đè thành D', E' và **F biến mất**.",
          msgs: [["da", "feat", "push --force", "err"]],
          set: { feat: "C, D', E' (mất F)", db: "F mất khỏi remote" },
          bad: ["feat", "db"],
          detail: "`--force` tắt cả kiểm tra fast-forward lẫn kiểm tra lease, nên remote có thể mất commit (https://git-scm.com/docs/git-push). Pro Git khuyên không rebase commit đã đẩy mà người khác có thể đang dựa vào (https://git-scm.com/book/en/v2/Git-Branching-Rebasing).",
          lesson: "Ghi đè nhánh chung luôn dùng `--force-with-lease`: lệnh thất bại thay vì âm thầm xoá việc đồng đội vừa đẩy.",
        },
      ],
    },
  ],
});
