BK.topic({
  id: "dsa-trees",
  track: "dsa",
  section: "dsa-ds",
  title: "Tree & BST",
  goal: "Duyệt cây DFS/BFS, kiểm tra BST và tìm LCA",
  needs: ["dsa-recursion"],
  tldr: {
    t: "Hai khuôn: **DFS đệ quy** ghép đáp án hai cây con, hoặc **BFS theo tầng**. BST: inorder ra dãy tăng, mỗi bước một nhánh. O(n) thời gian, O(h) bộ nhớ.",
    why: "Cây con cũng là cây, nên ghép được từ lời giải hai cây con. h là log n nếu cây cân bằng, n nếu lệch.",
  },
  story: {
    problem: "Kiểm BST chỉ so với con trực tiếp sai với `5 → (3 → _, 6), 8`: 6 nằm bên trái 5.",
    idea: "Hỏi: gì truyền xuống từ cha, gì trả lên từ con; BST truyền xuống khoảng `(lo, hi)`.",
    tradeoff: "Đệ quy ngắn, nhưng cây lệch vài nghìn tầng vượt giới hạn đệ quy Python; viết lặp thì dài hơn.",
  },
  table: {
    head: ["Dấu hiệu trong đề", "Nghĩ tới", "Ví dụ"],
    rows: [
      { cells: ["Chiều cao, đường kính, cân bằng không", "DFS postorder: tính con rồi ghép", "Maximum Depth, Diameter"], why: "Node cần đáp án của cả hai con trước, nên xử lý sau khi đệ quy." },
      { cells: ["\"Theo từng tầng\", node gần gốc nhất", "BFS, xử lý theo `len(q)`", "Level Order, Right Side View"], why: "Chụp `len(q)` đầu mỗi vòng là biết tầng có bao nhiêu node." },
      { cells: ["BST + \"nhỏ thứ k\", \"liền kề\"", "Inorder (trái → node → phải)", "Kth Smallest, Validate BST"], why: "Inorder trên BST ra key tăng dần, như duyệt mảng đã sắp." },
      { cells: ["BST + tìm/chèn/xoá key", "Đi một nhánh theo so sánh", "Search, Insert into BST"], why: "So với node là biết key bên nào, nên tốn O(h)." },
      { cells: ["Tổ tiên chung của hai node", "DFS trả lên \"đã thấy gì\"", "Lowest Common Ancestor"], why: "Node đầu tiên mà cả hai cây con báo đã thấy (hoặc chính nó là đích) là LCA." },
    ],
  },
  sections: [
    {
      title: "Template: DFS đệ quy (chiều cao)",
      code: {
        lang: "python",
        lines: [
          ["def max_depth(node):", "Hàm trả lời câu hỏi cho cây có gốc `node`."],
          ["    if node is None:", "Base case: cây rỗng. Thiếu dòng này là `AttributeError` ở lá."],
          ["        return 0", "Chiều cao cây rỗng là 0."],
          ["    return 1 + max(max_depth(node.left), max_depth(node.right))", "Ghép đáp án hai cây con. Đổi phép ghép là ra bài khác: tổng, đếm, cân bằng."],
        ],
      },
    },
    {
      title: "Template: BFS theo tầng",
      code: {
        lang: "python",
        lines: [
          ["from collections import deque", "`deque.popleft()` O(1); `list.pop(0)` là O(n) (https://docs.python.org/3/library/collections.html#collections.deque)."],
          "def level_order(root):",
          ["    out, q = [], deque([root]) if root else deque()", "Cây rỗng thì không có tầng nào."],
          ["    while q:", "Mỗi vòng `while` xử lý trọn một tầng."],
          "        level = []",
          ["        for _ in range(len(q)):", "Chụp số node của tầng hiện tại trước khi thêm con vào queue."],
          "            node = q.popleft()",
          "            level.append(node.val)",
          "            if node.left: q.append(node.left)",
          ["            if node.right: q.append(node.right)", "Con được xếp sau mọi node còn lại của tầng này."],
          "        out.append(level)",
          "    return out",
        ],
      },
    },
    {
      title: "Template: kiểm tra BST bằng khoảng (lo, hi)",
      code: {
        lang: "python",
        lines: [
          ["def is_bst(node, lo=float(\"-inf\"), hi=float(\"inf\")):", "Truyền xuống khoảng mà mọi key trong cây con này phải nằm trong."],
          "    if node is None: return True",
          ["    if not (lo < node.val < hi): return False", "So với cả tổ tiên, không chỉ với cha. Dùng `<` chặt nếu đề cấm key trùng."],
          ["    return is_bst(node.left, lo, node.val) and is_bst(node.right, node.val, hi)", "Đi trái thì cận trên thành `node.val`; đi phải thì cận dưới thành `node.val`."],
        ],
      },
    },
    {
      title: "Template: LCA của binary tree",
      code: {
        lang: "python",
        lines: [
          "def lca(node, p, q):",
          ["    if node is None or node is p or node is q:", "Gặp một trong hai đích thì trả nó lên; so bằng `is` (cùng node), không bằng giá trị."],
          "        return node",
          "    left, right = lca(node.left, p, q), lca(node.right, p, q)",
          ["    if left and right: return node", "p và q nằm ở hai phía: node này là tổ tiên chung thấp nhất."],
          ["    return left or right", "Cả hai cùng một phía (hoặc chưa thấy): đẩy kết quả của phía đó lên."],
        ],
      },
    },
    {
      title: "Template: inorder lặp (nhỏ thứ k trong BST)",
      code: {
        lang: "python",
        lines: [
          "def kth_smallest(root, k):",
          ["    stack, node = [], root", "Stack tường minh thay đệ quy: không đụng giới hạn đệ quy."],
          "    while stack or node:",
          ["        while node:", "Đi hết về bên trái, đẩy từng node lên stack."],
          "            stack.append(node); node = node.left",
          ["        node = stack.pop()", "Node nhỏ nhất chưa thăm."],
          "        k -= 1",
          ["        if k == 0: return node.val", "Dừng sớm: O(h + k) thay vì O(n)."],
          ["        node = node.right", "Sau node là cây con phải của nó."],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**104. Maximum Depth of Binary Tree** (https://leetcode.com/problems/maximum-depth-of-binary-tree/): DFS postorder cơ bản nhất.",
        "**102. Binary Tree Level Order Traversal** (https://leetcode.com/problems/binary-tree-level-order-traversal/): BFS theo tầng.",
        "**98. Validate Binary Search Tree** (https://leetcode.com/problems/validate-binary-search-tree/): truyền `(lo, hi)` xuống.",
        "**230. Kth Smallest Element in a BST** (https://leetcode.com/problems/kth-smallest-element-in-a-bst/): inorder dừng sớm.",
        "**236. Lowest Common Ancestor of a Binary Tree** (https://leetcode.com/problems/lowest-common-ancestor-of-a-binary-tree/): DFS trả lên \"đã thấy\".",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        { t: "**Kiểm BST chỉ so với con**: cách này sót ràng buộc mà tổ tiên đặt lên cả cây con.", why: "Ví dụ gốc 5 có con trái 3, và 3 có con phải 6: so với cha 3 thì 6 hợp lệ, nhưng 6 nằm bên trái gốc 5 nên vi phạm BST. Hãy truyền khoảng `(lo, hi)` xuống, hoặc kiểm inorder tăng dần." },
        { t: "**Đệ quy sâu trên cây lệch**: 10⁵ node xếp thành đường thì ném `RecursionError`.", why: "Giới hạn mặc định thường là 1000 (https://docs.python.org/3/library/sys.html#sys.getrecursionlimit). Cây có thể sâu thì viết lặp với stack." },
        "**Quên base case `None`**: kiểm `None` ở đầu hàm thay vì kiểm từng con trước khi gọi.",
        "**Nhầm bộ nhớ**: DFS tốn O(h) stack; BFS tốn bằng tầng rộng nhất, tới khoảng n/2 ở tầng lá cây đầy đủ.",
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/dsa-trees-bfs-vs-dfs.svg",
      caption: "BFS thăm theo tầng nhờ queue và tốn bộ nhớ bằng một tầng; DFS đi sâu nhánh trái trước, ghép đáp án khi node xong, stack sâu bằng chiều cao.",
    },
  ],
  tips: [
    "Trước khi code, nói \"mỗi lời gọi trả về gì\" và \"cần truyền xuống gì\"; hai câu đó xác định gần hết lời giải.",
    {
      t: "Hỏi đề: cây có cân bằng không, key có trùng không, có con trỏ cha không.",
      why: "Chúng đổi O(log n) thành O(n), `<` thành `<=`; có con trỏ cha thì LCA thành bài giao hai danh sách liên kết.",
    },
  ],
  cards: [
    ["Độ phức tạp DFS trên binary tree?", "Thời gian O(n); bộ nhớ O(h): log n nếu cân bằng, n nếu lệch."],
    ["Khi nào chọn BFS thay DFS trên cây?", "Đề nói \"theo tầng\" hoặc cần node gần gốc nhất (Min Depth): BFS dừng ở tầng đầu gặp đích."],
    ["LCA: khi nào node hiện tại là đáp án?", "Khi cả cây con trái và phải đều trả về khác `None`, hoặc chính node là p hay q."],
  ],
});
