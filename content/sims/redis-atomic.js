BK.sim({
  id: "redis-atomic",
  title: "Vì sao dùng INCR và Lua thay vì GET rồi SET",
  topics: ["redis"],
  scenario: "Hai server cùng tăng một counter, sau đó cùng kiểm tra rate limit.",
  context: "Redis chạy lệnh trên **một thread** nên từng lệnh là atomic, nhưng chuỗi GET rồi SET từ client thì không. Ba variant: lost update, rồi `INCR`, rồi **Lua script**; theo dõi giá trị counter dưới Redis so với giá trị đúng.",
  h: 280,
  nodes: [
    { id: "a", x: 100, y: 70, label: "Server A" },
    { id: "b", x: 100, y: 220, label: "Server B" },
    { id: "redis", x: 520, y: 145, label: "Redis", s: "views = 10" },
  ],
  variants: [
    {
      name: "GET rồi SET",
      steps: [
        {
          note: "Hai server cùng đọc counter.",
          msgs: [
            { par: [["a", "redis", "GET views"], ["b", "redis", "GET views"]] },
            { par: [["redis", "a", "10", "ok"], ["redis", "b", "10", "ok"]] },
          ],
          detail: "Cả hai `GET views` tới trước mọi lệnh ghi nên cùng nhận `10`. Bản sao trong bộ nhớ mỗi server cũ ngay khi bên kia ghi.",
        },
        {
          note: "Cả hai tính 10 + 1 = 11 trong code.",
          set: { a: "tính 11", b: "tính 11" },
          detail: "Phép tính chạy ngoài Redis. Khe hở GET–SET chỉ một round-trip, nhưng ở hàng nghìn request/giây thì va chạm xảy ra liên tục.",
        },
        {
          note: "Cả hai ghi 11, nên **mất một lượt tăng** (lost update).",
          msgs: [["a", "redis", "SET views 11"], ["b", "redis", "SET views 11", "warn"]],
          set: { redis: "views = 11 ❌ (đúng là 12)" },
          bad: ["redis"],
          lesson: "Đọc–tính–ghi từ phía client không atomic, dù Redis chạy một thread.",
          detail: "Counter là **11 thay vì 12**, cả hai lệnh đều trả OK nên lỗi im lặng và lệch dần theo tải. Ngoài INCR còn `WATCH`/`MULTI`/`EXEC`: nếu key đang `WATCH` bị đổi trước `EXEC` thì transaction bị huỷ và client thử lại (https://redis.io/docs/latest/develop/interact/transactions/).",
        },
      ],
    },
    {
      name: "INCR",
      steps: [
        {
          note: "Dùng **INCR**: phép cộng chạy ngay trên server.",
          msgs: [{ par: [["a", "redis", "INCR views"], ["b", "redis", "INCR views"]] }],
          detail: "Đọc–cộng–ghi nằm trọn trong một lệnh trên server, không còn khe hở và client không giữ bản sao cũ.",
        },
        {
          note: "Redis chạy tuần tự từng lệnh: 10 → 11 → 12.",
          msgs: [["redis", "a", "11", "ok"], ["redis", "b", "12", "ok"]],
          set: { redis: "views = 12 ✓" },
          good: ["redis"],
          lesson: "Một lệnh Redis là atomic, nên để Redis tự cộng bằng INCR thay vì đọc về client rồi ghi lại.",
          detail: "Kết quả **12**; mỗi server nhận giá trị riêng sau khi tăng, dùng được làm số thứ tự duy nhất. `INCR` tốn một round-trip thay vì hai.",
        },
      ],
    },
    {
      name: "Lua script",
      steps: [
        {
          note: "Rate limit cần nhiều bước: đọc counter, so với limit, tăng, đặt TTL.",
          set: { redis: "rl:u42 = 9 (limit 10)" },
          detail: "User 42 được 10 request và đã dùng 9. Nếu GET để kiểm rồi mới INCR thì vẫn là check-then-act: A và B cùng thấy 9, cùng cho qua, user dùng 11 lần. So giá trị `INCR` trả về thì đếm đúng, nhưng `INCR` và `EXPIRE` là hai lệnh riêng: client chết giữa hai lệnh thì key không có TTL và user bị chặn mãi.",
        },
        {
          note: "Gửi cả logic dưới dạng **Lua script**; Redis chạy trọn script, không lệnh nào chen giữa.",
          msgs: [{ par: [["a", "redis", "EVAL rate_limit u42"], ["b", "redis", "EVAL rate_limit u42"]] }],
          detail: "Trong lúc script của A chạy, Redis không thực thi lệnh nào khác (https://redis.io/docs/latest/develop/interact/programmability/eval-intro/); thực tế dùng `EVALSHA` để khỏi gửi lại thân script. Script lâu sẽ **chặn toàn bộ Redis**, và ở Cluster mọi key trong script phải cùng hash slot.",
        },
        {
          note: "A tới trước tăng 9 lên 10 và qua, B tới sau thấy 10 ≥ 10 nên bị từ chối.",
          msgs: [["redis", "a", "allowed", "ok"], ["redis", "b", "denied", "err"]],
          set: { redis: "rl:u42 = 10" },
          good: ["redis"],
          lesson: "Lua script chạy atomic trong một round-trip; dùng cho rate limiter, nhả lock, check-and-set.",
          detail: "Không có kẽ hở để cả hai cùng thấy 9; cùng kỹ thuật dùng để nhả lock an toàn (chỉ `DEL` nếu value đúng token của mình). Redis 7 có thêm **Functions** (`FUNCTION LOAD`, `FCALL`) để lưu script như thư viện.",
        },
      ],
    },
  ],
});
