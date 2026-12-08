BK.topic({
  id: "pl-compiler-optimizations",
  track: "cs",
  section: "cs-lang",
  title: "Compiler Optimization & IR",
  goal: "Giải thích inlining, escape analysis, dead code elimination và vì sao JIT phải deoptimize",
  needs: ["pl-compile-vs-interpret", "pl-calling-convention"],
  tldr: {
    t: "Compiler dịch source sang **IR** (biểu diễn trung gian) rồi chạy pass tối ưu: **inlining**, escape analysis, dead code elimination. AOT tối ưu lúc build; JIT tối ưu lúc chạy, đoán sai thì **deoptimize**.",
    why: "Mỗi pass chỉ đổi code khi kết quả quan sát được không đổi. JIT dám đoán theo kiểu dữ liệu thật vì có đường lui: V8 ghi rằng code của Maglev dùng thông tin suy đoán kiểm lúc chạy nên phải deoptimize được (https://v8.dev/blog/maglev).",
  },
  story: {
    problem: "Profile thấy một hàm biến mất, cấp phát biến mất, hoặc benchmark nhanh vô lý mà không ai giải thích được.",
    idea: "Compiler chép thân hàm vào chỗ gọi, xoá phần không dùng, bỏ cấp phát heap khi object không thoát khỏi hàm.",
    tradeoff: "Tối ưu mạnh tốn thời gian compile, phình binary khi inline nhiều, và làm stack trace, profile khó đọc hơn.",
  },
  diagrams: [
    {
      src: "content/svg/pl-compiler-optimizations-v8-tiers.svg",
      caption: "Code nóng dần được V8 đẩy từ Ignition lên Sparkplug, Maglev, TurboFan, và rơi về interpreter khi suy đoán sai.",
      source: "https://v8.dev/blog/maglev",
    },
  ],
  table: {
    head: ["Tối ưu", "Làm gì", "Được", "Giới hạn"],
    rows: [
      {
        cells: ["**Inlining**", "Chép thân hàm được gọi vào chỗ gọi.", "Bỏ chi phí gọi hàm, mở đường cho tối ưu khác.", "Binary to hơn khi inline nhiều chỗ gọi."],
        why: "GCC bật `-finline-small-functions` và `-finline-functions` ở `-O2` (https://gcc.gnu.org/onlinedocs/gcc/Optimize-Options.html). Sau khi inline, tham số thành giá trị cụ thể nên constant folding và DCE áp được tiếp. Go PGO inline mạnh hơn các hàm nóng và có thể làm binary lớn hơn một chút (https://go.dev/doc/pgo).",
      },
      {
        cells: ["**Constant folding**", "Tính sẵn biểu thức hằng lúc compile.", "Bớt lệnh lúc chạy.", "Chỉ áp khi giá trị biết trước lúc compile."],
        why: "Ví dụ CPython bên dưới cho thấy `60 * 60 * 24` thành hằng `86400` ngay trong bytecode. Hằng lan sang biến dùng nó gọi là constant propagation.",
      },
      {
        cells: ["**Dead code elimination**", "Xoá code không ảnh hưởng kết quả.", "Code nhỏ và nhanh hơn.", "Benchmark bỏ quên kết quả có thể bị xoá luôn phần cần đo."],
        why: "GCC bật `-ftree-dce` từ `-O1`. Tài liệu mẫu của JMH gọi DCE là cái bẫy của nhiều benchmark; trả kết quả về thì JMH tự đưa nó vào `Blackhole` (https://github.com/openjdk/jmh/blob/master/jmh-samples/src/main/java/org/openjdk/jmh/samples/JMHSample_08_DeadCode.java). Code có UB cũng có thể bị xoá; xem Memory Safety & Undefined Behavior.",
      },
      {
        cells: ["**Escape analysis**", "Xét object có sống ngoài hàm hay ngoài thread không.", "Cấp trên stack, bỏ hẳn cấp phát, hoặc bỏ lock.", "Chỉ áp khi chứng minh được; không chắc thì lên heap."],
        why: "Go đặt biến lên heap khi không chứng minh được nó hết dùng sau khi hàm trả về (https://go.dev/doc/faq#stack_or_heap). HotSpot server compiler bỏ cấp phát với object `NoEscape` và bỏ lock với object chỉ một thread thấy (https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html). Xem Stack & Heap.",
      },
    ],
  },
  sections: [
    {
      title: "AOT hay JIT tối ưu tốt hơn",
      table: {
        head: ["Khía cạnh", "AOT (Go, GraalVM Native Image)", "JIT (HotSpot, V8)"],
        rows: [
          ["Tối ưu lúc nào", "Một lần lúc build.", "Lúc chạy, cho đoạn code đã nóng."],
          {
            cells: ["Dựa vào đâu", "Phân tích tĩnh, có thể thêm profile qua PGO.", "Kiểu dữ liệu và hình dạng object quan sát lúc chạy."],
            why: "Go PGO đọc CPU profile pprof đặt tên `default.pgo` trong thư mục package main; `-pgo=auto` là mặc định từ Go 1.21 (https://go.dev/doc/pgo). V8 theo dõi hình dạng và kiểu object lúc chạy để sinh mã máy suy đoán (https://v8.dev/blog/maglev).",
          },
          {
            cells: ["Đoán sai thì sao", "Không có đường deoptimize lúc chạy.", "Deoptimize: quay về interpreter rồi compile lại."],
            why: "Maglev gắn trạng thái frame trừu tượng của interpreter vào các node có thể deoptimize (https://v8.dev/blog/maglev). Nhờ đó deoptimizer biết lấy giá trị nào từ frame và thanh ghi máy, đặt vào đâu để interpreter chạy tiếp.",
          },
          {
            cells: ["Khởi động", "Nhanh ngay, không cần warm-up.", "Chậm lúc đầu, đạt tốc độ cao sau khi code nóng."],
            why: "GraalVM ghi native executable khởi động trong vài mili giây và đạt hiệu năng đỉnh ngay (https://www.graalvm.org/latest/reference-manual/native-image/). Cái giá là giả định closed-world: reflection và proxy động phải khai metadata lúc build.",
          },
        ],
      },
    },
    {
      title: "JIT nhiều tầng trong V8",
      intro: "Mỗi tầng đổi thời gian compile lấy chất lượng code. Code chỉ lên tầng cao khi đủ nóng.",
      flow: true,
      points: [
        {
          t: "**Ignition chạy bytecode** — interpreter chạy ngay và ghi feedback về kiểu, hình dạng object.",
          why: "Feedback này là đầu vào cho mọi tầng tối ưu phía sau (https://v8.dev/blog/maglev). Code chạy một lần không bao giờ cần rời tầng này.",
        },
        {
          t: "**Sparkplug dịch nhanh** — baseline JIT chuyển bytecode sang mã máy tương đương gần như tức thì.",
          why: "Cách làm đơn giản nên mức tăng tốc có trần thấp. Tầng này chỉ bỏ chi phí giải mã bytecode.",
        },
        {
          t: "**Maglev tối ưu vừa đủ** — dùng feedback sinh mã máy suy đoán, compile chậm hơn Sparkplug nhưng nhanh hơn TurboFan nhiều.",
          why: "V8 ghi Maglev chậm khoảng 10 lần so với Sparkplug và nhanh khoảng 10 lần so với TurboFan. Vì compile rẻ, deoptimize rồi compile lại không quá đắt khi feedback chưa ổn định.",
        },
        {
          t: "**TurboFan cho hot path** — compiler tối ưu mạnh nhất, dành cho code chạy rất nóng.",
          why: "Đây là tầng cho hiệu năng đỉnh; thời gian compile cao chỉ đáng với code chạy nhiều lần.",
        },
        {
          t: "**Deoptimize khi giả định sai** — kiểm tra lúc chạy thất bại thì quay về interpreter, sau đó có thể compile lại.",
          why: "Ví dụ trong bài Maglev: code tối ưu giả định một biến global không đổi; runtime ghi vào global đó thì code bị vô hiệu và deoptimize. Hàm nhận kiểu dữ liệu đổi liên tục sẽ deoptimize lặp lại.",
        },
      ],
    },
    {
      title: "Ví dụ: CPython gập hằng và xoá nhánh chết (chạy thử trên Python 3.14.6)",
      code: {
        lang: "python",
        lines: [
          "import dis",
          "",
          "",
          "def f(x):",
          ["    y = 60 * 60 * 24", "Compiler tính sẵn thành 86400."],
          ["    if False:", "Nhánh không bao giờ chạy."],
          ["        print(\"never\")", "Không còn trong bytecode."],
          "    return x * y",
          "",
          "",
          "ops = [(i.opname, i.argval) for i in dis.get_instructions(f)]",
          ["print(ops)", "Chạy thử: RESUME, LOAD_CONST 86400, STORE_FAST y, NOP, ..."],
          "assert (\"LOAD_CONST\", 86400) in ops",
          ["assert all(arg != \"print\" for _, arg in ops)", "Không lệnh nào nạp print."],
          "print(\"ok\")",
        ],
      },
    },
  ],
  points: [
    {
      t: "**IR** của LLVM dựa trên **SSA**: mỗi biến chỉ được gán một lần (định nghĩa chung), nên pass dễ lần theo giá trị.",
      why: "LangRef mô tả LLVM là biểu diễn dựa trên Static Single Assignment, dùng được ở ba dạng: IR trong bộ nhớ của compiler, bitcode trên đĩa và assembly đọc được (https://llvm.org/docs/LangRef.html). Pass tối ưu chạy trên IR nên không phụ thuộc ngôn ngữ nguồn hay CPU đích.",
    },
    {
      t: "**HotSpot tiered compilation** bật mặc định: client compiler dịch nhanh kèm thu profile, server compiler tối ưu sau.",
      why: "Tắt bằng `-XX:-TieredCompilation` (https://docs.oracle.com/en/java/javase/21/vm/java-hotspot-virtual-machine-performance-enhancements.html). Escape analysis thuộc server compiler và bật mặc định từ Java SE 6u23.",
    },
    {
      t: "**Go PGO** cải thiện khoảng 2 tới 14% từ Go 1.22 khi build với CPU profile lấy từ production.",
      why: "Tài liệu khuyên lấy profile từ nhiều instance và nhiều thời điểm rồi gộp, vì microbenchmark thường là profile tồi (https://go.dev/doc/pgo).",
    },
  ],
  tips: [
    "Profile thấy thiếu hàm: nghĩ tới inlining trước khi nghĩ profiler sai.",
    "Code JIT chậm bất thường: kiểm hot path có nhận nhiều kiểu dữ liệu khác nhau không.",
  ],
  cards: [
    ["Vì sao inlining mở đường cho tối ưu khác?", "Thân hàm nằm ngay chỗ gọi với tham số cụ thể, nên constant folding, DCE và escape analysis nhìn thấy nhiều hơn."],
    ["Deoptimization là gì?", "JIT bỏ code tối ưu khi giả định lúc compile không còn đúng, quay về interpreter rồi có thể compile lại."],
    ["Vì sao benchmark đo ra nhanh vô lý?", "Kết quả không được dùng nên compiler coi phép tính là code chết và xoá nó."],
  ],
});
