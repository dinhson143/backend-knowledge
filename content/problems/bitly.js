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
            detail: "Link vừa tạo chưa ai đọc; mẫu **cache-aside**: app đọc DB rồi tự nạp cache. Link viral ngay thì nghìn request MISS cùng đập DB (stampede), chống bằng request coalescing.",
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
            detail: "Hit rate trên 90% nên vài read replica là đủ. Đổi hay xoá link thì phải **xoá key cache** cùng lúc, không thì user bị chuyển tới đích cũ tới khi TTL hết.",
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
        good: "Hash phân bố đều nên hiếm trùng. Nhưng mỗi lần ghi phải đọc DB kiểm tra, thiếu unique constraint thì hai request đồng thời cùng qua.",
        great: "`INCR` atomic nên mỗi số chỉ cấp một lần, không cần hỏi DB; xin dải 1,000 số giảm round-trip 1000 lần. Redis bật persistence và replica để counter không quay ngược khi restart, vì quay ngược là sinh code trùng. Cần mã khó đoán thì xáo counter (bijective encode).",
      },
    },
    {
      q: "Redirect < 100ms với 100M DAU?",
      bad: "Quét bảng tìm URL.",
      good: "Primary key / index trên short_code.",
      great: "Redis cache LRU trước DB + read replica; link cực hot đẩy lên CDN edge.",
      why: {
        bad: "Không index thì mỗi redirect quét tới 1B row, mất hàng giây.",
        good: "B-tree cho lookup O(log n), vài ms. Nhưng mọi request vẫn chạm DB, peak hàng chục nghìn/s thì một Postgres nghẽn.",
        great: "Traffic dồn vào số ít link nên cache LRU hit cao, DB chỉ nhận phần miss. CDN edge trả redirect ngay tại PoP, cắt round-trip về origin.",
      },
    },
    {
      q: "301 hay 302?",
      bad: "301 vì nhanh hơn, không nghĩ tới hệ quả.",
      good: "302 để browser không cache vĩnh viễn.",
      great: "302: giữ quyền đo click, đổi đích, hết hạn link; đổi lại chịu thêm chút tải.",
      why: {
        bad: "Browser cache 301 vĩnh viễn và không gọi server nữa. Mất đếm click, không đổi đích, không hết hạn link được.",
        good: "302 buộc browser hỏi lại server mỗi lần. Nhưng chưa nêu cái giá (thêm tải) và lý do nghiệp vụ.",
        great: "Analytics, đổi đích và hết hạn là giá trị cốt lõi của dịch vụ. Cache và CDN đã hấp thụ phần tải thêm.",
      },
    },
  ],
  sims: ["cache-aside"],
});
