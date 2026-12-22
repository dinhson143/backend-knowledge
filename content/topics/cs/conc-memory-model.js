BK.topic({
  id: "conc-memory-model",
  track: "cs",
  section: "cs-os",
  title: "Memory Model & Happens-before",
  goal: "Giải thích visibility, reordering và volatile đảm bảo gì",
  needs: ["conc-atomic-cas"],
  tldr: {
    t: "**Memory model**: lần đọc được thấy lần ghi nào. Compiler, CPU đảo lệnh, chỉ **happens-before** bảo đảm thread khác thấy giá trị mới. Lock, `volatile`, atomic, channel tạo cạnh đó.",
    why: "A happens-before B thì B thấy mọi thứ A ghi (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html). Hai truy cập cùng biến, có ghi, không có cạnh đó là **data race**.",
  },
  story: {
    problem: "A gán `config` rồi đặt `ready = true`; trên server nhiều core, B thỉnh thoảng đọc `config` còn `null`.",
    idea: "Lý luận bằng cạnh happens-before: cờ `volatile` nối lần ghi `config` với lần đọc của B.",
    tradeoff: "Đồng bộ thừa làm chậm, nhưng tự lý luận rất dễ sai; Go khuyên \"Don't be clever\".",
  },
  diagrams: [
    {
      src: "content/svg/conc-memory-model-publish.svg",
      caption: "Cờ thường không tạo cạnh nào nên thread B có thể thấy config chưa nạp, còn cờ `volatile` nối thành chuỗi happens-before từ A sang B.",
      source: "https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html",
    },
  ],
  table: {
    head: ["Ngôn ngữ", "Cạnh happens-before có sẵn", "Không đồng bộ thì sao"],
    rows: [
      {
        cells: ["Java (JLS §17.4)", "Unlock → lock, ghi → đọc `volatile`, `start()`, `join()`", "Đọc cũ, đảo lệnh; `long`/`double` có thể xé"],
        why: "Không có data race thì mọi lần chạy trông như sequentially consistent (§17.4.3). Đây là đảm bảo DRF-SC (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html).",
      },
      {
        cells: ["Go (go.dev/ref/mem)", "Send → receive, `Unlock` → `Lock`, `once.Do`, atomic", "Biến nhiều word có thể hỏng bộ nhớ"],
        why: "Go cũng có DRF-SC; mọi thao tác `sync/atomic` sequentially consistent (https://go.dev/ref/mem).",
      },
      {
        cells: ["C++ (`std::atomic`, `memory_order`)", "Release → acquire, mutex; mặc định `seq_cst`", "Data race là **undefined behavior**"],
        why: "Có race là cả chương trình mất nghĩa (https://eel.is/c++draft/intro.races). Release/acquire và `seq_cst` ở https://eel.is/c++draft/atomics.order.",
      },
      {
        cells: ["Python (CPython)", "Primitive `threading` và `queue.Queue`", "Đừng dựa vào GIL: bản free-threaded có từ 3.13, chính thức hỗ trợ từ 3.14"],
        why: "Bản free-threaded tắt được GIL, chưa bật mặc định (https://docs.python.org/3/library/threading.html). Code dùng primitive chạy đúng trên cả hai bản.",
      },
    ],
  },
  points: [
    {
      t: "**Có reordering.** Kết quả `r2 == 2`, `r1 == 1` **được phép** trong ví dụ JLS 17.4-A.",
      why: "Ví dụ JLS 17.4-A: `A == B == 0`, thread 1 chạy `r2 = A; B = 1;`, thread 2 chạy `r1 = B; A = 2;`. Compiler được đổi chỗ hai lệnh độc lập trong một thread, vì trong thread đó kết quả không đổi.",
    },
    {
      t: "**Cờ không đồng bộ có thể không bao giờ được thấy.** `for !done {}` của Go không được đảm bảo kết thúc.",
      why: "Compiler được đọc `done` một lần rồi giữ trong register (https://go.dev/ref/mem).",
    },
    {
      t: "**`volatile` của Java** cho visibility, ordering (ghi trước nó cũng được thấy), và đọc/ghi `long`/`double` atomic.",
      why: "`long`/`double` không `volatile` là hai lần ghi 32-bit, có thể bị đọc nửa này nửa kia (§17.7).",
    },
    {
      t: "**`volatile` không làm `count++` atomic.** Hai thread vẫn cùng đọc 5, cùng ghi 6.",
      why: "Visibility khác atomicity. Cần `AtomicInteger` (`conc-atomic-cas`) hoặc lock.",
    },
    {
      t: "**Double-checked locking hỏng nếu thiếu `volatile`.** Thread khác thấy `helper` khác `null` nhưng field bên trong chưa khởi tạo.",
      why: "Sửa bằng `volatile` (từ JDK 5) hoặc holder class `static` (https://www.cs.umd.edu/~pugh/java/memoryModel/DoubleCheckedLocking.html). Go dùng `once.Do`.",
    },
    {
      t: "**`final` field an toàn khi publish**, miễn không lộ `this` trước khi constructor xong. Vì vậy object bất biến dễ chia sẻ.",
      why: "JLS Example 17.5-1: reader chắc thấy `f.x == 3` (`final`), còn `f.y` có thể là 0.",
    },
    {
      t: "**Release/acquire đủ cho publish rồi đọc**; `relaxed` chỉ bảo đảm chính thao tác atomic. Queue, channel, `Future.get()` mang sẵn happens-before.",
      why: "Chỉ hạ từ `seq_cst` khi đo được lợi. Gửi qua queue rồi thôi sửa thì hết data race.",
    },
  ],
  sections: [
    {
      title: "Chuỗi happens-before khi publish",
      flow: true,
      points: [
        {
          t: "**Trong thread A**, ghi `config` đứng trước ghi `ready` theo thứ tự chương trình.",
          why: "Thứ tự chương trình trong một thread là một cạnh happens-before (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html). Nhưng cạnh này chỉ có nghĩa với thread khác khi có cạnh nối sang thread đó.",
        },
        {
          t: "**Ghi `volatile` `ready`** happens-before mọi lần đọc `ready` sau đó ở thread khác.",
          why: "Đây là cạnh nối giữa hai thread (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html). Với cờ thường thì không có cạnh này, nên compiler và CPU được đổi chỗ hai lệnh ghi của A.",
        },
        {
          t: "**Trong thread B**, đọc `ready` thấy `true` đứng trước `use(config)`.",
          why: "Lại là thứ tự chương trình, lần này trong thread B. Với cờ thường, vòng `while (!ready)` thậm chí có thể không bao giờ kết thúc, vì compiler được phép đọc cờ một lần rồi dùng mãi giá trị cũ.",
        },
        {
          t: "**Bắc cầu**: B thấy mọi thứ A ghi trước khi đặt `ready`, gồm `config`.",
          why: "Happens-before có tính bắc cầu (https://docs.oracle.com/javase/specs/jls/se21/html/jls-17.html). Chương trình không có data race thì chạy như sequentially consistent (DRF-SC), nên chỉ cần lý luận theo chuỗi cạnh này.",
        },
      ],
    },
    {
      title: "Python: publish dữ liệu bằng `threading.Event` thay vì cờ tự chế",
      code: {
        lang: "python",
        lines: [
          "import threading",
          "",
          "config = None",
          ["ready = threading.Event()", "Một thread `set()`, thread khác `wait()` (https://docs.python.org/3/library/threading.html)."],
          "",
          "def loader():",
          "    global config",
          ["    config = {\"db\": \"primary\", \"pool\": 10}", "Ghi dữ liệu **trước** khi báo, sau `set()` thì thôi sửa."],
          ["    ready.set()", "Thay cho cờ thường: không có hứa hẹn visibility."],
          "",
          "def reader(out):",
          ["    if not ready.wait(timeout=2):", "Có timeout để reader không treo mãi."],
          "        raise TimeoutError(\"config chưa sẵn sàng\")",
          "    out.append(config[\"pool\"])",
          "",
          "for _ in range(50):",
          "    config = None; ready.clear(); out = []",
          "    ts = [threading.Thread(target=reader, args=(out,)) for _ in range(4)]",
          "    ts.append(threading.Thread(target=loader))",
          "    for t in ts: t.start()",
          "    for t in ts: t.join(timeout=5)",
          "    assert out == [10, 10, 10, 10], out",
          "print(\"ok\")",
        ],
      },
    },
    {
      title: "Bạn cần gì → dùng gì",
      table: {
        head: ["Bạn cần", "Java", "Go", "Python"],
        rows: [
          {
            cells: ["Cờ dừng / cờ sẵn sàng", "`volatile boolean`", "`atomic.Bool` hoặc đóng channel", "`threading.Event`"],
            why: "Chỉ cần visibility và thứ tự, không cần lock.",
          },
          {
            cells: ["Đếm, cộng dồn", "`AtomicLong`, `LongAdder`", "`atomic.Int64`", "`with lock:` hoặc đếm riêng"],
            why: "Đọc–cộng–ghi cần atomic, `volatile` không đủ.",
          },
          {
            cells: ["Khởi tạo lười một lần", "Holder class, hoặc DCL với `volatile`", "`sync.Once`", "`functools.cache` hoặc lock"],
            why: "Chỗ double-checked locking hỏng kinh điển, dùng cấu trúc có sẵn.",
          },
          {
            cells: ["Chuyển dữ liệu giữa thread", "`BlockingQueue`", "`chan`: gửi xảy ra trước khi nhận xong", "`queue.Queue`"],
            why: "Bên lấy ra thấy mọi thứ bên đưa vào đã ghi trước lúc gửi. Xem Producer–Consumer.",
          },
          {
            cells: ["Bất biến trên nhiều biến", "`synchronized` / `ReentrantLock`", "`sync.Mutex`", "`threading.Lock`"],
            why: "Lock cho cả atomicity lẫn visibility.",
          },
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"`volatile` làm gì?\": visibility + ordering, **không** atomic cho `count++`, rồi nêu double-checked locking.",
    "Mục tiêu là **không có data race** (DRF-SC), kiểm bằng `go test -race` (https://go.dev/doc/articles/race_detector).",
  ],
  cards: [
    ["Happens-before nghĩa là gì?", "A happens-before B thì B thấy kết quả của A. Tạo bằng lock, volatile, atomic, channel, start/join."],
    ["DRF-SC là gì?", "Không có data race thì mọi lần chạy trông như sequentially consistent."],
    ["Vì sao double-checked locking hỏng?", "Thread khác thấy tham chiếu khác null nhưng object chưa khởi tạo xong. Sửa bằng `volatile` hoặc holder class."],
  ],
});
