BK.topic({
  id: "agentic-cost-roi",
  track: "ai",
  section: "ai-agentic",
  title: "Đo chi phí và giá trị của agent",
  goal: "Tính chi phí mỗi task thành công và so agent với cách làm cũ bằng thí nghiệm",
  needs: ["agentic-governance"],
  tldr: {
    t: "Đo agent bằng **chi phí mỗi task thành công**: token mọi lần thử cộng giờ người, chia cho số task đạt eval. Rồi so với **baseline** cùng loại task bằng **thí nghiệm ngẫu nhiên**.",
    why: "Chi phí mỗi lần gọi model trông rẻ, nhưng agent thử lại, gọi subagent và cần người review, nên cái giá thật nằm ở task đã xong. Accuracy có thể tăng chỉ nhờ gọi model nhiều lần hơn, nên chỉ số chất lượng phải luôn đi kèm chi phí (https://arxiv.org/abs/2407.01502). Cảm nhận của người dùng không thay được phép đo: trong RCT của METR, developer chậm hơn 19% khi dùng AI nhưng vẫn tin mình nhanh hơn 20% (https://arxiv.org/abs/2507.09089).",
  },
  story: {
    problem: "Sau khi team dùng agent, số PR mỗi tuần tăng gấp đôi, nhưng giờ review và số lần rollback cũng tăng theo.",
    idea: "Tính chi phí mỗi task đạt eval, gồm cả lần trượt và giờ người, rồi so với nhóm làm cùng loại task không dùng agent.",
    tradeoff: "Phải gắn id task vào telemetry, chấm từng task bằng eval và chấp nhận triển khai chậm hơn để giữ nhóm đối chứng.",
  },
  diagrams: [
    {
      src: "content/svg/agentic-cost-roi.svg",
      caption: "Sáu bước đánh số khớp với mục \"Tính chi phí mỗi task thành công\": gắn id task, cộng token mọi lần thử, ghi giờ người, chấm bằng eval, chia cho số task đạt, so với baseline.",
      source: "https://arxiv.org/abs/2407.01502",
    },
  ],
  sections: [
    {
      title: "Tính chi phí mỗi task thành công",
      intro: "Sáu bước khớp với số trên hình. Ba bước đầu gom chi phí, bước 4 đếm task đạt, hai bước cuối tính con số và so với cách làm cũ.",
      flow: true,
      points: [
        {
          t: "**Gắn id task cho lần gọi** — mỗi lần gọi model, gọi tool, subagent và grader đều mang id của task và tên agent.",
          why: "Không gắn id thì token của lần trượt, của subagent hay của grader nằm rời rạc và không ai cộng vào task. Semantic conventions GenAI của OpenTelemetry có counter token đầu vào và đầu ra, kèm thuộc tính `gen_ai.agent.name` khi có (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-token-metrics.md). Thuộc tính của metric phải có ít giá trị khác nhau, nên id task đặt trên span của trace, còn metric chỉ chia theo tên agent. Bộ convention này còn ở trạng thái Development nên tên metric có thể đổi.",
        },
        {
          t: "**Cộng token của mọi lần thử** — tổng token của task gồm cả lần trượt, retry, subagent và lần chạy grader.",
          why: "Anthropic đo được agent thường dùng khoảng 4 lần token so với chat, còn hệ nhiều agent khoảng 15 lần; riêng lượng token đã giải thích 80% chênh lệch hiệu năng trong đánh giá của họ (https://www.anthropic.com/engineering/multi-agent-research-system). Token tăng theo mỗi lần thử, nên bỏ sót lần trượt làm agent trông rẻ hơn thật. Theo convention của OpenTelemetry, token đọc từ cache là một phần của token đầu vào chứ không cộng thêm, nên tách riêng để nhân đúng đơn giá mà không đếm hai lần (https://github.com/open-telemetry/semantic-conventions-genai/blob/main/docs/gen-ai/gen-ai-token-metrics.md).",
        },
        {
          t: "**Ghi giờ người** — thời gian người giao việc, chờ, review và sửa output của agent cũng là chi phí của task.",
          why: "Giờ người có thể lớn hơn tiền token, và đây là phần dễ quên nhất vì nó không hiện trên hoá đơn. Trong khảo sát DORA 2025, 30% người trả lời ít hoặc không tin code do AI sinh ra, nên output của agent vẫn phải qua người kiểm (https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report). Quy giờ người ra tiền bằng đơn giá nội bộ của tổ chức để cộng được với token.",
        },
        {
          t: "**Chấm đạt hay trượt bằng eval** — chỉ task có outcome đạt eval và qua review mới được tính là thành công.",
          why: "Outcome là trạng thái thật sau khi agent chạy, ví dụ test có pass hay bản ghi có trong DB, chứ không phải câu agent tự báo đã xong. Không có bước này thì mẫu số đếm cả task hỏng, và chi phí mỗi task trông rẻ hơn thật. Cách dựng task và grader nằm ở bài \"Eval & tracing cho app LLM\"; cách chặn agent lách grader nằm ở bài \"Vòng kiểm chứng và reward hacking\".",
        },
        {
          t: "**Chia cho số task đạt** — chi phí mỗi task thành công bằng tổng chi phí token và giờ người của mọi lần chạy, chia cho số task đạt.",
          why: "Agent rẻ mỗi lần chạy nhưng tỷ lệ đạt thấp có thể đắt hơn agent đắt mà gần như luôn đạt, vì mọi lần trượt đều đổ vào mẫu số chung. Bài \"AI Agents That Matter\" chia chi phí làm hai loại: chi phí cố định trả một lần khi tinh chỉnh agent, và chi phí biến đổi trả mỗi lần chạy theo số token (https://arxiv.org/abs/2407.01502). Chi phí cố định như dựng eval hay viết prompt được chia đều cho số lần chạy dự kiến.",
        },
        {
          t: "**So với baseline cùng loại task** — tính cùng công thức cho cách làm cũ: người làm tay, script, hoặc một lần gọi LLM.",
          why: "Anthropic khuyên chọn giải pháp đơn giản nhất và có khi không cần agent, vì agent đổi độ trễ và chi phí lấy chất lượng (https://www.anthropic.com/engineering/building-effective-agents). Trên HumanEval, các baseline đơn giản đạt độ chính xác ngang agent phức tạp, trong khi chi phí giữa các agent chênh nhau gần hai bậc độ lớn, tức gần 100 lần (https://arxiv.org/abs/2407.01502). Cách chia nhóm để so sánh công bằng nằm ở bảng ngay sau.",
        },
      ],
    },
    {
      title: "Ví dụ: tính chi phí mỗi task đạt",
      intro: "Hàm gom số liệu theo task đã lấy từ trace. Đơn giá là biến cấu hình, không ghi cứng vào code.",
      code: {
        lang: "python",
        lines: [
          "from dataclasses import dataclass",
          "",
          "@dataclass",
          "class TaskRun:",
          ["    task_id: str", "khoá gom, lấy từ span của trace"],
          ["    input_tokens: int", "đã gồm token đọc từ cache"],
          "    cache_read_tokens: int",
          "    output_tokens: int",
          ["    human_hours: float", "giao việc, review, sửa lại"],
          ["    passed: bool", "kết quả eval, không phải lời agent"],
          "",
          "def cost_per_success(runs, price, hourly_rate, fixed_cost=0.0):",
          "    total = fixed_cost",
          ["    for r in runs:", "duyệt cả lần trượt lẫn lần đạt"],
          ["        fresh = r.input_tokens - r.cache_read_tokens", "tránh đếm token cache hai lần"],
          "        total += fresh * price[\"input\"]",
          "        total += r.cache_read_tokens * price[\"cache_read\"]",
          "        total += r.output_tokens * price[\"output\"]",
          "        total += r.human_hours * hourly_rate",
          "    done = {r.task_id for r in runs if r.passed}",
          ["    if not done:", "không task nào đạt thì không có ROI để báo"],
          "        return float(\"inf\")",
          "    return total / len(done)",
        ],
      },
    },
    {
      title: "Đo cách nào để tin được",
      intro: "Bốn cách đo hay gặp, xếp từ dễ làm nhất tới đáng tin nhất. Chỉ thí nghiệm ngẫu nhiên tách được tác động của agent khỏi các yếu tố khác.",
      table: {
        head: ["Cách đo", "Trả lời được", "Sai ở đâu"],
        rows: [
          {
            cells: ["Hỏi người dùng tự đánh giá", "Người dùng có thích agent không.", "Cảm nhận tốc độ có thể ngược với thời gian thật."],
            why: "Trong RCT của METR, 16 developer giàu kinh nghiệm làm 246 task. Trước khi làm, họ đoán AI giúp nhanh hơn 24%; làm xong vẫn tin nhanh hơn 20%, trong khi đo được là chậm hơn 19% (https://arxiv.org/abs/2507.09089). Chuyên gia kinh tế và ML cũng dự đoán sai chiều, lần lượt nhanh hơn 39% và 38%.",
          },
          {
            cells: ["Đếm output: PR, dòng code, ticket", "Agent làm ra bao nhiêu thứ.", "Không biết thứ làm ra có dùng được không, và tốn bao nhiêu review."],
            why: "Output tăng là dễ thấy nhất nhưng bỏ qua cả mẫu số lẫn chất lượng. Thêm PR mà thêm lỗi thì giờ review và sửa lỗi tăng, nên chi phí mỗi task đạt có thể xấu đi.",
          },
          {
            cells: ["So trước và sau khi dùng agent", "Chỉ số của team có đổi không.", "Nhiều thứ đổi cùng lúc nên không biết đâu là nguyên nhân."],
            why: "Giữa hai mốc thời gian, độ khó của task, người trong team và quy trình đều có thể đổi. So trước sau chỉ gợi ý chiều tác động, không đo được độ lớn.",
          },
          {
            cells: ["Thí nghiệm ngẫu nhiên theo task", "Agent làm task nhanh hơn hay rẻ hơn bao nhiêu.", "Tốn công, và người tham gia có thể giữ lại task bất lợi."],
            why: "METR chọn task trước, rồi chia ngẫu nhiên mỗi task vào nhóm được dùng AI hoặc không, nên hai nhóm chỉ khác nhau ở việc có AI (https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/). Ở lần lặp lại năm 2025–2026, nhiều developer giữ lại task họ không muốn làm khi thiếu AI, nên kết quả bị lệch (https://metr.org/blog/2026-02-24-uplift-update/).",
          },
        ],
      },
    },
    {
      title: "Bằng chứng công khai nói gì",
      intro: "Ba nguồn hay được dẫn khi bàn về giá trị của AI trong làm phần mềm. Mỗi nguồn đo một thứ khác, nên đọc kèm giới hạn của nó.",
      points: [
        {
          t: "**METR đầu 2025: chậm hơn 19%** — developer giàu kinh nghiệm làm task thật trên repo quen thuộc chậm hơn khi được dùng AI.",
          why: "Đây là RCT với 16 developer và 246 task, chủ yếu dùng Cursor Pro với Claude 3.5 và 3.7 Sonnet (https://metr.org/blog/2025-07-10-early-2025-ai-experienced-os-dev-study/). METR nói rõ kết quả không đại diện cho mọi việc làm phần mềm, và không chứng minh AI vô ích với người ít kinh nghiệm hay codebase lạ. Nghiên cứu cho thấy cảm nhận sai, chứ không cho ra một con số dùng mãi.",
        },
        {
          t: "**METR 2026: tín hiệu yếu** — lần đo lại với tool cuối 2025 nghiêng về tăng tốc, nhưng METR tự coi dữ liệu là bằng chứng yếu.",
          why: "57 developer làm hơn 800 task; nhóm developer cũ đo được nhanh hơn 18% với khoảng tin cậy từ nhanh hơn 38% tới chậm hơn 9%, nhóm mới nhanh hơn 4% (https://metr.org/blog/2026-02-24-uplift-update/). Người muốn làm việc với AI từ chối tham gia, và nhiều người giữ lại task khó làm khi thiếu AI, nên mức tăng tốc đo được có lẽ thấp hơn thật. Bài học cho team: khi ai cũng đã quen dùng AI, rất khó giữ một nhóm đối chứng không dùng AI.",
        },
        {
          t: "**DORA 2025: AI khuếch đại** — AI giúp team mạnh làm tốt hơn và làm lộ rõ hơn điểm yếu của team đang gặp khó.",
          why: "Khảo sát thấy AI gắn với throughput giao phần mềm cao hơn nhưng vẫn gắn với độ ổn định giao phần mềm thấp hơn; 90% người trả lời dùng AI và hơn 80% tin nó tăng năng suất (https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report). Báo cáo kết luận lợi ích lớn nhất đến từ hệ thống của tổ chức chứ không từ bản thân tool (https://dora.dev/dora-report-2025/). Vì vậy đo agent phải đo kèm độ ổn định, theo bốn chỉ số ở bài \"Đo hiệu quả giao phần mềm (DORA)\".",
        },
      ],
    },
    {
      title: "Bẫy khi báo cáo giá trị",
      points: [
        {
          t: "**Chỉ tính từng lượt gọi** — con số này bỏ qua retry, lần trượt và subagent, nên luôn đẹp hơn chi phí thật.",
          why: "Một task có thể cần nhiều lần gọi model, và hệ nhiều agent tốn token gấp nhiều lần một cuộc chat (https://www.anthropic.com/engineering/multi-agent-research-system). Trần token và điểm dừng cho từng lượt chạy nằm ở bài \"Guardrail, ngân sách và điểm dừng\".",
        },
        {
          t: "**Bỏ quên độ ổn định** — PR merge nhanh hơn nhưng tỷ lệ thay đổi gây lỗi tăng thì giá trị có thể âm.",
          why: "DORA 2025 thấy AI vẫn gắn với độ ổn định giao phần mềm thấp hơn (https://cloud.google.com/blog/products/ai-machine-learning/announcing-the-2025-dora-report). Lỗi lọt ra production kéo theo giờ sửa lỗi, rollback và ảnh hưởng tới khách, mà các chi phí đó không nằm trong số token.",
        },
        {
          t: "**Lấy điểm benchmark làm ROI** — điểm cao trên bộ test công khai không nói agent đáng chạy trên task của bạn.",
          why: "Benchmark chấm task do người khác chọn và thường chỉ báo accuracy, không báo chi phí. Bài \"AI Agents That Matter\" cho thấy chỉ báo accuracy dẫn tới agent phức tạp và tốn kém không cần thiết (https://arxiv.org/abs/2407.01502). Cách đọc bảng xếp hạng nằm ở bài \"Đọc benchmark agent công khai\".",
        },
        {
          t: "**Chọn task dễ cho agent** — chỉ giao agent loại task nó giỏi rồi suy ra tỷ lệ cho cả công việc là phóng đại.",
          why: "METR thấy developer chuyển dần sang task hợp với AI. Họ cũng giữ lại task không muốn làm khi thiếu AI, nên phép so sánh bị lệch (https://metr.org/blog/2026-02-24-uplift-update/). Hãy báo ROI theo từng loại task, kèm tỷ lệ công việc mà loại đó chiếm.",
        },
      ],
    },
  ],
  tips: [
    "Khi được hỏi agent có đáng không, hãy so chi phí mỗi task đạt với baseline cùng loại task thay vì đếm PR.",
    {
      t: "Báo chi phí mỗi task đạt kèm tỷ lệ đạt và độ ổn định sau khi ra production.",
      why: "Ba con số đi cùng nhau chặn được kiểu tối ưu một chiều: giảm chi phí bằng cách chấm lỏng, hay tăng tỷ lệ đạt bằng cách thử lại vô hạn.",
    },
  ],
  cards: [
    [
      "Vì sao không đo agent bằng chi phí mỗi lần gọi model?",
      "Vì một task còn gồm retry, lần trượt, subagent và giờ người; chi phí phải chia cho số task đạt eval mới phản ánh giá thật.",
    ],
    [
      "RCT của METR năm 2025 cho thấy điều gì về cảm nhận năng suất?",
      "Developer chậm hơn 19% khi dùng AI nhưng vẫn tin mình nhanh hơn 20%, nên số tự khai không thay được phép đo.",
    ],
    [
      "DORA 2025 gọi AI là \"bộ khuếch đại\" nghĩa là gì?",
      "AI làm team mạnh tốt hơn và làm lộ rõ vấn đề của team yếu; throughput tăng nhưng độ ổn định có thể giảm, nên phải đo cả hai.",
    ],
  ],
});
