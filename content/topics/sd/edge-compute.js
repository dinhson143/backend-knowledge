BK.topic({
  id: "edge-compute",
  track: "sd",
  section: "sd-tech",
  title: "Edge Compute & Edge Functions",
  goal: "Chọn logic nào chạy ở edge và chọn CloudFront Functions, Lambda@Edge hay Workers",
  needs: ["cdn-push-pull"],
  tldr: {
    t: "**Edge compute** (chạy code ngay tại POP của CDN) hợp với logic ngắn, không cần dữ liệu ở region: sửa header, rewrite URL, chuẩn hoá cache key, kiểm token. Ghi dữ liệu vẫn ở origin.",
    why: "AWS liệt kê đúng bốn việc này cho CloudFront Functions: chuẩn hoá cache key, sửa header, redirect hoặc rewrite URL, kiểm JWT (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html). Suy luận: code ở edge nằm xa database chính, nên mỗi lần đọc ghi state vẫn phải đi về region và mất lợi thế gần user.",
  },
  story: {
    problem: "Mỗi request đi về origin chỉ để redirect hoặc thêm một header, origin gánh tải mà user ở xa chờ thêm một vòng.",
    idea: "Đẩy logic nhỏ, không state ra POP gần user; origin chỉ nhận request thật sự cần dữ liệu.",
    tradeoff: "Edge giới hạn chặt thời gian, bộ nhớ, thư viện; deploy và debug khó hơn code ở region.",
  },
  diagrams: [
    {
      src: "content/svg/edge-compute-events.svg",
      caption: "Bốn điểm gắn function quanh cache của POP: viewer event chạy ở mọi request, origin event chỉ chạy khi cache miss.",
      source: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "CloudFront Functions", "Lambda@Edge", "Cloudflare Workers"],
    rows: [
      {
        cells: ["Runtime", "JavaScript tương thích ECMAScript 5.1.", "Node.js và Python.", "JavaScript, TypeScript, Python, Rust; ngôn ngữ khác qua WebAssembly, chạy trên V8 isolate."],
        why: "Runtime của hai dịch vụ AWS lấy từ bảng so sánh chính thức (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html). Workers chạy trong V8 isolate, một runtime chứa hàng nghìn isolate nên bỏ được cold start kiểu máy ảo (https://developers.cloudflare.com/workers/reference/how-workers-works/). Danh sách ngôn ngữ: https://developers.cloudflare.com/workers/languages/.",
      },
      {
        cells: ["Sự kiện gắn được", "Viewer request, viewer response.", "Viewer và origin, cả request lẫn response.", "Mọi request tới route của Worker."],
        why: "Lambda@Edge gắn tối đa bốn trigger cho mỗi cache behavior, một trigger cho mỗi sự kiện (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html). Worker nhận request qua handler `fetch()` ở bất kỳ data center nào của Cloudflare (https://developers.cloudflare.com/workers/reference/how-workers-works/).",
      },
      {
        cells: ["Thời gian chạy", "Dưới một mili giây, đo bằng compute utilization.", "Tối đa 30 giây.", "CPU time 10 ms (Free); Paid mặc định 30 giây, tối đa 5 phút."],
        why: "CloudFront Functions có trần thời gian, báo bằng compute utilization 0–100 là phần trăm của thời gian tối đa (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-function-restrictions.html). Lambda@Edge timeout 30 giây (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html). Workers chỉ tính CPU time, thời gian chờ `fetch()` không tính (https://developers.cloudflare.com/workers/platform/limits/).",
      },
      {
        cells: ["Bộ nhớ, kích thước code", "2 MB bộ nhớ, code 10 KB.", "128 MB ở viewer, tới 10.240 MB ở origin; gói 50 MB.", "128 MB mỗi isolate."],
        why: "Số của AWS lấy từ bảng so sánh và trang quota (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html). Trần 10 KB không tăng được; cần thêm dữ liệu thì dùng CloudFront KeyValueStore. Isolate Workers giữ 128 MB và một isolate phục vụ nhiều request đồng thời (https://developers.cloudflare.com/workers/platform/limits/).",
      },
      {
        cells: ["Gọi mạng", "Một lần mỗi lần chạy, tới origin cùng distribution.", "Gọi tới bất kỳ đâu.", "50 subrequest (Free), 10.000 (Paid) mỗi request."],
        why: "Network call của CloudFront Functions có timeout 1 giây và body tối đa 10 KB (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html). Số subrequest của Workers lấy từ bảng limit (https://developers.cloudflare.com/workers/platform/limits/).",
      },
      {
        cells: ["Đọc body request", "Không.", "Có.", "Có, qua đối tượng `Request`."],
        why: "Bảng so sánh của AWS ghi CloudFront Functions không đọc body và không có file system; Lambda@Edge có cả hai (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html).",
      },
    ],
  },
  sections: [
    {
      title: "Request đi qua bốn điểm gắn function",
      intro: "Theo thứ tự CloudFront xử lý một request; function ở mỗi điểm phải chạy xong thì CloudFront mới đi tiếp.",
      flow: true,
      points: [
        { t: "**Viewer request** chạy khi CloudFront nhận request, trước khi tra cache.", why: "Vì chạy trước bước tra cache nên mọi request đều tốn, kể cả request sẽ hit. Đây là chỗ rewrite URL, chuẩn hoá cache key, kiểm JWT (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html)." },
        { t: "**Tra cache** — hit thì bỏ qua hai origin event, đi thẳng tới viewer response.", why: "Origin request không chạy khi object đã có trong cache; origin response không chạy khi file trong cache chưa hết hạn (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html)." },
        { t: "**Origin request** chạy chỉ khi CloudFront chuyển request về origin.", why: "Chỉ Lambda@Edge gắn được ở đây. Logic đắt đặt ở origin event thì chỉ tốn ở lần miss." },
        { t: "**Origin** trong region xử lý request: đọc ghi dữ liệu nằm ở đây.", why: "Suy luận: dữ liệu cần nhất quán mạnh có một nơi quyết định; từ edge tới nơi đó vẫn là một vòng mạng dài." },
        { t: "**Origin response** chạy khi nhận response từ origin, trước khi CloudFront cache nó.", why: "Sửa response ở đây thì bản đã sửa được cache, các lần hit sau không phải chạy lại. Function chạy cả khi origin trả lỗi (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html)." },
        { t: "**Viewer response** chạy trước khi trả cho user, dù file có trong cache hay không.", why: "Không chạy khi origin trả mã từ 400 trở lên hoặc khi trả custom error page, nên đừng đặt header bảo mật bắt buộc chỉ ở đây cho trang lỗi (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html)." },
      ],
    },
    {
      title: "Logic nào nên chạy ở edge",
      table: {
        head: ["Logic", "Ở edge?", "Lý do ngắn"],
        rows: [
          {
            cells: ["Redirect, rewrite URL, thêm header bảo mật", "Nên.", "Chỉ cần đọc request, không cần dữ liệu ở region."],
            why: "Đây là use case AWS liệt kê đầu tiên cho CloudFront Functions (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html). Suy luận: trả redirect ngay ở POP bỏ được một vòng về origin.",
          },
          {
            cells: ["Chuẩn hoá cache key", "Nên.", "Bỏ query, header thừa để tăng hit ratio."],
            why: "Function sửa header, query, cookie, path trước khi CloudFront tính cache key (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html). Cache key gồm gì và vì sao: xem CDN: cache key, purge, poisoning.",
          },
          {
            cells: ["Kiểm chữ ký JWT, chặn request rõ ràng sai", "Nên.", "Từ chối sớm, origin không tốn tài nguyên."],
            why: "Chỉ kiểm được thứ nằm sẵn trong token: chữ ký, hạn dùng. Thu hồi token hay quyền theo dữ liệu vẫn cần tra ở region. Xem Authentication & Authorization.",
          },
          {
            cells: ["A/B test, chọn origin theo nước hoặc thiết bị", "Nên, khi đủ dữ liệu ở request.", "Geolocation và device data có sẵn ở edge."],
            why: "CloudFront Functions đọc được geolocation và device data; Lambda@Edge chỉ đọc được ở origin event (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html).",
          },
          {
            cells: ["Ghi đơn hàng, trừ số dư, đọc dữ liệu cần mới nhất", "Không.", "Cần transaction ở database chính trong region."],
            why: "Suy luận: edge có hàng trăm điểm chạy song song; dữ liệu cần nhất quán mạnh phải có một nơi quyết định, và từ edge tới nơi đó vẫn là một vòng mạng dài.",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Bắt đầu từ CloudFront Functions**, chỉ lên Lambda@Edge khi cần body, thư viện, nhiều network call hoặc chạy lâu.",
      why: "AWS khuyên Lambda@Edge cho function chạy vài mili giây trở lên, cần chỉnh CPU, bộ nhớ, thư viện bên thứ ba hoặc hơn một network call (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html). CloudFront Functions scale tới hàng triệu request mỗi giây; Lambda@Edge tới 10.000 request mỗi giây mỗi region.",
    },
    {
      t: "**Viewer event chạy ở mọi request**, kể cả cache hit; origin event chỉ chạy khi cache miss.",
      why: "AWS ghi viewer request chạy trước khi CloudFront tra cache; origin request chỉ chạy khi CloudFront chuyển request về origin, object có trong cache thì không chạy (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/lambda-cloudfront-trigger-events.html). Logic đắt đặt ở origin event thì chỉ tốn ở lần miss.",
    },
    {
      t: "**Edge không thay origin**: lỗi trong function làm hỏng mọi request đi qua behavior đó.",
      why: "Suy luận: function gắn vào cache behavior nên chạy cho mọi URL khớp behavior. Test function bằng sự kiện mẫu trước khi publish; CloudFront cho test hoàn toàn trong console với CloudFront Functions (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/edge-functions-choosing.html).",
    },
  ],
  tips: [
    "Nói edge compute: nêu logic cụ thể (rewrite, cache key, kiểm token) và khẳng định ghi dữ liệu vẫn ở origin.",
  ],
  cards: [
    ["Vì sao kiểm JWT hợp chạy ở edge còn trừ số dư thì không?", "Kiểm chữ ký chỉ cần dữ liệu trong request. Trừ số dư cần transaction ở database chính, từ edge vẫn phải đi về region."],
    ["Khi nào phải chọn Lambda@Edge thay vì CloudFront Functions?", "Khi cần đọc body, thư viện ngoài, nhiều network call, file system, hoặc chạy quá giới hạn dưới mili giây của CloudFront Functions."],
    ["Logic đắt nên gắn vào viewer request hay origin request?", "Origin request, vì nó chỉ chạy khi cache miss; viewer request chạy ở mọi request kể cả cache hit."],
  ],
});
