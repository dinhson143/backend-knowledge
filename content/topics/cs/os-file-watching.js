BK.topic({
  id: "os-file-watching",
  track: "cs",
  section: "cs-os",
  title: "File Watching: inotify & fanotify",
  goal: "Theo dõi thay đổi file bằng inotify mà không mất sự kiện khi rename hay hết watch",
  needs: ["os-file-descriptors", "os-filesystem"],
  tldr: {
    t: "**inotify** báo sự kiện file qua một fd: tạo, ghi xong, đổi tên, xoá. Watch gắn với **inode** và không đệ quy, nên hay watch thư mục cha rồi lọc theo tên.",
    why: "inotify(7) ghi rõ theo dõi dựa trên inode, và theo dõi thư mục không đệ quy (https://man7.org/linux/man-pages/man7/inotify.7.html). Hết hạn mức watch thì `inotify_add_watch` báo `ENOSPC` (https://man7.org/linux/man-pages/man2/inotify_add_watch.2.html).",
  },
  story: {
    problem: "Service reload config khi file đổi; sau lần sửa đầu bằng editor, nó không bao giờ reload nữa.",
    idea: "Watch thư mục chứa file, phản ứng với `IN_CLOSE_WRITE` và `IN_MOVED_TO` đúng tên file.",
    tradeoff: "Sự kiện có thể gộp hoặc mất khi tràn queue, nên vẫn phải đọc lại file và quét lại thư mục.",
  },
  diagrams: [
    {
      src: "content/svg/os-file-watching-atomic-save.svg",
      caption: "Sau một lần atomic save, watch gắn inode cũ nhận `IN_DELETE_SELF` rồi bị gỡ, còn watch thư mục vẫn thấy `IN_MOVED_TO` ở mọi lần lưu.",
      source: "https://man7.org/linux/man-pages/man7/inotify.7.html",
    },
  ],
  table: {
    head: ["Sự kiện", "Nghĩa", "Dùng khi"],
    rows: [
      {
        cells: ["`IN_CLOSE_WRITE`", "File mở để ghi vừa được đóng.", "Biết bên ghi đã xong, đọc file an toàn."],
        why: "`IN_MODIFY` báo từng lần ghi nên có thể tới khi file còn dở. Đợi đóng file thì bên ghi kiểu `open`, `write`, `close` đã ghi xong (https://man7.org/linux/man-pages/man7/inotify.7.html).",
      },
      {
        cells: ["`IN_MOVED_FROM`, `IN_MOVED_TO`", "Một tên rời khỏi hoặc đi vào thư mục được watch.", "Bắt file được rename vào chỗ, như atomic save."],
        why: "Hai sự kiện nối với nhau bằng `cookie`, nhưng cặp này không được chèn vào queue một cách nguyên tử. Đối tượng rename ra ngoài thư mục được watch thì không có `IN_MOVED_TO` (https://man7.org/linux/man-pages/man7/inotify.7.html).",
      },
      {
        cells: ["`IN_DELETE_SELF`, `IN_MOVE_SELF`", "Chính đối tượng được watch bị xoá hoặc đổi tên.", "Biết watch sắp chết, cần watch lại."],
        why: "Sau khi đối tượng bị xoá, kernel tự gỡ watch và gửi `IN_IGNORED`. `mv` sang filesystem khác là chép rồi xoá, nên cũng ra `IN_DELETE_SELF` (https://man7.org/linux/man-pages/man7/inotify.7.html).",
      },
      {
        cells: ["`IN_Q_OVERFLOW`", "Queue tràn, một số sự kiện đã mất.", "Quét lại toàn bộ thư mục đang theo dõi."],
        why: "Sự kiện vượt `max_queued_events` bị bỏ, nhưng `IN_Q_OVERFLOW` luôn được sinh ra (https://man7.org/linux/man-pages/man7/inotify.7.html).",
      },
    ],
  },
  sections: [
    {
      title: "Atomic save làm watch theo file chết",
      flow: true,
      points: [
        {
          t: "**Ghi file tạm** — công cụ ghi nội dung mới vào `app.conf.tmp` cùng thư mục.",
          why: "Ghi ra file tạm để người đọc không bao giờ thấy file dở; cách ghi bền khi mất điện: xem Buffer, Flush & fsync.",
        },
        {
          t: "**`rename` đè file cũ** — tên `app.conf` giờ trỏ tới inode mới.",
          why: "`rename` thay `newpath` đã tồn tại một cách nguyên tử (https://man7.org/linux/man-pages/man2/rename.2.html). File mới là một inode khác, nên watch hay fd đang gắn với inode cũ không tự chuyển sang file mới. Giới hạn cùng mount của `rename`: xem File System & Journaling.",
        },
        {
          t: "**Watch cũ nhận `IN_DELETE_SELF`** — inode cũ mất tên cuối cùng, kernel gỡ watch kèm `IN_IGNORED`.",
          why: "Watch gắn với inode, không với tên (https://man7.org/linux/man-pages/man7/inotify.7.html). Đoạn Python cuối topic chạy trên Linux in đúng `DELETE_SELF` rồi `IGNORED` cho watch file.",
        },
        {
          t: "**Lần sửa sau im lặng** — không còn sự kiện, app tưởng file không đổi nữa.",
          why: "Cách sửa: watch thư mục và lọc theo tên, hoặc khi nhận `IN_IGNORED` thì gọi lại `inotify_add_watch` trên đường dẫn. Watch thư mục thấy `IN_MOVED_TO app.conf` ở mọi lần thay.",
        },
      ],
    },
    {
      title: "Giới hạn trong `/proc/sys/fs/inotify`",
      intro: "Ba hạn mức tính theo real user ID hoặc theo instance; đọc bằng `cat` trước khi chỉnh bằng `sysctl`.",
      table: {
        head: ["File", "Giới hạn", "Chạm trần thì"],
        rows: [
          {
            cells: ["`max_user_watches`", "Số watch mỗi real user ID.", "`inotify_add_watch` báo `ENOSPC`."],
            why: "Mỗi thư mục con cần một watch riêng, nên IDE, bundler và log agent theo dõi cây lớn hay chạm trần này (https://man7.org/linux/man-pages/man7/inotify.7.html). `ENOSPC` ở đây không phải đĩa đầy (https://man7.org/linux/man-pages/man2/inotify_add_watch.2.html).",
          },
          {
            cells: ["`max_user_instances`", "Số inotify instance mỗi real user ID.", "Tạo instance mới thất bại."],
            why: "Mỗi instance là một fd từ `inotify_init`; nhiều process của cùng user chia chung trần này (https://man7.org/linux/man-pages/man7/inotify.7.html).",
          },
          {
            cells: ["`max_queued_events`", "Số sự kiện chờ đọc trong một instance.", "Bỏ sự kiện, sinh `IN_Q_OVERFLOW`."],
            why: "Giá trị được chốt lúc gọi `inotify_init` (https://man7.org/linux/man-pages/man7/inotify.7.html). Đọc sự kiện chậm hơn tốc độ thay đổi file thì sớm muộn sẽ tràn.",
          },
        ],
      },
    },
    {
      title: "inotify không thấy gì",
      points: [
        {
          t: "**Không đệ quy**: thư mục con mới cần watch riêng và có thể đã chứa file trước khi kịp watch.",
          why: "inotify(7) khuyên quét thư mục con mới ngay sau khi thêm watch để không sót file đã tạo trước đó (https://man7.org/linux/man-pages/man7/inotify.7.html).",
        },
        {
          t: "**Không đếm được số lần đổi**: sự kiện giống nhau liên tiếp chưa đọc có thể gộp thành một.",
          why: "Kernel gộp sự kiện trùng wd, mask, cookie và tên để tiết kiệm bộ nhớ (https://man7.org/linux/man-pages/man7/inotify.7.html). Nhận sự kiện thì đọc lại trạng thái file, đừng cộng dồn.",
        },
        {
          t: "**Có chỗ phải poll**: thay đổi từ máy khác, ghi qua `mmap`, file trong `/proc` và `/sys`.",
          why: "inotify chỉ thấy thao tác đi qua kernel của máy này. Pseudo-filesystem như `/proc`, `/sys` không theo dõi được; thay đổi từ client khác trên network filesystem và ghi qua `mmap`, `msync` không được báo (https://man7.org/linux/man-pages/man7/inotify.7.html).",
        },
        {
          t: "**ConfigMap mount vào pod đổi trễ**; mount bằng `subPath` hay đọc qua biến môi trường thì không đổi.",
          why: "Độ trễ tối đa là chu kỳ sync của kubelet cộng độ trễ cache. Container dùng ConfigMap qua `subPath` không nhận cập nhật, biến môi trường cần restart pod (https://kubernetes.io/docs/concepts/configuration/configmap/).",
        },
      ],
    },
    {
      title: "inotify hay fanotify",
      table: {
        head: ["Tiêu chí", "inotify", "fanotify"],
        rows: [
          {
            cells: ["Phạm vi", "Từng file hoặc thư mục, không đệ quy.", "Cả mount hoặc cả filesystem."],
            why: "fanotify theo dõi được cả cây thư mục của một mount mà không có race (https://man7.org/linux/man-pages/man7/fanotify.7.html).",
          },
          {
            cells: ["Quyền", "User thường.", "`CAP_SYS_ADMIN`; user thường từ Linux 5.13 với nhiều hạn chế."],
            why: "User không đặc quyền chỉ mark được inode, không mark mount hay filesystem, phải dùng file handle và không nhận permission event (https://man7.org/linux/man-pages/man2/fanotify_init.2.html).",
          },
          {
            cells: ["Chặn truy cập", "Không, chỉ báo sau khi xảy ra.", "Có: `FAN_OPEN_PERM`, `FAN_ACCESS_PERM` chờ listener cho phép."],
            why: "Listener phải ghi phản hồi cho phép hoặc từ chối; dùng cho quét virus và hierarchical storage (https://man7.org/linux/man-pages/man7/fanotify.7.html).",
          },
          {
            cells: ["Tạo, xoá, đổi tên", "Có sẵn.", "Từ Linux 5.1, cần group định danh bằng file handle."],
            why: "`FAN_CREATE`, `FAN_DELETE`, `FAN_MOVE` đòi group khởi tạo với `FAN_REPORT_FID` (https://man7.org/linux/man-pages/man2/fanotify_init.2.html). Mặc định sự kiện fanotify mang theo fd mở sẵn của file.",
          },
        ],
      },
    },
    {
      title: "Thử trên Linux: watch file và watch thư mục khi atomic save",
      code: {
        lang: "python",
        lines: [
          ["import ctypes, os, struct, tempfile", "chỉ stdlib, gọi thẳng libc"],
          "",
          "libc = ctypes.CDLL(\"libc.so.6\", use_errno=True)",
          ["IN_MODIFY, IN_CLOSE_WRITE = 0x002, 0x008", "hằng số từ <sys/inotify.h>"],
          "IN_MOVED_TO, IN_DELETE_SELF, IN_IGNORED = 0x080, 0x400, 0x8000",
          "",
          "def read_events(fd):",
          ["    buf = os.read(fd, 4096)", "một lần đọc trả nhiều struct inotify_event"],
          "    i = 0",
          "    while i < len(buf):",
          ["        wd, mask, cookie, n = struct.unpack_from(\"iIII\", buf, i)", "16 byte đầu, rồi n byte tên"],
          "        name = buf[i + 16:i + 16 + n].rstrip(b\"\\0\").decode()",
          "        yield wd, mask, name",
          "        i += 16 + n",
          "",
          "d = tempfile.mkdtemp()",
          "path = os.path.join(d, \"app.conf\")",
          "with open(path, \"w\") as f:",
          "    f.write(\"v1\")",
          "",
          "fd = libc.inotify_init1(os.O_NONBLOCK)",
          ["w_file = libc.inotify_add_watch(fd, path.encode(), IN_MODIFY | IN_DELETE_SELF)", "watch theo file: gắn inode cũ"],
          ["w_dir = libc.inotify_add_watch(fd, d.encode(), IN_CLOSE_WRITE | IN_MOVED_TO)", "watch thư mục cha"],
          "",
          "tmp = path + \".tmp\"",
          "with open(tmp, \"w\") as f:",
          "    f.write(\"v2\")",
          ["os.replace(tmp, path)", "atomic save: rename đè"],
          "",
          "for wd, mask, name in read_events(fd):",
          "    who = \"file\" if wd == w_file else \"dir\"",
          "    flags = [k for k, v in [(\"CLOSE_WRITE\", IN_CLOSE_WRITE), (\"MOVED_TO\", IN_MOVED_TO),",
          "             (\"DELETE_SELF\", IN_DELETE_SELF), (\"IGNORED\", IN_IGNORED)] if mask & v]",
          "    print(who, flags, name)",
          ["# dir ['CLOSE_WRITE'] app.conf.tmp", "kết quả trên Linux 6.x"],
          ["# dir ['MOVED_TO'] app.conf", "thư mục thấy file mới"],
          ["# file ['DELETE_SELF']", "watch file chết theo inode cũ"],
          "# file ['IGNORED']",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi hot reload config: watch thư mục, lọc theo tên với `IN_CLOSE_WRITE` và `IN_MOVED_TO`, đọc lại cả file, có poll dự phòng.",
  ],
  cards: [
    ["Vì sao watch theo file hỏng sau khi editor lưu?", "Công cụ lưu kiểu atomic save ghi file tạm rồi `rename` đè; watch gắn inode cũ nên nhận `IN_DELETE_SELF` rồi bị gỡ."],
    ["`inotify_add_watch` báo `ENOSPC` nghĩa là gì?", "Hết hạn mức `max_user_watches` của user, không phải đĩa đầy."],
    ["Khi nào cần fanotify thay inotify?", "Khi cần theo dõi cả mount hoặc filesystem, hoặc chặn truy cập bằng permission event như phần mềm quét virus."],
  ],
});
