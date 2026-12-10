BK.problem({
  id: "tinder",
  level: 2,
  title: "Dating App (Tinder)",
  hi: "tinder",
  summary: "Người dùng quẹt qua chồng hồ sơ gần mình theo bộ lọc; hai người cùng quẹt phải thì có đúng một match, không mất, không trùng, và không gặp lại người đã quẹt.",
  topics: ["pattern-proximity", "pattern-contention", "bigdata-ds", "redis", "cassandra", "elasticsearch", "outbox-cdc"],
  fr: [
    "Người dùng tạo hồ sơ và bộ lọc: tuổi, giới tính, khoảng cách tối đa",
    "Người dùng xem chồng hồ sơ ứng viên gần mình, khớp bộ lọc của cả hai phía",
    "Người dùng quẹt phải (thích) hoặc quẹt trái (bỏ qua) từng hồ sơ",
    "Hai người cùng quẹt phải nhau thì tạo match và cả hai nhận thông báo",
    "Hồ sơ đã quẹt không hiện lại trong chồng ứng viên",
  ],
  nfr: [
    {
      t: "Match không mất và không trùng, kể cả khi hai người quẹt phải nhau cùng lúc",
      why: "Ghi swipe rồi đọc swipe ngược là hai bước rời: hai request song song có thể cùng thấy nhau và tạo hai match, hoặc cùng đọc replica cũ và bỏ lỡ match. Kiểm và ghi phải nguyên tử trên một khoá của cặp.",
    },
    {
      t: "Quẹt phản hồi dưới khoảng 100 ms, chồng hồ sơ tải dưới 300 ms",
      why: "Quẹt là thao tác lặp hàng trăm lần mỗi phiên; trễ ở đây làm app có cảm giác đơ. Feed được tính sẵn và cache, quẹt chỉ chạm một khoá.",
    },
    {
      t: "Chồng hồ sơ chấp nhận cũ vài phút, match thì không",
      why: "Ứng viên mới vào khu vực trễ vài phút không ai thấy. Match là dữ liệu hai người cùng thấy nên cần đúng ngay.",
    },
    {
      t: "Người đã quẹt hiếm khi hiện lại, chấp nhận thỉnh thoảng bỏ sót ứng viên mới",
      why: "Bloom filter có thể báo nhầm \"đã có\" (false positive) nhưng không bao giờ báo nhầm \"chưa có\" (false negative). Vì vậy lỗi của nó chỉ là giấu nhầm một hồ sơ chưa quẹt, không bao giờ hiện lại hồ sơ đã quẹt.",
    },
  ],
  capacity: "Giả định 20 triệu DAU, mỗi người 100 lần quẹt/ngày: 2.000.000.000 / 86.400 s ≈ 23.000 swipe/s, peak buổi tối ×3 ≈ 70.000/s. Mỗi swipe khoảng 50 byte: 100 GB/ngày, khoảng 36 TB/năm trước replication. Giả định 1% swipe tạo match: 20 triệu match/ngày ≈ 230/s, mỗi match 2 push. Feed: 5 lần mở app/ngày = 100 triệu request/ngày ≈ 1.200/s; chồng tính sẵn 200 id × 8 byte = 1,6 KB × 20 triệu ≈ 32 GB cache. Bloom filter 1% cần 9,585 bit mỗi phần tử: người đã quẹt 5.000 hồ sơ cần khoảng 6 KB, 20 triệu người ≈ 120 GB Redis.",
  entities: ["User (hồ sơ, ảnh, tuổi, giới tính)", "Preference (tuổi min/max, giới tính, khoảng cách tối đa)", "Location (geo_point, thời điểm cập nhật)", "Swipe (swiper, target, yes/no, thời gian)", "Match (pairKey = min:max, hai user, thời gian)", "SeenFilter (Bloom filter theo user)"],
  api: [
    "PUT /v1/profile { bio, birthYear, gender, preferences { ageMin, ageMax, genders, maxKm } }",
    "PUT /v1/location { lat, lng }",
    "GET /v1/feed?cursor=… → { profiles: [ { userId, name, photos, distanceKm } ], cursor }",
    "POST /v1/swipes { targetId, decision: \"yes\" | \"no\" } → 200 { matched, matchId? }",
    "GET /v1/matches?cursor=… → danh sách match mới nhất",
  ],
  hldWhy: [
    "**Profile service** ghi hồ sơ, bộ lọc và vị trí vào DB, rồi CDC đẩy sang Elasticsearch làm geo index.",
    "**Feed service** truy vấn `geo_distance` kèm bộ lọc hai chiều, loại người đã quẹt bằng Bloom filter và cache chồng kết quả.",
    "**Swipe service** ghi swipe bền vào Cassandra rồi chạy Lua script trên khoá của cặp để phát hiện match nguyên tử.",
    "**Match store** dùng `pairKey` làm khoá chính và ghi có điều kiện, nên retry hay hai đường cùng phát hiện vẫn chỉ ra một match.",
    "**Notification** đọc sự kiện match qua outbox và push cho cả hai người.",
  ],
  hld: {
    id: "hld-tinder",
    title: "HLD — Dating App (Tinder)",
    h: 400,
    scenario: "Client lấy chồng hồ sơ từ Feed service, quẹt qua Swipe service; match được phát hiện nguyên tử trên khoá của cặp rồi push cho cả hai.",
    context: "Để ý hai đường tách nhau: feed đọc nhiều, chấp nhận cũ vài phút; swipe ghi nhiều, match phải đúng ngay. Khoá `pair:{min}:{max}` gom hai chiều quẹt của một cặp vào một chỗ.",
    nodes: [
      { id: "client", x: 80, y: 70, label: "Client" },
      { id: "gw", x: 80, y: 220, label: "API Gateway" },
      { id: "profile", x: 280, y: 330, label: "Profile service", w: 140 },
      { id: "feed", x: 280, y: 70, label: "Feed service", w: 140 },
      { id: "es", x: 490, y: 330, label: "Elasticsearch", s: "geo index", w: 140 },
      { id: "cache", x: 490, y: 70, label: "Redis feed", s: "chồng · Bloom", w: 140 },
      { id: "swipe", x: 280, y: 200, label: "Swipe service", w: 140 },
      { id: "redis", x: 490, y: 200, label: "Redis swipe", s: "pair:{a}:{b}", w: 140 },
      { id: "cass", x: 690, y: 200, label: "Cassandra", s: "swipe · match", w: 140 },
      { id: "notif", x: 690, y: 330, label: "Notification", s: "outbox · push", w: 140 },
    ],
    links: [
      ["client", "gw"],
      ["gw", "feed"],
      ["gw", "swipe"],
      ["gw", "profile"],
      ["profile", "es"],
      ["feed", "es"],
      ["feed", "cache"],
      ["swipe", "redis"],
      ["swipe", "cass"],
      ["cass", "notif"],
      ["notif", "client"],
    ],
    variants: [
      {
        name: "Tải chồng hồ sơ",
        steps: [
          {
            note: "Client mở app; Feed service **đọc chồng tính sẵn** trong Redis trước.",
            msgs: [
              ["client", "gw", "GET /feed"],
              ["gw", "feed", "user 42"],
              ["feed", "cache", "GET stack:42"],
              ["cache", "feed", "còn 12 hồ sơ", "warn"],
            ],
            set: { cache: "stack:42 · 12" },
            detail: "Chồng 200 id được tính sẵn và giữ với TTL ngắn. Còn ít thì vẫn trả ngay phần đang có và tính bổ sung song song, để người dùng không chờ.",
          },
          {
            note: "Feed service **truy vấn `geo_distance`** kèm bộ lọc tuổi và giới tính của cả hai phía.",
            msgs: [
              ["feed", "es", "geo_distance 10 km · tuổi 25–32"],
              ["es", "feed", "500 ứng viên", "ok"],
            ],
            detail: "Bộ lọc phải khớp hai chiều: người kia cũng phải nằm trong khoảng tuổi và khoảng cách mà ứng viên đã chọn. Elasticsearch chạy filter geo và range trên index, không quét toàn bộ user.",
          },
          {
            note: "Feed service **loại người đã quẹt** bằng Bloom filter của user 42.",
            msgs: [
              ["feed", "cache", "BF.MEXISTS seen:42 × 500"],
              ["cache", "feed", "320 đã quẹt", "ok"],
            ],
            set: { cache: "stack:42 · 192" },
            good: ["feed"],
            lesson: "Bloom filter trả \"chưa quẹt\" là chắc chắn, nên hồ sơ đã quẹt không lọt lại vào chồng.",
            detail: "Một lần `BF.MEXISTS` kiểm cả lô, không phải 500 lần đọc lịch sử swipe. Khoảng 1% hồ sơ chưa quẹt bị giấu nhầm, người dùng không nhận ra.",
          },
          {
            note: "Feed service **ghi lại chồng mới** và trả trang đầu cho client.",
            msgs: [
              ["feed", "cache", "SET stack:42 EX 900"],
              ["feed", "client", "20 hồ sơ + cursor", "ok"],
            ],
            set: { client: "đang quẹt" },
            detail: "Client giữ cursor và lấy tiếp theo trang. Khoảng cách trả về đã làm tròn theo km, không trả toạ độ của người khác.",
          },
        ],
      },
      {
        name: "Hai người cùng quẹt phải",
        steps: [
          {
            note: "A quẹt phải B; Swipe service **ghi swipe bền** vào Cassandra trước.",
            msgs: [
              ["client", "gw", "POST /swipes B yes"],
              ["gw", "swipe", "A → B yes"],
              ["swipe", "cass", "INSERT swipes (A, B, yes)", "ok"],
            ],
            set: { cass: "A→B yes" },
            detail: "Bảng swipes partition theo người quẹt, clustering theo người bị quẹt, nên tra một cặp là đọc một điểm. Ghi trùng cùng khoá chỉ ghi đè, nên client retry không tạo thêm swipe.",
          },
          {
            note: "Swipe service chạy **Lua script** trên `pair:{A}:{B}`: ghi chiều A, đọc chiều B.",
            msgs: [
              ["swipe", "redis", "EVALSHA swipe pair:A:B A yes"],
              ["redis", "swipe", "B chưa quẹt", "ok"],
              ["swipe", "client", "200 matched=false", "ok"],
            ],
            set: { redis: "pair:A:B · A=yes" },
            detail: "Khoá ghép theo id nhỏ trước, id lớn sau, nên hai chiều quẹt của một cặp luôn rơi vào cùng một khoá. Redis chạy script nguyên tử, không lệnh nào chen giữa bước ghi và bước đọc.",
          },
          {
            note: "B quẹt phải A cùng lúc; script của B **chạy sau** và thấy A=yes.",
            msgs: [
              ["swipe", "cass", "INSERT swipes (B, A, yes)", "ok"],
              ["swipe", "redis", "EVALSHA swipe pair:A:B B yes"],
              ["redis", "swipe", "A=yes → MATCH", "ok"],
            ],
            set: { redis: "pair:A:B · A=yes B=yes" },
            good: ["redis"],
            lesson: "Chỉ script chạy sau thấy cả hai chiều, nên đúng một request phát hiện match.",
            detail: "Nếu tách thành ghi rồi đọc ở hai lệnh, hai request song song có thể cùng thấy chiều kia và cùng tạo match. Script gom cả hai bước thành một thao tác nguyên tử.",
          },
          {
            note: "Swipe service **ghi match có điều kiện** theo `pairKey`, dòng outbox nằm cùng bảng và cùng partition `pairKey`.",
            msgs: [
              ["swipe", "cass", "INSERT matches (A:B) IF NOT EXISTS"],
              ["cass", "swipe", "applied", "ok"],
              ["swipe", "client", "200 matched=true", "ok"],
            ],
            set: { cass: "match A:B" },
            detail: "Retry sau timeout hay job đối soát phát hiện lại cùng match chỉ nhận `applied=false`. Lightweight transaction dùng Paxos nên đắt, nhưng chỉ chạy cho khoảng 1% swipe ra match. Batch có điều kiện chỉ chạy trong một partition vì Paxos làm việc theo từng partition (https://docs.datastax.com/en/cql/hcd/reference/cql-commands/batch.html), nên dòng outbox phải nằm cùng bảng, cùng partition `pairKey` với match.",
          },
          {
            note: "Notification đọc sự kiện match và **push cho cả hai**.",
            msgs: [
              ["cass", "notif", "match A:B"],
              ["notif", "client", "push A · push B", "ok"],
            ],
            set: { notif: "đã gửi 2" },
            detail: "Sự kiện match đi qua outbox nên không mất khi service chết sau khi ghi match. Push gửi lại là trùng vô hại vì client hiển thị theo matchId.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Hai người quẹt phải nhau cùng lúc: làm sao match không mất, không trùng?",
      bad: "Ghi swipe, rồi đọc swipe ngược ở một câu lệnh riêng.",
      good: "Lua script trên Redis ghi và kiểm trong một thao tác.",
      great: "Khoá theo cặp, kiểm nguyên tử ở Redis, swipe bền ở Cassandra, match ghi có điều kiện theo `pairKey` và job đối soát.",
      why: {
        bad: "Check-then-act không nguyên tử: hai request song song có thể cùng thấy chiều kia và tạo hai match. Đọc từ replica trễ thì cả hai cùng không thấy nhau, match mất hẳn.",
        good: "Redis chặn mọi lệnh khác trong lúc script chạy, nên ghi và đọc trên cùng khoá không bị chen (https://redis.io/docs/latest/develop/programmability/eval-intro/). Nhưng Redis replication bất đồng bộ, failover có thể mất vài swipe vừa ghi.",
        great: "Khoá `pair:{min}:{max}` gom hai chiều quẹt vào một khoá Redis. Match dùng `INSERT … IF NOT EXISTS`, Paxos đắt nhưng chỉ chạy cho swipe ra match (https://cassandra.apache.org/doc/latest/cassandra/developing/cql/dml.html). Job đối soát quét swipe yes gần đây trong Cassandra để bắt match bị mất khi Redis failover.",
      },
    },
    {
      q: "Chồng ứng viên theo vị trí và bộ lọc tải nhanh thế nào?",
      bad: "Mỗi lần mở app, quét bảng user và tính khoảng cách trong SQL.",
      good: "Elasticsearch với `geo_distance` và filter, đồng bộ từ DB qua CDC.",
      great: "Tính sẵn chồng và cache có TTL, bổ sung theo thời gian thực khi chồng sắp hết, tính lại khi vị trí đổi nhiều.",
      why: {
        bad: "Tính khoảng cách bằng công thức Haversine (khoảng cách trên mặt cầu) cho mọi user là full scan, ở 1.200 feed request/s DB không chịu nổi. Không có index không gian thì bộ lọc tuổi cũng không cứu được.",
        good: "`geo_distance` lọc theo index trên trường `geo_point`, kết hợp range tuổi và term giới tính trong cùng một query (https://www.elastic.co/docs/reference/query-languages/query-dsl/query-dsl-geo-distance-query). Vẫn là một query nặng mỗi lần mở app. Xem Proximity-Based Services.",
        great: "Job nền tính 200 ứng viên mỗi user và cache khoảng 32 GB; mở app chỉ đọc một khoá. Chồng còn dưới ngưỡng thì gọi Elasticsearch bổ sung song song. Người dùng đi xa hơn vài km hay đổi bộ lọc thì xoá chồng cũ, để không hiện người ngoài bán kính.",
      },
    },
    {
      q: "Làm sao không hiện lại người đã quẹt?",
      bad: "Lấy toàn bộ lịch sử swipe rồi lọc ứng viên bằng `NOT IN`.",
      good: "Client nhớ swipe gần đây, server kiểm lô ứng viên với bảng swipe.",
      great: "Bloom filter theo user trong Redis, chấp nhận false positive, dựng lại từ Cassandra khi mất.",
      why: {
        bad: "Người dùng lâu năm có hàng chục nghìn swipe, mỗi lần tải chồng phải kéo hết về. Truy vấn phình theo tuổi tài khoản.",
        good: "Client lọc được swipe vừa gửi mà server chưa ghi xong. Kiểm 500 ứng viên với bảng swipe là 500 lần đọc điểm, vẫn tốn cho mỗi lần tải chồng.",
        great: "`BF.MEXISTS` kiểm cả lô một lần; lỗi 1% cần 9,585 bit mỗi phần tử, tức khoảng 6 KB cho 5.000 swipe (https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/). Bloom filter không có false negative, nên lỗi chỉ là giấu nhầm vài hồ sơ chưa quẹt. Xem Probabilistic Data Structures.",
      },
    },
  ],
  sims: ["redis-atomic", "outbox", "cache-aside", "idem-retry"],
  tiers: [
    {
      title: "Quẹt và match trên một DB",
      angle: "Thiết kế tối thiểu đúng: hồ sơ, tìm gần đây, ghi swipe và tạo match trong một DB quan hệ.",
      points: [
        {
          t: "Hồ sơ và vị trí trong PostgreSQL có index không gian, feed lọc theo bán kính và bộ lọc hai chiều.",
          why: "Ở quy mô nhỏ một DB đủ cho cả feed lẫn swipe. Bộ lọc phải khớp hai phía: mình trong tiêu chí của họ và họ trong tiêu chí của mình. Xem Proximity-Based Services.",
        },
        {
          t: "Bảng swipe có khoá chính `(swiper, target)`, ghi lại cùng khoá chỉ ghi đè.",
          why: "Client retry sau timeout không tạo swipe thứ hai. Tra chiều ngược là đọc một dòng theo khoá chính.",
        },
        {
          t: "Match có unique constraint trên `(min_id, max_id)` và ghi bằng `ON CONFLICT DO NOTHING`.",
          why: "Hai request cùng phát hiện match thì chỉ một dòng được ghi, request kia không lỗi (https://www.postgresql.org/docs/current/sql-insert.html). Ràng buộc ở DB chặn trùng mà không cần khoá phân tán.",
        },
      ],
    },
    {
      title: "Hàng chục nghìn swipe mỗi giây",
      angle: "Tải tăng tới 70.000 swipe/s lúc peak; tách đường ghi swipe khỏi đường đọc feed.",
      points: [
        {
          t: "Swipe ghi vào Cassandra, partition theo người quẹt.",
          why: "100 GB swipe mỗi ngày là tải ghi thuần, Cassandra ghi append nên chịu tốt. Partition theo người quẹt giúp tra lịch sử một người và tra một cặp đều là đọc trong một partition. Xem Cassandra Deep Dive.",
        },
        {
          t: "Phát hiện match bằng Lua script trên khoá `pair:{min}:{max}` trong Redis.",
          why: "Một khoá cho mỗi cặp nên Redis Cluster không gặp lỗi cross-slot. Script nguyên tử thay cho transaction của DB quan hệ. Xem Dealing with Contention.",
        },
        {
          t: "Geo index chuyển sang Elasticsearch, đồng bộ qua CDC; chồng ứng viên tính sẵn và cache.",
          why: "Feed chấp nhận cũ vài phút nên đọc từ index phụ và cache được. Xem Outbox & CDC.",
        },
        "Bloom filter theo user loại người đã quẹt.",
      ],
    },
    {
      title: "Redis mất dữ liệu, service chết giữa chừng",
      angle: "Giờ hỏi điều gì xảy ra khi Redis failover, service chết sau khi ghi, hoặc client mất mạng.",
      points: [
        {
          t: "Swipe ghi bền vào Cassandra trước khi chạy script trên Redis.",
          why: "Redis replication bất đồng bộ nên failover có thể mất swipe vừa ghi. Cassandra là nguồn sự thật, Redis chỉ là đường nhanh để phát hiện match.",
        },
        {
          t: "Job đối soát quét swipe yes gần đây, tạo match còn thiếu bằng ghi có điều kiện.",
          why: "Match bị lỡ khi Redis mất dữ liệu được bắt lại sau vài phút. `IF NOT EXISTS` theo `pairKey` làm job chạy lại bao nhiêu lần cũng không tạo trùng.",
        },
        {
          t: "Sự kiện match đi qua outbox, push gửi lại có backoff.",
          why: "Service chết ngay sau khi ghi match thì outbox vẫn còn sự kiện để gửi. Client hiển thị theo matchId nên push trùng vô hại. Xem Outbox & CDC.",
        },
        {
          t: "Client đệm swipe khi mất mạng và gửi lại theo thứ tự.",
          why: "Swipe idempotent theo `(swiper, target)` nên gửi lại an toàn. Client cũng nhớ swipe chưa gửi để không hiện lại hồ sơ đó.",
        },
      ],
    },
    {
      title: "Chặn, báo cáo và riêng tư vị trí",
      angle: "Từ đúng và bền sang an toàn người dùng: chặn, chống bot, không lộ vị trí, quan sát được.",
      points: [
        {
          t: "Chặn có hiệu lực hai chiều: xoá match, ẩn khỏi feed của nhau, chặn ở Swipe service.",
          why: "Chỉ ẩn ở feed thì người bị chặn vẫn quẹt được qua chồng cũ còn trong cache. Kiểm danh sách chặn ở cả feed lẫn swipe.",
        },
        {
          t: "API chỉ trả khoảng cách làm tròn theo km, không trả toạ độ người khác.",
          why: "Khoảng cách chính xác đo từ nhiều điểm cho phép suy ra vị trí bằng trilateration. Làm tròn và thêm nhiễu nhỏ làm cách suy luận đó khó hơn nhiều.",
        },
        {
          t: "Rate limit swipe theo user và thiết bị, đánh dấu tài khoản quẹt phải hàng loạt.",
          why: "Bot quẹt phải mọi hồ sơ để gom match rồi gửi spam. Tỉ lệ quẹt phải gần 100% với tốc độ đều là tín hiệu rõ.",
        },
        {
          t: "Metric: độ trễ quẹt p99, tỉ lệ chồng rỗng, số match bị đối soát bắt lại.",
          why: "Match bắt lại tăng là dấu hiệu Redis mất dữ liệu hay script lỗi. Chồng rỗng tăng ở một vùng là dấu hiệu index hoặc job tính chồng có vấn đề.",
        },
      ],
    },
    {
      title: "Xếp hạng tốt hơn, lưu trữ rẻ hơn",
      angle: "Hệ thống đã ổn; giờ là chất lượng ứng viên, phục vụ theo vùng và giảm chi phí lưu swipe.",
      points: [
        {
          t: "Chồng ứng viên xếp hạng bằng model, không chỉ lọc theo khoảng cách.",
          why: "Lọc thô cho ra ứng viên đúng tiêu chí nhưng ít khả năng quẹt phải. Model dùng tín hiệu như mức hoạt động gần đây; job tính chồng đổi bước xếp hạng mà API không đổi.",
        },
        {
          t: "Triển khai theo vùng địa lý, mỗi vùng giữ dữ liệu người dùng của vùng.",
          why: "Người dùng gần như chỉ gặp người gần mình, nên feed và match hiếm khi cần dữ liệu vùng khác. Độ trễ giảm và dữ liệu cá nhân ở gần người dùng. Xem Multi-region & DR.",
        },
        {
          t: "Swipe cũ chuyển sang kho lạnh, Bloom filter chỉ giữ trong Redis cho user còn hoạt động.",
          why: "36 TB swipe mỗi năm hiếm khi đọc lại sau vài tháng. Bloom filter của user lâu không mở app được dựng lại từ kho lạnh khi họ quay lại.",
        },
      ],
    },
  ],
});
