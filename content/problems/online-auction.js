BK.problem({
  id: "online-auction",
  level: 2,
  title: "Đấu giá trực tuyến (eBay)",
  hi: "online-auction",
  summary: "Nhiều người đặt giá cùng lúc ở giây cuối: giá cao nhất luôn đúng, người bị vượt giá được báo, phiên đóng đúng giờ.",
  topics: ["pattern-contention", "db-locking", "idempotency", "pattern-realtime", "job-scheduling", "outbox-cdc", "notification-system"],
  fr: [
    "Người bán tạo phiên đấu giá với giá khởi điểm và giờ kết thúc cố định",
    "Người mua đặt giá; chỉ nhận khi cao hơn giá cao nhất hiện tại và phiên còn mở",
    "Người xem thấy giá cao nhất cập nhật gần thời gian thực",
    "Người đang dẫn bị vượt giá nhận thông báo",
    "Hết giờ thì phiên đóng, người thắng và người bán được báo",
  ],
  nfr: [
    {
      t: "**Strong consistency** cho giá cao nhất: không lost update, không nhận giá sau giờ đóng",
      why: "Hai bid cùng đọc max cũ rồi cùng ghi thì bid thấp hơn có thể đè bid cao hơn. Sai người thắng là tranh chấp tiền thật, nặng hơn mọi độ trễ.",
    },
    {
      t: "Đặt giá p99 dưới 200 ms kể cả khi một phiên nhận hàng chục bid mỗi giây",
      why: "Giây cuối là lúc tranh nhau; request chậm đồng nghĩa bid tới DB sau giờ đóng và bị từ chối. Tải dồn vào đúng một dòng nên phải giữ lock thật ngắn.",
    },
    {
      t: "Giá mới tới người xem trong khoảng 1 giây; mất kết nối thì bắt kịp được",
      why: "Người xem dựa vào giá hiển thị để quyết định có đặt tiếp không. Kênh realtime có thể rớt tin nên client cần cách hỏi lại từ version đã thấy.",
    },
    {
      t: "Xem phiên và danh sách phải luôn sẵn sàng, chấp nhận dữ liệu cũ vài giây",
      why: "Lượt xem gấp nhiều lần lượt đặt giá. Trang danh sách đọc từ cache hay replica được; chỉ đường đặt giá cần đọc dòng chính.",
    },
  ],
  capacity: "Giả định 10 triệu phiên đang mở, mỗi phiên dài 7 ngày và nhận trung bình 10 bid: 100 triệu bid / 7 ngày ≈ 14 triệu bid/ngày ≈ 165 bid/s, peak ×10 ≈ 1.650 bid/s. Phiên hot nhận 500 bid trong 10 giây cuối = 50 bid/s trên một dòng. Phiên hot có 100.000 người xem; 20 lần đổi giá/s gửi thẳng là 2 triệu tin/s, gộp còn 4 cập nhật/s là 400.000 tin/s. Đóng phiên: 10 triệu / 7 ngày ≈ 1,4 triệu/ngày ≈ 16/s trung bình; nếu 5% dồn vào phút 20:00 thì ~70.000 phiên trong 60 s ≈ 1.200 phiên/s.",
  entities: ["Auction (id, end_at, status, max_bid, leader_id, version)", "Bid (bid_id, auction_id, user_id, amount)", "OutboxEvent", "Notification"],
  api: [
    "POST /auctions { itemId, startPrice, endAt } → 201 { auctionId }",
    "POST /auctions/{id}/bids { bidId, amount } → 201 { maxBid, version } | 409 (thấp hơn) | 410 (đã đóng)",
    "GET /auctions/{id} → { maxBid, leaderId, endAt, status, version, serverTime }",
    "GET /auctions/{id}/stream (SSE, `Last-Event-ID` = version đã thấy)",
  ],
  hldWhy: [
    "**Bid Service** nhận giá bằng một câu `UPDATE` có điều kiện (cao hơn max, còn `OPEN`, chưa tới `end_at`), nên không có lost update và không nhận giá muộn.",
    "**Redis** giữ max đã biết để chặn sớm bid thấp, vì max chỉ tăng nên giá trị cũ không bao giờ chặn nhầm.",
    "**Outbox** ghi cùng transaction với bid để thông báo và cập nhật giá không bị mất khi service crash.",
    "**Realtime GW** đẩy giá qua SSE theo version, gộp nhiều lần đổi giá thành một tin cho phiên hot.",
    "**Close worker** chỉ chốt người thắng sau giờ đóng; giờ đóng thật nằm trong câu ghi bid theo đồng hồ DB.",
  ],
  hld: {
    id: "hld-online-auction",
    title: "HLD — Đấu giá trực tuyến",
    h: 380,
    scenario: "Bid đi qua Bid Service vào một câu ghi có điều kiện; outbox đẩy giá mới tới người xem và báo người bị vượt.",
    context: "Mỗi phiên là một dòng `auctions` với `max_bid` và `version`. Để ý ô Auctions DB đổi `max` và `v`, còn Redis chỉ đi theo sau.",
    nodes: [
      { id: "bidder", x: 70, y: 70, label: "Người đặt giá" },
      { id: "viewer", x: 70, y: 300, label: "Người xem" },
      { id: "bid", x: 270, y: 70, label: "Bid Service", w: 130 },
      { id: "cache", x: 270, y: 185, label: "Redis", s: "max=100", w: 130 },
      { id: "rt", x: 270, y: 300, label: "Realtime GW", s: "SSE", w: 130 },
      { id: "db", x: 480, y: 70, label: "Auctions DB", s: "max=100 · v7 · OPEN", w: 160 },
      { id: "relay", x: 480, y: 200, label: "Outbox relay", w: 130 },
      { id: "closer", x: 480, y: 310, label: "Close worker", w: 130 },
      { id: "notif", x: 700, y: 200, label: "Notification", w: 130 },
    ],
    links: [
      ["bidder", "bid"],
      ["bid", "cache"],
      ["bid", "db"],
      ["db", "relay"],
      ["relay", "cache"],
      ["relay", "rt"],
      ["relay", "notif"],
      ["rt", "viewer"],
      ["closer", "db"],
      ["notif", "bidder"],
    ],
    variants: [
      {
        name: "Tranh giá giây cuối",
        steps: [
          {
            note: "Bid thấp hơn max đã biết bị **chặn ở Redis**, không chạm DB.",
            msgs: [
              ["bidder", "bid", "C: 90"],
              ["bid", "cache", "GET max"],
              ["cache", "bid", "100"],
              ["bid", "bidder", "409 thấp hơn", "warn"],
            ],
            lesson: "Max chỉ tăng, nên max cũ trong cache vẫn chặn đúng mọi bid thấp hơn nó.",
            detail: "Cache có thể chậm hơn DB nhưng luôn nhỏ hơn hoặc bằng max thật. Bid nhỏ hơn hoặc bằng giá trị đó chắc chắn thua, nên từ chối sớm là an toàn. Bid cao hơn mới cần xuống DB.",
          },
          {
            note: "Hai bid cao tới cùng lúc: cả hai chạy **`UPDATE` có điều kiện** trên cùng dòng.",
            msgs: [
              { par: [["bidder", "bid", "A: 120"], ["bidder", "bid", "B: 115"]] },
              { par: [["bid", "db", "UPDATE … WHERE 120 > max_bid"], ["bid", "db", "UPDATE … WHERE 115 > max_bid"]] },
            ],
            detail: "Điều kiện đầy đủ là `amount > max_bid AND status = 'OPEN' AND clock_timestamp() < end_at`. So sánh và ghi nằm trong một câu, không đọc max lên app rồi mới quyết định. Lock dòng giữ tới khi commit, nên transaction chỉ gồm câu này, bản ghi bid và outbox.",
          },
          {
            note: "A commit trước; B chờ lock rồi **kiểm lại `WHERE`** trên bản mới: 115 > 120 sai, 0 dòng.",
            msgs: [
              ["db", "bid", "A: 1 dòng · v8", "ok"],
              ["db", "bid", "B: 0 dòng", "err"],
              ["bid", "bidder", "A: 201", "ok"],
              ["bid", "bidder", "B: 409 đã bị vượt", "warn"],
            ],
            set: { db: "max=120 · v8 · OPEN" },
            good: ["db"],
            lesson: "Một câu ghi có điều kiện thay cho đọc rồi ghi: không có lost update.",
            detail: "Ở Read Committed, Postgres để câu `UPDATE` thứ hai chờ transaction đầu xong rồi đánh giá lại `WHERE` trên bản mới của dòng. Nhờ vậy B không thể đè 120 bằng 115.",
          },
          {
            note: "Cùng transaction với A có **bản ghi outbox**; relay đẩy giá mới và báo người bị vượt.",
            msgs: [
              ["db", "relay", "outbox: v8 max=120, vượt D"],
              ["relay", "cache", "SET max=120 nếu lớn hơn", "ok"],
              ["relay", "rt", "auction 42 · v8"],
              ["relay", "notif", "báo D bị vượt giá"],
            ],
            set: { cache: "max=120" },
            detail: "Relay so và ghi max trong một Lua script nên chỉ tăng, không bao giờ giảm; event tới trễ không làm cache lùi. Thông báo chống trùng theo `(auction, version)`.",
          },
          {
            note: "Realtime GW **gộp** các lần đổi giá rồi đẩy version mới nhất qua SSE.",
            msgs: [
              ["rt", "viewer", "event id=8 · max=120", "ok"],
              ["notif", "bidder", "D: bạn đã bị vượt giá", "ok"],
            ],
            lesson: "Người xem chỉ cần giá mới nhất, không cần từng bước trung gian.",
            detail: "Phiên hot đổi giá hàng chục lần mỗi giây; gửi bản mới nhất theo nhịp vài trăm ms giảm số tin nhiều lần. `id` của event là version để client nối lại đúng chỗ.",
          },
        ],
      },
      {
        name: "Đóng phiên đúng giờ",
        steps: [
          {
            note: "Bid tới DB sau `end_at` vài chục ms: **`clock_timestamp() < end_at` sai**, bị từ chối.",
            msgs: [
              ["bidder", "bid", "E: 130 (20:00:00.050)"],
              ["bid", "db", "UPDATE … AND clock_timestamp() < end_at"],
              ["db", "bid", "0 dòng", "err"],
              ["bid", "bidder", "410 phiên đã đóng", "warn"],
            ],
            lesson: "Giờ đóng được thực thi ngay trong câu ghi bid, không phụ thuộc job chạy lúc nào.",
            detail: "Đồng hồ DB là mốc duy nhất, không tin client hay từng app server. Không dùng `now()` vì nó cố định từ đầu transaction: bid chờ lock qua giờ đóng vẫn lọt. Phiên vẫn OPEN trong bảng nhưng không ai thắng thêm được.",
          },
          {
            note: "Close worker lấy các phiên đã quá giờ bằng **`FOR UPDATE SKIP LOCKED`**.",
            msgs: [
              ["closer", "db", "SELECT … end_at <= now() AND status='OPEN' FOR UPDATE SKIP LOCKED"],
              ["closer", "db", "UPDATE status='CLOSED' WHERE status='OPEN' + outbox", "ok"],
            ],
            set: { db: "max=120 · v8 · CLOSED" },
            detail: "Nhiều worker cùng quét mà không tranh cùng phiên, vì dòng đang bị worker khác khoá sẽ bị bỏ qua. Bid đang chờ lock của worker sẽ thấy `status = 'CLOSED'` và trả 0 dòng. Người thắng là `leader_id` lúc đóng.",
          },
          {
            note: "Worker crash rồi chạy lại: `WHERE status='OPEN'` khớp **0 dòng**, không đổi gì.",
            msgs: [
              ["closer", "db", "UPDATE status='CLOSED' WHERE status='OPEN'"],
              ["db", "closer", "0 dòng", "ok"],
            ],
            lesson: "Job đóng phiên idempotent: chạy trễ hay chạy hai lần đều cho cùng kết quả.",
            detail: "Job trễ chỉ làm thông báo thắng tới muộn, không đổi người thắng, vì bid muộn đã bị chặn ở bước đầu.",
          },
          {
            note: "Outbox báo **người thắng, người bán** và đẩy trạng thái CLOSED cho người xem.",
            msgs: [
              ["db", "relay", "outbox: closed · winner A"],
              ["relay", "notif", "báo A thắng, báo người bán"],
              ["relay", "rt", "auction 42 · CLOSED"],
              ["rt", "viewer", "event id=9 · CLOSED", "ok"],
            ],
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Hai người đặt giá cùng lúc, giá cao nhất có bị ghi đè không?",
      bad: "Đọc max lên app, so sánh, rồi ghi.",
      good: "`SELECT … FOR UPDATE` rồi so sánh và ghi trong transaction.",
      great: "Một câu `UPDATE` có điều kiện so giá, trạng thái và hạn chót; transaction ngắn gồm bid và outbox.",
      why: {
        bad: "Hai request cùng đọc 100, bid 120 ghi trước, bid 115 ghi sau và đè lên. Đây là lost update kinh điển (xem Dealing with Contention).",
        good: "Đúng, nhưng lock giữ qua nhiều lượt gọi giữa app và DB. Phiên hot dồn khoảng 50 bid/s vào một dòng, nên các bid xếp hàng sau lock đó và p99 dễ vượt mức 200 ms.",
        great: "So sánh nằm trong `WHERE` nên không có lượt đọc lên app rồi mới quyết định; lock dòng vẫn giữ tới commit nên transaction phải ngắn. Ở Read Committed, câu `UPDATE` thứ hai chờ rồi đánh giá lại `WHERE` trên bản mới (https://www.postgresql.org/docs/current/transaction-iso.html). Trả 0 dòng nghĩa là đã bị vượt hoặc phiên đã đóng.",
      },
    },
    {
      q: "Phiên hot nhận hàng chục bid mỗi giây ở giây cuối, một dòng chịu sao nổi?",
      bad: "Đưa mọi bid vào DB và tăng connection pool.",
      good: "Giữ câu ghi ngắn và giới hạn số bid của mỗi người.",
      great: "Chặn sớm bid thấp bằng max đã cache, chỉ bid có thể thắng mới chạm dòng nóng.",
      why: {
        bad: "Mọi bid vẫn xếp hàng trên cùng một row lock; thêm connection chỉ thêm người chờ. Pool cạn kéo theo cả các phiên khác.",
        good: "Lock ngắn và rate limit theo người giảm hàng đợi, nhưng bid đã thua chắc vẫn tốn một lượt khoá dòng.",
        great: "Max chỉ tăng nên giá trị cũ trong Redis vẫn chặn đúng mọi bid thấp hơn; DB vẫn là nơi quyết định. Relay cập nhật max bằng Lua script so rồi ghi, chạy nguyên tử nên cache không lùi (https://redis.io/docs/latest/develop/programmability/eval-intro/). Dòng nóng chỉ thấy số ít bid thật sự cao hơn.",
      },
    },
    {
      q: "Làm sao đóng phiên đúng giờ khi job có thể chạy trễ hoặc chạy hai lần?",
      bad: "Cron mỗi phút quét và đóng; bid vẫn được nhận tới khi job chạy.",
      good: "Đặt delayed job đúng `end_at` cho mỗi phiên.",
      great: "Kiểm `status = 'OPEN'` và `clock_timestamp() < end_at` trong câu ghi bid; job chỉ chốt, idempotent và quét bù.",
      why: {
        bad: "Phiên thật sự đóng trễ tới gần một phút, người đặt giá sau giờ vẫn có thể thắng. Giờ đóng trở thành giờ job chạy.",
        good: "Chính xác hơn, nhưng job vẫn có thể trễ khi hàng đợi dồn vào giờ tròn, hoặc mất khi worker chết. Trong lúc đó bid vẫn lọt vào.",
        great: "Giờ đóng nằm trong dữ liệu nên job trễ chỉ làm thông báo trễ; câu ghi dùng `clock_timestamp()` vì `now()` cố định từ đầu transaction (https://www.postgresql.org/docs/current/functions-datetime.html). Nhiều worker lấy việc bằng `FOR UPDATE SKIP LOCKED` (https://www.postgresql.org/docs/current/sql-select.html); `WHERE status='OPEN'` khiến chạy lại không đổi gì. Xem Job Scheduling & Delayed Jobs.",
      },
    },
    {
      q: "Báo bị vượt giá và cập nhật giá cho người xem thế nào để không mất tin?",
      bad: "Bid Service gọi push và gửi WebSocket ngay trong request đặt giá.",
      good: "Publish giá mới lên Pub/Sub cho các realtime server.",
      great: "Outbox cùng transaction, Pub/Sub chỉ để tăng tốc, client bắt kịp theo version, thông báo chống trùng.",
      why: {
        bad: "Request đặt giá chậm theo dịch vụ ngoài; crash sau commit mà trước khi gửi thì người bị vượt không bao giờ biết.",
        good: "Tách được đường gửi, nhưng Redis Pub/Sub là at-most-once: subscriber rớt mạng thì tin mất hẳn (https://redis.io/docs/latest/develop/pubsub/).",
        great: "Outbox bảo đảm event tồn tại khi bid đã commit (xem Outbox & CDC). SSE gửi version làm `id`, client nối lại kèm `Last-Event-ID` để server gửi bù (https://html.spec.whatwg.org/multipage/server-sent-events.html). Thông báo khử trùng theo `(auction, version)` và gộp khi một người bị vượt liên tục.",
      },
    },
  ],
  sims: ["seat", "redis-atomic", "outbox", "idem-retry", "realtime"],
  tiers: [
    {
      title: "Đặt giá đúng cho một phiên",
      angle: "Thiết kế tối thiểu trên một DB: giá cao nhất đúng và không nhận giá sau giờ đóng.",
      points: [
        {
          t: "Nhận bid bằng một câu `UPDATE` có điều kiện: cao hơn `max_bid`, còn `OPEN`, chưa tới `end_at`.",
          why: "So sánh và ghi trong một câu nên hai bid đồng thời không đè nhau. Hạn chót theo `clock_timestamp()` của DB, không theo client.",
        },
        {
          t: "Mỗi bid có `bid_id` do client sinh, unique trong bảng `bids`.",
          why: "Tra `bid_id` trước câu ghi có điều kiện: đã có thì trả kết quả cũ. Không vậy thì retry của bid đang dẫn gặp `amount > max_bid` sai và nhận 409 nhầm (xem Idempotency).",
        },
        "Trang phiên tự hỏi lại giá vài giây một lần; job định kỳ đóng các phiên đã quá giờ.",
      ],
    },
    {
      title: "Giây cuối của phiên hot",
      angle: "Tải dồn vào một dòng và một phiên có hàng trăm nghìn người xem cùng lúc.",
      points: [
        {
          t: "Chặn sớm bid thấp bằng max đã cache trong Redis.",
          why: "Giây cuối dồn khoảng 50 bid/s vào một phiên, phần lớn đã thua chắc. Max chỉ tăng nên cache cũ không chặn nhầm bid có thể thắng, và dòng nóng chỉ còn nhận số ít bid thật sự cao hơn.",
        },
        {
          t: "Đẩy giá qua SSE và gộp nhiều lần đổi giá thành một tin theo nhịp.",
          why: "Polling của 100.000 người xem tạo tải đọc cố định kể cả khi giá không đổi. Gửi thẳng 20 lần đổi giá/s là 2 triệu tin/s; gộp còn 4 cập nhật/s thì còn 400.000 tin/s. Xem Realtime Updates.",
        },
        {
          t: "Nhiều close worker lấy việc song song bằng `FOR UPDATE SKIP LOCKED`.",
          why: "Phiên thường dồn kết thúc vào giờ tròn, cỡ 1.200 phiên/s trong phút đó; một worker tuần tự sẽ chốt trễ hàng phút. Dòng đã bị worker khác khoá được bỏ qua thay vì chờ.",
        },
        "Trang danh sách và tìm kiếm đọc từ replica hoặc cache, không chạm dòng đang tranh giá.",
      ],
    },
    {
      title: "Crash, retry và mất kết nối",
      angle: "Giờ hỏi chuyện gì xảy ra khi request lặp, relay chết, worker chết hoặc client rớt mạng.",
      points: [
        {
          t: "Bid, bản ghi outbox và thay đổi `max_bid` commit trong cùng transaction.",
          why: "Crash sau commit thì relay vẫn còn event để gửi; không có bid thắng nào mà người bị vượt không được báo.",
        },
        {
          t: "Job đóng phiên idempotent nhờ `WHERE status='OPEN'`, có quét bù phiên quá giờ còn mở.",
          why: "Job trễ, chạy hai lần hay worker chết giữa chừng chỉ làm kết quả tới muộn. Người thắng không đổi vì bid muộn đã bị chặn trong câu ghi.",
        },
        {
          t: "Client nối lại SSE kèm `Last-Event-ID` để nhận phần đã lỡ.",
          why: "Pub/Sub giữa các realtime server là at-most-once nên tin có thể mất. Version trong event cho client biết mình đang thiếu gì.",
        },
        "Redis chết thì bỏ bước chặn sớm và xuống thẳng DB; chậm hơn nhưng vẫn đúng.",
      ],
    },
    {
      title: "Bid là cam kết, phải chống lạm dụng",
      angle: "Từ \"đúng khi mọi người chơi đẹp\" sang \"không bị lợi dụng và quan sát được\".",
      points: [
        {
          t: "Rate limit bid theo người dùng và theo phiên; chặn người bán tự đặt giá cho phiên của mình.",
          why: "Bot có thể dồn bid để chiếm dòng nóng. Tự đẩy giá (shill bidding) qua tài khoản phụ cần phát hiện bằng phân tích quan hệ tài khoản, khó chặn hết bằng luật đơn giản.",
        },
        {
          t: "Lịch sử bid chỉ thêm, không sửa; mỗi bid ghi ai, lúc nào theo đồng hồ DB.",
          why: "Khi có tranh chấp người thắng, bản ghi này là bằng chứng. Thời điểm lấy từ DB nên cùng mốc với điều kiện đóng phiên.",
        },
        {
          t: "Theo dõi độ trễ đóng phiên, tỉ lệ bid bị chặn sớm, độ trễ thông báo.",
          why: "Độ trễ từ `end_at` tới CLOSED tăng là dấu hiệu worker thiếu hoặc kẹt. Tỉ lệ chặn sớm giảm nghĩa là cache đang lệch xa DB.",
        },
      ],
    },
    {
      title: "Thêm luật đấu giá mà không đổi lõi",
      angle: "Hệ thống đã chạy: thêm tính năng sản phẩm và giảm chi phí lưu trữ mà vẫn giữ một câu ghi.",
      points: [
        {
          t: "Automatic bidding: người mua đặt mức tối đa ẩn, hệ thống tự nâng giá thay họ theo bước.",
          why: "eBay tự đặt giá theo bước để giữ người mua dẫn đầu nhưng không vượt mức tối đa của họ (https://www.ebay.com/help/buying/auctions/automatic-bidding?id=4014). Tính giá mới vẫn nằm trong cùng transaction với câu ghi có điều kiện.",
        },
        {
          t: "Soft close: bid trong vài phút cuối gia hạn `end_at`, là lựa chọn sản phẩm.",
          why: "Gia hạn giảm lợi thế đặt giá giây cuối nhưng phiên kết thúc khó đoán hơn. Cập nhật `end_at` nằm ngay trong câu ghi bid nên close worker không cần đổi.",
        },
        {
          t: "Chuyển phiên đã đóng và bid cũ sang kho rẻ hơn, phân vùng bảng `bids` theo thời gian.",
          why: "Dữ liệu nóng chỉ là các phiên đang mở; phiên đã đóng hầu như chỉ được đọc khi tra lịch sử hoặc tranh chấp.",
        },
      ],
    },
  ],
});
