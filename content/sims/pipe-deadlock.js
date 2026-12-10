BK.sim({
  id: "pipe-deadlock",
  title: "subprocess: wait() với PIPE đầy thì cha và con chờ nhau",
  topics: ["py-subprocess"],
  scenario: "Script Python chạy một lệnh in ra 1.000.000 byte với `stdout=PIPE`; so `p.wait()` với `p.communicate()`.",
  context: "Output của con nằm trong **buffer pipe của kernel** tới khi cha đọc; trên Linux buffer là 65.536 byte (16 trang 4096 byte) (https://man7.org/linux/man-pages/man7/pipe.7.html). Pipe đầy thì `write()` của con bị chặn. Docs cảnh báo `wait()` deadlock trong đúng tình huống này (https://docs.python.org/3/library/subprocess.html#subprocess.Popen.wait).",
  nodes: [
    { id: "parent", x: 120, y: 80, label: "Process cha", s: "Popen(stdout=PIPE)" },
    { id: "pipe", x: 400, y: 220, label: "Pipe (kernel)", w: 160, s: "0 / 65.536 B" },
    { id: "child", x: 680, y: 80, label: "Process con", s: "cần ghi 1.000.000 B" },
  ],
  h: 300,
  variants: [
    {
      name: "p.wait()",
      steps: [
        {
          note: "Cha tạo con với `stdout=PIPE` rồi gọi `p.wait()` — chờ con thoát, **không đọc** pipe.",
          msgs: [["parent", "child", "fork + exec"]],
          set: { parent: "wait() · không đọc" },
        },
        {
          note: "Con ghi output vào pipe; kernel giữ trong buffer.",
          msgs: [["child", "pipe", "write 65.536 B"]],
          set: { pipe: "65.536 / 65.536 B · đầy", child: "đã ghi 65.536 B" },
          detail: "Dữ liệu chỉ rời buffer khi có người đọc đầu bên kia.",
        },
        {
          note: "Pipe **đầy**: lần `write()` tiếp theo của con bị chặn, con không thể chạy tới chỗ thoát.",
          msgs: [["child", "pipe", "write …", "err"]],
          set: { child: "kẹt ở write()" },
          bad: ["child"],
        },
        {
          note: "Cha chờ con thoát, con chờ cha đọc: **deadlock**, không bên nào chạy tiếp.",
          set: { parent: "kẹt ở wait()" },
          bad: ["parent", "child"],
          detail: "Output nhỏ hơn 64 KiB thì không thấy lỗi, nên bug chỉ lộ ra khi dữ liệu thật lớn lên. Có `wait(timeout=2)` thì ít nhất nhận `TimeoutExpired` thay vì treo mãi.",
          lesson: "Dùng PIPE mà không đọc thì pipe đầy làm con kẹt ở `write()`, còn cha kẹt ở `wait()`.",
        },
      ],
    },
    {
      name: "p.communicate()",
      steps: [
        {
          note: "Cha tạo con với `stdout=PIPE` rồi gọi `p.communicate()`.",
          msgs: [["parent", "child", "fork + exec"]],
          set: { parent: "communicate() · đọc pipe" },
        },
        {
          note: "Con ghi vào pipe; `communicate()` **đọc ra** ngay trong lúc chờ con thoát, nên buffer trống lại trước khi con bị chặn.",
          msgs: [["child", "pipe", "write 65.536 B"], ["pipe", "parent", "read 65.536 B", "ok"]],
          set: { pipe: "0 / 65.536 B" },
          detail: "`communicate()` đọc mọi pipe tới EOF trong lúc chờ con thoát, nên không pipe nào đầy.",
        },
        {
          note: "Lặp lại tới khi con ghi xong 1.000.000 byte và thoát; cha nhận đủ output.",
          msgs: [["child", "pipe", "write phần còn lại"], ["pipe", "parent", "read tới EOF", "ok"], ["child", "parent", "exit 0", "ok"]],
          set: { child: "exit 0", parent: "nhận 1.000.000 B" },
          good: ["parent", "child"],
          detail: "Đổi lại, `communicate()` giữ toàn bộ output trong RAM; output không giới hạn thì đọc dần từng dòng hoặc ghi thẳng ra file.",
          lesson: "Ai mở PIPE thì phải đọc nó trong lúc chờ: `communicate()` làm việc đó, `wait()` thì không.",
        },
      ],
    },
  ],
});
