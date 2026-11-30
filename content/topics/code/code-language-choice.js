BK.topic({
  id: "code-language-choice",
  track: "code",
  section: "code-interview",
  title: "Chọn ngôn ngữ phỏng vấn",
  goal: "Chọn ngôn ngữ và thuộc thư viện chuẩn cần cho vòng coding",
  tldr: {
    t: "Chọn ngôn ngữ bạn viết **trôi chảy nhất**. Python ngắn và đủ cấu trúc; JavaScript thiếu heap, queue. Phải thuộc **8 cấu trúc** trong thư viện chuẩn.",
    why: "Nút thắt là suy nghĩ, không phải gõ phím (https://www.techinterviewhandbook.org/programming-languages-for-coding-interviews/). Mỗi lần tra tên hàm là mất vài phút và mất mạch.",
  },
  story: {
    problem: "Dev Java chọn Python \"cho ngắn\", giữa bài quên `heapq` là min-heap, mất 5 phút sửa.",
    idea: "Luyện một ngôn ngữ tới mức phản xạ, kèm trang ghi nhớ tên hàm, độ phức tạp và bẫy.",
    tradeoff: "Python giấu chi phí (`list.pop(0)` là O(n)); Java, C++ lộ chi phí nhưng gõ lâu hơn.",
  },
  table: {
    head: ["Ngôn ngữ", "Ưu thế khi phỏng vấn", "Bẫy cần nhớ"],
    rows: [
      {
        cells: ["Python", "Ngắn; `heapq`, `bisect`, `collections`; int không tràn", "`heapq` là min-heap; `pop(0)` O(n)"],
        why: "Số nguyên không giới hạn độ lớn (https://docs.python.org/3/library/stdtypes.html). Từ 3.14 có `heappush_max`, bản cũ thì đẩy giá trị âm (https://docs.python.org/3/library/heapq.html).",
      },
      {
        cells: ["Java", "`PriorityQueue`, `TreeMap` có `floorKey`; kiểu tĩnh", "`int` tràn im lặng; iterator sai thứ tự"],
        why: "`int` 32-bit không báo tràn, nên viết `lo + (hi - lo) / 2` (https://docs.oracle.com/javase/specs/jls/se21/html/jls-4.html). Phải `poll()` mới đúng thứ tự (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/PriorityQueue.html).",
      },
      {
        cells: ["C++", "Nhanh; STL đủ, có `lower_bound`", "`priority_queue` mặc định **max-heap**"],
        why: "Muốn min-heap thì truyền `std::greater` (https://en.cppreference.com/w/cpp/container/priority_queue). Ngược với Python và Java nên rất dễ nhầm.",
      },
      {
        cells: ["JavaScript / TypeScript", "`Map`, `Set`; bắt buộc cho frontend", "Không heap; `sort()` mặc định so **chuỗi**"],
        why: "Thư viện chuẩn không có heap, nên bài top-k phải tự cài. `sort()` không có hàm so sánh đổi phần tử thành chuỗi rồi so: `[1, 30, 4, 21, 100000].sort()` cho `[1, 100000, 21, 30, 4]` (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/sort). Luôn viết `sort((a, b) => a - b)`.",
      },
      {
        cells: ["Go", "Code rõ; `slices.Sort`, `BinarySearch`", "Không set; heap phải cài 5 method"],
        why: "`container/heap` cần `Len`, `Less`, `Swap`, `Push`, `Pop` (https://pkg.go.dev/container/heap). Set là map giá trị `bool` (https://go.dev/doc/effective_go#maps).",
      },
    ],
  },
  points: [
    {
      t: "**Cách chọn**: vị trí đòi ngôn ngữ nào dùng nó, còn lại dùng ngôn ngữ quen nhất. Chỉ đổi Python khi còn vài tuần.",
      why: "Interviewer chấm tư duy và độ trôi chảy, không chấm lựa chọn ngôn ngữ.",
    },
    "**Backend hay bị hỏi chéo**: chọn Java thì có thể bị hỏi tiếp `HashMap`, GC, thread, nên chọn ngôn ngữ mình nắm sâu nhất.",
    "**Trang ghi nhớ**: tự viết từ trí nhớ cách khởi tạo, thao tác, độ phức tạp, sort nhiều key, đổi min heap sang max heap.",
    {
      t: "**Chi phí ẩn**: `s + c` trong vòng lặp tạo chuỗi mới; slicing `a[1:]` là O(n); `bisect.insort` tìm O(log n) nhưng chèn O(n).",
      why: "Interviewer hay hỏi \"dòng này tốn bao nhiêu?\" đúng ở chỗ ngôn ngữ giấu chi phí (https://docs.python.org/3/library/bisect.html).",
    },
  ],
  sections: [
    {
      title: "8 cấu trúc phải thuộc, theo ngôn ngữ",
      table: {
        head: ["Cần", "Python", "Java", "C++", "JavaScript", "Go"],
        rows: [
          { cells: ["Mảng động", "`list`", "`ArrayList`", "`vector`", "`Array`", "slice `[]T`"], why: "Thêm cuối amortized O(1); chèn đầu hoặc giữa O(n)." },
          { cells: ["Hash map", "`dict`, `defaultdict`, `Counter`", "`HashMap`", "`unordered_map`", "`Map`", "`map[K]V`"], why: "`Counter.most_common(k)` gọn cho bài đếm (https://docs.python.org/3/library/collections.html). Go phân biệt thiếu key bằng `v, ok := m[k]`." },
          ["Hash set", "`set`", "`HashSet`", "`unordered_set`", "`Set`", "`map[T]bool`"],
          { cells: ["Queue / deque", "`collections.deque`", "`ArrayDeque`", "`deque`", "mảng + chỉ số đầu", "slice hoặc `container/list`"], why: "`ArrayDeque` thường nhanh hơn `LinkedList`, không nhận `null` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayDeque.html). JS `shift()` dời mọi phần tử nên BFS giữ chỉ số đầu (https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Array/shift)." },
          ["Stack", "`list` (`append`/`pop`)", "`ArrayDeque` (`push`/`pop`)", "`vector` hoặc `stack`", "`Array` (`push`/`pop`)", "slice, `append` và cắt cuối"],
          { cells: ["Heap", "`heapq` (min)", "`PriorityQueue` (min)", "`priority_queue` (**max**)", "không có trong thư viện chuẩn", "`container/heap` (min, tự cài)"], why: "C++ ngược với phần còn lại, nguồn bug hay gặp nhất ở bài top-k." },
          { cells: ["Sort theo key", "`sorted(xs, key=…)`", "`list.sort(Comparator…)`", "`sort(…, cmp)`", "`sort((a, b) => …)`", "`slices.SortFunc`"], why: "Python dùng tuple `key=lambda p: (-p.score, p.name)`; Java dùng `thenComparing`. `sort()` của JS ổn định từ ES2019." },
          { cells: ["Binary search / có thứ tự", "`bisect` (không có cây có thứ tự)", "`binarySearch`, `TreeMap`", "`lower_bound`, `set`, `map`", "không có trong thư viện chuẩn", "`slices.BinarySearch`, `sort.Search`"], why: "`TreeMap` O(log n), có `floorKey`/`ceilingKey` (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/TreeMap.html). Python cần \"key lớn nhất ≤ x\" có cập nhật thì phải dùng cách khác." },
        ],
      },
    },
  ],
  tips: [
    "Đầu buổi, nói ngôn ngữ mình dùng và hỏi có được không, nhất là ngôn ngữ ít phổ biến.",
    "Dùng hàm thư viện thì nói chi phí: `heapq.nlargest(k, xs)` hợp khi k nhỏ, k = 1 thì dùng `max()` (https://docs.python.org/3/library/heapq.html).",
  ],
  cards: [
    ["`heapq` và C++ `priority_queue` mặc định là heap gì?", "`heapq`: min-heap. `priority_queue`: max-heap; truyền `std::greater` để có min-heap."],
    ["`[1, 30, 4, 21, 100000].sort()` trong JavaScript cho gì?", "`[1, 100000, 21, 30, 4]` vì so dạng chuỗi. Viết `sort((a, b) => a - b)`."],
    ["Vì sao `(lo + hi) / 2` nguy hiểm trong Java?", "`int` 32-bit tràn im lặng khi `lo + hi` lớn; viết `lo + (hi - lo) / 2`."],
  ],
});
