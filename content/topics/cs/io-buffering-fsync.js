BK.topic({
  id: "io-buffering-fsync",
  track: "cs",
  section: "cs-os",
  title: "Buffer, Flush & fsync",
  goal: "Biết dữ liệu \"đã ghi\" thật sự nằm ở đâu và fsync tốn gì",
  needs: ["os-file-descriptors"],
  tldr: {
    t: "Dữ liệu \"đã ghi\" đi qua 3 chặng: buffer của thư viện, page cache, rồi mới tới đĩa. `flush()` đẩy chặng 1 xuống kernel; chỉ **`fsync()`** chờ tới đĩa.",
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
    {
      src: "content/svg/io-buffering-fsync-atomic-write.svg",
      caption: "Ghi file tạm, fsync, rename đè rồi fsync thư mục: mất điện ở bước nào cũng chỉ thấy file cũ hoặc file mới, bỏ fsync file tạm thì có thể thấy file rỗng.",
      source: "https://man7.org/linux/man-pages/man2/fsync.2.html",
    },
  ],
  sections: [
    {
      title: "Dữ liệu đi qua ba chặng",
      intro: "Một lần ghi đi từ buffer thư viện xuống page cache rồi tới đĩa; mỗi chặng cần một lời gọi riêng để đẩy xuống.",
      as: "flow",
      flow: true,
      table: {
        head: ["Chặng", "Nằm ở", "Đẩy xuống bằng", "Mất khi"],
        rows: [
          {
            cells: ["Buffer thư viện", "RAM của process.", "`flush()`, đóng file hoặc buffer đầy.", "Process chết."],
            why: "`BufferedWriter` chỉ ghi xuống khi buffer không đủ chỗ, khi `flush()` hoặc khi đóng (https://docs.python.org/3/library/io.html).",
          },
          {
            cells: ["Page cache", "RAM của kernel.", "`fsync()`, hoặc kernel tự ghi sau.", "Mất điện hoặc kernel panic."],
            why: "Process chết không sao vì kernel vẫn giữ dữ liệu và ghi tiếp. Máy chết thì phần chưa ghi xuống đĩa mất hết.",
          },
          {
            cells: ["Đĩa", "SSD hoặc HDD.", "Không cần, dữ liệu đã bền.", "Hỏng phần cứng."],
            why: "`fsync()` đẩy cả cache của ổ đĩa nếu ổ có (https://man7.org/linux/man-pages/man2/fsync.2.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi ghi file",
      points: [
        {
          t: "**`close()` không phải `fsync()`**: đóng file thành công vẫn không bảo đảm dữ liệu đã lên đĩa.",
          why: "Đóng file chỉ giải phóng fd; kernel vẫn giữ dữ liệu trong page cache và ghi sau. Cần bền thì phải gọi `fsync()` trước khi đóng (https://man7.org/linux/man-pages/man2/close.2.html).",
        },
        {
          t: "**Python**: gọi `f.flush()` rồi `os.fsync(f.fileno())`.",
          why: "`os.fsync` chỉ thấy dữ liệu đã nằm ở kernel. Thiếu `flush()` thì byte còn trong buffer của Python và `fsync` không đẩy được (https://docs.python.org/3/library/os.html).",
        },
        {
          t: "**`fdatasync()`** rẻ hơn `fsync()` vì bỏ qua metadata không cần để đọc lại.",
          why: "Metadata như mtime bị bỏ qua, nhưng kích thước file đổi thì vẫn ghi. PostgreSQL dùng `fdatasync` làm `wal_sync_method` mặc định trên Linux (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
        },
        {
          t: "**File mới cần `fsync` cả thư mục** chứa nó, không chỉ `fsync` file.",
          why: "Tên file là mục nằm trong thư mục, nên `fsync` file không đảm bảo tên file đã lên đĩa. Thiếu bước này, file tạo mới có thể biến mất sau khi mất điện (https://man7.org/linux/man-pages/man2/fsync.2.html). Xem File System & Journaling.",
        },
        {
          t: "**Lỗi ghi có thể tới muộn**: `EIO` báo ở `write()`, `fsync()` hoặc `close()` sau đó.",
          why: "Từ Linux 4.13, lỗi write-back được báo ở lần `fsync` tiếp theo, nên luôn kiểm tra giá trị trả về của `fsync` (https://man7.org/linux/man-pages/man2/write.2.html).",
        },
        {
          t: "**Group commit** gom nhiều lần ghi vào một `fsync`.",
          why: "Chi phí `fsync` là chờ đĩa; chia cho nhiều giao dịch thì mỗi giao dịch rẻ đi. Redis `appendfsync always` gom các lệnh song song vào một `fsync` (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/).",
        },
      ],
    },
    {
      title: "Database chọn mức bền thế nào",
      table: {
        head: ["Cấu hình", "Khi nào `fsync`", "Mất tối đa"],
        rows: [
          {
            cells: ["Redis `appendfsync always`", "Mỗi lô lệnh ghi.", "Gần như không mất gì."],
            why: "Rất chậm nhưng rất an toàn theo tài liệu Redis.",
          },
          {
            cells: ["Redis `appendfsync everysec` (mặc định)", "Mỗi giây, ở thread nền.", "Khoảng 1 giây dữ liệu."],
          },
          {
            cells: ["Redis `appendfsync no`", "Để kernel quyết định.", "Thường khoảng 30 giây."],
            why: "Linux thường ghi xuống mỗi 30 giây, tuỳ cấu hình kernel (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/).",
          },
          {
            cells: ["PostgreSQL `synchronous_commit = off`", "WAL writer ghi sau.", "3 × `wal_writer_delay`."],
            why: "Mất vài commit gần nhất nhưng không hỏng dữ liệu. Tắt `fsync` thì có thể hỏng không cứu được (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
          },
        ],
      },
    },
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
