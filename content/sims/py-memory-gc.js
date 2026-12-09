BK.sim({
  id: "py-memory-gc",
  title: "Refcount về 0 vs vòng tham chiếu chờ cyclic GC",
  topics: ["py-memory-gc"],
  scenario: "Chạy từng dòng `a = Node(\"a\")`, `b = a`, `del` rồi tạo vòng `x.peer = y`, xem refcount của từng object đổi ra sao và khi nào `__del__` in ra `free`.",
  context: "**Refcount** là số tham chiếu đang trỏ tới một object; CPython giải phóng object ngay khi số này về 0. Vòng tham chiếu giữ refcount trên 0, nên phải chờ **cyclic GC** (bộ dọn vòng chạy định kỳ) phát hiện (https://docs.python.org/3/reference/datamodel.html). Lớp `Node` có `__del__` in `free <tên>` để quan sát.",
  h: 300,
  variants: [
    {
      name: "Không có vòng: refcount về 0",
      nodes: [
        { id: "na", x: 100, y: 60, label: "Tên a" },
        { id: "nb", x: 100, y: 240, label: "Tên b" },
        { id: "obj", x: 400, y: 150, label: "Node('a')", w: 150, s: "chưa tạo" },
        { id: "out", x: 690, y: 150, label: "stdout", s: "(trống)" },
      ],
      steps: [
        {
          note: "`a = Node(\"a\")` tạo object và gắn tên `a` vào nó: **refcount = 1**.",
          msgs: [["na", "obj", "a = Node('a')"]],
          set: { na: "→ Node('a')", obj: "refcount = 1" },
          detail: "Tên `a` trong namespace là một tham chiếu tới object. Object chỉ sống chừng nào còn ít nhất một tham chiếu trỏ tới nó.",
        },
        {
          note: "`sys.getrefcount(a)` in **2**, dư 1 so với số tham chiếu thật.",
          msgs: [["obj", "out", "getrefcount → 2", "warn"]],
          set: { out: "2" },
          detail: "Đối số truyền vào `getrefcount` là một tham chiếu tạm, nên kết quả luôn lớn hơn 1 so với thực tế (https://docs.python.org/3/library/sys.html). Refcount thật của object vẫn là 1.",
        },
        {
          note: "`b = a` gắn thêm tên `b` vào cùng object: **refcount = 2**.",
          msgs: [["nb", "obj", "b = a"]],
          set: { nb: "→ Node('a')", obj: "refcount = 2" },
          detail: "Phép gán không chép object; nó chỉ thêm một tham chiếu và tăng refcount. `a` và `b` là hai tên của cùng một object.",
        },
        {
          note: "`del a` xoá tên `a`, refcount còn **1**, `__del__` chưa chạy.",
          msgs: [["na", "obj", "del a", "warn"]],
          set: { na: "đã xoá", obj: "refcount = 1" },
          detail: "`del x` không gọi `x.__del__()` trực tiếp: nó chỉ giảm refcount đi 1, và `__del__` chỉ chạy khi refcount về 0 (https://docs.python.org/3/reference/datamodel.html). Tên `b` vẫn giữ object sống.",
        },
        {
          note: "`del b` đưa refcount về **0**: `__del__` chạy ngay, in `free a`, object được giải phóng.",
          msgs: [["nb", "obj", "del b", "warn"], ["obj", "out", "free a", "ok"]],
          set: { nb: "đã xoá", obj: "refcount = 0 · đã free", out: "2 · free a" },
          good: ["obj"],
          detail: "CPython kiểm refcount ở chính lệnh làm nó giảm, nên bộ nhớ được trả lại ngay dòng `del b`, không cần chờ GC. Đây là chi tiết của CPython: implementation khác có thể giải phóng muộn hơn (https://docs.python.org/3/reference/datamodel.html).",
          lesson: "Không có vòng thì refcount về 0 ở đúng dòng bỏ tham chiếu cuối cùng và CPython giải phóng object ngay, không cần GC.",
        },
      ],
    },
    {
      name: "Vòng tham chiếu: chờ cyclic GC",
      nodes: [
        { id: "nx", x: 100, y: 60, label: "Tên x" },
        { id: "ny", x: 100, y: 240, label: "Tên y" },
        { id: "ox", x: 400, y: 60, label: "Node('x')", w: 150, s: "chưa tạo" },
        { id: "oy", x: 400, y: 240, label: "Node('y')", w: 150, s: "chưa tạo" },
        { id: "gc", x: 690, y: 150, label: "Cyclic GC", w: 150, s: "chờ ngưỡng" },
      ],
      steps: [
        {
          note: "`x, y = Node(\"x\"), Node(\"y\")` tạo hai object, mỗi cái **refcount = 1**.",
          msgs: [{ par: [["nx", "ox", "x = Node('x')"], ["ny", "oy", "y = Node('y')"]] }],
          set: { nx: "→ Node('x')", ny: "→ Node('y')", ox: "refcount = 1", oy: "refcount = 1", gc: "theo dõi x, y · thế hệ 0" },
          detail: "GC chỉ theo dõi object có thể chứa tham chiếu (list, dict, instance của class tự viết); `int` hay `str` thì không. Object mới vào **thế hệ 0**, nhóm trẻ nhất (https://docs.python.org/3/library/gc.html).",
        },
        {
          note: "`x.peer, y.peer = y, x` tạo vòng: mỗi object **refcount = 2**.",
          msgs: [["ox", "oy", "x.peer = y"], ["oy", "ox", "y.peer = x"]],
          set: { ox: "refcount = 2", oy: "refcount = 2" },
          detail: "Mỗi object giờ có hai tham chiếu: một từ tên trong namespace, một từ thuộc tính `peer` của object kia.",
        },
        {
          note: "`del x, y` xoá hai tên, refcount còn **1** mỗi cái, không có gì được in.",
          msgs: [{ par: [["nx", "ox", "del x", "warn"], ["ny", "oy", "del y", "warn"]] }],
          set: { nx: "đã xoá", ny: "đã xoá", ox: "refcount = 1 · rác", oy: "refcount = 1 · rác" },
          bad: ["ox", "oy"],
          detail: "Không code nào còn với tới hai object, nhưng `peer` của object này vẫn giữ object kia, nên refcount không bao giờ về 0. Refcount một mình không dọn được vòng; bộ nhớ nằm đó tới khi cyclic GC chạy (https://docs.python.org/3/reference/datamodel.html).",
        },
        {
          note: "Số cấp phát trừ giải phóng vượt `threshold0`, hoặc gọi `gc.collect()`: GC bắt đầu quét.",
          set: { gc: "đang quét thế hệ 0" },
          detail: "Collector đếm số cấp phát trừ số giải phóng từ lần quét trước; vượt `threshold0` thì quét thế hệ 0 trước, thỉnh thoảng mới quét thế hệ già hơn (https://docs.python.org/3/library/gc.html). `gc.collect()` không đối số quét toàn bộ ngay.",
        },
        {
          note: "GC chép refcount sang `gc_ref`, trừ tham chiếu nội bộ: cả hai còn **0** nên không ai bên ngoài trỏ tới.",
          msgs: [{ par: [["gc", "ox", "gc_ref 1 − 1 = 0", "warn"], ["gc", "oy", "gc_ref 1 − 1 = 0", "warn"]] }],
          set: { ox: "gc_ref = 0", oy: "gc_ref = 0", gc: "x, y không với tới" },
          detail: "Với mỗi object trong nhóm, GC trừ `gc_ref` của mọi object nó trỏ tới; phần còn lại là tham chiếu từ ngoài nhóm. Object còn `gc_ref > 0` cùng mọi thứ nó trỏ tới được giữ lại; phần còn lại là rác (https://github.com/python/cpython/blob/main/InternalDocs/garbage_collector.md).",
        },
        {
          note: "GC gọi `__del__` mỗi object một lần, cắt liên kết trong vòng rồi giải phóng: in `free x`, `free y`.",
          msgs: [{ par: [["gc", "ox", "__del__ · clear", "ok"], ["gc", "oy", "__del__ · clear", "ok"]] }],
          set: { ox: "đã free", oy: "đã free", gc: "collect() → 2" },
          good: ["ox", "oy"],
          detail: "Từ Python 3.4 (PEP 442), object có `__del__` nằm trong vòng vẫn được dọn và finalizer chạy đúng một lần (https://peps.python.org/pep-0442/). Sau đó GC xoá các liên kết nội bộ để refcount về 0; `gc.collect()` trả về số object đã thu (https://docs.python.org/3/library/gc.html).",
          lesson: "Vòng tham chiếu giữ refcount trên 0 nên object chỉ được giải phóng khi cyclic GC chạy; tránh tạo vòng nếu cần bộ nhớ trả lại ngay.",
        },
      ],
    },
  ],
});
