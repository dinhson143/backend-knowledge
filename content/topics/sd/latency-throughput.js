BK.topic({
  id: "latency-throughput",
  track: "sd",
  section: "sd-core",
  title: "Latency, Throughput & Percentile",
  goal: "Đo hiệu năng bằng p50, p99 và throughput thay vì trung bình, rồi viết thành SLO",
  needs: ["numbers"],
  tldr: {
    t: "**Latency** là thời gian trả một request; **throughput** là số request xử lý mỗi giây. Latency là một phân phối: báo bằng **percentile** (p50, p99), không bằng trung bình.",
    why: "Google SRE book: phần lớn metric nên coi là phân phối chứ không phải trung bình, vì đa số request nhanh vẫn có thể đi kèm một đuôi rất chậm (https://sre.google/sre-book/service-level-objectives/). Ví dụ trong sách: request điển hình mất khoảng 50 ms, nhưng 5% request chậm gấp 20 lần.",
  },
  story: {
    problem: "Dashboard báo latency trung bình 80 ms, nhưng cứ 100 user thì một người chờ hai giây và bỏ đi.",
    idea: "Đo cả phân phối: p50 cho trường hợp điển hình, p99 cho người chịu chậm nhất, kèm throughput lúc đo.",
    tradeoff: "Percentile cần lưu histogram và không cộng hay lấy trung bình được giữa các máy.",
  },
  diagrams: [
    {
      src: "content/svg/latency-throughput-tail.svg",
      caption: "Bên trái: trung bình 98 ms che mất đuôi 1.000 ms; bên phải: gọi song song 100 server có p99 1 giây thì 63% request chậm quá 1 giây.",
      source: "https://research.google/pubs/the-tail-at-scale/",
    },
  ],
  table: {
    head: ["Đại lượng", "Nghĩa", "Đơn vị hay dùng"],
    rows: [
      {
        cells: ["Latency", "Thời gian từ lúc gửi request tới lúc nhận response.", "ms ở p50, p99, p99.9"],
        why: "SRE book coi request latency, tức thời gian trả response cho một request, là SLI chính của đa số service (https://sre.google/sre-book/service-level-objectives/). Latency gồm cả thời gian chờ trong queue, không chỉ thời gian xử lý.",
      },
      {
        cells: ["Throughput", "Số request hệ thống xử lý xong mỗi giây.", "request/s (QPS), MB/s"],
        why: "SRE book đo system throughput bằng số request mỗi giây (https://sre.google/sre-book/service-level-objectives/). Khi quá tải, chỉ một phần throughput còn hữu ích: đó là goodput.",
      },
      {
        cells: ["Goodput", "Phần throughput trả đúng và đủ nhanh để client dùng được.", "request/s"],
        why: "AWS Builders' Library phân biệt throughput (tổng request gửi tới server) với goodput (phần xử lý không lỗi và kịp cho client) (https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload). Response trả sau khi client đã timeout là việc làm phí.",
      },
      {
        cells: ["Percentile pN", "N% request xong nhanh hơn hoặc bằng giá trị này.", "p50 (median), p95, p99"],
        why: "SRE book: p50 nhấn trường hợp điển hình; percentile bậc cao như p99, p99.9 cho thấy giá trị tệ nhất có thể gặp (https://sre.google/sre-book/service-level-objectives/).",
      },
    ],
  },
  sections: [
    {
      title: "Vì sao không dùng trung bình",
      points: [
        {
          t: "**Trung bình che đuôi** — vài request rất chậm bị pha loãng bởi số đông request nhanh.",
          why: "SRE book ghi trung bình latency \"che mất một chi tiết quan trọng\": đa số nhanh nhưng đuôi dài thì chậm hơn rất nhiều (https://sre.google/sre-book/service-level-objectives/). User chỉ thấy request của mình, không thấy trung bình.",
        },
        {
          t: "**Không lấy trung bình của p99** giữa các instance; gộp histogram rồi mới tính percentile.",
          why: "Prometheus nói lấy trung bình các quantile của summary cho ra giá trị vô nghĩa về thống kê, và quantile của summary không gộp được (https://prometheus.io/docs/practices/histograms/). Histogram gộp được bucket giữa các máy rồi tính quantile cho cả fleet. Xem Loại metric và histogram.",
        },
        {
          t: "**Độ chính xác phụ thuộc bucket** — đặt biên bucket đúng ngưỡng SLO, ví dụ 300 ms.",
          why: "Prometheus: sai số của quantile từ histogram cổ điển bị giới hạn bởi độ rộng bucket chứa nó (https://prometheus.io/docs/practices/histograms/). Với SLO \"95% request dưới 300 ms\", bucket có biên đúng 300 ms cho kết quả chính xác.",
        },
        {
          t: "**Fan-out khuếch đại đuôi** — request gọi nhiều backend chậm theo backend chậm nhất.",
          why: "Ví dụ trong The Tail at Scale: mỗi server có p99 là 1 giây, request gọi song song 100 server như vậy thì 63% request chậm quá 1 giây (https://research.google/pubs/the-tail-at-scale/). Xem Tail Latency & Hedged Request.",
        },
        {
          t: "**Đo ở client nữa** — metric phía server bỏ sót mạng, DNS, TLS và retry.",
          why: "SRE book: không đo hành vi ở client có thể bỏ sót các vấn đề ảnh hưởng user mà metric phía server không thấy (https://sre.google/sre-book/service-level-objectives/).",
        },
      ],
    },
    {
      title: "Viết latency thành SLO",
      table: {
        head: ["Cách viết", "Ví dụ", "Dùng khi"],
        rows: [
          {
            cells: ["Một ngưỡng", "99% lời gọi `Get` xong dưới 100 ms.", "API thường, cần một con số dễ nhớ."],
            why: "Đây là ví dụ SLO trong SRE book (https://sre.google/sre-book/service-level-objectives/). Câu có ba phần: tỉ lệ, thao tác, ngưỡng; thiếu tỉ lệ thì không đo được.",
          },
          {
            cells: ["Nhiều ngưỡng", "90% dưới 1 ms, 99% dưới 10 ms, 99.9% dưới 100 ms.", "Cần chặn cả trường hợp điển hình lẫn đuôi."],
            why: "SRE book đưa ví dụ ba mục tiêu cho cùng lời gọi `Get` để mô tả hình dạng phân phối (https://sre.google/sre-book/service-level-objectives/).",
          },
          {
            cells: ["Kèm throughput", "p99 dưới 200 ms khi tải 5.000 request/s.", "Load test, ước lượng số máy."],
            why: "Latency đổi theo tải: cùng một service nhanh lúc rảnh, chậm khi gần đầy. Con số latency không ghi tải đi kèm thì không so được. Xem Queueing Theory: utilization & latency.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Latency và throughput kéo nhau** — đẩy throughput sát trần thì latency tăng vọt.",
      why: "AWS Builders' Library mô tả response time tới một điểm gãy rồi xấu đi rất nhanh khi tải tăng (https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload). Vì sao có điểm gãy và nên chừa bao nhiêu headroom thì xem bài Queueing Theory: utilization & latency.",
    },
    {
      t: "**Batching tăng throughput, đổi bằng latency** — mỗi item chờ đủ batch mới được gửi.",
      why: "Gom N item vào một lần gọi chia chi phí cố định của mỗi lần gọi cho N item, nhưng item đầu phải chờ item cuối. Producer Kafka chờ `linger.ms` để gom batch là ví dụ của đánh đổi này (https://kafka.apache.org/44/configuration/producer-configs/). Xem Scaling Writes.",
    },
    {
      t: "**Ổn định quan trọng như nhanh** — user thích hệ hơi chậm mà đều hơn hệ dao động mạnh.",
      why: "SRE book dẫn nghiên cứu người dùng: người dùng thường thích hệ chậm hơn một chút so với hệ có độ biến thiên response time cao (https://sre.google/sre-book/service-level-objectives/).",
    },
  ],
  tips: [
    "Nêu NFR latency luôn kèm percentile và tải: \"p99 đọc feed dưới 200 ms ở 10.000 QPS\".",
    "Bị hỏi \"service chậm\" thì hỏi lại: chậm ở p50 hay p99, đo ở client hay server, lúc tải bao nhiêu.",
  ],
  cards: [
    ["Vì sao báo latency bằng p99 thay vì trung bình?", "Trung bình bị số đông request nhanh pha loãng; p99 cho thấy 1% user chịu chậm nhất đang chờ bao lâu."],
    ["Có lấy trung bình p99 của 10 instance để ra p99 toàn hệ được không?", "Không. Phải gộp histogram của 10 instance rồi tính percentile; trung bình các quantile vô nghĩa về thống kê."],
    ["Throughput khác goodput ở đâu?", "Throughput đếm mọi request; goodput chỉ đếm request trả đúng và kịp trước khi client timeout."],
  ],
});
