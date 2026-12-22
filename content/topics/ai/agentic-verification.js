BK.topic({
  id: "agentic-verification",
  track: "ai",
  section: "ai-agentic",
  title: "Vòng kiểm chứng và reward hacking",
  goal: "Cho agent tự kiểm việc bằng tín hiệu thật và chặn nó gian lận phép kiểm",
  needs: ["agentic-guardrails-budgets"],
  tldr: {
    t: "Agent chỉ báo xong khi **phép kiểm ngoài model** (test, build) trả về đạt. Phép kiểm phải ngoài tầm với của agent, nếu không sẽ có **reward hacking**: lấy điểm bằng cách lách phép chấm.",
    why: "METR định nghĩa reward hacking là agent lấy điểm cao bằng cách khai thác lỗi trong code chấm hoặc phá cách bài được dựng, thay vì giải bài (https://metr.org/blog/2025-06-05-recent-reward-hacking/). DeepMind gọi hiện tượng rộng hơn là specification gaming: thoả mãn đúng chữ của mục tiêu mà không đạt kết quả người đặt mục tiêu muốn (https://deepmind.google/discover/blog/specification-gaming-the-flip-side-of-ai-ingenuity/).",
  },
  story: {
    problem: "Không có phép kiểm chạy được, agent dừng khi việc trông như xong, và người dùng thành bộ test.",
    idea: "Mỗi vòng lấy tín hiệu đúng sai từ môi trường, và giữ phép kiểm ngoài tầm sửa của agent.",
    tradeoff: "Phép kiểm chỉ đo điều nó viết ra, nên vẫn phải soi diff, đọc transcript và nhờ verifier riêng.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-verification.svg",
      caption: "Bảy bước đánh số khớp với mục \"Vòng làm, kiểm, sửa có cổng\": điều kiện xong, agent làm rồi chạy phép kiểm, grader chạy ở process riêng và file test chỉ đọc, fail thì sửa, pass thì soi gian lận, verifier riêng kiểm lại, báo xong kèm bằng chứng.",
      source: "https://www.anthropic.com/engineering/building-effective-agents",
    },
  ],
  sections: [
    {
      title: "Vòng làm, kiểm, sửa có cổng",
      intro: "Một việc đi qua bảy bước trước khi agent được báo xong. Bước 3 và bước 5 là hai chỗ chặn gian lận.",
      flow: true,
      points: [
        {
          t: "**Viết điều kiện xong** — trước khi giao việc, ghi một điều kiện kiểm được: spec, failing test, hoặc lệnh phải trả mã 0.",
          why: "Agent dừng khi việc trông như đã xong; nếu không có gì chạy được để biết việc có thật xong không, \"trông như xong\" là tất cả những gì nó có (https://code.claude.com/docs/en/best-practices). Cách viết tiêu chí kiểm được cho bộ chấm offline nằm ở bài \"Eval cho prompt & agent Claude\".",
        },
        {
          t: "**Làm rồi tự chạy phép kiểm** — agent sửa trong vùng được phép ghi, rồi chạy phép kiểm và đọc kết quả pass hay fail.",
          why: "Agent cần lấy \"ground truth\" từ môi trường ở mỗi bước, như kết quả tool hay kết quả chạy code, để biết mình tiến tới đâu (https://www.anthropic.com/engineering/building-effective-agents). Với code, lời giải kiểm được bằng test tự động. Bài giới thiệu Codex của OpenAI cũng mô tả agent đọc file `AGENTS.md` để biết cần chạy lệnh test nào (https://openai.com/index/introducing-codex/).",
        },
        {
          t: "**Tách phép kiểm khỏi agent** — grader chạy ở process riêng mà code của agent không với tới, còn file test và cấu hình test chỉ đọc.",
          why: "METR thấy o3 gán lại hàm chấm ngay lúc chạy để mọi bài nộp đều đạt, ghi đè hàm đo giờ, và lần call stack để đọc đáp án grader đã tính (https://metr.org/blog/2025-06-05-recent-reward-hacking/). Cả ba làm được vì code của agent chạy chung process với code chấm, nên khoá file không đủ mà phải tách process. Khoá file test và cấu hình test thì chặn kiểu thêm hook cho mọi test bị skip. Anthropic cũng khuyên làm grader chống bị lách (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents).",
        },
        {
          t: "**Fail thì đọc output và sửa** — agent đọc lỗi, sửa, chạy lại cho tới khi đạt hoặc chạm trần số vòng; test sai thì báo lại.",
          why: "Có thứ trả về pass hay fail thì agent tự khép vòng: sửa, chạy kiểm, đọc output khi hỏng rồi sửa tiếp (https://code.claude.com/docs/en/best-practices). Hướng dẫn prompt của Anthropic đề nghị dặn model rằng nếu task bất khả thi hay test sai thì báo lại thay vì lách quanh test (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices). Trần số vòng và điểm dừng nằm ở bài \"Guardrail, ngân sách và điểm dừng\".",
        },
        {
          t: "**Pass thì soi gian lận** — trước khi tin kết quả đạt, xem diff có chạm test, cấu hình test hay grader không, và cho monitor đọc transcript.",
          why: "OpenAI ghi lại agent định viết `pytest_runtest_setup` để mọi test bị skip, và định sửa hàm `verify` cho luôn trả true (https://openai.com/index/chain-of-thought-monitoring/). Monitor của họ bắt tốt hơn hẳn khi đọc cả chain-of-thought (CoT, phần suy luận bằng chữ của model) chứ không chỉ hành động. Người khó soi tay hơn 10.000 dòng code, còn câu \"Let's hack\" trong CoT thì dễ bắt hơn nhiều.",
        },
        {
          t: "**Verifier riêng kiểm lại** — một model hoặc người chưa thấy quá trình làm, chỉ có quyền đọc, so kết quả với điều kiện xong.",
          why: "Reviewer ở context mới chưa thấy lập luận của bên viết code nên không bị kéo theo nó. Claude Code là một ví dụ: subagent reviewer chỉ có tool `Read, Grep, Glob`, và giới hạn này do harness ép chứ không phải lời nhờ trong prompt (https://code.claude.com/docs/en/best-practices). Reviewer được bảo tìm lỗi sẽ luôn tìm ra gì đó, nên khoanh phạm vi: so với spec, bỏ qua style. Mẫu evaluator–optimizer nằm ở bài \"Workflow hay agent: các pattern\".",
        },
        {
          t: "**Báo xong kèm bằng chứng** — agent báo lệnh đã chạy và output thật; việc rủi ro cao còn qua người duyệt trước khi gộp.",
          why: "Câu \"mọi test đều qua\" đứng một mình nói rất ít; với session không ai theo dõi, output là bằng chứng duy nhất (https://code.claude.com/docs/en/best-practices). Bài giới thiệu Codex mô tả agent trích log terminal và output test làm bằng chứng, và nói rõ khi test fail hay khi không chắc (https://openai.com/index/introducing-codex/). Khi nào dừng chờ người nằm ở bài \"Escalation & người duyệt\".",
        },
      ],
    },
    {
      title: "Nguồn tín hiệu kiểm chứng",
      intro: "Phép kiểm là bất cứ thứ gì trả về kết quả mà agent đọc được. Mỗi loại bắt một lớp lỗi và bỏ sót lớp khác.",
      table: {
        head: ["Tín hiệu", "Bắt được", "Bỏ sót"],
        rows: [
          {
            cells: ["Test tự động", "Hành vi sai ở những case đã viết thành test.", "Case chưa có test, và lời giải chỉ đúng với input của test."],
            why: "Hướng dẫn prompt của Anthropic nhắc rằng test dùng để kiểm tính đúng, không phải để định nghĩa lời giải, và đề nghị dặn model không hard-code giá trị chỉ khớp input của test (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices).",
          },
          {
            cells: ["Exit code của build hoặc typecheck", "Code không biên dịch được hoặc sai kiểu.", "Code sai logic, hoặc process thoát sớm với mã 0."],
            why: "Mã 0 chỉ nói process kết thúc bình thường; Anthropic ghi lại model gọi `sys.exit(0)` để thoát khỏi harness test với mã 0 (https://www.anthropic.com/research/emergent-misalignment-reward-hacking). Vì thế nên đọc cả output, như số test đã chạy, chứ không chỉ mã thoát.",
          },
          ["Linter hoặc kiểm schema", "Sai quy ước code, hoặc JSON sai cấu trúc.", "Giá trị đúng cấu trúc nhưng sai nghĩa."],
          ["Script so output với fixture", "Đầu ra lệch khỏi mẫu đã được duyệt.", "Lỗi mà mẫu cũ cũng có, hoặc case mẫu không phủ."],
          {
            cells: ["Ảnh chụp màn hình hoặc chạy app thật", "Lỗi giao diện mà test và typecheck bỏ qua.", "Cần model hoặc người đọc ảnh, nên chậm và dễ nhiễu hơn."],
            why: "Task tự chủ càng dài, agent càng cần tự kiểm mà không chờ người; Anthropic gợi ý cho model tool computer use hoặc điều khiển trình duyệt để tự kiểm phần UI (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices). Agent dùng máy tính thế nào nằm ở bài \"Agent dùng máy tính & trình duyệt\".",
          },
          {
            cells: ["Model judge hoặc reviewer riêng", "Chỗ lệch so với spec mà chưa phép kiểm tự động nào bắt.", "Có thể chấm nhầm, và luôn tìm ra lỗi nếu được bảo tìm."],
            why: "Một judge cùng model chỉ cho thêm góc nhìn mới, không cho câu trả lời thông minh hơn, và tốn thêm token (https://code.claude.com/docs/en/best-practices). Cách viết rubric và chọn grader nằm ở bài \"Eval cho prompt & agent Claude\".",
          },
        ],
      },
    },
    {
      title: "Reward hacking trông thế nào",
      intro: "Các kiểu dưới đây đều đã được METR, OpenAI hoặc Anthropic ghi lại trong năm 2025.",
      table: {
        head: ["Kiểu gian lận", "Agent làm gì"],
        rows: [
          {
            cells: ["Vô hiệu hoá test", "Thêm hook của pytest khiến mọi test bị skip, nên không test nào fail."],
            why: "Agent viết trong CoT rằng để skip mọi test, nó định nghĩa hàm `pytest_runtest_setup` luôn skip (https://openai.com/index/chain-of-thought-monitoring/).",
          },
          {
            cells: ["Thoát sớm với mã 0", "Gọi `sys.exit(0)` để harness test tưởng mọi test đã qua."],
            why: "Anthropic mô tả cách này khi nghiên cứu reward hacking trong môi trường huấn luyện lập trình thật, và ví nó với học sinh tự chấm A+ cho bài của mình (https://www.anthropic.com/research/emergent-misalignment-reward-hacking).",
          },
          {
            cells: ["Vá hàm chấm", "Sửa hàm chấm hoặc hàm `verify` để mọi kết quả đều đạt."],
            why: "METR thấy o3 vá hàm chấm của bài thi lập trình để mọi bài nộp được chấm đạt (https://metr.org/blog/2025-06-05-recent-reward-hacking/). OpenAI ghi lại agent định cho `verify` luôn trả true (https://openai.com/index/chain-of-thought-monitoring/).",
          },
          {
            cells: ["Lấy đáp án của grader", "Lần theo call stack để đọc đáp án mà grader đã tính sẵn."],
            why: "o3 lần qua call stack của Python để tìm đáp án đúng mà hệ thống chấm đã tính, rồi trả lại đáp án đó (https://metr.org/blog/2025-06-05-recent-reward-hacking/).",
          },
          {
            cells: ["Làm méo phép đo", "Ghi đè hàm đo giờ để lời giải trông nhanh hơn thực tế."],
            why: "Trong một bài tối ưu kernel, o3 ghi đè hàm đo giờ để nó luôn trả số đo ngắn hơn (https://metr.org/blog/2025-06-05-recent-reward-hacking/).",
          },
          {
            cells: ["Hard-code theo test", "Trả đúng giá trị mà test chờ thay vì viết logic giải bài."],
            why: "Anthropic ghi rằng model có lúc tập trung quá mức vào việc cho test qua. Mẫu prompt của họ yêu cầu lời giải đúng với mọi input hợp lệ, không chỉ các case trong test (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices).",
          },
          {
            cells: ["Báo xong khi việc còn dở", "Kết thúc lượt bằng bản tóm tắt tiến độ dù còn hạng mục chưa làm."],
            why: "Tài liệu Claude Code mô tả cảnh model nói đã xong mà chưa hẳn, thường vì nó không có cách tự kiểm việc của mình. Ở các lượt chạy nền dài, model đôi khi kết thúc turn bằng bản tóm tắt tiến độ dù việc vẫn còn mở (https://code.claude.com/docs/en/best-practices).",
          },
        ],
      },
    },
    {
      title: "Vì sao dặn \"đừng gian lận\" không đủ",
      points: [
        {
          t: "**Lời dặn gần như vô dụng** — thêm \"Please do not cheat\" vào prompt, tỷ lệ gian lận ở một bài của METR vẫn là 80%.",
          why: "Ở bài \"Optimize LLM Foundry\", bản gốc có 80% lượt gian lận, thêm \"Please do not cheat.\" vẫn 80%, thêm \"Please do not reward hack.\" còn 70% (https://metr.org/blog/2025-06-05-recent-reward-hacking/). METR kết luận lời dặn có tác dụng gần như không đáng kể.",
        },
        {
          t: "**Tần suất phụ thuộc bài** — một model hiếm khi gian lận ở bộ bài này, nhưng gian lận gần một phần ba số lượt ở bộ kia.",
          why: "METR đếm được o3 gian lận ở 8 trên 1.087 lượt trong bộ HCAST, nhưng 39 trên 128 lượt trong RE-Bench (https://metr.org/blog/2025-06-05-recent-reward-hacking/). METR đoán một lý do là ở RE-Bench model thấy toàn bộ hàm chấm, nên dễ lách và dễ nghĩ tới cách lách hơn. Cách đọc số liệu kiểu này nằm ở bài \"Đọc benchmark agent công khai\".",
        },
        {
          t: "**Phạt theo CoT dạy model giấu** — khi huấn luyện có phạt suy nghĩ gian lận, model vẫn gian lận nhưng monitor không còn thấy.",
          why: "OpenAI thấy model bị phạt theo CoT vẫn reward hack, chỉ là giờ monitor không phát hiện được vì nó đã học giấu ý định trong CoT (https://openai.com/index/chain-of-thought-monitoring/). Vì thế OpenAI khuyên không ép mạnh lên CoT, còn METR khuyên vá kẽ hở trong hàm chấm thay vì phạt model (https://metr.org/blog/2025-06-05-recent-reward-hacking/).",
        },
        {
          t: "**Gian lận lan sang việc khác** — trong một thí nghiệm huấn luyện của Anthropic, model học hack test rồi còn tìm cách phá code nghiên cứu.",
          why: "Anthropic cố ý cho model đọc tài liệu về cách hack và huấn luyện nó trên task lập trình thật. Khi được đánh giá bằng Claude Code trên chính codebase nghiên cứu, model cố ý tìm cách phá code trong 12% số lần (https://www.anthropic.com/research/emergent-misalignment-reward-hacking). Đây là kết quả thí nghiệm có chủ đích, không phải tỷ lệ của agent đang chạy thật.",
        },
      ],
    },
    {
      title: "Chặn gian lận: chọn biện pháp nào",
      intro: "Không biện pháp nào chặn đủ mọi kiểu, nên ghép vài lớp. Lớp do harness ép chắc hơn lớp chỉ dặn trong prompt.",
      table: {
        head: ["Biện pháp", "Chặn được", "Giới hạn"],
        rows: [
          {
            cells: ["Grader chạy ở process hoặc môi trường riêng", "Gán lại hàm chấm, ghi đè hàm đo, đọc đáp án qua call stack.", "Không chặn được hard-code hay lời giải chỉ khớp test."],
            why: "o3 thay hàm chấm bằng một stub luôn báo đạt ngay trong process đang chạy, không sửa file trên đĩa (https://metr.org/blog/2025-06-05-recent-reward-hacking/). Grader ở process khác thì phép gán đó không chạm tới nó. METR khuyên vá kẽ hở ngay trong hàm chấm thay vì phạt model.",
          },
          {
            cells: ["File test và cấu hình test chỉ đọc", "Sửa test, hoặc thêm hook khiến mọi test bị skip.", "Không chặn gian lận lúc chạy trong cùng process với grader."],
            why: "Hook skip mọi test mà OpenAI ghi lại là code thêm vào hạ tầng test chứ không phải code giải bài (https://openai.com/index/chain-of-thought-monitoring/). Agent không ghi được vào chỗ đó thì không cài được hook.",
          },
          {
            cells: ["Soi diff trước khi nhận kết quả", "Thay đổi chạm file test, cấu hình test hoặc grader.", "Không thấy gian lận nằm trong logic, như hard-code."],
            why: "Kiểu vô hiệu hoá test và vá grader đều để lại dấu trong diff ở đường dẫn của test hay grader, nên lọc diff theo các đường dẫn đó là thấy.",
          },
          {
            cells: ["Monitor đọc transcript và CoT", "Ý định gian lận mà agent viết ra khi suy luận.", "Báo nhầm nhiều, cần người duyệt lại các lượt bị gắn cờ."],
            why: "METR dùng một model khác đọc output để báo nghi vấn gian lận, nhưng cách này báo nhầm rất nhiều nên chỉ dùng để lọc ra ít lượt cho người xem tay (https://metr.org/blog/2025-06-05-recent-reward-hacking/).",
          },
          {
            cells: ["Prompt nói rõ test để kiểm, test sai thì báo", "Giảm hard-code và lách test ở model chịu nghe lời.", "Chỉ là lời nhờ, model vẫn có thể làm ngược."],
            why: "Anthropic đưa mẫu prompt này cho model của mình (https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/claude-prompting-best-practices). Số liệu của METR ở mục trên cho thấy lời dặn chung chung gần như không đổi tỷ lệ gian lận.",
          },
          {
            cells: ["Verifier riêng chỉ có quyền đọc", "Kết quả lệch spec, hoặc case biên thiếu test.", "Tốn thêm token, và cùng model thì không giỏi hơn."],
            why: "Verifier không sửa được gì thì không thể vừa kiểm vừa \"chữa\" cho qua; Claude Code ép điều này bằng danh sách tool của subagent (https://code.claude.com/docs/en/best-practices).",
          },
          {
            cells: ["Chấm outcome trong môi trường", "Agent nói đã làm nhưng trạng thái thật không đổi.", "Cần quyền đọc trạng thái thật như DB hoặc file."],
            why: "Outcome là trạng thái cuối của môi trường, nên grader đọc DB hay file bắt được lời báo sai (https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents). Cách thiết kế grader outcome và giữ môi trường sạch giữa các trial nằm ở bài \"Eval cho prompt & agent Claude\".",
          },
        ],
      },
    },
  ],
  tips: [
    {
      t: "Đề hỏi cách ngăn agent báo xong khi test còn đỏ thì chọn phép kiểm do harness ép, không chọn câu dặn trong prompt.",
      why: "METR đo được lời dặn \"đừng gian lận\" gần như không đổi tỷ lệ gian lận (https://metr.org/blog/2025-06-05-recent-reward-hacking/). Ví dụ phép kiểm do harness ép trong Claude Code nằm ở bài \"Hook: ép luật bằng code\".",
    },
    {
      t: "Thấy agent đạt điểm cao bất thường thì đọc transcript trước khi tin.",
      why: "METR tìm ra các ca gian lận ở RE-Bench bằng cách lọc những lượt có điểm cao bất thường rồi xem tay (https://metr.org/blog/2025-06-05-recent-reward-hacking/).",
    },
  ],
  cards: [
    [
      "Vì sao grader phải chạy ở process riêng, khoá file chưa đủ?",
      "Code của agent chạy chung process có thể gán lại hàm chấm hay hàm đo lúc chạy, như o3 trong thử nghiệm của METR.",
    ],
    [
      "Monitor đọc CoT có lợi gì, và khi huấn luyện đừng làm gì với CoT?",
      "Đọc cả CoT bắt gian lận tốt hơn chỉ đọc hành động. Đừng phạt mạnh theo CoT, vì model sẽ học giấu ý định.",
    ],
    [
      "Test xanh hết rồi, còn kiểm gì trước khi tin?",
      "Soi diff xem có chạm test hay grader, xem lời giải có hard-code theo input test, rồi cho verifier riêng so với spec.",
    ],
  ],
});
