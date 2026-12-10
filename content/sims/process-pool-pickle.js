BK.sim({
  id: "process-pool-pickle",
  title: "ProcessPoolExecutor: pickle hàm theo tên, lỗi về qua Future",
  topics: ["py-threading-multiprocessing"],
  scenario: "Process chính gửi `checksum(\"img_0.jpg\")` sang pool `spawn`, rồi thử gửi một lambda và gửi `checksum(None)`.",
  context: "Hàm được pickle theo tên đầy đủ, không theo giá trị (https://docs.python.org/3/library/pickle.html); `future.result()` ném lại đúng exception của lời gọi (https://docs.python.org/3/library/concurrent.futures.html). Số liệu và tên lỗi lấy từ code mẫu của bài chạy bằng `python -I` trên Python 3.14.",
  nodes: [
    { id: "main", x: 110, y: 70, label: "Process chính", s: "__main__" },
    { id: "fut", x: 110, y: 240, label: "Future", s: "chưa có" },
    { id: "pool", x: 400, y: 70, label: "Pool (spawn)", s: "max_workers=4" },
    { id: "worker", x: 670, y: 230, label: "Worker process", s: "GIL riêng" },
  ],
  h: 290,
  variants: [
    {
      name: "Hàm theo tên chạy được",
      steps: [
        {
          note: "`ex.submit(checksum, \"img_0.jpg\")` trả `Future` ngay, chưa chờ kết quả.",
          msgs: [["main", "fut", "Future (pending)"], ["main", "pool", "checksum, \"img_0.jpg\""]],
          set: { fut: "pending" },
        },
        {
          note: "Pool pickle hàm thành tên `__main__.checksum` cùng đối số rồi gửi sang worker.",
          msgs: [["pool", "worker", "pickle: __main__.checksum + \"img_0.jpg\""]],
          detail: "Pickle chỉ ghi tên hàm, không ghi mã của hàm. Worker phải tự tìm được hàm theo tên đó.",
        },
        {
          note: "Worker `spawn` là interpreter mới, import lại module chính rồi tìm `checksum` theo tên và chạy.",
          set: { worker: "chạy checksum, GIL riêng" },
          detail: "Thiếu guard `if __name__ == \"__main__\"`, worker import lại module chính sẽ chạy lại cả đoạn tạo pool và ném `RuntimeError` (https://docs.python.org/3/library/multiprocessing.html).",
        },
        {
          note: "Kết quả `(\"img_0.jpg\", 383725)` được pickle gửi về, `result()` trả giá trị đó.",
          msgs: [["worker", "pool", "pickle kết quả"], ["pool", "fut", "set_result", "ok"], ["fut", "main", "(\"img_0.jpg\", 383725)", "ok"]],
          set: { fut: "done" },
          good: ["fut", "worker"],
          lesson: "Mọi thứ qua lại giữa process chính và worker đều đi qua pickle, nên gửi đường dẫn nhỏ thay vì dữ liệu lớn.",
        },
      ],
    },
    {
      name: "Lambda và exception trong worker",
      steps: [
        {
          note: "`ex.submit(lambda p: p, \"img_1.jpg\")` vẫn trả `Future` vì pickle chạy sau, ở phía pool.",
          msgs: [["main", "fut", "Future"], ["main", "pool", "lambda, \"img_1.jpg\""]],
          set: { fut: "pending" },
        },
        {
          note: "Lambda không có tên tìm lại được nên pickle thất bại, lỗi được gắn vào `Future`.",
          msgs: [["pool", "worker", "pickle lambda (thất bại)", "err"], ["pool", "fut", "PicklingError", "err"]],
          bad: ["pool"],
          detail: "Python 3.14 báo `Can't pickle <function <lambda>>: it's not found as __main__.<lambda>`. Hàm định nghĩa trong REPL cũng lỗi tương tự.",
        },
        {
          note: "`result()` ném `PicklingError`; worker chưa từng nhận việc này.",
          msgs: [["fut", "main", "raise PicklingError", "err"]],
          set: { fut: "PicklingError" },
          bad: ["fut"],
        },
        {
          note: "Tiếp theo `ex.submit(checksum, None)` pickle được và chạy trong worker, nhưng `for ch in None` ném `TypeError`.",
          msgs: [["main", "pool", "checksum, None"], ["pool", "worker", "pickle: __main__.checksum + None"], ["worker", "pool", "pickle TypeError", "err"]],
          set: { worker: "TypeError, worker vẫn sống" },
          detail: "Exception được pickle gửi về như một kết quả; worker không chết và pool vẫn nhận việc tiếp.",
        },
        {
          note: "`result()` ném lại `TypeError: 'NoneType' object is not iterable` ở process chính.",
          msgs: [["pool", "fut", "set_exception", "err"], ["fut", "main", "raise TypeError", "err"]],
          set: { fut: "TypeError" },
          bad: ["main"],
          detail: "`__cause__` của exception là `_RemoteTraceback` chứa traceback bên worker. Không gọi `result()` thì lỗi nằm im trong `Future`.",
          lesson: "Lỗi pickle và lỗi trong worker đều chỉ lộ ra ở `future.result()`, nên luôn gọi nó hoặc kiểm `exception()`.",
        },
      ],
    },
  ],
});
