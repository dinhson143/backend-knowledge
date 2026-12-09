// Khối code (D13) đã chạy bằng JMH 1.37 (jar từ Maven Central, `javac -proc:full`) trên OpenJDK 25.0.3 (Windows).
// Số đo trong chú thích là của một lần chạy trên máy đó, chỉ để thấy chênh lệch, không phải số chuẩn.
// Ranh giới: `timeit` lấy min và profiler ở code-complexity-perf, py-profiling; JIT là gì ở pl-compile-vs-interpret;
// đo cả hệ thống dưới tải ở load-testing. Topic này nói về cách đo một đoạn code nhỏ cho đúng.
BK.topic({
  id: "code-microbenchmark",
  track: "code",
  section: "code-perf",
  title: "Microbenchmark: JIT, JMH & Go bench",
  goal: "Viết microbenchmark tránh bẫy warmup, dead-code elimination và so A/B bằng thống kê",
  needs: ["code-complexity-perf"],
  tldr: {
    t: "**Microbenchmark** đo một đoạn code nhỏ lặp rất nhiều lần. Đo đúng cần **warmup** cho JIT, chạy trong process riêng, và **dùng kết quả** để compiler không xoá code. Java dùng JMH, Go dùng `b.Loop`.",
    why: "HotSpot chạy method bằng interpreter rồi client compiler (có profile), cuối cùng server compiler sinh mã tối ưu; tiered compilation bật mặc định (https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html). Đo trước khi mã tối ưu sẵn sàng là đo một chương trình khác.",
  },
  story: {
    problem: "Benchmark cộng mảng 1.000 phần tử báo 0,5 ns vì kết quả không dùng, JIT xoá cả vòng lặp.",
    idea: "Dùng harness như JMH: warmup, fork process mới, trả kết quả về để harness tiêu thụ.",
    tradeoff: "Chạy lâu hơn nhiều, và vẫn chỉ đo đoạn nhỏ, không thay profile trên tải thật.",
  },
  diagrams: [
    {
      src: "content/svg/code-microbenchmark-jmh-run.svg",
      caption: "Một lần chạy JMH mặc định với 5 fork, warmup và lần đo trong mỗi fork, kèm ví dụ kết quả không dùng bị JIT xoá nên đo ra dưới 1 ns.",
      source: "https://github.com/openjdk/jmh",
    },
  ],
  table: {
    head: ["Bẫy", "Triệu chứng", "Cách chặn"],
    rows: [
      {
        cells: ["Chưa warmup", "Vài lần đo đầu chậm hơn hẳn các lần sau.", "Chạy warmup rồi mới tính giờ."],
        why: "Mặc định JMH là 5 lần warmup và 5 lần đo, mỗi lần 10 giây, 5 fork (https://github.com/openjdk/jmh/blob/master/jmh-core/src/main/java/org/openjdk/jmh/runner/Defaults.java). Theo đó một benchmark mặc định chạy khoảng 500 giây.",
      },
      {
        cells: ["Dead-code elimination", "Số nhỏ bất thường, thường dưới 1 ns mỗi lần.", "Trả kết quả về hoặc đưa vào `Blackhole`."],
        why: "JMH sample 08: compiler đủ khôn để thấy phép tính thừa và xoá hẳn; kết quả trả về được Blackhole tiêu thụ ngầm (https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java).",
      },
      {
        cells: ["Constant folding", "Thời gian quá nhỏ so với phép tính phải làm.", "Đọc input từ field không `final` của `@State`."],
        why: "JMH sample 10: JVM thấy kết quả luôn như nhau thì tính một lần và kéo ra ngoài vòng lặp đo (https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_10_ConstantFold.java).",
      },
      {
        cells: ["Profile trộn giữa benchmark", "Đổi thứ tự chạy thì số đổi.", "Mỗi benchmark chạy trong JVM fork riêng."],
        why: "JMH sample 12: JVM tối ưu theo profile, các test chạy chung process trộn profile của nhau; JMH fork mặc định (https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_12_Forking.java).",
      },
      {
        cells: ["Setup bị tính giờ", "Số lớn hơn thực tế, nhất là khi setup nặng.", "Setup trong `@Setup`; Go đặt setup trước `b.Loop`."],
        why: "Go blog: không gọi `ResetTimer` thì setup và cleanup bị tính giờ, làm lệch kết quả; `b.Loop` tự xử lý việc này (https://go.dev/blog/testing-b-loop).",
      },
      {
        cells: ["So một lần chạy", "Chênh lệch nằm trong nhiễu mà vẫn bị đọc là nhanh hơn.", "Chạy nhiều lần, so bằng kiểm định thống kê."],
        why: "benchstat khuyên chạy mỗi benchmark ít nhất 10 lần, tốt nhất 20; mặc định nó so A/B bằng Mann-Whitney U-test với alpha 0,05 (https://pkg.go.dev/golang.org/x/perf/cmd/benchstat).",
      },
    ],
  },
  sections: [
    {
      title: "So A/B một thay đổi",
      intro: "Một lần so hai phiên bản đi qua năm bước; bỏ bước nào thì con số cuối không còn đáng tin.",
      flow: true,
      points: [
        {
          t: "**Viết benchmark có input thật** — dữ liệu cùng cỡ và phân bố với production, đọc từ state.",
          why: "Input hằng số mời constant folding; mảng nhỏ nằm gọn trong cache cho số đẹp hơn thực tế. Đây là suy luận thực hành, không phải luật của tool.",
        },
        {
          t: "**Chạy bản cũ nhiều lần** — Go `go test -bench=. -count=10`, JMH để nhiều fork.",
          why: "`-count` chạy mỗi benchmark n lần, mặc định 1; `-benchtime` mặc định 1 giây (https://pkg.go.dev/cmd/go/internal/test). Lưu output vào file để so sau.",
        },
        {
          t: "**Chạy bản mới cùng môi trường** — cùng máy, cùng số lần, cùng JVM flag hay bản Go.",
          why: "Đổi máy, nguồn điện hay tiến trình nền thì chênh lệch đo được có thể đến từ môi trường chứ không từ code. benchstat dặn chọn số lần chạy rồi giữ cố định.",
        },
        {
          t: "**So bằng thống kê** — `benchstat old.txt new.txt`; JMH đọc cột `Error`.",
          why: "benchstat in `~` khi không có khác biệt có ý nghĩa. Đừng chạy lại cho tới khi ra kết quả significant: với ngưỡng 5%, làm vậy sinh dương tính giả (https://pkg.go.dev/golang.org/x/perf/cmd/benchstat).",
        },
        {
          t: "**Giải thích bằng profiler** — số chỉ là dữ liệu; xem vì sao nhanh hơn trước khi kết luận.",
          why: "JMH tự in nhắc: \"The numbers below are just data\", và khuyên dùng profiler qua `-prof`. Đoạn code nhanh hơn 20% mà chỉ chiếm 1% thời gian request thì không đổi gì ở production.",
        },
      ],
    },
    {
      title: "JMH và Go `testing.B`",
      table: {
        head: ["Việc", "JMH (Java)", "Go `testing.B`"],
        rows: [
          ["Warmup", "`@Warmup`, chạy trước rồi mới đo.", "Không cần JIT warmup; Go compile AOT."],
          {
            cells: ["Chống dead-code elimination", "Trả kết quả hoặc dùng `Blackhole`.", "Viết `for b.Loop() { ... }` từ Go 1.24."],
            why: "Compiler nhận vòng lặp có điều kiện chỉ là `b.Loop()` và chặn dead-code elimination trong thân; Go 1.24 làm việc này bằng cách không inline vào thân vòng lặp (https://go.dev/blog/testing-b-loop).",
          },
          ["Cách ly", "`@Fork`, mỗi benchmark một JVM.", "Mỗi lần `go test` là một process."],
          {
            cells: ["Đo cấp phát", "Profiler `-prof gc`.", "Cờ `-benchmem` hoặc `b.ReportAllocs()`."],
            why: "`-benchmem` in thống kê cấp phát bộ nhớ của benchmark (https://pkg.go.dev/cmd/go/internal/test).",
          },
          ["So hai phiên bản", "Cột `Score` kèm `Error`.", "`benchstat` trên nhiều lần chạy."],
        ],
      },
    },
    {
      title: "Ví dụ JMH: kết quả không dùng bị xoá",
      code: {
        lang: "java",
        lines: [
          "package bench;",
          "",
          "import java.util.concurrent.TimeUnit;",
          "import org.openjdk.jmh.annotations.*;",
          "",
          "@State(Scope.Thread)",
          "@BenchmarkMode(Mode.AverageTime)",
          "@OutputTimeUnit(TimeUnit.NANOSECONDS)",
          ["@Warmup(iterations = 3, time = 1)", "Ít hơn mặc định cho chạy nhanh khi thử."],
          "@Measurement(iterations = 5, time = 1)",
          "@Fork(2)",
          "public class SumBench {",
          ["    int[] data = new int[1_000];", "Field không `final` của `@State`: chặn constant folding."],
          "",
          "    @Setup",
          "    public void fill() {",
          "        for (int i = 0; i < data.length; i++) data[i] = i;",
          "    }",
          "",
          "    @Benchmark",
          "    public void wrong() {",
          "        long sum = 0;",
          ["        for (int v : data) sum += v;", "`sum` không ai dùng nên JIT xoá cả vòng lặp. Một lần chạy ví dụ đo 0,534 ns/op, không phải số chuẩn."],
          "    }",
          "",
          "    @Benchmark",
          "    public long right() {",
          "        long sum = 0;",
          "        for (int v : data) sum += v;",
          ["        return sum;", "JMH đưa kết quả vào Blackhole; cùng lần chạy ví dụ đo 65,517 ± 5,533 ns/op."],
          "    }",
          "}",
        ],
      },
    },
  ],
  points: [
    {
      t: "**Dưới 1 ns là đáng ngờ** — một lần lặp có phép tính thật hiếm khi nhanh vậy; nghi code đã bị xoá.",
      why: "Ví dụ trong Go blog: hàm được inline mà kết quả không dùng bị compiler xoá, và con số dưới nanosecond là dấu hiệu cảnh báo (https://go.dev/blog/testing-b-loop).",
    },
    {
      t: "**Go AOT vẫn dính bẫy** — compiler inline và xoá code chết lúc build, nên cần `b.Loop`.",
      why: "Bẫy warmup là của runtime có JIT như JVM; bẫy dead-code elimination thì compiler AOT cũng gây ra. Ví dụ trong Go blog bị xoá chính là một vòng `b.N`.",
    },
  ],
  tips: [
    "Phỏng vấn hỏi \"code này nhanh hơn không\": nói sẽ profile tìm điểm nóng trước, rồi mới microbenchmark đúng đoạn đó.",
    "Thấy benchmark tự viết bằng `System.nanoTime()` quanh vòng lặp, hỏi ngay về warmup và kết quả có được dùng không.",
  ],
  cards: [
    ["Vì sao benchmark trên JVM cần warmup?", "Method chạy bằng interpreter rồi mới được JIT compile dần; đo trước khi mã tối ưu sẵn sàng là đo một chương trình khác."],
    ["Benchmark trả về 0,3 ns/op, nghĩ gì đầu tiên?", "Kết quả không được dùng nên compiler đã xoá phép tính. Trả kết quả về, dùng `Blackhole` hoặc `b.Loop`."],
    ["`~` trong output benchstat nghĩa là gì?", "Không có khác biệt có ý nghĩa thống kê giữa hai phiên bản ở ngưỡng mặc định alpha 0,05."],
  ],
});
