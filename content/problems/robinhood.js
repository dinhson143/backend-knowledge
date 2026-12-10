BK.problem({
  id: "robinhood",
  level: 3,
  title: "Stock Trading App (Robinhood)",
  hi: "robinhood",
  summary: "Broker cho user xem giá realtime và đặt, huỷ lệnh qua sàn bên ngoài, với trạng thái lệnh chính xác và không lệnh nào bị gửi hai lần.",
  topics: ["pattern-realtime", "realtime-gateway-scale", "idempotency", "ood-state-machine", "outbox-cdc", "pattern-contention", "money-ledger"],
  fr: [
    "User xem giá cổ phiếu cập nhật realtime trên màn hình đang mở",
    "User đặt lệnh market hoặc limit; broker chuyển lệnh tới sàn bên ngoài",
    "User huỷ lệnh còn đang mở",
    "User thấy trạng thái lệnh (đã nhận, khớp một phần, khớp hết, đã huỷ, bị từ chối) gần realtime",
    "Ngoài phạm vi: giao dịch ngoài giờ, quyền chọn, crypto, sổ lệnh realtime, tự vận hành sàn",
  ],
  nfr: [
    {
      t: "Trạng thái lệnh **chính xác** và không mất fill nào",
      why: "Báo sai số lượng đã khớp làm sai sức mua và danh mục của user. Với lệnh, consistency quan trọng hơn availability: thà báo trễ vài giây còn hơn báo sai.",
    },
    {
      t: "**Không đặt trùng** lệnh dù user bấm hai lần, app retry hay gọi sàn bị timeout",
      why: "Lệnh trùng là mua gấp đôi bằng tiền thật và không rút lại được sau khi khớp. Mỗi tầng cần một id ổn định để nhận ra lần gửi lặp.",
    },
    {
      t: "Giá tới client trong khoảng 1 giây; mất một tick giá là chấp nhận được",
      why: "Giá hiển thị chỉ để tham khảo, tick sau ghi đè tick trước. Với giá, availability và độ trễ quan trọng hơn giao đủ từng tick.",
    },
    {
      t: "Chịu được burst lúc mở phiên",
      why: "Lệnh và kết nối dồn vào vài chục phút đầu phiên. Thiết kế theo peak đầu phiên, không theo trung bình ngày.",
    },
  ],
  capacity: "Giả định 5 triệu DAU, peak 2 triệu kết nối giá cùng lúc, mỗi màn hình xem 10 mã. Feed: 10.000 mã, gộp còn tối đa 1 cập nhật/mã/giây = 10.000 tin/s vào hệ thống. Fan-out: 2 triệu × 10 = 20 triệu cập nhật/s nếu gửi riêng từng mã; gộp mỗi client một frame/giây thì còn 2 triệu frame/s, tức 50.000 frame/s cho mỗi gateway giữ 50.000 kết nối (40 gateway). Lệnh: 5 triệu × 4 = 20 triệu lệnh/ngày; 30% dồn vào 30 phút đầu = 6 triệu / 1.800 s ≈ 3.300 lệnh/s, peak ×3 ≈ 10.000/s. Mỗi lệnh ~3 execution report = 60 triệu/ngày; 20 triệu lệnh × 1 KB = 20 GB/ngày, ~5 TB/năm với 252 ngày giao dịch.",
  entities: ["Order (id, clOrdId, accountId, symbol, side, qty, type, limitPrice, status, filledQty)", "Execution (execId, orderId, qty, price)", "BuyingPower (accountId, available, reserved)", "PriceSnapshot (symbol, last, ts)", "OutboxEvent"],
  api: [
    "GET /prices/stream?symbols=ABC,XYZ (SSE) → event { symbol, last, ts }",
    "POST /orders { clientOrderId, symbol, side, qty, type, limitPrice? } → 202 { orderId, status: PENDING_NEW }",
    "DELETE /orders/{id} → 202 { status: PENDING_CANCEL }",
    "GET /orders/{id} và GET /orders?status=open (nguồn sự thật khi app kết nối lại)",
  ],
  hldWhy: [
    "**Price Service** là nơi duy nhất nhận feed giá từ sàn, gộp tick theo mã rồi publish lên kênh theo mã.",
    "**Price Gateway** giữ kết nối SSE và chỉ subscribe các mã mà client của nó đang xem.",
    "**Order Service** ghi lệnh kèm `clOrdId` vào **Orders DB** trước khi gửi, để mọi lần retry dùng lại đúng id đó.",
    "**Exchange Gateway** giữ FIX session với sàn và áp từng execution report vào state machine của lệnh.",
    "Cập nhật trạng thái ghi cùng **outbox** trong một transaction, relay mới đẩy sang Pub/Sub để báo app.",
  ],
  hld: {
    id: "hld-robinhood",
    title: "HLD — Stock Trading App",
    h: 420,
    scenario: "Giá đi từ sàn qua Price Service và Pub/Sub tới app; lệnh đi App → Order Service → Exchange Gateway → sàn, trạng thái quay về qua DB và outbox.",
    context: "Broker không khớp lệnh, sàn bên ngoài mới khớp. Để ý ô Orders DB: trạng thái lệnh chỉ đổi khi có execution report từ sàn, không đổi khi app hay Order Service đoán.",
    nodes: [
      { id: "app", x: 80, y: 200, label: "App" },
      { id: "pgw", x: 280, y: 70, label: "Price Gateway", s: "SSE", w: 140 },
      { id: "pubsub", x: 480, y: 70, label: "Pub/Sub", s: "kênh theo mã" },
      { id: "price", x: 680, y: 70, label: "Price Service", s: "gộp tick" },
      { id: "order", x: 280, y: 330, label: "Order Service", w: 140 },
      { id: "db", x: 480, y: 330, label: "Orders DB", s: "lệnh · outbox" },
      { id: "egw", x: 600, y: 200, label: "Exchange Gateway", s: "FIX session", w: 150 },
      { id: "exch", x: 720, y: 330, label: "Sàn (bên ngoài)" },
    ],
    links: [
      ["exch", "price"],
      ["price", "pubsub"],
      ["pubsub", "pgw"],
      ["pgw", "app"],
      ["app", "order"],
      ["order", "db"],
      ["order", "egw"],
      ["egw", "exch"],
      ["egw", "db"],
      ["db", "pubsub"],
    ],
    variants: [
      {
        name: "Giá realtime",
        steps: [
          {
            note: "Sàn đẩy feed giá; **chỉ Price Service** nhận và gộp tick theo mã.",
            msgs: [
              ["exch", "price", "tick ABC ×40 trong 1 s"],
              ["price", "pubsub", "ABC: giá mới nhất", "ok"],
            ],
            set: { price: "ABC gộp 40 → 1" },
            detail: "Gộp (conflation) giữ giá mới nhất mỗi mã trong mỗi cửa sổ, vì tick cũ đã bị tick mới ghi đè. Chỉ một consumer nhận feed nên số kết nối tới sàn không tăng theo số gateway.",
          },
          {
            note: "Gateway chỉ subscribe **mã có client đang xem**, rồi gửi mỗi client một frame.",
            msgs: [
              ["pubsub", "pgw", "kênh ABC"],
              ["pgw", "app", "SSE: ABC, XYZ (1 frame)", "ok"],
            ],
            lesson: "Fan-out theo mã ở Pub/Sub, theo client ở gateway; không fan-out theo user ở tầng giữa.",
            detail: "Gateway đếm số client xem mỗi mã, hết người xem thì unsubscribe. Gom nhiều mã vào một frame mỗi giây giảm số lần ghi socket từ 10 xuống 1 cho mỗi client.",
          },
          {
            note: "Client chậm: gateway **giữ giá mới nhất**, bỏ tick cũ thay vì xếp hàng.",
            msgs: [
              ["pgw", "app", "buffer đầy, ghi đè tick", "warn"],
            ],
            set: { pgw: "conflate client chậm" },
            detail: "Xếp hàng mọi tick cho client chậm làm gateway hết RAM và client nhận giá đã cũ. Giá chịu được mất tick nên ghi đè là đúng, khác hẳn trạng thái lệnh.",
          },
        ],
      },
      {
        name: "Đặt lệnh tới khi khớp",
        steps: [
          {
            note: "App gửi `clientOrderId`; Order Service **ghi lệnh và `clOrdId` trước** khi gọi sàn.",
            msgs: [
              ["app", "order", "POST /orders key=k1"],
              ["order", "db", "INSERT PENDING_NEW clOrdId=c1", "ok"],
              ["order", "app", "202 PENDING_NEW", "ok"],
            ],
            set: { db: "c1 PENDING_NEW" },
            detail: "Unique constraint trên `(accountId, clientOrderId)` chặn bấm hai lần. Lệnh đã bền trước khi rời hệ thống, nên crash ở bước sau vẫn biết phải hỏi sàn về `c1`.",
          },
          {
            note: "Exchange Gateway gửi lệnh qua FIX; sàn trả **execution report New**.",
            msgs: [
              ["order", "egw", "gửi c1"],
              ["egw", "exch", "NewOrderSingle c1"],
              ["exch", "egw", "ExecReport New", "ok"],
              ["egw", "db", "c1 → NEW + outbox", "ok"],
            ],
            set: { db: "c1 NEW" },
            detail: "Trạng thái chỉ đổi theo report của sàn. Cập nhật và bản ghi outbox nằm trong một transaction để app không bao giờ thấy trạng thái chưa bền.",
          },
          {
            note: "Fill tới từng phần; mỗi fill có **ExecID** riêng và được dedup.",
            msgs: [
              ["exch", "egw", "Fill 40/100 exec=e1"],
              ["egw", "db", "INSERT e1, filled=40", "ok"],
              ["exch", "egw", "Fill 40/100 exec=e1 (lặp)", "warn"],
              ["egw", "db", "e1 đã có, bỏ qua", "ok"],
            ],
            set: { db: "c1 PARTIAL 40/100" },
            lesson: "Fill tới at-least-once: dedup theo ExecID, cộng filledQty đúng một lần.",
            detail: "Unique trên `execId` biến report lặp thành no-op. Bảng Execution chỉ nhận report fill: report trả lời `OrderStatusRequest` (ExecType=I) có ExecID là 0 trong FIX 4.4 nên không được ghi vào đây (https://www.onixs.biz/fix-dictionary/4.4/tagnum_17.html). Nếu cộng dồn mà không dedup, report gửi lại sau reconnect làm số đã khớp vượt quá thực tế.",
          },
          {
            note: "Fill cuối về: **FILLED**, relay báo app qua Pub/Sub.",
            msgs: [
              ["exch", "egw", "Fill 60/100 exec=e2"],
              ["egw", "db", "c1 → FILLED + outbox", "ok"],
              ["db", "pubsub", "user:42 c1 FILLED"],
              ["pubsub", "pgw", "c1 FILLED"],
              ["pgw", "app", "c1 FILLED", "ok"],
            ],
            set: { db: "c1 FILLED 100/100" },
            detail: "Pub/Sub có thể mất tin, nên app coi push là gợi ý và đọc lại `GET /orders` khi kết nối lại. DB vẫn là nguồn sự thật.",
          },
        ],
      },
      {
        name: "Timeout và huỷ chạy đua với fill",
        steps: [
          {
            note: "Gửi lệnh tới sàn bị **timeout**: kết quả là chưa biết, không phải thất bại.",
            msgs: [
              ["egw", "exch", "NewOrderSingle c2"],
              ["exch", "egw", "timeout", "err"],
            ],
            set: { db: "c2 UNKNOWN" },
            bad: ["egw"],
            detail: "Sàn có thể đã nhận lệnh. Gửi lại với id mới là cách đặt trùng phổ biến nhất.",
          },
          {
            note: "Hỏi lại sàn bằng **cùng `clOrdId`** thay vì gửi lệnh mới.",
            msgs: [
              ["egw", "exch", "OrderStatusRequest c2"],
              ["exch", "egw", "ExecReport New", "ok"],
              ["egw", "db", "c2 → NEW", "ok"],
            ],
            set: { db: "c2 NEW" },
            lesson: "Timeout gọi ra ngoài thì hỏi trạng thái theo id cũ, không gửi lệnh mới với id mới.",
            detail: "Một job quét lệnh UNKNOWN hoặc PENDING_NEW quá hạn và hỏi sàn, nên crash giữa chừng cũng được xử lý.",
          },
          {
            note: "User huỷ: lệnh vào **PENDING_CANCEL**, chưa phải CANCELED.",
            msgs: [
              ["app", "order", "DELETE c2"],
              ["order", "db", "c2 → PENDING_CANCEL", "ok"],
              ["order", "egw", "huỷ c2"],
              ["egw", "exch", "CancelRequest c3 (orig c2)"],
            ],
            set: { db: "c2 PENDING_CANCEL" },
            detail: "Yêu cầu huỷ có id riêng `c3` và trỏ về lệnh gốc. Sàn có thể đã khớp lệnh trước khi nhận yêu cầu huỷ.",
          },
          {
            note: "Fill thắng cuộc đua: lệnh thành **FILLED**, yêu cầu huỷ bị từ chối.",
            msgs: [
              ["exch", "egw", "Fill 100/100 exec=e3"],
              ["egw", "db", "c2 → FILLED", "ok"],
              ["exch", "egw", "CancelReject c3", "warn"],
              ["egw", "db", "giữ FILLED", "ok"],
            ],
            set: { db: "c2 FILLED" },
            lesson: "State machine chỉ đi tới: FILLED là trạng thái cuối, report tới sau không kéo lệnh lùi.",
            detail: "App báo user rằng huỷ không thành vì lệnh đã khớp. Đánh dấu CANCELED ngay lúc bấm sẽ báo sai trong đúng trường hợp này.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Đẩy giá realtime cho 2 triệu client thế nào?",
      bad: "Mỗi client poll REST mỗi giây.",
      good: "SSE, mỗi gateway tự nghe feed giá của sàn.",
      great: "Một Price Service gộp tick, Pub/Sub theo mã, gateway subscribe theo nhu cầu và gửi một frame mỗi client.",
      why: {
        bad: "2 triệu request/s chỉ để hỏi giá, phần lớn trả về giá không đổi. Mỗi request tốn header, auth và một lượt DB hoặc cache.",
        good: "SSE (Server-Sent Events) là kết nối một chiều từ server tới client, hợp với giá chỉ cần đẩy xuống (https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events). Server chỉ gửi khi giá đổi nên hết 2 triệu request/s hỏi lại. Nhưng 40 gateway cùng nghe feed nghĩa là 40 kết nối tới sàn và mỗi gateway xử lý cả 10.000 mã.",
        great: "Chỉ một kết nối feed tới sàn, Price Service gộp còn 10.000 tin/s rồi publish theo mã; gateway chỉ subscribe mã có client xem và gom 10 mã vào một frame, nên giá tới client trong khoảng 1 giây. Redis Pub/Sub là at-most-once (https://redis.io/docs/latest/develop/pubsub/), chấp nhận được vì tick sau thay tick trước. Xem Realtime Gateway Ở Quy Mô Lớn.",
      },
    },
    {
      q: "Làm sao biết trạng thái lệnh chính xác?",
      bad: "Lấy trạng thái từ response đồng bộ khi gửi lệnh.",
      good: "Lưu mỗi execution report vào DB khi nhận.",
      great: "State machine chỉ đi tới, dedup theo ExecID, outbox báo app, đối soát với sàn.",
      why: {
        bad: "Response gửi lệnh chỉ nói sàn đã nhận; khớp xảy ra sau đó, có thể từng phần, có thể nhiều giờ sau. Trạng thái thật đến qua execution report.",
        good: "Đúng nguồn, nhưng report có thể lặp sau reconnect hoặc tới lệch thứ tự. Ghi đè mù quáng làm filledQty cộng hai lần hoặc FILLED bị kéo về PARTIAL.",
        great: "Ví dụ với FIX 4.4: ExecID là duy nhất trong ngày giao dịch hoặc vòng đời lệnh nhiều ngày, nên dùng làm unique key cho fill (https://www.onixs.biz/fix-dictionary/4.4/tagnum_17.html). Trạng thái lệnh theo các giá trị OrdStatus (https://www.onixs.biz/fix-dictionary/4.4/tagnum_39.html) và chỉ cho chuyển đi tới, nên report lặp hay tới muộn không cộng filledQty hai lần, không kéo FILLED lùi. Cuối ngày so số đã khớp với báo cáo của sàn, xem Money, Ledger & Reconciliation.",
      },
    },
    {
      q: "Gọi sàn bị timeout, làm sao không đặt trùng lệnh?",
      bad: "Retry bằng một lệnh mới.",
      good: "App gửi idempotency key để chặn bấm hai lần.",
      great: "Ghi lệnh kèm `clOrdId` trước khi gửi; timeout thì hỏi trạng thái theo id cũ.",
      why: {
        bad: "Sàn có thể đã nhận lệnh đầu, chỉ response bị rớt. Lệnh mới với id mới là lệnh thứ hai, và sàn không có cách nào biết đó là lặp.",
        good: "Chặn được trùng từ app tới broker (https://docs.stripe.com/api/idempotent_requests), nhưng không bảo vệ chặng broker tới sàn. Crash sau khi gửi mà chưa ghi id thì vẫn không biết đã gửi gì.",
        great: "ClOrdID phải duy nhất trong ngày giao dịch (https://www.onixs.biz/fix-dictionary/4.4/tagnum_11.html), nên ghi trước khi gửi rồi mọi retry dùng lại nó. Timeout thì gửi Order Status Request theo ClOrdID (https://www.onixs.biz/fix-dictionary/4.4/msgtype_h_72.html), nên cả chặng broker tới sàn và crash giữa chừng đều không sinh lệnh thứ hai. Ví dụ dùng giao thức FIX 4.4; sàn khác có API riêng nhưng cùng nguyên tắc.",
      },
    },
    {
      q: "User huỷ đúng lúc lệnh đang khớp thì sao?",
      bad: "Đánh dấu CANCELED ngay khi user bấm.",
      good: "Chờ sàn xác nhận rồi mới đổi trạng thái.",
      great: "PENDING_CANCEL, yêu cầu huỷ có id riêng, kết thúc ở CANCELED hoặc FILLED tuỳ report của sàn.",
      why: {
        bad: "Sàn có thể đã khớp trước khi nhận yêu cầu huỷ. App báo đã huỷ trong khi user thật ra đã mua.",
        good: "Đúng hướng, nhưng thiếu trạng thái trung gian thì app không biết hiện gì, và fill tới trong lúc chờ dễ bị áp sai.",
        great: "Trong FIX 4.4, Order Cancel Request có ClOrdID mới, OrigClOrdID trỏ lệnh cần huỷ, và huỷ toàn bộ phần chưa khớp (https://www.onixs.biz/fix-dictionary/4.4/msgtype_f_70.html). Sàn từ chối thì gửi Order Cancel Reject, lệnh giữ trạng thái thật. PENDING_CANCEL cho app hiện \"đang huỷ\" và vẫn áp đúng fill tới trong lúc chờ, xem State machine trong LLD.",
      },
    },
  ],
  sims: ["realtime", "idem-retry", "outbox"],
  tiers: [
    {
      title: "Đặt lệnh và xem giá cho vài user",
      angle: "Thiết kế tối thiểu chạy đúng với một sàn và ít user, chưa lo tải.",
      points: [
        {
          t: "Order Service lưu lệnh vào DB rồi mới gửi sang sàn.",
          why: "Lệnh có bản ghi trước khi rời hệ thống thì luôn tra được, kể cả khi bước gửi lỗi.",
        },
        {
          t: "Trạng thái lệnh lấy từ execution report của sàn, không tự suy ra.",
          why: "Broker không khớp lệnh nên không biết khi nào lệnh khớp. Trạng thái tự đoán sẽ lệch ngay khi lệnh khớp từng phần.",
        },
        {
          t: "App poll giá vài giây một lần là đủ ở quy mô nhỏ.",
          why: "Vài trăm user poll không đáng kể và đơn giản để vận hành. Chuyển sang push khi số kết nối tăng, xem Realtime Updates.",
        },
      ],
    },
    {
      title: "Mở phiên: hàng triệu kết nối",
      angle: "Tải dồn vào đầu phiên, cả kết nối giá lẫn lệnh mới.",
      points: [
        {
          t: "App mở màn hình thì lấy snapshot giá từ cache, rồi chỉ nhận thay đổi qua SSE.",
          why: "Không phải chờ tick kế tiếp mới có giá để hiện. Snapshot đọc từ cache nên không chạm tới sàn hay Price Service.",
        },
        {
          t: "Price Gateway sau load balancer, không giữ trạng thái bền, scale theo số kết nối.",
          why: "Gateway chỉ giữ kết nối và danh sách mã client đang xem, mất gateway thì client kết nối lại nơi khác và subscribe lại.",
        },
        {
          t: "Partition lệnh theo `accountId` để giữ thứ tự trong một account và chia tải giữa các worker.",
          why: "Lệnh của cùng account cần đi đúng thứ tự để kiểm tra sức mua đúng. Account khác nhau xử lý song song được.",
        },
        "Lịch sử lệnh đọc từ replica; lệnh đang mở và ghi trạng thái chỉ đi qua primary.",
      ],
    },
    {
      title: "Mất kết nối với sàn giữa phiên",
      angle: "Hỏng ở ranh giới với hệ thống bên ngoài và ở các thành phần trung gian.",
      points: [
        {
          t: "FIX session đứt rồi nối lại: phát hiện gap sequence và xin gửi lại report đã lỡ.",
          why: "Trong FIX, mỗi message có số thứ tự; thấy gap thì gửi Resend Request để sàn phát lại (https://www.onixs.biz/fix-dictionary/4.4/msgtype_2_2.html). Report phát lại được dedup theo ExecID.",
        },
        {
          t: "Job quét lệnh kẹt ở PENDING_NEW hoặc UNKNOWN quá hạn và hỏi sàn.",
          why: "Exchange Gateway crash giữa lúc gửi để lại lệnh chưa rõ kết quả. Quét định kỳ đảm bảo mọi lệnh tới được trạng thái thật.",
        },
        {
          t: "Pub/Sub mất tin thì app đọc lại trạng thái lệnh khi kết nối lại.",
          why: "Push chỉ là gợi ý; DB là nguồn sự thật. Outbox giữ sự kiện tới khi relay đẩy xong, xem Outbox & CDC.",
        },
        "Price Service chết: app vẫn hiện giá cuối kèm thời điểm cập nhật để user biết giá đã cũ.",
      ],
    },
    {
      title: "Không lệnh nào vượt sức mua",
      angle: "Từ đúng và bền sang chặn lạm dụng, kiểm soát rủi ro và quan sát được.",
      points: [
        {
          t: "Giữ sức mua trong cùng transaction tạo lệnh.",
          why: "Hai lệnh song song đọc cùng số dư rồi cùng qua kiểm tra là lost update. Câu UPDATE có điều kiện `available >= cost` chặn được, xem Dealing with Contention.",
        },
        {
          t: "Audit log append-only cho mọi lệnh, yêu cầu huỷ và execution report.",
          why: "Tranh chấp với user hay kiểm toán cần dựng lại đúng chuỗi sự kiện. Lưu report thô của sàn, không chỉ trạng thái cuối.",
        },
        {
          t: "Metric: số lệnh UNKNOWN, tuổi PENDING_CANCEL, độ trễ feed giá, gap sequence FIX.",
          why: "Lệnh kẹt ở trạng thái trung gian là tín hiệu sớm nhất của lỗi kết nối sàn, trước khi user khiếu nại.",
        },
        "Kill switch tạm dừng gửi lệnh mới tới một sàn khi kết nối hoặc dữ liệu bất thường.",
      ],
    },
    {
      title: "Thêm sàn, thêm loại lệnh",
      angle: "Hệ thống đã chạy: mở rộng mà không viết lại lõi và giữ chi phí lưu trữ, băng thông.",
      points: [
        {
          t: "Mỗi sàn là một adapter sau cùng một interface gửi, huỷ, hỏi trạng thái.",
          why: "Order Service và state machine không đổi khi thêm sàn; khác biệt giao thức nằm gọn trong adapter.",
        },
        {
          t: "State machine khai báo bằng bảng chuyển trạng thái để thêm loại lệnh mới.",
          why: "Thêm loại lệnh như stop chỉ thêm dòng vào bảng và test, không rải điều kiện khắp code.",
        },
        {
          t: "Partition lệnh và report theo ngày giao dịch, dữ liệu cũ chuyển sang kho rẻ hơn.",
          why: "~5 TB/năm nhưng truy vấn nóng chỉ chạm lệnh đang mở và vài ngày gần nhất.",
        },
        {
          t: "Giảm băng thông giá bằng cách chỉ gửi mã thay đổi trong frame.",
          why: "Suy luận: nhiều mã ít giao dịch không đổi giá mỗi giây, nên gửi delta làm frame nhỏ hơn nhiều so với gửi đủ 10 mã.",
        },
      ],
    },
  ],
});
