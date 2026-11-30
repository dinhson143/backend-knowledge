BK.topic({
  id: "os-signals-shutdown",
  track: "cs",
  section: "cs-os",
  title: "Signal & Graceful Shutdown",
  goal: "Dừng app không rớt request: SIGTERM, drain, PID 1 trong container",
  needs: ["os-process-lifecycle"],
  tldr: {
    t: "Deploy gửi `SIGTERM`, chờ (Kubernetes mặc định 30 giây), rồi `SIGKILL`. **Graceful shutdown**: dùng khoảng chờ để ngừng nhận việc mới, **drain** việc dở, rồi tự thoát.",
    why: "`SIGKILL` không bắt được (https://man7.org/linux/man-pages/man7/signal.7.html). Chỉ `SIGTERM` cho app cơ hội dọn dẹp (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/).",
  },
  story: {
    problem: "Mỗi lần deploy có đợt 502: app chạy bằng shell form nên không nhận `SIGTERM`, bị `SIGKILL` sau 30 giây.",
    idea: "App là PID 1, bắt `SIGTERM`, báo không sẵn sàng, drain có deadline, đóng tài nguyên, thoát mã 0.",
    tradeoff: "Grace dài thì deploy chậm, ngắn thì việc dài bị cắt; vẫn cần idempotency và retry.",
  },
  table: {
    head: ["Signal", "Số (x86/ARM)", "Mặc định", "Gặp khi nào"],
    rows: [
      {
        cells: ["`SIGTERM`", "15", "Kết thúc process", "`kill`, `docker stop`, xoá pod"],
        why: "Bắt được, nên app có cơ hội dọn. Kubernetes gửi tới PID 1, trừ khi image khai `STOPSIGNAL` khác.",
      },
      {
        cells: ["`SIGINT`", "2", "Kết thúc process", "Ctrl+C"],
        why: "Python biến nó thành `KeyboardInterrupt` (https://docs.python.org/3/library/signal.html); trong container chỉ bắt `SIGINT` là không đủ.",
      },
      {
        cells: ["`SIGKILL`", "9", "Kết thúc process", "Hết grace, OOM killer, `kill -9`"],
        why: "Không code nào chạy sau đó. Mã thoát 128 + số signal: 137 là `SIGKILL`, 143 là `SIGTERM` (https://www.gnu.org/software/bash/manual/html_node/Exit-Status.html).",
      },
      {
        cells: ["`SIGHUP`", "1", "Kết thúc process", "Đóng terminal; daemon nạp lại cấu hình"],
        why: "Nạp lại cấu hình là handler của chương trình; mặc định kernel vẫn là kết thúc.",
      },
      {
        cells: ["`SIGCHLD`", "17", "Bỏ qua", "Process con dừng hoặc kết thúc"],
        why: "Cha phải `wait()` không thì con thành zombie; đây là việc của PID 1.",
      },
      {
        cells: ["`SIGPIPE`", "13", "Kết thúc process", "Ghi vào pipe/socket đầu kia đã đóng"],
        why: "Python bỏ qua `SIGPIPE` để lỗi thành `BrokenPipeError`.",
      },
    ],
  },
  points: [
    {
      t: "**Kubernetes dừng pod**: chạy `preStop`, gửi TERM tới PID 1, **cùng lúc** gỡ endpoint; hết grace (30 giây, tính cả `preStop`) thì `SIGKILL`.",
      why: "`preStop` còn chạy khi hết grace thì được thêm 2 giây (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/).",
    },
    {
      t: "**Race giữa SIGTERM và gỡ endpoint**: app có thể nhận TERM khi LB vẫn gửi request; đóng listener ngay thì request lỗi.",
      why: "Cho `preStop` ngủ vài giây, hoặc phục vụ thêm vài giây rồi mới đóng listener.",
    },
    {
      t: "**Drain trong app**: báo không sẵn sàng, phục vụ thêm vài giây, ngừng nhận việc, chờ việc dở với **deadline** < grace, đóng tài nguyên, thoát mã 0.",
      why: "Không deadline thì request treo giữ pod tới `SIGKILL`. Message dở sẽ được giao lại, nên handler phải idempotent.",
    },
    {
      t: "**PID 1 không chết vì SIGTERM mặc định**: kernel chỉ giao cho init những signal **đã cài handler**.",
      why: "`SIGKILL` và `SIGSTOP` luôn được giao (https://man7.org/linux/man-pages/man7/pid_namespaces.7.html). Ctrl+C chạy được ngoài container không có nghĩa trong container dừng gọn.",
    },
    {
      t: "**Ai là PID 1**: exec form `CMD [\"python\", \"app.py\"]` thì app là PID 1; shell form thì shell, và shell không chuyển signal.",
      why: "`docker run --init` đặt init nhỏ (tini) làm PID 1 để chuyển signal và dọn zombie (https://docs.docker.com/reference/cli/docker/container/run/).",
    },
    {
      t: "**Handler tối giản**: chỉ gọi hàm async-signal-safe; an toàn nhất là đặt cờ.",
      why: "Handler có thể ngắt giữa `malloc` rồi gọi `malloc` lần nữa, hỏng heap (https://man7.org/linux/man-pages/man7/signal-safety.7.html).",
    },
    {
      t: "**Python chạy handler muộn, chỉ ở main thread**: ở lệnh bytecode tiếp theo; lời gọi C dài hoãn handler. Từ 3.5 syscall bị `EINTR` tự gọi lại (https://peps.python.org/pep-0475/).",
    },
  ],
  sections: [
    {
      title: "Python: dừng gọn một worker asyncio",
      table: {
        head: ["Code", "Làm gì", "Vì sao"],
        rows: [
          {
            cells: ["`stop = asyncio.Event()`", "Cờ \"đang dừng\" dùng chung", "Handler chỉ đặt cờ"],
            why: "Không làm I/O hay chờ trong handler.",
          },
          {
            cells: ["`loop.add_signal_handler(signal.SIGTERM, stop.set)`", "Bắt `SIGTERM` (chỉ Unix)", "Callback chạy trong event loop"],
            why: "Callback được tương tác với loop; vẫn phải gọi từ main thread (https://docs.python.org/3/library/asyncio-eventloop.html).",
          },
          {
            cells: ["`while not stop.is_set(): msg = await queue.get(); await handle(msg)`", "Chỉ lấy việc khi chưa dừng", "Việc dở chạy tới hết"],
            why: "`queue.get()` chờ lâu thì chờ đồng thời cả `stop.wait()`.",
          },
          {
            cells: ["`await asyncio.wait_for(drain(), timeout=20)`", "Chờ việc dở tối đa 20 giây", "Chừa thời gian trong grace 30 giây"],
            why: "Hết deadline thì log việc bỏ dở, để at-least-once xử lý lại.",
          },
          {
            cells: ["`await db_pool.close(); producer.flush()`", "Đóng kết nối, đẩy nốt buffer", "Không flush thì mất log, message"],
            why: "Đây là phần `SIGKILL` lấy mất nếu drain kéo quá lâu.",
          },
        ],
      },
    },
  ],
  tips: [
    "Kể theo dòng thời gian Kubernetes và nhấn **race** giữa SIGTERM với gỡ endpoint: nguồn của 502 khi deploy.",
    "Dừng gọn chỉ giảm lỗi; OOM và `SIGKILL` vẫn xảy ra, nên việc phía sau phải **idempotent**.",
  ],
  cards: [
    ["Signal nào không bắt được?", "`SIGKILL` và `SIGSTOP`."],
    ["Vì sao app làm PID 1 có thể không chết khi nhận `SIGTERM`?", "Kernel chỉ giao cho init signal đã cài handler; không có handler thì `SIGTERM` bị bỏ qua."],
    ["Mã thoát 137 và 143 nghĩa là gì?", "128 + số signal: 137 là `SIGKILL` (9), 143 là `SIGTERM` (15) không tự xử lý."],
  ],
});
