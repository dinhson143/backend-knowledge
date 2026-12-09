BK.topic({
  id: "async-reactive-streams",
  track: "cs",
  section: "cs-async",
  title: "Reactive Streams",
  goal: "Nhận ra khi nào reactive đáng dùng hơn async/await",
  needs: ["async-backpressure"],
  tldr: {
    t: "**Reactive Streams** là chuẩn stream async có backpressure không chặn: Subscriber gọi `request(n)` để xin tối đa n phần tử, Publisher **không được gửi quá** số đã xin.",
    why: "Spec chỉ có bốn interface và một bộ luật; JDK 9 đưa đúng bộ interface này vào `java.util.concurrent.Flow` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/Flow.html). Project Reactor và `Flowable` của RxJava đều cài theo spec.",
  },
  story: {
    problem: "Code non-blocking không còn lời gọi chặn làm phanh tự nhiên, nên producer nhanh làm ngập tầng chậm phía sau.",
    idea: "Đảo chiều tín hiệu: bên nhận báo còn nhận được bao nhiêu, bên gửi chỉ gửi trong hạn mức đó.",
    tradeoff: "Logic thành chuỗi operator khó đọc và khó debug hơn code tuần tự.",
  },
  diagrams: [
    {
      src: "content/svg/async-reactive-streams-request-n.svg",
      caption: "Subscriber xin `request(2)` thì Publisher gửi đúng hai `onNext` rồi dừng, tới khi Subscriber ghi xong và xin thêm.",
      source: "https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md",
    },
  ],
  table: {
    head: ["Interface", "Phương thức", "Vai trò"],
    rows: [
      ["`Publisher<T>`", "`subscribe(Subscriber)`", "Nguồn phát phần tử, chỉ phát khi được xin."],
      {
        cells: ["`Subscriber<T>`", "`onSubscribe`, `onNext`, `onError`, `onComplete`", "Nhận tín hiệu từ Publisher, lần lượt từng cái."],
        why: "Bốn tín hiệu phải tới tuần tự, không chồng nhau (luật 1.3). Subscriber không được ném exception từ các hàm này; muốn báo lỗi thì huỷ Subscription (luật 2.13, https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md).",
      },
      ["`Subscription`", "`request(n)`, `cancel()`", "Kênh ngược để Subscriber xin thêm hoặc dừng."],
      ["`Processor<T, R>`", "Vừa là Subscriber vừa là Publisher", "Một bước biến đổi nằm giữa hai đầu."],
    ],
  },
  sections: [
    {
      title: "Vòng đời một subscription",
      intro: "Mọi stream theo spec đi qua bốn bước này. Luật đánh số theo README của spec.",
      flow: true,
      points: [
        {
          t: "**Đăng ký** — `subscribe` gọi `onSubscribe` trước mọi tín hiệu khác và trao cho Subscriber một `Subscription`.",
          why: "Luật 1.9 (https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md). Trong Reactor, chuỗi operator chưa chạy gì cho tới lúc này; subscribe mới gửi request ngược lên nguồn (https://projectreactor.io/docs/core/release/reference/reactiveProgramming.html).",
        },
        {
          t: "**Xin dữ liệu** — Subscriber gọi `request(n)`; chưa xin thì không nhận được `onNext` nào.",
          why: "Luật 2.1. `n <= 0` là sai luật, Publisher phải báo `onError` với `IllegalArgumentException` (luật 3.9). Các lần `request` cộng dồn thành **demand**: số phần tử đã xin mà chưa giao (https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md).",
        },
        {
          t: "**Nhận phần tử** — Publisher gọi `onNext` tối đa bằng demand còn lại; Subscriber xử lý xong thì xin tiếp.",
          why: "Luật 1.1: tổng `onNext` luôn không vượt tổng đã xin. Subscriber xin thêm lúc nào cũng được; Subscription phải nhận demand tới `Long.MAX_VALUE` (luật 3.17, https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md).",
        },
        {
          t: "**Kết thúc** — Publisher gửi `onComplete` hoặc `onError`, hoặc Subscriber gọi `cancel()`; sau đó không còn tín hiệu nào.",
          why: "Luật 1.7: sau trạng thái kết thúc không được có tín hiệu nữa. Luật 3.13: `cancel()` buộc Publisher bỏ tham chiếu tới Subscriber, nên stream bị huỷ không giữ bộ nhớ (https://raw.githubusercontent.com/reactive-streams/reactive-streams-jvm/master/README.md).",
        },
      ],
    },
    {
      title: "Khi nguồn không chậm lại được",
      intro: "Spec chỉ đặt cơ chế; nguồn không chậm được thì phải giữ trong buffer, bỏ hay báo lỗi. Bảng dùng tên operator của Reactor.",
      table: {
        head: ["Operator", "Hết demand thì", "Hợp khi"],
        rows: [
          {
            cells: ["`onBackpressureBuffer(maxSize)`", "Giữ tối đa `maxSize` phần tử, tràn thì lỗi overflow và huỷ nguồn.", "Không được mất phần tử, burst ngắn."],
            why: "Spring nói rõ spec chỉ đặt cơ chế, nguồn không chậm được thì phải buffer, bỏ hoặc báo lỗi (https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html). Bản không tham số dùng buffer vô hạn, tức chỉ dời chỗ OOM. Mọi operator `onBackpressure*` xin vô hạn từ phía trên rồi tự xử lý phần dư (https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Flux.html).",
          },
          ["`onBackpressureDrop()`", "Bỏ mọi phần tử đến trong lúc downstream chưa xin.", "Metric, mẫu đo bỏ vài điểm cũng được."],
          ["`onBackpressureLatest()`", "Chỉ giữ phần tử mới nhất.", "Giá, vị trí: chỉ cần trạng thái mới nhất."],
          ["`onBackpressureError()`", "Báo lỗi overflow ngay.", "Muốn lộ quá tải sớm thay vì giấu."],
          {
            cells: ["`limitRate(n)`", "Chia request lớn thành từng lô tối đa n.", "Nguồn đọc theo trang như DB paging."],
            why: "Operator xin lô mới khi đã nhận 75% lô trước; mọi phần tử vẫn được xử lý, khác `take` cắt tổng số (https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Flux.html).",
          },
        ],
      },
    },
    {
      title: "Bẫy và cách chọn",
      points: [
        {
          t: "**`request(Long.MAX_VALUE)` là tắt backpressure**: Publisher được coi demand là vô hạn.",
          why: "Luật 3.17 cho phép coi demand từ 2^63-1 trở lên là \"effectively unbounded\". Reactor `subscribe(consumer)` xin đúng `Long.MAX_VALUE`; muốn điều nhịp thì dùng `BaseSubscriber` (https://projectreactor.io/docs/core/release/api/reactor/core/publisher/Flux.html).",
        },
        {
          t: "**RxJava tách hai loại**: `Flowable` có backpressure theo spec, `Observable` không có.",
          why: "README của RxJava dành `Observable` cho chuỗi ngắn và sự kiện GUI. Chuyển `Observable` sang `Flowable` phải chọn chiến lược tràn: buffer, bỏ hoặc giữ mới nhất (https://github.com/ReactiveX/RxJava/blob/3.x/README.md).",
        },
        {
          t: "**Cold** chạy lại từ đầu cho mỗi Subscriber; **hot** đang chạy sẵn, Subscriber đến muộn chỉ thấy tín hiệu sau lúc subscribe.",
          why: "Cold sinh lại dữ liệu từ nguồn cho từng Subscriber; hot phát chung một luồng cho mọi Subscriber đang nghe (https://projectreactor.io/docs/core/release/reference/reactiveProgramming.html).",
        },
        {
          t: "**Một lời gọi blocking làm nghẽn**: stack non-blocking chỉ có ít thread event loop.",
          why: "WebFlux chạy trên thread pool nhỏ, cỡ cố định, vì giả định app không bao giờ chặn. Có JPA hay JDBC blocking thì Spring khuyên giữ Spring MVC (https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html).",
        },
        {
          t: "**Chỉ đổi sang reactive khi cả stack non-blocking**; app MVC đang chạy tốt thì Spring khuyên giữ nguyên.",
          why: "Spring: code tuần tự dễ viết, đọc và debug nhất, và phần lớn thư viện vốn blocking. Bắt đầu nhỏ bằng `WebClient` gọi service khác rồi đo lợi ích (https://docs.spring.io/spring-framework/reference/web/webflux/new-framework.html).",
        },
        {
          t: "**Virtual thread** cho code tuần tự phục vụ nhiều request mà không cần chuỗi operator.",
          why: "JEP 444: ở kiểu pipeline async, stack trace không còn ngữ cảnh, debugger không bước qua được logic request, profiler không gán được chi phí. Virtual thread giữ code tuần tự mà vẫn phục vụ nhiều request (https://openjdk.org/jeps/444).",
        },
      ],
    },
    {
      title: "Ví dụ: Subscriber chậm xin từng phần tử (Java 21+)",
      code: {
        lang: "java",
        lines: [
          "import java.util.concurrent.CountDownLatch;",
          "import java.util.concurrent.ForkJoinPool;",
          "import java.util.concurrent.SubmissionPublisher;",
          "import java.util.concurrent.Flow.Subscriber;",
          "import java.util.concurrent.Flow.Subscription;",
          "",
          "public class SlowConsumer {",
          "    public static void main(String[] args) throws Exception {",
          "        var done = new CountDownLatch(1);",
          ["        try (var pub = new SubmissionPublisher<Integer>(ForkJoinPool.commonPool(), 4)) {", "Buffer tối đa 4 phần tử cho mỗi Subscriber."],
          "            pub.subscribe(new Subscriber<Integer>() {",
          "                Subscription sub;",
          ["                public void onSubscribe(Subscription s) { sub = s; s.request(1); }", "Xin phần tử đầu tiên."],
          "                public void onNext(Integer x) {",
          "                    System.out.println(\"onNext \" + x);",
          ["                    sleep(50);", "Giả lập xử lý chậm."],
          ["                    sub.request(1);", "Xong mới xin tiếp: demand không bao giờ quá 1."],
          "                }",
          "                public void onError(Throwable t) { t.printStackTrace(); done.countDown(); }",
          "                public void onComplete() { System.out.println(\"onComplete\"); done.countDown(); }",
          "            });",
          ["            for (int i = 1; i <= 10; i++) pub.submit(i);", "`submit` chặn producer khi buffer đầy."],
          ["        }", "`close()` gửi `onComplete` sau phần tử cuối."],
          "        done.await();",
          "    }",
          "",
          "    static void sleep(long ms) {",
          "        try { Thread.sleep(ms); } catch (InterruptedException e) { Thread.currentThread().interrupt(); }",
          "    }",
          "}",
          "",
          ["// java SlowConsumer.java", "In onNext 1 tới onNext 10, rồi onComplete."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi backpressure trong reactive: nói **`request(n)` từ bên nhận** và luật Publisher không gửi quá demand.",
    "Hỏi có nên chuyển sang WebFlux: kiểm tra dependency blocking trước, vì một driver JDBC là đủ phá event loop.",
  ],
  cards: [
    ["Publisher được gửi bao nhiêu `onNext`?", "Không quá tổng số Subscriber đã xin qua `request(n)` trừ số đã giao, tức demand còn lại."],
    ["Vì sao `subscribe(consumer)` trong Reactor không có backpressure?", "Nó xin `Long.MAX_VALUE`, spec cho phép coi là vô hạn nên nguồn đẩy hết tốc độ."],
    ["Nguồn hot không chậm lại được thì làm gì?", "Chọn một chiến lược tràn: buffer có giới hạn, bỏ phần tử, chỉ giữ mới nhất, hoặc báo lỗi overflow."],
  ],
});
