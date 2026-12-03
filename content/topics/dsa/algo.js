BK.topic({
  id: "algo",
  track: "dsa",
  section: "dsa-algo",
  title: "Pattern thuật toán",
  goal: "Nhận dạng pattern thuật toán từ đề bài",
  needs: ["ds"],
  tldr: {
    t: "Đọc dấu hiệu đề: **sorted** thì binary search hoặc two pointers; ngắn nhất không trọng số thì BFS; mọi tổ hợp thì backtracking; **subproblem chồng nhau** thì DP.",
    why: "Mỗi dấu hiệu trỏ tới một tính chất mà kỹ thuật khai thác được. Ví dụ sorted cho phép loại nửa không gian tìm kiếm.",
  },
  story: {
    problem: "Không nhận ra dạng bài, ứng viên viết brute force O(2ⁿ) rồi tối ưu vụn vặt.",
    idea: "Nhận ra dấu hiệu (sorted, shortest, all combinations, count ways) là đã có nửa lời giải.",
    tradeoff: "Đề có thể đánh lừa, như greedy trông đúng mà không chứng minh được, nên vẫn thử phản ví dụ nhỏ.",
  },
  table: {
    head: ["Thuật toán", "Nhận dạng đề", "Độ phức tạp điển hình"],
    rows: [
      {
        cells: ["Binary search", "Mảng sorted; “nhỏ nhất thoả điều kiện”", "O(log n)"],
        why: "Dữ liệu đơn điệu nên so với phần tử giữa là biết đáp án ở nửa nào.",
      },
      {
        cells: ["BFS", "Ngắn nhất không trọng số, duyệt theo tầng", "O(V+E)"],
        why: "BFS thăm hết đỉnh cách k cạnh trước đỉnh cách k+1, nên lần đầu chạm đích là ngắn nhất. Có trọng số thì dùng Dijkstra.",
      },
      {
        cells: ["DFS / Recursion", "Duyệt cây/graph, connected components, cycle", "O(V+E)"],
        why: "Đồ thị có hướng: gặp lại đỉnh còn trên stack đệ quy là có cycle. Vô hướng: gặp đỉnh đã thăm mà không phải cha.",
      },
      {
        cells: ["Backtracking", "Liệt kê mọi subset / permutation", "Mũ (2ⁿ, n!)"],
        why: "Có 2ⁿ subset và n! permutation, chỉ in ra đã tốn chừng đó bước.",
      },
      {
        cells: ["Greedy", "Tốt nhất cục bộ, chứng minh được", "Thường O(n log n)"],
        why: "Phải chứng minh bằng exchange argument. Thường sort trước, như theo thời gian kết thúc.",
      },
      {
        cells: ["Dynamic Programming", "Đếm cách / tối ưu, subproblem chồng nhau", "O(số state × chuyển)"],
        why: "Lưu kết quả mỗi state một lần biến mũ thành đa thức.",
      },
    ],
  },
  sections: [
    {
      title: "Sắp xếp, tìm kiếm và pattern giảm O(n²)",
      points: [
        "**Sort** (merge, quick, counting, độ ổn định) được giảng ở topic Sorting. Xem Sorting.",
        {
          t: "**Binary search** cần mảng đã sort, nên chỉ đáng khi tra nhiều lần trên cùng dữ liệu.",
          why: "Sort trước tốn O(n log n), nên một lần tra thì linear search O(n) rẻ hơn. Tra nhiều lần thì chi phí sort được chia ra (https://docs.python.org/3/library/bisect.html).",
        },
        {
          t: "**Pattern giảm O(n²)** gồm Two pointers, Sliding window, Prefix sum, Monotonic stack, Topological sort, Union-Find.",
          why: "Chúng biến O(n²) thành O(n) bằng cách tái dùng việc đã làm. Topo sort và Union-Find giải bài phụ thuộc và nhóm liên thông.",
        },
      ],
    },
  ],
  cards: [
    ["BFS vs DFS: khi nào chọn BFS?", "Đường ngắn nhất không trọng số hoặc xử lý theo tầng. DFS hợp duyệt toàn bộ, cycle, backtracking."],
    ["Dấu hiệu bài dùng Dynamic Programming?", "Hỏi số cách hoặc giá trị tối ưu, có optimal substructure và subproblem chồng nhau."],
    ["Greedy hay DP: chọn thế nào?", "Greedy khi chứng minh được lựa chọn cục bộ không phá tối ưu (exchange argument); không chứng minh được, như Coin Change `[1, 3, 4]`, thì dùng DP."],
  ],
});
