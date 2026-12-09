BK.topic({
  id: "os-memory-allocator",
  track: "cs",
  section: "cs-os",
  title: "Memory Allocator & Fragmentation",
  goal: "Giải thích vì sao RSS không giảm sau khi free và chỉnh arena, allocator cho service",
  needs: ["os-memory-layout", "os-virtual-memory"],
  tldr: {
    t: "**Memory allocator** (`malloc`) xin vùng lớn từ kernel rồi chia nhỏ cho app. `free()` thường trả chỗ về allocator, không về OS, nên **RSS** (RAM process đang giữ) đứng ở mức đỉnh.",
    why: "Trang chỉ trả về OS được khi cả trang trống. Object còn sống nằm xen giữa chỗ đã free giữ trang lại (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/memory-optimization/).",
  },
  story: {
    problem: "Service xoá nửa dữ liệu trong RAM nhưng RSS không giảm, container vẫn sát memory limit.",
    idea: "Biết allocator giữ trang ở đâu, rồi chọn số arena, allocator và cách đo cho đúng.",
    tradeoff: "Ít arena thì thread tranh lock nhiều hơn; cache theo thread thì nhanh nhưng tốn thêm RAM.",
  },
  diagrams: [
    {
      src: "content/svg/os-memory-allocator-arenas.svg",
      caption: "Thread cấp phát từ arena có lock riêng, khối lớn đi mmap riêng, còn free chỉ trả chunk về free list nên chỉ trang trống trọn mới về lại OS.",
      source: "https://man7.org/linux/man-pages/man3/malloc.3.html",
    },
  ],
  sections: [
    {
      title: "Một chunk đi từ malloc tới free",
      flow: true,
      points: [
        {
          t: "**Thread** gọi `malloc(200)`; glibc cắt chunk từ arena và giữ lock của arena đó.",
          why: "Mỗi arena là vùng nhớ lớn do glibc tự quản, có mutex riêng (https://man7.org/linux/man-pages/man3/malloc.3.html). Nhờ vậy các thread dùng arena khác nhau không phải chờ nhau.",
        },
        {
          t: "**Tranh lock** làm glibc tạo thêm arena, tới trần đặt bởi `MALLOC_ARENA_MAX`.",
          why: "glibc tạo arena mới khi phát hiện tranh chấp mutex (https://man7.org/linux/man-pages/man3/malloc.3.html). Mỗi arena giữ chỗ trống riêng, nên càng nhiều arena thì RSS càng dễ phình.",
        },
        {
          t: "**Arena hết chỗ** thì xin thêm vùng lớn từ kernel bằng `brk` hoặc `mmap`.",
          why: "Kernel cấp theo trang, còn allocator chia trang thành chunk nhỏ. Nếu mỗi `malloc` đều gọi kernel thì mỗi lần cấp phát tốn một syscall.",
        },
        {
          t: "**Khối lớn** hơn `MMAP_THRESHOLD` (mặc định 128 kB) lấy bằng `mmap` riêng; `free` là `munmap`.",
          why: "Khối riêng không xen với object khác, nên trả thẳng về OS được. Ngưỡng này động: free một khối mmap lớn hơn ngưỡng thì ngưỡng nâng lên (https://man7.org/linux/man-pages/man3/mallopt.3.html).",
        },
        {
          t: "**`free(200 B)`** chỉ đưa chunk về free list của arena; RSS không đổi.",
          why: "Chunk được giữ để `malloc` sau tái dùng mà không gọi kernel. Vì vậy RSS phản ánh mức đỉnh, không phản ánh mức đang dùng.",
        },
        {
          t: "**Trang trống trọn** mới về lại OS: qua `malloc_trim(0)`, hoặc `sbrk` khi đỉnh heap trống đạt 128 KiB.",
          why: "Một object sống nằm trong trang là giữ cả trang 4 KB. `M_TRIM_THRESHOLD` mặc định 128 KiB (https://man7.org/linux/man-pages/man3/mallopt.3.html); `malloc_trim` từ glibc 2.8 duyệt mọi arena (https://man7.org/linux/man-pages/man3/malloc_trim.3.html).",
        },
      ],
    },
    {
      title: "glibc lấy bộ nhớ ở đâu",
      table: {
        head: ["Cỡ khối", "glibc lấy từ", "Khi `free()`"],
        rows: [
          {
            cells: ["Không vượt `MMAP_THRESHOLD`", "Heap chính hoặc arena của thread.", "Về free list của allocator, RSS thường giữ nguyên."],
            why: "`free()` chỉ dùng `sbrk` trả phần trống liền ở đỉnh heap khi phần này đạt `M_TRIM_THRESHOLD` (mặc định 128 KiB) (https://man7.org/linux/man-pages/man3/mallopt.3.html).",
          },
          {
            cells: ["Lớn hơn `MMAP_THRESHOLD` (mặc định 128 kB)", "Một `mmap` riêng cho từng khối.", "`munmap`, trả thẳng về OS."],
            why: "Ngưỡng này động: free một khối mmap lớn hơn ngưỡng thì ngưỡng nâng lên bằng cỡ khối đó. Trần là 4×1024×1024×`sizeof(long)` trên 64-bit (https://man7.org/linux/man-pages/man3/mallopt.3.html).",
          },
        ],
      },
    },
    {
      title: "Vì sao RSS không giảm",
      points: [
        {
          t: "**Fragmentation** (phân mảnh): chỗ trống bị chia thành mảnh xen giữa object còn sống, nên allocator không trả nguyên trang về OS.",
          why: "Redis ví dụ: nạp 5 GB rồi xoá 2 GB, RSS vẫn khoảng 5 GB, vì key đã xoá thường nằm cùng trang với key còn lại (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/memory-optimization/).",
        },
        {
          t: "**Cấp RAM theo mức đỉnh**, không theo mức trung bình, vì RSS giữ lại phần đã từng dùng.",
          why: "Allocator tái dùng chỗ đã free, nên nạp thêm tới 2 GB sau đó RSS không tăng tiếp. Cùng nguồn Redis khuyên cấp 10 GB nếu tải thỉnh thoảng cần 10 GB.",
        },
        {
          t: "**Fragmentation ratio** bằng RSS chia bộ nhớ app đang cấp phát; tỉ lệ cao ngay sau một đỉnh tải chưa chắc là leak.",
          why: "RSS phản ánh đỉnh, còn bộ nhớ đang dùng đã giảm, nên tỉ lệ phóng to (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/memory-optimization/). Leak thật thì bộ nhớ đang dùng cũng tăng; xem Memory & Garbage Collection.",
        },
        {
          t: "**glibc tạo thêm arena** khi các thread tranh lock của allocator; mỗi arena giữ chỗ trống riêng.",
          why: "Mỗi arena là vùng riêng có lock riêng (https://man7.org/linux/man-pages/man3/malloc.3.html); suy ra chỗ trống ở arena này không phục vụ thread đang dùng arena khác. Giới hạn mặc định là bội số của số CPU; `MALLOC_ARENA_MAX` đặt trần cố định, đánh đổi giữa số thread và số arena (https://man7.org/linux/man-pages/man3/mallopt.3.html).",
        },
        {
          t: "**`malloc_trim(0)`** trả các trang trống nguyên vẹn ở mọi arena về OS.",
          why: "Từ glibc 2.8 hàm này duyệt mọi arena và mọi chunk có trang trống trọn vẹn, dùng `sbrk` hoặc `madvise`. Trước đó chỉ trả phần đỉnh heap của arena chính (https://man7.org/linux/man-pages/man3/malloc_trim.3.html).",
        },
      ],
    },
    {
      title: "Các allocator hay gặp",
      table: {
        head: ["Allocator", "Cách giảm tranh chấp", "Điểm cần biết"],
        rows: [
          {
            cells: ["glibc malloc", "Nhiều arena, mỗi arena một lock.", "Chỉnh bằng `MALLOC_ARENA_MAX`, `MALLOC_MMAP_THRESHOLD_` hoặc `mallopt()`."],
            why: "Nếu chỉnh cùng tham số bằng cả biến môi trường và `mallopt()`, giá trị của `mallopt()` thắng (https://man7.org/linux/man-pages/man3/mallopt.3.html).",
          },
          {
            cells: ["jemalloc", "Số arena gấp 4 lần số CPU, cộng cache theo thread.", "Size class giữ phân mảnh nội bộ khoảng 20%."],
            why: "Cache theo thread phục vụ nhiều lần cấp phát không cần đồng bộ, đổi lại tốn thêm RAM. Trang dirty không dùng được nhả sau mặc định 10 giây; chỉnh qua `MALLOC_CONF` (https://jemalloc.net/jemalloc.3.html).",
          },
          {
            cells: ["TCMalloc", "Cache ở front-end theo CPU hoặc theo thread.", "Back-end trả bộ nhớ không dùng về OS."],
            why: "Bản đầu chỉ có cache theo thread; chế độ theo CPU cho mỗi CPU logic một cache riêng (https://google.github.io/tcmalloc/design.html).",
          },
          {
            cells: ["pymalloc (CPython)", "Arena riêng cho object nhỏ.", "Object tới 512 byte; khối lớn hơn chuyển cho `malloc`."],
            why: "Arena cố định 1 MiB trên 64-bit, 256 KiB trên 32-bit. Tắt bằng `PYTHONMALLOC=malloc`; bản free-threaded dùng mimalloc (https://docs.python.org/3/c-api/memory.html).",
          },
        ],
      },
    },
  ],
  tips: [
    "Thấy RSS cao sau đỉnh tải: so RSS với bộ nhớ app báo đang dùng trước khi kết luận memory leak.",
    "Đổi allocator hay số arena thì đo RSS và p99 latency cùng lúc, vì RAM và tốc độ đánh đổi nhau.",
  ],
  cards: [
    ["Vì sao `free()` không làm RSS giảm?", "Allocator giữ chỗ trống để tái dùng; trang còn object sống xen kẽ thì không trả về OS được."],
    ["glibc cấp khối lớn thế nào?", "Khối lớn hơn `MMAP_THRESHOLD` (mặc định 128 kB) lấy bằng `mmap` riêng, free là trả thẳng về OS."],
    ["`MALLOC_ARENA_MAX` dùng để làm gì?", "Đặt trần số arena của glibc, đánh đổi giữa số thread và số arena: ít arena thì thread tranh lock nhiều hơn."],
  ],
});
