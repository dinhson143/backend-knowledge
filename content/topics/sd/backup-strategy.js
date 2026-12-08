BK.topic({
  id: "backup-strategy",
  track: "sd",
  section: "sd-core",
  title: "Backup Strategy & Immutable Backup",
  goal: "Chọn dữ liệu cần backup, đặt tần suất theo RPO và giữ bản sao bất biến ở account riêng",
  needs: ["multi-region"],
  tldr: {
    t: "**Backup strategy** trả lời: backup gì, bao lâu một lần theo **RPO**, giữ bao lâu, giữ ở đâu. Bản sao quan trọng phải **bất biến** và nằm ở account khác production.",
    why: "AWS Well-Architected yêu cầu phân loại nguồn dữ liệu theo mức quan trọng rồi chọn backup hay tái tạo theo RPO (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_identified_backups_data.html). Replication chép cả lệnh xoá nhầm nên không thay được backup. Xem Replication & Failover. Xem Silent Data Corruption & Scrubbing. Xem DR Drill & Backup Restore Test.",
  },
  story: {
    problem: "Kẻ tấn công chiếm quyền admin production, mã hoá database rồi xoá luôn backup cùng account.",
    idea: "Backup theo RPO của từng loại dữ liệu, copy sang account riêng, khoá bất biến trong suốt thời hạn giữ.",
    tradeoff: "Bản bất biến không xoá sớm được, kể cả khi đặt sai hạn giữ hay phải xoá dữ liệu cá nhân.",
  },
  diagrams: [
    {
      src: "content/svg/backup-strategy-plan.svg",
      caption: "Từ nguồn dữ liệu tới backup plan: phân loại theo RPO, bỏ phần dựng lại được, backup liên tục kèm snapshot, copy sang vault bất biến ở account khác.",
      source: "https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_identified_backups_data.html",
    },
  ],
  sections: [
    {
      title: "Từ nguồn dữ liệu tới backup plan",
      intro: "Năm bước biến danh sách nguồn dữ liệu thành một backup plan. Bước sau dùng kết quả của bước trước.",
      flow: true,
      points: [
        {
          t: "**Liệt kê mọi nguồn dữ liệu** — database, volume, file system, object storage, log và cấu hình.",
          why: "Anti-pattern đầu tiên AWS nêu là không biết hết nguồn dữ liệu và mức quan trọng của chúng (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_identified_backups_data.html). Well-Architected yêu cầu backup cả dữ liệu, ứng dụng và cấu hình (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/back-up-data.html).",
        },
        {
          t: "**Phân loại theo mức quan trọng** — mỗi nhóm dữ liệu có RPO và RTO riêng.",
          why: "Có dữ liệu cần RPO gần 0, có dữ liệu chịu mất một phần. Backup một số nguồn mà không dựa vào mức quan trọng là một anti-pattern AWS nêu (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_identified_backups_data.html).",
        },
        {
          t: "**Quyết định backup hay tái tạo** — cache, read replica, dữ liệu nạp từ S3 có thể dựng lại từ nguồn.",
          why: "Không backup thì phải có quy trình tái tạo rõ ràng và chạy xong trong RTO. AWS lấy ví dụ dữ liệu nạp từ S3 vào warehouse, ElastiCache và RDS read replica (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_identified_backups_data.html).",
        },
        {
          t: "**Đặt tần suất theo RPO** — kết hợp continuous backup cho point-in-time recovery (PITR) với snapshot định kỳ.",
          why: "Tần suất backup phải theo RPO; không đặt RPO hoặc tần suất không đạt RPO là anti-pattern (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_identified_backups_data.html). AWS Backup khuyên dùng cả rule continuous lẫn rule snapshot cho cùng tài nguyên (https://docs.aws.amazon.com/aws-backup/latest/devguide/point-in-time-recovery.html).",
        },
        {
          t: "**Đặt nơi giữ và hạn giữ** — copy sang account và region khác, khoá bất biến bản quan trọng.",
          why: "Backup plan của AWS Backup có rule copy sang region khác hoặc vault của account khác cùng AWS Organizations (https://docs.aws.amazon.com/aws-backup/latest/devguide/create-cross-account-backup.html). Hạn giữ theo yêu cầu pháp lý thì đặt thành min và max retention của vault.",
        },
      ],
    },
    {
      title: "Continuous backup hay snapshot",
      table: {
        head: ["Tiêu chí", "Continuous backup (PITR)", "Snapshot backup"],
        rows: [
          {
            cells: ["Restore tới", "Bất kỳ giây nào trong cửa sổ giữ.", "Đúng thời điểm chụp snapshot."],
            why: "Continuous backup chụp full một lần rồi backup transaction log liên tục; restore là phát lại log tới thời điểm chọn, chính xác tới 1 giây (https://docs.aws.amazon.com/aws-backup/latest/devguide/point-in-time-recovery.html).",
          },
          {
            cells: ["Giữ tối đa", "35 ngày.", "Tới 100 năm."],
            why: "Snapshot chụp được dày nhất mỗi giờ. Continuous backup không chuyển sang cold storage được vì cold storage cần giữ tối thiểu 90 ngày (https://docs.aws.amazon.com/aws-backup/latest/devguide/point-in-time-recovery.html).",
          },
          {
            cells: ["Copy sang account, region khác", "Với RDS và S3, bản copy thành snapshot, mất PITR.", "Copy được, lần đầu full, sau đó thường incremental."],
            why: "Với RDS, AWS Backup không copy được transaction log nên tạo snapshot rồi copy; với S3, bản copy ở region hay account khác restore về lúc tạo copy (https://docs.aws.amazon.com/aws-backup/latest/devguide/point-in-time-recovery.html, https://docs.aws.amazon.com/aws-backup/latest/devguide/cross-region-backup.html).",
          },
        ],
      },
    },
    {
      title: "Bảo vệ chính bản backup",
      table: {
        head: ["Lớp", "Chặn được", "Cách làm trên AWS"],
        rows: [
          {
            cells: ["Mã hoá", "Lộ dữ liệu khi bản backup bị chép ra ngoài.", "Mã hoá nguồn bằng KMS; vault đích dùng key riêng."],
            why: "Nguồn RDS đã mã hoá thì backup cũng mã hoá. Bản copy sang account khác được mã hoá lại bằng key của vault đích; tài nguyên không do AWS Backup quản lý đầy đủ cần customer managed key (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_secured_backups_data.html, https://docs.aws.amazon.com/aws-backup/latest/devguide/create-cross-account-backup.html).",
          },
          {
            cells: ["Tách security domain", "Một bộ credential bị lộ xoá được cả dữ liệu lẫn backup.", "Vault ở account riêng; logically air-gapped vault cho hệ quan trọng."],
            why: "Hai anti-pattern AWS nêu: cùng quyền truy cập cho backup và dữ liệu, và dùng chung security domain cho production và backup (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_secured_backups_data.html).",
          },
          {
            cells: ["Bất biến (WORM)", "Xoá sớm hoặc sửa hạn giữ, kể cả bởi root.", "Backup Vault Lock hoặc S3 Object Lock."],
            why: "WORM là write-once, read-many. Vault Lock từ chối mọi thao tác xoá backup hay đổi lifecycle trong vault đã khoá, kể cả của root user (https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html).",
          },
          {
            cells: ["Duyệt nhiều người", "Một người tự ý chạy restore độc hại.", "Multi-party approval của AWS Backup."],
            why: "Well-Architected đưa multi-party approval vào nhóm biện pháp cyber resilience cho thao tác khôi phục quan trọng (https://docs.aws.amazon.com/wellarchitected/latest/reliability-pillar/rel_backing_up_data_secured_backups_data.html).",
          },
        ],
      },
    },
  ],
  points: [
    {
      t: "**Governance mode** cho người đủ quyền IAM gỡ khoá; **compliance mode** hết grace time thì không ai gỡ được.",
      why: "Grace time của compliance mode tối thiểu 3 ngày (72 giờ); trong thời gian đó vẫn xoá hoặc đổi cấu hình lock được. Sau đó cả AWS cũng không gỡ được lock; vault chỉ xoá được khi rỗng (https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html).",
    },
    {
      t: "**Kiểm hạn giữ trước khi khoá**: hết grace time thì recovery point giữ \"Always\" trong vault compliance sẽ nằm đó mãi.",
      why: "AWS cảnh báo backup trong vault đã khoá không xoá được tới khi hết lifecycle, nên chi phí lưu trữ kéo dài nếu đặt sai (https://docs.aws.amazon.com/aws-backup/latest/devguide/vault-lock.html). Min và max retention của vault làm job có hạn giữ ngoài khoảng bị lỗi.",
    },
    {
      t: "**Chặn account đích rời Organization** bằng SCP (service control policy), nếu không nó mang theo bản backup.",
      why: "Account đích rời tổ chức vẫn giữ các backup đã nhận. AWS khuyên đặt SCP deny `organizations:LeaveOrganization` cho account đích (https://docs.aws.amazon.com/aws-backup/latest/devguide/create-cross-account-backup.html).",
    },
    {
      t: "**Backup chứa dữ liệu cá nhân** chỉ hết đi theo vòng đời, nên hạn giữ nên ngắn nhất đủ dùng.",
      why: "Bản bất biến không sửa được để xoá một người. Restore bản cũ thì phải chạy lại danh sách id đã xoá. Xem Privacy Engineering & GDPR.",
    },
  ],
  tips: [
    "Hỏi \"backup có an toàn không\": nêu RPO từng loại dữ liệu, account riêng, vault bất biến, lần restore test gần nhất.",
    "Đừng nói \"đã có replica ở 3 AZ\" khi bị hỏi backup; replica không quay về được trước lệnh xoá nhầm.",
  ],
  cards: [
    [
      "RDS cần RPO 5 phút và giữ 1 năm. Dùng rule nào?",
      "Continuous backup cho PITR trong tối đa 35 ngày, cộng snapshot định kỳ giữ 1 năm, copy sang account riêng.",
    ],
    [
      "Vì sao backup cùng account với production chưa đủ chống ransomware?",
      "Credential admin bị chiếm xoá được cả dữ liệu lẫn backup. Cần account riêng và vault khoá bất biến.",
    ],
    [
      "Governance mode và compliance mode của Vault Lock khác gì?",
      "Governance cho người đủ quyền IAM gỡ khoá. Compliance hết grace time thì không ai gỡ hay xoá sớm được.",
    ],
  ],
});
