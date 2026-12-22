BK.topic({
  id: "cdn-push-pull",
  track: "sd",
  section: "sd-tech",
  title: "CDN: push vs pull & dynamic content",
  goal: "Chọn pull hay push CDN cho từng loại nội dung và biết request nào CDN không cache",
  needs: ["lb-gateway-cdn"],
  tldr: {
    t: "**Pull CDN**: edge miss thì tự kéo từ origin rồi cache. **Push CDN**: bạn upload file lên storage của CDN trước, không cần origin. Pull hợp web; push hợp file lớn ít đổi.",
    why: "Suy luận: CloudFront chạy kiểu pull, dù AWS không dùng chữ này: object không có trong cache thì edge chuyển request về origin như S3 bucket hoặc HTTP server (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html). Push zone của Vultr không dựa vào origin, file được nhân bản ra các edge (https://docs.vultr.com/support/products/network/cdn/when-should-i-use-a-vultr-cdn-push-zone-instead-of-a-pull-zone).",
  },
  story: {
    problem: "Bản cài 2 GB phát hành lúc 9 giờ: pull CDN miss đồng loạt ở mọi edge và dồn về một origin nhỏ.",
    idea: "File lớn, biết trước, ít đổi thì đẩy sẵn lên CDN; nội dung nhiều và đổi liên tục thì để edge tự kéo.",
    tradeoff: "Push bắt bạn tự lo upload, đổi tên và xoá file; pull để request đầu tiên mỗi nơi chịu chậm.",
  },
  diagrams: [
    {
      src: "content/svg/cdn-push-pull-compare.svg",
      caption: "Pull CDN kéo từ origin ở lần miss đầu tiên rồi cache; push CDN nhận file bạn upload trước và nhân bản ra edge, không cần origin.",
      source: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "Pull CDN", "Push CDN"],
    rows: [
      {
        cells: ["Nội dung tới edge khi nào", "Khi có request đầu tiên mà edge miss.", "Khi bạn upload, trước mọi request."],
        why: "Pull: edge kéo từ origin, trả byte đầu cho user ngay khi nhận và lưu cho lần sau (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html). Push: KeyCDN cho upload lên storage cluster qua FTP(S) hoặc rsync qua SSH (https://www.keycdn.com/support/zones).",
      },
      {
        cells: ["Cần origin", "Có, origin phải sống để phục vụ miss.", "Không, storage của CDN là nơi gốc."],
        why: "Vultr ghi rõ push zone không dựa vào origin server (https://docs.vultr.com/support/products/network/cdn/when-should-i-use-a-vultr-cdn-push-zone-instead-of-a-pull-zone).",
      },
      {
        cells: ["Cập nhật nội dung", "Sửa ở origin, chờ TTL hoặc đổi URL.", "Upload lại file hoặc file tên mới."],
        why: "Pull dựa vào TTL và invalidation. Xem CDN: cache key, purge, poisoning. Suy luận: push không có TTL tự làm mới từ origin, nên nơi upload là nơi quyết định bản nào đang phục vụ.",
      },
      {
        cells: ["Hợp với", "Web, ảnh, JS/CSS, nội dung do user tạo.", "Bản cài, video, game asset cỡ lớn."],
        why: "Vultr khuyên push cho file tĩnh lớn, thường trên 100 MB, ít đổi (https://docs.vultr.com/support/products/network/cdn/when-should-i-use-a-vultr-cdn-push-zone-instead-of-a-pull-zone). KeyCDN khuyên push cho file trên 10 MB và bắt buộc trên 100 MB vì pull zone không cache file lớn hơn 100 MB (https://www.keycdn.com/support/zones).",
      },
    ],
  },
  sections: [
    {
      title: "Request không đi qua tầng cache",
      intro: "CloudFront có hai tầng: POP gần user và regional edge cache lớn hơn ở giữa. Một số request bỏ qua tầng giữa hoặc không được cache.",
      table: {
        head: ["Loại request", "CloudFront làm gì"],
        rows: [
          {
            cells: ["`GET`, `HEAD`", "Được cache theo TTL và header."],
            why: "AWS nói luôn cache response `GET`, `HEAD`, nhưng minimum TTL và header vẫn quyết định thời gian giữ. `OPTIONS` cache được nếu bật; các method khác không bao giờ được cache (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#RequestCustomHTTPMethods).",
          },
          {
            cells: ["`PUT`, `POST`, `PATCH`, `OPTIONS`, `DELETE`", "Đi thẳng từ POP về origin, bỏ qua regional edge cache."],
            why: "AWS gọi đây là proxy HTTP method (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html). Bật mọi method để nhận `POST` thì origin cũng nhận `DELETE`, nên origin phải tự chặn method không muốn.",
          },
          {
            cells: ["Request động, xác định lúc nhận request", "Đi thẳng về origin, không qua regional edge cache."],
            why: "Suy luận: regional edge cache chỉ có ích với nội dung cache được. AWS nói tầng này giúp nhất nội dung mất dần độ phổ biến như ảnh do user tạo (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html).",
          },
          {
            cells: ["Origin là S3 cùng region với regional edge cache", "POP bỏ qua tầng giữa, gọi thẳng S3."],
            why: "AWS ghi hành vi này trong ghi chú về regional edge cache (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html). Suy luận: tầng giữa không rút ngắn đường khi nó nằm cạnh origin. Xem CDN: cache key, purge, poisoning.",
          },
        ],
      },
    },
    {
      title: "Vì sao API động vẫn đáng đi qua CDN",
      points: [
        {
          t: "**Giữ kết nối tới origin** — edge dùng lại TCP và TLS cho request kế tiếp thay vì bắt tay lại.",
          why: "CloudFront cố giữ kết nối tới origin vài giây sau mỗi response; keep-alive timeout chỉnh được từ 1 tới 300 giây (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#request-custom-persistent-connections, https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cloudfront-limits.html). Suy luận: user ở xa chỉ bắt tay với edge gần, đoạn edge tới origin dùng kết nối có sẵn.",
        },
        {
          t: "**Rút ngắn connection timeout** khi có origin dự phòng: mặc định CloudFront chờ tới 30 giây mới chuyển.",
          why: "Mặc định là 3 lần thử kết nối, mỗi lần 10 giây, trước khi sang origin phụ trong origin group hoặc trả lỗi (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#custom-origin-timeout-attempts). `POST`, `PUT` hết response timeout thì CloudFront không thử lại, client phải tự gửi lại.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**File rất lớn chia theo range**: CloudFront cache tối đa 50 GB mỗi response.",
      why: "Object lớn hơn thì client gửi range request, mỗi phần ≤ 50 GB được cache riêng (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#ResponseCustomMaxFileSize).",
    },
    {
      t: "**Kiểu lai phổ biến**: upload file vào object store, rồi để pull CDN kéo từ đó.",
      why: "Suy luận: object store như S3 làm origin bền, còn CDN vẫn chạy kiểu pull với TTL và invalidation. CloudFront liệt kê S3 bucket là một loại origin (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html). Xem Blob Storage.",
    },
  ],
  tips: [
    "Thiết kế có CDN: nói rõ pull hay push, origin là gì, và request nào bỏ qua cache để đi thẳng về origin.",
  ],
  cards: [
    ["Pull CDN khác push CDN thế nào?", "Pull: edge miss thì tự kéo từ origin. Push: bạn upload file lên storage của CDN trước, không cần origin."],
    ["Vì sao file cài đặt lớn hợp push CDN hơn pull?", "Push đưa file ra edge trước giờ phát hành nên không có loạt miss dồn về origin; KeyCDN còn không cache file trên 100 MB ở pull zone."],
    ["CloudFront có cache response của `POST` không?", "Không. Chỉ `GET`, `HEAD` và `OPTIONS` (khi bật) được cache; `POST` đi thẳng từ POP về origin."],
  ],
});
