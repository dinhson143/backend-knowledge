BK.topic({
  id: "global-concurrency-limit",
  track: "sd",
  section: "sd-patterns",
  title: "Global Concurrency Limit",
  goal: "Giới hạn số job chạy đồng thời trên cả fleet bằng semaphore phân tán có lease",
  needs: ["dist-lock"],
  tldr: {
    t: "**Global concurrency limit**: tối đa N job chạy cùng lúc trên mọi worker. Dùng **semaphore phân tán**: N slot trong kho chung, mỗi slot là một **lease** có hạn.",
    why: "Semaphore trong process chỉ đếm việc của chính process đó, nên 40 pod mỗi pod 5 slot là 200 việc cùng lúc. Lease hết hạn nên worker chết không giữ slot mãi. Distributed lock là trường hợp N = 1; xem Distributed Lock.",
  },
  story: {
    problem: "API đối tác chỉ nhận 50 lời gọi đồng thời; 40 pod mỗi pod 5 worker gửi 200 và bị từ chối hàng loạt.",
    idea: "Mọi worker xin slot ở một kho chung trước khi chạy; hết slot thì trả job về queue thay vì chạy.",
    tradeoff: "Thêm một round-trip mỗi job, kho chung thành phụ thuộc mới, và holder treo quá lease làm vượt N.",
  },
  diagrams: [
    {
      src: "content/svg/global-concurrency-limit-semaphore.svg",
      caption: "Worker xin slot trong ZSET `sem` với điểm là thời điểm hết hạn: dọn lease quá hạn, đếm rồi chiếm trong một script, gia hạn khi chạy lâu và trả slot trong `finally`.",
      source: "https://redis.io/docs/latest/commands/zadd/",
    },
  ],
  sections: [
    {
      title: "Vòng đời một slot trên Redis",
      intro: "Semaphore là một sorted set: member là token của holder, score là thời điểm lease hết hạn.",
      flow: true,
      points: [
        {
          t: "**Dọn lease hết hạn** — `ZREMRANGEBYSCORE sem -inf now` xoá holder đã quá hạn.",
          why: "Biên mặc định là inclusive, nên lease hết hạn đúng lúc `now` cũng bị xoá (https://redis.io/docs/latest/commands/zremrangebyscore/). Worker chết không gia hạn, nên slot của nó tự trả ở lần acquire kế tiếp mà không cần tiến trình dọn riêng.",
        },
        {
          t: "**Đếm rồi chiếm trong một script** — `ZCARD` nhỏ hơn N thì `ZADD sem <now+ttl> <token>`.",
          why: "Redis chặn mọi hoạt động khác trong lúc script chạy, nên hai worker không cùng thấy còn một slot (https://redis.io/docs/latest/develop/programmability/eval-intro/). Tách thành hai lệnh rời từ client thì có race như đọc rồi ghi số đếm.",
        },
        {
          t: "**Hết slot thì không chạy** — trả job về queue có delay hoặc chờ có backoff.",
          why: "Đây là suy luận: thử lại liên tục dồn tải lên Redis đúng lúc tài nguyên phía sau đã bão hoà. Trả job về queue giữ job bền, worker rảnh tay nhận việc khác.",
        },
        {
          t: "**Gia hạn khi job dài** — `ZADD sem XX CH <now+ttl> <token>` theo nhịp ngắn hơn ttl.",
          why: "`XX` chỉ cập nhật member đã có, không thêm mới; `CH` làm lệnh trả số member bị đổi (https://redis.io/docs/latest/commands/zadd/). Trả 0 nghĩa là slot đã bị dọn: dừng job, hoặc biết rằng lúc này đang vượt N. Lấy `now` bằng `TIME` trong script như lúc chiếm, không lấy giờ worker.",
        },
        {
          t: "**Trả slot trong `finally`** — `ZREM sem <token>` khi job xong hoặc lỗi.",
          why: "Token ngẫu nhiên cho mỗi lần chiếm nên chỉ xoá đúng slot của mình. Quên trả thì slot bị giữ tới hết lease: throughput giảm, không vượt N.",
        },
      ],
    },
    {
      title: "Script chiếm slot",
      code: {
        lang: "lua",
        lines: [
          ["-- KEYS[1] = sem, ARGV = limit, ttl_ms, token", "Mọi key truyền qua KEYS"],
          ["local t = redis.call('TIME')", "Giờ của Redis, không giờ worker"],
          "local now = tonumber(t[1]) * 1000 + math.floor(tonumber(t[2]) / 1000)",
          "redis.call('ZREMRANGEBYSCORE', KEYS[1], '-inf', now)",
          "if redis.call('ZCARD', KEYS[1]) < tonumber(ARGV[1]) then",
          "  redis.call('ZADD', KEYS[1], now + tonumber(ARGV[2]), ARGV[3])",
          ["  return 1", "Chiếm được slot"],
          "end",
          ["return 0", "Hết slot"],
        ],
      },
    },
    {
      title: "Đặt giới hạn ở đâu",
      table: {
        head: ["Cách", "Slot nằm ở", "Hợp khi"],
        rows: [
          {
            cells: ["Redis sorted set + Lua", "Một key, mỗi slot là một lease", "Fleet tự quản, N đổi được lúc chạy."],
            why: "Script phải nhận mọi key qua `KEYS` để chạy đúng cả trên Redis Cluster (https://redis.io/docs/latest/develop/programmability/eval-intro/). Giới hạn theo tenant thì chiếm key tenant và key toàn cục trong cùng script.",
          },
          {
            cells: ["Bảng slot trong DB", "N hàng, chiếm bằng `FOR UPDATE SKIP LOCKED`", "Đã có PostgreSQL và tốc độ acquire thấp."],
            why: "`SKIP LOCKED` bỏ qua hàng đang bị khoá, dành cho bảng kiểu queue có nhiều consumer (https://www.postgresql.org/docs/current/sql-select.html). Lock nhả khi transaction hay connection kết thúc, nên job chạy bao lâu thì giữ connection bấy lâu.",
          },
          {
            cells: ["Lambda `MaximumConcurrency`", "Event source mapping SQS, từ 2 tới 1.000", "Consumer là Lambda đọc SQS."],
            why: "Giá trị chặn số instance mà một event source gọi, độc lập với reserved concurrency. Reserved concurrency phải lớn hơn hoặc bằng tổng max concurrency, nếu không Lambda có thể throttle (https://docs.aws.amazon.com/lambda/latest/dg/services-sqs-scaling.html).",
          },
          {
            cells: ["Cố định số consumer", "Số worker nhân số luồng mỗi worker", "N ít đổi và fleet không autoscale."],
            why: "Không cần kho chung, nhưng autoscale hay deploy chồng bản cũ với bản mới làm tổng vượt N. Đây là suy luận từ cách đếm, không từ tài liệu.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Lấy giờ từ worker** làm lease lệch theo đồng hồ từng máy; dùng `TIME` của Redis trong script.",
          why: "Worker chạy nhanh 5 giây sẽ dọn lease của người khác sớm 5 giây. Từ Redis 5 script được replicate theo effect, nên gọi `TIME` rồi ghi trong cùng script là hợp lệ (https://redis.io/docs/latest/develop/programmability/eval-intro/).",
        },
        {
          t: "**Process pause vượt lease** vẫn làm vượt N trong chốc lát, giống lock mất TTL.",
          why: "Slot bị dọn và cấp cho người khác trong khi holder cũ vẫn chạy. Tài nguyên phía sau không được phép vượt thì nó phải tự giới hạn, client vẫn xử lý `429`. Xem Distributed Lock.",
        },
        {
          t: "**Failover Redis** có thể làm mất slot vừa ghi, nên số holder thật vượt N sau failover.",
          why: "Replication của Redis là bất đồng bộ, replica được nâng lên có thể thiếu lần `ZADD` cuối. Semaphore Redis vì vậy là giới hạn mềm, hợp để bảo vệ hiệu năng hơn là đúng tuyệt đối.",
        },
        {
          t: "**Concurrency limit khác rate limit**: một bên chặn số việc đang chạy, bên kia chặn số việc mỗi giây.",
          why: "Đối tác ghi \"50 kết nối đồng thời\" thì cần semaphore; ghi \"100 request mỗi giây\" thì cần rate limiter. Xem Rate Limiting và Adaptive Concurrency Limit.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi giới hạn N job toàn fleet: nói N lease trong kho chung, lease tự hết hạn, và đây là giới hạn mềm.",
  ],
  cards: [
    [
      "Vì sao `asyncio.Semaphore(5)` không đủ khi chạy 40 pod?",
      "Mỗi pod đếm riêng nên tổng là 200. Cần kho chung mà mọi pod cùng đếm.",
    ],
    [
      "Worker giữ slot rồi bị kill -9. Slot được trả thế nào?",
      "Lease hết hạn; lần acquire kế tiếp chạy `ZREMRANGEBYSCORE` xoá token quá hạn.",
    ],
    [
      "Gia hạn lease trả 0 thì nghĩa là gì?",
      "Slot đã bị dọn và có thể đã cấp cho worker khác; dừng job hoặc chấp nhận đang vượt N.",
    ],
  ],
});
