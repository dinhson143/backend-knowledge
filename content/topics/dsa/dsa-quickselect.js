BK.topic({
  id: "dsa-quickselect",
  track: "dsa",
  section: "dsa-algo",
  title: "Quickselect & partition ba phần",
  goal: "Tìm phần tử thứ k trung bình O(n) bằng partition với pivot ngẫu nhiên",
  needs: ["dsa-sorting", "dsa-heap-topk"],
  tldr: {
    t: "**Quickselect** partition quanh pivot ngẫu nhiên rồi chỉ đi tiếp phía chứa ô k: trung bình O(n), tệ nhất O(n²). **Partition ba phần** (nhỏ, bằng, lớn hơn pivot) chịu được phần tử trùng.",
    why: "Quick sort phải sắp cả hai phía của pivot, còn quickselect bỏ hẳn một phía nên tổng công việc là chuỗi giảm dần chứ không nhân log n. cp-algorithms ghi thuật toán chạy O(N) trung bình và cần xáo mảng hoặc chọn pivot ngẫu nhiên để chạy đúng như vậy (https://cp-algorithms.com/sequences/k-th.html). Tony Hoare công bố thuật toán này năm 1961 dưới tên Find (https://en.wikipedia.org/wiki/Quickselect).",
  },
  story: {
    problem: "Hỏi phần tử lớn thứ k mà sort cả mảng thì tốn O(n log n) cho thứ tự không ai cần.",
    idea: "Sau partition, pivot biết đúng vị trí của nó, nên chỉ cần xử lý tiếp phía chứa ô đích.",
    tradeoff: "Mảng bị sửa tại chỗ, kết quả không ổn định, và pivot xấu liên tục đẩy thời gian lên O(n²).",
  },
  diagrams: [
    {
      src: "content/svg/dsa-quickselect-three-way.svg",
      caption: "Quickselect tìm phần tử lớn thứ 4 của 3, 2, 3, 1, 2, 4, 5, 5, 6 qua ba vòng partition ba phần, mỗi vòng bỏ phía không chứa ô 5, kèm bất biến lo, lt, i, gt, hi.",
      source: "https://cp-algorithms.com/sequences/k-th.html",
    },
  ],
  table: {
    head: ["Cách tìm phần tử thứ k", "Thời gian", "Bộ nhớ thêm", "Chọn khi"],
    rows: [
      {
        cells: ["Sort rồi lấy ô k", "O(n log n)", "Tuỳ thuật toán sort", "Cần cả thứ tự, hoặc n nhỏ."],
        why: "Đơn giản và khó sai nhất; đặc điểm từng thuật toán sort nằm ở topic Sorting.",
      },
      {
        cells: ["Heap cỡ k", "O(n log k)", "O(k)", "Dữ liệu là stream hoặc không được sửa mảng."],
        why: "Heap chỉ giữ k phần tử tốt nhất nên chạy được khi dữ liệu đến dần; cách làm nằm ở topic Heap & top-k.",
      },
      {
        cells: ["Quickselect, pivot ngẫu nhiên", "O(n) trung bình, O(n²) tệ nhất", "O(1) nếu viết bằng vòng lặp", "Có cả mảng trong bộ nhớ và được sửa nó."],
        why: "Mỗi vòng partition là một lượt O(đoạn đang xét) rồi bỏ một phía. Viết bằng `while` thay vì đệ quy thì không tốn stack, vì chỉ có một nhánh đi tiếp.",
      },
      {
        cells: ["Introselect (`std::nth_element`, `numpy.partition`)", "O(n) trung bình", "O(1)", "Dùng thư viện trong code thật."],
        why: "cppreference chỉ đảm bảo O(N) phép so sánh trung bình và ghi cài đặt thường gặp là introselect (https://en.cppreference.com/w/cpp/algorithm/nth_element). NumPy dùng mặc định `kind='introselect'` và ghi worst case O(n) (https://numpy.org/doc/stable/reference/generated/numpy.partition.html).",
      },
      {
        cells: ["Median of medians", "O(n) tệ nhất", "Tuỳ cài đặt", "Cần đảm bảo cứng, hiếm khi hỏi code trong phỏng vấn."],
        why: "Pivot là trung vị của các trung vị nhóm nhỏ, nên luôn đủ xa hai đầu của thứ tự. Hằng số lớn nên thực tế chỉ làm đường lùi khi quickselect đi sai, đó chính là introselect (https://en.wikipedia.org/wiki/Quickselect).",
      },
    ],
  },
  sections: [
    {
      title: "Một lượt quickselect",
      intro: "Đổi \"lớn thứ k\" thành ô đích `n − k` trong thứ tự tăng, rồi lặp bốn bước cho tới khi ô đích nằm trong vùng bằng pivot.",
      flow: true,
      points: [
        {
          t: "**Chọn pivot ngẫu nhiên** — Lấy giá trị tại một ô ngẫu nhiên trong đoạn `[lo, hi]` đang xét.",
          why: "Pivot cố định như phần tử đầu gặp mảng đã sắp thì mỗi vòng chỉ bỏ được một phần tử, thành O(n²). Pivot ngẫu nhiên làm mọi đầu vào cùng có kỳ vọng tốt; median-of-three vẫn có đầu vào cố ý làm nó chậm (https://en.wikipedia.org/wiki/Quickselect).",
        },
        {
          t: "**Partition ba phần** — Một lượt chia đoạn thành nhỏ hơn, bằng và lớn hơn pivot, trả về biên `lt` và `gt` của vùng bằng.",
          why: "Sau lượt này, mọi ô trong `[lt, gt]` đã đúng vị trí cuối cùng của thứ tự tăng, vì bên trái đều nhỏ hơn và bên phải đều lớn hơn. Cách giữ bất biến khi duyệt nằm ở bảng ngay dưới.",
        },
        {
          t: "**Bỏ phía không chứa đích** — Đích nhỏ hơn `lt` thì gán `hi = lt − 1`; lớn hơn `gt` thì gán `lo = gt + 1`.",
          why: "Phần tử thứ k chắc chắn nằm cùng phía với ô đích, nên phía kia không cần nhìn lại. Đây là khác biệt duy nhất với quick sort: quick sort đệ quy cả hai phía nên tốn O(n log n).",
        },
        {
          t: "**Dừng ở vùng bằng pivot** — Khi `lt ≤ đích ≤ gt`, trả `a[đích]`.",
          why: "Mọi ô trong vùng bằng có cùng giá trị pivot nên trả ngay được, kể cả khi mảng toàn phần tử trùng. Partition hai phần không có vùng này, nên mảng toàn số giống nhau làm nó chỉ bỏ một phần tử mỗi vòng.",
        },
      ],
    },
    {
      title: "Partition ba phần (Dutch national flag)",
      intro: "Dijkstra đặt bài toán này: duyệt `i` từ `lo` tới `gt`, giữ bốn vùng nhỏ hơn, bằng, chưa xét và lớn hơn pivot (https://en.wikipedia.org/wiki/Dutch_national_flag_problem).",
      table: {
        head: ["Gặp `a[i]`", "Làm gì", "Con trỏ"],
        rows: [
          {
            cells: ["Nhỏ hơn pivot", "Đổi `a[i]` với `a[lt]`.", "Tăng cả `lt` và `i`."],
            why: "Ô `a[lt]` cũ là phần tử bằng pivot (hoặc chính `a[i]` khi vùng bằng rỗng), nên sau khi đổi, ô `i` mới nhận đã được xét rồi và tăng `i` là an toàn.",
          },
          ["Bằng pivot", "Để nguyên tại chỗ.", "Chỉ tăng `i`."],
          {
            cells: ["Lớn hơn pivot", "Đổi `a[i]` với `a[gt]`.", "Giảm `gt`, giữ nguyên `i`."],
            why: "Phần tử vừa đổi từ `gt` về chưa được xét, nên phải xét lại ô `i` ở vòng sau. Tăng `i` ở đây là lỗi hay gặp nhất của bài Sort Colors.",
          },
        ],
      },
    },
    {
      title: "Chọn cách partition",
      table: {
        head: ["Cách", "Trả về", "Khi nhiều phần tử trùng"],
        rows: [
          {
            cells: ["Lomuto (pivot ở cuối)", "Vị trí cuối cùng của pivot.", "Mảng toàn số bằng nhau thành O(n²)."],
            why: "Mọi phần tử bằng pivot dồn về một phía nên mỗi vòng chỉ bỏ được pivot. Dễ viết đúng nhất, hợp khi đề hứa giá trị phân biệt (https://en.wikipedia.org/wiki/Quicksort).",
          },
          {
            cells: ["Hoare (hai con trỏ từ hai đầu)", "Điểm cắt, không phải vị trí pivot.", "Vẫn chia cân bằng."],
            why: "Hai con trỏ dừng ở phần tử bằng pivot rồi đổi chỗ, nên phần tử trùng chia đều hai phía. Vì chỉ trả điểm cắt, quickselect phải đi tiếp đến khi đoạn còn một phần tử.",
          },
          {
            cells: ["Ba phần (Dijkstra)", "Biên `lt`, `gt` của vùng bằng pivot.", "Dừng ngay khi đích rơi vào vùng bằng."],
            why: "Vùng bằng đã đúng chỗ và bị loại khỏi các vòng sau, nên mảng toàn phần tử trùng xong trong một lượt O(n).",
          },
        ],
      },
    },
    {
      title: "Vì sao trung bình O(n)",
      points: [
        {
          t: "**Pivot tốt với xác suất 1/2**: pivot ngẫu nhiên rơi vào nửa giữa của thứ tự thì phía còn lại có tối đa 3/4 đoạn.",
          why: "Một nửa số ô của đoạn có hạng nằm trong khoảng từ 1/4 đến 3/4, nên trung bình hai vòng có một vòng tốt. Đây là ước lượng suy ra từ xác suất chọn pivot (cách lập luận quen thuộc khi phân tích thuật toán ngẫu nhiên), không phải con số đo.",
        },
        {
          t: "**Tổng là chuỗi hình học**: khoảng `2·(n + 3n/4 + 9n/16 + …) = 8n`, nên vẫn O(n).",
          why: "Hệ số 2 là số vòng trung bình để gặp một pivot tốt, và mỗi vòng tốn số phép so sánh bằng độ dài đoạn. Vì vậy 8n chỉ là cận trên thô suy ra từ lập luận này, không phải số đo thực tế. Đoạn co lại theo hệ số cố định nên tổng hội tụ về bội của n, khác quick sort phải trả n ở mỗi tầng của log n tầng.",
        },
        {
          t: "**Tệ nhất O(n²)** khi pivot liên tục là min hoặc max của đoạn.",
          why: "Khi đó mỗi vòng chỉ bỏ một phần tử: `n + (n − 1) + … = O(n²)`. Với pivot ngẫu nhiên xác suất này giảm rất nhanh theo n; cần đảm bảo cứng thì dùng median of medians.",
        },
      ],
    },
    {
      title: "Template: quickselect ba phần và Sort Colors",
      code: {
        lang: "python",
        lines: [
          "import random",
          "",
          ["def partition3(a, lo, hi, pivot):", "Trả `lt, gt`: `a[lt..gt]` bằng pivot."],
          "    lt, i, gt = lo, lo, hi",
          "    while i <= gt:",
          "        if a[i] < pivot:",
          "            a[lt], a[i] = a[i], a[lt]",
          "            lt += 1",
          "            i += 1",
          "        elif a[i] > pivot:",
          ["            a[i], a[gt] = a[gt], a[i]", "Không tăng `i`: phần tử vừa đổi về chưa được xét."],
          "            gt -= 1",
          "        else:",
          "            i += 1",
          "    return lt, gt",
          "",
          "def quickselect(a, idx):",
          "    lo, hi = 0, len(a) - 1",
          ["    while True:", "Vòng lặp thay đệ quy: chỉ một phía đi tiếp nên không cần stack."],
          "        pivot = a[random.randint(lo, hi)]",
          "        lt, gt = partition3(a, lo, hi, pivot)",
          "        if idx < lt:",
          "            hi = lt - 1",
          "        elif idx > gt:",
          "            lo = gt + 1",
          "        else:",
          "            return a[idx]",
          "",
          ["def find_kth_largest(nums, k):", "Bài 215: lớn thứ k là ô `n − k` trong thứ tự tăng."],
          ["    return quickselect(nums[:], len(nums) - k)", "Chép mảng để không sửa đầu vào của người gọi."],
          "",
          ["def sort_colors(nums):", "Bài 75: pivot cố định là 1, một lượt partition ba phần."],
          "    partition3(nums, 0, len(nums) - 1, 1)",
          "",
          "assert find_kth_largest([3, 2, 1, 5, 6, 4], 2) == 5",
          "assert find_kth_largest([3, 2, 3, 1, 2, 4, 5, 5, 6], 4) == 4",
          "c = [2, 0, 2, 1, 1, 0]",
          "sort_colors(c)",
          "assert c == [0, 0, 1, 1, 2, 2]",
          "random.seed(7)",
          "for _ in range(2000):",
          "    a = [random.randint(-3, 3) for _ in range(random.randint(1, 10))]",
          "    k = random.randint(1, len(a))",
          ["    assert find_kth_largest(a, k) == sorted(a, reverse=True)[k - 1]", "So với sort trên mảng nhiều phần tử trùng."],
          "    b = [random.randint(0, 2) for _ in range(random.randint(0, 10))]",
          "    s = b[:]",
          "    sort_colors(s)",
          "    assert s == sorted(b)",
        ],
      },
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        "**215. Kth Largest Element in an Array** (https://leetcode.com/problems/kth-largest-element-in-an-array/): quickselect ba phần, hoặc heap cỡ k.",
        "**75. Sort Colors** (https://leetcode.com/problems/sort-colors/): partition ba phần với pivot 1, một lượt, O(1) bộ nhớ.",
        "**973. K Closest Points to Origin** (https://leetcode.com/problems/k-closest-points-to-origin/): quickselect theo bình phương khoảng cách, lấy k ô đầu.",
      ],
    },
    {
      title: "Lỗi hay gặp",
      points: [
        {
          t: "**Quên đổi k sang chỉ số**: \"lớn thứ k\" là ô `n − k` trong thứ tự tăng, không phải ô `k`.",
          why: "Lệch một là lỗi phổ biến nhất của bài 215. Kiểm nhanh với k = 1: đáp án phải là max, tức ô `n − 1`.",
        },
        {
          t: "**Partition hai phần trên dữ liệu trùng nhiều** làm quickselect chậm thành O(n²).",
          why: "Lomuto đẩy mọi phần tử bằng pivot sang một phía, nên mảng như `[1, 1, …, 1]` chỉ bỏ một ô mỗi vòng dù pivot ngẫu nhiên.",
        },
      ],
    },
  ],
  tips: [
    "Bài 215 nên nêu ba cách: sort O(n log n), heap O(n log k) cho stream, quickselect O(n) trung bình nhưng sửa mảng.",
    {
      t: "Được hỏi \"tệ nhất thì sao\" thì nói pivot ngẫu nhiên, rồi introselect hoặc median of medians cho đảm bảo O(n).",
      why: "Người phỏng vấn muốn nghe bạn biết O(n) chỉ là kỳ vọng và cách thư viện chuẩn chặn trường hợp xấu.",
    },
  ],
  cards: [
    ["Vì sao quickselect trung bình O(n) còn quick sort là O(n log n)?", "Quickselect chỉ đi tiếp một phía, nên độ dài đoạn giảm theo chuỗi hình học có tổng cỡ bội của n."],
    ["Trong Dutch national flag, vì sao không tăng `i` sau khi đổi với `gt`?", "Phần tử vừa đổi từ `gt` về chưa được xét, phải so nó với pivot ở vòng sau."],
    ["Khi nào chọn heap thay quickselect cho top-k?", "Khi dữ liệu đến dạng stream, không vừa bộ nhớ, hoặc không được sửa mảng đầu vào."],
  ],
});
