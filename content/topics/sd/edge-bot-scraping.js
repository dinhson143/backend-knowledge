BK.topic({
  id: "edge-bot-scraping",
  track: "sd",
  section: "sd-core",
  title: "Bot management và chống scraping",
  goal: "Xác minh bot tốt, chấm điểm bot xấu và giới hạn lượng dữ liệu bot lấy được",
  needs: ["edge-ddos-waf", "sec-account-abuse"],
  tldr: {
    t: "Đừng chặn theo User-Agent: xác minh **bot tốt** bằng DNS hoặc dải IP công bố, chấm điểm bot xấu bằng nhiều tín hiệu, **challenge** trình duyệt, API thì **giới hạn theo danh tính** ở app.",
    why: "User-Agent do client tự đặt nên ai cũng xưng được là Googlebot. Còn dải IP và kết quả DNS ngược thì client không tự giả được, nên dùng chúng để xác minh bot tốt.",
  },
  story: {
    problem: "Đối thủ cào giá cả catalog qua hàng nghìn IP; chặn theo IP vô ích, chặn theo User-Agent làm mất Googlebot.",
    idea: "Xác minh bot tốt, chấm điểm và challenge ở edge, giới hạn lượng dữ liệu mỗi tài khoản lấy được ở app.",
    tradeoff: "Challenge làm phiền người thật và không chạy với API hay app mobile; tín hiệu sai thì chặn nhầm proxy công ty.",
  },
  diagrams: [
    {
      src: "content/svg/edge-bot-scraping-turnstile.svg",
      caption: "Challenge trên form: widget sinh token trong trình duyệt, server gọi siteverify với token và secret, token cũ hoặc trùng bị từ chối.",
      source: "https://developers.cloudflare.com/turnstile/get-started/server-side-validation/",
    },
  ],
  sections: [
    {
      title: "Bốn nhóm bot, bốn cách xử lý",
      table: {
        head: ["Nhóm", "Ví dụ", "Xử lý"],
        rows: [
          {
            cells: ["Bot tốt đã xác minh", "Googlebot, crawler của công cụ tìm kiếm", "Cho qua sau khi xác minh IP"],
            why: "Google hướng dẫn reverse DNS IP trong log ra `googlebot.com`, `google.com` hoặc `googleusercontent.com`, rồi forward DNS tên đó phải ra đúng IP cũ. Kiểm số lượng lớn thì so với file JSON dải IP Google công bố (https://developers.google.com/search/docs/crawling-indexing/verifying-googlebot).",
          },
          {
            cells: ["Máy gọi API hợp lệ", "Đối tác B2B, script của khách, uptime monitor", "Cấp API key với hạn mức riêng"],
            why: "OWASP nhắc API cho máy gọi (developer, B2B) hay thiếu lớp bảo vệ nên dễ bị lạm dụng; cần bảo vệ và giới hạn truy cập riêng (https://api-security.owasp.org/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows/). Có key thì đếm và cắt theo key, không phải đoán theo IP.",
          },
          {
            cells: ["Bot xấu đơn giản", "Scanner như `nmap`, `nessus`, request thiếu User-Agent", "Managed rule chặn theo dấu hiệu sẵn có"],
            why: "Core rule set của AWS có `NoUserAgent_HEADER` và `UserAgent_BadBots_HEADER` (https://docs.aws.amazon.com/waf/latest/developerguide/aws-managed-rule-groups-baseline.html). Nhóm này chỉ cần đổi header là lọt, nên đây là lớp rẻ nhất chứ không phải lớp chính.",
          },
          {
            cells: ["Bot tinh vi", "Headless browser qua proxy, xoay IP liên tục", "Điểm bot từ nhiều tín hiệu, challenge, giới hạn ở app"],
            why: "Cloudflare chấm điểm 1 (chắc chắn tự động) tới 99 (gần chắc là người) từ heuristic, machine learning và JavaScript detection để bắt headless browser (https://developers.cloudflare.com/bots/concepts/bot-score/). OWASP gợi ý thêm phát hiện thao tác nhanh hơn người và cân nhắc chặn Tor exit node, proxy đã biết.",
          },
        ],
      },
    },
    {
      title: "Tín hiệu nhận diện bot và chỗ nó sai",
      table: {
        head: ["Tín hiệu", "Bắt được", "Sai khi"],
        rows: [
          {
            cells: ["IP, ASN", "Nguồn từ datacenter hoặc IP đã có tiếng xấu", "Bot chia lưu lượng qua nhiều IP; NAT gom nhiều người thật"],
            why: "Mạng proxy giữ lượng mỗi IP thấp để né ngưỡng. Xem Chống brute force và credential stuffing.",
          },
          {
            cells: ["TLS fingerprint JA3/JA4", "Script khai User-Agent trình duyệt nhưng bắt tay TLS như thư viện HTTP", "Mọi user của cùng một app mobile có chung fingerprint"],
            why: "JA3/JA4 tính từ TLS ClientHello, ổn định qua IP, port, chứng chỉ khác nhau. Cloudflare ghi traffic app mobile cho cùng fingerprint trên mọi thiết bị, và không có fingerprint khi dùng HTTP thường (https://developers.cloudflare.com/bots/additional-configurations/ja3-ja4-fingerprint/).",
          },
          {
            cells: ["JavaScript detection, challenge", "Client không chạy JavaScript, headless browser lộ dấu hiệu", "Request API, app mobile, request không phải trang HTML"],
            why: "AWS WAF chỉ gửi challenge và CAPTCHA cho request `GET` nhận `text/html`; không chạy được với `POST` hay preflight `OPTIONS`. API muốn được bảo vệ thì dùng token client đã lấy từ trang HTML trước đó (https://docs.aws.amazon.com/waf/latest/developerguide/waf-captcha-and-challenge-best-practices.html).",
          },
          {
            cells: ["Hành vi theo phiên", "Duyệt tuần tự cả catalog, thao tác nhanh hơn người", "Ngưỡng đặt sai chặn luôn người dùng nặng tay"],
            why: "OWASP lấy ví dụ thêm vào giỏ rồi thanh toán trong chưa tới một giây (https://api-security.owasp.org/editions/2023/en/0xa6-unrestricted-access-to-sensitive-business-flows/). Cần lưu lịch sử theo phiên hoặc tài khoản, nên tín hiệu này thường nằm ở app hoặc sản phẩm bot management.",
          },
        ],
      },
    },
    {
      title: "Challenge trên form: token phải kiểm ở server",
      intro: "Ví dụ Cloudflare Turnstile chặn bot spam form đăng ký. Widget phía client không tự bảo vệ form; bước kiểm ở server mới chặn.",
      flow: true,
      points: [
        {
          t: "**Widget sinh token** — trình duyệt chạy challenge và nhận token gắn vào form.",
          why: "Turnstile là bản thay CAPTCHA chạy challenge ít làm phiền người dùng (https://developers.cloudflare.com/cloudflare-challenges/).",
        },
        {
          t: "**Server gọi siteverify** — gửi token và secret key tới Cloudflare trước khi xử lý form.",
          why: "Cloudflare ghi rõ phải gọi Siteverify API mới xong tích hợp; chỉ có widget thì form vẫn bị gửi thẳng không cần token (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).",
        },
        {
          t: "**Từ chối token cũ hoặc trùng** — token sống 300 giây và chỉ dùng một lần.",
          why: "Token dùng lần hai bị trả lỗi `timeout-or-duplicate`. Phát hiện trùng là eventually consistent nên hai lần kiểm sát nhau có thể cùng qua; thao tác cần đúng một lần thì tự khoá thêm ở app (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**robots.txt không chặn ai**, và liệt kê path nhạy cảm trong đó là tự công bố path.",
          why: "RFC 9309 ghi rõ các luật trong đó không phải cơ chế cấp quyền truy cập (https://www.rfc-editor.org/rfc/rfc9309.html#section-1): bot tuân thủ thì đọc, bot xấu bỏ qua. Phần Security Considerations nói liệt kê path trong robots.txt làm chúng bị phát hiện (https://www.rfc-editor.org/rfc/rfc9309.html#section-3).",
        },
        {
          t: "**Giới hạn dữ liệu ở server** — đặt trần page size, hạn mức theo tài khoản cho endpoint danh sách.",
          why: "OWASP API4 yêu cầu kiểm ở server tham số quy định số bản ghi trả về và chỉnh rate limit theo nhu cầu nghiệp vụ (https://api-security.owasp.org/editions/2023/en/0xa4-unrestricted-resource-consumption/). OWASP định nghĩa scraping (OAT-011) là thu nội dung hoặc dữ liệu để dùng nơi khác (https://owasp.github.io/www-project-automated-threats-to-web-applications/assets/oats/EN/OAT-011_Scraping.html). Vì thiệt hại nằm ở lượng dữ liệu bị lấy, trần mỗi response giới hạn được cả bot đã đăng nhập.",
        },
        {
          t: "**Thiếu User-Agent bị chấm là bot** — proxy công ty, VPN có thể xoá header này và bị chặn nhầm.",
          why: "Cloudflare cho request thiếu User-Agent điểm 1 và gọi đây là false positive hay gặp với WARP hoặc proxy công ty; điểm cũng đổi theo model nên rule dựa vào điểm cần rà định kỳ (https://developers.cloudflare.com/bots/concepts/bot-score/).",
        },
        {
          t: "**Bot tốt sau proxy bị chặn** — AWS Bot Control xác minh bot theo IP nguồn, cần rule allow dùng forwarded IP.",
          why: "Bot Control tự nhận ra IP client đứng sau CloudFront, Akamai, Cloudflare, Fastly; proxy khác thì phải tự viết rule (https://docs.aws.amazon.com/waf/latest/developerguide/waf-rule-statement-forwarded-ip-address.html).",
        },
      ],
    },
  ],
  tips: [
    "Đề có dữ liệu công khai đáng giá: nói xác minh bot tốt, challenge ở edge, trần page size, hạn mức theo tài khoản.",
  ],
  cards: [
    ["Xác minh request xưng là Googlebot thế nào?", "Reverse DNS IP ra domain của Google, forward DNS domain đó phải trả lại đúng IP; hoặc so với dải IP Google công bố."],
    ["Vì sao challenge của WAF không bảo vệ được API JSON?", "Challenge cần trang HTML cho request GET; client API không chạy được, nên dùng token lấy từ trang trước hoặc giới hạn theo API key."],
    ["Turnstile đã có widget, server cần làm gì?", "Gọi siteverify kiểm token trước khi xử lý; từ chối token hết hạn sau 300 giây hoặc đã dùng."],
  ],
  related: ["token-bucket"],
});
