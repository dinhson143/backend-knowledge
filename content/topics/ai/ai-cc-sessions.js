BK.topic({
  id: "ai-cc-sessions",
  track: "ai",
  section: "ai-claude-code",
  title: "Session, checkpoint & rewind",
  goal: "Quay lại, rẽ nhánh và nối tiếp một session Claude Code mà không mất việc",
  needs: ["ai-cc-context-cost"],
  tldr: {
    t: "**Session** là hội thoại lưu cục bộ theo project. Mỗi prompt tạo một **checkpoint** để `/rewind` quay lại; `/branch` rẽ nhánh; `--continue`, `--resume` mở lại sau khi thoát.",
    why: "Claude Code ghi transcript liên tục ra file JSONL nên thoát hay chạy `/clear` vẫn quay lại được (https://code.claude.com/docs/en/sessions). Checkpoint chỉ theo dõi file mà tool sửa file của Claude chạm tới, nên nó là nút undo trong phiên chứ không thay git (https://code.claude.com/docs/en/checkpointing#not-a-replacement-for-version-control).",
  },
  story: {
    problem: "Claude refactor sai hướng ở prompt thứ năm; bạn không biết quay về đâu, còn thoát terminal thì sợ mất cả buổi trao đổi.",
    idea: "Coi session như một nhánh có điểm khôi phục: rewind về checkpoint, `/branch` để thử hướng khác, đặt tên để resume sau.",
    tradeoff: "Checkpoint bỏ sót file chỉ lệnh Bash hoặc subagent sửa, lại bị dọn sau thời hạn lưu, nên vẫn phải commit git.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-sessions.svg",
      caption: "Sáu bước đánh số như mục Trạng thái của session theo thời gian: mỗi prompt tạo checkpoint, transcript ghi ra đĩa, rewind về prompt cũ, branch sang session mới, resume sau khi thoát; thay đổi nằm ngoài checkpoint thì quay lại bằng git.",
      source: "https://code.claude.com/docs/en/checkpointing",
    },
  ],
  sections: [
    {
      title: "Trạng thái của session theo thời gian",
      intro: "Sáu bước theo đúng số trên hình. Bước 1–2 tự động; bước 3–5 là ba cách bạn điều khiển; bước 6 là giới hạn của cơ chế.",
      flow: true,
      points: [
        {
          t: "**Mỗi prompt tạo một checkpoint** — Claude Code lưu điểm khôi phục cho các file mà tool sửa file của Claude chạm tới.",
          why: "Claude Code giữ snapshot file cho 100 checkpoint gần nhất trong một session; checkpoint cũ hơn bị bỏ, trừ snapshot đầu tiên của mỗi file (https://code.claude.com/docs/en/checkpointing#automatic-tracking). Tin nhắn bạn gõ khi Claude đang làm dở không có checkpoint riêng và hiện nhãn **No code restore** trong menu rewind.",
        },
        {
          t: "**Transcript ghi ra đĩa liên tục** — hội thoại nằm ở `~/.claude/projects/<project>/<session-id>.jsonl`, checkpoint được lưu cùng hội thoại.",
          why: "`<project>` là đường dẫn thư mục làm việc với ký tự không phải chữ, số đổi thành `-` (https://code.claude.com/docs/en/sessions#where-transcripts-are-stored). Mặc định file bị dọn sau khoảng 30 ngày; đổi bằng `cleanupPeriodDays` trong settings. Snapshot đã bị dọn thì rewind về checkpoint đó có thể báo `No files were restored` (https://code.claude.com/docs/en/checkpointing#automatic-tracking). Định dạng JSONL là nội bộ và đổi theo phiên bản, nên script nên dùng `/export` hoặc `claude -p --resume` thay vì đọc file trực tiếp.",
        },
        {
          t: "**Rewind về một prompt cũ** — `/rewind` hoặc `Esc` hai lần khi ô nhập trống mở menu; chọn prompt rồi chọn cách khôi phục.",
          why: "`/undo` là alias của `/rewind`. Menu cho chọn khôi phục code, hội thoại, cả hai, hoặc tóm tắt một đoạn; bảng ngay dưới so sánh từng lựa chọn (https://code.claude.com/docs/en/checkpointing#rewind-and-summarize). Nếu ô nhập đang có chữ thì `Esc` hai lần chỉ xoá chữ; chữ đó vào lịch sử nhập, bấm `Up` để lấy lại.",
        },
        {
          t: "**Branch để thử hướng khác** — `/branch [tên]` chép hội thoại sang session mới có ID riêng; session gốc giữ nguyên.",
          why: "Bạn được chuyển sang nhánh mới ngay. Từ dòng lệnh, `claude --continue --fork-session` (hoặc `--resume … --fork-session`) cũng tạo bản sao (https://code.claude.com/docs/en/sessions#branch-a-session). `/branch` chạy trong cùng process nên quyền \"Allow for this session\" vẫn còn; fork sang process mới bằng `--fork-session` thì phải duyệt lại. Branch không đụng tới file: code trên đĩa vẫn là một bản chung.",
        },
        {
          t: "**Resume sau khi thoát** — `claude --continue` mở session gần nhất trong thư mục; `claude --resume` mở picker, hoặc mở thẳng theo tên hay ID.",
          why: "Resume nạp lại hội thoại (kể cả bản tóm tắt nếu đã compact), model, permission mode trong đa số trường hợp, và checkpoint nên vẫn rewind được (https://code.claude.com/docs/en/sessions#what-a-resumed-session-restores). Cờ lúc khởi động như `--mcp-config`, `--add-dir`, `--settings`, `--allowedTools` không được khôi phục, phải truyền lại.",
        },
        {
          t: "**Ngoài checkpoint thì dùng git** — file chỉ lệnh Bash sửa, file subagent sửa, symlink và hard link không được khôi phục.",
          why: "Checkpoint chỉ bắt thay đổi qua tool sửa file trong hội thoại chính; ngoại lệ duy nhất là skill fork chạy foreground (https://code.claude.com/docs/en/checkpointing#limitations). Ngược lại, file Claude đã sửa thì restore code có thể ghi đè thay đổi mà bạn hoặc session khác làm sau checkpoint đó, nên commit hoặc chép file trước khi restore.",
        },
      ],
    },
    {
      title: "Năm lựa chọn trong menu rewind",
      intro: "Chọn một prompt trong menu, rồi chọn một hành động. Hai lựa chọn khôi phục code chỉ hiện khi checkpoint đó có file thay đổi để trả lại.",
      table: {
        head: ["Lựa chọn", "Code trên đĩa", "Hội thoại", "Dùng khi"],
        rows: [
          {
            cells: ["Restore code and conversation", "Về trạng thái lúc prompt đó.", "Cắt về prompt đó.", "Cả hướng đi sai, muốn làm lại từ điểm đó."],
            why: "Sau khi khôi phục hội thoại, prompt gốc được đưa lại vào ô nhập để bạn sửa rồi gửi lại (https://code.claude.com/docs/en/checkpointing#rewind-and-summarize).",
          },
          ["Restore conversation", "Giữ nguyên.", "Cắt về prompt đó.", "Code đã ổn nhưng hội thoại lạc đề hoặc chứa giả định sai."],
          ["Restore code", "Về trạng thái lúc prompt đó.", "Giữ nguyên.", "Muốn bỏ sửa đổi nhưng giữ những gì Claude đã học trong cuộc trao đổi."],
          {
            cells: ["Summarize from here", "Giữ nguyên.", "Đoạn từ prompt đó trở đi thành một bản tóm tắt.", "Đoạn gỡ lỗi dài chiếm chỗ, còn chỉ dẫn ban đầu cần giữ nguyên."],
            why: "Tóm tắt giống một lần `/compact` có chủ đích, vẫn trong cùng session; transcript gốc vẫn giữ trên đĩa. Chọn bằng phím mũi tên rồi gõ vào ô **add context (optional)** để định hướng bản tóm tắt (https://code.claude.com/docs/en/checkpointing#guide-a-summary).",
          },
          ["Summarize up to here", "Giữ nguyên.", "Đoạn trước prompt đó thành bản tóm tắt, phần sau giữ nguyên.", "Phần đầu đã cũ, phần gần đây còn đang dùng."],
        ],
      },
    },
    {
      title: "Chọn cách nào: rewind, branch, resume hay làm lại",
      table: {
        head: ["Cách", "Lệnh", "Hội thoại gốc", "Chọn khi"],
        rows: [
          ["Rewind", "`/rewind` hoặc `Esc` `Esc`", "Bị cắt hoặc tóm tắt từ điểm chọn.", "Vài prompt gần đây đi sai và bạn không cần giữ chúng."],
          ["Branch", "`/branch [tên]`, `--fork-session`", "Giữ nguyên, nhánh mới có ID riêng.", "Muốn thử một hướng khác mà vẫn quay về được hướng cũ."],
          ["Continue, resume", "`claude --continue`, `claude --resume <tên>`, `/resume`", "Mở lại đúng session đó.", "Việc kéo dài nhiều ngày hoặc phải chuyển qua lại giữa vài việc."],
          {
            cells: ["Làm lại từ đầu", "`/clear` rồi một prompt mới", "Được lưu, mở lại bằng `/resume`.", "Sửa cùng một lỗi hai lần vẫn sai, hoặc chuyển sang việc khác hẳn."],
            why: "Hướng dẫn chính thức khuyên sau hai lần sửa thất bại thì `/clear` rồi viết một prompt tốt hơn gồm những gì đã học (https://code.claude.com/docs/en/best-practices#steer-the-session). Lý do: hội thoại chứa hai lần thử hỏng sẽ tiếp tục được Claude đọc lại. Nếu cần mang theo bối cảnh, nhờ Claude viết tóm tắt ra file trước khi `/clear`. Cơ chế context, `/compact` và chi phí xem bài Context, model & chi phí phiên.",
          },
        ],
      },
    },
    {
      title: "Đặt tên và mở lại session",
      intro: "Session chưa đặt tên vẫn có tiêu đề tự sinh từ prompt đầu, nhưng tên tự đặt dễ tìm hơn khi làm nhiều việc cùng lúc.",
      code: {
        lang: "bash",
        lines: [
          ["claude -n auth-refactor", "đặt tên ngay lúc mở"],
          ["# trong session: /rename auth-refactor", "đổi tên khi đang làm"],
          ["claude --continue", "session gần nhất trong thư mục này"],
          ["claude --resume auth-refactor", "tên khớp đúng một session thì mở thẳng"],
          ["claude --resume", "mở picker: Space xem trước, Ctrl+A mọi project"],
          ["claude --continue --fork-session", "mở bản sao, bản gốc không đổi"],
        ],
      },
      points: [
        {
          t: "**Picker tìm theo project** — mặc định nó liệt kê session của worktree đang đứng; `Ctrl+W` mở rộng ra mọi worktree, `Ctrl+A` ra mọi project trên máy.",
          why: "Session được lưu theo thư mục project (https://code.claude.com/docs/en/sessions#where-the-session-picker-looks). Session tạo bằng `claude -p` hoặc Agent SDK không hiện trong picker và bị `--continue` bỏ qua, nhưng vẫn mở được bằng `claude --resume <session-id>`. Cách dùng `-p --resume` trong script xem bài Chạy không tương tác: CLI & -p.",
        },
        {
          t: "**Không mở một session hai nơi** — hai terminal resume cùng session sẽ ghi chung một transcript và lần resume sau có thể mất tin nhắn.",
          why: "Muốn giữ cả hai cuộc trao đổi thì thêm `--fork-session` cho mỗi lệnh `claude` (https://code.claude.com/docs/en/sessions#branch-a-session). Chạy nhiều session trên cùng repo mà không giẫm lên file của nhau là việc của worktree, xem bài Song song: team, workflow, worktree.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Cứ thử hướng táo bạo trước vì rewind rẻ; nhưng commit git trước thay đổi lớn hoặc có lệnh Bash sửa file.",
      why: "Hướng dẫn chính thức gọi rewind là cách làm cho việc thử hướng mạnh tay ít rủi ro, và nhắc checkpoint chạy cạnh git chứ không thay git (https://code.claude.com/docs/en/best-practices#steer-the-session). Ví dụ quy trình thử nhiều hướng tối ưu rồi rewind về điểm tốt: https://github.com/luongnv89/claude-howto/blob/main/08-checkpoints/checkpoint-examples.md",
    },
    "Việc kéo dài nhiều ngày thì `/rename` ngay từ đầu; hôm sau `claude --resume <tên>` mở lại cả hội thoại lẫn checkpoint.",
  ],
  cards: [
    ["Claude chạy `sed -i` sửa một file nó chưa từng sửa bằng tool Edit. `/rewind` có trả file đó về không?", "Không. File chỉ lệnh Bash thay đổi không nằm trong checkpoint; phải quay lại bằng git."],
    ["Muốn thử một hướng thiết kế khác mà vẫn giữ nguyên cuộc trao đổi hiện tại để quay về, dùng gì?", "`/branch` (hoặc `claude --continue --fork-session`): tạo session mới có ID riêng, session gốc không đổi. Lưu ý code trên đĩa vẫn dùng chung."],
    ["Resume bằng `claude --resume <tên>` có giữ MCP server đã nạp qua `--mcp-config` lúc trước không?", "Không. Resume khôi phục hội thoại, model, permission mode và checkpoint, còn các cờ khởi động như `--mcp-config`, `--add-dir`, `--settings` phải truyền lại."],
  ],
});
