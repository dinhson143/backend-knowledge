BK.topic({
  id: "dsa-ordered-set",
  track: "dsa",
  section: "dsa-ds",
  title: "Ordered set: bisect và TreeMap",
  goal: "Tra floor/ceiling và giữ tập có thứ tự khi phần tử thêm bớt liên tục",
  needs: ["ds", "dsa-trees"],
  tldr: {
    t: "**Ordered set** giữ phần tử có thứ tự và tra floor/ceiling trong O(log n) khi tập đổi liên tục. Java có `TreeMap`; Python chỉ có `bisect` trên list, chèn tốn O(n).",
    why: "Floor là phần tử lớn nhất ≤ x, ceiling là phần tử nhỏ nhất ≥ x. `TreeMap` là cây đỏ-đen, một loại BST tự cân bằng, nên chiều cao luôn O(log n). List của Python phải dời mọi phần tử phía sau khi chèn (https://docs.python.org/3/library/bisect.html).",
  },
  story: {
    problem: "Đặt lịch cần biết khoảng liền trước và liền sau giờ mới, trong khi lịch đổi sau mỗi lần đặt.",
    idea: "Giữ các khoảng theo thứ tự start; chỉ cần kiểm hàng xóm floor và ceiling của giờ mới.",
    tradeoff: "Python không có cây cân bằng sẵn: `bisect` trên list chèn O(n), còn heap chỉ cho min hoặc max.",
  },
  table: {
    head: ["Cách làm", "Thêm, xoá", "Floor, ceiling", "Chọn khi"],
    rows: [
      {
        cells: ["`TreeMap`, `TreeSet` (Java)", "O(log n)", "O(log n)", "Tập đổi liên tục và cần tra hàng xóm."],
        why: "Tài liệu Java bảo đảm log(n) cho `containsKey`, `get`, `put`, `remove` vì `TreeMap` là cây đỏ-đen (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html).",
      },
      {
        cells: ["List đã sắp + `bisect` (Python)", "O(n)", "O(log n)", "Ít lần thêm, nhiều lần tra, hoặc n nhỏ."],
        why: "Bước tìm vị trí là O(log n) nhưng bước chèn vào list là O(n) và lấn át bước tìm; tài liệu `bisect` ghi rõ điều này (https://docs.python.org/3/library/bisect.html).",
      },
      {
        cells: ["`SortedList` (thư viện sortedcontainers)", "Xấp xỉ O(log n)", "Xấp xỉ O(log n)", "Python, n lớn, được phép dùng thư viện ngoài."],
        why: "`SortedList` chia dữ liệu thành nhiều list con (mặc định cỡ 1000), nên mỗi lần chèn chỉ dời trong một list con. Tài liệu ghi `add`, `remove`, `bisect_left` là O(log n) xấp xỉ (https://grantjenks.com/docs/sortedcontainers/sortedlist.html).",
      },
      {
        cells: ["Heap + xoá lười", "O(log n)", "Không có", "Chỉ cần min hoặc max, có xoá phần tử bất kỳ."],
        why: "Heap không tìm được phần tử ở giữa, nên ta đánh dấu phần tử đã xoá và chỉ bỏ nó khi nó lên tới đỉnh. Tài liệu `heapq` dùng đúng cách này cho priority queue (https://docs.python.org/3/library/heapq.html).",
      },
    ],
  },
  points: [
    {
      t: "`TreeSet` **không giữ phần tử trùng**; cần multiset thì dùng `TreeMap<giá trị, số lần>`.",
      why: "`add` trả `false` và giữ nguyên tập khi phần tử đã có. Hai phần tử được coi là trùng khi `compareTo` hoặc comparator trả 0, không phải theo `equals` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeSet.html).",
    },
    {
      t: "`floorKey`, `ceilingKey`, `lowerKey`, `higherKey` **trả `null`** khi không có phần tử phù hợp.",
      why: "Gán thẳng kết quả vào biến `int` sẽ unbox `null` và ném `NullPointerException`. Giữ kiểu `Integer` rồi kiểm `null` trước khi so sánh.",
    },
    {
      t: "`subMap`, `headMap`, `tailMap` trả **view** của một khoảng key, không sao chép dữ liệu.",
      why: "View đọc thẳng cây gốc, nên đổi map gốc thì view thấy ngay. `subMap(from, to)` lấy `from` nhưng bỏ `to`, giống khoảng nửa mở (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html).",
    },
    {
      t: "`TreeMap` **không đồng bộ**: nhiều thread cùng sửa thì bọc lock ngoài, hoặc dùng `ConcurrentSkipListMap`.",
      why: "Tài liệu Java gợi ý bọc bằng `Collections.synchronizedSortedMap` ngay lúc tạo, nhưng khi đó mọi thao tác xếp hàng qua một lock. `ConcurrentSkipListMap` là ordered map thread-safe dựng trên skip list: `get`, `put`, `remove` tốn O(log n) kỳ vọng, và nhiều thread đọc, ghi đồng thời được; đổi lại nó không nhận key hay value `null` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ConcurrentSkipListMap.html).",
    },
  ],
  sections: [
    {
      title: "Đặt lịch không chồng nhau bằng ordered map",
      intro: "Bài My Calendar: lưu các khoảng nửa mở `[start, end)` theo start. Mỗi yêu cầu mới đi qua bốn bước, chỉ đụng tới hai hàng xóm.",
      flow: true,
      points: [
        {
          t: "**Tìm vị trí của start** — Python lấy `i = bisect_right(starts, start)`; Java gọi `floorEntry(start)` và `ceilingKey(start)`.",
          why: "`bisect_right` trả vị trí mà mọi phần tử bên trái ≤ start, nên `starts[i-1]` là floor và `starts[i]` là phần tử đầu tiên > start (https://docs.python.org/3/library/bisect.html).",
        },
        {
          t: "**Kiểm hàng xóm trái** — khoảng có start ≤ start mới phải kết thúc trước hoặc đúng lúc start mới.",
          why: "Khoảng nửa mở không chứa điểm cuối, nên `[10, 20)` và `[20, 25)` chạm nhau mà không chồng. Điều kiện chồng là `ends[i-1] > start`.",
        },
        {
          t: "**Kiểm hàng xóm phải** — khoảng kế tiếp phải bắt đầu từ end mới trở đi.",
          why: "Điều kiện chồng là `starts[i] < end`. Không cần xét khoảng xa hơn: các khoảng đã lưu không chồng nhau, nên sắp theo start cũng là sắp theo end.",
        },
        {
          t: "**Chèn khoảng mới** — `TreeMap.put` mất O(log n); `list.insert` mất O(n) vì phải dời phần tử.",
          why: "Với n yêu cầu, list cho tổng O(n²) còn `TreeMap` cho O(n log n). Khi đề giới hạn số lần gọi nhỏ, bản `bisect` vẫn qua và viết nhanh hơn.",
        },
      ],
    },
    {
      title: "Bốn phép tra hàng xóm: Java và Python",
      table: {
        head: ["Phép tra", "Java TreeSet", "Python trên list đã sắp a"],
        rows: [
          ["Lớn nhất ≤ x (floor)", "`floor(x)`", "`a[bisect_right(a, x) - 1]` nếu chỉ số ≥ 0."],
          ["Nhỏ nhất ≥ x (ceiling)", "`ceiling(x)`", "`a[bisect_left(a, x)]` nếu chỉ số < `len(a)`."],
          ["Lớn nhất < x (lower)", "`lower(x)`", "`a[bisect_left(a, x) - 1]` nếu chỉ số ≥ 0."],
          ["Nhỏ nhất > x (higher)", "`higher(x)`", "`a[bisect_right(a, x)]` nếu chỉ số < `len(a)`."],
        ],
      },
    },
    {
      title: "Template Python: My Calendar bằng bisect",
      code: {
        lang: "python",
        lines: [
          "import bisect",
          "class MyCalendar:",
          "    def __init__(self):",
          ["        self.starts, self.ends = [], []", "Hai list song song, cùng sắp theo start."],
          "    def book(self, start, end):",
          ["        i = bisect.bisect_right(self.starts, start)", "starts[i-1] là floor, starts[i] là khoảng kế tiếp."],
          ["        if i > 0 and self.ends[i - 1] > start: return False", "Chồng với hàng xóm trái."],
          ["        if i < len(self.starts) and self.starts[i] < end: return False", "Chồng với hàng xóm phải."],
          ["        self.starts.insert(i, start)", "O(n): dời mọi phần tử từ i trở đi."],
          "        self.ends.insert(i, end)",
          "        return True",
          "",
          "cal = MyCalendar()",
          "assert [cal.book(10, 20), cal.book(15, 25), cal.book(20, 30)] == [True, False, True]",
          "assert cal.book(5, 10) and not cal.book(25, 26)",
        ],
      },
    },
    {
      title: "Template Java: My Calendar bằng TreeMap",
      code: {
        lang: "java",
        lines: [
          "import java.util.*;",
          "class MyCalendar {",
          ["    private final TreeMap<Integer, Integer> cal = new TreeMap<>();", "key = start, value = end."],
          "    public boolean book(int start, int end) {",
          ["        Map.Entry<Integer, Integer> prev = cal.floorEntry(start);", "Khoảng có start lớn nhất ≤ start mới, hoặc null."],
          ["        Integer next = cal.ceilingKey(start);", "Giữ kiểu Integer để kiểm null."],
          "        if (prev != null && prev.getValue() > start) return false;",
          "        if (next != null && next < end) return false;",
          ["        cal.put(start, end);", "O(log n)."],
          "        return true;",
          "    }",
          "}",
        ],
      },
    },
    {
      title: "Template: heap xoá lười khi chỉ cần min",
      intro: "Dùng khi đề chỉ hỏi min hoặc max của một tập có xoá phần tử bất kỳ, như cửa sổ trượt. Gọi `remove(x)` chỉ khi `x` đang có trong tập.",
      code: {
        lang: "python",
        lines: [
          "import heapq",
          "from collections import Counter",
          "class LazyMinHeap:",
          "    def __init__(self):",
          ["        self.heap, self.gone, self.size = [], Counter(), 0", "`gone[x]`: số bản sao của x đã xoá nhưng còn nằm trong heap."],
          "    def add(self, x):",
          "        heapq.heappush(self.heap, x); self.size += 1",
          "    def remove(self, x):",
          ["        self.gone[x] += 1; self.size -= 1", "O(1): chỉ đánh dấu, không đụng cấu trúc heap."],
          "    def min(self):",
          ["        while self.gone[self.heap[0]]:", "Đỉnh đã bị xoá thì bỏ nó ngay bây giờ."],
          "            self.gone[heapq.heappop(self.heap)] -= 1",
          "        return self.heap[0]",
          "",
          "h = LazyMinHeap()",
          "for x in [5, 1, 3]: h.add(x)",
          "h.remove(1)",
          "assert h.min() == 3 and h.size == 2",
        ],
      },
    },
    {
      title: "Skip list: ordered set trong hệ thống thật",
      intro: "Hệ thống thật hay cài ordered set bằng **skip list**: danh sách liên kết đã sắp xếp, có thêm vài tầng con trỏ để đi tắt.",
      points: [
        {
          t: "**Cơ chế** — mỗi phần tử lên tầng trên với xác suất p; tìm bằng cách đi ngang ở tầng cao rồi xuống dần.",
          why: "Mọi phần tử đều có ở tầng 1, còn mỗi node ở tầng i có xác suất p được lên thêm tầng i+1, nên tầng càng cao càng thưa và đi tắt được xa. Khi tìm, ta đi ngang ở tầng cao cho đến khi bước tiếp sẽ vượt quá key, rồi xuống một tầng. Pugh, người đề xuất skip list, chứng minh độ dài đường tìm kỳ vọng là O(log n); chèn và xoá chỉ là tìm rồi nối lại vài con trỏ quanh vị trí đó. Bài báo khuyên chọn p = 1/4, hoặc p = 1/2 nếu cần thời gian chạy ít dao động hơn (https://15721.courses.cs.cmu.edu/spring2018/papers/08-oltpindexes1/pugh-skiplists-cacm1990.pdf).",
        },
        {
          t: "**Thay cho cây cân bằng** — code đơn giản hơn, và duyệt một khoảng chỉ là đi tiếp ở tầng dưới cùng.",
          why: "Skip list cân bằng bằng số ngẫu nhiên thay vì xoay cây. Vì vậy chèn chỉ sửa vài con trỏ quanh vị trí mới, và tầng của node được chọn một lần lúc chèn rồi không đổi. Tầng dưới cùng chính là danh sách đã sắp xếp, nên khi tìm được điểm đầu thì chỉ việc đọc tuần tự. Cái giá là bảo đảm chỉ mang tính xác suất: trường hợp xấu nhất vẫn có thể chậm, nhưng không có chuỗi đầu vào nào luôn gây ra nó (https://15721.courses.cs.cmu.edu/spring2018/papers/08-oltpindexes1/pugh-skiplists-cacm1990.pdf).",
        },
        {
          t: "**Redis sorted set** ghép skip list với hash table; lệnh và độ phức tạp có trong bài Redis chuyên sâu.",
          why: "Hash table tra thẳng score của một member, còn skip list giữ thứ tự cho `ZRANGE`. Tài liệu Redis ghi mỗi lần thêm phần tử tốn O(log(N)), còn khi đọc theo thứ tự thì dữ liệu đã sắp xếp sẵn, không phải làm thêm gì (https://redis.io/docs/latest/develop/data-types/sorted-sets/).",
        },
        {
          t: "**Memtable của RocksDB** mặc định là skip list; vai trò của memtable có trong bài Storage Engine: B-Tree, LSM, WAL.",
          why: "Skip list vừa ghi nhanh vừa quét được toàn bộ theo thứ tự khi flush memtable ra SST file. Wiki RocksDB còn ghi nó là loại memtable duy nhất hỗ trợ chèn đồng thời từ nhiều thread. Các loại dựa trên hash phải sao chép rồi sắp xếp lại khi cần quét có thứ tự (https://github.com/facebook/rocksdb/wiki/MemTable).",
        },
      ],
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**729. My Calendar I**: tra floor và ceiling của start mới để kiểm hai hàng xóm.",
        "**220. Contains Duplicate III**: giữ `TreeSet` các giá trị trong cửa sổ `indexDiff` phần tử gần nhất, tra `ceiling(x - valueDiff)` rồi kiểm kết quả ≤ `x + valueDiff`.",
        "**846. Hand of Straights**: `TreeMap` đếm số lần, luôn bắt đầu dãy từ key nhỏ nhất.",
        "**480. Sliding Window Median**: hai heap xoá lười, hoặc `SortedList` nếu được dùng thư viện.",
        "**352. Data Stream as Disjoint Intervals**: tra hàng xóm trái phải của số mới để gộp khoảng.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        {
          t: "**Dùng `bisect.insort` cho n lớn** rồi nói đó là O(log n).",
          why: "Chỉ bước tìm là O(log n); bước chèn O(n) nên n lần chèn thành O(n²). Phải nói rõ đánh đổi này hoặc đổi sang cây cân bằng.",
        },
        {
          t: "**Nhầm `bisect_left` và `bisect_right`** khi có phần tử bằng x.",
          why: "`bisect_left` đặt x trước các phần tử bằng nó, `bisect_right` đặt sau. Floor cần phần tử ≤ x nên dùng `bisect_right`, lower cần < x nên dùng `bisect_left`.",
        },
        {
          t: "**Dùng heap để tra floor**: heap chỉ biết đỉnh, không biết hàng xóm của x.",
          why: "Heap chỉ giữ thứ tự giữa cha và con, nên các phần tử ngoài đỉnh không sắp theo thứ tự nào. Muốn tìm hàng xóm thì phải duyệt O(n).",
        },
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/dsa-ordered-set-calendar.svg",
      caption: "Đặt [20, 25): tìm vị trí bằng bisect_right, kiểm hàng xóm trái và phải, rồi chèn; [28, 35) bị từ chối vì chồng hàng xóm trái.",
      source: "https://docs.python.org/3/library/bisect.html",
    },
  ],
  tips: [
    {
      t: "Viết bản Python bằng `bisect`, rồi tự nói chèn O(n) và đề xuất `TreeMap` hoặc `SortedList` cho O(log n).",
      why: "Người phỏng vấn thường muốn thấy bạn biết giới hạn của công cụ. Hỏi trước có được dùng thư viện ngoài không.",
    },
    "Gặp chữ \"gần nhất\", \"liền trước\", \"không chồng\" trên tập thay đổi: nghĩ tới floor và ceiling.",
  ],
  cards: [
    ["Vì sao `bisect.insort` là O(n) chứ không phải O(log n)?", "Tìm vị trí O(log n), nhưng chèn vào list phải dời mọi phần tử phía sau nên O(n)."],
    ["Đặt lịch mới chỉ cần kiểm mấy khoảng cũ?", "Hai: hàng xóm floor và ceiling theo start, vì các khoảng đã lưu không chồng nhau."],
    ["Khi nào heap xoá lười đủ thay ordered set?", "Khi chỉ cần min hoặc max; cần floor, ceiling của x bất kỳ thì heap không làm được."],
  ],
});
