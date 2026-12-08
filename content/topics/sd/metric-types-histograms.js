BK.topic({
  id: "metric-types-histograms",
  track: "sd",
  section: "sd-core",
  title: "Loại metric và histogram",
  goal: "Chọn counter, gauge, histogram hay summary và đặt bucket để percentile đủ chính xác",
  needs: ["observability"],
  tldr: {
    t: "**Counter** chỉ tăng và đọc bằng `rate()`; **gauge** lên xuống và đọc giá trị hiện tại. Latency đo bằng **histogram** vì gộp được giữa instance; sai số percentile tối đa bằng độ rộng bucket.",
    why: "Summary tính quantile sẵn trong process nên không gộp được giữa instance (https://prometheus.io/docs/practices/histograms/). Vì sao percentile thắng trung bình: xem Observability: log, metric, trace.",
  },
  story: {
    problem: "Dashboard p95 là 295ms trong khi request thật nằm quanh 220ms, vì bucket gần nhất là 0.2 và 0.3 giây.",
    idea: "Chọn đúng loại metric, đặt cận bucket ngay ngưỡng SLO, hoặc dùng native histogram có bucket mũ tự chia.",
    tradeoff: "Mỗi bucket cổ điển là một time series nhân với mọi tổ hợp label, nên bucket mịn làm tăng cardinality.",
  },
  diagrams: [
    {
      src: "content/svg/metric-types-histograms-quantile.svg",
      caption: "Histogram cổ điển từ `observe` tới p95: request dồn quanh 220ms trong bucket 0.2–0.3 nhưng nội suy cho p95 là 295ms.",
      source: "https://prometheus.io/docs/practices/histograms/",
    },
  ],
  table: {
    head: ["Loại", "Dùng cho", "Đọc bằng", "Bẫy"],
    rows: [
      {
        cells: ["Counter", "Số request, số lỗi, số byte đã gửi.", "`rate()` hoặc `increase()` trên cửa sổ.", "Dùng cho giá trị có thể giảm."],
        why: "Counter chỉ tăng hoặc về 0 khi restart; Prometheus dặn không dùng counter cho giá trị giảm được (https://prometheus.io/docs/concepts/metric_types/). `rate()` tự bù lần reset do target restart (https://prometheus.io/docs/prometheus/latest/querying/functions/). Tên counter có hậu tố `_total`, như `http_requests_total` (https://prometheus.io/docs/practices/naming/).",
      },
      {
        cells: ["Gauge", "Bộ nhớ đang dùng, độ sâu queue, số request đang chạy.", "Giá trị hiện tại, hoặc `deriv()` để xem xu hướng.", "Gọi `rate()` trên gauge."],
        why: "Gauge lên xuống tuỳ ý (https://prometheus.io/docs/concepts/metric_types/). Tài liệu PromQL nói `rate` chỉ dùng cho counter và `deriv` chỉ dùng cho gauge (https://prometheus.io/docs/prometheus/latest/querying/functions/).",
      },
      {
        cells: ["Histogram", "Latency, kích thước response.", "`histogram_quantile()` hoặc tỉ lệ dưới một ngưỡng.", "Bucket đặt sai làm percentile sai nhiều."],
        why: "Histogram đếm quan sát vào bucket có cận cấu hình được và giữ thêm tổng (https://prometheus.io/docs/concepts/metric_types/). Server tính quantile lúc query, nên đổi φ hay cửa sổ không phải sửa code (https://prometheus.io/docs/practices/histograms/).",
      },
      {
        cells: ["Summary", "Quantile của một instance khi không cần gộp.", "Đọc thẳng series `{quantile=\"0.95\"}`.", "Lấy trung bình quantile của nhiều instance."],
        why: "Summary tính quantile trên cửa sổ trượt ngay trong client, tốn hơn histogram, và φ phải chọn từ lúc viết code (https://prometheus.io/docs/practices/histograms/). Tài liệu đánh dấu `avg(...{quantile=\"0.95\"})` là sai vì kết quả vô nghĩa về thống kê.",
      },
    ],
  },
  sections: [
    {
      title: "Từ observe() tới p95",
      flow: true,
      points: [
        {
          t: "**App gọi `observe(0.22)`** — mọi bucket có `le` ≥ 0.22 tăng 1, cùng `_sum` và `_count`.",
          why: "Bucket cổ điển là counter cộng dồn: `_bucket{le=\"0.3\"}` đếm mọi quan sát ≤ 0.3 giây, còn `le=\"+Inf\"` bằng `_count` (https://prometheus.io/docs/concepts/metric_types/). Khi Prometheus scrape, mỗi bucket là một series riêng.",
        },
        {
          t: "**Lấy `rate` rồi `sum by (le)`** — tốc độ tăng của từng bucket, gộp giữa các instance.",
          why: "Gộp được vì mỗi bucket là counter có cùng cận trên mọi instance; cận khác nhau thì phép cộng vô nghĩa (https://prometheus.io/docs/practices/histograms/).",
        },
        {
          t: "**`histogram_quantile(0.95, …)` nội suy trong bucket** chứa hạng 95%.",
          why: "Với histogram cổ điển, hàm giả định quan sát rải đều trong bucket, tức nội suy tuyến tính (https://prometheus.io/docs/prometheus/latest/querying/functions/). Nó không biết quan sát thật dồn ở đâu trong bucket.",
        },
        {
          t: "**Sai số tối đa một bucket** — dồn quanh 220ms mà bucket 0.2–0.3 cho p95 ước 295ms.",
          why: "Ví dụ của Prometheus: cùng dữ liệu, native histogram hệ số 1.1 cho 228ms (https://prometheus.io/docs/practices/histograms/). Vì vậy đặt một cận bucket đúng ngưỡng SLO, hoặc dùng native histogram.",
        },
      ],
    },
    {
      title: "Histogram cổ điển xuất ra gì",
      intro: "Một histogram tên `http_request_duration_seconds` sinh ba nhóm series; mọi truy vấn latency đều dựng từ chúng.",
      table: {
        head: ["Series", "Chứa gì"],
        rows: [
          {
            cells: ["`_bucket{le=\"0.3\"}`", "Số quan sát nhỏ hơn hoặc bằng 0.3 giây, cộng dồn từ bucket thấp nhất."],
            why: "Bucket là cumulative: `le` là cận trên bao gồm, nên bucket 0.3 chứa luôn mọi quan sát của bucket 0.1 (https://prometheus.io/docs/concepts/metric_types/).",
          },
          {
            cells: ["`_bucket{le=\"+Inf\"}`", "Mọi quan sát, bằng đúng `_count`."],
            why: "`histogram_quantile` đòi bucket cao nhất có cận `+Inf` (https://prometheus.io/docs/prometheus/latest/querying/functions/).",
          },
          {
            cells: ["`_sum`", "Tổng mọi giá trị đã quan sát."],
            why: "Quan sát âm làm `_sum` giảm được, phá giả định của PromQL; lỗi này chỉ có ở summary và histogram cổ điển (https://prometheus.io/docs/practices/histograms/).",
          },
          ["`_count`", "Số lần quan sát."],
        ],
      },
      code: {
        lang: "promql",
        lines: [
          ["sum by (job) (rate(http_request_duration_seconds_bucket{le=\"0.3\"}[5m]))", "Request xong trong 300ms"],
          "/",
          ["  sum by (job) (rate(http_request_duration_seconds_count[5m]))", "Chia tổng: tỉ lệ đạt SLO, không nội suy"],
          "",
          ["rate(http_request_duration_seconds_sum[5m])", "Latency trung bình"],
          "/",
          "  rate(http_request_duration_seconds_count[5m])",
          "",
          ["histogram_quantile(0.95, sum by (le) (rate(http_request_duration_seconds_bucket[5m])))", "p95 ước lượng, gộp mọi instance"],
        ],
      },
      points: [
        {
          t: "**Tỉ lệ dưới ngưỡng là số chính xác**, còn `histogram_quantile` là số ước lượng bằng nội suy.",
          why: "Ba truy vấn trên lấy từ trang histogram của Prometheus (https://prometheus.io/docs/practices/histograms/). Với histogram cổ điển, `histogram_quantile` giả định quan sát rải đều trong bucket, tức nội suy tuyến tính (https://prometheus.io/docs/prometheus/latest/querying/functions/).",
        },
      ],
    },
    {
      title: "Chọn bucket cho histogram cổ điển",
      points: [
        {
          t: "**Đặt một cận bucket đúng ngưỡng SLO**, ví dụ `0.3` cho SLO 300ms, để tỉ lệ đạt SLO là phép chia đúng.",
          why: "Bucket cố định cho phép tính chính xác tỉ lệ request dưới ngưỡng (https://prometheus.io/docs/practices/histograms/). Apdex với mục tiêu 300ms và mức chịu được 1.2 giây cần bucket ở đúng 0.3 và 1.2.",
        },
        {
          t: "**Sai số tối đa một bucket**: percentile ước lượng chỉ chính xác tới bucket chứa nó, nên bucket thưa làm p95 lệch xa.",
          why: "Ví dụ của Prometheus: request dồn quanh 220ms, bucket cổ điển 0.2–0.3 cho p95 ước 295ms; native histogram hệ số 1.1 cho 228ms. Dồn quanh 320ms thì bucket 0.3–0.45 cho 443ms (https://prometheus.io/docs/practices/histograms/).",
        },
        {
          t: "**Bucket mặc định chỉ là điểm khởi đầu** cho response time mạng; đa số service phải tự đặt.",
          why: "`DefBuckets` của client Go là .005, .01, .025, .05, .1, .25, .5, 1, 2.5, 5, 10 giây, và doc nói nhiều khả năng bạn phải tự định nghĩa bucket. `ExponentialBuckets(start, factor, count)` sinh cận nhân dần theo `factor` (https://pkg.go.dev/github.com/prometheus/client_golang/prometheus).",
        },
        {
          t: "**Cận cao nhất phải trên timeout**, vì percentile rơi vào bucket `+Inf` chỉ trả cận của bucket kế cuối.",
          why: "Khi quantile nằm ở bucket cao nhất, `histogram_quantile` trả cận trên của bucket thứ hai từ trên xuống (https://prometheus.io/docs/prometheus/latest/querying/functions/). Bucket cuối là 10 giây thì p99 không bao giờ hiện quá 10 giây dù request treo 30 giây.",
        },
        {
          t: "**Không đổi bucket tuỳ tiện**: gộp giữa instance chỉ đúng khi mọi instance dùng cùng cận bucket.",
          why: "Đổi bucket về sau gây gián đoạn lớn, và histogram cổ điển chỉ gộp được khi cận bucket không đổi (https://prometheus.io/docs/practices/histograms/). Mỗi bucket là một series riêng, nên 12 bucket nhân với mọi tổ hợp label của metric.",
        },
      ],
    },
    {
      title: "Native histogram",
      points: [
        {
          t: "**Một sample chứa count, sum và bucket mũ thưa**, nên không phải chọn cận bucket trước.",
          why: "Bucket trải từ -Inf tới +Inf; bucket trống bị bỏ khỏi dữ liệu nên gần như không tốn (https://prometheus.io/docs/specs/native_histograms/). Prometheus khuyên dùng native histogram nếu client library hỗ trợ, hiện là Go và Java (https://prometheus.io/docs/concepts/metric_types/).",
        },
        {
          t: "**Schema quyết định độ mịn**: schema n có hệ số giữa hai cận là 2^(2^-n), từ -4 tới 8.",
          why: "Schema 0 có hệ số 2, schema 3 khoảng 1.09, schema 8 khoảng 1.003. Schema n thô bằng nửa schema n+1, nên gộp bucket kề nhau là hạ schema, và histogram khác schema vẫn gộp được (https://prometheus.io/docs/specs/native_histograms/).",
        },
        {
          t: "**Phải bật ở server**: stable từ Prometheus v3.8; từ v3.9 cần đặt `scrape_native_histograms: true`.",
          why: "Bản thử nghiệm có từ v2.40.0 sau cờ `--enable-feature=native-histograms`; từ v3.9 cờ này không còn tác dụng. Native histogram đi qua định dạng protobuf, gửi remote write cần `send_native_histograms` (https://prometheus.io/docs/specs/native_histograms/).",
        },
        {
          t: "**Khớp exponential histogram của OpenTelemetry**: schema của Prometheus chính là scale của OTel.",
          why: "OTel cho scale ngoài khoảng -4 tới 8, và bucket chỉ số n của Prometheus là n-1 bên OTel. Histogram có cận tuỳ chỉnh (NHCB) không đổi sạch sang exponential histogram của OTel (https://prometheus.io/docs/specs/native_histograms/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi đo latency thì nói histogram, một cận bucket đúng ngưỡng SLO, gộp `sum by (le)` rồi mới `histogram_quantile`.",
    "Nhắc summary chỉ khi cần quantile rất chính xác của một instance và không bao giờ gộp.",
  ],
  cards: [
    [
      "Request dồn quanh 220ms, bucket là 0.2 và 0.3; p95 hiện bao nhiêu và vì sao?",
      "Khoảng 295ms, vì `histogram_quantile` nội suy đều trong bucket 0.2–0.3. Thêm cận quanh vùng quan tâm hoặc dùng native histogram.",
    ],
    [
      "Số request đang xử lý là counter hay gauge?",
      "Gauge, vì nó giảm khi request xong. Counter chỉ tăng, và `rate()` hiểu mỗi lần giảm là một lần reset.",
    ],
    [
      "Vì sao p99 không bao giờ vượt 10 giây dù có request treo 30 giây?",
      "Bucket cao nhất trước `+Inf` là 10; quantile rơi vào `+Inf` chỉ trả cận 10. Đặt cận cao nhất trên timeout.",
    ],
  ],
});
