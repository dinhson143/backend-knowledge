BK.topic({
  id: "code-commit-pr",
  track: "code",
  section: "code-collab",
  title: "Commit & mô tả PR",
  goal: "Viết commit message và mô tả PR để người sau hiểu vì sao đổi",
  needs: ["code-review"],
  tldr: {
    t: "Dòng đầu là **câu mệnh lệnh nói change làm gì**. Thân commit và PR giải thích **vì sao**, không kể lại diff.",
    why: "Diff cho biết đổi gì; chỉ người viết mới biết vì sao. Mô tả mơ hồ như \"Fix bug\" không giúp người đọc lịch sử (https://google.github.io/eng-practices/review/developer/cl-descriptions.html).",
  },
  story: {
    problem: "Sáu tháng sau có bug ở một dòng lạ, git blame chỉ ra commit \"fix\" và không ai nhớ vì sao sửa.",
    idea: "Mỗi commit có dòng tóm tắt đứng một mình và thân nêu vấn đề, lý do chọn cách này.",
    tradeoff: "Viết mô tả tốn vài phút mỗi change; commit quá nhỏ hoặc quá lớn đều làm lịch sử khó đọc.",
  },
  diagrams: [
    {
      src: "content/svg/code-commit-pr-anatomy.svg",
      caption: "Cấu tạo một commit message (dòng đầu, thân, footer), cách Conventional Commits ánh xạ sang SemVer, và vì sao dòng đầu phải tự đủ nghĩa trong git log.",
      source: "https://www.conventionalcommits.org/en/v1.0.0/",
    },
  ],
  table: {
    head: ["Phần", "Nội dung"],
    rows: [
      {
        cells: ["Dòng đầu", "Câu mệnh lệnh, nói change làm gì"],
        why: "Ví dụ \"Delete the FizzBuzz RPC\", không phải \"Deleting\". Người đọc lịch sử chỉ thấy dòng này nên nó phải đứng một mình, và theo sau là một dòng trống (https://google.github.io/eng-practices/review/developer/cl-descriptions.html).",
      },
      {
        cells: ["Thân", "Vấn đề, vì sao chọn cách này, hạn chế còn lại"],
        why: "Nêu bug, kết quả benchmark, link design doc. Đừng chỉ dựa vào link ngoài vì người đọc sau có thể không mở được (https://google.github.io/eng-practices/review/developer/cl-descriptions.html).",
      },
      ["Footer", "Issue liên quan, `BREAKING CHANGE:`"],
    ],
  },
  points: [
    {
      t: "**Một commit một thay đổi logic**, đủ nhỏ để review và revert riêng.",
      why: "Google: CL nhỏ được review nhanh hơn, ít bug hơn và rollback dễ hơn (https://google.github.io/eng-practices/review/developer/small-cls.html). Tách refactor khỏi đổi hành vi: xem Refactoring & Code Smell.",
    },
    {
      t: "**Dòng đầu không quá 50 ký tự**, sau đó một dòng trống rồi mới tới thân.",
      why: "Git coi phần trước dòng trống đầu tiên là tiêu đề commit và dùng nó khắp nơi, như `git log --oneline` hay tiêu đề email của `git format-patch` (https://git-scm.com/docs/git-commit).",
    },
    {
      t: "**Conventional Commits** gắn tiền tố `feat:`, `fix:` và `!` hoặc `BREAKING CHANGE:` cho thay đổi phá tương thích.",
      why: "Quy ước này ánh xạ sang SemVer: `fix` là PATCH, `feat` là MINOR, breaking change (ở type bất kỳ) là MAJOR, nên tool sinh changelog và số phiên bản tự động (https://www.conventionalcommits.org/en/v1.0.0/).",
    },
    {
      t: "**Mô tả PR** dùng cùng khung với commit: vấn đề, giải pháp, cách kiểm chứng, rủi ro.",
      why: "Ghi sẵn cách test và chỗ chưa chắc để reviewer biết xem gì trước và tự kiểm được, không phải hỏi lại.",
    },
    {
      t: "**Cập nhật mô tả** trước khi merge nếu review làm đổi nội dung.",
      why: "Change thường đổi trong lúc review nên mô tả cũ dễ lệch với code thực tế (https://google.github.io/eng-practices/review/developer/cl-descriptions.html).",
    },
    {
      t: "**Squash khi merge** chỉ hợp lý nếu PR là một thay đổi logic; PR nhiều bước thì giữ từng commit có nghĩa.",
      why: "Squash gộp cả nhánh thành một commit, mất commit trung gian và tác giả gốc của từng commit. Xem Git: merge, rebase và squash.",
    },
  ],
  tips: [
    "Tự đọc dòng đầu như một dòng của `git log --oneline`: nếu không hiểu change làm gì thì viết lại.",
  ],
  cards: [
    ["Vì sao dòng đầu dùng mệnh lệnh?", "Google eng-practices yêu cầu câu mệnh lệnh đầy đủ (\"Delete the RPC\"): nói change làm gì và đứng một mình khi lướt log."],
    ["Thân commit nên chứa gì?", "Vấn đề đang giải, vì sao chọn cách này, hạn chế còn lại và link tới bug hay design doc."],
    ["`feat!:` trong Conventional Commits nghĩa là gì?", "Thay đổi phá tương thích API, ánh xạ sang bản MAJOR của SemVer."],
  ],
});
