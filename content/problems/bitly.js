BK.problem({
  id: "bitly",
  level: 1,
  title: "URL Shortener (Bitly)",
  hi: "bitly",
  summary: "Bài khởi động kinh điển: sinh mã ngắn không trùng và redirect cực nhanh với tỉ lệ đọc/ghi ~1000:1.",
  topics: ["redis", "caching", "indexing", "data-modeling", "pattern-scaling-reads", "id-generation"],
  fr: [
    "Tạo short URL từ URL dài (tuỳ chọn custom alias, ngày hết hạn)",
    "Truy cập short URL → redirect tới URL gốc",
  ],
  nfr: [
    {
      t: "Short code **duy nhất**",
      why: "Hai URL cùng code thì một cái redirect sai đích. Vì vậy chọn counter + base62 thay vì random hay hash phải kiểm tra trùng.",
    },
    {
      t: "Redirect latency < 100ms",
      why: "Redirect nằm ngay trên đường click, mỗi ms là thêm chờ. Dẫn tới cache Redis, index theo `short_code` và CDN cho link hot.",
    },
    {
      t: "1B URL, 100M DAU; đọc gấp ~1000 lần ghi",
      why: "Bottleneck là throughput đọc, không phải dung lượng (500GB). Nên tách Read/Write Service, đầu tư cache và read replica thay vì sharding.",
    },
    {
      t: "Availability > consistency (link mới chậm vài giây vẫn được)",
      why: "Link mới hiếm khi bị click trong vài giây đầu, nên replica trễ gần như không ai thấy. Đổi lại, primary sự cố vẫn redirect được.",
    },
  ],
  capacity: "1B URL × ~500B ≈ 500GB → một Postgres chứa được; bottleneck là lượng đọc, không phải dung lượng.",
  entities: ["Original URL", "Short URL", "User"],
  api: ["POST /urls { long_url, alias?, expires_at? } → { short_url }", "GET /{code} → 302 Location: long_url"],
  hldWhy: [
    "Tách **Read Service** và **Write Service** vì đọc gấp ~1000 lần ghi.",
    "Redis Counter sinh code không trùng mà không cần hỏi DB.",
    "**Redis Cache** gánh link hot.",
    "Postgres đủ dùng vì 500GB vừa một instance và truy vấn chỉ là lookup theo primary key.",
  ],
  hld: {
    id: "hld-bitly",
    title: "HLD — URL Shortener",
    h: 340,
    scenario: "Hai luồng: tạo short URL và redirect, đọc và ghi scale riêng.",
    context: "Tạo link vài trăm/s, redirect gấp 100–1000 lần; counter phát số duy nhất, Postgres lưu `short_code → long_url`, cache giữ link nóng. Để ý giá trị `next=` của counter và cache chuyển từ MISS sang HIT.",
    nodes: [
      { id: "client", x: 80, y: 160, label: "Client" },
      { id: "gw", x: 260, y: 160, label: "API Gateway" },
      { id: "write", x: 460, y: 70, label: "Write Service" },
      { id: "read", x: 460, y: 250, label: "Read Service" },
      { id: "counter", x: 680, y: 40, label: "Redis Counter", s: "next=1000000122" },
      { id: "cache", x: 680, y: 160, label: "Redis Cache", s: "trống" },
      { id: "db", x: 680, y: 280, label: "Postgres", s: "urls: 1B rows" },
    ],
    links: [
      ["client", "gw"],
      ["gw", "write"],
      ["gw", "read"],
      ["write", "counter"],
      ["write", "db"],
      ["read", "cache"],
      ["read", "db"],
    ],
    variants: [
      {
        name: "Tạo short URL",
        steps: [
          {
            note: "User gửi URL dài.",
            msgs: [["client", "gw", "POST /urls"], ["gw", "write", "createShort"]],
            detail: "Gateway xác thực API key và rate limit chặn bot; Write Service validate URL trước khi tốn số counter. Đường ghi tách khỏi đường đọc nên spike tạo link không làm chậm redirect.",
          },
          {
            note: "Lấy số tiếp theo từ **counter toàn cục** (Redis `INCR`), không bao giờ trùng.",
            msgs: [["write", "counter", "INCR url_counter"], ["counter", "write", "1000000123", "ok"]],
            set: { counter: "next=1000000123" },
            detail: "Redis single-thread nên `INCR` atomic: hai request không nhận cùng số **1000000123**. Rủi ro: Redis mất dữ liệu thì counter lùi lại, nên cần persistence và INSERT phải bắt lỗi trùng key.",
          },
          {
            note: "Mã hoá **base62** ra `15FTIf` (6 ký tự); 7 ký tự đủ ~3.5 nghìn tỷ mã.",
            set: { write: "base62(1000000123) = 15FTIf" },
            detail: "62^6 ≈ 56.8 tỷ nên số này vừa 6 ký tự; base62 không có `+` hay `/` nên an toàn trong URL. Mã liên tiếp đoán được, muốn chống thì xáo số bằng hoán vị song ánh (Feistel) trước khi encode.",
          },
          {
            note: "Lưu mapping, `short_code` là primary key.",
            msgs: [["write", "db", "INSERT (15FTIf, long_url)"], ["db", "write", "ok", "ok"]],
            set: { db: "15FTIf → https://…" },
            detail: "Primary key cho lookup B-tree nhanh dù 1 tỷ dòng, và là lưới an toàn: mã trùng thì INSERT lỗi chứ không ghi đè. Ghi thẳng DB, cache nạp lười khi có người click.",
          },
          {
            note: "Trả short URL.",
            msgs: [["write", "gw", "short.ly/15FTIf", "ok"], ["gw", "client", "201 Created", "ok"]],
            lesson: "Counter + base62 cho mã duy nhất không cần check collision; xin trước 1,000 số để Redis không thành bottleneck.",
            detail: "Mỗi instance dùng `INCRBY url_counter 1000` xin trước dải 1,000 số rồi cấp trong bộ nhớ. Instance chết thì mất dải chưa dùng, vô hại.",
          },
        ],
      },
      {
        name: "Redirect",
        steps: [
          {
            note: "Người nhận bấm `short.ly/15FTIf`.",
            msgs: [["client", "gw", "GET /15FTIf"], ["gw", "read", "resolve"]],
            detail: "Đây là đường nóng: một link có thể bị click hàng triệu lần. Read Service stateless nên scale ngang thoải mái.",
          },
          {
            note: "Hỏi cache trước, lần đầu **MISS**.",
            msgs: [["read", "cache", "GET 15FTIf"], ["cache", "read", "MISS", "err"]],
            detail: "Link vừa tạo chưa ai đọc nên MISS; app tự đọc DB rồi nạp cache (mẫu **cache-aside**). Link viral ngay thì nghìn request MISS cùng đập DB (stampede), chống bằng cách chỉ cho một request nạp lại (request coalescing). Xem Caching.",
          },
          {
            note: "Đọc DB theo primary key (~1ms) rồi nạp cache.",
            msgs: [
              ["read", "db", "SELECT by code"],
              ["db", "read", "long_url", "ok"],
              ["read", "cache", "SET 15FTIf", "ok"],
            ],
            set: { cache: "15FTIf ✓ (LRU)" },
            detail: "Cache đầy thì **LRU** đẩy link lâu không click ra. Click theo luật lũy thừa nên giữ vài phần trăm link đã cho hit rate cao.",
          },
          {
            note: "Trả **302** để mọi click vẫn qua server: đếm click, đổi hay hết hạn link được.",
            msgs: [["read", "gw", "long_url", "ok"], ["gw", "client", "302 Location", "ok"]],
            detail: "Trình duyệt **cache 301** và lần sau không gọi server, nên mất analytics và không đổi đích được. Analytics ghi bất đồng bộ qua queue để không làm chậm redirect.",
          },
          {
            note: "Các lượt sau: cache HIT, không chạm DB.",
            msgs: [
              ["client", "gw", "GET /15FTIf"],
              ["gw", "read", "resolve"],
              ["read", "cache", "GET"],
              ["cache", "read", "HIT", "ok"],
              ["read", "client", "302", "ok"],
            ],
            good: ["cache"],
            lesson: "Cache gánh gần hết traffic đọc; chọn 302 để giữ quyền đo và kiểm soát link.",
            detail: "Suy luận: hit rate cao (ví dụ trên 90%) thì vài read replica là đủ. Đổi hay xoá link thì phải **xoá key cache** cùng lúc, không thì user bị chuyển tới đích cũ tới khi TTL hết.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Sinh short code thế nào để không trùng?",
      bad: "Lấy vài ký tự đầu của URL, hoặc random không kiểm tra.",
      good: "Hash (MD5, SHA) URL rồi base62, cắt 7 ký tự, trùng thì thêm salt thử lại.",
      great: "Counter Redis `INCR` + base62, xin trước dải 1,000 số mỗi lần.",
      why: {
        bad: "Nhiều URL chung prefix (`https://www.`) nên cắt đầu trùng hàng loạt. Random 1B code trong 62^7 ≈ 3.5T thì gần như chắc chắn có cặp trùng (birthday paradox).",
        good: "Hash phân bố đều nên hiếm trùng, và cùng URL luôn ra cùng mã. Nhưng mỗi lần ghi phải đọc DB kiểm tra trùng, bảng càng đầy càng phải thử lại nhiều. Thiếu unique constraint thì hai request đồng thời có thể cùng thấy \"chưa có\" rồi cùng ghi.",
        great: "`INCR` atomic nên mỗi số chỉ cấp một lần, không cần hỏi DB; xin dải 1,000 số giảm round-trip 1000 lần. Redis bật persistence và replica để counter không quay ngược khi restart, vì quay ngược là sinh code trùng. Cần mã khó đoán thì xáo số bằng một hoán vị một-một (bijective) trước khi base62, vẫn không trùng.",
      },
    },
    {
      q: "Redirect < 100ms với 100M DAU?",
      bad: "Quét bảng tìm URL.",
      good: "Primary key / index trên short_code.",
      great: "Redis cache LRU trước DB + read replica; link cực hot đẩy lên CDN edge.",
      why: {
        bad: "Không index thì mỗi redirect quét tới 1B row, mất hàng giây.",
        good: "B-tree cho lookup O(log n), vài ms. Nhưng mọi request vẫn chạm DB. Suy luận: peak hàng chục nghìn/s dồn vào một Postgres thì còn ít dư cho ghi và cho lúc failover.",
        great: "Traffic dồn vào số ít link nên cache LRU hit cao, DB chỉ nhận phần miss và còn dư cho ghi lẫn failover. CDN edge trả redirect ngay tại PoP (điểm phục vụ gần người dùng), cắt round-trip về origin. Nhờ vậy redirect giữ dưới 100ms cả lúc peak, không phụ thuộc một Postgres.",
      },
    },
    {
      q: "301 hay 302?",
      bad: "301 vì nhanh hơn, không nghĩ tới hệ quả.",
      good: "302 để browser không tự nhớ redirect và luôn hỏi lại server.",
      great: "302: giữ quyền đo click, đổi đích, hết hạn link; đổi lại chịu thêm chút tải.",
      why: {
        bad: "301 được cache theo mặc định nên browser có thể giữ rất lâu và không gọi server nữa. Mất đếm click, không đổi đích, không hết hạn link được.",
        good: "RFC 9110 định nghĩa 302 là chuyển hướng tạm thời, nên client tiếp tục dùng URL ngắn cho lần sau (https://www.rfc-editor.org/rfc/rfc9110#name-302-found). Đúng hướng, nhưng chưa nêu cái giá (mọi click đều về server) và lý do nghiệp vụ.",
        great: "Analytics, đổi đích và hết hạn là giá trị cốt lõi của dịch vụ, nên đáng đổi lấy thêm tải. Phần tải thêm đó đã có cache và CDN hấp thụ, nên ứng viên nối được lựa chọn giao thức với kiến trúc.",
      },
    },
  ],
  sims: ["cache-aside"],
  tiers: [
    {
      title: "Tạo link và redirect",
      angle: "Thiết kế tối thiểu: một bảng ánh xạ và hai API.",
      points: [
        "Bảng `urls` có `short_code` làm primary key, kèm `long_url`, `expires_at` và chủ sở hữu.",
        "Redirect tra bảng theo primary key rồi trả 302.",
        {
          t: "Custom alias dùng chung ràng buộc unique; trùng thì trả 409.",
          why: "Unique constraint là lưới an toàn cho cả mã sinh tự động lẫn alias do người dùng chọn, không cần bước kiểm tra riêng.",
        },
        "Chỉ nhận URL có scheme `http` hoặc `https` và độ dài giới hạn.",
      ],
    },
    {
      title: "Đọc gấp nghìn lần ghi",
      angle: "Từ đúng sang nhanh: cache và replica lo đường đọc, đường ghi giữ đơn giản.",
      points: [
        {
          t: "Cache cả kết quả không tồn tại, với TTL ngắn.",
          why: "Kẻ quét mã ngẫu nhiên tạo hàng loạt cache miss và đập thẳng DB. Một key âm tính ngắn hạn chặn phần lớn lượt này.",
        },
        {
          t: "Redis đặt `maxmemory-policy allkeys-lru` để cache tự đẩy link lâu không click.",
          why: "Redis docs gợi ý `allkeys-lru` làm lựa chọn mặc định khi không có lý do khác. Mặc định `noeviction` sẽ báo lỗi khi đầy (https://redis.io/docs/latest/develop/reference/eviction/).",
        },
        {
          t: "Replica trả không thấy mã thì đọc lại primary một lần trước khi trả 404.",
          why: "Link vừa tạo có thể chưa kịp tới replica. Đường dự phòng này chỉ chạy khi miss nên không làm tăng tải primary lúc bình thường.",
        },
        "Ghi click vào queue và đếm bất đồng bộ để redirect không chờ analytics.",
      ],
    },
    {
      title: "Redis hay DB chết giữa chừng",
      angle: "Từ nhanh sang bền: counter, cache và primary lỗi thì mã không được trùng và redirect vẫn chạy.",
      points: [
        {
          t: "Counter lùi sau failover thì INSERT trùng key, Write Service xin số mới và thử lại.",
          why: "Redis replicate bất đồng bộ nên một lệnh `INCR` đã trả lời vẫn có thể mất khi failover (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/). Primary key của Postgres biến lỗi này thành lỗi thử lại được thay vì mã trùng.",
        },
        "Cache chết thì redirect đọc replica; chặn bằng rate limit để DB không bị đè.",
        {
          t: "Primary Postgres chết thì promote replica; redirect không bị ảnh hưởng, tạo link chờ vài giây.",
          why: "Đường đọc và đường ghi đã tách nên chỉ đường ghi gián đoạn. Điều này khớp với yêu cầu availability hơn consistency.",
        },
      ],
    },
    {
      title: "Lạm dụng và kẻ đoán mã",
      angle: "Từ bền sang an toàn: dịch vụ này bị dùng để che link độc và để dò link riêng tư.",
      points: [
        {
          t: "Kiểm URL đích với danh sách link độc trước khi tạo, và quét lại link cũ định kỳ.",
          why: "Google Safe Browsing Lookup API nhận tối đa 500 URL mỗi lần (https://developers.google.com/safe-browsing/v4/lookup-api). Safe Browsing chỉ cho dùng phi thương mại; dịch vụ thương mại dùng Web Risk (https://developers.google.com/safe-browsing/v4/usage-limits).",
        },
        "Giới hạn số link tạo theo API key và theo IP để bot không tạo hàng triệu link rác.",
        "Chặn đích trỏ về chính domain rút gọn và giữ danh sách alias dành riêng như `api`, `admin`.",
        {
          t: "Link hết hạn trả 410 Gone, không trả 404.",
          why: "RFC 9110 định nghĩa 410 là tài nguyên không còn và khả năng cao là vĩnh viễn. Trả 410 giúp crawler và người dùng phân biệt link hết hạn với mã gõ sai (https://www.rfc-editor.org/rfc/rfc9110#name-410-gone).",
        },
        "Giám sát hit ratio, p99 redirect và tỉ lệ 404 theo thời gian để phát hiện đợt quét mã.",
      ],
    },
    {
      title: "Nhiều năm, nhiều vùng, nhiều link",
      angle: "Từ an toàn sang tiến hoá: dữ liệu tăng, người dùng toàn cầu, chi phí đáng kể.",
      points: [
        {
          t: "Mã tự dài ra khi counter vượt 62^6, nên không cần migrate dữ liệu cũ.",
          why: "62^6 ≈ 56.8 tỷ nên mã 6 ký tự hết ở khoảng đó; mã 7 ký tự dùng được tới 62^7 ≈ 3.5 nghìn tỷ. Route `/{code}` không đổi vì độ dài mã chỉ là dữ liệu.",
        },
        "Thêm read replica và CDN theo vùng; chỉ shard khi một Postgres không còn chứa được dữ liệu (500 GB vẫn vừa).",
        "Tách analytics sang kho cột riêng khi cần báo cáo; Postgres chỉ giữ ánh xạ.",
        {
          t: "Link hết hạn hoặc bị xoá không bao giờ cấp lại mã cũ cho đích khác.",
          why: "Người ta đã in, chia sẻ hoặc lưu mã đó. Cấp lại sẽ đưa họ tới nội dung họ không dự định, nên rủi ro lớn hơn lợi ích tiết kiệm không gian mã.",
        },
        "Cache chỉ nên đủ giữ phần link hot; đo hit ratio trước khi tăng RAM.",
      ],
    },
  ],
});
