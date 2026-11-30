BK.topic({
  id: "conc-producer-consumer",
  track: "cs",
  section: "cs-os",
  title: "Producer–Consumer",
  goal: "Cài bounded blocking queue bằng lock và condition variable",
  needs: ["concurrency"],
  tldr: {
    t: "**Producer–consumer**: bên tạo việc và bên xử lý nối qua một **bounded buffer**. Đầy thì producer chờ, rỗng thì consumer chờ. Hai bên không chia sẻ gì ngoài queue.",
    why: "Queue gánh hết đồng bộ, nên code hai bên không cần lock riêng. Giới hạn sức chứa chính là backpressure.",
  },
  story: {
    problem: "Thread đọc file nhanh gấp 10 lần thread ghi DB; list chung không giới hạn phình tới hết RAM.",
    idea: "Đặt queue có sức chứa ở giữa: đầy thì bên đọc tự chậm lại theo bên ghi.",
    tradeoff: "Thêm độ trễ xếp hàng, và phải tự lo cách dừng consumer cho sạch.",
  },
  table: {
    head: ["Runtime", "Queue chặn", "Đầy / rỗng", "Dừng consumer"],
    rows: [
      {
        cells: ["Python", "`queue.Queue(maxsize)`", "`put`/`get` chặn; có `timeout` thì ném `Full`/`Empty`", "Sentinel, hoặc `shutdown()` (3.13+)"],
        why: "`maxsize <= 0` là vô hạn. Sau `shutdown()`, `put` ném `ShutDown`; `get` lấy nốt phần còn lại rồi mới ném (https://docs.python.org/3/library/queue.html).",
      },
      {
        cells: ["Java", "`ArrayBlockingQueue`, `LinkedBlockingQueue`", "`put`/`take` chặn, `offer`/`poll` có timeout", "Poison object, mỗi consumer một cái"],
        why: "`BlockingQueue` không có close; tài liệu gợi ý chèn object end-of-stream. Nó cũng cấm `null` vì `poll` dùng `null` báo thất bại (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/BlockingQueue.html).",
      },
      {
        cells: ["Go", "`make(chan T, n)`", "Đầy: gửi chặn; rỗng: nhận chặn", "Producer `close(ch)`, consumer `range ch`"],
        why: "Channel không buffer ghép trao dữ liệu với đồng bộ: bên gửi chờ tới khi có người nhận (https://go.dev/doc/effective_go).",
      },
    ],
  },
  points: [
    {
      t: "**Tự cài: một lock, hai condition** (`not_full`, `not_empty`). Producer chờ `not_full` và báo `not_empty`; consumer làm ngược lại.",
      why: "Chỉ một condition thì consumer có thể đánh thức nhầm consumer khác, mọi người cùng ngủ (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf). Code mẫu ở `conc-classic-problems`.",
    },
    {
      t: "**`wait` luôn trong `while`.** Được đánh thức chỉ là gợi ý; lúc chạy, consumer khác có thể đã lấy mất phần tử.",
      why: "Gần như mọi hệ thống dùng Mesa semantics: thread được báo không chạy ngay (https://pages.cs.wisc.edu/~remzi/OSTEP/threads-cv.pdf).",
    },
    {
      t: "**Không dùng `qsize()`, `empty()`, `full()` làm điều kiện.** Giữa lúc kiểm và lúc `get`, thread khác đã đổi queue.",
      why: "Python ghi rõ `qsize() > 0` không bảo đảm `get()` không chặn. Dùng `get_nowait()` và bắt `Empty` (https://docs.python.org/3/library/queue.html).",
    },
    {
      t: "**Queue tạo happens-before.** Mọi thứ producer ghi trước `put` đều hiện ra với consumer sau `take`.",
      why: "Nhờ vậy object trao qua queue không cần lock thêm, miễn producer không sửa nó sau khi gửi (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/BlockingQueue.html).",
    },
    {
      t: "**Chọn sức chứa theo độ trễ chấp nhận được**, không theo RAM. Sức chứa chia tốc độ consumer là thời gian việc cuối phải chờ.",
      why: "Queue lớn chỉ giấu quá tải lâu hơn; queue nhỏ đẩy tín hiệu chậm lại về producer sớm (`async-backpressure`).",
    },
    {
      t: "**Đầy thì làm gì: chặn, chờ có hạn, hay từ chối.** Java gói cả bốn kiểu: ném lỗi, trả `false`, chặn, timeout.",
      why: "Pipeline nội bộ thì chặn được; request của người dùng thì nên `offer` có timeout rồi trả lỗi.",
    },
  ],
  sections: [
    {
      title: "Producer có timeout, dừng bằng `Queue.shutdown()` (Python 3.13+)",
      code: {
        lang: "python",
        lines: [
          "import queue, threading",
          "",
          "q = queue.Queue(maxsize=4)",
          "done, dropped, lock = [], [], threading.Lock()",
          "",
          "def producer(items):",
          "    for x in items:",
          "        try:",
          ["            q.put(x, timeout=0.5)", "Đầy quá 0,5 giây thì bỏ cuộc, không treo producer."],
          "        except queue.Full:",
          "            dropped.append(x)",
          "",
          "def consumer():",
          "    while True:",
          "        try:",
          "            x = q.get()",
          ["        except queue.ShutDown:", "Đã shutdown và queue rỗng: không cần sentinel cho từng consumer."],
          "            return",
          "        with lock:",
          "            done.append(x * 10)",
          "        q.task_done()",
          "",
          "cons = [threading.Thread(target=consumer) for _ in range(3)]",
          "for t in cons: t.start()",
          "producer(range(100))",
          ["q.shutdown()", "Mặc định `immediate=False`: consumer lấy nốt phần còn lại rồi mới thoát."],
          "for t in cons: t.join()",
          "assert sorted(done) == [x * 10 for x in range(100) if x not in dropped]",
          "print(\"ok\", len(done), \"dropped\", len(dropped))",
        ],
      },
    },
  ],
  tips: [
    "Vẽ producer–consumer thì nêu ngay ba thứ: sức chứa, đầy thì làm gì, dừng consumer bằng cách nào.",
    "Cùng mẫu này ở mức hệ thống là message queue giữa service (`queue`); khác ở chỗ phải tính cả lúc consumer chết.",
  ],
  related: ["queue"],
  cards: [
    ["Vì sao bounded buffer cần hai condition thay vì một?", "Một condition thì consumer có thể đánh thức consumer khác thay vì producer, cả nhóm cùng ngủ."],
    ["Dừng nhiều consumer bằng poison pill cần mấy cái?", "Mỗi consumer một cái, vì mỗi poison chỉ một thread lấy được."],
    ["Vì sao không viết `if not q.empty(): q.get()`?", "Thread khác có thể lấy mất phần tử giữa hai lời gọi, `get` sẽ chặn. Dùng `get_nowait` và bắt `Empty`."],
  ],
});
