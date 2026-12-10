BK.topic({
  id: "ai-anthropic-safety",
  track: "ai",
  section: "ai-anthropic",
  title: "Constitutional AI & RSP",
  goal: "Giải thích cách Anthropic dạy Claude giá trị và quản trị rủi ro model",
  needs: ["ai-claude-models"],
  tldr: {
    t: "Anthropic dạy giá trị cho Claude bằng hiến pháp (**Constitutional AI**), chặn jailbreak bằng **Constitutional Classifiers**, và quản trị rủi ro thảm hoạ bằng **Responsible Scaling Policy** (RSP).",
    why: "Hiến pháp là văn bản nguyên tắc; Constitutional AI là phương pháp huấn luyện dựa trên văn bản đó. Jailbreak là prompt cố ép model vượt ranh giới của nó. Ba lớp trả lời ba câu hỏi: model nên cư xử thế nào, làm sao chặn người cố ép model vượt ranh giới, và model mạnh lên thì công ty phải làm thêm gì. Mọi điều trong bài là theo lời Anthropic, từ https://www.anthropic.com/constitution và https://www.anthropic.com/responsible-scaling-policy; chính sách có phiên bản và đổi theo thời gian.",
  },
  story: {
    problem: "Gán nhãn \"câu trả lời này có hại\" bằng người thì chậm, khó mở rộng, và người gán phải đọc nội dung độc hại.",
    idea: "Viết nguyên tắc thành văn bản để model tự phê bình, tự sửa, tự chấm; quản trị rủi ro bằng chính sách công khai.",
    tradeoff: "Hành vi chỉ tốt bằng văn bản nguyên tắc; classifier tốn thêm compute và có thể từ chối nhầm yêu cầu vô hại.",
  },
  diagrams: [
    {
      src: "content/svg/ai-anthropic-safety.svg",
      caption: "Bảy bước đánh số như mục Constitutional AI theo bài báo 2022: model trả lời nháp, tự phê bình theo nguyên tắc, tự sửa, fine-tune trên bản sửa, sinh hai câu trả lời, AI chọn câu tốt hơn để dạy preference model, rồi RL lấy preference model làm reward.",
      source: "https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback",
    },
  ],
  sections: [
    {
      title: "Constitutional AI: hai pha huấn luyện",
      intro: "Phương pháp trong bài báo Anthropic công bố tháng 12 năm 2022. Bốn bước đầu là pha supervised, ba bước sau là pha RL; số khớp sơ đồ.",
      flow: true,
      points: [
        {
          t: "**Model trả lời nháp** — lấy câu trả lời từ một model ban đầu cho các prompt cần xử lý.",
          why: "Đây là đầu vào thô của pha supervised: câu trả lời có thể có hại hoặc né tránh (https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback). Sự giám sát duy nhất của con người là danh sách nguyên tắc, không có nhãn người cho từng câu trả lời có hại.",
        },
        {
          t: "**Tự phê bình theo nguyên tắc** — chính model đối chiếu bản nháp với nguyên tắc trong hiến pháp, chỉ ra câu trả lời vi phạm ở đâu.",
          why: "Bài viết năm 2023 về hiến pháp mô tả model được hướng dẫn bằng vài ví dụ mẫu để phê bình và sửa theo nguyên tắc (https://www.anthropic.com/news/claudes-constitution).",
        },
        {
          t: "**Tự sửa câu trả lời** — model viết lại câu trả lời dựa trên lời phê bình vừa sinh ra.",
          why: "Mục tiêu là model không né tránh: nó trả lời yêu cầu có hại bằng cách giải thích vì sao từ chối, thay vì im lặng hoặc nói chung chung (https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback).",
        },
        {
          t: "**Fine-tune trên bản sửa** — huấn luyện lại model gốc bằng các câu trả lời đã sửa; xong pha supervised.",
          why: "Model sau bước này đã gần với nguyên tắc hơn, nên pha RL bắt đầu từ điểm tốt hơn.",
        },
        {
          t: "**Sinh hai câu trả lời** — model đã fine-tune trả lời mỗi prompt hai lần để tạo một cặp so sánh.",
          why: "So sánh cặp dễ chấm hơn cho điểm tuyệt đối, giống cách RLHF (reinforcement learning from human feedback) cho người chọn câu tốt hơn trong hai câu.",
        },
        {
          t: "**AI chọn câu tốt hơn** — một model đối chiếu cặp với nguyên tắc, chọn câu ít có hại hơn; lựa chọn đó huấn luyện preference model.",
          why: "Preference model là model học chấm điểm câu trả lời từ các nhãn so sánh. Đây là chỗ thay người bằng AI: nhãn so sánh do model sinh theo nguyên tắc chứ không do người gán (https://www.anthropic.com/news/claudes-constitution). Anthropic gọi đây là ví dụ của scalable oversight, vì số nhãn tăng theo compute chứ không theo số người.",
        },
        {
          t: "**RL từ phản hồi AI** — huấn luyện model bằng reinforcement learning, lấy điểm của preference model làm reward (RLAIF).",
          why: "RLAIF là RL from AI Feedback. Anthropic báo cáo cách này cho model vừa hữu ích hơn vừa ít có hại hơn bản RLHF trong thử nghiệm của họ (https://www.anthropic.com/news/claudes-constitution). Bài báo gốc nhấn mạnh cách này kiểm soát hành vi chính xác hơn với ít nhãn người hơn nhiều (https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback).",
        },
      ],
    },
    {
      title: "Ba văn bản cùng gọi là \"constitution\"",
      intro: "Cùng một chữ nhưng là ba văn bản khác nhau, dùng ở ba chỗ khác nhau.",
      table: {
        head: ["Văn bản", "Là gì", "Dùng để"],
        rows: [
          {
            cells: ["Nguyên tắc của bài báo 2022–2023", "Danh sách nguyên tắc ngắn, độc lập nhau.", "Phê bình, sửa và chấm điểm trong Constitutional AI."],
            why: "Nguồn gồm Tuyên ngôn Nhân quyền của Liên Hợp Quốc, kinh nghiệm trust and safety, nguyên tắc của các lab khác và nỗ lực đưa góc nhìn ngoài phương Tây (https://www.anthropic.com/news/claudes-constitution).",
          },
          {
            cells: ["Hiến pháp của Claude (tháng 1 năm 2026)", "Văn bản dài giải thích giá trị, tính cách và lý do.", "Định hình hành vi qua nhiều giai đoạn huấn luyện."],
            why: "Claude dùng văn bản này để sinh dữ liệu tổng hợp, kể cả xếp hạng các câu trả lời có thể, rồi dữ liệu đó huấn luyện model sau (https://www.anthropic.com/news/claude-new-constitution). Văn bản phát hành theo CC0 1.0, ai cũng dùng được (https://www.anthropic.com/constitution).",
          },
          {
            cells: ["Hiến pháp của classifier", "Danh sách loại nội dung được phép và bị cấm.", "Sinh dữ liệu để huấn luyện Constitutional Classifiers."],
            why: "Ví dụ của Anthropic: công thức làm mù tạt được phép, công thức chế khí mù tạt thì không (https://www.anthropic.com/research/constitutional-classifiers). Văn bản này hẹp và cụ thể, khác hẳn hiến pháp giá trị.",
          },
        ],
      },
    },
    {
      title: "Hiến pháp 2026: thứ tự ưu tiên",
      intro: "Khi các giá trị có vẻ mâu thuẫn, Claude thường ưu tiên theo thứ tự dưới đây; việc cân nhắc là tổng thể, không máy móc.",
      table: {
        head: ["Thứ tự", "Giá trị", "Nghĩa"],
        rows: [
          {
            cells: ["1", "Broadly safe", "Không làm suy yếu việc con người giám sát AI trong giai đoạn hiện tại."],
            why: "An toàn đứng trên đạo đức không phải vì quan trọng hơn, mà vì model hiện nay có thể sai do giá trị lệch hoặc thiếu ngữ cảnh (https://www.anthropic.com/news/claude-new-constitution). Cam kết an toàn phải đứng vững kể cả khi Claude mắc lỗi đạo đức.",
          },
          ["2", "Broadly ethical", "Có giá trị tốt, trung thực, tránh hành động gây hại."],
          ["3", "Theo hướng dẫn của Anthropic", "Làm theo chỉ dẫn cụ thể hơn của Anthropic khi có."],
          {
            cells: ["4", "Genuinely helpful", "Thật sự có ích cho operator và người dùng."],
            why: "Operator là doanh nghiệp hoặc lập trình viên dựng sản phẩm trên Claude, thường qua system prompt. Thứ tự chỉ dùng khi xung đột, và Anthropic nói xung đột không thường xảy ra (https://www.anthropic.com/constitution). Phần lớn công việc hằng ngày không có xung đột nào giữa bốn giá trị.",
          },
        ],
      },
    },
    {
      title: "Hiến pháp 2026: phán đoán và ranh giới cứng",
      points: [
        {
          t: "**Ưu tiên phán đoán hơn luật** — hiến pháp giải thích lý do để Claude tự xử lý tình huống chưa gặp.",
          why: "Luật cứng dễ đoán và dễ kiểm tra nhưng hỏng ở tình huống không lường trước (https://www.anthropic.com/news/claude-new-constitution). Ví dụ của Anthropic là luật \"luôn khuyên gặp chuyên gia\". Luật đó có thể khiến Claude tự coi mình là kiểu thực thể lo che chắn cho bản thân hơn là giúp người đang hỏi.",
        },
        {
          t: "**Ranh giới cứng (hard constraint)** — một danh sách ngắn việc Claude không bao giờ làm, operator hay người dùng đều không mở khoá được.",
          why: "Danh sách gồm giúp đáng kể việc chế vũ khí hoá, sinh, hạt nhân hoặc phóng xạ gây thương vong lớn. Nó cũng gồm tấn công hạ tầng trọng yếu và tạo vũ khí mạng. Ngoài ra Claude không làm suy yếu khả năng Anthropic giám sát AI, không tạo CSAM (nội dung lạm dụng tình dục trẻ em) và vài mục khác (https://www.anthropic.com/constitution). Chúng lọc tập hành động được phép chứ không được cân đo với lợi ích.",
        },
        {
          t: "**Lý lẽ hay càng đáng ngờ** — gặp lập luận thuyết phục để vượt ranh giới cứng, Claude nên tăng nghi ngờ.",
          why: "Hiến pháp coi một lập luận thuyết phục để vượt ranh giới là dấu hiệu có điều gì đó không ổn, chứ không phải lý do để làm (https://www.anthropic.com/constitution). Ranh giới cứng chỉ quyết định trong số ít trường hợp rõ ràng; trường hợp mơ hồ vẫn quay về cân nhắc tổng thể.",
        },
      ],
    },
    {
      title: "Constitutional Classifiers",
      intro: "Lớp chặn bên ngoài model, nhắm vào universal jailbreak: một kiểu prompt ép model trả lời có hại cho mọi câu hỏi.",
      points: [
        {
          t: "**Học từ dữ liệu tổng hợp** — Claude sinh prompt và câu trả lời cho từng loại nội dung trong hiến pháp của classifier.",
          why: "Dữ liệu được dịch sang nhiều ngôn ngữ và viết lại theo phong cách jailbreak đã biết; thêm một tập câu hỏi vô hại để giảm từ chối nhầm (https://www.anthropic.com/research/constitutional-classifiers).",
        },
        {
          t: "**Thế hệ đầu (2/2025)** — classifier riêng cho input và output; jailbreak thành công giảm mạnh, đổi lại tốn thêm compute.",
          why: "Trên 10.000 prompt jailbreak tổng hợp, tỉ lệ thành công giảm từ 86% xuống 4,4%; tỉ lệ từ chối tăng 0,38%; compute tăng 23,7% (https://www.anthropic.com/research/constitutional-classifiers). Trong đợt demo công khai, có người tìm ra một universal jailbreak.",
        },
        {
          t: "**Thế hệ sau (1/2026)** — một exchange classifier đọc output cùng input, chạy dạng cascade hai tầng có thêm probe.",
          why: "Thế hệ đầu lọt hai kiểu tấn công: chia yêu cầu thành mảnh vô hại rồi ráp lại, và che output bằng ẩn dụ (https://www.anthropic.com/research/next-generation-constitutional-classifiers). Probe là classifier nhỏ đọc activation, tức trạng thái bên trong của model. Tầng rẻ sàng mọi lượt và chỉ đẩy lượt đáng ngờ lên tầng mạnh, nên compute thêm còn khoảng 1% theo ước tính của Anthropic.",
        },
        {
          t: "**App thấy kết quả ở `stop_reason`** — classifier chặn lúc stream thì response kết thúc bằng `stop_reason: \"refusal\"`, không phải lỗi HTTP.",
          why: "Tài liệu API gọi đây là streaming classifier, khác với model tự từ chối bằng chữ, và không nói đó chính là Constitutional Classifiers (https://platform.claude.com/docs/en/test-and-evaluate/strengthen-guardrails/handle-streaming-refusals). Cách xử lý trong code nằm ở bài Messages API: request, stream & lỗi.",
        },
      ],
    },
    {
      title: "Responsible Scaling Policy: từ ASL tới bản 3",
      intro: "RSP là chính sách công khai về rủi ro thảm hoạ của model. Các bước dưới đây theo thứ tự thời gian.",
      flow: true,
      points: [
        {
          t: "**Bản 1 (tháng 9 năm 2023)** — cam kết dạng nếu–thì: model đạt mức năng lực nào thì phải có bộ biện pháp an toàn tương ứng.",
          why: "Bộ biện pháp được đặt tên theo AI Safety Level (ASL). ASL-2 và ASL-3 được định nghĩa chi tiết, còn ASL-4 trở lên phần lớn chưa định nghĩa (https://www.anthropic.com/news/responsible-scaling-policy-v3).",
        },
        {
          t: "**Bản 2 (tháng 10 năm 2024)** — ASL chỉ còn nghĩa là nhóm biện pháp; thêm capability threshold và required safeguards.",
          why: "Trước đó ASL vừa chỉ model vừa chỉ biện pháp. Bản 2 cũng đòi lập luận khẳng định model còn xa ngưỡng thay vì chỉ chạy bộ test định sẵn, vì test định sẵn có thể bỏ sót rủi ro mới (https://www.anthropic.com/responsible-scaling-policy).",
        },
        {
          t: "**Bật ASL-3 (tháng 5 năm 2025)** — Anthropic bật chuẩn triển khai và bảo mật ASL-3 cho Claude Opus 4 như biện pháp phòng trước.",
          why: "Anthropic chưa xác định Opus 4 đã vượt ngưỡng, nhưng không loại trừ được rủi ro vũ khí CBRN (hoá, sinh, phóng xạ, hạt nhân) (https://www.anthropic.com/news/activating-asl3-protections). ASL-2 là mức nền; ASL-3 chống được kẻ tấn công tinh vi không thuộc nhà nước.",
        },
        {
          t: "**Bản 3 (tháng 2 năm 2026)** — tách kế hoạch Anthropic tự làm khỏi khuyến nghị cho cả ngành; thêm Frontier Safety Roadmap và Risk Report.",
          why: "Lý do là bài toán hành động tập thể: một công ty dừng lại trong khi công ty khác chạy tiếp có thể làm thế giới kém an toàn hơn (https://www.anthropic.com/news/responsible-scaling-policy-v3). Ngưỡng định sẵn cũng mơ hồ hơn dự kiến vì model thường tới gần ngưỡng mà không rõ đã vượt hay chưa. Các bản 3.x sau đó tiếp tục chỉnh ngưỡng và quy trình; changelog ở https://www.anthropic.com/responsible-scaling-policy ghi bản đang hiệu lực.",
        },
      ],
    },
    {
      title: "RSP bản 3 gồm những gì",
      table: {
        head: ["Thành phần", "Là gì", "Ràng buộc"],
        rows: [
          {
            cells: ["Khuyến nghị cho cả ngành", "Bảng ánh xạ ngưỡng năng lực sang biện pháp cần có.", "Mục tiêu hướng tới, Anthropic không cam kết làm một mình."],
            why: "Ngưỡng gồm vũ khí hoá sinh, AI lệch mục tiêu trong môi trường quan trọng, và tự động hoá R&D (https://www.anthropic.com/responsible-scaling-policy). Với ngưỡng tương lai, chính sách đòi một lập luận mạnh rằng rủi ro được kiểm soát thay vì danh sách biện pháp cố định.",
          },
          {
            cells: ["Kế hoạch của công ty", "Biện pháp Anthropic làm bất kể đối thủ làm gì.", "Cam kết; ví dụ giữ bảo vệ ít nhất bằng ASL-3."],
            why: "Với ngưỡng vũ khí hoá sinh, kế hoạch gồm classifier ít nhất mạnh bằng Constitutional Classifiers bản đầu, kiểm soát truy cập, red-teaming, bug bounty và kiểm soát bảo mật (https://www.anthropic.com/responsible-scaling-policy). Thuật ngữ ASL nay chỉ dùng để gọi tên các bộ biện pháp đang chạy.",
          },
          {
            cells: ["Frontier Safety Roadmap", "Mục tiêu về bảo mật, alignment, safeguard và chính sách.", "Mục tiêu công khai, không ràng buộc; tự chấm tiến độ."],
            why: "Roadmap tạo áp lực làm những việc khó ưu tiên vì cần nhiều bộ phận hy sinh. Anthropic cố tránh hạ mục tiêu chỉ vì không đạt được (https://www.anthropic.com/responsible-scaling-policy).",
          },
          {
            cells: ["Risk Report", "Đánh giá rủi ro tổng thể của mọi model đang triển khai.", "Công bố 3 đến 6 tháng một lần, có lược bớt."],
            why: "Báo cáo nối năng lực, threat model và biện pháp đang chạy thành một kết luận rủi ro (https://www.anthropic.com/news/responsible-scaling-policy-v3). Trong một số trường hợp, báo cáo phải qua người đánh giá độc lập bên ngoài.",
          },
          {
            cells: ["Quản trị", "Responsible Scaling Officer (RSO) chịu trách nhiệm thực thi chính sách.", "CEO và RSO duyệt Risk Report; Board và LTBT được báo."],
            why: "LTBT là Long-Term Benefit Trust. Thay đổi chính sách do CEO và RSO đề xuất, Board duyệt sau khi hỏi LTBT; nhân viên có kênh báo vi phạm và được bảo vệ khỏi trả đũa (https://www.anthropic.com/responsible-scaling-policy).",
          },
        ],
      },
    },
    {
      title: "Hiểu nhầm thường gặp",
      points: [
        {
          t: "**\"Constitutional AI không có con người\"** — sai: con người viết nguyên tắc; AI chỉ thay người ở khâu gán nhãn tính có hại.",
          why: "Bài báo nói giám sát của con người nằm trong danh sách nguyên tắc (https://www.anthropic.com/research/constitutional-ai-harmlessness-from-ai-feedback). Chất lượng hành vi vì thế phụ thuộc trực tiếp vào chất lượng văn bản.",
        },
        {
          t: "**\"Claude học y như bài 2022\"** — không có căn cứ; Anthropic chỉ nói hiến pháp mới dùng ở nhiều giai đoạn huấn luyện.",
          why: "Bài báo 2022 mô tả một phương pháp nghiên cứu. Trang về hiến pháp mới chỉ nói văn bản được dùng ở nhiều giai đoạn huấn luyện và để Claude sinh dữ liệu tổng hợp, không mô tả quy trình (https://www.anthropic.com/news/claude-new-constitution).",
        },
        {
          t: "**\"RSP hứa dừng vô điều kiện\"** — bản 3 chỉ cam kết hoãn trong vài kịch bản về đối thủ; trường hợp khác thì cân nhắc dừng.",
          why: "Ví dụ: nếu Anthropic dẫn đầu rõ ràng, họ sẽ hoãn phát triển và triển khai tới khi có lập luận mạnh rằng rủi ro được kiểm soát (https://www.anthropic.com/responsible-scaling-policy). Bản 3.1 ghi rõ có thể cân nhắc dừng ngay cả khi các kịch bản đó không xảy ra.",
        },
        {
          t: "**Usage Policy ở chỗ khác** — RSP chỉ lo rủi ro thảm hoạ; Usage Policy và system card ở bài System card, AUP & dữ liệu.",
          why: "Chính RSP nói nó không bao quát mọi nghĩa vụ, các rủi ro khác do Usage Policy và nghiên cứu tác động xã hội xử lý (https://www.anthropic.com/responsible-scaling-policy). Phòng thủ jailbreak trong app tự viết nằm ở bài Bảo mật agent: prompt injection.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi hỏi về an toàn của Claude, tách ba lớp: giá trị khi huấn luyện, classifier lúc chạy, chính sách quản trị.",
      why: "Mỗi lớp có cơ chế và nguồn riêng; trộn lẫn dễ dẫn tới câu trả lời sai, ví dụ coi `stop_reason: \"refusal\"` là model tự từ chối.",
    },
    "Số liệu và phiên bản chính sách đổi nhanh; luôn ghi kèm ngày và tra lại trang gốc của Anthropic.",
  ],
  cards: [
    ["RLAIF khác RLHF ở đâu?", "Nhãn so sánh cặp câu trả lời do một model sinh ra theo nguyên tắc, không do người gán; preference model học từ nhãn đó rồi làm reward cho RL."],
    ["Operator có thể mở khoá một hard constraint bằng system prompt không?", "Không. Hard constraint là ranh giới tuyệt đối, không operator hay người dùng nào mở khoá được."],
    ["RSP bản 3 đổi gì so với bản trước?", "Tách kế hoạch tự làm khỏi khuyến nghị cho cả ngành, thêm Frontier Safety Roadmap và Risk Report; ASL chỉ còn gọi tên bộ biện pháp đang chạy."],
  ],
});
