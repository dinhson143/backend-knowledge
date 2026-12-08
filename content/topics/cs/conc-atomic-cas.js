BK.topic({
  id: "conc-atomic-cas",
  track: "cs",
  section: "cs-os",
  title: "Atomic, CAS & Lock-free",
  goal: "Dùng CAS đúng chỗ và biết bài toán ABA",
  needs: ["conc-race-condition"],
  tldr: {
    t: "Atomic: thread khác chỉ thấy trước hoặc sau, không thấy giữa chừng. **CAS** ghi chỉ khi ô nhớ còn bằng giá trị đã đọc. Bẫy kinh điển: **ABA**.",
    why: "So sánh và ghi là một bước nên khe check-then-act biến mất (https://pkg.go.dev/sync/atomic). Người thua chỉ thử lại, không ai ngủ chờ lock.",
  },
  story: {
    problem: "64 thread cùng lấy lock để tăng counter, thời gian chờ lock nhiều hơn làm việc.",
    idea: "Biến đơn lẻ đổi bằng atomic; cấu trúc lock-free phức tạp thì dùng của thư viện chuẩn.",
    tradeoff: "CAS chỉ bảo vệ **một** biến, và contention cao thì vòng thử lại đốt CPU.",
  },
  diagrams: [
    {
      src: "content/svg/conc-atomic-cas-loop-aba.svg",
      caption: "Thread thua CAS chỉ đọc lại rồi thử tiếp, còn ABA cho thấy CAS chỉ so giá trị nên cần thêm version.",
      source: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/package-summary.html",
    },
  ],
  table: {
    head: ["Ngôn ngữ", "Atomic có sẵn", "Ghi chú"],
    rows: [
      {
        cells: ["Java", "`AtomicLong`, `AtomicReference`, `LongAdder`", "Lock-free trên biến đơn"],
        why: "Hàm truyền vào `updateAndGet` không được có side effect, vì có thể bị gọi lại khi CAS thất bại (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/package-summary.html).",
      },
      {
        cells: ["Go", "`sync/atomic`: `AddInt64`, `CompareAndSwapInt64`, `atomic.Pointer[T]`", "Cần rất cẩn thận để dùng đúng"],
        why: "Gói khuyên \"Share memory by communicating\" (https://pkg.go.dev/sync/atomic). Atomic của Go hành xử sequentially consistent, giống `volatile` của Java (https://go.dev/ref/mem).",
      },
      {
        cells: ["Python", "Không có atomic hay CAS công khai", "Dùng `threading.Lock` hoặc `queue.Queue`"],
        why: "`threading` chỉ có lock, semaphore, condition, event, barrier (https://docs.python.org/3/library/threading.html). Không chắc thì dùng mutex.",
      },
    ],
  },
  points: [
    {
      t: "**Vòng CAS**: đọc, tính, CAS; thất bại thì đọc lại và tính lại.",
      why: "Hàm tính có thể chạy nhiều lần, nên không được gửi email hay làm gì không lặp lại được.",
    },
    {
      t: "**Lock-free không luôn nhanh hơn.** Contention thấp thì CAS rẻ hơn lock; cao thì CAS thất bại liên tục, các core giành cache line.",
      why: "`LongAdder` chia counter nhiều ô, throughput cao hơn khi contention cao, đổi lại tốn bộ nhớ (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/LongAdder.html).",
    },
    {
      t: "Lock-free: luôn có **ít nhất một** thread tiến triển. Wait-free: **mọi** thread xong trong số bước hữu hạn.",
      why: "Lock-free chịu được thread bị dừng giữa chừng. Thread giữ lock bị dời khỏi CPU thì mọi thread khác chờ.",
    },
    {
      t: "**ABA**: giá trị đổi A → B → A giữa lúc đọc và CAS mà CAS vẫn thành công.",
      why: "CAS chỉ so giá trị. Hậu quả: stack lock-free mất node, hoặc số dư 100 → 50 → 100 qua hai giao dịch. Sửa bằng version tăng mỗi lần ghi, như `AtomicStampedReference` hay cột `version` trong DB.",
    },
    {
      t: "**Hai biến atomic không thành một thao tác atomic.** Bất biến nhiều biến cần lock, hoặc gói vào object bất biến rồi CAS tham chiếu.",
      why: "Khoảng giữa hai thao tác là khe check-then-act như bài `conc-race-condition`.",
    },
    {
      t: "**CAS ở mọi tầng**: DB `UPDATE … WHERE version = ?`, HTTP `If-Match` với ETag, Redis `WATCH`/`MULTI`/`EXEC` hoặc Lua.",
      why: "`If-Match` tránh lost update (https://www.rfc-editor.org/rfc/rfc9110.html). Giữa nhiều server, CAS phải nằm ở chỗ dùng chung hoặc dùng `dist-lock`.",
    },
    "**Atomic còn bảo đảm visibility**: thread khác thấy giá trị mới đúng thứ tự, biến thường thì không. Chi tiết ở `conc-memory-model`.",
  ],
  sections: [
    {
      title: "Một vòng CAS",
      flow: true,
      points: [
        {
          t: "**Đọc** giá trị hiện tại của ô nhớ; nhiều thread có thể cùng đọc 5.",
          why: "Đọc không khoá gì, nên không ai phải chờ. Giá trị đọc được có thể cũ ngay sau đó, và vòng CAS chấp nhận điều này.",
        },
        {
          t: "**Tính** giá trị mới từ giá trị đã đọc, ví dụ 5 + 1 = 6.",
          why: "Hàm tính có thể chạy lại nhiều lần khi CAS thua, nên không được có side effect như gửi email (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/atomic/package-summary.html).",
        },
        {
          t: "**CAS(5 → 6)** ghi chỉ khi ô nhớ còn là 5; so và ghi là một bước.",
          why: "Vì không có khe giữa so và ghi, lỗi check-then-act biến mất (https://pkg.go.dev/sync/atomic). Thread thắng là thread CAS đầu tiên khi ô nhớ còn khớp.",
        },
        {
          t: "**Thua thì đọc lại** giá trị mới, tính lại, CAS tiếp tới khi thắng.",
          why: "Không ai ngủ chờ lock, nên luôn có ít nhất một thread tiến triển: đó là lock-free. Contention cao thì vòng này lặp nhiều lần và đốt CPU; khi đó `LongAdder` chia ô sẽ tốt hơn.",
        },
      ],
    },
    {
      title: "Chọn công cụ",
      table: {
        head: ["Bạn cần", "Dùng", "Vì sao"],
        rows: [
          ["Đếm request, contention vừa", "`incrementAndGet()` / `atomic.AddInt64`", "Một lệnh atomic, không lock"],
          {
            cells: ["Đếm cực nóng, nhiều core", "`LongAdder`", "Chia ô, ít va chạm cache line"],
            why: "Đọc tổng chậm hơn và không chụp chính xác một thời điểm, chấp nhận được với metric.",
          },
          {
            cells: ["Đổi cấu hình dùng chung", "`AtomicReference` tới object bất biến", "Reader luôn thấy trọn bản cũ hoặc mới"],
            why: "Không sửa tại chỗ nên không có trạng thái nửa cũ nửa mới.",
          },
          ["Nhiều biến ràng buộc, hoặc chờ điều kiện", "Lock (`threading.Lock`, `ReentrantLock`)", "CAS không bao nhiều biến, không ngủ chờ"],
          ["Python, nhiều thread tăng một số", "`with lock: n += 1`; đếm riêng rồi cộng", "Không có atomic int"],
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"bỏ lock thế nào?\": CAS cho **một** biến, kèm hai giới hạn: không bao nhiều biến, và ABA.",
    "Nối CAS trong RAM với optimistic lock trong DB và `If-Match` trong HTTP: cùng ý tưởng ba tầng.",
  ],
  related: ["redis-atomic", "seat"],
  cards: [
    ["CAS làm gì?", "Nếu ô nhớ còn bằng giá trị mong đợi thì ghi giá trị mới và báo thành công, không thì không ghi."],
    ["Bài toán ABA là gì, sửa thế nào?", "Giá trị đổi A → B → A, CAS vẫn thành công. Sửa bằng version tăng mỗi lần ghi."],
    ["Khi nào `LongAdder` tốt hơn `AtomicLong`?", "Contention cao; contention thấp thì như nhau."],
  ],
});
