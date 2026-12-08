BK.topic({
  id: "adaptive-concurrency",
  track: "sd",
  section: "sd-core",
  title: "Adaptive Concurrency Limit",
  goal: "Giới hạn request đang chạy theo latency đo được và cho client tự giảm gửi khi bị từ chối",
  needs: ["resilience", "capacity-planning"],
  tldr: {
    t: "Giới hạn **số request đang chạy** thay vì RPS cố định. Limit tự chỉnh theo latency như TCP congestion window; client theo dõi tỉ lệ bị từ chối và tự bỏ bớt request (**adaptive throttling**).",
    why: "Ngưỡng RPS cố định nhanh chóng lỗi thời trong hệ thống autoscale. Little's Law cho limit = RPS trung bình × latency trung bình, nên latency tăng là dấu hiệu queue đang dài (https://github.com/Netflix/concurrency-limits). Xem Back-of-the-envelope Estimation.",
  },
  story: {
    problem: "Ngưỡng 500 RPS đặt từ load test cũ; sau vài release, service gãy ở 300 RPS mà limiter vẫn cho qua.",
    idea: "Đo latency liên tục, thấy latency vượt mức nền thì hạ limit và từ chối ngay phần vượt.",
    tradeoff: "Thuật toán có tham số khó chỉnh, và phải đo được latency nền khi đang có tải.",
  },
  diagrams: [
    {
      src: "content/svg/adaptive-concurrency-gradient.svg",
      caption: "Gradient controller của Envoy: đo minRTT và sampleRTT, tính gradient, cập nhật limit, chặn request vượt limit.",
      source: "https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter",
    },
  ],
  table: {
    head: ["Cơ chế", "Đặt ở", "Tín hiệu", "Vượt ngưỡng thì"],
    rows: [
      {
        cells: ["Rate limit cố định", "Gateway", "Số request mỗi giây theo key", "Trả `429`; bảo vệ công bằng, không theo sức chịu thật."],
        why: "Rate limit chia hạn mức giữa client; nó không biết backend hôm nay chịu được bao nhiêu (https://github.com/Netflix/concurrency-limits).",
      },
      {
        cells: ["Adaptive concurrency", "Server hoặc sidecar", "Latency mẫu so với latency nền", "Từ chối ngay, gRPC `UNAVAILABLE` hoặc HTTP `429`."],
        why: "Thư viện của Netflix từ chối ngay khi số request đang chạy bằng limit. Envoy có filter cùng ý tưởng, đếm request bị chặn vào `rq_blocked` (https://github.com/Netflix/concurrency-limits, https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter).",
      },
      {
        cells: ["Adaptive throttling ở client", "Client", "Số request gửi so với số được nhận", "Client tự từ chối một phần request."],
        why: "Request bị backend từ chối vẫn tốn tài nguyên, và nhiều request bị từ chối thì cộng lại rất nhanh. Request vượt hạn mức bị bỏ ngay tại client, không ra tới mạng (https://sre.google/sre-book/handling-overload/).",
      },
      {
        cells: ["Shedding theo criticality", "Server", "Utilization và mức quan trọng", "Từ chối request ít quan trọng trước."],
        why: "Google dùng bốn mức `CRITICAL_PLUS`, `CRITICAL`, `SHEDDABLE_PLUS`, `SHEDDABLE`; mức này tự truyền xuống request con (https://sre.google/sre-book/handling-overload/).",
      },
    ],
  },
  sections: [
    {
      title: "Gradient controller của Envoy",
      intro: "Một vòng chỉnh limit gồm năm bước, lặp lại theo cửa sổ lấy mẫu.",
      flow: true,
      points: [
        {
          t: "**Đo latency nền (minRTT)** — định kỳ hạ concurrency về `min_concurrency` rồi đo latency.",
          why: "Latency nền là latency khi gần như không có queue. Filter cũng đo lại khi limit nằm ở mức tối thiểu 5 cửa sổ liền; jitter cấu hình được làm lệch thời điểm bắt đầu cửa sổ đo (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter).",
        },
        {
          t: "**Đo latency mẫu (sampleRTT)** — gom latency các request trong cửa sổ lấy mẫu.",
        },
        {
          t: "**Tính gradient** — `(minRTT + B) / sampleRTT`, với B là phần đệm tính theo phần trăm minRTT.",
          why: "Latency mẫu lớn hơn nhiều so với nền thì gradient nhỏ hơn 1, tức đang xếp hàng. Phần đệm B chừa chỗ cho dao động bình thường của latency mẫu trước khi gradient giảm (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter).",
        },
        {
          t: "**Cập nhật limit** — limit mới = gradient × limit cũ + headroom, headroom bằng căn bậc hai của limit.",
          why: "Headroom là lực đẩy limit tăng, giữ limit không đứng yên ở mức nhỏ khi sampleRTT gần bằng minRTT (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter).",
        },
        {
          t: "**Chặn request vượt limit** — đếm vào `rq_blocked`, theo dõi `concurrency_limit` và `min_rtt_msecs`.",
          why: "Theo dõi các stat này cho biết limit đang dao động hay đã ổn định quanh sức chịu thật (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Vegas ước lượng queue** bằng `limit × (1 − minRTT / sampleRTT)`: queue nhỏ thì tăng limit 1, lớn thì giảm 1.",
      why: "Gradient2 của Netflix so trung bình latency ngắn hạn với dài hạn, ít phụ thuộc vào một lần đo minRTT. Với gRPC, thư viện khuyên Vegas cho server; client dùng AIMD hoặc limiter kết hợp lỗi và latency (https://github.com/Netflix/concurrency-limits).",
    },
    {
      t: "**Chia limit theo loại request**, ví dụ live 90%, batch 10%.",
      why: "Mỗi loại có phần bảo đảm, nên batch dồn dập không chiếm hết chỗ của live. Request không phân loại chỉ dùng phần còn trống (https://github.com/Netflix/concurrency-limits).",
    },
    {
      t: "**Adaptive throttling**: client tự từ chối khi số request gửi vượt K lần số được nhận trong 2 phút.",
      why: "Google thường chọn K = 2: để lọt nhiều request hơn mức backend nhận thì tốn thêm tài nguyên backend, đổi lại client biết trạng thái backend nhanh hơn. Hạ K xuống 1,1 thì throttle mạnh hơn: backend chỉ phải từ chối khoảng 1 request cho mỗi 10 request nhận (https://sre.google/sre-book/handling-overload/).",
    },
    {
      t: "**Queue chờ nên ngắn so với thread pool**, khoảng 50% số thread hoặc ít hơn.",
      why: "Queue dài giữ bộ nhớ và cộng latency: queue gấp 10 lần số thread biến request 100 ms thành 1,1 giây khi queue đầy. Queue ngắn từ chối sớm khi server không theo kịp (https://sre.google/sre-book/addressing-cascading-failures/).",
    },
    {
      t: "**Cửa sổ đo minRTT làm tăng `503`**; bật retry cho `503` ở tầng gọi Envoy.",
      why: "Lúc hạ concurrency về mức tối thiểu để đo, request vượt bị chặn dù server không quá tải (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/adaptive_concurrency_filter).",
    },
    {
      t: "**Đo quá tải bằng thread đang chạy**, không bằng số request mỗi giây.",
      why: "Executor load average của Google đếm thread đang chạy hoặc chờ CPU, làm mượt theo hàm mũ, từ chối khi vượt số CPU. Đợt fan-out ngắn bị làm mượt, tải kéo dài mới gây từ chối (https://sre.google/sre-book/handling-overload/).",
    },
  ],
  tips: [
    "Hỏi rate limit khác load shedding thế nào: rate limit chia hạn mức giữa client, concurrency limit bảo vệ sức chịu của server.",
    "Giới hạn số request đang chạy bền hơn giới hạn RPS: latency tăng thì limit tự hạ, ngưỡng RPS thì đứng yên.",
  ],
  cards: [
    ["Vì sao limit RPS cố định dễ sai?", "Chi phí mỗi request đổi theo version phần mềm, và số instance đổi theo autoscale; ngưỡng cũ không còn khớp sức chịu thật."],
    ["Gradient nhỏ hơn 1 nghĩa là gì?", "Latency mẫu vượt latency nền cộng đệm: request đang xếp hàng, nên limit giảm."],
    ["Adaptive throttling ở client với K = 2 làm gì?", "Khi số request gửi vượt hai lần số backend nhận trong 2 phút, client tự bỏ một phần request."],
  ],
  related: ["retry-storm", "token-bucket", "queue"],
});
