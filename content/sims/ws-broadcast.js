BK.sim({
  id: "ws-broadcast",
  title: "Chat WebSocket chạy 2 worker: broadcast qua Redis Pub/Sub",
  topics: ["py-websocket-sse"],
  scenario: "Phòng 42 có A, B ở worker 1 và C ở worker 2; A gửi tin, so bản `ConnectionManager` trong RAM với bản publish qua Redis, rồi xem một peer chết giữa lúc broadcast.",
  context: "`uvicorn --workers N` chạy N process (https://uvicorn.dev/settings/), nên danh sách kết nối trong RAM chỉ thấy kết nối của chính process đó; docs FastAPI ghi ví dụ chat chỉ đúng với một process (https://fastapi.tiangolo.com/advanced/websockets/). Redis Pub/Sub giao tin at-most-once cho mọi subscriber đang nghe kênh (https://redis.io/docs/latest/develop/pubsub/).",
  nodes: [
    { id: "a", x: 100, y: 50, label: "A" },
    { id: "b", x: 100, y: 150, label: "B" },
    { id: "c", x: 100, y: 280, label: "C" },
    { id: "w1", x: 380, y: 100, label: "Worker 1", s: "rooms[42] = {A, B}" },
    { id: "w2", x: 380, y: 280, label: "Worker 2", s: "rooms[42] = {C}" },
    { id: "redis", x: 680, y: 190, label: "Redis Pub/Sub", w: 150, s: "kênh room:42" },
  ],
  h: 320,
  variants: [
    {
      name: "Chỉ có danh sách trong RAM",
      steps: [
        {
          note: "A gửi \"hi\"; handler ở worker 1 nhận bằng `receive_text()`.",
          msgs: [["a", "w1", "hi"]],
        },
        {
          note: "Worker 1 duyệt `rooms[\"42\"]` của nó và gửi cho A, B.",
          msgs: [{ par: [["w1", "a", "42: hi", "ok"], ["w1", "b", "42: hi", "ok"]] }],
          good: ["a", "b"],
        },
        {
          note: "C nằm ở worker 2, một process khác, nên không bao giờ nhận được tin.",
          set: { c: "không nhận \"hi\"" },
          bad: ["c", "w2"],
          detail: "Máy dev chạy một worker nên lỗi không lộ; lên production với `--workers 4` mỗi người chỉ thấy tin của người cùng worker.",
          lesson: "Danh sách kết nối trong RAM là cục bộ theo process, nên broadcast nhiều worker cần một kênh chung giữa các worker.",
        },
      ],
    },
    {
      name: "Có Redis Pub/Sub",
      steps: [
        {
          note: "Lúc khởi động, mỗi worker chạy một task subscribe kênh `room:42`.",
          msgs: [{ par: [["w1", "redis", "SUBSCRIBE room:42"], ["w2", "redis", "SUBSCRIBE room:42"]] }],
          set: { redis: "room:42: 2 subscriber" },
        },
        {
          note: "A gửi \"hi\"; worker 1 không tự gửi cho phòng mà publish lên kênh chung.",
          msgs: [["a", "w1", "hi"], ["w1", "redis", "PUBLISH room:42 hi"]],
        },
        {
          note: "Redis đẩy tin cho mọi worker đang subscribe, kể cả worker 1.",
          msgs: [{ par: [["redis", "w1", "hi"], ["redis", "w2", "hi"]] }],
          detail: "Worker 1 cũng nhận lại tin của mình, nên chỉ có một đường gửi xuống client: từ task nghe kênh.",
        },
        {
          note: "Mỗi worker gửi cho kết nối cục bộ của nó: A, B ở worker 1 và C ở worker 2.",
          msgs: [{ par: [["w1", "a", "42: hi", "ok"], ["w1", "b", "42: hi", "ok"], ["w2", "c", "42: hi", "ok"]] }],
          good: ["a", "b", "c"],
          detail: "Worker rớt kết nối Redis lúc tin đi qua thì mất tin đó vĩnh viễn; cần bắt kịp thì dùng Redis Streams.",
          lesson: "Pub/Sub biến broadcast thành publish một lần, mọi worker tự phát lại cho kết nối của mình.",
        },
      ],
    },
    {
      name: "Một peer chết giữa lúc broadcast",
      steps: [
        {
          note: "B mất mạng; worker 1 chưa biết vì B vẫn nằm trong `rooms[\"42\"]`.",
          cut: [["w1", "b"]],
          set: { b: "đã rớt", w1: "rooms[42] = {A, B}" },
          bad: ["b"],
        },
        {
          note: "C gửi \"yo\"; tin đi qua Redis tới worker 1.",
          msgs: [["c", "w2", "yo"], ["w2", "redis", "PUBLISH room:42 yo"], { par: [["redis", "w1", "yo"], ["redis", "w2", "yo"]] }],
        },
        {
          note: "Vòng `for peer in peers` không bọc `try`: `send_text` tới B ném lỗi, peer xếp sau B không nhận tin.",
          msgs: [["w1", "b", "42: yo", "err"]],
          set: { w1: "vòng broadcast dừng ở B", a: "có thể không nhận \"yo\"" },
          bad: ["w1", "a"],
          detail: "`send()` lên kết nối đã đóng ném exception, từ ASGI 2.4 là lớp con của `OSError` (https://asgi.readthedocs.io/en/latest/specs/www.html). Không bắt lỗi thì task gửi cũng chết theo.",
        },
        {
          note: "Bọc `send` của từng peer trong `try`: lỗi ở B chỉ gỡ B khỏi phòng, A vẫn nhận tin.",
          msgs: [["w1", "b", "42: yo", "err"], ["w1", "a", "42: yo", "ok"]],
          set: { w1: "rooms[42] = {A}", a: "nhận \"yo\"" },
          good: ["w1", "a"],
          detail: "Handler của chính B cũng gỡ nó trong `finally` khi `receive_text()` ném `WebSocketDisconnect`.",
          lesson: "Mỗi lần gửi tới một peer phải chịu lỗi riêng, nên một kết nối chết không làm hỏng cả vòng broadcast.",
        },
      ],
    },
  ],
});
