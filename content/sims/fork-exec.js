BK.sim({
  id: "fork-exec",
  title: "fork, exec, wait và zombie",
  topics: ["os-process-lifecycle", "os-memory-overcommit"],
  scenario: "Bash chạy `ls -l > out.txt`; xem từng syscall giữa bash, kernel và process con, rồi xem cha quên `wait()` thì sao.",
  context: "`fork()` nhân bản process (cha nhận PID con, con nhận 0), `execve()` thay chương trình nhưng giữ PID và fd, `waitpid()` đọc exit status và xoá bản ghi của con. Theo dõi chữ dưới mỗi node và dưới **Bảng process** (kernel còn giữ gì).",
  nodes: [
    { id: "bash", x: 110, y: 70, label: "bash (PID 100)" },
    { id: "K", x: 400, y: 70, label: "Kernel" },
    { id: "C", x: 690, y: 70, label: "Process con" },
    { id: "F", x: 690, y: 230, label: "out.txt" },
    { id: "T", x: 400, y: 230, label: "Bảng process", s: "100: bash" },
  ],
  variants: [
    {
      name: "Đúng cách: fork → exec → wait",
      steps: [
        {
          note: "bash gọi `fork()`.",
          msgs: [["bash", "K", "fork()"], ["K", "C", "tạo PID 101", "ok"], ["K", "bash", "trả 101", "ok"]],
          set: { C: "bash (bản sao), PID 101", T: "100: bash · 101: bash" },
          detail: "Process 101 là bản sao của bash: cùng code, dữ liệu, bảng fd. Hai bên dùng chung các trang nhớ ở chế độ chỉ đọc; bên nào ghi vào trang nào thì kernel mới chép riêng trang đó (copy-on-write). Cha nhận 101, con nhận 0, và chỉ nhờ giá trị này mỗi bên biết mình là ai.",
        },
        {
          note: "Con mở file và trỏ stdout (fd 1) vào đó.",
          msgs: [["C", "F", "open()"], ["F", "C", "fd 3", "ok"], ["C", "K", "dup2(3, 1)"]],
          set: { C: "fd 1 → out.txt", F: "mở bởi PID 101" },
          detail: "Unix tách `fork` và `exec` để con, vẫn chạy code bash, tự chỉnh môi trường: mở `out.txt` rồi `dup2` cho fd 1 trỏ vào file. Chương trình sắp chạy không cần biết về redirect.",
        },
        {
          note: "Con gọi `execve(\"/usr/bin/ls\")`.",
          msgs: [["C", "K", "execve(ls)"], ["K", "C", "nạp ls", "ok"]],
          set: { C: "ls, PID 101", T: "100: bash · 101: ls" },
          detail: "Kernel thay text, data, heap, stack bằng `ls`, PID vẫn 101 và fd 1 vẫn trỏ `out.txt` (trừ fd gắn `FD_CLOEXEC`). `execve` thành công không trả về vì code gọi nó đã bị ghi đè.",
        },
        {
          note: "`ls` ghi kết quả ra fd 1 (tức file) trong khi cha chặn ở `waitpid()`.",
          msgs: [{ par: [["C", "F", "write(1, …)"], ["bash", "K", "waitpid(101)", "warn"]] }],
          set: { bash: "chờ con ⏳", F: "có dữ liệu" },
          detail: "`ls` tưởng ghi ra màn hình, thực ra ghi vào file. Bash nằm ở trạng thái S (sleeping: ngủ chờ sự kiện) trong `waitpid`, nên không tốn CPU.",
        },
        {
          note: "`ls` gọi `exit(0)`, kernel trả bộ nhớ, đóng fd và báo `SIGCHLD` cho cha.",
          msgs: [["C", "K", "exit(0)"], ["K", "bash", "SIGCHLD", "ok"]],
          set: { C: "zombie (đã thoát)", T: "100: bash · 101: Z, status 0" },
          detail: "Kernel chỉ giữ bản ghi nhỏ (PID, exit status, thống kê tài nguyên) phòng khi cha muốn đọc. Lúc này 101 là zombie, hoàn toàn bình thường.",
        },
        {
          note: "`waitpid` trả về 101 và status 0, kernel xoá bản ghi.",
          msgs: [["K", "bash", "101, status 0", "ok"]],
          set: { bash: "$? = 0", C: "đã dọn", T: "100: bash" },
          good: ["bash", "T"],
          lesson: "Cha phải `wait()` mọi con nó sinh ra; đó là lời gọi duy nhất xoá zombie khỏi bảng process.",
          detail: "Bash đọc exit status vào `$?` rồi in prompt; PID 101 được trả lại.",
        },
      ],
    },
    {
      name: "Cha quên wait: zombie dồn lại",
      steps: [
        {
          note: "Một server gọi `fork` + `exec` cho mỗi request, nhưng không bao giờ `wait()`.",
          msgs: [["bash", "K", "fork() + exec"], ["K", "C", "PID 101", "ok"]],
          set: { bash: "server, không wait", C: "worker, PID 101", T: "100: server · 101" },
          detail: "Node bash ở đây là một server viết vội: chạy lệnh ngoài (ví dụ convert ảnh) cho mỗi request rồi quên `wait()`.",
        },
        {
          note: "Con `exit` xong, kernel báo `SIGCHLD` nhưng server bỏ qua.",
          msgs: [["C", "K", "exit(0)"], ["K", "bash", "SIGCHLD", "warn"]],
          set: { C: "zombie <defunct>", T: "100 · 101: Z" },
          bad: ["C"],
          detail: "`SIGCHLD` mặc định bị bỏ qua mà không dọn con (khác đặt tường minh `SIG_IGN`), nên bản ghi 101 nằm lại và `ps` hiện `Z` / `<defunct>`. `kill -9 101` vô tác dụng vì process đã chết.",
        },
        {
          note: "Hàng nghìn request sau, bảng process đầy zombie.",
          msgs: [["bash", "K", "fork()"], ["K", "bash", "EAGAIN", "err"]],
          set: { T: "100 · 101..N: Z (hết PID)", bash: "fork lỗi ✗" },
          bad: ["T", "bash"],
          detail: "Mỗi zombie giữ một PID; chạm `pid_max` hoặc `RLIMIT_NPROC` thì `fork()` trả `EAGAIN` dù CPU, RAM còn rảnh. Khó đoán vì CPU và RAM trông bình thường; chỉ số zombie ở dòng `Tasks` của `top` hoặc cột `STAT = Z` của `ps` mới lộ ra.",
        },
        {
          note: "Sửa: handler `SIGCHLD` lặp `waitpid(-1, WNOHANG)`, hoặc khi server chết thì init nhận nuôi và dọn.",
          msgs: [["bash", "K", "waitpid(-1, WNOHANG)"], ["K", "bash", "101, 102, … rồi 0", "ok"]],
          set: { T: "100: server", bash: "dọn xong ✓", C: "đã dọn" },
          good: ["bash", "T"],
          lesson: "Zombie không tốn RAM nhưng giữ PID; tích luỹ đủ nhiều thì `fork()` thất bại.",
          detail: "Phải lặp tới khi `waitpid` trả 0 vì signal chuẩn không xếp hàng, nhiều con chết gần nhau chỉ sinh một `SIGCHLD`. Trong container, PID 1 thường là app của bạn nên cần init nhỏ như `tini` để dọn zombie.",
        },
      ],
    },
  ],
});
