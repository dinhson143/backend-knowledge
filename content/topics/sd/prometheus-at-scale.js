BK.topic({
  id: "prometheus-at-scale",
  track: "sd",
  section: "sd-core",
  title: "Scale Prometheus: remote write và HA",
  goal: "Viết recording rule, tinh chỉnh remote write, chạy cặp HA và chọn kho lưu dài hạn",
  needs: ["metric-types-histograms", "time-series-db"],
  tldr: {
    t: "Một Prometheus là database một node. Scale bằng **recording rule** tính sẵn query nặng, **remote write** đẩy mẫu sang kho dài hạn, và **cặp HA** giống nhau được khử trùng.",
    why: "Local storage không clustered, không replicated, nên mất đĩa là mất dữ liệu (https://prometheus.io/docs/prometheus/latest/storage/). Cách TSDB lưu block và vì sao cardinality làm nổ series: xem Time-Series Database.",
  },
  story: {
    problem: "Một Prometheus chết đĩa là mất cả tháng metric, còn dashboard 30 ngày quét hàng triệu mẫu thô rồi timeout.",
    idea: "Tính sẵn query hay dùng, chạy hai bản scrape giống nhau, đẩy mẫu lên kho chung trên object storage.",
    tradeoff: "Thêm queue remote write, bước khử trùng và compactor phải vận hành; remote write tốn thêm RAM và mạng.",
  },
  diagrams: [
    {
      src: "content/svg/prometheus-at-scale-remote-write.svg",
      caption: "Remote write đọc WAL qua một queue cho mỗi đích, chia mẫu vào shard, gửi theo batch và retry; kho chung khử trùng hai replica.",
      source: "https://prometheus.io/docs/practices/remote_write/",
    },
  ],
  sections: [
    {
      title: "Recording rule đúng chuẩn",
      intro: "Recording rule tính một biểu thức PromQL theo chu kỳ và lưu kết quả thành series mới.",
      points: [
        {
          t: "**Tên dạng `level:metric:operations`** — level là các label còn lại, operations ghi phép tính mới nhất trước.",
          why: "Phần metric giữ nguyên tên gốc, chỉ bỏ `_total` khi đã qua `rate()` (https://prometheus.io/docs/practices/rules/). Nhìn tên `path:requests:rate5m` là biết series đã gộp tới label `path` và là rate 5 phút.",
        },
        {
          t: "**Luôn gộp bằng `without`** — ghi rõ label bị bỏ thay vì liệt kê label được giữ bằng `by`.",
          why: "`without` giữ mọi label khác như `job`, tránh hai series trùng tên xung đột và cho alert nhiều ngữ cảnh hơn (https://prometheus.io/docs/practices/rules/).",
        },
        {
          t: "**Gộp tử, mẫu rồi mới chia** — với tỉ lệ, không lấy trung bình của các tỉ lệ.",
          why: "Docs nói trung bình của tỉ lệ hay của trung bình không đúng về thống kê (https://prometheus.io/docs/practices/rules/). Instance ít traffic mà lỗi 50% sẽ kéo lệch kết quả nếu lấy trung bình tỉ lệ.",
        },
        {
          t: "**Group chậm thì bỏ vòng** — rule trong group chạy tuần tự; vòng trước chưa xong thì vòng kế bị bỏ, series có khoảng trống.",
          why: "Các rule trong một group chạy tuần tự với cùng thời điểm đánh giá (https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/). Mỗi vòng bị bỏ làm tăng `rule_group_iterations_missed_total`, nên đặt alert trên metric này.",
        },
      ],
    },
    {
      title: "Ví dụ rule file",
      code: {
        lang: "yaml",
        lines: [
          "groups:",
          "  - name: requests",
          "    rules:",
          ["      - record: instance_path:requests:rate5m", "giữ label instance, path"],
          "        expr: rate(requests_total{job=\"myjob\"}[5m])",
          ["      - record: path:requests:rate5m", "gộp bỏ instance"],
          "        expr: sum without (instance)(instance_path:requests:rate5m{job=\"myjob\"})",
          ["      - record: instance_path:request_failures:rate5m", "tử số của tỉ lệ"],
          "        expr: rate(request_failures_total{job=\"myjob\"}[5m])",
          ["      - record: path:request_failures_per_requests:ratio_rate5m", "tử chia mẫu sau khi gộp"],
          "        expr: |",
          "          sum without (instance)(instance_path:request_failures:rate5m{job=\"myjob\"})",
          "          /",
          "          sum without (instance)(instance_path:requests:rate5m{job=\"myjob\"})",
        ],
      },
      points: [
        {
          t: "**Kiểm rule trước khi deploy** bằng `promtool check rules <file>`; lỗi thì lệnh thoát mã 1.",
          why: "Chạy lệnh này trong CI để rule sai cú pháp không tới production (https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/). Ví dụ trên theo mẫu đặt tên trong trang best practice của Prometheus. Test logic của rule: xem Test alert và recording rule như code.",
        },
      ],
    },
    {
      title: "Remote write: đường đi của mẫu",
      intro: "Mẫu đã scrape đi qua bốn bước trước khi tới kho từ xa.",
      flow: true,
      points: [
        {
          t: "**Đọc từ WAL** — mỗi đích remote write có một queue riêng đọc WAL.",
          why: "WAL giữ ít nhất khoảng hai giờ dữ liệu thô, nên queue đọc lại được sau lỗi mạng ngắn (https://prometheus.io/docs/prometheus/latest/storage/, https://prometheus.io/docs/practices/remote_write/).",
        },
        {
          t: "**Chia vào shard** — queue chia mẫu cho các shard trong RAM; Prometheus tự tính số shard.",
          why: "Số shard tính theo tốc độ mẫu vào, số mẫu còn chờ và thời gian gửi (https://prometheus.io/docs/practices/remote_write/). Một shard đầy thì Prometheus ngừng đọc WAL cho mọi shard, nên một đích chậm làm cả queue tụt lại.",
        },
        {
          t: "**Gom batch rồi gửi** — shard gửi khi đủ `max_samples_per_send` hoặc hết `batch_send_deadline`.",
          why: "Mặc định 2000 mẫu và 5 giây (https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Hệ ít mẫu chịu được trễ thì tăng deadline để mỗi request gửi nhiều hơn.",
        },
        {
          t: "**Lỗi thì retry có backoff** — endpoint chết quá 2 giờ thì mẫu chưa gửi bị mất.",
          why: "Backoff nhân đôi từ `min_backoff` 30ms tới `max_backoff` 5s (https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Sau 2 giờ WAL bị compact nên phần chưa gửi không còn để đọc lại (https://prometheus.io/docs/practices/remote_write/).",
        },
      ],
    },
    {
      title: "Tinh chỉnh `queue_config`",
      table: {
        head: ["Tham số", "Mặc định", "Chỉnh khi"],
        rows: [
          {
            cells: ["`capacity`", "10000", "Đặt gấp 3 tới 10 lần `max_samples_per_send`."],
            why: "Capacity quá lớn tốn RAM và làm resharding chậm (https://prometheus.io/docs/practices/remote_write/). RAM của queue xấp xỉ số shard × (capacity + `max_samples_per_send`), dưới khoảng 2 MB mỗi shard với mặc định.",
          },
          {
            cells: ["`max_shards`", "50", "Giảm khi endpoint dễ quá tải hoặc RAM chật."],
            why: "Docs nói hiếm khi cần tăng quá mặc định, trừ khi ghi tới endpoint rất chậm (https://prometheus.io/docs/practices/remote_write/). Tăng `capacity` hay batch thì nên giảm `max_shards` để giữ RAM.",
          },
          {
            cells: ["`min_shards`", "1", "Tăng để không tụt lại ngay sau khi khởi động."],
            why: "Phần lớn hệ không cần đổi (https://prometheus.io/docs/practices/remote_write/).",
          },
          {
            cells: ["`max_samples_per_send`", "2000", "Tăng nếu backend nhận được request lớn."],
            why: "Nhiều hệ chạy tốt với batch lớn hơn mà độ trễ không tăng đáng kể; vài backend lại chậm với request lớn (https://prometheus.io/docs/practices/remote_write/).",
          },
        ],
      },
      points: [
        {
          t: "**Theo dõi `prometheus_remote_storage_samples_pending`** — tăng mãi nghĩa là remote write không theo kịp.",
          why: "Bật remote write thường tăng khoảng 25% RAM, tuỳ hình dạng dữ liệu; series churn tốn hơn vì code giữ bảng series ID tới label (https://prometheus.io/docs/practices/remote_write/). `write_relabel_configs` lọc bớt mẫu trước khi gửi.",
        },
      ],
    },
    {
      title: "HA: chạy hai bản và khử trùng",
      intro: "Hai Prometheus scrape cùng target, chỉ khác một external label đánh dấu replica.",
      table: {
        head: ["Cách", "Khử trùng ở đâu", "Cần cấu hình"],
        rows: [
          {
            cells: ["Thanos Querier", "Lúc đọc: gộp series chỉ khác replica label.", "`--query.replica-label` trỏ tới label replica."],
            why: "Thuật toán mặc định `penalty` chỉ lấp khoảng trống sau một cửa sổ phạt, tránh nhảy qua lại giữa hai replica lệch nhau chút ít (https://thanos.io/tip/components/query.md/). Gộp cũng che được lỗ scrape của một bản.",
          },
          {
            cells: ["Mimir HA tracker", "Lúc ghi: distributor chỉ nhận mẫu của replica được bầu.", "External label `cluster`, `__replica__`; bật `-distributor.ha-tracker.enable`."],
            why: "Mẫu từ replica không phải leader bị bỏ, trả HTTP 202 \"replicas did not match\" (https://grafana.com/docs/mimir/latest/configure/configure-high-availability-deduplication/). Leader im khoảng 30 giây theo mặc định thì Mimir chuyển sang replica kia.",
          },
          {
            cells: ["Federation", "Không khử trùng; Prometheus trên kéo series chọn lọc.", "`/federate` với ít nhất một `match[]`, bật `honor_labels`."],
            why: "Federation hợp để gom series đã tổng hợp từ nhiều datacenter hoặc lấy dữ liệu chéo service (https://prometheus.io/docs/prometheus/latest/federation/). Nó chỉ lấy giá trị hiện tại, nên không thay được kho dài hạn.",
          },
        ],
      },
    },
    {
      title: "Lưu dài hạn: chọn kiểu nào",
      table: {
        head: ["Kiểu", "Cách đưa dữ liệu", "Hợp khi"],
        rows: [
          {
            cells: ["Thanos sidecar", "Chạy cạnh Prometheus, upload block 2 giờ lên object storage.", "Đã có Prometheus đầy đủ, muốn thêm lưu dài hạn ít thay đổi."],
            why: "Hai cờ block duration min và max phải bằng nhau (khuyên 2h) để tắt compaction local (https://thanos.io/tip/components/sidecar.md/). Mỗi Prometheus cần bộ external label duy nhất trong cả hệ Thanos.",
          },
          {
            cells: ["Kho nhận remote write", "Thanos Receive hoặc Mimir nhận mẫu đẩy tới, tự ghi block.", "Nhiều cluster đẩy về một chỗ, cần multi-tenant."],
            why: "Receive dựng trên TSDB của Prometheus, mặc định upload block mỗi 2 giờ, tenant lấy từ header `THANOS-TENANT`, `--receive.replication-factor` quyết định số bản ghi (https://thanos.io/tip/components/receive.md/).",
          },
          {
            cells: ["Prometheus agent mode", "Chạy `--agent`: chỉ scrape và remote write.", "Cluster biên chỉ cần gửi mẫu về trung tâm."],
            why: "Agent tắt query, alert và local storage, thay bằng một WAL tối ưu cho remote write (https://prometheus.io/docs/prometheus/latest/prometheus_agent/). Rule và alert vì vậy phải chạy ở hệ phía sau.",
          },
        ],
      },
      points: [
        {
          t: "**Downsampling không tiết kiệm chỗ** — compactor thêm bản 5 phút và 1 giờ bên cạnh block thô.",
          why: "Thanos tạo bản 5 phút cho block cũ hơn 40 giờ và bản 1 giờ cho block cũ hơn 10 ngày (https://thanos.io/tip/components/compact.md/). Chỉ tiết kiệm khi đặt `--retention.resolution-raw` ngắn hơn; compactor phải chạy đúng một bản cho mỗi bucket.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi Prometheus không HA: chạy hai bản có replica label, khử trùng lúc đọc hoặc ghi, lưu dài hạn trên object storage.",
  ],
  cards: [
    [
      "Kho remote write chết 3 giờ thì mất gì?",
      "Mẫu chưa gửi trong khoảng quá 2 giờ bị mất, vì WAL đã compact và queue không còn gì để đọc lại.",
    ],
    [
      "Vì sao không trung bình tỉ lệ lỗi của từng instance?",
      "Trung bình của tỉ lệ sai về thống kê; cộng tử và mẫu của mọi instance trước rồi mới chia.",
    ],
    [
      "Thanos Querier và Mimir HA tracker khác nhau thế nào?",
      "Querier gộp lúc đọc các series chỉ khác replica label; HA tracker bỏ mẫu của replica không phải leader ngay lúc ghi.",
    ],
  ],
});
