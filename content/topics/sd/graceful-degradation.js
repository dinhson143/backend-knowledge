// Ranh giới: timeout, retry, circuit breaker nằm ở resilience; load shedding theo concurrency nằm ở
// adaptive-concurrency; static stability và cell nằm ở cell-architecture; hard/soft dependency trong phép
// tính availability nằm ở availability-redundancy. Bài này: khi phụ thuộc hỏng thì trả gì cho người dùng,
// và vì sao fallback hiếm chạy lại là đường nguy hiểm.
BK.topic({
  id: "graceful-degradation",
  track: "sd",
  section: "sd-core",
  title: "Graceful Degradation & Fallback",
  goal: "Giữ chức năng cốt lõi khi phụ thuộc hỏng mà fallback không làm sập thêm",
  needs: ["resilience", "availability-redundancy"],
  tldr: {
    t: "**Graceful degradation** (suy giảm có kiểm soát): phụ thuộc hỏng thì vẫn làm việc cốt lõi, trả dữ liệu cũ hoặc ít hơn. Đường suy giảm phải **đơn giản hơn** đường chính, chạy thường xuyên.",
    why: "AWS Well-Architected REL05-BP01 yêu cầu biến hard dependency thành soft dependency khi được, và ghi rõ đường xử lý lỗi phải được test, đơn giản hơn nhiều so với đường chính (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Google SRE nhắc rằng đoạn code không bao giờ chạy thường là đoạn code không chạy được (https://sre.google/sre-book/addressing-cascading-failures/).",
  },
  story: {
    problem: "Service gợi ý sản phẩm chết thì cả trang chủ trả lỗi 500, dù giỏ hàng và đơn hàng vẫn khoẻ.",
    idea: "Đánh dấu phần cốt lõi và phần bỏ được; phụ thuộc phụ hỏng thì ẩn hoặc trả bản cũ thay vì lỗi cả trang.",
    tradeoff: "Mỗi chế độ suy giảm là thêm một đường code phải test; fallback thiết kế sai có thể dồn tải, làm sự cố lớn hơn.",
  },
  diagrams: [
    {
      src: "content/svg/graceful-degradation-page.svg",
      caption: "Trang chủ khi recommendation chết: cart là hard dependency, giá và gợi ý là soft, breaker mở thì ẩn khối gợi ý và đếm response suy giảm; số trên hình khớp sáu bước thiết kế.",
      source: "https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html",
    },
  ],
  sections: [
    {
      title: "Thiết kế chế độ suy giảm",
      intro: "Làm theo thứ tự: biết cái gì phải sống trước, rồi mới chọn cách bỏ bớt phần còn lại.",
      flow: true,
      points: [
        {
          t: "**Chọn chức năng cốt lõi** — hỏi nghiệp vụ: khi không giữ được mọi yêu cầu thì bỏ yêu cầu nào trước.",
          why: "AWS gọi đây vừa là bàn chuyện kinh doanh vừa là chuyện kỹ thuật. Thanh toán thường giữ consistency, ứng dụng realtime thường giữ availability, website bán hàng tuỳ kỳ vọng khách (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html).",
        },
        {
          t: "**Đánh dấu hard và soft dependency** — hard thiếu thì request thất bại; soft thiếu thì chạy kém đi.",
          why: "Chỉ hard dependency nhân vào availability tổng. Mục tiêu của bước sau là chuyển càng nhiều hộp sang soft càng tốt. Cách tính availability theo chuỗi xem High Availability & Redundancy.",
        },
        {
          t: "**Chọn cách suy giảm** cho từng soft dependency: dữ liệu cũ, mặc định, ẩn, giảm chất lượng hoặc ghi sau.",
        },
        {
          t: "**Chọn tín hiệu kích hoạt** — metric quá tải, circuit breaker mở, hoặc cờ do người vận hành bật.",
          why: "Google SRE đặt ba câu hỏi: metric nào bật chế độ suy giảm, ở chế độ đó làm gì, đặt nó ở tầng nào (https://sre.google/sre-book/addressing-cascading-failures/). Breaker mở là tín hiệu tự động phổ biến; cách breaker hoạt động xem Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "**Chạy đường suy giảm thường xuyên** — đưa vào test, chaos drill hoặc cho một phần server chạy sát quá tải.",
          why: "Google SRE khuyên thường xuyên cho một nhóm nhỏ server chạy gần quá tải để đường suy giảm luôn được dùng (https://sre.google/sre-book/addressing-cascading-failures/). Amazon đi xa hơn: chạy cả đường chính lẫn đường fallback liên tục, tức đổi fallback thành failover; xem mục \"Khi nào fallback làm sự cố tệ hơn\".",
        },
        {
          t: "**Đếm response suy giảm** thành metric riêng và tính vào SLO quality.",
          why: "Suy luận: fallback vẫn trả HTTP 200 nên metric availability không thấy nó. Google tách SLI quality để đếm response không bị suy giảm (https://sre.google/workbook/implementing-slos/). Xem SLO & Alerting thực chiến.",
        },
      ],
    },
    {
      title: "Các cách suy giảm",
      table: {
        head: ["Cách", "Trả gì khi phụ thuộc hỏng", "Hợp với"],
        rows: [
          {
            cells: ["Dữ liệu cũ", "Bản cache gần nhất, kèm tuổi dữ liệu.", "Danh mục, giá hiển thị, cấu hình."],
            why: "AWS cho phép component trả dữ liệu hơi cũ, dữ liệu thay thế hoặc không có dữ liệu để vẫn làm việc cốt lõi (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Refresh lỗi thì giữ bản cũ, không xoá; xoá local state khi refresh lỗi là anti-pattern được AWS liệt kê.",
          },
          {
            cells: ["Giá trị mặc định", "Bộ tham số đóng sẵn trong image.", "Parameter store, feature config."],
            why: "AWS gợi ý đóng container image kèm bộ tham số mặc định, dùng khi parameter store không truy cập được. Bộ mặc định phải được cập nhật và nằm trong test suite (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html).",
          },
          {
            cells: ["Partial response", "Phần còn lại của trang, ẩn khối hỏng.", "Trang ghép từ nhiều service."],
            why: "Ví dụ của AWS: trang chủ bán hàng hiển thị gợi ý, sản phẩm nổi bật, trạng thái đơn; một hệ upstream hỏng thì vẫn hiện phần còn lại thay vì trang lỗi. Batch write lỗi một phần thì trả danh sách thành công, thất bại và lý do (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html).",
          },
          {
            cells: ["Giảm chất lượng", "Kết quả rẻ hơn: ít dữ liệu hơn, thuật toán đơn giản hơn.", "Search, ranking, gợi ý khi quá tải."],
            why: "Google SRE lấy ví dụ search chỉ tìm trong phần dữ liệu ở cache bộ nhớ, hoặc dùng thuật toán xếp hạng kém chính xác nhưng nhanh hơn khi quá tải (https://sre.google/sre-book/addressing-cascading-failures/). Cách này giảm công việc mỗi request, khác load shedding là bỏ hẳn request. Google SRE cũng liệt kê degraded response là một cách xử lý quá tải (https://sre.google/sre-book/handling-overload/).",
          },
          {
            cells: ["Nhận ghi, xử lý sau", "202 Accepted; ghi vào queue chờ phụ thuộc hồi.", "Ghi khi primary database tạm vắng."],
            why: "AWS gợi ý đệm write vào SQS để vẫn nhận ghi của khách khi primary tạm không sẵn sàng (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Phải có idempotency key vì message có thể tới hai lần.",
          },
          {
            cells: ["Bỏ việc ít quan trọng", "Từ chối request có criticality thấp.", "Batch, đồng bộ nền khi quá tải."],
            why: "Google SRE gợi ý bỏ việc ưu tiên thấp như đồng bộ nền nhưng vẫn phục vụ phiên người dùng tương tác (https://sre.google/sre-book/addressing-cascading-failures/). Bốn mức criticality và cách chúng truyền xuống request con xem Adaptive Concurrency Limit.",
          },
        ],
      },
    },
    {
      title: "Khi nào fallback làm sự cố tệ hơn",
      intro: "Amazon tránh fallback phân tán vì nó hiếm chạy, khó test và tạo tải không lường trước.",
      table: {
        head: ["Rủi ro", "Cách Amazon xử lý"],
        rows: [
          {
            cells: ["Fallback dồn tải sang hệ yếu hơn", "Đầu tư cho đường chính tin cậy hơn thay vì thêm đường phụ."],
            why: "Khoảng năm 2001, cache của retail website hỏng cùng lúc, fallback truy vấn thẳng database làm database khoá cứng. Sự cố lan tới cả các trung tâm fulfillment (https://builder.aws.com/content/3EuS9Sakq7L3VLQIF3qzfMfke1Y/avoiding-fallback-in-distributed-systems).",
          },
          {
            cells: ["Đường fallback có bug ẩn", "Chạy cả hai đường liên tục: đổi fallback thành failover."],
            why: "Amazon viết rằng service phải chạy cả logic fallback và không fallback liên tục, để đường phụ luôn được kiểm tra bằng traffic thật (https://builder.aws.com/content/3EuS9Sakq7L3VLQIF3qzfMfke1Y/avoiding-fallback-in-distributed-systems).",
          },
          {
            cells: ["Phụ thuộc chỉ được gọi khi cần", "Đẩy dữ liệu tới trước, không kéo lúc cần."],
            why: "Ví dụ của Amazon: credential IAM role trên EC2 được đẩy chủ động tới mọi instance, nên lúc gọi API không phụ thuộc dịch vụ cấp credential (https://builder.aws.com/content/3EuS9Sakq7L3VLQIF3qzfMfke1Y/avoiding-fallback-in-distributed-systems).",
          },
          {
            cells: ["Retry âm thầm thành fallback", "Để caller retry và theo dõi tỉ lệ retry."],
            why: "Amazon ưu tiên để hệ gọi xử lý lỗi bằng retry, vì SDK và CLI đã có retry sẵn, và giữ metric tỉ lệ retry tổng (https://builder.aws.com/content/3EuS9Sakq7L3VLQIF3qzfMfke1Y/avoiding-fallback-in-distributed-systems). Giới hạn retry xem Timeout, Retry & Circuit Breaker.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Phân biệt degradation và fallback**: degradation trả ít hơn từ chính hệ đang chạy; fallback chuyển sang một hệ khác.",
      why: "Ẩn khối gợi ý hay trả cache cũ không thêm tải cho ai. Fallback sang database hay sang region khác chuyển toàn bộ tải sang hệ đó đúng lúc nó có thể cũng đang yếu. Phân biệt này là cách đọc tổng hợp từ hai nguồn AWS ở trên.",
    },
    {
      t: "**Harvest và yield** — mất một node thì trả kết quả thiếu một phần dữ liệu (giảm harvest) để request vẫn được trả lời (giữ yield).",
      why: "Fox và Brewer đặt ra cặp thước đo này: yield là xác suất một request được trả lời xong, còn harvest là tỉ lệ dữ liệu có mặt trong câu trả lời (https://users.ece.cmu.edu/~adrian/731-sp04/readings/FB-cap.pdf). Bài báo lấy ví dụ Inktomi: trong cụm 100 node của search engine này, một node hỏng làm harvest giảm 1% cho tới khi phục hồi, còn request vẫn được trả lời. Ứng dụng không chấp nhận câu trả lời thiếu, như cảm biến chỉ báo có hoặc không có vật, thì khi lỗi chỉ còn cách không trả lời, tức giảm yield. Để giữ harvest cho phần quan trọng, bài báo chép phần dữ liệu ưu tiên cao lên nhiều node, nhờ vậy một node hỏng khó làm mất phần đó. Cách search trả kết quả một phần khi shard lỗi xem Distributed Search: query & fetch; quan hệ với CAP xem CAP & Consistency Models.",
    },
    {
      t: "**Giao dịch tiền giữ consistency** — không suy giảm bằng dữ liệu cũ; trả lỗi rõ hoặc chạy saga bù.",
      why: "AWS ghi rằng hệ xử lý giao dịch phải bảo đảm hoặc mọi cập nhật xảy ra hoặc không cập nhật nào, và gợi ý saga để bù bước trước (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html). Xem Bản đồ Multi-step Processes.",
    },
    {
      t: "**Monitoring hỏng thì vẫn phục vụ**, nhưng không được im lặng mất log quá lâu.",
      why: "AWS khuyên vẫn chạy nghiệp vụ khi tạm không gửi được log, metric, trace. Mất telemetry lâu thường không chấp nhận được, và một số nghiệp vụ cần audit đầy đủ để tuân thủ (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_mitigate_interaction_failure_graceful_degradation.html).",
    },
  ],
  tips: [
    "Bị hỏi \"X chết thì sao?\": nói X hard hay soft, trả gì khi X chết, ai bật chế độ đó, test thế nào.",
    "Nghe \"cache chết thì đọc thẳng DB\": hỏi DB có chịu nổi toàn bộ traffic không; không thì giới hạn đồng thời đường đó.",
  ],
  cards: [
    [
      "Vì sao fallback cache sang database có thể làm sập cả site?",
      "Cache hỏng cùng lúc thì toàn bộ traffic dồn sang database vốn chỉ chịu được phần cache miss, database khoá cứng.",
    ],
    [
      "Đổi fallback thành failover nghĩa là gì?",
      "Chạy cả hai đường liên tục bằng traffic thật, nên khi chuyển sang đường phụ thì nó đã được kiểm tra và đủ sức.",
    ],
    [
      "Fallback trả HTTP 200. Đo nó bằng gì?",
      "Metric riêng cho response suy giảm và SLI quality; metric availability không thấy fallback.",
    ],
  ],
  related: ["retry-storm"],
});
