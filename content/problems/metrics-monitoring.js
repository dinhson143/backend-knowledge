BK.problem({
  id: "metrics-monitoring",
  level: 3,
  title: "Metrics Monitoring & Alerting (Datadog)",
  hi: "metrics-monitoring",
  summary: "Thu metric từ hàng chục nghìn host, lưu time series nhiều tháng, trả dashboard trong vài giây và đánh giá rule alert đúng hạn kể cả khi chính hệ thống đang lỗi.",
  topics: ["time-series-db", "slo-alerting", "observability", "consistent-hashing", "pattern-scaling-writes", "caching", "kafka"],
  fr: [
    "Agent trên mỗi host gửi metric (CPU, bộ nhớ, latency, counter tuỳ biến) kèm label",
    "Dashboard query theo label, hàm tổng hợp và khoảng thời gian từ vài phút tới vài tháng",
    "Người dùng định nghĩa rule alert: biểu thức, ngưỡng, thời gian duy trì",
    "Gửi thông báo tới on-call (email, chat, pager), gom nhóm và tắt tạm được",
  ],
  nfr: [
    {
      t: "Ghi hàng triệu mẫu mỗi giây không mất dữ liệu khi một node chết",
      why: "Mỗi series được ghi vào nhiều replica và chỉ báo thành công khi đủ quorum. Mẫu còn trong RAM có WAL để phát lại sau restart.",
    },
    {
      t: "Dashboard vài tuần trả trong vài giây",
      why: "Quét mẫu thô 10 giây của một tháng là hàng trăm nghìn điểm mỗi series. Phải đọc dữ liệu đã tổng hợp sẵn hoặc hạ độ phân giải, chia nhỏ query và cache kết quả.",
    },
    {
      t: "Alert bắn trong khoảng một phút sau khi điều kiện đúng đủ thời gian `for`",
      why: "Alert là lý do hệ thống tồn tại, nên đường đánh giá rule phải tách khỏi tải dashboard. Dashboard chấp nhận eventual consistency, alert thì không được im lặng.",
    },
    {
      t: "Số series có trần theo tenant",
      why: "Mỗi tổ hợp label là một series chiếm RAM ở ingester (https://prometheus.io/docs/practices/naming/#labels). Một deploy thêm label `user_id` có thể làm sập cả cụm, nên giới hạn phải được ép ngay ở đường ghi.",
    },
  ],
  capacity: "Giả định 50.000 host, mỗi host ~1.000 series active (metric hệ thống và app), lấy mẫu mỗi 10 s: 50 triệu series, 5 triệu mẫu/s. Ở 1,5 byte/mẫu (Prometheus ghi trung bình 1–2 byte): 5.000.000 × 86.400 × 1,5 B ≈ 650 GB/ngày, giữ thô 30 ngày ≈ 19 TB trên object storage; giữ thô 1 năm ≈ 240 TB. Replication 3: 150 triệu bản series trong RAM; nếu mỗi ingester ôm ~1,5 triệu series thì cần ~100 ingester. Alert: 20.000 rule đánh giá mỗi phút ≈ 330 query/s. Dashboard: 2.000 dashboard đang mở × 20 panel, refresh 30 s ≈ 1.300 query/s. Số minh hoạ, không phải số đo.",
  entities: [
    "Series (tập label đã sắp xếp → series id)",
    "Sample (timestamp, value)",
    "Block (2 giờ: chunk nén, index, độ phân giải)",
    "AlertRule (expr, for, labels, group)",
    "AlertState (inactive, pending, firing)",
    "Silence, Notification",
  ],
  api: [
    "POST /api/v1/push (remote write: protobuf nén snappy) → 2xx | 4xx (label sai, vượt trần series) | 429 (vượt tốc độ ghi)",
    "GET /api/v1/query_range?query=&start=&end=&step= → matrix",
    "PUT /rules/{namespace} { groups: [{ name, interval, rules: [{ alert, expr, for, labels }] }] }",
    "Ruler → Alertmanager: POST /api/v2/alerts [{ labels, annotations, startsAt, endsAt }]",
  ],
  hldWhy: [
    "**Distributor** kiểm label và trần tốc độ ghi theo tenant rồi hash label để chọn ingester, nên một host xấu không làm chết cả cụm.",
    "**Ingester** giữ khối đang ghi trong RAM kèm WAL, mỗi 2 giờ cắt thành block nén đẩy lên object storage.",
    "**Compactor** gộp block nhỏ và tạo bản hạ độ phân giải, để query dài không phải đọc mẫu thô.",
    "**Query frontend** chia query dài theo ngày, chạy song song và cache kết quả cho dashboard refresh lặp lại.",
    "**Ruler** đánh giá rule theo group trên nhiều replica, gửi alert tới mọi instance Alertmanager để gom nhóm và tắt tạm.",
  ],
  hld: {
    id: "hld-metrics-monitoring",
    title: "HLD — Metrics monitoring và alerting",
    h: 400,
    scenario: "Agent đẩy mẫu qua distributor tới ingester; dashboard đọc qua query frontend; ruler đánh giá rule rồi gửi Alertmanager.",
    context: "Đường ghi, đường đọc dashboard và đường alert dùng chung dữ liệu nhưng tách tải. Để ý ô Ruler đổi từ pending sang firing chỉ sau khi điều kiện đúng đủ thời gian `for`.",
    nodes: [
      { id: "agent", x: 80, y: 70, label: "Agent / host", s: "scrape · WAL" },
      { id: "dist", x: 270, y: 70, label: "Distributor", s: "kiểm · 429 · hash" },
      { id: "ing", x: 470, y: 70, label: "Ingester ×N", s: "RAM + WAL" },
      { id: "obj", x: 670, y: 70, label: "Object storage", s: "block 2 giờ" },
      { id: "dash", x: 80, y: 200, label: "Dashboard" },
      { id: "qf", x: 270, y: 200, label: "Query frontend", w: 150, s: "chia · cache" },
      { id: "comp", x: 670, y: 200, label: "Compactor", s: "gộp · 5m · 1h" },
      { id: "oncall", x: 80, y: 330, label: "On-call" },
      { id: "am", x: 270, y: 330, label: "Alertmanager ×2" },
      { id: "ruler", x: 470, y: 330, label: "Ruler", s: "inactive" },
    ],
    links: [
      ["agent", "dist"],
      ["dist", "ing"],
      ["ing", "obj"],
      ["obj", "comp"],
      ["dash", "qf"],
      ["qf", "ing"],
      ["qf", "obj"],
      ["ruler", "qf"],
      ["ruler", "am"],
      ["am", "oncall"],
    ],
    variants: [
      {
        name: "Mẫu từ host tới alert",
        steps: [
          {
            note: "Agent scrape cục bộ, ghi WAL rồi **đẩy lô** mẫu tới distributor.",
            msgs: [["agent", "dist", "remote write 2.000 mẫu"]],
            detail: "Mẫu của cùng series phải gửi theo thứ tự thời gian; series khác nhau gửi song song được (https://prometheus.io/docs/specs/prw/remote_write_spec/). Agent đọc lại từ WAL nên mạng đứt ngắn, trong thời gian WAL còn giữ, không làm mất mẫu.",
          },
          {
            note: "Distributor kiểm label và **tốc độ ghi của tenant**, rồi hash label để chọn 3 ingester.",
            msgs: [
              ["dist", "ing", "series → 3 replica"],
              ["ing", "dist", "2/3 ack", "ok"],
              ["dist", "agent", "200", "ok"],
            ],
            lesson: "Quorum 2/3: một ingester chậm hoặc chết không chặn đường ghi.",
            detail: "Token trên hash ring thuộc instance có giá trị nhỏ nhất lớn hơn hash; series được nhân bản sang RF − 1 ingester kế tiếp, RF mặc định 3 (https://grafana.com/docs/mimir/latest/references/architecture/hash-ring/). Xem Consistent Hashing.",
          },
          {
            note: "Ingester giữ khối head trong RAM, **mỗi 2 giờ** cắt block nén đẩy lên object storage.",
            msgs: [["ing", "obj", "block 2 giờ", "ok"]],
            set: { obj: "block mới" },
            detail: "WAL ghi mọi series tới khi block lên object storage, nên crash chỉ cần phát lại WAL (https://grafana.com/docs/mimir/latest/references/architecture/components/ingester/). Compactor sau đó gộp block; compactor của Thanos còn tạo bản 5 phút và 1 giờ (https://thanos.io/tip/components/compact.md/).",
          },
          {
            note: "Ruler đánh giá rule mỗi phút; điều kiện vừa đúng thì alert chỉ ở **pending**.",
            msgs: [
              ["ruler", "qf", "error_rate > 5%"],
              ["qf", "ing", "đọc 10 phút gần nhất"],
              ["qf", "ruler", "đúng", "warn"],
            ],
            set: { ruler: "pending" },
            detail: "Pending chưa gửi đi đâu. `for: 5m` buộc điều kiện đúng liên tục 5 phút mới chuyển firing, lọc spike một lần (https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/).",
          },
          {
            note: "Đúng đủ 5 phút: **firing**, ruler gửi tới mọi Alertmanager, Alertmanager gom nhóm rồi báo on-call.",
            msgs: [
              ["ruler", "am", "firing · gửi cả 2 instance"],
              ["am", "oncall", "1 thông báo cho 40 pod", "ok"],
            ],
            set: { ruler: "firing" },
            lesson: "Ruler quyết định khi nào bắn, Alertmanager quyết định báo ai, bao nhiêu lần.",
            detail: "Grouping gộp alert cùng loại thành một thông báo; inhibition và silence chặn thông báo thừa (https://prometheus.io/docs/alerting/latest/alertmanager/). Không đặt load balancer trước Alertmanager mà gửi tới danh sách mọi instance.",
          },
        ],
      },
      {
        name: "Cardinality bùng nổ, ingester chết",
        steps: [
          {
            note: "Một deploy thêm label `user_id`: số series của tenant **tăng vọt**.",
            msgs: [
              ["agent", "dist", "+3 triệu series mới", "err"],
              ["dist", "ing", "series mới của tenant", "err"],
            ],
            set: { ing: "tenant vượt trần" },
            bad: ["ing"],
            detail: "Số series bằng tích số giá trị của các label, nên một label nhiều giá trị nhân cả metric lên. Không chặn thì RAM ingester cạn và mọi tenant cùng chết.",
          },
          {
            note: "Ingester **từ chối** series vượt trần của tenant đó, distributor trả 4xx; tenant khác ghi bình thường.",
            msgs: [
              ["ing", "dist", "4xx: vượt trần series", "warn"],
              ["dist", "agent", "4xx, không retry", "warn"],
              ["dist", "ing", "series cũ vẫn ghi", "ok"],
            ],
            set: { ing: "chặn series mới" },
            detail: "Vượt `max_global_series_per_user` là lỗi phía client nên phần dư bị bỏ, không retry (https://grafana.com/docs/mimir/latest/manage/mimir-runbooks/). Ở agent, `sample_limit` làm cả lần scrape thất bại khi quá số mẫu.",
          },
          {
            note: "Một ingester chết: **quorum 2/3** vẫn đủ nên đường ghi không dừng.",
            msgs: [
              ["dist", "ing", "ghi 2 replica còn sống", "ok"],
            ],
            set: { ing: "1 node restart" },
            bad: ["ing"],
            detail: "Node restart phát lại WAL để dựng lại khối head. Zone-aware replication đặt 3 replica ở 3 zone, nên mất cả một zone vẫn còn quorum.",
          },
          {
            note: "Query chậm làm ruler **lỡ vòng đánh giá**; alert về chính hệ thống báo ngay.",
            msgs: [
              ["ruler", "qf", "query quá hạn", "err"],
              ["ruler", "am", "MissedIterations", "warn"],
            ],
            set: { ruler: "lỡ 2 vòng" },
            lesson: "Hệ thống alert phải tự bị giám sát bởi một đường không dùng chung số phận.",
            detail: "Group chưa xong thì vòng kế bị bỏ và `rule_group_iterations_missed_total` tăng (https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/). Thêm alert luôn bắn (dead man's switch) gửi ra ngoài: tín hiệu ngừng tới nghĩa là đường alert đã chết.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Lưu 5 triệu mẫu mỗi giây thế nào?",
      bad: "Mỗi mẫu một dòng trong bảng SQL.",
      good: "Wide-column store, partition theo (series, ngày).",
      great: "TSDB: head trong RAM kèm WAL, block 2 giờ nén trên object storage, series shard theo hash ring với RF 3.",
      why: {
        bad: "5 triệu dòng mỗi giây kèm index là tải ghi mà một DB quan hệ không chịu nổi. Xoá dữ liệu cũ bằng DELETE sinh dead tuple, và mỗi mẫu tốn hàng chục byte header.",
        good: "Ghi ngang tốt và xoá theo TTL được. Nhưng mỗi mẫu vẫn là một cell riêng nên nén kém, và query theo label phải tự dựng index ngược.",
        great: "Mẫu liên tiếp của cùng series nén còn 1–2 byte, và hết hạn thì bỏ nguyên block thay vì xoá từng dòng (https://prometheus.io/docs/prometheus/latest/storage/). Hash ring chia 5 triệu mẫu/s nhân 3 replica cho ~100 ingester, mỗi node chỉ nhận ~150.000 mẫu/s và ghi thành công khi 2 trên 3 replica nhận (https://grafana.com/docs/mimir/latest/references/architecture/hash-ring/). Xem Time-Series Database.",
      },
    },
    {
      q: "Dashboard 30 ngày vẫn trả trong vài giây?",
      bad: "Query thẳng mẫu thô 10 giây.",
      good: "Recording rule tính sẵn các biểu thức dashboard hay dùng.",
      great: "Recording rule, block hạ độ phân giải 5 phút và 1 giờ, query frontend chia theo ngày và cache kết quả.",
      why: {
        bad: "Một tháng ở 10 giây là ~260.000 điểm mỗi series, nhân hàng nghìn series mỗi panel. Querier hết RAM trước khi vẽ xong.",
        good: "Dashboard đọc một series đã tổng hợp thay vì hàng nghìn series gốc (https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/). Nhưng chỉ có tác dụng với query biết trước, query tự do vẫn quét mẫu thô.",
        great: "Compactor tạo bản 5 phút cho dữ liệu cũ hơn 40 giờ và 1 giờ cho dữ liệu cũ hơn 10 ngày; downsampling không tiết kiệm chỗ mà tăng tốc query dài (https://thanos.io/tip/components/compact.md/). Query frontend chia query theo 24 giờ, chạy song song và cache phần đã tính (https://grafana.com/docs/mimir/latest/references/architecture/components/query-frontend/).",
      },
    },
    {
      q: "Chặn cardinality bùng nổ ở đâu?",
      bad: "Nhận mọi label, xử lý khi RAM đầy.",
      good: "Review danh sách label trước khi merge.",
      great: "Ép trần nhiều tầng: relabel bỏ label xấu và `sample_limit` ở agent, trần series mỗi tenant ở ingester.",
      why: {
        bad: "Khi RAM ingester đầy thì mọi tenant cùng mất dữ liệu, kể cả tenant không làm gì sai. Lúc đó tìm ra label gây lỗi cũng cần chính hệ thống đang chết.",
        good: "Bắt được lỗi hiển nhiên nhưng không chặn label có giá trị lấy từ dữ liệu người dùng lúc chạy. Một lỗi lọt qua vẫn làm sập cụm.",
        great: "Vượt `sample_limit` thì cả lần scrape thất bại (https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Vượt trần series của tenant thì phần dư bị bỏ, chỉ tenant đó chịu (https://grafana.com/docs/mimir/latest/manage/mimir-runbooks/). Cách chọn label: xem Observability: log, metric, trace.",
      },
    },
    {
      q: "Đánh giá 20.000 rule mà không sót, không báo trùng?",
      bad: "Một process cron chạy mọi rule rồi gửi email.",
      good: "Nhiều ruler, mỗi ruler chạy toàn bộ rule.",
      great: "Shard rule theo group trên hash ring của ruler, `for` chống spike, gửi mọi Alertmanager, đo vòng bị lỡ.",
      why: {
        bad: "Một process chết là cả hệ thống im lặng mà không ai biết. Rule chậm kéo trễ mọi rule xếp sau nó.",
        good: "Hết điểm chết đơn nhưng tải đánh giá nhân theo số ruler, và mỗi alert bị gửi nhiều lần nếu không có tầng khử trùng.",
        great: "Ruler chia việc theo rule group qua hash ring (https://grafana.com/docs/mimir/latest/references/architecture/components/ruler/). Alertmanager nhận alert độc lập ở từng instance và nhân bản trạng thái thông báo giữa các peer (https://prometheus.io/docs/alerting/latest/alertmanager/). Rule theo burn rate: xem SLO & Alerting thực chiến.",
      },
    },
  ],
  sims: ["hash-ring", "kafka-acks", "retry-storm"],
  tiers: [
    {
      title: "Một Prometheus scrape và báo động",
      angle: "Thiết kế tối thiểu cho vài trăm host: một node vừa lưu, vừa query, vừa đánh giá rule.",
      points: [
        {
          t: "Prometheus **pull** `/metrics` của từng target theo chu kỳ, lưu TSDB trên đĩa cục bộ.",
          why: "Pull cho biết ngay target nào chết vì scrape thất bại. Local storage không clustered và không replicated nên mất đĩa là mất dữ liệu (https://prometheus.io/docs/prometheus/latest/storage/).",
        },
        {
          t: "Dung lượng ≈ retention × mẫu mỗi giây × 1–2 byte; retention mặc định 15 ngày.",
          why: "Công thức có sẵn trong tài liệu nên ước lượng đĩa trước khi chạy được. Hết hạn thì xoá nguyên block.",
        },
        "Rule alert có `for` gửi tới Alertmanager; Alertmanager gom nhóm và gửi on-call.",
      ],
    },
    {
      title: "Tách đường ghi, đọc và alert",
      angle: "Một node không đủ RAM cho 50 triệu series, nên phải shard series và tách tải đọc khỏi tải ghi.",
      points: [
        {
          t: "Agent remote write tới distributor; distributor hash label để chia series cho ingester.",
          why: "Mọi mẫu của một series về cùng nhóm ingester nên nén liền nhau. Xem Consistent Hashing.",
        },
        {
          t: "Block 2 giờ lên object storage; ingester chỉ giữ dữ liệu gần đây.",
          why: "Object storage rẻ và bền nên retention dài không phụ thuộc đĩa của ingester. Querier đọc dữ liệu mới từ ingester, dữ liệu cũ từ block.",
        },
        "Ruler chạy riêng, shard theo rule group, để dashboard nặng không làm trễ alert.",
      ],
    },
    {
      title: "Ingester chết, agent mất mạng",
      angle: "Từ đường chạy thuận sang đường lỗi: không mất mẫu và không im lặng khi một tầng hỏng.",
      points: [
        {
          t: "Replication 3 với quorum 2, replica đặt ở 3 zone khác nhau.",
          why: "Zone-aware replication rải replica của một series sang các zone khác nhau (https://grafana.com/docs/mimir/latest/references/architecture/components/ingester/).",
        },
        {
          t: "Agent đệm bằng WAL và retry có backoff khi nhận 5xx; không retry 4xx, riêng 429 tuỳ chọn.",
          why: "Spec remote write bắt buộc retry 5xx có backoff, cấm retry 4xx và chỉ cho phép (không bắt buộc) retry 429 (https://prometheus.io/docs/specs/prw/remote_write_spec/). Retry 4xx chỉ làm bão request mà không bao giờ thành công, còn retry 429 khi server quá tải dễ khiến agent tụt lại xa hơn.",
        },
        {
          t: "Chạy hai Prometheus giống nhau làm cặp HA; distributor chỉ ghi một bản.",
          why: "Một agent chết thì bản kia vẫn gửi, còn distributor khử trùng mẫu từ cặp HA (https://grafana.com/docs/mimir/latest/references/architecture/components/distributor/).",
        },
        {
          t: "Nhận mẫu đến muộn trong một cửa sổ có hạn.",
          why: "`out_of_order_time_window` nhận mẫu cũ hơn thời điểm mới nhất của TSDB trong khoảng cấu hình; mặc định là 0 nên phải bật rõ (https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Đặt cửa sổ vài phút thì agent mất mạng ngắn rồi gửi lại vẫn được nhận.",
        },
      ],
    },
    {
      title: "Trần theo tenant, giám sát chính mình",
      angle: "Hệ thống dùng chung nhiều team: một team không được làm sập team khác, và đường alert phải tự bị giám sát.",
      points: [
        {
          t: "Trần theo tenant: tốc độ ghi ở distributor (429), số series active ở ingester (4xx).",
          why: "Distributor trả 429 khi tenant vượt tốc độ ghi (https://grafana.com/docs/mimir/latest/references/architecture/components/distributor/), còn ingester bỏ series vượt `max_global_series_per_user` như lỗi 4xx (https://grafana.com/docs/mimir/latest/manage/mimir-runbooks/). Nhờ vậy lỗi của một tenant chỉ làm tenant đó mất dữ liệu.",
        },
        {
          t: "Dashboard cardinality theo metric và label, báo khi tenant gần trần.",
          why: "Phát hiện label xấu trước khi bị chặn cho team kịp sửa. Nhìn label nào nhiều giá trị nhất là tìm ra thủ phạm.",
        },
        {
          t: "Dead man's switch: một alert luôn bắn, gửi ra hệ thống bên ngoài.",
          why: "Alert ngừng tới nghĩa là ruler, Alertmanager hoặc đường gửi đã chết. Không có tín hiệu này thì hệ thống alert hỏng im lặng.",
        },
        "Alert khi ruler lỡ vòng đánh giá hoặc khi gửi tới Alertmanager thất bại.",
      ],
    },
    {
      title: "Giảm chi phí lưu và tách ghi",
      angle: "Hệ thống đã ổn: chi phí tăng theo số series và độ dài retention, cần đổi kiến trúc mà không dừng.",
      points: [
        {
          t: "Retention theo độ phân giải: thô vài tuần, 5 phút và 1 giờ lâu hơn.",
          why: "Downsampling thêm block chứ không thay block thô, giữ đủ ba mức thì chỗ lưu tăng tới khoảng 3 lần, nên chỉ tiết kiệm khi rút ngắn retention thô (https://thanos.io/tip/components/compact.md/). Thanos khuyến nghị giữ các mức bằng nhau, nên rút retention thô là đánh đổi mất chi tiết cũ.",
        },
        {
          t: "Tìm metric không ai query hay dùng trong rule, rồi bỏ ở agent.",
          why: "Series được ghi mà không ai đọc vẫn tốn RAM ingester và chỗ lưu. Bỏ bằng relabel ở agent trước khi chúng rời host.",
        },
        {
          t: "Histogram thay summary cho latency.",
          why: "Quantile của summary không cộng được giữa các instance; bucket của histogram thì cộng được rồi mới tính quantile (https://prometheus.io/docs/practices/histograms/).",
        },
        {
          t: "Đặt Kafka giữa distributor và ingester để tách hẳn đường ghi khỏi đường đọc.",
          why: "Distributor coi ghi thành công khi đã commit vào Kafka; replication do Kafka lo (https://grafana.com/docs/mimir/latest/references/architecture/hash-ring/). Ingester đọc series từ partition Kafka. Xem Kafka chuyên sâu.",
        },
      ],
    },
  ],
});
