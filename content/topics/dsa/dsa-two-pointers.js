BK.topic({
  id: "dsa-two-pointers",
  track: "dsa",
  section: "dsa-algo",
  title: "Two Pointers",
  goal: "Giải 3-sum, phát hiện chu trình bằng hai con trỏ",
  needs: ["dsa-arrays-hashing"],
  tldr: {
    t: "Hai chỉ số trên cùng một dãy thay vòng lặp lồng O(n²) bằng một lượt O(n). Ba dạng: hai đầu đi vào, nhanh–chậm, đọc–ghi tại chỗ.",
    why: "Mảng đã sắp, `a[lo] + a[hi]` nhỏ hơn đích thì `a[lo]` không ghép được với phần tử nào còn lại, bỏ an toàn. Mỗi con trỏ đi một chiều nên tổng ≤ n bước.",
  },
  story: {
    problem: "3-sum bằng ba vòng lặp là O(n³): n = 3000 cho khoảng 4,5 tỉ bộ ba, quá giờ.",
    idea: "Sắp một lần, cố định số đầu, tìm hai số còn lại bằng hai đầu đi vào: tổng O(n²), bỏ trùng dễ.",
    tradeoff: "Sắp làm mất chỉ số gốc, nên Two Sum chưa sắp thì hash map O(n) tốt hơn.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-two-pointers-sorted-sum.svg",
      caption: "Trên [1, 3, 4, 6, 8, 11] với đích 10, mỗi bước so tổng hai đầu rồi bỏ đúng một phần tử không thể ghép, nên sau năm bước tìm ra chỉ số [2, 3].",
    },
  ],
  table: {
    head: ["Dấu hiệu trong đề", "Dạng", "Ví dụ"],
    rows: [
      { cells: ["Mảng đã sắp, tìm cặp có tổng", "Hai đầu đi vào", "Two Sum II, 3Sum, 4Sum"], why: "Tính đơn điệu cho biết dịch con trỏ nào làm tổng tăng hay giảm." },
      { cells: ["Chọn hai biên tối ưu diện tích", "Hai đầu, dịch phía thấp hơn", "Container With Most Water, Trapping Rain Water"], why: "Dịch phía cao không bao giờ tăng diện tích, vì chiều cao vẫn bị phía thấp chặn." },
      { cells: ["Linked list: cycle, node giữa, thứ k", "Nhanh–chậm (Floyd)", "Linked List Cycle, Middle of the Linked List"], why: "Trong cycle, khoảng cách giữa nhanh (2 bước) và chậm (1 bước) giảm 1 mỗi bước." },
      { cells: ["Sửa mảng tại chỗ, O(1) bộ nhớ", "Đọc–ghi cùng chiều", "Remove Duplicates, Move Zeroes"], why: "Con trỏ ghi luôn ≤ con trỏ đọc nên không ghi đè phần tử chưa đọc." },
      ["Palindrome, đảo ngược", "Hai đầu đi vào, so/đổi chỗ", "Valid Palindrome, Reverse String"],
    ],
  },
  sections: [
    {
      title: "Template: hai đầu đi vào (tổng hai số trên mảng đã sắp)",
      code: {
        lang: "python",
        lines: [
          "def two_sum_sorted(nums, target):",
          "    lo, hi = 0, len(nums) - 1",
          ["    while lo < hi:", "`<` chứ không `<=`: một phần tử không ghép với chính nó."],
          "        s = nums[lo] + nums[hi]",
          "        if s == target: return [lo, hi]",
          ["        if s < target: lo += 1", "Tổng nhỏ: tăng phía nhỏ. `nums[lo]` không thể ghép với ai còn lại."],
          ["        else: hi -= 1", "Tổng lớn: giảm phía lớn, cùng lập luận."],
          "    return []",
        ],
      },
    },
    {
      title: "Template: 3-sum (cố định một số + hai đầu, bỏ trùng)",
      code: {
        lang: "python",
        lines: [
          "def three_sum(nums):",
          ["    nums.sort(); res = []", "O(n log n), nhỏ hơn phần O(n²) phía sau."],
          "    for i in range(len(nums) - 2):",
          ["        if i > 0 and nums[i] == nums[i - 1]: continue", "Bỏ trùng ở số thứ nhất: cùng giá trị cho cùng tập lời giải."],
          "        lo, hi = i + 1, len(nums) - 1",
          "        while lo < hi:",
          "            s = nums[i] + nums[lo] + nums[hi]",
          "            if s < 0: lo += 1",
          "            elif s > 0: hi -= 1",
          "            else:",
          "                res.append([nums[i], nums[lo], nums[hi]]); lo += 1",
          ["                while lo < hi and nums[lo] == nums[lo - 1]: lo += 1", "Bỏ trùng ở số thứ hai; số thứ ba tự khác vì tổng cố định."],
          "    return res",
        ],
      },
    },
    {
      title: "Template: nhanh–chậm (phát hiện cycle)",
      code: {
        lang: "python",
        lines: [
          "def has_cycle(head):",
          "    slow = fast = head",
          ["    while fast and fast.next:", "Kiểm cả `fast.next` vì `fast` nhảy hai bước."],
          "        slow, fast = slow.next, fast.next.next",
          ["        if slow is fast: return True", "So bằng `is` (cùng node), không so giá trị: hai node khác nhau có thể cùng giá trị."],
          ["    return False", "`fast` chạm cuối danh sách: không có cycle."],
        ],
      },
    },
    {
      title: "Template: đọc–ghi tại chỗ (xoá trùng trên mảng đã sắp)",
      code: {
        lang: "python",
        lines: [
          "def remove_duplicates(nums):",
          ["    write = 0", "`nums[:write]` luôn là kết quả đã đúng."],
          "    for read in range(len(nums)):",
          ["        if write == 0 or nums[read] != nums[write - 1]:", "Phần tử mới khác phần tử cuối đã giữ thì giữ nó."],
          "            nums[write] = nums[read]; write += 1",
          ["    return write", "Độ dài phần đã lọc; phần sau `write` không còn ý nghĩa."],
        ],
      },
    },
    {
      title: "Độ phức tạp",
      table: {
        head: ["Dạng", "Thời gian", "Bộ nhớ thêm"],
        rows: [
          ["Hai đầu trên mảng đã sắp", "O(n), cộng O(n log n) nếu sắp", "O(1) ngoài bước sort"],
          ["3-sum", "O(n²)", "O(1) ngoài kết quả và sort"],
          ["Nhanh–chậm", "O(n)", "O(1), thay vì hash set O(n)"],
          ["Đọc–ghi tại chỗ", "O(n)", "O(1)"],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**167. Two Sum II - Input Array Is Sorted** (https://leetcode.com/problems/two-sum-ii-input-array-is-sorted/): hai đầu cơ bản, chỉ số từ 1.",
        "**15. 3Sum** (https://leetcode.com/problems/3sum/): cố định một số, hai đầu, bỏ trùng.",
        "**11. Container With Most Water** (https://leetcode.com/problems/container-with-most-water/): dịch phía thấp hơn.",
        "**141. Linked List Cycle** (https://leetcode.com/problems/linked-list-cycle/): nhanh–chậm.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        { t: "**Hai đầu trên mảng chưa sắp**: có thể bỏ mất cặp đúng.", why: "Cần chỉ số gốc thì dùng hash map, hoặc sắp kèm chỉ số `sorted(range(n), key=nums.__getitem__)`." },
        { t: "**Bỏ trùng sai chỗ trong 3-sum**: bỏ trùng trước khi khớp, hoặc quên bỏ trùng số thứ nhất.", why: "Bỏ trùng sớm làm mất lời giải như `[-1, -1, 2]`. Chỉ nhảy qua giá trị trùng sau khi đã ghi một bộ." },
        "**Vòng lặp vô hạn**: mỗi nhánh `if/elif/else` phải dịch ít nhất một con trỏ, nhất là nhánh \"bằng\".",
        "**Nhanh–chậm thiếu `fast.next`**: điều kiện phải là `fast and fast.next`, không thì `AttributeError` với danh sách độ dài lẻ.",
      ],
    },
  ],
  tips: [
    "Nghe \"sorted\" + \"cặp/bộ\" thì nói ngay \"hai con trỏ, O(n) sau khi sắp\", rồi so với hash map.",
    "Khi chứng minh đúng, nói: \"phần tử bị bỏ không thể nằm trong lời giải nào còn lại vì…\".",
  ],
  cards: [
    ["3-sum tốt nhất là bao nhiêu với cách này?", "O(n²): sort O(n log n) + n lần hai đầu O(n)."],
    ["Vì sao con trỏ nhanh chắc chắn gặp con trỏ chậm nếu có cycle?", "Trong cycle, khoảng cách giảm đúng 1 mỗi bước nên sẽ về 0."],
    ["Khi nào hash map tốt hơn cho Two Sum?", "Mảng chưa sắp và cần chỉ số gốc: hash map O(n) thời gian, O(n) bộ nhớ."],
  ],
});
