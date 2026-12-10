BK.topic({
  id: "dsa-amortized-analysis",
  track: "dsa",
  section: "dsa-complexity",
  title: "Amortized analysis",
  goal: "Chứng minh chi phí amortized của mảng động và hash table resize",
  needs: ["bigo"],
  tldr: {
    t: "Chi phí **amortized** là tổng chi phí xấu nhất của cả chuỗi thao tác chia cho số thao tác. Mảng động nhân đôi khi đầy nên n lần append tốn O(n), tức **O(1) mỗi lần**.",
    why: "Một lần resize copy O(n) phần tử nhưng hiếm: sau khi nhân đôi từ m lên 2m, phải append thêm m phần tử mới đầy lại. Đây là đảm bảo cho mọi chuỗi thao tác, không dựa vào xác suất (https://ocw.mit.edu/courses/6-046j-design-and-analysis-of-algorithms-spring-2015/resources/lecture-5-notes/).",
  },
  story: {
    problem: "Một lần `append` có thể copy cả triệu phần tử, nên nhìn worst case từng thao tác sẽ kết luận sai rằng append là O(n).",
    idea: "Tính chi phí cho cả chuỗi: lần copy đắt được trả trước bằng phần dư của nhiều lần append rẻ.",
    tradeoff: "Tổng cả chuỗi vẫn nhanh, nhưng từng thao tác riêng lẻ vẫn có thể tốn O(n) và gây spike latency.",
  },
  table: {
    head: ["Phương pháp", "Cách làm", "Hợp khi"],
    rows: [
      {
        cells: ["Aggregate (cộng gộp)", "Cộng tổng chi phí của n thao tác rồi chia cho n.", "Chỉ có một loại thao tác và tổng dễ đếm, như append."],
        why: "Cách này cho mọi thao tác cùng một giá trung bình. Nó không nói được insert đắt còn delete rẻ khi chuỗi trộn nhiều loại thao tác.",
      },
      {
        cells: ["Accounting (ghi sổ credit)", "Thu mỗi thao tác một giá cố định, phần dư gửi thành credit.", "Muốn lập luận mỗi phần tử tự trả tiền copy của nó."],
        why: "Thao tác rẻ trả nhiều hơn chi phí thật và gửi phần dư; thao tác đắt rút credit ra trả. Luật duy nhất là số dư không bao giờ âm, nếu âm thì tổng amortized nhỏ hơn tổng thật và kết luận sai.",
      },
      {
        cells: ["Potential (hàm thế Φ)", "Gán Φ cho trạng thái; amortized = chi phí thật + ΔΦ.", "Trạng thái có phần đếm được gây tốn kém về sau."],
        why: "Φ là số dư credit viết thành hàm của trạng thái, nên tương đương accounting. Cần Φ(đầu) = 0 và Φ ≥ 0 suốt chuỗi; khi đó tổng amortized ≥ tổng thật. Ví dụ bộ đếm nhị phân: Φ = số bit 1 (MIT 6.046J, bài 5).",
      },
    ],
  },
  points: [
    {
      t: "**Amortized khác trung bình**: amortized đúng với mọi chuỗi thao tác, trung bình dựa vào giả định về dữ liệu hoặc hash.",
      why: "Big-O đã so sánh hai khái niệm này. `dict` vừa trung bình (giả định hash đều) vừa amortized (resize), nên khi mọi key trùng hash thì mỗi thao tác là O(n) (https://docs.python.org/3/builtins/time-complexity.html).",
    },
    {
      t: "**Không chặn từng thao tác**: một lần append vẫn có thể tốn O(n) dù amortized là O(1).",
      why: "Docs Python ghi rõ một thao tác thỉnh thoảng là O(n) khi bộ nhớ bên dưới resize, chi phí đó chia đều cho nhiều thao tác. Hệ thống cần p99 thấp quan tâm thao tác chậm nhất chứ không chỉ tổng.",
    },
    {
      t: "**Phải tính từ trạng thái đầu có Φ = 0**, như mảng rỗng hoặc bộ đếm toàn bit 0.",
      why: "Bắt đầu ở trạng thái đang tích sẵn chi phí, ví dụ bộ đếm 0111…1, thì lần tăng đầu tiên đã lật cả dãy mà chưa có credit trả. Tổng thật khi đó có thể vượt tổng amortized đúng bằng Φ(đầu).",
    },
  ],
  sections: [
    {
      title: "Aggregate: n lần append vào mảng nhân đôi",
      intro: "Bốn bước đếm tổng chi phí của n lần append, bắt đầu từ mảng rỗng có dung lượng 1 và nhân đôi mỗi khi đầy.",
      flow: true,
      points: [
        {
          t: "**Định giá thao tác** — ghi một phần tử tốn 1 đơn vị, copy k phần tử khi resize tốn k đơn vị.",
          why: "Mô hình chi phí phải chốt trước khi đếm. Cấp phát vùng nhớ mới được coi là gộp vào chi phí copy.",
        },
        {
          t: "**Đếm số lần resize** — dung lượng đi 1, 2, 4, 8, …, nên n lần append chỉ resize khoảng log₂ n lần.",
          why: "Resize chỉ xảy ra khi số phần tử chạm lũy thừa của 2. Mọi lần append khác ghi vào ô trống có sẵn.",
        },
        {
          t: "**Cộng chi phí copy** — tổng copy là 1 + 2 + 4 + … + 2ᵏ với 2ᵏ < n, nên nhỏ hơn 2n.",
          why: "Tổng của chuỗi hình học công bội 2 nhỏ hơn hai lần số hạng cuối. Số hạng cuối nhỏ hơn n vì mỗi lần chỉ copy các phần tử đã có.",
        },
        {
          t: "**Chia cho n** — tổng chi phí dưới n + 2n = 3n, nên mỗi append tốn dưới 3 đơn vị: O(1) amortized.",
          why: "Java dùng đúng định nghĩa này cho `ArrayList.add`: thêm n phần tử tốn O(n), còn chính sách tăng dung lượng không được công bố (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html).",
        },
      ],
    },
    {
      title: "Potential: mỗi append trả đúng 3 đơn vị",
      intro: "Chọn Φ = 2·num − size, với num là số phần tử và size là dung lượng. Bốn bước kiểm rằng mọi append, kể cả lần resize, có amortized cost là 3.",
      flow: true,
      points: [
        {
          t: "**Kiểm Φ hợp lệ** — mảng rỗng có Φ = 0, và Φ ≥ 0 vì mảng luôn đầy ít nhất một nửa.",
          why: "Sau mỗi lần nhân đôi, num vượt size/2 một phần tử, rồi chỉ tăng thêm. Vì num ≥ size/2 nên 2·num − size ≥ 0; nếu Φ âm được thì tổng amortized không còn chặn trên tổng thật.",
        },
        {
          t: "**Append không resize** — chi phí thật là 1, num tăng 1 nên Φ tăng 2: amortized bằng 3.",
          why: "Hai đơn vị dư là credit: một trả cho việc copy chính phần tử này về sau, một trả cho việc copy một phần tử cũ đã tiêu credit ở lần resize trước.",
        },
        {
          t: "**Append gặp mảng đầy** — mảng có m phần tử: copy m rồi ghi 1, chi phí thật là m + 1.",
          why: "Trước thao tác num = size = m nên Φ = m: credit tích lũy đúng bằng chi phí copy sắp tới.",
        },
        {
          t: "**Tính amortized lần resize** — sau thao tác Φ = 2(m + 1) − 2m = 2, nên amortized là (m + 1) + (2 − m) = 3.",
          why: "Mọi append đều có amortized 3, nên n append có tổng amortized 3n. Vì Φ(cuối) ≥ Φ(đầu) = 0, tổng chi phí thật không vượt 3n (https://ocw.mit.edu/courses/6-046j-design-and-analysis-of-algorithms-spring-2015/resources/lecture-5-notes/).",
        },
      ],
    },
    {
      title: "Tăng dung lượng: nhân hay cộng",
      table: {
        head: ["Cách tăng dung lượng", "Append amortized", "Ô trống tối đa"],
        rows: [
          {
            cells: ["Nhân 2", "O(1), trung bình dưới 2 lần copy mỗi phần tử.", "Khoảng một nửa mảng, ngay sau resize."],
            why: "Với hệ số nhân r, tổng copy là chuỗi hình học n(1 + 1/r + 1/r² + …), khoảng n·r/(r − 1). Với r = 2 được 2n.",
          },
          {
            cells: ["Nhân khoảng 1,125 (CPython `list`)", "O(1), khoảng 9 lần copy mỗi phần tử.", "Khoảng 11% dung lượng."],
            why: "CPython cấp `newsize + newsize/8 + 6` rồi làm tròn xuống bội của 4, cho dãy 0, 4, 8, 16, 24, 32, 40, 52, 64, 76 (https://github.com/python/cpython/blob/main/Objects/listobject.c). Hai con số 9 và 11% không phải số CPython công bố mà suy ra từ công thức trên với n lớn. Số lần copy mỗi phần tử là r/(r − 1) = 1,125/0,125 = 9. Ngay sau resize, phần cấp thừa là newsize/8 trên tổng 9·newsize/8, tức 1/9 ≈ 11%. Hệ số nào lớn hơn 1 cũng cho chuỗi hình học nên vẫn O(1); hệ số nhỏ đổi thêm copy lấy ít RAM thừa.",
          },
          {
            cells: ["Cộng hằng số k", "O(n/k) mỗi append, cả chuỗi O(n²/k).", "Tối đa k ô."],
            why: "Cứ k lần append lại resize một lần, lần thứ i copy i·k phần tử. Tổng copy khoảng n²/(2k): với k = 100 và n = 10⁶ là 5×10⁹ thao tác.",
          },
        ],
      },
    },
    {
      title: "Template: đếm số lần copy của hai chính sách",
      code: {
        lang: "python",
        lines: [
          "def copies(n, grow):",
          "    cap = size = total = 0",
          "    for _ in range(n):",
          ["        if size == cap:", "Mảng đầy: phải cấp vùng mới và copy toàn bộ."],
          "            total += size",
          "            cap = grow(cap)",
          "        size += 1",
          "    return total",
          "",
          "n = 10**5",
          ["dbl = copies(n, lambda c: max(1, 2 * c))", "Nhân đôi: 1 + 2 + 4 + … + 65536."],
          ["add = copies(n, lambda c: c + 100)", "Cộng 100 ô: 100 × (0 + 1 + … + 999)."],
          ["assert dbl == 131071 and dbl < 2 * n", "Dưới 2n: O(1) amortized."],
          ["assert add == 49_950_000", "Gần n²/200: gấp khoảng 380 lần bản nhân đôi."],
        ],
      },
    },
    {
      title: "Hash table: grow, shrink và thrashing",
      points: [
        {
          t: "**Grow theo load factor** — hash table cấp bảng lớn hơn khi số key vượt một tỉ lệ dung lượng, rồi rehash mọi key.",
          why: "CPython `dict` dùng tối đa 2/3 số slot (`USABLE_FRACTION`) và cỡ bảng mới tính theo `used*3`, nên dict không xoá key sẽ nhân đôi (https://github.com/python/cpython/blob/main/Objects/dictobject.c). Rehash O(n) được chia đều như mảng động.",
        },
        {
          t: "**Co bảng ở 1/4 đầy** — không co ở 1/2, để sau mỗi lần resize bảng luôn đầy đúng một nửa.",
          why: "Co ở 1/2 thì insert và delete xen kẽ ngay ngưỡng làm thao tác nào cũng resize O(n). Co ở 1/4 thì phải có ít nhất m/4 delete hoặc m/2 insert mới resize lần nữa, đủ để trả chi phí (MIT 6.046J, bài 5).",
        },
        {
          t: "**Python `dict` không co khi xoá** — bảng giữ cỡ cũ tới khi một lần insert sau đó gây resize.",
          why: "Docs ghi rằng thao tác quét cả bảng, như duyệt key, vẫn tốn thời gian theo cỡ cũ sau khi xoá phần lớn phần tử (https://docs.python.org/3/builtins/time-complexity.html). Cần thu nhỏ thì dựng dict mới bằng comprehension từ các key còn lại.",
        },
      ],
    },
    {
      title: "Khi amortized không đủ",
      points: [
        {
          t: "**Spike latency** — request trúng lần resize phải chờ copy cả bảng, dù tổng thời gian vẫn tốt.",
          why: "Với bảng hàng triệu key, một lần rehash là spike thấy rõ trên p99. Hệ thống single-thread như Redis chịu ảnh hưởng nặng nhất vì mọi lệnh khác phải đợi.",
        },
        {
          t: "**Rehash dần (incremental rehash)** — giữ hai bảng song song, mỗi lệnh chuyển một ít key sang bảng mới.",
          why: "Redis rehash keyspace từng bước theo lệnh; `activerehashing yes` (mặc định) dùng thêm 1 ms mỗi 100 ms CPU khi server rảnh, đổi lại có lúc trả lời chậm thêm 2 ms (https://github.com/redis/redis/blob/unstable/redis.conf). Cách này đổi chi phí amortized thành giới hạn cho từng thao tác.",
        },
        {
          t: "**Cấp phát trước** — biết trước số phần tử thì đặt dung lượng ngay từ đầu để không resize lần nào.",
          why: "Java có constructor `ArrayList(int initialCapacity)` và `ensureCapacity` để giảm số lần cấp phát lại khi sắp thêm nhiều phần tử (https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/ArrayList.html).",
        },
      ],
    },
    {
      title: "Bài LeetCode tiêu biểu",
      points: [
        { t: "**232. Implement Queue using Stacks**: mỗi phần tử chuyển từ stack vào sang stack ra đúng một lần, nên pop là O(1) amortized.", why: "Chỉ khi stack ra rỗng mới đổ toàn bộ stack vào sang. Lần đổ đó đắt, nhưng mỗi phần tử chỉ bị đổ một lần trong đời." },
        { t: "**901. Online Stock Span**: monotonic stack, mỗi giá được push một lần và pop tối đa một lần.", why: "Một lời gọi có thể pop nhiều phần tử, nhưng tổng số lần pop của cả chuỗi không vượt số lần push. Xem Stack & Monotonic Stack." },
      ],
    },
  ],
  diagrams: [
    {
      src: "content/svg/dsa-amortized-analysis-doubling.svg",
      caption: "Trong 17 lần append vào mảng nhân đôi, chỉ 5 lần resize là đắt, và credit 2 đơn vị gửi ở mỗi lần append rẻ trả đủ tiền copy nên mỗi append trả 3.",
      source: "https://ocw.mit.edu/courses/6-046j-design-and-analysis-of-algorithms-spring-2015/resources/lecture-5-notes/",
    },
  ],
  tips: [
    "Nói \"O(1) amortized\" thì nói luôn worst case một thao tác là O(n) và lý do: resize.",
    "Interviewer hỏi \"sao không thêm 100 ô mỗi lần?\" là chờ bạn chỉ ra cộng hằng số làm append thành O(n) amortized.",
  ],
  cards: [
    ["Vì sao append vào mảng nhân đôi là O(1) amortized?", "Tổng copy của n append là 1 + 2 + 4 + … < 2n, cộng n lần ghi được dưới 3n, chia n còn dưới 3."],
    ["Tăng dung lượng thêm 100 ô mỗi lần thì append tốn bao nhiêu?", "Resize mỗi 100 append, tổng copy khoảng n²/200, nên append là O(n) amortized."],
    ["Vì sao hash table co bảng ở 1/4 thay vì 1/2?", "Co ở 1/2 thì insert và delete xen kẽ ngay ngưỡng gây resize liên tục; co ở 1/4 để bảng nửa đầy sau resize."],
  ],
});
