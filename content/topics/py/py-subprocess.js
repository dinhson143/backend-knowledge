// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows); output lấy từ lần chạy đó.
// Process con là chính `sys.executable` để code chạy giống nhau trên Linux, macOS, Windows. Câu ghi "chạy thử" là hành
// vi quan sát được; câu ghi "suy luận" docs không nói thẳng.
// Ranh giới: pipe, EOF, SIGPIPE ở tools-unix-shell; command injection ở code-secure-coding.
BK.topic({
  id: "py-subprocess",
  track: "py",
  section: "py-backend",
  title: "subprocess: Timeout, Pipe & Deadlock",
  goal: "Gọi lệnh ngoài có timeout, kiểm exit code và đọc output lớn mà không deadlock",
  needs: ["tools-unix-shell", "py-exceptions"],
  tldr: {
    t: "Gọi `subprocess.run([...])` với **list đối số**, `check=True` và **`timeout`**. Dùng PIPE thì đọc output bằng `communicate()` hoặc đọc dần; `wait()` khi output đầy pipe sẽ **deadlock**.",
    why: "Docs khuyên dùng `run()` cho mọi trường hợp nó xử lý được, chỉ xuống `Popen` khi cần hơn (https://docs.python.org/3/library/subprocess.html). `run()` mặc định `timeout=None` và `check=False`: lệnh treo thì chờ mãi, lệnh lỗi thì im lặng.",
  },
  story: {
    problem: "Worker gọi lệnh qua `Popen(stdout=PIPE)` rồi `wait()`; output vượt dung lượng pipe và hai process chờ nhau mãi.",
    idea: "Luôn đặt timeout, kiểm exit code, và có người đọc pipe song song với lúc chờ process kết thúc.",
    tradeoff: "`communicate()` giữ hết output trong RAM; output không giới hạn phải đọc dần hoặc ghi thẳng ra file.",
  },
  diagrams: [
    {
      src: "content/svg/py-subprocess-pipe-deadlock.svg",
      caption: "Pipe đầy chặn process con trong khi cha `wait()` chờ con thoát; `communicate()` đọc pipe trong lúc chờ nên không kẹt.",
      source: "https://docs.python.org/3/library/subprocess.html#subprocess.Popen.wait",
    },
  ],
  table: {
    head: ["Tham số của `run()`", "Mặc định", "Nên đặt"],
    rows: [
      {
        cells: ["`args`", "List hoặc chuỗi", "List: `[\"git\", \"log\", path]`, không ghép chuỗi"],
        why: "Docs ưu tiên truyền sequence vì module tự lo escape và quote đối số, ví dụ tên file có khoảng trắng (https://docs.python.org/3/library/subprocess.html#frequently-used-arguments). Command injection qua `shell=True`: xem Secure Coding căn bản.",
      },
      {
        cells: ["`check`", "`False`", "`True` để exit code khác 0 ném `CalledProcessError`"],
        why: "Exception giữ đối số, exit code, và stdout, stderr nếu đã capture (https://docs.python.org/3/library/subprocess.html#subprocess.run).",
      },
      {
        cells: ["`timeout`", "`None`, chờ mãi", "Luôn đặt số giây"],
        why: "Hết giờ thì `run()` kill process con, chờ nó thoát, rồi ném lại `TimeoutExpired` (https://docs.python.org/3/library/subprocess.html#subprocess.run).",
      },
      {
        cells: ["`capture_output`", "`False`", "`True` khi cần đọc stdout, stderr"],
        why: "Bật thì stdout và stderr đều thành PIPE, và không được truyền kèm `stdout` hay `stderr` (https://docs.python.org/3/library/subprocess.html#subprocess.run).",
      },
      ["`text`", "`False`, nhận `bytes`", "`True` hoặc `encoding=\"utf-8\"` để nhận `str`"],
      {
        cells: ["`env`", "`None`, kế thừa env của process cha", "Truyền dict khi cần env riêng cho process con"],
        why: "`env` khác `None` thì thay hoàn toàn env kế thừa, không cộng thêm (https://docs.python.org/3/library/subprocess.html#subprocess.run). Muốn thêm một biến thì truyền `{**os.environ, \"X\": \"1\"}`.",
      },
    ],
  },
  sections: [
    {
      title: "Vì sao `wait()` với PIPE bị deadlock",
      intro: "Bốn bước dẫn tới hai process chờ nhau; bỏ bất kỳ điều kiện nào thì không kẹt.",
      flow: true,
      points: [
        {
          t: "**Process con ghi vào pipe** — stdout là PIPE nên dữ liệu nằm trong buffer của kernel tới khi cha đọc.",
          why: "Pipe có dung lượng giới hạn; từ Linux 2.6.11 là 16 trang, tức 65.536 byte với trang 4096 byte (https://man7.org/linux/man-pages/man7/pipe.7.html).",
        },
        {
          t: "**Pipe đầy, con bị chặn** — lệnh ghi của con đứng ở `write()` nên con chưa thể thoát.",
          why: "Pipe đầy thì `write` chặn hoặc lỗi; người đọc phải đọc kịp để người ghi không bị chặn (https://man7.org/linux/man-pages/man7/pipe.7.html).",
        },
        {
          t: "**Cha gọi `wait()`, không đọc** — cha chờ con thoát, còn con chờ cha đọc pipe.",
          why: "Docs cảnh báo `wait()` deadlock khi dùng `stdout=PIPE` hoặc `stderr=PIPE` và con sinh đủ output làm đầy pipe (https://docs.python.org/3/library/subprocess.html#subprocess.Popen.wait).",
        },
        {
          t: "**Sửa bằng `communicate()`** — nó đọc mọi pipe tới EOF trong lúc chờ con thoát.",
          why: "Docs khuyên `communicate()` thay cho `.stdin.write`, `.stdout.read`, `.stderr.read` để không pipe nào đầy (https://docs.python.org/3/library/subprocess.html#subprocess.Popen.communicate). Chạy thử: con ghi 1.000.000 byte, `wait(timeout=2)` hết giờ, `communicate()` lấy đủ.",
        },
      ],
    },
    {
      title: "run an toàn, deadlock và cách đọc output lớn",
      code: {
        lang: "python",
        lines: [
          "import subprocess, sys",
          "",
          ["PY = sys.executable", "Process con là chính Python để chạy được mọi OS."],
          "name = \"a.txt; echo HACKED\"",
          "r = subprocess.run([PY, \"-c\", \"import sys; print(sys.argv[1])\", name],",
          "                   capture_output=True, text=True, check=True, timeout=5)",
          ["print(repr(r.stdout), r.returncode)", "→ `'a.txt; echo HACKED\\n' 0`: `;` chỉ là ký tự trong đối số."],
          "",
          "try:",
          "    subprocess.run([PY, \"-c\", \"import sys; sys.exit(3)\"], check=True, timeout=5)",
          "except subprocess.CalledProcessError as e:",
          ["    print(\"CalledProcessError\", e.returncode)", "→ `CalledProcessError 3`."],
          "",
          "try:",
          "    subprocess.run([PY, \"-c\", \"import time; time.sleep(10)\"], timeout=0.5)",
          "except subprocess.TimeoutExpired as e:",
          ["    print(\"TimeoutExpired\", e.timeout)", "→ `TimeoutExpired 0.5`: con đã bị kill."],
          "",
          "BIG = \"import sys; sys.stdout.write('x' * 1_000_000)\"",
          "p = subprocess.Popen([PY, \"-c\", BIG], stdout=subprocess.PIPE)",
          "try:",
          "    p.wait(timeout=2)",
          "except subprocess.TimeoutExpired:",
          ["    print(\"wait kẹt: pipe đầy\")", "→ in dòng này: con chờ ghi, cha chờ con."],
          "    out, _ = p.communicate()",
          ["    print(len(out), p.returncode)", "→ `1000000 0`."],
          "",
          "LINES = \"for i in range(100_000): print('line', i)\"",
          "n = 0",
          "with subprocess.Popen([PY, \"-c\", LINES], stdout=subprocess.PIPE,",
          ["                      stderr=subprocess.STDOUT, text=True) as p:", "Gộp stderr vào stdout: chỉ còn một pipe."],
          ["    for line in p.stdout:", "Đọc dần, RAM chỉ giữ một dòng."],
          "        n += 1",
          ["print(n, p.returncode)", "→ `100000 0`."],
          "",
          "p = subprocess.Popen([PY, \"-c\", \"import time; time.sleep(10)\"], stdout=subprocess.PIPE)",
          "try:",
          "    p.communicate(timeout=0.5)",
          "except subprocess.TimeoutExpired:",
          ["    print(\"còn sống:\", p.poll() is None)", "→ `còn sống: True`."],
          "    p.kill()",
          "    p.communicate()",
          ["    print(\"returncode\", p.returncode)", "→ Windows `1`; Linux, macOS `-9`."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**`communicate(timeout=...)` hết giờ không kill con**: bắt `TimeoutExpired`, gọi `kill()`, rồi `communicate()` lần nữa.",
      why: "Đây là mẫu docs đưa cho `Popen.communicate`; `run()` đã tự làm việc này (https://docs.python.org/3/library/subprocess.html#subprocess.Popen.communicate). Gọi `communicate()` lần hai để lấy phần output còn lại và dọn process.",
    },
    {
      t: "**Output không giới hạn**: đừng dùng `communicate()`; ghi stdout ra file hoặc đọc dần từng dòng.",
      why: "`communicate()` đệm toàn bộ dữ liệu trong bộ nhớ (https://docs.python.org/3/library/subprocess.html#subprocess.Popen.communicate). Suy luận: đọc dần `for line in p.stdout` an toàn khi chỉ có một pipe (`stderr=STDOUT`, không stdin), nhưng vòng đọc này không có timeout.",
    },
    {
      t: "**`returncode` âm `-N`** nghĩa là con bị signal `N` giết, chỉ trên POSIX.",
      why: "Trên POSIX `kill()` gửi SIGKILL nên `returncode` là `-9`; trên Windows `kill()` là alias của `terminate()` (https://docs.python.org/3/library/subprocess.html#subprocess.Popen.returncode). Chạy thử trên Windows: `returncode` là `1`.",
    },
    {
      t: "**Timeout chỉ kill process con trực tiếp**; process cháu do con sinh ra có thể còn chạy.",
      why: "Suy luận: docs nói `kill()` gửi SIGKILL tới process con, không nói gì về cháu. Trên POSIX có thể chạy với `start_new_session=True` rồi `os.killpg` cả nhóm (https://docs.python.org/3/library/subprocess.html#popen-constructor).",
    },
    {
      t: "**Code `async` dùng `asyncio.create_subprocess_exec`**, không gọi `subprocess.run` trực tiếp trên event loop.",
      why: "`subprocess.run` chặn tới khi con thoát nên chặn cả loop. Bản asyncio có cùng cảnh báo deadlock của `wait()` với PIPE và khuyên `communicate()` (https://docs.python.org/3/library/asyncio-subprocess.html). Xem asyncio Pitfalls & Debug Mode.",
    },
  ],
  tips: [
    { t: "Hỏi \"gọi lệnh ngoài an toàn thế nào?\": list đối số, `check=True`, `timeout`, đọc output bằng `communicate()`.", why: "Bốn ý này chặn lần lượt injection, lỗi im lặng, treo vô hạn và deadlock pipe." },
  ],
  cards: [
    ["Vì sao `Popen(stdout=PIPE).wait()` có thể treo mãi?", "Con ghi đầy pipe rồi chờ cha đọc, còn cha chờ con thoát. Dùng `communicate()`."],
    ["`run(timeout=5)` và `communicate(timeout=5)` khác gì khi hết giờ?", "`run()` tự kill và chờ con rồi ném `TimeoutExpired`; `communicate()` không kill, bạn phải tự `kill()`."],
    ["Truyền `env={\"X\": \"1\"}` thì process con còn `PATH` không?", "Không. `env` thay hoàn toàn env kế thừa; muốn thêm biến thì truyền `{**os.environ, \"X\": \"1\"}`."],
  ],
});
