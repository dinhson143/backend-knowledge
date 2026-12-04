BK.topic({
  id: "code-ownership",
  track: "code",
  section: "code-collab",
  title: "Code ownership & CODEOWNERS",
  goal: "Gán owner cho từng vùng code, bắt buộc owner duyệt và giữ bus factor trên một",
  needs: ["code-review"],
  tldr: {
    t: "Code ownership ghi rõ ai chịu trách nhiệm từng vùng code. File CODEOWNERS tự mời owner duyệt PR chạm vùng của họ và có thể **bắt buộc owner duyệt** trước khi merge.",
    why: "Bật \"Require review from Code Owners\" trong branch protection thì PR cần approval của owner, và một owner bất kỳ trong danh sách là đủ. GitHub đọc CODEOWNERS trên base branch của PR (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners). Xem Branch Protection & Merge Queue.",
  },
  story: {
    problem: "PR sửa module thanh toán được người không hiểu nó duyệt; người duy nhất hiểu nghỉ việc thì không ai dám sửa nữa.",
    idea: "Gán owner là team cho từng vùng, bắt buộc owner duyệt vùng rủi ro, giữ mỗi vùng ít nhất hai người hiểu.",
    tradeoff: "Owner dễ thành nút cổ chai review, và PR chạm nhiều vùng phải chờ nhiều team duyệt.",
  },
  table: {
    head: ["Luật của CODEOWNERS", "Hành vi trên GitHub"],
    rows: [
      {
        cells: ["Vị trí file", "Đặt ở `.github/`, gốc repo hoặc `docs/`; chỉ một file được dùng."],
        why: "GitHub tìm theo đúng thứ tự `.github/`, gốc, `docs/` và dùng file tìm thấy đầu tiên. File thứ hai ở vị trí sau trong thứ tự đó không có tác dụng gì (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
      },
      {
        cells: ["Nhánh có hiệu lực", "File trên base branch của PR quyết định ai được mời duyệt."],
        why: "Mỗi CODEOWNERS chỉ áp cho nhánh chứa nó, kể cả PR từ fork. Hệ quả: PR sửa CODEOWNERS chỉ đổi owner sau khi đã merge vào base branch (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
      },
      {
        cells: ["Nhiều pattern cùng khớp", "Pattern khớp **sau cùng** thắng."],
        why: "Vì vậy luật chung như `*` đặt đầu file, luật cho thư mục hẹp đặt sau. GitLab cũng lấy dòng khớp sau cùng (https://docs.gitlab.com/user/project/codeowners/).",
      },
      {
        cells: ["Quyền của owner", "User hoặc team phải có quyền write tường minh; team phải visible."],
        why: "Owner không tồn tại hoặc thiếu quyền thì vùng đó không có code owner nào được gán (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
      },
      {
        cells: ["Dòng sai và file lớn", "Dòng sai cú pháp bị bỏ qua; file từ 3 MB không được nạp."],
        why: "GitHub tô lỗi ngay trong file và trả qua API, nên đáng kiểm CODEOWNERS trong CI. File không nạp được thì không owner nào được hiện hay mời (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
      },
      {
        cells: ["Pattern không ghi owner", "Vùng đó không cần owner duyệt; ai có quyền write cũng approve được."],
        why: "Dùng để miễn một thư mục con khỏi owner của thư mục cha, vì dòng không owner đặt sau vẫn thắng (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
      },
    ],
  },
  sections: [
    {
      title: "Gán owner cho bền",
      points: [
        {
          t: "**Owner là team, không là người**: người đổi việc thì chỉ đổi thành viên team.",
          why: "Team được mời duyệt có thể tự gán thay bằng vài thành viên: round robin chọn người lâu chưa được mời nhất, load balance cố chia đều số review trong 30 ngày (https://docs.github.com/en/organizations/organizing-members-into-teams/managing-code-review-settings-for-your-team).",
        },
        {
          t: "**Bus factor** (truck factor) là số người tối thiểu rời đi thì dự án tê liệt; giữ mỗi vùng từ hai người hiểu trở lên.",
          why: "Nghiên cứu 133 dự án phổ biến trên GitHub thấy 65% có truck factor không quá 2 (https://arxiv.org/abs/1604.06766). Review luân phiên, pairing và design doc rải hiểu biết ra nhiều người.",
        },
        {
          t: "**Owner theo cấp thư mục**: owner thư mục cha phủ cả thư mục con, thư mục con thêm owner riêng.",
          why: "Kubernetes đặt file OWNERS ở từng thư mục; file áp cho thư mục và mọi thứ bên trong, và mặc định OWNERS của thư mục cha cũng áp (https://www.kubernetes.dev/docs/guide/owners/).",
        },
        {
          t: "**Ranh giới owner theo team**: một module có hai team cùng sở hữu thì không ai thật sự chịu trách nhiệm.",
          why: "Đây là hệ quả của Conway's Law: kiến trúc phản chiếu cấu trúc giao tiếp của tổ chức. Xem Monolith hay Microservices?",
        },
      ],
    },
    {
      title: "Khi tổ chức thay đổi",
      flow: true,
      points: [
        {
          t: "**Tìm vùng sắp mồ côi**: pattern trỏ tới team giải thể hoặc người sắp rời.",
          why: "Owner bị xoá hoặc mất quyền write thì GitHub không gán code owner nào cho vùng đó, tức là vùng đó không còn người duyệt bắt buộc (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
        },
        {
          t: "**Chọn team nhận và chuyển giao**: pairing, runbook, review chung vài PR.",
          why: "Team nhận cần đủ hiểu để duyệt trước khi được ghi tên; ghi tên trước rồi học sau thì approval chỉ còn là thủ tục.",
        },
        {
          t: "**Sửa CODEOWNERS bằng PR** và merge vào mọi nhánh còn nhận PR.",
          why: "Mỗi nhánh dùng CODEOWNERS của chính nó, nên nhánh release cũ vẫn mời owner cũ nếu chỉ sửa `main` (https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners).",
        },
        {
          t: "**Dọn người không còn hoạt động** khỏi danh sách duyệt theo một luật đo được.",
          why: "Kubernetes coi người có ít hơn 10 đóng góp ghi nhận trong năm qua là không hoạt động: reviewer bị gỡ, approver chuyển sang `emeritus_approvers` và không được gán duyệt nữa (https://www.kubernetes.dev/docs/guide/owners/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi về ownership thì nói ba ý: owner là team, bắt buộc duyệt vùng rủi ro, mỗi vùng có hai người hiểu.",
  ],
  cards: [
    ["CODEOWNERS có hai pattern cùng khớp một file, owner nào được mời?", "Owner của pattern khớp sau cùng trong file."],
    ["Owner ghi trong CODEOWNERS không được mời duyệt PR, kiểm gì trước?", "Owner còn tồn tại và có quyền write tường minh không, team có visible không, và file có nằm trên base branch của PR không."],
    ["Bus factor bằng 1 nghĩa là gì và giảm rủi ro thế nào?", "Một người rời đi là vùng code tê liệt. Rải hiểu biết bằng review luân phiên, pairing, design doc và owner là team."],
  ],
});
