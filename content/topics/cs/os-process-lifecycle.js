BK.topic({
  id: "os-process-lifecycle",
  track: "cs",
  section: "cs-os",
  title: "Process: fork, exec, zombie",
  goal: "Kể chuyện gì xảy ra khi chạy một lệnh và dọn zombie process",
  tldr: {
    t: "Shell chạy lệnh bằng `fork()`, con gọi `execve()`, cha gọi `wait()`. Con chết mà cha chưa `wait()` thành **zombie**; cha chết trước thì con thành **orphan**, init nhận nuôi.",
    why: "Tách `fork` khỏi `exec` cho con chỉnh fd ở giữa, nên shell làm được redirect và pipe (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-api.pdf). Zombie giữ exit status tới khi cha đọc.",
  },
  story: {
    problem: "Server chạy lệnh ngoài mỗi request; vài ngày sau `ps` đầy `<defunct>` và `fork()` báo `EAGAIN`.",
    idea: "Cha phải `wait()` mọi con, hoặc nhờ init biết dọn (subreaper, `tini`) làm thay.",
    tradeoff: "`fork()` rẻ nhờ copy-on-write nhưng nguy hiểm trong process nhiều thread, nên runtime chuyển sang spawn hoặc forkserver.",
  },
  diagrams: [
    {
      src: "content/svg/os-process-lifecycle-states.svg",
      caption: "Ready, Running, Blocked do scheduler và I/O quyết; sau `exit()` là zombie tới khi cha `wait()`.",
      source: "https://man7.org/linux/man-pages/man2/wait.2.html",
    },
  ],
  table: {
    head: ["Lời gọi", "Làm gì", "Trả về"],
    rows: [
      {
        cells: ["`fork()`", "Tạo con là bản sao của cha (copy-on-write)", "Cha nhận PID con, con nhận 0, lỗi -1"],
        why: "Giá trị trả về là cách duy nhất để mỗi bên biết mình là ai. Giá chính còn lại là chép page table (https://man7.org/linux/man-pages/man2/fork.2.html).",
      },
      {
        cells: ["`execve(path, argv, envp)`", "Thay chương trình bằng chương trình mới", "Thành công thì **không trả về**; lỗi -1"],
        why: "PID giữ nguyên, fd vẫn mở trừ khi có `FD_CLOEXEC` (https://man7.org/linux/man-pages/man2/execve.2.html). Fd sống qua `exec` nên redirect hoạt động.",
      },
      {
        cells: ["`waitpid(pid, &status, flags)`", "Đọc exit status, xoá bản ghi zombie", "PID con; `WNOHANG` mà chưa xong thì 0"],
        why: "Lời gọi duy nhất xoá zombie (https://man7.org/linux/man-pages/man2/wait.2.html).",
      },
      {
        cells: ["`exit(code)`", "Đóng fd, trả bộ nhớ, gửi `SIGCHLD`", "Không trả về"],
        why: "Zombie gần như không tốn RAM, nhưng giữ một PID; hết PID thì không tạo được process mới.",
      },
    ],
  },
  points: [
    {
      t: "**Trạng thái process**: Running, Ready, Blocked, cộng zombie. Cột `STAT` của `ps`: R, S, D, T, Z.",
      why: "`D` là chờ I/O không ngắt được, kể cả `kill -9` cũng phải đợi (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-intro.pdf; https://man7.org/linux/man-pages/man5/proc_pid_status.5.html).",
    },
    {
      t: "**`ls -l > out.txt`**: bash `fork()`; con `open`, `dup2(fd, 1)` rồi `execve`; cha `waitpid()` và đọc exit code vào `$?`.",
      why: "`ls` chỉ ghi ra fd 1 như mọi khi. Shell sửa bảng fd giữa `fork` và `exec`.",
    },
    {
      t: "**Zombie** hiện `Z` hoặc `<defunct>`. Không `kill` được vì đã chết; cha phải `wait()`, hoặc cha chết để init dọn.",
      why: "Zombie tích luỹ tới `pid_max` hay `RLIMIT_NPROC` thì `fork()` trả `EAGAIN`.",
    },
    {
      t: "**Orphan**: cha chết trước, con được init hoặc subreaper (`PR_SET_CHILD_SUBREAPER`) nhận nuôi và dọn.",
    },
    {
      t: "**PID 1 trong container**: app thường là PID 1 nên nhận nuôi mọi orphan, và chỉ nhận signal đã cài handler.",
      why: "Kernel bảo vệ init của namespace (https://man7.org/linux/man-pages/man7/pid_namespaces.7.html). `docker run --init` chạy `docker-init` (xây trên `tini`) để chuyển signal và dọn con (https://docs.docker.com/reference/cli/docker/container/run/).",
    },
    {
      t: "**Dọn con đúng**: handler `SIGCHLD` lặp `waitpid(-1, &st, WNOHANG)` tới khi trả 0, hoặc đặt `SIGCHLD` thành `SIG_IGN`.",
      why: "Nhiều con chết gần nhau chỉ sinh một `SIGCHLD`, nên phải lặp. `SIG_IGN` thì không đọc được exit code.",
    },
    {
      t: "**fork trong process nhiều thread**: con chỉ có thread đã gọi `fork`, nhưng chép cả trạng thái mutex.",
      why: "Thread khác đang giữ lock của `malloc` thì con treo vĩnh viễn ở lần `malloc` đầu.",
    },
  ],
  sections: [
    {
      title: "Trên Linux và trong các ngôn ngữ",
      table: {
        head: ["Ở đâu", "Tạo process con thế nào", "Điều cần biết"],
        rows: [
          {
            cells: ["Linux, glibc", "`fork()` thực chất gọi `clone()`", "`strace` hiện `clone`, `execve`, `wait4`"],
            why: "Từ glibc 2.3.3, wrapper `fork()` gọi `clone(2)` và chạy handler `pthread_atfork`.",
          },
          {
            cells: ["Python `multiprocessing`", "`spawn`, `fork`, `forkserver`; Linux mặc định `forkserver` từ 3.14", "`os.fork()` nhiều thread cảnh báo từ 3.12"],
            why: "Forkserver là process single-thread chuyên fork (https://docs.python.org/3/library/multiprocessing.html). Cần `if __name__ == \"__main__\":` và đối số pickle được.",
          },
          {
            cells: ["Node.js", "`child_process.spawn/exec/fork`", "Nghe `exit`/`close`, đọc hoặc bỏ stdout"],
            why: "Pipe stdio đầy mà không ai đọc thì con bị chặn; không cần output thì `{ stdio: 'ignore' }` (https://nodejs.org/api/child_process.html).",
          },
          {
            cells: ["Go, Java", "`os/exec` và `ProcessBuilder`: fork + exec", "Phải `Wait`/`waitFor`, đọc hết stdout trước"],
            why: "Sau `Start` phải gọi `Wait` để giải phóng tài nguyên (https://pkg.go.dev/os/exec). Bỏ qua thì con thành zombie; không đọc stdout thì lệnh treo.",
          },
        ],
      },
    },
  ],
  tips: [
    "Gõ một lệnh thì kể 4 nhịp: shell parse, `fork`, con chỉnh fd rồi `exec`, cha `wait`. Kết bằng một câu về zombie.",
    "Zombie **gần như không tốn RAM** nhưng giữ PID; nguy hiểm khi tích luỹ.",
  ],
  related: ["fork-exec"],
  cards: [
    ["Vì sao Unix tách `fork` và `exec`?", "Để con chỉnh fd, pipe, biến môi trường giữa hai lời gọi; chương trình được exec không cần biết redirect."],
    ["Zombie là gì, dọn thế nào?", "Con đã chết nhưng cha chưa `wait()`. Cho cha `waitpid()`, hoặc cha chết để init dọn. `kill` vô tác dụng."],
    ["Vì sao app làm PID 1 dễ sinh zombie?", "PID 1 nhận nuôi mọi orphan mà app không `wait()`. Dùng `tini` hoặc `--init`."],
  ],
});
