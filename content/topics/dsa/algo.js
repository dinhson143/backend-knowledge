BK.topic({
  id: "algo",
  track: "dsa",
  section: "dsa-algo",
  title: "Pattern thuật toán",
  goal: "Nhận dạng pattern thuật toán từ đề bài",
  needs: ["ds"],
  tldr: {
    t: "Bài mở đầu nhánh thuật toán: đọc **giới hạn n** và **dấu hiệu trong đề** để đoán pattern, rồi học sâu pattern đó ở bài riêng.",
    why: "Mỗi dấu hiệu trỏ tới một tính chất mà kỹ thuật khai thác được: sorted cho phép loại nửa không gian tìm kiếm, subproblem chồng nhau cho phép lưu kết quả một lần. Nhận đúng dạng là đã có nửa lời giải.",
  },
  story: {
    problem: "Không nhận ra dạng bài, ứng viên viết brute force O(2ⁿ) rồi tối ưu vụn vặt.",
    idea: "Nhận ra dấu hiệu (sorted, liên tiếp, k lớn nhất, mọi tổ hợp, đếm số cách) là đã có nửa lời giải.",
    tradeoff: "Đề có thể đánh lừa, như greedy trông đúng mà không chứng minh được, nên vẫn thử phản ví dụ nhỏ.",
  },
  sections: [
    {
      title: "Bốn bước đọc đề",
      intro: "Làm trước khi viết dòng code đầu tiên; bước sau dùng kết quả của bước trước.",
      flow: true,
      points: [
        {
          t: "**Ước độ phức tạp từ n** — Nhân n theo từng độ phức tạp ứng viên để loại cách chắc chắn quá chậm.",
          why: "Với n = 20, 2ⁿ khoảng một triệu phép, backtracking còn chạy được. Với n = 10⁵, n² là 10¹⁰ phép, nên cần O(n log n) hoặc O(n). Xem Big-O.",
        },
        {
          t: "**Tìm dấu hiệu trong đề** — Sorted, đoạn liên tiếp, k lớn nhất, mọi tổ hợp, đếm số cách đều trỏ tới một pattern.",
          why: "Dấu hiệu nằm ở cả input (mảng đã sắp, grid, cây) lẫn câu hỏi (dài nhất, ngắn nhất, có tồn tại không, bao nhiêu cách).",
        },
        {
          t: "**Tìm việc brute force lặp lại** — Viết brute force trước; phần việc nó làm lại nhiều lần cho biết pattern nào bỏ được.",
          why: "Vòng lồng quét lại đoạn đã xét gợi ý sliding window hoặc two pointers. Hàm đệ quy gọi lại cùng tham số gợi ý DP.",
        },
        {
          t: "**Thử phản ví dụ nhỏ** — Trước khi chốt greedy, thử vài input nhỏ xem lựa chọn cục bộ có làm hỏng tối ưu không.",
          why: "Coin Change với mệnh giá `[1, 3, 4]` và tổng 6: greedy chọn 4+1+1 ba đồng, tối ưu là 3+3 hai đồng. Không chứng minh được greedy thì chuyển sang DP.",
        },
      ],
    },
    {
      title: "Dấu hiệu trong đề và bài học sâu",
      table: {
        head: ["Dấu hiệu trong đề", "Pattern", "Học ở bài"],
        rows: [
          {
            cells: ["Mảng đã sắp, tìm cặp hoặc bộ ba thoả tổng", "Two pointers", "Two Pointers"],
            why: "Mảng đã sắp nên biết dịch đầu nào làm tổng tăng hay giảm, mỗi bước loại được một phần tử. Một lượt O(n) thay hai vòng lồng.",
          },
          {
            cells: ["Đoạn con liên tiếp dài nhất hoặc ngắn nhất thoả điều kiện", "Sliding window", "Sliding Window"],
            why: "Cửa sổ chỉ mở rộng bên phải và co bên trái, mỗi phần tử vào ra một lần nên tổng O(n).",
          },
          {
            cells: ["Đếm tần suất, tìm cặp khi chưa sắp, tổng mảng con bằng k", "Hash map, prefix sum", "Array & Hashing"],
            why: "Dict tra O(1) trung bình thay vòng quét lại. Prefix sum biến tổng đoạn thành hiệu hai tổng tiền tố.",
          },
          {
            cells: ["Giá trị nhỏ nhất hoặc lớn nhất thoả điều kiện đơn điệu", "Binary search", "Binary Search trên đáp án"],
            why: "Dữ liệu hay không gian đáp án đơn điệu nên so với điểm giữa là biết đáp án ở nửa nào, O(log n) lần thử.",
          },
          {
            cells: ["Phần tử lớn hơn kế tiếp, ngoặc lồng nhau", "Stack, monotonic stack", "Stack & Monotonic Stack"],
            why: "Mỗi chỉ số được push và pop tối đa một lần, nên next greater chạy O(n).",
          },
          {
            cells: ["k lớn nhất, trộn k list, median luồng số", "Heap", "Heap & Top-K"],
            why: "Chỉ giữ k ứng viên nên O(n log k) thay vì sắp cả mảng.",
          },
          {
            cells: ["Gộp khoảng, số phòng họp tối thiểu", "Sort rồi quét", "Intervals"],
            why: "Sắp theo điểm đầu thì khoảng chồng nhau nằm cạnh nhau, một lượt quét là gộp xong.",
          },
          {
            cells: ["Liệt kê mọi subset, permutation, tổ hợp", "Backtracking", "Backtracking"],
            why: "Có 2ⁿ subset và n! permutation, chỉ in ra đã tốn chừng đó bước, nên độ phức tạp mũ là chấp nhận được.",
          },
          {
            cells: ["Đường ngắn nhất, thứ tự phụ thuộc, nhóm liên thông", "BFS, topo sort, Union-Find", "Graph"],
            why: "BFS thăm hết đỉnh cách k cạnh trước đỉnh cách k+1, nên lần đầu chạm đích là ngắn nhất khi không có trọng số; có trọng số thì dùng Dijkstra. DFS tìm cycle: đồ thị có hướng gặp lại đỉnh còn trên stack đệ quy, vô hướng gặp đỉnh đã thăm mà không phải cha.",
          },
          {
            cells: ["Duyệt cây, kiểm tra BST, tổ tiên chung", "DFS, BFS trên cây", "Tree & BST"],
            why: "Đệ quy trên cây trả kết quả con lên cha, mỗi node thăm một lần nên O(n).",
          },
          {
            cells: ["Tra tiền tố, autocomplete, từ điển từ", "Trie", "Trie"],
            why: "Tra tiền tố độ dài L tốn O(L), không phụ thuộc số từ.",
          },
          {
            cells: ["Đếm số cách, chi phí nhỏ nhất, subproblem chồng nhau", "Dynamic Programming", "Dynamic Programming"],
            why: "Lưu kết quả mỗi state một lần biến mũ thành đa thức: O(số state × số chuyển).",
          },
        ],
      },
    },
    {
      title: "Greedy và cái giá của sort",
      points: [
        {
          t: "**Greedy** chọn tốt nhất cục bộ ở mỗi bước, chỉ đúng khi chứng minh được bằng exchange argument.",
          why: "Thường sort trước, như sắp theo thời gian kết thúc trong bài chọn khoảng không chồng (xem Intervals). Không chứng minh được thì dùng DP. Xem Greedy.",
        },
        {
          t: "**Binary search trên mảng** cần mảng đã sắp, nên chỉ đáng khi tra nhiều lần trên cùng dữ liệu.",
          why: "Sort trước tốn O(n log n), nên một lần tra thì linear search O(n) rẻ hơn. Tra nhiều lần thì chi phí sort được chia ra (https://docs.python.org/3/library/bisect.html). Thuật toán sắp xếp: xem Sorting.",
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
