BK.topic({
  id: "os-huge-pages",
  track: "cs",
  section: "cs-os",
  title: "Huge Pages & THP",
  goal: "Giải thích lợi TLB của huge page và chọn bật hay tắt THP cho Redis, PostgreSQL, MongoDB",
  needs: ["os-virtual-memory", "os-process-lifecycle"],
  tldr: {
    t: "**Huge page** 2 MB thay 512 trang 4 KB: một mục TLB phủ rộng hơn, ít TLB miss. **hugetlbfs** đặt trước pool cố định; **THP** do kernel tự cấp, có thể gây latency spike.",
    why: "Lợi lâu dài nằm ở TLB: TLB miss chạy nhanh hơn và mỗi mục TLB map nhiều bộ nhớ ảo hơn (https://docs.kernel.org/admin-guide/mm/transhuge.html). Lợi phụ là một page fault cho mỗi vùng 2 MB thay vì 512 lần, chỉ có ở lần chạm đầu.",
  },
  story: {
    problem: "Database heap hàng chục GB với trang 4 KB làm TLB miss liên tục, CPU tốn thời gian đi page table.",
    idea: "Dùng trang lớn hơn để TLB phủ được nhiều bộ nhớ hơn với cùng số mục.",
    tradeoff: "Trang lớn tốn bộ nhớ khi dùng thưa, khó cấp khi RAM phân mảnh, và làm copy-on-write sau `fork` đắt hơn.",
  },
  diagrams: [
    {
      src: "content/svg/os-huge-pages-tlb-cow.svg",
      caption: "Một mục TLB phủ 2 MB thay vì 4 KB, nhưng sau khi Redis fork thì mỗi trang bị ghi phải chép nguyên 2 MB.",
      source: "https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/",
    },
  ],
  table: {
    head: ["Tiêu chí", "hugetlbfs (explicit)", "THP (transparent)"],
    rows: [
      {
        cells: ["Cấp phát", "Admin đặt trước pool bằng `vm.nr_hugepages`.", "Kernel tự cấp lúc fault hoặc gom dần bằng `khugepaged`."],
        why: "Đặt bằng tham số boot `hugepages=N` là cách chắc nhất vì RAM chưa phân mảnh (https://docs.kernel.org/admin-guide/mm/hugetlbpage.html). `khugepaged` quét bộ nhớ và gom các trang thường thành huge page (https://docs.kernel.org/admin-guide/mm/transhuge.html).",
      },
      {
        cells: ["Sửa app", "App phải xin bằng `mmap` hoặc shared memory.", "Không cần; app có thể gợi ý bằng `madvise(MADV_HUGEPAGE)`."],
        why: "THP không cần sửa app nhưng chỉ áp cho anonymous memory và tmpfs/shmem (https://docs.kernel.org/admin-guide/mm/transhuge.html).",
      },
      {
        cells: ["Swap và bộ nhớ rảnh", "Trang trong pool bị giữ riêng, không swap được.", "RAM chưa dùng vẫn làm cache được, trang vẫn swap được."],
        why: "Pool hugetlb giữ trang cho riêng nó kể cả khi chưa ai dùng, và huge page không bị swap ra khi thiếu bộ nhớ (https://docs.kernel.org/admin-guide/mm/hugetlbpage.html). THP không đặt trước nên giữ được các tính năng VM như paging (https://docs.kernel.org/admin-guide/mm/transhuge.html).",
      },
      {
        cells: ["Rủi ro chính", "Đặt pool sai cỡ thì phí RAM hoặc app không khởi động.", "Phình bộ nhớ, compaction làm stall, copy-on-write lớn."],
        why: "App `mmap` vùng lớn nhưng chỉ chạm 1 byte vẫn có thể nhận nguyên trang 2 MB (https://docs.kernel.org/admin-guide/mm/transhuge.html).",
      },
    ],
  },
  sections: [
    {
      title: "Các nút chỉnh THP",
      table: {
        head: ["File trong `/sys/kernel/mm/transparent_hugepage/`", "Giá trị", "Ý nghĩa"],
        rows: [
          {
            cells: ["`enabled`", "`always`, `madvise`, `never`", "Bật cho mọi vùng, chỉ vùng có `MADV_HUGEPAGE`, hoặc tắt."],
            why: "Kernel doc khuyên embedded chỉ bật trong vùng `madvise` để không phí bộ nhớ (https://docs.kernel.org/admin-guide/mm/transhuge.html). Giá trị lúc boot đặt bằng `transparent_hugepage=` trên kernel command line.",
          },
          {
            cells: ["`defrag`", "`always`, `defer`, `defer+madvise`, `madvise`, `never`", "Khi thiếu huge page: chờ compaction ngay, hay nhờ nền gom sau."],
            why: "`always` làm app stall để reclaim và compact ngay; `defer` đánh thức kswapd, kcompactd chạy nền. Mặc định là `madvise`: chỉ vùng có `MADV_HUGEPAGE` mới chờ (https://docs.kernel.org/admin-guide/mm/transhuge.html).",
          },
          {
            cells: ["`khugepaged/max_ptes_none`", "Số trang trống tối đa", "Số trang chưa dùng được phép khi gom vùng 2 MB."],
            why: "Giá trị cao làm `khugepaged` gom cả vùng còn nhiều trang trống, nên có thể tăng memory footprint (https://docs.kernel.org/admin-guide/mm/transhuge.html).",
          },
        ],
      },
      points: [
        {
          t: "**`never` không tắt hẳn THP** — `madvise(MADV_COLLAPSE)` vẫn gom được huge page.",
          why: "`MADV_COLLAPSE` bỏ qua các thiết lập sysfs và gom vùng thành huge page cỡ PMD (https://docs.kernel.org/admin-guide/mm/transhuge.html). Process tự tắt THP cho mình bằng `prctl(PR_SET_THP_DISABLE)`, kế thừa qua `fork` và `execve`.",
        },
      ],
    },
    {
      title: "Vì sao Redis khuyên tắt THP",
      flow: true,
      points: [
        {
          t: "**Redis `fork`** — process con ghi RDB hoặc rewrite AOF, chia sẻ trang với process cha.",
          why: "Redis fork process nền để tạo RDB hoặc rewrite AOF (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/). Trang dùng chung tới khi một bên ghi: copy-on-write.",
        },
        {
          t: "**Lệnh ghi chạm vài nghìn trang** — với THP, mỗi trang bị chạm là một huge page.",
          why: "Docs Redis: vài vòng event loop của instance bận đã ghi vào vài nghìn trang (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/).",
        },
        {
          t: "**Copy-on-write chép gần hết bộ nhớ** — mỗi lần chép là 2 MB thay vì 4 KB.",
          why: "Docs Redis gọi hệ quả là gần như cả bộ nhớ của process bị copy-on-write, gây latency lớn và tốn nhiều bộ nhớ (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/).",
        },
      ],
    },
    {
      title: "Mỗi hệ thống khuyên gì",
      table: {
        head: ["Hệ thống", "Khuyến nghị", "Cách làm"],
        rows: [
          {
            cells: ["Redis", "Tắt THP.", "`echo never` vào `enabled`; từ 6.2 có `disable-thp yes` (mặc định) tắt riêng cho Redis."],
            why: "Checklist latency của Redis ghi phải tắt THP rồi restart Redis (https://redis.io/docs/latest/operate/oss_and_stack/management/optimization/latency/). Theo `redis.conf` bản 6.2, khi hệ thống đặt `always`, `disable-thp yes` tắt THP riêng cho process Redis (https://github.com/redis/redis/blob/6.2.0/redis.conf). Release notes 6.2 ghi thay đổi này (https://raw.githubusercontent.com/redis/redis/6.2/00-RELEASENOTES).",
          },
          {
            cells: ["PostgreSQL", "Dùng explicit huge page cho shared memory.", "`huge_pages = try` (mặc định) hoặc `on`, đặt đủ `vm.nr_hugepages`."],
            why: "`postgres -D $PGDATA -C shared_memory_size_in_huge_pages` in số huge page cần (https://www.postgresql.org/docs/current/kernel-resources.html). `on` làm server không khởi động nếu thiếu huge page; `try` thì quay về trang thường (https://www.postgresql.org/docs/current/runtime-config-resource.html).",
          },
          {
            cells: ["MongoDB 8.0 trở lên", "Bật THP trên x86_64 và ARM64.", "`enabled=always`, `defrag=defer+madvise`, `max_ptes_none=0`."],
            why: "Từ 8.0 MongoDB dùng TCMalloc mới với cache theo CPU (https://www.mongodb.com/docs/manual/administration/tcmalloc-performance/). Với 7.0 trở về trước, hoặc PPC64LE và s390x, docs vẫn khuyên tắt THP.",
          },
        ],
      },
    },
    {
      title: "Swap và OOM trên host DB",
      intro: "Ngoài THP, host chạy database cần chọn cách xử lý khi thiếu RAM: chậm vì swap hay bị OOM killer giết.",
      table: {
        head: ["Nút chỉnh", "Đặt gì", "Ý nghĩa"],
        rows: [
          {
            cells: ["`vm.swappiness`", "`1` hoặc `0` theo MongoDB; mặc định là 60.", "Kernel bỏ page cache trước, chỉ swap trang DB khi gần hết bộ nhớ."],
            why: "Swappiness (0 tới 200) là chi phí IO tương đối giữa swap và bỏ page cache. Giá trị 100 coi hai bên ngang nhau; 0 chỉ bắt đầu swap khi trang trống và page cache còn rất ít (https://docs.kernel.org/admin-guide/sysctl/vm.html). MongoDB khuyên `1` nếu host còn chạy phần mềm khác (https://www.mongodb.com/docs/manual/administration/production-notes/). Cgroup có thể giữ swappiness 60 riêng, nên RHEL cần thêm `vm.force_cgroup_v2_swappiness`.",
          },
          {
            cells: ["Vùng swap", "Có swap và swappiness thấp, hoặc không có swap.", "Có swap thì DB chậm nhưng sống; không swap thì OOM killer giết process."],
            why: "Redis khuyên bật swap cỡ bằng RAM để thấy latency spike và kịp xử lý thay vì process bị giết (https://redis.io/docs/latest/operate/oss_and_stack/management/admin/). Không swap chỉ hợp khi có replica và failover tự động: một node chết nhanh rồi chuyển đi ít hại cho SLO latency hơn một node chậm kéo dài. MongoDB dặn không tắt swap trên host dùng chung (https://www.mongodb.com/docs/manual/administration/production-notes/).",
          },
          {
            cells: ["`/proc/PID/oom_score_adj`", "`-1000` cho process chính của DB.", "OOM killer không bao giờ chọn process đó."],
            why: "Giá trị từ -1000 tới 1000; -1000 tương đương tắt OOM kill cho task đó (https://docs.kernel.org/filesystems/proc.html). PostgreSQL đặt cho postmaster trong script khởi động chạy bằng root, rồi dùng `PG_OOM_ADJUST_FILE` để process con về 0 và vẫn bị giết được khi cần (https://www.postgresql.org/docs/current/kernel-resources.html).",
          },
          {
            cells: ["`vm.overcommit_memory`", "Redis đặt `1`; PostgreSQL gợi ý `2`.", "`1` luôn cho cấp phát; `2` từ chối cấp phát vượt giới hạn."],
            why: "Với `1` kernel coi như luôn đủ bộ nhớ tới khi hết thật; với `2` kernel chặn overcommit (https://docs.kernel.org/admin-guide/sysctl/vm.html). Redis cần `1` để `fork` lúc lưu RDB không bị từ chối (https://redis.io/docs/latest/operate/oss_and_stack/management/admin/). PostgreSQL dùng `2` để giảm nhiều khả năng gọi OOM killer, dù không loại bỏ hẳn (https://www.postgresql.org/docs/current/kernel-resources.html).",
          },
        ],
      },
      points: [
        {
          t: "**Chừa RAM trống** — đặt giới hạn bộ nhớ của DB thấp hơn RAM rảnh để kernel không phải reclaim gấp.",
          why: "Redis khuyên có 10 GB rảnh thì đặt `maxmemory` 8 hoặc 9 GB, vì còn overhead và phân mảnh (https://redis.io/docs/latest/operate/oss_and_stack/management/admin/). Khi lưu RDB hoặc rewrite AOF với nhiều lệnh ghi, Redis có thể dùng tới gấp đôi bộ nhớ thường ngày. Buffer pool cố định dễ đoán; bộ nhớ theo connection thì cần giới hạn bằng connection pool.",
        },
      ],
    },
    {
      title: "Kiểm tra trên host",
      points: [
        {
          t: "**`cat /sys/kernel/mm/transparent_hugepage/enabled`** cho biết THP đang ở `always`, `madvise` hay `never`.",
          why: "Docs MongoDB dùng cùng lệnh `cat` để kiểm `enabled`, `defrag`, `max_ptes_none` sau khi đổi (https://www.mongodb.com/docs/manual/administration/tcmalloc-performance/). Đổi bằng `echo` mất sau reboot, nên docs MongoDB đặt trong service systemd chạy trước `mongod`.",
        },
        {
          t: "**`AnonHugePages` trong `/proc/meminfo`** cho biết THP đang dùng bao nhiêu; `/proc/PID/smaps` tách theo process.",
          why: "`AnonHugePages` chỉ đếm THP cỡ PMD (https://docs.kernel.org/admin-guide/mm/transhuge.html). Pool hugetlbfs xem ở `HugePages_Total`, `HugePages_Free`, `HugePages_Rsvd` (https://docs.kernel.org/admin-guide/mm/hugetlbpage.html).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"có nên bật THP\" thì trả lời theo workload và phiên bản: Redis tắt, PostgreSQL dùng hugetlbfs, MongoDB 8.0 bật.",
      why: "MongoDB đổi từ khuyên tắt sang khuyên bật ở 8.0, nên lời khuyên cũ có thể sai (https://www.mongodb.com/docs/manual/administration/tcmalloc-performance/).",
    },
  ],
  cards: [
    ["Huge page nhanh hơn ở đâu?", "Một mục TLB phủ 2 MB thay vì 4 KB nên ít TLB miss hơn; mỗi lần miss cũng xử lý nhanh hơn."],
    ["Vì sao THP làm Redis chậm sau `BGSAVE`?", "Sau `fork`, mỗi trang bị ghi phải copy-on-write; với THP mỗi lần chép 2 MB nên latency và bộ nhớ tăng vọt."],
    ["hugetlbfs khác THP chỗ nào?", "hugetlbfs đặt trước pool cố định, không swap, app phải xin; THP do kernel tự cấp, không cần sửa app."],
  ],
});
