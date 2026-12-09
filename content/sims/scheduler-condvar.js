BK.sim({
  id: "scheduler-condvar",
  title: "Task scheduler: worker ngủ bằng Condition, schedule phải notify",
  topics: ["lld-task-scheduler"],
  scenario: "Worker đang ngủ chờ task A hẹn 60 giây thì thread khác thêm task B hẹn 1 giây; so `schedule` có `notify()` với bản quên `notify()`.",
  context: "`Condition.wait(timeout)` nhả lock khi ngủ và lấy lại khi thức (https://docs.python.org/3/library/threading.html#threading.Condition.wait); heap giữ task sớm nhất ở `heap[0]` (https://docs.python.org/3/library/heapq.html). Chạy code mẫu của bài với giờ thu nhỏ 100 lần (A 0,6 giây, B 0,01 giây): có `notify()` thì B chạy ở 0,07 giây, bỏ `notify()` thì B chạy ở 0,61 giây cùng lúc với A.",
  nodes: [
    { id: "caller", x: 110, y: 70, label: "Thread gọi", s: "schedule(...)" },
    { id: "heap", x: 400, y: 70, label: "_heap", s: "rỗng" },
    { id: "cv", x: 400, y: 230, label: "_cv (Condition)", w: 160, s: "lock tự do" },
    { id: "worker", x: 690, y: 230, label: "Worker thread", s: "_loop()" },
    { id: "log", x: 690, y: 70, label: "Task đã chạy", s: "chưa có" },
  ],
  h: 290,
  variants: [
    {
      name: "schedule có notify()",
      steps: [
        {
          note: "Lúc 0 giây `schedule(A, delay=60)` đẩy `(60, A)` vào heap rồi `notify()`.",
          msgs: [["caller", "heap", "push (60, A)"], ["caller", "cv", "notify()"]],
          set: { heap: "(60, A)" },
        },
        {
          note: "Worker thấy chưa task nào tới hạn nên `wait(60)`, tức ngủ tới giờ của A.",
          msgs: [["worker", "heap", "heap[0] = 60"], ["worker", "cv", "wait(60)"]],
          set: { worker: "ngủ, timeout 60s", cv: "worker đang chờ" },
          detail: "Timeout bằng `heap[0]` trừ giờ hiện tại, nên worker không quét heap theo chu kỳ. `wait` nhả lock để `schedule` của thread khác vào được.",
        },
        {
          note: "Thread khác gọi `schedule(B, delay=1)`: đẩy `(1, B)` lên đỉnh heap rồi `notify()` đánh thức worker.",
          msgs: [["caller", "heap", "push (1, B)"], ["caller", "cv", "notify()"], ["cv", "worker", "thức dậy", "ok"]],
          set: { heap: "(1, B) (60, A)", worker: "thức, tính lại timeout" },
        },
        {
          note: "Worker kiểm lại trong vòng `while`: B chưa tới hạn, nên `wait(1)` theo đỉnh heap mới.",
          msgs: [["worker", "heap", "heap[0] = 1"], ["worker", "cv", "wait(1)"]],
          set: { worker: "ngủ, timeout 1s" },
          detail: "Thức dậy chưa chắc đã có task tới hạn, nên `wait` nằm trong vòng lặp kiểm điều kiện như tài liệu `threading` khuyên.",
        },
        {
          note: "Giây 1: worker pop B, chạy `fn()` ngoài lock, rồi ngủ tiếp 59 giây chờ A.",
          msgs: [["worker", "heap", "pop (1, B)"], ["worker", "log", "B lúc 1s", "ok"], ["worker", "cv", "wait(59)"]],
          set: { heap: "(60, A)", log: "B lúc 1s", worker: "ngủ, timeout 59s" },
          good: ["log", "worker"],
          lesson: "`notify()` trong `schedule` cho worker tính lại giờ ngủ, nên task mới sớm hơn vẫn chạy đúng giờ.",
        },
      ],
    },
    {
      name: "Quên notify()",
      steps: [
        {
          note: "Như trước, worker đang `wait(60)` chờ A.",
          msgs: [["caller", "heap", "push (60, A)"], ["worker", "cv", "wait(60)"]],
          set: { heap: "(60, A)", worker: "ngủ, timeout 60s", cv: "worker đang chờ" },
        },
        {
          note: "`schedule(B, delay=1)` đẩy `(1, B)` lên đỉnh heap nhưng **không** gọi `notify()`.",
          msgs: [["caller", "heap", "push (1, B)"]],
          set: { heap: "(1, B) (60, A)" },
          bad: ["caller"],
          detail: "Heap đã đúng thứ tự, nhưng worker vẫn ngủ với timeout tính từ lúc chỉ có A.",
        },
        {
          note: "Giây 1 trôi qua: B đã tới hạn mà worker vẫn ngủ.",
          set: { log: "B lẽ ra chạy lúc 1s" },
          bad: ["worker", "log"],
          detail: "Demo bằng đồng hồ giả gọi `run_due()` mỗi giây nên không lộ lỗi này; chỉ worker thật mới cho thấy.",
        },
        {
          note: "Giây 60: worker hết timeout, pop cả B lẫn A và chạy B trước vì giờ hẹn sớm hơn.",
          msgs: [["cv", "worker", "timeout 60s", "warn"], ["worker", "heap", "pop (1, B), (60, A)"], ["worker", "log", "B, A lúc 60s", "warn"]],
          set: { heap: "rỗng", log: "B lúc 60s (trễ 59s), A lúc 60s" },
          bad: ["log"],
          lesson: "Thiếu `notify()` thì task mới sớm hơn phải chờ tới khi task đang ở đỉnh tới hạn.",
        },
      ],
    },
  ],
});
