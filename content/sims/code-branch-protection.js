BK.sim({
  id: "code-branch-protection",
  title: "Merge queue: nhóm PR, PR đỏ bị loại và dựng lại",
  topics: ["code-branch-protection"],
  scenario: "Ba PR #1, #2, #3 cùng xanh trên nhánh riêng và lần lượt vào merge queue của `main`; xem queue dựng nhánh tạm, chờ CI và merge thế nào khi cả ba xanh và khi #2 đỏ.",
  context: "Mỗi PR được test trên một **nhánh tạm** gồm main mới nhất, các PR xếp trước và chính nó; nhánh tạm có tiền tố `gh-readonly-queue/main`, sơ đồ viết gọn là `main/pr-N`. CI chạy trên nhánh tạm qua sự kiện `merge_group`, và queue merge theo thứ tự vào hàng (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
  h: 320,
  nodes: [
    { id: "p1", x: 90, y: 45, label: "PR #1", w: 110, s: "xanh · đủ review" },
    { id: "p2", x: 90, y: 150, label: "PR #2", w: 110, s: "xanh · đủ review" },
    { id: "p3", x: 90, y: 255, label: "PR #3", w: 110, s: "xanh · đủ review" },
    { id: "q", x: 360, y: 150, label: "Merge queue", w: 150, s: "trống" },
    { id: "ci", x: 650, y: 45, label: "CI", w: 140, s: "rảnh" },
    { id: "main", x: 650, y: 255, label: "main", w: 140, s: "commit M" },
  ],
  variants: [
    {
      name: "Cả ba PR xanh",
      steps: [
        {
          note: "Ba PR lần lượt được thêm vào queue: **#1 trước, rồi #2, rồi #3**.",
          msgs: [{ par: [["p1", "q", "vào hàng"], ["p2", "q", "vào hàng"], ["p3", "q", "vào hàng"]] }],
          set: { q: "#1 → #2 → #3", p1: "trong queue", p2: "trong queue", p3: "trong queue" },
          detail: "Khi PR đã qua mọi check bắt buộc, người có quyền write thêm nó vào queue thay cho bấm merge. Tác giả không phải tự update nhánh theo main rồi chờ CI lại mỗi khi main đổi (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).",
        },
        {
          note: "Queue dựng ba **nhánh tạm** chồng lên nhau: mỗi nhánh chứa cả các PR xếp trước.",
          set: { q: "pr-1 · pr-2 · pr-3" },
          detail: "`main/pr-1` = M + #1; `main/pr-2` = M + #1 + #2; `main/pr-3` = M + #1 + #2 + #3. Nhờ vậy #2 được test đúng trên trạng thái main sẽ có sau khi #1 vào, chứ không phải trên M cũ (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
        },
        {
          note: "Queue gửi ba sự kiện `merge_group`, CI chạy **ba build song song**.",
          msgs: [{ par: [["q", "ci", "merge_group pr-1"], ["q", "ci", "merge_group pr-2"], ["q", "ci", "merge_group pr-3"]] }],
          set: { ci: "pr-1 · pr-2 · pr-3 đang chạy" },
          detail: "Workflow GitHub Actions **phải** nghe sự kiện `merge_group`; chỉ nghe `pull_request` thì required check không bao giờ được báo trên nhánh tạm và merge thất bại. `Build concurrency` giới hạn số `merge_group` gửi đi cùng lúc, từ 1 tới 100 (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
        },
        {
          note: "pr-2 và pr-3 xanh trước, pr-1 **vẫn đang chạy**: queue chưa merge gì.",
          msgs: [{ par: [["ci", "q", "pr-2 xanh", "ok"], ["ci", "q", "pr-3 xanh", "ok"]] }],
          set: { ci: "pr-1 đang chạy", q: "chờ pr-1" },
          detail: "Kết quả CI về không theo thứ tự, nhưng queue merge theo thứ tự vào hàng. Khi bật `Only merge non-failing pull requests`, PR chỉ được merge khi required check của chính nó và của các nhóm phía trước đều xanh; tắt tuỳ chọn này thì PR đỏ vẫn được gộp vào nhóm, miễn là PR cuối nhóm xanh. Ví dụ của GitHub: `main/pr-2` chỉ được merge khi cả `main/pr-1` và `main/pr-2` cùng qua CI.",
        },
        {
          note: "pr-1 xanh: queue đưa `main/pr-3` vào main, **cả ba PR** vào cùng lúc theo thứ tự #1, #2, #3.",
          msgs: [["ci", "q", "pr-1 xanh", "ok"], ["q", "main", "merge main/pr-3", "ok"]],
          set: { ci: "rảnh", q: "trống", main: "M + #1 + #2 + #3", p1: "đã merge", p2: "đã merge", p3: "đã merge" },
          good: ["main"],
          detail: "Ví dụ của GitHub chỉ có hai PR: khi `main/pr-1` và `main/pr-2` cùng xanh, queue merge `main/pr-2` và cả hai PR vào main (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue). Sơ đồ áp dụng cùng quy tắc đó cho ba PR: `main/pr-3` đã chứa #1 và #2, nên merge nó là đưa cả ba PR vào main. Commit main mới chính là commit đã chạy CI xanh, nên main không đỏ vì hai PR xung đột nhau.",
          lesson: "Merge queue test mỗi PR trên main mới nhất cộng các PR xếp trước, rồi merge theo thứ tự vào hàng: thứ vào main đúng là thứ đã được CI kiểm.",
        },
      ],
    },
    {
      name: "PR #2 đỏ",
      steps: [
        {
          note: "#1, #2, #3 vào queue; queue dựng `main/pr-1`, `main/pr-2`, `main/pr-3` chồng lên nhau.",
          msgs: [{ par: [["p1", "q", "vào hàng"], ["p2", "q", "vào hàng"], ["p3", "q", "vào hàng"]] }],
          set: { q: "pr-1 · pr-2 · pr-3", p1: "trong queue", p2: "trong queue", p3: "trong queue" },
          detail: "`main/pr-2` = M + #1 + #2 và `main/pr-3` = M + #1 + #2 + #3. Nhánh nào nằm sau #2 cũng mang theo code của #2.",
        },
        {
          note: "Queue gửi `merge_group` cho cả ba nhánh, CI chạy song song.",
          msgs: [{ par: [["q", "ci", "merge_group pr-1"], ["q", "ci", "merge_group pr-2"], ["q", "ci", "merge_group pr-3"]] }],
          set: { ci: "pr-1 · pr-2 · pr-3 đang chạy" },
          detail: "Chạy song song giúp queue không phải chờ từng PR một. Cái giá là nếu một PR phía trước đỏ thì build của các nhánh phía sau thành vô ích.",
        },
        {
          note: "pr-1 xanh, nhưng **pr-2 đỏ**: #2 hỏng khi gộp với #1, dù trên nhánh riêng vẫn xanh.",
          msgs: [["ci", "q", "pr-1 xanh", "ok"], ["ci", "q", "pr-2 đỏ", "err"]],
          set: { ci: "pr-3 đang chạy", q: "pr-2 đỏ" },
          bad: ["p2"],
          detail: "Ví dụ: #1 đổi chữ ký một hàm mà #2 vừa thêm lời gọi. Mỗi PR chỉ được test trên base cũ nên không lộ lỗi; nhánh tạm gộp cả hai mới lộ.",
        },
        {
          note: "#1 vào main; queue **loại #2** khỏi hàng và bỏ `main/pr-3` cũ vì nó chứa #2.",
          msgs: [["q", "main", "merge main/pr-1", "ok"], ["q", "p2", "loại khỏi queue", "err"]],
          set: { main: "M + #1", p1: "đã merge", p2: "bị loại · xem timeline", q: "bỏ pr-3 cũ" },
          bad: ["p2"],
          detail: "Ví dụ của GitHub chỉ có PR đầu hàng đỏ; bước này suy ra từ cùng quy tắc khi PR đỏ nằm giữa hàng: #1 đã xanh nên vẫn vào main, còn `main/pr-3` cũ vô nghĩa vì nó test cả code của #2. PR bị loại khi CI báo test đỏ, khi chờ kết quả CI quá `Status check timeout`, khi người dùng gỡ nó khỏi queue, hoặc khi vướng branch protection mà queue không tự xử lý được; timeline của PR ghi lý do (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
        },
        {
          note: "Queue **dựng lại** `main/pr-3` = M + #1 + #3 và gửi `merge_group` mới.",
          msgs: [["q", "ci", "merge_group pr-3 mới"]],
          set: { q: "pr-3 = M + #1 + #3", ci: "pr-3 mới đang chạy" },
          detail: "GitHub tạo lại nhánh tạm phía sau không có PR lỗi. Merge train của GitLab làm tương tự: huỷ pipeline của các MR xếp sau rồi chạy pipeline mới cho chúng (https://docs.gitlab.com/ci/pipelines/merge_trains/). #3 phải chờ thêm một vòng CI dù code của nó không sai.",
        },
        {
          note: "pr-3 mới xanh: #3 vào main; main = M + #1 + #3, **chưa bao giờ đỏ**.",
          msgs: [["ci", "q", "pr-3 xanh", "ok"], ["q", "main", "merge main/pr-3", "ok"]],
          set: { ci: "rảnh", q: "trống", main: "M + #1 + #3", p3: "đã merge" },
          good: ["main"],
          detail: "Tác giả #2 sửa lỗi trên nhánh của mình rồi xếp hàng lại. Nếu lỗi của #2 là test flaky thì #2 bị loại oan và #3 tốn một vòng CI: check flaky trong queue rất đắt.",
          lesson: "PR đỏ trong queue bị loại, mọi nhánh tạm phía sau được dựng lại không có nó; main chỉ nhận commit đã xanh, đổi lại các PR sau phải chạy CI thêm một vòng.",
        },
      ],
    },
  ],
});
