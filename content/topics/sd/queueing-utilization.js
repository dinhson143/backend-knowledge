BK.topic({
  id: "queueing-utilization",
  track: "sd",
  section: "sd-core",
  title: "Queueing Theory: utilization & latency",
  goal: "Giải thích vì sao latency tăng vọt khi utilization gần 100% và chọn mức headroom",
  needs: ["latency-throughput", "capacity-estimation"],
  tldr: {
    t: "Mỗi server, thread pool, connection pool là một **queue**. Với M/M/1, latency trung bình = service time / (1 − **utilization**): bận 50% thì gấp 2, bận 90% thì gấp 10.",
    why: "Slide bài giảng của Raj Jain (Washington University), theo Box 31.1 trong sách của ông, cho utilization ρ = λ/μ, điều kiện ổn định ρ < 1 và mean response time E[r] = (1/μ)/(1 − ρ) (https://classes.engineering.wustl.edu/~jain/cse567-17/ftp/k_31asq.pdf). λ là tốc độ đến, μ là tốc độ phục vụ, 1/μ là service time trung bình. M/M/1 là mô hình một server, request đến theo Poisson, service time phân phối mũ.",
  },
  story: {
    problem: "Server xử lý mỗi request 10 ms, CPU mới 90% mà p99 đã gần nửa giây.",
    idea: "Phần lớn latency lúc đó là thời gian chờ trong queue, và nó tăng theo 1/(1 − utilization).",
    tradeoff: "Giữ utilization thấp để latency thấp nghĩa là trả tiền cho phần máy chạy không.",
  },
  diagrams: [
    {
      src: "content/svg/queueing-utilization-curve.svg",
      caption: "Đường cong M/M/1 với service time 10 ms: latency trung bình và p99 tăng theo 1/(1 − ρ), vượt SLO p99 250 ms ngay sau utilization 80%.",
      source: "https://classes.engineering.wustl.edu/~jain/cse567-17/ftp/k_31asq.pdf",
    },
  ],
  table: {
    head: ["Utilization", "Latency trung bình", "p99"],
    rows: [
      {
        cells: ["50%", "20 ms, gấp 2 service time.", "Khoảng 92 ms."],
        why: "Giả định M/M/1 với service time trung bình 10 ms. Trung bình theo công thức E[r] = 10/(1 − 0,5); p99 theo công thức percentile E[r]·ln(100) ≈ 4,6·E[r] trong cùng bảng của Jain (https://classes.engineering.wustl.edu/~jain/cse567-17/ftp/k_31asq.pdf).",
      },
      {
        cells: ["80%", "50 ms, gấp 5 service time.", "Khoảng 230 ms."],
        why: "Chạy khối code bên dưới với 200.000 request ra trung bình 49,7 ms và p99 236 ms, khớp công thức.",
      },
      {
        cells: ["90%", "100 ms, gấp 10 service time.", "Khoảng 460 ms."],
        why: "Từ 80% lên 90% chỉ thêm 10 điểm utilization mà latency gấp đôi: đây là \"đầu gối\" của đường cong.",
      },
      {
        cells: ["95%", "200 ms, gấp 20 service time.", "Khoảng 920 ms, mô phỏng còn cao hơn."],
        why: "Gần 100% thì queue dao động rất mạnh nên mô phỏng 200.000 request hội tụ chậm: lần chạy ra trung bình 220 ms, p99 1,19 giây.",
      },
    ],
  },
  sections: [
    {
      title: "Từ công thức ra quyết định",
      points: [
        {
          t: "**Utilization phải dưới 100%** — tốc độ đến bằng hoặc vượt tốc độ phục vụ thì queue dài mãi.",
          why: "Điều kiện ổn định của M/M/1 là ρ < 1 (https://classes.engineering.wustl.edu/~jain/cse567-17/ftp/k_31asq.pdf). Vượt mức đó, mỗi giây queue dài thêm λ − μ request, latency tăng theo thời gian chứ không dừng ở một giá trị.",
        },
        {
          t: "**Chừa headroom** — chạy ở mức utilization mà p99 còn trong SLO, không chạy sát trần.",
          why: "AWS Builders' Library mô tả response time tới một điểm gãy rồi xấu đi rất nhanh (https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload). Bảng trên cho thấy cùng service time 10 ms, p99 dưới 250 ms đòi utilization khoảng 80% trở xuống. Xem Capacity Planning & Headroom.",
        },
        {
          t: "**Một queue chung cho nhiều worker** nhanh hơn mỗi worker một queue riêng.",
          why: "Theo công thức M/M/m trong cùng bài của Jain, hai worker chung một queue ở utilization 80% có trung bình 27,8 ms, còn hai queue M/M/1 riêng là 50 ms (https://classes.engineering.wustl.edu/~jain/cse567-17/ftp/k_31asq.pdf). Queue chung không để worker rảnh trong khi queue bên cạnh có việc chờ. Suy luận: least-outstanding-requests ở load balancer tiến gần queue chung hơn random.",
        },
        {
          t: "**Giới hạn độ dài queue** — queue đầy thì từ chối sớm thay vì để request chờ quá timeout.",
          why: "SRE book khuyên queue ngắn so với thread pool, ví dụ 50% hoặc ít hơn, để server từ chối sớm khi không theo kịp (https://sre.google/sre-book/addressing-cascading-failures/). Ví dụ con số trong sách xem Adaptive Concurrency Limit.",
        },
        {
          t: "**Đo thời gian chờ trong queue** riêng với thời gian xử lý.",
          why: "AWS Builders' Library khuyên ghi thời gian request nằm trong queue vào metric và đặt trần cho thời gian đó (https://builder.aws.com/content/3Eun1EEyX6p2e3VYNyRLSJzLuMV/using-load-shedding-to-avoid-overload). Service time không đổi mà latency tăng là dấu hiệu queue đang dài ra.",
        },
        {
          t: "**M/M/1 là mô hình thô** — arrival theo Poisson, service time phân phối mũ, một server.",
          why: "Đó là giả định của bảng kết quả M/M/1 (https://classes.engineering.wustl.edu/~jain/cse567-17/ftp/k_31asq.pdf). Suy luận: traffic thật thường dồn cục hơn Poisson nên con số thật có thể tệ hơn; dùng mô hình để thấy hình dạng đường cong, rồi đo bằng load test. Xem Load testing.",
        },
      ],
    },
    {
      title: "Mô phỏng một queue (Python, chạy được)",
      code: {
        lang: "python",
        lines: [
          "import random",
          "",
          "def simulate(service_ms, rho, n=200_000, seed=1):",
          ["    rnd = random.Random(seed)", "Cố định seed để chạy lại ra cùng kết quả."],
          ["    lam, mu = rho / service_ms, 1 / service_ms", "λ = tốc độ đến, μ = tốc độ phục vụ, ρ = λ/μ."],
          "    t = free_at = 0.0",
          "    times = []",
          "    for _ in range(n):",
          ["        t += rnd.expovariate(lam)", "Khoảng cách giữa hai request phân phối mũ: arrival Poisson."],
          ["        start = max(t, free_at)", "Server bận thì request chờ tới lúc server rảnh."],
          "        free_at = start + rnd.expovariate(mu)",
          ["        times.append(free_at - t)", "Latency = chờ trong queue + xử lý."],
          "    times.sort()",
          "    return sum(times) / n, times[int(0.99 * n)]",
          "",
          "for rho in (0.5, 0.8, 0.9, 0.95):",
          "    mean, p99 = simulate(10.0, rho)",
          ["    print(f\"rho={rho} mean={mean:.1f}ms p99={p99:.1f}ms\")", "Trung bình/p99: 20,0/91,8; 49,7/236,0; 98,6/485,8; 220,4/1194,3 ms (Python 3.14)."],
        ],
      },
    },
  ],
  tips: [
    "Ước lượng số máy thì chia cho utilization mục tiêu (ví dụ 70%), không chia cho 100% công suất đo được.",
    "Bị hỏi \"CPU mới 85% sao đã chậm\" thì trả lời bằng đường cong 1/(1 − ρ): chậm là do chờ trong queue.",
  ],
  cards: [
    ["Service time 10 ms, utilization 90%: latency trung bình theo M/M/1?", "10 / (1 − 0,9) = 100 ms, gấp 10 lần service time; phần lớn là chờ trong queue."],
    ["Vì sao một queue chung cho hai worker tốt hơn hai queue riêng?", "Không worker nào rảnh khi còn việc chờ. Ở utilization 80%: 27,8 ms so với 50 ms."],
    ["Vì sao nên giới hạn độ dài queue?", "Queue dài chỉ cộng thêm thời gian chờ; request chờ quá timeout của client là việc làm phí. Từ chối sớm tốt hơn."],
  ],
});
