BK.problem({
  id: "device-command-sync",
  level: 3,
  title: "Hệ thống đẩy lệnh tới hàng triệu thiết bị",
  summary: "Quản trị viên phát lệnh cho từng thiết bị, thiết bị đồng bộ định kỳ và nhận wake push; không mất lệnh dù hơn 99% lần sync là heartbeat rỗng.",
  topics: ["command-delivery-ack", "caching", "outbox-cdc", "queue", "idempotency"],
  fr: [
    "Quản trị viên phát lệnh (khóa, mở khóa, gỡ quản lý, thông báo) cho từng thiết bị",
    "Thiết bị đồng bộ định kỳ (heartbeat), nhận lệnh đang chờ và báo kết quả",
    "Push đánh thức thiết bị khi có lệnh mới",
    "Lệnh mới thay lệnh cũ chưa hoàn tất; thiết bị bị reset nhận lại lệnh khóa còn hiệu lực",
    "Portal xem trạng thái lệnh và thời điểm thiết bị online gần nhất",
  ],
  nfr: [
    {
      t: "Không mất lệnh dù mạng rớt, cache chết hay pod crash",
      why: "DB là nguồn sự thật, cache và push chỉ là đường tăng tốc. Lệnh khóa mất nghĩa là thiết bị bị mất không được khóa, nên mất lệnh là lỗi nặng hơn trễ vài giây.",
    },
    {
      t: "Hàng chục nghìn sync/giây, hơn 99% là heartbeat rỗng, p99 vài chục ms",
      why: "Đường đọc nóng quyết định chi phí cả hệ thống. Nếu mỗi heartbeat chạy nhiều SQL thì DB sập trước khi có lệnh nào đáng kể, nên lần sync rỗng phải trả lời mà không chạm DB.",
    },
    {
      t: "Giao at-least-once, thiết bị xử lý idempotent",
      why: "Response có thể rớt sau khi server đã trả lệnh, nên coi \"đã trả\" là \"đã giao\" sẽ làm mất lệnh. Server giao lại tới khi nhận ack, còn thiết bị chống trùng bằng version của lệnh.",
    },
    {
      t: "Lệnh phản ánh trong khoảng 1 giây sau push; push mất vẫn tới được qua sync định kỳ",
      why: "Push không đảm bảo giao: FCM tách trạng thái \"đã nhận request\" khỏi \"đã tới thiết bị\", và tin gửi tới thiết bị offline có thể bị bỏ (https://firebase.google.com/docs/cloud-messaging/understand-delivery). Sync định kỳ là lưới an toàn, push chỉ rút ngắn độ trễ.",
    },
  ],
  capacity: "Giả định 3 triệu thiết bị, mỗi thiết bị sync mỗi 5 phút: 3.000.000 / 300 s = 10.000 sync/s trung bình, peak ×3 = 30.000/s. Heartbeat rỗng chiếm 99,9% (~30.000 lần/s) còn lệnh thật ~30/s. Mỗi heartbeat tốn 5 truy vấn thì DB phải chịu ~150.000 truy vấn/s; với cache trả EMPTY thì DB chỉ thấy ~30 lệnh/s cộng ghi last_seen gộp theo lô (30.000 heartbeat/s × cửa sổ 10 s ≈ 300.000 dòng mỗi lô lúc peak).",
  entities: ["Device", "Command (id, version, status)", "CommandHistory", "DeviceState (last_seen)", "OutboxEvent"],
  api: [
    "POST /devices/{id}/commands { type, payload } → 202 { commandId, version }",
    "POST /sync (thiết bị ký request) → 204 (rỗng) | 200 { command }",
    "POST /sync/ack { commandId, version, result } → 200 (an toàn khi gọi lặp)",
    "GET /devices/{id}/commands (lịch sử) và GET /devices/{id} (last_seen)",
  ],
  hldWhy: [
    "**Sync API** trả lời từ **cache** (EMPTY, PENDING hoặc MISS) để heartbeat rỗng không tốn SQL nào.",
    "**Commands DB** là nguồn sự thật, giữ bảng lệnh hiện tại tách khỏi lịch sử để truy vấn đường nóng luôn nhỏ.",
    "**Outbox** ghi cùng transaction với lệnh nên cache và push luôn được cập nhật sau khi lệnh đã bền.",
    "**Relay** cập nhật cache trước rồi mới gửi push, để thiết bị tỉnh dậy thấy dữ liệu mới.",
    "**Heartbeat writer** gộp last_seen theo lô, vì ghi từng heartbeat là tải ghi không cần thiết.",
  ],
  hld: {
    id: "hld-device-command-sync",
    title: "HLD — Đẩy lệnh tới thiết bị",
    h: 400,
    scenario: "Thiết bị kéo lệnh qua Sync API từ cache; lệnh thật đi DB → outbox → relay → cache + push.",
    context: "Hơn 99% lần sync rỗng nên chỉ cache trả lời. Để ý ô Cache đổi từ `EMPTY` sang `PENDING v3` trước khi push được gửi.",
    nodes: [
      { id: "admin", x: 70, y: 70, label: "Quản trị viên" },
      { id: "dev", x: 70, y: 300, label: "Thiết bị", s: "sync định kỳ" },
      { id: "api", x: 300, y: 70, label: "Command API", w: 140 },
      { id: "sync", x: 300, y: 300, label: "Sync API", w: 140 },
      { id: "db", x: 540, y: 70, label: "Commands DB", s: "lệnh · outbox", w: 140 },
      { id: "cache", x: 540, y: 190, label: "Cache", s: "EMPTY", w: 140 },
      { id: "relay", x: 540, y: 300, label: "Relay", w: 140 },
      { id: "push", x: 730, y: 300, label: "Push gateway" },
    ],
    links: [
      ["admin", "api"],
      ["api", "db"],
      ["dev", "sync"],
      ["sync", "cache"],
      ["sync", "db"],
      ["db", "relay"],
      ["relay", "cache"],
      ["relay", "push"],
      ["push", "dev"],
    ],
    variants: [
      {
        name: "Lệnh từ tạo tới ack",
        steps: [
          {
            note: "Heartbeat rỗng: **cache trả EMPTY**, DB không bị chạm.",
            msgs: [
              ["dev", "sync", "sync · không có lệnh"],
              ["sync", "cache", "GET device"],
              ["cache", "sync", "EMPTY", "ok"],
              ["sync", "dev", "204", "ok"],
            ],
            lesson: "Đường nóng phải rẻ nhất có thể: 0 SQL cho lần sync rỗng.",
            detail: "EMPTY là giá trị riêng, khác MISS (chưa biết): EMPTY nghĩa là đã kiểm DB và biết chắc không có lệnh, nên trả ngay. Có TTL ngắn làm lưới an toàn nếu cache lệch.",
          },
          {
            note: "Admin tạo lệnh: ghi **lệnh + outbox cùng một transaction**.",
            msgs: [
              ["admin", "api", "lock device-7"],
              ["api", "db", "INSERT cmd v3 + outbox", "ok"],
              ["api", "admin", "202", "ok"],
            ],
            set: { db: "cmd v3 PENDING" },
            detail: "Một transaction nên không có lệnh nào mà thiếu bản ghi outbox. Commit xong là lệnh đã bền, mọi bước sau chỉ là đường tăng tốc.",
          },
          {
            note: "Relay **cập nhật cache trước**, rồi mới gửi push.",
            msgs: [
              ["db", "relay", "outbox event"],
              ["relay", "cache", "SET PENDING v3", "ok"],
              ["relay", "push", "wake device-7"],
            ],
            set: { cache: "PENDING v3" },
            detail: "Đảo thứ tự thì thiết bị tỉnh dậy, hỏi cache và vẫn thấy EMPTY cũ, rồi phải chờ chu kỳ sync tiếp theo. Cập nhật cache theo version chỉ ghi khi version mới hơn.",
          },
          {
            note: "Push chỉ **đánh thức**; thiết bị kéo lệnh thật qua Sync API.",
            msgs: [
              ["push", "dev", "wake"],
              ["dev", "sync", "sync"],
              ["sync", "cache", "GET device"],
              ["cache", "sync", "PENDING v3"],
              ["sync", "dev", "200 lệnh khóa v3", "ok"],
            ],
            set: { db: "cmd v3 DELIVERED" },
            detail: "Kéo qua API có xác thực nên không cần tin nội dung push. Trả lệnh chỉ đánh dấu DELIVERED, chưa phải xong.",
          },
          {
            note: "Thiết bị thực thi rồi **ack `(id, version)`**; server mới chốt.",
            msgs: [
              ["dev", "sync", "ack cmd v3"],
              ["sync", "db", "ACKED nếu version khớp", "ok"],
              ["sync", "cache", "về EMPTY", "ok"],
            ],
            set: { db: "cmd v3 ACKED", cache: "EMPTY" },
            lesson: "At-least-once: giao lại tới khi nhận ack khớp version; thiết bị xử lý idempotent.",
            detail: "Ack trùng cho kết quả an toàn, không đổi trạng thái lần hai. Ack sai version bị bỏ để lệnh mới hơn không bị ghi đè bởi ack của lệnh cũ.",
          },
        ],
      },
      {
        name: "Response rớt, Redis chết",
        steps: [
          {
            note: "Server trả lệnh nhưng **response rớt** giữa đường.",
            msgs: [
              ["sync", "dev", "200 lệnh khóa v3", "err"],
            ],
            set: { db: "cmd v3 DELIVERED" },
            bad: ["dev"],
            detail: "Thiết bị chưa từng nhận, server không biết. Nếu coi trả lệnh là xong thì lệnh mất vĩnh viễn (at-most-once).",
          },
          {
            note: "Chưa có ack nên lệnh còn **DELIVERED**; lần sync sau **giao lại**.",
            msgs: [
              ["dev", "sync", "sync (lần sau)"],
              ["sync", "db", "cmd v3 DELIVERED, chưa ack"],
              ["sync", "dev", "200 lệnh khóa v3 (lần 2)", "warn"],
            ],
            detail: "Thiết bị có thể đã chạy lệnh ở lần đầu, nên phải bỏ qua nếu version đã xử lý rồi.",
          },
          {
            note: "**Redis chết**: Sync API không chờ lâu mà đọc DB có giới hạn.",
            msgs: [
              ["dev", "sync", "sync"],
              ["sync", "cache", "timeout ngắn", "err"],
              ["sync", "db", "SELECT lệnh đang chờ", "warn"],
            ],
            set: { cache: "💥 down" },
            bad: ["cache"],
            detail: "Fail fast để không dồn request chờ cache. Bulkhead dành chỗ DB cho ack trước, heartbeat vượt ngưỡng nhận 429 kèm `Retry-After` jitter để thiết bị không quay lại cùng lúc.",
          },
          {
            note: "Cache hồi phục: **reconciler** dựng lại từ DB, không mất lệnh nào.",
            msgs: [
              ["db", "cache", "đồng bộ lại theo version", "ok"],
            ],
            set: { cache: "PENDING v3" },
            lesson: "Cache chỉ là bản đệm; DB là nguồn sự thật nên mất cache chỉ làm chậm, không làm mất lệnh.",
            detail: "Reconciler quét lệnh còn PENDING hoặc DELIVERED và ghi lại cache theo version, nên cache sai lệch cũng tự lành.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Heartbeat rỗng chiếm hơn 99%, DB quá tải?",
      bad: "Mỗi sync truy vấn DB.",
      good: "Cache kết quả theo thiết bị.",
      great: "Cache có version với EMPTY khác MISS, gộp ghi last_seen theo lô.",
      why: {
        bad: "Với ~30.000 sync/s mà mỗi lần vài truy vấn thì DB nhận hàng trăm nghìn truy vấn/s chỉ để trả lời \"không có gì\". Connection pool cạn trước khi có lệnh thật.",
        good: "Giảm tải đọc, nhưng cache chỉ lưu khi có lệnh sẽ khiến thiết bị không có lệnh luôn MISS rồi xuống DB. Ghi last_seen từng lần vẫn là tải ghi lớn.",
        great: "EMPTY là kết luận đã kiểm DB nên lần sau không cần hỏi lại; cache chỉ ghi khi version mới hơn để dữ liệu cũ không đè dữ liệu mới. Cột `last_seen` đệm trong Redis rồi ghi một lô bằng `UNNEST` (https://www.postgresql.org/docs/current/functions-array.html) với điều kiện chỉ tăng, nên DB chỉ còn thấy ~30 lệnh/s cộng vài lô ghi.",
      },
    },
    {
      q: "Response rớt thì lệnh có mất không?",
      bad: "Trả lệnh là coi như đã giao.",
      good: "Thiết bị gọi ack sau khi chạy.",
      great: "ACK tường minh `(id, version)`, giao lại tới khi ack, thiết bị idempotent.",
      why: {
        bad: "Đánh dấu hoàn tất ngay lúc trả thì response rớt đồng nghĩa lệnh mất vĩnh viễn, mà server không có dấu hiệu nào để phát hiện.",
        good: "Có ack nhưng nếu server không giữ trạng thái chờ ack thì không biết khi nào cần giao lại, và ack của lệnh cũ có thể đè lệnh mới.",
        great: "Giữ trạng thái DELIVERED và giao lại tới khi nhận ack khớp version; ack trùng trả kết quả cũ, ack sai version bị bỏ. Thiết bị lưu version đã xử lý để lệnh giao lại không chạy hai lần. Exactly-once trên mạng không có, chỉ là at-least-once cộng idempotent, như cách Stripe dùng idempotency key (https://docs.stripe.com/api/idempotent_requests).",
      },
    },
    {
      q: "Cache lệch DB thì sao?",
      bad: "Tin cache luôn đúng.",
      good: "Đặt TTL cho cache.",
      great: "Version fencing, cập nhật cache trước push, reconciler đối chiếu với DB.",
      why: {
        bad: "Relay chậm hoặc ghi cache thất bại thì cache giữ EMPTY trong khi DB đã có lệnh, và thiết bị không bao giờ thấy lệnh khóa.",
        good: "TTL giới hạn thời gian lệch nhưng TTL dài thì lệnh trễ, TTL ngắn thì nhiều MISS xuống DB. Hai writer ghi cùng key vẫn có thể ghi đè nhau.",
        great: "So version và ghi trong cùng một Lua script, mà Redis chạy script atomic (https://redis.io/docs/latest/develop/programmability/eval-intro/), nên thứ tự đến không làm cache lùi. Relay ghi cache trước push; reconciler quét lệnh chưa chốt để sửa lệch. Các key cần ghi atomic phải cùng hash slot: dùng hash tag nhưng chọn theo thiết bị để không dồn vào một slot (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/).",
      },
    },
    {
      q: "Redis chết hoặc push hàng loạt thì hệ thống sống sót thế nào?",
      bad: "Redis chết thì trả lỗi 500.",
      good: "Fallback đọc DB.",
      great: "Fail-fast, single-flight, bulkhead ưu tiên ack, 429 kèm jitter.",
      why: {
        bad: "Thiết bị retry ngay nên lỗi 500 nhân lên thành bão request, và lệnh vẫn nằm trong DB mà không ai đọc.",
        good: "Đúng hướng nhưng toàn bộ ~30.000 sync/s đổ xuống DB cùng lúc làm DB sập theo, kéo cả đường ack.",
        great: "Timeout ngắn để không dồn request chờ cache; single-flight gộp các miss cùng key thành một truy vấn. Bulkhead (chia pool kết nối DB thành ngăn riêng) giữ chỗ cho ack, heartbeat thừa nhận 429 kèm `Retry-After` (https://www.rfc-editor.org/rfc/rfc6585#section-4) và jitter (https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter) để thiết bị không quay lại đồng loạt.",
      },
    },
  ],
  sims: ["outbox", "idem-retry", "command-ack", "stampede", "retry-storm"],
  tiers: [
    {
      title: "Giao được một lệnh tới một thiết bị",
      angle: "Thiết kế tối thiểu chạy đúng cho vài thiết bị, chưa lo tải.",
      points: [
        {
          t: "Thiết bị **kéo** lệnh bằng sync định kỳ, DB lưu lệnh với trạng thái.",
          why: "Pull đơn giản và vẫn đúng khi thiết bị offline: lệnh chờ trong DB tới lần sync sau. Không cần giữ kết nối dài tới hàng triệu thiết bị.",
        },
        {
          t: "Lệnh có `version` tăng dần theo thiết bị; lệnh mới thay lệnh cũ chưa xong.",
          why: "Version cho phép phân biệt lệnh cũ với mới khi ack tới trễ, và thiết bị bỏ qua lệnh có version đã xử lý.",
        },
        "Thiết bị báo ack sau khi thực thi, server mới chuyển ACKED.",
      ],
    },
    {
      title: "Hàng chục nghìn heartbeat mỗi giây",
      angle: "Tải tăng 100 lần và gần như toàn bộ là lần sync không có việc.",
      points: [
        {
          t: "Trả lời heartbeat từ cache với ba trạng thái EMPTY, PENDING, MISS.",
          why: "EMPTY là đã kiểm DB và biết không có lệnh nên không cần hỏi lại; MISS mới xuống DB. Tách hai trạng thái này là chỗ giảm tải chính. Xem Caching.",
        },
        {
          t: "Gộp ghi `last_seen` theo lô thay vì mỗi heartbeat một lần ghi.",
          why: "Đệm vào Redis rồi flush định kỳ bằng một câu lệnh nhiều dòng, chỉ ghi khi thời điểm mới hơn. Đổi lại portal thấy trễ vài giây, chấp nhận được.",
        },
        {
          t: "Push chỉ đánh thức để thiết bị kéo sớm, sync định kỳ vẫn là lưới an toàn.",
          why: "Push không đảm bảo giao và không chứa lệnh, nên mất push chỉ làm lệnh trễ tới chu kỳ sau thay vì mất.",
        },
      ],
    },
    {
      title: "Một thành phần chết giữa chừng",
      angle: "Giờ hỏi điều gì xảy ra khi response, cache, relay hoặc pod hỏng, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "Ack tường minh `(id, version)` và giao lại khi chưa ack.",
          why: "Response rớt sau khi server đã trả lệnh là chuyện thường; coi trả là xong thì lệnh mất vĩnh viễn. Thiết bị phải idempotent vì có thể nhận hai lần.",
        },
        {
          t: "Outbox cùng transaction với lệnh; relay cập nhật cache trước rồi mới push.",
          why: "Ghi DB rồi gọi push riêng là ghi hai nơi: pod crash giữa hai bước thì cache vẫn EMPTY và không ai gửi push. Có outbox thì relay còn bản ghi để gửi lại sau khi khởi động. Xem Outbox & CDC.",
        },
        {
          t: "Redis chết: timeout ngắn, đọc DB có giới hạn, ưu tiên ack, 429 kèm jitter.",
          why: "Cả đàn thiết bị cùng retry tạo bão request; giới hạn và jitter rải tải ra thời gian. Ack được giữ chỗ vì nó chốt trạng thái lệnh.",
        },
        "Reconciler quét lệnh chưa chốt và dựng lại cache từ DB.",
      ],
    },
    {
      title: "Lệnh khóa đúng người, đúng thiết bị",
      angle: "Từ \"đúng và bền\" sang \"không bị lợi dụng và quan sát được\".",
      points: [
        {
          t: "Thiết bị ký từng request bằng khóa riêng; server verify bằng public key lưu theo thiết bị.",
          why: "Không giữ secret chung nên một thiết bị bị lộ không kéo theo thiết bị khác. Thêm timestamp hoặc nonce để chặn phát lại request cũ.",
        },
        {
          t: "Thiết bị chỉ kéo và ack được lệnh của chính nó.",
          why: "Key cache và truy vấn đều gắn định danh thiết bị rút từ chữ ký đã verify, không lấy từ tham số client gửi lên.",
        },
        "Audit: lịch sử lệnh lưu ai tạo, lúc nào, ack lúc nào, và không sửa sau khi ghi.",
        {
          t: "Metric có ít nhãn: tỉ lệ EMPTY/PENDING/MISS, độ trễ ack, tuổi lệnh DELIVERED chưa ack.",
          why: "Nhãn theo thiết bị làm bùng nổ số chuỗi. Tuổi lệnh chưa ack là tín hiệu sớm nhất của lệnh bị kẹt.",
        },
      ],
    },
    {
      title: "Đổi cách làm mà không dừng hệ thống",
      angle: "Hệ thống đã chạy: chi phí tăng theo số thiết bị và việc đổi đường đọc phải an toàn.",
      points: [
        {
          t: "Đưa đường đọc cache vào theo từng pha, chạy song song và so kết quả trước khi chuyển hẳn.",
          why: "Shadow compare cho thấy cache có trả khác DB không trước khi người dùng chịu ảnh hưởng, và rollback chỉ là tắt cờ.",
        },
        {
          t: "Chu kỳ sync thích ứng: thiết bị lâu không có lệnh giãn dần khoảng cách.",
          why: "Số lần sync là chi phí chính; tăng chu kỳ từ 5 lên 10 phút giảm một nửa tải. Đổi lại lệnh khi push mất sẽ trễ lâu hơn.",
        },
        {
          t: "Tách bảng lệnh hiện tại khỏi lịch sử và có chính sách giữ lịch sử.",
          why: "Bảng hiện tại nhỏ nên đường nóng luôn nhanh; lịch sử lớn dần nên cần partition bảng hoặc chuyển sang kho rẻ hơn.",
        },
      ],
    },
  ],
});
