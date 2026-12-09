BK.topic({
  id: "timing-wheel-delay-queue",
  track: "sd",
  section: "sd-patterns",
  title: "Timing Wheel & Delay Queue",
  goal: "Chọn cấu trúc giữ hàng triệu timer trong một process và delay queue bền cho nhiều máy",
  needs: ["job-scheduling"],
  tldr: {
    t: "Trong một process, **timing wheel** thêm và huỷ timer với O(1), đổi lấy độ chính xác theo tick. Qua nhiều máy, **delay queue bền** lưu hạn chạy, poller lấy việc tới hạn.",
    why: "Timer dựa trên priority queue như `java.util.concurrent.DelayQueue` tốn O(log n) cho thêm và huỷ; timing wheel tốn O(1) (https://github.com/apache/kafka/blob/trunk/server-common/src/main/java/org/apache/kafka/server/util/timer/TimingWheel.java). Timer trong RAM mất khi process chết, nên hẹn giờ nghiệp vụ cần kho bền.",
  },
  story: {
    problem: "Hàng triệu timeout và hạn huỷ đơn nằm trong heap: thêm, huỷ đều tốn log n, và restart là mất hết.",
    idea: "Gom timer vào các ô theo thời gian như mặt đồng hồ; việc phải sống qua restart thì lưu hạn chạy vào kho bền.",
    tradeoff: "Timer chỉ chạy đúng tới một tick, và delay queue bền thêm poller, thêm kho phải vận hành.",
  },
  diagrams: [
    {
      src: "content/svg/timing-wheel-hierarchical.svg",
      caption: "Bốn bước của hierarchical timing wheel: timer 250 ms vào ô 240–260 ms của tầng 2, ô đó chờ trong DelayQueue, tới 240 ms timer được chèn lại xuống tầng 1.",
      source: "https://github.com/apache/kafka/blob/trunk/server-common/src/main/java/org/apache/kafka/server/purgatory/DelayedOperationPurgatory.java",
    },
    {
      src: "content/svg/timing-wheel-delay-queue-redis.svg",
      caption: "Delay queue trên Redis theo bốn bước: hẹn bằng `ZADD`, hai poller cùng thấy job tới hạn, chỉ bên `ZREM` được trả 1 nhận việc, rồi Lua script chuyển job sang hàng đợi việc.",
      source: "https://redis.io/docs/latest/commands/zrem/",
    },
  ],
  sections: [
    {
      title: "Chọn cấu trúc giữ timer",
      table: {
        head: ["Cấu trúc", "Thêm và huỷ", "Hợp khi"],
        rows: [
          {
            cells: ["Min-heap theo hạn chạy", "O(log n) cả hai.", "Vài nghìn timer, cần chạy đúng giờ."],
            why: "Đỉnh heap luôn là timer sớm nhất nên một thread ngủ tới đúng hạn đó. Bản một process có huỷ và lặp: xem Lời giải LLD: Task Scheduler.",
          },
          {
            cells: ["Timing wheel một tầng", "O(1) cả hai.", "Rất nhiều timer ngắn, chấp nhận sai một tick."],
            why: "Wheel n ô, tick u chỉ phủ n × u; timer xa hơn thì wheel đơn giản coi là tràn, còn Netty `HashedWheelTimer` gắn số vòng còn lại `remainingRounds` (https://github.com/netty/netty/blob/4.1/common/src/main/java/io/netty/util/HashedWheelTimer.java). Netty mặc định tick 100 ms và 512 ô (https://netty.io/4.1/api/io/netty/util/HashedWheelTimer.html).",
          },
          {
            cells: ["Hierarchical timing wheel", "Thêm O(m) với m là số tầng, huỷ O(1).", "Timer trải từ mili giây tới giờ."],
            why: "Tầng trên có độ phân giải bằng n × u của tầng dưới và nhận phần tràn. Purgatory giữ request chờ của Kafka tạo `new SystemTimer(...)` làm timer timeout (https://github.com/apache/kafka/blob/trunk/server-common/src/main/java/org/apache/kafka/server/purgatory/DelayedOperationPurgatory.java); `SystemTimer` mặc định tick 1 ms, 20 ô mỗi tầng (https://github.com/apache/kafka/blob/trunk/server-common/src/main/java/org/apache/kafka/server/util/timer/SystemTimer.java).",
          },
          {
            cells: ["Redis sorted set, score là hạn chạy", "O(log n) mỗi lệnh, dùng chung nhiều máy.", "Hẹn giờ phải sống qua restart worker."],
            why: "`ZADD` thêm, `ZRANGE ... BYSCORE LIMIT` lấy phần tới hạn với O(log N + M) (https://redis.io/docs/latest/commands/zrange/). Bền tới đâu phụ thuộc cấu hình persistence và replication của Redis.",
          },
          {
            cells: ["Bảng database có cột `due_at` và index", "Một lần ghi, quét theo index.", "Hẹn giờ gắn với dữ liệu nghiệp vụ, cần transaction."],
            why: "Ghi hạn chạy cùng transaction với đơn hàng nên không có trạng thái lệch. Đánh đổi là poller tạo tải đọc đều đặn lên database. Xem Job Scheduling & Delayed Jobs.",
          },
        ],
      },
    },
    {
      title: "Hierarchical timing wheel chạy thế nào",
      intro: "Theo mô tả trong mã nguồn Kafka. Bốn bước từ lúc thêm timer tới lúc nó chạy.",
      flow: true,
      points: [
        {
          t: "**Chọn tầng** — timer nằm trong khoảng n × u của tầng thấp nhất thì vào tầng đó, xa hơn thì đẩy lên tầng trên.",
          why: "Tầng trên được tạo khi cần. Ví dụ u = 1, n = 3: tầng 1 phủ 3 đơn vị, tầng 2 phủ 9, tầng 3 phủ 27.",
        },
        {
          t: "**Bỏ vào ô theo hạn chạy** — mỗi ô giữ các timer rơi vào cùng một khoảng thời gian.",
          why: "Timer không bao giờ vào ô của thời điểm hiện tại vì ô đó đã hết hạn; timer như vậy chạy ngay.",
        },
        {
          t: "**Nhảy tới ô có việc** — Kafka đặt các ô vào `DelayQueue` nên không thức dậy cho ô rỗng.",
          why: "`SystemTimer.advanceClock` chờ `delayQueue.poll(timeout)` lấy ô tới hạn kế tiếp rồi mới tiến đồng hồ. Wheel ngây thơ thức dậy mỗi tick dù không có timer nào.",
        },
        {
          t: "**Chèn lại xuống tầng dưới** — ô tầng trên hết hạn thì timer xuống tầng mịn hơn hoặc chạy luôn.",
          why: "Mỗi timer chỉ bị chèn lại tối đa m lần, nên tổng chi phí thêm là O(m). Kafka ghi rõ cấu trúc này đặc biệt hợp khi phần lớn thao tác xong trước khi timeout, vì huỷ chỉ là gỡ khỏi danh sách.",
        },
      ],
    },
    {
      title: "Delay queue trên Redis cho nhiều worker",
      intro: "Bốn bước một poller làm mỗi vòng. Bước nhận việc quyết định có chạy trùng hay không.",
      flow: true,
      points: [
        {
          t: "**Hẹn giờ** — `ZADD delayed <due_ts> <job_id>`, payload để ở key riêng.",
          why: "Member là job id nên hẹn lại cùng job chỉ cập nhật score, không tạo bản sao.",
        },
        {
          t: "**Lấy phần tới hạn** — poller đọc tối đa 100 job có score không quá giờ hiện tại bằng `ZRANGE ... BYSCORE LIMIT 0 100`.",
          why: "`LIMIT` giữ mỗi vòng có kích thước cố định khi backlog dồn sau sự cố. Offset lớn làm lệnh tiến gần O(N), nên luôn lấy từ đầu với offset 0.",
        },
        {
          t: "**Nhận việc** — chỉ worker có `ZREM` trả về 1 mới được chạy job đó.",
          why: "`ZREM` trả số member đã xoá thật (https://redis.io/docs/latest/commands/zrem/), nên hai poller cùng thấy một job thì chỉ một bên xoá được.",
        },
        {
          t: "**Chuyển sang hàng đợi việc** — gộp xoá và đẩy vào một Lua script để crash không làm mất job.",
          why: "Xoá rồi mới đẩy bằng hai lệnh rời thì crash giữa chừng làm mất job. Redis chạy cả script nguyên tử (https://redis.io/docs/latest/develop/programmability/eval-intro/). Consumer vẫn có thể chạy lại nên job phải idempotent.",
        },
      ],
    },
    {
      title: "Timing wheel một tầng đếm vòng (Python)",
      intro: "Timer xa hơn một vòng mang số vòng còn lại; mỗi lần con trỏ qua ô thì trừ một.",
      code: {
        lang: "python",
        lines: [
          "class TimingWheel:",
          "    def __init__(self, tick, size):",
          "        self.tick, self.size = tick, size",
          "        self.buckets = [[] for _ in range(size)]",
          "        self.cursor = 0",
          "        self.cancelled = set()",
          "",
          "    def add(self, name, delay):",
          ["        ticks = max(1, round(delay / self.tick))", "Làm tròn theo tick: đây là chỗ mất độ chính xác."],
          ["        rounds = (ticks - 1) // self.size", "Số vòng phải đi qua ô này trước khi chạy."],
          "        slot = (self.cursor + ticks) % self.size",
          ["        self.buckets[slot].append([name, rounds])", "O(1): không so sánh với timer khác."],
          "",
          "    def cancel(self, name):",
          ["        self.cancelled.add(name)", "Huỷ lười: đánh dấu, bỏ qua khi tới ô."],
          "",
          "    def advance(self):",
          "        self.cursor = (self.cursor + 1) % self.size",
          "        fired, keep = [], []",
          "        for task in self.buckets[self.cursor]:",
          "            if task[0] in self.cancelled:",
          "                continue",
          "            if task[1] == 0:",
          "                fired.append(task[0])",
          "            else:",
          "                task[1] -= 1",
          "                keep.append(task)",
          "        self.buckets[self.cursor] = keep",
          "        return fired",
          "",
          "w = TimingWheel(tick=1, size=8)",
          "w.add(\"retry-A\", 3)",
          "w.add(\"timeout-B\", 3)",
          ["w.add(\"reminder-C\", 11)", "11 > 8 ô: nằm ở ô 3 với 1 vòng còn lại."],
          "w.add(\"ping-D\", 8)",
          "w.cancel(\"timeout-B\")",
          "for t in range(1, 12):",
          "    fired = w.advance()",
          "    if fired:",
          ["        print(t, fired)", "In: `3 ['retry-A']`, `8 ['ping-D']`, `11 ['reminder-C']`; timeout-B đã huỷ nên không chạy."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Timing wheel không chạy đúng giờ** — timer chạy trễ tối đa khoảng một tick.",
      why: "Netty nói rõ timer không chạy task đúng lúc mà kiểm task quá hạn ở mỗi tick. Tick nhỏ tăng độ chính xác nhưng thức dậy nhiều hơn; timeout I/O thường chấp nhận được sai số này.",
    },
    {
      t: "**Một wheel cho cả ứng dụng** — mỗi instance `HashedWheelTimer` chạy một thread riêng.",
      why: "Netty khuyên chỉ tạo một instance và dùng chung, không tạo theo từng connection. `maxPendingTimeouts` đặt trần số timer chờ; vượt trần thì `newTimeout` ném `RejectedExecutionException`.",
    },
    {
      t: "**Timer trong RAM chỉ hợp cho việc chết cùng process** như timeout request, retry ngắn, heartbeat.",
      why: "Hẹn huỷ đơn sau 30 phút mà để trong RAM thì deploy là mất. Việc nghiệp vụ cần delay queue bền hoặc scheduler bền như ở Job Scheduling & Delayed Jobs.",
    },
    {
      t: "**Plugin delayed message của RabbitMQ không hợp với khối lượng lớn**, và đã ngừng được bảo trì.",
      why: "README nói thiết kế không hợp với nhiều delayed message; message nằm trong Mnesia với một bản trên node hiện tại, mất node là mất message (https://github.com/rabbitmq/rabbitmq-delayed-message-exchange). README chỉ sang quorum queue: từ RabbitMQ 4.4, publisher hoãn giao bằng header `x-opt-delivery-time` (https://www.rabbitmq.com/docs/quorum-queues).",
    },
    {
      t: "**Backlog dồn khi poller trễ** — giới hạn mỗi vòng và đo độ trễ so với hạn chạy.",
      why: "Sau sự cố, mọi job quá hạn cùng tới hạn và đổ vào worker cùng lúc. Metric nên theo dõi là `now - due_ts` của job cũ nhất chưa nhận, không chỉ số job chờ.",
    },
  ],
  tips: [
    "Nói rõ hai tầng: timing wheel cho timer ngắn trong process, delay queue bền cho hẹn giờ nghiệp vụ.",
  ],
  cards: [
    [
      "Vì sao Kafka dùng timing wheel thay vì `DelayQueue` cho request chờ?",
      "Huỷ timer O(1) và thêm O(số tầng) thay vì O(log n); phần lớn request xong trước timeout nên huỷ rất thường xuyên.",
    ],
    [
      "Wheel 512 ô, tick 100 ms. Timer 2 phút nằm ở đâu?",
      "Theo cách đếm vòng của code trên: 1.200 tick vượt 512 ô, nên vào ô (con trỏ + 1.200) mod 512, còn 2 vòng.",
    ],
    [
      "Hai poller cùng lấy được một job từ sorted set. Làm sao chỉ một bên chạy?",
      "Cả hai gọi `ZREM`; chỉ bên nhận về 1 được chạy, bên nhận 0 bỏ qua.",
    ],
  ],
  related: ["queue"],
});
