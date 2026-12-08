BK.topic({
  id: "os-file-locking",
  track: "cs",
  section: "cs-os",
  title: "File Locking: flock & fcntl",
  goal: "Dùng file lock để cron job chỉ chạy một instance và tránh bẫy của fcntl",
  needs: ["os-file-descriptors"],
  tldr: {
    t: "**File lock** (khoá file) giúp các process trên cùng máy phối hợp qua một file. `flock` khoá cả file, `fcntl` khoá dải byte. Cả hai là **advisory**: chỉ chặn process cũng xin lock.",
    why: "Kernel không chặn `read` hay `write` của process bỏ qua lock (https://man7.org/linux/man-pages/man2/flock.2.html). Lock nằm trong kernel, nên process chết thì fd bị đóng và lock tự nhả.",
  },
  story: {
    problem: "Cron chạy job mỗi 5 phút; một lần job chạy 7 phút, hai bản chồng nhau và xử lý trùng dữ liệu.",
    idea: "Job xin lock độc quyền không chờ trên một file; xin hụt thì thoát ngay.",
    tradeoff: "Lock chỉ có tác dụng trong một máy và với process chịu xin lock.",
  },
  diagrams: [
    {
      src: "content/svg/os-file-locking-cron-flock.svg",
      caption: "Lần cron thứ hai xin `flock` không chờ thì hụt và thoát, còn khi job đầu chết thì kernel đóng fd và lock tự nhả cho lần sau.",
      source: "https://man7.org/linux/man-pages/man2/flock.2.html",
    },
  ],
  table: {
    head: ["Loại lock", "Phạm vi", "Thuộc về", "Tự nhả khi"],
    rows: [
      {
        cells: ["`flock(2)`", "Cả file, shared hoặc exclusive.", "Open file description: fd từ `dup`, `fork` dùng chung lock.", "Gọi `LOCK_UN` hoặc đóng fd cuối cùng."],
        why: "Mỗi lần `open` tạo một open file description mới, nên hai lần `open` trong cùng process vẫn tranh nhau (https://man7.org/linux/man-pages/man2/flock.2.html). Chuyển shared sang exclusive không bảo đảm atomic.",
      },
      {
        cells: ["`fcntl` `F_SETLK`, `F_SETLKW`", "Dải byte; `l_len = 0` là tới cuối file.", "Process.", "Process đóng **bất kỳ** fd nào trỏ tới file."],
        why: "Con tạo bằng `fork` không thừa kế lock này, nhưng lock giữ nguyên qua `execve` (https://man7.org/linux/man-pages/man2/fcntl_locking.2.html). `F_SETLK` báo `EACCES` hoặc `EAGAIN` khi xung đột, `F_SETLKW` chờ.",
      },
      {
        cells: ["`fcntl` `F_OFD_SETLK` (Linux 3.15+)", "Dải byte như `F_SETLK`.", "Open file description.", "Đóng fd cuối cùng của open file description đó."],
        why: "OFD lock gộp ưu điểm hai loại trên: khoá dải byte mà không mất lock khi một thư viện đóng fd khác. Đổi lại, kernel không phát hiện deadlock cho OFD lock (https://man7.org/linux/man-pages/man2/fcntl_locking.2.html).",
      },
    ],
  },
  sections: [
    {
      title: "Cron job chỉ chạy một instance",
      flow: true,
      points: [
        {
          t: "**Mở lock file** bằng `O_CREAT` ở chỗ cố định như `/var/lock/report.lock`.",
          why: "File chỉ là điểm hẹn, nội dung không quan trọng. Không xoá file sau khi chạy: xoá rồi tạo lại thì hai process có thể khoá hai inode khác nhau (suy luận từ cách lock gắn với file đang mở).",
        },
        {
          t: "**Xin `LOCK_EX | LOCK_NB`**: được thì chạy, hụt thì thoát ngay.",
          why: "Có `LOCK_NB` thì `flock` trả lỗi `EWOULDBLOCK` thay vì chờ (https://man7.org/linux/man-pages/man2/flock.2.html). Không có `LOCK_NB`, các lần cron sau xếp hàng chờ và chạy dồn.",
        },
        {
          t: "**Giữ fd mở suốt job**; ghi PID vào file chỉ để người vận hành xem.",
          why: "Lock sống theo fd, không theo nội dung file. PID trong file không quyết định gì, nên PID cũ còn sót không chặn lần chạy sau.",
        },
        {
          t: "**Process thoát hoặc bị kill** thì kernel đóng fd và lock tự nhả.",
          why: "`_exit` đóng mọi fd của process (https://man7.org/linux/man-pages/man2/_exit.2.html), và `flock` nhả khi fd cuối đóng. Cách \"có file là đang chạy\" thì để lại file khi process bị `SIGKILL`, cần người dọn tay.",
        },
      ],
      table: {
        head: ["Cách dùng", "Lệnh", "Khi lock đang bị giữ"],
        rows: [
          {
            cells: ["Bọc cả lệnh trong crontab", "`flock -n /var/lock/report.lock ./report.sh`", "Thoát mã 1, không chạy lệnh."],
            why: "Mã thoát khi xin hụt chỉnh bằng `-E`, mặc định 1. `-w giây` chờ có hạn thay vì bỏ ngay (https://man7.org/linux/man-pages/man1/flock.1.html).",
          },
          {
            cells: ["Khoá một đoạn trong script", "`( flock -n 9 || exit 1; ... ) 9>/var/lock/mylockfile`", "Subshell thoát mã 1."],
            why: "Shell mở file trên fd 9 cho cả subshell, `flock` khoá fd đó; subshell kết thúc thì fd đóng và lock nhả (https://man7.org/linux/man-pages/man1/flock.1.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Advisory, không bắt buộc**: process không gọi `flock` vẫn đọc ghi file bình thường.",
          why: "Linux bỏ hẳn mandatory locking từ 5.15; trước đó nó đã là tuỳ chọn build từ 4.5 (https://man7.org/linux/man-pages/man2/fcntl_locking.2.html).",
        },
        {
          t: "**`fcntl` mất lock khi đóng fd**: một thư viện mở rồi đóng cùng file là lock của cả process biến mất.",
          why: "Lock `fcntl` gắn với cặp process và file, không với fd đã xin lock (https://man7.org/linux/man-pages/man2/fcntl_locking.2.html). Dùng `flock` hoặc OFD lock để tránh. Code bên dưới chạy thử bẫy này.",
        },
        {
          t: "**`flock` và `fcntl` độc lập**: trên Linux, hai chương trình dùng hai loại khác nhau thì không chặn nhau.",
          why: "Trên Linux hai loại lock độc lập; một số hệ như BSD lại cho chúng tương tác (https://man7.org/linux/man-pages/man2/flock.2.html). Cả nhóm process phải thống nhất một loại.",
        },
        {
          t: "**NFS và nhiều máy**: file lock chỉ đáng tin trong một host.",
          why: "Từ Linux 2.6.12, NFS client giả lập `flock` bằng lock dải byte của `fcntl` trên cả file. Khi đó hai loại lock chặn nhau, và lock exclusive cần file mở để ghi (https://man7.org/linux/man-pages/man2/flock.2.html). Job chạy trên nhiều máy cần lock qua mạng; xem Distributed Lock.",
        },
        {
          t: "**`F_SETLKW` có thể trả `EDEADLK`** khi kernel thấy hai process chờ lock của nhau.",
          why: "Kernel chỉ dò vòng chờ có giới hạn độ sâu và không dò cho OFD lock (https://man7.org/linux/man-pages/man2/fcntl_locking.2.html). Xin nhiều lock thì xin theo một thứ tự cố định; xem Concurrency & Deadlock.",
        },
      ],
    },
    {
      title: "Thử trên Linux: flock theo fd, fcntl theo process",
      code: {
        lang: "python",
        lines: [
          "import errno",
          "import fcntl",
          "import os",
          "import tempfile",
          "",
          "LOCK = os.path.join(tempfile.gettempdir(), \"report-job.lock\")",
          "",
          "def try_lock(path):",
          "    fd = os.open(path, os.O_RDWR | os.O_CREAT, 0o644)",
          "    try:",
          ["        fcntl.flock(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)", "không chờ"],
          "    except OSError as e:",
          "        os.close(fd)",
          ["        if e.errno in (errno.EAGAIN, errno.EACCES):", "flock báo EWOULDBLOCK, trên Linux bằng EAGAIN"],
          ["            return None", "instance khác đang giữ"],
          "        raise",
          "    os.ftruncate(fd, 0)",
          ["    os.write(fd, f\"{os.getpid()}\\n\".encode())", "PID chỉ để người đọc"],
          "    return fd",
          "",
          "first = try_lock(LOCK)",
          ["second = try_lock(LOCK)", "open mới = open file description khác"],
          ["print(first is not None, second is None, flush=True)", "True True"],
          ["os.close(first)", "đóng fd cuối = nhả lock"],
          "third = try_lock(LOCK)",
          ["print(third is not None, flush=True)", "True"],
          "os.close(third)",
          "",
          ["a = os.open(LOCK, os.O_RDWR)", "bẫy fcntl: lock thuộc process"],
          "fcntl.lockf(a, fcntl.LOCK_EX)",
          "b = os.open(LOCK, os.O_RDONLY)",
          ["os.close(b)", "đóng fd khác: lock qua a cũng mất"],
          "pid = os.fork()",
          "if pid == 0:",
          "    fd = os.open(LOCK, os.O_RDWR)",
          "    try:",
          "        fcntl.lockf(fd, fcntl.LOCK_EX | fcntl.LOCK_NB)",
          ["        print(\"con lấy được lock\", flush=True)", "in dòng này"],
          "    except OSError:",
          ["        print(\"con bị chặn\", flush=True)", "bỏ os.close(b) thì in dòng này"],
          "    os._exit(0)",
          "os.waitpid(pid, 0)",
          "os.close(a)",
          ["os.remove(LOCK)", "chỉ dọn bản demo; job thật không xoá lock file"],
        ],
      },
    },
  ],
  tips: [
    "Được hỏi chống chạy chồng cron: nói `flock -n` trên một máy, còn nhiều máy thì cần distributed lock có lease.",  ],
  cards: [
    ["Advisory lock nghĩa là gì?", "Kernel chỉ chặn process cũng xin lock; process không xin vẫn đọc ghi file bình thường."],
    ["Vì sao lock `fcntl` có thể mất bất ngờ?", "Nó thuộc về process; process đóng bất kỳ fd nào trỏ tới file là mọi lock trên file đó nhả."],
    ["Cron job bị kill giữa chừng thì lock `flock` ra sao?", "Kernel đóng fd của process, lock tự nhả, lần chạy sau xin được ngay."],
  ],
});
