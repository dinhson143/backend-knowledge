BK.topic({
  id: "ds",
  track: "dsa",
  section: "dsa-ds",
  title: "Cấu trúc dữ liệu",
  goal: "Chọn cấu trúc dữ liệu theo thao tác cần nhanh",
  needs: ["bigo"],
  tldr: {
    t: "**Hash table** cho tra cứu O(1), **heap** cho top-K, deque cho queue/stack/sliding window, graph/tree cho quan hệ.",
    why: "Mỗi cấu trúc tối ưu cho một tập thao tác. Chọn đúng thì thao tác chính rẻ và độ phức tạp tổng giảm theo.",
  },
  story: {
    problem: "Kiểm tra “đã gặp chưa” bằng `list` biến bài thành O(n²); `list.pop(0)` cho BFS 10⁵ node thì TLE.",
    idea: "Chọn cấu trúc theo thao tác cần nhanh nhất trong bài.",
    tradeoff: "Nhanh chỗ này thì chậm chỗ khác: hash map không giữ thứ tự, heap tìm phần tử bất kỳ mất O(n).",
  },
  table: {
    head: ["Cấu trúc", "Python", "Thao tác chính", "Dùng cho"],
    rows: [
      {
        cells: ["Array (dynamic)", "`list`", "index O(1), append O(1)*, insert giữa O(n)", "Hầu hết bài"],
        why: "Append O(1) amortized: đầy thì Python cấp mảng lớn hơn khoảng 1,125 lần rồi copy. Insert giữa phải dịch phần tử phía sau.",
      },
      {
        cells: ["Hash map / set", "`dict()` / `set()`", "get/put/contains O(1) trung bình", "Two sum, đếm tần suất, dedupe"],
        why: "Hash biến key thành index bucket. Nhiều key va chạm thì phải dò, worst case O(n).",
      },
      {
        cells: ["Stack (LIFO)", "`list` / `deque`", "push/pop O(1)", "Ngoặc hợp lệ, monotonic stack, DFS"],
        why: "LIFO khớp cấu trúc lồng nhau: ngoặc mở gần nhất phải đóng trước.",
      },
      {
        cells: ["Queue (FIFO)", "`collections.deque`", "append/popleft O(1)", "BFS, sliding window"],
        why: "`deque` là linked list các block, thêm bớt hai đầu chỉ chỉnh con trỏ.",
      },
      {
        cells: ["Heap", "`heapq` (min-heap)", "push/pop O(log n), peek O(1)", "Top-K, merge K list, Dijkstra"],
        why: "Min luôn ở `heap[0]`. Top-K giữ heap kích thước K nên tốn O(n log K).",
      },
      {
        cells: ["Linked list", "Node tự định nghĩa", "chèn/xoá O(1) khi có node", "LRU cache, reverse, fast/slow pointer"],
        why: "Chèn/xoá chỉ đổi 2 con trỏ, nhưng tìm node vẫn O(n). LRU cache ghép doubly linked list với hash map.",
      },
      {
        cells: ["Binary tree", "Node tự định nghĩa", "duyệt O(n), BST cân bằng O(log n)", "DFS/BFS trên cây"],
        why: "Cây lệch thành chuỗi thì cao n, tìm thành O(n).",
      },
      {
        cells: ["Graph", "`dict[node] → list`", "BFS/DFS O(V+E)", "Đường đi, components, topo sort"],
        why: "Adjacency list chỉ lưu cạnh thật, nên tiết kiệm hơn ma trận V×V khi graph thưa.",
      },
    ],
  },
  points: [
    {
      t: "**Array thường** (C, Java `int[]`) lưu giá trị thô trong các ô nhớ liền kề.",
      why: "CPU nạp cả cache line nhiều phần tử nên duyệt rất nhanh. Đổi lại phần tử phải cùng kiểu, cùng kích thước.",
    },
    {
      t: "**Python list** là mảng liền kề các con trỏ 8 byte tới object nằm nơi khác.",
      why: "Con trỏ cùng kích thước nên vẫn index O(1). Mỗi lần truy cập phải nhảy thêm một bước, kém thân thiện cache.",
    },
    {
      t: "**Linked list** truy cập phần tử thứ k mất O(n).",
      why: "Mỗi Node có Data và Next, nên phải đi theo `next` từ đầu k bước. Đổi lại chèn/xoá tại node đã có chỉ đổi con trỏ.",
    },
    {
      t: "+ `heapq` là min-heap; muốn max-heap thì đẩy `-x`, hoặc dùng `heappush_max` từ 3.14.",
      why: "Trước Python 3.14 `heapq` chỉ có min-heap nên phải đổi dấu khi push và pop. Từ 3.14 có `heappush_max` và `heappop_max` (https://docs.python.org/3/library/heapq.html).",
    },
    {
      t: "+ Dùng `deque.popleft()` làm queue, không dùng `list.pop(0)`.",
      why: "`list.pop(0)` dịch n−1 phần tử nên BFS thành O(n²), còn `popleft()` là O(1).",
    },
  ],
  diagrams: [
    {
      src: "content/svg/ds-heap-array.svg",
      caption: "Min-heap lưu trong mảng: con của ô i ở 2i+1 và 2i+2, min luôn ở heap[0].",
      source: "https://docs.python.org/3/library/heapq.html",
    },
  ],
  cards: [
    ["Python list lưu phần tử thế nào trong bộ nhớ?", "Mảng liền kề các con trỏ tới object thật nằm rải rác trong heap memory."],
    ["Làm max-heap với heapq?", "Python ≤ 3.13: push `-x`, đổi dấu khi pop. Từ 3.14: `heappush_max`, `heappop_max` (https://docs.python.org/3/library/heapq.html)."],
    ["Vì sao dùng deque cho BFS thay vì list?", "`deque.popleft()` O(1); `list.pop(0)` O(n) do dịch toàn bộ phần tử."],
  ],
});
