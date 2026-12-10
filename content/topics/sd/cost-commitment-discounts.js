BK.topic({
  id: "cost-commitment-discounts",
  track: "sd",
  section: "sd-core",
  title: "Savings Plans & Committed Use",
  goal: "Chọn mức cam kết Savings Plans hay CUD theo baseline usage mà không khoá thừa capacity",
  needs: ["cost-awareness", "spot-interruption", "capacity-planning"],
  tldr: {
    t: "**Commitment discount** (Savings Plans của AWS, CUD của GCP): hứa dùng một mức compute trong 1 hoặc 3 năm để được giá thấp hơn On-Demand. Chỉ cam kết **mức sàn**; phần dao động để On-Demand.",
    why: "CUD là committed use discount. Savings Plans tính cam kết theo từng giờ: giờ nào dùng ít hơn mức cam kết thì phần thừa mất, không dồn sang giờ sau; dùng vượt thì phần vượt trả giá On-Demand (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html). Cam kết không huỷ được trong kỳ hạn (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-ris.html). Ngoại lệ là trả lại plan mua nhầm, chỉ khi cam kết từ 100 USD mỗi giờ trở xuống, mua chưa quá 7 ngày và còn trong cùng tháng (https://docs.aws.amazon.com/savingsplans/latest/userguide/return-sp.html). Vì vậy cam kết quá mức sàn là trả tiền cho capacity không chạy.",
  },
  story: {
    problem: "Team mua Savings Plan bằng mức usage trung bình; mỗi đêm usage tụt dưới mức đó và phần cam kết thừa bị mất.",
    idea: "Cam kết đúng phần sàn ổn định, để On-Demand gánh phần dao động và Spot gánh việc chịu gián đoạn.",
    tradeoff: "Giá thấp hơn đổi lấy khoản phải trả suốt kỳ hạn, kể cả khi đổi kiến trúc hay giảm tải.",
  },
  diagrams: [
    {
      src: "content/svg/cost-commitment-discounts-baseline.svg",
      caption: "Chọn mức cam kết: lấy usage theo giờ, tách batch sang Spot, cam kết bằng mức sàn, chọn loại plan, rồi mua từng đợt nhỏ.",
      source: "https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html",
    },
  ],
  sections: [
    {
      title: "Chọn mức cam kết",
      intro: "Năm bước biến biểu đồ usage theo giờ thành một mức cam kết an toàn. Bước 2 và 3 quyết định có khoá thừa hay không.",
      flow: true,
      points: [
        {
          t: "**Lấy usage theo giờ** — xem chi phí compute từng giờ trong 30 tới 60 ngày, sau khi đã rightsizing.",
          why: "Recommendation của AWS dựa trên usage quá khứ với lookback 7, 30 hoặc 60 ngày (https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_GetSavingsPlansPurchaseRecommendation.html). Nên chọn 30 hoặc 60 ngày; đây là suy luận, không phải khuyến nghị của AWS. Lookback 7 ngày chỉ phản ánh một tuần, nên một tuần bất thường (sự cố, đợt khuyến mãi) dễ kéo lệch mức đề xuất. Rightsizing trước vì cam kết cho instance quá cỡ là khoá luôn phần lãng phí suốt kỳ hạn.",
        },
        {
          t: "**Tách phần lên Spot** — batch, CI, worker chịu gián đoạn chuyển sang Spot trước khi tính mức sàn.",
          why: "Savings Plans không áp cho usage Spot (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-ris.html). Nếu tính mức sàn khi batch còn chạy On-Demand, sau này dời batch sang Spot thì phần cam kết cho nó bị bỏ trống. Cách xử lý thu hồi xem Spot Instance & Interruption.",
        },
        {
          t: "**Cam kết bằng mức sàn** — lấy mức usage thấp nhất chạy suốt ngày đêm, không lấy trung bình.",
          why: "Cam kết mỗi giờ chỉ dùng trong giờ đó (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html). Cam kết bằng trung bình thì mọi giờ thấp điểm đều trả cho phần không dùng. Savings Plans cam kết số tiền mỗi giờ tính theo giá đã giảm, nên mức sàn đo bằng giá On-Demand phải quy về giá Savings Plans, nếu không sẽ cam kết thừa (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html). Lấy mức sàn là quy tắc an toàn, không phải quy tắc của AWS: recommendation của AWS tối đa tiền tiết kiệm nên có thể cao hơn sàn. Dự báo tăng trưởng xem Capacity Planning & Headroom.",
        },
        {
          t: "**Chọn loại plan** — kiến trúc càng chắc chắn thì càng khoá hẹp được để được giảm sâu hơn.",
          why: "EC2 Instance Savings Plans khoá một instance family trong một Region và giảm sâu hơn Compute Savings Plans; Compute Savings Plans theo được khi đổi family, Region, hay chuyển sang Fargate và Lambda (https://docs.aws.amazon.com/savingsplans/latest/userguide/plan-types.html). Sắp chuyển sang container hay đổi chip thì chọn loại linh hoạt.",
        },
        {
          t: "**Mua từng đợt nhỏ** — xem lại recommendation mỗi hai tuần tới một tháng rồi mua thêm phần thiếu.",
          why: "AWS khuyên phân tích theo chu kỳ hai tuần tới một tháng và mua thêm từng lượng nhỏ, để độ phủ đi theo workload đang đổi (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-best-pricing-model.html). Mua một lần cho cả ba năm dựa trên một ảnh chụp usage là đặt cược vào ảnh chụp đó.",
        },
      ],
    },
    {
      title: "Một giờ tính tiền với Savings Plans",
      intro: "Mỗi giờ AWS áp các khoản cam kết theo thứ tự cố định. Hiểu thứ tự này mới biết vì sao cam kết bị bỏ trống.",
      flow: true,
      points: [
        {
          t: "**Reserved Instances áp trước** — RI (giảm giá cho một cấu hình instance cố định) phủ usage khớp nó trước.",
          why: "Savings Plans chỉ xét phần usage còn lại: nó áp sau EC2 Reserved Instances và không áp cho usage đã được RI phủ (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html).",
        },
        {
          t: "**Plan hẹp áp trước plan rộng** — EC2 Instance Savings Plans dùng trước Compute Savings Plans.",
          why: "Compute Savings Plans áp được cho nhiều loại usage hơn, nên để nó sau thì phần cam kết hẹp không bị bỏ trống (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html).",
        },
        {
          t: "**Account sở hữu dùng trước** — phần cam kết còn lại chia cho account khác theo sharing preference.",
          why: "Trong consolidated billing, plan áp cho account mua nó trước, rồi tới các account được bật chia sẻ; chế độ restricted thì không áp ra ngoài nhóm đã chọn (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html). AWS khuyên mua plan ở account không có usage như management account để plan phủ được usage giảm sâu nhất toàn tổ chức (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-best-pricing-model.html).",
        },
        {
          t: "**Mức giảm cao phủ trước** — trong mỗi nhóm account, usage có tỉ lệ giảm cao nhất ăn cam kết trước.",
          why: "AWS so giá Savings Plans với giá On-Demand của từng loại usage và phủ loại có tỉ lệ giảm cao nhất trước; bằng nhau thì phủ loại có giá Savings Plans thấp hơn (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html).",
        },
        {
          t: "**Hết cam kết thì trả On-Demand** — cam kết thừa trong giờ bị mất, không dồn sang giờ sau.",
          why: "Plan áp tới khi hết usage đủ điều kiện hoặc hết cam kết; usage còn lại tính giá On-Demand, và cam kết của giờ nào chỉ dùng trong giờ đó (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-applying.html).",
        },
      ],
    },
    {
      title: "Chọn loại cam kết",
      table: {
        head: ["Loại", "Cam kết bằng", "Linh hoạt tới đâu", "Hợp khi"],
        rows: [
          {
            cells: ["AWS Compute Savings Plans", "Số tiền mỗi giờ.", "Mọi family, size, OS, Region, cả Fargate và Lambda.", "Kiến trúc còn đổi hoặc sắp chuyển sang container."],
            why: "Plan tự áp cho EC2 bất kể family, size, Region, OS, tenancy, và cho cả Fargate, Lambda (https://docs.aws.amazon.com/savingsplans/latest/userguide/plan-types.html).",
          },
          {
            cells: ["AWS EC2 Instance Savings Plans", "Số tiền mỗi giờ cho một family.", "Đổi size, OS, tenancy trong family và Region đã chọn.", "Đã chắc family và Region trong suốt kỳ hạn."],
            why: "Độ linh hoạt thấp hơn đổi lấy mức giảm sâu hơn Compute Savings Plans (https://docs.aws.amazon.com/savingsplans/latest/userguide/plan-types.html).",
          },
          {
            cells: ["AWS Reserved Instances", "Cấu hình instance cụ thể.", "Convertible RI phải tự đổi; mua theo AZ thì giữ capacity.", "Database như RDS, ElastiCache, hoặc cần giữ capacity theo AZ."],
            why: "Convertible RI đổi được family, size, OS nhưng phải exchange thủ công (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-ris.html). RI mua theo AZ kèm capacity reservation; với EC2, AWS khuyên dùng Savings Plans vì linh hoạt hơn (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-best-pricing-model.html).",
          },
          {
            cells: ["GCP CUD theo tài nguyên", "Số vCPU, memory, GPU, Local SSD.", "Một Region và một machine series, gắn với project.", "Compute Engine ổn định, đã chắc series máy."],
            why: "Commitment phần cứng chỉ áp cho Region và machine series đã mua; phải trả phí tháng kể cả khi không dùng hết, và không huỷ được (https://docs.cloud.google.com/compute/docs/instances/signing-up-committed-use-discounts).",
          },
          {
            cells: ["GCP CUD theo chi tiêu", "Số tiền mỗi giờ.", "Mọi project trong billing account, nhiều Region.", "Usage trải nhiều project, Region hoặc nhiều dịch vụ."],
            why: "Spend-based CUD mua ở cấp billing account và áp cho usage đủ điều kiện ở mọi project gắn với account đó; phần vượt cam kết trả giá on-demand (https://docs.cloud.google.com/docs/cuds).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Cam kết không giữ capacity**: Savings Plans và CUD chỉ giảm giá, không đảm bảo có máy khi cần.",
      why: "Savings Plans không kèm capacity reservation; cần thì tạo On-Demand Capacity Reservation và plan vẫn áp lên đó (https://docs.aws.amazon.com/savingsplans/latest/userguide/sp-ris.html). GCP cũng ghi commitment không giữ capacity ở zone nào; cần giữ thì gắn reservation (https://docs.cloud.google.com/compute/docs/instances/signing-up-committed-use-discounts).",
    },
    {
      t: "**Reservation vẫn tính tiền**: Capacity Reservation trả giá On-Demand dù không chạy, nên chỉ đặt khi thật cần chắc có máy.",
      why: "On-Demand Capacity Reservation không phải khoản giảm giá: nó tính giá On-Demand dù instance có chạy trong đó hay không, nhưng huỷ được khi hết cần (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/cost_pricing_model_analysis.html).",
    },
    {
      t: "**Không nên cam kết** cho workload ngắn hơn kỳ hạn, môi trường sandbox, hay hệ thống sắp đổi kiến trúc.",
      why: "AWS gợi ý dùng On-Demand cho dự án ngắn hạn, workload thất thường và môi trường không chạy đủ lâu để hưởng cam kết (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-best-pricing-model.html). Plan đã mua không đổi được điều khoản (https://docs.aws.amazon.com/savingsplans/latest/userguide/plan-types.html), nên EC2 Instance Savings Plan không theo bạn khi chuyển sang Fargate.",
    },
    {
      t: "**Đừng đặt chỉ tiêu coverage**: coverage là phần usage được cam kết phủ, cao chưa chắc là tiết kiệm nhiều.",
      why: "AWS khuyên không đặt coverage mục tiêu vì mức giảm khác nhau theo loại usage; hãy theo dõi khoản tiết kiệm tiềm năng trong recommendation và chỉ dùng utilization, coverage để phát hiện thay đổi (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-best-pricing-model.html). Coverage là phần usage đã được Savings Plans phủ chia cho toàn bộ usage đủ điều kiện (https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_SavingsPlansCoverageData.html). Utilization là phần cam kết đã dùng chia cho tổng cam kết đã mua (https://docs.aws.amazon.com/aws-cost-management/latest/APIReference/API_SavingsPlansUtilization.html).",
    },
    {
      t: "**Trả trước giảm sâu hơn**: All upfront, Partial upfront, No upfront đổi tiền mặt lấy mức giảm.",
      why: "Ba lựa chọn thanh toán áp cho cả Savings Plans và RI; trả trước một phần cho mức giảm cao hơn không trả trước (https://docs.aws.amazon.com/wellarchitected/latest/cost-optimization-pillar/select-the-best-pricing-model.html). Suy ra từ việc cam kết không huỷ được: kỳ hạn 3 năm khoá lâu gấp ba kỳ hạn 1 năm, nên khả năng phải đổi kiến trúc giữa chừng cũng lớn hơn.",
    },
  ],
  tips: [
    "Hỏi giảm chi phí compute: chia tải ba lớp, mức sàn cam kết, phần dao động On-Demand, phần chịu gián đoạn Spot.",
    { t: "Nói rõ cam kết không giữ capacity, và vì sao chọn Compute Savings Plans khi kiến trúc còn đổi.", why: "Hai ý này cho thấy bạn hiểu rủi ro của cam kết, không chỉ biết nó rẻ hơn." },
  ],
  cards: [
    [
      "Usage compute đêm 40 đơn vị, ngày lên 100, trung bình 67. Nên cam kết phủ bao nhiêu?",
      "Cam kết đủ phủ khoảng 40 đơn vị, tức mức sàn sau khi tách batch sang Spot; phủ 67 thì mỗi giờ đêm mất phần cam kết thừa.",
    ],
    [
      "Có cả EC2 Instance Savings Plan và Compute Savings Plan, giờ đó plan nào áp trước?",
      "Reserved Instances trước, rồi EC2 Instance Savings Plan, cuối cùng Compute Savings Plan; còn thừa usage thì trả On-Demand.",
    ],
    [
      "Mua Savings Plan có đảm bảo có máy lúc cao điểm không?",
      "Không. Savings Plans chỉ giảm giá; cần chắc có máy thì đặt On-Demand Capacity Reservation, và plan vẫn áp giá lên đó.",
    ],
  ],
});
