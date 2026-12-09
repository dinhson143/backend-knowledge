BK.topic({
  id: "dr-drill",
  track: "sd",
  section: "sd-core",
  title: "DR Drill & Backup Restore Test",
  goal: "Diễn tập failover region và restore backup, đo RTO và RPO đạt được thật",
  needs: ["multi-region", "chaos-engineering"],
  tldr: {
    t: "**DR drill** chạy thật đường khôi phục và bấm giờ từng bước. Diễn tập riêng hai đường: **failover** sang region dự phòng và **restore backup** khi dữ liệu hỏng.",
    why: "AWS đúc kết rằng chỉ đường khôi phục được chạy thường xuyên mới chạy được khi cần (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/testing-disaster-recovery.html). Replication chép cả lệnh xoá nhầm sang region kia, nên dữ liệu hỏng phải đi đường restore, một đường khác hẳn failover. Xem Backup Strategy & Immutable Backup.",
  },
  story: {
    problem: "Runbook DR chưa chạy lần nào; ngày region sập mới thấy region dự phòng thiếu quota và cấu hình lệch.",
    idea: "Định kỳ chạy failover và restore thật, ghi mốc thời gian, so với RTO và RPO đã cam kết.",
    tradeoff: "Drill tốn công cả đội và có thể gây gián đoạn ngắn; failover thật còn có thể mất dữ liệu.",
  },
  diagrams: [
    {
      src: "content/svg/dr-drill-timing.svg",
      caption: "Bấm giờ một lần failover drill từ T0 lúc gián đoạn tới T1 lúc khách ghi được, rồi so RTO và RPO đo được với mục tiêu.",
      source: "https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/testing-disaster-recovery.html",
    },
  ],
  sections: [
    {
      title: "Bấm giờ một lần failover drill",
      intro: "Sáu mốc biến một drill thành số đo RTO và RPO thật. Thiếu mốc nào thì con số báo cáo là ước đoán.",
      flow: true,
      points: [
        {
          t: "**Ghi T0** — lúc gián đoạn bắt đầu, không phải lúc quyết định failover.",
          why: "AWS định nghĩa RTO là độ trễ tối đa từ lúc gián đoạn tới lúc phục hồi (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html). Suy ra từ định nghĩa: thời gian phát hiện, gọi người và họp quyết định đều nằm trong RTO. Drill bắt đầu đồng hồ từ lúc tiêm lỗi mới đo được phần này.",
        },
        {
          t: "**Ghi điểm dữ liệu cuối** — đọc replication lag hoặc mốc restore được gần nhất ngay tại T0.",
          why: "RPO là khoảng thời gian tối đa kể từ recovery point cuối (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/business-continuity-plan-bcp.html). DB replicate sang region khác thường có metric lag; backup thì có mốc restore được gần nhất. Đọc ngay tại T0 thì biết RPO thật, không phải ước đoán.",
        },
        {
          t: "**Chạy runbook như thật** — người trực ca thực hiện, ghi mọi bước phải ứng biến.",
          why: "Người viết runbook tự chạy thì bỏ qua được chỗ mơ hồ mà người trực lúc 3 giờ sáng sẽ kẹt. Well-Architected yêu cầu dùng runbook trong lúc khôi phục để ghi lại vấn đề và sửa trước lần sau (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_planning_for_recovery_dr_tested.html).",
        },
        {
          t: "**Chuyển traffic bằng data plane** — bật tắt routing control, không sửa weight DNS lúc sự cố.",
          why: "Data plane thường có mục tiêu availability cao hơn control plane, nên AWS khuyên failover chỉ dùng thao tác data plane. Routing control của ARC (Application Recovery Controller) là health check làm công tắc; đổi weight bản ghi Route 53 là thao tác control plane (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html).",
        },
        {
          t: "**Ghi T1 khi khách ghi được** — synthetic check ghi rồi đọc lại qua endpoint mới.",
          why: "DB promote xong chưa phải hết gián đoạn: client còn giữ DNS cũ, pool còn connection cũ. AWS dặn kiểm DNS đã đổi và ghi được vào primary mới rồi mới mở lại traffic ghi, và hạ DNS TTL phía client xuống khoảng 5 giây (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html).",
        },
        {
          t: "**So với mục tiêu** — RTO đo được là T1 trừ T0; RPO đo được là dữ liệu đã mất.",
          why: "Vượt mục tiêu thì sửa trước lần drill kế: tự động hoá bước chậm nhất, giảm lag, hoặc báo nghiệp vụ rằng mục tiêu không đạt được với kiến trúc hiện tại. Lưu số đo mỗi lần để thấy xu hướng.",
        },
      ],
    },
    {
      title: "Ba kiểu diễn tập",
      table: {
        head: ["Kiểu", "Khi dùng", "Mất dữ liệu", "Lộ ra điều gì"],
        rows: [
          {
            cells: ["Switchover có kế hoạch", "Hai region cùng khoẻ, diễn tập định kỳ.", "Không mất.", "Cấu hình, quota, traffic ở region kia."],
            why: "Ví dụ Aurora Global Database chờ secondary đồng bộ xong mới đổi vai, nên RPO bằng 0. Vì vậy nó không diễn tập được đường mất dữ liệu (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html).",
          },
          {
            cells: ["Failover thật (`--allow-data-loss`)", "Region chính hỏng, hoặc drill sát thật nhất.", "Mất phần chưa replicate.", "Split brain, ghi lạc, tìm lại dữ liệu."],
            why: "Aurora chặn ghi ở region cũ (write fencing) chỉ theo kiểu best-effort, nên ghi vẫn có thể lọt vào region cũ gây split brain. Aurora thử chụp snapshot volume cũ để vớt dữ liệu chưa sang (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html).",
          },
          {
            cells: ["Restore từ backup", "Dữ liệu bị xoá nhầm, hỏng hoặc bị mã hoá.", "Từ recovery point tới lúc lỗi.", "Backup có restore được, mất bao lâu."],
            why: "Restore point-in-time của RDS tạo DB instance mới, không ghi đè bản gốc, nên runbook phải có bước trỏ app sang nó (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html). Active/active vẫn cần bài này vì lỗi dữ liệu đã chép sang mọi region (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html).",
          },
        ],
      },
    },
    {
      title: "Restore test tự động",
      points: [
        {
          t: "**Restore định kỳ theo lịch**, chọn recovery point ngẫu nhiên, không chỉ bản mới nhất.",
          why: "AWS Backup restore testing chạy restore theo lịch, chọn bản mới nhất hoặc ngẫu nhiên trong cửa sổ 1 tới 365 ngày, và đo thời gian restore. AWS khuyên dành riêng một account cho restore test (https://docs.aws.amazon.com/aws-backup/latest/devguide/restore-testing.html).",
        },
        {
          t: "**Kiểm dữ liệu sau restore**, không dừng ở trạng thái job `COMPLETED`.",
          why: "Job xong chỉ nghĩa là có bản sao, chưa chắc dữ liệu đọc được. AWS Backup bắn event `COMPLETED` qua EventBridge; hàm kiểm tra chạy truy vấn mẫu rồi gọi `PutRestoreValidationResult`. Bản restore được giữ 1 tới 168 giờ cho bước này rồi tự xoá (https://docs.aws.amazon.com/aws-backup/latest/devguide/restore-testing-validation.html, https://docs.aws.amazon.com/aws-backup/latest/devguide/restore-testing.html).",
        },
        {
          t: "**Đo cả lúc DB chạy chậm sau restore**, không chỉ lúc instance báo available.",
          why: "Sau restore, volume RDS còn nạp block từ S3 ngầm; trong lúc đó DB chạy nhưng chưa đủ hiệu năng (https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html). RTO tính tới lúc phục vụ được tải thật.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Region dự phòng lệch cấu hình** là lỗi drill hay bắt nhất: AMI, quota, secret, parameter group, alarm.",
      why: "AWS dặn kiểm AMI và service quota ở region DR và dùng AWS Config bắt drift (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/testing-disaster-recovery.html). Cluster DB được promote hay bản restore cũng không tự mang cấu hình của primary cũ, như parameter group và alarm (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html, https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/USER_PIT.html).",
    },
    {
      t: "**Ít đường khôi phục, chạy thường xuyên** tốt hơn nhiều đường hiếm khi chạy.",
      why: "Secondary đủ sức ở lần thử trước có thể không còn chịu nổi tải hiện tại, hoặc quota region đã thiếu (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/testing-disaster-recovery.html). Quy định ngành tài chính có thể yêu cầu hệ thống tier-0 chuyển region định kỳ để quy trình DR luôn được chạy (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html).",
    },
    {
      t: "**Bấm tay để bắt đầu, phần sau tự chạy**; auto failover theo health check dễ mất dữ liệu vì báo động giả.",
      why: "Failover luôn có RTO và RPO khác 0, nên failover khi không cần là tự chịu mất mát. AWS khuyên quyết định bằng người nhưng tự động hoá các bước để bắt đầu chỉ như bấm một nút (https://docs.aws.amazon.com/whitepapers/latest/disaster-recovery-workloads-on-aws/disaster-recovery-options-in-the-cloud.html).",
    },
    {
      t: "**Diễn tập cả failback** về region gốc, vì đó là lần chuyển thứ hai trong cùng sự cố.",
      why: "Region cũ phải khoẻ lại và đồng bộ xong mới chuyển về được mà không mất dữ liệu; với Aurora, dựng lại secondary mất vài phút tới vài giờ tuỳ dung lượng (https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-global-database-disaster-recovery.html).",
    },
  ],
  tips: [
    "Hỏi \"DR của bạn có chạy không\" thì kể số đo từ drill gần nhất: T0, T1, dữ liệu mất, bước chậm nhất.",
    "Nói rõ bài DR nào kiểm failover, bài nào kiểm restore, vì failover và restore hỏng theo những cách khác nhau.",
  ],
  cards: [
    [
      "RTO đo trong drill tính từ lúc nào?",
      "Từ lúc gián đoạn bắt đầu, nên gồm cả thời gian phát hiện và quyết định, tới lúc khách ghi được qua endpoint mới.",
    ],
    [
      "Vì sao switchover chưa đủ để diễn tập DR?",
      "Switchover chờ đồng bộ nên không mất dữ liệu; nó không kiểm split brain, ghi lạc và việc vớt dữ liệu chưa replicate.",
    ],
    [
      "Restore job báo `COMPLETED` đã đủ chưa?",
      "Chưa. Phải truy vấn kiểm dữ liệu, đo thời gian tới lúc chịu tải thật, và kiểm cấu hình của bản restore.",
    ],
  ],
  related: ["replica-lag", "split-brain"],
});
