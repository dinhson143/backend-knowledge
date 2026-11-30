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
  sections: [
    {
      title: "Chạy một lệnh: bốn lời gọi nối tiếp",
      intro: "Cha `fork()` ra con, con `execve()` chương trình mới rồi `exit()`, cha `waitpid()` để nhận exit status.",
      as: "flow",
      flow: true,
      table: {
        head: ["Lời gọi", "Làm gì", "Trả về"],
        rows: [
          {
            cells: ["`fork()`", "Tạo con là bản sao của cha.", "Cha nhận PID con, con nhận 0, lỗi là -1."],
            why: "Copy-on-write nên chỉ chép page table chứ không chép RAM (https://man7.org/linux/man-pages/man2/fork.2.html). Giá trị trả về là cách duy nhất để mỗi bên biết mình là cha hay con.",
          },
          {
            cells: ["`execve(path, argv, envp)`", "Thay chương trình đang chạy bằng chương trình mới.", "Thành công thì **không trả về**; lỗi là -1."],
            why: "PID giữ nguyên, fd vẫn mở trừ khi có `FD_CLOEXEC` (https://man7.org/linux/man-pages/man2/execve.2.html). Nhờ fd sống qua `exec` mà shell redirect được.",
          },
          {
            cells: ["`exit(code)`", "Đóng fd, trả bộ nhớ, gửi `SIGCHLD` cho cha.", "Không trả về."],
            why: "Process chuyển sang zombie: bản ghi còn lại chỉ giữ exit status và một PID. Zombie gần như không tốn RAM, nhưng hết PID thì không tạo được process mới.",
          },
          {
            cells: ["`waitpid(pid, &status, flags)`", "Đọc exit status của con và xoá zombie.", "PID con; `WNOHANG` mà con chưa xong thì 0."],
            why: "Đây là lời gọi duy nhất xoá được zombie (https://man7.org/linux/man-pages/man2/wait.2.html). Cha không gọi thì bản ghi zombie còn mãi, tới khi cha chết và init dọn thay.",
          },
        ],
      },
    },
    {
      title: "Trạng thái, zombie, container và bẫy",
      points: [
        {
          t: "**Trạng thái process**: Running, Ready, Blocked, cộng zombie; cột `STAT` của `ps` hiện R, S, D, T, Z.",
          why: "`D` là chờ I/O không ngắt được, kể cả `kill -9` cũng phải đợi (https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-intro.pdf; https://man7.org/linux/man-pages/man5/proc_pid_status.5.html).",
        },
        {
          t: "**`ls -l > out.txt`**: shell `fork()`, con đổi fd 1 sang file rồi `execve`, cha `waitpid()`.",
          why: "Con `open` file, `dup2(fd, 1)`, rồi mới `execve`; cha đọc exit code vào `$?`. `ls` vẫn chỉ ghi ra fd 1 như mọi khi, vì shell đã sửa bảng fd giữa `fork` và `exec`.",
        },
        {
          t: "**Zombie** hiện `Z` hoặc `<defunct>` và không `kill` được vì đã chết.",
          why: "Chỉ cha `wait()` hoặc cha chết (init dọn) mới xoá được. Zombie tích luỹ tới `pid_max` hay `RLIMIT_NPROC` thì `fork()` trả `EAGAIN`.",
        },
        {
          t: "**Orphan** là con mà cha đã chết; init hoặc subreaper nhận nuôi và dọn.",
          why: "Process có thể tự nhận làm subreaper bằng `PR_SET_CHILD_SUBREAPER` (https://man7.org/linux/man-pages/man2/prctl.2.html).",
        },
        {
          t: "**PID 1 trong container** nhận nuôi mọi orphan, và chỉ nhận signal đã cài handler.",
          why: "App thường là PID 1 của namespace nhưng không `wait()` orphan, và kernel bảo vệ init (https://man7.org/linux/man-pages/man7/pid_namespaces.7.html). `docker run --init` chạy `docker-init` (xây trên `tini`) để chuyển signal và dọn con (https://docs.docker.com/reference/cli/docker/container/run/).",
        },
        {
          t: "**Dọn con đúng**: handler `SIGCHLD` lặp `waitpid(-1, &st, WNOHANG)` tới khi trả 0.",
          why: "Nhiều con chết gần nhau chỉ sinh một `SIGCHLD`, nên một lần `waitpid` bỏ sót zombie. Cách khác là đặt `SIGCHLD` thành `SIG_IGN`, nhưng khi đó không đọc được exit code.",
        },
        {
          t: "**`fork` trong process nhiều thread**: con chỉ có thread đã gọi `fork`.",
          why: "Con vẫn chép cả trạng thái mutex. Thread khác đang giữ lock của `malloc` lúc fork thì con treo vĩnh viễn ở lần `malloc` đầu.",
        },
      ],
    },
    {
      title: "Trên Linux và trong các ngôn ngữ",
      table: {
        head: ["Ở đâu", "Tạo process con thế nào", "Điều cần biết"],
        rows: [
          {
            cells: ["Linux, glibc", "`fork()` thực chất gọi `clone()`.", "`strace` hiện `clone`, `execve`, `wait4`."],
            why: "Từ glibc 2.3.3, wrapper `fork()` gọi `clone(2)` và chạy handler `pthread_atfork`.",
          },
          {
            cells: ["Python `multiprocessing`", "Ba cách: `spawn`, `fork`, `forkserver`.", "Linux mặc định `forkserver` từ 3.14."],
            why: "Forkserver là process single-thread chuyên fork (https://docs.python.org/3/library/multiprocessing.html). `os.fork()` trong process nhiều thread bị cảnh báo từ 3.12. Cần `if __name__ == \"__main__\":` và đối số pickle được.",
          },
          {
            cells: ["Node.js", "`child_process.spawn`, `exec`, `fork`.", "Nghe `exit`/`close`, đọc hoặc bỏ stdout."],
            why: "Pipe stdio đầy mà không ai đọc thì con bị chặn; không cần output thì dùng `{ stdio: 'ignore' }` (https://nodejs.org/api/child_process.html).",
          },
          {
            cells: ["Go, Java", "`os/exec` và `ProcessBuilder`: fork rồi exec.", "Phải `Wait`/`waitFor` và đọc hết stdout trước."],
            why: "Sau `Start` phải gọi `Wait` để giải phóng tài nguyên (https://pkg.go.dev/os/exec). Bỏ qua thì con thành zombie; không đọc stdout thì lệnh treo.",
          },
        ],
      },
    },
  ],
  tips: [
    "Gõ một lệnh thì kể 4 nhịp: shell parse, `fork`, con chỉnh fd rồi `exec`, cha `wait`, rồi chốt bằng zombie.",
    "Zombie **gần như không tốn RAM** nhưng giữ PID; nguy hiểm khi tích luỹ.",
  ],
  related: [],
  cards: [
    ["Vì sao Unix tách `fork` và `exec`?", "Để con chỉnh fd, pipe, biến môi trường giữa hai lời gọi; chương trình được exec không cần biết redirect."],
    ["Zombie là gì, dọn thế nào?", "Con đã chết nhưng cha chưa `wait()`. Cho cha `waitpid()`, hoặc cha chết để init dọn. `kill` vô tác dụng."],
    ["Vì sao app làm PID 1 dễ sinh zombie?", "PID 1 nhận nuôi mọi orphan mà app không `wait()`. Dùng `tini` hoặc `--init`."],
  ],
});
