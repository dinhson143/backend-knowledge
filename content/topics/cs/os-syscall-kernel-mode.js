// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6, Windows.
BK.topic({
  id: "os-syscall-kernel-mode",
  track: "cs",
  section: "cs-os",
  title: "System Call & Kernel Mode",
  goal: "Giải thích vì sao syscall đắt hơn gọi hàm thường",
  needs: ["os-process-lifecycle"],
  tldr: {
    t: "**System call** (lời gọi hệ thống) là cửa duy nhất để app nhờ kernel làm việc cần đặc quyền, như đọc file. CPU phải vào **kernel mode** rồi quay lại, nên đắt hơn gọi hàm.",
    why: "Code user mode không được chạm phần cứng hay bộ nhớ kernel. Syscall là giao diện nền giữa app và kernel Linux (https://man7.org/linux/man-pages/man2/syscalls.2.html).",
  },
  story: {
    problem: "Ghi log từng byte bằng `write()` không buffer: CPU bận, phần lớn thời gian nằm ở `sy` chứ không phải code app.",
    idea: "Gom nhiều thao tác nhỏ thành ít syscall lớn: buffer, batch, hoặc dùng vDSO cho thao tác đọc giờ.",
    tradeoff: "Buffer giữ dữ liệu trong RAM của process, crash trước khi flush là mất phần chưa ghi.",
  },
  diagrams: [
    {
      src: "content/svg/os-syscall-kernel-mode-boundary.svg",
      caption: "read() đi qua ranh giới user/kernel theo năm bước từ wrapper glibc tới lúc quay về, còn clock_gettime qua vDSO chỉ đọc vùng nhớ kernel ghi sẵn trong process.",
      source: "https://man7.org/linux/man-pages/man7/vdso.7.html",
    },
  ],
  sections: [
    {
      title: "Một syscall đi qua năm bước",
      intro: "Ví dụ `read()`: đi từ wrapper trong user mode vào kernel, làm việc, rồi quay về cùng task.",
      as: "flow",
      flow: true,
      table: {
        head: ["Bước", "Chuyện gì xảy ra", "Ai làm"],
        rows: [
          {
            cells: ["Gọi wrapper", "Wrapper glibc chép tham số vào thanh ghi.", "Thư viện C, ở user mode."],
            why: "Wrapper rất mỏng: chỉ chép tham số vào đúng thanh ghi rồi gọi kernel (https://man7.org/linux/man-pages/man2/syscalls.2.html).",
          },
          {
            cells: ["Vào kernel", "Chạy lệnh `syscall` (x86-64) hoặc `svc #0` (arm64).", "CPU chuyển sang kernel mode."],
            why: "Số hiệu syscall nằm ở `eax` trên x86-64 và `w8` trên arm64 (https://man7.org/linux/man-pages/man2/syscall.2.html).",
          },
          {
            cells: ["Đổi ngữ cảnh CPU", "Đổi sang kernel stack và lưu thanh ghi của app.", "Mã entry của kernel."],
            why: "Trên x86-64, `swapgs` đổi thanh ghi GS sang dữ liệu của kernel; chỉ dùng khi đi từ user mode vào kernel mode và lúc quay về (https://docs.kernel.org/arch/x86/entry_64.html).",
          },
          {
            cells: ["Làm việc", "Kiểm tra quyền và fd, rồi chép dữ liệu qua ranh giới.", "Kernel."],
            why: "Kernel không tin con trỏ của app, nên phải kiểm tra từng con trỏ và chép dữ liệu qua ranh giới thay vì truy cập thẳng.",
          },
          {
            cells: ["Quay về", "Trả kết quả; nếu lỗi thì trả -1 và ghi `errno`.", "Kernel rồi wrapper."],
            why: "Kernel trả số âm khi lỗi; wrapper đổi thành số dương, ghi vào `errno` và trả -1 (https://man7.org/linux/man-pages/man2/syscalls.2.html).",
          },
        ],
      },
    },
    {
      title: "Vì sao đắt và cách giảm",
      points: [
        {
          t: "**Đắt hơn gọi hàm**: syscall đổi đặc quyền, đổi stack, lưu thanh ghi và kiểm tra tham số.",
          why: "Gọi hàm thường chỉ nhảy tới một địa chỉ. vdso(7) ghi rõ syscall có thể chậm, và syscall gọi dày có thể chiếm phần lớn thời gian chạy (https://man7.org/linux/man-pages/man7/vdso.7.html).",
        },
        {
          t: "**Bản vá bảo mật đắt thêm**: page table isolation đổi CR3 ở mỗi lần vào và ra kernel.",
          why: "Mỗi lần đổi cỡ trăm cycle. Máy không có PCID thì mỗi lần ghi CR3 xoá toàn bộ TLB (https://docs.kernel.org/arch/x86/pti.html).",
        },
        {
          t: "**vDSO** cho `clock_gettime`, `gettimeofday`, `time`, `getcpu` chạy như hàm thường, không vào kernel.",
          why: "Kernel đặt dữ liệu thời gian vào vùng nhớ process đọc được, nên đọc giờ chỉ là vài lần đọc RAM (https://man7.org/linux/man-pages/man7/vdso.7.html).",
        },
        {
          t: "**Buffer giảm số syscall**: I/O có buffer của Python đọc ghi theo khối lớn, kể cả khi app ghi từng byte.",
          why: "Kích thước buffer mặc định lấy theo `blksize` của file nếu có (https://docs.python.org/3/library/io.html).",
        },
        {
          t: "**io_uring gom nhiều I/O**: app ghi yêu cầu vào ring buffer chung, kernel đọc ra và trả kết quả qua ring khác.",
          why: "Mỗi mục trong submission queue tương đương một syscall nhưng không phải vào kernel từng lần (https://man7.org/linux/man-pages/man7/io_uring.7.html). Cách nhẹ hơn: `writev` ghi nhiều buffer, `sendmmsg` gửi nhiều message trong một lời gọi.",
        },
        {
          t: "**Đếm syscall bằng `strace -c -f -p <pid>`**: ra số lần gọi, thời gian và số lỗi từng syscall.",
          why: "Thêm `-T` để ghi thời gian mỗi lời gọi. Process bị trace chạy chậm hơn, nên đừng để strace chạy lâu trên production (https://man7.org/linux/man-pages/man1/strace.1.html).",
        },
      ],
    },
    {
      title: "Đo: ghi từng byte có và không có buffer",
      points: [
        "`buffering=0` thì mỗi `f.write(b\"x\")` là một syscall; mặc định thì Python gom vào buffer rồi ghi một lần.",
      ],
      code: {
        lang: "python",
        lines: [
          "import os, tempfile, time",
          "",
          "path = os.path.join(tempfile.mkdtemp(), \"x.bin\")",
          "N = 100_000",
          "",
          "def run(buffering):",
          "    start = time.perf_counter()",
          "    with open(path, \"wb\", buffering=buffering) as f:",
          ["        for _ in range(N):", "100.000 lần ghi 1 byte"],
          "            f.write(b\"x\")",
          "    return time.perf_counter() - start",
          "",
          ["print(f\"buffering=0 : {run(0):.3f}s\")", "mỗi byte một syscall"],
          ["print(f\"buffering=-1: {run(-1):.3f}s\")", "buffer mặc định, nhanh hơn nhiều lần"],
        ],
      },
    },
  ],
  tips: [
    "Phân biệt **mode switch** (vào kernel rồi về cùng task) với **context switch** (đổi sang task khác). Xem Context Switch.",
  ],
  cards: [
    ["App user mode làm sao đọc được file?", "Gọi syscall `read()`: CPU chuyển sang kernel mode, kernel đọc giúp, chép dữ liệu vào buffer của app rồi quay về."],
    ["Vì sao `clock_gettime` gần như miễn phí?", "Nó chạy qua vDSO: kernel để dữ liệu thời gian trong vùng nhớ process đọc được, không cần vào kernel."],
    ["Syscall lỗi báo thế nào?", "Kernel trả số âm; wrapper glibc ghi số lỗi vào `errno` và trả -1."],
  ],
});
