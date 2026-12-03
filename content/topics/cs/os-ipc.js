BK.topic({
  id: "os-ipc",
  track: "cs",
  section: "cs-os",
  title: "IPC: pipe, socket, shared memory",
  goal: "Chọn pipe, Unix socket hay shared memory cho hai process",
  needs: ["thr-thread-vs-process"],
  tldr: {
    t: "**IPC** (giao tiếp giữa các process): process không chung bộ nhớ. Pipe cho luồng byte một chiều, Unix socket cho client-server cùng máy, **shared memory** nhanh nhất, tự đồng bộ.",
    why: "Pipe và socket chép dữ liệu qua kernel. Shared memory map cùng một vùng nhớ vào nhiều process, nên phải tự lock, thường bằng semaphore (https://man7.org/linux/man-pages/man7/shm_overview.7.html).",
  },
  story: {
    problem: "Tách worker Python sang process riêng, giờ mỗi ảnh 50 MB phải pickle qua `multiprocessing.Queue`, serialize tốn hơn xử lý.",
    idea: "Lệnh nhỏ đi qua pipe hoặc socket; khối dữ liệu lớn đặt trong shared memory, chỉ gửi tên vùng nhớ.",
    tradeoff: "Shared memory không có lock sẵn và phải tự dọn; sai là race condition giữa process hoặc rò bộ nhớ.",
  },
  diagrams: [
    {
      src: "content/svg/os-ipc-copy-vs-shared.svg",
      caption: "Pipe và socket chép dữ liệu vào rồi ra khỏi buffer của kernel, còn shared memory map cùng một đối tượng /dev/shm vào cả hai process nên không chép nhưng phải tự lock và tự dọn.",
      source: "https://man7.org/linux/man-pages/man7/shm_overview.7.html",
    },
  ],
  table: {
    head: ["Cách", "Hướng và phạm vi", "Hợp với", "Lưu ý"],
    rows: [
      {
        cells: ["Pipe (`|`, `os.pipe`)", "Một chiều, process cha con", "Nối stdout sang stdin", "Buffer đầy thì bên ghi chặn"],
        why: "Từ Linux 2.6.11 pipe chứa 16 trang (65.536 byte với trang 4 KiB); `F_SETPIPE_SZ` nâng được tới `pipe-max-size`, mặc định 1 MiB (https://man7.org/linux/man-pages/man7/pipe.7.html).",
      },
      {
        cells: ["FIFO (named pipe)", "Một chiều, process bất kỳ có quyền", "Hai process không cha con", "Có tên trong filesystem"],
        why: "Tạo bằng `mkfifo`, mở bằng `open` như file, còn lại hành xử như pipe (https://man7.org/linux/man-pages/man7/pipe.7.html).",
      },
      {
        cells: ["Unix domain socket", "Hai chiều, nhiều client", "Daemon cục bộ, sidecar", "Gửi được fd và danh tính"],
        why: "Hỗ trợ `SOCK_STREAM`, `SOCK_DGRAM`, `SOCK_SEQPACKET`; `SCM_RIGHTS` chuyển fd, `SCM_CREDENTIALS` cho biết PID, UID bên kia (https://man7.org/linux/man-pages/man7/unix.7.html).",
      },
      {
        cells: ["Shared memory", "Hai chiều, nhiều process", "Khối dữ liệu lớn, cần nhanh", "Không chép, tự đồng bộ"],
        why: "`shm_open` rồi `ftruncate`, `mmap`; Linux đặt đối tượng trong tmpfs `/dev/shm` (https://man7.org/linux/man-pages/man7/shm_overview.7.html).",
      },
    ],
  },
  points: [
    {
      t: "**EOF và SIGPIPE**: mọi đầu ghi đã đóng thì bên đọc nhận EOF; hết đầu đọc thì bên ghi nhận `SIGPIPE`, hoặc `EPIPE`.",
      why: "Sau `fork`, process nào quên đóng đầu ghi không dùng thì bên đọc không bao giờ thấy EOF (https://man7.org/linux/man-pages/man7/pipe.7.html).",
    },
    {
      t: "**Ghi dưới `PIPE_BUF` là atomic**: nhiều process cùng ghi một pipe không xen byte nếu mỗi lần ghi nhỏ hơn 4.096 byte trên Linux.",
      why: "POSIX chỉ bắt tối thiểu 512 byte. Ghi lớn hơn thì dữ liệu của các bên có thể xen nhau.",
    },
    {
      t: "**Pipe, stream socket mất ranh giới**: message liền nhau trong byte stream, nên tự đóng khung bằng độ dài đứng trước hoặc ký tự xuống dòng.",
      why: "`SOCK_DGRAM` và `SOCK_SEQPACKET` của Unix socket giữ ranh giới message (https://man7.org/linux/man-pages/man7/unix.7.html).",
    },
    {
      t: "**Phân quyền Unix socket**: Linux đòi quyền ghi trên file socket mới cho `connect`, nhưng chương trình portable không nên dựa vào đó.",
      why: "Một số hệ thống, như BSD cũ, bỏ qua quyền trên file socket. Muốn biết chắc ai đang gọi thì đọc `SCM_CREDENTIALS` do kernel điền (https://man7.org/linux/man-pages/man7/unix.7.html).",
    },
    {
      t: "**Shared memory phải dọn**: vùng nhớ sống tới khi `shm_unlink` hoặc tắt máy, kể cả khi mọi process đã thoát.",
      why: "Python: mỗi handle gọi `close()`, cả hệ thống gọi `unlink()` đúng một lần (https://docs.python.org/3/library/multiprocessing.shared_memory.html).",
    },
    {
      t: "**Shared memory cần đồng bộ**: PostgreSQL cho các backend process trao đổi qua shared memory và semaphore.",
      why: "Không có lock thì hai process ghi cùng vùng là race condition như giữa thread (https://www.postgresql.org/docs/current/connect-estab.html).",
    },
    {
      t: "**`multiprocessing.Queue` và `Pipe` pickle mọi object**: tiện cho message nhỏ, tốn với dữ liệu lớn.",
      why: "Pickle rất lớn (khoảng 32 MiB trở lên, tuỳ OS) có thể ném `ValueError` (https://docs.python.org/3/library/multiprocessing.html).",
    },
  ],
  sections: [
    {
      title: "Ví dụ: pipe và shared memory bằng stdlib Python (chạy cả trên Windows)",
      code: {
        lang: "python",
        lines: [
          "import os",
          "from multiprocessing import shared_memory",
          "",
          ["r, w = os.pipe()", "Hai fd: đầu đọc, đầu ghi."],
          "os.write(w, b\"job-42\\n\")",
          ["os.close(w)", "Đóng đầu ghi thì bên đọc mới thấy EOF."],
          "print(os.read(r, 1024))",
          ["print(os.read(r, 1024))", "In `b''`: EOF."],
          "os.close(r)",
          "",
          "shm = shared_memory.SharedMemory(create=True, size=16)",
          "shm.buf[:5] = b\"howdy\"",
          ["other = shared_memory.SharedMemory(name=shm.name)", "Process khác chỉ cần biết tên vùng nhớ."],
          ["print(bytes(other.buf[:5]))", "Đọc thấy `b'howdy'`, không chép qua kernel."],
          "other.close()",
          "shm.close()",
          ["shm.unlink()", "Gọi đúng một lần để giải phóng."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi chọn IPC nào: nói theo ba trục, một chiều hay hai chiều, cùng máy hay khác máy, dữ liệu nhỏ hay lớn.",
    "Unix socket dùng cùng socket API với TCP; tách process sang máy khác thì mất `SCM_RIGHTS`, `SCM_CREDENTIALS` và quyền file.",
  ],
  cards: [
    ["Vì sao bên đọc pipe không bao giờ thấy EOF?", "Còn process giữ đầu ghi mở, thường do quên đóng sau `fork`."],
    ["Unix socket làm được gì mà pipe không làm được?", "Hai chiều, nhiều client, chuyển fd bằng `SCM_RIGHTS`, biết PID và UID bên gọi."],
    ["Shared memory nhanh vì sao, trả giá gì?", "Không chép qua kernel; đổi lại phải tự lock và tự `unlink` khi xong."],
  ],
});
