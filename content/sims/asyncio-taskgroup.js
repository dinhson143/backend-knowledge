BK.sim({
  id: "asyncio-taskgroup",
  title: "asyncio: gather để task anh em chạy tiếp, TaskGroup huỷ cả nhóm",
  topics: ["py-asyncio", "async-cancellation-timeout"],
  scenario: "Handler chạy đồng thời hai coroutine `slow()` (giữ một DB connection 1 s) và `bad()` (lỗi ở 0,1 s); so `gather` với `TaskGroup`.",
  context: "`gather` ném lỗi đầu tiên ngay nhưng các awaitable khác **không bị huỷ** và chạy tiếp; `TaskGroup` (3.11+) huỷ các task còn lại khi một task lỗi, chờ chúng dừng rồi ném `ExceptionGroup` (https://docs.python.org/3/library/asyncio-task.html).",
  nodes: [
    { id: "handler", x: 110, y: 150, label: "Handler", s: "await …" },
    { id: "loop", x: 360, y: 150, label: "Event loop" },
    { id: "slow", x: 640, y: 60, label: "Task slow()", s: "giữ DB conn · 1 s" },
    { id: "bad", x: 640, y: 240, label: "Task bad()", s: "lỗi ở 0,1 s" },
  ],
  h: 300,
  variants: [
    {
      name: "asyncio.gather",
      steps: [
        {
          note: "Handler `await asyncio.gather(slow(), bad())`; loop chạy xen kẽ hai task.",
          msgs: [["handler", "loop", "gather(slow, bad)"], { par: [["loop", "slow", "chạy"], ["loop", "bad", "chạy"]] }],
          set: { handler: "chờ gather" },
        },
        {
          note: "0,1 s: `bad()` ném `ValueError`; gather ném lỗi đó lên handler **ngay**.",
          msgs: [["bad", "loop", "ValueError", "err"], ["loop", "handler", "ValueError", "err"]],
          set: { handler: "trả 500", bad: "lỗi" },
          bad: ["bad"],
        },
        {
          note: "Handler đã trả 500, nhưng `slow()` **vẫn chạy** và giữ DB connection tới 1 s.",
          set: { slow: "vẫn chạy · giữ conn tới 1 s" },
          bad: ["slow"],
          detail: "Không ai còn chờ kết quả của `slow()`. Lúc tải cao, hàng trăm task mồ côi như vậy cùng giữ connection và làm cạn pool.",
          lesson: "`gather` không huỷ việc anh em khi một việc lỗi; lỗi trả về nhanh nhưng tài nguyên vẫn bị giữ.",
        },
      ],
    },
    {
      name: "asyncio.TaskGroup",
      steps: [
        {
          note: "Handler mở `async with asyncio.TaskGroup() as tg` và `tg.create_task` cho hai việc.",
          msgs: [["handler", "loop", "TaskGroup: slow, bad"], { par: [["loop", "slow", "chạy"], ["loop", "bad", "chạy"]] }],
          set: { handler: "chờ ra khỏi khối" },
        },
        {
          note: "0,1 s: `bad()` lỗi; TaskGroup **huỷ** `slow()`.",
          msgs: [["bad", "loop", "ValueError", "err"], ["loop", "slow", "cancel()", "warn"]],
          set: { bad: "lỗi", slow: "CancelledError → trả conn" },
          bad: ["bad"],
          detail: "`slow()` nhận `CancelledError` tại `await` đang chờ; khối `finally` hoặc `async with` của nó trả connection về pool.",
        },
        {
          note: "Mọi task đã dừng, khối `async with` ném `ExceptionGroup([ValueError])` lên handler.",
          msgs: [["loop", "handler", "ExceptionGroup", "err"]],
          set: { handler: "except* ValueError → 500" },
          good: ["slow"],
          detail: "Bắt bằng `except* ValueError as eg:` và đọc từng lỗi qua `eg.exceptions`.",
          lesson: "TaskGroup gắn vòng đời các task vào một khối: ra khỏi khối thì không còn task nào chạy ngầm, kể cả khi có lỗi.",
        },
      ],
    },
  ],
});
