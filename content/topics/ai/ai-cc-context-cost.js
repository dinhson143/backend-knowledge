BK.topic({
  id: "ai-cc-context-cost",
  track: "ai",
  section: "ai-claude-code",
  title: "Context, model & chi phí phiên",
  goal: "Đọc được cái gì chiếm context, giữ cache ấm và chọn model, effort hợp việc",
  needs: ["ai-cc-agent-loop"],
  tldr: {
    t: "Mỗi lượt Claude Code **gửi lại toàn bộ context**; prompt cache chỉ làm rẻ phần đầu không đổi. Context càng dài càng tốn, nên dọn bằng `/clear`, `/compact` và chọn model, effort từ đầu phiên.",
    why: "Model không nhớ gì giữa các request, nên Claude Code gửi lại system prompt, project context, mọi tin nhắn và tool result ở mỗi lượt (https://code.claude.com/docs/en/prompt-caching). Docs chi phí ghi rõ token tăng theo kích thước context, và hai thói quen tác động lớn nhất là dọn context giữa các việc và chọn model hợp việc (https://code.claude.com/docs/en/costs).",
  },
  story: {
    problem: "Phiên mở suốt ngày thì câu hỏi một dòng cũng kéo theo cả lịch sử, nên hạn mức cạn rất nhanh.",
    idea: "Hiểu context gồm những lớp nào, giữ prefix ổn định cho cache, dọn hội thoại cũ và chọn model vừa đủ.",
    tradeoff: "Dọn context làm Claude quên chi tiết cũ; model nhỏ hơn, effort thấp hơn có thể làm sai việc khó.",
  },
  diagrams: [
    {
      src: "content/svg/ai-cc-context-cost.svg",
      caption: "Năm bước đánh số như mục Một phiên đầy dần: nạp lúc mở phiên, gửi lại cả context mỗi lượt, hội thoại phình, compact khi chạm ngưỡng, nạp lại project context từ đĩa.",
      source: "https://code.claude.com/docs/en/context-window",
    },
  ],
  sections: [
    {
      title: "Một phiên đầy dần",
      intro: "Context window là mọi thứ Claude thấy trong một request. Năm bước dưới đây lặp lại trong mỗi phiên dài.",
      flow: true,
      points: [
        {
          t: "**Nạp trước khi gõ** — system prompt, tool, CLAUDE.md, auto memory, tên MCP tool và mô tả skill vào context ngay khi mở phiên.",
          why: "Phần này tốn token ở mọi lượt dù bạn chưa làm gì (https://code.claude.com/docs/en/context-window). MCP tool mặc định chỉ nạp tên, định nghĩa đầy đủ nạp khi Claude cần dùng (https://code.claude.com/docs/en/costs). Thân skill chỉ nạp khi skill được gọi; chi tiết ở bài Slash command & skill.",
        },
        {
          t: "**Gửi lại cả context mỗi lượt** — phần đầu khớp với request trước được đọc từ cache, chỉ phần mới được xử lý đầy đủ.",
          why: "API so khớp chính xác phần đầu của request, gọi là prefix. Một thay đổi ở giữa prefix làm mọi thứ phía sau phải xử lý lại; không có cache theo từng file (https://code.claude.com/docs/en/prompt-caching). Vì vậy Claude Code xếp lớp ít đổi lên trước: system prompt và tool, rồi project context, cuối cùng là hội thoại.",
        },
        {
          t: "**Hội thoại phình theo việc** — mỗi file đọc, rule theo path, output của hook và kết quả lệnh nối thêm vào cuối hội thoại.",
          why: "Rule có frontmatter `paths:` và CLAUDE.md ở thư mục con chỉ nạp khi Claude chạm file khớp, nên chúng nằm trong hội thoại chứ không ở project context (https://code.claude.com/docs/en/context-window). Một file log lớn hay output test dài có thể chiếm nhiều hơn cả phần nạp lúc mở phiên.",
        },
        {
          t: "**Chạm ngưỡng auto-compact** — Claude Code tóm tắt hội thoại thành một bản có cấu trúc để phiên chạy tiếp.",
          why: "Ngưỡng này gọi là auto-compact window và mặc định tuỳ model; chạy `/autocompact` không kèm giá trị để xem ngưỡng của phiên (https://code.claude.com/docs/en/model-config). Compact là một request riêng đọc lại cả hội thoại; khi cache còn ấm thì phần đọc này rẻ, khi cache đã hết hạn thì nó tốn như xử lý mới (https://code.claude.com/docs/en/prompt-caching).",
        },
        {
          t: "**Nạp lại từ đĩa** — CLAUDE.md gốc, rule không có `paths:`, auto memory, mô tả skill được đọc lại; hội thoại chỉ còn bản tóm tắt.",
          why: "Plan viết trong plan mode cũng được nạp lại. Trong các file đã đọc hoặc sửa, Claude nhận lại tối đa năm file được sửa đổi gần nhất: file nhỏ kèm nội dung, file lớn chỉ còn đường dẫn để đọc lại. Rule theo path, CLAUDE.md thư mục con và context do hook thêm vào bị tóm tắt cùng hội thoại. Thân skill đã gọi được thêm lại trong giới hạn token, cái cũ nhất bị bỏ trước (https://code.claude.com/docs/en/context-window).",
        },
      ],
    },
    {
      title: "Lệnh xem và dọn context",
      intro: "Các lệnh này là lựa chọn bạn chủ động dùng, không phải bước bắt buộc. Rewind và resume được dạy ở bài Session, checkpoint & rewind.",
      table: {
        head: ["Lệnh", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["`/context`", "Chia context đang dùng theo loại và gợi ý chỗ giảm.", "Muốn biết cái gì chiếm chỗ."],
            why: "Lệnh này cũng cho biết file CLAUDE.md và auto memory nào đã nạp; `/memory` mở các file đó để sửa (https://code.claude.com/docs/en/context-window).",
          },
          {
            cells: ["`/compact <hướng>`", "Tóm tắt hội thoại, giữ phần bạn chỉ định.", "Xong một phần việc, muốn giữ mạch."],
            why: "Ví dụ `/compact focus on the auth bug fix`: bản tóm tắt giữ đúng phần bạn chọn thay vì phần mà lượt compact tự động đoán là quan trọng (https://code.claude.com/docs/en/context-window). Chạy ở chỗ nghỉ tự nhiên để chi phí compact không rơi vào giữa việc (https://code.claude.com/docs/en/prompt-caching).",
          },
          {
            cells: ["`/clear`", "Bỏ hội thoại; phiên mới chỉ còn phần nạp lúc mở.", "Chuyển sang việc không liên quan."],
            why: "Hội thoại cũ chiếm chỗ của file cần cho việc mới và tốn token ở mọi lượt sau (https://code.claude.com/docs/en/costs). `/clear` không tốn gì; nên đặt tên phiên bằng `/rename` trước khi clear để sau này `/resume` lại được.",
          },
          {
            cells: ["`/autocompact <cỡ>`", "Đặt ngưỡng tự compact cho model hiện tại.", "Muốn compact sớm hơn hoặc muộn hơn."],
            why: "Nhận giá trị từ 100K token trở lên, ví dụ `/autocompact 500k`; `/autocompact auto` trả về ngưỡng Anthropic chỉnh cho model. Cũng đặt được bằng setting `autoCompactWindow` (áp cho mọi model), cờ `--autocompact` hoặc biến `CLAUDE_CODE_AUTO_COMPACT_WINDOW` (https://code.claude.com/docs/en/model-config).",
          },
        ],
      },
    },
    {
      title: "Giữ fact qua compact",
      intro: "Sau compact, chỉ những gì nạp từ đĩa còn nguyên văn. Fact phải sống qua phiên dài thì đặt ở nơi được nạp lại.",
      points: [
        {
          t: "Quy ước dự án bắt buộc nằm trong **CLAUDE.md gốc** hoặc rule không có `paths:`, vì hai chỗ này được nạp lại nguyên văn.",
          why: "Rule có `paths:` nằm trong lịch sử hội thoại nên bị tóm tắt mất. Docs khuyên bỏ `paths:` hoặc chuyển rule vào CLAUDE.md gốc nếu nó phải sống qua compact (https://code.claude.com/docs/en/context-window). Cách viết CLAUDE.md ở bài CLAUDE.md, rules & auto memory.",
        },
        {
          t: "Thêm mục `# Compact instructions` vào CLAUDE.md để mọi lần compact giữ cùng loại thông tin.",
          why: "Docs chi phí đưa ví dụ một mục như vậy ở CLAUDE.md gốc, yêu cầu bản tóm tắt tập trung vào output test và thay đổi code (https://code.claude.com/docs/en/costs).",
        },
        {
          t: "Đặt chỉ dẫn quan trọng nhất ở **đầu SKILL.md**, vì skill lớn bị cắt bớt phần cuối khi nạp lại.",
          why: "Sau compact, thân skill được thêm lại trong giới hạn token cho từng skill và tổng; phần bị cắt là phần cuối file, phần đầu được giữ (https://code.claude.com/docs/en/context-window).",
        },
        {
          t: "Sửa CLAUDE.md giữa phiên không đổi context đang chạy; chạy `/clear`, `/compact` hoặc mở lại để nạp bản mới.",
          why: "Claude Code đọc CLAUDE.md gốc và CLAUDE.md cấp user lúc mở phiên rồi giữ trong bộ nhớ, nên sửa file không làm vỡ cache nhưng cũng chưa có hiệu lực (https://code.claude.com/docs/en/prompt-caching).",
        },
      ],
    },
    {
      title: "Cái gì làm vỡ prompt cache",
      intro: "Vỡ cache nghĩa là lượt kế tiếp xử lý lại từ chỗ thay đổi, chậm và tốn hơn một lần. Cache phía API ở bài Prompt caching, batch & chi phí.",
      table: {
        head: ["Hành động", "Cache", "Vì sao"],
        rows: [
          {
            cells: ["Đổi model bằng `/model`", "Đọc lại toàn bộ.", "Mỗi model có cache riêng."],
            why: "Lượt sau đọc cả lịch sử không trúng cache dù nội dung y hệt. `opusplan` dùng Opus trong plan mode và Sonnet khi thực thi, nên mỗi lần bật tắt plan mode là một lần đổi model (https://code.claude.com/docs/en/prompt-caching).",
          },
          {
            cells: ["Đổi effort giữa phiên", "Tuỳ model và nhà cung cấp.", "Trên đa số model, mỗi mức effort có cache riêng."],
            why: "Một số model mới qua API key hoặc gói Claude giữ được cache khi đổi effort; danh sách nằm ở docs và thay đổi theo phiên bản. Khi cache còn ấm và việc đổi sẽ làm vỡ nó, Claude Code hỏi xác nhận trước (https://code.claude.com/docs/en/prompt-caching).",
          },
          {
            cells: ["Bật hoặc tắt fast mode", "Lượt sau không dùng được cache của tốc độ kia.", "Fast mode và tốc độ thường có cache riêng."],
            why: "Lần đầu bật fast mode trong một hội thoại, cả hội thoại tới đó bị tính như một lần ghi cache theo giá fast mode, nên bật ở đầu phiên là rẻ nhất (https://code.claude.com/docs/en/fast-mode).",
          },
          {
            cells: ["Thêm hoặc gỡ MCP server", "Giữ, nếu tool search đang hoãn nạp tool.", "Định nghĩa tool nằm ở lớp system prompt."],
            why: "Mặc định trên model hỗ trợ, tool search giữ danh sách tool từ request đầu cho cả hội thoại. Khi tool được nạp sẵn, thêm định nghĩa hay cố ý gỡ một tool đều làm vỡ cache (https://code.claude.com/docs/en/prompt-caching).",
          },
          {
            cells: ["Compact", "Dựng lại lớp project context và hội thoại.", "Lịch sử mới ngắn hơn, không chung prefix cũ."],
            why: "Lớp system prompt vẫn đọc từ cache; project context được nạp lại từ đĩa và cache cùng hội thoại nên dựng lại dù file không đổi (https://code.claude.com/docs/en/prompt-caching).",
          },
          {
            cells: ["Sửa file, đổi permission mode, gọi skill, `/rewind`", "Giữ nguyên.", "Chỉ nối vào cuối hoặc quay về prefix đã cache."],
            why: "Skill và command được chèn như tin nhắn tại lúc gọi. `/rewind` cắt hội thoại về một lượt trước, nên request sau trúng cache cũ. Subagent có cache riêng và không đụng cache của phiên chính (https://code.claude.com/docs/en/prompt-caching).",
          },
        ],
      },
    },
    {
      title: "Cache sống bao lâu",
      points: [
        {
          t: "Cache hết hạn sau một khoảng không hoạt động (**TTL**: 5 phút hoặc 1 giờ); mỗi request trúng cache đặt lại đồng hồ.",
          why: "TTL 1 giờ giữ cache qua quãng nghỉ dài nhưng ghi cache đắt hơn, nên chỉ có lợi khi bạn hay rời phiên rồi quay lại (https://code.claude.com/docs/en/prompt-caching).",
        },
        {
          t: "Mặc định chỉ hội thoại chính trên gói Claude, khi còn trong hạn mức, được TTL 1 giờ; còn lại dùng 5 phút.",
          why: "API key, cloud provider và request của subagent dùng 5 phút; khi vượt hạn mức gói và chuyển sang usage credits, hội thoại chính cũng về 5 phút. Đặt `promptCacheTtl` (hội thoại chính) hoặc `subagentPromptCacheTtl` thành `5m` hay `1h` để tự chọn; biến môi trường tương ứng là `CLAUDE_CODE_PROMPT_CACHE_TTL` và `CLAUDE_CODE_SUBAGENT_PROMPT_CACHE_TTL` (https://code.claude.com/docs/en/prompt-caching).",
        },
        {
          t: "Lượt đầu sau quãng nghỉ dài hơn TTL xử lý lại cả context, nên chậm và tốn hơn hẳn các lượt khác.",
          why: "Vì vậy `/compact` một phiên cũ vừa resume là lúc compact tốn nhất: không còn cache để đọc (https://code.claude.com/docs/en/prompt-caching).",
        },
      ],
    },
    {
      title: "Chọn model trong Claude Code",
      intro: "Alias trỏ tới phiên bản model khác nhau theo phiên bản Claude Code và nhà cung cấp. Họ model và cách chọn ở bài Họ model Claude & cách chọn.",
      table: {
        head: ["Alias", "Nghĩa", "Hợp với"],
        rows: [
          ["`default`", "Model mặc định cho loại tài khoản của bạn.", "Không muốn tự chọn."],
          {
            cells: ["`opus`", "Opus, model docs khuyên dùng để bắt đầu việc code phức tạp.", "Việc nhiều bước, cần suy luận."],
            why: "Docs chi phí khuyên bắt đầu với Opus cho phần lớn việc code nhiều bước, rồi chuyển sang Sonnet cho việc nhẹ, phạm vi rõ (https://code.claude.com/docs/en/costs). Alias nào trỏ tới phiên bản nào thay đổi theo bản Claude Code; xem bảng alias ở https://code.claude.com/docs/en/model-config.",
          },
          ["`sonnet`", "Sonnet, rẻ hơn Opus.", "Việc nhẹ, phạm vi rõ."],
          ["`haiku`", "Haiku, nhanh và nhẹ nhất.", "Việc đơn giản, subagent làm việc lặt vặt."],
          {
            cells: ["`opusplan`", "Opus trong plan mode, Sonnet khi thực thi.", "Muốn kế hoạch tốt, thực thi rẻ."],
            why: "Biến `ANTHROPIC_DEFAULT_OPUS_MODEL` và `ANTHROPIC_DEFAULT_SONNET_MODEL` quyết định hai model này trỏ tới phiên bản nào (https://code.claude.com/docs/en/model-config).",
          },
          {
            cells: ["Hậu tố `[1m]`", "Bật context 1M token cho model chỉ hỗ trợ qua biến thể này.", "Cần cửa sổ lớn hơn chứ không phải hội thoại ngắn hơn."],
            why: "Nhiều model mới dùng 1M mặc định, không cần hậu tố; quyền dùng 1M tuỳ gói (https://code.claude.com/docs/en/model-config). Cửa sổ lớn hơn không làm mỗi lượt rẻ hơn, nên vẫn phải dọn context.",
          },
        ],
      },
      points: [
        {
          t: "Thứ tự ưu tiên: `/model` trong phiên, rồi `claude --model`, rồi biến `ANTHROPIC_MODEL`, rồi trường `model` trong settings.",
          why: "Thứ tự này lấy từ mục Setting your model; nếu không có cách nào ở trên, phiên mới dùng biến `ANTHROPIC_DEFAULT_MODEL`; model đang chạy hiện trong `/status` và trong status line nếu bạn cấu hình (https://code.claude.com/docs/en/model-config).",
        },
        {
          t: "Subagent mặc định **kế thừa model** của phiên chính; đặt `model: haiku` trong định nghĩa subagent cho việc đơn giản.",
          why: "Chuyển phiên chính sang Opus thì subagent kế thừa cũng chạy Opus. Biến `CLAUDE_CODE_SUBAGENT_MODEL` đặt model mặc định cho subagent không được gán model cách khác (https://code.claude.com/docs/en/model-config). Cách viết subagent ở bài Subagent trong Claude Code.",
        },
      ],
    },
    {
      title: "Effort, fast mode, advisor và Code Mode",
      intro: "Bốn nút chỉnh này đổi tốc độ, độ sâu suy luận hoặc số token mà không đổi model chính. Khái niệm effort và thinking ở bài Thinking & effort.",
      table: {
        head: ["Cơ chế", "Đổi gì", "Cái giá", "Bật bằng"],
        rows: [
          {
            cells: ["Effort", "Độ sâu suy luận của model.", "Mức cao suy nghĩ lâu hơn và tốn token hơn.", "`/effort <mức>`, `--effort`."],
            why: "Các mức gồm `low`, `medium`, `high`, `max`, một số model có thêm `xhigh`; mặc định tuỳ model. Thinking token tính như output token: hạ effort là cách chính để giảm; `MAX_THINKING_TOKENS` chỉ có tác dụng với model dùng ngân sách thinking cố định (https://code.claude.com/docs/en/costs). Biến `CLAUDE_CODE_EFFORT_LEVEL` thắng mọi cách đặt khác. Có chữ `ultrathink` trong prompt thì chỉ lượt đó suy luận sâu hơn; \"think hard\" không phải từ khoá (https://code.claude.com/docs/en/model-config).",
          },
          {
            cells: ["Fast mode", "Cùng model, cấu hình API ưu tiên tốc độ.", "Giá mỗi token cao hơn, cache riêng.", "`/fast`."],
            why: "Chất lượng giữ nguyên vì vẫn là model đó; chỉ một số model hỗ trợ. Trên gói Claude, fast mode trừ vào usage credits chứ không vào hạn mức gói. Hợp với debug trực tiếp, không hợp với CI hay việc tự chạy lâu (https://code.claude.com/docs/en/fast-mode).",
          },
          {
            cells: ["Advisor", "Model mạnh hơn góp ý ở điểm quyết định.", "Mỗi lần gọi, advisor đọc lại cả hội thoại và không dùng cache.", "`/advisor opus`, `advisorModel`, `--advisor`."],
            why: "Claude tự quyết khi nào hỏi advisor, thường trước khi chọn hướng, khi lỗi lặp lại, hoặc trước khi báo xong. Bật tắt `/advisor` không làm vỡ cache của model chính. Tính năng thử nghiệm, chỉ có trên một số nhà cung cấp (https://code.claude.com/docs/en/advisor).",
          },
          {
            cells: ["Code Mode", "Claude viết JavaScript gọi nhiều tool trong một bước.", "Còn thử nghiệm, chỉ chạy trong terminal, nhiều giới hạn.", "`CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`."],
            why: "Một đoạn code có thể chạy lệnh song song, lọc kết quả rồi chỉ trả phần Claude cần đọc. Phiên Code Mode chỉ resume được khi Code Mode còn bật; tính năng có thể đổi hoặc bị gỡ (https://code.claude.com/docs/en/code-mode).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: model, advisor và status line",
      intro: "Settings của user đặt Sonnet làm model chính, Opus làm advisor, và một script status line để luôn thấy phần trăm context.",
      code: {
        lang: "json",
        lines: [
          "{",
          ["  \"model\": \"sonnet\",", "/model trong phiên vẫn thắng"],
          ["  \"advisorModel\": \"opus\",", "phải xếp hạng ngang hoặc trên model chính"],
          "  \"statusLine\": {",
          "    \"type\": \"command\",",
          ["    \"command\": \"~/.claude/statusline.sh\"", "đọc JSON phiên từ stdin"],
          "  }",
          "}",
        ],
      },
      points: [
        {
          t: "Script status line đọc `context_window.used_percentage` để hiện mức đầy so với ngưỡng auto-compact.",
          why: "Trong phiên local, `used_percentage` là tỉ lệ token đầu vào so với auto-compact window, hoặc so với cả cửa sổ khi tắt auto-compact (https://code.claude.com/docs/en/statusline). Trường `cost.total_cost_usd` là ước tính tính trên máy, có thể khác hoá đơn.",
        },
      ],
    },
    {
      title: "Theo dõi usage",
      table: {
        head: ["Chỗ xem", "Cho biết gì"],
        rows: [
          {
            cells: ["`/usage`, khối Session", "Token và chi phí ước tính của phiên, theo từng model."],
            why: "Số tiền được tính trên máy theo giá niêm yết nên chỉ là ước tính; với gói Pro, Max, Ultra con số này không dùng để tính tiền. Tổng số được đặt lại khi `/clear` mở phiên mới (https://code.claude.com/docs/en/costs).",
          },
          {
            cells: ["Dòng `Prompt cache (main)`", "Tỉ lệ token đầu vào đọc từ cache, số lần trượt, cache còn ấm không."],
            why: "Khi xác định được, dòng này nêu nguyên nhân khả dĩ của lần trượt cuối, ví dụ `likely cause: tool definitions changed`. Nó chỉ tính hội thoại chính, không tính subagent (https://code.claude.com/docs/en/costs).",
          },
          {
            cells: ["`/usage` trên gói trả phí", "Phần usage của skill, subagent, plugin, MCP server, kèm gợi ý."],
            why: "Mỗi gợi ý ghi phần usage nó áp vào, không phải phần tiết kiệm được. Nhấn `f` để Claude Code tự làm những gợi ý nó làm được (https://code.claude.com/docs/en/costs).",
          },
          {
            cells: ["Số token cạnh spinner", "Output lượt hiện tại đã sinh ra, kể cả thinking."],
            why: "Con số này không tính prompt hay lịch sử gửi đi, và đặt lại về 0 ở đầu mỗi lượt (https://code.claude.com/docs/en/costs). Giới hạn chi tiêu cho cả tổ chức ở bài Triển khai Claude Code cho tổ chức.",
          },
        ],
      },
    },
    {
      title: "Giảm token cho một phiên",
      points: [
        {
          t: "Giữ CLAUDE.md dưới khoảng 200 dòng; quy trình riêng như review PR hay migration chuyển sang skill.",
          why: "CLAUDE.md nạp ở mọi lượt dù việc đang làm không liên quan, còn skill chỉ nạp khi được gọi (https://code.claude.com/docs/en/costs).",
        },
        {
          t: "Ưu tiên CLI như `gh`, `aws` thay cho MCP server khi có; tắt server không dùng bằng `/mcp`.",
          why: "CLI không thêm danh sách tool nào vào context, Claude chỉ chạy lệnh (https://code.claude.com/docs/en/costs).",
        },
        {
          t: "Dùng hook lọc output dài trước khi Claude đọc, ví dụ chỉ giữ dòng `ERROR` của file log.",
          why: "Docs đưa ví dụ hook `PreToolUse` cắt output test còn 100 dòng cuối, giảm từ hàng chục nghìn token xuống vài trăm (https://code.claude.com/docs/en/costs). Cách viết hook ở bài Hook: ép luật bằng code.",
        },
        {
          t: "Giao việc ồn như chạy test, đọc log, tra docs cho **subagent**; chỉ bản tóm tắt quay về phiên chính.",
          why: "Output dài nằm trong context riêng của subagent. Request của subagent vẫn tính vào usage, nên chọn model nhỏ cho nó khi được (https://code.claude.com/docs/en/costs).",
        },
        {
          t: "Prompt cụ thể và dùng plan mode cho việc phức tạp để Claude không quét rộng hoặc làm lại.",
          why: "\"improve this codebase\" khiến Claude quét rộng; \"add input validation to the login function in auth.ts\" cho phép đọc ít file. Nhấn Escape sớm khi Claude đi sai hướng (https://code.claude.com/docs/en/costs). Thói quen làm việc ở bài Làm việc hiệu quả với Claude Code.",
        },
        {
          t: "Để ý việc chạy ngầm khi bạn vắng mặt: scheduled task, kiểm tra lệnh nền, tin từ phiên khác đều gửi cả context.",
          why: "Mỗi lần như vậy là một lượt mới mang toàn bộ hội thoại. Phiên đã mở hàng giờ tốn hạn mức nhiều hơn mức hoạt động bạn thấy (https://code.claude.com/docs/en/costs).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Chọn model, effort và fast mode ở đầu phiên; giữa việc chỉ đổi khi thật cần.",
      why: "Đổi model hay bật fast mode giữa phiên buộc lượt sau đọc lại toàn bộ hội thoại không trúng cache (https://code.claude.com/docs/en/prompt-caching).",
    },
    {
      t: "Muốn bỏ hẳn một hướng đi sai thì `/rewind` hoặc `/clear`, đừng `/compact`.",
      why: "Compact là request lớn và dựng cache mới; rewind quay về prefix đã cache, còn `/clear` không tốn gì (https://code.claude.com/docs/en/prompt-caching).",
    },
  ],
  cards: [
    [
      "Vì sao sửa CLAUDE.md giữa phiên chưa có hiệu lực?",
      "Claude Code đọc CLAUDE.md lúc mở phiên rồi giữ trong bộ nhớ. Chạy `/clear`, `/compact` hoặc mở lại phiên để nạp bản mới.",
    ],
    [
      "Một quy ước phải còn nguyên sau nhiều lần compact. Đặt ở đâu?",
      "Trong CLAUDE.md gốc hoặc rule không có `paths:`. Hai chỗ này được nạp lại từ đĩa; rule theo path bị tóm tắt cùng hội thoại.",
    ],
    [
      "Advisor khác `opusplan` thế nào?",
      "Advisor được Claude gọi ở điểm quyết định giữa việc. `opusplan` dùng Opus suốt plan mode rồi chuyển sang Sonnet khi thực thi.",
    ],
  ],
});
