BK.topic({
  id: "thr-work-stealing",
  track: "cs",
  section: "cs-os",
  title: "Work-stealing Scheduler",
  goal: "Giải thích cách runtime chia việc vào queue riêng từng worker và lấy trộm khi rảnh",
  needs: ["thr-thread-pool", "thr-green-threads"],
  tldr: {
    t: "**Work stealing**: mỗi worker giữ một **deque** (hàng đợi hai đầu) riêng; worker hết việc thì **lấy trộm** từ deque của worker khác. Không còn một queue chung để mọi thread tranh lock.",
    why: "Deque chỉ hỗ trợ ba thao tác: chủ deque push và pop, thread khác chỉ poll (lấy trộm). Deque của ForkJoinPool gần giống thiết kế của Chase và Lev, SPAA 2005 (https://github.com/openjdk/jdk/blob/master/src/java.base/share/classes/java/util/concurrent/ForkJoinPool.java).",
  },
  story: {
    problem: "Pool một queue chung: 32 core cùng tranh một lock, task con sinh ra phải xếp cuối hàng.",
    idea: "Mỗi worker chạy việc trong deque của mình, chỉ đi lấy việc của worker khác khi rảnh.",
    tradeoff: "Mất thứ tự FIFO toàn cục, và task phải chia đủ nhỏ thì worker rảnh mới có việc để lấy.",
  },
  diagrams: [
    {
      src: "content/svg/thr-work-stealing-steal-half.svg",
      caption: "Worker hết việc xem runnext, queue riêng, queue chung theo nhịp, rồi lấy trộm một nửa queue của worker khác trước khi ngủ.",
      source: "https://go.dev/src/runtime/proc.go",
    },
  ],
  sections: [
    {
      title: "Worker tìm việc kế tiếp",
      flow: true,
      points: [
        {
          t: "**Ô ưu tiên** — task vừa được task hiện tại đánh thức chạy ngay sau nó: `runnext` của Go, LIFO slot của Tokio.",
          why: "Go cho goroutine này hưởng phần time slice còn lại, nên nhóm goroutine gửi rồi chờ nhau chạy liền như một khối (https://go.dev/src/runtime/runtime2.go). LIFO slot của Tokio không bị lấy trộm và tự tắt sau 3 lần dùng liên tiếp (https://docs.rs/tokio/latest/tokio/runtime/index.html).",
        },
        {
          t: "**Queue riêng** — mỗi P của Go giữ tối đa 256 goroutine, mỗi worker Tokio 256 task; queue chung được xem định kỳ.",
          why: "Run queue của P truy cập không cần lock (https://go.dev/src/runtime/runtime2.go). Cứ 61 lượt lập lịch, Go lấy từ queue chung một lần để giữ công bằng (https://go.dev/src/runtime/proc.go). Tokio mặc định nhắm khoảng 10 ms giữa hai lần xem queue chung (https://docs.rs/tokio/latest/tokio/runtime/index.html).",
        },
        {
          t: "**Lấy trộm một nửa** — queue riêng và queue chung đều rỗng thì worker lấy một nửa queue của worker khác.",
          why: "Go `runqsteal` lấy một nửa run queue của P khác, thử tối đa 4 vòng qua các P (https://go.dev/src/runtime/proc.go). Tokio cũng chuyển một nửa queue của worker bị lấy trộm sang queue của mình.",
        },
        {
          t: "**Ngủ chờ việc** — không lấy trộm được gì thì worker dừng tới khi có việc mới.",
          why: "Worker của ForkJoinPool tìm task được gửi vào pool hoặc do task khác tạo ra, hết việc thì chặn chờ (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html).",
        },
      ],
    },
    {
      title: "Runtime dùng work stealing",
      table: {
        head: ["Runtime", "Queue riêng", "Điểm cần biết"],
        rows: [
          {
            cells: ["Go scheduler", "Mỗi P một run queue 256 goroutine.", "Queue đầy thì đẩy một lô sang queue chung."],
            why: "P là tài nguyên bắt buộc để chạy code Go; M là OS thread (https://go.dev/src/runtime/proc.go). Xem Goroutine & Virtual Thread.",
          },
          {
            cells: ["Tokio multi-thread", "Mỗi worker một queue 256 task, cộng LIFO slot.", "Queue đầy thì chuyển một nửa sang queue chung."],
          },
          {
            cells: ["Java `ForkJoinPool`", "Mỗi worker một deque.", "Mặc định chạy việc của mình kiểu stack; `asyncMode=true` đổi sang FIFO."],
            why: "FIFO hợp với worker chỉ xử lý task kiểu sự kiện không bao giờ được join (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html).",
          },
          {
            cells: ["`Executors.newWorkStealingPool()`", "Pool work-stealing với parallelism bằng số CPU.", "Không bảo đảm thứ tự chạy task."],
            why: "Từ Java 8; số thread thực tế có thể tăng giảm (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Executors.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi dùng",
      points: [
        {
          t: "**Chặn I/O trong ForkJoinPool** giữ mất worker; pool chỉ thử bù thread khi việc chặn bọc trong `ManagedBlocker`.",
          why: "Tài liệu nói pool không bảo đảm điều chỉnh khi gặp blocked I/O hay đồng bộ không được quản lý. `managedBlock` có thể bật thread dự phòng trong lúc chặn (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinPool.html).",
        },
        {
          t: "**`CompletableFuture` async không truyền executor** chạy trên common pool; việc chặn I/O nên có executor riêng.",
          why: "Mọi method async không có tham số Executor dùng `ForkJoinPool.commonPool()` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/CompletableFuture.html). Common pool cũng chạy mọi `ForkJoinTask` không gửi vào pool cụ thể.",
        },
        {
          t: "**Chia task cỡ vừa**: khoảng 100 tới 10.000 bước tính cơ bản mỗi task.",
          why: "Task quá lớn thì không song song được; quá nhỏ thì chi phí quản lý task lấn át việc thật (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinTask.html).",
        },
        {
          t: "**Join task trong cùng trước**: `a.fork(); b.fork(); b.join(); a.join();` nhanh hơn join `a` trước.",
          why: "Cặp fork và join giống gọi rồi trả về của hàm đệ quy song song, nên trả về theo thứ tự trong cùng trước (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ForkJoinTask.html).",
        },
      ],
    },
    {
      title: "Cộng mảng bằng fork/join",
      code: {
        lang: "java",
        lines: [
          "import java.util.concurrent.ForkJoinPool;",
          "import java.util.concurrent.RecursiveTask;",
          "",
          "public class SumTask extends RecursiveTask<Long> {",
          "    static final int THRESHOLD = 10_000;",
          "    final long[] data;",
          "    final int lo, hi;",
          "",
          "    SumTask(long[] data, int lo, int hi) {",
          "        this.data = data; this.lo = lo; this.hi = hi;",
          "    }",
          "",
          "    @Override",
          "    protected Long compute() {",
          ["        if (hi - lo <= THRESHOLD) {", "đủ nhỏ thì tính luôn"],
          "            long sum = 0;",
          "            for (int i = lo; i < hi; i++) sum += data[i];",
          "            return sum;",
          "        }",
          "        int mid = (lo + hi) >>> 1;",
          "        SumTask left = new SumTask(data, lo, mid);",
          ["        left.fork();", "đẩy vào deque riêng, worker rảnh có thể lấy trộm"],
          ["        long right = new SumTask(data, mid, hi).compute();", "nửa kia tính ngay ở thread này"],
          "        return left.join() + right;",
          "    }",
          "",
          "    public static void main(String[] args) {",
          "        long[] data = new long[1_000_000];",
          "        for (int i = 0; i < data.length; i++) data[i] = i;",
          "        ForkJoinPool pool = ForkJoinPool.commonPool();",
          ["        System.out.println(pool.invoke(new SumTask(data, 0, data.length)));", "499999500000"],
          ["        System.out.println(\"steals: \" + pool.getStealCount());", "ước lượng, đổi mỗi lần chạy"],
          "    }",
          "}",
        ],
      },
    },
  ],
  tips: [
    "Được hỏi Go hay Tokio chia việc thế nào: kể queue riêng, queue chung kiểm theo nhịp, rồi lấy trộm một nửa.",
    "Thấy `CompletableFuture` async chậm bất thường: kiểm tra common pool có task đang chặn I/O không.",
  ],
  cards: [
    ["Worker Go hết việc trong queue riêng thì làm gì?", "Thử queue chung, rồi lấy trộm một nửa run queue của P khác, thử tối đa 4 vòng."],
    ["Vì sao không nên chặn I/O trong ForkJoinPool?", "Worker bị chặn không chạy task khác, và pool không bảo đảm bù thread trừ khi dùng `ManagedBlocker`."],
    ["`runnext` của Go giải quyết gì?", "Goroutine vừa được đánh thức chạy ngay sau goroutine hiện tại, không phải xếp cuối run queue."],
  ],
});
