BK.topic({
  id: "os-core-dump",
  track: "cs",
  section: "cs-os",
  title: "Core Dump & Debug Crash",
  goal: "Bật core dump, tìm file core và đọc backtrace bằng gdb sau khi process crash",
  needs: ["os-signals-shutdown", "os-memory-layout"],
  tldr: {
    t: "**Core dump** là ảnh bộ nhớ của process lúc chết vì signal như `SIGSEGV`, `SIGABRT`. Kernel ghi theo `/proc/sys/kernel/core_pattern`; mở bằng gdb rồi gõ `bt` để thấy stack lúc chết.",
    why: "Signal có hành động mặc định Core sẽ kết thúc process và dump core (https://man7.org/linux/man-pages/man7/signal.7.html). Điều kiện ghi, tên file và cách pipe sang chương trình nằm trong core(5) (https://man7.org/linux/man-pages/man5/core.5.html).",
  },
  story: {
    problem: "Worker có native extension chết lúc 3 giờ sáng, log chỉ có `Segmentation fault` và không tái hiện được.",
    idea: "Bật core dump để giữ bộ nhớ lúc chết, sáng hôm sau mở bằng gdb xem stack từng thread.",
    tradeoff: "File core có thể lớn gần bằng bộ nhớ process và chứa mọi secret trong RAM, nên cần giới hạn dung lượng và quyền đọc.",
  },
  diagrams: [
    {
      src: "content/svg/os-core-dump-path.svg",
      caption: "Process chết vì signal Core, kernel kiểm điều kiện rồi theo `core_pattern` ghi file hoặc chuyển cho systemd-coredump, sau đó gdb cần đúng binary để in backtrace.",
      source: "https://man7.org/linux/man-pages/man5/core.5.html",
    },
  ],
  sections: [
    {
      title: "Từ crash tới backtrace",
      flow: true,
      points: [
        {
          t: "**Process nhận signal Core** — `SIGSEGV`, `SIGABRT`, `SIGBUS`, `SIGFPE`, `SIGILL`, `SIGQUIT` là hay gặp nhất.",
          why: "signal(7) còn liệt kê `SIGSYS`, `SIGTRAP`, `SIGXCPU`, `SIGXFSZ` có hành động Core; `SIGIOT` và `SIGUNUSED` chỉ là tên khác của `SIGABRT` và `SIGSYS` (https://man7.org/linux/man-pages/man7/signal.7.html). Python `os.abort()` gửi `SIGABRT` cho chính process (https://docs.python.org/3/library/os.html#os.abort).",
        },
        {
          t: "**Kernel kiểm tra điều kiện** — `RLIMIT_CORE` bằng 0, thiếu quyền ghi hay đĩa đầy thì không có core.",
          why: "core(5) liệt kê thêm: thư mục không tồn tại, binary không đọc được, chương trình set-user-ID của user khác, kernel build không có `CONFIG_COREDUMP` (https://man7.org/linux/man-pages/man5/core.5.html). `RLIMIT_CORE` bị bỏ qua khi `core_pattern` là pipe.",
        },
        {
          t: "**Kernel đọc `core_pattern`** — giá trị là đường dẫn file, hoặc `|chương trình` nhận core qua stdin.",
          why: "Mặc định file tên `core`; mẫu dùng `%p` (PID), `%e` (tên lệnh), `%t` (epoch), `%s` (số signal), tên tối đa 128 byte. Chương trình sau `|` chạy với quyền root trong namespace gốc, không phải namespace của process chết (https://man7.org/linux/man-pages/man5/core.5.html).",
        },
        {
          t: "**systemd-coredump lưu core** — trên máy dùng systemd, core vào `/var/lib/systemd/coredump/` và journal.",
          why: "systemd cài `/usr/lib/sysctl.d/50-coredump.conf` để đặt `kernel.core_pattern`. Journal giữ cả backtrace nếu lấy được; file core cũ bị systemd-tmpfiles xoá sau vài ngày. Core chỉ được xử lý khi `RLIMIT_CORE` đủ lớn (https://man7.org/linux/man-pages/man8/systemd-coredump.8.html).",
        },
        {
          t: "**Mở bằng gdb, đọc `bt`** — `coredumpctl debug` hoặc `gdb <binary> <core>`, rồi xem stack mọi thread.",
          why: "`coredumpctl debug` mở debugger trên core khớp gần nhất, mặc định là gdb, có từ systemd 239 (https://man7.org/linux/man-pages/man1/coredumpctl.1.html). Core thường chỉ chứa một phần bộ nhớ; gdb đọc symbol và phần còn lại từ file binary (https://sourceware.org/gdb/current/onlinedocs/gdb.html/Files.html). Suy ra binary phải đúng bản đã chạy.",
        },
      ],
    },
    {
      title: "Lệnh và file cần biết",
      table: {
        head: ["Mục", "Làm gì"],
        rows: [
          {
            cells: ["`ulimit -c unlimited`", "Nâng `RLIMIT_CORE` cho shell hiện tại và mọi process con."],
            why: "`RLIMIT_CORE` bằng 0 thì không tạo core, khác 0 thì core lớn hơn bị cắt (https://man7.org/linux/man-pages/man2/getrlimit.2.html). Process thường chỉ nâng soft limit tới hard limit. Hạn mức được kế thừa qua `fork` và giữ qua `execve`.",
          },
          {
            cells: ["`LimitCORE=` trong unit systemd", "Hạn mức core cho service do systemd chạy, thay cho `ulimit` trong shell."],
            why: "Service do systemd khởi động không đi qua shell của bạn, nên `ulimit` gõ tay không áp dụng. systemd-coredump(8) chỉ tới `LimitCORE=` trong systemd.exec(5) (https://man7.org/linux/man-pages/man8/systemd-coredump.8.html).",
          },
          {
            cells: ["`/proc/sys/kernel/core_pattern`", "Tên file hoặc chương trình nhận core, áp cho mọi process."],
            why: "Đường dẫn file hiểu theo thiết lập của process chết. Pipe handler hiểu đường dẫn theo mount namespace gốc (https://man7.org/linux/man-pages/man5/core.5.html).",
          },
          {
            cells: ["`/proc/<pid>/coredump_filter`", "Bitmask chọn loại vùng nhớ được ghi vào core."],
            why: "Mặc định bật bit 0, 1, 4, 5, hiện dạng hex là `33`: anonymous private, anonymous shared, ELF header, private huge page. Vùng map từ file không được dump mặc định (https://man7.org/linux/man-pages/man5/core.5.html).",
          },
          {
            cells: ["`coredumpctl list`, `info`, `debug`", "Liệt kê core đã lưu, xem chi tiết, mở debugger."],
            why: "`dump -o FILE` xuất core ra file để chép đi máy khác; `--debugger=` chọn debugger khác gdb (https://man7.org/linux/man-pages/man1/coredumpctl.1.html).",
          },
          {
            cells: ["`/etc/systemd/coredump.conf`", "`Storage=none` và `ProcessSizeMax=0` tắt phần xử lý tốn tài nguyên."],
            why: "Mỗi lần dump, một instance mới đọc lại file này, nên sửa xong có hiệu lực từ core kế tiếp (https://man7.org/linux/man-pages/man8/systemd-coredump.8.html).",
          },
        ],
      },
    },
    {
      title: "gdb: ba lệnh đầu tiên",
      table: {
        head: ["Lệnh", "Cho thấy"],
        rows: [
          {
            cells: ["`bt`", "Stack của thread hiện tại, frame 0 là chỗ chết."],
            why: "Backtrace tóm tắt chương trình đi tới đây thế nào, mỗi dòng một frame. `bt 10` chỉ in 10 frame trong cùng (https://sourceware.org/gdb/current/onlinedocs/gdb.html/Backtrace.html).",
          },
          {
            cells: ["`bt -full`", "Stack kèm giá trị biến cục bộ từng frame."],
            why: "`bt full` là cách viết cũ, tương đương `-full` (https://sourceware.org/gdb/current/onlinedocs/gdb.html/Backtrace.html).",
          },
          {
            cells: ["`thread apply all bt`", "Stack của mọi thread, cần cho deadlock và process nhiều thread."],
            why: "Mặc định `bt` chỉ in thread hiện tại; docs gdb dùng `thread apply all backtrace` để in mọi thread, và `bt` là alias của `backtrace` (https://sourceware.org/gdb/current/onlinedocs/gdb.html/Backtrace.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Core chứa secret**: token, khoá, dữ liệu user trong RAM nằm nguyên trong file core.",
          why: "Core là ảnh bộ nhớ process lúc chết (https://man7.org/linux/man-pages/man5/core.5.html). Giới hạn quyền đọc thư mục core, đặt `Storage=none` trên máy giữ dữ liệu nhạy cảm, và không đính core vào ticket công khai.",
        },
        {
          t: "**Container không tự có core**: `core_pattern` của host quyết định, pipe handler chạy ngoài container.",
          why: "`core_pattern` áp cho mọi process trên host, và chương trình nhận core qua pipe (sau dấu `|`) chạy trong namespace gốc của host, không trong container (https://man7.org/linux/man-pages/man5/core.5.html). Suy ra muốn lấy core từ pod thì phải cấu hình `core_pattern` và handler trên node.",
        },
        {
          t: "**Go và Python có cách riêng**: Go cần `GOTRACEBACK=crash`, Python bật `faulthandler` để có traceback.",
          why: "`GOTRACEBACK=crash` giống `system` nhưng trên Unix gửi `SIGABRT` để tạo core (https://pkg.go.dev/runtime). `faulthandler` in traceback Python khi gặp `SIGSEGV`, `SIGFPE`, `SIGABRT`, `SIGBUS`, `SIGILL`; bật bằng `PYTHONFAULTHANDLER` hoặc `-X faulthandler` (https://docs.python.org/3/library/faulthandler.html).",
        },
        {
          t: "**Đĩa đầy vì core**: process crash lặp lại trong vòng restart có thể ghi hàng loạt file lớn.",
          why: "Đặt `RLIMIT_CORE` hay `ProcessSizeMax` có giới hạn và theo dõi thư mục core. Đĩa đầy thì core(5) nói kernel không ghi core nữa (https://man7.org/linux/man-pages/man5/core.5.html), nên mất luôn bằng chứng.",
        },
      ],
    },
    {
      title: "Thử trên Linux: tạo core rồi đọc backtrace",
      code: {
        lang: "bash",
        lines: [
          ["ulimit -c unlimited", "chỉ có tác dụng cho shell này và process con"],
          ["cat /proc/sys/kernel/core_pattern", "bắt đầu bằng | là pipe sang chương trình"],
          ["python3 -c 'import os; os.abort()'", "SIGABRT, shell in \"Aborted (core dumped)\""],
          ["coredumpctl list python3", "máy có systemd-coredump"],
          ["coredumpctl debug python3", "mở gdb trên core mới nhất"],
          ["# (gdb) thread apply all bt", "stack mọi thread"],
        ],
      },
    },
  ],
  tips: [
    "Được hỏi debug crash không tái hiện được: nói bật core dump, lấy bằng `coredumpctl`, mở gdb với đúng binary, đọc `thread apply all bt`.",
  ],
  cards: [
    ["Vì sao process crash mà không có file core?", "Thường do `RLIMIT_CORE` bằng 0, hoặc `core_pattern` pipe sang systemd-coredump nên core nằm trong `/var/lib/systemd/coredump/`."],
    ["Vì sao core dump là rủi ro bảo mật?", "Core là ảnh bộ nhớ process, chứa token, khoá và dữ liệu user đang ở trong RAM."],
    ["Lệnh gdb nào xem stack mọi thread?", "`thread apply all bt`; `bt` chỉ in thread hiện tại."],
  ],
});
