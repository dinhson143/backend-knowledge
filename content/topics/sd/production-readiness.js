BK.topic({
  id: "production-readiness",
  track: "sd",
  section: "sd-core",
  title: "Production Readiness Review",
  goal: "Duyệt service theo checklist trước khi ra mắt và viết runbook người khác chạy được",
  needs: ["oncall-toil", "deployment-safety", "capacity-planning"],
  tldr: {
    t: "**PRR** (production readiness review) duyệt service theo checklist trước khi ra mắt hoặc đổi người vận hành. Phát hiện nào chưa có **mitigation** thì chặn launch; checklist lớn lên từ sự cố cũ.",
    why: "Google SRE dùng PRR làm điều kiện trước khi đội SRE nhận vận hành một service, để đạt chuẩn vận hành và giảm số sự cố (https://sre.google/sre-book/evolving-sre-engagement-model/). AWS gọi bản tương tự là ORR (operational readiness review), chạy ít nhất trước GA (general availability, mở cho mọi người dùng) rồi chạy lại định kỳ để bắt drift (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html).",
  },
  story: {
    problem: "Service lên production chiều thứ Sáu; đêm đó alert kêu, không ai biết ai sở hữu, runbook trống, rollback chưa từng chạy.",
    idea: "Trước launch, đi qua một checklist cố định; mỗi câu hỏi cần bằng chứng mở ra xem được, không chỉ câu trả lời có.",
    tradeoff: "Review tốn công và có thể dời ngày ra mắt; checklist quá dài thì thành thủ tục điền cho xong.",
  },
  diagrams: [
    {
      src: "content/svg/production-readiness-review.svg",
      caption: "Một lượt PRR từ chốt SLO, đối chiếu checklist, phân loại và sửa, tới đào tạo on-call, chuyển giao và review định kỳ.",
      source: "https://sre.google/sre-book/evolving-sre-engagement-model/",
    },
  ],
  sections: [
    {
      title: "Một lượt PRR",
      intro: "Sáu bước theo mô hình PRR của Google, chạy khi SRE nhận một service đã tới pha launch. Luật chặn launch ở bước ba lấy từ ORR của AWS.",
      flow: true,
      points: [
        {
          t: "**Chốt phạm vi và SLO** — một đến ba reviewer cùng đội dev thống nhất SLO và thay đổi thiết kế cần làm.",
          why: "Pha Engagement của PRR: thường một đến ba SRE được chọn, bàn với đội dev về SLO hoặc SLA, thay đổi thiết kế lớn và lịch đào tạo (https://sre.google/sre-book/evolving-sre-engagement-model/).",
        },
        {
          t: "**Đối chiếu checklist và sự cố** — so thiết kế với từng mục, đọc postmortem và follow-up còn mở.",
          why: "Pha Analysis dùng checklist riêng cho service, dựa trên kinh nghiệm với hệ thống tương tự; reviewer xem cả sự cố, postmortem và việc follow-up gần đây (https://sre.google/sre-book/evolving-sre-engagement-model/).",
        },
        {
          t: "**Phân loại từng phát hiện** — đã có mitigation thì chấp nhận; chưa có thì vào backlog và làm xong trước launch.",
          why: "Đây là bước trong hướng dẫn ORR của AWS (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html). Suy ra: không có luật này thì review chỉ là danh sách góp ý, không chặn được ngày ra mắt.",
        },
        {
          t: "**Sửa theo mức ảnh hưởng reliability** — hai đội thương lượng thứ tự và cùng làm.",
          why: "Pha Improvements and Refactoring xếp việc theo tầm quan trọng với reliability của service, thương lượng với đội dev rồi hai bên cùng làm (https://sre.google/sre-book/evolving-sre-engagement-model/).",
        },
        {
          t: "**Đào tạo đội sẽ trực** — đi qua thiết kế, luồng request, cấu hình production và bài tập thực hành.",
          why: "Pha Training do chính các SRE đã dẫn PRR phụ trách, thường có đội dev hỗ trợ (https://sre.google/sre-book/evolving-sre-engagement-model/).",
        },
        {
          t: "**Chuyển giao, rồi review định kỳ** — giao dần từng phần vận hành, sau đó chạy lại checklist để bắt drift.",
          why: "Pha Onboarding chuyển dần vận hành, quản lý thay đổi và quyền truy cập, đội dev vẫn đứng sau hỗ trợ (https://sre.google/sre-book/evolving-sre-engagement-model/). Ví dụ của AWS: mỗi workload chạy ORR hằng năm với một phần checklist (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html).",
        },
      ],
    },
    {
      title: "Checklist tối thiểu: câu hỏi và bằng chứng",
      intro: "Tám nhóm gộp từ checklist ra mắt của Google và ORR của AWS. Bằng chứng là thứ reviewer mở ra xem được.",
      table: {
        head: ["Nhóm", "Câu hỏi phải trả lời", "Bằng chứng mở ra được"],
        rows: [
          {
            cells: ["SLO", "SLI nào đo trải nghiệm người dùng, mục tiêu bao nhiêu?", "SLO đã ghi, dashboard SLI có dữ liệu thật."],
            why: "PRR chốt SLO ngay pha đầu; availability, latency và efficiency là một mảng SRE xét khi review (https://sre.google/sre-book/evolving-sre-engagement-model/). Xem Observability: log, metric, trace.",
          },
          {
            cells: ["Alert", "Lỗi người dùng thấy được có được đo và page không?", "Alert theo triệu chứng, mỗi alert có runbook."],
            why: "Checklist mẫu của PRR hỏi đúng câu này (https://sre.google/sre-book/evolving-sre-engagement-model/). SRE workbook: mỗi alert cần một mục playbook tương ứng (https://sre.google/workbook/on-call/). Xem On-call, runbook & Toil.",
          },
          {
            cells: ["Runbook", "Người không viết có chạy được lúc nửa đêm không?", "Runbook có owner và đã được người khác chạy thử."],
            why: "AWS yêu cầu runbook ghi owner, để ở nơi tập trung và được một người khác trong đội chạy thử (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html).",
          },
          {
            cells: ["Capacity", "Peak ngày ra mắt là bao nhiêu, đã load test chưa?", "Kết quả load test và số instance cho đợt launch."],
            why: "Google ghi nhận spike ngày ra mắt có lúc gấp 15 lần ước tính ban đầu, và mix traffic lúc spike khác lúc ổn định nên làm lệch kết quả load test (https://sre.google/sre-book/reliable-product-launches/). Xem Capacity Planning & Headroom.",
          },
          {
            cells: ["Dependency", "Mỗi backend hỏng thì phát hiện và xử lý thế nào?", "Timeout, retry và fallback ghi rõ cho từng dependency."],
            why: "Checklist ra mắt của Google hỏi cách phát hiện và xử lý lỗi của từng backend, cách giảm chức năng mềm, và cách tránh vô tình làm quá tải bên thứ ba (https://sre.google/sre-book/launch-checklist/).",
          },
          {
            cells: ["Rollback", "Bản lỗi được rút về trong bao lâu?", "Kế hoạch rollback đã ghi và đã chạy thử trước launch."],
            why: "AWS yêu cầu kế hoạch rollback hoặc fix forward được ghi lại và test trước khi lên production; chính sách nói rõ lúc nào được fix forward (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_mit_deploy_risks_plan_for_unsucessful_changes.html). Xem Zero-downtime Deployment.",
          },
          {
            cells: ["Backup", "Dữ liệu hỏng thì restore về thời điểm nào, mất bao lâu?", "Lần restore test gần nhất đạt RTO và RPO."],
            why: "Checklist ra mắt của Google có mục backup, restore và disaster recovery (https://sre.google/sre-book/launch-checklist/); AWS xếp kế hoạch DR vào nhóm yêu cầu ORR tốt (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html). Xem DR Drill & Backup Restore Test.",
          },
          {
            cells: ["Ownership", "Ai trực, ai được leo thang tới, ai có quyền rollback?", "Lịch on-call, người leo thang và quyền đã cấp."],
            why: "Kế hoạch rollout của Google yêu cầu chỉ rõ ai chịu trách nhiệm từng hạng mục (https://sre.google/sre-book/reliable-product-launches/). AWS coi năng lực của đội là ứng viên tốt cho một yêu cầu ORR (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html).",
          },
        ],
      },
    },
    {
      title: "Well-Architected review: góc nhìn thứ hai",
      intro: "Checklist tám nhóm ở trên nghiêng về vận hành. AWS Well-Architected review cho thêm một góc nhìn rộng hơn để soi cùng workload đó trước launch.",
      points: [
        {
          t: "**Sáu pillar (trụ cột)** — operational excellence, security, reliability, performance efficiency, cost optimization và sustainability; mỗi pillar có một bộ câu hỏi riêng.",
          why: "Well-Architected Framework dựa trên đúng sáu pillar này và đưa ra một bộ câu hỏi để đối chiếu kiến trúc với best practice của AWS (https://docs.aws.amazon.com/wellarchitected/latest/framework/definitions.html). Checklist tám nhóm ở trên ít hỏi về chi phí (cost optimization) và mức tiêu thụ tài nguyên, năng lượng (sustainability); hai pillar này lấp đúng chỗ trống đó. Phần chi phí xem Cloud Cost Awareness & FinOps.",
        },
        {
          t: "**HRI** (high risk issue, vấn đề rủi ro cao) — thiếu một thực hành nền tảng, có thể gây thiệt hại lớn; nên chặn launch.",
          why: "AWS xếp thực hành high risk là thực hành nền tảng, bắt buộc phải có trong một pillar; ví dụ HRI của pillar security là không bảo vệ tài khoản AWS. MRI (medium risk issue, vấn đề rủi ro trung bình) gây hại ít hơn, ví dụ không định kỳ audit và xoay vòng (rotate) credential (https://docs.aws.amazon.com/wellarchitected/latest/framework/definitions.html). Thiệt hại ở đây là thiệt hại cho doanh nghiệp. AWS không nói HRI phải chặn launch; đây là suy luận của site, áp luật phân loại của ORR ở trên vào kết quả review.",
        },
        {
          t: "**Trao đổi, không phải audit** — chạy lại review ở mỗi milestone (mốc thay đổi lớn của workload) và so số HRI giữa các lần.",
          why: "AWS viết rằng review kiến trúc là cuộc trao đổi mang tính xây dựng về các quyết định kiến trúc, không phải cơ chế audit. AWS khuyên làm review ở các milestone quan trọng và so kết quả giữa các vòng để theo dõi tiến bộ (https://docs.aws.amazon.com/wellarchitected/latest/framework/framework.html). Well-Architected Tool đếm số HRI, MRI của mỗi workload và cho đặt trạng thái cải thiện, trong đó có Risk Acknowledged (đã biết rủi ro và chấp nhận). Nếu chọn không làm một best practice, AWS khuyên ghi lại lý do và sự chấp thuận từ phía business (https://docs.aws.amazon.com/wellarchitected/latest/userguide/workloads.html).",
        },
      ],
    },
    {
      title: "Runbook chạy được lúc 3 giờ sáng",
      intro: "Các phần một runbook cần có để người trực mới, đang ngái ngủ, làm theo mà không phải đoán.",
      table: {
        head: ["Phần", "Ghi gì"],
        rows: [
          {
            cells: ["Tác động", "Alert nghĩa là gì, người dùng bị ảnh hưởng ra sao, mức nghiêm trọng."],
            why: "SRE workbook: playbook nêu mức nghiêm trọng và tác động của alert, kèm gợi ý điều tra và hành động giảm thiểu (https://sre.google/workbook/on-call/).",
          },
          {
            cells: ["Kết quả mong muốn", "Trạng thái cần đạt và cách xác nhận đã đạt."],
            why: "AWS định nghĩa runbook là quy trình dẫn tới một kết quả cụ thể và yêu cầu ghi rõ kết quả đó (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html).",
          },
          {
            cells: ["Công cụ và quyền", "Công cụ và quyền đặc biệt cần có để chạy các bước."],
            why: "AWS yêu cầu ghi rõ quyền và công cụ đặc biệt (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html).",
          },
          {
            cells: ["Kiểm tra", "Lệnh viết sẵn để chép dán và link tới dashboard liên quan."],
            why: "SRE workbook khuyên page link tới console giám sát liên quan, và console tô rõ chỗ hệ thống chạy ngoài ngưỡng (https://sre.google/workbook/on-call/). AWS nêu runbook giảm lỗi khi làm tay (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html); lệnh viết sẵn là cách áp dụng điều đó.",
          },
          {
            cells: ["Giảm thiểu", "Hành động an toàn trước: rollback, tắt feature flag, chuyển traffic."],
            why: "Giảm thiểu trước, tìm gốc sau. Xem Incident Response & Postmortem.",
          },
          {
            cells: ["Lỗi và leo thang", "Bước nào thất bại thì làm gì, gọi ai, sau bao lâu."],
            why: "AWS yêu cầu runbook có hướng dẫn xử lý lỗi và leo thang; mẫu runbook của AWS có ô người liên hệ leo thang (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html).",
          },
          {
            cells: ["Thông tin quản lý", "Owner, ngày cập nhật cuối, người đã chạy thử."],
            why: "Mẫu runbook của AWS gồm ID, mô tả, công cụ, quyền đặc biệt, tác giả, ngày cập nhật cuối và người leo thang; runbook cập nhật theo quy trình quản lý thay đổi. Ô người đã chạy thử là gợi ý thêm, từ yêu cầu runbook phải được người khác chạy thử (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_runbooks.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Checklist phình thì không ai đọc**: mỗi câu hỏi phải dẫn về được một sự cố thật.",
          why: "Google từng bắt mọi câu hỏi mới vào checklist ra mắt phải qua một phó chủ tịch duyệt. Nay mỗi câu cần lý do, tốt nhất là một lần launch hỏng; một hai lần mỗi năm có người rà bỏ mục lỗi thời (https://sre.google/sre-book/reliable-product-launches/). AWS khuyên bản đầu không quá ba mươi mục (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html).",
        },
        {
          t: "**Cùng một nguyên nhân gốc lặp ở nhiều service** nghĩa là checklist chưa học từ postmortem.",
          why: "AWS liệt kê đây là anti-pattern của ORR; checklist của Amazon lớn lên chủ yếu từ quy trình Correction of Error, tức postmortem nội bộ (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html).",
        },
        {
          t: "**Mục checklist lặp lại thì để máy kiểm**, tốt hơn nữa là thành mặc định của platform.",
          why: "AWS khuyên dần biến yêu cầu ORR thành guardrail tự phát hiện và thành mặc định của kiến trúc (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_const_orr.html). Google gói giải pháp chuẩn cho mối lo production vào framework, nên PRR nhanh hơn hẳn mô hình cũ vốn mất hàng tháng (https://sre.google/sre-book/evolving-sre-engagement-model/).",
        },
        {
          t: "**Alert mới chưa page ngay**: gửi cho tác giả một thời gian để đo báo động giả.",
          why: "SRE workbook khuyên thử alert mới trên production, ví dụ gửi email cho tác giả khi alert kêu thay vì page người trực (https://sre.google/workbook/on-call/).",
        },
        {
          t: "**Runbook và playbook** khác nhau: runbook dẫn tới kết quả định trước, playbook dùng để điều tra tìm gốc.",
          why: "Đây là cách AWS phân biệt; playbook tìm ra gốc rồi trỏ tới runbook để xử lý (https://docs.aws.amazon.com/wellarchitected/latest/operational-excellence-pillar/ops_ready_to_support_use_playbooks.html). Sách SRE của Google gọi chung là playbook cho mục gắn với mỗi alert (https://sre.google/workbook/on-call/).",
        },
        {
          t: "**Kế hoạch launch cần phương án dự phòng** cho từng bước rủi ro, kể cả bước không phải kỹ thuật.",
          why: "Google yêu cầu nhận diện rủi ro từng bước launch và chuẩn bị phương án dự phòng. Ví dụ của họ: slide dự phòng báo tính năng sẽ ra trong vài ngày tới, phòng khi không bật kịp trước keynote (https://sre.google/sre-book/reliable-product-launches/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi service đã sẵn sàng production chưa thì đi qua tám nhóm: SLO, alert, runbook, capacity, dependency, rollback, backup, owner.",
  ],
  cards: [
    ["Phát hiện trong PRR được xử lý thế nào?", "Đã có mitigation thì chấp nhận và ghi lại; chưa có thì đưa vào backlog và làm xong trước launch."],
    ["Câu hỏi nào đáng vào checklist ra mắt?", "Câu dẫn về được một sự cố hay một lần launch hỏng thật, viết thành hành động cụ thể; mục lỗi thời bị rà bỏ định kỳ."],
    ["Runbook khác playbook ở đâu?", "Theo AWS, runbook dẫn tới một kết quả định trước; playbook dùng để điều tra tìm nguyên nhân gốc, thường chạy trước runbook."],
  ],
});
