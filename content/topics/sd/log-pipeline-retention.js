BK.topic({
  id: "log-pipeline-retention",
  track: "sd",
  section: "sd-core",
  title: "Log pipeline và retention theo tầng",
  goal: "Đưa log từ node tới kho, giảm khối lượng trước khi lưu và đặt hạn giữ theo từng tầng",
  needs: ["structured-logging"],
  tldr: {
    t: "Log đi **stdout → agent → collector → kho**, mỗi chặng có buffer giới hạn. **Giảm khối lượng trước khi lưu**, rồi giữ theo tầng: nóng để điều tra, nguội để tra lại, hết hạn thì xoá.",
    why: "Chi phí log tăng theo lượng ghi vào, lượng được index và thời gian giữ. Lọc ở collector bớt cả ba; chuyển tầng chỉ bớt phần lưu lâu. Cách app ghi log rẻ và không lộ PII: xem Structured Logging: mức, chi phí, PII.",
  },
  story: {
    problem: "Node chết thì log trên đĩa mất theo, còn log DEBUG giữ mãi ở tầng nóng làm kho log đắt hơn cả service.",
    idea: "Agent đẩy log ra khỏi node sớm, collector bỏ log ít giá trị, kho tự chuyển log cũ sang tầng rẻ rồi xoá.",
    tradeoff: "Log đã lọc thì không lấy lại được, và log ở tầng lưu trữ phải khôi phục trước khi đọc.",
  },
  diagrams: [
    {
      src: "content/svg/log-pipeline-retention-path.svg",
      caption: "Một dòng log đi từ stdout của pod qua file trên node, agent DaemonSet, collector lọc, kho nóng rồi các tầng rẻ hơn tới lúc xoá.",
      source: "https://kubernetes.io/docs/concepts/cluster-administration/logging/",
    },
  ],
  sections: [
    {
      title: "Đường đi của một dòng log",
      intro: "Sáu chặng nối tiếp; chặng nào thiếu buffer có giới hạn thì sự cố ở kho lan ngược về app.",
      flow: true,
      points: [
        {
          t: "**App ghi stdout** — container runtime ghi ra file trên node, kubelet xoay vòng file đó.",
          why: "Mặc định `containerLogMaxSize` 10Mi và `containerLogMaxFiles` 5; `kubectl logs` chỉ đọc file mới nhất. Pod bị evict thì container và log bị xoá theo, nên log cần kho có vòng đời tách khỏi node (https://kubernetes.io/docs/concepts/cluster-administration/logging/).",
        },
        {
          t: "**Agent trên node đọc file** — chạy dạng DaemonSet, mỗi node một agent, app không phải sửa.",
          why: "Kubernetes khuyên chạy agent dạng `DaemonSet` vì nó phải có trên mọi node. Agent chạy sidecar trong từng pod tốn tài nguyên đáng kể và log của nó không xem được bằng `kubectl logs` (https://kubernetes.io/docs/concepts/cluster-administration/logging/).",
        },
        {
          t: "**Agent đệm có giới hạn** — đệm RAM nhanh nhưng dễ mất; đệm đĩa chịu restart tốt hơn.",
          why: "Fluent Bit: với đệm RAM, input chạm `mem_buf_limit` thì tạm dừng đọc; với `storage.type filesystem`, output chạm `storage.total_limit_size` thì bỏ chunk cũ nhất. Mặc định `mem_buf_limit` là 0, tức không giới hạn (https://docs.fluentbit.io/manual/administration/buffering-and-storage).",
        },
        {
          t: "**Collector lọc và lấy mẫu** — bỏ log ít giá trị trước khi tốn tiền index và lưu.",
          why: "Filter processor của OpenTelemetry Collector bỏ mọi bản ghi khớp một điều kiện, như mức dưới WARN (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/filterprocessor/README.md). Các cách khác nằm ở mục Giảm khối lượng trước khi lưu.",
        },
        {
          t: "**Kho nóng index ít trường** — vài label cố định để tìm nhanh, còn lại lọc lúc query.",
          why: "Loki chỉ index label, phần thân JSON lọc lúc truy vấn (https://grafana.com/docs/loki/latest/get-started/labels/). Label cardinality cao làm nổ số stream, xem Observability: log, metric, trace.",
        },
        {
          t: "**Chuyển tầng rồi xoá** — chính sách vòng đời tự dời log cũ sang tầng rẻ và xoá khi hết hạn.",
          why: "Elasticsearch ILM đưa index qua các pha `hot`, `warm`, `cold`, `frozen`, `delete` theo điều kiện như tuổi; rollover tạo index ghi mới khi index hiện tại đủ cỡ, số doc hoặc tuổi (https://www.elastic.co/docs/manage-data/lifecycle/index-lifecycle-management).",
        },
      ],
    },
    {
      title: "Giảm khối lượng trước khi lưu",
      table: {
        head: ["Cách", "Làm ở đâu", "Mất gì"],
        rows: [
          {
            cells: ["Bỏ log dưới một mức", "Filter processor ở collector.", "Mất chi tiết của request bình thường."],
            why: "Điều kiện mẫu `log.severity_number < SEVERITY_NUMBER_WARN`; mọi điều kiện nối bằng OR, khớp là bỏ (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/filterprocessor/README.md).",
          },
          {
            cells: ["Lấy mẫu theo trace id", "Probabilistic sampler ở collector.", "Mất log của các trace không được chọn."],
            why: "Với `attribute_source: traceID`, quyết định dựa trên trace id nên mọi dòng log của một trace được giữ hoặc bỏ cùng nhau. Không có trace id thì hash một attribute qua `from_attribute`. Hỗ trợ log còn ở mức alpha (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/processor/probabilisticsamplerprocessor/README.md).",
          },
          {
            cells: ["Lấy mẫu dòng lặp lại", "Trong app, ở logger.", "Mất các bản sao của cùng một lỗi."],
            why: "Ví dụ zap sampling 100:100 và cách làm trong code: xem Structured Logging: mức, chi phí, PII.",
          },
          {
            cells: ["Đếm thay vì lưu", "Metric trong app, hoặc metric filter của kho log.", "Mất từng dòng, chỉ còn con số."],
            why: "Câu hỏi \"bao nhiêu lỗi mỗi phút\" chỉ cần counter. CloudWatch metric filter chỉ có ở log class Standard (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CloudWatch_Logs_Log_Classes.html). Xem Log-based Metrics.",
          },
        ],
      },
      code: {
        lang: "yaml",
        lines: [
          "processors:",
          "  filter:",
          ["    error_mode: ignore", "Điều kiện lỗi thì ghi log rồi chạy tiếp; đây là mặc định"],
          "    log_conditions:",
          ["      - log.severity_number < SEVERITY_NUMBER_WARN", "Khớp thì bị bỏ; trích README filter processor"],
        ],
      },
    },
    {
      title: "Các tầng lưu",
      intro: "Tên tầng theo Elasticsearch và S3; kho khác đặt tên khác nhưng cùng đánh đổi tốc độ lấy chi phí.",
      table: {
        head: ["Tầng", "Giữ gì", "Đánh đổi"],
        rows: [
          {
            cells: ["Hot", "Log mới nhất, được tìm nhiều nhất.", "Đọc ghi nhanh, thường chạy SSD và có replica."],
            why: "Hot, warm và content nên có ít nhất một replica (https://www.elastic.co/docs/manage-data/lifecycle/data-tiers).",
          },
          ["Warm", "Log vài tuần gần đây, hiếm khi sửa.", "Node không cần nhanh bằng hot."],
          {
            cells: ["Cold", "Log ít truy cập, không sửa.", "Vẫn tìm được, tối ưu cho chi phí lưu hơn tốc độ."],
            why: "Index ở cold là searchable snapshot mount đầy đủ, chỉ đọc, không cần replica vì hỏng thì khôi phục từ snapshot (https://www.elastic.co/docs/manage-data/lifecycle/data-tiers).",
          },
          {
            cells: ["Frozen", "Log hiếm khi đọc.", "Query chậm hơn cold vì dữ liệu kéo từ kho snapshot khi cần."],
            why: "Frozen chỉ chứa searchable snapshot mount một phần, nên mỗi lần tìm phải kéo dữ liệu từ kho snapshot về (https://www.elastic.co/docs/manage-data/lifecycle/data-tiers). Hợp với log chỉ mở lại khi điều tra hoặc kiểm toán.",
          },
          {
            cells: ["Archive", "Log giữ vì quy định, gần như không đọc.", "Phải khôi phục bản tạm trước khi đọc."],
            why: "S3 Glacier Flexible Retrieval và Deep Archive không đọc trực tiếp được; thời gian lưu tối thiểu là 90 và 180 ngày, xoá sớm vẫn tính phí phần còn lại (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi đặt retention",
      points: [
        {
          t: "**Loki mặc định giữ log mãi**: phải bật retention ở compactor và đặt `retention_period`.",
          why: "`retention_enabled` mặc định tắt và `retention_period` mặc định `0s`, tức giữ vô hạn. `retention_stream` đặt hạn riêng theo selector label, tối thiểu 24 giờ; chunk bị đánh dấu xoá sau `retention_delete_delay` mặc định 2 giờ (https://grafana.com/docs/loki/latest/operations/storage/retention/).",
        },
        {
          t: "**Hạn giữ đặt theo loại log**, không một con số cho mọi thứ.",
          why: "Log debug hết giá trị sau sự cố; audit log giữ theo pháp lý và hợp đồng, xem Audit log và log bảo mật. Loki cho hạn riêng mỗi stream, CloudWatch cho hạn riêng mỗi log group (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/Working-with-log-groups-and-streams.html).",
        },
        {
          t: "**CloudWatch log class chọn lúc tạo**: Essentials rẻ hơn khi ghi nhưng thiếu subscription filter, metric filter, Live Tail.",
          why: "Log class không đổi được sau khi tạo log group. Standard và Essentials (trước gọi là Infrequent Access) chỉ khác phí ghi vào; phí lưu và phí Logs Insights như nhau (https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/CloudWatch_Logs_Log_Classes.html).",
        },
        {
          t: "**Gộp file log nhỏ trước khi đưa xuống archive** trên S3.",
          why: "Lifecycle mặc định không chuyển object dưới 128 KB vì phí mỗi lần chuyển có thể lớn hơn phần tiết kiệm. Mỗi object vào Glacier thêm 40 KB metadata, nên AWS khuyên gộp nhiều object nhỏ thành ít object lớn (https://docs.aws.amazon.com/AmazonS3/latest/userguide/lifecycle-transition-general-considerations.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi lưu log thì vẽ đường stdout, agent, collector, kho, rồi nói chặng nào đầy thì chặn hay bỏ.",
    "Nêu chi phí theo ba trục: lượng ghi, lượng index, thời gian giữ; lọc ở collector giảm cả ba.",
  ],
  cards: [
    [
      "Vì sao không đủ nếu chỉ dùng `kubectl logs` trên production?",
      "Nó chỉ đọc file log mới nhất, mặc định tối đa 10Mi, và pod bị evict thì log bị xoá theo.",
    ],
    [
      "Lấy mẫu log theo trace id hơn lấy mẫu ngẫu nhiên từng dòng ở đâu?",
      "Mọi dòng của một trace được giữ hoặc bỏ cùng nhau, nên trace được chọn vẫn đủ log để điều tra.",
    ],
    [
      "Vì sao không đưa log điều tra sự cố xuống Glacier sau một ngày?",
      "Phải khôi phục trước khi đọc, và xoá sớm vẫn tính đủ 90 hoặc 180 ngày lưu tối thiểu.",
    ],
  ],
});
