BK.topic({
  id: "io-blocking-models",
  track: "cs",
  section: "cs-os",
  title: "Blocking, Non-blocking, Async I/O",
  goal: "Phân biệt 4 mô hình I/O và vì sao event loop cần multiplexing",
  tldr: {
    t: "Đọc socket có hai pha: **chờ dữ liệu** và **chép dữ liệu**. Blocking, non-blocking, multiplexing, async I/O khác nhau ở chỗ ai chờ pha nào. Event loop dùng **multiplexing**: một thread chờ hàng nghìn socket.",
    why: "Blocking tốn một thread mỗi kết nối, non-blocking thuần đốt CPU hỏi lại. Multiplexing chỉ đánh thức thread khi có fd sẵn sàng (https://man7.org/linux/man-pages/man7/epoll.7.html).",
  },
  story: {
    problem: "50.000 user online, phần lớn im lặng, nhưng mỗi người giữ một thread ngủ trên `recv()`.",
    idea: "Socket non-blocking trong một epoll; một thread `epoll_wait` rồi chỉ đọc socket có dữ liệu.",
    tradeoff: "Code chia thành callback/coroutine, và file thường không hưởng lợi từ `O_NONBLOCK`.",
  },
  table: {
    head: ["Mô hình", "Pha chờ dữ liệu", "Pha chép dữ liệu", "Ví dụ"],
    rows: [
      {
        cells: ["Blocking I/O", "Thread ngủ trong `read()`", "Thread ngủ tới khi chép xong", "`sock.recv()` mặc định"],
        why: "Mặc định mọi fd là blocking. Nghìn kết nối là nghìn thread (`os-context-switch`).",
      },
      {
        cells: ["Non-blocking I/O", "Chưa có thì trả `EAGAIN` ngay", "`read()` chép rồi trả về", "`setblocking(False)` → `BlockingIOError`"],
        why: "read(2) trả `EAGAIN`/`EWOULDBLOCK` khi sẽ chặn (https://man7.org/linux/man-pages/man2/read.2.html); Python đổi thành `BlockingIOError` (https://docs.python.org/3/library/exceptions.html). Dùng một mình thì đốt CPU.",
      },
      {
        cells: ["I/O multiplexing", "`epoll_wait` chờ **nhiều** fd, báo fd sẵn sàng", "App tự `read()`, không chặn", "`selectors`, asyncio trên Unix, Nginx, Node"],
        why: "Mô hình **readiness**: kernel chỉ nói \"đọc bây giờ sẽ không chặn\" (https://man7.org/linux/man-pages/man2/open.2.html).",
      },
      {
        cells: ["Async I/O", "Kernel chờ thay app", "Kernel chép xong rồi báo **hoàn tất**", "io_uring, IOCP"],
        why: "Mô hình **completion**: io_uring dùng hai ring buffer SQ và CQ chung với kernel (https://man7.org/linux/man-pages/man7/io_uring.7.html).",
      },
    ],
  },
  points: [
    {
      t: "**Blocking khác synchronous.** Blocking nói lời gọi có đợi không; sync/async nói ai làm pha chép. Non-blocking và multiplexing vẫn là I/O **đồng bộ**.",
      why: "Chỉ async I/O (io_uring, IOCP, POSIX AIO) để kernel làm xong mọi thứ; còn lại app tự gọi `read()`.",
    },
    {
      t: "**`select` có trần 1.024 fd** (`FD_SETSIZE`) và phải gửi lại cả danh sách mỗi lần; epoll giữ interest list trong kernel.",
      why: "https://man7.org/linux/man-pages/man2/select.2.html. Chi tiết epoll, kqueue ở bài `io-epoll-kqueue` (sắp viết).",
    },
    {
      t: "**Multiplexing đi với non-blocking.** Fd trong epoll vẫn đặt `O_NONBLOCK` để lỡ chưa có dữ liệu thì trả `EAGAIN`, không chặn loop.",
      why: "Edge-triggered phải đọc tới `EAGAIN` mới biết hết dữ liệu.",
    },
    {
      t: "**File thường không non-blocking được.** `O_NONBLOCK` vô tác dụng, `poll()` luôn báo sẵn sàng, `epoll_ctl` trả `EPERM`.",
      why: "`read()` vẫn chặn khi dữ liệu chưa có trong page cache (https://man7.org/linux/man-pages/man2/poll.2.html, https://man7.org/linux/man-pages/man2/epoll_ctl.2.html). Nên đẩy sang thread pool hoặc io_uring.",
    },
    {
      t: "**POSIX AIO trên Linux là thread của glibc**, tốn và khó scale. io_uring mới là async I/O thật của kernel.",
      why: "https://man7.org/linux/man-pages/man7/aio.7.html.",
    },
    {
      t: "**asyncio có cả hai kiểu**: Unix dùng `SelectorEventLoop` (readiness), Windows dùng `ProactorEventLoop` với IOCP (completion).",
      why: "Code `await reader.read()` giống nhau, bên dưới khác (https://docs.python.org/3/library/asyncio-eventloop.html, https://docs.python.org/3/library/selectors.html).",
    },
    "**Signal-driven I/O** (`SIGIO`) là mô hình thứ năm, hiếm dùng vì signal khó xử lý; xem `os-signals-shutdown`.",
  ],
  sections: [
    {
      title: "Một event loop tối giản bằng `selectors` (Python)",
      table: {
        head: ["Code", "Làm gì", "Vì sao"],
        rows: [
          {
            cells: ["`sel = selectors.DefaultSelector()`", "Tạo selector, Linux thường là epoll", "Cài đặt hiệu quả nhất của nền tảng"],
            why: "Bọc `select`, `poll`, `epoll`, `kqueue` sau một API.",
          },
          {
            cells: ["`conn.setblocking(False)`", "Đặt socket non-blocking", "Chưa có dữ liệu thì ném lỗi, không chặn"],
            why: "Một socket blocking lọt vào loop là mọi kết nối khác chờ.",
          },
          {
            cells: ["`sel.register(conn, selectors.EVENT_READ, handle)`", "Có dữ liệu thì gọi `handle`", "Thêm fd vào interest list một lần"],
            why: "Với epoll là `epoll_ctl(ADD)`; vòng chờ không tốn thêm theo số kết nối.",
          },
          {
            cells: ["`for key, _ in sel.select(): key.data(key.fileobj)`", "Chờ fd sẵn sàng, gọi handler", "Một thread phục vụ mọi kết nối"],
            why: "Handler phải ngắn và không chặn; việc nặng đưa sang pool.",
          },
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/io-blocking-models-timeline.svg",
      caption: "Blocking, non-blocking và multiplexing đều để app tự chép dữ liệu; chỉ async I/O để kernel làm cả pha chờ lẫn pha chép rồi báo hoàn tất.",
      source: "https://man7.org/linux/man-pages/man7/io_uring.7.html",
    },
  ],
  tips: [
    "\"Blocking khác async thế nào?\": trả lời bằng hai pha và ai chờ pha nào, kết bằng readiness (epoll) và completion (io_uring, IOCP).",
    "Nói event loop thì nhắc giới hạn: blocking và CPU-bound chặn cả loop, đọc file không được epoll giúp.",
  ],
  cards: [
    ["Non-blocking I/O khác async I/O ở đâu?", "Non-blocking: app tự `read()` và chép. Async: kernel làm cả hai pha rồi báo xong."],
    ["Readiness và completion khác nhau thế nào?", "Readiness: kernel báo đọc được, app tự đọc. Completion: kernel báo đã xong, dữ liệu đã trong buffer."],
    ["`O_NONBLOCK` có tác dụng với file thường không?", "Không, nên event loop đẩy đọc file sang thread pool hoặc io_uring."],
  ],
});
