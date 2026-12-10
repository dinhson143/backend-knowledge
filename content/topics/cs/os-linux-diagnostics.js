BK.topic({
  id: "os-linux-diagnostics",
  track: "cs",
  section: "cs-os",
  title: "Chẩn đoán một host Linux",
  goal: "Dùng top, vmstat, iostat, ss, dmesg, strace để tìm tài nguyên nghẽn trên một host",
  needs: ["os-file-descriptors", "os-scheduling", "os-virtual-memory"],
  tldr: {
    t: "Vào một host chậm, chạy bộ lệnh chuẩn trong **60 giây đầu** rồi soi từng tài nguyên theo **USE**: xem errors và saturation trước, utilization sau. Tài nguyên nào loại được thì ghi lại.",
    why: "Brendan Gregg đưa ra mười lệnh cho phút đầu và khuyên xem lỗi và saturation trước vì dễ đọc nghĩa (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf). USE (utilization, saturation, errors) và vòng chẩn đoán cả hệ thống: xem Troubleshooting sự cố production.",
  },
  story: {
    problem: "Một host trong pool có p99 gấp ba, dashboard chỉ có CPU trung bình 40% và không ai biết nhìn gì tiếp.",
    idea: "Đi một lượt lệnh cố định, mỗi lệnh trả lời một câu hỏi về một tài nguyên, rồi mới đào vào process.",
    tradeoff: "Lệnh chỉ thấy host hiện tại và thời điểm hiện tại; sự cố đã qua hay nằm ở host khác thì cần metric lịch sử.",
  },
  diagrams: [
    {
      src: "content/svg/os-linux-diagnostics-tool-map.svg",
      caption: "Mười lệnh của 60 giây đầu, đánh số theo thứ tự chạy, đặt vào đúng phần của host mà mỗi lệnh nhìn thấy.",
      source: "https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf",
    },
  ],
  sections: [
    {
      title: "60 giây đầu: mười lệnh",
      intro: "Danh sách của Brendan Gregg; `mpstat`, `pidstat`, `iostat`, `sar` nằm trong gói sysstat.",
      table: {
        head: ["Lệnh", "Xem gì", "Dấu hiệu xấu"],
        rows: [
          {
            cells: ["`uptime`", "Load average 1, 5, 15 phút.", "Số 1 phút cao hơn nhiều số 15 phút: tải vừa tăng."],
            why: "Load average trên Linux đếm task đang chạy hoặc chờ CPU (trạng thái R) và task chờ disk I/O (trạng thái D) (https://man7.org/linux/man-pages/man5/proc_loadavg.5.html).",
          },
          {
            cells: ["`dmesg | tail`", "Lỗi kernel gần nhất.", "Có OOM killer hoặc TCP drop request."],
            why: "Gregg dặn đừng bỏ bước này. Ví dụ của ông có dòng `oom-killer` và `TCP: Possible SYN flooding ... Dropping request` (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
          },
          {
            cells: ["`vmstat 1`", "Cột `r`, `si`/`so`, `us`/`sy`/`wa`/`st`.", "`r` lớn hơn số CPU, hoặc `si`/`so` khác 0."],
            why: "`r` là số process runnable, `si`/`so` là swap vào và ra mỗi giây, `st` là thời gian bị máy ảo khác lấy (https://man7.org/linux/man-pages/man8/vmstat.8.html). Gregg coi `r` lớn hơn số CPU là CPU saturation, `si`/`so` khác 0 là hết RAM.",
          },
          {
            cells: ["`mpstat -P ALL 1`", "CPU từng core.", "Một core 100% còn các core khác rảnh."],
            why: "Một core nóng thường là dấu hiệu app single-thread (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
          },
          {
            cells: ["`pidstat 1`", "CPU theo process, in cuộn theo giây.", "Một process chiếm nhiều core liên tục."],
            why: "`%CPU` là tổng trên mọi core, nên 1591% nghĩa là gần 16 core (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf). Output dạng cuộn copy được vào ghi chép điều tra.",
          },
          {
            cells: ["`iostat -xz 1`", "`r_await`/`w_await`, `aqu-sz`, `%util` từng disk.", "`await` cao hơn thường lệ, `aqu-sz` lớn hơn 1."],
            why: "`await` gồm thời gian chờ trong queue và thời gian phục vụ (https://man7.org/linux/man-pages/man1/iostat.1.html). `aqu-sz` là độ dài queue trung bình, bản cũ gọi là `avgqu-sz`.",
          },
          {
            cells: ["`free -m`", "Cột `available`, `buff/cache`.", "`available` thấp và cache gần 0."],
            why: "`available` ước lượng RAM còn cho app mới mà không phải swap (https://man7.org/linux/man-pages/man1/free.1.html). Gregg lưu ý Linux dùng RAM rảnh làm cache và lấy lại nhanh khi app cần; cache gần 0 thì đọc disk nhiều hơn và chậm hơn (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
          },
          {
            cells: ["`sar -n DEV 1`", "`rxkB/s`, `txkB/s` từng card mạng.", "Throughput chạm giới hạn của card."],
            why: "Gregg dùng hai cột này đo workload và kiểm đã chạm giới hạn chưa (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
          },
          {
            cells: ["`sar -n TCP,ETCP 1`", "`active/s`, `passive/s`, `retrans/s`.", "`retrans/s` tăng."],
            why: "`active/s` xấp xỉ kết nối đi ra, `passive/s` xấp xỉ kết nối nhận vào. Retransmit là dấu hiệu mạng kém hoặc server quá tải đang drop gói (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf). Tìm gói nào bị gửi lại: xem Packet Capture: tcpdump, mtr, conntrack.",
          },
          {
            cells: ["`top`", "Tóm tắt load, CPU, RAM và process nặng nhất.", "Số liệu khác hẳn các lệnh trước: tải đang dao động."],
            why: "`top` xoá màn hình mỗi lần cập nhật nên khó thấy xu hướng hơn output cuộn của `vmstat` hay `pidstat` (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
          },
        ],
      },
    },
    {
      title: "Bảng USE cho từng tài nguyên",
      table: {
        head: ["Tài nguyên", "Utilization", "Saturation", "Errors"],
        rows: [
          {
            cells: ["CPU", "`vmstat 1`: `us` + `sy` + `st`.", "`vmstat 1`: `r` lớn hơn số CPU.", "`perf` nếu CPU có error event."],
            why: "Cột lấy từ USE checklist cho Linux của Gregg (https://www.brendangregg.com/USEmethod/use-linux.html). Đói CPU do cgroup thì xem CPU Scheduling.",
          },
          {
            cells: ["RAM", "`free -m`.", "`vmstat 1`: `si`/`so`; `dmesg` có OOM killer.", "`dmesg` báo lỗi phần cứng."],
            why: "Cùng nguồn: lọc OOM bằng `dmesg | grep killed`. Swap và page fault: xem Virtual Memory & Paging.",
          },
          {
            cells: ["Disk", "`iostat -xz 1`: `%util`.", "`aqu-sz` lớn hơn 1 hoặc `await` cao.", "`smartctl`, bộ đếm lỗi I/O."],
            why: "Man page iostat: `%util` gần 100% chỉ là saturation với thiết bị phục vụ tuần tự (https://man7.org/linux/man-pages/man1/iostat.1.html). RAID và SSD hiện đại xử lý song song, nên con số này không phản ánh giới hạn của chúng.",
          },
          {
            cells: ["Mạng", "`sar -n DEV 1`: `rxkB/s`, `txkB/s`.", "`ifconfig`: `overruns`, `dropped`.", "`sar -n EDEV 1`: `rxerr/s`, `txerr/s`."],
            why: "Cột lấy từ USE checklist cho Linux (https://www.brendangregg.com/USEmethod/use-linux.html).",
          },
          {
            cells: ["File descriptor", "Đếm `/proc/PID/fd` so với `ulimit -n`.", "Gregg không đưa metric saturation cho tài nguyên này.", "`strace` thấy `EMFILE`."],
            why: "`EMFILE` là lỗi khi process hết fd được mở (https://www.brendangregg.com/USEmethod/use-linux.html). Giới hạn fd: xem File Descriptor & ulimit.",
          },
        ],
      },
    },
    {
      title: "Đào vào kết nối và process",
      points: [
        {
          t: "**`ss -s`** in thống kê tóm tắt socket, nhanh cả khi host có rất nhiều kết nối.",
          why: "`-s` không duyệt danh sách socket mà lấy số từ nhiều nguồn, hữu ích khi đọc `/proc/net/tcp` quá nặng (https://man7.org/linux/man-pages/man8/ss.8.html).",
        },
        {
          t: "**`ss -tnp`** liệt kê kết nối TCP với số port thật và process sở hữu; thêm `-a` để có cả socket listen.",
          why: "`-n` không phân giải tên service, `-p` hiện process dùng socket, `-l` chỉ socket listen (https://man7.org/linux/man-pages/man8/ss.8.html). Gợi ý tự suy: đếm kết nối theo địa chỉ đích để thấy pool rò hay một dependency giữ kết nối.",
        },
        {
          t: "**`ss -ti`** in thông tin TCP nội bộ mỗi kết nối như `rtt`, `cwnd`, `rto`.",
          why: "`rtt:<rtt>/<rttvar>` là RTT trung bình và độ lệch, đơn vị ms (https://man7.org/linux/man-pages/man8/ss.8.html). Số lần retransmit nằm ở trường timer khi thêm `-o`.",
        },
        {
          t: "**`strace -tt -e trace=<syscall> -p <pid>`** soi một nhóm syscall có giờ, ví dụ tìm lời gọi trả `EMFILE`.",
          why: "`-tt` in giờ đến micro giây, `-e trace=` chỉ trace các syscall đã chọn, `-o` ghi ra file (https://man7.org/linux/man-pages/man1/strace.1.html). Process bị trace chạy chậm hơn, nên chỉ chạy ngắn. Đếm syscall bằng `strace -c`: xem System Call & Kernel Mode.",
        },
        {
          t: "**PSI** trong `/proc/pressure/{cpu,memory,io}` cho tỉ lệ thời gian task bị kẹt vì thiếu tài nguyên.",
          why: "Dòng `some` là phần thời gian ít nhất một task bị kẹt; `full` là mọi task không rảnh cùng kẹt. `avg10`, `avg60`, `avg300` là trung bình trên 10, 60, 300 giây (https://docs.kernel.org/accounting/psi.html).",
        },
      ],
    },
    {
      title: "Bẫy khi đọc số",
      points: [
        {
          t: "**Dòng đầu của `vmstat`** là trung bình từ lúc boot, không phải giây vừa qua.",
          why: "Man page vmstat ghi rõ báo cáo đầu tiên là trung bình kể từ lần reboot gần nhất (https://man7.org/linux/man-pages/man8/vmstat.8.html).",
        },
        {
          t: "**Load cao chưa chắc thiếu CPU** — trên Linux nó đếm cả task chờ disk.",
          why: "Cột `r` của `vmstat` chỉ đếm task chờ CPU nên là tín hiệu CPU saturation tốt hơn load average (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
        },
        {
          t: "**`wa` cao là CPU rảnh vì chờ I/O**, không phải CPU bận.",
          why: "Gregg coi wait I/O là một dạng idle có gợi ý lý do: task đang bị chặn chờ disk. `wa` cao kéo dài trỏ tới nghẽn disk, xác nhận bằng `iostat` (https://www.brendangregg.com/Articles/Netflix_Linux_Perf_Analysis_60s.pdf).",
        },
        {
          t: "**`dmesg` có thể bị chặn quyền** và giờ của `dmesg -T` có thể lệch.",
          why: "Lỗi permission denied thường do cấu hình `dmesg_restrict`; nguồn giờ của log không cập nhật sau suspend và resume (https://man7.org/linux/man-pages/man1/dmesg.1.html).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"server chậm, SSH vào làm gì\" thì đọc lần lượt `uptime`, `dmesg`, `vmstat`, `iostat`, `free`, `sar`, `ss`, rồi mới `strace` process nghi ngờ.",
  ],
  cards: [
    ["Vì sao cột `r` của `vmstat` tốt hơn load average để đo CPU saturation?", "`r` chỉ đếm task chạy hoặc chờ CPU; load average trên Linux đếm cả task chờ disk I/O."],
    ["Vì sao `%util` 100% trên SSD chưa chắc là disk bão hoà?", "SSD và RAID phục vụ nhiều request song song; cần xem thêm `aqu-sz` và `await`."],
    ["Vì sao `free` gần 0 chưa có nghĩa là hết RAM?", "Linux dùng RAM rảnh làm cache và lấy lại được; xem cột `available` và `si`/`so` của `vmstat`."],
  ],
});
