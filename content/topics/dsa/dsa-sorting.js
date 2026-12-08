BK.topic({
  id: "dsa-sorting",
  track: "dsa",
  section: "dsa-algo",
  title: "Sorting",
  goal: "Chọn thuật toán sort và biết sort ổn định nghĩa là gì",
  needs: ["bigo"],
  tldr: {
    t: "Sort so sánh tốt nhất là O(n log n). **Sort ổn định** (stable) giữ thứ tự gốc của các phần tử bằng nhau. `sorted()` của Python là Timsort, ổn định.",
    why: "Ổn định cho phép sort nhiều lượt: sort theo key phụ trước, key chính sau, kết quả đúng thứ tự cả hai key.",
  },
  story: {
    problem: "Sắp nhân viên theo phòng ban rồi theo lương; sort không ổn định làm xáo thứ tự lương trong mỗi phòng.",
    idea: "Dùng sort ổn định, hoặc gộp hai key vào một tuple `key=lambda e: (e.dept, -e.salary)`.",
    tradeoff: "Merge sort ổn định nhưng tốn O(n) bộ nhớ; quick sort tại chỗ thì không ổn định.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-sorting-stable-two-pass.svg",
      caption: "Sort lương giảm dần rồi sort phòng ban bằng sort ổn định giữ thứ tự lương trong mỗi phòng, ra dung, binh, an, chi như key tuple.",
      source: "https://docs.python.org/3/howto/sorting.html#sort-stability-and-complex-sorts",
    },
  ],
  table: {
    head: ["Thuật toán", "Thời gian", "Bộ nhớ thêm", "Ổn định"],
    rows: [
      { cells: ["Merge sort", "O(n log n) mọi trường hợp", "O(n)", "Có"], why: "Khi bằng nhau lấy nửa trái trước, nên thứ tự gốc được giữ." },
      { cells: ["Quick sort", "O(n log n) trung bình, O(n²) tệ nhất", "O(log n) stack", "Không"], why: "Partition đổi chỗ phần tử xa nhau, nhảy qua các phần tử bằng nó." },
      { cells: ["Heap sort", "O(n log n)", "O(1)", "Không"], why: "Tài liệu `heapq` ghi rõ heapsort bằng heap không ổn định, khác `sorted()`." },
      { cells: ["Insertion sort", "O(n²), O(n) khi gần sắp", "O(1)", "Có"], why: "Vòng trong dừng ngay khi gặp phần tử nhỏ hơn hoặc bằng." },
      { cells: ["Counting / bucket sort", "O(n + k), k = miền giá trị", "O(n + k)", "Có nếu cài đúng"], why: "Không so sánh nên vượt được giới hạn n log n, nhưng chỉ hợp miền giá trị nhỏ." },
      { cells: ["Timsort (`sorted`, `list.sort`)", "O(n log n), nhanh khi gần sắp", "O(n)", "Có"], why: "Tài liệu Python nói Timsort tận dụng các đoạn đã có thứ tự sẵn trong dữ liệu." },
    ],
  },
  points: [
    { t: "`list.sort()` và `sorted()` **được đảm bảo ổn định** (https://docs.python.org/3/howto/sorting.html#sort-stability-and-complex-sorts).", why: "Nhờ vậy sort nhiều lượt chạy đúng. Lượt sau là key quan trọng hơn." },
    { t: "**`key=` gọi đúng một lần mỗi phần tử**, nên rẻ hơn hàm so sánh gọi O(n log n) lần.", why: "Cần so sánh hai phần tử với nhau thì bọc bằng `functools.cmp_to_key`." },
    "**Giảm dần mà vẫn ổn định**: dùng `reverse=True`, hoặc đổi dấu key số `key=lambda x: -x`.",
    { t: "**Quick sort cần pivot ngẫu nhiên** (hoặc median-of-three); pivot cố định trên mảng đã sắp thành O(n²).", why: "Pivot luôn là min hoặc max thì cần n tầng, mỗi tầng O(n). Stack đệ quy cũng sâu n, trừ khi luôn đệ quy phía nhỏ trước để giữ O(log n)." },
  ],
  sections: [
    {
      title: "Sort nhiều key bằng hai lượt",
      flow: true,
      points: [
        { t: "**Sort key phụ trước** — Lượt 1 sort theo lương giảm dần, ra an, chi, dung, binh.", why: "Lượt đầu chỉ cần xếp đúng thứ tự bên trong từng nhóm của key chính. an và chi bằng lương nên giữ thứ tự đầu vào, vì `sorted()` ổn định." },
        { t: "**Sort key chính sau cùng** — Lượt 2 sort theo phòng ban, `hr` lên trước `it`.", why: "Sort ổn định giữ thứ tự tương đối của các phần tử có key bằng nhau, nên trong `hr` dung 800 vẫn đứng trước binh 700. Sort không ổn định được phép đảo hai người này." },
        { t: "**Đối chiếu với key tuple** — Một lượt `key=lambda e: (e[1], -e[2])` cũng ra dung, binh, an, chi.", why: "Tuple so phần tử đầu trước, bằng nhau mới so phần tử sau, đúng thứ tự key chính rồi key phụ. Đổi dấu lương để có giảm dần trong một lượt sort tăng dần." },
      ],
    },
    {
      title: "Template: sort nhiều key, ổn định, và hàm so sánh",
      code: {
        lang: "python",
        lines: [
          "from functools import cmp_to_key",
          "staff = [('an', 'it', 900), ('binh', 'hr', 700), ('chi', 'it', 900), ('dung', 'hr', 800)]",
          ["by_salary = sorted(staff, key=lambda e: e[2], reverse=True)", "Lượt 1: key phụ (lương giảm dần)."],
          ["by_dept = sorted(by_salary, key=lambda e: e[1])", "Lượt 2: key chính. Sort ổn định giữ thứ tự lương trong mỗi phòng."],
          "assert [e[0] for e in by_dept] == ['dung', 'binh', 'an', 'chi']",
          ["assert by_dept == sorted(staff, key=lambda e: (e[1], -e[2]))", "Một lượt với tuple key cho cùng kết quả."],
          "",
          ["def largest_number(nums):", "Key phụ thuộc cặp phần tử: cần hàm so sánh."],
          "    s = list(map(str, nums))",
          ["    s.sort(key=cmp_to_key(lambda a, b: (b + a > a + b) - (b + a < a + b)))", "Âm nghĩa là `a` đứng trước: khi `a + b` lớn hơn `b + a`."],
          "    return '0' if s[0] == '0' else ''.join(s)",
          "assert largest_number([3, 30, 34, 5, 9]) == '9534330' and largest_number([0, 0]) == '0'",
        ],
      },
    },
    {
      title: "Template: merge sort (ổn định, O(n log n))",
      code: {
        lang: "python",
        lines: [
          "def merge_sort(a):",
          "    if len(a) <= 1: return a",
          "    mid = len(a) // 2",
          "    left, right = merge_sort(a[:mid]), merge_sort(a[mid:])",
          "    out, i, j = [], 0, 0",
          "    while i < len(left) and j < len(right):",
          ["        if left[i] <= right[j]: out.append(left[i]); i += 1", "`<=`: bằng nhau lấy bên trái trước, đó là chỗ tạo ra tính ổn định."],
          "        else: out.append(right[j]); j += 1",
          "    return out + left[i:] + right[j:]",
          "",
          "import random",
          "xs = [random.randint(-50, 50) for _ in range(500)]",
          "assert merge_sort(xs) == sorted(xs)",
        ],
      },
    },
    {
      title: "Template: counting sort cho miền nhỏ (Sort Colors)",
      code: {
        lang: "python",
        lines: [
          "def sort_colors(nums):",
          ["    count = [0, 0, 0]", "Miền giá trị k = 3: O(n + k)."],
          "    for x in nums: count[x] += 1",
          "    i = 0",
          "    for v in range(3):",
          "        for _ in range(count[v]): nums[i] = v; i += 1",
          "",
          "a = [2, 0, 2, 1, 1, 0]",
          "sort_colors(a)",
          "assert a == [0, 0, 1, 1, 2, 2]",
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**912. Sort an Array** (https://leetcode.com/problems/sort-an-array/): tự cài merge sort hoặc heap sort, không dùng `sorted`.",
        "**75. Sort Colors** (https://leetcode.com/problems/sort-colors/): counting sort, hoặc Dutch national flag một lượt.",
        "**179. Largest Number** (https://leetcode.com/problems/largest-number/): hàm so sánh `a + b` với `b + a`.",
        "**148. Sort List** (https://leetcode.com/problems/sort-list/): merge sort trên linked list.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        "**Sort nhiều lượt sai thứ tự**: key chính phải sort **sau cùng**, không phải đầu tiên.",
        { t: "**Nhầm `list.sort()` trả về list**: nó sắp tại chỗ và trả `None`.", why: "Cần list mới thì dùng `sorted(xs)`; danh sách gốc giữ nguyên." },      ],
    },
  ],
  tips: [
    "Bị hỏi \"sort này ổn định không?\" thì trả lời kèm ví dụ hai phần tử cùng key.",
    "Thấy đề cho miền giá trị nhỏ (0–100, 26 chữ) thì nói tới counting sort O(n + k).",
  ],
  cards: [
    ["Sort ổn định là gì?", "Hai phần tử có key bằng nhau giữ nguyên thứ tự tương đối như trong đầu vào."],
    ["Sort theo phòng ban rồi lương bằng hai lượt thì lượt nào trước?", "Lương (key phụ) trước, phòng ban (key chính) sau; cần sort ổn định."],
    ["Vì sao counting sort vượt được O(n log n)?", "Nó không so sánh; dùng giá trị làm chỉ số, tốn O(n + k) với k là miền giá trị."],
  ],
});
