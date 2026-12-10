BK.problem({
  id: "online-chess",
  level: 3,
  title: "Cờ vua trực tuyến (chess.com)",
  hi: "online-chess",
  summary: "Ghép cặp theo rating, chơi realtime có đồng hồ do server giữ, nước đi hợp lệ không mất khi rớt mạng, xem lại ván đã xong.",
  topics: ["pattern-realtime", "realtime-gateway-scale", "consistent-hashing", "pattern-contention", "idempotency", "outbox-cdc", "redis"],
  fr: [
    "Người chơi chọn thể thức (ví dụ 3+2) và được ghép với đối thủ rating gần mình",
    "Hai người đi nước realtime; server kiểm luật và chạy đồng hồ có increment",
    "Rớt mạng rồi vào lại thì thấy đủ nước đi và thời gian còn lại",
    "Ván kết thúc khi chiếu hết, hết giờ, xin thua, hoà; rating cập nhật sau ván",
    "Xem lại ván đã xong theo từng nước và tải PGN",
  ],
  nfr: [
    {
      t: "Nước đi đã được xác nhận thì **không mất**, kể cả khi game server chết",
      why: "Mất một nước làm hai bên thấy hai bàn cờ khác nhau và ván hỏng không sửa được. Nước phải nằm ở nơi bền trước khi server báo nhận cho người đi.",
    },
    {
      t: "Nước đi tới đối thủ p99 dưới 200 ms trong cùng region",
      why: "Ván bullet một phút chia 60 giây cho khoảng 40 nước, tức chừng 1,5 giây mỗi nước. Trễ 200 ms đã ăn hơn một phần mười thời gian đó, nên trễ cao hơn làm ván không còn chơi được.",
    },
    {
      t: "**Đồng hồ công bằng**: server là nguồn sự thật, trễ mạng không cướp giờ của người chơi",
      why: "Đồng hồ ở client bị sửa được và mỗi máy lệch giờ khác nhau. Server tính thời gian theo lúc nhận nước, có bù phần trễ mạng trong một trần cố định.",
    },
    {
      t: "Mỗi lượt tìm trận đưa người chơi vào **đúng một ván**",
      why: "Hai matchmaker cùng chọn một người thì người đó chỉ chơi được một ván. Ván còn lại bị bỏ và đối thủ của ván đó mất thời gian chờ.",
    },
  ],
  capacity: "Giả định 10 triệu người chơi, peak 500.000 ván đồng thời = 1 triệu kết nối WebSocket. Ván trung bình 10 phút và 80 nước (ply): 80 / 600 s ≈ 0,13 nước/s mỗi ván × 500.000 ≈ 67.000 nước/s, gửi cho 2 người là 134.000 tin/s chưa tính người xem. Ván mới: 500.000 / 600 s ≈ 830 ván/s ≈ 1.700 lượt vào hàng chờ/s. Mỗi nước khoảng 50 byte nên một ván ≈ 4 KB; trung bình bằng 1/3 peak thì 830 × 86.400 / 3 ≈ 24 triệu ván/ngày × 4 KB ≈ 96 GB/ngày. Một game server giữ 10.000 ván thì peak cần 50 server.",
  entities: [
    "Player (id, rating, rd, volatility)",
    "MatchTicket (player_id, time_control, rating, enqueued_at)",
    "Game (id, white, black, time_control, status, owner, deadline)",
    "Move (game_id, ply, uci, clock_after_ms, at)",
    "GameArchive (game_id, pgn, result)",
  ],
  api: [
    "POST /matchmaking/tickets { timeControl } → 202 { ticketId }; DELETE để huỷ",
    "WS /games/{id}?lastPly=n → nhận các nước sau ply n kèm đồng hồ hai bên",
    "WS gửi { ply, uci: \"e2e4\" } → ack { ply, clocks } | reject { reason }",
    "POST /games/{id}/resign, /games/{id}/draw-offer",
    "GET /games/{id}/pgn → PGN của ván đã xong",
  ],
  hldWhy: [
    "**Matchmaker** giữ hàng chờ theo thể thức trong Redis sorted set và lấy cặp bằng một Lua script để không ai bị ghép hai lần.",
    "**WS gateway** chỉ giữ kết nối và chuyển tin theo `game_id` tới game server đang sở hữu ván.",
    "**Game server** là chủ duy nhất của mỗi ván: kiểm luật, chạy đồng hồ, gán `ply` và phát nước cho hai bên.",
    "**Game DB** lưu từng nước với khoá `(game_id, ply)` trước khi ack, nên server mới dựng lại được ván khi server cũ chết.",
    "**Archive worker** nhận sự kiện kết thúc qua outbox, ghi PGN bất biến và cập nhật rating ngoài đường nóng.",
  ],
  hld: {
    id: "hld-online-chess",
    title: "HLD — Cờ vua trực tuyến",
    h: 410,
    scenario: "Hai người vào hàng chờ, được ghép vào một ván do một game server sở hữu, mỗi nước ghi bền rồi mới phát.",
    context: "Game server giữ ván trong bộ nhớ nhưng không phải nguồn sự thật duy nhất: mỗi nước nằm ở Game DB trước khi được ack. Để ý số `ply` đi kèm mọi nước và lần vào lại.",
    nodes: [
      { id: "pa", x: 80, y: 80, label: "Người chơi A", s: "rating 1510" },
      { id: "pb", x: 80, y: 330, label: "Người chơi B", s: "rating 1490" },
      { id: "gw", x: 285, y: 205, label: "WS gateway", w: 140 },
      { id: "mm", x: 500, y: 70, label: "Matchmaker", s: "Redis ZSET", w: 140 },
      { id: "game", x: 500, y: 205, label: "Game server", s: "chưa có ván", w: 140 },
      { id: "db", x: 710, y: 205, label: "Game DB", s: "games · moves", w: 140 },
      { id: "worker", x: 500, y: 340, label: "Archive worker", w: 140 },
      { id: "blob", x: 710, y: 340, label: "PGN archive", w: 140 },
    ],
    links: [
      ["pa", "gw"],
      ["pb", "gw"],
      ["gw", "mm"],
      ["gw", "game"],
      ["mm", "game"],
      ["mm", "db"],
      ["game", "db"],
      ["db", "worker"],
      ["worker", "blob"],
    ],
    variants: [
      {
        name: "Ghép cặp tới hết ván",
        steps: [
          {
            note: "Hai người vào hàng chờ `3+2`, score là rating.",
            msgs: [
              ["pa", "gw", "tìm ván 3+2"],
              ["pb", "gw", "tìm ván 3+2"],
              ["gw", "mm", "ZADD q:3+2 1510 A, 1490 B", "ok"],
            ],
            set: { mm: "q:3+2 có A, B" },
            detail: "Mỗi thể thức một sorted set nên tìm đối thủ là truy vấn theo khoảng score. Khoảng rating chấp nhận nới dần theo thời gian chờ để người rating hiếm vẫn có ván.",
          },
          {
            note: "Lua script **lấy và xoá cả cặp** trong một bước, rồi tạo ván.",
            msgs: [
              ["mm", "db", "INSERT game g1", "ok"],
              ["mm", "game", "sở hữu g1"],
            ],
            set: { mm: "q:3+2 trống", game: "g1 · lượt trắng", db: "g1 ACTIVE" },
            lesson: "Lấy cặp ra khỏi hàng chờ phải là một thao tác atomic, không phải đọc rồi xoá.",
            detail: "Redis chạy cả script mà không xen lệnh khác, nên hai matchmaker không lấy trùng một người. Unique index một-ván-active-mỗi-người ở DB là lưới chặn cuối.",
          },
          {
            note: "A đi `e2e4` kèm **ply 1**; server kiểm luật, trừ đồng hồ, **ghi DB rồi mới ack**.",
            msgs: [
              ["pa", "gw", "move ply 1 e2e4"],
              ["gw", "game", "route theo g1"],
              ["game", "db", "INSERT (g1, ply 1)", "ok"],
              ["game", "gw", "ply 1 + đồng hồ"],
              ["gw", "pa", "ack ply 1", "ok"],
              ["gw", "pb", "ply 1 e2e4", "ok"],
            ],
            set: { game: "g1 · lượt đen", db: "g1: 1 nước" },
            detail: "Server đo thời gian suy nghĩ bằng monotonic clock từ lúc phát nước trước tới lúc nhận nước này, rồi cộng increment 2 giây. Ply sai thứ tự bị từ chối, ply đã có thì trả lại ack cũ.",
          },
          {
            note: "Hết ván: ghi kết quả, worker lưu **PGN bất biến** và cập nhật rating.",
            msgs: [
              ["game", "db", "g1 kết thúc 1-0 + outbox", "ok"],
              ["db", "worker", "sự kiện game_ended"],
              ["worker", "blob", "PUT g1.pgn", "ok"],
              ["worker", "db", "rating Glicko-2", "ok"],
            ],
            set: { game: "chưa có ván", db: "g1 FINISHED" },
            lesson: "Xem lại ván chỉ đọc bản lưu bất biến, không chạm game server.",
            detail: "Outbox ghi cùng transaction với kết quả nên không có ván kết thúc mà thiếu sự kiện. Worker xử lý lặp an toàn vì PGN ghi theo `game_id` và rating cập nhật có khoá theo ván.",
          },
        ],
      },
      {
        name: "Rớt mạng và game server chết",
        steps: [
          {
            note: "B rớt mạng; ván **vẫn chạy**, đồng hồ của B vẫn trừ.",
            msgs: [
              ["gw", "pb", "ply 5", "err"],
            ],
            set: { pb: "mất kết nối", game: "g1 · lượt đen" },
            bad: ["pb"],
            detail: "Gateway phát hiện qua ping/pong không có phản hồi. Dừng đồng hồ khi rớt mạng sẽ bị lợi dụng để kéo dài thời gian.",
          },
          {
            note: "B vào lại với `lastPly=4`; server gửi **nước còn thiếu** và đồng hồ hiện tại.",
            msgs: [
              ["pb", "gw", "resume g1 lastPly=4"],
              ["gw", "game", "route theo g1"],
              ["game", "gw", "ply 5 + đồng hồ"],
              ["gw", "pb", "ply 5 + đồng hồ", "ok"],
            ],
            set: { pb: "rating 1490" },
            detail: "Client chỉ cần nhớ ply cuối đã thấy. Tin rớt trên đường không làm hỏng ván vì luồng nước đi luôn tái dựng được từ ply.",
          },
          {
            note: "**Game server chết** giữa ván; trạng thái trong RAM mất.",
            msgs: [
              ["gw", "game", "move ply 6", "err"],
            ],
            set: { game: "down" },
            bad: ["game"],
            detail: "Ván chỉ mất phần chưa ack. Nước ply 6 chưa được ghi DB nên client chưa nhận ack và sẽ gửi lại.",
          },
          {
            note: "Server mới nhận ván, **dựng lại từ Game DB**; client gửi lại ply 6.",
            msgs: [
              ["db", "game", "moves g1 + deadline", "ok"],
              ["pb", "gw", "move ply 6 (gửi lại)"],
              ["gw", "game", "route tới chủ mới"],
              ["game", "db", "INSERT (g1, ply 6)", "ok"],
              ["game", "gw", "ack ply 6"],
              ["gw", "pb", "ack ply 6", "ok"],
            ],
            set: { game: "g1 · lượt trắng" },
            lesson: "Game server giữ ván để nhanh, DB giữ ván để không mất.",
            detail: "Server mới tính lại đồng hồ từ thời gian còn lại lưu theo nước và mốc wall clock lúc bắt đầu lượt. Khoá `(game_id, ply)` làm lần gửi lại không tạo nước trùng.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Làm sao không ai bị ghép vào hai ván cùng lúc?",
      bad: "Đọc hàng chờ, chọn đối thủ, rồi xoá hai người.",
      good: "Khoá phân tán quanh bước ghép cặp.",
      great: "Lua script lấy và xoá cặp atomic, kèm unique index một ván active mỗi người.",
      why: {
        bad: "Hai matchmaker cùng đọc thấy A rảnh rồi cùng tạo ván với A. Đây là race đọc rồi ghi kinh điển, xảy ra đúng lúc tải cao.",
        good: "Đúng nhưng mọi lượt ghép phải đi qua một khoá nên hàng chờ thành nút thắt. Khoá hết hạn giữa chừng vẫn có thể cho hai bên cùng chạy.",
        great: "Redis chạy cả script không xen lệnh khác (https://redis.io/docs/latest/develop/programmability/eval-intro/), nên lấy theo khoảng score rồi `ZREM` hai người là một bước (https://redis.io/docs/latest/commands/zrange/). Bảng `player_game` có partial unique index trên `player_id WHERE status = 'ACTIVE'` chặn ván thứ hai nếu lớp trên lỗi (https://www.postgresql.org/docs/current/indexes-partial.html).",
      },
    },
    {
      q: "Rớt mạng hoặc game server chết thì nước đi có mất không?",
      bad: "Giữ ván trong RAM của game server, phát nước ngay.",
      good: "Ghi nước vào DB sau khi phát cho đối thủ.",
      great: "Ghi `(game_id, ply)` bền rồi mới ack; client gửi lại theo ply, vào lại bằng `lastPly`.",
      why: {
        bad: "Server chết là mất cả ván. Không có số thứ tự nên client không biết mình đã thấy tới đâu.",
        good: "Hơn mức trên vì server chết sau khi ghi thì ván vẫn còn trong DB. Nhưng server chết giữa lúc phát và lúc ghi thì đối thủ đã thấy một nước mà DB không có, nên hai bàn cờ lệch nhau.",
        great: "Nước chỉ tồn tại với người khác sau khi đã bền. Client gửi lại cùng ply thì `INSERT ... ON CONFLICT DO NOTHING` bỏ bản trùng và server trả lại ack cũ (https://www.postgresql.org/docs/current/sql-insert.html). Ping/pong phát hiện kết nối chết (https://www.rfc-editor.org/rfc/rfc6455#section-5.5.2), lần vào lại chỉ kéo các ply sau `lastPly`.",
      },
    },
    {
      q: "Đồng hồ công bằng thế nào khi mạng mỗi người chậm khác nhau?",
      bad: "Client tự đếm giờ và gửi thời gian còn lại lên.",
      good: "Server đo từ lúc phát nước tới lúc nhận nước kế.",
      great: "Server giữ đồng hồ bằng monotonic clock, bù trễ có trần, deadline hết giờ lưu bền.",
      why: {
        bad: "Client bị sửa được để không bao giờ hết giờ. Hai máy lệch giờ thì không có cách đối chiếu.",
        good: "Công bằng hơn nhưng người mạng chậm bị trừ cả thời gian gói tin đi về. Đo bằng wall clock thì NTP chỉnh giờ cũng làm đồng hồ nhảy.",
        great: "`CLOCK_MONOTONIC` không nhảy khi giờ hệ thống bị chỉnh (https://man7.org/linux/man-pages/man2/clock_gettime.2.html). Phần trễ ước từ RTT (thời gian gói tin đi và về) đo bằng ping/pong được trả lại cho người chơi nhưng có trần để không bị lợi dụng. Hết giờ mà đối thủ không thể chiếu hết thì là hoà theo FIDE Điều 6.9 (https://handbook.fide.com/chapter/E012023).",
      },
    },
    {
      q: "500.000 ván đồng thời: tin của một ván tới đúng server thế nào?",
      bad: "Load balancer chia ngẫu nhiên, mọi server đọc ván từ DB mỗi nước.",
      good: "Sticky session theo người chơi.",
      great: "Ván có đúng một chủ, gateway route theo `game_id` qua bảng sở hữu có lease.",
      why: {
        bad: "Mỗi nước phải đọc lại cả ván và hai nước tới cùng lúc ở hai server có thể cùng được chấp nhận.",
        good: "Hơn mức trên vì mỗi người luôn về cùng một server có sẵn trạng thái trong RAM. Nhưng sticky theo người chứ không theo ván, nên hai người của một ván có thể nằm ở hai server khác nhau và vẫn cần chỗ hợp nhất cùng khoá giữa chúng.",
        great: "Gán ván cho server bằng consistent hashing hoặc bảng sở hữu có lease: với etcd, lease hết hạn khi không nhận keepalive trong TTL và key gắn lease bị xoá, nên server khác nhận ván rồi dựng lại từ DB (https://etcd.io/docs/v3.5/learning/api/). Câu ghi nước kèm epoch (số tăng mỗi lần đổi chủ) để chủ cũ còn sống không ghi được nữa. Xem Lease-based Work Distribution.",
      },
    },
  ],
  sims: ["realtime", "redis-atomic", "idem-retry", "hash-ring", "outbox"],
  tiers: [
    {
      title: "Một ván đúng luật trên một server",
      angle: "Thiết kế tối thiểu: hai người, một server, server quyết định mọi thứ.",
      points: [
        {
          t: "Hai client giữ WebSocket tới server; mỗi nước mang `ply` tăng dần.",
          why: "Polling làm mỗi nước trễ tới một chu kỳ. Ply cho server từ chối nước sai lượt và cho client biết mình đã thấy tới đâu.",
        },
        {
          t: "Server kiểm luật, phát hiện chiếu hết và các luật hoà.",
          why: "Client không đáng tin. Lặp ba lần và 50 nước chỉ hoà khi người chơi đòi; lặp năm lần hoặc 75 nước thì hoà tự động (FIDE Điều 9, https://handbook.fide.com/chapter/E012023).",
        },
        {
          t: "Đồng hồ do server giữ, cộng increment sau mỗi nước.",
          why: "Server trừ thời gian theo lúc nhận nước và lên lịch timer cho deadline của bên đang đi.",
        },
        "Ghép cặp đơn giản: hàng chờ FIFO theo thể thức.",
      ],
    },
    {
      title: "Hàng trăm nghìn ván cùng lúc",
      angle: "Một server không còn đủ: tách kết nối khỏi logic ván và ghép theo rating.",
      points: [
        {
          t: "WS gateway giữ kết nối; game server sở hữu ván, route theo `game_id`.",
          why: "Một triệu kết nối và 67.000 nước/s cần nhiều máy. Tách gateway cho phép deploy logic ván mà không cắt kết nối người chơi. Xem Realtime Gateway Ở Quy Mô Lớn.",
        },
        {
          t: "Hàng chờ là Redis sorted set theo thể thức, score là rating.",
          why: "Tìm đối thủ là truy vấn khoảng score trên `ZADD`/`ZRANGE` (https://redis.io/docs/latest/commands/zadd/). Khoảng chấp nhận nới dần theo thời gian chờ để đổi chất lượng ván lấy thời gian chờ.",
        },
        {
          t: "Move log phân mảnh theo `game_id`; mỗi ván nằm trọn một shard.",
          why: "67.000 câu ghi bền mỗi giây vượt sức một node DB. Mọi nước của một ván cùng shard nên khoá `(game_id, ply)` vẫn kiểm được trong một câu ghi. Xem Sharding & Partitioning.",
        },
        {
          t: "Người xem nhận nước qua pub/sub, tách khỏi đường của hai người chơi.",
          why: "Redis Pub/Sub là at-most-once (https://redis.io/docs/latest/develop/pubsub/), đủ cho người xem vì họ bắt kịp bằng ply. Người chơi vẫn đi đường có ack.",
        },
      ],
    },
    {
      title: "Rớt mạng và server chết giữa ván",
      angle: "Giờ hỏi chuyện gì xảy ra khi kết nối, game server hoặc timer hỏng.",
      points: [
        {
          t: "Vào lại bằng `lastPly`; đồng hồ vẫn chạy khi rớt mạng.",
          why: "Server gửi đủ nước còn thiếu và thời gian hiện tại. Quá một khoảng chờ mà chưa vào lại thì đối thủ được nhận thắng hoặc hoà tuỳ thế cờ.",
        },
        {
          t: "Server chết: lease hết, server khác nhận ván và dựng lại từ DB.",
          why: "Epoch đi kèm mọi câu ghi nước, DB từ chối câu ghi mang epoch cũ. Nhờ vậy chủ cũ bị treo rồi sống lại không ghi đè được nước của chủ mới.",
        },
        {
          t: "Deadline hết giờ lưu bền; job quét ván quá hạn chốt kết quả.",
          why: "Timer chỉ nằm trong RAM thì chết theo server và ván treo mãi. Job quét là lưới an toàn khi không có chủ nào nhận ván.",
        },
      ],
    },
    {
      title: "Ván sạch, rating đúng, vận hành thấy được",
      angle: "Từ đúng và bền sang không bị gian lận và phát hiện sớm khi hỏng.",
      points: [
        {
          t: "Xác thực kết nối WebSocket; chỉ hai người của ván được gửi nước.",
          why: "Danh tính lấy từ token đã kiểm lúc mở kết nối, không lấy từ trường trong tin. Giới hạn tốc độ gửi tin theo kết nối để chặn spam.",
        },
        {
          t: "Phát hiện gian lận chạy bất đồng bộ sau ván, không chặn đường nóng.",
          why: "Phân tích độ khớp với engine và phân bố thời gian nghĩ tốn CPU. Kết quả đưa người xét duyệt, rồi mới hoàn rating cho đối thủ.",
        },
        {
          t: "Rating Glicko-2 cập nhật qua outbox, xử lý lặp an toàn.",
          why: "Người mới bắt đầu ở 1500, RD 350, volatility 0,06; RD tăng khi lâu không chơi (https://www.glicko.net/glicko/glicko2.pdf). Glickman tính theo rating period gồm nhiều ván và khuyên trung bình 10–15 ván mỗi người một kỳ, nên cập nhật sau từng ván là đánh đổi độ chính xác lấy phản hồi tức thì. Khoá theo `game_id` để một ván không cộng rating hai lần.",
        },
        {
          t: "Metric: độ trễ nước p99, lag theo region, số ván không có chủ.",
          why: "Ván không có chủ quá vài giây là tín hiệu sớm nhất của failover hỏng. Không gắn nhãn theo `game_id` để tránh bùng nổ số chuỗi.",
        },
        {
          t: "Deploy game server bằng drain: ngừng nhận ván mới, chuyển ván đang chơi.",
          why: "Pod bị dừng có grace period, mặc định 30 giây, hết hạn thì bị gửi SIGKILL (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/). Ván blitz kéo dài vài phút nên không chờ ván xong được. Server nhả lease để server khác dựng lại ván từ DB, và `terminationGracePeriodSeconds` phải đủ để chuyển hết ván.",
        },
      ],
    },
    {
      title: "Lưu ván lâu dài và mở thêm thể thức",
      angle: "Hệ thống đã chạy: dữ liệu tích luỹ mỗi ngày và sản phẩm cần biến thể mới.",
      points: [
        {
          t: "Ván xong chuyển sang PGN bất biến trên blob, xoá khỏi bảng nước nóng.",
          why: "Khoảng 96 GB mỗi ngày nếu giữ cả ở DB nóng thì chi phí tăng mãi. PGN nén tốt, phục vụ xem lại qua CDN vì không bao giờ đổi.",
        },
        {
          t: "Luật cờ là module theo biến thể, chọn theo `variant` của ván.",
          why: "Chess960 hay thể thức mới chỉ đổi luật và vị trí đầu, không đổi gateway, move log hay đồng hồ.",
        },
        {
          t: "Leaderboard là sorted set theo thể thức, cập nhật sau mỗi lần đổi rating.",
          why: "`ZREVRANK` trả thứ hạng trong O(log N) (https://redis.io/docs/latest/commands/zrevrank/). Bảng lớn có thể chỉ giữ top chính xác, thứ hạng phía dưới làm tròn theo dải.",
        },
        {
          t: "Mở region mới gần người chơi; ghép ưu tiên cùng region.",
          why: "Đồng hồ công bằng phụ thuộc RTT. Ván xuyên region nên đặt game server ở chỗ RTT tới hai người gần bằng nhau.",
        },
      ],
    },
  ],
});
