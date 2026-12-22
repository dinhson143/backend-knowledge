BK.topic({
  id: "ai-context-engineering",
  track: "ai",
  section: "ai-sdlc",
  title: "Context engineering cho đội phần mềm",
  goal: "Thiết kế context cấp repo để agent nạp đúng thứ, đúng lúc mà không bị context rot",
  needs: ["ai-context-management", "ai-claude-md"],
  tldr: {
    t: "**Context engineering** là chọn tập token nhỏ nhất mà nhiều tín hiệu nhất cho mỗi lần gọi model. Với đội phần mềm, việc chính là chọn cái gì luôn nạp, cái gì nạp khi cần.",
    why: "Anthropic coi context engineering là bước tiếp theo của prompt engineering: chọn lọc mọi thứ vào context mỗi lượt, gồm system prompt, tool, dữ liệu ngoài và lịch sử (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Lý do là context có hạn: model có một ngân sách attention, mỗi token thêm vào đều tiêu bớt. Với n token, transformer phải theo dõi n² cặp quan hệ. Vì vậy context càng dài thì khả năng nhớ đúng càng giảm dần, hiện tượng gọi là context rot.",
  },
  story: {
    problem: "Nhồi hết quy ước và tài liệu vào prompt thì agent chậm, tốn và quên chỗ quan trọng; không nạp gì thì agent đoán sai.",
    idea: "Một lõi ngắn luôn nạp; phần còn lại nằm ở file có tên rõ để agent tự tìm; việc rộng giao subagent.",
    tradeoff: "Nạp khi cần thì chậm hơn và phụ thuộc mục lục dẫn đúng chỗ; đội phải bảo trì các file này như code.",
  },
  diagrams: [
    {
      src: "content/svg/ai-context-engineering.svg",
      caption: "Sáu bước đánh số như mục Một task đi qua các lớp context: nạp lõi luôn có, đọc ghi chú tiến độ, tìm file khi cần, nạp skill khi cần, giao việc rộng cho subagent, rồi ghi lại trước khi kết thúc phiên.",
      source: "https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents",
    },
  ],
  sections: [
    {
      title: "Một task đi qua các lớp context",
      intro: "Sáu bước theo cách Claude Code nạp context, áp được cho agent nào đọc file chỉ dẫn trong repo. Bước 3 tới 5 lặp nhiều lần.",
      flow: true,
      points: [
        {
          t: "**Nạp lõi luôn có** — đầu phiên, agent nhận file chỉ dẫn gốc, rule chung, mục lục memory và mô tả ngắn của từng skill.",
          why: "Claude Code nạp lúc khởi động mọi `CLAUDE.md` từ thư mục làm việc trở lên, rule trong `.claude/rules/` không có `paths`, và 200 dòng hoặc 25KB đầu của `MEMORY.md` (https://code.claude.com/docs/en/memory). Skill chỉ góp `name` và `description` lúc đầu (https://code.claude.com/docs/en/skills). Lõi này đi vào mọi phiên, nên mỗi dòng thừa ở đây bị trả giá ở mọi task.",
        },
        {
          t: "**Đọc ghi chú tiến độ** — phiên mới đọc file tiến độ, git log và danh sách việc để biết lần trước dừng ở đâu.",
          why: "Mỗi phiên bắt đầu với context trống. Trong thí nghiệm của Anthropic, agent đầu tiên tạo `claude-progress.txt`, một danh sách feature dạng JSON và commit đầu. Mỗi phiên sau đọc git log và file tiến độ, chọn feature chưa xong ưu tiên cao nhất, chạy thử app rồi mới làm tiếp (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). Không có ghi chú thì agent phải dò lại từ đầu hoặc làm trùng.",
        },
        {
          t: "**Tìm đúng lúc** — agent giữ đường dẫn và mở file bằng glob, grep khi cần; rule theo `paths` nạp theo file được chạm.",
          why: "Anthropic gọi đây là just-in-time: giữ tham chiếu nhẹ như đường dẫn, link, rồi nạp dữ liệu lúc chạy. Claude Code nạp `CLAUDE.md` từ đầu còn file thì tìm bằng glob, grep, nên không bị index cũ (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Rule có `paths`, cùng `CLAUDE.md` của thư mục con, chỉ nạp khi Claude làm việc với file ở đó (https://code.claude.com/docs/en/memory). Đổi lại, cách này chậm hơn nạp sẵn và cần tên file, thư mục rõ để agent không lạc.",
        },
        {
          t: "**Nạp skill khi cần** — thân `SKILL.md` chỉ vào context khi skill được gọi; file phụ chỉ được đọc khi thân skill trỏ tới.",
          why: "Đây là progressive disclosure: tóm tắt luôn có, chỉ dẫn đầy đủ và file phụ đến sau; script trong skill được chạy chứ không nạp vào context (https://code.claude.com/docs/en/skills). Tài liệu khuyên quy ước và fact để ở `CLAUDE.md`, còn quy trình nhiều bước chuyển thành skill, vì thân skill gần như không tốn gì tới khi dùng. Cách viết skill ở bài Slash command & skill.",
        },
        {
          t: "**Giao việc rộng cho subagent** — dò codebase, chạy test, đọc log thì để subagent làm trong context riêng và chỉ trả bản tóm tắt.",
          why: "Subagent chạy trong context window của riêng nó; kết quả tìm kiếm, log và nội dung file ở lại đó, chỉ bản tóm tắt quay về hội thoại chính (https://code.claude.com/docs/en/sub-agents). Anthropic mô tả subagent có thể tiêu hàng chục nghìn token nhưng thường chỉ trả khoảng 1.000–2.000 token (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Việc cần trao đổi qua lại nhiều thì vẫn để ở agent chính; chi tiết ở bài Subagent trong Claude Code.",
        },
        {
          t: "**Ghi lại trước khi quên** — cuối phiên, cập nhật file tiến độ, commit với message rõ, và đưa bài học bền vào file chỉ dẫn.",
          why: "Chỉ dẫn chỉ nói trong hội thoại sẽ mất khi compaction; `CLAUDE.md` gốc thì được đọc lại từ đĩa và nạp lại sau `/compact` (https://code.claude.com/docs/en/memory). Ghi chú có cấu trúc ngoài context là một trong ba kỹ thuật cho task dài, cùng compaction và subagent (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Các primitive API tương ứng ở bài Quản lý context cho agent tự viết.",
        },
      ],
    },
    {
      title: "Cái gì đặt ở đâu",
      intro: "Bảng tra: mỗi loại context nên sống ở chỗ nào và tốn context khi nào. Tên file theo Claude Code; agent khác có chỗ tương đương.",
      table: {
        head: ["Loại context", "Đặt ở", "Tốn context khi"],
        rows: [
          {
            cells: ["Quy ước cả repo: lệnh build, test, style", "`CLAUDE.md` hoặc `AGENTS.md` gốc.", "Mọi phiên, ngay từ đầu."],
            why: "Tài liệu khuyên mỗi `CLAUDE.md` dưới 200 dòng, vì file dài tốn context và làm agent tuân thủ kém hơn. `@import` giúp chia file nhưng không giảm chi phí, vì file được import nạp cùng lúc (https://code.claude.com/docs/en/memory). `AGENTS.md` là định dạng mở cho cùng mục đích, nhiều coding agent đọc được (https://agents.md/).",
          },
          {
            cells: ["Quy ước của một phần repo", "Rule có `paths`, hoặc `CLAUDE.md`, `AGENTS.md` trong thư mục con.", "Chỉ khi agent làm với file ở đó."],
            why: "Rule có `paths` và `CLAUDE.md` thư mục con nạp theo nhu cầu (https://code.claude.com/docs/en/memory). Với `AGENTS.md` lồng nhau trong monorepo, file gần file đang sửa nhất được ưu tiên, còn lời người dùng trong chat đè lên mọi file (https://agents.md/).",
          },
          {
            cells: ["Quy trình nhiều bước, checklist", "Một skill trong `.claude/skills/`.", "Mô tả: mọi phiên. Thân: khi được gọi."],
            why: "Mô tả và `when_to_use` gộp lại bị cắt ở 1.536 ký tự trong danh sách skill, nên đặt trường hợp dùng chính lên đầu; tài liệu khuyên `SKILL.md` dưới 500 dòng (https://code.claude.com/docs/en/skills).",
          },
          {
            cells: ["Tài liệu tham chiếu dài: API, schema, ADR", "File trong repo, được trỏ tới từ chỉ dẫn hoặc skill.", "Chỉ khi agent mở file."],
            why: "Tên thư mục, quy ước đặt tên và thời gian sửa cũng là tín hiệu giúp agent đoán file nào liên quan trước khi mở (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Khi tri thức quá lớn để tìm bằng grep, xem bài Agentic RAG & GraphRAG.",
          },
          {
            cells: ["Tiến độ việc nhiều phiên", "File tiến độ, danh sách việc, git log.", "Khi phiên mới đọc để bắt nhịp."],
            why: "Danh sách feature dạng JSON trong thí nghiệm của Anthropic bắt đầu với mọi mục `passes: false`, và agent chỉ được sửa trường đó (https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents). Nhờ vậy phiên sau biết chính xác việc nào còn dở mà không phải đọc lại cả lịch sử.",
          },
          {
            cells: ["Bài học agent tự rút ra", "Auto memory: `MEMORY.md` làm mục lục, mỗi chủ đề một file.", "Mục lục: mọi phiên. File chủ đề: khi cần."],
            why: "Claude Code không nạp file chủ đề lúc khởi động mà đọc bằng tool file khi cần (https://code.claude.com/docs/en/memory). Thiết kế memory tổng quát cho agent ở bài Memory của agent: ngắn hạn, dài hạn.",
          },
          {
            cells: ["Luật không có ngoại lệ", "Hook, deny rule, managed setting.", "Harness chạy mỗi lần, model quyết gì cũng vậy."],
            why: "`CLAUDE.md` là chỉ dẫn, agent được phép tự quyết là nó không áp dụng; luật bắt buộc phải nằm ở hook hoặc deny rule, thứ harness áp mỗi lần bất kể model quyết gì (https://code.claude.com/docs/en/best-practices). Nếu cứ phải thêm chữ nhấn mạnh cho một dòng mà agent vẫn bỏ qua, dòng đó nên thành hook.",
          },
        ],
      },
    },
    {
      title: "Bốn cách context hỏng",
      intro: "Tên gọi do Drew Breunig gom lại từ các báo cáo công khai, không phải chuẩn của hãng; số liệu bên dưới là ông dẫn lại.",
      table: {
        head: ["Lỗi", "Trông thế nào", "Chống bằng"],
        rows: [
          {
            cells: ["Poisoning (nhiễm độc)", "Một ảo giác lọt vào context rồi được nhắc lại mãi.", "Kiểm fact trước khi ghi vào ghi chú; bắt đầu phiên sạch."],
            why: "Breunig dẫn lại báo cáo Gemini 2.5 chơi Pokémon: mục tiêu và bản tóm tắt bị nhiễm thông tin sai về trạng thái game, nên agent theo đuổi mục tiêu không thể đạt (https://www.dbreunig.com/2025/06/22/how-contexts-fail-and-how-to-fix-them.html). Lỗi nằm trong ghi chú hay `CLAUDE.md` còn nguy hiểm hơn vì được nạp lại mọi phiên.",
          },
          {
            cells: ["Distraction (xao nhãng)", "Context dài tới mức model lặp lại việc cũ thay vì nghĩ cách mới.", "Compaction, `/clear` giữa các task, giao việc rộng cho subagent."],
            why: "Theo Breunig dẫn lại, quá khoảng 100k token agent hay lặp lại hành động cũ; một nghiên cứu của Databricks thấy độ đúng của Llama 3.1 405b bắt đầu giảm quanh 32k token (https://www.dbreunig.com/2025/06/22/how-contexts-fail-and-how-to-fix-them.html). Claude Code khuyên `/clear` giữa các task không liên quan vì context tập trung cho câu trả lời tốt hơn (https://code.claude.com/docs/en/best-practices).",
          },
          {
            cells: ["Confusion (rối)", "Tool hoặc thông tin thừa kéo model sang câu trả lời kém.", "Ít tool, mỗi tool một việc rõ; chỉ nạp thứ liên quan."],
            why: "Breunig dẫn một nghiên cứu: model nhỏ thất bại khi được đưa 46 tool nhưng làm được với 19 tool, dù prompt vẫn vừa context (https://www.dbreunig.com/2025/06/22/how-contexts-fail-and-how-to-fix-them.html). Anthropic nói nếu kỹ sư không chọn chắc được nên dùng tool nào thì agent cũng không làm tốt hơn (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents).",
          },
          {
            cells: ["Clash (mâu thuẫn)", "Hai phần context nói ngược nhau, hoặc lần thử sai cũ còn nằm lại.", "Gỡ chỉ dẫn mâu thuẫn; sửa hai lần không được thì làm lại phiên."],
            why: "Theo Breunig dẫn lại, nghiên cứu của Microsoft và Salesforce chia prompt thành nhiều lượt và thấy điểm giảm trung bình 39%, vì các lần thử sai sớm vẫn ở trong context (https://www.dbreunig.com/2025/06/22/how-contexts-fail-and-how-to-fix-them.html). Với `CLAUDE.md`, hai chỉ dẫn ngược nhau thì Claude có thể chọn một cách tuỳ ý (https://code.claude.com/docs/en/memory); sửa cùng một lỗi hai lần không xong thì `/clear` và viết prompt mới (https://code.claude.com/docs/en/best-practices).",
          },
        ],
      },
    },
    {
      title: "Đội làm context cấp repo",
      intro: "Các thói quen để context của cả đội không phình, không cũ và không tự mâu thuẫn. Mỗi ý đứng riêng, không theo thứ tự.",
      points: [
        {
          t: "**Viết ở độ cao vừa** — chỉ dẫn đủ cụ thể để kiểm được, nhưng không biến thành chuỗi if-else cứng cho từng trường hợp.",
          why: "Anthropic mô tả hai cực hỏng: logic cứng dễ gãy, và lời khuyên mơ hồ ngầm cho rằng model đã biết bối cảnh. Nên bắt đầu tối thiểu rồi thêm chỉ dẫn theo lỗi quan sát được (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Vài ví dụ tiêu biểu, đa dạng tốt hơn một danh sách dài luật cho trường hợp biên.",
        },
        {
          t: "**Ghi thứ tự nguồn đúng** — nói rõ khi hai nguồn lệch nhau thì tin cái nào trước.",
          why: "Ví dụ: test và code chạy được, rồi quyết định đã chốt, rồi tài liệu. Đây là cách làm gợi ý, không phải quy định của hãng. Cơ sở: chỉ dẫn mâu thuẫn khiến Claude chọn tuỳ ý (https://code.claude.com/docs/en/memory), nên đội phải tự đặt luật phân xử thay vì để model đoán. Quyết định có số hiệu, có luật \"cái sau thắng\", giúp agent biết dòng nào đã hết hiệu lực.",
        },
        {
          t: "**Knowledge base trỏ vào code** — mỗi mục là một đoạn ngắn kèm đường dẫn file, để agent đọc mục lục rồi mở đúng chỗ.",
          why: "Cách này theo đúng mẫu tham chiếu nhẹ cộng nạp đúng lúc (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Bản thân Claude Code dùng mẫu đó: `MEMORY.md` mỗi dòng một mục, file chi tiết đọc khi cần (https://code.claude.com/docs/en/memory); `SKILL.md` trỏ tới file phụ thay vì chép vào (https://code.claude.com/docs/en/skills). Đường dẫn còn kiểm được bằng script, nên phát hiện được mục đã cũ.",
        },
        {
          t: "**Chỉ ghi thứ agent không thấy** —quy trình deploy trong đầu ai đó, file không được đọc, check phải qua; không chép lại điều đọc code là biết.",
          why: "Tài liệu best practices liệt kê đúng loại này là thứ mặc định không thể biết, nên đáng bỏ công ghi (https://code.claude.com/docs/en/best-practices). Auto memory cũng có một loại mục dành cho quyết định và tiến độ mà Claude không suy ra được từ code hay git history (https://code.claude.com/docs/en/memory).",
        },
        {
          t: "**Rà chỉ dẫn như rà code** —review khi đổi, định kỳ gỡ dòng cũ hoặc mâu thuẫn; một file dùng chung cho mọi tool.",
          why: "Tài liệu khuyên rà định kỳ `CLAUDE.md`, file lồng và `.claude/rules/` để bỏ chỉ dẫn lỗi thời, và có lệnh audit để Claude tự tìm (https://code.claude.com/docs/en/memory). Repo đã có `AGENTS.md` thì Claude Code đọc được, hoặc `CLAUDE.md` chỉ cần `@AGENTS.md` để mọi agent cùng một nguồn; trên Windows nên dùng import thay symlink.",
        },
        {
          t: "**Đo bằng tác dụng** —thêm một dòng khi thấy agent sai vì thiếu nó; gỡ một dòng khi bỏ đi không ai thấy khác.",
          why: "Nguyên tắc chung của Anthropic là làm cách đơn giản nhất chạy được, và tối thiểu không có nghĩa là ngắn (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Model mới thường không cần chữ IMPORTANT hay viết hoa; nhấn mạnh quá làm Claude áp luật quá tay (https://code.claude.com/docs/en/best-practices).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Agent sai lặp lại cùng kiểu? Hỏi trước: nó thiếu thông tin, thừa thông tin, hay luật này đáng thành hook.",
      why: "Ba câu trả lời dẫn tới ba cách sửa khác nhau: thêm một dòng hoặc một file được trỏ tới, gỡ bớt context, hoặc chuyển sang harness chạy tất định (https://code.claude.com/docs/en/best-practices).",
    },
    "Phỏng vấn về agent trong SDLC: vẽ ba lớp luôn nạp, nạp khi cần, nằm ngoài context, rồi nói mỗi lớp chứa gì.",
  ],
  cards: [
    [
      "Context rot là gì và vì sao xảy ra?",
      "Khả năng nhớ đúng của model giảm dần khi context dài ra. Mỗi token tiêu bớt ngân sách attention, và số cặp quan hệ tăng theo n².",
    ],
    [
      "Thứ gì nên ở `CLAUDE.md`, thứ gì nên thành skill?",
      "Fact và quy ước ngắn áp cho mọi task ở `CLAUDE.md`. Quy trình nhiều bước hay tài liệu dài thành skill, vì thân skill chỉ nạp khi dùng.",
    ],
    [
      "Vì sao giao việc dò codebase cho subagent?",
      "Kết quả tìm kiếm và nội dung file ở lại context của subagent; agent chính chỉ nhận bản tóm tắt nên context gọn.",
    ],
  ],
});
