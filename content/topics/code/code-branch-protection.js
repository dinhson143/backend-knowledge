BK.topic({
  id: "code-branch-protection",
  track: "code",
  section: "code-collab",
  title: "Branch Protection & Merge Queue",
  goal: "Đặt required check, required review và merge queue để nhánh chính luôn xanh khi CI dài",
  needs: ["code-commit-pr", "code-static-analysis"],
  tldr: {
    t: "**Branch protection** bắt PR qua required check và required review mới được merge. Nhiều PR, CI dài thì thêm **merge queue**: kiểm mỗi PR trên main mới nhất cộng các PR xếp trước.",
    why: "Mỗi PR chỉ được test trên base lúc nó chạy CI, nên hai PR cùng xanh vẫn có thể làm main đỏ khi gộp. GitLab ghi rõ merged results pipeline không tính các merge request khác merge cùng lúc (https://docs.gitlab.com/ci/pipelines/merge_trains/).",
  },
  story: {
    problem: "Hai PR cùng xanh, merge cách nhau vài phút, main đỏ vì PR này đổi chữ ký hàm mà PR kia vừa gọi.",
    idea: "Kiểm mỗi PR trên đúng trạng thái main sắp có rồi mới merge, lần lượt theo hàng đợi.",
    tradeoff: "PR chờ lâu hơn và CI chạy thêm; một check flaky trong hàng đợi đá PR đúng ra và làm các nhóm sau build lại.",
  },
  diagrams: [
    {
      src: "content/svg/code-branch-protection-merge-queue.svg",
      caption: "Merge queue với ba PR: mỗi nhánh tạm gộp main mới nhất với các PR xếp trước; #1 xanh vào main, #2 đỏ rời hàng, nhánh tạm của #3 được dựng lại không có #2 rồi mới merge.",
      source: "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue",
    },
  ],
  table: {
    head: ["Luật", "Chặn gì", "Lưu ý"],
    rows: [
      {
        cells: ["Required review", "Merge khi chưa đủ số approval yêu cầu.", "Bật thêm review của code owner cho vùng có chủ."],
        why: "Approval tính từ người có quyền write hoặc code owner được chỉ định (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Gán owner theo thư mục: xem Code ownership & CODEOWNERS.",
      },
      {
        cells: ["Dismiss stale approvals", "Thêm code chưa ai duyệt vào PR đã được approve.", "Mỗi lần push đổi diff thì phải xin duyệt lại."],
        why: "GitHub coi việc huỷ approval cũ là cách an toàn hơn để chống PR bị \"hijack\". Cách nhẹ hơn là `Require approval of the most recent reviewable push`: lần push cuối phải được người khác người push duyệt (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).",
      },
      {
        cells: ["Required status check", "Merge khi CI đỏ hoặc chưa báo kết quả.", "Trạng thái `skipped` và `neutral` cũng tính là qua."],
        why: "Check thành công là `success`, `skipped` hoặc `neutral`. Nếu một check và một commit status trùng tên mà tên đó là required thì cả hai phải qua (https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks).",
      },
      {
        cells: ["Require branches up to date", "PR xanh trên base cũ nhưng vỡ khi gộp với main mới.", "Main đổi thì mọi PR đang mở phải update và chạy lại CI."],
        why: "GitHub gọi đây là chế độ strict và ghi cái giá: cần nhiều build hơn. Chế độ loose ít build hơn nhưng check có thể đỏ sau khi merge (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).",
      },
      {
        cells: ["Chặn force push và xoá nhánh", "Viết lại lịch sử hoặc xoá mất nhánh chính.", "Linear history thêm chặn merge commit, chỉ cho squash hoặc rebase."],
        why: "Force push và xoá nhánh bị chặn mặc định trên nhánh được bảo vệ. Bật linear history thì repo phải cho phép squash merge hoặc rebase merge trước (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).",
      },
      {
        cells: ["Do not allow bypassing", "Admin merge thẳng, bỏ qua mọi luật trên.", "Không bật thì admin được miễn luật."],
        why: "Mặc định admin và người có quyền \"bypass branch protections\" không bị luật chặn; bật mục này thì luật áp cho cả họ (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).",
      },
    ],
  },
  sections: [
    {
      title: "Một PR đi qua merge queue",
      intro: "Năm bước từ lúc PR vào hàng tới lúc vào main; bước sau dùng nhánh tạm bước trước dựng ra.",
      flow: true,
      points: [
        {
          t: "**Vào hàng** — PR đã đủ review và qua check trên nhánh của nó thì được thêm vào queue.",
          why: "Người có quyền write thêm PR vào queue thay cho bấm merge (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Tác giả không phải tự update nhánh rồi chờ CI lại.",
        },
        {
          t: "**Dựng nhánh tạm** — gộp main mới nhất, các PR xếp trước và PR này thành một `merge_group`.",
          why: "Nhánh tạm có tiền tố `gh-readonly-queue/{base_branch}`; CI ngoài GitHub phải chạy khi nhánh có tiền tố này được push (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
        },
        {
          t: "**Chạy required check trên nhánh tạm** — workflow phải nghe sự kiện `merge_group`.",
          why: "`merge_group` tách khỏi `pull_request` và `push`; thiếu nó thì required check không bao giờ được báo và merge thất bại. `Build concurrency` giới hạn số `merge_group` chạy song song, từ 1 tới 100 (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
        },
        {
          t: "**Xanh thì merge** — PR vào main theo thứ tự vào hàng, chỉ khi required check của nhóm đã xanh.",
          why: "Queue merge theo first-in-first-out và luôn giữ required check thoả. Ví dụ của GitHub: `main/pr-2` chứa cả PR #1; khi cả `main/pr-1` và `main/pr-2` cùng xanh thì merge `main/pr-2`, đưa cả hai PR vào main (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue).",
        },
        {
          t: "**Đỏ thì loại, dựng lại** — PR lỗi rời hàng, nhánh tạm phía sau được tạo lại không có nó.",
          why: "PR bị loại khi check required đỏ, xung đột với base hoặc CI quá `Status check timeout`; timeline của PR ghi lý do (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue). Merge train của GitLab làm tương tự: huỷ pipeline phía sau rồi chạy lại không có MR lỗi (https://docs.gitlab.com/ci/pipelines/merge_trains/).",
        },
      ],
    },
    {
      title: "Up to date bắt buộc hay merge queue",
      table: {
        head: ["Cách", "Main có luôn xanh?", "Chi phí", "Hợp khi"],
        rows: [
          ["Loose (không bắt up to date)", "Không, PR có thể vỡ khi gộp với main mới.", "Ít build nhất.", "Repo ít PR, CI nhanh, chấp nhận sửa main sau."],
          ["Strict (bắt up to date)", "Có, PR được test trên main mới nhất.", "Main đổi là mọi PR mở phải update và chạy lại.", "Mỗi ngày ít PR."],
          {
            cells: ["Merge queue hoặc merge train", "Có, nhóm PR được test trước khi vào main.", "Thêm build trên nhánh tạm; PR chờ trong hàng.", "Nhiều PR mỗi ngày từ nhiều người."],
            why: "GitHub: merge queue cho cùng lợi ích với strict nhưng tác giả không phải tự update và chờ check, hữu ích khi nhánh có nhiều PR mỗi ngày (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). GitLab merge train mặc định chạy tối đa 20 pipeline song song, hàng chờ không giới hạn (https://docs.gitlab.com/ci/pipelines/merge_trains/).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Required check bị lọc theo `paths`** nằm Pending mãi và chặn PR không chạm các path đó.",
          why: "Workflow bị bỏ qua vì path, branch hay commit message thì check của nó ở Pending, PR hiện \"Waiting for status to be reported\". Job bị bỏ qua do điều kiện `if` thì báo Success (https://docs.github.com/en/pull-requests/how-tos/merge-and-close-pull-requests/troubleshooting-required-status-checks). Xem CI/CD an toàn (DevSecOps).",
        },
        {
          t: "**Check flaky trong queue** đá PR đúng ra khỏi hàng và làm các nhóm phía sau build lại.",
          why: "Queue loại PR ngay khi required check đỏ và tạo lại nhánh tạm phía sau, nên mỗi lần flaky tốn một PR và một vòng CI (suy luận từ cách queue xử lý check đỏ). Xem Test flaky: tìm gốc và xử lý.",
        },
        {
          t: "**Nhảy lên đầu hàng** làm mọi PR đang chạy trong queue build lại từ đầu.",
          why: "Đổi thứ tự làm gãy đồ thị commit nên mọi nhánh tạm phải dựng lại; dùng thường xuyên thì merge chậm đi (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/configuring-pull-request-merges/managing-a-merge-queue). Chỉ dành cho hotfix.",
        },
        {
          t: "**Ruleset** chồng được nhiều bộ luật lên một nhánh; luật trùng thì bản chặt nhất thắng.",
          why: "Một nhánh chỉ chịu một branch protection rule nhưng chịu được nhiều ruleset cùng lúc. Ai có quyền đọc repo cũng xem được ruleset đang bật, nên dev tự biết vì sao PR bị chặn (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).",
        },
      ],
    },
  ],
  tips: [
    { t: "CI 40 phút mà main hay đỏ: dùng merge queue, test nhóm PR trên main mới nhất, loại PR lỗi rồi dựng lại.", why: "Rút ngắn chính CI bằng shard và cache: xem CI nhanh: test sharding & remote cache." },
  ],
  cards: [
    ["Vì sao hai PR cùng xanh vẫn làm main đỏ?", "Mỗi PR chỉ được test trên base cũ; gộp cả hai mới lộ xung đột như PR này đổi hàm mà PR kia gọi."],
    ["Vì sao chọn merge queue thay vì \"Require branches up to date\"?", "Cả hai giữ main xanh, nhưng với queue tác giả không phải tự update nhánh và chờ CI lại mỗi lần main đổi."],
    ["Vì sao PR nằm trong queue mãi không merge?", "Thường do workflow chưa nghe sự kiện `merge_group`, nên required check không bao giờ được báo trên nhánh tạm."],
  ],
});
