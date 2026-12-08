BK.topic({
  id: "os-containers-primitives",
  track: "cs",
  section: "cs-os",
  title: "Container Primitives trong Linux",
  goal: "Giải thích runtime ghép namespace, cgroup v2, capabilities và seccomp thành container",
  needs: ["os-process-lifecycle", "os-syscall-kernel-mode", "container-basics"],
  tldr: {
    t: "Kernel không có đối tượng \"container\". Runtime ghép **bốn primitive**: namespace quyết định process thấy gì, cgroup dùng bao nhiêu, capabilities root được làm gì, seccomp được gọi syscall nào.",
    why: "Namespace và cgroup tạo ra cách ly và giới hạn; capabilities và seccomp thu nhỏ quyền của process trên kernel dùng chung. Bảng từng loại namespace và các trần `memory.max`, `cpu.max` xem Container là gì?. Topic này đi vào API kernel bên dưới.",
  },
  story: {
    problem: "Biết \"container dùng namespace và cgroup\" chưa đủ để debug quyền bị từ chối, syscall trả `EPERM` hay `nsenter` vào container.",
    idea: "Nhìn container như một process bình thường đã qua `clone`, ghi file cgroup, bỏ capability và cài bộ lọc syscall.",
    tradeoff: "Mỗi primitive chặn một hướng riêng; thiếu một lớp thì lớp khác không bù được.",
  },
  diagrams: [
    {
      src: "content/svg/os-containers-primitives-layers.svg",
      caption: "Runtime đi sáu bước để bọc một process thường bằng namespace, cgroup, capabilities và seccomp, tất cả trên kernel dùng chung.",
      source: "https://man7.org/linux/man-pages/man7/namespaces.7.html",
    },
  ],
  sections: [
    {
      title: "Runtime dựng container theo thứ tự nào",
      intro: "Thứ tự logic dưới đây suy ra từ ràng buộc của từng API; runtime thật có thể khác ở chi tiết.",
      flow: true,
      points: [
        {
          t: "**Tạo namespace** — `clone()` hoặc `unshare()` với các cờ `CLONE_NEW*`.",
          why: "`clone` tạo process con nằm trong namespace mới; `unshare` chuyển chính process gọi sang namespace mới (https://man7.org/linux/man-pages/man7/namespaces.7.html). Tạo namespace thường cần `CAP_SYS_ADMIN`, trừ user namespace.",
        },
        {
          t: "**Map UID** — ghi `uid_map`, `gid_map` để root bên trong ứng với user thường bên ngoài.",
          why: "Mỗi dòng `uid_map` có ba số: ID đầu trong namespace, ID đầu ngoài namespace, độ dài dải (https://man7.org/linux/man-pages/man7/user_namespaces.7.html). Bước này chỉ có khi runtime bật user namespace.",
        },
        {
          t: "**Đổi root filesystem** — `pivot_root()` sang thư mục của image trong mount namespace mới.",
          why: "`pivot_root` chuyển root mount cũ sang `put_old` và đặt `new_root` làm root của mount namespace, cần `CAP_SYS_ADMIN` (https://man7.org/linux/man-pages/man2/pivot_root.2.html). Sau đó gỡ mount cũ thì process không còn đường về filesystem host.",
        },
        {
          t: "**Gắn cgroup** — ghi PID vào `cgroup.procs` của cgroup dành cho container.",
          why: "cgroup v2 là một cây file dưới `/sys/fs/cgroup`; chuyển process là ghi PID vào `cgroup.procs` (https://docs.kernel.org/admin-guide/cgroup-v2.html). Từ đó mọi process con sinh ra đều nằm trong cgroup đó.",
        },
        {
          t: "**Bỏ quyền** — thu nhỏ capability và bật `no_new_privs`.",
          why: "Bỏ một capability khỏi tập permitted thì không lấy lại được, trừ khi `execve` chương trình set-user-ID root hoặc có file capability (https://man7.org/linux/man-pages/man7/capabilities.7.html). `no_new_privs` là điều kiện để process không có `CAP_SYS_ADMIN` cài được seccomp.",
        },
        {
          t: "**Cài seccomp rồi `execve` app** — bộ lọc giữ nguyên qua `execve` và kế thừa sang process con.",
          why: "seccomp(2): filter được giữ qua `execve`, và con tạo bằng `fork`, `clone` chịu cùng filter (https://man7.org/linux/man-pages/man2/seccomp.2.html). Cài ở bước cuối là suy luận: cài sớm thì filter có thể chặn chính các syscall runtime cần để dựng container.",
        },
      ],
    },
    {
      title: "Namespace qua /proc",
      table: {
        head: ["Công cụ", "Làm gì"],
        rows: [
          {
            cells: ["`/proc/<pid>/ns/*`", "Mỗi file là một symlink như `uts:[4026531838]`; cùng inode là cùng namespace."],
            why: "So chính xác thì dùng `stat` để so cả device ID lẫn inode (https://man7.org/linux/man-pages/man7/namespaces.7.html). Có từ Linux 3.0 cho ipc, net, uts; 3.8 cho mnt, pid, user; 4.6 cho cgroup; 5.6 cho time.",
          },
          {
            cells: ["`setns()`", "Cho process gọi nhập vào namespace có sẵn qua file descriptor của file trong `/proc/<pid>/ns/`."],
            why: "Đây là cách `nsenter` đi vào namespace của process khác. `setns` cần `CAP_SYS_ADMIN` trong namespace đích (capabilities(7)).",
          },
          {
            cells: ["Bind mount hoặc fd mở", "Giữ namespace sống dù không còn process nào bên trong."],
            why: "Bình thường namespace bị huỷ khi process cuối rời đi. Bind mount file `/proc/<pid>/ns/<loại>` hoặc giữ fd tới nó thì namespace còn, ví dụ để process khác `setns` vào sau.",
          },
        ],
      },
    },
    {
      title: "User namespace: root giả",
      points: [
        {
          t: "**Không cần quyền để tạo** user namespace, từ Linux 3.8.",
          why: "Các namespace khác cần `CAP_SYS_ADMIN`, nên rootless container tạo user namespace trước rồi dùng quyền có trong đó để tạo phần còn lại (user_namespaces(7)).",
        },
        {
          t: "**Đủ quyền trong, không quyền ngoài**: process là UID 0 trong namespace, user thường ở namespace cha.",
          why: "Process đầu tiên trong user namespace mới có đủ capability trong namespace đó, kể cả khi người tạo là root thì vẫn không có capability nào ở namespace cha.",
        },
        {
          t: "**Không chạm tài nguyên toàn cục**: đổi giờ hệ thống hay nạp module kernel vẫn bị từ chối.",
          why: "Capability trong user namespace chỉ áp lên tài nguyên do namespace đó, hoặc các namespace khác nó sở hữu, quản lý. Tài nguyên toàn cục vẫn đòi quyền ở user namespace gốc.",
        },
      ],
    },
    {
      title: "Cơ chế của cgroup v2",
      table: {
        head: ["File hoặc luật", "Ý nghĩa"],
        rows: [
          {
            cells: ["Một cây duy nhất", "Mọi controller nằm chung một hierarchy, khác cgroup v1 có nhiều cây."],
            why: "Mount bằng `mount -t cgroup2 none $MOUNT_POINT` (https://docs.kernel.org/admin-guide/cgroup-v2.html). `/proc/self/cgroup` có dạng `0::/<đường dẫn>` cho biết process nằm ở đâu trên cây.",
          },
          {
            cells: ["`cgroup.subtree_control`", "Bật controller cho các cgroup con, như `+cpu +memory`."],
            why: "Mặc định không controller nào được bật. Chỉ bật được controller có trong `cgroup.controllers`, và cha phải bật trước con (luật top-down).",
          },
          {
            cells: ["No internal process", "Cgroup không phải gốc có process thì không phân phối tài nguyên domain cho con."],
            why: "Muốn chia tài nguyên, cgroup phải tạo con và chuyển hết process xuống con rồi mới bật controller. Nhờ vậy process chỉ nằm ở lá, không tranh với cgroup con.",
          },
          {
            cells: ["`memory.events`", "Đếm số lần chạm `high`, `max`, `oom` và số process bị OOM killer giết (`oom_kill`)."],
            why: "Đọc `oom_kill` tăng là bằng chứng container bị giết vì chạm trần memory, trước khi nhìn tới log ứng dụng.",
          },
          {
            cells: ["`cpu.pressure`, `memory.pressure`, `io.pressure`", "PSI: thời gian process trong cgroup phải chờ vì thiếu tài nguyên."],
            why: "PSI (pressure stall information) cho biết thiếu tài nguyên tới mức nào, không chỉ đang dùng bao nhiêu. Định dạng chi tiết ở `Documentation/accounting/psi.rst` của kernel.",
          },
        ],
      },
    },
    {
      title: "Capabilities và seccomp",
      table: {
        head: ["", "Capabilities", "Seccomp"],
        rows: [
          {
            cells: ["Chặn gì", "Thao tác đặc quyền mà trước đây chỉ root làm được.", "Bất kỳ syscall nào, theo số hiệu và đối số."],
            why: "Từ Linux 2.2, đặc quyền của superuser chia thành các đơn vị bật tắt riêng (capabilities(7)). Seccomp filter là chương trình BPF lọc syscall và đối số (seccomp(2)).",
          },
          {
            cells: ["Ví dụ", "`CAP_NET_BIND_SERVICE` cho nghe cổng dưới 1024.", "Profile mặc định của Docker tắt khoảng 44 trong hơn 300 syscall."],
            why: "Profile Docker là allowlist: syscall không có trong danh sách bị chặn (https://docs.docker.com/engine/security/seccomp/). App web chỉ cần nghe cổng 80 thì cấp đúng `CAP_NET_BIND_SERVICE`, không cấp cả root.",
          },
          {
            cells: ["Khi vi phạm", "Syscall trả lỗi quyền, thường `EPERM`.", "Tuỳ action: trả errno, gửi `SIGSYS`, hoặc giết process."],
            why: "Action theo thứ tự ưu tiên giảm dần bắt đầu bằng `SECCOMP_RET_KILL_PROCESS`, `SECCOMP_RET_KILL_THREAD`, `SECCOMP_RET_TRAP`, `SECCOMP_RET_ERRNO`; `SECCOMP_RET_ERRNO` trả errno mà không chạy syscall.",
          },
          {
            cells: ["Bẫy", "`CAP_SYS_ADMIN` gần như là root.", "Cài filter cần `no_new_privs` hoặc `CAP_SYS_ADMIN`."],
            why: "capabilities(7) gọi `CAP_SYS_ADMIN` là \"the new root\" vì phần lớn kiểm tra quyền gắn vào nó. seccomp(2) đòi `no_new_privs` để process không quyền không thể cài filter độc rồi `execve` chương trình set-user-ID.",
          },
        ],
      },
    },
    {
      title: "Tự xem các primitive trên Linux",
      code: {
        lang: "bash",
        lines: [
          ["readlink /proc/self/ns/pid /proc/self/ns/user", "Inode namespace của shell hiện tại."],
          "unshare --user --map-root-user --pid --fork --mount-proc sh -c '",
          ["  id -u", "In 0: root trong user namespace mới."],
          ["  readlink /proc/self/ns/pid /proc/self/ns/user", "Inode khác bên ngoài: đã sang namespace mới."],
          ["  cat /proc/self/uid_map", "Ba số: UID trong, UID ngoài, độ dài dải."],
          ["  ps -o pid,comm", "sh là PID 1 vì PID namespace mới và /proc mount lại."],
          ["  grep CapEff /proc/self/status", "Đủ capability, nhưng chỉ trong namespace này."],
          "'",
          ["cat /proc/self/cgroup", "Dạng 0::/đường-dẫn trên cây cgroup v2."],
          ["cat /sys/fs/cgroup/cgroup.controllers", "Các controller có thể bật."],
          ["grep Seccomp /proc/self/status", "0 là không có filter; 2 là đang chạy filter mode."],
        ],
      },
    },
  ],
  tips: [
    "Được hỏi container cách ly thế nào: kể bốn primitive, rồi nói chúng vẫn chung kernel nên không mạnh bằng VM.",
  ],
  cards: [
    ["Vì sao rootless container tạo user namespace trước?", "Tạo user namespace không cần quyền; process trong đó có đủ capability của namespace để tạo các namespace còn lại."],
    ["Muốn biết hai process có chung network namespace không thì xem gì?", "So inode của `/proc/<pid>/ns/net` của hai process; cùng inode là cùng namespace."],
    ["Vì sao cấp `CAP_SYS_ADMIN` cho container gần như cấp root?", "Phần lớn kiểm tra đặc quyền của kernel gắn vào `CAP_SYS_ADMIN`, gồm cả `mount`, `setns`, `pivot_root`."],
  ],
});
