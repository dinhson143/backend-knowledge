BK.topic({
  id: "delivery-metrics-dora",
  track: "sd",
  section: "sd-core",
  title: "Đo hiệu quả giao phần mềm (DORA)",
  goal: "Dùng các chỉ số DORA đo tốc độ và độ ổn định của việc giao phần mềm đúng cách",
  needs: ["deployment-safety"],
  tldr: {
    t: "DORA đo giao phần mềm bằng hai nhóm: **throughput** (lead time, tần suất deploy, thời gian hồi phục) và **instability** (tỉ lệ deploy lỗi, rework). Tốc độ và ổn định thường đi cùng nhau.",
    why: "Sách Accelerate (Forsgren, Humble, Kim) ban đầu có bốn chỉ số. Năm 2023 DORA đổi time to restore service thành failed deployment recovery time, năm 2024 thêm deployment rework rate thành năm chỉ số (https://dora.dev/insights/dora-metrics-history/).",
  },
  story: {
    problem: "Ban lãnh đạo ép \"deploy nhiều hơn\" hoặc so sánh đội, nên đội chia nhỏ deploy vô nghĩa và giấu sự cố để số đẹp.",
    idea: "Đo vài chỉ số cân bằng nhau trên từng service, dùng để biết nút thắt nằm ở đâu chứ không dùng để chấm điểm.",
    tradeoff: "Đo cần dữ liệu từ nhiều hệ thống, và chỉ số bị bóp méo ngay khi biến thành mục tiêu.",
  },
  diagrams: [
    {
      src: "content/svg/delivery-metrics-dora-timeline.svg",
      caption: "Năm chỉ số DORA đặt trên dòng thời gian commit và deploy của một service, chia hai nhóm throughput và instability.",
      source: "https://dora.dev/guides/dora-metrics/",
    },
  ],
  table: {
    head: ["Chỉ số", "Nhóm", "Đo cái gì"],
    rows: [
      ["Change lead time", "Throughput", "Từ commit tới chạy trên production"],
      ["Deployment frequency", "Throughput", "Bao lâu thì deploy một lần"],
      ["Failed deployment recovery time", "Throughput", "Từ deploy lỗi cần can thiệp tới khi khôi phục"],
      ["Change fail rate", "Instability", "Phần deploy phải rollback hoặc hotfix"],
      {
        cells: ["Deployment rework rate", "Instability", "Phần deploy không kế hoạch do sự cố production"],
        why: "Chỉ số này là phần bổ sung so với bốn chỉ số gốc (https://dora.dev/guides/dora-metrics/).",
      },
    ],
  },
  points: [
    {
      t: "**Đo theo từng service** — không gộp hay so sánh giữa hệ thống khác bản chất.",
      why: "Một batch job hằng tuần và một API thanh toán có nhịp deploy hợp lý khác nhau. Gộp trung bình che mất nút thắt thật (https://dora.dev/guides/dora-metrics/).",
    },
    {
      t: "**Dùng nhiều chỉ số cân nhau** — tăng tốc độ phải đi kèm theo dõi tỉ lệ lỗi.",
      why: "Chỉ ép deployment frequency thì đội chia nhỏ deploy vô nghĩa. Chỉ ép change fail rate thì đội ngại deploy. Hai nhóm tạo căng thẳng lành mạnh.",
    },
    {
      t: "**Goodhart** — chỉ số thành mục tiêu thì bị bóp méo.",
      why: "Dùng để cải thiện qua thời gian, không để xếp hạng đội. DORA khuyên chia sẻ trách nhiệm giữa dev, ops và release để không đổ lỗi.",
    },
    {
      t: "**Chỉ số là triệu chứng** — năng lực kỹ thuật mới là nguyên nhân.",
      why: "Nghiên cứu DORA gắn hiệu quả với năng lực như trunk-based development, CI, test tự động, deploy tự động, đội loosely coupled (https://dora.dev/capabilities/).",
    },
    {
      t: "**Reliability không phải chỉ số giao phần mềm thứ năm**, dù nhiều tài liệu cũ ghi vậy.",
      why: "Năm 2021 DORA mở rộng availability thành reliability và báo cáo năm đó gọi nó là chỉ số thứ năm. Trang lịch sử của DORA sửa lại: reliability đo hiệu quả vận hành, không đo việc giao phần mềm; chỉ số thứ năm hiện nay là deployment rework rate (https://dora.dev/insights/dora-metrics-history/).",
    },
    { t: "Bắt đầu đo thủ công từ dữ liệu có sẵn (Git, CI, công cụ sự cố).", why: "Chờ tích hợp hoàn hảo thì không bao giờ bắt đầu. DORA gợi ý mở đầu bằng trao đổi trong đội và bài Quick Check." },
  ],
  tips: [
    "Lead time dài thì xem CI chậm và PR lớn; fail rate cao thì xem test và canary.",
  ],
  cards: [
    [
      "DORA chia chỉ số thành hai nhóm nào?",
      "Throughput (lead time, deployment frequency, recovery time) và instability (change fail rate, rework rate).",
    ],
    [
      "Vì sao không đặt chỉ số DORA làm KPI xếp hạng đội?",
      "Chỉ số thành mục tiêu thì bị bóp méo (Goodhart) và các hệ thống khác nhau không so sánh được.",
    ],
    [
      "Tốc độ giao và độ ổn định đánh đổi nhau không?",
      "Không. DORA thấy các chỉ số tương quan thuận ở đa số đội: đội giỏi tốt cả năm chỉ số.",
    ],
  ],
});
