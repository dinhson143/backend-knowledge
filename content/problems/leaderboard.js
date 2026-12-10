BK.problem({
  id: "leaderboard",
  level: 2,
  title: "Real-time Leaderboard",
  summary: "Bảng xếp hạng cho hàng chục triệu người chơi: điểm cập nhật sau mỗi trận trong vài giây, xem top 100 và hạng của mình, reset theo ngày, tuần, mùa, và không để điểm gian lận lên bảng.",
  topics: ["redis", "sharding", "distributed-counter", "idempotency", "kafka", "pattern-realtime", "rate-limiting"],
  fr: [
    "Sau mỗi trận, điểm mùa của người chơi cộng hoặc trừ theo kết quả do game server chấm",
    "Xem top 100 của mùa, cập nhật gần như realtime",
    "Xem hạng của mình kèm vài người đứng ngay trên và dưới",
    "Có bảng ngày, tuần và mùa; hết kỳ thì bảng mới bắt đầu từ 0 và bảng cũ được chốt để trao thưởng",
    "Cùng điểm thì ai đạt mức điểm đó trước xếp trên",
  ],
  nfr: [
    {
      t: "Điểm mới hiện trên bảng trong vài giây sau khi trận kết thúc",
      why: "Người chơi mở bảng ngay sau trận để xem mình lên bao nhiêu hạng. Đường ghi đi qua queue nên bảng chỉ đúng sau một khoảng trễ ngắn (eventual consistency); đo khoảng đó từ lúc trận kết thúc tới lúc `ZADD` xong.",
    },
    {
      t: "Đọc hạng của một người trong vài chục mili giây, kể cả lúc đông nhất",
      why: "Lúc đỉnh buổi tối có khoảng 12.000 lần đọc/s so với 4.600 lần ghi/s. Với tải đó, mỗi lần đọc không được quét hay đếm cả bảng.",
    },
    {
      t: "Không mất và không cộng trùng điểm, kể cả khi worker chết hay event giao lại",
      why: "Queue giao at-least-once nên một kết quả trận có thể tới hai lần. Điểm bền nằm trong DB với unique theo trận; Redis chỉ là bản dựng lại được.",
    },
    {
      t: "Điểm gian lận không được lên bảng, hoặc bị gỡ nhanh khi phát hiện",
      why: "Top 100 là chỗ ai cũng nhìn và thường gắn phần thưởng, nên một điểm giả ở đó làm mất lòng tin vào cả bảng.",
    },
  ],
  capacity: "Giả định 50 triệu người chơi có điểm trong mùa, 10 triệu DAU, mỗi người 8 trận/ngày: 80 triệu cập nhật/ngày ≈ 930/s, đỉnh buổi tối ×5 ≈ 4.600/s. Đọc: 10 triệu × 20 lần mở bảng = 200 triệu/ngày ≈ 2.300/s, đỉnh ≈ 12.000/s; giả định chia 16 shard (con số ví dụ) thì mỗi lần đọc hạng là 16 lệnh `ZCOUNT`, tức ~190.000 lệnh/s rải trên 16 master. Bộ nhớ: giả định ~100 B mỗi phần tử sorted set (member, score và chi phí cấu trúc, ước lượng chứ không phải số chính thức) nên 50 triệu × 100 B ≈ 5 GB mỗi bảng; bảng ngày, tuần, theo khu vực nhân con số này lên.",
  entities: ["Match (match_id, kết thúc lúc, chữ ký game server)", "ScoreEvent (match_id, user_id, delta) unique (match_id, user_id)", "PeriodScore (board: day | week | season, period_id, user_id, points, reached_at)", "SeasonResult (season_id, user_id, rank cuối, phần thưởng)"],
  api: [
    "Game server → Kafka: match-results, mỗi người chơi một message key `user_id` { match_id, season_id, user_id, delta, chữ ký }",
    "GET /seasons/{id}/top?limit=100 → [{ rank, user, points }]",
    "GET /seasons/{id}/me?around=5 → { rank, points, neighbors[] }",
    "WS /seasons/{id}/top/stream → đẩy top 100 khi đổi",
  ],
  hldWhy: [
    "**Game server** chấm điểm và phát kết quả trận đã ký vào Kafka, mỗi người chơi một message key `user_id`, client không bao giờ tự gửi điểm.",
    "**Score Worker** kiểm chữ ký và giới hạn, ghi điểm vào Score DB với unique theo trận, rồi `ZADD` điểm tuyệt đối vào đúng shard.",
    "**Score DB** là nguồn sự thật để dựng lại Redis và chốt kết quả mùa; Redis chỉ giữ thứ tự để đọc nhanh.",
    "**Redis Cluster** chia mỗi bảng thành nhiều sorted set (ví dụ 16) theo `hash(user_id)`, nên hạng toàn cục là tổng `ZCOUNT` trên mọi shard.",
    "**Rank API** cache top 100 trong thời gian ngắn (ví dụ một giây), còn **Push** đẩy top 100 qua WebSocket khi nó đổi.",
  ],
  hld: {
    id: "hld-leaderboard",
    title: "HLD — Real-time Leaderboard",
    h: 400,
    scenario: "Game server phát kết quả trận; worker ghi DB rồi cập nhật sorted set theo shard cho mỗi bảng ngày, tuần, mùa; Rank API ghép hạng toàn cục từ các shard.",
    context: "Ví dụ mỗi bảng (mùa 12) là 16 sorted set `lb:s12:0..15`, người chơi nằm ở shard `hash(user_id) % 16`. Để ý ô Score DB và Redis: DB giữ tổng điểm bền, Redis chỉ nhận điểm tuyệt đối tính từ DB nên chạy lại không làm sai.",
    nodes: [
      { id: "client", x: 70, y: 70, label: "Client" },
      { id: "game", x: 250, y: 70, label: "Game Server", s: "chấm điểm trận", w: 140 },
      { id: "kafka", x: 470, y: 70, label: "Kafka", s: "match-results", w: 150 },
      { id: "db", x: 700, y: 70, label: "Score DB", s: "nguồn sự thật", w: 150 },
      { id: "api", x: 250, y: 210, label: "Rank API", s: "cache top 1 s", w: 140 },
      { id: "worker", x: 470, y: 210, label: "Score Worker", s: "kiểm, ghi, ZADD", w: 150 },
      { id: "redis", x: 700, y: 210, label: "Redis Cluster", s: "16 shard ZSET", w: 150 },
      { id: "push", x: 470, y: 330, label: "Push", s: "WebSocket top 100", w: 150 },
      { id: "review", x: 700, y: 330, label: "Review queue", s: "điểm bất thường", w: 150 },
    ],
    links: [
      ["client", "game"],
      ["game", "kafka"],
      ["kafka", "worker"],
      ["worker", "db"],
      ["worker", "redis"],
      ["worker", "push"],
      ["worker", "review"],
      ["client", "api"],
      ["api", "redis"],
    ],
    variants: [
      {
        name: "Ghi điểm sau trận và xem hạng",
        steps: [
          {
            note: "Trận kết thúc; **game server** chấm điểm và phát kết quả đã ký.",
            msgs: [
              ["client", "game", "kết thúc trận 881"],
              ["game", "kafka", "match 881: u7 +25, ký", "ok"],
            ],
            set: { kafka: "match 881 (key u7)" },
            detail: "Client chỉ gửi thao tác chơi, không gửi điểm. Key `user_id` đưa mọi kết quả của một người vào cùng partition nên worker xử lý theo đúng thứ tự.",
          },
          {
            note: "Worker ghi **event và tổng điểm mới** trong một transaction.",
            msgs: [
              ["kafka", "worker", "match 881"],
              ["worker", "db", "INSERT event (881, u7) + points=1.250", "ok"],
            ],
            set: { db: "u7: 1.250 điểm", worker: "đã ghi DB" },
            detail: "Unique `(match_id, user_id)` chặn cộng trùng. `reached_at` lưu lúc đạt tổng mới để làm tie-break.",
          },
          {
            note: "Worker `ZADD` **điểm tuyệt đối** vào shard của u7.",
            msgs: [
              ["worker", "redis", "ZADD lb:s12:5 score(1.250) u7", "ok"],
            ],
            set: { redis: "u7 ở shard 5" },
            detail: "Score ghép điểm và thời điểm đạt điểm vào một số, nên ai đạt trước xếp trên khi bằng điểm. Ghi giá trị tuyệt đối thay vì `ZINCRBY` nên ghi lại lần hai vẫn ra cùng kết quả.",
          },
          {
            note: "Client hỏi hạng: Rank API cộng **`ZCOUNT` của 16 shard**.",
            msgs: [
              ["client", "api", "GET /seasons/12/me"],
              ["api", "redis", "16 × ZCOUNT (score +inf", "ok"],
              ["api", "client", "hạng 48.120", "ok"],
            ],
            lesson: "Hạng toàn cục bằng 1 cộng số người có score lớn hơn trên mọi shard, mỗi shard O(log N).",
            detail: "`ZCOUNT` chỉ tốn O(log N) vì dựa vào rank nội bộ chứ không duyệt khoảng. Các lệnh chạy song song nên độ trễ bằng shard chậm nhất.",
          },
        ],
      },
      {
        name: "Worker chết giữa DB và Redis",
        steps: [
          {
            note: "Worker ghi DB xong thì **chết** trước khi `ZADD`.",
            msgs: [
              ["worker", "db", "INSERT event (881, u7) + points=1.250", "ok"],
              ["worker", "redis", "ZADD …", "err"],
            ],
            set: { db: "u7: 1.250 điểm", redis: "u7: còn 1.225", worker: "💥 down" },
            bad: ["worker"],
            detail: "Offset Kafka chưa commit nên event sẽ được giao lại cho worker khác. Trong lúc đó Redis cũ hơn DB một trận.",
          },
          {
            note: "Event **giao lại**; INSERT trùng nên không cộng lần hai.",
            msgs: [
              ["kafka", "worker", "match 881 (giao lại)", "warn"],
              ["worker", "db", "INSERT event (881, u7)"],
              ["db", "worker", "trùng, points vẫn 1.250", "ok"],
            ],
            set: { worker: "worker mới" },
            good: ["worker"],
            detail: "Unique key biến lần giao lại thành vô hại ở DB. Worker vẫn đọc tổng hiện tại để đi tiếp bước sau.",
          },
          {
            note: "Worker vẫn `ZADD` **tổng lấy từ DB**, Redis bắt kịp.",
            msgs: [
              ["worker", "redis", "ZADD lb:s12:5 score(1.250) u7", "ok"],
            ],
            set: { redis: "u7: 1.250" },
            lesson: "Ghi điểm tuyệt đối từ nguồn sự thật thì chạy lại bao nhiêu lần Redis cũng hội tụ.",
            detail: "Nếu dùng `ZINCRBY` thì phải biết lần trước đã cộng chưa, và không có cách biết. Mất cả Redis thì dựng lại bảng từ bảng PeriodScore.",
          },
        ],
      },
      {
        name: "Điểm bất thường bị giữ lại",
        steps: [
          {
            note: "Kết quả trận vượt **giới hạn hợp lý** của chế độ chơi.",
            msgs: [
              ["kafka", "worker", "match 902: u9 +9.000"],
              ["worker", "review", "giữ lại: vượt trần (ví dụ +500/trận)", "warn"],
            ],
            set: { review: "u9: chờ xét" },
            bad: ["review"],
            detail: "Trần đặt theo chế độ chơi và thời lượng trận. Điểm chờ xét được ghi DB với trạng thái HELD, chưa vào Redis.",
          },
          {
            note: "Người duyệt xác nhận gian lận; **ẩn người chơi** khỏi mọi bảng.",
            msgs: [
              ["review", "worker", "xác nhận gian lận u9", "warn"],
              ["worker", "db", "u9 hidden, huỷ event 902", "ok"],
              ["worker", "redis", "ZREM lb:s12:7 u9", "ok"],
            ],
            set: { db: "u9: hidden", redis: "không còn u9" },
            good: ["review"],
            lesson: "Điểm chỉ lên bảng sau khi qua kiểm tra; gỡ một người là thao tác trên DB rồi xoá khỏi Redis.",
            detail: "Không xác nhận thì chuyển HELD thành APPLIED và `ZADD` như đường thường. Bảng mùa chốt từ DB nên điểm đã huỷ không vào phần thưởng.",
          },
        ],
      },
      {
        name: "Đóng mùa 12, mở mùa 13",
        steps: [
          {
            note: "Hết giờ mùa 12: kết quả trận mới mang **season 13** nên ghi sang key mới.",
            msgs: [
              ["game", "kafka", "match 990: season 13"],
              ["kafka", "worker", "match 990"],
              ["worker", "redis", "ZADD lb:s13:3 …", "ok"],
            ],
            set: { redis: "s12 đóng · s13 mở" },
            detail: "Season lấy theo giờ kết thúc trận tại game server, không theo giờ worker xử lý. Không có lệnh reset nào: bảng mới là key mới, bắt đầu rỗng.",
          },
          {
            note: "Chốt **kết quả mùa 12 từ DB** sau thời gian chờ event trễ.",
            msgs: [
              ["worker", "db", "xếp hạng s12 → SeasonResult", "ok"],
            ],
            set: { db: "SeasonResult s12 đã chốt" },
            detail: "Event của mùa 12 tới trễ trong thời gian chờ vẫn ghi vào s12. Sau khi chốt, event trễ hơn chỉ vào DB để đối soát, không đổi phần thưởng.",
          },
          {
            note: "**`UNLINK`** từng key trong 16 key của mùa 12, bộ nhớ thu hồi ở thread nền.",
            msgs: [
              ["worker", "redis", "16 × UNLINK lb:s12:i", "ok"],
            ],
            set: { redis: "chỉ còn s13" },
            lesson: "Reset theo kỳ là đổi tên key theo kỳ, không phải xoá dữ liệu giữa giờ cao điểm.",
            detail: "`DEL` một sorted set 3 triệu phần tử chặn Redis trong lúc giải phóng; `UNLINK` chỉ gỡ key khỏi keyspace rồi giải phóng ở thread khác. Các key nằm ở slot khác nhau nên phải gọi riêng từng key, một lệnh nhiều key khác slot bị Redis Cluster từ chối.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Lưu bảng xếp hạng ở đâu để đọc hạng nhanh?",
      bad: "Bảng SQL, mỗi lần xem hạng chạy `COUNT(*) WHERE points > ?`.",
      good: "Một Redis sorted set: `ZADD` khi có điểm, `ZREVRANK` khi xem hạng.",
      great: "Sorted set với score ghép điểm và thời điểm, ghi điểm tuyệt đối từ DB, biết giới hạn một key nằm trên một master.",
      why: {
        bad: "Index B-tree giúp tìm dòng nhanh, nhưng `COUNT(*)` vẫn phải duyệt mọi mục index có điểm lớn hơn, nên người hạng 40 triệu phải đếm qua 40 triệu mục. Với 12.000 lần đọc/s lúc đỉnh, DB chỉ còn lo đếm.",
        good: "`ZADD` và `ZRANK` đều O(log N), `ZRANGE … REV` lấy top K trong O(log N + M) (https://redis.io/docs/latest/commands/zrank/, https://redis.io/docs/latest/commands/zrange/). Nhưng bằng điểm thì Redis xếp theo thứ tự byte của member, với `REV` là ngược thứ tự byte, không phải ai đạt trước. Xem Redis chuyên sâu.",
        great: "Score là double nên chỉ biểu diễn chính xác số nguyên tới 2^53 (https://redis.io/docs/latest/commands/zadd/): `points × 10^7 + (10^7 − 1 − giây từ đầu mùa)` vừa với điểm dưới 10^8 và mùa dưới 115 ngày. Ghi điểm tuyệt đối thay vì `ZINCRBY` để event lặp không cộng hai lần. Một key thuộc đúng một hash slot nên một bảng không thể vượt một master (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/).",
      },
    },
    {
      q: "Bảng vượt sức một node: chia shard mà vẫn ra hạng toàn cục?",
      bad: "Chia theo `hash(user_id)` rồi trả `ZREVRANK` của shard làm hạng.",
      good: "Chia theo `hash(user_id)`, hạng = 1 + tổng `ZCOUNT (score +inf` trên mọi shard, top K ghép từ top K từng shard.",
      great: "Giữ chia theo user cho ghi đều, đọc song song và cache top; chỉ chia theo dải điểm khi đã đo được lợi và chịu được chuyển shard.",
      why: {
        bad: "Mỗi shard chỉ chứa một phần người chơi, nên hạng 10 ở shard 3 có thể là hạng 160 toàn cục. Top 100 lấy từ một shard cũng sai.",
        good: "`ZCOUNT` là O(log N) vì dựa vào rank chứ không duyệt khoảng (https://redis.io/docs/latest/commands/zcount/). Top 100 toàn cục chắc chắn nằm trong hợp các top 100 của từng shard, như cách ghép heap. Xem YouTube Top K.",
        great: "Chia theo dải điểm cho hạng bằng một lệnh: số người ở dải cao hơn cộng hạng trong dải. Nhưng đổi dải là xoá ở key này và thêm ở key khác slot, Redis Cluster không làm atomic lệnh nhiều key khác slot, và dải điểm thấp đông hơn hẳn dải cao. Xem Sharding & Partitioning.",
      },
    },
    {
      q: "Hạng chính xác cho tất cả, hay xấp xỉ cho phần đuôi?",
      bad: "Tính lại hạng chính xác của mọi người mỗi phút bằng batch rồi lưu.",
      good: "Hạng chính xác lúc đọc cho mọi người bằng `ZCOUNT` trên các shard.",
      great: "Chính xác cho top N có số hạng; phần đuôi hiện phần trăm (top 12%) từ histogram điểm, cập nhật vài giây một lần.",
      why: {
        bad: "Ghi lại 50 triệu dòng mỗi phút mà phần lớn không ai xem. Hạng lưu sẵn cũng cũ ngay sau trận kế tiếp.",
        good: "Rẻ và đúng với quy mô này. Nhưng người hạng 31.402.117 nhìn con số đổi liên tục sau mỗi giây mà không có ý nghĩa, và mỗi lần đọc vẫn tốn 16 lệnh.",
        great: "Người ở đuôi chỉ đọc một hash nhỏ thay vì 16 lệnh `ZCOUNT`, và con số top 12% không nhảy liên tục như hạng tám chữ số. Histogram (suy luận thiết kế, không phải hướng dẫn chính thức) là một hash, mỗi field là một dải điểm, cập nhật bằng `HINCRBY` O(1) khi người chơi đổi dải (https://redis.io/docs/latest/commands/hincrby/). Hạng xấp xỉ bằng tổng các dải cao hơn, sai số không quá số người trong dải của mình.",
      },
    },
    {
      q: "Reset theo ngày, tuần, mùa mà không chặn Redis?",
      bad: "Cron nửa đêm `DEL` bảng hoặc đặt điểm mọi người về 0.",
      good: "Mỗi kỳ một key (`lb:s12`, `lb:d:2026-12-06`), kỳ mới bắt đầu ở key rỗng.",
      great: "Key theo kỳ, kỳ gắn theo giờ kết thúc trận, chốt kết quả từ DB sau thời gian chờ event trễ, rồi `UNLINK` key cũ.",
      why: {
        bad: "`DEL` giải phóng bộ nhớ ngay trong thread xử lý lệnh nên bảng lớn chặn mọi lệnh khác (https://redis.io/docs/latest/commands/unlink/). Đặt về 0 là 50 triệu lệnh ghi đúng lúc người chơi đổ vào kỳ mới.",
        good: "Không có thao tác reset: client đọc key của kỳ hiện tại, key cũ vẫn còn để xem lại. Nhưng chưa nói trận kết thúc lúc 23:59:59 mà tới worker sau nửa đêm thì vào kỳ nào.",
        great: "`UNLINK` chỉ gỡ key khỏi keyspace trong O(1), giải phóng bộ nhớ ở thread khác. Mốc reset cố định một múi giờ cho mọi người: Play Games Services reset bảng ngày lúc nửa đêm UTC-7 và bảng tuần giữa thứ Bảy và Chủ nhật (https://developer.android.com/games/pgs/leaderboards). Phần thưởng tính từ SeasonResult trong DB, không đọc từ Redis.",
      },
    },
    {
      q: "Chống gian lận điểm thế nào?",
      bad: "Client gọi `POST /score { points }` sau mỗi trận.",
      good: "Game server chấm điểm; worker kiểm chữ ký, trần điểm mỗi trận và rate limit theo người chơi.",
      great: "Thêm giữ lại điểm bất thường chờ xét, ẩn người chơi khỏi mọi bảng, chốt phần thưởng từ DB sau khi xét xong.",
      why: {
        bad: "Ai cũng sửa được request, nên top 100 sẽ toàn điểm tối đa. Ký ở client cũng không cứu được vì khoá nằm trong app.",
        good: "Điểm sinh ra ở nơi người chơi không chạm được, và `match_id` chặn gửi lại một trận nhiều lần. Play Games Services cũng có giới hạn dưới và trên của điểm để bỏ điểm rõ ràng là gian lận (https://developer.android.com/games/pgs/leaderboards). Xem Rate Limiting.",
        great: "Play Games Services có `Players.hide` để ẩn điểm của một người khỏi bảng của app (https://developer.android.com/games/services/management/api/players/hide), và tamper protection tự ẩn điểm nghi giả mạo, chỉ cho game Android, bật mặc định với bảng mới. Bảng tự làm cũng cần hai công cụ đó: giữ lại trước khi lên bảng và gỡ sau khi lên. Gỡ là cập nhật DB rồi `ZREM`, nên Redis không bao giờ là nơi duy nhất biết ai bị cấm.",
      },
    },
  ],
  sims: ["redis-play", "redis-cluster", "idem-retry", "realtime"],
  tiers: [
    {
      title: "Một sorted set, đọc ghi đúng",
      angle: "Thiết kế tối thiểu chạy đúng cho vài trăm nghìn người chơi, chưa lo tải và lỗi.",
      points: [
        {
          t: "Mỗi mùa một sorted set; `ZADD` khi có điểm, `ZREVRANK` và `ZRANGE … REV` khi đọc.",
          why: "`ZADD` và `ZREVRANK` là O(log N), `ZRANGE` là O(log N + M) nên bảng vài trăm nghìn người vẫn trả lời ngay (https://redis.io/docs/latest/commands/zrevrank/). Xem Redis chuyên sâu.",
        },
        {
          t: "Score ghép điểm và thời điểm đạt điểm để bằng điểm thì ai đạt trước xếp trên.",
          why: "Mặc định Redis xếp người bằng điểm theo thứ tự byte của member. Số ghép phải dưới 2^53 vì score là double.",
        },
        "Hạng của mình kèm hàng xóm: lấy hạng r rồi `ZRANGE r−5 r+5 REV`.",
      ],
    },
    {
      title: "Hàng chục triệu người, giờ cao điểm",
      angle: "Một key nằm trên một master, nên tải đọc ghi của cả bảng không vượt được một node.",
      points: [
        {
          t: "Chia mỗi bảng thành nhiều sorted set theo `hash(user_id)`, ví dụ 16.",
          why: "Redis Cluster đặt mỗi key vào đúng một trong 16.384 hash slot, nên muốn rải tải phải tự chia thành nhiều key. Xem Sharding & Partitioning.",
        },
        {
          t: "Hạng toàn cục bằng 1 cộng tổng `ZCOUNT` trên mọi shard, gọi song song.",
          why: "`ZCOUNT` là O(log N) nên 16 lệnh vẫn rẻ. Top 100 ghép từ top 100 của từng shard. Đọc 16 shard không có snapshot chung nên hạng có thể lệch vài bậc trong một giây, chấp nhận được với bảng game.",
        },
        {
          t: "Hàng xóm: mỗi shard lấy 5 người ngay trên và dưới score của mình bằng `ZRANGE … BYSCORE LIMIT 0 5`, rồi ghép.",
          why: "`ZRANGE r−5 r+5` theo hạng chỉ đúng trên một key. Lấy theo score thì mỗi shard trả ứng viên gần mình nhất, ghép 160 ứng viên rồi giữ 5 người mỗi phía (https://redis.io/docs/latest/commands/zrange/).",
        },
        {
          t: "Cache top 100 ngắn hạn ở Rank API, ví dụ một giây.",
          why: "Top 100 là trang ai cũng mở; một lần ghép mỗi giây thay cho hàng nghìn lần đọc 16 shard.",
        },
      ],
    },
    {
      title: "Worker chết, Redis mất dữ liệu",
      angle: "Giờ hỏi điểm đi đâu khi một bước hỏng, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "DB là nguồn sự thật: event có unique `(match_id, user_id)`, tổng điểm cập nhật cùng transaction.",
          why: "Kafka giao lại event khi worker chết trước khi commit offset. Unique key chặn cộng trùng. Xem Idempotency.",
        },
        {
          t: "Redis nhận điểm tuyệt đối lấy từ DB, không nhận `ZINCRBY`.",
          why: "Ghi tuyệt đối thì chạy lại bao nhiêu lần cũng cùng kết quả, nên worker chết giữa DB và Redis chỉ làm Redis trễ một lúc.",
        },
        {
          t: "Mất Redis thì dựng lại bảng từ bảng PeriodScore trong DB.",
          why: "Trong lúc dựng lại, Rank API có thể trả top 100 cache cũ và báo hạng cá nhân tạm chưa có.",
        },
      ],
    },
    {
      title: "Chống gian lận và theo dõi",
      angle: "Từ \"đúng và nhanh\" sang \"đáng tin và nhìn thấy được\".",
      points: [
        {
          t: "Chỉ game server chấm và ký kết quả trận; client không bao giờ gửi điểm.",
          why: "Mọi thứ chạy trên máy người chơi đều sửa được, kể cả khoá ký nằm trong app.",
        },
        {
          t: "Trần điểm mỗi trận và rate limit theo người chơi; vượt trần thì giữ lại chờ xét.",
          why: "Trần bỏ điểm rõ ràng gian lận mà không cần người xét, rate limit chặn gửi dồn nhiều trận giả. Xem Rate Limiting.",
        },
        {
          t: "Ẩn người chơi là cập nhật DB rồi `ZREM` khỏi shard của người đó ở mọi bảng.",
          why: "Danh sách bị ẩn nằm trong DB nên dựng lại Redis không làm người bị cấm quay lại bảng.",
        },
        {
          t: "Metric chính: độ trễ từ hết trận tới `ZADD`, consumer lag, số điểm bị giữ lại.",
          why: "Độ trễ là thứ người chơi cảm thấy. Số điểm bị giữ tăng đột ngột báo có công cụ gian lận mới hoặc trần đặt sai.",
        },
      ],
    },
    {
      title: "Nhiều kỳ, nhiều bảng, bộ nhớ có hạn",
      angle: "Hệ thống chạy qua nhiều mùa: số bảng và bộ nhớ tăng, phần đuôi bảng tốn mà ít người xem.",
      points: [
        {
          t: "Mỗi kỳ một key; chốt kết quả từ DB rồi `UNLINK` key cũ.",
          why: "`UNLINK` giải phóng bộ nhớ ở thread khác nên xoá bảng hàng triệu phần tử không chặn lệnh khác (https://redis.io/docs/latest/commands/unlink/).",
        },
        {
          t: "Bảng ngày và tuần chỉ giữ người có điểm trong kỳ, xoá sau vài kỳ.",
          why: "Bảng ngày thường nhỏ hơn nhiều so với bảng mùa vì chỉ có người chơi hôm đó. Bảng cũ để xem lại thì đọc từ DB.",
        },
        {
          t: "Phần đuôi hiện phần trăm từ histogram điểm thay vì hạng chính xác.",
          why: "Đây là suy luận thiết kế: số hạng tám chữ số đổi mỗi giây không giúp người chơi, còn histogram tốn một hash nhỏ mỗi bảng.",
        },
      ],
    },
  ],
});
