BK.topic({
  id: "io-mmap-page-cache",
  track: "cs",
  section: "cs-os",
  title: "mmap & Page Cache",
  goal: "Chọn mmap hay read/write và giải thích page cache phục vụ cả hai đường thế nào",
  needs: ["os-virtual-memory", "io-buffering-fsync"],
  tldr: {
    t: "**mmap** (ánh xạ file vào bộ nhớ) gắn trang của **page cache** vào vùng địa chỉ của process: đọc file như đọc mảng. Chờ đĩa và lỗi truy cập thành page fault hoặc signal.",
    why: "`read()` chép byte từ page cache sang buffer của app; với `MAP_SHARED`, app đọc và ghi thẳng lên trang được chia sẻ, thay đổi đi xuống file (https://man7.org/linux/man-pages/man2/mmap.2.html). Cả hai đường dùng chung trang trong page cache: kernel đưa trang cho app bằng cách chép hoặc map (https://docs.kernel.org/filesystems/vfs.html).",
  },
  story: {
    problem: "Service tra ngẫu nhiên file index vài GB; mỗi lần tra là một `read()` nhỏ, tốn syscall và một lần copy.",
    idea: "Map file vào bộ nhớ, để kernel nạp trang khi bị chạm và giữ trang trong page cache.",
    tradeoff: "App mất quyền quyết định lúc nào chờ đĩa và lúc nào dữ liệu được ghi xuống.",
  },
  diagrams: [
    {
      src: "content/svg/io-mmap-page-cache-two-paths.svg",
      caption: "`read()` chép trang từ page cache sang buffer của app, còn mmap map thẳng trang đó vào vùng địa chỉ và ghi làm trang dirty.",
      source: "https://man7.org/linux/man-pages/man2/mmap.2.html",
    },
  ],
  sections: [
    {
      title: "Một trang đi qua mmap",
      flow: true,
      points: [
        {
          t: "**`mmap()`** là một syscall: tạo vùng địa chỉ gắn với file, chưa nạp trang nào.",
          why: "Sau lời gọi này, truy cập vùng nhớ không cần syscall nữa (https://man7.org/linux/man-pages/man2/mmap.2.html). Vì chưa nạp trang, `mmap` một file vài GB vẫn trả về ngay.",
        },
        {
          t: "**Chạm trang lần đầu** gây page fault; kernel nạp trang vào page cache rồi map vào vùng.",
          why: "Trang đã có trong page cache, ví dụ do `read()` trước đó, thì không phải đọc đĩa. Không có bước chép sang buffer riêng, nên tiết kiệm một bản sao so với `read()` (https://docs.kernel.org/filesystems/vfs.html).",
        },
        {
          t: "**Ghi vào vùng `MAP_SHARED`** sửa thẳng trang trong page cache; trang thành dirty.",
          why: "Process khác map cùng file thấy thay đổi ngay, vì cùng một trang (https://man7.org/linux/man-pages/man2/mmap.2.html). Dữ liệu lúc này mới nằm trong RAM, máy mất điện là mất.",
        },
        {
          t: "**Ghi xuống đĩa**: flusher thread ghi dần theo ngưỡng, còn `msync(MS_SYNC)` chờ ghi xong.",
          why: "Ngưỡng nền là `vm.dirty_background_ratio` (https://www.kernel.org/doc/html/latest/admin-guide/sysctl/vm.html). Trên Linux từ 2.6.19, `MS_ASYNC` không làm gì, nên cần bền thì phải dùng `MS_SYNC` (https://man7.org/linux/man-pages/man2/msync.2.html).",
        },
      ],
    },
    {
      title: "read() hay mmap",
      intro: "Hai đường cùng đọc từ page cache; khác ở chỗ có chép sang buffer của app và lỗi hiện ra thế nào.",
      table: {
        head: ["Tiêu chí", "`read()` và `write()`", "`mmap`"],
        rows: [
          {
            cells: ["Copy dữ liệu", "Chép giữa page cache và buffer của app.", "Không chép; app chạm thẳng trang của page cache."],
            why: "Với `MAP_SHARED`, process khác map cùng vùng thấy ngay thay đổi, và thay đổi được đưa xuống file (https://man7.org/linux/man-pages/man2/mmap.2.html).",
          },
          {
            cells: ["Syscall", "Mỗi lần đọc hoặc ghi là một syscall.", "Một syscall lúc map, sau đó chỉ là truy cập bộ nhớ."],
            why: "Syscall phải chuyển sang kernel mode rồi quay lại. Xem System Call & Kernel Mode.",
          },
          {
            cells: ["Trang chưa ở RAM", "`read()` chặn tới khi đọc xong.", "Page fault chặn thread ngay tại lệnh truy cập."],
            why: "Fault xảy ra trong một lệnh đọc biến bình thường, nên code không thấy trước chỗ nào sẽ chờ đĩa. Major fault và chi phí của nó: xem Virtual Memory & Paging.",
          },
          {
            cells: ["Ghi bền", "`fsync()` sau `write()`.", "`msync()` với `MS_SYNC` sau khi sửa vùng nhớ."],
            why: "`MS_SYNC` chờ ghi xong; `MS_ASYNC` chỉ hẹn ghi. Từ Linux 2.6.19, `MS_ASYNC` không làm gì vì kernel đã tự theo dõi dirty page (https://man7.org/linux/man-pages/man2/msync.2.html).",
          },
          {
            cells: ["Lỗi khi truy cập", "Lời gọi trả mã lỗi để app kiểm tra.", "Thành signal, ví dụ `SIGBUS` khi chạm trang ngoài cuối file."],
            why: "`SIGBUS` báo lần chạm trang nằm ngoài cuối file đã map; ghi vào vùng chỉ đọc thì nhận `SIGSEGV` (https://man7.org/linux/man-pages/man2/mmap.2.html).",
          },
        ],
      },
    },
    {
      title: "Cờ map và gợi ý cho kernel",
      table: {
        head: ["Cờ hoặc lời gọi", "Làm gì", "Dùng khi"],
        rows: [
          {
            cells: ["`MAP_SHARED`", "Ghi đi xuống file, process khác map cùng file thấy.", "Sửa file tại chỗ hoặc chia sẻ dữ liệu giữa process."],
          },
          {
            cells: ["`MAP_PRIVATE`", "Copy-on-write: ghi chỉ sửa bản riêng, file không đổi.", "Dùng nội dung file làm dữ liệu ban đầu mà không sửa file."],
            why: "Tài liệu không bảo đảm thay đổi trên file sau lúc map có hiện trong vùng private hay không (https://man7.org/linux/man-pages/man2/mmap.2.html).",
          },
          {
            cells: ["`MAP_ANONYMOUS`", "Không gắn file, trang khởi tạo bằng 0.", "Cấp vùng nhớ lớn, như glibc `malloc` cho khối lớn."],
            why: "glibc cấp khối lớn hơn `MMAP_THRESHOLD` (mặc định 128 kB) bằng private anonymous mapping (https://man7.org/linux/man-pages/man3/malloc.3.html). Xem Memory Allocator & Fragmentation.",
          },
          {
            cells: ["`MAP_POPULATE`", "Nạp sẵn page table; với file thì kích hoạt read-ahead.", "Tránh page fault rải rác trong lúc phục vụ request."],
            why: "`mmap()` không báo lỗi nếu nạp sẵn thất bại, nên đây chỉ là tối ưu (https://man7.org/linux/man-pages/man2/mmap.2.html).",
          },
          {
            cells: ["`madvise` `MADV_SEQUENTIAL`, `MADV_RANDOM`", "Báo kiểu truy cập để kernel đọc trước nhiều hoặc ít.", "Quét tuần tự cả file, hoặc tra ngẫu nhiên index."],
            why: "Các giá trị cơ bản chỉ ảnh hưởng hiệu năng, trừ `MADV_DONTNEED` có đổi ngữ nghĩa truy cập (https://man7.org/linux/man-pages/man2/madvise.2.html).",
          },
          {
            cells: ["`posix_fadvise`", "Gợi ý tương tự cho đường `read()`.", "Đọc tuần tự file lớn hoặc bỏ trang khỏi cache."],
            why: "Trên Linux, `POSIX_FADV_SEQUENTIAL` gấp đôi cửa sổ read-ahead, `POSIX_FADV_RANDOM` tắt read-ahead. `POSIX_FADV_DONTNEED` không bỏ dirty page chưa ghi (https://man7.org/linux/man-pages/man2/posix_fadvise.2.html).",
          },
        ],
      },
    },
    {
      title: "Page cache khi vận hành",
      points: [
        {
          t: "**Dirty page** (trang đã sửa, chưa ghi xuống đĩa) được flusher thread của kernel ghi dần theo ngưỡng `vm.dirty_background_ratio`.",
          why: "Ngưỡng tính theo phần trăm bộ nhớ khả dụng. `vm.dirty_expire_centisecs` quy định trang dirty bao lâu thì đủ cũ để ghi, tính bằng phần trăm giây (https://www.kernel.org/doc/html/latest/admin-guide/sysctl/vm.html).",
        },
        {
          t: "**Vượt `vm.dirty_ratio`** thì chính process đang ghi phải tự ghi dirty page xuống, nên `write()` chậm đột ngột.",
          why: "Dưới ngưỡng này, `write()` chỉ chép vào page cache rồi trả về. Chạm ngưỡng thì process ghi nhiều bị kéo vào việc writeback (https://www.kernel.org/doc/html/latest/admin-guide/sysctl/vm.html).",
        },
        {
          t: "**`drop_caches`** xoá page cache theo yêu cầu; chỉ dùng để đo benchmark lúc cache lạnh, không phải cách chữa thiếu RAM.",
          why: "Ghi 1 xoá page cache, 2 xoá slab gồm dentry và inode, 3 xoá cả hai (https://www.kernel.org/doc/html/latest/admin-guide/sysctl/vm.html). Page cache vốn tự nhả khi app cần RAM.",
        },
        {
          t: "**DBMS dùng mmap thay buffer pool** dễ gặp lỗi correctness và giới hạn hiệu năng khó thấy trước; nhiều hệ đã phải đổi lại.",
          why: "Nhóm CMU ghi nhận nhiều DBMS phổ biến ban đầu dùng mmap rồi chuyển sang tự quản lý file I/O, và kết luận mmap không thay được buffer pool (https://db.cs.cmu.edu/mmap-cidr2022/).",
        },
      ],
    },
    {
      title: "Đọc và sửa file qua mmap",
      code: {
        lang: "python",
        lines: [
          "import mmap",
          "import os",
          "",
          "path = \"events.log\"",
          "with open(path, \"wb\") as f:",
          "    f.write(b\"id=1 ok\\nid=2 error\\nid=3 ok\\n\")",
          "",
          "with open(path, \"r+b\") as f:",
          ["    with mmap.mmap(f.fileno(), 0) as mm:", "0 = map cả file; Unix mặc định MAP_SHARED"],
          ["        if hasattr(mmap, \"MADV_SEQUENTIAL\"):", "madvise chỉ có trên Unix"],
          "            mm.madvise(mmap.MADV_SEQUENTIAL)",
          ["        print(mm.find(b\"error\"))", "tìm thẳng trên trang, in 13"],
          ["        mm[0:4] = b\"ID=1\"", "ghi cùng độ dài vào page cache"],
          ["        mm.flush()", "msync MS_SYNC: chờ xuống đĩa"],
          "",
          "with open(path, \"rb\") as f:",
          ["    print(f.readline())", "b'ID=1 ok\\n'"],
          "os.remove(path)",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi mmap có nhanh hơn `read()` không: nói nó bỏ syscall và copy, nhưng page fault và lỗi truy cập khó kiểm soát.",
    "Nói về page cache thì nhắc cả hai đường `read()` và mmap cùng dùng một cache, và dirty page cần `fsync` hoặc `msync`.",
  ],
  cards: [
    ["`MAP_SHARED` và `MAP_PRIVATE` khác gì?", "`MAP_SHARED` ghi xuống file và process khác thấy. `MAP_PRIVATE` là copy-on-write, ghi chỉ sửa bản riêng."],
    ["Sửa vùng mmap xong, làm sao chắc dữ liệu đã lên đĩa?", "Gọi `msync` với `MS_SYNC`. Trên Linux, `MS_ASYNC` không chờ gì cả."],
    ["Vì sao truy cập vùng mmap có thể nhận `SIGBUS`?", "Trang được chạm nằm ngoài phần cuối của file đã map vào bộ nhớ."],
  ],
});
