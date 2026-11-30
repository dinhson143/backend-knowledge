// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6, Windows.
BK.topic({
  id: "os-syscall-kernel-mode",
  track: "cs",
  section: "cs-os",
  title: "System Call & Kernel Mode",
  goal: "Giải thích vì sao syscall đắt hơn gọi hàm thường",
  needs: ["os-process-lifecycle"],
  tldr: {
    t: "**System call** (lời gọi hệ thống) là cửa duy nhất để app nhờ kernel đọc file. CPU phải vào **kernel mode** rồi quay lại, nên đắt hơn gọi hàm.",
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
  table: {
    head: ["Bước", "Chuyện gì xảy ra", "Ai làm"],
    rows: [
      {
        cells: ["1. Gọi wrapper", "Wrapper glibc chép tham số vào thanh ghi", "Thư viện C, user mode"],
        why: "Wrapper thường rất mỏng: chép tham số vào đúng thanh ghi rồi gọi kernel (https://man7.org/linux/man-pages/man2/syscalls.2.html).",
      },
      {
        cells: ["2. Vào kernel", "Lệnh `syscall` (x86-64), `svc #0` (arm64)", "CPU chuyển sang kernel mode"],
        why: "Số hiệu syscall nằm ở `eax` trên x86-64, `w8` trên arm64 (https://man7.org/linux/man-pages/man2/syscall.2.html).",
      },
      {
        cells: ["3. Đổi ngữ cảnh CPU", "`swapgs`, đổi sang kernel stack, lưu thanh ghi", "Mã entry của kernel"],
        why: "`swapgs` chỉ dùng khi đi từ user mode vào kernel mode và lúc quay về (https://docs.kernel.org/arch/x86/entry_64.html).",
      },
      {
        cells: ["4. Làm việc", "Kiểm tra quyền, fd, chép dữ liệu", "Kernel"],
        why: "Kernel không tin con trỏ của app nên phải kiểm tra và chép dữ liệu qua ranh giới.",
      },
      {
        cells: ["5. Quay về", "Trả kết quả; lỗi thì `errno` và -1", "Kernel rồi wrapper"],
        why: "Kernel trả số âm khi lỗi; wrapper đổi thành dương, ghi vào `errno` và trả -1 (https://man7.org/linux/man-pages/man2/syscalls.2.html).",
      },
    ],
  },
  points: [
    {
      t: "**Vì sao đắt hơn gọi hàm**: gọi hàm chỉ nhảy địa chỉ; syscall đổi đặc quyền, đổi stack, lưu thanh ghi, kiểm tra tham số.",
      why: "vdso(7) ghi rõ syscall có thể chậm, và syscall gọi dày có thể chiếm phần lớn thời gian chạy (https://man7.org/linux/man-pages/man7/vdso.7.html).",
    },
    {
      t: "**Bản vá bảo mật làm đắt thêm**: page table isolation đổi CR3 ở mỗi lần vào và ra kernel, mỗi lần cỡ trăm cycle.",
      why: "Máy không có PCID thì mỗi lần ghi CR3 xoá toàn bộ TLB (https://docs.kernel.org/arch/x86/pti.html).",
    },
    {
      t: "**vDSO**: `clock_gettime`, `gettimeofday`, `time`, `getcpu` chạy như hàm thường, không vào kernel.",
      why: "Kernel đặt dữ liệu thời gian vào vùng nhớ process đọc được, nên đọc giờ chỉ là vài lần đọc RAM (https://man7.org/linux/man-pages/man7/vdso.7.html).",
    },
    {
      t: "**Syscall không phải context switch**: xong việc thì về **cùng task**; chỉ khi phải chờ (I/O, lock) mới chuyển task khác.",
      why: "Chi tiết ở `os-context-switch`.",
    },
    {
      t: "**Buffer giảm số syscall**: I/O có buffer của Python đọc ghi theo khối lớn, kể cả khi app ghi từng byte.",
      why: "Kích thước buffer mặc định lấy theo `blksize` của file nếu được (https://docs.python.org/3/library/io.html).",
    },
    {
      t: "**Đếm syscall bằng `strace -c -f -p <pid>`**: số lần gọi, thời gian, số lỗi theo từng syscall. `-T` ghi thời gian mỗi lời gọi.",
      why: "Process bị trace chạy chậm hơn, nên đừng để strace chạy lâu trên production (https://man7.org/linux/man-pages/man1/strace.1.html).",
    },
  ],
  sections: [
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
    "Hỏi vì sao syscall chậm: nói đổi mode, đổi stack, kiểm tra tham số, rồi cách giảm là buffer và batch.",
    "Phân biệt **mode switch** (vào kernel rồi về) với **context switch** (đổi sang task khác).",
  ],
  cards: [
    ["App user mode làm sao đọc được file?", "Gọi syscall `read()`: CPU chuyển sang kernel mode, kernel đọc giúp, chép dữ liệu vào buffer của app rồi quay về."],
    ["Vì sao `clock_gettime` gần như miễn phí?", "Nó chạy qua vDSO: kernel để dữ liệu thời gian trong vùng nhớ process đọc được, không cần vào kernel."],
    ["Syscall lỗi báo thế nào?", "Kernel trả số âm; wrapper glibc ghi số lỗi vào `errno` và trả -1."],
  ],
});
