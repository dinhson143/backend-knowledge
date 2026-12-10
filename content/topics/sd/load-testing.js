BK.topic({
  id: "load-testing",
  track: "sd",
  section: "sd-core",
  title: "Load testing",
  goal: "Thiết kế bài load test, đọc p95/p99 và tìm điểm gãy",
  needs: ["observability"],
  tldr: {
    t: "Load test chứng minh hệ thống đạt mục tiêu độ trễ ở tải định trước. Dùng **open model** (giữ RPS cố định), đọc p95/p99, và so số liệu trước/sau mỗi thay đổi.",
    why: "Closed model (số VU cố định) tự giảm tải khi server chậm nên che mất sự cố. Open model giữ tốc độ đến, đúng với người dùng thật không chờ nhau (https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/).",
  },
  story: {
    problem: "Test với 50 VU báo p95 tốt, nhưng production có lúc nghìn request/s và hệ thống sập.",
    idea: "Đặt tốc độ đến cố định, tăng bậc tải tới điểm gãy, đọc đuôi độ trễ.",
    tradeoff: "Cần môi trường và dữ liệu giống thật, nên tốn công dựng và dọn.",
  },
  diagrams: [
    {
      src: "content/svg/load-testing-open-closed.svg",
      caption: "Cùng server chậm từ 100ms lên 1 giây: closed model tự giảm tải nên che độ chậm, open model giữ tải và cần thêm VU.",
      source: "https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/",
    },
  ],
  table: {
    head: ["Mô hình", "Cách chạy", "k6 executor", "Dùng khi"],
    rows: [
      {
        cells: ["Closed", "Mỗi VU chờ iteration xong mới bắt đầu iteration kế", "`constant-vus`, `ramping-vus`", "Kiểm số kết nối đồng thời tối đa"],
        why: "Tốc độ đến bằng số VU chia thời gian một iteration. Server chậm thì tải tự giảm, đây là coordinated omission: test đánh giá thấp tải thật.",
      },
      {
        cells: ["Open", "Iteration bắt đầu theo lịch, không chờ iteration trước", "`constant-arrival-rate`, `ramping-arrival-rate`", "Mô phỏng lưu lượng thật, tìm điểm gãy"],
        why: "Phải đặt `preAllocatedVUs` và `maxVUs` đủ lớn. Hết VU thì k6 bỏ iteration và đếm vào metric `dropped_iterations`, tức tải thật đã thấp hơn mức đặt (https://grafana.com/docs/k6/latest/using-k6/scenarios/executors/constant-arrival-rate/).",
      },
    ],
  },
  points: [
    {
      t: "**Đọc p95/p99, không đọc trung bình**; gộp nhiều lần chạy bằng histogram.",
      why: "Trung bình và median có thể thấp trong khi 5% request chậm vài giây. Người dùng gặp đuôi chậm khi một trang gọi nhiều request (https://sre.google/sre-book/service-level-objectives/).",
    },
    {
      t: "**Ngưỡng pass/fail** viết thành `thresholds` để CI tự đánh trượt.",
      why: "Ngưỡng điển hình: tỉ lệ lỗi dưới 1% và p95, p99 dưới mục tiêu. Test không có ngưỡng chỉ cho ra con số, không ai biết có đạt hay không (https://grafana.com/docs/k6/latest/using-k6/thresholds/).",
    },
    {
      t: "**Mọi thay đổi tối ưu cần số liệu trước và sau** trên cùng dữ liệu và cùng tải.",
      why: "Plan truy vấn trên bảng nhỏ khác hẳn bảng lớn, nên số đo trên dữ liệu bé không chứng minh gì. Đo cả cache lạnh lẫn nóng và đo end-to-end qua gateway thật, không chỉ từng truy vấn.",
    },
    {
      t: "**Dữ liệu seed phải đủ lớn và lệch giống thật** (hàng triệu dòng, tenant lớn nhỏ chênh nhau).",
      why: "Index và phân trang chỉ lộ vấn đề khi dữ liệu vượt RAM và phân bố lệch. Seed bằng SQL một lần, tạo lại index sau đó cho nhanh. Dữ liệu sinh phải giả, không chép từ production.",
    },
  ],
  sections: [
    {
      title: "Cấu hình open model và ngưỡng",
      code: {
        lang: "js",
        lines: [
          "export const options = {",
          "  scenarios: {",
          "    steady: {",
          "      executor: 'constant-arrival-rate',",
          ["      rate: 200, timeUnit: '1s', duration: '10m',", "200 iteration mỗi giây, giữ cố định"],
          ["      preAllocatedVUs: 100, maxVUs: 500,", "đủ VU để không bỏ iteration"],
          "    },",
          "  },",
          "  thresholds: {",
          "    http_req_failed: ['rate<0.01'],",
          "    http_req_duration: ['p(95)<300', 'p(99)<800'],",
          "  },",
          "};",
        ],
      },
    },
    {
      title: "Các loại load test",
      intro: "Mỗi loại trả lời một câu hỏi riêng nên hình dạng tải và thời lượng khác nhau. Thứ tự k6 khuyên: smoke đầu tiên, stress sau average-load, breakpoint sau cùng (https://grafana.com/docs/k6/latest/testing-guides/test-types/).",
      table: {
        head: ["Loại", "Tải và thời lượng", "Trả lời câu hỏi", "Chạy khi"],
        rows: [
          {
            cells: ["Smoke", "Vài VU, vài giây tới vài phút.", "Script có chạy đúng và hệ thống ổn ở tải tối thiểu không.", "Mỗi lần tạo hoặc sửa script, và khi code liên quan đổi."],
            why: "k6 đề nghị 2 tới 20 VU và lưu ý quá 5 VU đã có thể coi là một load test nhỏ. Smoke còn cho số đo nền (baseline) để so với các lần chạy sau (https://grafana.com/docs/k6/latest/testing-guides/test-types/smoke-testing/).",
          },
          ["Average-load", "Tải trung bình của production, 5 tới 60 phút.", "Hệ thống có giữ mục tiêu độ trễ trong ngày bình thường không.", "Thường xuyên, sau các thay đổi đáng kể."],
          {
            cells: ["Stress", "Cao hơn mức trung bình, 5 tới 60 phút.", "Vượt mức thường thì hiệu năng giảm bao nhiêu, hệ thống còn chạy không.", "Khi biết sẽ có giai đoạn tải cao hơn bình thường."],
            why: "Mức vượt tuỳ hệ thống: có khi chỉ vài phần trăm, có khi cao hơn 50 tới 100%, có khi gấp nhiều lần (https://grafana.com/docs/k6/latest/testing-guides/test-types/stress-testing/).",
          },
          {
            cells: ["Soak", "Tải trung bình, kéo dài nhiều giờ.", "Có lỗi nào chỉ lộ ra sau thời gian dài không.", "Sau các thay đổi, để kiểm tra hệ thống khi chạy liên tục lâu dài."],
            why: "Soak bắt độ trễ tăng dần, rò rỉ bộ nhớ hoặc tài nguyên khác, dữ liệu phình và đĩa cạn dần, là các lỗi mà bài test 10 phút không thấy. k6 nói thời lượng nên dài hơn hẳn mọi loại khác, thường từ 3 tới 72 giờ (https://grafana.com/docs/k6/latest/testing-guides/test-types/soak-testing/).",
          },
          {
            cells: ["Spike", "Tải rất cao, tăng gần như tức thì, vài phút.", "Hệ thống có sống sót qua đợt tăng vọt ngắn và hồi phục nhanh không.", "Trước sự kiện dồn người dùng như mở bán vé, ra mắt sản phẩm."],
            why: "Spike thường không có đoạn giữ tải, hoặc rất ngắn, rồi hạ tải nhanh. Ngoài lỗi và độ trễ, cần đo thời gian hồi phục sau đợt tăng và thời gian trở về bình thường (https://grafana.com/docs/k6/latest/testing-guides/test-types/spike-testing/).",
          },
          {
            cells: ["Breakpoint", "Tăng dần không dừng cho tới khi gãy.", "Trần năng lực của hệ thống ở đâu và hệ thống gãy theo cách nào.", "Khi cần biết trần trước khi lập kế hoạch capacity."],
            why: "Điểm gãy là mức RPS mà p95 vượt ngưỡng hoặc lỗi tăng. Dùng `ramping-arrival-rate` và tăng từ từ để phân biệt quá tải thật với hiệu ứng khởi động (cache lạnh, JIT, pool chưa đầy); muốn threshold tự dừng test thì đặt `abortOnFail: true`. Tắt autoscaling của các thành phần liên quan, nếu không bài test chỉ đo được hệ thống tự mở rộng tới đâu chứ không tìm ra trần. Tải càng sát trần hoặc hạ tầng càng hay đổi thì càng nên chạy lại (https://grafana.com/docs/k6/latest/testing-guides/test-types/breakpoint-testing/).",
          },
        ],
      },
    },
    {
      title: "Chạy load test an toàn và lặp lại được",
      points: [
        "**Môi trường tách riêng** — không trỏ vào production; buộc chạy trên production thì chỉ gọi API chỉ đọc.",
        {
          t: "**Kiểm tiền điều kiện trong `setup()`** và dừng test ngay nếu thiếu dữ liệu, thay vì gửi ID giả.",
          why: "`setup()` chạy một lần trước mọi VU (https://grafana.com/docs/k6/latest/using-k6/test-lifecycle/). Gửi ID không tồn tại thì đo đường lỗi 404 rẻ, không phải đường thật.",
        },
        "**Bí mật truyền bằng biến môi trường**, không nằm trên command line hay file kết quả.",
        "**Chạy từ pipeline có tham số** (môi trường, RPS), mỗi lần lưu báo cáo để so sánh.",
      ],
    },
    {
      title: "Đọc connection pool saturation",
      points: [
        {
          t: "**Theo dõi `active / max` và `pending`**: pending lớn hơn 0 kéo dài nghĩa là pool thiếu hoặc truy vấn chậm.",
          why: "Pool đầy thì request xếp hàng chờ connection, nên độ trễ tăng dù CPU thấp. HikariCP qua Micrometer xuất `hikaricp.connections.active`, `.max`, `.pending`, Prometheus đổi dấu chấm thành `_` (https://github.com/brettwooldridge/HikariCP/blob/dev/src/main/java/com/zaxxer/hikari/metrics/micrometer/MicrometerMetricsTracker.java).",
        },
        {
          t: "**Đối chiếu với RED của route**: p95 tăng cùng lúc pending tăng thì nghẽn nằm ở pool.",
          why: "Tăng kích thước pool không cứu nếu truy vấn chậm, vì database còn thêm kết nối tranh tài nguyên. Sửa truy vấn trước, rồi mới chỉnh pool. Với virtual thread, giới hạn dời sang pool vì thread không còn là hạn chế.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi capacity thì nêu: open model, bậc RPS, ngưỡng p95/p99, và dữ liệu seed giống thật.",
    "Báo kết quả bằng p95/p99 và `dropped_iterations`, không báo trung bình.",
  ],
  cards: [
    [
      "Vì sao closed model che sự cố?",
      "Server chậm thì mỗi VU chờ lâu hơn nên số request đến giảm, test tự giảm tải đúng lúc cần tải nhất.",
    ],
    [
      "`dropped_iterations` tăng nghĩa là gì?",
      "k6 hết VU để giữ tốc độ đặt, tải thật thấp hơn mức dự định. Tăng `maxVUs` hoặc xem server đang chậm.",
    ],
    [
      "Dấu hiệu pool bị bão hòa?",
      "`active` chạm `max` và `pending` lớn hơn 0 kéo dài, trong khi p95 của route tăng.",
    ],
  ],
});
