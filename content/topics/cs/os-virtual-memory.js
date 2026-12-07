BK.topic({
  id: "os-virtual-memory",
  track: "cs",
  section: "cs-os",
  title: "Virtual Memory & Paging",
  goal: "Giải thích page fault, TLB, swap và tác động lên latency",
  needs: ["os-memory-layout"],
  tldr: {
    t: "Mỗi process có vùng địa chỉ ảo riêng, dịch sang vật lý qua page table và **TLB**. Trang chưa ở RAM gây **page fault**; major fault đọc đĩa rất đắt.",
    why: "Virtual memory cho cô lập, không gian liên tục và chỉ tốn RAM cho trang thật sự chạm tới (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-intro.pdf). TLB làm bản dịch gần như miễn phí khi hit.",
  },
  story: {
    problem: "Dùng thẳng địa chỉ vật lý thì con trỏ hỏng ghi đè process khác, chương trình cũng không vượt được RAM.",
    idea: "Thêm tầng gián tiếp: kernel map trang tuỳ ý, chia sẻ trang, cấp lười, đẩy trang ít dùng ra đĩa.",
    tradeoff: "Mỗi truy cập phải dịch địa chỉ; thiếu RAM thì swap biến 100 ns thành mili giây và có thể thrash.",
  },
  diagrams: [
    {
      src: "content/svg/os-virtual-memory-walk.svg",
      caption: "TLB hit có ngay khung vật lý; miss thì MMU đi page table từng cấp, không present thì page fault.",
      source: "https://docs.kernel.org/mm/page_tables.html",
    },
  ],
  table: {
    head: ["Khái niệm", "Là gì", "Vì sao quan trọng"],
    rows: [
      {
        cells: ["Trang (page) và khung (frame)", "Đơn vị ánh xạ, thường 4 KB", "Page table nhỏ hơn hàng nghìn lần"],
        why: "Với trang 4 KB, 12 bit thấp là offset giữ nguyên khi dịch (https://docs.kernel.org/mm/page_tables.html).",
      },
      {
        cells: ["Page table", "Trang ảo sang khung + bit present, quyền, dirty", "Kernel cưỡng chế cô lập và quyền"],
        why: "Dirty báo trang phải ghi lại khi đẩy ra; accessed giúp chọn trang ít dùng (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-paging.pdf).",
      },
      {
        cells: ["Page table nhiều cấp", "Linux ≤ 5 cấp: PGD, P4D, PUD, PMD, PTE", "Bảng phẳng 64-bit quá lớn"],
        why: "Chỉ cấp nhánh có dùng. Đổi lại tra đầy đủ tốn một lần đọc bộ nhớ mỗi cấp.",
      },
      {
        cells: ["TLB", "Cache phần cứng giữ bản dịch vừa dùng", "Hit gần miễn phí, miss phải đi bảng"],
        why: "TLB hit cao nhờ locality: truy cập trong cùng trang 4 KB chỉ miss lần đầu (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-tlbs.pdf).",
      },
      {
        cells: ["Huge page", "Trang 2 MB hoặc 1 GB", "Một mục TLB phủ rộng hơn 512 lần"],
        why: "Giảm TLB miss cho database và JVM heap lớn; đổi lại có thể phí bộ nhớ và khó cấp phát. Xem Huge Pages & THP.",
      },
    ],
  },
  points: [
    {
      t: "**Page fault không phải lỗi**: kernel cấp trang lười, copy-on-write sau `fork`, nạp lại từ swap. Chỉ truy cập sai mới thành `SIGSEGV`.",
      why: "`malloc(1 GB)` trả về ngay mà RSS chưa tăng; RAM chỉ cấp khi ghi lần đầu (https://docs.kernel.org/admin-guide/mm/concepts.html).",
    },
    {
      t: "**Minor và major fault**: minor không cần I/O, major phải đọc đĩa. Đếm bằng `ru_minflt`/`ru_majflt`, `ps -o min_flt,maj_flt`, `/usr/bin/time -v`.",
      why: "Major fault tăng đột biến là thiếu bộ nhớ, không phải CPU yếu (https://man7.org/linux/man-pages/man2/getrusage.2.html).",
    },
    {
      t: "**Swap và latency**: RAM 100 ns, HDD 10 ms; 10% truy cập đi đĩa đẩy trung bình lên khoảng 1 ms, chậm gần 10.000 lần.",
      why: "Một tỉ lệ miss nhỏ đã chi phối (https://pages.cs.wisc.edu/~remzi/OSTEP/vm-beyondphys-policy.pdf). Redis lại khuyên bật swap bằng cỡ RAM: thiếu swap thì OOM killer có thể giết Redis, còn swap làm latency tăng để kịp phát hiện (https://redis.io/docs/latest/operate/oss_and_stack/management/admin/).",
    },
    {
      t: "**Thrashing**: working set vượt RAM, hệ thống đẩy rồi nạp trang liên tục. Hết cách thì **OOM killer** giết một process.",
      why: "Kubernetes kết thúc container vượt memory limit với `OOMKilled`, exit code 137 (https://kubernetes.io/docs/tasks/configure-pod-container/assign-memory-resource/). Xem Memory Overcommit & OOM Killer.",
    },
    {
      t: "**VSZ và RSS**: VSZ là vùng ảo đã map, RSS là RAM thật. Java, Go thường có VSZ hàng chục GB, RSS vài trăm MB.",
      why: "Tìm leak và đặt limit thì theo dõi RSS và major fault (https://man7.org/linux/man-pages/man5/proc_pid_status.5.html).",
    },
    {
      t: "**Page cache**: RAM rảnh dùng để cache file, hiện ở cột `buff/cache` của `free -h`, nhả lại khi app cần.",
      why: "Kafka dựa vào page cache thay vì JVM heap để tránh lưu hai lần và GC (https://kafka.apache.org/42/design/design/). RAM gần đầy trên Linux thường không phải vấn đề.",
    },
  ],
  sections: [
    {
      title: "Tác động thực tế lên backend",
      table: {
        head: ["Hiện tượng", "Nguyên nhân ở tầng virtual memory", "Làm gì"],
        rows: [
          {
            cells: ["Request đầu sau deploy chậm", "Code và dữ liệu chưa vào RAM: fault", "Warm-up trước khi nhận traffic"],
            why: "`exec` chỉ map file, trang code đọc khi lần đầu chạy tới. Readiness probe nên đợi warm-up.",
          },
          {
            cells: ["p99 tăng vọt dù CPU thấp", "Trang bị đẩy ra swap", "Xem `vmstat 1` cột `si`/`so`, thêm RAM"],
            why: "`si`/`so` khác 0 là đang swap (https://man7.org/linux/man-pages/man8/vmstat.8.html). Swap lộ ở p99 trước trung bình.",
          },
          {
            cells: ["Redis `fork` snapshot làm bộ nhớ tăng", "Copy-on-write chép trang bị ghi", "Dành RAM dư lúc snapshot"],
            why: "Redis `fork` để con ghi RDB (https://redis.io/docs/latest/operate/oss_and_stack/management/persistence/; https://man7.org/linux/man-pages/man2/fork.2.html). Ghi nhiều lúc snapshot có thể gấp đôi bộ nhớ.",
          },
          {
            cells: ["Container OOM dù heap nhỏ", "Limit đếm mọi trang, không chỉ heap", "Heap thấp hơn limit, theo dõi RSS"],
            why: "Kernel đếm cả stack thread, bộ nhớ native, metaspace. JVM `-Xmx` bằng đúng limit gần như chắc bị OOM kill.",
          },
        ],
      },
    },
  ],
  tips: [
    "Kể theo đường đi của một địa chỉ: TLB, page table, page fault, kernel cấp trang hoặc đọc đĩa, chạy lại lệnh.",
    "Bàn database hay cache thì nói: dữ liệu nóng phải nằm trong RAM, **không để chạm swap**, theo dõi major fault.",
  ],
  related: [],
  cards: [
    ["Page fault có phải lỗi không?", "Không. Kernel xử lý cấp trang lười, copy-on-write, nạp từ swap. Chỉ truy cập không hợp lệ mới thành `SIGSEGV`."],
    ["Vì sao swap làm p99 xấu đi nhiều?", "RAM 100 ns, đĩa cỡ mili giây; tỉ lệ nhỏ chờ đĩa đã làm vài request rất chậm."],
    ["VSZ lớn mà RSS nhỏ có phải leak không?", "Không. VSZ là vùng ảo đã map; RSS là RAM thật. Theo dõi RSS và major fault."],
  ],
});
