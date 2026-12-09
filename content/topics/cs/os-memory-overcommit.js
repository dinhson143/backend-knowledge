BK.topic({
  id: "os-memory-overcommit",
  track: "cs",
  section: "cs-os",
  title: "Memory Overcommit & OOM Killer",
  goal: "Giải thích vì sao malloc gần như không trả NULL và chọn vm.overcommit_memory cho server",
  needs: ["os-virtual-memory", "os-memory-allocator"],
  tldr: {
    t: "**Overcommit**: Linux mặc định hứa nhiều bộ nhớ hơn RAM cộng swap. `malloc` chỉ nhận địa chỉ ảo, RAM thật cấp khi chạm trang. Thiếu RAM lộ ra muộn: **OOM killer** giết một process.",
    why: "Trang man của `malloc` ghi: `malloc()` trả khác NULL không bảo đảm bộ nhớ thật sự có; hết bộ nhớ thì OOM killer giết một hay nhiều process (https://man7.org/linux/man-pages/man3/malloc.3.html).",
  },
  story: {
    problem: "Code kiểm `malloc` trả NULL rất kỹ, vậy mà process vẫn chết đột ngột vì OOM killer, không có log lỗi nào.",
    idea: "Hiểu kernel chỉ ghi sổ lúc cấp phát và đòi RAM lúc chạm trang, rồi chọn chế độ overcommit hợp với tải.",
    tradeoff: "Cấm overcommit thì lỗi hiện sớm qua NULL, nhưng tốn bộ nhớ đặt trước và `fork` dễ hỏng hơn.",
  },
  diagrams: [
    {
      src: "content/svg/os-memory-overcommit-oom.svg",
      caption: "Cấp phát chỉ ghi sổ Committed_AS, RAM thật cấp khi chạm trang, và khi RAM cùng swap cạn thì OOM killer giết process điểm cao nhất.",
      source: "https://docs.kernel.org/mm/overcommit-accounting.html",
    },
  ],
  table: {
    head: ["`vm.overcommit_memory`", "Kernel làm gì khi xin bộ nhớ", "Hợp với"],
    rows: [
      {
        cells: ["`0` (mặc định)", "Heuristic: chỉ từ chối yêu cầu vượt quá rõ ràng.", "Máy dùng chung, phần lớn server."],
        why: "Ở mode 0, `mmap` có `MAP_NORESERVE` không bị kiểm và phép kiểm mặc định rất yếu, nên process vẫn có thể bị OOM kill (https://man7.org/linux/man-pages/man5/proc_sys_vm.5.html).",
      },
      {
        cells: ["`1`", "Luôn đồng ý, không kiểm.", "Mảng thưa lớn; Redis cần `fork` để snapshot."],
        why: "Kernel coi như bộ nhớ luôn đủ cho tới khi thật sự cạn (https://man7.org/linux/man-pages/man5/proc_sys_vm.5.html). Redis khuyên đặt `vm.overcommit_memory = 1` trong `/etc/sysctl.conf` (https://redis.io/docs/latest/operate/oss_and_stack/management/admin/).",
      },
      {
        cells: ["`2`", "Từ chối khi tổng đã hứa vượt `CommitLimit`.", "Hệ cần biết trước bộ nhớ có đủ."],
        why: "`CommitLimit = (RAM − huge page) × overcommit_ratio / 100 + swap`, `overcommit_ratio` mặc định 50. Đặt `overcommit_kbytes` khác 0 thì dùng số tuyệt đối thay cho ratio (https://man7.org/linux/man-pages/man5/proc_sys_vm.5.html).",
      },
    ],
  },
  sections: [
    {
      title: "Từ malloc tới OOM kill",
      flow: true,
      points: [
        {
          t: "**Cấp phát chỉ ghi sổ**: `malloc` lớn gọi `mmap`, kernel cộng vào `Committed_AS` mà chưa cấp trang RAM nào.",
          why: "Kernel đếm theo loại vùng: vùng anonymous private ghi được tính đủ cỡ, vùng chỉ đọc hoặc map file dùng chung thì không tính (https://docs.kernel.org/mm/overcommit-accounting.html). Chỉ mode 2 so con số này với `CommitLimit`.",
        },
        {
          t: "**Chạm trang lần đầu** gây page fault, lúc này kernel mới lấy trang RAM thật và RSS tăng.",
          why: "Đây là demand paging; xem Virtual Memory & Paging. Code bên dưới xin 2 GiB nhưng RSS chỉ tăng theo phần đã ghi.",
        },
        {
          t: "**RAM và swap cạn**: kernel thu hồi bộ nhớ (reclaim) trước, không đủ thì gọi **OOM killer**.",
          why: "Process đang ghi vào trang đã được hứa, không còn lời gọi nào để trả lỗi. Vì vậy kernel chỉ còn cách giết process để lấy lại RAM (suy luận từ cơ chế trên).",
        },
        {
          t: "**OOM killer chọn nạn nhân** theo điểm badness, xấp xỉ tỉ lệ bộ nhớ process đang dùng, cộng `oom_score_adj`.",
          why: "`oom_score_adj` từ −1000 tới +1000; −1000 tắt hẳn OOM kill cho task đó (https://man7.org/linux/man-pages/man5/proc_pid_oom_score_adj.5.html). Kubernetes đặt giá trị này theo QoS; xem Rightsizing Pod trên Kubernetes.",
        },
      ],
    },
    {
      title: "Vận hành",
      points: [
        {
          t: "**`fork` lớn hỏng ở mode 0**: Redis gặp lỗi khi `BGSAVE` nếu RAM trống ít hơn dữ liệu.",
          why: "Redis FAQ giải thích: con chia trang với cha qua copy-on-write, nhưng kernel không biết trước bao nhiêu trang sẽ bị chép. Ví dụ của họ: dữ liệu 3 GB, RAM trống 2 GB thì `fork` hỏng ở mode 0 (https://redis.io/docs/latest/develop/get-started/faq/).",
        },
        {
          t: "**Đọc `CommitLimit` và `Committed_AS`** trong `/proc/meminfo` để biết kernel đã hứa bao nhiêu.",
          why: "`CommitLimit` là giới hạn hiện tại, `Committed_AS` là tổng đã hứa (https://docs.kernel.org/mm/overcommit-accounting.html). Ở mode 0 và 1, `CommitLimit` chỉ để tham khảo, kernel không chặn theo nó.",
        },
        {
          t: "**Mode 2 tính cả vùng chưa chạm**, nên runtime đặt trước nhiều địa chỉ ảo có thể hụt `CommitLimit` sớm.",
          why: "Vùng private ghi được tính đủ cỡ dù chưa dùng (https://docs.kernel.org/mm/overcommit-accounting.html). JVM hay Go thường có VSZ lớn hơn RSS nhiều, nên bật mode 2 thì phải thử tải thật trước (suy luận từ quy tắc tính).",
        },
        {
          t: "**Container chạm `memory.max`** cũng gọi OOM killer, nhưng chỉ trong cgroup đó.",
          why: "Kernel thu hồi bộ nhớ trước; không giảm được dưới limit thì OOM killer chạy trong cgroup (https://docs.kernel.org/admin-guide/cgroup-v2.html). Bật `memory.oom.group` thì cả cgroup bị giết cùng lúc. Kubernetes báo `OOMKilled`; xem Virtual Memory & Paging.",
        },
      ],
    },
    {
      title: "Thử trên Linux: hứa 2 GiB, dùng 256 MiB",
      code: {
        lang: "python",
        lines: [
          "import mmap",
          "",
          "def kb(path, key):",
          "    with open(path) as f:",
          "        for line in f:",
          "            if line.startswith(key + \":\"):",
          "                return int(line.split()[1])",
          "",
          "with open(\"/proc/sys/vm/overcommit_memory\") as f:",
          ["    print(\"overcommit_memory =\", f.read().strip())", "thường là 0"],
          "print(\"CommitLimit MiB =\", kb(\"/proc/meminfo\", \"CommitLimit\") // 1024)",
          "",
          "before = kb(\"/proc/meminfo\", \"Committed_AS\")",
          "size = 2 * 1024**3",
          ["buf = mmap.mmap(-1, size, flags=mmap.MAP_PRIVATE | mmap.MAP_ANONYMOUS)", "như malloc lớn"],
          ["print(\"Committed_AS tăng MiB =\", (kb(\"/proc/meminfo\", \"Committed_AS\") - before) // 1024)", "khoảng 2048"],
          ["print(\"RSS sau mmap MiB =\", kb(\"/proc/self/status\", \"VmRSS\") // 1024)", "vẫn nhỏ"],
          "",
          ["for off in range(0, 256 * 1024**2, mmap.PAGESIZE):", "chạm mỗi trang một lần"],
          "    buf[off] = 1",
          ["print(\"RSS sau khi ghi MiB =\", kb(\"/proc/self/status\", \"VmRSS\") // 1024)", "tăng khoảng 256"],
          "buf.close()",
        ],
      },
    },
  ],
  tips: [
    "Server Redis hoặc process thường `fork`: nhắc `vm.overcommit_memory = 1`, kèm swap và `maxmemory` để không bị OOM kill.",
  ],
  cards: [
    ["Vì sao `malloc` trên Linux gần như không trả NULL?", "Kernel mặc định overcommit: chỉ cấp địa chỉ ảo, RAM thật cấp khi chạm trang."],
    ["Mode 2 của `vm.overcommit_memory` tính giới hạn thế nào?", "`CommitLimit` bằng RAM trừ huge page, nhân `overcommit_ratio` (mặc định 50) phần trăm, cộng swap."],
    ["`oom_score_adj = -1000` có tác dụng gì?", "Tắt hẳn OOM kill cho process đó; OOM killer sẽ chọn process khác."],
  ],
});
