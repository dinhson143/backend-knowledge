BK.topic({
  id: "business-impact-analysis",
  track: "sd",
  section: "sd-core",
  title: "Business Impact Analysis (BIA)",
  goal: "Xếp hạng critical flow theo tác động nghiệp vụ và suy ra MTD, RTO, RPO trước khi chọn DR",
  needs: ["availability-redundancy"],
  tldr: {
    t: "**Business impact analysis** (BIA) đo doanh nghiệp mất gì khi một flow ngừng. Kết quả là hạng criticality và **RTO, RPO** cho từng flow; chiến lược DR chọn sau, theo đó.",
    why: "NIST định nghĩa BIA là phân tích các chức năng vận hành và tác động khi chúng bị gián đoạn (https://csrc.nist.gov/glossary/term/business_impact_analysis). Theo AWS, BIA giúp xác định workload cần phục hồi nhanh tới đâu và chịu mất bao nhiêu dữ liệu (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html). Không có BIA thì RTO, RPO là con số kỹ thuật tự đặt, không ai ở business ký.",
  },
  story: {
    problem: "Team dựng multi-region active-active cho mọi service, kể cả job báo cáo đêm, còn checkout lại chỉ có backup hằng ngày.",
    idea: "Hỏi business từng flow ngừng bao lâu thì hại thật, rồi đặt RTO, RPO và mức đầu tư theo thứ hạng đó.",
    tradeoff: "Tốn giờ của process owner và cần xem lại định kỳ; con số tác động thường là ước lượng.",
  },
  diagrams: [
    {
      src: "content/svg/business-impact-analysis-rto-rpo.svg",
      caption: "Một vòng BIA năm bước và các mốc RPO, RTO, MTD trên dòng thời gian của một sự cố.",
      source: "https://csrc.nist.gov/glossary/term/business_impact_analysis",
    },
  ],
  table: {
    head: ["Chỉ số", "Nghĩa", "Ai quyết"],
    rows: [
      {
        cells: ["MTD", "Thời gian quy trình nghiệp vụ được ngừng mà chưa gây hại nghiêm trọng.", "Chủ hệ thống, cùng process owner và lãnh đạo."],
        why: "Maximum Tolerable Downtime theo NIST SP 800-34 Rev. 1 (https://csrc.nist.gov/glossary/term/maximum_tolerable_downtime). NIST SP 800-34 ghi MTD là thời gian ngừng mà system owner hoặc authorizing official chấp nhận, gồm mọi loại tác động, xác định cùng process owner và lãnh đạo (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf).",
      },
      {
        cells: ["RTO", "Thời gian tối đa một thành phần hệ thống được ngừng, phải giữ trong MTD.", "Tổ chức, để giữ trong MTD."],
        why: "RTO phải giữ cho MTD không bị vượt nên thường ngắn hơn MTD. Phần xử lý lại dữ liệu sau khi hệ chạy lại cũng phải cộng vào trong giới hạn MTD (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf).",
      },
      {
        cells: ["RPO", "Lượng dữ liệu tối đa được mất, tính bằng thời gian từ recovery point cuối.", "Tổ chức, theo mức chịu mất dữ liệu."],
        why: "NIST ghi RPO không nằm trong MTD; nó đo quy trình chịu mất bao nhiêu dữ liệu (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf). AWS định nghĩa RPO là khoảng thời gian tối đa kể từ recovery point cuối (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html).",
      },
    ],
  },
  sections: [
    {
      title: "Chạy một vòng BIA",
      intro: "Năm bước đi từ danh sách flow tới RTO, RPO có người ký; bước sau dùng kết quả bước trước.",
      flow: true,
      points: [
        {
          t: "**Lập catalog flow** — liệt kê user flow và system flow, điểm bắt đầu, điểm kết thúc, dependency.",
          why: "Azure Well-Architected RE:02 lấy nguồn từ phỏng vấn stakeholder, tài liệu và quan sát workload đang chạy (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows). Ghi cả dependency nền tảng dùng chung như identity, network, messaging, vì một lỗi ở đó chạm nhiều flow cùng lúc.",
        },
        {
          t: "**Nối flow với nghiệp vụ** — mỗi flow phục vụ quy trình nào và ai là process owner.",
          why: "Ví dụ của Azure: flow xử lý đơn phục vụ order fulfillment, quy trình đó nuôi doanh thu và sự hài lòng của khách (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows). Process owner là người chịu trách nhiệm cho quy trình chạy thành công; NIST xác định downtime chấp nhận được cùng process owner (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf).",
        },
        {
          t: "**Ước lượng tác động** — theo thời gian: ví dụ mất tiền, mất khách, vi phạm pháp lý sau vài mốc thời gian.",
          why: "Azure khuyên ghi cả tác động định lượng như doanh thu giảm và tác động khó đo như uy tín, kể cả ảnh hưởng gián tiếp lên quy trình liên quan (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows). Suy ra: ghi tác động ở vài mốc thời gian cho thấy MTD nằm ở đâu.",
        },
        {
          t: "**Gán hạng criticality** — high, medium, low dựa trên tác động, không dựa trên độ khó kỹ thuật.",
          why: "Azure cho phép thang định lượng hoặc định tính; mục đích là sắp flow theo ưu tiên và gắn nhãn critical flow (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows).",
        },
        {
          t: "**Suy ra MTD, RTO, RPO** — RTO ngắn hơn MTD; RPO theo lượng dữ liệu flow chịu mất.",
          why: "NIST chia BIA thành ba việc: xác định quy trình và mức quan trọng, xác định tài nguyên cần để phục hồi, đặt thứ tự ưu tiên phục hồi (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf). Thứ tự ưu tiên này quyết định service nào được dựng lại trước khi DR.",
        },
      ],
    },
    {
      title: "Ba hạng criticality",
      intro: "Thang của Azure Well-Architected; mỗi hạng dẫn tới mức đầu tư reliability khác nhau.",
      table: {
        head: ["Hạng", "Dấu hiệu", "Ví dụ"],
        rows: [
          {
            cells: ["High", "Chạm thẳng trải nghiệm khách, giao dịch tài chính, bảo mật hoặc an toàn.", "Checkout, thanh toán, đăng nhập."],
            why: "Hỏng flow loại này gây mất doanh thu, mất niềm tin hoặc rắc rối pháp lý ngay hoặc lâu dài (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows). Ví dụ ở cột cuối là suy ra từ các tiêu chí đó.",
          },
          {
            cells: ["Medium", "Cần cho hệ chạy đủ nhưng không chạm thẳng khách hay giao dịch.", "Xử lý dữ liệu nội bộ chạy lại được."],
            why: "Flow loại này cho một khoảng đệm: retry được mà khách hay tài chính chưa bị ảnh hưởng ngay (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows).",
          },
          {
            cells: ["Low", "Ngừng không ảnh hưởng đáng kể tới nghiệp vụ lõi hay trải nghiệm khách.", "Chuyển log ban đêm, khảo sát phản hồi."],
            why: "Flow loại này đóng góp cho hệ nhưng ngừng thì khó gây sự cố nghiệp vụ hay vận hành tức thì. Ví dụ lấy từ Azure Well-Architected (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows).",
          },
        ],
      },
    },
    {
      title: "Ví dụ một bảng BIA",
      intro: "Mẫu rút từ Figure 3-2 của NIST SP 800-34; mỗi quy trình có MTD, mỗi thành phần có RTO riêng.",
      table: {
        head: ["Quy trình", "Tác động khi ngừng", "MTD", "Thành phần", "RTO"],
        rows: [
          {
            cells: ["Xử lý hoá đơn", "Vận hành: hơn 1.000 nhân viên bị ảnh hưởng.", "72 giờ", "Application server", "36 giờ"],
            why: "Số liệu minh hoạ (NIST ghi là notional) từ Figure 3-2 của NIST SP 800-34 Rev. 1 (https://nvlpubs.nist.gov/nistpubs/Legacy/SP/nistspecialpublication800-34r1.pdf). Khoảng chênh giữa RTO và MTD dành cho xử lý lại dữ liệu sau khi hệ chạy lại.",
          },
          {
            cells: ["Lập báo cáo", "Uy tín: báo chí đưa tin lo ngại.", "30 giờ", "Web server, database server, desktop", "24, 12, 30 giờ"],
            why: "Cùng Figure 3-2: quy trình này phụ thuộc ba thành phần, mỗi thành phần có RTO riêng và không cái nào vượt MTD. Tác động uy tín vẫn có MTD dù không quy được ra tiền.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Tác động đổi theo thời điểm**: payroll ngừng ngay trước ngày trả lương nặng hơn nhiều so với ngay sau đó.",
      why: "AWS khuyên đưa yếu tố thời điểm vào kế hoạch DR (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html). Vì vậy bảng BIA nên ghi khung giờ cao điểm của flow, không chỉ một con số.",
    },
    {
      t: "**Không có DR là lựa chọn hợp lệ** khi chi phí phục hồi lớn hơn thiệt hại và không có yêu cầu pháp lý.",
      why: "AWS ghi workload ít quan trọng có thể không cần DR. Nếu chi phí phục hồi cao hơn thiệt hại thì không nên làm, trừ khi có lý do phụ như quy định (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html).",
    },
    {
      t: "**BIA đi cùng risk assessment**: BIA cho biết hỏng thì đau thế nào, risk assessment cho biết khả năng hỏng.",
      why: "AWS dùng cả hai, cộng chi phí từng phương án, để chốt recovery objective cho từng workload. Multi-AZ trong một region có thể đã đủ cho phần lớn rủi ro (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html).",
    },
    {
      t: "**BIA là đầu vào** cho failure mode analysis, backup plan và DR drill; xem lại khi nghiệp vụ hoặc kiến trúc đổi.",
      why: "Failure mode analysis đi theo critical flow đã xếp hạng; backup đặt tần suất theo RPO; DR drill đo RTO, RPO thật so với mục tiêu. Azure khuyên xem lại criticality định kỳ (https://learn.microsoft.com/en-us/azure/well-architected/reliability/identify-flows). Xem Failure Mode Analysis (FMA).",
    },
  ],
  tips: [
    {
      t: "Phỏng vấn hỏi \"RTO bao nhiêu\": hỏi lại flow nào và ngừng bao lâu thì hại, rồi mới chọn chiến lược DR.",
      why: "AWS so bốn chiến lược backup and restore, pilot light, warm standby, active/active theo cả RTO lẫn chi phí; không có RTO thì không chọn được (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html).",
    },
  ],
  cards: [
    [
      "Vì sao RTO thường ngắn hơn MTD?",
      "Sau khi hệ chạy lại còn phải xử lý lại dữ liệu và kiểm tra; tổng thời gian đó không được vượt MTD.",
    ],
    [
      "RPO có nằm trong MTD không?",
      "Không. MTD và RTO đo thời gian ngừng; RPO đo lượng dữ liệu được phép mất.",
    ],
  ],
});
