BK.topic({
  id: "concurrency",
  track: "lld",
  section: "lld-concurrency",
  title: "Concurrency & Deadlock",
  goal: "Nhận ra khi đề LLD cần thread-safe, chọn lock hay queue và tránh deadlock",
  needs: ["conc-race-condition"],
  tldr: {
    t: "Đề LLD cần thread-safe khi có **state dùng chung** mà nhiều thao tác chồng nhau. Chọn theo nhóm: correctness dùng lock, coordination dùng blocking queue, scarcity dùng semaphore.",
    why: "Theo Hello Interview, concurrency không có ở mọi vòng LLD mà tuỳ công ty, team và level; vòng senior hay hỏi, trực tiếp hoặc thành câu nối tiếp (https://www.hellointerview.com/learn/low-level-design/concurrency/intro). Phạm vi là một process; nhiều server thì xem Distributed Lock.",
  },
  story: {
    problem: "Parking Lot thêm “nhiều cổng cùng lúc”: hai xe được gán cùng một chỗ; thêm lock lồng nhau thì treo.",
    idea: "Xác định nhóm bài toán trước, chọn primitive khớp nhóm, lấy lock theo thứ tự cố định.",
    tradeoff: "Lock giảm throughput; nhiều lock lồng nhau thì phải giữ kỷ luật thứ tự, nếu không là deadlock.",
  },
  sections: [
    {
      title: "Khi nào đề LLD đòi thread-safe",
      points: [
        {
          t: "**State dùng chung là có concurrency**: các thread trong process chung heap và biến global, chỉ stack riêng.",
          why: "Concurrency là tác vụ xen kẽ, không nhất thiết song song: OS có thể chuyển thread giữa hai lệnh bất kỳ, nên một core vẫn có race. Lỗi điển hình là check-then-act và read-modify-write; xem Race Condition.",
        },
        {
          t: "**Hai dạng đề**: đề kinh điển thêm thao tác chồng nhau, hoặc đề dựng quanh concurrency như thread pool, rate limiter, scheduler.",
          why: "Dạng thứ nhất thường là câu nối tiếp ở vòng senior, như Parking Lot nhiều cổng. Dạng thứ hai có lời giải mẫu ở Bài coding concurrency kinh điển.",
        },
        {
          t: "**Hỏi ngay ở bước Requirements** có cần thread-safe không; không cần thì ghi vào danh sách ngoài phạm vi.",
          why: "Hello Interview nêu concurrency trong các ví dụ ngoài phạm vi của bước Requirements (https://www.hellointerview.com/learn/low-level-design/in-a-hurry/delivery). Hỏi sớm tránh phải chèn lock vào thiết kế đã xong; khung các bước xem Khung trả lời LLD.",
        },
      ],
    },
    {
      title: "Ba nhóm bài toán và công cụ",
      intro: "Cách chia của Hello Interview: đề thường mở bằng correctness, coordination và scarcity hay đến sau như câu nối tiếp.",
      table: {
        head: ["Nhóm", "Dấu hiệu trong đề", "Chọn"],
        rows: [
          {
            cells: ["Correctness", "Nhiều thread cùng sửa một state: đặt chỗ, trừ kho, cộng bộ đếm.", "Lock quanh cả thao tác; atomic nếu chỉ một biến."],
            why: "Lock là công cụ mặc định cho state dùng chung. Atomic dựa trên compare-and-swap chỉ đủ khi một biến; hai biến phải đổi cùng nhau thì cần lock. Xem Atomic, CAS & Lock-free.",
          },
          {
            cells: ["Coordination", "Thread trao việc hoặc chờ nhau: xử lý bất đồng bộ, traffic dồn cục.", "Blocking queue."],
            why: "Blocking queue gói sẵn lock và condition: `put()` chờ khi đầy, `get()` chờ khi rỗng (https://docs.python.org/3/library/queue.html). Java `BlockingQueue` gọi là `put()`/`take()`. Tự cài bằng condition variable: xem Producer–Consumer.",
          },
          {
            cells: ["Scarcity", "Tài nguyên có hạn: giới hạn số việc đồng thời, tái dùng object đắt.", "Semaphore hoặc pool kích thước cố định."],
            why: "Connection DB và quota API hữu hạn, không giới hạn thì phía sau sập. Backpressure báo bên gửi chậm lại thay vì đẩy vào queue vô hạn. Chọn cỡ pool: xem Thread Pool và Connection Pool.",
          },
        ],
      },
    },
    {
      title: "Bốn primitive trong Python",
      intro: "Mỗi dòng chỉ đủ để chọn; cơ chế nằm ở Race Condition, Producer–Consumer và Monitor, RW Lock, Spinlock.",
      table: {
        head: ["Primitive", "Làm gì", "Python"],
        rows: [
          {
            cells: ["Lock (Mutex)", "Mỗi lúc một thread trong critical section.", "`threading.Lock`"],
            why: "Vì sao `count += 1` cần lock: xem Race Condition. Lock mịn, RW lock, spinlock: xem Monitor, RW Lock, Spinlock.",
          },
          {
            cells: ["Semaphore", "Cho tối đa N thread cùng vào.", "`threading.Semaphore(n)`"],
            why: "DB chịu 10 connection thì khởi tạo 10 permit, thread thứ 11 chờ `release()`.",
          },
          {
            cells: ["Condition Variable", "Ngủ tới khi điều kiện đúng, nhả lock khi ngủ.", "`threading.Condition`"],
            why: "Bên kia đánh thức bằng `notify()`, không busy-wait (https://docs.python.org/3/library/threading.html#condition-objects). Vì sao `wait()` phải nằm trong `while`: xem Producer–Consumer.",
          },
          {
            cells: ["Blocking queue", "Trao việc an toàn giữa producer và consumer.", "`queue.Queue(maxsize)`"],
            why: "Hello Interview gọi blocking queue là công cụ mặc định để chuyển việc giữa các thread; condition variable ít khi dùng trực tiếp trong phỏng vấn.",
          },
        ],
      },
    },
    {
      title: "Chọn độ mịn lock trong vòng LLD",
      points: [
        {
          t: "**Bắt đầu bằng một lock quanh mỗi method public** của class giữ state; đủ đúng và dễ giải thích.",
          why: "Lock thô biến “tìm chỗ trống rồi gán xe” thành một bước, hết check-then-act. Ví dụ chạy được có test đồng thời ở Vòng machine coding.",
        },
        {
          t: "**Chỉ tách lock theo tài nguyên khi được hỏi throughput**, và nói rõ cái giá: nhiều lock thì phải giữ thứ tự lấy.",
          why: "Hello Interview liệt kê ba mức: một lock cho tất cả, lock theo tài nguyên, RW lock. Mức mịn hơn cho thêm song song nhưng thêm nguy cơ deadlock. Lock striping cho map lớn: xem Monitor, RW Lock, Spinlock.",
        },
      ],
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
          why: "Lock ordering: mọi thread lấy lock1 trước lock2 thì không thành vòng chờ. Timeout: `lock.acquire(timeout=5)` bỏ cuộc thay vì chờ mãi. Detection: DB tự phát hiện vòng chờ và huỷ một transaction để các transaction kia chạy tiếp; app cần retry transaction bị huỷ (https://www.postgresql.org/docs/current/explicit-locking.html#LOCKING-DEADLOCKS).",
        },
        "Sửa deadlock bằng thử lại ngay dễ thành livelock: xem Livelock, Starvation, Fairness.",
      ],
    },
  ],
  cards: [
    [
      "3 nhóm bài toán concurrency trong LLD (Hello Interview)?",
      "Correctness (lock, atomic), Coordination (blocking queue), Scarcity (semaphore, pool).",
    ],
    [
      "4 điều kiện deadlock, cách phòng phổ biến nhất?",
      "Mutual exclusion, Hold and wait, No preemption, Circular wait. Lock ordering phá circular wait.",
    ],
    [
      "Đề LLD có state dùng chung, bắt đầu khoá thế nào?",
      "Một lock quanh mỗi method public của class giữ state; chỉ tách lock mịn khi được hỏi throughput.",
    ],
  ],
});
