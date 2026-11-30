BK.topic({
  id: "dsa-stack-monotonic",
  track: "dsa",
  section: "dsa-ds",
  title: "Stack & Monotonic Stack",
  goal: "Giải next greater element và max trong sliding window",
  needs: ["ds"],
  tldr: {
    t: "**Stack** cho cấu trúc lồng nhau. **Monotonic stack** giữ chỉ số có giá trị đơn điệu: phần tử mới pop những phần tử nó \"thắng\", giải next greater trong O(n).",
    why: "Mỗi chỉ số được push một lần và pop tối đa một lần. Nên dù có vòng `while` bên trong, tổng số bước vẫn ≤ 2n.",
  },
  story: {
    problem: "Daily Temperatures bằng hai vòng lặp là O(n²): mỗi ngày dò tới khi gặp ngày nóng hơn.",
    idea: "Giữ stack những ngày chưa có đáp án; ngày nóng hơn tới thì pop và trả lời chúng luôn.",
    tradeoff: "Tốn O(n) bộ nhớ, và phải chọn đúng chiều tăng/giảm cùng phép so `<` hay `<=`.",
  },
  table: {
    head: ["Dấu hiệu trong đề", "Stack giữ", "Ví dụ"],
    rows: [
      { cells: ["Ngoặc, biểu thức, chuỗi lồng nhau", "Ký tự mở chưa đóng", "Valid Parentheses, Decode String"], why: "Ngoặc mở gần nhất phải đóng trước, đúng thứ tự LIFO." },
      { cells: ["Phần tử lớn hơn kế tiếp", "Chỉ số, giá trị giảm dần", "Daily Temperatures, Next Greater Element"], why: "Phần tử mới lớn hơn đỉnh thì nó chính là đáp án của đỉnh." },
      { cells: ["Nhỏ hơn kế tiếp, hình chữ nhật", "Chỉ số, giá trị tăng dần", "Largest Rectangle in Histogram"], why: "Cột bị pop biết cả biên phải (cột mới) và biên trái (đỉnh mới)." },
      { cells: ["Max/min của mọi cửa sổ k", "Deque chỉ số, giảm dần", "Sliding Window Maximum"], why: "Như monotonic stack, thêm pop đầu khi chỉ số rời cửa sổ." },
    ],
  },
  points: [
    { t: "**Giữ chỉ số, không giữ giá trị**: từ chỉ số lấy được cả giá trị lẫn khoảng cách.", why: "Daily Temperatures hỏi số ngày phải chờ, nên cần `i − j`. Giá trị thì đọc lại từ mảng." },
    "**Chọn chiều**: tìm lớn hơn kế tiếp thì stack giảm dần; tìm nhỏ hơn kế tiếp thì stack tăng dần.",
    { t: "**Max trong sliding window** là monotonic stack mở cả hai đầu: `collections.deque`, O(1) ở hai đầu (https://docs.python.org/3/library/collections.html#collections.deque).", why: "Template và cách chạy đầy đủ ở `dsa-sliding-window`. Ở đây chỉ cần thấy nó cùng một ý." },
    "**Phần tử còn lại trong stack** cuối vòng là những phần tử không có đáp án; gán giá trị mặc định cho chúng.",
    "Min stack (stack trả min O(1)) là bài design, có trong `dsa-design-ds`.",
  ],
  sections: [
    {
      title: "Template: stack cho ngoặc lồng nhau",
      code: {
        lang: "python",
        lines: [
          "def is_valid(s):",
          "    pairs, stack = {')': '(', ']': '[', '}': '{'}, []",
          "    for ch in s:",
          "        if ch in pairs:",
          ["            if not stack or stack.pop() != pairs[ch]: return False", "Đóng mà không có mở tương ứng ở đỉnh."],
          "        else:",
          "            stack.append(ch)",
          ["    return not stack", "Còn ngoặc mở chưa đóng thì sai."],
          "",
          "assert is_valid('([]{})') and not is_valid('(]') and not is_valid('((')",
        ],
      },
    },
    {
      title: "Template: monotonic stack giảm dần (next greater element)",
      code: {
        lang: "python",
        lines: [
          "def daily_temperatures(t):",
          ["    ans, stack = [0] * len(t), []", "`stack` giữ chỉ số các ngày chưa có đáp án, nhiệt độ giảm dần."],
          "    for i, x in enumerate(t):",
          ["        while stack and t[stack[-1]] < x:", "`<`: bằng nhau không tính là nóng hơn."],
          "            j = stack.pop()",
          ["            ans[j] = i - j", "Ngày `i` là ngày nóng hơn đầu tiên của ngày `j`."],
          "        stack.append(i)",
          ["    return ans", "Chỉ số còn trong stack giữ đáp án mặc định 0."],
          "",
          "assert daily_temperatures([73, 74, 75, 71, 69, 72, 76, 73]) == [1, 1, 4, 2, 1, 1, 0, 0]",
        ],
      },
    },
    {
      title: "Template: monotonic stack tăng dần (Largest Rectangle in Histogram)",
      code: {
        lang: "python",
        lines: [
          "def largest_rectangle(h):",
          "    stack, best = [], 0",
          ["    for i, x in enumerate(h + [0]):", "Cột 0 ở cuối đẩy mọi cột còn lại ra khỏi stack."],
          "        while stack and h[stack[-1]] >= x:",
          "            height = h[stack.pop()]",
          ["            left = stack[-1] if stack else -1", "Cột thấp hơn gần nhất bên trái."],
          ["            best = max(best, height * (i - left - 1))", "`i` là cột thấp hơn đầu tiên bên phải."],
          "        stack.append(i)",
          "    return best",
          "",
          "assert largest_rectangle([2, 1, 5, 6, 2, 3]) == 10",
          "assert largest_rectangle([2, 4]) == 4",
        ],
      },
    },
    {
      title: "Độ phức tạp",
      table: {
        head: ["Bài", "Thời gian", "Bộ nhớ thêm"],
        rows: [
          ["Valid Parentheses", "O(n)", "O(n)"],
          ["Next greater bằng monotonic stack", "O(n), mỗi chỉ số push/pop một lần", "O(n)"],
          ["Largest Rectangle in Histogram", "O(n)", "O(n)"],
          ["Sliding Window Maximum bằng deque", "O(n)", "O(k)"],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**20. Valid Parentheses** (https://leetcode.com/problems/valid-parentheses/): stack cơ bản.",
        "**739. Daily Temperatures** (https://leetcode.com/problems/daily-temperatures/): monotonic stack giảm dần.",
        "**496. Next Greater Element I** (https://leetcode.com/problems/next-greater-element-i/): monotonic stack + dict tra đáp án.",
        "**84. Largest Rectangle in Histogram** (https://leetcode.com/problems/largest-rectangle-in-histogram/): monotonic stack tăng dần.",
        "**239. Sliding Window Maximum** (https://leetcode.com/problems/sliding-window-maximum/): deque đơn điệu.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        "**Sai chiều so sánh**: `<` hay `<=` quyết định phần tử bằng nhau có được tính là \"lớn hơn\" không; đọc lại đề.",
        "**Quên xử lý phần còn lại** trong stack cuối vòng; thêm phần tử canh ở cuối như cột 0.",
        "**Đếm O(n²)** vì thấy `while` trong `for`: mỗi chỉ số chỉ pop một lần nên tổng vẫn O(n).",
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/dsa-stack-monotonic-temperatures.svg",
      caption: "Trên 73, 74, 75, 71, 69, 72, 76, 73, mỗi ngày nóng hơn pop các ngày lạnh hơn ở đỉnh stack và ghi ans, nên mỗi chỉ số vào và ra stack tối đa một lần.",
    },
  ],
  tips: [
    "Nghe \"next greater\", \"next smaller\", \"bao nhiêu ngày tới khi\" thì nói ngay \"monotonic stack, O(n)\".",
    "Giải thích O(n) bằng câu: mỗi chỉ số vào stack một lần và ra tối đa một lần.",
  ],
  cards: [
    ["Vì sao monotonic stack là O(n) dù có vòng while lồng?", "Mỗi chỉ số push một lần, pop tối đa một lần: tổng ≤ 2n thao tác."],
    ["Tìm next greater thì stack tăng hay giảm dần?", "Giảm dần: phần tử mới lớn hơn đỉnh thì pop và trả lời cho đỉnh."],
    ["Sliding Window Maximum khác monotonic stack ở đâu?", "Dùng deque: ngoài pop cuối như stack, còn pop đầu khi chỉ số rời cửa sổ."],
  ],
});
