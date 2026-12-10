BK.topic({
  id: "ai-multi-agent",
  track: "ai",
  section: "ai-agents",
  title: "Multi-agent: coordinator & subagent",
  goal: "Thiết kế hệ coordinator–subagent: chia việc, truyền context, gộp kết quả, chặn lan lỗi",
  needs: ["ai-agent-patterns", "ai-cc-subagents"],
  tldr: {
    t: "**Coordinator** chia việc cho các **subagent** chạy song song trong context riêng, rồi gộp kết quả. Subagent không thấy lịch sử của coordinator, nên mọi thứ nó cần phải nằm trong lời giao việc.",
    why: "Trong Agent SDK, thứ duy nhất đi từ agent cha sang subagent là chuỗi prompt của tool `Agent`; subagent không nhận lịch sử hội thoại hay tool result của cha (https://code.claude.com/docs/en/agent-sdk/subagents). Đổi lại, tool call trung gian nằm lại trong subagent và chỉ báo cáo cuối quay về, nên context của coordinator giữ được gọn. Hệ nghiên cứu nhiều agent của Anthropic dùng đúng hình này: lead agent chia hướng, subagent tìm song song rồi trả phát hiện về (https://www.anthropic.com/engineering/multi-agent-research-system).",
  },
  story: {
    problem: "Một agent nghiên cứu câu hỏi rộng: context đầy kết quả của hướng đầu, hướng sau bị làm qua loa, câu trả lời mất nguồn.",
    idea: "Coordinator chia câu hỏi thành hướng độc lập, giao việc rõ ràng, nhận lại tóm tắt kèm nguồn rồi mới tổng hợp.",
    tradeoff: "Tốn token gấp nhiều lần một agent, khó debug hơn, và chỉ đáng khi việc thật sự tách được thành phần độc lập.",
  },
  diagrams: [
    {
      src: "content/svg/ai-multi-agent.svg",
      caption: "Sáu bước đánh số khớp với mục \"Một vòng coordinator–subagent\": lập kế hoạch và ghi ra kho chung, giao việc tường minh, subagent làm song song và ghi kết quả kèm nguồn, subagent lỗi báo lỗi có cấu trúc, coordinator đọc tóm tắt và tham chiếu, rồi gộp, kiểm và quyết vòng sau.",
      source: "https://www.anthropic.com/engineering/multi-agent-research-system",
    },
  ],
  sections: [
    {
      title: "Một vòng coordinator–subagent",
      intro: "Sáu bước khớp với số trên hình. Ví dụ là một hệ nghiên cứu có trích dẫn; hệ review code cũng đi theo các bước này.",
      flow: true,
      points: [
        {
          t: "**Lập kế hoạch** — coordinator tách câu hỏi thành các hướng độc lập, chọn số subagent theo độ khó và ghi kế hoạch ra file.",
          why: "Hệ nghiên cứu của Anthropic ghi luật quy mô vào prompt (https://www.anthropic.com/engineering/multi-agent-research-system). Tra một thông tin đơn lẻ cần một agent với vài lượt gọi tool; so sánh cần vài subagent; việc phức tạp mới cần hơn mười. Thiếu luật này, bản đầu tiên từng tạo tới 50 subagent cho câu hỏi đơn giản. Kế hoạch được lưu ra memory vì context quá dài sẽ bị cắt; mất kế hoạch thì coordinator quên mình đang làm gì.",
        },
        {
          t: "**Giao việc tường minh** — mỗi lời giao việc ghi mục tiêu, định dạng đầu ra, tool và nguồn nên dùng, và ranh giới không được vượt.",
          why: "Subagent không thấy hội thoại của coordinator, nên đường dẫn file, thông báo lỗi hay quyết định đã chốt phải được chép vào chính lời giao việc (https://code.claude.com/docs/en/agent-sdk/subagents). Lời giao việc mơ hồ làm subagent hiểu sai hoặc làm trùng nhau (https://www.anthropic.com/engineering/multi-agent-research-system). Ví dụ trong bài: với yêu cầu \"tìm hiểu tình trạng thiếu chip\", một subagent lạc sang khủng hoảng chip ô tô năm 2021. Hai subagent khác cùng làm một phần về chuỗi cung ứng.",
        },
        {
          t: "**Làm song song, ghi ra kho** — mỗi subagent tự tìm và đọc trong context riêng, ghi kết quả kèm nguồn ra file.",
          why: "Các việc con độc lập chạy cùng lúc nên xong trong thời gian của việc chậm nhất chứ không phải tổng các việc (https://code.claude.com/docs/en/agent-sdk/subagents). Ghi kết quả ra hệ lưu trữ ngoài rồi chỉ gửi tham chiếu về giúp tránh hiệu ứng \"tam sao thất bản\": thông tin méo dần qua mỗi lần chuyển tay, và đỡ tốn token (https://www.anthropic.com/engineering/multi-agent-research-system).",
        },
        {
          t: "**Báo lỗi có cấu trúc** — subagent gặp lỗi báo lỗi gì, đã thử gì và phần nào chưa phủ, không im lặng.",
          why: "Lỗi trong agent có trạng thái cộng dồn: một bước hỏng không ai biết có thể đẩy cả hệ đi sai hướng (https://www.anthropic.com/engineering/multi-agent-research-system). Kết quả rỗng mà không kèm lý do thì coordinator không phân biệt được \"không có dữ liệu\" với \"tool hỏng\", nên tổng hợp sai. Mục \"Lan lỗi giữa các agent\" bên dưới nói chi tiết.",
        },
        {
          t: "**Đọc tóm tắt và tham chiếu** — coordinator nhận bản tóm tắt ngắn của từng subagent, chỉ mở file chi tiết khi cần.",
          why: "Anthropic mô tả subagent có thể tốn hàng chục nghìn token để khám phá nhưng chỉ trả về bản tóm tắt cô đọng, thường 1.000–2.000 token (https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents). Docs Claude Code cũng cảnh báo nhiều subagent cùng trả kết quả chi tiết sẽ tốn nhiều context của hội thoại chính (https://code.claude.com/docs/en/sub-agents). Vì vậy lời giao việc nên quy định độ dài và định dạng của báo cáo.",
        },
        {
          t: "**Gộp, kiểm, quyết vòng sau** — coordinator đối chiếu từng nhận định với nguồn, ghi mâu thuẫn và chỗ hở, rồi giao thêm vòng hoặc dừng.",
          why: "Lead agent trong hệ nghiên cứu tổng hợp kết quả rồi tự quyết có cần nghiên cứu thêm không; cuối cùng một agent riêng gắn trích dẫn vào đúng chỗ trong báo cáo (https://www.anthropic.com/engineering/multi-agent-research-system). Chỗ hở do subagent báo ở bước 4 chính là đầu vào để giao vòng sau. Không có bước kiểm này thì coordinator dễ ghép các mẩu rời thành một câu chuyện nghe hợp lý nhưng sai.",
        },
      ],
    },
    {
      title: "Chia việc theo ranh giới context",
      intro: "Câu hỏi quyết định khi chia: hai phần việc có cần chung context không? Cần chung thì đừng tách.",
      table: {
        head: ["Cách chia", "Ví dụ", "Kết quả"],
        rows: [
          {
            cells: ["Theo ranh giới context", "Mỗi subagent một hướng nghiên cứu độc lập; ai viết tính năng thì viết test.", "Thường hiệu quả: mỗi phần tự đủ context."],
            why: "Bài viết của Claude gọi đây là chia theo context, và nêu ranh giới tốt: hướng nghiên cứu độc lập, thành phần có interface rõ, và kiểm chứng kiểu hộp đen (https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them). Agent viết tính năng đã có sẵn context để viết test, nên tách test cho agent khác chỉ làm mất context đó.",
          },
          {
            cells: ["Theo loại việc", "Planner, implementer, tester, reviewer nối nhau cho cùng một tính năng.", "Thường phản tác dụng: mỗi lần chuyển tay mất bớt thông tin."],
            why: "Cùng bài viết kể một thử nghiệm mà subagent tốn token cho việc phối hợp nhiều hơn cho việc thật (https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them). Các pha nối tiếp của cùng một việc, thành phần gắn chặt và việc cần chung state là ranh giới xấu.",
          },
          {
            cells: ["Subagent kiểm chứng", "Một agent riêng soát kết quả của agent chính theo tiêu chí viết sẵn.", "Hiệu quả vì kiểm chứng cần chuyển rất ít context."],
            why: "Agent kiểm chứng chỉ cần sản phẩm, tiêu chí đạt và tool để kiểm (https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them). Lỗi hay gặp là \"thắng sớm\": chạy vài test rồi báo đạt. Cách chặn là tiêu chí cụ thể như \"chạy toàn bộ test suite và báo mọi test hỏng\" thay vì \"đảm bảo nó chạy\".",
          },
        ],
      },
    },
    {
      title: "Ví dụ: một lời giao việc",
      intro: "Lời giao việc là tất cả những gì subagent biết về nhiệm vụ. Mẫu dưới có đủ bốn phần của bước 2 và cách báo lỗi của bước 4.",
      code: {
        lang: "text",
        lines: [
          ["Mục tiêu: tìm số liệu thị phần GPU trung tâm dữ liệu 2024–2025.", "một hướng, không phải cả câu hỏi gốc"],
          ["Ngoài phạm vi: GPU cho máy cá nhân; chuỗi cung ứng (subagent B lo).", "ranh giới chống làm trùng"],
          ["Nguồn: báo cáo tài chính, hãng nghiên cứu; tránh trang tổng hợp lại.", "tool và nguồn nên dùng"],
          "Giới hạn: tối đa 15 lượt gọi tool.",
          ["Ghi chi tiết vào research/gpu-share.md. Trả về JSON:", "kết quả dài ra file, chỉ tóm tắt quay về"],
          "{",
          ["  \"status\": \"done | partial | failed\",", "partial: còn phần chưa phủ"],
          "  \"findings\": [{ \"claim\": \"...\", \"source\": \"URL\", \"date\": \"...\" }],",
          ["  \"tried\": [\"truy vấn hoặc nguồn đã thử\"],", "để coordinator không giao lại y hệt"],
          "  \"gaps\": [\"phần chưa tìm được và lý do\"],",
          "  \"file\": \"research/gpu-share.md\"",
          "}",
        ],
      },
    },
    {
      title: "Lan lỗi giữa các agent",
      points: [
        {
          t: "**Không nuốt lỗi** — subagent trả `failed` hoặc `partial` kèm lý do; coordinator coi kết quả rỗng không lý do là lỗi.",
          why: "Coordinator chỉ thấy báo cáo cuối, không thấy tool call bên trong subagent (https://code.claude.com/docs/en/agent-sdk/subagents). Subagent im lặng bỏ qua lỗi thì coordinator tin rằng hướng đó không có gì, và báo cáo cuối thiếu một phần mà không ai biết. Cách viết lỗi tool có cấu trúc nằm ở bài \"Tool use & thiết kế tool\".",
        },
        {
          t: "**Nhận ra kết quả dở dang** — Claude Code đánh dấu output là partial khi subagent bị cắt giữa chừng.",
          why: "Subagent chạm giới hạn `maxTurns` thì output được đánh dấu partial và có thể resume để làm tiếp (https://code.claude.com/docs/en/agent-sdk/subagents). Khi lỗi API như rate limit cắt ngang subagent chạy foreground, tool `Agent` trả phần output đã có kèm ghi chú chưa xong (https://code.claude.com/docs/en/sub-agents). Subagent chưa viết ra chữ nào, hoặc mới chỉ gọi tool, thì thất bại với lỗi `Agent terminated early due to an API error`. Coordinator phải đọc các dấu hiệu này thay vì coi mọi báo cáo là hoàn chỉnh.",
        },
        {
          t: "**Làm tiếp từ chỗ hỏng** — resume subagent hoặc giao lại đúng phần chưa phủ, không chạy lại cả hệ từ đầu.",
          why: "Hệ nghiên cứu của Anthropic chạy lại từ chỗ lỗi xảy ra vì khởi động lại từ đầu vừa tốn vừa làm người dùng nản; nó kết hợp với retry và checkpoint định kỳ (https://www.anthropic.com/engineering/multi-agent-research-system). Danh sách `tried` và `gaps` trong báo cáo cho coordinator biết chính xác phần nào cần giao lại.",
        },
        {
          t: "**Báo người dùng phần chưa phủ** — báo cáo cuối ghi rõ hướng nào thiếu dữ liệu và vì sao.",
          why: "Một câu trả lời trông đầy đủ nhưng âm thầm bỏ một hướng nguy hiểm hơn câu trả lời ghi rõ chỗ thiếu, vì người đọc không có cách nào phát hiện. Khi nào phải chuyển hẳn cho người xử lý nằm ở bài \"Escalation & người duyệt\".",
        },
      ],
    },
    {
      title: "Giữ nguồn gốc thông tin",
      points: [
        {
          t: "**Giữ cặp nhận định–nguồn** — mỗi phát hiện đi kèm URL hoặc vị trí tài liệu qua mọi lần tóm tắt.",
          why: "Mỗi lần tóm tắt là một lần nén; nguồn tách khỏi nhận định ở tầng subagent thì tầng coordinator không khôi phục lại được. Hệ nghiên cứu của Anthropic có một agent riêng gắn trích dẫn, và bộ chấm của họ chấm riêng độ chính xác trích dẫn (https://www.anthropic.com/engineering/multi-agent-research-system). Khi trích dẫn lấy từ tài liệu đưa vào prompt, xem bài \"File, PDF, ảnh & citations\".",
        },
        {
          t: "**Ghi cả hai nguồn mâu thuẫn** — kèm ngày của từng nguồn, đừng để coordinator lặng lẽ chọn một con số.",
          why: "Hai nguồn khác số liệu thường vì đo ở thời điểm khác nhau hoặc định nghĩa khác nhau; ghi ngày giúp người đọc thấy số nào mới hơn. Chọn ngầm một bên làm mất thông tin mà người đọc cần để tự đánh giá.",
        },
        {
          t: "**Ưu tiên nguồn gốc** — dặn subagent cách chọn nguồn, vì agent có thể nghiêng về trang tối ưu SEO.",
          why: "Người chấm của Anthropic thấy agent đời đầu chọn trang tối ưu SEO thay cho nguồn uy tín như bài báo khoa học dạng PDF (https://www.anthropic.com/engineering/multi-agent-research-system). Họ sửa bằng cách thêm hướng dẫn chọn nguồn vào prompt. Nội dung lấy từ web cũng có thể chứa lệnh giả; cách phòng ở bài \"Bảo mật agent: prompt injection\".",
        },
      ],
    },
    {
      title: "Chi phí và khi nào không dùng",
      table: {
        head: ["Điều cần biết", "Ý nghĩa khi thiết kế"],
        rows: [
          {
            cells: ["Hệ nhiều agent tốn token gấp nhiều lần.", "Chỉ dùng khi giá trị của việc đủ lớn để trả phần token đó."],
            why: "Theo đo đạc của Anthropic, agent tốn khoảng 4 lần token so với chat, hệ nhiều agent khoảng 15 lần (https://www.anthropic.com/engineering/multi-agent-research-system). Một bài khác ước 3–10 lần so với một agent cho cùng việc, do context bị lặp, tin nhắn giữa agent và tóm tắt ở mỗi lần chuyển tay (https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them).",
          },
          {
            cells: ["Hợp với việc rộng, nhiều hướng độc lập.", "Tìm kiếm theo bề rộng, dữ liệu vượt một context window, nhiều tool phức tạp."],
            why: "Hệ nhiều agent vượt agent đơn 90,2% trên bộ đánh giá nghiên cứu nội bộ của Anthropic, và lượng token dùng một mình giải thích 80% chênh lệch kết quả trên bộ BrowseComp (https://www.anthropic.com/engineering/multi-agent-research-system). Nói cách khác, phần lớn lợi ích đến từ việc có thêm context để suy nghĩ song song.",
          },
          {
            cells: ["Kém với việc cần chung context hoặc phụ thuộc nhau.", "Phần lớn việc viết code thuộc nhóm này."],
            why: "Bài viết nêu việc code có ít phần song song thật hơn nghiên cứu, và agent LLM chưa giỏi phối hợp, giao việc theo thời gian thực (https://www.anthropic.com/engineering/multi-agent-research-system). Nhiều nhóm thấy cải thiện prompt cho một agent đạt kết quả tương đương (https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them).",
          },
          {
            cells: ["Chạy đồng bộ thì coordinator chờ cả lượt subagent xong.", "Một subagent chậm chặn cả hệ; coordinator không lái được subagent giữa chừng."],
            why: "Hệ nghiên cứu của Anthropic chạy đồng bộ để phối hợp đơn giản; chạy bất đồng bộ tăng song song nhưng khó gộp kết quả, giữ state nhất quán và lan lỗi (https://www.anthropic.com/engineering/multi-agent-research-system). Trong Claude Code và Agent SDK, subagent mặc định chạy nền và báo cáo đến ở lượt sau (https://code.claude.com/docs/en/agent-sdk/subagents).",
          },
          {
            cells: ["Số subagent phải có trần.", "Runtime ép trần độ sâu, số chạy cùng lúc và ngân sách."],
            why: "Claude tự quyết khi nào và bao nhiêu subagent, và subagent có thể gọi subagent con, nên một prompt có thể nở thành cây agent (https://code.claude.com/docs/en/agent-sdk/subagents). Lời dặn trong prompt chỉ hướng model; trần do runtime ép mới chắc chắn. Biến và giá trị mặc định nằm ở bài \"Subagent trong Claude Code\".",
          },
        ],
      },
    },
    {
      title: "Cùng thiết kế trên các nền khác nhau",
      points: [
        {
          t: "**Claude Code** — subagent là worker trong một session; phối hợp nhiều session hay hàng trăm agent thì dùng agent team hoặc dynamic workflow.",
          why: "Docs nói subagent hợp với vài việc giao mỗi lượt; chạy hàng chục tới hàng trăm agent thì chuyển điều phối vào script qua tool `Workflow` (https://code.claude.com/docs/en/agent-sdk/subagents). Cấu hình subagent ở bài \"Subagent trong Claude Code\"; nhiều session ở bài \"Parallelism: team, workflow, worktree\".",
        },
        {
          t: "**Agent SDK** — khai báo subagent bằng tham số `agents` và cho phép tool `Agent` trong `allowedTools`.",
          why: "Mỗi subagent trong SDK có `description` để coordinator chọn, `prompt` làm system prompt và `tools` để giới hạn quyền (https://code.claude.com/docs/en/agent-sdk/subagents). Chi tiết dựng agent ở bài \"Claude Agent SDK\".",
        },
        {
          t: "**Managed Agents** — mọi agent dùng chung sandbox và filesystem nhưng mỗi agent có session thread riêng, cách ly context.",
          why: "Docs nêu các agent chia sẻ sandbox, filesystem và credential trong vault, còn mỗi agent chạy trong một session thread có lịch sử hội thoại riêng; thread của subagent giữ lại để coordinator hỏi tiếp (https://platform.claude.com/docs/en/managed-agents/multiagent-orchestration). Filesystem chung chính là \"kho chung\" ở bước 3. Tính năng đang ở beta; chi tiết ở bài \"Claude Managed Agents\".",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi subagent \"bỏ sót yêu cầu\" hay \"làm trùng nhau\", lỗi thường nằm ở lời giao việc, không phải model yếu.",
      why: "Subagent chỉ biết những gì nằm trong lời giao việc (https://code.claude.com/docs/en/agent-sdk/subagents). Sửa lời giao việc là thay đổi nhỏ nhất đúng chỗ; đổi model hay thêm agent không chữa được thông tin bị thiếu.",
    },
    { t: "Trước khi thêm agent, thử một agent với prompt tốt hơn; chỉ tách khi có ranh giới context rõ.", why: "Bài viết của Claude khuyên thử tool search cho bộ tool lớn và compaction cho context đầy trước khi chuyển sang nhiều agent (https://claude.com/blog/building-multi-agent-systems-when-and-how-to-use-them). Nhiều agent thêm chi phí phối hợp, nên chỉ đáng khi có ràng buộc thật." },
  ],
  cards: [
    [
      "Subagent nhận được gì từ coordinator, và hệ quả khi thiết kế là gì?",
      "Chỉ lời giao việc, cộng system prompt và tool của chính nó. Mục tiêu, file, quyết định đã chốt và ranh giới phải viết vào đó.",
    ],
    [
      "Một subagent trả về danh sách rỗng. Coordinator nên làm gì?",
      "Không coi là \"không có dữ liệu\" khi thiếu lý do. Đòi báo cáo có trạng thái, việc đã thử và phần chưa phủ, rồi giao lại đúng phần đó.",
    ],
    [
      "Vì sao chia planner, implementer, tester thành ba agent thường kém hơn một agent?",
      "Các pha nối tiếp của cùng một việc cần chung context; mỗi lần chuyển tay mất thông tin và tốn token phối hợp. Nên chia theo ranh giới context.",
    ],
  ],
});
