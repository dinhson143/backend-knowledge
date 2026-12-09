BK.topic({
  id: "rum-client-monitoring",
  track: "sd",
  section: "sd-core",
  title: "RUM: Web Vitals, crash và ANR",
  goal: "Đo trải nghiệm thật trên trình duyệt và app, rồi nối nó với trace backend",
  needs: ["synthetic-monitoring", "context-propagation"],
  tldr: {
    t: "**RUM** (real user monitoring) đo trải nghiệm trên thiết bị thật của user. Web chấm bằng **Core Web Vitals** ở p75, app Android bằng tỉ lệ crash và **ANR**; `traceparent` nối client với trace backend.",
    why: "Metric server chỉ thấy thời gian từ lúc request tới server; mạng, render và main thread bận nằm ngoài tầm đó. Probe chủ động đo từ ngoài nhưng không thay được dữ liệu của user thật. Xem Synthetic monitoring & black-box probe.",
  },
  story: {
    problem: "API p99 xanh nhưng user vẫn kêu trang chậm, nút bấm không phản hồi và app tự đóng.",
    idea: "Đo ngay trên trình duyệt và app của user, gửi về backend rồi nối với trace của request.",
    tradeoff: "Dữ liệu client nhiều nhiễu theo thiết bị và mạng, và gửi beacon làm tăng lưu lượng cần thu.",
  },
  diagrams: [
    {
      src: "content/svg/rum-client-monitoring-web-vitals.svg",
      caption: "Web Vitals đi từ trình duyệt: đăng ký một lần, gửi bằng `sendBeacon` khi trang bị ẩn, gộp theo id rồi tính p75 theo route và thiết bị.",
      source: "https://github.com/GoogleChrome/web-vitals",
    },
  ],
  sections: [
    {
      title: "Ba Core Web Vitals",
      intro: "Trang đạt khi p75 của page load, tách riêng mobile và desktop, nằm trong ngưỡng tốt của cả ba metric.",
      table: {
        head: ["Metric", "Đo gì", "Tốt", "Kém"],
        rows: [
          {
            cells: ["LCP (Largest Contentful Paint)", "Lúc phần tử nội dung lớn nhất trong khung nhìn hiện ra.", "≤ 2,5 s", "> 4 s"],
            why: "Ứng viên LCP gồm `<img>`, `<image>` trong `<svg>`, `<video>`, phần tử có ảnh nền qua CSS `url()` và khối chứa chữ (https://web.dev/articles/lcp). Khoảng giữa 2,5 s và 4 s là cần cải thiện.",
          },
          {
            cells: ["INP (Interaction to Next Paint)", "Độ trễ từ lúc bấm hoặc gõ tới frame kế tiếp, gần lần chậm nhất.", "≤ 200 ms", "> 500 ms"],
            why: "INP tính click, tap và phím; không tính hover và scroll. Cứ 50 tương tác thì bỏ một lần tệ nhất để lọc nhiễu. Độ trễ gồm ba phần: input delay, processing duration và presentation delay (https://web.dev/articles/inp). INP thay FID làm Core Web Vital từ 2024 (https://web.dev/articles/vitals).",
          },
          {
            cells: ["CLS (Cumulative Layout Shift)", "Tổng điểm dịch chuyển bố cục bất ngờ trong cửa sổ tệ nhất.", "≤ 0,1", "> 0,25"],
            why: "Một session window gom các lần dịch chuyển cách nhau dưới 1 giây, dài tối đa 5 giây, và CLS lấy window có điểm cao nhất. Dịch chuyển trong 500 ms sau tap, click hay phím được đánh dấu `hadRecentInput` và có thể loại khỏi CLS (https://web.dev/articles/cls).",
          },
        ],
      },
    },
    {
      title: "Field data hay lab data",
      table: {
        head: ["Loại", "Nguồn", "Dùng để"],
        rows: [
          {
            cells: ["Field data (RUM)", "Thư viện `web-vitals` gửi từ trình duyệt user; báo cáo CrUX của Chrome.", "Biết user thật gặp gì, chấm đạt hay không đạt."],
            why: "CrUX gom dữ liệu đo trên user thật đã ẩn danh và là nguồn cho PageSpeed Insights và báo cáo Core Web Vitals của Search Console (https://web.dev/articles/vitals).",
          },
          {
            cells: ["Lab data", "Lighthouse và Chrome DevTools chạy trên máy cố định.", "Tái hiện và sửa lỗi trước khi deploy."],
            why: "Lighthouse không có input của user nên không đo được INP, dùng Total Blocking Time (TBT) làm số thay thế. web.dev ghi rõ đo lab không thay được đo field (https://web.dev/articles/vitals).",
          },
        ],
      },
    },
    {
      title: "Gửi Web Vitals từ trình duyệt",
      intro: "Bốn bước nối tiếp, từ đăng ký đo tới con số p75 trên dashboard.",
      flow: true,
      points: [
        {
          t: "**Đăng ký một lần mỗi trang** — gọi `onLCP`, `onINP`, `onCLS` với cùng một callback gửi dữ liệu.",
          why: "Mỗi lần gọi thêm một `PerformanceObserver` và event listener, nên README của `web-vitals` cảnh báo không gọi lặp trên cùng trang (https://github.com/GoogleChrome/web-vitals).",
        },
        {
          t: "**Gửi bằng `navigator.sendBeacon()`** khi trang chuyển sang `hidden`, không chờ sự kiện `unload`.",
          why: "`sendBeacon()` vẫn gửi được khi trang đang đóng. README khuyên dựa vào `visibilitychange` thay vì `beforeunload` và `unload` (https://github.com/GoogleChrome/web-vitals).",
        },
        {
          t: "**Gộp theo `id` ở backend** — CLS và INP có thể báo nhiều lần trong một page load.",
          why: "Mỗi lần báo có `value` hiện tại và `delta` so với lần trước; kho dữ liệu hoặc ghi đè theo `id`, hoặc cộng `delta`. Trang khôi phục từ back/forward cache tạo metric mới với `id` mới (https://github.com/GoogleChrome/web-vitals).",
        },
        {
          t: "**Tính p75 theo route và loại thiết bị** để biết trang nào, trên mobile hay desktop, đang trượt ngưỡng.",
          why: "Ngưỡng của web.dev áp ở p75 và tách mobile với desktop (https://web.dev/articles/vitals). Bản `web-vitals/attribution` thêm trường `attribution` chỉ ra nguyên nhân, đổi lại bundle lớn hơn một chút (https://github.com/GoogleChrome/web-vitals).",
        },
      ],
    },
    {
      title: "App mobile: crash và ANR",
      points: [
        {
          t: "**ANR** (Application Not Responding) xảy ra khi main thread của app Android không phản hồi input trong 5 giây.",
          why: "Các điều kiện khác: service không gọi `startForeground` trong 5 giây, `BroadcastReceiver` chưa xong sau 10 giây khi app có activity ở foreground. Nguyên nhân hay gặp là I/O hay tính toán nặng trên main thread, binder call đồng bộ chậm và deadlock (https://developer.android.com/topic/performance/vitals/anr).",
        },
        {
          t: "**Google Play chấm** user-perceived crash rate và ANR rate; ngưỡng xấu toàn app là 1,09% và 0,47%.",
          why: "Mỗi dòng máy có ngưỡng riêng 8% cho cả hai. Play dùng trung bình 28 ngày, và app vượt ngưỡng có thể bị giảm hiển thị hoặc gắn cảnh báo trên trang store (https://developer.android.com/topic/performance/vitals).",
        },
        {
          t: "**Android vitals khác SDK crash**: vitals tính trên user mỗi ngày, Crashlytics tính trên session.",
          why: "Ví dụ của Google: user mở game ba lần trong ngày và crash một lần thì vitals ghi 100%, Crashlytics ghi 33%. Vitals còn thấy crash xảy ra trước khi SDK khởi tạo (https://developer.android.com/topic/performance/vitals).",
        },
        {
          t: "**Gom crash thành issue và đọc crash-free theo release** dùng cùng cách như error tracking phía server.",
          why: "Fingerprint, crash-free sessions và adoption của release đã có ở topic riêng; RUM chỉ thêm nguồn sự kiện từ thiết bị. Xem Error Tracking: fingerprint và release.",
        },
      ],
    },
    {
      title: "Nối client với trace backend",
      points: [
        {
          t: "**Instrumentation fetch** của OpenTelemetry JS chèn `traceparent` vào request, nên span client là cha của span server.",
          why: "OpenTelemetry ghi rõ instrumentation cho trình duyệt còn experimental (https://opentelemetry.io/docs/languages/js/getting-started/browser/). URL khác origin phải liệt kê trong tuỳ chọn `propagateTraceHeaderCorsUrls` thì mới được chèn header. Package fetch cũ trong opentelemetry-js đã deprecated, chuyển sang `@opentelemetry/browser-instrumentation` (https://github.com/open-telemetry/opentelemetry-browser/tree/main/packages/instrumentation).",
        },
        {
          t: "**Request khác origin** cần server API cho phép `traceparent` trong `Access-Control-Allow-Headers`.",
          why: "`traceparent` không thuộc nhóm header CORS-safelisted, nên trình duyệt gửi preflight trước và server phải liệt kê header đó trong phản hồi (https://developer.mozilla.org/en-US/docs/Glossary/CORS-safelisted_request_header). Thiếu bước này thì request bị chặn hoặc trace bị đứt ở biên.",
        },
        {
          t: "**Page load**: server render `traceparent` vào thẻ `<meta>` để span tải trang chung trace với request HTML.",
          why: "Ví dụ trong tài liệu OpenTelemetry cho trình duyệt có thẻ `<meta name=\"traceparent\">`, sinh ở server từ trace id, parent span id và cờ sampled (https://opentelemetry.io/docs/languages/js/getting-started/browser/). Tài liệu không mô tả chi tiết cách instrumentation đọc thẻ này.",
        },
        {
          t: "**Gắn trace id hoặc session id vào sự kiện RUM** để từ một LCP hay INP xấu tìm ra request backend chậm.",
          why: "Đây là cách ghép suy luận từ cơ chế trên, không phải quy định của chuẩn. LCP xấu do API chậm thì trace chỉ ra span; do ảnh lớn hay main thread bận thì backend không có gì để sửa.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi \"API nhanh mà user kêu chậm\": nói RUM đo LCP, INP ở p75 theo thiết bị, rồi nối sang trace bằng `traceparent`.",
  ],
  cards: [
    [
      "Ba Core Web Vitals và ngưỡng tốt là gì?",
      "LCP ≤ 2,5 s, INP ≤ 200 ms, CLS ≤ 0,1, đo ở p75 của page load, tách mobile và desktop.",
    ],
    [
      "Vì sao Lighthouse không báo INP?",
      "Lab không có tương tác của user thật, nên Lighthouse dùng TBT làm số thay thế; INP chỉ đo được bằng field data.",
    ],
    [
      "Frontend gọi API khác origin, trace bị đứt ở biên. Kiểm gì?",
      "Instrumentation fetch có được phép chèn header cho URL đó không, và server có cho phép `traceparent` trong `Access-Control-Allow-Headers` không.",
    ],
  ],
});
