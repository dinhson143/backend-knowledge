BK.topic({
  id: "security-detection",
  track: "sd",
  section: "sd-core",
  title: "Security Monitoring & Detection",
  goal: "Chọn nguồn log bảo mật, viết detection rule và giảm false positive để cảnh báo đáng tin",
  needs: ["sec-audit-logging", "slo-alerting"],
  tldr: {
    t: "Security monitoring gom **log control plane, audit và mạng** về một chỗ, chạy **detection rule** và phát hiện bất thường, rồi tinh chỉnh để mỗi cảnh báo đáng được người xem.",
    why: "Ghi log chưa đủ: không ai đọc thì xâm nhập vẫn lọt. Nhiều nguồn quan trọng mặc định không bật hoặc chỉ giữ ngắn, nên phải chọn và bật trước khi cần. Ghi sự kiện nào và chống sửa log: xem Audit log và log bảo mật. Phát hiện trên host và container bằng syscall: xem Runtime Security & Threat Detection.",
  },
  story: {
    problem: "Access key bị lộ, kẻ tấn công tạo user mới và tắt logging; ba tuần sau team mới biết qua hoá đơn.",
    idea: "Bật đúng nguồn log, viết rule cho hành vi nguy hiểm đã biết, dùng phát hiện bất thường cho phần còn lại.",
    tradeoff: "Rule rộng gây báo động giả làm người trực bỏ qua; rule hẹp bỏ sót kỹ thuật mới.",
  },
  diagrams: [
    {
      src: "content/svg/security-detection-pipeline.svg",
      caption: "Từ log tới cảnh báo bảo mật: gom về kho tách quyền, chuẩn hoá trường, chạy rule, gắn ngữ cảnh rồi gửi đúng kênh.",
      source: "https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-concepts.html",
    },
  ],
  sections: [
    {
      title: "Nguồn log và mặc định cần biết",
      table: {
        head: ["Nguồn", "Ghi gì", "Mặc định"],
        rows: [
          {
            cells: ["CloudTrail management events", "Lời gọi API quản trị trên tài khoản AWS.", "Event history giữ 90 ngày; muốn giữ lâu phải tạo trail."],
            why: "Event history là bản ghi bất biến 90 ngày của management events trong một Region (https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-concepts.html). Organization trail gom log mọi account về account log riêng: xem Multi-account AWS với Organizations.",
          },
          {
            cells: ["CloudTrail data events", "Thao tác trên dữ liệu như đọc, ghi object S3.", "Không bật; trail mặc định chỉ ghi management events."],
            why: "Trail và event data store mặc định ghi management events, không ghi data events hay Insights events (https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-concepts.html). Thiếu data events thì không biết ai đã tải dữ liệu ra.",
          },
          {
            cells: ["Google Cloud Audit Logs", "Admin Activity, System Event, Data Access.", "Admin Activity luôn ghi; Data Access tắt, trừ BigQuery."],
            why: "Admin Activity và System Event không tắt được; Data Access tắt mặc định vì sinh nhiều dữ liệu, phải bật riêng cho từng dịch vụ (https://docs.cloud.google.com/logging/docs/audit).",
          },
          {
            cells: ["Kubernetes audit log", "Request tới kube-apiserver: ai, verb nào, resource nào.", "Không có `--audit-policy-file` thì không ghi gì."],
            why: "Rule khớp đầu tiên trong policy quyết level; level `Request` trở lên ghi cả request body (https://kubernetes.io/docs/tasks/debug/debug-cluster/audit/). Vì vậy đặt Secret ở `Request` trở lên là chép nội dung secret vào log. Bốn level và cách dùng audit log để bắt `exec` vào pod: xem Runtime Security & Threat Detection.",
          },
          {
            cells: ["Log mạng và DNS", "Kết nối ra vào và tên miền máy chủ đã tra.", "Tuỳ nền tảng; phải bật nếu muốn tự phân tích."],
            why: "GuardDuty tự đọc VPC Flow Logs và DNS query log qua luồng riêng, không cần bạn bật; nhưng nó không giữ log đó cho bạn tra (https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_data-sources.html).",
          },
        ],
      },
    },
    {
      title: "Hai cách phát hiện",
      table: {
        head: ["Cách", "Bắt tốt", "Điểm yếu"],
        rows: [
          {
            cells: ["Detection rule", "Hành vi nguy hiểm đã biết: dùng root, tắt trail, gỡ MFA.", "Chỉ bắt điều đã viết thành rule."],
            why: "Sigma là định dạng rule mở, viết một lần rồi chuyển sang truy vấn của nhiều SIEM; ví dụ chính thức của nó bắt dùng root credential trong CloudTrail (https://sigmahq.io/docs/guide/about.html). SIEM (Security Information and Event Management) là hệ gom log và chạy rule bảo mật.",
          },
          {
            cells: ["Phát hiện bất thường", "Hành vi lệch hồ sơ thường ngày: API lạ, vùng lạ, IP độc hại.", "Cần thời gian học baseline, khó giải thích vì sao báo."],
            why: "GuardDuty dựng hồ sơ user và role từ CloudTrail, VPC Flow Logs, DNS log, và so với danh sách IP, tên miền độc hại (https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_data-sources.html). AWS khuyên bật GuardDuty ở mọi Region, kể cả nơi không có resource.",
          },
        ],
      },
    },
    {
      title: "Từ log tới cảnh báo",
      flow: true,
      points: [
        {
          t: "**Gom về một nơi tách quyền** — log của mọi account, cluster, app đổ về kho mà workload không sửa được.",
          why: "Kẻ tấn công chiếm account workload thường xoá dấu vết ở đó trước. CloudTrail ký digest file mỗi giờ (SHA-256, RSA) để phát hiện log bị sửa hoặc xoá (https://docs.aws.amazon.com/awscloudtrail/latest/userguide/cloudtrail-log-file-validation-intro.html).",
        },
        {
          t: "**Chuẩn hoá trường** — ai, hành động, đối tượng, nguồn IP, kết quả về cùng tên trường.",
          why: "Rule viết trên tên trường chung chạy được cho mọi nguồn. Không chuẩn hoá thì mỗi nguồn cần một bản rule riêng và dễ sót.",
        },
        {
          t: "**Chạy rule và phát hiện bất thường**, gắn mỗi rule với kỹ thuật tấn công nó bắt.",
          why: "MITRE ATT&CK là kho tactic và technique của kẻ tấn công dựa trên quan sát thực tế (https://attack.mitre.org/). Gắn rule vào technique cho thấy kỹ thuật nào chưa có rule nào bắt.",
        },
        {
          t: "**Gắn mức và ngữ cảnh** — asset nào, owner nào, thường ngày có xảy ra không.",
          why: "GuardDuty chia mức theo giá trị: Critical 9.0–10.0 là có thể đang có attack sequence, High 7.0–8.9 là resource đã bị chiếm và đang bị lạm dụng (https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_findings-severity.html).",
        },
        {
          t: "**Gửi đúng kênh có runbook** — mức cao gọi người trực, mức thấp vào hàng đợi xem ban ngày.",
          why: "Cùng nguyên tắc với alert vận hành: chỉ page khi cần người hành động ngay. Xem SLO & Alerting thực chiến. Sự cố bảo mật đã xác nhận thì chạy quy trình riêng: xem Security Incident Response.",
        },
      ],
    },
    {
      title: "Giảm false positive",
      points: [
        {
          t: "**Suppression rule hẹp và làm sau**, chỉ cho finding đã nhiều lần xác nhận là báo giả.",
          why: "GuardDuty khuyên tạo suppression rule một cách phản ứng, chỉ cho finding lặp lại false positive (https://docs.aws.amazon.com/guardduty/latest/ug/findings_suppression-rule.html). Finding bị chặn vẫn sinh nhưng tự lưu trữ 90 ngày, không gửi tới Security Hub CSPM hay EventBridge.",
        },
        {
          t: "**Lọc theo loại finding và đúng asset**, không tắt cả nhóm finding.",
          why: "Ví dụ chính thức: chặn `Recon:EC2/Portscan` chỉ cho instance chạy scanner lỗ hổng. Rule quá rộng làm Extended Threat Detection mất tín hiệu để nối chuỗi tấn công nhiều bước (https://docs.aws.amazon.com/guardduty/latest/ug/findings_suppression-rule.html).",
        },
        {
          t: "**Khai báo nguồn tin cậy** để hoạt động hợp lệ đã biết không sinh cảnh báo.",
          why: "GuardDuty không sinh finding cho mục trong trusted IP list hoặc trusted entity list; mỗi account mỗi Region chỉ có một list mỗi loại (https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_upload-lists.html).",
        },
        {
          t: "**Mỗi rule có owner và đo tỉ lệ báo giả**; rule không ai xử lý thì sửa hoặc gỡ.",
          why: "Cảnh báo bị bỏ qua lâu ngày dạy người trực bỏ qua cả cảnh báo thật. Đây là thực hành vận hành, cùng tinh thần với alert fatigue ở SLO & Alerting thực chiến.",
        },
        {
          t: "**Cảnh báo cả khi nguồn log im lặng**, vì tắt logging là bước quen thuộc của kẻ tấn công.",
          why: "GuardDuty theo dõi management event như `CreateTrail` (https://docs.aws.amazon.com/guardduty/latest/ug/guardduty_data-sources.html). Một nguồn ngừng đổ log thì mọi rule trên nó im theo mà không ai biết.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Được hỏi phát hiện xâm nhập trên cloud: nói nguồn log cần bật, rule cho hành vi đã biết, anomaly, cách giảm báo giả.",
      why: "Người phỏng vấn muốn nghe bạn biết mặc định nào đang tắt, như data events hay Data Access log, chứ không chỉ kể tên dịch vụ.",
    },
  ],
  cards: [
    ["CloudTrail mặc định có ghi việc đọc object S3 không?", "Không. Đó là data event, phải bật riêng; mặc định chỉ có management events."],
    ["Google Cloud mặc định có ghi Data Access audit log không?", "Không, trừ BigQuery; phải bật riêng cho từng dịch vụ. Admin Activity thì luôn ghi."],
    ["Khi nào tạo suppression rule?", "Khi một finding lặp lại nhiều lần đã xác nhận là báo giả; lọc hẹp theo loại finding và asset cụ thể."],
  ],
});
