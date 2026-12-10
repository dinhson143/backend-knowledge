BK.topic({
  id: "cache-warming-refresh",
  track: "sd",
  section: "sd-tech",
  title: "Cache warming & refresh-ahead",
  goal: "Nạp cache trước khi có traffic, làm mới key nóng trước hạn, chọn CDN push hay pull",
  needs: ["caching", "dist-cache", "cdn-cache-ops"],
  tldr: {
    t: "Cache-aside và write-through chỉ nạp key khi có đọc hoặc ghi, nên cache mới luôn rỗng. **Warming** nạp key nóng trước khi nhận traffic; **refresh-ahead** nạp lại key đang được đọc trước khi hết hạn.",
    why: "AWS nêu nhược điểm của write-through: node mới, do thay node lỗi hay scale out, thiếu dữ liệu tới khi key được ghi lại (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html). Refresh-ahead giữ key nóng luôn mới, nên request không phải chờ đọc chậm từ nguồn khi key hết hạn (https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html).",
  },
  story: {
    problem: "Deploy cụm cache mới hoặc key nóng hết hạn, mọi request miss cùng lúc dồn xuống DB.",
    idea: "Nạp sẵn key nóng trước khi chuyển traffic, và làm mới key đang được đọc ở nền trước khi nó hết hạn.",
    tradeoff: "Đoán sai key nào nóng thì tốn RAM và gửi request thừa xuống DB.",
  },
  diagrams: [
    {
      src: "content/svg/cache-warming-refresh-timeline.svg",
      caption: "Dòng thời gian một key với TTL 60 giây và factor 0,5: đọc trong cửa sổ cuối trả bản cũ và nạp nền; bên dưới là làm nóng cụm cache mới trước khi nhận traffic.",
      source: "https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html",
    },
  ],
  table: {
    head: ["Cách nạp", "Nạp khi", "Giải quyết", "Nhược"],
    rows: [
      {
        cells: ["Cache-aside", "Lần đọc đầu bị miss", "Chỉ cache thứ được đọc thật", "Mỗi miss tốn ba lượt: hỏi cache, đọc DB, ghi cache"],
        why: "AWS gọi cách này là lazy loading và kể ba lượt đi lại của mỗi miss (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html). Xem Caching.",
      },
      {
        cells: ["Write-through", "Mỗi lần ghi DB", "Key vừa ghi luôn mới", "Node mới rỗng; key ghi mà không ai đọc tốn RAM"],
        why: "AWS gọi phần key ghi mà không ai đọc là cache churn và khuyên thêm TTL để giới hạn (https://docs.aws.amazon.com/AmazonElastiCache/latest/dg/Strategies.html).",
      },
      {
        cells: ["Warming", "Trước khi cache nhận traffic", "Cache mới không bắt đầu từ rỗng", "Cần nguồn để nạp: bản sao cụm cũ hoặc danh sách key nóng"],
        why: "Netflix dùng cachemover để dump toàn bộ key-value của một memcached đang chạy ra file khi bảo trì hoặc scale cụm EVCache; phần nạp file vào process khác vẫn đang được viết (https://github.com/Netflix/cachemover).",
      },
      {
        cells: ["Refresh-ahead", "Key được đọc khi sắp hết hạn", "Key nóng không bao giờ miss vì hết hạn", "Key nạp lại mà không được đọc nữa là request thừa"],
        why: "Oracle Coherence nói refresh-ahead chỉ giảm latency khi đoán đúng key sẽ được đọc; đoán sai càng nhiều thì càng nhiều request thừa xuống DB (https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html).",
      },
    ],
  },
  sections: [
    {
      title: "Refresh-ahead với một key",
      intro: "Ví dụ của Oracle Coherence: TTL 60 giây, refresh-ahead factor 0,5.",
      flow: true,
      points: [
        {
          t: "**Đọc trước nửa TTL**: trả bản trong cache, không làm gì thêm.",
          why: "Key dưới 30 giây tuổi còn xa hạn, nên không cần nạp lại (https://docs.oracle.com/en/middleware/standalone/coherence/14.1.1.2206/develop-applications/caching-data-sources.html).",
        },
        {
          t: "**Đọc trong cửa sổ cuối**: trả bản cũ ngay, lên lịch nạp lại ở nền.",
          why: "Key từ 30 tới 60 giây tuổi được trả ngay và một lần nạp bất đồng bộ được lên lịch. Request không chờ lần nạp đó.",
        },
        {
          t: "**Nạp xong thì ghi đè** bản trong cache, lần đọc sau thấy bản mới.",
          why: "Với `refreshAfterWrite` của Caffeine, bản cũ vẫn được trả trong lúc nạp; nạp lỗi thì Caffeine giữ bản cũ và ghi log exception (https://github.com/ben-manes/caffeine/wiki/Refresh).",
        },
        {
          t: "**Không ai đọc thì key hết hạn**; lần đọc sau hạn phải nạp đồng bộ.",
          why: "Refresh-ahead chỉ chạy khi có đọc, không có timer quét mọi key. Caffeine ghép `refreshAfterWrite` với `expireAfterWrite` để key không ai hỏi vẫn hết hạn (https://github.com/ben-manes/caffeine/wiki/Refresh).",
        },
      ],
    },
    {
      title: "Làm mới sớm ngẫu nhiên (XFetch)",
      intro: "Không cần job nền hay lock: mỗi request tự quyết định ngẫu nhiên có nạp lại key trước hạn không (probabilistic early expiration). XFetch làm theo ba bước.",
      flow: true,
      points: [
        {
          t: "**Đọc value kèm Δ và hạn**: cùng với value, cache lưu thời gian lần tính lại trước đó tốn (Δ) và thời điểm key hết hạn.",
          why: "Cần biết Δ vì số request cùng thấy miss phụ thuộc cả tốc độ đọc lẫn thời gian tính lại. Bài báo XFetch của Vattani, Chierichetti và Lowenstein (VLDB 2015) lấy ví dụ: key được đọc 10 lần mỗi giây và tính lại mất 3 giây, thì sẽ có 30 request cùng tính lại (https://www.vldb.org/pvldb/vol8/p886-vattani.pdf).",
        },
        {
          t: "**Quyết định ngẫu nhiên**: request nạp lại khi `now − Δ·β·ln(rand()) ≥ expiry`, nên càng gần hạn thì xác suất nạp lại càng cao.",
          why: "`rand()` nằm trong khoảng (0, 1) nên `−ln(rand())` là một số dương ngẫu nhiên theo phân phối mũ (exponential distribution). Mỗi request coi như mình đang ở một thời điểm trong tương lai, cách hiện tại trung bình Δ·β; nếu lúc đó key đã hết hạn thì nạp lại. β mặc định là 1; tăng β thì ít request cùng tính lại hơn, đổi lại key được làm mới sớm hơn (https://www.vldb.org/pvldb/vol8/p886-vattani.pdf).",
        },
        {
          t: "**Request được chọn thì tính lại và ghi Δ mới**; các request khác vẫn đọc bản cũ còn hạn.",
          why: "Bài báo chứng minh phân phối mũ là tối ưu và β không cần chỉnh theo tốc độ request, nên dùng mặc định là đủ. Vì không có lock, request đang giữ lock mà lỗi giữa chừng cũng không làm key kẹt tới khi lock hết hạn; đổi lại thỉnh thoảng vẫn có vài request cùng tính lại (https://www.vldb.org/pvldb/vol8/p886-vattani.pdf). Muốn chắc chắn chỉ một request nạp lại thì dùng single flight (gộp các request cùng key vào một lần nạp), xem Caching.",
        },
      ],
    },
    {
      title: "Làm nóng trước khi nhận traffic",
      points: [
        {
          t: "**Chép từ cụm đang chạy** sang cụm mới trước khi chuyển traffic.",
          why: "cachemover của Netflix dump dữ liệu từ memcached đang chạy ra đĩa, có thể đẩy lên S3 và báo qua SQS (https://github.com/Netflix/cachemover). Không cần đoán key nào nóng vì chép cả bản sao.",
        },
        {
          t: "**Nạp danh sách key nóng** từ DB hoặc log truy cập trước khi mở cổng.",
          why: "Danh sách lấy từ số liệu truy cập gần đây. Nạp qua cùng hàm đọc DB để giá trị trong cache có định dạng giống lúc chạy thật.",
        },
        {
          t: "**Tăng traffic dần** cho instance mới bằng slow start của load balancer.",
          why: "ALB tăng tuyến tính số request gửi tới target mới trong thời gian slow start, để target kịp làm nóng (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#slow-start-mode). Xem LB Health Check & Outlier Detection.",
        },
      ],
    },
    {
      title: "CDN push hay pull",
      table: {
        head: ["Mô hình", "Nội dung tới edge thế nào", "Hợp khi"],
        rows: [
          {
            cells: ["Pull (origin pull)", "Edge miss thì kéo từ origin server của bạn rồi cache", "Mặc định cho web, nội dung đổi thường xuyên"],
            why: "CloudFront miss thì chuyển request về origin, nhận byte đầu là trả cho user và cache cho lần sau (https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html). Request đầu ở mỗi edge vẫn chậm.",
          },
          {
            cells: ["Push (upload lên storage của CDN)", "Bạn upload file trước; edge kéo từ storage đó", "File lớn, ít đổi, không muốn giữ origin riêng"],
            why: "Bunny Storage nhận file qua HTTP API, FTP hoặc S3, rồi nối với pull zone để phát qua CDN (https://bunny.net/docs/storage/quickstart). Akamai NetStorage làm origin theo cách tương tự (https://techdocs.akamai.com/property-mgr/docs/the-netstorage-origin-server). Với Bunny, pull zone vẫn kéo file từ storage khi miss, chỉ là không chạm server của bạn.",
          },
          {
            cells: ["Prefetch", "Gọi API để CDN kéo file vào cache trước khi user hỏi", "Phát hành file lớn đã biết trước giờ"],
            why: "Gcore cho prefetch tối đa 100 path mỗi request, một request mỗi phút cho mỗi resource, và khuyên dùng cho file từ 200 MB tới 5 GB (https://docs.gcore.com/api-reference/cdn/tools/prefetch-content.md). Không phải CDN nào cũng có API này.",
          },
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"deploy cụm cache mới thì sao\": nêu warming, request coalescing và slow start, không chỉ nói \"cache sẽ tự đầy\".",
    { t: "Refresh-ahead và `stale-while-revalidate` cùng ý: trả bản cũ, làm mới ở nền.", why: "Một cái ở cache của ứng dụng, một cái ở HTTP cache. Xem HTTP Caching: freshness, Vary, stale." },
  ],
  cards: [
    ["Refresh-ahead khác write-through thế nào?", "Write-through cập nhật cache khi ghi DB. Refresh-ahead nạp lại key khi nó được đọc lúc sắp hết hạn, kể cả khi DB không đổi."],
    ["Vì sao refresh-ahead có thể làm DB nặng hơn?", "Mỗi key được đọc gần hạn đều bị nạp lại. Key nạp lại mà không ai đọc nữa là request thừa xuống DB."],
    ["Upload file lên storage của CDN (nối với pull zone) có hết miss lần đầu ở edge không?", "Không. File nằm sẵn trên storage, nhưng edge vẫn kéo từ storage khi miss; muốn có sẵn ở edge thì cần prefetch."],
  ],
});
