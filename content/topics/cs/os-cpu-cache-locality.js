BK.topic({
  id: "os-cpu-cache-locality",
  track: "cs",
  section: "cs-arch",
  title: "CPU Cache & Locality",
  goal: "Viết vòng lặp thân thiện cache và nhận ra false sharing",
  needs: ["os-memory-layout", "hw-cpu-execution"],
  tldr: {
    t: "CPU nạp RAM theo từng **cache line** vào L1, L2, L3. Code nhanh khi có **locality**: dùng lại dữ liệu vừa dùng, đọc địa chỉ liền kề. Nhiều core ghi chung line gây **false sharing**.",
    why: "Cache tận dụng temporal locality bằng cách giữ dữ liệu vừa dùng, và spatial locality bằng cách chép cả khối mỗi lần (https://www.cs.cmu.edu/~213/lectures/09-memory-hierarchy.pdf). Cache hiệu quả nhất khi working set vừa trong cache.",
  },
  story: {
    problem: "Hai vòng lặp cộng cùng một ma trận lớn, chỉ khác thứ tự `i`, `j`, mà một vòng chậm hơn nhiều lần.",
    idea: "Duyệt theo thứ tự dữ liệu nằm trong bộ nhớ để mỗi cache line nạp về được dùng hết.",
    tradeoff: "Sắp lại dữ liệu và vòng lặp cho hợp cache làm code khó đọc hơn, chỉ đáng làm ở vòng nóng đã đo.",
  },
  diagrams: [
    {
      src: "content/svg/os-cpu-cache-locality-stride-false-sharing.svg",
      caption: "Duyệt theo hàng dùng hết mỗi cache line nạp về, duyệt theo cột miss mọi lần, còn hai core ghi chung một line thì line bị nạp lại liên tục.",
      source: "https://www.cs.cmu.edu/~213/lectures/10-cache-memories.pdf",
    },
  ],
  table: {
    head: ["Tầng", "Ví dụ Core i7 (CS:APP)", "Chung hay riêng"],
    rows: [
      {
        cells: ["L1 (lệnh và dữ liệu riêng)", "32 KB, khoảng 4 chu kỳ", "Riêng mỗi core"],
        why: "Số liệu là ví dụ một đời Core i7 trong bài giảng CMU 15-213; máy khác có kích thước khác (https://www.cs.cmu.edu/~213/lectures/10-cache-memories.pdf). Cùng ví dụ: cache line 64 byte ở mọi tầng.",
      },
      ["L2", "256 KB, khoảng 10 chu kỳ", "Riêng mỗi core"],
      ["L3", "8 MB, 40–75 chu kỳ", "Chung mọi core"],
      {
        cells: ["RAM", "Thêm 50–200 chu kỳ khi miss", "Chung"],
        why: "Miss penalty là thời gian thêm khi phải lấy từ tầng dưới. Ví dụ của CMU: hit 1 chu kỳ, miss 100 chu kỳ thì 97% hit cho trung bình 4 chu kỳ, 99% hit cho 2 chu kỳ (https://www.cs.cmu.edu/~213/lectures/10-cache-memories.pdf).",
      },
    ],
  },
  sections: [
    {
      title: "Ba loại cache miss",
      table: {
        head: ["Loại miss", "Xảy ra khi", "Giảm bằng"],
        rows: [
          ["Cold (compulsory)", "Lần đầu chạm tới một khối.", "Đọc tuần tự để mỗi line nạp về dùng hết."],
          {
            cells: ["Capacity", "Working set lớn hơn cache.", "Chia việc thành khối nhỏ vừa cache (blocking)."],
            why: "Blocking xử lý trọn một khối con của dữ liệu trước khi sang khối khác, để tăng temporal locality (https://www.cs.cmu.edu/~213/lectures/10-cache-memories.pdf).",
          },
          {
            cells: ["Conflict", "Nhiều khối cùng ánh xạ vào một chỗ trong cache dù cache còn trống.", "Đổi bước nhảy hoặc bố cục dữ liệu."],
            why: "Cache chỉ cho một khối nằm ở vài vị trí cố định. Ví dụ CMU: truy cập luân phiên khối 0 và 8 vào cùng ô thì miss mọi lần (https://www.cs.cmu.edu/~213/lectures/09-memory-hierarchy.pdf).",
          },
        ],
      },
    },
    {
      title: "Viết code có locality",
      points: [
        {
          t: "**Duyệt stride-1**: đọc phần tử liền kề theo đúng thứ tự chúng nằm trong bộ nhớ.",
          why: "Mảng C lưu theo hàng (row-major). Đi dọc hàng thì miss rate bằng kích thước phần tử chia kích thước khối; đi dọc cột thì mỗi lần đọc một khối khác, miss rate tới 100% (https://www.cs.cmu.edu/~213/lectures/10-cache-memories.pdf).",
        },
        {
          t: "**Thứ tự vòng lặp**: nhân ma trận kiểu `kij` khoảng 0,5 miss mỗi vòng trong, `jki` khoảng 2.",
          why: "Số liệu từ phân tích của CMU với khối 32 byte và ma trận rất lớn; `ijk` khoảng 1,25 miss. Cùng số phép tính, chỉ khác cách đi qua bộ nhớ (https://www.cs.cmu.edu/~213/lectures/10-cache-memories.pdf).",
        },
        {
          t: "**Mảng liền khối thắng danh sách liên kết** khi duyệt hết: phần tử kề nhau nằm chung cache line.",
          why: "Node của danh sách liên kết nằm rải trên heap, nên mỗi bước có thể là một miss mới. Đây là hệ quả của spatial locality, không phải số đo riêng. Xem Stack & Heap.",
        },
        {
          t: "**NUMA**: máy nhiều socket có RAM gần và RAM xa; truy cập RAM của node khác chậm hơn.",
          why: "Linux mặc định cấp bộ nhớ từ node của CPU đang yêu cầu (local allocation). Ghim process vào CPU và node bằng `taskset` hoặc `numactl` (https://docs.kernel.org/mm/numa.html).",
        },
      ],
    },
    {
      title: "False sharing",
      points: [
        {
          t: "**False sharing**: hai core ghi hai biến khác nhau nằm chung một cache line, nên line liên tục bị nạp lại.",
          why: "Phần cứng giữ một cache line nhất quán trên mọi CPU. Khi có core ghi, các core đang đọc phải nạp lại cả line, dù trường chúng dùng không đổi (https://docs.kernel.org/kernel-hacking/false-sharing.html).",
        },
        {
          t: "**Dấu hiệu**: thêm thread mà throughput không tăng, dù các thread không chia sẻ biến nào về logic.",
          why: "Mỗi lần ghi buộc core khác nạp lại line, nên các thread chờ nhau như dùng chung một biến. Điều kiện gây hại: nhiều CPU truy cập và có ít nhất một lần ghi; ví dụ trong kernel là vài biến global 4 byte gom chung một line (https://docs.kernel.org/kernel-hacking/false-sharing.html).",
        },
        {
          t: "**Tìm bằng `perf c2c`**: lệnh chỉ ra cache line bị tranh nhiều nhất, kèm hàm và offset.",
          why: "Dùng `pahole` xem bố cục struct theo cache line để biết trường nào nằm ở offset đó (https://docs.kernel.org/kernel-hacking/false-sharing.html).",
        },
        {
          t: "**Sửa**: cho dữ liệu ghi nhiều một cache line riêng, tách khỏi trường ít ghi, hoặc dùng bản sao theo từng CPU.",
          why: "Cách nào cũng tốn thêm bộ nhớ và có thể sinh false sharing mới với trường khác; sửa xong điểm nóng có thể chỉ dời sang chỗ khác (https://docs.kernel.org/kernel-hacking/false-sharing.html). Counter chia ô như `LongAdder` dùng cách này. Xem Atomic, CAS & Lock-free.",
        },
      ],
    },
    {
      title: "Ví dụ: đếm miss khi duyệt theo hàng và theo cột (Python, mô phỏng cache LRU)",
      code: {
        lang: "python",
        lines: [
          "from collections import OrderedDict",
          "",
          ["LINE, ELEM = 64, 8", "Byte mỗi cache line, byte mỗi phần tử double."],
          "",
          ["def count_misses(order, n=512, lines=256):", "Cache 256 line = 16 KB, ma trận 512 x 512 lưu theo hàng."],
          "    cache, misses = OrderedDict(), 0",
          "    for a in range(n):",
          "        for b in range(n):",
          "            i, j = (a, b) if order == \"row\" else (b, a)",
          ["            line = (i * n + j) * ELEM // LINE", "Phần tử (i, j) nằm ở cache line nào."],
          "            if line in cache:",
          "                cache.move_to_end(line)",
          "            else:",
          "                misses += 1",
          "                cache[line] = True",
          "                if len(cache) > lines:",
          ["                    cache.popitem(last=False)", "Đuổi line lâu nhất chưa dùng."],
          "    return misses",
          "",
          ["print(count_misses(\"row\"), count_misses(\"col\"))", "In 32768 262144: theo cột miss gấp 8 lần."],
        ],
      },
    },
  ],
  tips: [
    "Hỏi vì sao code chạy chậm dù Big-O tốt: nhắc cache miss, thứ tự duyệt bộ nhớ và false sharing.",
    "Đề xuất sửa vì cache phải kèm số đo trước và sau, vì kích thước cache khác nhau theo máy.",
  ],
  cards: [
    ["Temporal locality và spatial locality khác nhau thế nào?", "Temporal: dữ liệu vừa dùng sắp được dùng lại. Spatial: địa chỉ gần nhau được dùng gần nhau về thời gian."],
    ["Vì sao duyệt ma trận theo cột chậm hơn theo hàng?", "Ma trận lưu theo hàng. Đi theo cột thì mỗi lần đọc một cache line khác, line nạp về chỉ dùng một phần tử."],
    ["False sharing là gì, sửa thế nào?", "Hai core ghi hai biến khác nhau chung một cache line nên line bị nạp lại liên tục. Tách biến ra line riêng hoặc dùng bản sao theo CPU."],
  ],
});
