// Khối code (D13) đã chạy bằng `python -I` trên CPython 3.14.6 (bản mặc định, có GIL, Windows).
// Ranh giới (D112): khái niệm stack/heap ở os-memory-layout; bài này đi vào cách CPython giải phóng object.
BK.topic({
  id: "py-memory-gc",
  track: "py",
  section: "py-runtime",
  title: "Reference Counting & GC",
  goal: "Giải thích CPython giải phóng object khi nào và tìm chỗ phình bộ nhớ bằng tracemalloc",
  needs: ["py-object-model", "os-memory-layout"],
  tldr: {
    t: "**Refcount** về 0 thì object được giải phóng ngay. **Cyclic GC** định kỳ dọn vòng tham chiếu. Bộ nhớ tăng dần thì đo bằng `tracemalloc` trước khi đoán.",
    why: "Đây là chi tiết của CPython; implementation khác có thể dọn trễ, đừng dựa vào nó (https://docs.python.org/3/reference/datamodel.html).",
  },
  story: {
    problem: "Dict toàn cục cache profile theo user id không bao giờ xoá, worker phình tới khi bị OOM kill.",
    idea: "Mỗi entry là strong reference nên GC không đụng tới; dùng cache có giới hạn hoặc `WeakValueDictionary`.",
    tradeoff: "Refcount dễ đoán nhưng tốn chi phí mỗi phép gán; cyclic GC dọn được vòng nhưng tốn CPU và gây pause.",
  },
  table: {
    head: ["Cơ chế", "Khi nào chạy", "Dọn được", "Không dọn được"],
    rows: [
      {
        cells: ["Reference counting", "Mỗi lần thêm/bớt tham chiếu", "Mọi object không nằm trong vòng", "Vòng (`a.peer = b; b.peer = a`)"],
        why: "`del x` chỉ giảm refcount; `__del__` chạy khi về 0 (https://docs.python.org/3/reference/datamodel.html). Implementation khác xử lý khác, nên đừng dựa vào việc object bị giải phóng ngay mà phải đóng file tường minh.",
      },
      {
        cells: ["Cyclic GC (`gc`)", "Cấp phát ròng vượt `threshold0`, hoặc `gc.collect()`", "Vòng không ai trỏ, kể cả có `__del__`", "Object còn với tới: cache toàn cục"],
        why: "GC bổ sung cho refcount (https://docs.python.org/3/library/gc.html). Từ 3.4 (PEP 442) dọn được vòng có `__del__` (https://peps.python.org/pep-0442/).",
      },
      {
        cells: ["`weakref`", "Không chạy: tham chiếu không tăng refcount", "Object chỉ còn cache trỏ tới", "`list`, `dict`, `int`, `tuple`"],
        why: "Dùng cho cache giữ object lớn (https://docs.python.org/3/library/weakref.html). Subclass của `list`, `dict` thì được; `weakref.ref([])` → `TypeError`.",
      },
      {
        cells: ["`tracemalloc`", "Khi bật (`start()`, `-X tracemalloc`)", "Không dọn: chỉ ra dòng cấp phát", "Bộ nhớ thư viện C tự `malloc`"],
        why: "`tracemalloc` móc vào allocator của Python và lưu traceback cho từng block, nên chỉ thấy bộ nhớ cấp qua Python, không thấy `malloc` của extension C. Có từ 3.4; chụp hai snapshot rồi `compare_to` để tìm dòng làm bộ nhớ tăng, đổi lại là chậm và tốn thêm bộ nhớ (https://docs.python.org/3/library/tracemalloc.html).",
      },
    ],
  },
  points: [
    {
      t: "**`sys.getrefcount(x)` luôn dư 1** vì chính lời gọi giữ tham chiếu: `x = []` → `2`. Object immortal như `None` có số cố định: `3221225472` trên 3.14.6.",
      why: "Đừng tin giá trị ngoài 0 hoặc 1 (https://docs.python.org/3/library/sys.html). Immortal object (PEP 683, 3.12) không bao giờ bị sửa refcount (https://docs.python.org/3/glossary.html).",
    },
    {
      t: "**GC chia thế hệ** — object mới ở thế hệ 0, sống sót thì lên. Chỉ container được theo dõi: `gc.is_tracked(0)` → `False`, `gc.is_tracked([])` → `True`.",
      why: "Đa số object chết trẻ nên quét nhóm mới hiệu quả hơn (https://docs.python.org/3/library/gc.html). `gc.get_threshold()` → `(2000, 10, 10)` trên 3.14.6, docs không cam kết.",
    },
    {
      t: "**3.14 đổi rồi đổi lại GC** — 3.14.0–3.14.4 dùng GC incremental; từ **3.14.5** quay về GC theo thế hệ của 3.13 vì tốn bộ nhớ.",
      why: "Đã revert vì báo cáo production (https://docs.python.org/3/whatsnew/3.14.html). Áp cho bản build mặc định (https://docs.python.org/3/library/gc.html).",
    },
    {
      t: "**`gc.freeze()` trước `fork`** — process cha `gc.disable()` sớm, `gc.freeze()` ngay trước `fork()`, process con `gc.enable()`.",
      why: "GC ở process con ghi vào header object chung làm trang nhớ bị chép, phá copy-on-write (https://docs.python.org/3/library/gc.html).",
    },
    {
      t: "**`gc.disable()` cần code không tạo vòng** — vòng sẽ rò vì không ai dọn.",
      why: "Gán `self.last_error = e` giữ vòng exception, traceback, frame; đây là nguồn vòng hay gặp (https://docs.python.org/3/reference/datamodel.html). Python tự xoá biến `except ... as e` để cắt vòng (https://docs.python.org/3/reference/compound_stmts.html).",
    },
    {
      t: "**Đừng đóng resource bằng `__del__`** — không chắc chạy lúc thoát, exception bị bỏ qua. Dùng `with` hoặc `weakref.finalize(obj, fn, *args)`.",
      why: "Cảnh báo ở `object.__del__` (https://docs.python.org/3/reference/datamodel.html). Callback của `finalize` không được giữ tham chiếu tới object (https://docs.python.org/3/library/weakref.html).",
    },
    {
      t: "**Bản free-threaded dùng biased reference counting** — immortal nhiều object hơn, GC stop-the-world, thường tốn RAM hơn.",
      why: "PEP 703 mô tả cơ chế (https://peps.python.org/pep-0703/). `None` chiếm 32 byte so với 16 byte trên AMD64 (https://docs.python.org/3/howto/free-threading-python.html).",
    },
  ],
  sections: [
    {
      title: "Refcount giải phóng ngay, vòng tham chiếu chờ GC",
      code: {
        lang: "python",
        lines: [
          "import gc",
          "import sys",
          "",
          "class Node:",
          "    def __init__(self, name):",
          "        self.name = name",
          "",
          ["    def __del__(self):", "Chỉ để quan sát; code thật không đóng resource ở đây."],
          "        print(\"free\", self.name)",
          "",
          "a = Node(\"a\")",
          ["print(sys.getrefcount(a))", "In `2`: `a` cộng tham chiếu tạm của lời gọi."],
          "b = a",
          "print(sys.getrefcount(a))",
          "del a",
          ["del b", "Refcount về 0: `free a` in ngay dòng này."],
          "",
          "x, y = Node(\"x\"), Node(\"y\")",
          ["x.peer, y.peer = y, x", "Vòng: mỗi object còn tham chiếu từ object kia."],
          ["del x, y", "Không in gì: refcount mỗi object vẫn là 1."],
          ["print(gc.collect())", "In `free x`, `free y`, rồi `2` (3.14.6)."],
        ],
      },
    },
    {
      title: "Cache không giữ object sống: WeakValueDictionary",
      code: {
        lang: "python",
        lines: [
          "import weakref",
          "",
          "class Image:",
          "    def __init__(self, key):",
          "        self.key = key",
          "",
          ["cache = weakref.WeakValueDictionary()", "Entry tự mất khi value hết strong reference (https://docs.python.org/3/library/weakref.html)."],
          "",
          "def load(key):",
          ["    img = cache.get(key)", "Lấy strong reference trước khi kiểm tra."],
          "    if img is None:",
          "        img = Image(key)",
          "        cache[key] = img",
          "    return img",
          "",
          "a = load(\"logo\")",
          ["print(load(\"logo\") is a)", "`True`: trúng cache."],
          "print(len(cache))",
          "del a",
          ["print(len(cache))", "`0` trên CPython; implementation khác có thể xoá trễ."],
        ],
      },
    },
    {
      title: "Tìm chỗ phình bộ nhớ: so hai snapshot tracemalloc",
      code: {
        lang: "python",
        lines: [
          "import tracemalloc",
          "",
          ["_seen = []", "Lỗi giả lập: list toàn cục chỉ thêm."],
          "",
          "def handle(req_id):",
          "    _seen.append(\"x\" * 1000 + str(req_id))",
          "",
          ["tracemalloc.start()", "Bật càng sớm càng tốt; `start(25)` giữ 25 frame nhưng tốn hơn."],
          "before = tracemalloc.take_snapshot()",
          "for i in range(10_000):",
          "    handle(i)",
          "after = tracemalloc.take_snapshot()",
          ["for stat in after.compare_to(before, \"lineno\")[:3]:", "Dòng đầu trỏ đúng `_seen.append(...)`, khoảng +10 MB."],
          "    print(stat)",
          "current, peak = tracemalloc.get_traced_memory()",
          "print(f\"current={current / 1e6:.1f} MB peak={peak / 1e6:.1f} MB\")",
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/py-memory-gc-refcount-generations.svg",
      caption: "Refcount về 0 thì object được giải phóng ngay; vòng tham chiếu giữ refcount ở 1 nên phải chờ cyclic GC, vốn quét theo ba thế hệ.",
      source: "https://docs.python.org/3/library/gc.html",
    },
  ],
  tips: [
    "Câu \"giải phóng khi nào?\": refcount về 0 thì ngay, vòng thì chờ cyclic GC; đó là chi tiết CPython nên vẫn dùng `with`.",
    "Câu \"service leak\": đo RSS và so snapshot `tracemalloc` trước khi sửa; thường là object còn với tới (cache toàn cục, `lru_cache` trên method).",
  ],
  cards: [
    ["`del x` có gọi `x.__del__()` không?", "Không trực tiếp: nó giảm refcount; `__del__` chạy khi refcount về 0."],
    ["Vì sao refcount không dọn được vòng tham chiếu?", "Object trong vòng còn tham chiếu lẫn nhau nên không về 0; cyclic GC phải tìm nhóm không với tới."],
    ["Python 3.14 dùng GC nào?", "3.14.0–3.14.4: incremental; từ 3.14.5 quay về GC theo thế hệ như 3.13."],
  ],
});
