BK.sim({
  id: "conc-memory-model",
  title: "Publish config: cờ thường bị đảo lệnh, cờ volatile thì không",
  topics: ["conc-memory-model"],
  scenario: "Thread A nạp `config` rồi bật cờ `ready = true`; thread B chờ cờ bật rồi dùng `config`, xem B có chắc thấy config đã nạp không.",
  context: "Trong Java, compiler và CPU được đổi chỗ hai lệnh độc lập trong một thread, miễn thread đó chạy riêng không thấy khác (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html). Thread khác chỉ chắc thấy lần ghi khi có cạnh **happens-before**: quan hệ bảo đảm mọi thứ bên trước đã ghi thì bên sau thấy. Theo dõi thứ tự hai lệnh ghi của A tới bộ nhớ chung và giá trị B đọc được.",
  h: 240,
  nodes: [
    { id: "a", x: 110, y: 110, label: "Thread A", s: "chưa chạy" },
    { id: "mem", x: 400, y: 110, label: "Bộ nhớ chung", w: 150, s: "config=null · ready=false" },
    { id: "b", x: 690, y: 110, label: "Thread B", s: "chờ ready" },
  ],
  variants: [
    {
      name: "Cờ thường (boolean ready)",
      steps: [
        {
          note: "A chạy `config = load()` rồi `ready = true` theo đúng thứ tự trong code.",
          set: { a: "đã ghi config, ready", mem: "chưa thấy lần ghi nào" },
          detail: "Hai lệnh ghi vào hai biến khác nhau nên độc lập với nhau. Nhìn từ riêng thread A, ghi cái nào trước cũng cho cùng kết quả, nên compiler và CPU được phép đổi chỗ chúng (JLS Example 17.4-1, https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html).",
        },
        {
          note: "Lệnh ghi `ready = true` tới bộ nhớ chung **trước** lệnh ghi `config`.",
          msgs: [["a", "mem", "ready=true", "warn"]],
          set: { mem: "config=null · ready=true" },
          bad: ["mem"],
          detail: "Đây là **reordering**: thứ tự thread khác quan sát được khác thứ tự trong code. `ready` là biến thường nên không có cạnh happens-before nào cấm điều này.",
        },
        {
          note: "B đọc `ready` và thấy `true`, nên đi tiếp.",
          msgs: [["b", "mem", "đọc ready"], ["mem", "b", "true", "ok"]],
          set: { b: "thấy ready=true" },
          detail: "Với B, cờ bật nghĩa là config đã sẵn sàng. Nhưng giả định đó chỉ đúng khi có cạnh nối lần ghi của A với lần đọc của B, mà cờ thường không tạo cạnh đó.",
        },
        {
          note: "B đọc `config` và nhận **null**, dù cờ đã bật.",
          msgs: [["b", "mem", "đọc config"], ["mem", "b", "null", "err"]],
          set: { b: "config=null · lỗi NPE" },
          bad: ["b"],
          detail: "B ném `NullPointerException` hoặc chạy với cấu hình rỗng. Go mô tả đúng ca này: thấy lần ghi `done` không có nghĩa là thấy lần ghi `a` đứng trước nó (https://go.dev/ref/mem).",
        },
        {
          note: "Lệnh ghi `config` tới bộ nhớ chung, nhưng **quá muộn**.",
          msgs: [["a", "mem", "config=cfg", "warn"]],
          set: { mem: "config=cfg · ready=true", a: "xong, tưởng đã publish" },
          detail: "Lỗi chỉ hiện ra thỉnh thoảng, tuỳ thời điểm, JIT compiler và kiến trúc CPU (ARM cho phép đảo thứ tự hai lần ghi, x86 thì không). Vì vậy test chạy qua nhiều lần vẫn không chứng minh được code đúng, và lỗi có thể chỉ lộ ra trên server khác kiến trúc.",
        },
        {
          note: "Ca tệ hơn: B lặp `while (!ready)` và có thể **không bao giờ** thoát.",
          set: { b: "while(!ready) chạy mãi" },
          bad: ["b"],
          detail: "Với cờ không `volatile`, compiler được đọc cờ một lần rồi dùng lại giá trị cũ ở mọi vòng lặp, nên vòng lặp có thể không dừng dù A đã đổi cờ (JLS §17.3). Go cũng nói vòng `for !done {}` không được đảm bảo kết thúc (https://go.dev/ref/mem).",
          lesson: "Cờ thường không tạo cạnh happens-before: thread khác có thể thấy cờ bật trước dữ liệu, hoặc không bao giờ thấy cờ bật.",
        },
      ],
    },
    {
      name: "Cờ volatile (volatile boolean ready)",
      steps: [
        {
          note: "A ghi `config` rồi mới ghi `ready`: thứ tự chương trình là cạnh happens-before thứ nhất.",
          set: { a: "config → ready (hb)", mem: "config=null · ready=false" },
          detail: "Trong cùng một thread, lệnh đứng trước happens-before lệnh đứng sau (JLS §17.4.5). Cạnh này chỉ giúp được thread B khi có thêm cạnh nối sang B.",
        },
        {
          note: "`config` hiện ra trong bộ nhớ chung trước, rồi mới tới ghi `volatile` `ready = true`.",
          msgs: [["a", "mem", "config=cfg", "ok"], ["a", "mem", "volatile ready=true", "ok"]],
          set: { mem: "config=cfg · ready=true" },
          good: ["mem"],
          detail: "Ghi `volatile` happens-before mọi lần đọc biến đó sau này ở thread khác (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html). Vì vậy compiler và CPU không được để thread khác thấy `ready=true` mà chưa thấy lần ghi `config` đứng trước nó.",
        },
        {
          note: "B đọc `volatile` `ready` thấy `true`: đây là cạnh nối từ A sang B.",
          msgs: [["b", "mem", "đọc ready"], ["mem", "b", "true", "ok"]],
          set: { b: "thấy ready=true (hb)" },
          detail: "JLS §17.4.4 gọi quan hệ này là **synchronizes-with**: lần ghi `volatile` đồng bộ với mọi lần đọc sau đó của cùng biến, ở bất kỳ thread nào.",
        },
        {
          note: "B đọc `config` và **chắc chắn** thấy cấu hình đã nạp.",
          msgs: [["b", "mem", "đọc config"], ["mem", "b", "cfg", "ok"]],
          set: { b: "dùng config=cfg" },
          good: ["b"],
          detail: "Happens-before có tính **bắc cầu**: ghi `config` → ghi `ready` → đọc `ready` → đọc `config`, nên B thấy mọi thứ A ghi trước khi bật cờ (JLS §17.4.5).",
        },
        {
          note: "Vòng `while (!ready)` giờ luôn dừng khi A bật cờ.",
          msgs: [["b", "mem", "mỗi vòng đọc lại ready", "ok"]],
          set: { b: "thoát vòng chờ" },
          good: ["b"],
          detail: "Mỗi lần đọc `volatile` phải thấy lần ghi gần nhất, nên compiler không được giữ cờ trong register. Go cho cùng đảm bảo với `sync/atomic`, có ngữ nghĩa giống `volatile` của Java (https://go.dev/ref/mem).",
          lesson: "Bật cờ bằng `volatile` (hoặc atomic, lock, channel) tạo cạnh happens-before, nên B đã thấy cờ thì thấy luôn dữ liệu A ghi trước đó.",
        },
      ],
    },
  ],
});
