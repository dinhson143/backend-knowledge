BK.topic({
  id: "concurrency",
  track: "lld",
  section: "lld-concurrency",
  title: "Concurrency & Deadlock",
  goal: "Dùng lock, semaphore, condition variable và tránh deadlock",
  needs: ["conc-race-condition"],
  tldr: {
    t: "Concurrency là tác vụ xen kẽ, không nhất thiết song song. Một process: lock, semaphore, condition variable. Nhiều server: xem Distributed Lock.",
    why: "OS có thể chuyển thread giữa hai lệnh bất kỳ, nên một core vẫn có race condition. Lock trong process không thấy được ở process khác.",
  },
  story: {
    problem: "Thread 1 giữ lock A chờ lock B, thread 2 giữ B chờ A: cả hai đứng im mãi, không báo lỗi.",
    idea: "Chọn đúng primitive cho từng việc, lấy lock theo thứ tự cố định để không thành vòng chờ.",
    tradeoff: "Lock giảm throughput; nhiều lock lồng nhau thì phải giữ kỷ luật thứ tự, nếu không là deadlock.",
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
  sections: [
    {
      title: "Ba nhóm bài toán",
      table: {
        head: ["Nhóm", "Bài toán", "Công cụ"],
        rows: [
          {
            cells: ["Correctness", "Giữ dữ liệu đúng khi nhiều thread cùng sửa.", "Lock, atomic"],
            why: "Xem topic Race Condition.",
          },
          {
            cells: ["Coordination", "Cho thread chờ nhau và báo nhau.", "Blocking queue, condition variable, thread pool"],
            why: "Blocking queue gói sẵn lock và condition: `put()` chờ khi đầy, `get()` chờ khi rỗng (https://docs.python.org/3/library/queue.html). Java `BlockingQueue` gọi là `put()`/`take()`.",
          },
          {
            cells: ["Scarcity", "Chia tài nguyên có hạn cho nhiều thread.", "Semaphore, connection pool, rate limiting, backpressure"],
            why: "Connection DB và quota API hữu hạn, không giới hạn thì phía sau sập. Backpressure báo bên gửi chậm lại thay vì đẩy vào queue vô hạn.",
          },
        ],
      },
    },
    {
      title: "Deadlock",
      points: [
        {
          t: "**4 điều kiện Coffman**: Mutual exclusion, Hold and wait, No preemption, Circular wait.",
          why: "Deadlock cần cả bốn cùng đúng, nên phá một là đủ.",
        },
        {
          t: "**Ba cách giải**: lock ordering, timeout, deadlock detection.",
          why: "Lock ordering: mọi thread lấy lock1 trước lock2 thì không thành vòng chờ. Timeout: `lock.acquire(timeout=5)` bỏ cuộc thay vì chờ mãi. Detection: DB dựng wait-for graph, thấy chu trình thì kill một transaction.",
        },
      ],
    },
    {
      title: "Nhiều server",
      points: [
        {
          t: "`threading.Lock` chỉ có hiệu lực trong một **process**.",
          why: "Process khác không thấy lock này. Nhiều server cần Distributed Lock và Idempotency.",
        },
      ],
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
