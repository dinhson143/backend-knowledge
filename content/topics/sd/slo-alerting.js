BK.topic({
  id: "slo-alerting",
  track: "sd",
  section: "sd-core",
  title: "SLO & Alerting thực chiến",
  goal: "Chọn SLI theo hành trình user, viết error budget policy và page theo burn rate hai cửa sổ",
  needs: ["observability", "oncall-toil"],
  tldr: {
    t: "SLI là tỉ lệ **event tốt trên tổng event**, đo theo hành trình user. Hết budget thì làm theo **policy đã ký trước**. Page khi **burn rate vượt ngưỡng ở cả hai cửa sổ**.",
    why: "Định nghĩa SLI, SLO, error budget và ngưỡng 2%, 5%, 10%: xem Observability: log, metric, trace. Topic này lo phần còn thiếu: chọn SLI, viết policy, ráp alert và dọn alert ồn (https://sre.google/workbook/implementing-slos/, https://sre.google/workbook/alerting-on-slos/).",
  },
  story: {
    problem: "SLO 99.9% nằm trên dashboard nhưng hết budget vẫn deploy, còn alert `error_rate > 1%` kèm `for: 10m` kêu muộn và kêu mãi.",
    idea: "Đo SLI theo hành trình user, ký trước policy khi hết budget, page khi cửa sổ dài và cửa sổ ngắn cùng tiêu budget nhanh.",
    tradeoff: "Cần recording rule cho nhiều cửa sổ, phải thương lượng policy với product, và service ít traffic cần cách riêng.",
  },
  diagrams: [
    {
      src: "content/svg/slo-alerting-journey.svg",
      caption: "Sáu bước từ hành trình thanh toán tới alert: SLI bằng lời, đo ở load balancer, SLO 4 tuần, policy ký trước, page theo burn rate hai cửa sổ.",
      source: "https://sre.google/workbook/implementing-slos/",
    },
    {
      src: "content/svg/slo-alerting-burn-rate.svg",
      caption: "Burn rate 14.4, 6 và 1 tiêu hết budget 30 ngày sau khoảng 2 ngày, 5 ngày và 30 ngày; rule page và ticket đòi cả hai cửa sổ cùng vượt.",
      source: "https://sre.google/workbook/alerting-on-slos/",
    },
  ],
  table: {
    head: ["Loại service", "SLI nên có", "Event tốt là"],
    rows: [
      {
        cells: ["Request-driven: API, web", "Availability, latency, quality", "Request thành công, nhanh hơn ngưỡng, không phải bản trả về đã bị rút gọn."],
        why: "Quality đếm response phục vụ không bị suy giảm, ví dụ không phải trả kết quả fallback khi một backend chết (https://sre.google/workbook/implementing-slos/). Chỉ đo availability thì fallback trông như thành công trọn vẹn.",
      },
      {
        cells: ["Pipeline: batch, stream", "Freshness, correctness, coverage", "Dữ liệu đủ mới, ra đúng và được xử lý hết."],
        why: "Pipeline không có request của user để đếm, nên event là bản ghi hoặc job. Job chạy xanh mà dữ liệu cũ vài giờ vẫn là lỗi với user (https://sre.google/workbook/implementing-slos/). Đo freshness cho queue và consumer: xem Queue Monitoring & Consumer Lag SLO.",
      },
      {
        cells: ["Storage", "Durability", "Bản ghi đã ghi thì đọc lại được."],
        why: "Phạm vi quan trọng: kho đọc được phần lớn dữ liệu vẫn hỏng với user nếu đúng phần họ cần mất (https://sre.google/workbook/implementing-slos/).",
      },
      {
        cells: ["Database", "Durability, latency theo nhóm query, throughput đỉnh", "Ghi đã xác nhận không mất; mỗi nhóm query đạt ngưỡng riêng khi tải đỉnh."],
        why: "Hệ lưu trữ thường coi trọng latency, availability và durability (https://sre.google/sre-book/service-level-objectives/). Durability của database hay viết thành lượng dữ liệu tối đa được mất khi hỏng, ví dụ vài giây ghi cuối; đó chính là RPO (Recovery Point Objective) (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/disaster-recovery-dr-objectives.html). Point lookup và query báo cáo có phân phối latency rất khác nhau, nên gắn label nhóm query vào SLI rồi đặt SLO riêng cho từng nhóm (https://sre.google/workbook/implementing-slos/). Throughput ghi mức đỉnh phải chịu mà vẫn giữ SLO latency và availability, vì lock có thể chặn trần số query mỗi giây trong khi từng query vẫn nhanh.",
      },
    ],
  },
  points: [
    {
      t: "**SLI là tỉ lệ** — event tốt chia tổng event, chạy từ 0% đến 100%.",
      why: "Dạng tỉ lệ giúp mọi SLI cùng thang đo và trừ thẳng vào error budget (https://sre.google/workbook/implementing-slos/). Đội tự quyết event nào được đếm; policy mẫu cho phép loại traffic ngoài phạm vi như load test (https://sre.google/workbook/error-budget-policy/).",
    },
    {
      t: "**Specification khác implementation** — specification nói user cần gì; implementation nói đo bằng metric nào, ở đâu.",
      why: "Một specification có thể có nhiều implementation, đánh đổi về độ chính xác, độ phủ và chi phí (https://sre.google/workbook/implementing-slos/). Tách hai tầng thì đổi cách đo không phải đàm phán lại mục tiêu.",
    },
    {
      t: "**Latency dùng hai ngưỡng** — một tỉ lệ request dưới ngưỡng nhanh, tỉ lệ cao hơn dưới ngưỡng lỏng.",
      why: "Một ngưỡng duy nhất không thấy đuôi dài (https://sre.google/workbook/implementing-slos/). Bigtable từng đặt SLO trên latency trung bình trong khi 5% request chậm hơn hẳn, nên alert kêu liên tục mà vẫn bỏ sót lỗi user thật sự gặp (https://sre.google/sre-book/monitoring-distributed-systems/).",
    },
    {
      t: "**Bắt đầu từ số đang đạt** khi chưa có căn cứ khác, rồi chỉnh dần theo thực tế.",
      why: "Workbook coi hiệu năng hiện tại là điểm xuất phát được nếu có quy trình chỉnh lặp, nhưng cảnh báo nó có thể cho SLO chặt hơn mức user cần. SLI đầu tiên nên liên quan tới user, dễ đo và tốn ít công làm (https://sre.google/workbook/implementing-slos/).",
    },
    {
      t: "**Dependency lỗi vẫn tiêu budget** — critical dependency phải tin cậy ít nhất bằng journey dựa vào nó.",
      why: "Critical dependency là thứ hỏng thì service hỏng theo. Workbook cho rằng đóng băng thay đổi bất kể ai gây lỗi tốt cho user hơn. Replica thường chung dependency và failure domain, nên phép nhân xác suất dự phòng dễ lạc quan quá (https://sre.google/workbook/implementing-slos/).",
    },
  ],
  sections: [
    {
      title: "Từ hành trình user tới alert",
      intro: "Sáu bước nối tiếp: bước sau dùng kết quả bước trước. Bỏ bước policy thì alert kêu mà không ai có quyền dừng release.",
      flow: true,
      points: [
        {
          t: "**Chọn critical user journey** — liệt kê việc user phải làm được, như tìm kiếm, thêm giỏ, thanh toán.",
          why: "Journey nhiều bước khó suy ra từ log thô, phải nối event, chạy probe hoặc đo ở client; đo được rồi thì nó là SLI như mọi SLI khác (https://sre.google/workbook/implementing-slos/).",
        },
        {
          t: "**Viết SLI specification** — mỗi journey một câu: tỉ lệ event tốt theo tiêu chí user quan tâm.",
          why: "Ví dụ: tỉ lệ lần bấm thanh toán nhận xác nhận trong 2 giây. Câu này chưa nói metric nào, nên product đọc hiểu và đồng ý được.",
        },
        {
          t: "**Chọn nơi đo** — load balancer là mặc định thực tế; đo ở client sát user nhất.",
          why: "Mỗi nơi đo bỏ sót một loại lỗi khác nhau, xem bảng ngay dưới (https://sre.google/workbook/implementing-slos/).",
        },
        {
          t: "**Đặt ngưỡng và cửa sổ** — SLO trên cửa sổ trượt bốn tuần, kèm báo cáo tuần và quý.",
          why: "Cửa sổ trượt phản ánh trải nghiệm user vì sự cố không biến mất khi sang tháng mới. Chọn số tuần nguyên để cửa sổ nào cũng có cùng số ngày cuối tuần. Cửa sổ theo lịch hợp lập kế hoạch nhưng khó đoán budget giữa kỳ (https://sre.google/workbook/implementing-slos/).",
        },
        {
          t: "**Ký error budget policy** — product, dev và ops đồng ý trước sẽ làm gì khi hết budget.",
          why: "Ops phải bảo vệ được SLO mà không tốn quá nhiều toil, dev phải chấp nhận hậu quả khi hết budget. Không có chữ ký trước thì lúc hết budget sẽ thành tranh cãi (https://sre.google/workbook/implementing-slos/).",
        },
        {
          t: "**Gắn alert và runbook** — alert burn rate trên đúng SLI đó, annotation chứa link runbook.",
          why: "Prometheus cho phép annotation chứa mô tả và link runbook, có template lấy giá trị label (https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/). Prometheus cũng khuyên alert link tới dashboard để dễ tìm thành phần hỏng (https://prometheus.io/docs/practices/alerting/). Nội dung runbook: xem On-call, runbook & Toil.",
        },
      ],
      table: {
        head: ["Nơi đo", "Mạnh ở", "Yếu ở"],
        rows: [
          ["Log hoặc metric của app server", "Dễ có, chi tiết theo route.", "Không thấy request chưa tới được backend."],
          ["Load balancer", "Gần user hơn và thường có sẵn.", "Không thấy lỗi xảy ra trước khi tới load balancer."],
          ["Black-box probe", "Bắt lỗi chặn đường vào mạng của bạn.", "Dễ bỏ sót lỗi chỉ một phần user gặp."],
          {
            cells: ["Đo ở client", "Sát trải nghiệm user nhất.", "Phải sửa code client và có hạ tầng nhận telemetry tin cậy."],
            why: "Bốn nơi đo và đánh đổi theo https://sre.google/workbook/implementing-slos/. Black-box probe đi đường cố định nên không đại diện cho mọi user. Xem Synthetic monitoring & black-box probe.",
          },
        ],
      },
    },
    {
      title: "Error budget policy",
      intro: "Ngưỡng dưới đây lấy từ policy mẫu cho một service trong SRE Workbook; mỗi đội tự chọn số của mình.",
      points: [
        {
          t: "**Hết budget bốn tuần thì dừng release**, trừ lỗi P0 và bản vá bảo mật, tới khi về lại trong SLO.",
          why: "Còn trong SLO thì release, kể cả thay đổi dữ liệu, chạy như bình thường. Policy mẫu nói rõ nó không phải hình phạt; nó cho đội lý do dồn sức vào reliability khi số liệu cho thấy cần (https://sre.google/workbook/error-budget-policy/).",
        },
        {
          t: "**Ghi rõ ngoại lệ** — sự cố mạng toàn công ty, đội khác gây lỗi và đã tự đóng băng, traffic load test.",
          why: "Ngược lại, đội bắt buộc làm reliability khi lỗi do bug hoặc quy trình của chính mình. Cũng vậy khi postmortem thấy làm mềm được một hard dependency, hoặc khi lỗi bị phân loại sai nên không trừ budget (https://sre.google/workbook/error-budget-policy/).",
        },
        {
          t: "**Một sự cố tiêu trên 20% budget bốn tuần** thì phải có postmortem với ít nhất một action item P0.",
          why: "Một loại sự cố tiêu trên 20% budget của quý thì thành mục P0 trong kế hoạch quý sau (https://sre.google/workbook/error-budget-policy/). Ngưỡng này biến sự cố lặp lại thành việc có lịch, không chỉ ghi chép.",
        },
        {
          t: "**Có đường leo thang** — tranh chấp về cách tính budget hay hành động phải làm đưa lên một người quyết.",
          why: "Policy mẫu chọn CTO làm người quyết (https://sre.google/workbook/error-budget-policy/). Không có người quyết thì mỗi lần hết budget lại họp lại từ đầu.",
        },
        {
          t: "**SLO thành tài liệu được duyệt** — ghi SLI implementation, cách tính budget và lý do chọn số.",
          why: "Tài liệu ghi tác giả, người review, người duyệt và ngày duyệt. Review hằng tháng khi mới làm, giãn ra theo quý khi đã ổn (https://sre.google/workbook/implementing-slos/).",
        },
      ],
    },
    {
      title: "Sáu cách alert trên SLO",
      intro: "Workbook so sáu cách theo precision, recall, detection time và reset time; chỉ cách cuối đạt cả bốn.",
      table: {
        head: ["Cách", "Page khi", "Hỏng ở đâu"],
        rows: [
          {
            cells: ["Error rate vượt ngưỡng SLO", "Tỉ lệ lỗi cửa sổ ngắn vượt 0.1%", "Precision thấp: page cho lỗi gần như không tiêu budget."],
            why: "Precision là phần alert đúng là sự cố đáng kể; recall là phần sự cố đáng kể được báo. Lỗi 0.1% trong 10 phút chỉ tiêu khoảng 0.02% budget tháng mà vẫn page (https://sre.google/workbook/alerting-on-slos/).",
          },
          {
            cells: ["Cửa sổ dài, như 36 giờ", "Tiêu 5% budget trong 36 giờ", "Reset time tệ: còn kêu tới 36 giờ sau khi sửa xong."],
            why: "Reset time là thời gian alert còn kêu sau khi hết lỗi. Cửa sổ dài còn tốn tài nguyên để tính (https://sre.google/workbook/alerting-on-slos/).",
          },
          {
            cells: ["Thêm `for:`", "Điều kiện đúng liên tục N phút", "Recall và detection kém vì N không đổi theo mức nghiêm trọng."],
            why: "Lỗi 100% và lỗi 0.2% cùng phải chờ N phút; chỉ cần tỉ lệ lỗi thoáng về dưới ngưỡng là bộ đếm reset, nên lỗi chập chờn có thể không bao giờ kêu. Workbook không khuyên dùng duration trong alert theo SLO (https://sre.google/workbook/alerting-on-slos/).",
          },
          {
            cells: ["Một burn rate, cửa sổ 1 giờ", "Burn rate 36 trên 1 giờ, tức 5% budget", "Burn rate 35 không bao giờ kêu; reset 58 phút."],
            why: "Burn rate 35 đốt hết budget 30 ngày trong khoảng 20.5 giờ mà vẫn dưới ngưỡng 36 (https://sre.google/workbook/alerting-on-slos/).",
          },
          {
            cells: ["Nhiều burn rate", "2% trong 1 giờ, 5% trong 6 giờ; ticket 10% trong 3 ngày", "Nhiều tham số, phải chặn alert trùng, reset vẫn dài."],
            why: "Một sự cố lớn kích cả ba ngưỡng cùng lúc nên cần suppression; cửa sổ 3 ngày giữ ticket rất lâu sau khi hết lỗi (https://sre.google/workbook/alerting-on-slos/).",
          },
          {
            cells: ["Nhiều cửa sổ, nhiều burn rate", "Cửa sổ dài và cửa sổ ngắn cùng vượt ngưỡng", "Cách được khuyên dùng; đổi lại có nhiều tham số nhất."],
            why: "Cửa sổ ngắn bằng 1/12 cửa sổ dài, như 1 giờ đi với 5 phút (https://sre.google/workbook/alerting-on-slos/).",
          },
        ],
      },
    },
    {
      title: "Burn rate hai cửa sổ",
      intro: "Bộ tham số Workbook khuyên cho SLO 99.9%, tính trên kỳ 30 ngày.",
      table: {
        head: ["Mức", "Cửa sổ dài", "Cửa sổ ngắn", "Burn rate", "Budget đã tiêu"],
        rows: [
          ["Page", "1 giờ", "5 phút", "14.4", "2%"],
          ["Page", "6 giờ", "30 phút", "6", "5%"],
          {
            cells: ["Ticket", "3 ngày", "6 giờ", "1", "10%"],
            why: "Bảng theo https://sre.google/workbook/alerting-on-slos/. Rule mẫu cho ticket của Workbook còn thêm cặp 24 giờ và 2 giờ ở burn rate 3.",
          },
        ],
      },
      code: {
        lang: "promql",
        lines: [
          ["(", "Rule page mẫu của Workbook; tên metric là recording rule ví dụ"],
          ["    job:slo_errors_per_request:ratio_rate1h{job=\"myjob\"} > (14.4*0.001)", "Cửa sổ dài: đã tiêu đủ 2%"],
          "  and",
          ["    job:slo_errors_per_request:ratio_rate5m{job=\"myjob\"} > (14.4*0.001)", "Cửa sổ ngắn: lỗi vẫn đang diễn ra"],
          ")",
          "or",
          "(",
          "    job:slo_errors_per_request:ratio_rate6h{job=\"myjob\"} > (6*0.001)",
          "  and",
          "    job:slo_errors_per_request:ratio_rate30m{job=\"myjob\"} > (6*0.001)",
          ")",
        ],
      },
    },
    {
      title: "Cửa sổ ngắn và trường hợp đặc biệt",
      points: [
        {
          t: "**Cửa sổ ngắn giúp tắt sớm** — sửa xong khoảng 5 phút là hết kêu, thay vì gần một giờ.",
          why: "Cửa sổ 1 giờ xác nhận đã tiêu đủ budget đáng page; trung bình 5 phút rơi dưới ngưỡng 5 phút sau khi hết lỗi, nên vế `and` thành sai (https://sre.google/workbook/alerting-on-slos/). Mỗi cửa sổ là một recording rule riêng, tính sẵn để rule alert chạy nhẹ.",
        },
        {
          t: "**Service ít traffic** — thêm traffic tổng hợp, gộp service liên quan, thêm retry ở client, hoặc nới SLO và cửa sổ.",
          why: "Với 10 request mỗi giờ, một request lỗi đã là 10% lỗi trong giờ đó và page ngay. Traffic tổng hợp có thể che lỗi của user thật; nới SLO là quyết định sản phẩm có ảnh hưởng rộng (https://sre.google/workbook/alerting-on-slos/).",
        },
        {
          t: "**SLO cực đoan cần chỉnh** — bộ số chuẩn chỉ hợp quanh 99.9%, không hợp 90% hay 99.999%.",
          why: "SLO 90%: ngừng hẳn một giờ chỉ tiêu khoảng 1.4% budget, chưa tới ngưỡng page 2%. SLO 99.999%: ngừng hẳn đốt hết budget tháng trong khoảng 26 giây, ngắn hơn nhiều chu kỳ thu metric, nên phải dựa vào canary để sự cố toàn phần gần như không xảy ra (https://sre.google/workbook/alerting-on-slos/).",
        },
      ],
    },
    {
      title: "Giảm alert ồn",
      points: [
        {
          t: "**Lọc rule trước khi cho page** — bỏ qua được không, user chắc bị ảnh hưởng không, có hành động được không, người khác đã bị page chưa.",
          why: "Câu hành động kèm vế phụ: việc đó chờ tới sáng được không. Page thường xuyên khiến người trực đọc lướt rồi bỏ qua, và page thật lạc trong nhiễu (https://sre.google/sre-book/monitoring-distributed-systems/). Latency chỉ page ở một điểm cao trong stack; thành phần dưới chậm mà user vẫn ổn thì không page (https://prometheus.io/docs/practices/alerting/).",
        },
        {
          t: "**Grouping và inhibition** — gộp alert cùng loại thành một thông báo; tắt alert con khi alert gốc đang kêu.",
          why: "`group_by` chọn label để gộp; `group_wait` mặc định 30s chờ alert liên quan tới cùng, `repeat_interval` mặc định 4h. Inhibit rule tắt alert khớp `target_matchers` khi có alert khớp `source_matchers` trùng giá trị các label trong `equal` (https://prometheus.io/docs/alerting/latest/configuration/).",
        },
        {
          t: "**Silence có hạn cho bảo trì** — tắt tiếng theo matcher trong một khoảng thời gian, không xoá rule.",
          why: "Alert bị silence khi khớp mọi matcher của một silence đang hiệu lực (https://prometheus.io/docs/alerting/latest/alertmanager/). Xoá hay comment rule để qua bảo trì thì dễ quên bật lại.",
        },
        {
          t: "**`keep_firing_for` chống báo khỏi giả** — alert kêu thêm một lúc sau khi điều kiện hết đúng.",
          why: "Không có nó, alert tắt ở lần đánh giá đầu tiên điều kiện sai, nên lỗi chập chờn tạo chuỗi firing rồi resolved (https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/).",
        },
        {
          t: "**Giám sát chính đường alert** — probe end-to-end đi từ Prometheus qua Alertmanager tới kênh nhận.",
          why: "Prometheus hay Alertmanager chết thì không alert nào kêu, và im lặng trông giống hệ khoẻ. Một kiểm tra theo triệu chứng xuyên suốt tốt hơn alert riêng cho từng thành phần (https://prometheus.io/docs/practices/alerting/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi đặt SLO thì nêu journey, SLI dạng event tốt trên tổng event, nơi đo, cửa sổ bốn tuần, policy.",
    "Hỏi alert thì nói page khi burn rate 14.4 vượt ở cả cửa sổ 1 giờ và 5 phút, không dùng `for:`.",
  ],
  cards: [
    [
      "Vì sao alert burn rate cần thêm cửa sổ ngắn?",
      "Cửa sổ dài xác nhận đã tiêu đủ budget, cửa sổ ngắn xác nhận lỗi còn đang xảy ra, nên sửa xong vài phút là alert tắt.",
    ],
    [
      "Hết budget vì dependency của đội khác thì có phải dừng release?",
      "Tuỳ policy đã ký. Policy mẫu cho làm tính năng nếu đội kia đã tự đóng băng; làm mềm được hard dependency thì phải làm reliability.",
    ],
    [
      "Service 10 request mỗi giờ alert theo SLO thế nào?",
      "Một lỗi đã là 10% lỗi giờ đó. Thêm traffic tổng hợp, gộp service liên quan, thêm retry ở client, hoặc nới SLO và cửa sổ.",
    ],
  ],
});
