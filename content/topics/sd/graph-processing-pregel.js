BK.topic({
  id: "graph-processing-pregel",
  track: "sd",
  section: "sd-tech",
  title: "Xử lý đồ thị lớn: Pregel & BSP",
  goal: "Giải thích mô hình vertex-centric chạy lặp theo superstep cho PageRank",
  needs: ["batch-processing", "graph-db"],
  tldr: {
    t: "**Pregel** chạy thuật toán trên cả đồ thị theo từng **superstep**: mỗi vertex đọc message của vòng trước, cập nhật giá trị, gửi message cho vòng sau. Giữa hai vòng có **barrier**.",
    why: "MapReduce chỉ đi một lượt qua dữ liệu, nên thuật toán lặp tới khi hội tụ phải chạy lại cả job, đọc và ghi lại toàn bộ đồ thị mỗi vòng. Pregel giữ giá trị vertex trong memory giữa các vòng và chỉ chạy vertex có việc (https://research.google/pubs/pregel-a-system-for-large-scale-graph-processing/).",
  },
  story: {
    problem: "PageRank trên đồ thị web hàng tỷ trang cần hàng chục vòng lặp; mỗi vòng MapReduce đọc ghi lại cả đồ thị.",
    idea: "Chia đồ thị cho nhiều máy, giữ trong memory; mỗi vertex chỉ nhắn tin cho hàng xóm, theo từng vòng đồng bộ.",
    tradeoff: "Mỗi vòng chờ máy chậm nhất, message qua mạng nhiều; đồ thị vừa một máy thì một thread thường nhanh hơn.",
  },
  diagrams: [
    {
      src: "content/svg/graph-processing-pregel-superstep.svg",
      caption: "Một vòng PageRank trên 4 vertex, 2 worker: gửi message theo cạnh, combiner gộp message tới C, barrier, rồi tính rank mới.",
      source: "https://research.google/pubs/pregel-a-system-for-large-scale-graph-processing/",
    },
  ],
  sections: [
    {
      title: "Một superstep chạy thế nào",
      intro: "Pregel theo mô hình **BSP** (bulk synchronous parallel): tính song song, gửi message, rồi đồng bộ. Năm bước dưới lặp lại tới khi dừng.",
      flow: true,
      points: [
        {
          t: "**Chia đồ thị theo ID** — vertex về partition `hash(ID) mod N`, mang theo các cạnh đi ra của nó.",
          why: "Partition chỉ phụ thuộc ID, nên máy nào cũng biết gửi message tới vertex X ở đâu mà không cần tra bảng. Cái giá là hàng xóm thường nằm khác máy; người dùng có thể thay hàm chia, ví dụ gom các trang cùng một site về một máy (https://research.google/pubs/pregel-a-system-for-large-scale-graph-processing/).",
        },
        {
          t: "**Gọi hàm của vertex** — ở superstep S, mỗi vertex active đọc message gửi từ S−1 và cập nhật giá trị của mình.",
          why: "Người viết chỉ nghĩ cho một vertex (\"think like a vertex\"); framework gọi hàm đó cho mọi vertex song song. Trong một superstep không ai thấy thứ tự chạy của vertex khác, nên chương trình không có data race hay deadlock.",
        },
        {
          t: "**Gửi message cho vòng sau** — vertex gửi message theo cạnh đi ra; message chỉ tới nơi ở superstep S+1.",
          why: "Vertex không đọc trực tiếp state của vertex khác, chỉ nhắn tin, nên framework gom message thành lô lớn để gửi qua mạng. Message được gửi tới vertex ID, framework tự tìm máy đích.",
        },
        {
          t: "**Gộp bằng combiner** — nhiều message tới cùng một vertex được cộng thành một trước khi gửi, nếu phép gộp giao hoán và kết hợp.",
          why: "PageRank chỉ cần tổng, nên gửi một số thay cho hàng trăm số. Paper Pregel báo combiner giảm hơn bốn lần lượng message với bài shortest path. Combiner không bật mặc định vì framework không tự biết phép gộp nào đúng với logic của bạn.",
        },
        {
          t: "**Barrier rồi vote to halt** — vòng sau chỉ bắt đầu khi mọi worker xong; job dừng khi mọi vertex đã vote to halt và không còn message.",
          why: "Barrier đảm bảo mọi message của vòng S đã tới trước khi vòng S+1 chạy, nên kết quả không phụ thuộc máy nào nhanh. Vertex vote to halt thì bị bỏ qua, nhưng nhận message mới thì active lại. Muốn dừng theo điều kiện toàn cục (tổng thay đổi rank dưới ngưỡng) thì dùng **aggregator**: mỗi vertex góp một giá trị ở vòng S, cả đồ thị thấy kết quả gộp ở vòng S+1.",
        },
      ],
    },
    {
      title: "PageRank trong Pregel",
      intro: "Ví dụ trong paper Pregel: PageRank chạy đúng 30 superstep. Thực tế người ta chạy tới khi rank gần như không đổi.",
      flow: true,
      points: [
        {
          t: "**Khởi tạo** — ở superstep 0, mọi vertex có rank `1/N`, với N là số vertex.",
          why: "Chưa biết gì thì chia đều; tổng rank cả đồ thị bằng 1.",
        },
        {
          t: "**Chia rank theo cạnh** — mỗi vertex gửi `rank / số cạnh ra` dọc theo từng cạnh đi ra.",
          why: "Một trang link tới nhiều trang thì mỗi trang chỉ nhận một phần nhỏ \"phiếu bầu\" của nó.",
        },
        {
          t: "**Tính rank mới** — từ superstep 1, vertex cộng các message nhận được: `rank = 0.15/N + 0.85 × tổng`.",
          why: "Paper PageRank gốc mô tả một \"random surfer\" cứ bấm link, tới lúc chán thì nhảy sang một trang ngẫu nhiên, và đặt hệ số giảm `d = 0.85` (https://doi.org/10.1016/S0169-7552(98)00110-X). Đọc theo công thức: 0,85 là xác suất đi tiếp theo link, 0,15 là xác suất nhảy sang trang bất kỳ, nên trang không ai link tới vẫn có rank khác 0. GraphX dùng cùng giá trị qua tham số `resetProb = 0.15` (https://spark.apache.org/docs/latest/graphx-programming-guide.html).",
        },
        {
          t: "**Dừng** — sau vòng cuối, vertex ngừng gửi message và vote to halt.",
          why: "Bản tĩnh chạy số vòng cố định. Bản động dừng khi rank thay đổi ít hơn ngưỡng `tol`, ví dụ `graph.pageRank(0.0001)` trong GraphX.",
        },
      ],
    },
    {
      title: "Ví dụ GraphX: shortest path bằng Pregel",
      intro: "GraphX của Spark có toán tử `pregel` với ba hàm: tính giá trị vertex, sinh message theo cạnh, gộp message.",
      code: {
        lang: "scala",
        lines: [
          ["val sssp = graph.pregel(Double.PositiveInfinity)(", "Message ban đầu: mọi vertex coi khoảng cách là vô cực."],
          ["  (id, dist, newDist) => math.min(dist, newDist),", "vprog: giữ khoảng cách nhỏ hơn."],
          "  triplet => {",
          ["    if (triplet.srcAttr + triplet.attr < triplet.dstAttr)", "sendMsg: chỉ gửi khi tìm được đường ngắn hơn."],
          "      Iterator((triplet.dstId, triplet.srcAttr + triplet.attr))",
          ["    else Iterator.empty", "Không gửi thì vertex đích không chạy ở vòng sau."],
          "  },",
          ["  (a, b) => math.min(a, b)", "mergeMsg: vai trò combiner."],
          ")",
        ],
      },
      points: [
        {
          t: "GraphX dừng khi không còn message, hoặc khi chạm `maxIterations`.",
          why: "Vertex không nhận message bị bỏ qua trong superstep đó, nên khi đường ngắn nhất đã ổn định thì job tự dừng (https://spark.apache.org/docs/latest/graphx-programming-guide.html).",
        },
      ],
    },
    {
      title: "Chịu lỗi: checkpoint và chạy lại",
      intro: "Giá trị vertex nằm trong memory, nên máy chết là mất. Pregel khôi phục qua ba bước.",
      flow: true,
      points: [
        {
          t: "**Checkpoint đầu superstep** — worker ghi giá trị vertex, cạnh và message đang chờ ra bộ nhớ bền; master lưu giá trị aggregator.",
          why: "Tần suất checkpoint chọn theo thời gian trung bình giữa hai lần hỏng: checkpoint dày thì tốn I/O mỗi vòng, thưa thì khi hỏng phải chạy lại nhiều vòng (https://research.google/pubs/pregel-a-system-for-large-scale-graph-processing/).",
        },
        {
          t: "**Phát hiện worker chết** — master ping định kỳ; worker không trả lời thì bị đánh dấu là hỏng.",
          why: "Chiều ngược lại cũng có: worker quá lâu không nhận ping từ master thì tự kết thúc. Mất một worker nghĩa là mất phần state trong memory của các partition nó giữ.",
        },
        {
          t: "**Quay lại checkpoint** — master chia lại partition cho worker còn sống; mọi worker nạp checkpoint gần nhất và chạy lại các vòng đã mất.",
          why: "Cách đơn giản này bắt cả đồ thị chạy lại, kể cả partition không hỏng. Bản cải tiến (confined recovery) ghi log message gửi đi để chỉ tính lại partition bị mất, nhưng đòi thuật toán phải tất định.",
          note: "GraphX dựa vào lineage của Spark; vòng lặp dài làm lineage dài tới mức `StackOverflowError`, nên đặt `spark.graphx.pregel.checkpointInterval` (ví dụ 10) và `setCheckpointDir`.",
        },
      ],
    },
    {
      title: "Chọn cách xử lý đồ thị",
      intro: "Câu hỏi đầu tiên là cần duyệt vài vertex quanh một điểm, hay tính trên toàn bộ đồ thị.",
      table: {
        head: ["Cách", "Hợp khi", "Nhược điểm"],
        rows: [
          {
            cells: ["Lặp job MapReduce hoặc Spark thường", "Thuật toán chỉ cần vài vòng và đã có pipeline batch.", "Mỗi vòng đọc và ghi lại toàn bộ đồ thị, dù chỉ vài vertex đổi."],
            why: "Một scheduler bên ngoài chạy job một vòng, kiểm tra điều kiện dừng, rồi chạy tiếp; job không biết vòng trước đã làm gì.",
          },
          {
            cells: ["Pregel/BSP (GraphX, Giraph)", "Đồ thị quá lớn cho một máy, thuật toán lặp nhiều vòng.", "Barrier chờ máy chậm nhất; message qua mạng nhiều."],
            why: "Giraph là bản mã nguồn mở theo Pregel, từng được Facebook dùng cho social graph, nay dự án đã ngừng phát triển (https://giraph.apache.org/). GraphX chia đồ thị theo vertex-cut: cạnh chia cho các máy, một vertex có thể nằm trên nhiều máy (https://spark.apache.org/docs/latest/graphx-programming-guide.html).",
          },
          {
            cells: ["Một máy, một thread", "Đồ thị vừa memory hoặc đĩa của một máy.", "Không mở rộng được khi đồ thị vượt quá một máy."],
            why: "Paper COST đo nhiều hệ xử lý đồ thị phân tán và thấy nhiều hệ cần hàng trăm core mới thắng một thread viết tốt, hoặc không bao giờ thắng (https://www.usenix.org/conference/hotos15/workshop-program/presentation/mcsherry).",
          },
          {
            cells: ["Graph database", "Truy vấn online, duyệt vài bậc quanh một vertex.", "Không dành cho phép tính quét toàn bộ đồ thị."],
            why: "Đây là phần đã học ở topic \"Graph Database\": tìm nhanh vài vertex khớp mẫu, khác với phân tích offline trên cả đồ thị.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Nhầm DAG với đồ thị** — DAG của Spark mô tả luồng giữa các operator; dữ liệu vẫn là các dòng như bảng.",
          why: "Trong graph processing, chính dữ liệu là đồ thị. Hai thứ cùng chữ \"graph\" nên dễ nhầm khi phỏng vấn.",
        },
        {
          t: "**Message tràn mạng** — chia theo hash đẩy phần lớn message qua mạng, mỗi vòng cỡ một message trên mỗi cạnh.",
          why: "Suy ra từ cách chạy PageRank: mỗi vertex gửi một message theo từng cạnh ra, và hash không quan tâm ai là hàng xóm của ai, nên đa số message phải đi qua máy khác. Tìm cách chia để vertex hay nói chuyện nằm cùng máy là bài toán khó, nên thực tế hay chấp nhận hash rồi giảm message bằng combiner.",
        },
        {
          t: "**Vertex quá nhiều cạnh** — một worker giữ vertex đó chạy chậm, và barrier bắt cả cụm chờ nó.",
          why: "Ví dụ minh hoạ: một tài khoản nổi tiếng với hàng triệu follower có hàng triệu cạnh, nên mỗi vòng nhận hàng triệu message, giống một key nóng trong shuffle. Paper PowerGraph chỉ ra đồ thị thực tế có phân bố bậc lệch (power-law). Vertex bậc cao gây nghẽn giao tiếp, tốn memory, và việc của nó không chia ra được. Cách chữa là vertex-cut: chia cạnh của một vertex ra nhiều máy (https://www.usenix.org/conference/osdi12/technical-sessions/presentation/gonzalez). GraphX cũng chia đồ thị theo vertex-cut.",
        },
      ],
    },
  ],
  tips: [
    "Gặp PageRank, gợi ý bạn bè, connected components trên đồ thị cả tỷ cạnh thì nói Pregel: superstep, message, barrier, checkpoint.",
    "Hỏi lại đồ thị có vừa một máy không trước khi đề xuất cụm phân tán.",
  ],
  cards: [
    [
      "Vì sao MapReduce kém cho PageRank?",
      "Mỗi vòng lặp là một job mới, đọc và ghi lại toàn bộ đồ thị. Pregel giữ state vertex trong memory và chỉ chạy vertex có message.",
    ],
    [
      "Job Pregel dừng khi nào?",
      "Khi mọi vertex đã vote to halt và không còn message đang gửi. Vertex nhận message mới thì active lại.",
    ],
    [
      "Một worker chết giữa superstep 20 thì sao?",
      "Master phát hiện qua ping, chia lại partition; mọi worker nạp checkpoint gần nhất rồi chạy lại các superstep từ đó.",
    ],
  ],
});
