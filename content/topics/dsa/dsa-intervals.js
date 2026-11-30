BK.topic({
  id: "dsa-intervals",
  track: "dsa",
  section: "dsa-algo",
  title: "Intervals",
  goal: "Gộp khoảng và tính số phòng họp tối thiểu bằng sweep line",
  needs: ["dsa-sorting"],
  tldr: {
    t: "Bài khoảng gần như luôn **sort trước**: theo đầu để gộp, theo cuối để chọn nhiều nhất. **Sweep line** đổi mỗi khoảng thành hai sự kiện +1/−1 rồi quét.",
    why: "Sau khi sort theo đầu, khoảng chỉ có thể chồng với khoảng ngay trước nó trong kết quả. Một lượt O(n) là đủ.",
  },
  story: {
    problem: "Kiểm mọi cặp khoảng có chồng nhau không là O(n²); 10⁵ cuộc họp thì quá giờ.",
    idea: "Sort rồi quét một lượt; số phòng là số cuộc họp đang diễn ra nhiều nhất tại một thời điểm.",
    tradeoff: "Sort tốn O(n log n) và phải quyết định rõ khoảng đóng hay nửa mở ở hai đầu.",
  },
  table: {
    head: ["Dấu hiệu trong đề", "Sort theo", "Kỹ thuật"],
    rows: [
      { cells: ["Gộp các khoảng chồng nhau", "Đầu khoảng", "So với khoảng cuối kết quả"], why: "Khoảng mới chồng thì kéo dài đuôi, không thì mở khoảng mới." },
      { cells: ["Số phòng, số xe, độ chồng lớn nhất", "Thời điểm sự kiện", "Sweep line +1/−1"], why: "Số phòng tối thiểu bằng số khoảng chồng nhau nhiều nhất tại một điểm." },
      { cells: ["Bỏ ít khoảng nhất cho hết chồng", "Cuối khoảng", "Greedy giữ khoảng kết thúc sớm"], why: "Kết thúc sớm nhất để lại nhiều chỗ nhất cho các khoảng sau." },
      ["Chèn một khoảng vào danh sách đã sắp", "Đã sắp sẵn", "Ba đoạn: trước, chồng, sau"],
      ["Giao của hai danh sách khoảng", "Đã sắp sẵn", "Hai con trỏ"],
    ],
  },
  points: [
    { t: "**Hai khoảng [a, b] và [c, d] chồng nhau** khi `a <= d and c <= b` (khoảng đóng).", why: "Không chồng chỉ khi một khoảng nằm hẳn bên trái khoảng kia. Phủ định điều đó là công thức trên." },
    { t: "**Họp nửa mở [start, end)**: họp kết thúc lúc 10 thì phòng trống lúc 10, nên −1 xử lý trước +1 cùng thời điểm.", why: "Sort tuple `(t, delta)` với −1 < +1 làm đúng việc đó." },
    "Số phòng tối thiểu còn giải được bằng **min-heap thời điểm kết thúc**: cỡ heap lớn nhất là đáp án, cùng O(n log n).",
    "**253. Meeting Rooms II** là bài trả phí; bài miễn phí cùng lời giải là 2406 và 1094, cộng template trong trang.",
  ],
  sections: [
    {
      title: "Template: gộp khoảng",
      code: {
        lang: "python",
        lines: [
          "def merge(intervals):",
          "    out = []",
          ["    for s, e in sorted(intervals):", "Sort theo đầu khoảng."],
          ["        if out and s <= out[-1][1]:", "Chồng với khoảng cuối đã gộp (khoảng đóng: chạm cũng là chồng)."],
          ["            out[-1][1] = max(out[-1][1], e)", "`max`: khoảng mới có thể nằm gọn trong khoảng cũ."],
          "        else:",
          "            out.append([s, e])",
          "    return out",
          "",
          "assert merge([[1, 3], [8, 10], [2, 6], [15, 18]]) == [[1, 6], [8, 10], [15, 18]]",
          "assert merge([[1, 4], [2, 3]]) == [[1, 4]] and merge([[1, 4], [4, 5]]) == [[1, 5]]",
        ],
      },
    },
    {
      title: "Template: số phòng họp tối thiểu bằng sweep line",
      code: {
        lang: "python",
        lines: [
          "def min_rooms(meetings):",
          ["    events = [(s, 1) for s, e in meetings] + [(e, -1) for s, e in meetings]", "Mỗi cuộc họp [s, e) là hai sự kiện."],
          ["    events.sort()", "Cùng thời điểm: −1 đứng trước +1, phòng vừa trống được dùng lại ngay."],
          "    cur = best = 0",
          "    for _, d in events:",
          "        cur += d",
          ["        best = max(best, cur)", "`cur`: số cuộc họp đang diễn ra."],
          "    return best",
          "",
          "assert min_rooms([[0, 30], [5, 10], [15, 20]]) == 2",
          "assert min_rooms([[7, 10], [2, 4]]) == 1",
          ["assert min_rooms([[1, 5], [5, 10]]) == 1", "Nửa mở: họp sau bắt đầu đúng lúc họp trước kết thúc."],
        ],
      },
    },
    {
      title: "Template: bỏ ít khoảng nhất (greedy theo cuối khoảng)",
      code: {
        lang: "python",
        lines: [
          "def erase_overlap(intervals):",
          "    kept, end = 0, float('-inf')",
          ["    for s, e in sorted(intervals, key=lambda x: x[1]):", "Sort theo **cuối** khoảng."],
          ["        if s >= end: kept, end = kept + 1, e", "Không chồng với khoảng giữ gần nhất thì giữ."],
          "    return len(intervals) - kept",
          "",
          "assert erase_overlap([[1, 2], [2, 3], [3, 4], [1, 3]]) == 1",
          "assert erase_overlap([[1, 2], [1, 2], [1, 2]]) == 2",
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**56. Merge Intervals** (https://leetcode.com/problems/merge-intervals/): sort theo đầu, gộp.",
        "**57. Insert Interval** (https://leetcode.com/problems/insert-interval/): ba đoạn trước, chồng, sau.",
        "**435. Non-overlapping Intervals** (https://leetcode.com/problems/non-overlapping-intervals/): greedy theo cuối.",
        "**2406. Divide Intervals Into Minimum Number of Groups** (https://leetcode.com/problems/divide-intervals-into-minimum-number-of-groups/): đúng bài số phòng, khoảng đóng.",
        "**1094. Car Pooling** (https://leetcode.com/problems/car-pooling/): sweep line có trọng số, so với sức chứa.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        "**Quên `max` khi gộp**: `[1, 4]` rồi `[2, 3]` cho ra `[1, 3]` sai.",
        { t: "**Sai đầu đóng/mở**: 2406 dùng khoảng đóng, nên `[1, 5]` và `[5, 10]` cần hai nhóm.", why: "Khi đó +1 phải xử lý trước −1 cùng thời điểm: đổi sự kiện kết thúc thành `(e + 1, -1)`." },
        { t: "**Chọn nhiều nhất: sort theo cuối**: sort theo đầu cho đáp án sai.", why: "Một khoảng dài bắt đầu sớm có thể chặn nhiều khoảng ngắn; sort theo cuối thì luôn giữ khoảng kết thúc sớm nhất." },
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/dsa-intervals-sweep-line-rooms.svg",
      caption: "Các sự kiện +1 và −1 xếp theo thời gian cho cur đạt đỉnh 2 trên [0,30], [5,10], [15,20], nên cần 2 phòng họp.",
    },
  ],
  tips: [
    "Câu đầu tiên với bài khoảng: \"sort theo đầu hay theo cuối, và khoảng đóng hay nửa mở?\".",
    "Bài số phòng: nêu cả sweep line và min-heap, rồi chọn một.",
  ],
  cards: [
    ["Gộp khoảng sort theo gì, độ phức tạp?", "Theo đầu khoảng; O(n log n) cho sort, O(n) cho lượt gộp."],
    ["Số phòng họp tối thiểu bằng sweep line?", "Mỗi họp thành (start, +1) và (end, −1), sort, quét; đáp án là tổng chạy lớn nhất."],
    ["Bỏ ít khoảng nhất để hết chồng thì sort theo gì?", "Theo cuối khoảng, giữ khoảng kết thúc sớm nhất không chồng với khoảng đã giữ."],
  ],
});
