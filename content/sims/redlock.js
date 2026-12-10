BK.sim({
  id: "redlock",
  title: "Distributed lock: GC pause và fencing token",
  h: 310,
  topics: ["dist-lock", "consensus", "lease-work-distribution"],
  scenario: "Hai server dùng Redis lock để ghi cùng storage, và server A bị GC pause dài hơn TTL của lock.",
  context: "A và B dùng Redis lock có **TTL** để mỗi lúc chỉ một bên ghi Storage, rồi so với **fencing token** (số tăng dần cấp kèm lock). Theo dõi dưới Storage: giá trị `x` và `max token` nó đã thấy.",
  nodes: [
    { id: "A", x: 110, y: 60, label: "Server A" },
    { id: "B", x: 110, y: 250, label: "Server B" },
    { id: "redis", x: 420, y: 60, label: "Redis Lock" },
    { id: "db", x: 680, y: 250, label: "Storage", s: "x=0 · max token=0" },
  ],
  variants: [
    {
      name: "Chỉ dùng lock có TTL",
      steps: [
        {
          note: "A lấy lock với TTL 10s.",
          msgs: [["A", "redis", "SET lock A NX PX 10000"], ["redis", "A", "OK", "ok"]],
          set: { A: "giữ lock", redis: "owner=A · TTL 10s" },
          detail: "`SET lock A NX PX 10000` chỉ set khi key chưa có và tự hết hạn sau 10.000ms. Đây là lock trên **một** Redis instance; Redlock thật lấy đa số trong 5 node độc lập và vẫn mắc đúng lỗi ở các bước sau.",
        },
        {
          note: "A bị **GC pause 11s** ngay trong critical section.",
          set: { A: "⏸ GC pause 11s" },
          bad: ["A"],
          detail: "Stop-the-world GC (hoặc swap, VM bị tạm dừng, mạng nghẽn) dừng mọi thread, kể cả code kiểm tra hay gia hạn lock. Đồng hồ Redis vẫn chạy, lock chỉ sống 10s.",
        },
        {
          note: "Lock hết TTL nên B lấy được lock và ghi.",
          msgs: [["B", "redis", "SET lock B NX PX 10000"], ["redis", "B", "OK", "ok"], ["B", "db", "write x=2", "ok"]],
          set: { redis: "owner=B", B: "giữ lock", db: "x=2" },
          detail: "Ở giây thứ 10 key hết TTL, `SET lock B NX PX 10000` của B thành công hợp lệ và B ghi `x=2`. Tới đây hệ vẫn đúng.",
        },
        {
          note: "A tỉnh dậy, **không biết** đã mất lock và vẫn ghi.",
          msgs: [["A", "db", "write x=1", "err"]],
          set: { db: "x=1 ❌ ghi đè B", A: "tưởng còn lock" },
          bad: ["db"],
          lesson: "Lock có TTL không chống được process pause, nên dữ liệu vẫn có thể hỏng.",
          detail: "Ở giây thứ 11, A ghi `x=1` đè `x=2` một cách **im lặng**; kiểm tra lock trước khi ghi cũng vô ích vì pause có thể rơi giữa lệnh kiểm tra và lệnh ghi. TTL chỉ an toàn nếu không process nào dừng lâu hơn TTL, và thực tế không đảm bảo điều đó.",
        },
      ],
    },
    {
      name: "Có fencing token",
      steps: [
        {
          note: "A lấy lock và nhận **token 33**.",
          msgs: [["A", "redis", "acquire"], ["redis", "A", "OK token=33", "ok"]],
          set: { A: "lock · token 33", redis: "owner=A · token 33" },
          detail: "Token phải tăng ngặt mỗi lần cấp lock và đến từ lock service có consensus: ZooKeeper (`zxid` hoặc version của znode), etcd (revision của key). Redis không tự có: giá trị ngẫu nhiên của Redlock không tăng dần nên không làm fencing token được, còn bộ đếm `INCR` trên một node Redis mất khi node đó hỏng (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html).",
        },
        {
          note: "A bị **GC pause 11s**.",
          set: { A: "⏸ GC pause 11s" },
          bad: ["A"],
          detail: "Pause dài hơn TTL 10s, và A lại không biết thời gian đã trôi.",
        },
        {
          note: "Hết TTL, B lấy lock với **token 34** và ghi kèm token.",
          msgs: [
            ["B", "redis", "acquire"],
            ["redis", "B", "OK token=34", "ok"],
            ["B", "db", "write x=2 · t34", "ok"],
          ],
          set: { redis: "owner=B · token 34", B: "lock · token 34", db: "x=2 · max token=34" },
          detail: "Điểm mấu chốt: Storage **nhớ** token lớn nhất từng thấy. 34 > 0 nên nó nhận `x=2` và lưu `max token=34`.",
        },
        {
          note: "A ghi với token 33 nhưng storage thấy 33 < 34 nên **từ chối**.",
          msgs: [["A", "db", "write x=1 · t33", "warn"], ["db", "A", "REJECT 33 < 34", "err"]],
          set: { db: "x=2 ✓ · max token=34" },
          good: ["db"],
          lesson: "Với fencing token, storage tự bảo vệ bằng cách chỉ nhận token tăng dần.",
          detail: "A không cần biết mình mất lock, Storage tự bảo vệ và giữ `x=2`. Điều kiện: Storage kiểm token và ghi **nguyên tử** (ví dụ `UPDATE … SET x=1, token=33 WHERE token < 33`), Storage không kiểm được token thì lock không an toàn, dù lock service tốt đến đâu. Lock chỉ để tránh làm trùng việc (hiệu quả) thì một Redis là đủ; lock giữ đúng dữ liệu thì cần fencing hoặc consensus (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html).",
        },
      ],
    },
  ],
});
