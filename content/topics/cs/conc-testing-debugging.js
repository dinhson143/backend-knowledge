BK.topic({
  id: "conc-testing-debugging",
  track: "cs",
  section: "cs-os",
  title: "Test & debug concurrency",
  goal: "Bắt race bằng race detector, stress test và đọc thread dump",
  needs: ["conc-race-condition"],
  tldr: {
    t: "Test xanh không chứng minh hết race. **Race detector** bắt truy cập chưa đồng bộ, **stress test** tăng số lần xen kẽ, thread dump chỉ ai chờ ai khi treo.",
    why: "Race chỉ lộ khi thứ tự xen kẽ xấu thật sự xảy ra. Công cụ không làm code đúng, chỉ làm thứ tự xấu dễ gặp hơn.",
  },
  story: {
    problem: "CI xanh 1.000 lần, production treo mỗi tuần một lần, restart thì hết, không ai biết thread nào kẹt.",
    idea: "Chạy test dưới race detector, ép nhiều thread xuất phát cùng lúc, và lấy thread dump ngay lúc treo.",
    tradeoff: "Race detector làm chậm và tốn RAM gấp nhiều lần, nên chạy trong CI riêng, không bật ở production.",
  },
  diagrams: [
    {
      src: "content/svg/conc-testing-debugging-dump-stress.svg",
      caption: "Lock đang giữ và đang chờ trong thread dump nối thành đồ thị chờ có vòng, còn barrier ép thread chạy chồng nhau để khe race mở ra.",
      source: "https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html",
    },
  ],
  table: {
    head: ["Công cụ", "Bắt được", "Giá", "Lệnh"],
    rows: [
      {
        cells: ["Go race detector", "Data race thật sự xảy ra lúc chạy", "RAM 5–10×, thời gian 2–20×", "`go test -race ./...`"],
        why: "Chỉ thấy race trên nhánh code đã chạy; chạy binary `-race` dưới tải thật để phủ rộng hơn (https://go.dev/doc/articles/race_detector).",
      },
      {
        cells: ["ThreadSanitizer (C, C++)", "Data race", "Chậm 5–15×, RAM 5–10×", "`clang -fsanitize=thread -g -O1`"],
        why: "Mọi code phải build cùng cờ; thư viện chưa instrument có thể làm sót race hoặc báo nhầm (https://clang.llvm.org/docs/ThreadSanitizer.html).",
      },
      {
        cells: ["Thread dump JVM", "Deadlock, thread kẹt, lock đang giữ", "Gần như không", "`jcmd <pid> Thread.print -l`"],
        why: "`-l` in thêm lock của `java.util.concurrent` (https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html). `jstack` vẫn chạy nhưng tài liệu ghi là experimental, unsupported.",
      },
      {
        cells: ["Python `faulthandler`", "Stack mọi thread lúc treo", "Gần như không", "`dump_traceback_later(30)`, `register(SIGUSR1)`"],
        why: "`register` không có trên Windows; bật sớm bằng `python -X faulthandler` (https://docs.python.org/3/library/faulthandler.html).",
      },
    ],
  },
  points: [
    {
      t: "**Race detector im lặng chưa chắc hết race.** Nó chỉ thấy code đã chạy; nhánh thiếu test thì vẫn sót.",
      why: "Nó cũng không bắt race condition ở mức logic (check-then-act có lock từng bước) vì không có data race.",
    },
    {
      t: "**Stress test: cho mọi thread xuất phát cùng lúc** bằng barrier, lặp hàng trăm lần, chạy nhiều thread hơn số core.",
      why: "Thread khởi động lệch nhau thì gần như chạy tuần tự, khe race không bao giờ mở. Xem Barrier & Latch.",
    },
    {
      t: "**Test có thời gian thì tiêm đồng hồ giả** thay vì `sleep`. Test chờ thì luôn có timeout và kiểm `is_alive()` sau `join(timeout)`.",
      why: "`sleep` làm test chậm mà vẫn không chắc thứ tự; thiếu timeout thì test treo cả CI thay vì báo đỏ.",
    },
    {
      t: "**Đọc thread dump tìm deadlock**: tìm các thread BLOCKED, mỗi cái giữ một lock và chờ lock của cái kế tiếp thành vòng.",
      why: "JVM tự tìm vòng này qua `ThreadMXBean.findDeadlockedThreads()`, nhưng bỏ qua vòng có virtual thread (https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html).",
    },
    {
      t: "**Lấy hai, ba dump cách nhau vài giây.** Thread kẹt cùng một chỗ qua mọi dump mới là nghi phạm.",
      why: "Một dump chỉ là ảnh chụp; thread đang chạy bình thường cũng có thể đứng ở đó đúng lúc chụp.",
    },
    {
      t: "**Bug biến mất khi thêm log hoặc debugger** là dấu hiệu race: log thêm I/O và lock, đổi thứ tự xen kẽ.",
      why: "Sửa bằng cách tìm dữ liệu chung chưa được bảo vệ, không phải giữ lại dòng log.",
    },
  ],
  sections: [
    {
      title: "Đọc thread dump tìm deadlock",
      flow: true,
      points: [
        {
          t: "**Lấy hai, ba dump** cách nhau vài giây bằng `jcmd <pid> Thread.print -l`.",
          why: "`-l` in thêm lock của `java.util.concurrent` (https://docs.oracle.com/en/java/javase/21/docs/specs/man/jcmd.html). Một dump chỉ là ảnh chụp; thread chạy bình thường cũng có thể đứng ở đó đúng lúc chụp.",
        },
        {
          t: "**Lọc thread BLOCKED** đứng cùng một chỗ qua mọi dump.",
          why: "Thread kẹt thật thì stack không đổi giữa các lần chụp. Thread đổi chỗ là đang chạy, chỉ chậm.",
        },
        {
          t: "**Ghi lock đang giữ** (`locked`) và lock đang chờ (`waiting to lock`) của từng thread.",
          why: "Địa chỉ lock như `<0xA1>` là chìa khoá để nối các thread với nhau. Thiếu `-l` thì lock của `ReentrantLock` có thể không hiện.",
        },
        {
          t: "**Nối thành đồ thị chờ**; có vòng là deadlock, sửa bằng thứ tự lấy lock cố định.",
          why: "Mỗi thread giữ một lock và chờ lock của thread kế tiếp, vòng khép thì không ai đi tiếp. JVM tự tìm vòng này qua `ThreadMXBean.findDeadlockedThreads()`, nhưng bỏ qua vòng có virtual thread (https://docs.oracle.com/en/java/javase/21/docs/api/java.management/java/lang/management/ThreadMXBean.html).",
        },
      ],
    },
    {
      title: "Stress test lộ check-then-act, kèm dump khi treo",
      code: {
        lang: "python",
        lines: [
          "import faulthandler, sys, threading, time",
          "",
          ["faulthandler.dump_traceback_later(30, exit=True)", "Treo quá 30 giây thì in stack mọi thread rồi thoát, CI không đứng mãi."],
          ["sys.setswitchinterval(1e-6)", "Đổi thread thường xuyên hơn để khe race dễ mở (mặc định 5 ms)."],
          "",
          "class Seats:",
          "    def __init__(self, safe):",
          "        self.free, self.sold = 1, []",
          "        self.lock = threading.Lock() if safe else None",
          "    def _book(self, who):",
          ["        if self.free > 0:", "Check-then-act: kiểm và trừ là hai bước."],
          ["            time.sleep(0)", "Chèn điểm nhường CPU giữa kiểm và làm để mở rộng khe race khi test."],
          "            self.free -= 1",
          "            self.sold.append(who)",
          "    def book(self, who):",
          "        if self.lock:",
          "            with self.lock: self._book(who)",
          "        else:",
          "            self._book(who)",
          "",
          "def trial(safe, n=8):",
          "    s, gate = Seats(safe), threading.Barrier(n)",
          "    def worker(i):",
          ["        gate.wait()", "Barrier: mọi thread cùng xuất phát."],
          "        s.book(i)",
          "    ts = [threading.Thread(target=worker, args=(i,)) for i in range(n)]",
          "    for t in ts: t.start()",
          "    for t in ts: t.join(timeout=5)",
          "    assert not any(t.is_alive() for t in ts), \"treo\"",
          "    return len(s.sold)",
          "",
          "bad = sum(trial(safe=False) > 1 for _ in range(500))",
          ["good = sum(trial(safe=True) > 1 for _ in range(500))", "Có lock: không lần nào bán quá một ghế."],
          "assert good == 0",
          "faulthandler.cancel_dump_traceback_later()",
          ["print(\"bán trùng không lock:\", bad, \"/ 500; có lock:\", good)", "Số lần lộ đổi theo máy; bỏ `sleep(0)` thì thường là 0, nên test xanh không chứng minh gì."],
        ],
      },
    },
  ],
  tips: [
    { t: "Kể chuyện debug concurrency theo bốn bước: tái hiện, thu bằng chứng, sửa, chạy lặp xác nhận.", why: "Tái hiện bằng stress test; bằng chứng là thread dump hoặc race report; sau khi sửa, chạy lặp để chắc lỗi không còn." },
    "Đề xuất bật `-race` hoặc TSan trong một job CI riêng; đó là câu trả lời senior cho \"làm sao biết code không race\".",
  ],
  related: ["deadlock"],
  cards: [
    ["Race detector không báo gì, code có chắc không race?", "Không. Nó chỉ thấy race trên nhánh đã chạy, và không bắt race condition logic."],
    ["Vì sao stress test cần barrier?", "Để mọi thread xuất phát cùng lúc; khởi động lệch thì gần như chạy tuần tự."],
    ["Tìm deadlock trong thread dump thế nào?", "Tìm vòng thread BLOCKED: mỗi thread giữ một lock và chờ lock thread kế tiếp đang giữ."],
  ],
});
