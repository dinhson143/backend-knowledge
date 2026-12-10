BK.problem({
  id: "flash-sale",
  level: 3,
  title: "Flash Sale giới hạn số lượng",
  hi: "flash-sale",
  summary: "Hàng triệu người tranh vài nghìn món mở bán cùng một giây: không bán quá số lượng, bot không vét hàng, hệ thống không sập lúc mở bán.",
  topics: ["pattern-contention", "redis", "db-locking", "rate-limiting", "edge-bot-scraping", "idempotency", "lb-gateway-cdn"],
  fr: [
    "Người dùng xem trang sản phẩm và đồng hồ đếm ngược tới giờ mở bán",
    "Lúc mở bán, người dùng vào waiting room (hàng chờ ảo) và được cho vào theo đợt",
    "Người được vào giữ một món trong thời hạn có hạn (vài phút) rồi thanh toán",
    "Hết hạn mà chưa trả tiền thì món được trả lại kho cho người khác",
    "Mỗi tài khoản mua tối đa một món mỗi đợt sale",
  ],
  nfr: [
    {
      t: "**Không bán quá số lượng**: số món đã giữ và đã bán không bao giờ vượt tồn kho",
      why: "Bán quá là phải huỷ đơn đã trả tiền, tệ hơn mọi độ trễ. Tồn kho là một con số đếm được, nên mọi request cùng trừ một bộ đếm thay vì tranh từng ghế đích danh.",
    },
    {
      t: "Chịu đỉnh hàng trăm nghìn request/s trong phút đầu mà origin không sập",
      why: "Lượng người gấp hàng nghìn lần số món, và autoscale không kịp trong vài giây. Phần lớn request phải được trả lời ở edge, origin chỉ nhận lượng nó xử lý được.",
    },
    {
      t: "Công bằng và chống bot: người thật có cơ hội ngang nhau",
      why: "Bot gửi request nhanh hơn người ở mọi khâu. Nếu vào trước được mua trước thì bot vét hàng trong vài giây, người dùng thật mất niềm tin vào đợt sale sau.",
    },
    {
      t: "Báo hết hàng nhanh, không bắt người dùng chờ vô ích",
      why: "Khi kho đã giữ hết, hàng triệu người còn trong waiting room cần biết ngay. Báo sớm cũng cắt tải, vì người đã biết hết hàng thì ngừng bấm lại.",
    },
  ],
  capacity: "Giả định 5.000 món và 10 triệu người vào trong 60 s đầu: 10.000.000 / 60 ≈ 167.000 lượt vào waiting room/s; 10.000.000 / 5.000 = 2.000 người tranh một món. Mỗi người hỏi vị trí mỗi 20 s: 10.000.000 / 20 = 500.000 request/s, edge phải trả lời phần này. Cho vào 1.000 người/s, mỗi người ~3 request (giữ hàng, xem, thanh toán) thì origin chỉ nhận ~3.000 request/s. Nếu 50% người được vào giữ thành công thì 5.000 món hết sau 5.000 / 500 = 10 s, sau đó waiting room chỉ cần báo hết hàng. Bảng giữ hàng chỉ ~5.000 dòng nên dữ liệu nhỏ; thách thức là contention trên bộ đếm và đỉnh tải.",
  entities: ["Sale (id, sku, start_at, total, status)", "InventoryBucket (sale_id, bucket, available)", "Reservation (id, sale_id, user_id, status, expires_at)", "Order (reservation_id, payment_id, status)", "AdmissionToken (user_id, sale_id, exp, chữ ký)"],
  api: [
    "GET /sales/{id} → { startAt, status, soldOut } (cache ở CDN vài giây)",
    "POST /sales/{id}/queue → { position, pollAfter } | { admissionToken }",
    "POST /sales/{id}/reservations { admissionToken } + `Idempotency-Key` → 201 { reservationId, expiresAt } | 409 (hết hàng)",
    "POST /reservations/{id}/pay { paymentMethodId } + `Idempotency-Key` → 202; kết quả cuối từ webhook",
  ],
  hldWhy: [
    "**Edge + Waiting Room** trả trang tĩnh và giữ thứ tự người chờ, chỉ cho vào origin theo tốc độ đã đo trước.",
    "**Reserve API** chỉ nhận request có admission token đã ký, nên người không qua waiting room không chạm được kho.",
    "**Redis gate** trừ bộ đếm bằng một Lua script để chặn nhanh khi hết hàng, nhưng không phải nguồn sự thật.",
    "**Orders DB** là nguồn sự thật: conditional update `available >= 1` quyết định cuối cùng có bán quá hay không.",
    "**Expiry worker** quét giữ hàng quá hạn trong DB và trả món về kho trong cùng một transaction.",
  ],
  hld: {
    id: "hld-flash-sale",
    title: "HLD — Flash Sale",
    h: 420,
    scenario: "Waiting room ở edge cho người vào theo đợt; Redis chặn nhanh, DB quyết định cuối cùng còn hàng hay không.",
    context: "Tồn kho là một con số đếm được, không phải ghế đích danh. Để ý bộ đếm ở Redis và ở DB: Redis chỉ là cửa chặn nhanh, DB mới là nguồn sự thật.",
    nodes: [
      { id: "client", x: 80, y: 200, label: "Người mua" },
      { id: "edge", x: 290, y: 80, label: "Edge + Waiting Room", s: "cho vào 1.000/s", w: 170 },
      { id: "api", x: 290, y: 320, label: "Reserve API", w: 150 },
      { id: "redis", x: 520, y: 200, label: "Redis gate", s: "stock: 5.000", w: 150 },
      { id: "db", x: 520, y: 340, label: "Orders DB", s: "available: 5.000", w: 150 },
      { id: "pay", x: 700, y: 80, label: "Payment" },
      { id: "worker", x: 700, y: 340, label: "Expiry worker" },
    ],
    links: [
      ["client", "edge"],
      ["client", "api"],
      ["edge", "api"],
      ["api", "redis"],
      ["api", "db"],
      ["api", "pay"],
      ["worker", "db"],
      ["worker", "redis"],
    ],
    variants: [
      {
        name: "Mở bán tới thanh toán",
        steps: [
          {
            note: "10 triệu người vào cùng lúc: **edge trả trang tĩnh** và xếp họ vào waiting room.",
            msgs: [
              ["client", "edge", "vào waiting room"],
              ["edge", "client", "vị trí 812.345", "warn"],
            ],
            set: { edge: "10 triệu đang chờ" },
            detail: "Người tới trước giờ mở bán được xếp ngẫu nhiên lúc mở, nên bấm F5 sớm hay dùng bot cũng không lợi hơn. Origin chưa nhận request nào ở bước này.",
          },
          {
            note: "Edge cho vào **1.000 người/s** và cấp **admission token** đã ký.",
            msgs: [
              ["edge", "client", "admission token", "ok"],
            ],
            detail: "Tốc độ cho vào lấy từ load test của đường giữ hàng, không phải từ lượng người đang chờ. Token chứa user, sale và hạn 2 phút, có chữ ký nên Reserve API kiểm được mà không cần tra session store.",
          },
          {
            note: "Reserve API kiểm token rồi gọi **Lua script**: còn hàng và user chưa mua thì trừ 1.",
            msgs: [
              ["client", "api", "giữ hàng + token"],
              ["api", "redis", "EVAL reserve.lua"],
              ["redis", "api", "OK · còn 4.999", "ok"],
            ],
            set: { redis: "stock: 4.999" },
            detail: "Lua chạy atomic nên kiểm tồn và trừ không bị request khác chen giữa. Script cũng ghi user vào set người đã giữ để một tài khoản không giữ hai món.",
          },
          {
            note: "Ghi DB bằng **conditional update** và tạo giữ hàng có `expires_at` trong một transaction.",
            msgs: [
              ["api", "db", "trừ có điều kiện + HELD"],
              ["db", "api", "1 row", "ok"],
              ["api", "client", "201 · giữ tới 10:05", "ok"],
            ],
            set: { db: "available: 4.999" },
            lesson: "Redis chặn nhanh cho số đông, nhưng chỉ câu UPDATE có điều kiện trên DB mới quyết định có bán quá hay không.",
            detail: "Dưới Read Committed, request thứ hai chờ dòng bị khoá rồi kiểm lại `WHERE` trên bản mới, nên `available` không xuống dưới 0. Unique index một phần `(sale_id, user_id)` trên dòng HELD hoặc PAID chặn một tài khoản giữ hai món dù Redis sai.",
          },
          {
            note: "Thanh toán kèm idempotency key; webhook chốt đơn **chỉ khi giữ hàng còn HELD**.",
            msgs: [
              ["client", "api", "POST /pay"],
              ["api", "pay", "charge + key"],
              ["pay", "api", "webhook: succeeded", "ok"],
              ["api", "db", "PAID nếu còn HELD", "ok"],
            ],
            set: { db: "available: 4.999 · 1 PAID" },
            detail: "Client có thể đóng tab nên kết quả lấy từ webhook. Điều kiện `status=HELD` làm chuyển trạng thái chỉ xảy ra một lần dù webhook gửi lặp.",
          },
        ],
      },
      {
        name: "Hết hàng, hết hạn, Redis mất dữ liệu",
        steps: [
          {
            note: "Kho đã giữ hết: Redis trả 0, API trả **409 ngay** mà không chạm DB.",
            msgs: [
              ["client", "api", "giữ hàng"],
              ["api", "redis", "EVAL reserve.lua"],
              ["redis", "api", "0 · hết hàng", "err"],
              ["api", "client", "409 hết hàng", "err"],
            ],
            set: { redis: "stock: 0", db: "available: 0" },
            detail: "Đây là đường của đa số request sau giây thứ 10. Edge cũng chuyển trang sang hết hàng để người còn chờ ngừng hỏi lại.",
          },
          {
            note: "Giữ hàng quá hạn: worker quét DB, **đổi EXPIRED và cộng lại kho trong một transaction**.",
            msgs: [
              ["worker", "db", "HELD hết hạn (SKIP LOCKED)"],
              ["worker", "db", "EXPIRED + available+1", "ok"],
              ["worker", "redis", "INCR stock + SREM user", "ok"],
            ],
            set: { db: "available: 1", redis: "stock: 1" },
            detail: "Đổi trạng thái và cộng kho chung transaction nên một món chỉ được trả về một lần. Bỏ user khỏi set người đã giữ để họ được thử lại; `SKIP LOCKED` cho nhiều worker chạy song song.",
          },
          {
            note: "Webhook thanh toán tới **sau khi đã hết hạn**: điều kiện HELD không khớp, hoàn tiền.",
            msgs: [
              ["pay", "api", "webhook muộn", "warn"],
              ["api", "db", "PAID nếu còn HELD"],
              ["db", "api", "0 row", "err"],
              ["api", "pay", "refund", "warn"],
            ],
            bad: ["pay"],
            detail: "Món đã quay về kho và có thể đã bán cho người khác, nên không được chốt đơn này. Hoàn tiền tự động rẻ hơn bán quá một món.",
          },
          {
            note: "Redis failover **mất vài lần trừ**: Redis tưởng còn 3, DB đã hết.",
            msgs: [
              ["api", "redis", "EVAL reserve.lua"],
              ["redis", "api", "OK (sai)", "warn"],
              ["api", "db", "trừ có điều kiện"],
              ["db", "api", "0 row: 409", "err"],
            ],
            set: { redis: "stock: 2 (lệch)", db: "available: 0" },
            bad: ["redis"],
            lesson: "Mất dữ liệu ở Redis chỉ làm vài request xuống DB rồi bị từ chối, không làm bán quá.",
            detail: "Redis replicate bất đồng bộ nên lần ghi đã ack vẫn có thể mất khi failover. Reconciler đặt lại bộ đếm Redis từ DB để cửa chặn nhanh đúng trở lại.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Làm sao không bán quá 5.000 món khi hàng nghìn request/s cùng trừ kho?",
      bad: "Đọc tồn kho, thấy còn thì ghi giảm 1.",
      good: "Một câu `UPDATE ... WHERE available >= 1` trên DB.",
      great: "Redis Lua làm cửa chặn nhanh, DB conditional update là nguồn sự thật, kho chia thành nhiều bucket.",
      why: {
        bad: "Hai request cùng đọc còn 1 rồi cùng ghi, nên món cuối bán hai lần (lost update). Thêm cache tồn kho chỉ làm cửa sổ đọc cũ dài hơn.",
        good: "Đúng: dưới Read Committed request sau chờ khoá dòng rồi kiểm lại `WHERE` trên bản mới (https://www.postgresql.org/docs/current/transaction-iso.html). Nhưng lúc còn hàng mọi request chờ khoá trên một dòng, và sau khi hết hàng mỗi request vẫn tốn một lượt gọi DB.",
        great: "Lua chạy atomic nên trả hết hàng ngay cho số đông (https://redis.io/docs/latest/develop/programmability/eval-intro/). Redis replicate bất đồng bộ, failover có thể mất lần ghi đã ack (https://redis.io/docs/latest/operate/oss_and_stack/management/replication/), nên DB vẫn chốt. Chia 5.000 món thành 10 dòng × 500 để khoá không dồn vào một dòng.",
      },
    },
    {
      q: "Mười triệu người vào lúc 0 giờ, làm sao hệ thống không sập?",
      bad: "Bật autoscale và tăng số server.",
      good: "Rate limit ở gateway, vượt ngưỡng trả 429.",
      great: "Waiting room ở edge, cho vào theo tốc độ đo trước, admission token đã ký, báo hết hàng sớm.",
      why: {
        bad: "Đỉnh tới trong vài giây, server mới chưa kịp sẵn sàng. Thêm server còn đẩy thêm tải xuống một bộ đếm tồn kho duy nhất.",
        good: "Origin sống, nhưng người bị 429 bấm lại liên tục nên tải không giảm, và ai bấm nhanh hơn thì thắng. Người dùng không biết mình còn cơ hội hay không.",
        great: "Edge trả trang tĩnh và vị trí, origin chỉ nhận người có token đã ký, nên tải origin bằng tốc độ cho vào (~3.000 request/s) chứ không theo 10 triệu người chờ. Người tới trước giờ mở bán được xếp ngẫu nhiên lúc mở (Cloudflare Waiting Room có tuỳ chọn Shuffle at event start: https://developers.cloudflare.com/waiting-room/additional-options/create-events/), nên F5 sớm hay bot không lợi hơn; kho hết thì edge chuyển sang trang hết hàng. Xem Ticket Booking (Ticketmaster).",
      },
    },
    {
      q: "Giữ hàng hết hạn hoặc thanh toán tới trễ thì xử lý thế nào?",
      bad: "Key Redis có TTL, nghe sự kiện `expired` để trả hàng về kho.",
      good: "Cron mỗi phút quét giữ hàng quá hạn rồi trả về kho.",
      great: "`expires_at` trong DB, worker quét bằng `SKIP LOCKED`, đổi trạng thái và cộng kho chung transaction, chốt đơn chỉ khi còn HELD.",
      why: {
        bad: "Redis phát `expired` lúc thực sự xoá key, có thể trễ xa sau khi TTL về 0; Pub/Sub lại là fire-and-forget nên subscriber rớt kết nối là mất sự kiện (https://redis.io/docs/latest/develop/pubsub/keyspace-notifications/). Mất một sự kiện là món đó không bao giờ về kho.",
        good: "Cron đọc trạng thái từ DB nên không mất sự kiện như Pub/Sub. Nhưng nếu cộng kho và đổi trạng thái là hai lệnh rời, crash giữa hai lệnh làm lần quét sau cộng kho thêm lần nữa. Webhook tới sau khi món đã về kho vẫn chốt được đơn, nên một món có thể bán cho hai người.",
        great: "Trạng thái `HELD → EXPIRED` và `available + 1` cùng commit nên mỗi món về kho đúng một lần. Webhook chốt bằng `UPDATE ... WHERE status = 'HELD'`; 0 dòng thì hoàn tiền. `SKIP LOCKED` cho nhiều worker chạy song song (https://www.postgresql.org/docs/current/sql-select.html#SQL-FOR-UPDATE-SHARE).",
      },
    },
    {
      q: "Bot vét hết hàng trong vài giây, chặn thế nào?",
      bad: "Gắn CAPTCHA ở client, qua là cho mua.",
      good: "Giới hạn số request theo IP.",
      great: "Challenge kiểm ở server, token gắn tài khoản, giới hạn mỗi tài khoản một món bằng ràng buộc ở DB.",
      why: {
        bad: "Widget phía client một mình không bảo vệ gì; Turnstile yêu cầu server gọi Siteverify (https://developers.cloudflare.com/turnstile/get-started/server-side-validation/). Bot gọi thẳng API là bỏ qua được.",
        good: "Bot xoay vòng proxy nên mỗi IP vẫn dưới ngưỡng, còn người dùng thật chung NAT lại bị chặn oan.",
        great: "Token Turnstile sống 300 s và dùng một lần, nhưng hai lần verify sát nhau có thể cùng qua, nên giới hạn thật là unique index `(sale_id, user_id)` ở DB. Admission token chứa user và hết hạn sớm để không bán lại được. Xem Bot management và chống scraping.",
      },
    },
  ],
  sims: ["redis-atomic", "seat", "token-bucket", "idem-retry", "retry-storm"],
  tiers: [
    {
      title: "Bán đúng số lượng trên một DB",
      angle: "Thiết kế tối thiểu đúng cho vài trăm người, chưa lo đỉnh tải.",
      points: [
        {
          t: "Trừ kho bằng một câu `UPDATE` có điều kiện `available >= 1`.",
          why: "Kiểm và trừ trong một câu nên không có cửa sổ giữa đọc và ghi. Số dòng bị ảnh hưởng bằng 0 nghĩa là hết hàng. Xem Dealing with Contention.",
        },
        {
          t: "Giữ hàng là một dòng `HELD` có `expires_at`, không trừ tiền ngay.",
          why: "Người dùng cần vài phút để thanh toán; giữ có hạn để món không bị khoá mãi khi họ bỏ ngang. Khác bài đặt ghế, ở đây giữ một đơn vị trong bộ đếm, không giữ một món đích danh. Xem Ticket Booking (Ticketmaster).",
        },
        {
          t: "Unique index `(sale_id, user_id)` trên giữ hàng còn hiệu lực: mỗi tài khoản một món.",
          why: "Index một phần chỉ xét dòng HELD hoặc PAID, nên người có giữ hàng hết hạn được thử lại (https://www.postgresql.org/docs/current/indexes-partial.html).",
        },
      ],
    },
    {
      title: "Mười triệu người cùng bấm",
      angle: "Tải tăng nghìn lần trong một phút, gần hết là người sẽ không mua được.",
      points: [
        {
          t: "Trang sản phẩm và đồng hồ đếm ngược là trang tĩnh trên CDN.",
          why: "Trạng thái `soldOut` cache vài giây là đủ, vì bước giữ hàng luôn kiểm lại. Origin không phục vụ lượt xem nào trong phút đầu.",
        },
        {
          t: "Waiting room ở edge cho vào theo tốc độ đường giữ hàng chịu được.",
          why: "Tốc độ cho vào là con số đo từ load test, không phải lượng người đang chờ. Người trong waiting room chỉ hỏi vị trí, edge trả lời mà không chạm origin.",
        },
        {
          t: "Redis Lua chặn nhanh khi hết hàng; DB chỉ nhận request còn cơ hội mua.",
          why: "Sau giây thứ 10 gần như mọi request là hết hàng, nên trả lời chúng từ bộ nhớ là chỗ giảm tải chính.",
        },
      ],
    },
    {
      title: "Một thành phần chết giữa đợt sale",
      angle: "Giờ hỏi điều gì xảy ra khi Redis, API hay mạng hỏng, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "Request giữ hàng mang `Idempotency-Key`: client retry không giữ hai món.",
          why: "Client timeout rồi gửi lại là chuyện chắc chắn xảy ra lúc tải đỉnh. Server lưu kết quả theo key và trả lại kết quả cũ cho lần gửi sau. Xem Idempotency.",
        },
        {
          t: "Admission token ký và tự chứa hạn, mọi node API kiểm được.",
          why: "Không cần session store chung, nên một node chết không làm người đã qua waiting room phải xếp lại từ đầu.",
        },
        {
          t: "Reconciler đặt lại bộ đếm Redis từ DB định kỳ và sau failover.",
          why: "Redis lệch chỉ làm cửa chặn sai, DB vẫn chốt nên không bán quá. Nhưng Redis báo hết hàng sai thì món còn trong kho không bán được, nên phải tự lành.",
        },
      ],
    },
    {
      title: "Công bằng, chống bot, quan sát được",
      angle: "Từ \"không sập, không bán quá\" sang \"người thật mua được và đội vận hành thấy rõ\".",
      points: [
        {
          t: "Điều kiện tài khoản của đợt sale công bố trước, không đổi giữa chừng.",
          why: "Điều kiện như tuổi tài khoản hay xác minh số điện thoại loại bớt tài khoản bot tạo hàng loạt ngay trước giờ mở bán. Công bố trước để người thật kịp đáp ứng; đổi giữa chừng thì họ bị chặn oan mà không biết vì sao. Xem Bot management và chống scraping.",
        },
        {
          t: "Cảnh báo theo bất biến `available + HELD + PAID = total` cho từng sale.",
          why: "Bất biến lệch là dấu hiệu sớm nhất của bán quá hoặc món bị kẹt, trước cả khi khách khiếu nại.",
        },
        {
          t: "Dashboard theo đợt: người đang chờ, tốc độ cho vào, tỉ lệ 409, giữ hàng hết hạn.",
          why: "Tốc độ cho vào là núm vặn duy nhất lúc sự cố: giảm khi p99 giữ hàng tăng, tăng khi origin còn dư.",
        },
        {
          t: "Load test đúng kịch bản mở bán trước mỗi đợt lớn, kèm công tắc đóng sale.",
          why: "Đỉnh flash sale khác tải hằng ngày nên phải đo riêng. Công tắc đóng sale chuyển edge sang trang tạm dừng mà không cần deploy. Xem Load testing.",
        },
      ],
    },
    {
      title: "Nhiều đợt sale, nhiều SKU, trả theo đỉnh",
      angle: "Hệ thống đã chạy: chi phí đến từ đỉnh vài phút, và sale tăng dần về số SKU lẫn số đợt.",
      points: [
        {
          t: "Scale trước theo lịch sale, thu lại ngay sau đợt.",
          why: "Giờ mở bán biết trước nên scale theo lịch rẻ và chắc hơn chờ autoscale phản ứng. Ngoài giờ sale không cần giữ năng lực đỉnh.",
        },
        {
          t: "Bộ đếm theo SKU và bucket, shard theo `sale_id` khi chạy nhiều sale cùng lúc.",
          why: "Mỗi SKU là một điểm nóng riêng nên chia theo SKU không làm mất tính đúng. Bucket nhỏ dần về 0 thì gom lại để request không phải thử nhiều bucket.",
        },
        {
          t: "Với cầu quá lớn, chuyển sang đăng ký trước rồi bốc thăm.",
          why: "Bốc thăm biến đỉnh một giây thành việc chạy nền trong vài giờ, và bot không còn lợi thế tốc độ. Đổi lại người dùng mất cảm giác tranh mua trực tiếp.",
        },
      ],
    },
  ],
});
