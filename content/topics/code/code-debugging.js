BK.topic({
  id: "code-debugging",
  track: "code",
  section: "code-testing",
  title: "Debug có hệ thống",
  goal: "Tái hiện, thu hẹp, chia đôi bằng git bisect để tìm bug",
  tldr: {
    t: "Debug là vòng lặp: tái hiện chắc chắn, thu hẹp, kiểm một giả thuyết bằng một thay đổi, rồi sửa kèm regression test. Chia đôi là công cụ chính.",
    why: "Chia đôi cho log₂ bước: khoảng 675 commit cần tầm 10 bước (https://git-scm.com/docs/git-bisect). Test giữ lại chứng minh đã sửa đúng nguyên nhân.",
  },
  story: {
    problem: "API lỗi 500 với 2% request; dev đoán, thêm `try/except`, lỗi giảm nhưng dữ liệu bắt đầu sai.",
    idea: "Lấy input tái hiện 100% từ log, `git bisect` ra commit, rồi bước qua bằng debugger tới dòng sai đầu tiên.",
    tradeoff: "Chậm hơn đoán khi bug dễ; bug chỉ có ở production cần đầu tư log và observability trước.",
  },
  diagrams: [
    {
      src: "content/svg/code-debugging-loop.svg",
      caption: "Vòng năm bước để debug, giả thuyết sai thì quay lại thu hẹp, và git bisect chia đôi khoảng 675 commit trong khoảng 10 bước.",
      source: "https://git-scm.com/docs/git-bisect",
    },
  ],
  points: [
    {
      t: "**`git bisect`**: `start`, `bad` (hiện tại hỏng), `good <tag>` (bản cũ đúng); Git checkout commit giữa, bạn đáp `good`/`bad`; xong thì `reset`.",
      why: "n commit cần khoảng log₂ n bước (https://git-scm.com/docs/git-bisect). Tìm commit làm *thay đổi* hành vi thì dùng `old`/`new`.",
    },
    {
      t: "**`git bisect run <lệnh>`**: thoát 0 là good, 1–127 (trừ 125) là bad, 125 là bỏ qua; ≥ 128 dừng bisect.",
      why: "Commit cũ chưa có file test mới nên pytest thoát khác 0, bị tính là bad (https://docs.pytest.org/en/stable/reference/exit-codes.html). Đặt script test ngoài repo hoặc để untracked.",
    },
    {
      t: "**Debugger thay `print`**: `breakpoint()` (Python 3.7+); trong pdb dùng `p`, `n`, `s`, `w`, `u`/`d`, `c`.",
      why: "`PYTHONBREAKPOINT=0` biến mọi `breakpoint()` thành no-op, lỡ quên cũng không treo CI (https://peps.python.org/pep-0553/). Tài liệu pdb: https://docs.python.org/3/library/pdb.html.",
    },
    "**Post-mortem**: `python -m pdb script.py` dừng đúng khung ném lỗi khi crash; trong REPL dùng `pdb.pm()`.",
    {
      t: "**Treo, không crash**: `faulthandler.dump_traceback_later(60)` in traceback mọi thread; Unix: `faulthandler.register(signal.SIGUSR1)` rồi `kill -USR1 <pid>`.",
      why: "`faulthandler` viết bằng C nên vẫn in được khi deadlock (https://docs.python.org/3/library/faulthandler.html). `register()` không có trên Windows.",
    },
    {
      t: "**Bug production**: tìm request id, lấy payload và phiên bản code, tái hiện ở local. Không gắn debugger vào process production.",
      why: "Debugger dừng cả process nên mọi request khác treo theo.",
    },
    "**Con vịt cao su**: nói từng dòng code làm gì; chỗ bạn ngập ngừng thường là giả định sai.",
  ],
  sections: [
    {
      title: "Vòng năm bước để debug",
      intro: "Đi theo thứ tự này; mỗi bước có dấu hiệu cho biết bạn làm đúng.",
      as: "flow",
      flow: true,
      table: {
        head: ["Bước", "Làm gì", "Dấu hiệu làm đúng"],
        rows: [
          {
            cells: ["Đọc lỗi", "Đọc hết thông điệp và stack trace.", "Nói được \"lỗi X ở dòng Y\"."],
            why: "Traceback Python in khung gần nhất ở cuối; có `__cause__` thì in cả lỗi gốc (https://docs.python.org/3/library/exceptions.html).",
          },
          {
            cells: ["Tái hiện", "Gói lỗi thành một lệnh chạy được: script, test đỏ, `curl`.", "Chạy 10 lần đỏ 10 lần."],
            why: "Không tái hiện thì không kiểm được giả thuyết. Lúc đỏ lúc xanh là manh mối: phụ thuộc thời gian, thứ tự hoặc state chung.",
          },
          {
            cells: ["Thu hẹp", "Tìm input nhỏ nhất, commit hỏng, dòng sai.", "Còn một input, một commit, một hàm."],
            why: "So bản chạy được với bản hỏng thường nhanh hơn đọc code từ đầu.",
          },
          {
            cells: ["Giả thuyết", "Nêu giả thuyết rồi đổi **một** thứ để kiểm.", "Dự đoán đúng hoặc sai rõ ràng."],
            why: "Đổi nhiều thứ cùng lúc thì không biết thay đổi nào có tác dụng.",
          },
          {
            cells: ["Sửa và khoá lại", "Viết test đỏ tái hiện bug, rồi sửa cho xanh.", "Test đỏ trước khi sửa, xanh sau."],
            why: "Test đỏ trước chứng minh nó bắt đúng bug. Sửa triệu chứng mà không hiểu nguyên nhân chỉ dời bug đi chỗ khác.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        "**Sửa triệu chứng**: thêm `if x is None: return` mà không hỏi vì sao `x` là `None`; bug chỉ dời chỗ nổ.",
        {
          t: "**Heisenbug**: thêm `print` hay chạy debugger thì bug biến mất.",
          why: "Đổi thời gian chạy làm race condition không còn xuất hiện, nên hãy tìm ở phía concurrency.",
        },
        "**Tin giả định chưa kiểm**: in config đang dùng, xem `pip freeze`, `git log` rẻ hơn đi lạc nửa ngày.",
      ],
    },
  ],
  tips: [
    "Vòng coding: code sai thì đừng sửa ngẫu nhiên; trace tay một input nhỏ, nói to giá trị biến sau mỗi vòng.",
    "Behavioral \"kể về bug khó\": kể theo triệu chứng, tái hiện, thu hẹp, nguyên nhân gốc, cách sửa và ngăn tái diễn.",
  ],
  cards: [
    ["`git bisect` cần bao nhiêu bước cho khoảng 1.000 commit?", "Khoảng 10, vì mỗi bước chia đôi (2¹⁰ = 1024)."],
    ["Mã thoát trong `git bisect run` nghĩa là gì?", "0 = good, 1–127 trừ 125 = bad, 125 = bỏ qua; mã khác làm dừng bisect."],
    ["Process Python bị treo, xem kẹt ở đâu thế nào?", "`faulthandler.dump_traceback_later(timeout)` hoặc `register(SIGUSR1)` rồi gửi tín hiệu: in traceback mọi thread."],
  ],
});
