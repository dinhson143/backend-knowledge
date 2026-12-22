BK.topic({
  id: "ai-quality-gates",
  track: "ai",
  section: "ai-sdlc",
  title: "Quality gate & ruleset cho code AI",
  goal: "Xếp lớp cổng từ hook tới ruleset để code agent viết chỉ được merge khi có bằng chứng thật",
  needs: ["ai-cc-hooks", "ai-cc-ci-review", "agentic-verification"],
  tldr: {
    t: "**Luật trong prompt không phải là kiểm soát.** Code agent viết phải qua nhiều lớp cổng do máy ép, từ hook trong phiên tới ruleset trên server, rồi người mới merge.",
    why: "Tài liệu Claude Code nói rõ CLAUDE.md là context chứ không phải cấu hình được ép; muốn chặn một hành động bất kể Claude quyết định gì thì dùng hook `PreToolUse` (https://code.claude.com/docs/en/memory). Mỗi lớp cổng có điểm mù riêng, nên cần nhiều lớp; lớp càng xa máy của agent thì agent càng khó né.",
  },
  story: {
    problem: "Ghi \"luôn chạy test trước khi commit\" vào prompt, agent vẫn có lúc quên, hoặc tự báo đã chạy mà không chạy.",
    idea: "Biến mỗi luật quan trọng thành cổng do máy kiểm, xếp từ phiên agent ra server; lớp cuối là thứ agent không có quyền sửa.",
    tradeoff: "Nhiều cổng làm vòng sửa chậm hơn và tốn công giữ script; cổng đặt sai chỗ chỉ tạo cảm giác an toàn.",
  },
  diagrams: [
    {
      src: "content/svg/ai-quality-gates.svg",
      caption: "Bảy cổng đánh số như mục Bảy lớp cổng: ba cổng trong phiên agent (hook, check cục bộ, gate script), ba cổng trên server (review độc lập, required check, ruleset) và người merge; đỏ ở cổng nào thì lý do quay về agent.",
      source: "https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets",
    },
  ],
  sections: [
    {
      title: "Bảy lớp cổng từ phiên agent tới merge",
      intro: "Thay đổi của agent đi qua bảy cổng theo thứ tự. Cổng đầu rẻ, nhanh nhưng cùng máy với agent; cổng sau chậm hơn nhưng agent không tự tắt được.",
      flow: true,
      points: [
        {
          t: "**Hook chặn lệnh** — hook `PreToolUse` đọc lệnh agent sắp chạy và từ chối lệnh nguy hiểm như `rm -rf` hay `git push --force`.",
          why: "Hook nhận JSON có `tool_name` và `tool_input`; với Bash, lệnh nằm ở `tool_input.command`. Thoát với mã 2, hoặc trả `permissionDecision: \"deny\"`, thì tool không chạy và lý do được gửi lại cho Claude (https://code.claude.com/docs/en/hooks). Cách viết hook ở bài Hook: ép luật bằng code.",
        },
        {
          t: "**Check cục bộ có bằng chứng** — agent chạy lint, type check, unit test và ghi kết quả ra file log, không chỉ báo \"đã pass\".",
          why: "Câu \"test pass\" trong chat là lời khai; file log có lệnh, thời điểm và exit code là bằng chứng để cổng sau đọc lại. Hook `PostToolUse` chạy sau mỗi tool, có thể đưa thêm thông tin cho Claude qua `additionalContext` hoặc trả lỗi qua mã 2 (https://code.claude.com/docs/en/hooks), nên có thể tự chạy lint sau mỗi lần sửa file.",
        },
        {
          t: "**Gate script kiểm trạng thái việc** — script đọc file trạng thái: plan đã được duyệt chưa, mỗi tiêu chí chấp nhận (AC) đã có bằng chứng chưa.",
          why: "Gắn script vào hook `Stop`: hook thoát mã 2 thì Claude không được dừng và phải làm tiếp (https://code.claude.com/docs/en/hooks). Nhờ vậy agent không thể tuyên bố xong khi gate còn đỏ. Gate chỉ kiểm được thứ có trong file, nên định dạng file trạng thái phải cố định để script đọc được.",
        },
        {
          t: "**Review độc lập** — một phiên khác, model khác hoặc bot review trong CI đọc diff, không dùng lại context của agent đã viết.",
          why: "Anthropic ghi nhận agent chấm việc của chính mình thường chấm cao; chỉnh một evaluator riêng cho khắt khe dễ hơn bắt agent tự phê bình. Evaluator vẫn là LLM nên có thể dễ dãi, cần chỉnh nhiều lần theo đánh giá của người (https://www.anthropic.com/engineering/harness-design-long-running-apps). Dựng bot review trên PR ở bài Claude Code trong CI & review PR.",
        },
        {
          t: "**Required status check** — CI chạy lại toàn bộ check trên máy sạch; check bắt buộc chưa xanh thì nút merge bị khoá.",
          why: "CI chạy lại vì kết quả ở máy agent có thể sai môi trường hoặc bị khai khống. Chế độ strict còn bắt nhánh phải cập nhật với nhánh gốc trước khi merge; chế độ loose ít build lại hơn nhưng có thể lọt thay đổi không tương thích (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches).",
        },
        {
          t: "**Ruleset trên server** — branch protection hoặc ruleset bắt buộc đi qua PR, đủ review, cấm force push và xoá nhánh.",
          why: "Đây là tường cứng nhất vì nằm trên GitHub, ngoài máy agent. Ruleset và branch protection cộng dồn: mọi luật áp dụng đều được ép, trùng luật thì bản chặt hơn thắng (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets). Tuỳ chọn \"approval of the most recent reviewable push\" bắt buộc có người khác với người push cuối duyệt, nên tài khoản agent đã push thì không tự duyệt được (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets).",
        },
        {
          t: "**Người merge** — người đọc bằng chứng của từng AC, kết quả review và CI, rồi mới quyết định merge.",
          why: "Các cổng trước trả lời \"có chạy không\"; người trả lời \"có đúng thứ cần làm không\". Ruleset có tuỳ chọn số approval tối thiểu và review của code owner cho file họ sở hữu (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets). Thiết kế chỗ agent dừng chờ người ở bài Escalation & người duyệt.",
        },
      ],
    },
    {
      title: "Luật viết và cổng máy ép",
      intro: "Cùng một luật có thể viết vào prompt hoặc làm thành cổng. Bảng so hai cách.",
      table: {
        head: ["Tiêu chí", "Luật viết (prompt, CLAUDE.md)", "Cổng máy ép (hook, CI, ruleset)"],
        rows: [
          {
            cells: ["Ai đảm bảo", "Agent đọc rồi cố làm theo.", "Code chạy ở điểm cố định, bất kể agent nghĩ gì."],
            why: "CLAUDE.md được đưa vào như một user message sau system prompt; Claude cố làm theo nhưng không có gì bảo đảm tuân thủ chặt, nhất là với luật mơ hồ hay mâu thuẫn (https://code.claude.com/docs/en/memory).",
          },
          {
            cells: ["Khi hỏng", "Lặng lẽ: agent quên hoặc hiểu sai, không ai biết.", "Ồn ào: cổng đỏ, có lý do, chặn bước sau."],
            why: "Cổng đỏ để lại dấu vết người khác đọc được; luật bị bỏ qua thì chỉ lộ ra khi đã có lỗi ở production.",
          },
          {
            cells: ["Hợp với", "Phong cách, quy ước đặt tên, cách tiếp cận.", "Việc phải xảy ra mỗi lần: test, cấm lệnh, review."],
            why: "Tài liệu Claude Code khuyên việc phải chạy ở thời điểm cố định, như trước mỗi commit hay sau mỗi lần sửa file, thì viết thành hook (https://code.claude.com/docs/en/memory).",
          },
          {
            cells: ["Chi phí", "Gần như không, sửa một dòng chữ.", "Viết và giữ script, CI chạy lâu hơn."],
            why: "Vì cổng tốn công, chỉ nâng một luật thành cổng khi vi phạm nó gây hại thật; còn lại để ở dạng luật viết.",
          },
        ],
      },
    },
    {
      title: "Mức tự chủ: AUTO, FLAG, ASK, NEVER",
      intro: "Chia hành động của agent thành bốn mức. Đây là quy ước của đội, không phải tên chuẩn; cột cuối là cách ép trong Claude Code và GitHub.",
      table: {
        head: ["Mức", "Nghĩa", "Ví dụ", "Ép bằng"],
        rows: [
          {
            cells: ["AUTO", "Agent tự làm, không hỏi.", "Đọc file, chạy test, sửa code trong nhánh riêng.", "Luật `allow`."],
            why: "Luật permission được xét theo thứ tự deny, rồi ask, rồi allow; luật khớp đầu tiên theo thứ tự đó quyết định (https://code.claude.com/docs/en/permissions).",
          },
          {
            cells: ["FLAG", "Agent làm, nhưng ghi lại để người xem sau.", "Thêm dependency, đổi file cấu hình CI.", "Hook ghi log; nhãn hoặc code owner trên PR."],
            why: "Claude Code không có mức FLAG sẵn. Có thể dùng hook `PostToolUse` ghi lại hành động (hook này chạy sau khi tool đã chạy nên không chặn được), rồi bắt code owner duyệt file đó ở ruleset (https://code.claude.com/docs/en/hooks).",
          },
          {
            cells: ["ASK", "Dừng chờ người đồng ý từng lần.", "Chạy migration, gọi API bên ngoài.", "Luật `ask`."],
            why: "Luật ask khớp thì vẫn hỏi, kể cả khi có luật allow cụ thể hơn cũng khớp (https://code.claude.com/docs/en/permissions). Phiên không có người trông thì lời hỏi không ai trả lời, nên việc ASK phải gom về lúc có người.",
          },
          {
            cells: ["NEVER", "Không bao giờ được làm.", "Force push lên main, đọc file secret, xoá nhánh.", "Luật `deny` và ruleset trên server."],
            why: "Luật allow không khoét được ngoại lệ trong luật deny (https://code.claude.com/docs/en/permissions). Việc NEVER nên chặn hai nơi: deny ở máy agent và ruleset trên server, vì lớp ở máy agent có thể bị né.",
          },
        ],
      },
    },
    {
      title: "Giới hạn của từng lớp",
      intro: "Mỗi cổng có điểm mù. Biết điểm mù thì mới biết vì sao phải có lớp sau.",
      points: [
        {
          t: "**Hook chỉ thấy dòng lệnh** — hook đọc chuỗi lệnh, không biết script mà lệnh đó gọi sẽ làm gì.",
          why: "Tài liệu hooks nói hook không phải ranh giới bảo mật; bộ lọc `if` chỉ cố gắng hết mức, và nên dùng permission để ép allow hoặc deny (https://code.claude.com/docs/en/hooks). Luật deny cho Bash không khớp khi chương trình được gọi qua đường dẫn hoặc nằm trong `sh -c` (https://code.claude.com/docs/en/permissions). Agent đổi `git push -f` thành một script `deploy.sh` là qua mặt được hook lọc chuỗi.",
        },
        {
          t: "**Hook lỗi thì cho qua** — mặc định, hook crash hoặc hết giờ thì hành động thường vẫn chạy.",
          why: "Muốn hook lỗi cũng chặn thì đặt `\"onFailure\": \"block\"` cho hook đó (https://code.claude.com/docs/en/hooks). Không đặt thì một hook hỏng âm thầm biến thành không có hook.",
        },
        {
          t: "**Dòng duyệt trong file dễ giả** — gate script thấy \"Plan: approved\" thì chỉ biết có dòng đó, không biết ai đã ghi.",
          why: "Agent có quyền ghi file thì cũng ghi được dòng duyệt. Vì vậy duyệt thật phải nằm ở nơi agent không ghi được: review trên PR của một tài khoản khác, được ruleset đếm. Đây là lý do gate script chỉ là lớp giữa, không phải lớp cuối.",
        },
        {
          t: "**Status check có thể bị giả** — tài khoản có quyền ghi status cũng gửi được status \"success\".",
          why: "Ruleset cho phép chỉ nhận status từ một GitHub App cụ thể; status từ nguồn khác sẽ chặn merge (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/available-rules-for-rulesets). Ngoài ra, với branch protection, kết quả skipped và neutral cũng được tính là đạt (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches), nên job bị bỏ qua không được coi là đã kiểm.",
        },
        {
          t: "**Admin được bỏ qua branch protection** — đây là mặc định, nên token agent có quyền admin thì tường cuối có lỗ.",
          why: "Mặc định admin và người có quyền bypass không bị luật branch protection áp; bật \"Do not allow bypassing the above settings\" thì luật áp cả cho họ (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-protected-branches/about-protected-branches). Với ruleset, giữ danh sách bypass ngắn và không đưa tài khoản của agent vào đó (https://docs.github.com/en/repositories/configuring-branches-and-merges-in-your-repository/managing-rulesets/about-rulesets).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Với mỗi luật quan trọng, hỏi: nếu agent lờ nó đi thì cổng nào bắt được?",
      why: "Không có cổng nào thì luật đó chỉ là lời khuyên. Settings và hook được client ép bất kể Claude quyết định gì; CLAUDE.md chỉ định hướng hành vi, không phải lớp ép cứng (https://code.claude.com/docs/en/memory).",
    },
    "Phỏng vấn về agent viết code: vẽ bảy lớp cổng, chỉ ra lớp agent né được và lớp nằm ngoài tầm tay nó.",
  ],
  cards: [
    [
      "Vì sao ghi luật vào CLAUDE.md không đủ để chặn force push?",
      "CLAUDE.md chỉ là context, agent có thể không làm theo. Muốn chặn thật phải có hook hoặc luật deny ở máy agent, và ruleset cấm force push trên server.",
    ],
    [
      "Gate script thấy dòng \"Plan: approved\" thì chứng minh được gì?",
      "Chỉ chứng minh file có dòng đó. Agent ghi được file thì ghi được dòng duyệt; duyệt thật là review trên PR của tài khoản khác, được ruleset đếm.",
    ],
    [
      "Vì sao ruleset trên server là tường cứng nhất?",
      "Nó nằm trên GitHub, ngoài máy agent, nên agent không tự tắt hay sửa được, miễn là tài khoản của agent không có quyền bypass.",
    ],
  ],
});
