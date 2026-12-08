BK.topic({
  id: "universal-scalability-law",
  track: "sd",
  section: "sd-core",
  title: "Universal Scalability Law (USL)",
  goal: "Giải thích vì sao thêm máy có lúc làm throughput giảm và tìm điểm dừng thêm máy",
  needs: ["queueing-utilization", "horizontal-scaling"],
  tldr: {
    t: "**USL** mô tả throughput theo số node N bằng hai chi phí: **contention** (chờ tài nguyên chung) làm đường cong đi ngang, **coherency** (đồng bộ giữa các node) làm nó đi xuống.",
    why: "Công thức của Neil Gunther: C(N) = N / (1 + α(N − 1) + βN(N − 1)), với α là contention và β là coherency (https://www.perfdynamics.com/Manifesto/USLscalability.html). Số hạng β tăng theo N², nên tới một lúc nó lớn hơn phần lợi tuyến tính của N.",
  },
  story: {
    problem: "Cụm 32 node chậm hơn cụm 16 node, team vẫn thêm máy vì tin throughput tăng theo số máy.",
    idea: "Đo throughput ở vài mức N, fit α và β, rồi tính N* nơi đường cong đạt đỉnh.",
    tradeoff: "Model chỉ tóm tắt số đo; muốn đẩy đỉnh lên thì phải đổi thiết kế để giảm phần dùng chung.",
  },
  diagrams: [
    {
      src: "content/svg/universal-scalability-law-curve.svg",
      caption: "Đường C(N) với α = 0,03, β = 0,0005 đạt đỉnh ở N* ≈ 44 rồi đi xuống, so với đường tuyến tính và đường Amdahl tiến tới trần 1/α.",
      source: "https://www.perfdynamics.com/Manifesto/USLscalability.html",
    },
  ],
  table: {
    head: ["Trường hợp", "Đường throughput", "Nghĩa là"],
    rows: [
      {
        cells: ["α = 0, β = 0", "Tuyến tính: N node cho N lần throughput.", "Không có gì dùng chung, lý tưởng."],
        why: "Trang USL gọi đây là đường X(N) = γN, \"equal bang for the buck\" (https://www.perfdynamics.com/Manifesto/USLscalability.html).",
      },
      {
        cells: ["α > 0, β = 0", "Tăng chậm dần rồi đi ngang ở trần 1/α.", "Contention: các node chờ nhau qua một điểm tuần tự."],
        why: "Với β = 0 và γ = 1, USL trùng định luật Amdahl, và N* là vô hạn (https://www.perfdynamics.com/Manifesto/USLscalability.html). Trần 1/α là của throughput chuẩn hoá C(N); throughput tuyệt đối thì trần là γ/α. Xem Concurrency, Parallelism & Amdahl.",
      },
      {
        cells: ["α > 0, β > 0", "Lên đỉnh ở N* rồi đi xuống (retrograde).", "Coherency: thêm node làm mọi node tốn thêm công đồng bộ."],
        why: "β là độ trễ để dữ liệu nhất quán giữa các tài nguyên phân tán qua trao đổi điểm-điểm (https://www.perfdynamics.com/Manifesto/USLscalability.html). Suy luận: mỗi node trao đổi với N − 1 node còn lại, tổng cỡ N(N − 1) lượt, đúng dạng số hạng β.",
      },
    ],
  },
  sections: [
    {
      title: "Ba tham số và điểm đỉnh",
      table: {
        head: ["Tham số", "Đo cái gì", "Giảm bằng cách"],
        rows: [
          {
            cells: ["γ (concurrency)", "Throughput của một node, tức X(1).", "Làm mỗi node nhanh hơn; γ không đổi vị trí đỉnh."],
            why: "γ chỉ kéo giãn trục y và không có mặt trong công thức N* (https://www.perfdynamics.com/Manifesto/USLscalability.html). Fit γ cùng α, β nên không cần đo riêng X(1).",
          },
          {
            cells: ["α (contention)", "Phần thời gian xếp hàng chờ tài nguyên dùng chung.", "Bớt lock chung, bớt hàng đợi chung, chia nhỏ tài nguyên."],
            why: "Trang USL định nghĩa α là chờ hoặc xếp hàng vì tài nguyên dùng chung (https://www.perfdynamics.com/Manifesto/USLscalability.html). Xem Queueing Theory: utilization & latency cho cách hàng đợi làm latency tăng.",
          },
          {
            cells: ["β (coherency)", "Chi phí giữ dữ liệu nhất quán giữa các node.", "Bớt dữ liệu mà mọi node cùng phải thấy giống nhau."],
            why: "Suy luận: chia dữ liệu để mỗi node chỉ giữ phần riêng làm giảm lượng trao đổi giữa các node. Xem Sharding & Partitioning.",
          },
          {
            cells: ["N* (đỉnh)", "Số node cho throughput lớn nhất: √((1 − α)/β).", "Giảm β đẩy đỉnh ra xa nhất."],
            why: "Công thức N_max = √((1 − α)/β) lấy từ trang USL (https://www.perfdynamics.com/Manifesto/USLscalability.html). Quá N* thì thêm node làm tổng throughput giảm, không chỉ tăng chậm.",
          },
        ],
      },
    },
    {
      title: "Dùng USL với số đo thật",
      flow: true,
      points: [
        {
          t: "**Đo nhiều mức tải** — load test ở ít nhất sáu mức N, ghi throughput ổn định mỗi mức.",
          why: "Trang USL khuyên có ít nhất nửa tá điểm dữ liệu (https://www.perfdynamics.com/Manifesto/USLscalability.html). Suy luận: N có thể là số node, số thread hoặc số user ảo, miễn cố định các yếu tố khác. Xem Load testing.",
        },
        {
          t: "**Fit α, β, γ** bằng hồi quy phi tuyến, không ép đường cong đi qua mọi điểm.",
          why: "Script mẫu USLcalc.r dùng `nls()` của R; Excel không fit thẳng hàm hữu tỉ nên phải biến đổi nghịch đảo (https://www.perfdynamics.com/Manifesto/USLscalability.html). Điểm lệch xa model thì kiểm lại phép đo trước khi kết luận model sai.",
        },
        {
          t: "**Đọc hệ số** — α lớn thì tìm điểm tuần tự, β lớn thì tìm chỗ các node phải đồng bộ với nhau.",
          why: "Hai hệ số chỉ ra hai loại sửa khác nhau. Suy luận: α lớn thường ứng với lock hoặc một database chung; β lớn ứng với broadcast, invalidation, quorum trải trên mọi node.",
        },
        {
          t: "**Đặt trần scale** dưới N* và tính lại sau mỗi thay đổi kiến trúc lớn.",
          why: "Suy luận: autoscaling không biết N*, nên trần số instance cần đặt tay theo kết quả fit. Xem Capacity Planning & Headroom.",
        },
      ],
    },
    {
      title: "Tính đường cong (Python, chạy được)",
      code: {
        lang: "python",
        lines: [
          "from math import sqrt",
          "",
          "def usl(n, alpha, beta):",
          ["    return n / (1 + alpha * (n - 1) + beta * n * (n - 1))", "Throughput chuẩn hoá: C(1) = 1."],
          "",
          "def peak(alpha, beta):",
          "    return sqrt((1 - alpha) / beta)",
          "",
          "a, b = 0.03, 0.0005",
          "for n in (1, 8, 16, 32, 44, 64, 128):",
          ["    print(n, round(usl(n, a, b), 1))", "In 1.0, 6.5, 10.2, 13.2, 13.6, 13.0, 9.9."],
          "assert round(peak(a, b)) == 44",
          ["assert usl(64, a, b) < usl(44, a, b)", "Quá đỉnh: 64 node kém 44 node."],
          ["assert usl(10**9, a, 0) < 1 / a", "β = 0: không đi xuống, chỉ chạm trần 1/α."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**USL mở rộng Amdahl**: Amdahl chỉ có contention, USL thêm coherency nên giải thích được đường đi xuống.",
      why: "Amdahl là trường hợp β = 0 của USL (https://www.perfdynamics.com/Manifesto/USLscalability.html). Với Amdahl, thêm node không bao giờ làm chậm đi; số đo thật đi xuống là dấu hiệu có β.",
    },
    {
      t: "**USL không chỉ cho máy**: N có thể là thread trong một process hoặc connection tới database.",
      why: "Trang USL gọi N là tải áp vào, X(N) là throughput tuyệt đối (https://www.perfdynamics.com/Manifesto/USLscalability.html). Suy luận: connection pool quá lớn cũng có thể làm throughput database giảm. Xem Connection Pool.",
    },
  ],
  tips: [
    "Bị hỏi \"thêm máy có tăng throughput mãi không\": nói contention làm đi ngang, coherency làm đi xuống, rồi chỉ phần dùng chung.",
  ],
  cards: [
    ["Contention và coherency khác nhau thế nào trong USL?", "Contention là chờ tài nguyên chung, làm throughput đi ngang. Coherency là đồng bộ giữa các node, tăng theo N² và làm throughput đi xuống."],
    ["Vì sao không có β thì USL không có điểm đỉnh?", "N* = √((1 − α)/β) tiến ra vô hạn khi β = 0; còn contention chỉ kéo throughput đi ngang về trần 1/α."],
    ["Vì sao Amdahl không giải thích được cụm 32 node chậm hơn 16 node?", "Amdahl chỉ có phần tuần tự nên throughput không bao giờ giảm. Giảm thật là do coherency, số hạng β mà USL thêm vào."],
  ],
});
