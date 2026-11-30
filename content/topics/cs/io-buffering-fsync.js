BK.topic({
  id: "io-buffering-fsync",
  track: "cs",
  section: "cs-os",
  title: "Buffer, Flush & fsync",
  goal: "Biết dữ liệu \"đã ghi\" thật sự nằm ở đâu và fsync tốn gì",
  needs: ["os-file-descriptors"],
  tldr: {
    t: "Dữ liệu \"đã ghi\" đi qua 3 chặng: **buffer của thư viện**, **page cache**, rồi mới tới đĩa. `flush()` đẩy chặng 1 xuống kernel; chỉ **`fsync()`** chờ tới đĩa.",
    why: "`write()` trả về thành công không hứa dữ liệu đã nằm trên đĩa (https://man7.org/linux/man-pages/man2/write.2.html). Mất điện lúc dữ liệu còn trong RAM là mất.",
  },
  story: {
    problem: "Service ghi xong file cấu hình, máy mất điện, khởi động lại thấy file rỗng hoặc nửa cũ nửa mới.",
    idea: "Ghi file tạm, `fsync`, đổi tên đè file cũ, rồi `fsync` thư mục.",
    tradeoff: "Mỗi `fsync` phải chờ đĩa, nên gọi mỗi lần ghi làm throughput rơi mạnh.",
  },
  diagrams: [
    {
      src: "content/svg/io-buffering-fsync-layers.svg",
      caption: "flush() chỉ đẩy buffer thư viện xuống page cache, fsync() mới chờ dữ liệu xuống đĩa; process chết mất chặng đầu, mất điện mất cả hai chặng RAM.",
      source: "https://man7.org/linux/man-pages/man2/fsync.2.html",
    },
  ],
  table: {
    head: ["Chặng", "Nằm ở", "Đẩy xuống bằng", "Mất khi"],
    rows: [
      {
        cells: ["Buffer thư viện", "RAM của process", "`flush()`, đóng file, buffer đầy", "Process chết"],
        why: "`BufferedWriter` chỉ ghi xuống khi buffer không đủ chỗ, khi `flush()`, khi đóng (https://docs.python.org/3/library/io.html).",
      },
      {
        cells: ["Page cache", "RAM của kernel", "`fsync()`, kernel tự ghi sau", "Mất điện, kernel panic"],
        why: "Process chết không sao vì kernel vẫn giữ dữ liệu. Máy chết thì mất.",
      },
      {
        cells: ["Đĩa", "SSD, HDD", "Đã bền", "Hỏng phần cứng"],
        why: "`fsync()` đẩy cả cache của ổ đĩa nếu có (https://man7.org/linux/man-pages/man2/fsync.2.html).",
      },
    ],
  },
  points: [
    {
      t: "**`close()` không phải `fsync()`.** Đóng file thành công vẫn không bảo đảm dữ liệu đã lên đĩa.",
      why: "Kernel giữ dữ liệu trong cache và ghi sau (https://man7.org/linux/man-pages/man2/close.2.html).",
    },
    {
      t: "**Python**: `f.flush()` rồi `os.fsync(f.fileno())`. Thiếu `flush()` thì byte còn trong buffer của Python, `fsync` không thấy.",
      why: "https://docs.python.org/3/library/os.html.",
    },
    {
      t: "**`fdatasync()`** bỏ qua metadata không cần để đọc lại (như mtime) nên rẻ hơn; kích thước file đổi thì vẫn ghi.",
      why: "PostgreSQL dùng `fdatasync` làm `wal_sync_method` mặc định trên Linux (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
    },
    {
      t: "**File mới cần `fsync` cả thư mục.** `fsync` file không bảo đảm mục tên file trong thư mục đã lên đĩa.",
      why: "https://man7.org/linux/man-pages/man2/fsync.2.html. Thiếu bước này, file tạo mới có thể biến mất sau khi mất điện.",
    },
    {
      t: "**Lỗi ghi có thể tới muộn**: `EIO` báo ở `write()`, `fsync()` hoặc `close()` sau đó. Luôn kiểm tra giá trị trả về của `fsync`.",
      why: "Từ Linux 4.13, lỗi write-back được báo ở lần `fsync` tiếp theo (https://man7.org/linux/man-pages/man2/write.2.html).",
    },
    {
      t: "**Group commit**: gom nhiều lần ghi vào một `fsync`. Redis `appendfsync always` gom các lệnh song song vào một `fsync`.",
      why: "Chi phí `fsync` là chờ đĩa, chia đều cho nhiều giao dịch thì rẻ đi (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/).",
    },
  ],
  table2Title: "Database chọn mức bền thế nào",
  table2: {
    head: ["Cấu hình", "Khi nào `fsync`", "Mất tối đa"],
    rows: [
      {
        cells: ["Redis `appendfsync always`", "Mỗi lô lệnh ghi", "Gần như không"],
        why: "Rất chậm, rất an toàn theo tài liệu Redis.",
      },
      {
        cells: ["Redis `appendfsync everysec` (mặc định)", "Mỗi giây, thread nền", "1 giây dữ liệu"],
      },
      {
        cells: ["Redis `appendfsync no`", "Để kernel quyết", "Thường khoảng 30 giây"],
        why: "Linux thường ghi xuống mỗi 30 giây, tuỳ cấu hình kernel (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/).",
      },
      {
        cells: ["PostgreSQL `synchronous_commit = off`", "WAL writer ghi sau", "3 × `wal_writer_delay`"],
        why: "Mất vài commit gần nhất nhưng không hỏng dữ liệu. Tắt `fsync` thì có thể hỏng không cứu được (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
      },
    ],
  },
  sections: [
    {
      title: "Ghi file an toàn khi mất điện",
      code: {
        lang: "python",
        lines: [
          "import os",
          "",
          "def atomic_write(path, data: bytes):",
          "    tmp = path + \".tmp\"",
          "    with open(tmp, \"wb\") as f:",
          "        f.write(data)",
          ["        f.flush()", "buffer Python xuống page cache"],
          ["        os.fsync(f.fileno())", "page cache xuống đĩa"],
          ["    os.replace(tmp, path)", "đổi tên nguyên tử (POSIX)"],
          ["    if os.name == \"posix\":", "fsync thư mục là bước của POSIX"],
          "        fd = os.open(os.path.dirname(os.path.abspath(path)), os.O_RDONLY)",
          "        try:",
          ["            os.fsync(fd)", "mục tên file lên đĩa"],
          "        finally:",
          "            os.close(fd)",
          "",
          "atomic_write(\"config.json\", b'{\"v\": 2}')",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi \"ghi xong là bền chưa\": kể 3 chặng buffer, page cache, đĩa và lời gọi đẩy qua từng chặng.",
    "Nói về độ bền của DB thì nêu đánh đổi: `fsync` mỗi commit, group commit, hay chấp nhận mất 1 giây.",
  ],
  cards: [
    ["`flush()` và `fsync()` khác gì?", "`flush()` đẩy buffer của thư viện xuống kernel. `fsync()` chờ kernel ghi page cache xuống đĩa."],
    ["Vì sao ghi file mới còn phải `fsync` thư mục?", "Tên file nằm trong thư mục; `fsync` file không bảo đảm mục đó đã lên đĩa."],
    ["Redis `appendfsync everysec` có thể mất bao nhiêu dữ liệu?", "Khoảng 1 giây ghi gần nhất khi máy chết."],
  ],
});
