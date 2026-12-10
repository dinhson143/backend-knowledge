BK.topic({
  id: "continuous-profiling",
  track: "sd",
  section: "sd-core",
  title: "Continuous profiling toàn fleet",
  goal: "Lấy profile liên tục trên mọi instance để so phiên bản và tìm hàm tốn CPU",
  needs: ["prod-profiling", "ebpf-observability"],
  tldr: {
    t: "**Continuous profiling** lấy mẫu stack thường trực trên cả fleet, gắn nhãn version rồi gom về một kho. Nhờ vậy biết hàm nào tốn CPU nhất và **so profile trước, sau deploy**.",
    why: "Profile theo yêu cầu chỉ có khi đã có người nghi ngờ và bật profiler; lúc đó dữ liệu trước sự cố đã mất. Google chạy Google-Wide Profiling trên gần như mọi máy trong nhiều năm và trả lời được câu hỏi như hiệu năng khác nhau thế nào giữa các phiên bản phần mềm (https://research.google.com/pubs/archive/36575.pdf).",
  },
  story: {
    problem: "Ví dụ: sau một bản deploy, CPU cả fleet tăng chừng 8% mà không ai bật profiler, nên không biết hàm nào gây ra.",
    idea: "Lấy mẫu stack liên tục ở tần số thấp trên mọi instance, gắn nhãn version, rồi so hai phiên bản.",
    tradeoff: "Phải trả overhead thường trực, kho lưu profile, và đa số agent chỉ cho CPU profile.",
  },
  diagrams: [
    {
      src: "content/svg/continuous-profiling-pipeline.svg",
      caption: "Agent lấy mẫu stack trên mọi instance, gắn nhãn, gửi về kho; server symbolize, gộp theo nhãn và so hai phiên bản bằng differential flame graph.",
      source: "https://grafana.com/docs/pyroscope/latest/introduction/continuous-profiling/",
    },
  ],
  table: {
    head: ["Cách thu thập", "Sửa code?", "Loại profile", "Chọn khi"],
    rows: [
      {
        cells: ["Agent eBPF trên mỗi node", "Không cần sửa code.", "Chủ yếu CPU.", "Cần phủ nhanh mọi service, nhiều ngôn ngữ."],
        why: "Agent eBPF (eBPF là chương trình nhỏ chạy trong kernel, xem eBPF cho Observability) thấy stack user space và kernel của mọi process. Parca Agent lấy mẫu 19 lần mỗi giây trên mỗi CPU logic (https://www.parca.dev/docs/parca-agent). Profiler eBPF của Pyroscope chỉ thu CPU profile và không cần frame pointer vì dựa vào `.eh_frame` (https://grafana.com/docs/pyroscope/latest/configure-client/).",
      },
      {
        cells: ["Collector kéo profile từ runtime", "Chỉ cần mở endpoint hoặc agent.", "Thêm allocation; Go có block, Java có lock và wall.", "Service Go hoặc Java cần hơn CPU."],
        why: "Grafana Alloy hỗ trợ chế độ pull cho Go và Java: collector định kỳ gọi endpoint của app và lấy profile về (https://grafana.com/docs/pyroscope/latest/configure-client/). Theo bảng loại profile của Pyroscope, Go qua pull có CPU, allocation, goroutine và block; Java qua Alloy có thêm lock và wall (https://grafana.com/docs/pyroscope/latest/configure-client/profile-types/).",
      },
      {
        cells: ["SDK nhúng trong app, tự đẩy", "Phải thêm thư viện vào app.", "Đủ nhất, như mutex và inuse của Go.", "Cần profile hiếm hoặc nhãn theo đoạn code."],
        why: "SDK cho phép tuỳ chỉnh cách profile, profile riêng một đoạn code, đổi nhịp gửi, nhưng chỉ có cho ngôn ngữ được hỗ trợ (https://grafana.com/docs/pyroscope/latest/configure-client/). Với Go, mutex và inuse (bộ nhớ đang dùng) chỉ có qua SDK (https://grafana.com/docs/pyroscope/latest/configure-client/profile-types/).",
      },
    ],
  },
  sections: [
    {
      title: "Từ mẫu stack tới so sánh phiên bản",
      intro: "Sáu bước, từ lúc agent lấy mẫu trên một instance tới lúc kỹ sư so hai bản deploy. Cách đọc flame graph đã nằm ở Production Profiling.",
      flow: true,
      points: [
        {
          t: "**Lấy mẫu stack, tần số thấp** — agent ghi stack của thread đang chạy theo nhịp cố định, không đo mọi lời gọi hàm.",
          why: "Sampling tốn ít vì chi phí tỉ lệ với số mẫu, không với số lời gọi hàm. Parca chọn sampling vì làm được với overhead rất thấp, và agent của nó chạy 19 Hz mỗi CPU logic (https://www.parca.dev/docs/overview, https://www.parca.dev/docs/parca-agent). Pyroscope ghi overhead khoảng 2-5% tuỳ điều kiện (https://grafana.com/docs/pyroscope/latest/introduction/continuous-profiling/).",
        },
        {
          t: "**Gắn nhãn** — mỗi profile mang service, version, region, môi trường để sau này lọc và so.",
          why: "Pyroscope cho gắn tag như version, region, environment để nối profile với telemetry khác (https://grafana.com/docs/pyroscope/latest/configure-client/). Parca lưu mỗi chuỗi profile theo loại profile cộng cặp key/value, nên so được trên bất kỳ nhãn nào (https://www.parca.dev/docs/overview). Thiếu nhãn version thì không tách được hai bản deploy đang chạy song song.",
        },
        {
          t: "**Gửi profile thô về kho** — profile kèm ID của binary, chưa có tên hàm.",
          why: "Binary trong production thường đã strip debug symbol để tiết kiệm băng thông và đĩa. GWP gửi profile thô kèm ID của binary để ghép với bản chưa strip ở phía sau, giữ chi phí trên máy chạy service thấp (https://research.google.com/pubs/archive/36575.pdf).",
        },
        {
          t: "**Symbolize ở phía server** — đổi địa chỉ lệnh thành tên hàm, file, dòng bằng binary có debug info.",
          why: "GWP lưu binary chưa strip trong một kho chung và chạy symbolize trên các máy riêng bằng MapReduce, vì làm tuần tự thì một ngày profile mất nhiều tuần. Code sinh lúc chạy như JIT của Java không có bản offline nên khó symbolize (https://research.google.com/pubs/archive/36575.pdf).",
        },
        {
          t: "**Gộp theo nhãn và thời gian** — cộng mẫu của mọi instance cùng service, version thành một flame graph.",
          why: "Một instance riêng lẻ có ít mẫu và nhiễu; cộng hàng trăm instance cho ảnh ổn định. Pyroscope nén profile và cho chọn độ mịn lưu trữ từ 10 giây tới nhiều năm (https://grafana.com/docs/pyroscope/latest/introduction/continuous-profiling/).",
        },
        {
          t: "**So hai phiên bản** — differential flame graph lấy hình của profile sau, tô đỏ phần tăng, xanh phần giảm.",
          why: "Màu thể hiện chênh số mẫu của từng frame giữa hai profile (https://www.brendangregg.com/blog/2014-11-09/differential-flame-graphs.html). Hàm biến mất ở bản sau không hiện trên hình này; muốn thấy thì đảo thứ tự hai profile và vẽ lại.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Chuẩn hoá trước khi so** hai profile lấy ở mức tải khác nhau, nếu không cả hình đỏ hoặc cả hình xanh.",
      why: "Tải tăng thì mọi hàm đều có nhiều mẫu hơn. Công cụ `difffolded.pl -n` co số mẫu của profile đầu cho khớp tổng của profile sau (https://www.brendangregg.com/blog/2014-11-09/differential-flame-graphs.html). Hay hơn nữa là so hai version chạy song song cùng thời điểm, như canary và bản cũ.",
    },
    {
      t: "**Lấy mẫu cả hai chiều** — chỉ một phần máy được profile mỗi lúc, và mỗi máy chỉ lấy mẫu sự kiện.",
      why: "Bật profile mọi máy liên tục ở tần số bình thường thì tốn quá nhiều tài nguyên fleet; hạ tần số thì profile từng máy quá thưa. GWP chọn ngẫu nhiên máy, giới hạn tần số dưới vài phần trăm overhead, symbolize ở máy khác, và tổng overhead dưới 0,01% (https://research.google.com/pubs/archive/36575.pdf).",
    },
    {
      t: "**Agent eBPF chỉ cho CPU profile**; request chậm vì chờ lock hay I/O cần profiler riêng của ngôn ngữ.",
      why: "Profiler eBPF của Pyroscope thu CPU profile; lock, mutex, wall và allocation đến từ profiler của runtime, qua Alloy pull, Java agent hoặc SDK (https://grafana.com/docs/pyroscope/latest/configure-client/profile-types/). Cách chọn on-CPU hay off-CPU khi điều tra một service: xem Production Profiling.",
    },
    {
      t: "**Không đặt ID người dùng hay request vào nhãn**; chỉ dùng nhãn có ít giá trị như service, version, region.",
      why: "Mỗi tổ hợp nhãn là một chuỗi profile riêng trong kho (https://www.parca.dev/docs/overview). Prometheus cũng định danh chuỗi bằng nhãn key/value và cảnh báo rằng mỗi tổ hợp nhãn mới làm lượng dữ liệu lưu tăng mạnh. Vì vậy Prometheus khuyên không dùng nhãn có nhiều giá trị như ID người dùng hay email (https://prometheus.io/docs/practices/naming/#labels). Áp sang profile thì thêm một hệ quả: mỗi chuỗi chỉ có vài mẫu nên flame graph của nó gần như không đọc được.",
    },
    {
      t: "**Nối profile với trace** — OpenTelemetry cho mẫu profile mang trace ID và span ID; signal này còn ở mức Alpha.",
      why: "Spec cho phép sample có `Link` gồm span ID và trace ID, định dạng là tập cha của pprof, và profile phải nối được với log, metric, trace qua resource chung (https://opentelemetry.io/docs/specs/otel/profiles/). Alpha nghĩa là định dạng còn có thể đổi, nên đừng khoá pipeline vào nó.",
    },
    {
      t: "**Profile production cũng làm đầu vào cho PGO**, tức compiler tối ưu theo đường code nóng thật.",
      why: "Go khuyên lấy CPU profile trực tiếp từ production, gộp nhiều instance và thời điểm, rồi đặt thành `default.pgo`. Bản build PGO nhanh hơn khoảng 2-14% trên các chương trình đại diện, tính đến Go 1.22 (https://go.dev/doc/pgo). Microbenchmark là đầu vào kém vì chỉ chạy một phần nhỏ chương trình.",
    },
    {
      t: "**Không đáng làm** khi chỉ có vài service ít tải; profile theo yêu cầu khi có sự cố là đủ.",
      why: "Đây là nhận định suy ra từ cách tính lợi và chi phí, không phải số liệu đo. Lợi ích của continuous profiling lớn lên theo kích thước fleet, vì vài phần trăm CPU của hàng nghìn máy mới đáng công tìm. Với hệ nhỏ, chi phí agent, kho lưu và người vận hành dễ lớn hơn khoản CPU tìm lại được.",
    },
  ],
  tips: [
    "Hỏi \"CPU tăng sau deploy, vì sao?\" thì trả lời: profile liên tục có nhãn version, so diff flame graph canary với bản cũ.",
    "Nói rõ overhead đến từ tần số lấy mẫu và số máy được profile, không phải từ số request.",
  ],
  cards: [
    ["Vì sao continuous profiling cần nhãn version?", "Để tách profile của hai bản deploy đang chạy song song và so chúng bằng differential flame graph."],
    ["Agent eBPF đã chạy khắp fleet; request chậm vì chờ lock có thấy không?", "Thường không. Agent eBPF cho CPU profile; lock và wall-clock cần profiler của runtime hoặc profile theo yêu cầu."],
    ["So profile giờ cao điểm với giờ thấp điểm, cả hình đều đỏ. Sai ở đâu?", "Chưa chuẩn hoá số mẫu theo tải. Chuẩn hoá trước, hoặc so hai version chạy cùng lúc."],
  ],
});
