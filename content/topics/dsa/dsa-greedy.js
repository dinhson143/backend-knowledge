BK.topic({
  id: "dsa-greedy",
  track: "dsa",
  section: "dsa-algo",
  title: "Greedy",
  goal: "Nhận ra bài greedy và chứng minh tiêu chí chọn bằng exchange argument trước khi code",
  needs: ["dsa-intervals"],
  tldr: {
    t: "**Greedy** chốt lựa chọn tốt nhất cục bộ ở mỗi bước và **không quay lui**. Chỉ dùng khi chứng minh được bằng **exchange argument**; không chứng minh được thì chuyển sang DP.",
    why: "Greedy chỉ đi một đường nên thường O(n) hoặc O(n log n) do sort. Đổi lại, một tiêu chí chọn sai cho đáp án sai mà không có dấu hiệu gì. Phản ví dụ kinh điển là Coin Change với mệnh giá `[1, 3, 4]`. Xem Dynamic Programming.",
  },
  story: {
    problem: "Greedy chạy đúng mọi ví dụ của đề rồi sai ở test ẩn, vì tiêu chí chọn chỉ trông có vẻ hợp lý.",
    idea: "Tìm tiêu chí để lựa chọn đầu tiên luôn nằm trong một lời giải tối ưu, rồi lặp lại trên phần còn lại.",
    tradeoff: "Code ngắn và nhanh hơn DP, nhưng phải tự chứng minh; bỏ bước đó thì sai lặng lẽ.",
  },
  diagrams: [
    {
      src: "content/svg/dsa-greedy-exchange-intervals.svg",
      caption: "Đổi khoảng A [0, 4] của một lời giải tối ưu sang khoảng kết thúc sớm nhất B [1, 3] không đụng C, nên lời giải tối ưu trùng lời giải greedy.",
      source: "https://jeffe.cs.illinois.edu/teaching/algorithms/book/04-greedy.pdf",
    },
  ],
  sections: [
    {
      title: "Chứng minh bằng exchange argument",
      intro: "Ba bước của Jeff Erickson, chương Greedy Algorithms: biến một lời giải tối ưu bất kỳ thành lời giải greedy mà không làm nó tệ đi.",
      flow: true,
      points: [
        {
          t: "**Giả sử tối ưu khác greedy** — Lấy một lời giải tối ưu O khác lời giải greedy G.",
          why: "Nếu mọi lời giải tối ưu đều trùng G thì không còn gì để chứng minh. Nguồn: Erickson, mục General Pattern (https://jeffe.cs.illinois.edu/teaching/algorithms/book/04-greedy.pdf).",
        },
        {
          t: "**Tìm chỗ khác đầu tiên** — Xác định vị trí đầu tiên O chọn khác G.",
          why: "Trước vị trí đó O và G giống hệt nhau, nên chỉ cần lập luận về đúng một lựa chọn.",
        },
        {
          t: "**Đổi sang lựa chọn greedy** — Chứng minh thay lựa chọn của O bằng lựa chọn của G không làm lời giải tệ hơn.",
          why: "Phép đổi có thể không làm tốt hơn, chỉ cần không tệ hơn. Lặp lại bằng quy nạp thì có một lời giải tối ưu chứa toàn bộ G. Bài như chọn khoảng còn phải chứng minh thêm không lời giải tối ưu nào dài hơn G.",
        },
      ],
    },
    {
      title: "Dạng bài và tiêu chí chọn",
      table: {
        head: ["Dấu hiệu trong đề", "Tiêu chí greedy", "Bài mẫu"],
        rows: [
          {
            cells: ["Chọn nhiều khoảng không chồng nhau nhất", "Lấy khoảng kết thúc sớm nhất trước", "Non-overlapping Intervals (435)"],
            why: "Khoảng kết thúc sớm nhất để lại nhiều chỗ nhất cho các khoảng sau. Erickson chứng minh bài chọn lớp học không trùng giờ, cùng dạng này, bằng exchange argument. Xem Intervals.",
          },
          {
            cells: ["Đến được cuối mảng không, hoặc ít bước nhất", "Giữ biên xa nhất `reach` đã chạm tới", "Jump Game (55) và Jump Game II (45)"],
            why: "Mọi ô trước `reach` đều tới được, nên chỉ cần biết biên xa nhất. Bản ít bước nhất là BFS theo tầng, mỗi tầng là một đoạn chỉ số.",
          },
          {
            cells: ["Đi vòng qua các trạm, chọn điểm xuất phát", "Bình âm tại i thì xuất phát lại từ i + 1", "Gas Station (134)"],
            why: "Chạy từ start, xe tới mọi trạm j trước i với bình không âm mà vẫn hụt ở i. Xuất phát tại j với bình rỗng chỉ tệ hơn, nên cũng hụt trước i + 1. Tổng xăng không nhỏ hơn tổng chi phí thì luôn có đáp án.",
          },
          {
            cells: ["Cắt chuỗi thành nhiều đoạn nhất, mỗi ký tự chỉ ở một đoạn", "Cắt khi chạm vị trí cuối của mọi ký tự đã gặp", "Partition Labels (763)"],
            why: "Đoạn hiện tại không thể kết thúc trước lần xuất hiện cuối của ký tự đã có trong nó. Cắt ngay khi được thì số đoạn lớn nhất.",
          },
          {
            cells: ["Gộp dần hai phần tử, chi phí bằng tổng của chúng", "Heap: luôn gộp hai phần tử nhỏ nhất", "Mã Huffman; nối dây chi phí nhỏ nhất"],
            why: "Phần tử gộp sớm bị cộng lại nhiều lần, nên phần tử nhỏ phải gộp trước. Erickson chứng minh tính đúng của Huffman bằng exchange argument trong cùng chương.",
          },
          {
            cells: ["Ghép cặp giữa hai danh sách", "Sort cả hai rồi ghép bằng hai con trỏ", "Assign Cookies (455)"],
            why: "Ghép phần tử nhỏ nhất thoả được với nhu cầu nhỏ nhất để dành phần tử lớn cho nhu cầu lớn hơn.",
          },
        ],
      },
    },
    {
      title: "Template: Jump Game, giữ biên xa nhất",
      code: {
        lang: "python",
        lines: [
          "def can_jump(nums):",
          ["    reach = 0", "Chỉ số xa nhất tới được tính tới giờ."],
          "    for i, step in enumerate(nums):",
          ["        if i > reach:", "Ô i nằm ngoài biên: kẹt lại trước nó."],
          "            return False",
          "        reach = max(reach, i + step)",
          "    return True",
          "",
          "def min_jumps(nums):",
          ["    jumps = end = reach = 0", "`end` là biên của tầng hiện tại, `reach` là biên của tầng kế."],
          ["    for i in range(len(nums) - 1):", "Không xét ô cuối: đứng ở đó thì không cần nhảy nữa."],
          "        reach = max(reach, i + nums[i])",
          ["        if i == end:", "Đi hết tầng hiện tại: phải nhảy thêm một lần, tầng mới kéo tới `reach`."],
          "            jumps += 1",
          "            end = reach",
          ["    return jumps", "Giả định đề cho chắc chắn tới được ô cuối, như bài 45."],
        ],
      },
    },
    {
      title: "Template: Gas Station, xuất phát lại khi bình âm",
      code: {
        lang: "python",
        lines: [
          "def can_complete_circuit(gas, cost):",
          ["    if sum(gas) < sum(cost):", "Tổng xăng thiếu thì không điểm xuất phát nào đi hết vòng."],
          "        return -1",
          "    start = tank = 0",
          "    for i in range(len(gas)):",
          "        tank += gas[i] - cost[i]",
          ["        if tank < 0:", "Mọi điểm từ `start` tới i đều không qua được i + 1."],
          "            start, tank = i + 1, 0",
          ["    return start", "Một lượt O(n), không thử lại từng điểm xuất phát."],
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**55. Jump Game** (https://leetcode.com/problems/jump-game/): giữ biên xa nhất.",
        "**45. Jump Game II** (https://leetcode.com/problems/jump-game-ii/): BFS theo tầng bằng hai biên.",
        "**134. Gas Station** (https://leetcode.com/problems/gas-station/): xuất phát lại khi bình âm.",
        "**763. Partition Labels** (https://leetcode.com/problems/partition-labels/): cắt theo vị trí cuối của ký tự.",
        "**455. Assign Cookies** (https://leetcode.com/problems/assign-cookies/): sort hai danh sách rồi ghép.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        { t: "**Tin greedy vì nó đúng trên ví dụ của đề.**", why: "Ví dụ của đề hiếm khi chứa phản ví dụ. Coin Change `[1, 3, 4]` với tổng 6 cho greedy ba đồng, tối ưu chỉ cần hai đồng." },
        "**Sort sai tiêu chí**, ví dụ chọn khoảng theo điểm bắt đầu thay vì điểm kết thúc.",
        "**Gas Station thử từng điểm xuất phát** thành O(n²).",
        { t: "**Đếm thừa một bước nhảy** khi Jump Game II duyệt tới cả ô cuối.", why: "Nếu `end` trùng ô cuối, vòng lặp tới ô đó sẽ cộng thêm một lần nhảy không cần thiết." },
      ],
    },
  ],
  tips: [
    "Nói tiêu chí greedy thành một câu, rồi nêu ngắn vì sao đổi sang lựa chọn đó không làm đáp án tệ hơn.",
    {
      t: "Chưa chắc greedy đúng thì so với brute force trên vài trăm input ngẫu nhiên cỡ nhỏ trước khi chốt.",
      why: "Brute force trên n ≤ 8 chạy nhanh và hay lộ phản ví dụ mà ví dụ của đề không có. Tìm được phản ví dụ thì chuyển sang DP.",
    },
  ],
  cards: [
    ["Vì sao exchange argument chứng minh được greedy đúng?", "Mỗi lựa chọn khác greedy của một lời giải tối ưu đổi được sang lựa chọn greedy mà không tệ hơn; quy nạp ra lời giải greedy cũng tối ưu."],
    ["Vì sao chọn khoảng theo điểm kết thúc, không theo điểm bắt đầu?", "Khoảng bắt đầu sớm có thể rất dài và chặn nhiều khoảng ngắn; khoảng kết thúc sớm nhất để lại nhiều chỗ nhất cho phần còn lại."],
    ["Vì sao Gas Station chỉ cần một lượt?", "Bình âm tại i nghĩa là mọi điểm từ `start` tới i đều hỏng, nên xuất phát lại từ i + 1."],
  ],
});
