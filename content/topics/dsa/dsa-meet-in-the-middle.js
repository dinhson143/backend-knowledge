BK.topic({
  id: "dsa-meet-in-the-middle",
  track: "dsa",
  section: "dsa-algo",
  title: "Meet in the Middle",
  goal: "Chia đôi input, liệt kê từng nửa rồi ghép bằng sort và binary search khi n khoảng 40",
  needs: ["dsa-backtracking", "dsa-binary-search-answer"],
  tldr: {
    t: "**Meet in the middle**: chia n phần tử làm hai nửa, liệt kê mọi tập con của từng nửa, sort một nửa rồi binary search phần bù. Giảm **O(2ⁿ)** xuống **O(n·2^(n/2))**.",
    why: "USACO Guide định nghĩa kỹ thuật là tính lời giải ngây thơ trên hai nửa, ghép bằng binary search, độ phức tạp O(N·2^(N/2)) (https://usaco.guide/gold/meet-in-the-middle). Với n = 40, mỗi nửa có 2²⁰ = 1.048.576 tổng, trong khi 2⁴⁰ vượt 10¹².",
  },
  story: {
    problem: "Đề cho n ≤ 40 và hỏi về tập con: 2⁴⁰ tập con quá nhiều, còn DP theo tổng chết vì mỗi phần tử tới 10⁹.",
    idea: "Mỗi tập con là một tập con nửa trái ghép một tập con nửa phải; chỉ cần tìm nửa phải hợp với từng nửa trái.",
    tradeoff: "Phải giữ 2^(n/2) tổng trong bộ nhớ, và chỉ dùng được khi phép ghép hai nửa tra nhanh được.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-meet-in-the-middle-count.svg",
      caption: "Chia [2, 4, 1, 2] làm hai nửa, liệt kê 4 tổng mỗi nửa rồi tra 5 − s trong nửa phải đã sort, tìm được 2 tập con có tổng 5.",
      source: "https://usaco.guide/gold/meet-in-the-middle",
    },
  ],
  table: {
    head: ["Dấu hiệu trong đề", "Vì sao không dùng cách khác", "Ghép hai nửa bằng"],
    rows: [
      {
        cells: ["n ≤ 40, đếm tập con có tổng đúng x", "Tổng phần tử tới 10⁹ nên không có bảng DP theo tổng", "Sort nửa phải, đếm phần bù bằng hai lần bisect"],
        why: "CSES 1628 cho 1 ≤ n ≤ 40, x và mỗi phần tử tới 10⁹ (https://cses.fi/problemset/task/1628). Đếm phần bằng `x − s` là `bisect_right − bisect_left` trên mảng đã sort.",
      },
      {
        cells: ["n ≤ 40, tổng tập con gần giá trị đích nhất", "Phần tử có thể âm, đích lớn; DP theo tổng không khả thi", "Sort nửa phải, xét phần tử ngay trước và ngay sau điểm chèn"],
        why: "Tổng gần `goal − s` nhất trên mảng đã sort chỉ có thể là hai phần tử kề điểm chèn của `bisect_left`. Đây là dạng LeetCode 1755.",
      },
    ],
  },
  sections: [
    {
      title: "Bốn bước",
      flow: true,
      points: [
        {
          t: "**Chia đôi** — Tách mảng thành `nums[:n//2]` và `nums[n//2:]`.",
          why: "Chia đều để hai nửa cùng cỡ 2^(n/2). Chia lệch thì nửa lớn hơn quyết định chi phí: với n = 40, chia 24/16 thì nửa lớn có 2²⁴ tổng, gấp 16 lần 2²⁰.",
        },
        {
          t: "**Liệt kê tổng mỗi nửa** — Sinh 2^(n/2) tổng tập con bằng cách nhân đôi danh sách theo từng phần tử.",
          why: "Mỗi phần tử mới cho mỗi tổng cũ hai lựa chọn: giữ nguyên hoặc cộng thêm. Cách nhân đôi không cần đệ quy và tổng số bước là 2^(n/2), như cây chọn của Backtracking.",
        },
        {
          t: "**Sort một nửa** — Sort danh sách tổng của nửa phải.",
          why: "Sort 2^(n/2) số tốn O(2^(n/2)·n/2), cùng bậc với bước tra kế tiếp; cộng lại ra O(n·2^(n/2)).",
        },
        {
          t: "**Tra phần bù** — Với mỗi tổng `s` nửa trái, binary search `goal − s` trong nửa phải.",
          why: "2^(n/2) lần tra, mỗi lần O(log 2^(n/2)) = O(n/2). Có thể thay binary search bằng hai con trỏ khi cả hai nửa đã sort, cùng độ phức tạp.",
        },
      ],
    },
    {
      title: "Template: tổng gần nhất và đếm tập con, so với brute force",
      code: {
        lang: "python",
        lines: [
          "from bisect import bisect_left, bisect_right",
          "from itertools import combinations",
          "import random",
          "",
          ["def subset_sums(arr):", "Mọi tổng tập con, gồm tập rỗng: 2^len(arr) số."],
          "    sums = [0]",
          "    for x in arr:",
          ["        sums += [s + x for s in sums]", "Mỗi tổng cũ: không lấy hoặc lấy `x`."],
          "    return sums",
          "",
          ["def min_abs_difference(nums, goal):", "LeetCode 1755: min |tổng tập con − goal|."],
          "    half = len(nums) // 2",
          "    left = subset_sums(nums[:half])",
          "    right = sorted(subset_sums(nums[half:]))",
          ["    best = abs(goal)", "Tập rỗng có tổng 0."],
          "    for s in left:",
          "        k = bisect_left(right, goal - s)",
          ["        if k < len(right):", "Phần tử nhỏ nhất ≥ goal − s."],
          "            best = min(best, abs(s + right[k] - goal))",
          ["        if k > 0:", "Phần tử lớn nhất < goal − s."],
          "            best = min(best, abs(s + right[k - 1] - goal))",
          "    return best",
          "",
          ["def count_subsets(nums, x):", "CSES 1628: số tập con có tổng đúng x."],
          "    half = len(nums) // 2",
          "    right = sorted(subset_sums(nums[half:]))",
          "    return sum(bisect_right(right, x - s) - bisect_left(right, x - s) for s in subset_sums(nums[:half]))",
          "",
          ["def all_sums(nums):", "Brute force: liệt kê đủ 2ⁿ tập con."],
          "    return [sum(c) for r in range(len(nums) + 1) for c in combinations(nums, r)]",
          "",
          "assert min_abs_difference([5, -7, 3, 5], 6) == 0",
          "assert min_abs_difference([7, -9, 15, -2], -5) == 1",
          ["assert min_abs_difference([1, 2, 3], -7) == 7", "Mọi phần tử dương, đích âm: tập rỗng là tốt nhất."],
          "assert count_subsets([2, 4, 1, 2], 5) == 2",
          "random.seed(5)",
          "for _ in range(1500):",
          "    nums = [random.randint(-30, 30) for _ in range(random.randint(1, 12))]",
          "    goal = random.randint(-100, 100)",
          "    sums = all_sums(nums)",
          "    assert min_abs_difference(nums, goal) == min(abs(s - goal) for s in sums)",
          "    assert count_subsets(nums, goal) == sums.count(goal)",
        ],
      },
    },
    {
      title: "Bài tiêu biểu",
      points: [
        "**CSES 1628. Meet in the Middle** (https://cses.fi/problemset/task/1628): đếm tập con có tổng x, n ≤ 40.",
        "**1755. Closest Subsequence Sum** (https://leetcode.com/problems/closest-subsequence-sum/): tổng tập con gần đích nhất.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        {
          t: "**Chỉ xét điểm chèn `k`**: bỏ sót tổng nhỏ hơn đích mà gần hơn.",
          why: "`bisect_left` trả phần tử đầu tiên ≥ giá trị cần tìm. Tổng gần nhất có thể là phần tử ngay trước đó, nên phải xét cả `k` và `k − 1`.",
        },
        {
          t: "**Quên tập rỗng** ở một nửa hoặc ở kết quả.",
          why: "Tổng 0 của nửa trái nghĩa là lời giải chỉ lấy phần tử nửa phải. Bỏ nó thì sót mọi lời giải nằm gọn trong một nửa.",
        },
        {
          t: "**Dùng set thay list khi đếm**: các tập con có cùng tổng chỉ được đếm một lần.",
          why: "Hai tập con khác nhau có thể cùng tổng, như `[2, 1, 2]` theo hai cách chọn số 2. Bài đếm cần giữ trùng lặp; bài tổng gần nhất thì bỏ trùng được.",
        },
      ],
    },
  ],
  tips: [
    "Thấy n ≤ 40 và đề về tập con: nói ngay 2⁴⁰ quá lớn, 2²⁰ thì được, rồi đề xuất meet in the middle.",
  ],
  cards: [
    ["Meet in the middle giảm độ phức tạp thế nào?", "Từ O(2ⁿ) xuống O(n·2^(n/2)): liệt kê hai nửa riêng, sort một nửa, binary search phần bù."],
    ["Khi nào dùng meet in the middle thay DP theo tổng?", "Khi n khoảng 40 nhưng giá trị hoặc tổng quá lớn để lập bảng DP theo tổng."],
  ],
});
