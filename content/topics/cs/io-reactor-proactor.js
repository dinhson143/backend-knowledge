BK.topic({
  id: "io-reactor-proactor",
  track: "cs",
  section: "cs-os",
  title: "Reactor & Proactor",
  goal: "Nhận ra mô hình I/O của Nginx, Netty, libuv",
  needs: ["io-epoll-kqueue"],
  tldr: {
    t: "**Reactor**: kernel báo \"socket đọc được rồi\", handler tự `read()`. **Proactor**: app nhờ đọc, kernel đọc xong rồi báo kết quả. Reactor đi với epoll/kqueue, Proactor đi với IOCP, io_uring.",
    why: "Hai mẫu khớp với hai kiểu thông báo readiness và completion ở `io-blocking-models`. Thư viện đa nền tảng thường giả lập Proactor trên Reactor (https://www.boost.org/doc/libs/1_86_0/doc/html/boost_asio/overview/core/async.html).",
  },
  story: {
    problem: "Đọc code Nginx, Netty hay Node mà không thấy thread nào chờ socket, khó đoán request đi đâu.",
    idea: "Một vòng lặp chờ sự kiện I/O rồi gọi handler đã đăng ký; mỗi framework chỉ khác ai làm phần đọc.",
    tradeoff: "Handler chạy trên thread của vòng lặp, nên một handler chậm làm trễ mọi kết nối khác.",
  },
  diagrams: [
    {
      src: "content/svg/io-reactor-proactor-sequence.svg",
      caption: "Reactor nhận tin fd sẵn sàng rồi handler tự gọi read(), Proactor nộp yêu cầu kèm buffer và nhận về kết quả khi kernel đã đọc xong.",
      source: "https://www.boost.org/doc/libs/1_86_0/doc/html/boost_asio/overview/core/async.html",
    },
  ],
  table: {
    head: ["", "Reactor", "Proactor"],
    rows: [
      {
        cells: ["Kernel báo gì", "Kernel báo fd **sẵn sàng**, app tự đọc", "Kernel báo thao tác **đã xong**, dữ liệu nằm trong buffer"],
        why: "Reactor chỉ hứa \"đọc bây giờ không chặn\"; Proactor trả luôn số byte đã đọc vào buffer.",
      },
      {
        cells: ["Ai gọi `read()`", "Handler, trên thread vòng lặp", "Hệ điều hành"],
      },
      {
        cells: ["Buffer cấp khi nào", "Khi socket đã có dữ liệu", "Ngay lúc bắt đầu thao tác"],
        why: "Proactor giữ buffer suốt thời gian chờ, mỗi thao tác đang chạy một buffer. Reactor chưa cần buffer tới khi socket sẵn sàng (https://www.boost.org/doc/libs/1_86_0/doc/html/boost_asio/overview/core/async.html).",
      },
      {
        cells: ["Cơ chế bên dưới", "`select`, `epoll`, `kqueue`", "IOCP (Windows), io_uring (Linux)"],
        why: "io_uring nhận cả lô yêu cầu qua hàng đợi chung với kernel. Xem io_uring.",
      },
    ],
  },
  points: [
    {
      t: "**Nginx là Reactor nhiều process**: mỗi worker một event loop, `worker_processes auto` lấy theo số core.",
      why: "Nginx tự chọn epoll trên Linux, kqueue trên BSD/macOS, nên không cần cấu hình cơ chế. Mỗi worker độc lập, một worker chết không kéo theo worker khác (https://nginx.org/en/docs/events.html, https://nginx.org/en/docs/ngx_core_module.html).",
    },
    {
      t: "**Nginx đọc file bằng thread pool khi bật `aio threads`** (`thread_pool` mặc định 32 thread, queue 65536), để worker không bị chặn.",
      why: "Mặc định `aio off`: worker tự đọc file và có thể chặn khi dữ liệu chưa nằm trong page cache, vì epoll không giúp với file thường. Queue đầy thì tác vụ kết thúc với lỗi (https://nginx.org/en/docs/ngx_core_module.html).",
    },
    {
      t: "**Netty**: mỗi `EventLoop` xử lý mọi I/O của các channel đã đăng ký vào nó, thường nhiều channel một loop.",
      why: "Channel nhớ EventLoop nó đã đăng ký; mọi thao tác I/O trả về ngay một `ChannelFuture` (https://netty.io/4.1/api/io/netty/channel/EventLoop.html, https://netty.io/4.1/api/io/netty/channel/Channel.html).",
    },
    {
      t: "**libuv** (Node.js): network I/O luôn chạy trên thread của loop, dùng epoll, kqueue hoặc IOCP tuỳ nền tảng.",
      why: "Trên Windows libuv dùng IOCP, tức kiểu completion, nhưng API cho app vẫn giống nhau (https://docs.libuv.org/en/v1.x/design.html).",
    },
    {
      t: "**libuv đẩy file I/O và `dns.lookup` sang thread pool**, mặc định **4** thread, đổi bằng `UV_THREADPOOL_SIZE`.",
      why: "`dns.lookup` gọi `getaddrinfo` trên chính pool đó, nên vài lệnh đọc file chậm làm nó xếp hàng (https://docs.libuv.org/en/v1.x/threadpool.html, https://nodejs.org/api/dns.html). Cách tránh chặn loop: `async-blocking-in-loop`.",
    },
    {
      t: "**IOCP là Proactor gốc**: I/O xong thì gói completion vào queue; thread chờ bằng `GetQueuedCompletionStatus`.",
      why: "Microsoft gợi ý concurrency value bằng số CPU, pool ít nhất gấp đôi số CPU (https://learn.microsoft.com/en-us/windows/win32/fileio/i-o-completion-ports).",
    },
  ],
  sections: [
    {
      title: "Reactor tối giản với Python `selectors`",
      code: {
        lang: "python",
        lines: [
          "import selectors, socket",
          "",
          ["sel = selectors.DefaultSelector()", "epoll trên Linux, kqueue trên macOS"],
          "",
          ["def on_read(conn):", "handler: được gọi khi conn đã sẵn sàng"],
          ["    data = conn.recv(1024)", "app tự đọc: đây là điểm khác Proactor"],
          "    if data:",
          "        conn.sendall(data.upper())",
          "    else:",
          "        sel.unregister(conn)",
          "        conn.close()",
          "",
          "server, client = socket.socketpair()",
          "server.setblocking(False)",
          ["sel.register(server, selectors.EVENT_READ, on_read)", "gắn handler vào fd"],
          "",
          "client.sendall(b\"ping\")",
          ["for key, mask in sel.select(timeout=1):", "demultiplex"],
          ["    key.data(key.fileobj)", "dispatch"],
          ["print(client.recv(1024))", "b'PING'"],
        ],
      },
    },
  ],
  tips: [
    "Được hỏi Node có single-thread không: network I/O chạy trên thread của loop, còn file I/O và `dns.lookup` chạy trên thread pool 4 thread.",
    "So hai mẫu bằng một câu: Reactor báo **sẵn sàng**, Proactor báo **đã xong**.",
  ],
  cards: [
    ["Nginx dùng Reactor hay Proactor?", "Reactor: mỗi worker process một vòng lặp trên epoll hoặc kqueue; file I/O có thể đẩy sang thread pool."],
    ["Vì sao Proactor tốn bộ nhớ buffer hơn Reactor?", "Buffer phải cấp từ lúc bắt đầu thao tác và giữ tới khi xong, mỗi thao tác một buffer."],
    ["Vì sao Nginx vẫn cần thread pool dù đã có epoll?", "epoll không nhận file thường (`epoll_ctl` trả `EPERM`); đọc phần chưa có trong page cache vẫn chặn cả worker."],
  ],
});
