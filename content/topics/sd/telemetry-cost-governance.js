BK.topic({
  id: "telemetry-cost-governance",
  track: "sd",
  section: "sd-core",
  title: "Telemetry Cost & Governance",
  goal: "Chặn cardinality ở nguồn, đặt quota telemetry theo đội và tìm metric tốn nhất",
  needs: ["observability", "log-pipeline-retention", "prometheus-at-scale"],
  tldr: {
    t: "Chi phí telemetry tăng theo số series, byte log và span. Quản trị bằng ba lớp: **trần cứng** ở scrape và ingest, **quota theo tenant** cho từng đội, và **báo cáo top tiêu thụ**.",
    why: "Label nào bị cấm: xem Observability: log, metric, trace. Giảm khối lượng log: xem Log pipeline và retention theo tầng. Sampling trace: xem Distributed Tracing chuyên sâu. Topic này lo phần thực thi: trần nằm ở đâu, vượt thì hỏng gì, ai trả.",
  },
  story: {
    problem: "Một deploy thêm label `user_id`, series tăng gấp trăm lần, Prometheus chung hết RAM và mọi đội mất metric.",
    idea: "Đặt trần ở từng lớp để đội vượt chỉ hỏng phần của mình, rồi cho mỗi đội thấy họ dùng bao nhiêu.",
    tradeoff: "Trần đặt sai làm rơi dữ liệu có ích, và phải duy trì quy trình xin nâng quota.",
  },
  diagrams: [
    {
      src: "content/svg/telemetry-cost-governance-tenants.svg",
      caption: "Quota telemetry theo đội: mỗi đội một tenant, trần riêng trong runtime config, dashboard mức dùng và review khi cần nâng.",
      source: "https://grafana.com/docs/mimir/latest/configure/configuration-parameters/",
    },
  ],
  sections: [
    {
      title: "Trần ở từng lớp",
      intro: "Mỗi lớp chặn một kiểu bùng nổ; vượt trần thì dữ liệu bị bỏ theo cách khác nhau.",
      table: {
        head: ["Lớp", "Cơ chế", "Vượt trần thì"],
        rows: [
          {
            cells: ["Scrape", "`sample_limit`, `label_limit`, `label_value_length_limit` trên từng job.", "Cả lần scrape bị coi là thất bại."],
            why: "Mặc định các trần này là 0, tức không giới hạn; `sample_limit` đếm sau metric relabeling (https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Scrape thất bại làm `up` về 0 (https://prometheus.io/docs/concepts/jobs_instances/), nên alert trên `up` báo ngay cho đội sở hữu target.",
          },
          {
            cells: ["Relabel", "`metric_relabel_configs` bỏ metric hoặc label trước khi lưu.", "Dữ liệu bị bỏ không bao giờ tới kho."],
            why: "`write_relabel_configs` làm việc tương tự cho remote write, chạy sau khi gắn external label (https://prometheus.io/docs/prometheus/latest/configuration/configuration/). Bỏ ở đây rẻ hơn lưu rồi xoá.",
          },
          {
            cells: ["Recording rule", "Trường `limit` của rule group.", "Mọi series của rule đó bị bỏ và vòng đó ghi lỗi."],
            why: "`limit` bằng 0 là không giới hạn; khi vượt, Prometheus không ghi stale marker (https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/). Trần này chặn một rule viết sai làm nổ series trong kho.",
          },
          {
            cells: ["Ingest metric", "Trần series và tốc độ ghi theo tenant, như Mimir.", "Phần series vượt trần của tenant đó bị bỏ."],
            why: "Mimir mặc định `max_global_series_per_user` 150000, `ingestion_rate` 10000 mẫu mỗi giây, `ingestion_burst_size` 200000 (https://grafana.com/docs/mimir/latest/configure/configuration-parameters/). Vượt trần series được coi là lỗi phía client (4xx) và phần dư bị bỏ (https://grafana.com/docs/mimir/latest/manage/mimir-runbooks/).",
          },
          {
            cells: ["Ingest log", "Trần byte và số stream theo tenant, như Loki.", "Request bị từ chối bằng HTTP 429; client gửi lại được."],
            why: "Loki mặc định `ingestion_rate_mb` 4, `ingestion_burst_size_mb` 6, `max_global_streams_per_user` 5000 và `per_stream_rate_limit` 3MB (https://grafana.com/docs/loki/latest/configure/). Vượt tốc độ ghi thì cả request bị từ chối trước khi lưu; vượt trần stream thường chỉ chặn tạo stream mới (https://grafana.com/docs/loki/latest/operations/request-validation-rate-limits/).",
          },
        ],
      },
    },
    {
      title: "Quota theo đội",
      intro: "Bốn bước nối tiếp, từ tách tenant tới xử lý khi một đội vượt.",
      flow: true,
      points: [
        {
          t: "**Mỗi đội một tenant** — agent gửi kèm header tenant, kho tách dữ liệu và trần theo tenant.",
          why: "Mimir lấy tenant từ header `X-Scope-OrgID` (https://grafana.com/docs/mimir/latest/manage/secure/authentication-and-authorization/); Thanos Receive mặc định dùng header `THANOS-TENANT` (https://thanos.io/tip/components/receive.md/). Một tenant vượt trần không làm tenant khác mất dữ liệu.",
        },
        {
          t: "**Đặt trần riêng cho từng tenant** — override trong runtime config, không cần restart.",
          why: "Mimir nạp lại file runtime config theo chu kỳ, mặc định 10 giây (https://grafana.com/docs/mimir/latest/configure/configuration-parameters/). Đội có workload lớn được trần cao hơn mặc định thay vì nâng trần cho mọi đội.",
        },
        {
          t: "**Cho mỗi đội thấy mức dùng** — dashboard số series, mẫu mỗi giây và byte log theo tenant.",
          why: "Đây là showback cho telemetry, cùng ý với showback chi phí cloud: xem Cloud Cost Awareness & FinOps. Đội thấy con số của mình thì tự dọn trước khi chạm trần.",
        },
        {
          t: "**Nâng quota qua review** — vượt quota thì đội giải thích metric nào cần thêm series.",
          why: "Đây là quy trình khuyến nghị, không phải tính năng của công cụ. Review thường tìm ra label thừa hoặc histogram quá nhiều bucket, rẻ hơn nâng trần.",
        },
      ],
    },
    {
      title: "Tìm thứ tốn nhất",
      points: [
        {
          t: "**Hỏi `/api/v1/status/tsdb`** — trả về top metric theo số series và label có nhiều giá trị nhất.",
          why: "Các trường gồm `seriesCountByMetricName`, `labelValueCountByLabelName`, `memoryInBytesByLabelName`; tham số `limit` mặc định 10, tối đa 10000 (https://prometheus.io/docs/prometheus/latest/querying/api/).",
        },
        {
          t: "**Soi series churn**, không chỉ tổng series: series mới liên tục vẫn tốn khi tổng không đổi.",
          why: "Remote write giữ bảng từ series ID tới label cho mọi series trong WAL, nên churn làm tốn RAM (https://prometheus.io/docs/practices/remote_write/). Label như tên pod đổi mỗi lần deploy là nguồn churn hay gặp.",
        },
        {
          t: "**Histogram nhân series theo bucket** — mỗi bucket cổ điển là một series nhân với mọi tổ hợp label.",
          why: "Bỏ bớt bucket hoặc chuyển sang native histogram giảm số series: xem Loại metric và histogram.",
        },
        {
          t: "**Bỏ metric không ai đọc** — metric không nằm trong dashboard, alert hay recording rule nào.",
          why: "Đây là cách dọn suy luận từ thực tế: thu thập metric chỉ có ích khi có người đọc. Bỏ bằng `metric_relabel_configs` ở scrape để không tốn lưu trữ.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi giữ telemetry không phình: nói trần ở scrape và ingest, quota theo tenant cho từng đội, và báo cáo top series.",
  ],
  cards: [
    [
      "Job vượt `sample_limit` thì chuyện gì xảy ra?",
      "Cả lần scrape bị coi là thất bại, không chỉ phần mẫu vượt; `up` của target về 0.",
    ],
    [
      "Vì sao tách tenant theo đội thay vì một tenant chung?",
      "Trần series và tốc độ ghi áp theo tenant, nên đội vượt chỉ mất dữ liệu của mình, và mức dùng đo được theo đội.",
    ],
    [
      "Tìm metric gây nổ series bằng cách nào?",
      "Gọi `/api/v1/status/tsdb` xem top metric theo số series và label có nhiều giá trị nhất.",
    ],
  ],
});
