BK.sim({
  id: "async-logger",
  title: "AsyncAppender khi queue đầy: chặn caller hay bỏ record",
  topics: ["lld-logging-service"],
  scenario: "Thread gọi ghi dồn 5 dòng `order N paid` qua `AsyncAppender` có queue 2 chỗ trong khi appender đích ghi chậm; so `block=False` với `block=True`.",
  context: "`AsyncAppender.append` chỉ `put` record vào `queue.Queue(maxsize)`; `put(block=False)` ném `queue.Full` ngay khi hết chỗ (https://docs.python.org/3/library/queue.html). Số liệu lấy từ code mẫu của bài chạy bằng `python -I`, với `maxsize=2` và appender đích ghi 0,1 giây mỗi dòng.",
  nodes: [
    { id: "caller", x: 110, y: 70, label: "Thread gọi", s: "log.info × 5" },
    { id: "logger", x: 110, y: 230, label: "Logger orders", s: "level INFO" },
    { id: "async", x: 380, y: 230, label: "AsyncAppender", s: "dropped = 0" },
    { id: "q", x: 380, y: 70, label: "Queue(maxsize=2)", w: 160, s: "rỗng" },
    { id: "worker", x: 680, y: 70, label: "Worker thread", s: "q.get()" },
    { id: "out", x: 680, y: 230, label: "StreamAppender", s: "ghi 0,1s/dòng" },
  ],
  h: 290,
  variants: [
    {
      name: "block=False: bỏ record",
      steps: [
        {
          note: "Caller gọi `info` liên tiếp; Logger tạo `LogRecord` ở thread gọi và chuyển cho `AsyncAppender`.",
          msgs: [["caller", "logger", "info(\"order %d paid\", 1..5)"], ["logger", "async", "LogRecord 1..5"]],
          detail: "Record bất biến và mang sẵn tên thread gọi, vì worker chạy ở thread khác sẽ không biết ai đã gọi.",
        },
        {
          note: "Record 1 và 2 lấp đầy queue trước khi worker kịp lấy record nào.",
          msgs: [["async", "q", "put(r1), put(r2)"]],
          set: { q: "đầy: 2/2" },
        },
        {
          note: "Record 3 tới 5 gặp queue đầy: `put(block=False)` ném `queue.Full`, `dropped` tăng lên 3.",
          msgs: [["async", "q", "put(r3..r5)", "err"], ["q", "async", "queue.Full × 3", "err"]],
          set: { async: "dropped = 3", caller: "xong sau ~0s" },
          bad: ["async"],
          detail: "Caller không chờ I/O nên trả về ngay. Số record bị bỏ tuỳ worker lấy nhanh hay chậm; lần chạy thử chỉ ghi được order 1 và 2.",
        },
        {
          note: "`close()` đặt sentinel `_STOP` sau mọi record đã vào; worker ghi order 1, 2 rồi dừng.",
          msgs: [["async", "q", "put(_STOP)"], ["q", "worker", "get() → r1, r2"], ["worker", "out", "order 1, 2 paid"], ["q", "worker", "_STOP: dừng", "ok"]],
          set: { q: "rỗng", out: "order 1, 2", worker: "đã dừng" },
          lesson: "`block=False` giữ caller nhanh nhưng mất log đúng lúc log dồn; phải đếm `dropped` để biết đã mất bao nhiêu.",
        },
      ],
    },
    {
      name: "block=True: caller chờ",
      steps: [
        {
          note: "Record 1 và 2 vào queue, worker bắt đầu ghi order 1.",
          msgs: [["caller", "logger", "info × 5"], ["logger", "async", "LogRecord 1..5"], ["async", "q", "put(r1), put(r2)"], ["q", "worker", "get() → r1"]],
          set: { q: "đầy: 2/2", out: "đang ghi order 1" },
        },
        {
          note: "Record 3 gặp queue đầy nên `put(block=True)` **chặn** thread gọi tới khi worker lấy bớt.",
          msgs: [["async", "q", "put(r3) chờ chỗ", "warn"]],
          set: { caller: "đang chờ queue" },
          bad: ["caller"],
          detail: "`append` gọi `put` trong lock của `AsyncAppender`, nên thread gọi khác cũng xếp hàng sau nó. Latency của request giờ phụ thuộc tốc độ đĩa.",
        },
        {
          note: "Worker ghi xong từng dòng, mỗi lần lấy ra một record là caller đẩy thêm được một record.",
          msgs: [["worker", "out", "order 1, 2, 3"], ["async", "q", "put(r3), put(r4), put(r5)", "ok"]],
          set: { caller: "xong sau ~0,2s", out: "order 1, 2, 3", async: "dropped = 0" },
          detail: "Lần chạy thử: caller mất khoảng 0,2 giây cho 5 lời gọi `info`, thay vì gần như 0 ở chế độ bỏ.",
        },
        {
          note: "`close()` đặt `_STOP` sau record 5; worker ghi nốt rồi dừng.",
          msgs: [["async", "q", "put(_STOP)"], ["worker", "out", "order 4, 5"], ["q", "worker", "_STOP: dừng", "ok"]],
          set: { q: "rỗng", out: "order 1..5 đủ", worker: "đã dừng" },
          good: ["out", "async"],
          detail: "Không gọi `close()` thì worker daemon bị dừng đột ngột khi interpreter tắt và mất phần còn trong queue (https://docs.python.org/3/library/threading.html).",
          lesson: "`block=True` không mất dòng nào nhưng đẩy độ chậm của đĩa sang caller; chọn chặn hay bỏ là quyết định cấu hình.",
        },
      ],
    },
  ],
});
