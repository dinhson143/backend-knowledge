BK.topic({
  id: "conc-monitor-rwlock",
  track: "cs",
  section: "cs-os",
  title: "Monitor, RW Lock, Spinlock",
  goal: "Chọn loại lock và độ mịn lock theo mức contention",
  needs: ["concurrency"],
  tldr: {
    t: "**Monitor** là lock cộng condition gắn với một object. **RW lock** cho nhiều reader cùng lúc hoặc một writer. Spinlock chờ bằng vòng lặp, chỉ đáng khi giữ cực ngắn.",
    why: "Mỗi loại đổi chi phí chờ lấy mức song song khác nhau. Chọn sai thì chậm hơn một mutex thường.",
  },
  story: {
    problem: "Cache cấu hình đọc 10.000 lần mỗi giây, ghi vài lần mỗi giờ, nhưng mọi reader xếp hàng sau một mutex.",
    idea: "Đo contention trước, rồi mới đổi sang RW lock, chia nhỏ lock, hoặc thay object bất biến.",
    tradeoff: "Lock càng mịn càng khó chứng minh đúng và càng dễ deadlock vì nhiều lock.",
  },
  diagrams: [
    {
      src: "content/svg/conc-monitor-rwlock.svg",
      caption: "Nhiều reader giữ read lock cùng lúc; khi writer gọi Lock và đang chờ thì reader đến sau bị chặn, writer lấy lock độc quyền rồi reader mới được vào.",
      source: "https://pkg.go.dev/sync",
    },
  ],
  table: {
    head: ["Loại", "Chờ thế nào", "Hợp khi", "Ví dụ"],
    rows: [
      {
        cells: ["Mutex", "Ngủ, kernel đánh thức", "Mặc định cho mọi critical section", "`threading.Lock`, `sync.Mutex`"],
        why: "Linux cài mutex trên futex: không contention thì chạy hết ở user space, kernel chỉ vào khi có người chờ (https://man7.org/linux/man-pages/man7/futex.7.html).",
      },
      {
        cells: ["Reentrant lock", "Như mutex; thread đang giữ lấy lại được", "Method có lock gọi method có lock", "`threading.RLock`, `synchronized`, `ReentrantLock`"],
        why: "Không reentrant thì thread tự chặn chính mình khi gọi lồng (https://docs.oracle.com/javase/tutorial/essential/concurrency/locksync.html). `sync.Mutex` của Go không reentrant.",
      },
      {
        cells: ["Monitor", "Mutex kèm condition variable", "Chờ một điều kiện trên trạng thái object", "`synchronized` + `wait/notify`, `Condition`"],
        why: "Java gắn một intrinsic lock (monitor) với mọi object; lock này vừa loại trừ vừa tạo happens-before (https://docs.oracle.com/javase/tutorial/essential/concurrency/locksync.html).",
      },
      {
        cells: ["RW lock", "Reader dùng chung, writer độc quyền", "Đọc nhiều, ghi ít, đoạn đọc dài", "`ReentrantReadWriteLock`, `sync.RWMutex`"],
        why: "Python không có RW lock sẵn; bản tự viết bằng `Condition` ở `conc-classic-problems`.",
      },
      {
        cells: ["Spinlock", "Quay vòng kiểm tra, đốt CPU", "Giữ cực ngắn, số thread ≈ số core", "Kernel; hiếm thấy trong code app"],
        why: "Một core thì thread quay phí cả time slice vì thread giữ lock không được chạy; nhiều core thì chạy ổn (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf).",
      },
    ],
  },
  points: [
    {
      t: "**Mutex hiện đại đã lai.** Two-phase lock quay một lúc rồi mới ngủ, vì lock thường sắp được nhả.",
      why: "Tự viết spinlock trong app hiếm khi thắng; lợi hay hại còn tuỳ phần cứng và tải (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf).",
    },
    {
      t: "**RW lock không miễn phí.** Mỗi lần lấy tốn thêm thao tác atomic; đoạn đọc ngắn thì mutex thường nhanh hơn.",
      why: "Tài liệu kernel Linux khuyên dùng spinlock thường trừ khi đoạn đọc dài (https://docs.kernel.org/locking/spinlocks.html).",
    },
    {
      t: "**Không nâng read lock lên write lock.** Java: reader xin write lock sẽ không bao giờ được; hạ write xuống read thì được.",
      why: "Javadoc ghi reader xin write lock sẽ không bao giờ thành công, nên thread tự treo (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantReadWriteLock.html). Lý do thiết kế: hai reader cùng chờ nâng cấp thì chờ nhau mãi. Cần ghi thì nhả read lock, lấy write lock rồi kiểm lại trạng thái.",
    },
    {
      t: "**Go: không `RLock` lồng nhau.** Có writer đang chờ thì `RLock` mới bị chặn, nên `RLock` lần hai chờ writer, writer chờ lần một.",
      why: "Writer chờ chặn reader mới để writer không bị starvation (https://pkg.go.dev/sync).",
    },
    {
      t: "**Fair hay non-fair.** Non-fair (mặc định của Java) cho throughput cao hơn nhưng có thể bắt một thread chờ mãi.",
      why: "Fair cấp lock gần theo thứ tự đến nên không ai chờ mãi; Javadoc chỉ hứa non-fair \"thường\" có throughput cao hơn (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/ReentrantReadWriteLock.html).",
    },
    {
      t: "**Độ mịn: bắt đầu bằng một lock lớn.** Đo thấy nghẽn mới chia: lock striping, lock theo key, mỗi core một bản sao.",
      why: "Lock theo từng node của linked list (hand-over-hand) hiếm khi nhanh hơn một lock, vì lấy/nhả mỗi node quá tốn (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks-usage.pdf).",
    },
    {
      t: "**Đọc nhiều, ghi hiếm: bỏ lock cho reader.** Giữ object bất biến, ghi thì thay cả tham chiếu (`conc-atomic-cas`).",
      why: "Reader không chờ ai và luôn thấy trọn bản cũ hoặc bản mới.",
    },
  ],
  sections: [
    {
      title: "Lock striping: N lock cho một map lớn",
      code: {
        lang: "python",
        lines: [
          "import threading",
          "",
          "class StripedCounter:",
          ["    def __init__(self, stripes=16):", "16 lock thay cho 1: hai key khác stripe không chờ nhau."],
          "        self.locks = [threading.Lock() for _ in range(stripes)]",
          "        self.data = {}",
          "",
          "    def _lock(self, key):",
          ["        return self.locks[hash(key) % len(self.locks)]", "Cùng key luôn rơi vào cùng lock, nên vẫn đúng."],
          "",
          "    def incr(self, key):",
          "        with self._lock(key):",
          ["            self.data[key] = self.data.get(key, 0) + 1", "Read-modify-write trên một key, được lock của key đó bảo vệ."],
          "",
          ["    def snapshot(self):", "Đọc nhất quán toàn map thì phải lấy đủ N lock, theo thứ tự cố định."],
          "        for lk in self.locks: lk.acquire()",
          "        try:",
          "            return dict(self.data)",
          "        finally:",
          "            for lk in reversed(self.locks): lk.release()",
          "",
          "c = StripedCounter()",
          "def work(base):",
          "    for i in range(2000):",
          "        c.incr(f\"k{(base + i) % 50}\")",
          "ts = [threading.Thread(target=work, args=(b,)) for b in range(8)]",
          "for t in ts: t.start()",
          "for t in ts: t.join()",
          "snap = c.snapshot()",
          "assert sum(snap.values()) == 8 * 2000, sum(snap.values())",
          "print(\"ok\", len(snap))",
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"lock nào\" thì trả lời theo tỉ lệ đọc/ghi, độ dài critical section và số core, rồi mới gọi tên.",
    "Nói lock striping thì nhắc luôn cái giá: thao tác toàn cục như `size()` hay snapshot phải lấy mọi lock.",
  ],
  related: ["deadlock"],
  cards: [
    ["Vì sao Java không cho nâng read lock lên write lock?", "Hai reader cùng chờ nâng cấp sẽ chờ nhau mãi; mỗi người giữ read lock mà người kia cần nhả."],
    ["Spinlock hợp khi nào?", "Critical section cực ngắn, nhiều core, số thread không vượt số core; một core thì quay phí cả time slice."],
    ["Khi nào RW lock chậm hơn mutex?", "Khi đoạn đọc ngắn: chi phí atomic thêm của RW lock lớn hơn phần được đọc song song."],
  ],
});
