BK.topic({
  id: "synthetic-monitoring",
  track: "sd",
  section: "sd-core",
  title: "Synthetic monitoring & black-box probe",
  goal: "Đặt probe gọi hệ thống từ ngoài để bắt lỗi user thấy, cả khi chưa có traffic thật",
  needs: ["slo-alerting"],
  tldr: {
    t: "**White-box** đọc metric bên trong; **black-box** gọi hệ thống từ ngoài như user. **Synthetic probe** bắt lỗi đang xảy ra kể cả lúc không có traffic, nhưng không báo trước sự cố sắp tới.",
    why: "SRE book: black-box hướng triệu chứng, chỉ thấy vấn đề đang diễn ra; white-box thấy vấn đề sắp tới và lỗi bị retry che. Google dùng white-box nhiều, black-box ít nhưng ở chỗ quan trọng (https://sre.google/sre-book/monitoring-distributed-systems/).",
  },
  story: {
    problem: "DNS hết hạn hoặc cert TLS hỏng lúc 3 giờ sáng; không request nào tới server nên mọi metric bên trong vẫn xanh.",
    idea: "Chạy probe định kỳ từ nhiều vị trí ngoài mạng, đi đúng đường của user và kiểm cả nội dung trả về.",
    tradeoff: "Probe đi đường cố định nên không đại diện cho mọi user, và script nhiều bước phải bảo trì như code.",
  },
  diagrams: [
    {
      src: "content/svg/synthetic-monitoring-blackbox.svg",
      caption: "Prometheus scrape `/probe` của blackbox_exporter, exporter đi probe trang checkout trong giới hạn `scrape_timeout` rồi trả `probe_success`.",
      source: "https://github.com/prometheus/blackbox_exporter",
    },
  ],
  table: {
    head: ["Tiêu chí", "White-box", "Black-box probe"],
    rows: [
      ["Đo gì", "Metric, log, trace do chính hệ thống xuất ra.", "Kết quả một request giả lập gửi từ ngoài vào."],
      {
        cells: ["Bắt tốt", "Vấn đề sắp tới và lỗi bị retry che.", "Lỗi chặn đường vào: DNS, TLS, LB, firewall."],
        why: "Định nghĩa và điểm mạnh theo https://sre.google/sre-book/monitoring-distributed-systems/. SLO Workbook xếp black-box probe là nơi đo bắt được lỗi chặn đường vào mạng của bạn (https://sre.google/workbook/implementing-slos/).",
      },
      {
        cells: ["Bỏ sót", "Request không bao giờ tới được process.", "Lỗi chỉ một phần user gặp, như một shard hay một tenant."],
        why: "SLO Workbook nói prober có thể bỏ sót lỗi chỉ ảnh hưởng một phần user (https://sre.google/workbook/implementing-slos/). Phân biệt DB chậm với mạng chậm cần white-box ở cả hai phía (https://sre.google/sre-book/monitoring-distributed-systems/).",
      },
      ["Dùng để", "Chẩn đoán nguyên nhân và cảnh báo sớm.", "Page khi user chắc chắn đang bị ảnh hưởng."],
    ],
  },
  sections: [
    {
      title: "Ba loại probe",
      intro: "Cùng là black-box nhưng khác độ sâu: từ chạm cổng mạng tới đi trọn một hành trình user.",
      table: {
        head: ["Loại", "Kiểm gì", "Công cụ ví dụ"],
        rows: [
          {
            cells: ["Reachability", "Host trả ping, cổng TCP mở, DNS trả bản ghi đúng.", "Module `icmp`, `tcp`, `dns` của blackbox_exporter."],
            why: "blackbox_exporter probe qua HTTP, HTTPS, DNS, TCP, ICMP và gRPC (https://github.com/prometheus/blackbox_exporter). Probe `dns` bắt buộc có `query_name`; `query_type` mặc định là `ANY` (https://github.com/prometheus/blackbox_exporter/blob/master/CONFIGURATION.md).",
          },
          {
            cells: ["HTTP check", "Status, nội dung body, TLS và hạn cert của một URL.", "Module `http` của blackbox_exporter."],
            why: "Prober HTTP xuất `probe_http_status_code`, thời gian từng pha qua `probe_http_duration_seconds{phase}` (resolve, connect, tls, processing, transfer) và `probe_ssl_earliest_cert_expiry` (https://github.com/prometheus/blackbox_exporter/blob/master/prober/http.go).",
          },
          {
            cells: ["Script nhiều bước", "Một hành trình: đăng nhập, tìm, thêm giỏ, thanh toán.", "CloudWatch Synthetics canary, script có trình duyệt headless."],
            why: "AWS gọi script này là canary, khác canary release; xem Canary analysis và progressive delivery. Canary viết bằng Node.js, Python hoặc Java, chạy thành Lambda; bản Node.js và Python dùng được Playwright, Puppeteer hoặc Selenium. Canary chạy dày nhất mỗi phút một lần (https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Synthetics_Canaries.html).",
          },
        ],
      },
    },
    {
      title: "blackbox_exporter chạy thế nào",
      intro: "Prometheus không tự probe; nó scrape exporter và truyền target qua tham số URL.",
      flow: true,
      points: [
        {
          t: "**Prometheus gọi `/probe`** — mỗi lần scrape gửi `target` và `module` tới exporter.",
          why: "Ví dụ `http://localhost:9115/probe?target=google.com&module=http_2xx`; exporter nghe ở `:9115` (https://github.com/prometheus/blackbox_exporter). Thêm `debug=true` để xem log của đúng lần probe đó.",
        },
        {
          t: "**Relabel đổi target thành tham số** — địa chỉ cần probe thành `__param_target`, còn `__address__` trỏ về exporter.",
          why: "Nhãn `instance` lấy lại từ `__param_target`, nên dashboard hiện URL được probe thay vì địa chỉ exporter (https://github.com/prometheus/blackbox_exporter).",
        },
        {
          t: "**Exporter probe trong giới hạn timeout** — timeout lấy từ `scrape_timeout` của Prometheus.",
          why: "`timeout` của module chỉ hạ thấp hơn được; không đặt gì thì mặc định 120 giây. Chia `probe_duration_seconds` cho `probe_timeout_seconds` để biết probe đã dùng bao nhiêu phần timeout (https://github.com/prometheus/blackbox_exporter).",
        },
        {
          t: "**Trả `probe_success` cùng metric chi tiết** — rule alert dựa trên `probe_success`, còn metric pha để chẩn đoán.",
          why: "`probe_success` báo probe có thành công không (https://github.com/prometheus/blackbox_exporter). Pha `resolve` chậm trỏ về DNS, pha `tls` chậm trỏ về handshake, trước khi phải đọc log.",
        },
      ],
      code: {
        lang: "yaml",
        lines: [
          "scrape_configs:",
          "  - job_name: 'blackbox'",
          "    metrics_path: /probe",
          "    params:",
          ["      module: [http_2xx]", "Module định nghĩa trong blackbox.yml"],
          "    static_configs:",
          "      - targets:",
          "        - https://prometheus.io",
          "    relabel_configs:",
          "      - source_labels: [__address__]",
          ["        target_label: __param_target", "URL cần probe thành tham số ?target="],
          "      - source_labels: [__param_target]",
          ["        target_label: instance", "Dashboard hiện URL, không hiện exporter"],
          "      - target_label: __address__",
          ["        replacement: 127.0.0.1:9115", "Địa chỉ thật của exporter; trích README"],
        ],
      },
    },
    {
      title: "Thiết kế probe đáng tin",
      points: [
        {
          t: "**Probe từ ít nhất ba vị trí** và chỉ page khi nhiều vị trí cùng lỗi.",
          why: "Grafana khuyên check quan trọng trên probe công khai chạy từ ít nhất ba vị trí, để giảm nhiễu khi test qua internet (https://grafana.com/docs/grafana-cloud/platform/cost-management-and-billing/analyze-costs/reduce-costs/synthetic-monitoring-costs/). AWS cũng nêu alarm chỉ bật khi nhiều vị trí thấy lỗi để giảm báo nhầm (https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Synthetics_Canaries_MultiLocation.html).",
        },
        {
          t: "**Kiểm nội dung, không chỉ status** — trang lỗi hoặc trang đăng nhập vẫn có thể trả `200`.",
          why: "Module `http` mặc định chấp nhận mọi `2xx` và tự theo redirect (`follow_redirects` là `true`). Thêm `fail_if_body_not_matches_regexp` với chuỗi chỉ trang đúng mới có (https://github.com/prometheus/blackbox_exporter/blob/master/CONFIGURATION.md).",
        },
        {
          t: "**Alert hạn cert trước nhiều ngày** bằng `probe_ssl_earliest_cert_expiry`, không chờ probe TLS thất bại.",
          why: "Prober HTTP đặt metric này bằng thời điểm Unix hết hạn sớm nhất trong các cert server gửi về (https://github.com/prometheus/blackbox_exporter/blob/master/prober/http.go). Lấy nó trừ `time()` ra số giây còn lại để alert trước khi user thấy lỗi.",
        },
        {
          t: "**Tách lỗi probe khỏi lỗi service** — script hỏng hay đường probe khác user không có nghĩa là service hỏng.",
          why: "CloudWatch tách `Failed` (canary tự lỗi khi chạy) khỏi `SuccessPercent` (lần chạy không thấy lỗi nào) (https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Synthetics_Canaries_metrics.html). Với blackbox_exporter, IPv6 được ưu tiên mặc định (`preferred_ip_protocol: ip6`), nên đường probe có thể khác đường của user.",
        },
        {
          t: "**Probe thành công có thể che lỗi thật** khi cộng chung vào SLI của traffic user.",
          why: "SLO Workbook: traffic tổng hợp cho thêm tín hiệu và dùng lại được SLO sẵn có, nhưng request tổng hợp thành công có thể che tín hiệu của user thật. Nó cũng chỉ tổng hợp được một phần nhỏ các loại request (https://sre.google/workbook/alerting-on-slos/). Đo trải nghiệm của user thật trên trình duyệt và app: xem RUM: Web Vitals, crash và ANR.",
        },
        {
          t: "**Script giữ secret ngoài code** và chỉ gọi endpoint bạn kiểm soát.",
          why: "Code canary gửi dạng zip hiện trong log CloudTrail; AWS khuyên không để secret trong code, dùng Secrets Manager và IAM role hẹp. Log của canary ghi URL request, nên dùng `restrictedUrlParameters` để che tham số nhạy cảm; header và body mặc định không được ghi (https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/servicelens_canaries_security.html).",
        },
      ],
    },
  ],
  tips: [
    "Nêu probe khi hỏi monitoring: nó bắt DNS, TLS, LB hỏng mà metric bên trong không thấy.",
    "Nói rõ page khi probe lỗi từ nhiều vị trí, và xem riêng lỗi của traffic thật để probe không che nó.",
  ],
  cards: [
    [
      "Vì sao chỉ có white-box monitoring thì có thể bỏ lỡ sự cố lớn?",
      "Khi request không tới được process, như DNS hay TLS hỏng, metric bên trong im lặng và trông như hệ khoẻ.",
    ],
    [
      "Probe chỉ kiểm status `2xx` sai ở đâu?",
      "Trang lỗi hay trang đăng nhập vẫn trả 200 sau redirect. Kiểm thêm một chuỗi chỉ trang đúng mới có trong body.",
    ],
    [
      "Vì sao không page khi probe ở một vị trí thất bại?",
      "Lỗi mạng tại vị trí đó cũng làm probe hỏng. Chạy từ ba vị trí trở lên và page khi nhiều vị trí cùng lỗi.",
    ],
  ],
});
