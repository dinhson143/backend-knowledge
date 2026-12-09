BK.topic({
  id: "conc-barrier-latch",
  track: "cs",
  section: "cs-os",
  title: "Barrier & Latch",
  goal: "Chọn CountDownLatch, CyclicBarrier hay Phaser để chờ một nhóm thread",
  needs: ["concurrency", "conc-memory-model"],
  tldr: {
    t: "**Latch** (chốt đếm) mở một lần khi bộ đếm về 0: một bên chờ N việc xong. **Barrier** (rào chắn) bắt N thread chờ nhau rồi cùng đi tiếp, dùng lại mỗi vòng.",
    why: "`CountDownLatch` không reset được; cần đếm lại thì Java khuyên dùng `CyclicBarrier` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CountDownLatch.html). `Phaser` gộp cả hai và cho số bên thay đổi.",
  },
  story: {
    problem: "Service khởi động 3 kết nối song song; dùng `sleep(2)` để đợi thì lúc chạy sớm, lúc treo vô ích.",
    idea: "Mỗi kết nối xong thì đếm xuống một latch; thread chính chờ latch về 0 rồi mới nhận traffic.",
    tradeoff: "Một thread kẹt là cả nhóm kẹt theo, nên mọi lần chờ cần timeout.",
  },
  diagrams: [
    {
      src: "content/svg/conc-barrier-latch-timelines.svg",
      caption: "Latch thả main khi bộ đếm về 0 một lần duy nhất, còn barrier giữ thread tới sớm, chạy action khi thread cuối tới rồi dùng lại cho vòng sau.",
      source: "https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html",
    },
  ],
  table: {
    head: ["Công cụ (Java)", "Ai chờ ai", "Dùng lại", "Số bên"],
    rows: [
      {
        cells: ["`CountDownLatch(n)`", "Bên gọi `await` chờ đủ n lần `countDown`.", "Không, một lần.", "Cố định lúc tạo."],
        why: "Bên đếm xuống không bị chặn, chỉ bên `await` chờ. Bộ đếm đã về 0 thì `countDown` không làm gì và `await` trả về ngay (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CountDownLatch.html).",
      },
      {
        cells: ["`CyclicBarrier(n, action)`", "N thread chờ lẫn nhau.", "Có, mỗi vòng.", "Cố định lúc tạo."],
        why: "`action` chạy một lần mỗi vòng, sau khi thread cuối tới và trước khi ai được đi tiếp, nên hợp để gộp kết quả vòng đó (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html).",
      },
      {
        cells: ["`Phaser`", "Các bên đã đăng ký chờ nhau theo từng phase.", "Có, phase tăng dần.", "Thay đổi: `register`, `arriveAndDeregister`."],
        why: "`arrive` ghi nhận mà không chặn, `arriveAndAwaitAdvance` ghi nhận rồi chờ. Tối đa 65535 bên; nhiều hơn thì ghép phaser thành cây (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Phaser.html).",
      },
    ],
  },
  sections: [
    {
      title: "Một vòng CyclicBarrier",
      flow: true,
      points: [
        {
          t: "**Thread tới sớm** gọi `await()` và bị chặn tới khi đủ `parties` bên.",
          why: "Barrier chỉ thả khi số thread gọi `await` bằng số bên lúc tạo (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html). Pool có ít thread hơn số bên thì thread cuối không bao giờ tới; luôn đặt timeout.",
        },
        {
          t: "**Thread cuối tới**: `action` chạy đúng một lần, trước khi ai được đi tiếp.",
          why: "`action` chạy trên thread tới cuối (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html). Đây là chỗ hợp để gộp kết quả của vòng vừa xong, vì mọi thread đã dừng ở barrier.",
        },
        {
          t: "**Cả nhóm được thả**; việc trước `await` thấy được sau khi `await` trả về.",
          why: "Barrier tạo cạnh happens-before giữa việc trước `await`, `action` và việc sau `await` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html). Thread không cần lock thêm để đọc kết quả của nhau trong vòng trước.",
        },
        {
          t: "**Barrier tự về trạng thái đầu** cho vòng sau; latch thì không reset được.",
          why: "Vì vậy barrier hợp với thuật toán lặp theo vòng. Một thread timeout hay bị interrupt thì barrier vỡ và mọi thread chờ nhận `BrokenBarrierException`; khi đó tạo barrier mới dễ hơn `reset()`.",
        },
      ],
    },
    {
      title: "Tương đương ở Python và Go",
      table: {
        head: ["Runtime", "Kiểu latch", "Kiểu barrier"],
        rows: [
          {
            cells: ["Python `threading`", "Không có latch; chờ future bằng `concurrent.futures.wait`.", "`threading.Barrier(parties, action, timeout)`, dùng lại được."],
            why: "`wait` mặc định `return_when=ALL_COMPLETED`, trả về hai tập `done` và `not_done` (https://docs.python.org/3/library/concurrent.futures.html). `Barrier` có từ 3.2, `wait()` trả số từ 0 tới `parties - 1` (https://docs.python.org/3/library/threading.html).",
          },
          {
            cells: ["Python `asyncio`", "`asyncio.gather` hoặc `TaskGroup` chờ cả nhóm task.", "`asyncio.Barrier(parties)` từ 3.11."],
            why: "`asyncio.Barrier` không thread-safe; primitive của asyncio chỉ dùng giữa các task trong một event loop (https://docs.python.org/3/library/asyncio-sync.html). `TaskGroup` (3.11) chờ mọi task khi thoát khối `async with` (https://docs.python.org/3/library/asyncio-task.html); xem Structured Concurrency.",
          },
          {
            cells: ["Go", "`sync.WaitGroup`: `Add`, `Done`, `Wait`.", "Gói `sync` không có kiểu barrier riêng."],
            why: "`Add` dương khi bộ đếm đang 0 phải xảy ra trước `Wait`, nên gọi `Add` trước khi `go`. Go 1.25 thêm `wg.Go(f)` làm cả hai việc (https://pkg.go.dev/sync#WaitGroup). Gói `sync` chỉ có `Cond`, `Locker`, `Map`, `Mutex`, `Once`, `Pool`, `RWMutex`, `WaitGroup` (https://pkg.go.dev/sync).",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Barrier vỡ kéo cả nhóm**: một thread timeout hay bị interrupt thì mọi thread đang chờ nhận `BrokenBarrierException`.",
          why: "Java gọi đây là mô hình all-or-none (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html). Python tương tự với `BrokenBarrierError`, và khuyên tạo barrier có `timeout` thay vì tự `abort()` (https://docs.python.org/3/library/threading.html).",
        },
        {
          t: "**Thread pool nhỏ hơn số bên** thì barrier không bao giờ đủ: có timeout thì vỡ, không có thì treo.",
          why: "Worker đã tới barrier giữ hết thread của pool, task cuối nằm trong queue không có thread chạy. Chạy code bên dưới với pool `n - 1`: sau 5 giây một thread nhận `TimeoutException`, thread khác nhận `BrokenBarrierException`, latch trả `false`. Pool phải có ít nhất `parties` thread.",
        },
        {
          t: "**Barrier vỡ thì tạo cái mới** thay vì `reset()` khi còn thread chưa rõ trạng thái.",
          why: "`reset()` làm thread đang chờ nhận lỗi, và sau khi vỡ thì các thread phải tự đồng bộ để chọn ai reset. Cả Java lẫn Python đều nói tạo barrier mới có thể dễ hơn (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html, https://docs.python.org/3/library/threading.html).",
        },
        {
          t: "**Latch cũng là cạnh happens-before**: kết quả worker ghi trước `countDown` thấy được sau khi `await` trả về.",
          why: "Java bảo đảm điều này cho `CountDownLatch` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CountDownLatch.html). Với `CyclicBarrier`, việc trước `await` thấy được trong `action` và sau khi `await` trả về (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CyclicBarrier.html). Xem Memory Model & Happens-before.",
        },
        {
          t: "**Chọn một thread làm việc dọn dẹp** bằng giá trị trả về của `await` hay `wait()`.",
          why: "Java `await` trả chỉ số tới: 0 là thread tới cuối. Python trả mỗi thread một số khác nhau từ 0 tới `parties - 1`, nên `if i == 0` chọn đúng một thread (https://docs.python.org/3/library/threading.html).",
        },
      ],
    },
    {
      title: "Java: 3 worker, 2 vòng barrier, latch báo xong",
      code: {
        lang: "java",
        lines: [
          "import java.util.concurrent.*;",
          "import java.util.concurrent.atomic.AtomicInteger;",
          "",
          "public class Phases {",
          "    public static void main(String[] args) throws Exception {",
          "        int n = 3;",
          ["        var done = new CountDownLatch(n);", "latch: báo cả nhóm đã xong"],
          "        var round = new AtomicInteger();",
          ["        var barrier = new CyclicBarrier(n,", "action chạy khi đủ n thread"],
          "            () -> System.out.println(\"vòng \" + round.incrementAndGet() + \": đủ \" + n + \" worker\"));",
          ["        try (var pool = Executors.newFixedThreadPool(n)) {", "Java 19+; pool phải có ít nhất n thread"],
          "            for (int i = 0; i < n; i++) {",
          "                pool.submit(() -> {",
          "                    for (int r = 0; r < 2; r++) {",
          ["                        barrier.await(5, TimeUnit.SECONDS);", "luôn có timeout"],
          "                    }",
          "                    done.countDown();",
          "                    return null;",
          "                });",
          "            }",
          ["            System.out.println(\"xong hết: \" + done.await(5, TimeUnit.SECONDS));", "true nếu về 0 kịp"],
          "        }",
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi chờ N việc song song: latch hoặc `WaitGroup` nếu chờ một lần, barrier nếu các thread phải chờ nhau mỗi vòng.",
  ],
  cards: [
    ["`CountDownLatch` khác `CyclicBarrier` ở đâu?", "Latch dùng một lần, bên đếm xuống không chờ. Barrier dùng lại mỗi vòng, mọi thread chờ nhau."],
    ["Khi nào dùng `Phaser`?", "Khi số bên thay đổi giữa chừng hoặc có nhiều phase; đăng ký và rời bằng `register`, `arriveAndDeregister`."],
    ["Vì sao `wg.Add(1)` phải gọi trước `go`?", "`Add` dương khi bộ đếm bằng 0 phải xảy ra trước `Wait`; gọi trong goroutine thì `Wait` có thể trả về sớm."],
  ],
});
