BK.topic({
  id: "io-uring",
  track: "cs",
  section: "cs-os",
  title: "io_uring",
  goal: "Giải thích io_uring giảm syscall bằng hàng đợi completion",
  needs: ["io-reactor-proactor"],
  tldr: {
    t: "**io_uring** là async I/O kiểu completion của Linux: app ghi yêu cầu (SQE) vào submission queue, kernel trả kết quả (CQE) vào completion queue. Một lời gọi gửi được cả lô.",
    why: "Hai queue là ring buffer chung giữa user space và kernel, nên gửi và nhận không phải chép qua syscall. Kernel đặt đúng một CQE cho mỗi SQE đã gửi (https://man7.org/linux/man-pages/man7/io_uring.7.html).",
  },
  story: {
    problem: "Server epoll vẫn tốn một syscall cho mỗi `read()` và `write()`, còn đọc file thường vẫn chặn thread.",
    idea: "Xếp nhiều thao tác vào queue chung với kernel, gửi một lần, rồi đọc kết quả hoàn tất ở queue kia.",
    tradeoff: "Kết quả về không theo thứ tự, API khó hơn epoll, và Docker chặn io_uring mặc định vì bảo mật.",
  },
  diagrams: [
    {
      src: "content/svg/io-uring-sq-cq-rings.svg",
      caption: "App ghi SQE vào ring chung, một io_uring_enter giao cả lô, kernel trả CQE không theo thứ tự và app khớp bằng user_data.",
      source: "https://man7.org/linux/man-pages/man7/io_uring.7.html",
    },
  ],
  sections: [
    {
      title: "Một vòng gửi và nhận kết quả",
      intro: "Bốn bước dưới đây lặp lại suốt đời app. Chỉ bước đầu chạy một lần.",
      flow: true,
      points: [
        {
          t: "**Tạo ring** — `io_uring_setup` trả về một fd; app `mmap` hai ring và mảng SQE vào bộ nhớ của mình.",
          why: "SQ và CQ có ít nhất `entries` phần tử và dùng chung với kernel, nên không phải chép dữ liệu khi gửi hay nhận (https://man7.org/linux/man-pages/man2/io_uring_setup.2.html). Từ kernel 5.4, cờ `IORING_FEAT_SINGLE_MMAP` giảm số lần `mmap` từ ba xuống hai.",
        },
        {
          t: "**Điền SQE** — mỗi SQE mô tả một thao tác: opcode, fd, buffer, độ dài và `user_data` do app tự đặt.",
          why: "Một SQE tương đương một syscall: đọc, ghi file, `accept` hay `send` trên socket. App thêm SQE vào tail của SQ, kernel lấy từ head (https://man7.org/linux/man-pages/man7/io_uring.7.html). Buffer của thao tác đọc ghi phải còn sống tới khi có CQE.",
        },
        {
          t: "**Gửi cả lô** — một `io_uring_enter` giao mọi SQE đang chờ, và có thể chờ luôn đủ `min_complete` kết quả.",
          why: "Với `read()` thường, mỗi request tốn ít nhất một syscall. io_uring gom nhiều SQE vào một lời gọi; cờ `IORING_ENTER_GETEVENTS` cho cùng lời gọi đó chờ kết quả (https://man7.org/linux/man-pages/man7/io_uring.7.html).",
        },
        {
          t: "**Đọc CQE** — app lấy CQE ở head của CQ, khớp với yêu cầu bằng `user_data`, đọc kết quả ở `res`.",
          why: "`res` là giá trị syscall tương đương sẽ trả, hoặc `-errno` khi lỗi, nên không có `errno` toàn cục (https://man7.org/linux/man-pages/man7/io_uring.7.html).",
        },
      ],
    },
    {
      title: "epoll hay io_uring",
      table: {
        head: ["Tiêu chí", "epoll (readiness)", "io_uring (completion)"],
        rows: [
          ["Kernel báo gì", "fd **sẵn sàng**, app tự gọi `read()`", "Thao tác **đã xong**, kèm số byte hoặc lỗi"],
          {
            cells: ["Syscall cho một lô I/O", "`epoll_wait` rồi mỗi fd một `read()`", "Một `io_uring_enter` cho cả lô, hoặc không lời gọi nào với SQPOLL"],
            why: "Cả cơ chế batch lẫn SQPOLL đều nhằm bớt syscall, thứ đắt hơn trên phần cứng còn bản vá Spectre và Meltdown (https://man7.org/linux/man-pages/man7/io_uring.7.html).",
          },
          {
            cells: ["File thường", "Không đăng ký được: `epoll_ctl` trả `EPERM`", "Đọc ghi file qua cùng queue với socket"],
            why: "epoll chỉ nhận fd hỗ trợ poll (https://man7.org/linux/man-pages/man2/epoll_ctl.2.html). io_uring có opcode cho đọc ghi file, `accept`, `send`, `recv` (https://man7.org/linux/man-pages/man2/io_uring_enter.2.html).",
          },
          ["Thứ tự kết quả", "App tự đọc theo thứ tự nó gọi", "Không đảm bảo; khớp bằng `user_data`"],
          ["Nền tảng", "Linux; BSD và macOS có kqueue", "Chỉ Linux; Windows có IOCP cùng kiểu completion"],
        ],
      },
    },
    {
      title: "Điều cần biết khi dùng",
      points: [
        {
          t: "**Kết quả về không theo thứ tự.** Cần thứ tự trong một lô thì nối SQE bằng `IOSQE_IO_LINK`.",
          why: "Kernel thử SQE theo thứ tự ring nhưng không hứa thứ tự chạy hay hoàn tất. Trên một TCP socket, chỉ nên có một `send` và một `recv` đang chạy cùng lúc (https://man7.org/linux/man-pages/man7/io_uring.7.html).",
        },
        {
          t: "**SQPOLL**: kernel thread tự quét SQ, nên app gửi và nhận kết quả mà không cần syscall nào.",
          why: "Thread ngủ sau `sq_thread_idle` mili giây không có việc; khi đó app phải gọi `io_uring_enter` với `IORING_ENTER_SQ_WAKEUP`. man page khuyên đo theo từng app, vì đây không phải cờ \"tự nhanh hơn\". Từ 5.13 không cần quyền đặc biệt (https://man7.org/linux/man-pages/man2/io_uring_setup.2.html).",
        },
        {
          t: "**Đăng ký trước buffer và file** bằng `io_uring_register` để bớt việc kernel làm ở mỗi thao tác.",
          why: "Buffer đăng ký bị khoá trong RAM, tính vào `RLIMIT_MEMLOCK`, tối đa 1 GiB mỗi buffer, dùng qua `IORING_OP_READ_FIXED`. File đăng ký dùng qua cờ `IOSQE_FIXED_FILE` và chỉ số trong mảng (https://man7.org/linux/man-pages/man2/io_uring_register.2.html).",
        },
        {
          t: "**CQ đầy là backpressure**: app phải đọc CQE kịp, nếu không kernel giữ CQE tràn hoặc từ chối gửi thêm.",
          why: "Có cờ `IORING_FEAT_NODROP` (từ 5.5), kernel giữ CQE tràn trong bộ nhớ riêng. Kernel cũ hơn trả `-EBUSY` khi gửi thêm mà không đẩy được CQE tràn vào ring (https://man7.org/linux/man-pages/man2/io_uring_setup.2.html).",
        },
        {
          t: "**Docker chặn io_uring mặc định**: profile seccomp mặc định chặn `io_uring_setup`, `io_uring_enter`, `io_uring_register`.",
          why: "Docker ghi lý do là lỗ hổng có thể dùng để thoát container (https://docs.docker.com/engine/security/seccomp/). App chạy trong container cần đường lùi về epoll hoặc thread pool.",
        },
        {
          t: "**Admin có thể tắt hẳn** bằng sysctl `kernel.io_uring_disabled`: 0 là bật, 1 chặn process không đặc quyền, 2 chặn mọi process.",
          why: "Mức 1 vẫn cho process có `CAP_SYS_ADMIN` hoặc thuộc `io_uring_group`. Khi bị chặn, `io_uring_setup()` trả `-EPERM`; instance đã tạo vẫn dùng được. Tài liệu kernel nêu mục đích là thu nhỏ bề mặt tấn công (https://docs.kernel.org/admin-guide/sysctl/kernel.html).",
        },
        {
          t: "**Ít khi gọi syscall thô.** liburing bọc việc dựng ring và logic SQPOLL trong `io_uring_submit`.",
          why: "glibc không có wrapper cho các syscall io_uring, và ring cần memory barrier để hai bên thấy đúng head, tail (https://man7.org/linux/man-pages/man7/io_uring.7.html). `io_uring_submit` tự biết khi nào phải gọi `io_uring_enter` (https://man7.org/linux/man-pages/man2/io_uring_setup.2.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi io_uring khác epoll gì: nói **readiness với completion**, rồi **gửi cả lô** trong một syscall và đọc được file thường.",
    "Đề xuất io_uring thì nói luôn đường lùi về epoll, vì Docker chặn nó mặc định và admin có thể tắt bằng sysctl.",
  ],
  cards: [
    ["Vì sao io_uring bớt được syscall?", "SQ và CQ là ring chung với kernel: app xếp nhiều SQE rồi gửi bằng một `io_uring_enter`, hoặc không gọi gì khi bật SQPOLL."],
    ["Làm sao biết CQE nào thuộc yêu cầu nào?", "Đặt `user_data` trong SQE; kernel trả lại nguyên giá trị đó trong CQE, vì kết quả về không theo thứ tự."],
    ["Vì sao app dùng io_uring vẫn cần đường lùi?", "Profile seccomp mặc định của Docker chặn syscall io_uring, và admin có thể tắt bằng `kernel.io_uring_disabled`."],
  ],
});
