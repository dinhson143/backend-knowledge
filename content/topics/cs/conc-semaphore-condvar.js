BK.topic({
  id: "conc-semaphore-condvar",
  track: "cs",
  section: "cs-os",
  title: "Semaphore & Condition Variable",
  goal: "Chọn semaphore hay condition variable và chờ điều kiện đúng cách trong vòng while",
  needs: ["concurrency", "conc-monitor-rwlock"],
  tldr: {
    t: "**Semaphore** là bộ đếm permit: `acquire` lấy một, hết thì chờ, `release` trả lại. **Condition variable** cho thread ngủ tới khi điều kiện trên state chung đúng, và luôn kiểm tra lại trong `while`.",
    why: "Java nói semaphore không có đối tượng permit thật, chỉ giữ một con số (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html). `await` nhả lock và ngủ một cách nguyên tử, rồi giành lại lock trước khi trả về (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html).",
  },
  story: {
    problem: "API ngoài chỉ chịu 10 lời gọi đồng thời; 200 thread cùng gọi thì nhận `429` hàng loạt.",
    idea: "Bọc lời gọi bằng semaphore 10 permit; thread thứ 11 chờ tới khi có permit được trả.",
    tradeoff: "Semaphore không biết ai giữ permit, nên quên `release` hay trả thừa làm bộ đếm lệch mãi.",
  },
  diagrams: [
    {
      src: "content/svg/conc-semaphore-condvar-await.svg",
      caption: "Thread chờ nhả lock và ngủ trong một bước, bên kia đổi state rồi mới `signalAll`, và thread thức dậy kiểm `while` lần nữa trước khi làm việc.",
      source: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html",
    },
  ],
  table: {
    head: ["Primitive", "Giữ gì", "Chủ sở hữu", "Dùng khi"],
    rows: [
      {
        cells: ["Mutex", "Trạng thái khoá hoặc mở.", "Thread đã khoá mới được mở.", "Bảo vệ đoạn đọc–sửa–ghi state chung."],
        why: "Java ghi rõ nhiều cài đặt `Lock` chỉ cho chủ sở hữu nhả lock, khác với semaphore (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html). Vì sao cần lock: xem Race Condition.",
      },
      {
        cells: ["Semaphore", "Bộ đếm permit không âm.", "Không có; thread nào cũng `release` được.", "Giới hạn N việc đồng thời, đếm tài nguyên."],
        why: "Bộ đếm không bao giờ dưới 0; `acquire` gặp 0 thì chờ tới khi thread khác `release` (https://docs.python.org/3/library/threading.html). Java không đòi thread `release` phải là thread đã `acquire`; dùng đúng là quy ước của ứng dụng.",
      },
      {
        cells: ["Binary semaphore", "Một hoặc không permit.", "Không có.", "Báo hiệu giữa hai thread, hoặc lock cần nhả từ thread khác."],
        why: "Semaphore khởi tạo 1 dùng được như lock, nhưng thread khác chủ vẫn nhả được. Java nêu đây là điểm có ích trong vài ngữ cảnh như phục hồi deadlock (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html).",
      },
      {
        cells: ["Condition variable", "Không giữ trạng thái; chỉ là hàng chờ.", "Gắn với một lock, phải giữ lock khi gọi.", "Chờ tới khi điều kiện trên state chung đúng."],
        why: "`notify()` khi không ai chờ là no-op (https://docs.python.org/3/library/threading.html), nên tín hiệu không được nhớ. Điều kiện phải nằm trong state chung; semaphore thì nhớ mỗi lần `release` trong bộ đếm.",
      },
    ],
  },
  sections: [
    {
      title: "Chờ trên condition: năm bước",
      flow: true,
      points: [
        {
          t: "**Giữ lock** — lấy lock gắn với condition rồi mới đọc state chung.",
          why: "Python ném `RuntimeError` nếu gọi `wait` hay `notify` khi chưa giữ lock (https://docs.python.org/3/library/threading.html). POSIX bắt buộc mutex đã được thread gọi khoá (https://man7.org/linux/man-pages/man3/pthread_cond_wait.3p.html). Java thường ném `IllegalMonitorStateException`.",
        },
        {
          t: "**Kiểm tra điều kiện trong `while`** — điều kiện đã đúng thì làm việc luôn, sai mới `wait`.",
          why: "Kiểm tra trước khi chờ để không ngủ khi tín hiệu đã tới từ trước; condition không nhớ tín hiệu cũ.",
        },
        {
          t: "**`wait` nhả lock và ngủ** — hai việc xảy ra nguyên tử, không có khe hở giữa chúng.",
          why: "POSIX và Java đều mô tả việc nhả mutex và chặn thread là nguyên tử (https://man7.org/linux/man-pages/man3/pthread_cond_wait.3p.html). Có khe hở thì thread kia có thể đổi state và `signal` đúng lúc chưa ai chờ, tín hiệu mất.",
        },
        {
          t: "**Bên kia đổi state rồi `signal`** — sửa state trước, báo sau, cùng trong lock.",
          why: "`notify` không nhả lock; thread được đánh thức chỉ chạy tiếp khi bên báo nhả lock (https://docs.python.org/3/library/threading.html). Đổi state ngoài lock thì thread chờ có thể đọc state cũ ngay trước khi ngủ, rồi ngủ mãi.",
        },
        {
          t: "**Thức dậy, quay lại `while`** — giành lại lock, kiểm tra điều kiện lần nữa trước khi làm việc.",
          why: "Khi `await` trả về, Java bảo đảm thread đang giữ lock (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html). Giữ lock không có nghĩa điều kiện còn đúng, vì thread khác có thể đã chạy trước và đổi state.",
        },
      ],
    },
    {
      title: "Vì sao phải `while`, không `if`",
      table: {
        head: ["Thức dậy vì", "Điều kiện lúc chạy tiếp"],
        rows: [
          {
            cells: ["**Spurious wakeup**: không ai `signal` mà vẫn thức.", "Chưa từng đúng."],
            why: "POSIX cho phép spurious wakeup và yêu cầu đánh giá lại điều kiện sau mỗi lần trả về (https://man7.org/linux/man-pages/man3/pthread_cond_wait.3p.html). Phần rationale nêu vài cài đặt trên máy nhiều CPU có thể đánh thức nhiều thread khi signal đồng thời. Java cũng cho phép và khuyên luôn chờ trong vòng lặp.",
          },
          {
            cells: ["Thread khác chen vào trước khi mình giành lại lock.", "Đã đúng, nhưng thread kia lấy mất."],
            why: "Python giải thích `wait()` có thể trả về sau một khoảng tuỳ ý, khi điều kiện gây ra `notify()` không còn đúng nữa (https://docs.python.org/3/library/threading.html). Ví dụ kinh điển là consumer khác lấy mất phần tử: xem Producer–Consumer.",
          },
          {
            cells: ["`signalAll` hay `notify_all` đánh thức cả nhóm.", "Chỉ thread đầu tiên được việc."],
            why: "Mỗi thread thức phải giành lại lock trước khi `await` trả về, nên chúng chạy lần lượt (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html). Thread chạy sau thấy state đã đổi.",
          },
          {
            cells: ["Hết `timeout`.", "Có thể vẫn sai."],
            why: "Java `awaitNanos` trả số nano giây còn lại, để vòng lặp quyết định chờ tiếp bao lâu. Python `wait_for(predicate, timeout)` tự gọi `wait` lặp lại tới khi predicate đúng hoặc hết timeout (https://docs.python.org/3/library/threading.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**`release` luôn trong `finally`**: lỗi giữa chừng mà không trả permit thì semaphore mất dần sức chứa.",
          why: "Python `BoundedSemaphore` ném `ValueError` khi giá trị vượt giá trị đầu, bắt được lỗi trả thừa (https://docs.python.org/3/library/threading.html). Trả thiếu thì không primitive nào báo; chỉ thấy hệ thống chậm dần rồi treo.",
        },
        {
          t: "**Semaphore mặc định không fair**: thread mới có thể lấy permit trước thread đã chờ lâu.",
          why: "Java gọi đây là barging; `new Semaphore(n, true)` bảo đảm FIFO cho các lời gọi `acquire`. `tryAcquire()` không timeout bỏ qua fairness và lấy ngay permit đang rảnh (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html). Thread chờ mãi: xem Livelock, Starvation, Fairness.",
        },
        {
          t: "**`signal` chỉ khi mọi thread chờ cùng một điều kiện**; nhiều điều kiện thì tách condition hoặc dùng `signalAll`.",
          why: "`signal` đánh thức một thread bất kỳ trong hàng chờ (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/locks/Condition.html). Nó có thể đánh thức nhầm thread chờ điều kiện khác, và thread cần thức thì ngủ tiếp. Java tách `notFull` và `notEmpty` cho bounded buffer vì lý do này.",
        },
        {
          t: "**Không dựa vào thứ tự thức**: Python không định nghĩa thread nào được đánh thức trước.",
          why: "Python nói mỗi `release()` đánh thức đúng một thread, nhưng không nên dựa vào thứ tự (https://docs.python.org/3/library/threading.html). Cần thứ tự thì ghi lượt vào state chung, như bài in theo lượt trong Bài coding concurrency kinh điển.",
        },
        {
          t: "**Semaphore cũng tạo happens-before**: ghi trước `release` thấy được sau `acquire` thành công ở thread khác.",
          why: "Java ghi rõ hiệu ứng memory consistency này (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Semaphore.html). Xem Memory Model & Happens-before.",
        },
      ],
    },
    {
      title: "Java: semaphore 2 permit, chờ config bằng `Condition`",
      code: {
        lang: "java",
        lines: [
          "import java.util.concurrent.*;",
          "import java.util.concurrent.atomic.AtomicInteger;",
          "import java.util.concurrent.locks.*;",
          "",
          "public class Gate {",
          ["    static final Semaphore permits = new Semaphore(2, true);", "2 permit, fair: FIFO"],
          "    static final AtomicInteger running = new AtomicInteger(), peak = new AtomicInteger();",
          "",
          "    static final Lock lock = new ReentrantLock();",
          "    static final Condition ready = lock.newCondition();",
          ["    static boolean configLoaded = false;", "điều kiện nằm trong state, chỉ đọc ghi khi giữ lock"],
          "",
          "    static void callApi() throws InterruptedException {",
          ["        if (!permits.tryAcquire(1, TimeUnit.SECONDS)) throw new IllegalStateException(\"bận\");", "chờ có hạn, hết giờ thì từ chối"],
          "        try {",
          "            peak.accumulateAndGet(running.incrementAndGet(), Math::max);",
          "            Thread.sleep(50);",
          "            running.decrementAndGet();",
          "        } finally {",
          ["            permits.release();", "luôn trả permit"],
          "        }",
          "    }",
          "",
          "    static void awaitConfig() throws InterruptedException {",
          "        lock.lock();",
          "        try {",
          ["            while (!configLoaded) ready.await();", "while, không if"],
          "        } finally {",
          "            lock.unlock();",
          "        }",
          "    }",
          "",
          "    public static void main(String[] args) throws Exception {",
          ["        try (var pool = Executors.newFixedThreadPool(6)) {", "Java 19+: đóng pool là chờ mọi task xong"],
          "            for (int i = 0; i < 6; i++) pool.submit(() -> { awaitConfig(); callApi(); return null; });",
          "            Thread.sleep(100);",
          "            lock.lock();",
          "            try {",
          ["                configLoaded = true;", "đổi state trước"],
          ["                ready.signalAll();", "rồi đánh thức cả 6 thread"],
          "            } finally {",
          "                lock.unlock();",
          "            }",
          "        }",
          ["        System.out.println(\"đồng thời tối đa: \" + peak.get());", "in 2"],
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Viết `wait` thì viết luôn `while` quanh nó, hoặc dùng `wait_for(predicate)` trong Python.",
  ],
  cards: [
    ["Vì sao `wait` phải nằm trong `while`?", "Thread có thể thức do spurious wakeup, do thread khác lấy mất, hoặc do `signalAll`; điều kiện lúc chạy tiếp có thể đã sai."],
    ["Semaphore 1 permit khác mutex ở đâu?", "Semaphore không có chủ: thread khác thread `acquire` vẫn `release` được. Mutex chỉ cho thread đã khoá mở."],
    ["Vì sao `notify` khi chưa ai chờ là nguy hiểm?", "Condition không nhớ tín hiệu; thread đến sau sẽ ngủ mãi nếu không kiểm tra điều kiện trong state trước khi `wait`."],
  ],
});
