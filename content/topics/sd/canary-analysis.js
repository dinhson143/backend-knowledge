BK.topic({
  id: "canary-analysis",
  track: "sd",
  section: "sd-core",
  title: "Canary analysis và progressive delivery",
  goal: "Chạy canary so với baseline, chọn metric và quyết định tiến, dừng hay rollback",
  needs: ["deployment-safety", "observability"],
  tldr: {
    t: "Canary là deploy **một phần, có thời hạn** rồi đánh giá. So canary với **baseline cùng cỡ, deploy cùng lúc** trên vài metric lấy từ SLI; xấu thì tự rollback, không rõ thì dừng.",
    why: "Google SRE thấy khoảng 70% sự cố đến từ thay đổi trên hệ thống đang chạy; cách chặn là rollout dần, phát hiện nhanh, rollback an toàn (https://sre.google/sre-book/introduction/). Canary chỉ tiêu một phần nhỏ error budget vì thiệt hại tỉ lệ với traffic tiếp xúc bản lỗi (https://sre.google/workbook/canarying-releases/).",
  },
  story: {
    problem: "Canary 5% được so với số liệu tuần trước; lỗi tăng lẫn vào dao động giờ cao điểm nên bản lỗi lên 100%.",
    idea: "Chạy baseline cùng cỡ cạnh canary, so vài metric SLI bằng phép thử thống kê, tự quyết tiến hay rollback.",
    tradeoff: "Rollout kéo dài nhiều giờ, cần metric tách theo phiên bản và đủ traffic mới ra kết luận.",
  },
  diagrams: [
    {
      src: "content/svg/canary-analysis-baseline.svg",
      caption: "Canary và baseline cùng cỡ nhận mỗi bên 5% traffic; phép thử thống kê so hai bên rồi quyết định tăng bậc, abort hay dừng.",
      source: "https://spinnaker.io/docs/guides/user/canary/best-practices/",
    },
  ],
  sections: [
    {
      title: "Một lượt progressive rollout",
      flow: true,
      points: [
        {
          t: "**Deploy canary và baseline** cùng cỡ, cùng lúc, cạnh bản production.",
          why: "Spinnaker khuyên luôn so canary với baseline tương đương deploy cùng lúc: cùng cỡ, cùng loại và lượng traffic, baseline chạy đúng bản production (https://spinnaker.io/docs/guides/user/canary/best-practices/). Cách này loại bớt yếu tố gây nhiễu như thời gian làm ấm cache hay kích thước heap, chỉ còn phiên bản và cấu hình là khác. Muốn thử bản mới với traffic thật trước cả canary, xem Shadow Traffic & Traffic Mirroring.",
        },
        {
          t: "**Chuyển phần nhỏ traffic** sang canary, ví dụ 5–10%.",
          why: "Argo Rollouts đặt tỉ lệ bằng bước `setWeight`. Không có traffic routing thì tỉ lệ xấp xỉ theo số replica: 10 replica ở 10% là 1 pod canary (https://argo-rollouts.readthedocs.io/en/stable/features/canary/).",
        },
        {
          t: "**Chờ và đo** đủ lâu, đủ điểm dữ liệu, phủ cả giờ tải cao.",
          why: "Canary phải đại diện cho toàn bộ deploy; lỗi hiệu năng có khi chỉ lộ dưới tải cao (https://sre.google/workbook/canarying-releases/). Spinnaker cần ít nhất 50 điểm time series mỗi metric, gợi ý bắt đầu với canary 3 giờ, phân tích mỗi giờ (https://spinnaker.io/docs/guides/user/canary/best-practices/).",
        },
        {
          t: "**Quyết định**: đạt thì tăng bậc, trượt thì abort, không rõ thì dừng.",
          why: "Phân tích trượt làm rollout abort, canary weight về 0. Kết quả inconclusive (không khớp điều kiện đạt hay trượt) làm rollout dừng ở bước hiện tại, chờ người resume hoặc abort (https://argo-rollouts.readthedocs.io/en/stable/features/analysis/).",
        },
        {
          t: "**Lên 100%** qua vài bậc, mỗi bậc lặp lại đo và quyết định.",
          why: "Mỗi bậc sau có nhóm canary lớn hơn để tăng độ tin cậy. Thiệt hại tỉ lệ với lượng traffic gặp bản lỗi, nên lỗi lộ ở bậc nào thì abort ở bậc đó (https://sre.google/workbook/canarying-releases/). Ghép canary thành wave theo AZ và region: xem Wave Deployment & Bake Time.",
        },
      ],
    },
    {
      title: "Chọn metric đánh giá",
      table: {
        head: ["Metric", "Bắt được gì", "Bẫy"],
        rows: [
          {
            cells: ["Tỉ lệ lỗi theo phiên bản", "Exception, 5xx, timeout do code mới", "Lỗi của dependency chung tăng ở cả hai nhóm"],
            why: "Google SRE khuyên bắt đầu từ SLI khi chọn metric canary (https://sre.google/workbook/canarying-releases/). Metric phải gắn nhãn phiên bản để tách canary khỏi baseline.",
          },
          {
            cells: ["Độ trễ p99 theo phiên bản", "Truy vấn chậm, lock, GC dài", "Cần đủ request thì p99 mới ổn định"],
            why: "Phần trăm cao dao động mạnh khi ít mẫu, nên canary ít traffic cần đo lâu hơn. Kayenta so phân phối bằng Mann-Whitney U thay vì so một con số (https://spinnaker.io/docs/guides/user/canary/judge/).",
          },
          {
            cells: ["CPU, memory của container", "Rò bộ nhớ, vòng lặp nóng", "CPU cả máy bị process khác kéo lên"],
            why: "Metric phải quy được về thay đổi; CPU toàn máy chịu ảnh hưởng của process không liên quan (https://sre.google/workbook/canarying-releases/). Đo theo container của từng phiên bản.",
          },
          {
            cells: ["Metric nghiệp vụ: đơn hoàn tất, đăng nhập thành công", "Lỗi logic vẫn trả 200", "Ít sự kiện nên cần thời gian dài"],
            why: "Bản mới tính sai giá vẫn trả 200 nên metric hạ tầng không thấy. Đặt metric nghiệp vụ quan trọng làm critical: Kayenta cho điểm 0 ngay khi một critical metric trượt (https://spinnaker.io/docs/guides/user/canary/judge/).",
          },
        ],
      },
    },
    {
      title: "Đọc kết quả canary",
      points: [
        {
          t: "**So cùng lúc với baseline**, không so trước và sau khi deploy.",
          why: "Bản thân thời gian làm metric đổi: giờ cao điểm, batch job, traffic theo mùa. So trước–sau thì khó tách suy giảm do code khỏi dao động tự nhiên (https://sre.google/workbook/canarying-releases/).",
        },
        {
          t: "**Vài metric từ SLI**, không quá khoảng một chục.",
          why: "Thêm metric có lợi ích giảm dần và tăng báo động giả; canary hay báo giả sẽ bị tắt hoặc bị lờ đi. Ngưỡng quá chặt cho báo giả, quá lỏng cho bản lỗi qua (https://sre.google/workbook/canarying-releases/).",
        },
        {
          t: "**Kiểm cả SLO tuyệt đối**, không chỉ chênh lệch giữa canary và baseline.",
          why: "Canary và baseline có thể dùng chung backend, frontend, mạng, kho dữ liệu nên cách ly không trọn vẹn. Canary xấu có thể kéo cả baseline xấu theo, làm chênh lệch nhỏ mà hệ thống vẫn hỏng (https://sre.google/workbook/canarying-releases/).",
        },
        {
          t: "**Một canary mỗi lúc** cho cùng một service.",
          why: "Hai canary chồng nhau làm nhiễu tín hiệu của nhau và tăng tải nhận thức cho người trực (https://sre.google/workbook/canarying-releases/).",
        },
        {
          t: "**Canary cả thay đổi cấu hình**, không chỉ bản build mới.",
          why: "Google SRE thấy phần lớn sự cố bắt đầu từ lần đẩy binary hoặc cấu hình, và coi cấu hình, dữ liệu là thành phần của bản release (https://sre.google/workbook/canarying-releases/). Bật flag theo phần trăm là canary ở tầng cấu hình. Validate và rollout config: xem Dynamic Config: rollout như deploy.",
        },
        {
          t: "**Thử metric mới ở chế độ dry-run** trước khi cho nó chặn rollout.",
          why: "Argo Rollouts có `dryRun`: metric vẫn được đo và ghi kết quả nhưng không ảnh hưởng trạng thái rollout (https://argo-rollouts.readthedocs.io/en/stable/features/analysis/). Nhờ vậy chỉnh ngưỡng mà không làm hỏng các lần deploy thật.",
        },
      ],
    },
    {
      title: "Các bậc canary với Argo Rollouts",
      intro: "Mẫu chỉ cho thấy cách điều khiển bậc; `success-rate` là AnalysisTemplate định nghĩa metric và ngưỡng đạt bằng `successCondition`.",
      code: {
        lang: "yaml",
        lines: [
          "strategy:",
          "  canary:",
          "    steps:",
          ["    - setWeight: 10", "10% traffic sang canary"],
          ["    - pause: {duration: 30m}", "có duration thì tự đi tiếp"],
          "    - analysis:",
          "        templates:",
          ["        - templateName: success-rate", "trượt thì abort, weight về 0"],
          "    - setWeight: 50",
          ["    - pause: {}", "không duration: dừng tới khi promote tay"],
        ],
      },
    },
  ],
  tips: [
    {
      t: "Nói canary: baseline cùng cỡ chạy cùng lúc, vài metric SLI, ngưỡng tự rollback, và inconclusive thì dừng.",
      why: "Câu \"cho 5% traffic rồi xem dashboard\" thiếu đối chứng và quy tắc quyết định. Người phỏng vấn muốn nghe ai hay cái gì quyết định rollback và dựa trên số nào.",
    },
  ],
  cards: [
    [
      "Vì sao không so canary với số liệu trước khi deploy?",
      "Metric tự dao động theo giờ và tải. So cùng lúc với baseline cùng cỡ mới tách được ảnh hưởng của bản mới.",
    ],
    [
      "Vì sao baseline nên deploy mới thay vì dùng cụm production đang chạy?",
      "Cụm production khác canary ở cỡ, traffic, độ ấm cache, heap. Baseline mới cùng cỡ, cùng traffic thì khác biệt mới quy được về phiên bản.",
    ],
    [
      "Phân tích canary không ra kết luận thì làm gì?",
      "Dừng rollout ở bậc hiện tại, chờ người xem rồi resume hoặc abort. Không coi im lặng là đạt.",
    ],
  ],
});
