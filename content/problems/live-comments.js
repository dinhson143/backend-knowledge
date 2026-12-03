BK.problem({
  id: "live-comments",
  level: 2,
  title: "Live Comments cho livestream",
  hi: "fb-live-comments",
  summary: "Hàng triệu người cùng xem một buổi phát trực tiếp: comment hiện trong khoảng một giây, spam bị chặn, người vào trễ vẫn xem được comment cũ.",
  topics: ["pattern-realtime", "realtime-gateway-scale", "realtime-presence", "rate-limiting", "kafka", "dynamodb", "redis"],
  fr: [
    "Người xem gửi comment vào video đang phát trực tiếp",
    "Người đang xem thấy comment mới gần thời gian thực",
    "Người vào trễ hoặc rớt mạng xem được comment cũ, cuộn ngược theo trang",
    "Lọc spam: chặn gửi dồn, comment trùng lặp và nội dung bị gắn cờ",
    "Hiện số người đang xem gần đúng",
  ],
  nfr: [
    {
      t: "Comment tới người xem trong khoảng **1 giây** (p99)",
      why: "Comment trễ hơn hình ảnh vài giây thì mất ngữ cảnh: mọi người bàn về cảnh đã qua. Dẫn tới kết nối giữ sẵn (SSE) thay cho polling, và gom lô ngắn vài trăm ms.",
    },
    {
      t: "Một video có tới **5 triệu** người xem đồng thời",
      why: "Fan-out mới là nút thắt, không phải lượng ghi: mỗi comment nhân với số người xem. Nên gửi theo gateway thay vì theo user, và lấy mẫu khi comment quá dày.",
    },
    {
      t: "Availability hơn consistency: hai người xem thấy thứ tự hơi khác nhau vẫn chấp nhận được",
      why: "Comment là luồng trôi nhanh, không ai đối chiếu thứ tự tuyệt đối. Đổi lại hệ thống không phải chờ đồng bộ toàn cục trên đường nóng.",
    },
    {
      t: "Comment đã nhận 202 thì không mất",
      why: "Người gửi thấy comment của mình hiện rồi biến mất là lỗi rõ nhất. Chỉ trả 202 sau khi Kafka ghi với `acks=all` và đủ replica in-sync, còn đường đẩy được phép rơi tin vì có đường bắt kịp. Xem Kafka chuyên sâu.",
    },
  ],
  capacity: "Giả định giờ cao điểm: 1 triệu video phát cùng lúc, 100 triệu người xem, tổng 100.000 comment/s, mỗi comment ~200 B. Lưu: 100.000 × 200 B = 20 MB/s ≈ 1,7 TB/ngày. Kết nối: 100 triệu ÷ 100.000 kết nối mỗi gateway = 1.000 gateway. Video nóng: 5 triệu người xem, 2.000 comment/s; fan-out thô = 2.000 × 5 triệu = 10 tỷ lần gửi/s, nên lấy mẫu còn 20 comment/s (100 triệu lần gửi/s) và gom 2 lô/s mỗi kết nối (10 triệu event/s trên 50 gateway, ~200.000 event/s mỗi gateway). Ghi DB của video nóng: 2.000 item ≤ 1 KB = 2.000 WCU, vượt 1.000 WCU của một partition DynamoDB nên cần ít nhất 2 shard, chọn 4.",
  entities: ["LiveVideo (shard_count)", "Comment (comment_id, video_id, user_id, text, created_at, status)", "User (độ tin cậy)", "ModerationDecision"],
  api: [
    "POST /videos/{id}/comments { text, client_msg_id } → 202 { comment_id }",
    "GET /videos/{id}/comments/stream (SSE, header Last-Event-ID) → event: lô comment, số người xem",
    "GET /videos/{id}/comments?before={cursor}&limit=50 → { items, next_cursor }",
  ],
  hldWhy: [
    "**Comment Service** chỉ kiểm tra rẻ (rate limit, trùng lặp) rồi ghi Kafka, để đường gửi không chờ DB hay bộ lọc ML.",
    "**Kafka** với key `video_id` giữ thứ tự theo video và cho hai consumer group độc lập: một ghi DB, một đẩy realtime.",
    "**DynamoDB** lưu lịch sử với partition key `video_id#shard` để video nóng không dồn vào một partition.",
    "**Fan-out Worker** gom lô, lấy mẫu rồi publish một bản mỗi lô lên kênh của video, kèm ghi Redis Stream giữ ~1.000 lô gần nhất (khoảng 8 phút) để bắt kịp.",
    "**SSE Gateway** chỉ subscribe kênh của video có người xem trên node đó và chia tin cho các kết nối trong RAM.",
  ],
  hld: {
    id: "hld-live-comments",
    title: "HLD — Live Comments",
    h: 380,
    scenario: "Comment đi Comment Service → Kafka, rồi tách hai nhánh: lưu DynamoDB và fan-out qua Redis tới SSE Gateway.",
    context: "Đường gửi chỉ chờ Kafka, đường đẩy là at-most-once nên Redis Stream giữ comment gần nhất để client bắt kịp. Để ý ô Fan-out Worker gom 2.000 comment/s thành 2 lô mỗi giây.",
    nodes: [
      { id: "poster", x: 80, y: 70, label: "Người comment" },
      { id: "api", x: 250, y: 70, label: "Comment Service" },
      { id: "limit", x: 250, y: 190, label: "Redis Rate Limit", s: "đếm theo user" },
      { id: "kafka", x: 430, y: 70, label: "Kafka", s: "key=video_id" },
      { id: "persist", x: 600, y: 70, label: "Persist Worker" },
      { id: "db", x: 710, y: 190, label: "DynamoDB", s: "video#shard" },
      { id: "fanout", x: 430, y: 190, label: "Fan-out Worker", s: "lô 500 ms" },
      { id: "recent", x: 600, y: 310, label: "Redis Stream", s: "~1.000 lô gần nhất" },
      { id: "pubsub", x: 430, y: 310, label: "Redis Pub/Sub", s: "kênh video:42" },
      { id: "gw", x: 250, y: 310, label: "SSE Gateway" },
      { id: "viewer", x: 80, y: 310, label: "Người xem" },
    ],
    links: [
      ["poster", "api"],
      ["api", "limit"],
      ["api", "kafka"],
      ["kafka", "persist"],
      ["persist", "db"],
      ["kafka", "fanout"],
      ["fanout", "recent"],
      ["fanout", "pubsub"],
      ["pubsub", "gw"],
      ["gw", "viewer"],
    ],
    variants: [
      {
        name: "Gửi comment",
        steps: [
          {
            note: "Người xem gửi comment kèm `client_msg_id` để retry không tạo bản trùng.",
            msgs: [["poster", "api", "POST /videos/42/comments"]],
            detail: "Chỉ user đã đăng nhập mới gửi được; xem thì không cần. `client_msg_id` do client sinh, gửi lại khi timeout vẫn mang cùng giá trị.",
          },
          {
            note: "Kiểm tra rẻ trong Redis: `client_msg_id` đã gặp chưa, rồi hạn mức theo user và video, rồi nội dung lặp.",
            msgs: [["api", "limit", "SET idem NX, INCR rl:u7:42, SET dup NX"], ["limit", "api", "mới, dưới hạn mức", "ok"]],
            detail: "`SET idem:u7:<client_msg_id> NX EX 300` chạy trước: key đã có thì trả lại `comment_id` cũ, nên retry không bị lọc trùng nhầm. Sau đó `INCR` kèm `EXPIRE` (mẫu rate limiter của Redis) chặn gửi dồn, `SET NX EX 30` trên hash (user, text) chặn câu lặp.",
          },
          {
            note: "Ghi Kafka với key `video_id` rồi trả 202 cho người gửi.",
            msgs: [["api", "kafka", "produce key=42 acks=all"], ["kafka", "api", "ack", "ok"], ["api", "poster", "202 { comment_id }", "ok"]],
            set: { kafka: "partition 7: +1" },
            detail: "Cùng key thì cùng partition, nên comment của một video giữ thứ tự ghi. `acks=all` cộng đủ replica in-sync mới cho phép hứa không mất sau 202.",
          },
          {
            note: "Persist Worker đọc theo lô và ghi DynamoDB vào một trong 4 shard của video.",
            msgs: [["kafka", "persist", "poll 500 bản"], ["persist", "db", "BatchWriteItem 42#0..3"]],
            set: { db: "42#2 ← c_9001" },
            detail: "DB chậm hay bị throttle chỉ làm consumer group này tụt lag; comment vẫn nằm trong Kafka và đường realtime không bị ảnh hưởng.",
          },
          {
            note: "Fan-out Worker gom lô 500 ms, ghi lô vào Redis Stream rồi publish một bản lên kênh của video.",
            msgs: [["kafka", "fanout", "poll"], ["fanout", "recent", "XADD MAXLEN ~ 1000"], ["fanout", "pubsub", "SPUBLISH video:42 lô"]],
            set: { fanout: "1.000 → lô 10", recent: "id 1733-5" },
            lesson: "Đường gửi chỉ chờ Kafka; lưu trữ và fan-out là hai consumer group chạy độc lập.",
            detail: "Video nóng có 1.000 comment trong 500 ms, worker lấy mẫu còn ~10 rồi publish một lần. Lấy mẫu ở worker thì mọi gateway nhận cùng một lô, người xem thấy cùng nội dung.",
          },
        ],
      },
      {
        name: "Đẩy tới người xem",
        steps: [
          {
            note: "Người xem mở SSE; gateway subscribe kênh `video:42` nếu đây là người xem đầu tiên của video trên node.",
            msgs: [["viewer", "gw", "GET /videos/42/comments/stream"], ["gw", "pubsub", "SSUBSCRIBE video:42"]],
            set: { gw: "video:42 → 1 kết nối" },
            detail: "Sharded Pub/Sub (Redis 7.0) chỉ gửi tin trong shard giữ kênh, không phát tới mọi node cluster. Người xem sau trên cùng gateway chỉ thêm vào danh sách trong RAM.",
          },
          {
            note: "Mỗi lô tới gateway đúng một lần, dù node đó giữ 100.000 người xem video này.",
            msgs: [["pubsub", "gw", "lô 10 comment", "ok"]],
            set: { gw: "video:42 → 100.000 kết nối" },
            detail: "Số lần gửi qua mạng bằng số gateway có người xem, không bằng số người xem. LB băm theo `video_id` để gom người xem một video vào ít gateway.",
          },
          {
            note: "Gateway ghi lô vào buffer từng kết nối, event SSE mang `id` là id trong Redis Stream.",
            msgs: [["gw", "viewer", "id: 1733-5 data: [10 comment]", "ok"]],
            good: ["viewer"],
            lesson: "Fan-out theo gateway và gửi theo lô, không theo từng người xem và từng comment.",
            detail: "Buffer của kết nối đầy thì bỏ lô cũ, vì comment trôi nhanh và người xem không đọc kịp. Trình duyệt nhớ `id` cuối để gửi lại khi nối lại.",
          },
        ],
      },
      {
        name: "Rớt mạng và xem comment cũ",
        steps: [
          {
            note: "Trình duyệt tự nối lại, có thể vào gateway khác, và gửi header `Last-Event-ID`.",
            msgs: [["viewer", "gw", "GET stream, Last-Event-ID: 1733-5"]],
            bad: ["viewer"],
            detail: "EventSource tự reconnect và gửi id event cuối đã nhận. Client chờ ngẫu nhiên trước khi nối lại để gateway chết không gây reconnect storm.",
          },
          {
            note: "Gateway đọc Redis Stream từ id cuối và gửi bù phần lỡ trước khi đẩy tiếp lô mới.",
            msgs: [["gw", "recent", "XRANGE video:42 (1733-5 +"], ["recent", "gw", "12 entry", "ok"], ["gw", "viewer", "gửi bù 12 lô", "ok"]],
            good: ["viewer"],
            detail: "Stream ID luôn tăng nên đọc từ id cuối là đủ. Id đã bị cắt khỏi stream (rớt quá lâu) thì bỏ qua phần giữa, client lấy lịch sử qua API.",
          },
          {
            note: "Cuộn ngược xem comment cũ: API phân trang theo cursor, đọc 4 shard rồi trộn.",
            msgs: [["viewer", "api", "GET ?before=c_9001&limit=50"], ["api", "db", "Query 42#0..3, SK < c_9001"], ["db", "api", "4 × 50 item", "ok"], ["api", "viewer", "50 item + next_cursor", "ok"]],
            lesson: "Bắt kịp ngắn hạn từ Redis Stream, lịch sử dài từ DynamoDB theo cursor.",
            detail: "Cursor là `comment_id` sắp theo thời gian nên trang sau không lệch khi comment mới chèn vào đầu. Mỗi shard lấy 50 rồi trộn giữ 50 mới nhất.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Một comment tới 5 triệu người xem bằng cách nào?",
      bad: "Client polling DB mỗi giây.",
      good: "SSE tới gateway, gateway subscribe kênh Pub/Sub theo video.",
      great: "Gom người xem một video vào ít gateway, Fan-out Worker gửi theo lô và lấy mẫu.",
      why: {
        bad: "5 triệu request/s chỉ để hỏi \"có gì mới không\", phần lớn trả rỗng, và trễ trung bình nửa chu kỳ poll. Long polling đỡ hơn nhưng mỗi tin vẫn tốn một request mới (https://www.rfc-editor.org/rfc/rfc6202).",
        good: "SSE hợp vì người xem đọc nhiều hơn gửi, và trình duyệt tự nối lại (https://html.spec.whatwg.org/multipage/server-sent-events.html). Nhưng người xem rải đều trên 1.000 gateway thì mỗi comment vẫn phải tới gần như mọi gateway.",
        great: "LB băm `video_id` ra một nhóm gateway, nhóm nới thêm node khi video đông, nên video nóng chỉ nằm trên vài chục gateway. Redis sharded Pub/Sub giữ kênh trong một shard (https://redis.io/docs/latest/develop/pubsub/). Worker gửi lô 500 ms và lấy mẫu, nên lưu lượng không tăng theo số comment.",
      },
    },
    {
      q: "Lưu comment của video nóng và phân trang lịch sử thế nào?",
      bad: "Bảng SQL, `ORDER BY created_at LIMIT 50 OFFSET n`.",
      good: "DynamoDB, partition key `video_id`, sort key `comment_id`, phân trang bằng cursor.",
      great: "Partition key `video_id#shard` với 4 shard, ghi theo lô qua Kafka, đọc trộn các shard.",
      why: {
        bad: "OFFSET vẫn đọc rồi bỏ n dòng nên trang càng sâu càng chậm. Comment mới chèn vào đầu làm trang sau lặp hoặc sót dòng.",
        good: "Cursor theo `comment_id` sắp theo thời gian cho trang ổn định. Nhưng mỗi partition chỉ chịu 1.000 WCU/s, video 2.000 comment/s dồn vào một key sẽ bị throttle (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-design.html).",
        great: "Thêm hậu tố shard rải ghi sang nhiều partition; đọc một trang phải query từng shard rồi trộn (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/bp-partition-key-sharding.html). Số shard lưu trên `LiveVideo` và chỉ tăng cho video nóng, nên video thường vẫn đọc một key.",
      },
    },
    {
      q: "Rớt mạng vài giây thì bắt kịp thế nào?",
      bad: "Nối lại rồi tải lại toàn bộ comment.",
      good: "Nối lại rồi gọi API lịch sử lấy 50 comment mới nhất.",
      great: "Header `Last-Event-ID` cộng Redis Stream giữ ~1.000 lô gần nhất mỗi video.",
      why: {
        bad: "Gateway chết làm 100.000 client cùng nối lại và cùng tải lại, dồn tải vào DB đúng lúc hệ thống đang yếu.",
        good: "Tải vừa phải nhưng không biết client đã lỡ bao nhiêu: lỡ hơn 50 thì hổng, lỡ ít hơn thì trùng.",
        great: "Trình duyệt tự gửi id event cuối khi nối lại, gateway chạy `XRANGE` từ id đó (dấu `(` loại chính nó) và gửi bù đúng phần thiếu (https://redis.io/docs/latest/commands/xrange/). `XADD MAXLEN ~ 1000` cắt gần đúng nên rẻ, và ID trong stream luôn tăng (https://redis.io/docs/latest/commands/xadd/).",
      },
    },
    {
      q: "Chặn spam mà không làm chậm comment?",
      bad: "Gọi bộ phân loại ML đồng bộ cho từng comment trước khi trả lời.",
      good: "Rate limit theo user trước khi nhận comment.",
      great: "Kiểm tra rẻ đồng bộ, phân loại bất đồng bộ rồi rút comment bằng event ẩn.",
      why: {
        bad: "Bộ phân loại trở thành phụ thuộc trên đường nóng: chậm thì mọi comment chậm, sập thì không ai comment được.",
        good: "Chặn được gửi dồn nhưng không chặn comment trùng từ nhiều tài khoản, hay nội dung xấu gửi chậm. Mẫu `INCR` kèm `EXPIRE` của Redis đủ rẻ để chạy mỗi request (https://redis.io/docs/latest/commands/incr/).",
        great: "Đồng bộ chỉ chạy lệnh O(1): hạn mức theo user và video, `SET NX EX` trên hash nội dung để chặn lặp (https://redis.io/docs/latest/commands/set/). Bộ phân loại đọc Kafka song song, gắn cờ thì đánh dấu ẩn trong DB và publish event ẩn theo `comment_id`; client gỡ comment, API lịch sử lọc comment đã ẩn.",
      },
    },
  ],
  sims: ["realtime", "kafka-group", "retry-storm"],
  tiers: [
    {
      title: "Comment hiện cho người đang xem",
      angle: "Một server, một bảng comment, đủ cho vài trăm người xem một video.",
      points: [
        {
          t: "POST ghi comment vào DB, người xem giữ một kết nối SSE để nhận comment mới.",
          why: "SSE là một response HTTP kéo dài nên không cần Upgrade như WebSocket, và trình duyệt tự nối lại. Comment chỉ đi một chiều từ server xuống, chiều gửi dùng POST riêng. Xem Realtime Updates.",
        },
        {
          t: "Lịch sử phân trang bằng cursor `comment_id`, không dùng OFFSET.",
          why: "Comment mới liên tục chèn vào đầu danh sách, OFFSET sẽ lặp hoặc sót dòng. `comment_id` sắp theo thời gian cho trang ổn định.",
        },
        "Client hiện comment của chính mình ngay khi server xác nhận, không chờ vòng fan-out.",
      ],
    },
    {
      title: "Một video có năm triệu người xem",
      angle: "Một server không giữ nổi kết nối, và fan-out mới là phần tốn chứ không phải ghi.",
      points: [
        {
          t: "Tách SSE Gateway giữ kết nối khỏi Comment Service nhận ghi; nối hai bên bằng Pub/Sub theo video.",
          why: "Gateway tốn RAM theo số kết nối, Comment Service tốn CPU theo số comment, nên scale riêng. Gateway chỉ subscribe kênh của video đang có người xem trên node. Xem Realtime Gateway Ở Quy Mô Lớn.",
        },
        {
          t: "LB băm theo `video_id` để người xem cùng video dồn về ít gateway.",
          why: "Mỗi lô phải tới mọi gateway có người xem video đó. Rải đều trên 1.000 gateway thì một comment thành 1.000 lần gửi; gom về 50 gateway thì còn 50.",
        },
        {
          t: "Fan-out Worker gom lô vài trăm ms và lấy mẫu khi comment quá dày.",
          why: "2.000 comment/s không ai đọc kịp, gửi hết chỉ tốn băng thông và pin điện thoại. Lấy mẫu ở worker thì mọi gateway nhận cùng một lô.",
        },
        {
          t: "Ghi DB qua Kafka theo lô, partition key DynamoDB thêm hậu tố shard cho video nóng.",
          why: "Một partition DynamoDB chịu tối đa 1.000 WCU/s, video 2.000 comment/s cần ít nhất hai shard. Kafka hấp thụ đỉnh khi DB throttle.",
        },
        {
          t: "Số người xem gần đúng: mỗi gateway đếm kết nối theo video, gửi tổng vài giây một lần.",
          why: "Đếm chính xác từng lượt vào ra là hàng triệu event mỗi phút không ai cần. Gộp theo cửa sổ thời gian ngắn như presence. Xem Presence: online, offline, last seen.",
        },
      ],
    },
    {
      title: "Gateway, Redis hay worker chết giữa buổi",
      angle: "Giờ hỏi comment có mất hay trùng không khi một thành phần chết, thay vì hỏi có đủ nhanh không.",
      points: [
        {
          t: "Pub/Sub là at-most-once nên Redis Stream giữ ~1.000 lô gần nhất mỗi video để gửi bù.",
          why: "Gateway đang restart hoặc subscriber rớt mạng lúc publish thì mất lô. Client nối lại gửi `Last-Event-ID`, gateway đọc stream từ id đó và gửi phần thiếu.",
        },
        {
          t: "Client nối lại sau khoảng chờ ngẫu nhiên, gateway mới giới hạn số handshake mỗi giây.",
          why: "Gateway giữ 100.000 người xem chết thì cả 100.000 nối lại cùng giây. Jitter rải họ ra theo thời gian, trần handshake bảo vệ node mới khởi động.",
        },
        {
          t: "Worker chết thì consumer group chia lại partition, đọc tiếp từ offset đã commit.",
          why: "Lô giữa lần commit cuối và lúc chết sẽ được xử lý lại, nên DB ghi idempotent theo `comment_id` và client bỏ comment trùng id.",
        },
        "Bộ lọc spam bất đồng bộ chết thì comment vẫn chạy, hạn mức đồng bộ siết chặt hơn tới khi bộ lọc hồi phục.",
      ],
    },
    {
      title: "Chặn spam và đo được độ trễ",
      angle: "Từ \"chạy đúng\" sang \"không bị lạm dụng và biết khi nào chậm\".",
      points: [
        {
          t: "Đồng bộ chỉ kiểm tra rẻ: hạn mức theo user và video, nội dung lặp, danh sách chặn.",
          why: "Các lệnh Redis O(1) giữ đường gửi dưới vài ms. Tài khoản mới hoặc độ tin cậy thấp nhận hạn mức chặt hơn. Xem Rate Limiting.",
        },
        {
          t: "Bộ phân loại đọc Kafka song song; gắn cờ thì đánh dấu ẩn và publish event ẩn theo `comment_id`.",
          why: "Comment xấu có thể hiện vài giây rồi biến mất, đổi lại đường gửi không phụ thuộc vào ML. Event ẩn đi cùng kênh và vào Redis Stream nên cả client đang xem lẫn client bắt kịp đều gỡ comment; API lịch sử lọc comment đã ẩn.",
        },
        {
          t: "Đo độ trễ đầu cuối: từ lúc Kafka nhận tới lúc gateway ghi vào socket, theo p99.",
          why: "Gắn thời điểm nhận vào comment rồi gateway tính chênh lệch khi gửi. Lag của consumer group fan-out là tín hiệu sớm nhất của comment bị kẹt.",
        },
        "Chỉ user đăng nhập mới gửi được; xem không cần đăng nhập nhưng vẫn qua rate limit kết nối theo IP.",
      ],
    },
    {
      title: "Xem lại và giảm chi phí kết nối",
      angle: "Buổi phát đã kết thúc hoặc quá lớn: chi phí kết nối và tính năng xem lại quan trọng hơn độ trễ.",
      points: [
        {
          t: "Lưu thêm `offset_ms` tính từ lúc bắt đầu phát để khi xem lại, comment hiện đúng khoảnh khắc.",
          why: "Bản ghi lại không còn realtime, client tải comment theo khoảng thời gian video đang phát. Truy vấn theo khoảng `offset_ms` cần sort key hoặc index tương ứng.",
        },
        {
          t: "Buổi phát kết thúc thì xoá Redis Stream, dời comment cũ sang kho rẻ hơn theo chính sách giữ.",
          why: "Bộ đệm bắt kịp chỉ có ích khi còn người xem trực tiếp. Lịch sử hiếm khi được đọc lại sau vài tuần.",
        },
        {
          t: "Video cực lớn có thể đổi sang ảnh chụp lô comment qua CDN mỗi vài giây, bỏ kết nối giữ sẵn.",
          why: "Hàng triệu kết nối giữ sẵn tốn RAM gateway cả khi không có tin. Đổi lại trễ tăng lên vài giây, chỉ hợp khi comment đã bị lấy mẫu mạnh.",
        },
      ],
    },
  ],
});
