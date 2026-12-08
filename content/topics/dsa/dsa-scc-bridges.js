BK.topic({
  id: "dsa-scc-bridges",
  track: "dsa",
  section: "dsa-algo",
  title: "SCC, Bridge & Articulation Point",
  goal: "Tìm SCC bằng Kosaraju hoặc Tarjan, tìm bridge và articulation point bằng low-link",
  needs: ["dsa-graphs"],
  tldr: {
    t: "**SCC** (strongly connected component): nhóm đỉnh đi tới nhau hai chiều trên graph có hướng. **Bridge**, **articulation point**: cạnh, đỉnh mà bỏ đi thì graph vô hướng đứt. Cả ba giải bằng DFS O(V + E).",
    why: "Kosaraju chạy DFS hai lần, Tarjan một lần; cả hai O(n + m) theo cp-algorithms (https://cp-algorithms.com/graph/strongly-connected-components.html). Bridge và articulation point dùng chung một DFS ghi `tin` và `low` (https://cp-algorithms.com/graph/bridge-searching.html).",
  },
  story: {
    problem: "Bỏ từng cạnh rồi BFS lại để xem graph còn liên thông không tốn O(E·(V + E)), quá chậm với 10⁵ cạnh.",
    idea: "Một lần DFS ghi hai số mỗi đỉnh: lúc vào, và đỉnh sớm nhất cây con vòng về được.",
    tradeoff: "Code ngắn nhưng dễ sai một dấu `>` hay `>=`, và DFS đệ quy vượt giới hạn stack của Python trên graph sâu.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-scc-bridges-low-link.svg",
      caption: "Một lần DFS trên hai tam giác nối bằng cạnh 1-3 cho low[3] = 3 > tin[1] = 1, nên 1-3 là bridge còn 1 và 3 là articulation point.",
      source: "https://cp-algorithms.com/graph/bridge-searching.html",
    },
  ],
  table: {
    head: ["Câu đề hỏi", "Khái niệm", "Thuật toán"],
    rows: [
      {
        cells: ["Graph có hướng: nhóm nào đi tới nhau hai chiều", "SCC", "Kosaraju hoặc Tarjan, O(V + E)."],
        why: "Quan hệ “đi tới nhau hai chiều” là quan hệ tương đương nên chia đỉnh thành các nhóm rời nhau (https://algs4.cs.princeton.edu/42digraph/). Graph vô hướng không cần SCC: thành phần liên thông thường là đủ.",
      },
      {
        cells: ["Gộp mỗi cycle thành một đỉnh rồi làm DP hoặc topo sort", "Condensation graph", "Tìm SCC rồi nối các SCC theo cạnh gốc."],
        why: "Condensation graph luôn là DAG, cp-algorithms gọi đây là tính chất quan trọng nhất của nó. Nhờ vậy bài có cycle chuyển được thành bài trên DAG, rồi dùng topo sort như ở Graph.",
      },
      {
        cells: ["Graph vô hướng: cạnh nào đứt thì mạng tách đôi", "Bridge", "DFS low-link: `low[to] > tin[v]`."],
        why: "Bridge là cạnh mà bỏ đi thì số thành phần liên thông tăng. Đây là bài LeetCode 1192 Critical Connections in a Network.",
      },
      {
        cells: ["Graph vô hướng: máy nào hỏng thì mạng tách đôi", "Articulation point", "Cùng DFS: `low[to] >= tin[v]`, gốc cần ≥ 2 con."],
        why: "Articulation point (cut vertex) là đỉnh mà bỏ đi cùng các cạnh của nó thì số thành phần liên thông tăng (https://cp-algorithms.com/graph/cutpoints.html).",
      },
    ],
  },
  sections: [
    {
      title: "Low-link: một DFS ra cả bridge và articulation point",
      intro: "Hai số cho mỗi đỉnh: `tin` là thứ tự được thăm, `low` là `tin` nhỏ nhất mà cây con của đỉnh đó chạm tới được.",
      flow: true,
      points: [
        {
          t: "**Vào đỉnh** — Gán `tin[v] = low[v] = timer`, tăng `timer`.",
          why: "`tin` tăng dần theo thứ tự DFS nên tổ tiên trong cây DFS luôn có `tin` nhỏ hơn con cháu.",
        },
        {
          t: "**Gặp đỉnh đã thăm** — Đó là back edge: `low[v] = min(low[v], tin[to])`.",
          why: "DFS trên graph vô hướng không có cross edge: đỉnh đã thăm là tổ tiên, hoặc con cháu đã xong có `tin` lớn hơn nên không làm `low` giảm. Cạnh cha bị bỏ qua theo id cạnh, không theo đỉnh cha.",
        },
        {
          t: "**Rời đỉnh con** — Đẩy `low` lên cha: `low[v] = min(low[v], low[to])`.",
          why: "Cây con của `to` vòng về được đâu thì cây con của `v` cũng vòng về được đó, vì `to` nằm trong cây con của `v`.",
        },
        {
          t: "**So `low[to]` với `tin[v]`** — Lớn hơn hẳn thì `(v, to)` là bridge; lớn hơn hoặc bằng thì `v` là articulation point.",
          why: "`low[to] > tin[v]` nghĩa là cây con của `to` không có đường nào về `v` hay tổ tiên, nên cắt cạnh là tách. `low[to] == tin[v]` nghĩa là cây con chỉ vòng về đúng `v`: cạnh không phải bridge, nhưng bỏ `v` vẫn tách cây con đó.",
        },
        {
          t: "**Xét riêng gốc DFS** — Gốc là articulation point khi và chỉ khi nó có từ hai con trong cây DFS.",
          why: "Gốc không có tổ tiên nên luật `low[to] >= tin[v]` luôn đúng với gốc và báo sai. Hai con trong cây DFS nghĩa là không có cạnh nào nối hai cây con, nên bỏ gốc thì chúng tách nhau.",
        },
      ],
    },
    {
      title: "Template: bridge và articulation point (DFS lặp)",
      code: {
        lang: "python",
        lines: [
          ["def bridges_and_cuts(n, edges):", "Graph vô hướng, đỉnh 0..n-1, có thể không liên thông, có cạnh song song."],
          "    graph = [[] for _ in range(n)]",
          "    for i, (a, b) in enumerate(edges):",
          ["        graph[a].append((b, i)); graph[b].append((a, i))", "Lưu id cạnh để bỏ qua đúng cạnh vừa đi xuống."],
          "    tin, low, timer = [-1] * n, [0] * n, 0",
          "    bridges, cuts = [], set()",
          "    for root in range(n):",
          "        if tin[root] != -1: continue",
          "        tin[root] = low[root] = timer; timer += 1",
          "        children = 0",
          ["        stack = [(root, -1, iter(graph[root]))]", "Stack tường minh thay đệ quy: mỗi phần tử là (đỉnh, id cạnh cha, iterator kề)."],
          "        while stack:",
          "            v, parent_edge, it = stack[-1]",
          "            for to, eid in it:",
          "                if eid == parent_edge: continue",
          "                if tin[to] == -1:",
          "                    tin[to] = low[to] = timer; timer += 1",
          "                    stack.append((to, eid, iter(graph[to])))",
          ["                    break", "Đi xuống con; lần sau quay lại `v`, iterator chạy tiếp từ cạnh kế."],
          ["                low[v] = min(low[v], tin[to])", "Back edge."],
          ["            else:", "Hết cạnh kề: rời `v`, cập nhật cha."],
          "                stack.pop()",
          "                if not stack: continue",
          "                p = stack[-1][0]",
          "                low[p] = min(low[p], low[v])",
          "                if low[v] > tin[p]: bridges.append(edges[parent_edge])",
          "                if p == root: children += 1",
          "                elif low[v] >= tin[p]: cuts.add(p)",
          ["        if children > 1: cuts.add(root)", "Luật riêng cho gốc."],
          "    return bridges, cuts",
        ],
      },
    },
    {
      title: "SCC: Kosaraju hay Tarjan",
      intro: "Cả hai O(V + E); chọn theo cái bạn viết đúng nhanh hơn trong buổi phỏng vấn.",
      table: {
        head: ["", "Kosaraju", "Tarjan"],
        rows: [
          {
            cells: ["Số lần DFS", "Hai: trên G, rồi trên graph đảo chiều G^T.", "Một, kèm một stack đỉnh."],
            why: "cp-algorithms: lượt một ghi thứ tự rời đỉnh trên G; lượt hai DFS trên G^T theo thứ tự rời giảm dần, mỗi lần DFS là một SCC. algs4 làm đối xứng: thứ tự từ G^R, DFS trên G.",
          },
          {
            cells: ["Ý tưởng", "Đỉnh rời muộn nhất thuộc SCC nguồn; đảo chiều để DFS không tràn.", "Đỉnh có `low == tin` là gốc một SCC; pop stack tới nó."],
            why: "Tarjan dùng cùng ý low-link như bridge, nhưng chỉ tính `low` qua đỉnh chưa được gán SCC, tức đỉnh còn trong stack. Gặp gốc thì pop tới chính nó; cp-algorithms ghi Tarjan đề xuất năm 1972.",
          },
          ["Bộ nhớ thêm", "Graph đảo chiều, cỡ E.", "Stack đỉnh và cờ “đang trong stack”, cỡ V."],
          ["Dễ sai ở", "Quên đảo chiều, hoặc lượt hai duyệt sai thứ tự.", "Dùng `tin[to]` của đỉnh đã ra khỏi stack."],
        ],
      },
    },
    {
      title: "Template: SCC bằng Kosaraju (DFS lặp)",
      code: {
        lang: "python",
        lines: [
          ["def scc(n, edges):", "Graph có hướng; trả `comp[v]` là số thứ tự SCC của `v`."],
          "    graph = [[] for _ in range(n)]",
          "    rgraph = [[] for _ in range(n)]",
          "    for a, b in edges:",
          ["        graph[a].append(b); rgraph[b].append(a)", "Dựng luôn graph đảo chiều cho lượt hai."],
          "    seen, order = [False] * n, []",
          "    for s in range(n):",
          "        if seen[s]: continue",
          "        seen[s] = True",
          "        stack = [(s, iter(graph[s]))]",
          "        while stack:",
          "            v, it = stack[-1]",
          "            for to in it:",
          "                if not seen[to]:",
          "                    seen[to] = True",
          "                    stack.append((to, iter(graph[to])))",
          "                    break",
          "            else:",
          ["                stack.pop(); order.append(v)", "Ghi đỉnh lúc **rời**, không phải lúc vào."],
          "    comp, c = [-1] * n, 0",
          ["    for s in reversed(order):", "Rời muộn nhất trước."],
          "        if comp[s] != -1: continue",
          "        comp[s] = c",
          "        stack = [s]",
          "        while stack:",
          "            v = stack.pop()",
          ["            for to in rgraph[v]:", "Trên G^T, DFS từ `s` chỉ chạm đỉnh cùng SCC hoặc SCC đã gán."],
          "                if comp[to] == -1:",
          "                    comp[to] = c; stack.append(to)",
          "        c += 1",
          ["    return comp", "SCC số 0 không có cạnh nào từ SCC khác đi vào: số SCC tăng theo thứ tự topo của condensation."],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**1192. Critical Connections in a Network** (https://leetcode.com/problems/critical-connections-in-a-network/): liệt kê bridge.",
        "**1568. Minimum Number of Days to Disconnect Island** (https://leetcode.com/problems/minimum-number-of-days-to-disconnect-island/): tìm articulation point trên grid.",
        "**2360. Longest Cycle in a Graph** (https://leetcode.com/problems/longest-cycle-in-a-graph/): mỗi đỉnh có tối đa một cạnh ra, nên SCC từ hai đỉnh trở lên chính là một cycle.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        {
          t: "**Bỏ qua cạnh cha theo đỉnh** thay vì theo id cạnh: cạnh song song với cạnh cha bị báo nhầm là bridge.",
          why: "cp-algorithms dùng cờ `parent_skipped` để chỉ bỏ qua đúng một cạnh cây; cạnh song song thứ hai được xử lý như back edge, nên cạnh cha không còn là bridge (https://cp-algorithms.com/graph/bridge-searching.html).",
        },
        {
          t: "**Đổi dấu hai luật** — Bridge cần `>`, articulation point cần `>=`; lệch nhau đúng một dấu bằng.",
          why: "Tam giác 0-1-2: mọi `low` bằng 0. Với gốc 0, không cạnh nào thoả `low[to] > tin[v]` nên không có bridge; viết `>=` sẽ báo nhầm cạnh 0-1 là bridge.",
        },
        {
          t: "**Quên luật riêng cho gốc DFS** nên mọi gốc có con đều bị báo là articulation point.",
        },
        {
          t: "**DFS đệ quy trên graph sâu**: một đường thẳng 10⁵ đỉnh vượt giới hạn đệ quy của Python.",
          why: "`sys.getrecursionlimit()` trả độ sâu tối đa của stack interpreter (https://docs.python.org/3/library/sys.html#sys.getrecursionlimit); CPython 3.14 mặc định trả 1000. Hai template trên dùng stack và iterator nên không phụ thuộc giới hạn này.",
        },
      ],
    },
  ],
  tips: [
    "Nói trước graph có hướng hay vô hướng: có hướng thì nghĩ SCC, vô hướng thì nghĩ bridge và articulation point.",
  ],
  cards: [
    ["Khi nào cạnh cây (v, to) là bridge?", "Khi `low[to] > tin[v]`: cây con của `to` không có back edge nào về `v` hay tổ tiên của `v`."],
    ["Vì sao gốc DFS cần luật riêng?", "Gốc không có tổ tiên nên luật `low >= tin` luôn đúng; gốc chỉ là articulation point khi có từ hai con trong cây DFS."],
    ["Condensation graph có tính chất gì?", "Luôn là DAG, nên bài có cycle chuyển thành bài trên DAG và giải bằng topo sort hoặc DP."],
  ],
});
