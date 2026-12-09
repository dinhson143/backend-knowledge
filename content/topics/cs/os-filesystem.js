BK.topic({
  id: "os-filesystem",
  track: "cs",
  section: "cs-os",
  title: "File System & Journaling",
  goal: "Giải thích inode, hard link, symlink và cách journaling cứu metadata sau crash",
  needs: ["io-buffering-fsync"],
  tldr: {
    t: "Tên file nằm trong **directory entry**, trỏ tới **inode** giữ metadata và block dữ liệu. **Journaling** ghi thay đổi metadata vào journal trước, nên sau crash chỉ cần replay journal.",
    why: "Thư mục là file ánh xạ tên sang số inode, nhiều tên có thể trỏ cùng một inode (https://docs.kernel.org/filesystems/ext4/directory.html). Sau crash, jbd2 replay tới commit record cuối và bỏ transaction chưa commit (https://docs.kernel.org/filesystems/ext4/journal.html).",
  },
  story: {
    problem: "Một thao tác như tạo file sửa nhiều block; máy chết giữa chừng thì metadata lệch nhau.",
    idea: "Gom các block metadata thành một transaction, ghi vào journal kèm commit block, rồi mới ghi vào chỗ thật.",
    tradeoff: "Mỗi thay đổi ghi hai lần, và mặc định chỉ metadata được bảo vệ, dữ liệu file thì không.",
  },
  diagrams: [
    {
      src: "content/svg/os-filesystem-inode-journal.svg",
      caption: "Hai tên trỏ cùng một inode còn symlink trỏ tới tên, và jbd2 chỉ replay transaction có commit block sau crash.",
      source: "https://docs.kernel.org/filesystems/ext4/journal.html",
    },
  ],
  table: {
    head: ["", "Hard link", "Symlink"],
    rows: [
      {
        cells: ["Là gì", "Một directory entry nữa trỏ cùng inode.", "Một file riêng chứa chuỗi đường dẫn."],
        why: "Sau `link()` không thể biết tên nào là bản gốc (https://man7.org/linux/man-pages/man2/link.2.html). Symlink trỏ tới một tên, không tới object (https://man7.org/linux/man-pages/man7/symlink.7.html).",
      },
      {
        cells: ["Xoá tên gốc", "File còn, vì link count vẫn lớn hơn 0.", "Symlink thành dangling link, mở ra báo lỗi."],
        why: "`st_nlink` đếm số hard link tới inode (https://man7.org/linux/man-pages/man7/inode.7.html). Inode và block dữ liệu chỉ được giải phóng khi link count về 0 và không còn fd nào mở file.",
      },
      {
        cells: ["Khác file system", "Không được, `link()` báo `EXDEV`.", "Được."],
        why: "Số inode chỉ duy nhất trong một file system, nên hard link không thể trỏ sang file system khác.",
      },
      {
        cells: ["Trỏ tới thư mục", "Không được, `link()` báo `EPERM`.", "Được."],
        why: "Cấm hard link tới thư mục để cây thư mục không có vòng (https://man7.org/linux/man-pages/man7/symlink.7.html).",
      },
    ],
  },
  sections: [
    {
      title: "Journal cứu metadata sau crash",
      intro: "ext4 dùng jbd2: thay đổi vào journal trước, vào chỗ thật sau; recovery chỉ đọc journal.",
      flow: true,
      points: [
        {
          t: "**Ghi transaction vào journal** — descriptor block liệt kê đích của từng block, theo sau là các block đó.",
          why: "Journal là vùng đĩa dành riêng. Revocation block đánh dấu block đã journal mà không được replay, ví dụ block metadata đã giải phóng rồi dùng lại cho dữ liệu (https://docs.kernel.org/filesystems/ext4/journal.html).",
        },
        {
          t: "**Ghi commit block** — chỉ transaction có commit block hợp lệ mới tính là xong.",
          why: "Commit block đến sau các block của transaction. Checksum không khớp thì jbd2 coi như không có commit, transaction bị bỏ khi replay. ext4 commit transaction đang chạy tối đa mỗi `commit` giây, mặc định 5 giây (https://docs.kernel.org/admin-guide/ext4.html).",
        },
        {
          t: "**Checkpoint** — ghi các block đã commit về vị trí thật trong file system.",
          why: "Checkpoint bảo đảm mọi transaction và buffer của nó đã được gửi xuống đĩa; kernel cũng checkpoint khi recovery và khi resize file system (https://docs.kernel.org/filesystems/ext4/journal.html).",
        },
        {
          t: "**Replay khi mount lại** — áp lại transaction đã commit, bỏ transaction dở dang.",
          why: "Replay tới commit record cuối nên các ghi trong một transaction là nguyên tử.",
        },
      ],
    },
    {
      title: "Chế độ `data=` của ext4",
      table: {
        head: ["Chế độ", "Ghi gì vào journal", "Sau crash"],
        rows: [
          {
            cells: ["`data=ordered` (mặc định)", "Chỉ metadata; block dữ liệu ghi xuống trước khi metadata commit.", "Metadata đúng, nội dung file gần crash có thể cũ."],
            why: "Block dữ liệu liên quan được ghi trước metadata mới, nên inode không trỏ tới block rác (https://docs.kernel.org/admin-guide/ext4.html).",
          },
          {
            cells: ["`data=writeback`", "Chỉ metadata; dữ liệu có thể xuống sau metadata.", "File ghi gần crash có thể chứa dữ liệu cũ của block."],
            why: "Không giữ thứ tự nên metadata mới có thể trỏ vào block chưa được ghi, lộ dữ liệu cũ (https://docs.kernel.org/admin-guide/ext4.html).",
          },
          {
            cells: ["`data=journal`", "Cả metadata lẫn dữ liệu.", "An toàn nhất, nhưng dữ liệu ghi hai lần."],
            why: "Tài liệu kernel ghi chế độ này đã deprecated và sẽ bị bỏ vào tháng 1/2028 (https://docs.kernel.org/admin-guide/ext4.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Journal không thay `fsync`**: transaction chưa commit thì dữ liệu vẫn mất. Xem Buffer, Flush & fsync.",
          why: "Journal bảo đảm metadata nhất quán, không bảo đảm byte vừa `write()` đã bền. Ứng dụng cần bền thì vẫn tự gọi `fsync` đúng chỗ.",
        },
        {
          t: "**`rename()` nguyên tử với process khác**: không lúc nào tên đích biến mất, nhưng chỉ trong cùng file system.",
          why: "Khác mount thì `rename()` báo `EXDEV`, kể cả cùng file system mount hai nơi (https://man7.org/linux/man-pages/man2/rename.2.html). Man page không hứa gì về crash; ext4 có `auto_da_alloc` ép dữ liệu file mới xuống trước khi commit rename (https://docs.kernel.org/admin-guide/ext4.html).",
        },
        {
          t: "**Xoá file đang mở**: inode và dung lượng còn tới khi fd cuối cùng đóng.",
          why: "`unlink()` chỉ xoá tên; file còn tồn tại tới khi fd cuối trỏ tới nó đóng (https://man7.org/linux/man-pages/man2/unlink.2.html). Xoá file log lớn mà process vẫn giữ fd thì đĩa chưa trống ra; restart process hoặc đóng fd mới trả chỗ.",
        },
        {
          t: "**Hết inode cũng là hết chỗ**: tạo file báo `ENOSPC` dù còn dung lượng; kiểm bằng `df -i`.",
          why: "`open()` báo `ENOSPC` khi thiết bị không còn chỗ cho file mới (https://man7.org/linux/man-pages/man2/open.2.html); `df -i` in số inode thay cho block (https://man7.org/linux/man-pages/man1/df.1.html). Hàng triệu file nhỏ như cache hay session file dễ chạm giới hạn này.",
        },
      ],
    },
    {
      title: "Thử trên Linux: hard link, symlink, xoá khi đang mở",
      code: {
        lang: "python",
        lines: [
          "import os, tempfile",
          "",
          "d = tempfile.mkdtemp()",
          "a, b, s = (os.path.join(d, n) for n in (\"a.txt\", \"b.txt\", \"s.txt\"))",
          "with open(a, \"w\") as f:",
          "    f.write(\"hello\")",
          "",
          ["os.link(a, b)", "hard link: tên thứ hai cho cùng inode"],
          ["os.symlink(a, s)", "symlink: file riêng chứa đường dẫn"],
          "assert os.stat(a).st_ino == os.stat(b).st_ino",
          "assert os.stat(a).st_nlink == 2",
          "assert os.lstat(s).st_ino != os.stat(a).st_ino",
          "",
          "fd = os.open(b, os.O_RDONLY)",
          "os.unlink(a)",
          ["os.unlink(b)", "link count về 0 nhưng fd còn mở"],
          ["assert os.read(fd, 5) == b\"hello\"", "inode chưa bị giải phóng"],
          "os.close(fd)",
          ["assert not os.path.exists(s)", "symlink thành dangling"],
          "assert os.path.islink(s)",
          "os.unlink(s); os.rmdir(d)",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi \"xoá file rồi mà đĩa vẫn đầy\": nói tên đã mất nhưng inode còn vì process vẫn giữ fd.",
    "Kể journaling theo bốn bước: ghi journal, commit, checkpoint, replay; rồi nói mặc định chỉ bảo vệ metadata.",
  ],
  cards: [
    ["Hard link và symlink khác gì?", "Hard link là thêm một tên cho cùng inode, không qua file system khác. Symlink là file riêng chứa đường dẫn, có thể dangling."],
    ["Sau crash, ext4 làm gì với transaction trong journal?", "Replay transaction có commit block hợp lệ, bỏ transaction chưa commit."],
    ["`data=ordered` bảo vệ những gì?", "Chỉ journal metadata, nhưng ghi block dữ liệu trước khi metadata commit nên inode không trỏ vào block rác."],
  ],
});
