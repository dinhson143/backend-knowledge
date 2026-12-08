// Ranh giới: cách viết một microbenchmark đúng (warmup, dead-code elimination, JMH, benchstat cơ bản) ở
// code-microbenchmark; ngưỡng pass/fail của load test (`thresholds` của k6) ở load-testing.
// Topic này nói về việc biến benchmark thành cổng chặn trong CI: nhiễu, so A/B, chọn metric, đặt ngưỡng.
BK.topic({
  id: "perf-regression-ci",
  track: "sd",
  section: "sd-core",
  title: "Performance Regression Gate trong CI",
  goal: "Chặn hồi quy hiệu năng trong CI bằng benchmark ổn định, so A/B thống kê và ngưỡng",
  needs: ["code-microbenchmark", "load-testing"],
  tldr: {
    t: "**Performance regression gate**: CI chạy benchmark base và PR **trên cùng máy, xen kẽ**, so bằng kiểm định thống kê, chỉ đánh trượt khi chênh lệch vừa significant vừa vượt **ngưỡng** lớn hơn nhiễu.",
    why: "Thiếu một trong ba điều kiện thì gate hoặc đỏ ngẫu nhiên, hoặc để lọt hồi quy thật. Cách đo một benchmark cho đúng: xem Microbenchmark: JIT, JMH & Go bench.",
  },
  story: {
    problem: "Runner CI dùng chung dao động 10–20% giữa các lần chạy; ngưỡng 5% làm PR đỏ ngẫu nhiên.",
    idea: "Giảm nhiễu bằng máy riêng, chạy xen kẽ, so thống kê và đặt ngưỡng lớn hơn biên độ nhiễu.",
    tradeoff: "Job CI chậm hơn nhiều, cần máy riêng, và hồi quy nhỏ hơn ngưỡng vẫn lọt qua.",
  },
  diagrams: [
    {
      src: "content/svg/perf-regression-ci-gate.svg",
      caption: "Một lần performance gate: build base và PR, chạy xen kẽ trên cùng máy, so thống kê, áp ngưỡng rồi báo lên PR.",
      source: "https://pkg.go.dev/golang.org/x/perf/cmd/benchstat",
    },
  ],
  sections: [
    {
      title: "Một lần gate trong pull request",
      intro: "Năm bước từ lúc PR mở tới lúc gate xanh hoặc đỏ. Bỏ bước nào thì kết luận cuối không còn đáng tin.",
      flow: true,
      points: [
        {
          t: "**Build cả base và PR** trong cùng job, cùng compiler, cùng cờ build.",
          why: "So với số đo lưu từ tuần trước trên máy khác thì chênh lệch có thể đến từ máy, kernel hay compiler. Build lại base trong cùng job loại các biến đó; đây là suy luận thực hành.",
        },
        {
          t: "**Chạy xen kẽ** base và PR nhiều lần trên cùng một máy rảnh.",
          why: "benchstat khuyên chạy xen kẽ bản trước và sau thay vì chạy hết bản này rồi mới tới bản kia, trên máy rảnh, cắm điện, ít nguy cơ throttle nhiệt (https://pkg.go.dev/golang.org/x/perf/cmd/benchstat). Với Go, `go test -c` biên dịch sẵn binary để xen kẽ nhanh hơn.",
        },
        {
          t: "**So bằng kiểm định thống kê** — benchstat cho Go, `pyperf compare_to` cho Python.",
          why: "`pyperf compare_to` dùng Student's t-test hai phía và in \"not significant\" (https://pyperf.readthedocs.io/en/latest/cli.html). Cách đọc output benchstat: xem Microbenchmark: JIT, JMH & Go bench.",
        },
        {
          t: "**Áp ngưỡng độ lớn** — chỉ đỏ khi significant và chậm hơn quá ngưỡng.",
          why: "Significant chỉ nói chênh lệch có thật, không nói nó đáng kể. `pyperf compare_to --min-speed` đặt phần trăm tối thiểu để coi là khác biệt, mặc định 0% (https://pyperf.readthedocs.io/en/latest/cli.html).",
        },
        {
          t: "**Báo kết quả, lưu lịch sử** — comment lên PR, đẩy số đo vào chuỗi thời gian theo commit.",
          why: "Hồi quy 2% mỗi PR lọt qua ngưỡng 10% nhưng cộng dồn qua nhiều PR. Biểu đồ theo commit cho thấy độ trôi chậm mà gate từng PR không bắt được.",
        },
      ],
    },
    {
      title: "Nguồn nhiễu và cách giảm",
      table: {
        head: ["Nguồn nhiễu", "Triệu chứng", "Cách giảm"],
        rows: [
          {
            cells: ["Runner dùng chung trên VM", "Cùng code, hai lần chạy chênh hàng chục phần trăm.", "Self-hosted runner riêng cho benchmark."],
            why: "github-action-benchmark ghi các ví dụ của họ trên môi trường ảo dao động khoảng ±10–20%, và khuyên dùng self-hosted runner nếu biên độ đó không chấp nhận được (https://github.com/benchmark-action/github-action-benchmark).",
          },
          {
            cells: ["Tần số CPU đổi", "Lần chạy đầu nhanh, các lần sau chậm dần.", "Cố định governor, tắt Turbo Boost."],
            why: "`pyperf system tune` đặt governor `performance`, đặt `scaling_min_freq` bằng tần số tối đa và tắt Turbo Boost trên Intel qua `intel_pstate` (https://pyperf.readthedocs.io/en/latest/system.html).",
          },
          {
            cells: ["Scheduler và IRQ", "Context switch nhiều trên benchmark CPU-bound.", "Cô lập core bằng `isolcpus`, ghim IRQ sang core khác."],
            why: "Tài liệu pyperf ghi cô lập ít nhất một core cải thiện đáng kể độ ổn định; `tune` dừng `irqbalance` và đặt affinity cho IRQ. Không tắt ASLR bằng tay (https://pyperf.readthedocs.io/en/latest/system.html).",
          },
          {
            cells: ["Thứ tự chạy", "Bản chạy sau luôn chậm hơn vì máy đã nóng.", "Chạy xen kẽ base và PR."],
          },
        ],
      },
    },
    {
      title: "Chọn metric cho gate",
      table: {
        head: ["Metric", "Ổn định", "Bỏ sót"],
        rows: [
          {
            cells: ["Wall-clock time", "Thấp trên máy dùng chung.", "Không bỏ sót gì, nhưng nhiễu che hồi quy nhỏ."],
          },
          {
            cells: ["Số instruction (cachegrind)", "Rất cao, lặp lại được tới nhiều chữ số.", "Thời gian chờ I/O, lock; chỉ là xấp xỉ."],
            why: "SQLite đo bằng cachegrind vì kết quả lặp lại tới 7 chữ số có nghĩa trở lên, còn thời gian thực khó lặp lại quá một chữ số. Họ ghi số đó là xấp xỉ tốt nhưng không chính xác 100% và không tính thời gian I/O (https://sqlite.org/cpu.html).",
          },
          {
            cells: ["Số lần và số byte cấp phát", "Gần như tất định với cùng input.", "Không thấy hồi quy CPU thuần."],
            why: "Go in thống kê cấp phát bằng cờ `-benchmem` (https://pkg.go.dev/cmd/go#hdr-Testing_flags). Cấp phát tăng thường kéo GC tăng, nên đây là tín hiệu sớm rẻ; câu sau là suy luận.",
          },
          {
            cells: ["p99 latency từ load test", "Thấp, cần môi trường giống production.", "Hồi quy nhỏ trong một hàm."],
            why: "Load test bắt hồi quy cả hệ thống như truy vấn N+1 hay pool cạn mà microbenchmark không thấy. Cách đặt ngưỡng cho load test: xem Load testing.",
          },
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Chạy lại tới khi xanh** biến gate thành trò may rủi.",
          why: "Mỗi lần retry là thêm một cơ hội dương tính giả lọt qua; benchstat gọi lỗi này là multiple testing. Đỏ thì điều tra, không bấm retry.",
        },
        {
          t: "**Nhiều benchmark thì luôn có vài cái đỏ** dù code không đổi.",
          why: "Với alpha 0,05, benchstat nhắc khoảng 5% benchmark sẽ báo significant chỉ do ngẫu nhiên. Suite 100 benchmark thì trung bình 5 cái đỏ; nên gate theo geomean hoặc yêu cầu vượt ngưỡng độ lớn.",
        },
        {
          t: "**Ngưỡng mặc định quá lỏng** — tool chỉ báo khi chậm gấp đôi.",
          why: "github-action-benchmark mặc định `alert-threshold` là `200%` và `fail-on-alert` là `false`, nên mặc định chỉ cảnh báo, không đánh trượt job (https://github.com/benchmark-action/github-action-benchmark). Đo biên độ nhiễu của máy mình trước rồi đặt ngưỡng lớn hơn nó.",
        },
        {
          t: "**So baseline đo trên máy khác** — chênh lệch phần cứng bị đọc thành hồi quy.",
          why: "Lịch sử theo commit chỉ so được khi mọi điểm đo trên cùng loại máy. Đổi runner thì đặt lại baseline, đừng nối hai chuỗi số.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi chặn hồi quy hiệu năng: nói máy riêng, chạy xen kẽ, kiểm định thống kê, ngưỡng lớn hơn nhiễu, lịch sử theo commit.",
      why: "Câu trả lời yếu chỉ dừng ở \"thêm benchmark vào CI\". Người phỏng vấn muốn nghe vì sao benchmark trên CI hay báo nhầm và cách xử lý.",
    },
  ],
  cards: [
    [
      "Vì sao chạy xen kẽ base và PR thay vì chạy hết base rồi mới tới PR?",
      "Máy nóng dần, tần số CPU và tiến trình nền đổi theo thời gian; chạy tuần tự gán các thay đổi đó cho bản chạy sau.",
    ],
    [
      "Kết quả significant mà chỉ chậm 0,5%, có nên đánh trượt PR?",
      "Thường không. Significant chỉ nói chênh lệch có thật; gate cần thêm ngưỡng độ lớn, như `--min-speed` của pyperf.",
    ],
    [
      "Vì sao đếm instruction ổn định hơn đo thời gian, đổi lại mất gì?",
      "Cachegrind lặp lại tới nhiều chữ số, không phụ thuộc nhiễu máy. Đổi lại không thấy thời gian chờ I/O, lock, và chỉ là xấp xỉ.",
    ],
  ],
});
