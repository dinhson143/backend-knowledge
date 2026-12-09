BK.topic({
  id: "cdn-cache-ops",
  track: "sd",
  section: "sd-tech",
  title: "CDN: cache key, purge, poisoning",
  goal: "Tăng hit ratio, làm mới nội dung đúng cách và chặn cache poisoning trên CDN",
  needs: ["lb-gateway-cdn", "caching", "net-http-caching"],
  tldr: {
    t: "**Cache key** quyết định hit ratio và an toàn. Làm mới bằng **versioned URL**, invalidation chỉ là phương án phụ. Input ngoài key mà đổi response là cửa cho **cache poisoning**.",
    why: "Thêm header, cookie, query vào key là chia nhỏ cache; bỏ ra khỏi key mà origin vẫn đọc thì một request độc làm hỏng bản dùng chung (https://portswigger.net/web-security/web-cache-poisoning). Invalidation không chạm tới browser và proxy giữa đường (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html).",
  },
  story: {
    problem: "Thêm cookie vào cache key làm hit ratio rơi, còn bỏ header ra khỏi key thì một request độc bị cache phát cho mọi user.",
    idea: "Key chỉ chứa thứ làm đổi response, origin không đọc input ngoài key, nội dung mới đi bằng URL mới.",
    tradeoff: "Phải đồng bộ cấu hình CDN với code origin, và mỗi lớp cache thêm một chỗ giữ bản cũ.",
  },
  diagrams: [
    {
      src: "content/svg/cdn-cache-ops-miss-path.svg",
      caption: "Ba request trùng key được gộp ở edge, đi qua regional edge cache và origin shield tới origin; dưới là ví dụ cache poisoning qua header ngoài key.",
      source: "https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html",
    },
  ],
  sections: [
    {
      title: "Request miss đi qua CDN",
      flow: true,
      points: [
        {
          t: "**Edge tính cache key** từ URL cộng header, cookie, query được cấu hình.",
          why: "CloudFront đưa giá trị nằm trong cache key sang origin tự động; muốn gửi thêm cho origin mà không vào key thì dùng origin request policy (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cache-key-understand-cache-policy.html). Ít giá trị trong key thì hit ratio cao hơn.",
        },
        {
          t: "**Request trùng key bị gộp**: chỉ request đầu đi tiếp, các request sau chờ chung kết quả.",
          why: "CloudFront gọi đây là request collapsing và chỉ gộp các request cùng cache key (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#request-custom-traffic-spikes). Key chứa cookie phiên thì mỗi user một key, nên hot object hết hạn vẫn dồn hết về origin.",
        },
        {
          t: "**Regional edge cache** hỏi tiếp; miss nữa thì đi về origin.",
          why: "Lớp giữa này gom request của các edge gần nhau (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html). User trải nhiều vùng thì mỗi regional cache vẫn tự gọi origin một lần cho cùng object.",
        },
        {
          t: "**Origin shield**, khi bật, là lớp cache cuối cùng trước origin.",
          why: "Request từ regional cache ở vùng khác đi qua shield; regional cache cùng vùng với shield thì bỏ qua nó. Request chưa có trong shield được gộp với nhau, có khi chỉ còn một request tới origin. AWS nói shield hợp với user nhiều vùng, origin xử lý ảnh hoặc video tại chỗ, origin on-premises; không hợp nội dung động hoặc ít người đọc (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/origin-shield.html).",
        },
        {
          t: "**Origin trả response**, CDN lưu theo header và TTL của cache policy.",
          why: "CloudFront lấy `s-maxage` hoặc `max-age` nhưng kẹp trong khoảng minimum và maximum TTL; không có header thì dùng default TTL, mặc định 24 giờ khi không dùng cache policy (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html). Thiếu `Content-Length` mà kết nối đứt thì có thể lưu object chưa đầy đủ (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/RequestAndResponseBehaviorCustomOrigin.html#ResponseCustomDroppedTCPConnections).",
        },
      ],
    },
    {
      title: "Cách làm mới nội dung",
      table: {
        head: ["Cách", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["Versioned URL", "Đổi tên file theo hash hoặc version, HTML trỏ tên mới", "Mặc định cho JS, CSS, ảnh"],
            why: "AWS khuyên dùng versioning khi cập nhật thường xuyên: kiểm soát được cả bản trong browser và proxy công ty, rollback chỉ là trỏ lại tên cũ (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html).",
          },
          {
            cells: ["Invalidation theo path", "Xoá object ở edge, request sau về origin", "URL cố định phải đổi gấp"],
            why: "Chỉ xoá trong CDN; user đã có bản trong browser hoặc proxy giữa đường vẫn thấy bản cũ tới khi hết hạn (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Invalidation.html).",
          },
          {
            cells: ["Invalidation theo tag", "Origin gắn tag vào response, xoá mọi object mang tag", "Một bản ghi đổi làm nhiều trang đổi"],
            why: "CloudFront đọc tag từ header do bạn cấu hình, tối đa 50 tag mỗi object, invalidate bằng path có tiền tố `#` (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/invalidation-by-tags.html). Fastly gọi cơ chế tương tự là surrogate key (https://www.fastly.com/documentation/guides/concepts/cache/purging/).",
          },
          {
            cells: ["Soft purge (Fastly)","Đánh dấu stale thay vì xoá, vẫn trả bản cũ khi tải lại", "Purge hàng loạt mà origin yếu"],
            why: "Hard purge buộc mọi request kế tiếp về origin; soft purge giữ bản cũ để phục vụ trong lúc tải lại, kể cả khi origin đang sập (https://www.fastly.com/documentation/guides/concepts/cache/purging/).",
          },
        ],
      },
    },
    {
      title: "Cache poisoning và cache deception",
      table: {
        head: ["Tấn công", "Cơ chế", "Chặn"],
        rows: [
          {
            cells: ["Web cache poisoning", "Input ngoài key làm đổi response; bản độc được lưu cho mọi user", "Origin không đọc input ngoài key, hoặc đưa nó vào key"],
            why: "Ví dụ của James Kettle (2018): header `X-Forwarded-Host` được chèn vào thẻ `meta`, CDN lưu bản có script cho người xem sau (https://portswigger.net/research/practical-web-cache-poisoning). PortSwigger khuyên tắt header không dùng và không nhận GET có body (https://portswigger.net/web-security/web-cache-poisoning).",
          },
          {
            cells: ["Web cache deception", "URL như `/profile/x.css`: origin trả trang cá nhân, CDN tưởng file tĩnh nên lưu", "`no-store, private` cho response động, rule cache khớp `Content-Type`"],
            why: "Gốc rễ là cache và origin hiểu path khác nhau, kể cả ký tự phân tách như `;` trong Spring (https://portswigger.net/web-security/web-cache-deception). Cloudflare Cache Deception Armor không lưu khi đuôi URL lệch `Content-Type` (https://developers.cloudflare.com/cache/cache-security/cache-deception-armor/).",
          },
        ],
      },
    },
    {
      title: "Cấu hình CDN đè header của origin",
      points: [
        {
          t: "**Minimum TTL lớn hơn 0** làm CloudFront vẫn cache response có `no-store`, `no-cache`, `private`.",
          why: "Cache policy thắng header origin ở điểm này (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/cache-key-understand-cache-policy.html). Behavior nào phục vụ API có dữ liệu riêng thì đặt minimum TTL bằng 0.",
        },
        {
          t: "**CloudFront bỏ qua `Cache-Control` trong request của viewer**, nên client không ép bỏ qua cache được.",
          why: "Header `Cache-Control` hay `Pragma` trong GET từ viewer không làm CloudFront quay về origin (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/Expiration.html). Muốn bản mới thì đổi URL hoặc invalidate.",
        },
        {
          t: "**Lỗi cũng bị cache**: 404 và 5xx được giữ tối thiểu 10 giây mặc định.",
          why: "Error caching minimum TTL mặc định 10 giây; origin gửi `max-age` dài trên trang lỗi thì lỗi nằm lâu hơn (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HTTPStatusCodes.html). Object đã có trong cache mà origin trả 5xx thì CloudFront tiếp tục trả bản cũ.",
        },
      ],
    },
  ],
  tips: [
    "Thiết kế có CDN: nói cache key gồm gì, TTL ở edge và browser, làm mới bằng versioned URL, origin shield khi nhiều vùng.",
    "Thêm một header vào cache key hay bỏ ra: hỏi origin có đọc header đó để dựng response không.",
  ],
  cards: [
    ["Vì sao ưu tiên versioned URL hơn invalidation?", "Invalidation chỉ xoá trong CDN; browser và proxy vẫn giữ bản cũ. URL mới thì mọi lớp cache đều miss."],
    ["Web cache poisoning xảy ra khi nào?", "Origin dùng input không nằm trong cache key để dựng response, và CDN lưu response đó cho mọi user."],
    ["Origin shield giúp gì?", "Thêm một lớp cache chung trước origin, gộp request từ mọi vùng nên origin nhận ít request trùng."],
  ],
  related: ["stampede"],
});
