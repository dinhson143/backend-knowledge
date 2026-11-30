BK.topic({
  id: "os-file-descriptors",
  track: "cs",
  section: "cs-os",
  title: "File Descriptor & ulimit",
  goal: "Sửa lỗi \"too many open files\" và hiểu socket cũng là fd",
  needs: ["os-process-lifecycle"],
  tldr: {
    t: "**File descriptor** (fd) là số nguyên trỏ tới một file đang mở trong kernel. File, socket, pipe, epoll đều là fd. Hết hạn mức `RLIMIT_NOFILE` thì `open`, `accept` báo `EMFILE`.",
    why: "Mỗi kết nối tốn ít nhất một fd, nên server nhiều kết nối chạm hạn mức trước khi hết RAM (https://man7.org/linux/man-pages/man2/accept.2.html).",
  },
  story: {
    problem: "Server chạy ổn vài ngày rồi log đầy `Too many open files`, kết nối mới bị từ chối.",
    idea: "Đếm fd trong `/proc/<pid>/fd`, tìm loại fd tăng mãi, đóng đúng chỗ rồi mới nâng hạn mức.",
    tradeoff: "Nâng `ulimit` chỉ hoãn lỗi nếu code rò fd; hạn mức cao còn làm `select()` hỏng.",
  },
  diagrams: [
    {
      src: "content/svg/os-file-descriptors-layers.svg",
      caption: "dup() và fork() tạo fd mới trỏ chung một open file description nên chung offset, còn open() lần nữa tạo description riêng trên cùng inode.",
      source: "https://man7.org/linux/man-pages/man2/open.2.html",
    },
  ],
  table: {
    head: ["Tầng", "Thứ gì", "Hỏng thì báo"],
    rows: [
      {
        cells: ["File descriptor", "Số nguyên riêng của từng process", "Không trực tiếp"],
        why: "`open()` luôn trả số nhỏ nhất chưa dùng (https://man7.org/linux/man-pages/man2/open.2.html). Vì vậy fd 0, 1, 2 là stdin, stdout, stderr.",
      },
      {
        cells: ["Open file description", "Mục trong kernel giữ offset, cờ trạng thái", "Không trực tiếp"],
        why: "Fd chỉ là tham chiếu tới mục này. `dup()` hay `fork()` tạo fd mới trỏ chung mục, nên chung offset (https://man7.org/linux/man-pages/man2/dup.2.html).",
      },
      {
        cells: ["Hạn mức process `RLIMIT_NOFILE`", "Soft limit kernel áp, hard limit làm trần", "`EMFILE`"],
        why: "Giá trị là số fd lớn nhất cộng một; `open`, `pipe`, `dup` vượt nó đều trả `EMFILE` (https://man7.org/linux/man-pages/man2/getrlimit.2.html).",
      },
      {
        cells: ["Hạn mức hệ thống `fs.file-max`", "Tổng file mở của mọi process", "`ENFILE`"],
        why: "`/proc/sys/fs/file-nr` cho biết đang cấp bao nhiêu (https://man7.org/linux/man-pages/man5/proc_sys_fs.5.html).",
      },
    ],
  },
  points: [
    {
      t: "**Socket là fd.** `socket()` và `accept()` trả fd; 10.000 kết nối là 10.000 fd, cộng file log, pipe, epoll.",
      why: "`accept()` cần một fd mới, nên process đã chạm hạn mức không nhận thêm kết nối được (https://man7.org/linux/man-pages/man2/socket.2.html).",
    },
    {
      t: "**Soft limit** là mức kernel áp; **hard limit** là trần mà process thường được nâng soft tới.",
      why: "Nâng hard cần `CAP_SYS_RESOURCE` và không vượt `fs.nr_open`, mặc định 1048576 (https://man7.org/linux/man-pages/man5/proc_sys_fs.5.html). Process thường chỉ hạ hard, không nâng lại được.",
    },
    {
      t: "**systemd** đặt hard limit mặc định 524288 và cảnh báo nâng soft quá 1024.",
      why: "`select()` không xử lý được fd từ 1024 trở lên (https://www.freedesktop.org/software/systemd/man/latest/systemd.exec.html). App dùng epoll thì tự nâng soft lúc khởi động.",
    },
    {
      t: "**Rò fd** thường do quên đóng fd ở một nhánh chạy.",
      why: "Ba chỗ hay quên: response HTTP không đọc hết, file mở trong vòng lặp, kết nối lỗi không vào nhánh đóng. Dùng `with`, `try-with-resources`, `defer f.Close()` để mọi nhánh đều đóng, kể cả khi có lỗi.",
    },
    {
      t: "**Đếm theo loại**: `ls -l /proc/<pid>/fd` hiện `socket:[inode]`, `pipe:[inode]`, `anon_inode:[eventpoll]` hoặc đường dẫn file.",
      why: "Loại nào tăng mãi theo thời gian là chỗ rò (https://man7.org/linux/man-pages/man5/proc_pid_fd.5.html).",
    },
    {
      t: "**`O_CLOEXEC`** đóng fd khi `exec`, để process con không giữ socket của cha.",
      why: "Đặt cờ ngay lúc `open` tránh race giữa `fork`/`exec` và lời gọi `fcntl` riêng trong chương trình nhiều thread (https://man7.org/linux/man-pages/man2/open.2.html).",
    },
    {
      t: "**Không gọi lại `close()` khi nó lỗi**, vì Linux đã giải phóng số fd.",
      why: "Thread khác có thể vừa nhận lại đúng số đó từ `open()`, nên gọi lại `close()` sẽ đóng nhầm file của thread ấy. Lỗi của `close()` chỉ cho biết ghi dở, không cho biết fd còn mở (https://man7.org/linux/man-pages/man2/close.2.html).",
    },
  ],
  sections: [
    {
      title: "Chẩn đoán \"too many open files\"",
      code: {
        lang: "bash",
        lines: [
          ["ulimit -Sn; ulimit -Hn", "soft và hard limit của shell hiện tại"],
          ["ls /proc/1234/fd | wc -l", "số fd process 1234 đang giữ"],
          ["ls -l /proc/1234/fd | awk '{print $NF}' | sed 's/:.*//' | sort | uniq -c", "đếm theo loại: socket, pipe, file"],
          ["cat /proc/sys/fs/file-nr", "đã cấp, còn trống, trần toàn hệ thống"],
          "",
          "# unit systemd: nâng hạn mức cho service",
          "[Service]",
          "LimitNOFILE=65536",
        ],
      },
    },
  ],
  tips: [
    "Gặp `EMFILE`, nói theo thứ tự: đếm fd, tìm loại rò, sửa chỗ quên đóng, sau cùng mới nâng `LimitNOFILE`.",
    "Câu \"máy chịu được bao nhiêu kết nối\" luôn có một trần là số fd của process.",
  ],
  cards: [
    ["`EMFILE` và `ENFILE` khác gì?", "`EMFILE`: process chạm `RLIMIT_NOFILE`. `ENFILE`: cả hệ thống chạm `fs.file-max`."],
    ["Vì sao `fork()` xong, cha và con đọc chung một file lại ảnh hưởng nhau?", "Fd của hai bên trỏ chung một open file description, nên chung offset."],
    ["Vì sao không nâng soft limit lên thật cao cho mọi app?", "App còn dùng `select()` hỏng với fd từ 1024; và nâng limit che mất lỗi rò fd."],
  ],
});
