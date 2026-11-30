BK.topic({
  id: "io-epoll-kqueue",
  track: "cs",
  section: "cs-os",
  title: "epoll & kqueue",
  goal: "Giải thích vì sao epoll scale hơn select, level vs edge triggered",
  needs: ["io-blocking-models"],
  tldr: {
    t: "**epoll** (Linux) và **kqueue** (BSD, macOS) giữ danh sách fd trong kernel, chỉ trả fd sẵn sàng. `select`, `poll` phải gửi lại cả danh sách mỗi lần.",
    why: "Chi phí mỗi lần chờ của `select` tăng theo số fd theo dõi; epoll chỉ trả ready list nên scale với số fd lớn (https://man7.org/linux/man-pages/man7/epoll.7.html).",
  },
  story: {
    problem: "Proxy giữ 50.000 kết nối nhàn rỗi, mỗi vòng `poll()` quét cả 50.000 phần tử để tìm vài socket có dữ liệu.",
    idea: "Đăng ký fd một lần vào epoll, mỗi vòng `epoll_wait` chỉ nhận về những fd vừa sẵn sàng.",
    tradeoff: "API riêng từng hệ điều hành, và edge-triggered dễ treo nếu đọc không tới `EAGAIN`.",
  },
  diagrams: [
    {
      src: "content/svg/io-epoll-kqueue-ready-list.svg",
      caption: "select và poll chép rồi quét cả danh sách fd mỗi lần chờ, epoll chỉ trả ready list; với cùng pipe còn 1 kB, level-triggered vẫn báo còn edge-triggered có thể treo.",
      source: "https://man7.org/linux/man-pages/man7/epoll.7.html",
    },
  ],
  table: {
    head: ["Cơ chế", "Danh sách fd nằm ở", "Mỗi lần chờ", "Giới hạn"],
    rows: [
      {
        cells: ["`select`", "User space, gửi lại mỗi lần", "Dựng lại bitmask, kernel quét hết", "fd < `FD_SETSIZE` (1024)"],
        why: "Kernel ghi đè bitmask khi trả về, nên vòng lặp phải dựng lại trước mỗi lần gọi (https://man7.org/linux/man-pages/man2/select.2.html).",
      },
      {
        cells: ["`poll`", "Mảng `pollfd` gửi mỗi lần", "Kernel điền `revents` cho từng phần tử", "Theo `RLIMIT_NOFILE`"],
        why: "Hết trần 1024 nhưng vẫn chép và quét cả mảng mỗi lần (https://man7.org/linux/man-pages/man2/poll.2.html).",
      },
      {
        cells: ["`epoll`", "Interest list trong kernel", "Chỉ trả ready list", "`max_user_watches` theo user"],
        why: "Kernel tự thêm fd vào ready list khi có I/O, nên `epoll_wait` không phải quét các fd im lặng.",
      },
      {
        cells: ["`kqueue`", "Queue trong kernel", "Một `kevent()` vừa đăng ký vừa nhận", "Tuỳ hệ điều hành"],
        why: "Một lời gọi gửi thay đổi rồi trả sự kiện chờ sẵn (https://man.freebsd.org/cgi/man.cgi?query=kqueue&sektion=2).",
      },
    ],
  },
  points: [
    {
      t: "**Ba lời gọi epoll**: `epoll_create1` tạo instance (cũng là một fd), `epoll_ctl` thêm/sửa/xoá fd, `epoll_wait` chờ.",
      why: "Đăng ký tách khỏi chờ, nên chi phí thêm fd chỉ trả một lần thay vì mỗi vòng lặp.",
    },
    {
      t: "**Level-triggered** (mặc định): còn dữ liệu chưa đọc thì lần chờ sau vẫn báo, giống `poll`.",
      why: "Đọc thiếu cũng không sao, vòng sau đọc tiếp. Đổi lại fd bận được báo lặp lại mỗi vòng.",
    },
    {
      t: "**Edge-triggered** (`EPOLLET`): chỉ báo khi trạng thái **đổi**. Pipe có 2 kB, đọc 1 kB rồi chờ tiếp thì có thể treo mãi.",
      why: "Không có dữ liệu mới nên không có cạnh mới. Luật: fd non-blocking, đọc hoặc ghi tới khi gặp `EAGAIN` rồi mới chờ (https://man7.org/linux/man-pages/man7/epoll.7.html).",
    },
    {
      t: "**`EPOLLONESHOT`**: báo một lần rồi tắt fd, phải bật lại bằng `EPOLL_CTL_MOD`. Dùng khi nhiều thread cùng `epoll_wait`.",
      why: "Không có cờ này, hai thread có thể cùng được đánh thức cho một socket và đọc lẫn dữ liệu của nhau.",
    },
    {
      t: "**Starvation**: edge-triggered mà đọc cạn một fd quá bận thì các fd khác chờ lâu.",
      why: "man page gợi ý giữ danh sách fd sẵn sàng và xử lý xoay vòng, mỗi fd một phần.",
    },
    {
      t: "**kqueue không chỉ cho socket**: theo dõi cả file, process, signal, timer.",
      why: "Mỗi loại là một filter: `EVFILT_VNODE` (file đổi), `EVFILT_PROC` (process thoát), `EVFILT_SIGNAL`, `EVFILT_TIMER`. Cờ `EV_CLEAR` xoá trạng thái sau khi lấy sự kiện, hợp với filter báo chuyển trạng thái, gần giống edge-triggered.",
    },
    {
      t: "**Ít khi gọi trực tiếp.** Nginx, libuv, Python `selectors` tự chọn epoll trên Linux, kqueue trên BSD/macOS.",
      why: "Thư viện che khác biệt API giữa hệ điều hành, nên code ứng dụng không phải viết riêng cho từng nền tảng (https://nginx.org/en/docs/events.html; https://docs.python.org/3/library/selectors.html). Cách các thư viện này dựng event loop: `io-reactor-proactor`.",
    },
  ],
  sections: [
    {
      title: "Vòng lặp edge-triggered (C, Linux)",
      code: {
        lang: "c",
        lines: [
          "int ep = epoll_create1(0);",
          "struct epoll_event ev = { .events = EPOLLIN | EPOLLET, .data.fd = sock };",
          ["epoll_ctl(ep, EPOLL_CTL_ADD, sock, &ev);", "sock đã đặt O_NONBLOCK"],
          "struct epoll_event ready[64];",
          "for (;;) {",
          ["    int n = epoll_wait(ep, ready, 64, -1);", "-1: chờ không hạn"],
          "    for (int i = 0; i < n; i++) {",
          "        int fd = ready[i].data.fd;",
          ["        for (;;) {", "edge-triggered: đọc tới cạn"],
          "            ssize_t r = read(fd, buf, sizeof buf);",
          ["            if (r < 0 && errno == EAGAIN) break;", "hết dữ liệu, quay lại chờ"],
          "            if (r <= 0) { close(fd); break; }",
          "            handle(fd, buf, r);",
          "        }",
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Hỏi vì sao epoll nhanh hơn select: nói **interest list trong kernel** và **chỉ trả fd sẵn sàng**, rồi nhắc trần 1024 của `select`.",
    "Nói edge-triggered thì luôn kèm luật \"non-blocking, đọc tới `EAGAIN`\".",
  ],
  cards: [
    ["Level-triggered và edge-triggered khác gì?", "Level: còn dữ liệu là còn báo. Edge: chỉ báo khi có dữ liệu mới, nên phải đọc tới `EAGAIN`."],
    ["Vì sao `select` không scale tới 50.000 kết nối?", "Trần fd 1024, và mỗi lần gọi phải dựng lại, chép và quét toàn bộ danh sách."],
    ["`EPOLLONESHOT` giải quyết gì?", "Nhiều thread chờ cùng epoll: fd chỉ giao cho một thread, xử lý xong mới bật lại."],
  ],
});
