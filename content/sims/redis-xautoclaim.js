BK.sim({
  id: "redis-xautoclaim",
  title: "Redis Streams: c2 XAUTOCLAIM việc của c1 đã chết, message độc sang dead letter",
  topics: ["redis-streams-consumer-groups"],
  scenario: "Group `billing` đọc stream `orders`; c1 chết khi còn message trong PEL, và message `1703-0` lần nào giao cũng làm consumer lỗi (message độc, poison message).",
  context: "Message đã giao mà chưa `XACK` nằm trong **PEL** kèm chủ, idle time và số lần giao; Redis không tự giao lại, nên consumer còn sống phải `XAUTOCLAIM` message idle quá `min-idle-time` (https://redis.io/docs/latest/commands/xautoclaim/). Dead letter do ứng dụng tự làm: số lần giao vượt ngưỡng tự chọn thì `XADD` sang stream khác (https://redis.io/docs/latest/develop/data-types/streams/).",
  nodes: [
    { id: "c1", x: 110, y: 70, label: "Consumer c1", s: "đang chạy" },
    { id: "c2", x: 110, y: 250, label: "Consumer c2", s: "đang chạy" },
    { id: "pel", x: 410, y: 160, label: "Group billing · PEL", w: 180, s: "trống" },
    { id: "dead", x: 690, y: 250, label: "orders:dead", s: "stream dead letter" },
  ],
  h: 320,
  variants: [
    {
      name: "c1 chết, c2 claim",
      steps: [
        {
          note: "c1 đọc message mới bằng `XREADGROUP … >` và nhận `1702-0`; message vào PEL với chủ là c1.",
          msgs: [["c1", "pel", "XREADGROUP GROUP billing c1 … >"], ["pel", "c1", "1702-0 OrderPaid", "ok"]],
          set: { pel: "1702-0 · c1 · giao 1" },
          detail: "`>` chỉ trả message chưa giao cho ai trong group và dời last ID của group (https://redis.io/docs/latest/commands/xreadgroup/).",
        },
        {
          note: "c1 crash trước khi `XACK`, nên `1702-0` nằm lại trong PEL và idle time cứ tăng.",
          set: { c1: "đã chết", pel: "1702-0 · c1 · idle 95 s" },
          bad: ["c1", "pel"],
          detail: "Nếu c1 khởi động lại với cùng tên, nó gọi `XREADGROUP` với ID `0` để lấy lại các message của chính nó còn trong PEL; ở đây c1 chết hẳn nên không ai đọc lại.",
        },
        {
          note: "c2 chạy `XAUTOCLAIM` với `min-idle-time` 60000 ms; `1702-0` idle 95 giây nên chuyển sang c2.",
          msgs: [["c2", "pel", "XAUTOCLAIM orders billing c2 60000 0-0"], ["pel", "c2", "1702-0 · cursor 0-0", "ok"]],
          set: { pel: "1702-0 · c2 · giao 2 · idle 0" },
          detail: "Claim đặt lại idle time về 0, nên consumer khác chạy `XAUTOCLAIM` ngay sau đó không lấy được cùng message. Cursor `0-0` nghĩa là đã quét hết một vòng PEL.",
        },
        {
          note: "c2 xử lý xong và `XACK`, nên `1702-0` rời PEL.",
          msgs: [["c2", "pel", "XACK orders billing 1702-0"], ["pel", "c2", "1", "ok"]],
          set: { pel: "trống", c2: "đã xử lý 1702-0" },
          good: ["c2", "pel"],
          detail: "c1 có thể đã làm dở một phần việc trước khi chết, nên c2 xử lý lại là at-least-once; xử lý phải idempotent.",
          lesson: "Redis chỉ ghi nhớ message nào chưa ack chứ không tự giao lại, nên cần chạy `XAUTOCLAIM` định kỳ để consumer còn sống nhận tiếp việc của consumer đã chết.",
        },
      ],
    },
    {
      name: "Message độc sang dead letter",
      steps: [
        {
          note: "`1703-0` làm consumer lỗi mỗi lần xử lý, nên đã bị claim qua lại và giao 4 lần.",
          set: { pel: "1703-0 · c1 · giao 4 · idle 95 s", c1: "lỗi khi xử lý 1703-0" },
          bad: ["c1"],
          detail: "Ứng dụng chọn ngưỡng dead letter là 4 lần giao; Redis không có ngưỡng nào sẵn.",
        },
        {
          note: "c2 `XAUTOCLAIM` nhận `1703-0`, và số lần giao tăng lên 5.",
          msgs: [["c2", "pel", "XAUTOCLAIM orders billing c2 60000 0-0"], ["pel", "c2", "1703-0", "warn"]],
          set: { pel: "1703-0 · c2 · giao 5" },
          detail: "Gọi kèm `JUSTID` thì số lần giao không tăng, khiến bộ đếm dead letter sai (https://redis.io/docs/latest/commands/xautoclaim/).",
        },
        {
          note: "Trước khi xử lý, c2 đọc `XPENDING` và thấy số lần giao 5 đã vượt ngưỡng 4.",
          msgs: [["c2", "pel", "XPENDING orders billing - + 10 c2"], ["pel", "c2", "1703-0 · giao 5", "err"]],
          set: { c2: "1703-0 vượt ngưỡng" },
          bad: ["c2"],
          detail: "`XPENDING` dạng mở rộng trả id, chủ, idle ms và số lần giao của từng message (https://redis.io/docs/latest/commands/xpending/).",
        },
        {
          note: "c2 `XADD` message sang `orders:dead` rồi `XACK` bản gốc, nên `1703-0` rời PEL.",
          msgs: [["c2", "dead", "XADD orders:dead * id 1703-0 …"], ["c2", "pel", "XACK orders billing 1703-0"]],
          set: { dead: "1703-0 · chờ người xem", pel: "trống", c2: "đọc message tiếp theo" },
          good: ["pel", "c2"],
          detail: "Không tách ra thì message độc bị claim mãi, mỗi vòng lại làm một consumer lỗi. Báo người vận hành khi `orders:dead` có mục mới.",
          lesson: "Số lần giao trong PEL là tín hiệu duy nhất để bắt message độc, và ứng dụng tự chuyển nó sang stream dead letter rồi mới ack.",
        },
      ],
    },
  ],
});
