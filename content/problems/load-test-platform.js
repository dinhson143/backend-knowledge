BK.problem({
  id: "load-test-platform",
  level: 2,
  title: "Khung load test và capacity planning cho nền tảng API",
  summary: "Chứng minh hệ thống đạt mục tiêu throughput/latency trước release, chạy lặp lại được, so sánh trước/sau và biến kết quả thành ngưỡng pass/fail trong CI.",
  topics: ["load-testing", "observability", "numbers", "resilience", "deployment-safety"],
  fr: [
    "Định nghĩa kịch bản tải và mục tiêu (RPS, p95, tỉ lệ lỗi) cho từng API",
    "Chạy test theo bậc tải từ pipeline hoặc bằng tay, trên môi trường cô lập",
    "Seed dữ liệu giống thật và dọn sau khi chạy",
    "So kết quả với baseline và trả pass/fail cho CI",
    "Từ kết quả lập capacity plan (số instance, headroom)",
  ],
  nfr: [
    {
      t: "**Lặp lại được**: cùng kịch bản, dữ liệu, cấu hình thì ra kết quả so sánh được",
      why: "So trước/sau chỉ có nghĩa khi chỉ một biến đổi. Dữ liệu được seed từ snapshot có phiên bản, cấu hình hệ thống và kịch bản được lưu kèm kết quả để chạy lại đúng.",
    },
    {
      t: "**Bộ sinh tải không phải nút cổ chai**",
      why: "Nếu máy sinh tải bão hoà CPU hoặc cạn VU thì số đo phản ánh bộ sinh tải, không phải hệ thống. Cần theo dõi chính generator và số iteration bị bỏ.",
    },
    {
      t: "Không làm hỏng môi trường dùng chung",
      why: "Test ghi dữ liệu và chiếm tài nguyên. Phải có ranh giới rõ: môi trường riêng hoặc namespace riêng, dữ liệu gắn nhãn để dọn, nút dừng khẩn.",
    },
    {
      t: "Kết quả máy đọc được và có ngưỡng",
      why: "Pass/fail phải do máy quyết định để chặn release. Con số không có ngưỡng thì không ai biết đạt hay chưa.",
    },
  ],
  capacity: "Giả định: đỉnh dự kiến 2.000 RPS, kế hoạch với headroom 50% = 3.000 RPS. Bước tìm điểm gãy cho thấy một instance giữ p95 trong mục tiêu ở khoảng 250 RPS, nên cần 3.000 / 250 = 12 instance, thêm 1 dự phòng lỗi = 13. Một generator sinh tối đa khoảng 1.000 RPS ổn định thì cần 3, thêm 1 dự phòng = 4. Dữ liệu seed 10 triệu dòng × 1 KB ≈ 10 GB. Một lần chạy: warmup 5 phút + 5 bậc × 5 phút ≈ 30 phút.",
  entities: ["Scenario", "TestRun", "LoadStep", "Baseline", "Threshold", "Report"],
  api: [
    "POST /runs { scenarioId, targetEnv, steps:[{rps,duration}], baselineId? }",
    "GET /runs/{id} → { state: running|passed|failed|aborted, verdicts }",
    "POST /runs/{id}/abort",
    "POST /baselines { runId } — gắn kết quả đạt làm baseline mới",
  ],
  hldWhy: [
    "**Run Controller** nhận run, tạo generator và chia đều tải, vì một máy sinh tải không đủ và phải dừng được khi vượt ngưỡng an toàn.",
    "**Generator** chạy open model theo lịch đến cố định, để server chậm không làm tải tự giảm.",
    "**Seed job** nạp dữ liệu từ snapshot có phiên bản vào môi trường test, để mọi lần chạy bắt đầu cùng trạng thái.",
    "**Metrics store** nhận số đo từ cả generator lẫn hệ thống, để đối chiếu tải đặt, tải thật và saturation phía server.",
    "**Baseline + Evaluator** so kết quả với lần đạt trước theo ngưỡng, và trả pass/fail cho CI.",
  ],
  hld: {
    id: "hld-load-test-platform",
    title: "HLD — Khung load test",
    h: 380,
    scenario: "CI gọi Run Controller; generator bắn tải vào môi trường test đã seed; số đo về Metrics store; Evaluator so với baseline.",
    context: "Mỗi run chạy theo bậc RPS, đo cả phía generator lẫn phía hệ thống, và chỉ kết luận khi generator không là nút cổ chai.",
    nodes: [
      { id: "ci", x: 70, y: 90, label: "CI" },
      { id: "ctrl", x: 270, y: 90, label: "Run Controller", w: 150 },
      { id: "gen", x: 270, y: 260, label: "Generators", s: "open model" },
      { id: "sut", x: 500, y: 260, label: "Hệ thống test", s: "môi trường cô lập" },
      { id: "seed", x: 500, y: 90, label: "Seed job", s: "snapshot" },
      { id: "metrics", x: 700, y: 175, label: "Metrics store" },
      { id: "eval", x: 700, y: 330, label: "Evaluator", s: "baseline" },
    ],
    links: [
      ["ci", "ctrl"],
      ["ctrl", "seed"],
      ["ctrl", "gen"],
      ["gen", "sut"],
      ["seed", "sut"],
      ["gen", "metrics"],
      ["sut", "metrics"],
      ["metrics", "eval"],
      ["eval", "ci"],
    ],
    variants: [
      {
        name: "Một lần chạy đạt",
        steps: [
          {
            note: "CI tạo run; controller **seed dữ liệu** từ snapshot trước khi bắn tải.",
            msgs: [
              ["ci", "ctrl", "POST /runs · build 412"],
              ["ctrl", "seed", "restore snapshot v7"],
              ["seed", "sut", "10M dòng", "ok"],
            ],
            set: { sut: "snapshot v7" },
            detail: "Dữ liệu nhỏ làm planner chọn plan khác production nên số đo không đại diện. Mỗi run restore từ cùng snapshot để các lần chạy so sánh được.",
          },
          {
            note: "**Warmup** riêng ở tải thấp, không tính vào kết quả.",
            msgs: [["ctrl", "gen", "warmup 200 RPS · 5 phút"], ["gen", "sut", "200 RPS"]],
            detail: "Cache lạnh, JIT và connection pool chưa nóng làm p99 đầu run cao bất thường. Cắt phần warmup khỏi số đo để khỏi coi đó là hồi quy.",
          },
          {
            note: "Chạy **các bậc RPS tăng dần**; mỗi bậc giữ đủ lâu để ổn định.",
            msgs: [
              ["ctrl", "gen", "step 500 → 1000 → 2000 → 3000"],
              ["gen", "sut", "arrival rate cố định"],
              ["gen", "metrics", "p95, dropped_iterations", "ok"],
              ["sut", "metrics", "CPU, pool active/pending", "ok"],
            ],
            detail: "Open model giữ tốc độ đến, nên khi hệ thống chậm hàng đợi dài ra và độ trễ lộ thật. Ghi cả `dropped_iterations` để biết tải thật có đạt mức đặt không.",
          },
          {
            note: "Evaluator so với **baseline** và ngưỡng; CI nhận kết quả.",
            msgs: [
              ["metrics", "eval", "số đo theo bậc"],
              ["eval", "ci", "passed · p95 +3% so baseline", "ok"],
            ],
            lesson: "Seed cố định, tải theo lịch, đo hai phía, kết luận bằng ngưỡng máy đọc được.",
            detail: "Ngưỡng gồm mức tuyệt đối (p95, tỉ lệ lỗi) và mức tương đối so baseline với biên nhiễu. Chỉ gắn run đạt làm baseline mới, bằng thao tác có chủ đích.",
          },
        ],
      },
      {
        name: "Generator thành nút cổ chai",
        steps: [
          {
            note: "Một generator chạy hết CPU, **hết VU**, tải thật thấp hơn tải đặt.",
            msgs: [["gen", "sut", "đặt 1500, thật 1100"], ["gen", "metrics", "dropped_iterations tăng", "warn"]],
            set: { gen: "CPU 98%" },
            bad: ["gen"],
            detail: "Hệ thống trông khoẻ vì chưa từng nhận đủ tải. Báo pass lúc này là kết luận sai.",
          },
          {
            note: "Evaluator thấy tải thật lệch tải đặt nên **huỷ kết quả** và yêu cầu thêm generator.",
            msgs: [["metrics", "eval", "thật/đặt = 0.73"], ["eval", "ctrl", "invalid · scale generators", "warn"]],
            detail: "Quy tắc: run không hợp lệ nếu CPU generator vượt ngưỡng hoặc `dropped_iterations` tăng ngay từ bậc thấp. Controller chia lại tải qua nhiều generator rồi chạy lại.",
          },
          {
            note: "Chạy lại với 3 generator, tải thật bằng tải đặt.",
            msgs: [["ctrl", "gen", "3 generators × 500"], ["gen", "sut", "1500 RPS", "ok"], ["eval", "ci", "passed", "ok"]],
            lesson: "Đo cả công cụ đo: generator cũng là hệ thống có giới hạn.",
            detail: "Phân tán generator cần đồng hồ đồng bộ để gộp số đo và phải gộp bucket histogram, không trung bình percentile của từng máy.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Mô hình tải nào?",
      bad: "Vài trăm VU lặp liên tục.",
      good: "Open model với RPS cố định.",
      great: "Open model theo bậc, kèm kiểm tra tải thật bằng tải đặt.",
      why: {
        bad: "Closed model (mỗi VU chờ request trước xong mới gửi tiếp) tự giảm tải khi server chậm, nên che mất điểm gãy; k6 gọi hiện tượng này là coordinated omission (https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/open-vs-closed/). Số VU cũng không cho biết hệ thống nhận bao nhiêu RPS, nên không so được với mục tiêu 2.000 RPS.",
        good: "Tốc độ đến độc lập với thời gian phục vụ, giống người dùng thật. Nhưng không biết generator có thực sự đạt tốc độ đó không.",
        great: "Bậc tăng dần (500 → 3.000 RPS) cho thấy điểm gãy và headroom. k6 ghi `dropped_iterations` khi hết VU rảnh để bắt đầu lượt mới, nghĩa là tải thật thấp hơn tải đặt (https://grafana.com/docs/k6/latest/using-k6/scenarios/concepts/dropped-iterations/). Chỉ số này tăng cả khi hệ thống chậm đi, nên phải đọc cùng CPU generator mới biết lỗi nằm ở phía nào.",
      },
    },
    {
      q: "Dữ liệu test thế nào?",
      bad: "Dùng vài dòng mẫu.",
      good: "Seed bằng script sinh dữ liệu ngẫu nhiên.",
      great: "Restore snapshot có phiên bản, phân bố giống thật, dữ liệu ghi gắn nhãn run để dọn.",
      why: {
        bad: "Bảng nhỏ nằm gọn trong cache và planner chọn plan khác bảng lớn, nên độ trễ đo được thấp hơn thật.",
        good: "Đủ số dòng nhưng phân bố khoá và độ lệch (hot key) khác thật thì chỉ mục, cache và lock hành xử khác.",
        great: "Snapshot cố định cho kết quả so sánh được qua các run. Nhãn run cho phép xoá phần test ghi mà không đụng dữ liệu người khác trong môi trường dùng chung.",
      },
    },
    {
      q: "Đọc kết quả và so baseline?",
      bad: "Nhìn latency trung bình.",
      good: "Ngưỡng p95 tuyệt đối trong CI.",
      great: "Ngưỡng tuyệt đối cộng so baseline có biên nhiễu, chạy lặp, gộp histogram bucket.",
      why: {
        bad: "Trung bình che đuôi chậm: phần lớn request nhanh kéo con số xuống, trong khi một nhóm nhỏ chậm gấp nhiều lần vẫn bị bỏ qua (https://sre.google/sre-book/service-level-objectives/). Một trang gọi nhiều request thì khả năng ít nhất một request rơi vào đuôi càng tăng theo số request, nên người dùng gặp đuôi thường hơn con số gợi ý.",
        good: "Ngưỡng trượt làm k6 trả mã thoát khác 0 cho CI, `abortOnFail` dừng test ngay khi trượt (https://grafana.com/docs/k6/latest/using-k6/thresholds/). Nhưng hồi quy chậm dần từng release vẫn lọt dưới ngưỡng tuyệt đối.",
        great: "So với baseline bắt hồi quy nhỏ; chạy nhiều lần để ước lượng nhiễu của chính môi trường. Percentile không trung bình được nên phải gộp bucket histogram rồi tính (https://prometheus.io/docs/practices/histograms/).",
      },
    },
    {
      q: "Lập capacity plan?",
      bad: "Nhân đôi số instance cho chắc.",
      good: "Lấy đỉnh dự kiến chia cho RPS mỗi instance tại điểm gãy.",
      great: "Dùng RPS giữ được SLO của một instance, cộng headroom và N+1, kiểm lại ở thành phần phụ thuộc.",
      why: {
        bad: "Gấp đôi không dựa trên số đo nào: có thể thừa máy, hoặc vẫn thiếu khi nút cổ chai là DB chứ không phải app.",
        good: "Có dựa trên số đo, nhưng điểm gãy là nơi hệ thống đã vi phạm SLO. Chia theo mức đó thì lúc chạy đỉnh mọi instance đều đang ở bờ vực, không còn chỗ cho đỉnh bất ngờ hay một instance chết.",
        great: "Lấy 250 RPS mỗi instance (còn giữ p95), chia 3.000 RPS đã có headroom 50% được 12, cộng N+1 thành 13 instance. Mỗi instance mở pool kết nối riêng, nên 13 pool cộng lại có thể vượt số kết nối DB xử lý hiệu quả; HikariCP khuyên pool nhỏ vì DB chỉ chạy song song cỡ số lõi (https://github.com/brettwooldridge/HikariCP/wiki/About-Pool-Sizing). Khi DB đã bão hoà, thêm instance app chỉ dời nghẽn xuống DB.",
      },
    },
  ],
  sims: ["retry-storm", "lb"],
  tiers: [
    {
      title: "Một run chạy đúng, có ngưỡng",
      angle: "Thiết kế tối thiểu: một generator, một kịch bản, trả pass/fail.",
      points: [
        {
          t: "Open model, tải theo bậc, warmup riêng.",
          why: "Warmup 5 phút ở tải thấp loại nhiễu của cache lạnh, JIT và pool kết nối chưa mở đủ, để p99 đầu run không bị tính là hồi quy. Xem Load testing.",
        },
        {
          t: "Ngưỡng tuyệt đối: tỉ lệ lỗi và p95, p99.",
          why: "Khi ngưỡng trượt, k6 thoát với mã khác 0 nên CI chặn release mà không cần người đọc biểu đồ (https://grafana.com/docs/k6/latest/using-k6/thresholds/).",
        },
        "Chạy trên môi trường riêng với dữ liệu seed đủ lớn, không chạy vào production.",
      ],
    },
    {
      title: "Sinh tải gấp 100 lần",
      angle: "Một máy không đủ: bộ sinh tải trở thành hệ thống phân tán cần giám sát.",
      points: [
        {
          t: "Nhiều generator, controller chia đều tải và gộp số đo.",
          why: "Một generator ổn định khoảng 1.000 RPS, nên 3.000 RPS cần 3 máy cộng 1 dự phòng. Mỗi máy nhận một phần tốc độ đến; khi gộp số đo phải cộng bucket histogram chứ không trung bình percentile. k6 Operator chạy test phân tán trên Kubernetes (https://grafana.com/docs/k6/latest/set-up/set-up-distributed-k6/).",
        },
        {
          t: "Tự kiểm generator: CPU, `dropped_iterations`, tỉ lệ tải thật/đặt.",
          why: "Generator bão hoà thì hệ thống chưa từng nhận đủ tải, nên số đo đẹp là giả. Evaluator đánh dấu run không hợp lệ thay vì kết luận về hệ thống.",
        },
        "Test từ cùng vùng mạng với hệ thống để loại nhiễu đường truyền; kịch bản riêng cho độ trễ qua internet.",
      ],
    },
    {
      title: "Run chết giữa chừng",
      angle: "Generator, hệ thống hoặc dữ liệu hỏng trong lúc chạy.",
      points: [
        {
          t: "Generator chết giữa run thì đánh dấu run không hợp lệ, không tính từ phần còn lại.",
          why: "Tải giảm đột ngột làm số đo đẹp giả. Phát hiện bằng tải thật so tải đặt theo từng bậc, rồi chạy lại cả run cho sạch.",
        },
        {
          t: "Ngưỡng an toàn tự dừng: tỉ lệ lỗi hoặc saturation vượt mức thì abort.",
          why: "Đi tiếp lên bậc cao khi hệ thống đã gãy chỉ đè sập môi trường dùng chung mà không thêm thông tin. Trong k6, đặt `abortOnFail` cho threshold thì test dừng ngay khi ngưỡng trượt.",
        },
        "Run lặp để ước lượng nhiễu: kết quả nằm trong biên nhiễu thì không coi là hồi quy.",
      ],
    },
    {
      title: "Ranh giới và quyền hạn",
      angle: "Test đủ mạnh để gây hại nên cần cô lập, kiểm soát và dấu vết.",
      points: [
        {
          t: "Ranh giới môi trường: chỉ chạy được vào target nằm trong allowlist, tài khoản riêng cho test.",
          why: "Sai target thành tự DoS production. Allowlist ở controller, không để người chạy nhập địa chỉ tuỳ ý.",
        },
        "Dữ liệu test gắn nhãn run, có job dọn; không dùng dữ liệu thật của người dùng.",
        {
          t: "Quan sát hai phía và lưu kèm run: phiên bản build, cấu hình, snapshot, kịch bản.",
          why: "Có đủ bốn thứ này thì mới chạy lại đúng run cũ và audit được ai chạy gì lúc nào. Số đo RED của hệ thống (tốc độ request, lỗi, độ trễ) và độ bão hoà pool đặt cạnh số đo generator để biết nghẽn ở phía nào.",
        },
      ],
    },
    {
      title: "Từ kết quả tới kế hoạch",
      angle: "Biến số đo thành quyết định dung lượng và giữ nó đúng theo thời gian.",
      points: [
        {
          t: "Capacity plan: RPS giữ SLO mỗi instance, cộng headroom và N+1.",
          why: "Với số trong bài: 3.000 / 250 = 12, cộng 1 thành 13 instance. Kế hoạch chỉ đúng khi DB và downstream chịu được tải đó, vì chúng thường là nút cổ chai thật.",
        },
        "Baseline cập nhật có chủ đích sau mỗi thay đổi lớn; lưu lịch sử để vẽ xu hướng theo release.",
        {
          t: "Chi phí: test đầy đủ trước release lớn, bản nhẹ cho mỗi PR, generator dùng máy tạm.",
          why: "Một run đầy đủ chiếm khoảng 30 phút và 4 generator, quá nặng cho mỗi PR. Smoke test (vài phút, một bậc tải) bắt lỗi lớn sớm; bản đầy đủ chạy theo lịch hoặc trước release.",
        },
        "Cập nhật kịch bản khi API đổi; kịch bản lỗi thời cho kết quả đẹp mà vô nghĩa.",
      ],
    },
  ],
});
