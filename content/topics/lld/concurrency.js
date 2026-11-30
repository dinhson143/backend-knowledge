BK.topic({
  id: "concurrency",
  track: "lld",
  section: "lld-concurrency",
  title: "Concurrency & Deadlock",
  goal: "Dùng lock, semaphore, condition variable và tránh deadlock",
  needs: ["conc-race-condition"],
  tldr: {
    t: "Concurrency là tác vụ xen kẽ, không nhất thiết song song. Một process: lock, semaphore, condition variable. Nhiều server: distributed lock, queue, transaction, idempotency.",
    why: "OS có thể chuyển thread giữa hai lệnh bất kỳ, nên một core vẫn có race condition. Lock trong process không thấy được ở process khác.",
  },
  story: {
    problem: "Hai request cùng thấy ghế A5 trống, cùng ghi “đã đặt”: một ghế bán cho hai người.",
    idea: "Biến đọc–kiểm tra–ghi thành không chen được, cho thread chờ có trật tự, giới hạn người dùng tài nguyên.",
    tradeoff: "Lock giảm throughput và dễ sinh deadlock; distributed lock thêm round-trip và có thể hết hạn giữa chừng.",
  },
  table: {
    head: ["Primitive", "Dùng để", "Python"],
    rows: [
      {
        cells: ["Lock (Mutex)", "Bảo vệ critical section", "`threading.Lock`"],
        why: "`count += 1` là ba bước đọc, cộng, ghi; hai thread có thể cùng đọc 5, cùng ghi 6. Lock cho mỗi lúc một thread trong critical section.",
      },
      {
        cells: [
          "Semaphore",
          "Giới hạn N thread cùng vào",
          "`threading.Semaphore(n)`",
        ],
        why: "Khác lock ở chỗ cho **N thread** cùng vào. DB chịu 10 connection thì khởi tạo 10 permit, thread thứ 11 chờ `release()`.",
      },
      {
        cells: ["Condition Variable", "Chờ tới khi điều kiện đúng", "`threading.Condition`"],
        why: "Consumer ngủ bằng `wait()` (nhả lock khi ngủ), producer đánh thức bằng `notify()`, không busy-wait. Gọi `wait()` trong vòng `while` kiểm điều kiện, hoặc `wait_for()`, vì lúc thức dậy điều kiện có thể đã sai (https://docs.python.org/3/library/threading.html#condition-objects).",
      },
    ],
  },
  points: [
    {
      t: "+ **Correctness**: giữ dữ liệu đúng khi nhiều thread cùng sửa. **Race condition** là kết quả phụ thuộc thứ tự chạy; chặn bằng lock hoặc atomic.",
      why: "Bug chỉ thỉnh thoảng xuất hiện nên test không bắt được, phải ngăn bằng thiết kế. Compare-and-swap là thao tác atomic thay cho lock.",
    },
    {
      t: "+ **Coordination**: cho thread chờ và báo nhau (producer–consumer, blocking queue, condition variable, thread pool).",
      why: "Blocking queue gói sẵn lock và condition: `put()` chờ khi đầy, `get()` chờ khi rỗng (https://docs.python.org/3/library/queue.html). Java `BlockingQueue` gọi là `put()`/`take()`.",
    },
    {
      t: "+ **Scarcity**: chia tài nguyên có hạn (semaphore, connection pool, rate limiting, backpressure).",
      why: "Connection DB, quota API hữu hạn, không giới hạn là phía sau sập. Backpressure báo bên gửi chậm lại thay vì đẩy vào queue vô hạn.",
    },
    {
      t: "**4 điều kiện deadlock (Coffman)**: Mutual exclusion, Hold and wait, No preemption, Circular wait.",
      why: "Deadlock cần cả bốn cùng đúng, nên phá một là đủ.",
    },
    {
      t: "**Giải deadlock**: lock ordering (thứ tự cố định), timeout (`lock.acquire(timeout=5)`), deadlock detection (DB kill transaction).",
      why: "Mọi thread lấy lock1 trước lock2 thì không thành vòng. DB dựng wait-for graph, thấy chu trình thì kill một transaction.",
    },
    {
      t: "**Multi-server**: distributed lock, Kafka hoặc message queue, DB transaction (ACID), idempotency.",
      why: "`threading.Lock` chỉ nằm trong RAM một process. Phải dùng thứ chung: Redis/DB lock, một partition Kafka xử lý tuần tự theo key, hoặc ràng buộc ACID.",
    },
    {
      t: "+ **Idempotency**: gọi nhiều lần cho kết quả như một lần; dùng idempotency key và bảng ghi request đã xử lý.",
      why: "Network có thể timeout sau khi server đã xử lý, client retry là trừ tiền hai lần. Lưu key kèm kết quả (unique constraint) thì lần hai trả lại kết quả cũ.",
    },
  ],
  cards: [
    [
      "3 nhóm bài toán concurrency trong LLD (Hello Interview)?",
      "Correctness (lock, atomic), Coordination (blocking queue, condition variable), Scarcity (semaphore, pool, rate limit).",
    ],
    [
      "4 điều kiện deadlock, cách phòng phổ biến nhất?",
      "Mutual exclusion, Hold and wait, No preemption, Circular wait. Lock ordering phá circular wait.",
    ],
    [
      "Mutex vs Semaphore?",
      "Mutex: chỉ 1 thread vào critical section. Semaphore(n): tối đa n thread cùng lúc.",
    ],
  ],
});
