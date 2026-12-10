// Ví dụ code ngắn: một dòng chạy được trong câu, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
// Decorator nhiều dòng là khối code (D13, D201): thụt lề thật, "vì sao" thành chú thích dòng.
BK.topic({
  id: "py-decorators",
  track: "py",
  section: "py-core",
  title: "Decorators",
  goal: "Viết decorator có `wraps`, có tham số, và dùng `functools.cache` không gây leak",
  needs: ["py-scope-closures"],
  tldr: {
    t: "`@deco` trên `def f` là `f = deco(f)`, chạy **một lần lúc định nghĩa**. Luôn dùng `functools.wraps`. Decorator có tham số thêm một lớp: `@retry(times=3)` là `f = retry(times=3)(f)`.",
    why: "Cú pháp `@` \"is merely syntactic sugar\" (https://docs.python.org/3/glossary.html). `@f1(arg) @f2 def func()` tương đương `func = f1(arg)(f2(func))` (https://docs.python.org/3/reference/compound_stmts.html).",
  },
  story: {
    problem: "Thêm `@log_calls` cho mọi handler, metric gom hết về một endpoint tên `wrapper` và docstring biến mất.",
    idea: "`functools.wraps(fn)` chép tên, docstring sang wrapper và gắn `__wrapped__` về hàm gốc.",
    tradeoff: "Decorator gom logic cắt ngang một chỗ, nhưng che luồng chạy và lỗi trong nó làm hỏng lúc import.",
  },
  diagrams: [
    {
      src: "content/svg/py-decorators-import-call.svg",
      caption: "Decorator chạy một lần lúc import để gán wrapper vào tên hàm, còn mỗi lần gọi là wrapper bọc quanh hàm gốc.",
      source: "https://docs.python.org/3/reference/compound_stmts.html#function-definitions",
    },
  ],
  points: [
    {
      t: "**Decorator tham số: ba lớp hàm** — `retry(times)` trả `deco`, `deco(fn)` trả `wrapper`.",
      why: "Biểu thức sau `@` được tính trước, kết quả mới là decorator (https://docs.python.org/3/reference/compound_stmts.html). `times` sống trong closure. Ví dụ `flaky` lỗi hai lần đầu: gọi một lần → `ok`, chạy 3 lần.",
    },
    "**Quên ngoặc** — `@retry` thay vì `@retry(...)` thì gọi `oops()` → `TypeError: retry.<locals>.deco() missing 1 required positional argument: 'fn'`, lỗi chỉ lộ lúc gọi.",
    {
      t: "**Gần `def` nhất chạy trước** — `@d1 @d2 def z` là `z = d1(d2(z))`; khi gọi, wrapper của `d1` chạy ngoài cùng.",
      why: "Áp từ dưới lên như gọi hàm thường (https://peps.python.org/pep-0318/). `@cache` ngoài `@timed` thì lần trúng cache không được đo.",
    },
    {
      t: "**Đăng ký hàm lúc import** — `register` thêm hàm vào `reg`: chỉ cần import là `reg` có `{'h': <function h>}`.",
      why: "Decorator được áp ngay khi câu lệnh `def` chạy, tức lúc import module (https://docs.python.org/3/reference/compound_stmts.html). Flask `@app.route` và Celery `@app.task` đăng ký hàm theo cách này, nên module chứa handler phải được import thì route mới tồn tại.",
    },
    {
      t: "**Decorator bằng class** — `__init__` gọi `functools.update_wrapper(self, fn)`, `__call__` đếm: gọi hai lần thì `hi.n` → `2`.",
      why: "`update_wrapper` là dạng hàm của `wraps` (https://docs.python.org/3/library/functools.html). Đặt trên method sẽ không nhận `self` vì class không phải descriptor.",
    },
    "**Class decorator** — `C = deco(C)`, như `@dataclass`, `@total_ordering` (https://peps.python.org/pep-3129/); làm được nhiều việc trước đây cần metaclass.",
  ],
  sections: [
    {
      title: "Một decorator chạy thế nào",
      intro: "Năm bước theo đúng số trong hình: hai bước lúc import, ba bước mỗi lần gọi.",
      flow: true,
      points: [
        {
          t: "**`def` chạy lúc import** — Python gọi `timed(add)` đúng một lần khi câu lệnh `def` được thực thi.",
          why: "Decorator được áp khi câu lệnh `def` chạy, tức lúc import module (https://docs.python.org/3/reference/compound_stmts.html). Code nặng trong thân decorator vì vậy làm import chậm, và lỗi trong nó làm hỏng ngay lúc import.",
        },
        {
          t: "**Tên `add` trỏ sang wrapper** — kết quả của `timed(add)` được gán lại vào tên `add`.",
          why: "`@timed` trên `def add` tương đương `add = timed(add)` (https://docs.python.org/3/glossary.html). Không có `functools.wraps` thì `add.__name__` thành `wrapper`; có nó thì tên, docstring được chép và `__wrapped__` trỏ về hàm gốc (https://docs.python.org/3/library/functools.html).",
        },
        {
          t: "**Gọi `add(1, 2)` là gọi wrapper** — wrapper nhận mọi tham số rồi bấm giờ.",
          why: "`*args, **kwargs` nhận mọi tham số theo vị trí và theo tên nên bọc được hàm bất kỳ. `time.perf_counter()` là đồng hồ monotonic, không lùi như `time.time()` (https://docs.python.org/3/library/time.html).",
        },
        {
          t: "**Wrapper gọi hàm gốc** — `fn(1, 2)` trả `3` về wrapper.",
          why: "Wrapper phải `return fn(...)`; quên `return` thì hàm bọc luôn trả `None`.",
        },
        {
          t: "**`finally` in thời gian** — khối này chạy cả khi hàm gốc ném lỗi, rồi wrapper trả `3` cho caller.",
          why: "Lần gọi ném lỗi thường là lần chậm, nên đo trong `finally` để không bỏ sót nó.",
        },
      ],
    },
    {
      title: "Decorator đo thời gian",
      code: {
        lang: "python",
        lines: [
          "import functools",
          "import time",
          "",
          ["def timed(fn):", "Nhận hàm gốc làm tham số."],
          ["    @functools.wraps(fn)", "Chép `__name__`, `__doc__`… và thêm `__wrapped__` (https://docs.python.org/3/library/functools.html). Thiếu nó: `add.__name__, add.__doc__` → `wrapper None`."],
          ["    def wrapper(*args, **kwargs):", "Nhận mọi tham số để bọc hàm bất kỳ; `inspect.signature(add)` vẫn trả `(a, b)` nhờ `__wrapped__`."],
          ["        t0 = time.perf_counter()", "Bước 3 trong hình: bấm giờ."],
          "        try:",
          ["            return fn(*args, **kwargs)", "Bước 4: gọi hàm gốc, nhớ `return`."],
          "        finally:",
          ["            print(f\"{fn.__name__} {time.perf_counter() - t0:.4f}s\")", "Bước 5: chạy cả khi hàm gốc ném lỗi."],
          ["    return wrapper", "Bước 2: kết quả này gán lại vào tên `add`."],
          "",
          "@timed",
          "def add(a, b):",
          "    \"\"\"cộng\"\"\"",
          "    return a + b",
          "",
          ["print(add(1, 2))", "In `add 0.0000s` rồi `3`."],
          ["print(add.__name__, add.__doc__)", "`add cộng`: metadata được giữ."],
        ],
      },
    },
    {
      title: "functools.cache và lru_cache",
      table: {
        head: ["Ý", "Ví dụ chạy được", "Cơ chế"],
        rows: [
          {
            cells: ["`@cache` (3.9+): memoize không giới hạn", "`fib` đệ quy: `fib(100)` → `354224848179261915075`, `cache_info()` → `hits=98, misses=101`", "= `lru_cache(maxsize=None)`, nhỏ và nhanh hơn"],
            why: "Không giới hạn thì RAM tăng theo số input khác nhau (https://docs.python.org/3/library/functools.html). An toàn cho `fib`, nguy hiểm cho hàm nhận user id.",
          },
          {
            cells: ["`@lru_cache(maxsize=N)`: giữ N kết quả gần nhất", "`maxsize=2`, `sq(1); sq(2); sq(1); sq(3)` → `hits=1, misses=3, currsize=2`", "Mặc định `maxsize=128`"],
            why: "Mỗi process (worker Gunicorn) một cache riêng, không chia sẻ (https://docs.python.org/3/library/functools.html).",
          },
          {
            cells: ["Tham số phải hashable", "`f([1])` với `@cache` → `TypeError: unhashable type: 'list'`", "Cache là dict, key từ tham số"],
            why: "Key của cache được hash từ tham số nên list, dict, set không dùng được. Truyền tuple thay list, frozenset thay set; nếu không thì `TypeError` ngay lần gọi đầu (https://docs.python.org/3/library/functools.html).",
          },
          {
            cells: ["**`lru_cache` trên method giữ instance sống**", "`s.get(1)`, `del s`, `gc.collect()`: `s` sống tới `Svc.get.cache_clear()`", "`self` nằm trong key"],
            why: "Instance sống tới khi age out hoặc `cache_clear()` (https://docs.python.org/3/faq/programming.html). `maxsize=None` thì leak; method không tham số dùng `cached_property`.",
          },
          {
            cells: ["Không dùng cho hàm có side effect", "`time()`, `random()`, hàm trả object mutable, generator, async", "Trả y nguyên kết quả cũ"],
            why: "Hàm trả list rồi caller sửa list thì lần sau nhận list đã sửa (https://docs.python.org/3/library/functools.html).",
          },
          {
            cells: ["Thread-safe nhưng không bảo đảm gọi một lần", "Miss cùng lúc: hàm có thể chạy lặp", "Không giữ lock khi gọi hàm"],
            why: "\"it is possible for the wrapped function to be called more than once\" (https://docs.python.org/3/library/functools.html). Đây là cache stampede trong một process.",
          },
        ],
      },
    },
  ],
  tips: [
    "Viết decorator trên bảng: luôn có `@functools.wraps(fn)`, `*args, **kwargs`, `return fn(...)`, rồi nói mỗi thứ tránh bug gì.",
  ],
  cards: [
    ["`@deco` trên `def f` tương đương gì?", "`f = deco(f)`, chạy một lần khi `def` được thực thi, thường lúc import."],
    ["Decorator có tham số cần mấy lớp hàm?", "Ba: hàm nhận tham số trả decorator, decorator trả wrapper. `@retry(3)` là `f = retry(3)(f)`."],
    ["`lru_cache` trên method gây leak vì sao?", "`self` nằm trong key; cache giữ mọi instance tới khi age out hoặc `cache_clear()`."],
  ],
});
