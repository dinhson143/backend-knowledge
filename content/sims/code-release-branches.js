BK.sim({
  id: "code-release-branches",
  title: "Backport: sửa trên trunk rồi cherry-pick hay sửa trên release",
  topics: ["code-release-branches"],
  scenario: "Một lỗi được báo trên bản v1.0.0 đang chạy production; đội cần phát bản vá mà bản phát hành sau không có lại lỗi đó.",
  context: "`main` là trunk, nơi mọi tính năng mới đi vào; **release branch** giữ code của một bản đã phát hành để vá lỗi. Release branch không bao giờ merge ngược về trunk, nên bản sửa chỉ có trên trunk khi có người tự đưa nó về (https://trunkbaseddevelopment.com/branch-for-release/).",
  h: 310,
  variants: [
    {
      name: "Sửa trên release, quên trunk",
      nodes: [
        { id: "main", x: 100, y: 150, label: "main (trunk)", s: "có lỗi" },
        { id: "r10", x: 420, y: 60, label: "release-1.0", w: 150, s: "v1.0.0 · có lỗi" },
        { id: "r11", x: 420, y: 240, label: "release-1.1", w: 150, s: "chưa cắt" },
        { id: "dev", x: 720, y: 150, label: "Developer" },
      ],
      steps: [
        {
          note: "Lỗi gấp trên production; dev sửa **thẳng trên release-1.0** bằng commit F.",
          msgs: [["dev", "r10", "commit F (hotfix)"]],
          set: { r10: "có F · chờ CI" },
          detail: "Sửa nhanh lúc nửa đêm trên nhánh đang chạy production là đường tắt hấp dẫn: code ở đây đúng là code đang lỗi. Trunk Based Development khuyên không làm vậy rồi trông vào việc cherry-pick ngược về trunk sau (https://trunkbaseddevelopment.com/branch-for-release/).",
        },
        {
          note: "CI của release-1.0 qua, gắn tag **v1.0.1** và deploy; production hết lỗi.",
          set: { r10: "CI xanh · tag v1.0.1" },
          good: ["r10"],
          detail: "Nhìn từ production thì mọi thứ ổn. Vấn đề nằm ở chỗ khác: bản sửa F hiện chỉ tồn tại trên release-1.0.",
        },
        {
          note: "Dev định \"mai cherry-pick F về main\" rồi **quên**; main vẫn thiếu F.",
          set: { main: "vẫn có lỗi · thiếu F" },
          bad: ["main"],
          detail: "Không có bước tự động nào đưa F về, vì release branch không merge ngược về trunk. `git cherry -v main release-1.0` sẽ in `+ F` (main chưa có bản tương đương), nhưng chỉ khi có người nhớ chạy nó (https://git-scm.com/docs/git-cherry).",
        },
        {
          note: "Trunk nhận thêm tính năng; vài tuần sau, **release-1.1 được cắt từ main**.",
          msgs: [["dev", "main", "commit tính năng mới"], ["main", "r11", "cắt nhánh", "warn"]],
          set: { main: "tính năng mới · thiếu F", r11: "cắt từ main · thiếu F" },
          detail: "Release branch mới lấy code từ trunk, nên nó thừa hưởng mọi thứ trunk có và cả thứ trunk thiếu. F không có trên main thì cũng không có trên release-1.1.",
        },
        {
          note: "Phát hành **v1.1.0**: lỗi đã vá ở v1.0.1 quay lại production.",
          set: { r11: "v1.1.0 · lỗi quay lại" },
          bad: ["r11"],
          detail: "Đây đúng là rủi ro tài liệu nêu: quên đưa bản sửa về trunk nghĩa là production gặp regression vài tuần sau. Người dùng nâng cấp lên bản mới lại gặp lỗi cũ (https://trunkbaseddevelopment.com/branch-for-release/).",
          lesson: "Sửa trên release branch tạo ra một bước \"nhớ đưa về trunk\" mà không gì nhắc; quên bước đó thì bản phát hành sau có lại đúng lỗi cũ.",
        },
      ],
    },
    {
      name: "Sửa trên trunk, cherry-pick -x",
      nodes: [
        { id: "main", x: 100, y: 150, label: "main (trunk)", s: "có lỗi" },
        { id: "r10", x: 420, y: 60, label: "release-1.0", w: 150, s: "v1.0.0 · có lỗi" },
        { id: "r11", x: 420, y: 240, label: "release-1.1", w: 150, s: "v1.1.0 · có lỗi" },
        { id: "dev", x: 720, y: 150, label: "Developer" },
      ],
      steps: [
        {
          note: "Dev tái hiện lỗi và **sửa trên main** bằng commit F kèm test; CI của main qua.",
          msgs: [["dev", "main", "commit F + test"], ["main", "dev", "CI xanh", "ok"]],
          set: { main: "có F · CI xanh" },
          good: ["main"],
          detail: "Sửa trên trunk trước thì bản phát hành sau, vốn cắt từ trunk, chắc chắn có F: không còn bước \"nhớ đưa về\" nào để quên. Chỉ khi lỗi không tái hiện được trên trunk mới sửa trên release branch trước (https://trunkbaseddevelopment.com/branch-for-release/).",
        },
        {
          note: "`git cherry-pick -x F` sang **release-1.1**, áp sạch; CI nhánh qua, tag **v1.1.1**.",
          msgs: [["main", "r11", "cherry-pick -x F"]],
          set: { r11: "F' · CI xanh · v1.1.1" },
          good: ["r11"],
          detail: "Cherry-pick tạo commit mới F' có cùng thay đổi với F nhưng SHA khác. `-x` thêm dòng \"(cherry picked from commit …)\" vào message; tài liệu git khuyên dùng khi backport giữa hai nhánh công khai (https://git-scm.com/docs/git-cherry-pick).",
        },
        {
          note: "Cherry-pick F sang **release-1.0** gặp **conflict**: code nền ở đây đã khác main.",
          msgs: [["main", "r10", "cherry-pick -x F", "warn"]],
          set: { r10: "conflict · dừng giữa chừng" },
          bad: ["r10"],
          detail: "Git dừng lại: HEAD giữ ở commit cuối thành công, `CHERRY_PICK_HEAD` trỏ tới F, file conflict có dấu `<<<<<<<` và `>>>>>>>`. Phần áp sạch đã nằm sẵn trong index (https://git-scm.com/docs/git-cherry-pick).",
        },
        {
          note: "Dev sửa conflict, `git add`, rồi `git cherry-pick --continue`.",
          msgs: [["dev", "r10", "git cherry-pick --continue"]],
          set: { r10: "F'' · chờ CI" },
          detail: "`--continue` đi tiếp sau khi giải conflict; `--abort` huỷ cả lượt và đưa nhánh về trạng thái trước đó. Tài liệu ghi dòng `-x` chỉ được thêm khi cherry-pick không có conflict (https://git-scm.com/docs/git-cherry-pick). Thử với git 2.55 thì dòng \"(cherry picked from commit …)\" vẫn có sẵn trong message gợi ý lúc `--continue`, nhưng vì tài liệu không hứa điều đó nên cứ đọc lại message và tự ghi SHA gốc nếu thiếu.",
        },
        {
          note: "**CI của release-1.0** chạy lại và qua; gắn tag **v1.0.1** rồi deploy.",
          set: { r10: "CI xanh · tag v1.0.1" },
          good: ["r10"],
          detail: "Bản sửa đã qua CI trên main vẫn phải chạy CI của chính release branch, vì code nền khác nhau: conflict vừa rồi là bằng chứng. Vì release branch chỉ nhận những commit được chọn và bỏ qua các commit xen giữa, đội QA có thể chọn test lại nhánh này trước khi phát hành (https://trunkbaseddevelopment.com/branch-for-release/).",
        },
        {
          note: "Dev kiểm bằng `git cherry -v <release> main`: release-1.1 báo `-`, release-1.0 báo `+` vì diff đã sửa tay.",
          msgs: [{ par: [["r11", "dev", "- F (đã có)", "ok"], ["r10", "dev", "+ F (diff khác)", "warn"]] }],
          set: { dev: "2 nhánh đã có F" },
          good: ["main", "r10", "r11"],
          detail: "`git cherry` so commit theo diff sau khi bỏ khoảng trắng và số dòng, không theo SHA: `-` là nhánh đích có bản tương đương, `+` là chưa (https://git-scm.com/docs/git-cherry). F'' đã được sửa khi giải conflict nên diff khác F và vẫn hiện `+`; dòng \"cherry picked from\" trong message mới cho biết nó là bản backport của F. Release sau cắt từ main thì có F sẵn.",
          lesson: "Sửa trên trunk trước rồi cherry-pick `-x` sang từng release branch, chạy CI từng nhánh: bản sau không thể thiếu bản sửa, và `git cherry` kiểm được nhánh nào còn sót.",
        },
      ],
    },
  ],
});
