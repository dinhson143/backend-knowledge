// Ví dụ code: một dòng chạy được, kết quả sau "→" (D161). Đã chạy trên CPython 3.14.6.
BK.topic({
  id: "py-builtin-types-complexity",
  track: "py",
  section: "py-core",
  title: "list, dict, set: Internals & Big-O",
  goal: "Chọn list, dict, set, deque theo Big-O và biết khi nào một thao tác thành O(n)",
  needs: ["py-object-model", "bigo"],
  tldr: {
    t: "`list` là **mảng động**: index, `append` O(1), chèn đầu và `in` O(n). `dict`/`set` là **hash table**: O(1) trung bình. Thêm bớt hai đầu thì dùng `deque`.",
    why: "Bảng chính thức của CPython, giả định đúng kiểu built-in và hash phân bố tốt (https://docs.python.org/3/builtins/time-complexity.html).",
  },
  story: {
    problem: "Dedup 1 triệu event bằng `if id not in seen` với `seen` là list: mỗi `in` quét cả list, tổng O(n²).",
    idea: "Gắn thao tác với cấu trúc: hỏi \"có chưa\" dùng `set`, hai đầu dùng `deque`, nhỏ nhất dùng `heapq`.",
    tradeoff: "`set`/`dict` tốn RAM hơn và chỉ nhận key hashable; `deque` truy cập giữa O(n).",
  },
  diagrams: [
    {
      src: "content/svg/py-builtin-types-layout.svg",
      caption: "Cách lưu quyết định Big-O: list chèn đầu phải dịch mọi phần tử, dict và set nhảy thẳng tới ô theo hash, deque O(1) ở hai đầu và O(n) ở giữa.",
      source: "https://docs.python.org/3/builtins/time-complexity.html",
    },
  ],
  table: {
    head: ["Thao tác", "list", "dict / set", "deque"],
    rows: [
      {
        cells: ["Lấy theo index / key", "`l[k]` O(1)", "`d[key]` O(1) trung bình", "O(1) hai đầu, O(n) giữa"],
        why: "List là mảng con trỏ liền kề; deque là chuỗi khối nên tới giữa phải đi qua các khối (https://docs.python.org/3/library/collections.html).",
      },
      {
        cells: ["Thêm cuối", "`append` O(1) amortized", "`d[k] = v`, `s.add(x)` O(1) amortized", "`append` O(1)"],
        why: "Thỉnh thoảng resize tốn O(n), chi phí chia đều cho nhiều lần (https://docs.python.org/3/builtins/time-complexity.html).",
      },
      {
        cells: ["Thêm / xoá đầu", "`insert(0, x)`, `pop(0)` **O(n)**", "—", "`appendleft`, `popleft` O(1)"],
        why: "List phải dịch mọi phần tử phía sau (https://docs.python.org/3/library/collections.html). Dùng list làm queue BFS là bẫy kinh điển.",
      },
      {
        cells: ["`x in c`", "**O(n)** (quét tuần tự)", "O(1) trung bình", "O(n)"],
        why: "Đo với 100.000 phần tử, 200 lần tìm: list khoảng 0,13 giây, set khoảng 0,00001 giây.",
      },
      {
        cells: ["Xoá theo giá trị / key", "`remove(x)` O(n)", "`del d[k]`, `s.discard(x)` O(1)", "`remove(x)` O(n)"],
      },
      {
        cells: ["Slice / copy", "`l[i:j]` O(j − i), `l.copy()` O(n)", "`d.copy()` O(n)", "—"],
        why: "Slice tạo bản sao, chỉ `memoryview` cắt O(1) (https://docs.python.org/3/builtins/time-complexity.html). Đệ quy `f(arr[1:])` vì vậy là O(n²); truyền index.",
      },
      {
        cells: ["Sắp xếp", "`l.sort()` O(n log n), ổn định", "—", "—"],
        why: "`sort()` stable, tại chỗ, trả `None` (https://docs.python.org/3/library/stdtypes.html). Input đã sắp chỉ tốn O(n) phép so sánh (https://docs.python.org/3/builtins/time-complexity.html).",
      },
    ],
  },
  points: [
    {
      t: "**Key phải hashable** — `{[1]: 2}` ném `TypeError: cannot use 'list' as a dict key (unhashable type: 'list')`.",
      why: "Key đổi thì hash đổi và dict tra sai ô, nên hash của key phải bất biến (https://docs.python.org/3/reference/datamodel.html). Đổi list thành tuple, set thành frozenset.",
    },
    {
      t: "**Dict bất biến làm key (3.15)** — `frozendict` built-in không sửa được và hashable khi mọi key, value hashable.",
      why: "`frozendict` không phải lớp con của `dict` nên `isinstance(x, dict)` trả `False`; nó giữ thứ tự chèn nhưng `==` không xét thứ tự (https://docs.python.org/3/whatsnew/3.15.html). Bản cũ hơn thì dùng `tuple(sorted(d.items()))` làm key.",
    },
    "**Key bằng nhau là một key** — `d = {1: \"a\"}; d[1.0] = \"b\"; d[True] = \"c\"` → `{1: 'c'}`: key gốc giữ, value bị ghi đè (https://docs.python.org/3/library/stdtypes.html).",
    {
      t: "**Dict giữ thứ tự chèn** — xoá rồi thêm lại thì key xuống cuối. Set không có thứ tự.",
      why: "Bảo đảm từ 3.7, ở 3.6 chỉ là chi tiết của CPython (https://docs.python.org/3/library/stdtypes.html). Hash của str có salt ngẫu nhiên nên thứ tự set đổi giữa các lần chạy (https://docs.python.org/3/reference/datamodel.html).",
    },
    {
      t: "**O(1) chỉ là trung bình** — `__hash__` luôn trả 1: dict 2.000 key mất khoảng 0,1 giây so với 0,00007 giây cho key int.",
      why: "Mọi key cùng hash thì mỗi thao tác thành O(n) (https://docs.python.org/3/builtins/time-complexity.html). Salt hash của str chống DoS bằng key đụng hash (https://docs.python.org/3/reference/datamodel.html).",
    },
    "**Bảng hash không co khi xoá** — xoá gần hết vẫn duyệt theo kích thước cũ; cache xoá nhiều thì tạo `dict(d)` mới (https://docs.python.org/3/builtins/time-complexity.html).",
    "**Sửa dict khi đang duyệt** — thêm hoặc xoá key → `RuntimeError: dictionary changed size during iteration`. Duyệt `list(d)`; sửa value thì được (https://docs.python.org/3/library/stdtypes.html).",
  ],
  sections: [
    {
      title: "Chọn cấu trúc theo câu hỏi",
      intro: "`Counter`, `defaultdict` và `heapq` cho bài đếm, gom nhóm, top-K nằm ở bài Python Stdlib for Coding Rounds.",
      table: {
        head: ["Bạn cần", "Dùng", "Ví dụ chạy được"],
        rows: [
          ["Kiểm \"đã thấy chưa\"", "`set`", "`seen = set(); seen.add(42); print(42 in seen)` → `True`"],
          {
            cells: ["Queue FIFO, BFS, cửa sổ trượt", "`collections.deque`", "`q = deque(maxlen=3)`, append 0…4 → `deque([2, 3, 4], maxlen=3)`"],
            why: "Đầy thì thêm một đầu sẽ bỏ phần tử đầu kia (https://docs.python.org/3/library/collections.html).",
          },
          {
            cells: ["LRU cache tự viết", "`collections.OrderedDict` (`move_to_end`, `popitem(last=False)`)", "`move_to_end(key)`; đầy thì `popitem(last=False)`"],
            why: "Docs đưa công thức LRU bằng đúng hai method này (https://docs.python.org/3/library/collections.html). Cache kết quả hàm thì dùng `functools.lru_cache`.",
          },
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"dict O(1) thật không?\": trung bình khi hash đều, xấu nhất O(n), thêm key là amortized vì resize.",
  ],
  cards: [
    ["`x in list` và `x in set` khác nhau thế nào?", "List quét O(n); set tính hash rồi nhảy tới ô, O(1) trung bình."],
    ["`list.pop(0)` tốn gì, thay bằng gì?", "O(n) vì dịch mọi phần tử. Dùng `deque.popleft()` O(1)."],
    ["`{1: 'a', 1.0: 'b', True: 'c'}` có mấy key?", "Một: `{1: 'c'}`. Ba giá trị bằng nhau và cùng hash."],
  ],
});
