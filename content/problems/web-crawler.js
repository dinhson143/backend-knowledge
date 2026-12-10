BK.problem({
  id: "web-crawler",
  level: 2,
  title: "Web Crawler",
  hi: "web-crawler",
  summary: "Crawl 10 tỷ trang trong 5 ngày, lịch sự với từng domain, không mất tiến độ khi máy chết.",
  topics: ["queue", "bigdata-ds", "blob", "rate-limiting", "resilience"],
  fr: [
    "Crawl bắt đầu từ danh sách seed URL",
    "Lấy HTML, trích text và link mới",
    "Lưu text để huấn luyện / index",
  ],
  nfr: [
    {
      t: "10B trang trong 5 ngày (~23k trang/s)",
      why: "Một máy không kéo nổi ~4,6GB/s HTML, nên hàng trăm crawler chạy song song và lấy URL từ một frontier chung. Số máy tính theo băng thông mạng, không theo CPU.",
    },
    {
      t: "**Politeness**: tôn trọng robots.txt, rate limit theo domain",
      why: "Hàng trăm crawler cùng bắn vào một site có thể làm sập site đó và khiến IP của crawler bị chặn. Vì vậy mỗi lần tải phải qua robots.txt và giới hạn tốc độ của domain trước.",
    },
    {
      t: "Fault tolerant: worker chết không mất URL",
      why: "Hàng trăm worker chạy năm ngày thì chắc chắn có máy chết. Frontier phải lưu bền, worker chỉ ack (xác nhận để queue xoá) URL sau khi xử lý xong, URL lỗi được thử lại rồi chuyển sang DLQ (hàng đợi chứa message lỗi mãi).",
    },
    {
      t: "Không crawl trùng URL / trùng nội dung",
      why: "Nhiều URL trỏ về cùng nội dung (khác tham số, trang mirror), crawl trùng tốn băng thông và làm bẩn dữ liệu. Bloom filter lọc URL đã thấy, hash nội dung bắt trang trùng ở URL khác.",
    },
  ],
  capacity: "23k trang/s × ~200KB HTML ≈ 4,6GB/s băng thông → hàng trăm máy crawl; giới hạn là mạng, không phải CPU.",
  entities: ["URL (frontier item)", "Domain metadata (robots, lastCrawl)", "Page (raw HTML, text)"],
  api: [
    "Input: seed URLs → Output: text trong S3",
    "Data flow: frontier → fetch → lưu raw → parse → link mới → frontier",
  ],
  hldWhy: [
    "**URL Frontier** là queue bền: URL không mất khi worker chết và 10B URL không nằm trong RAM.",
    "**Crawler** (giới hạn bởi mạng) tách khỏi **Parser** (giới hạn bởi CPU) để scale riêng.",
    "**S3** giữ raw HTML để parse lại không phải crawl lại.",
    "**Domain + URL DB** phục vụ politeness và dedupe.",
  ],
  hld: {
    id: "hld-web-crawler",
    title: "HLD — Web Crawler",
    h: 340,
    scenario: "Pipeline 2 stage: Crawler fetch và lưu raw HTML; Parser trích text, đẩy link mới về frontier.",
    context: "Crawler kiểm robots.txt và rate limit theo domain trước khi fetch, lưu raw lên S3; Parser lọc link đã thấy rồi đẩy link mới về frontier. Để ý S3 đã lưu gì và số URL \"seen\" dưới Domain + URL DB.",
    nodes: [
      { id: "frontier", x: 90, y: 170, label: "URL Frontier", s: "SQS / Kafka" },
      { id: "crawler", x: 300, y: 80, label: "Crawler" },
      { id: "parser", x: 300, y: 270, label: "Parser workers", w: 150 },
      { id: "web", x: 530, y: 50, label: "Internet" },
      { id: "meta", x: 530, y: 170, label: "Domain + URL DB", w: 160, s: "robots · lastCrawl · seen" },
      { id: "s3", x: 700, y: 270, label: "S3", s: "—" },
    ],
    links: [
      ["frontier", "crawler"],
      ["crawler", "parser"],
      ["crawler", "web"],
      ["crawler", "meta"],
      ["crawler", "s3"],
      ["parser", "s3"],
      ["parser", "meta"],
      ["parser", "frontier"],
    ],
    variants: [
      {
        name: "Crawl 1 trang",
        steps: [
          {
            note: "Crawler lấy URL từ **frontier**.",
            msgs: [["frontier", "crawler", "vnexpress.net/a"]],
            detail: "SQS không xoá message khi giao mà chỉ **ẩn** nó trong visibility timeout (mặc định 30s). Crawler ack bằng `DeleteMessage` sau khi xử lý xong, nên chết giữa chừng thì URL hiện lại chứ không mất (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
          },
          {
            note: "Kiểm tra **robots.txt** và rate limit của domain (ví dụ 1 req/s).",
            msgs: [["crawler", "meta", "robots + lastCrawl"], ["meta", "crawler", "allowed · 2s trước", "ok"]],
            detail: "robots.txt (đã cache) cho path `/a`, lần crawl cuối 2s trước nên đủ giới hạn 1 req/s. Thiếu **politeness** thì hàng trăm crawler cùng bắn một site, vô tình DDoS và bị chặn IP.",
          },
          {
            note: "Fetch và lưu **raw HTML** lên S3 trước khi parse, để parse lại không phải fetch lại.",
            msgs: [
              ["crawler", "web", "GET /a"],
              ["web", "crawler", "200 HTML", "ok"],
              ["crawler", "s3", "raw/a.html", "ok"],
            ],
            set: { s3: "raw: 1 trang" },
            detail: "Fetch đắt nhất nên cache DNS theo TTL của bản ghi, khỏi tra lại mỗi trang (https://www.rfc-editor.org/rfc/rfc1035#section-3.2.1); sửa bug parser thì parse lại từ S3. Crawler cũng cập nhật `lastCrawl` của domain.",
          },
          {
            note: "Đẩy job parse sang stage 2.",
            msgs: [["crawler", "parser", "parse job"]],
            detail: "Message chỉ mang **tham chiếu** S3 nên queue nhẹ. Crawler ack URL rồi rảnh ngay, không bị chặn bởi tốc độ parse.",
          },
          {
            note: "Parser trích text + link, lọc link **đã thấy** (Bloom filter), đưa link mới vào frontier.",
            msgs: [
              ["parser", "s3", "text/a.txt", "ok"],
              ["parser", "meta", "seen? ×42 link"],
              ["meta", "parser", "31 link mới", "ok"],
              ["parser", "frontier", "enqueue 31", "ok"],
            ],
            set: { meta: "seen +31", s3: "raw + text" },
            lesson: "Tách fetch và parse thành 2 stage có queue riêng: scale và retry độc lập.",
            detail: "42 link được **chuẩn hoá** (scheme, host chữ thường, bỏ `.` và `..`) rồi qua **Bloom filter**, còn 31 link mới (https://www.rfc-editor.org/rfc/rfc3986#section-6). Bloom filter có thể báo nhầm \"đã thấy\" (false positive, ~1%) nên sót một ít URL, nhưng không bao giờ báo nhầm \"chưa thấy\" nên không crawl trùng.",
          },
        ],
      },
      {
        name: "Domain đang bị giới hạn",
        steps: [
          {
            note: "URL cùng domain vừa crawl 0,3s trước.",
            msgs: [
              ["frontier", "crawler", "vnexpress.net/b"],
              ["crawler", "meta", "lastCrawl?"],
              ["meta", "crawler", "0,3s trước", "err"],
            ],
            detail: "Chưa đủ 1s nên fetch bây giờ là vi phạm politeness. Rất hay gặp vì một trang có hàng chục link cùng domain.",
          },
          {
            note: "Không fetch: **đưa lại vào queue có delay** thay vì để worker ngồi chờ.",
            msgs: [["crawler", "frontier", "re-enqueue · delay 1s", "warn"]],
            lesson: "Politeness là robots.txt + rate limit theo domain (bảng lastCrawl) + delay queue.",
            detail: "Message gửi lại kèm `DelaySeconds` (tối đa 15 phút) thay vì worker gọi `sleep`, nên worker chuyển sang domain khác và throughput không giảm (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-message-timers.html). Thiết kế chuẩn hơn chia frontier thành queue theo domain, cùng ý: URL chờ trong queue, không chờ trong worker.",
          },
        ],
      },
      {
        name: "Worker chết giữa chừng",
        steps: [
          {
            note: "Crawler nhận URL rồi crash trước khi ack.",
            msgs: [["frontier", "crawler", "vnexpress.net/c"]],
            set: { crawler: "crash" },
            bad: ["crawler"],
            detail: "Chưa ack nên SQS chưa xoá message, chỉ đang ẩn. Crawler không giữ trạng thái gì khác nên không mất tiến độ.",
          },
          {
            note: "Hết **visibility timeout**, message hiện lại cho worker khác.",
            set: { crawler: "worker mới" },
            msgs: [["frontier", "crawler", "vnexpress.net/c (lần 2)", "warn"]],
            detail: "**At-least-once**: URL có thể xử lý hai lần, nên ghi S3 cùng key và đánh dấu seen phải idempotent. Timeout (ví dụ 30–60s) phải dài hơn thời gian crawl bình thường.",
          },
          {
            note: "Lỗi lặp lại quá 3 lần (trang luôn timeout) thì chuyển sang DLQ.",
            msgs: [["crawler", "frontier", "fail ×3 → DLQ", "err"]],
            lesson: "Queue có ack + retry + DLQ cho fault tolerance mà không cần tự viết checkpoint.",
            detail: "`maxReceiveCount = 3` chuyển message sang **DLQ** thay vì xoay vòng mãi. DLQ có alert để người vận hành quyết định bỏ hay đẩy lại.",
          },
        ],
      },
    ],
  },
  diagrams: [
    {
      src: "content/svg/bigdata-ds-bloom-filter.svg",
      caption: "Bloom filter: một bit bằng 0 là URL chắc chắn mới, báo \"có thể đã thấy\" thì đôi khi nhầm và bỏ sót ít URL.",
      source: "https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/",
    },
  ],
  deep: [
    {
      q: "Không mất tiến độ khi worker chết?",
      bad: "Frontier nằm trong RAM của crawler.",
      good: "Frontier là Kafka, consumer commit offset sau khi xử lý xong.",
      great: "Queue ack từng message (SQS visibility timeout), retry có backoff và DLQ.",
      why: {
        bad: "Crawler crash là mất mọi URL đang chờ và phải crawl lại từ đầu. Frontier của 10B URL cũng không vừa RAM một máy.",
        good: "Kafka lưu URL trên đĩa, nên worker chết thì worker khác đọc lại từ offset chưa commit. Nhưng offset là một con trỏ cho cả partition: một URL chậm hay lỗi chặn mọi URL sau nó. Kafka cũng không có sẵn retry trì hoãn cho từng URL.",
        great: "Mỗi message có visibility timeout riêng: worker chết thì chỉ URL đó hiện lại, URL khác vẫn chạy tiếp. Retry có backoff (chờ lâu dần giữa các lần thử) tránh dồn vào site đang lỗi. DLQ gom URL lỗi quá 3 lần để người vận hành xem, thay vì xoay vòng mãi.",
      },
    },
    {
      q: "Lịch sự với website?",
      bad: "Crawl hết tốc độ, không đọc robots.txt.",
      good: "Đọc và tuân thủ robots.txt.",
      great: "Cache robots.txt, rate limit theo domain, requeue có delay + jitter.",
      why: {
        bad: "Hàng trăm crawler cùng gửi tới một domain chẳng khác gì DDoS, site sập hoặc chặn IP. Crawler còn vào cả vùng chủ site đã cấm.",
        good: "Crawler tránh được vùng cấm và có thể đọc `Crawl-delay` (mở rộng không chuẩn, RFC 9309 không định nghĩa). Nhưng mỗi crawler tự giữ nhịp riêng nên hàng trăm máy cộng lại vẫn vượt giới hạn. Tải lại robots.txt trước mỗi trang cũng tốn một request thừa.",
        great: "`lastCrawl` hoặc token bucket nằm trong Redis dùng chung, nên mọi crawler cùng tôn trọng một giới hạn cho mỗi domain. URL chưa tới lượt quay lại queue có delay cộng jitter (độ lệch ngẫu nhiên để các lần thử không dồn cùng lúc), worker đi lấy domain khác. Xem Rate Limiting.",
      },
    },
    {
      q: "Không crawl trùng URL và trùng nội dung?",
      bad: "Không kiểm tra.",
      good: "Bảng URL có unique index.",
      great: "Chuẩn hoá URL, Bloom filter, hash nội dung và giới hạn độ sâu.",
      why: {
        bad: "Cùng một URL bị crawl lại mỗi khi gặp link tới nó, tốn băng thông. Hai trang link qua lại còn khiến crawler lặp vô hạn.",
        good: "Unique index chặn đúng URL trùng chính xác. Nhưng 23k trang/s, mỗi trang ~40 link, là gần một triệu lookup DB mỗi giây. Nó cũng không bắt được biến thể của cùng URL hay nội dung trùng ở URL khác.",
        great: "Chuẩn hoá URL trước khi tra để các biến thể thành một. Bloom filter cho 10B URL tốn ~12GB RAM (~9,6 bit/URL với 1% false positive), tra trong RAM thay vì DB. Hash nội dung bắt trang trùng, giới hạn độ sâu chặn trap kiểu calendar vô hạn.",
      },
    },
  ],
  sims: ["queue"],
  tiers: [
    {
      title: "Crawl một trang đúng",
      angle: "Thiết kế tối thiểu: vòng lặp lấy URL, fetch, parse, thêm link mới.",
      points: [
        "Vòng lặp: lấy URL từ frontier, fetch HTML, lưu raw, trích text và link, đưa link mới về frontier.",
        "Kiểm robots.txt trước khi fetch; chuẩn hoá URL rồi mới tra trùng.",
        "Frontier là queue bền, ack sau khi xử lý xong để crash không mất URL.",
      ],
    },
    {
      title: "Hàng chục nghìn trang mỗi giây",
      angle: "Từ đúng sang nhanh: giới hạn là mạng và politeness theo domain.",
      points: [
        {
          t: "Frontier chia queue theo domain, mỗi domain một luồng ra có giãn cách, kèm hàng ưu tiên phía trước.",
          why: "Một queue chung khiến worker toàn gặp domain đang bị giới hạn. Hàng theo domain cho worker luôn lấy được URL hợp lệ.",
        },
        "Fetch bất đồng bộ, giữ kết nối sẵn (keep-alive) và cache DNS theo TTL để giảm chi phí mỗi trang.",
        "Ưu tiên URL theo độ quan trọng (link vào, độ sâu) để tài nguyên đi vào trang đáng crawl trước.",
        "Parser scale độc lập theo CPU, crawler theo băng thông.",
      ],
    },
    {
      title: "Bẫy, lỗi và site chậm",
      angle: "Từ nhanh sang bền: web đầy trang lỗi, vòng lặp vô hạn và site không hợp tác.",
      points: [
        {
          t: "Chặn spider trap: giới hạn độ sâu, độ dài URL và số URL mỗi domain.",
          why: "Tham số phiên trong URL sinh ra URL vô hạn mà nội dung giống nhau. Hạn mức mỗi domain giữ crawler không kẹt ở một site.",
        },
        "Timeout cho mỗi fetch, giới hạn số lần chuyển hướng và kích thước tải về.",
        {
          t: "Gặp 429 hoặc 503 thì tôn trọng `Retry-After`, nếu không có thì lùi dần cho domain đó.",
          why: "Header `Retry-After` cho biết bao lâu nữa nên thử lại. Lùi theo domain bảo vệ site và tránh bị chặn IP.",
        },
      ],
    },
    {
      title: "Crawler lịch sự và an toàn",
      angle: "Từ bền sang an toàn: crawler vừa có thể gây hại, vừa có thể bị lợi dụng.",
      points: [
        {
          t: "robots.txt cache tối đa 24 giờ; 4xx coi như không có, 5xx coi như cấm toàn bộ.",
          why: "RFC 9309 nói không nên dùng bản cache quá 24 giờ trừ khi file không truy cập được, 5xx thì phải giả định cấm hoàn toàn (https://www.rfc-editor.org/rfc/rfc9309). Làm đúng giúp tránh khiếu nại từ chủ site.",
        },
        "User-Agent nêu rõ tên crawler và trang liên hệ để chủ site biết và báo lỗi được.",
        {
          t: "Chặn fetch tới địa chỉ nội bộ sau khi phân giải DNS, và chỉ chấp nhận http, https.",
          why: "Link độc có thể trỏ hostname về IP nội bộ hoặc metadata của cloud (SSRF). Kiểm IP sau phân giải và sau mỗi lần chuyển hướng.",
        },
        "Số liệu: trang mỗi giây, tỉ lệ lỗi theo domain, độ dài frontier, URL vào DLQ.",
      ],
    },
    {
      title: "Crawl lại và chi phí",
      angle: "Từ an toàn sang tiến hoá: web đổi liên tục, crawl một lần là chưa đủ.",
      points: [
        {
          t: "Lên lịch crawl lại theo tần suất thay đổi quan sát được, dùng conditional GET với `ETag` hoặc `If-Modified-Since`.",
          why: "Server trả 304 không kèm nội dung nên tiết kiệm băng thông và lưu trữ. Trang hay đổi crawl dày, trang tĩnh crawl thưa.",
        },
        "Phát hiện trang gần trùng bằng simhash để bỏ nội dung lặp, ngoài hash nội dung chính xác.",
        "Trang cần JavaScript để hiện nội dung chuyển sang pool render riêng, vì đắt gấp nhiều lần fetch thường.",
        "S3 dùng vòng đời: raw cũ nén rồi chuyển lớp lưu trữ rẻ, giữ text đã trích.",
      ],
    },
  ],
});
