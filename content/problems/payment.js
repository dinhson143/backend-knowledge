BK.problem({
  id: "payment",
  level: 3,
  title: "Payment System",
  hi: "payment-system",
  summary: "Không bao giờ trừ tiền hai lần, không mất giao dịch, và biết chắc kết quả kể cả khi gọi ra ngoài bị timeout.",
  topics: ["pattern-multi-step", "pattern-contention", "core-db", "api-design", "idempotency", "outbox-cdc", "durable-execution"],
  fr: [
    "Merchant tạo payment intent",
    "Khách thanh toán bằng thẻ",
    "Merchant nhận kết quả qua webhook",
    "Hoàn tiền",
  ],
  nfr: [
    {
      t: "**Không charge hai lần** (idempotent)",
      why: "Client, mạng và PSP đều có thể retry nên một lệnh có thể tới nhiều lần. Cần idempotency key ở mọi tầng và state machine chặn chuyển trạng thái lặp.",
    },
    {
      t: "Durable + audit được (sổ cái đầy đủ)",
      why: "Tiền phải giải trình được với kế toán, kiểm toán và cơ quan quản lý. Vì vậy dùng ledger double-entry (mỗi giao dịch ghi một bên nợ và một bên có bằng nhau) và chỉ append, không UPDATE hay DELETE bút toán.",
    },
    {
      t: "Strong consistency cho trạng thái thanh toán",
      why: "Báo sai trạng thái thì merchant giao hàng mà không thu được tiền, hoặc thu tiền mà không giao hàng. Mỗi lần chuyển trạng thái là một lệnh cập nhật có điều kiện trong transaction, nên hai request không thể đẩy cùng một intent đi hai hướng.",
    },
    {
      t: "~10k TPS lúc peak; bảo mật PCI DSS",
      why: "PCI DSS là chuẩn bảo mật bắt buộc với mọi hệ thống lưu hoặc xử lý số thẻ. Tokenize số thẻ vào Card Vault để chỉ Vault nằm trong phạm vi đó; đây là cách thu hẹp phạm vi, không phải điều PCI bắt buộc.",
    },
  ],
  capacity: "Giả định peak ~10k TPS. Suy luận: mức này Postgres có partition (rồi shard theo merchant) gánh được; khó là tính đúng đắn khi gọi hệ thống bên ngoài không tin cậy.",
  entities: ["Merchant", "PaymentIntent", "Transaction (attempt)", "LedgerEntry", "Refund"],
  api: [
    "POST /payment-intents { amount, currency } + header Idempotency-Key",
    "POST /payment-intents/{id}/confirm { cardToken }",
    "POST /refunds { paymentIntentId, amount }",
    "Webhook → merchant: payment.succeeded / payment.failed",
  ],
  hldWhy: [
    "**Payment Service** chạy state machine và ghi trạng thái trước mỗi lần gọi PSP, vì bên ngoài không tin cậy.",
    "**Card Vault** cô lập số thẻ để phần còn lại chỉ thấy token.",
    "**Postgres** giữ cả intent và ledger: cả hai cần ACID, và nằm chung DB thì chuyển trạng thái với ghi bút toán vào cùng một transaction.",
  ],
  hld: {
    id: "hld-payment",
    title: "HLD — Payment System",
    h: 370,
    scenario: "Số thẻ vào thẳng Card Vault; Payment Service chạy state machine, gọi PSP và ghi ledger.",
    context: "Intent đi `CREATED → PROCESSING → SUCCEEDED/FAILED`, luôn ghi trạng thái trước khi gọi ra ngoài và mọi tầng đều idempotent. Để ý trạng thái `pi_1`/`pi_2` dưới Payments DB.",
    nodes: [
      { id: "merchant", x: 80, y: 80, label: "Merchant" },
      { id: "customer", x: 80, y: 300, label: "Khách hàng" },
      { id: "pay", x: 330, y: 190, label: "Payment Service", w: 150 },
      { id: "vault", x: 330, y: 320, label: "Card Vault", s: "PCI DSS" },
      { id: "db", x: 580, y: 80, label: "Payments DB", s: "intent · ledger" },
      { id: "psp", x: 580, y: 300, label: "PSP / Acquirer", w: 150 },
    ],
    links: [
      ["merchant", "pay"],
      ["customer", "vault"],
      ["customer", "pay"],
      ["pay", "vault"],
      ["pay", "db"],
      ["pay", "psp"],
    ],
    variants: [
      {
        name: "Thanh toán thành công",
        steps: [
          {
            note: "Merchant tạo payment intent kèm **Idempotency-Key**.",
            msgs: [
              ["merchant", "pay", "POST /intents $50 · key=ord-77"],
              ["pay", "db", "INSERT CREATED"],
              ["pay", "merchant", "pi_1", "ok"],
            ],
            set: { db: "pi_1 CREATED" },
            detail: "Key `ord-77` unique: merchant timeout gọi lại thì nhận đúng `pi_1`, không tạo intent thứ hai. Chưa có tiền nào di chuyển.",
          },
          {
            note: "Số thẻ đi **thẳng vào Card Vault** (tokenization); Payment Service không thấy số thẻ thật.",
            msgs: [["customer", "vault", "card 4242…"], ["vault", "customer", "tok_9f", "ok"]],
            detail: "Form thẻ (iframe/SDK của Vault) gửi thẳng tới Vault, Vault trả token `tok_9f` vô nghĩa với kẻ trộm. Chỉ Vault chạm số thẻ nên phạm vi audit PCI DSS thu nhỏ, lộ log của Payment Service cũng không lộ thẻ.",
          },
          {
            note: "Confirm bằng token; ghi **PROCESSING trước** khi gọi ra ngoài.",
            msgs: [["customer", "pay", "confirm pi_1 · tok_9f"], ["pay", "db", "pi_1 → PROCESSING"]],
            set: { db: "pi_1 PROCESSING" },
            detail: "Gọi trước rồi crash thì tiền đã trừ mà DB không có dấu vết. PROCESSING đánh dấu \"có thể đã charge\" cho reconciler và chặn confirm thứ hai, làm atomic bằng `WHERE status='CREATED'`.",
          },
          {
            note: "Gọi PSP để authorize + capture, kèm idempotency key.",
            msgs: [
              ["pay", "vault", "detokenize"],
              ["pay", "psp", "charge $50 · idem pi_1"],
              ["psp", "pay", "approved", "ok"],
            ],
            detail: "Authorize giữ tiền trên thẻ, capture mới chuyển tiền; key `pi_1` để PSP không trừ lần hai khi retry. Idempotency key là tính năng của API PSP, không phải của mạng thẻ phía sau. Thường Vault tự forward request kèm số thẻ (proxy) để Payment Service khỏi vào phạm vi PCI.",
          },
          {
            note: "Cập nhật trạng thái + ghi **ledger double-entry** trong một transaction.",
            msgs: [["pay", "db", "SUCCEEDED + ledger ±$50", "ok"]],
            set: { db: "pi_1 SUCCEEDED · ledger cân" },
            detail: "Nợ $50 \"phải thu từ PSP\", có $50 \"phải trả merchant\": tổng nợ luôn bằng tổng có nên sai lệch lộ ngay. Ledger chỉ append, sửa sai bằng bút toán đảo; cùng transaction nên không có SUCCEEDED thiếu bút toán.",
          },
          {
            note: "Báo merchant qua **webhook** (retry tới khi nhận 2xx).",
            msgs: [["pay", "merchant", "webhook succeeded", "ok"], ["pay", "customer", "Thành công", "ok"]],
            lesson: "Ghi trạng thái trước khi gọi bên ngoài, ledger bất biến, webhook có retry.",
            detail: "Retry exponential backoff kéo dài vài ngày (Stripe thử tới ba ngày, https://docs.stripe.com/webhooks) nên merchant có thể nhận trùng và phải bỏ trùng theo event id. Merchant không giao hàng theo redirect của browser vì khách có thể tắt tab trước khi redirect. Xem Webhook Delivery.",
          },
        ],
      },
      {
        name: "Bấm lại sau timeout",
        steps: [
          {
            note: "PSP trả lời chậm, client timeout và **bấm lại**.",
            set: { db: "pi_1 PROCESSING" },
            msgs: [
              ["customer", "pay", "confirm pi_1"],
              ["pay", "psp", "charge · idem pi_1"],
              ["pay", "customer", "timeout", "err"],
            ],
            detail: "Trạng thái nguy hiểm nhất: charge đã gửi nhưng khách **không biết** tiền trừ chưa. Phản xạ tự nhiên là bấm lần nữa.",
          },
          {
            note: "Request thứ hai: intent đang PROCESSING nên **không charge lần nữa**.",
            msgs: [
              ["customer", "pay", "confirm pi_1 (lần 2)", "warn"],
              ["pay", "db", "SELECT pi_1"],
              ["db", "pay", "PROCESSING", "warn"],
              ["pay", "customer", "202 đang xử lý", "warn"],
            ],
            detail: "Trả **202**, client polling hoặc chờ webhook. Chỉ `SELECT` thì hai request đồng thời cùng thấy trạng thái cũ, nên dùng `UPDATE ... WHERE status='CREATED'` và kiểm tra số dòng bị ảnh hưởng.",
          },
          {
            note: "Kết quả thật về sau; nhờ idempotency key, PSP cũng chỉ charge một lần.",
            msgs: [["psp", "pay", "approved (1 lần)", "ok"], ["pay", "db", "SUCCEEDED", "ok"]],
            set: { db: "pi_1 SUCCEEDED" },
            lesson: "Idempotency ở mọi tầng: key từ client, state machine của intent, key gửi sang PSP.",
            detail: "Retry với key `pi_1` thì PSP trả kết quả cũ chứ không charge thêm. Ba lớp chồng nhau: key merchant chống intent trùng, state machine chống confirm trùng, key gửi ra ngoài chống charge trùng.",
          },
        ],
      },
      {
        name: "Không rõ kết quả",
        steps: [
          {
            note: "Gọi PSP rồi Payment Service **crash** trước khi ghi kết quả.",
            msgs: [["pay", "psp", "charge pi_2"]],
            set: { pay: "crash", db: "pi_2 PROCESSING" },
            bad: ["pay"],
            detail: "DB chỉ còn `pi_2 PROCESSING`: tiền có thể đã trừ hoặc chưa. Không ghi PROCESSING trước thì intent vẫn CREATED và khách có thể bị charge lại.",
          },
          {
            note: "Job định kỳ quét intent kẹt PROCESSING quá lâu và **hỏi lại** PSP.",
            set: { pay: "reconciler" },
            msgs: [
              ["pay", "db", "PROCESSING > 5 phút"],
              ["pay", "psp", "GET status pi_2"],
              ["psp", "pay", "approved", "ok"],
            ],
            detail: "**Reconciler** hỏi kết quả thật thay vì đoán; PSP trả `approved` nghĩa là tiền đã trừ. PSP báo không tìm thấy thì retry cùng key hoặc void trước, không đánh FAILED ngay vì request cũ vẫn có thể tới muộn. Retry cùng key chỉ an toàn khi PSP còn giữ key; Stripe chỉ xoá key khi key đã cũ ít nhất 24 giờ (https://docs.stripe.com/api/idempotent_requests).",
          },
          {
            note: "Hoàn tất trạng thái + ledger; cuối ngày đối soát với file settlement của ngân hàng.",
            msgs: [["pay", "db", "pi_2 SUCCEEDED + ledger", "ok"]],
            set: { db: "pi_2 SUCCEEDED" },
            lesson: "Không đoán kết quả: trạng thái trung gian + đối soát với nguồn sự thật bên ngoài.",
            detail: "Ghi SUCCEEDED cùng ledger trong một transaction rồi gửi webhook như thường. Cuối ngày so ledger với **file settlement** của ngân hàng, giao dịch lệch đưa ra xử lý thủ công.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Không charge hai lần?",
      bad: "Tin rằng client chỉ bấm một lần.",
      good: "Idempotency-Key + unique constraint.",
      great: "Idempotency ở ba tầng, ghi `PROCESSING` trước khi gọi PSP.",
      why: {
        bad: "Double-click, retry tự động hay timeout mạng đều gửi lại request. Tin client bấm một lần là bỏ qua mọi nguồn trùng này.",
        good: "Unique key đảm bảo request lặp chỉ tạo một payment. Nhưng crash sau khi gọi PSP mà chưa ghi kết quả thì retry không biết PSP đã charge chưa.",
        great: "Ba tầng gồm key của client, state machine của intent và key gửi sang PSP để PSP cũng bỏ lệnh trùng. Có `PROCESSING` nên crash xong hệ thống đi hỏi trạng thái thay vì charge mới.",
      },
    },
    {
      q: "Không mất hay sai tiền?",
      bad: "UPDATE balance trực tiếp.",
      good: "Bảng transaction có trạng thái.",
      great: "Ledger double-entry append-only, đối soát với settlement file.",
      why: {
        bad: "`UPDATE balance` ghi đè giá trị cũ, không còn dấu vết. Đọc số dư lên app rồi ghi lại thì hai update đồng thời có thể mất cập nhật mà không ai biết.",
        good: "Lưu được lịch sử từng giao dịch. Nhưng thiếu bất biến tự kiểm tra (vào bằng ra), sai sót vẫn lọt.",
        great: "Mỗi giao dịch là cặp debit/credit tổng bằng 0, nên lệch là thấy ngay. Append-only không sửa được lịch sử, còn đối soát với settlement file của ngân hàng bắt sai lệch giữa sổ của mình và tiền thật. Xem Money, Ledger & Reconciliation.",
      },
    },
    {
      q: "Báo merchant tin cậy?",
      bad: "Gọi webhook một lần.",
      good: "Retry khi lỗi.",
      great: "Transactional outbox → queue → webhook dispatcher, retry exponential backoff, ký HMAC.",
      why: {
        bad: "Merchant đang deploy hay lỗi tạm thì không bao giờ biết đơn đã thanh toán.",
        good: "Retry bù lỗi tạm. Nhưng crash sau commit mà trước khi gửi thì mất event, và retry dồn dập đè sập merchant đang hồi phục.",
        great: "Event ghi vào bảng outbox cùng transaction với trạng thái, nên đã commit thì event không mất; backoff cho merchant thời gian hồi phục. Chữ ký HMAC cho merchant biết event thật từ mình, còn event id giúp merchant bỏ bản trùng do giao at-least-once. Xem Outbox & CDC.",
      },
    },
  ],
  sims: ["saga", "idem-retry", "outbox", "durable-replay"],
  tiers: [
    {
      title: "Một intent đi tới kết quả",
      angle: "Thiết kế tối thiểu: state machine của intent, một lần gọi PSP, một bút toán.",
      points: [
        "Intent đi `CREATED → PROCESSING → SUCCEEDED` hoặc `FAILED`; mỗi bước chuyển bằng một lệnh cập nhật có điều kiện trạng thái.",
        {
          t: "Merchant gửi `Idempotency-Key` unique để gọi lại không tạo intent thứ hai.",
          why: "Retry do timeout là chuyện bình thường. Ràng buộc unique của DB đảm bảo hai request cùng key cho ra một intent.",
        },
        "Số thẻ chỉ đi vào Card Vault; Payment Service chỉ cầm token.",
      ],
    },
    {
      title: "10k TPS mà không đua nhau",
      angle: "Từ đúng sang nhanh: nhiều request đồng thời trên cùng dữ liệu và nhiều việc nền cần chia.",
      points: [
        {
          t: "Partition bảng intent và ledger theo thời gian; shard theo merchant khi một Postgres hết chỗ.",
          why: "Dữ liệu tiền chỉ ghi thêm, nên partition theo thời gian giúp truy vấn gần đây nhanh và đưa dữ liệu cũ đi nơi khác dễ. Shard theo merchant giữ mọi bút toán của một merchant cùng chỗ.",
        },
        {
          t: "Tránh một dòng số dư nóng cho mỗi merchant: tính số dư từ bút toán, kèm snapshot định kỳ.",
          why: "Cập nhật một dòng số dư làm mọi giao dịch của merchant lớn xếp hàng chờ khoá. Bút toán chỉ INSERT nên không tranh nhau.",
        },
        {
          t: "Reconciler và webhook dispatcher lấy việc bằng `FOR UPDATE SKIP LOCKED`.",
          why: "Nhiều worker cùng đọc một bảng việc mà không chặn nhau, vì dòng đang bị khoá được bỏ qua (https://www.postgresql.org/docs/current/sql-select.html). Docs lưu ý cách này cho cái nhìn không nhất quán nên chỉ hợp với bảng kiểu hàng đợi.",
        },
        "Gọi PSP có timeout và pool riêng cho từng PSP, để một PSP chậm không chiếm hết thread của cả hệ thống.",
      ],
    },
    {
      title: "PSP lỗi và event đến lộn xộn",
      angle: "Từ nhanh sang bền: hệ thống bên ngoài chậm, chết hoặc báo kết quả không theo thứ tự.",
      points: [
        {
          t: "Event từ PSP gửi về được dedupe theo event id và không được giả định thứ tự.",
          why: "Stripe ghi rõ một event có thể tới nhiều lần và không đảm bảo thứ tự tới. Lưu event id đã xử lý để bỏ trùng; khi event tới trước các event liên quan, gọi API lấy object còn thiếu thay vì chờ theo thứ tự (https://docs.stripe.com/webhooks).",
        },
        {
          t: "PSP chết thì mở circuit breaker; chỉ intent chưa gửi mới chuyển được sang PSP khác.",
          why: "Circuit breaker ngừng gọi PSP đang lỗi trong một khoảng, để request không dồn vào chờ timeout. Intent đã gửi mà chưa rõ kết quả có thể đã bị trừ tiền, gửi sang PSP thứ hai lúc đó là charge hai lần, nên phải hỏi lại PSP cũ trước. Xem Timeout, Retry & Circuit Breaker.",
        },
        {
          t: "Hoàn tiền có trạng thái riêng, idempotency key riêng và ghi bút toán đảo thay vì sửa bút toán cũ.",
          why: "Hoàn tiền cũng gọi PSP nên gặp cùng rủi ro timeout và retry như charge; key riêng giúp PSP không hoàn hai lần. Bút toán đảo chỉ ghi sau khi PSP xác nhận, nên ledger luôn khớp với tiền đã thật sự hoàn.",
        },
        "Quy trình nhiều bước chạy trên durable execution để crash giữa chừng thì chạy tiếp, không làm lại từ đầu.",
      ],
    },
    {
      title: "Giả mạo, replay và xác thực thêm",
      angle: "Từ bền sang an toàn: kẻ gian giả PSP, phát lại request, hoặc đổi số tiền.",
      points: [
        {
          t: "Webhook vào và ra đều ký HMAC kèm timestamp; từ chối chữ ký sai hoặc timestamp quá cũ.",
          why: "Stripe ký bằng HMAC-SHA256 trên timestamp cộng payload, thư viện mặc định chấp nhận lệch 5 phút. Timestamp nằm trong phần ký nên kẻ gian không đổi được để phát lại (https://docs.stripe.com/webhooks).",
        },
        "Số tiền và đơn vị lấy từ server, không bao giờ lấy từ client lúc confirm.",
        {
          t: "Thêm trạng thái chờ khách xác thực thêm (3-D Secure) giữa `CREATED` và `PROCESSING`.",
          why: "3-D Secure là bước ngân hàng phát hành thẻ yêu cầu khách tự xác thực, ví dụ qua app ngân hàng, trước khi charge. Intent đứng ở trạng thái chờ cho tới khi có kết quả; Stripe gọi trạng thái này là `requires_action` (https://docs.stripe.com/payments/paymentintents/lifecycle).",
        },
        "Khoá API của merchant có phạm vi hẹp, xoay vòng được, và mọi truy cập vào ledger ghi audit.",
      ],
    },
    {
      title: "Nhiều PSP, tiền tệ và dữ liệu cũ",
      angle: "Từ an toàn sang tiến hoá: thị trường mở rộng và sổ cái dày lên theo năm.",
      points: [
        {
          t: "Đặt PSP sau một interface chung và chọn theo quy tắc: tỉ lệ thành công, vùng, chi phí.",
          why: "Thêm PSP mới chỉ là thêm một bộ chuyển đổi. Quy tắc chọn là dữ liệu cấu hình nên đổi được mà không deploy.",
        },
        {
          t: "Lưu số tiền bằng số nguyên theo đơn vị nhỏ nhất của từng tiền tệ, kèm mã tiền tệ.",
          why: "Stripe cũng dùng đơn vị nhỏ nhất, ví dụ 1099 là 10.99 USD, còn JPY là số nguyên yên (https://docs.stripe.com/currencies). Số thực dấu phẩy động làm bút toán không bao giờ cân chính xác.",
        },
        "Đổi tiền ghi tỉ giá tại thời điểm giao dịch vào bút toán, không tính lại về sau.",
        "Ledger cũ chuyển sang kho lưu trữ nhưng vẫn bất biến và truy vấn được cho kiểm toán.",
        "Tranh chấp và hoàn trả (chargeback) thêm trạng thái và bút toán mới, không sửa bút toán cũ.",
      ],
    },
  ],
});
