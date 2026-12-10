BK.topic({
  id: "net-nic-rx-path",
  track: "cs",
  section: "cs-net",
  title: "NIC Receive Path & NAPI",
  goal: "Lần theo gói từ NIC tới socket và tìm chỗ gói bị drop hoặc một CPU bị nghẽn",
  needs: ["os-syscall-kernel-mode", "net-sockets"],
  tldr: {
    t: "NIC ghi gói thẳng vào RAM bằng **DMA** rồi bắn interrupt; kernel tắt interrupt và **NAPI** poll cả loạt gói trong softirq. **Receive Side Scaling** chia gói ra nhiều queue cho nhiều CPU.",
    why: "Buffer nhận được map theo chiều `DMA_FROM_DEVICE`, nghĩa là dữ liệu đi từ thiết bị vào bộ nhớ chính (https://docs.kernel.org/core-api/dma-api-howto.html). Driver giữ interrupt bị che trong lúc NAPI poll, nên một interrupt đổi lấy nhiều gói (https://docs.kernel.org/networking/napi.html).",
  },
  story: {
    problem: "Server nhiều core nhưng một core kín softirq, gói bị drop trong khi các core khác rảnh.",
    idea: "Chia gói theo flow ra nhiều queue và CPU, rồi xử lý theo lô bằng poll thay vì mỗi gói một interrupt.",
    tradeoff: "Poll và gộp interrupt đổi độ trễ lấy throughput; thêm queue thì thêm interrupt và thêm việc.",
  },
  diagrams: [
    {
      src: "content/svg/net-nic-rx-path-napi.svg",
      caption: "Gói được DMA vào RX ring, một IRQ kích softirq `NET_RX` poll cả loạt gói qua GRO, IP, TCP tới socket rồi mới bật lại interrupt.",
      source: "https://docs.kernel.org/networking/napi.html",
    },
  ],
  sections: [
    {
      title: "Đường nhận một gói trên Linux",
      intro: "Sáu bước từ dây mạng tới socket. Bước 1 tới 3 do phần cứng và hard IRQ làm, bước 4 tới 6 chạy trong softirq.",
      flow: true,
      points: [
        {
          t: "**NIC chọn receive queue** — hash header của gói, thường là 4-tuple, rồi tra indirection table ra số queue.",
          why: "Phần cứng thường dùng Toeplitz hash và lấy các bit thấp của hash làm chỉ số vào bảng (https://docs.kernel.org/networking/scaling.html). Cùng flow luôn ra cùng queue, nên gói của một kết nối TCP giữ đúng thứ tự.",
        },
        {
          t: "**DMA vào RX ring** — NIC ghi gói vào buffer driver đã cấp và map sẵn trong RAM, CPU không phải copy.",
          why: "Tài liệu DMA của kernel lấy descriptor ring của card mạng làm ví dụ mapping coherent, buffer gói nhận làm ví dụ mapping streaming (https://docs.kernel.org/core-api/dma-api-howto.html). Ring đầy trước khi kernel kịp lấy thì NIC phải bỏ gói; `ethtool -g` xem cỡ ring, `-G` đổi cỡ.",
        },
        {
          t: "**Hard IRQ báo có gói** — mỗi queue có IRQ riêng; handler chỉ gọi `napi_schedule()` rồi trả về.",
          why: "Với PCIe, MSI-X định tuyến từng interrupt tới một CPU; bảng queue sang IRQ xem ở `/proc/interrupts` (https://docs.kernel.org/networking/scaling.html). Handler ngắn vì phần việc nặng dời sang softirq.",
        },
        {
          t: "**Softirq `NET_RX` poll theo budget** — mỗi lần poll lấy tối đa `budget` gói; cả vòng dừng ở `netdev_budget` gói hoặc `netdev_budget_usecs`.",
          why: "`net_rx_action` đăng ký cho `NET_RX_SOFTIRQ`, hết hạn mức mà còn việc thì đếm `time_squeeze` và chạy tiếp ở vòng sau (https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/net/core/dev.c). Mặc định 300 gói và `2 * USEC_PER_SEC / HZ` tức hai jiffy (https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/net/core/hotdata.c). Máy chạy thử với kernel WSL 6.18 đọc ra 8000 µs.",
        },
        {
          t: "**Lên stack ngay trong poll** — GRO gộp gói cùng flow thành gói lớn, rồi IP và TCP xử lý và đưa dữ liệu vào socket.",
          why: "GRO là chiều nhận của GSO: chuỗi gói GRO gộp lại phải tách ra được đúng như cũ (https://docs.kernel.org/networking/segmentation-offloads.html). Nếu bật RPS, gói được đẩy vào backlog của CPU khác ở bước này.",
        },
        {
          t: "**Hết gói thì bật lại IRQ** — poll dùng chưa hết budget thì gọi `napi_complete_done()` rồi mới unmask interrupt.",
          why: "Poll còn việc phải trả về đúng `budget` để NAPI poll tiếp mà không cần interrupt mới (https://docs.kernel.org/networking/napi.html). Tải cao thì kernel gần như chỉ poll, tải thấp thì quay về chờ interrupt.",
        },
      ],
    },
    {
      title: "Chia tải nhận và gửi cho nhiều CPU",
      table: {
        head: ["Cơ chế", "Ai chia", "Chia theo", "Cấu hình"],
        rows: [
          {
            cells: ["**Receive Side Scaling** (`RSS`)", "NIC, bằng phần cứng.", "Hash của flow ra receive queue, mỗi queue một IRQ.", "`ethtool -L` đổi số queue, `ethtool -X` đổi indirection table."],
            why: "Tài liệu kernel khuyên indirection table lớn ít nhất 4 lần số queue; bảng 4 lần cho chênh lệch giữa các queue khoảng 16% (https://docs.kernel.org/networking/scaling.html). `ethtool -X equal N` rải đều flow cho N queue đầu (https://man7.org/linux/man-pages/man8/ethtool.8.html).",
          },
          {
            cells: ["**RPS** (Receive Packet Steering)", "Kernel, bằng phần mềm.", "Hash của flow ra CPU xử lý stack, sau interrupt.", "Bitmap `rps_cpus` của từng rx queue; mặc định 0 là tắt."],
            why: "Gói được xếp vào backlog của CPU đích và CPU đó được đánh thức bằng IPI. RPS dùng được với NIC chỉ có một queue; khi `RSS` đã cho mỗi CPU một queue thì RPS thường thừa.",
          },
          {
            cells: ["**RFS** (Receive Flow Steering)", "Kernel.", "CPU đang chạy thread của app đọc socket đó.", "`rps_sock_flow_entries` toàn cục và `rps_flow_cnt` từng queue."],
            why: "Mục tiêu là xử lý gói trên đúng CPU có cache của app. Tài liệu ghi 65536 cho `rps_sock_flow_entries` chạy khá tốt với server tải vừa, và `rps_flow_cnt` bằng giá trị đó chia số queue.",
          },
          {
            cells: ["**Accelerated RFS**", "NIC, theo lệnh của kernel.", "Như RFS, nhưng NIC chọn luôn queue gắn với CPU đó.", "Driver phải hỗ trợ, bật ntuple filtering bằng ethtool."],
            why: "Kernel gọi `ndo_rx_flow_steer` của driver để lập trình bộ lọc trên NIC (https://docs.kernel.org/networking/scaling.html).",
          },
          {
            cells: ["**XPS** (Transmit Packet Steering)", "Kernel, cho chiều gửi.", "CPU đang gửi, hoặc rx queue tương ứng, ra tx queue.", "`xps_cpus` hoặc `xps_rxqs` của từng tx queue."],
          },
        ],
      },
    },
    {
      title: "Ví dụ: xem queue, ring và drop (Linux)",
      code: {
        lang: "bash",
        lines: [
          ["ethtool -l eth0", "Số channel (queue); máy chạy thử: Combined 16."],
          ["ethtool -g eth0", "Cỡ RX ring hiện tại và tối đa."],
          ["ethtool -x eth0", "Indirection table: hash nào đi queue nào."],
          ["ethtool -S eth0", "Bộ đếm của driver; tên counter drop khác nhau theo NIC."],
          ["grep -E 'CPU|NET_RX' /proc/softirqs", "Softirq nhận mạng dồn vào CPU nào."],
          ["head -4 /proc/net/softnet_stat", "Mỗi dòng một CPU, số hex: cột 1 processed, 2 dropped, 3 time_squeeze."],
          ["cat /sys/class/net/eth0/queues/rx-0/rps_cpus", "0 là RPS đang tắt cho queue này."],
          "sysctl net.core.netdev_budget net.core.netdev_budget_usecs net.core.netdev_max_backlog",
        ],
      },
    },
  ],
  points: [
    {
      t: "**Đọc `softnet_stat`**: cột 2 tăng là backlog đầy và bỏ gói; cột 3 tăng là softirq hết hạn mức khi còn việc.",
      why: "Thứ tự cột lấy từ `softnet_seq_show` trong `net/core/net-procfs.c` (https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/net/core/net-procfs.c). Backlog tối đa là `netdev_max_backlog`, mặc định 1000 gói (https://git.kernel.org/pub/scm/linux/kernel/git/torvalds/linux.git/plain/net/core/hotdata.c).",
    },
    {
      t: "**NAPI không tự gộp interrupt**: gộp chủ yếu nhờ interrupt coalescing của NIC, xem bằng `ethtool -c`, đổi bằng `-C`.",
      why: "Tài liệu NAPI ghi mặc định NAPI không gộp sự kiện; gộp đến từ phía thiết bị (https://docs.kernel.org/networking/napi.html). Gộp nhiều thì ít interrupt hơn nhưng gói chờ lâu hơn trước khi kernel thấy.",
    },
    {
      t: "**Số queue**: cần latency thấp thì số queue bằng số CPU; cần throughput thì dùng ít queue nhất mà không queue nào tràn.",
      why: "Khi bật interrupt coalescing, tổng số interrupt tăng theo mỗi queue thêm (https://docs.kernel.org/networking/scaling.html). Thử nghiệm của kernel thấy hyperthread không giúp xử lý interrupt, nên giới hạn số queue theo core vật lý.",
    },
    {
      t: "**irqbalance có thể ghi đè affinity** đặt tay trong `/proc/irq/<n>/smp_affinity`.",
      why: "Daemon này tự phân IRQ cho CPU theo tải (https://docs.kernel.org/networking/scaling.html). Đặt affinity bằng tay mà irqbalance vẫn chạy thì kết quả có thể bị đổi lại sau đó.",
    },
    {
      t: "**Busy polling** cho thread của app tự poll queue trước khi interrupt tới, đổi CPU lấy latency thấp hơn.",
      why: "Bật theo socket bằng `SO_BUSY_POLL`, hoặc toàn cục bằng `net.core.busy_poll` và `net.core.busy_read`; cả hai mặc định 0, tài liệu gợi ý giá trị 50 cho `busy_read` khi bật toàn cục (https://docs.kernel.org/admin-guide/sysctl/net.html).",
    },
    {
      t: "**Threaded NAPI** chạy poll trong kernel thread riêng thay vì softirq, nên scheduler thấy và phân CPU được.",
      why: "Bật bằng cách ghi 1 vào file `threaded` trong thư mục sysfs của netdev, hoặc theo từng instance qua netlink (https://docs.kernel.org/networking/napi.html).",
    },
  ],
  tips: [
    "Một core kín softirq: xem `/proc/interrupts` và `softnet_stat` trước, rồi mới tăng số queue hoặc bật RPS.",
    "Drop ở `ethtool -S` mà `softnet_stat` sạch: nghi RX ring quá nhỏ, thử `ethtool -G`.",
  ],
  cards: [
    ["Vì sao NAPI tắt interrupt khi poll?", "Một interrupt mỗi gói làm CPU ngập trong handler ở tải cao. Poll theo lô với budget rồi mới bật lại interrupt."],
    ["Receive Side Scaling khác RPS thế nào?", "Receive Side Scaling do NIC chia gói ra nhiều queue có IRQ riêng; RPS do kernel chia sau interrupt, dùng được cả với NIC một queue."],
    ["Cột 3 của `softnet_stat` tăng nghĩa là gì?", "Softirq hết `netdev_budget` gói hoặc hết `netdev_budget_usecs` trong khi vẫn còn gói chờ."],
  ],
});
