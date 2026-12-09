BK.topic({
  id: "k8s-backup-velero",
  track: "cloud",
  section: "cloud-k8s",
  title: "Backup & Restore Kubernetes (Velero)",
  goal: "Backup resource và volume của cluster bằng Velero, restore sang cluster khác",
  needs: ["k8s-operations", "backup-strategy"],
  tldr: {
    t: "**Velero** backup hai phần: **resource** Kubernetes đọc qua API server rồi lưu vào object storage, và **dữ liệu volume** bằng snapshot hoặc File System Backup. Restore được vào cluster khác dùng chung bucket.",
    why: "Object storage là nguồn sự thật: cluster mới trỏ vào cùng bucket thì Velero tự đồng bộ danh sách backup về (https://velero.io/docs/main/how-velero-works/). Backup không atomic, nên object đổi trong lúc chạy có thể bị sót. RPO, hạn giữ và bản bất biến nói chung xem Backup Strategy & Immutable Backup.",
  },
  story: {
    problem: "Ai đó xoá nhầm namespace production; manifest còn trong Git nhưng dữ liệu PVC và Secret tạo tay đã mất.",
    idea: "Định kỳ chụp cả resource lẫn volume ra bucket ngoài cluster, rồi restore theo namespace khi cần.",
    tradeoff: "Snapshot gắn với nhà cung cấp và region; chuyển sang nơi khác phải chép dữ liệu, chậm và tốn chỗ hơn.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-backup-velero-migration.svg",
      caption: "Chuyển app sang cluster khác bằng Velero: hai cluster dùng chung bucket, cluster đích đọc ở chế độ ReadOnly, đồng bộ object Backup rồi restore.",
      source: "https://velero.io/docs/main/migration-case/",
    },
  ],
  sections: [
    {
      title: "Velero backup gì, bằng cách nào",
      table: {
        head: ["Phần", "Velero làm gì", "Lưu ở đâu"],
        rows: [
          {
            cells: ["Resource Kubernetes", "Hỏi API server theo namespace, loại hoặc label.", "File nén trong object storage."],
            why: "Mỗi resource được lưu theo version ưu tiên của API server nguồn; cluster đích phải phục vụ đúng group/version đó thì restore mới chạy (https://velero.io/docs/main/how-velero-works/).",
          },
          {
            cells: ["Volume: snapshot của nhà cung cấp", "Gọi plugin chụp disk, ví dụ EBS.", "Trong hệ lưu trữ của nhà cung cấp."],
            why: "Snapshot là chụp một thời điểm nên nhất quán hơn đọc file. Plugin AWS và Azure không chuyển dữ liệu giữa region (https://velero.io/docs/main/migration-case/).",
          },
          {
            cells: ["Volume: CSI Snapshot Data Movement", "Chụp CSI snapshot rồi chép dữ liệu sang backup storage.", "Object storage, tách khỏi hệ lưu trữ gốc."],
            why: "CSI snapshot thường nằm cùng hệ lưu trữ với volume và không bền; data mover đọc snapshot, chép ra ngoài rồi xoá snapshot. Bật bằng `--snapshot-move-data` (https://velero.io/docs/main/csi-snapshot-data-movement/).",
          },
          {
            cells: ["Volume: File System Backup", "Đọc file của volume đang mount bằng Kopia.", "Object storage."],
            why: "Dùng cho volume không có snapshot như NFS, EFS, `emptyDir`; không hỗ trợ `hostPath`. Dữ liệu đọc từ filesystem đang chạy nên không cùng một thời điểm. Cần DaemonSet node-agent chạy root (https://velero.io/docs/main/file-system-backup/).",
          },
        ],
      },
      points: [
        {
          t: "**Schedule** dùng biểu thức cron; backup không đặt TTL thì hết hạn sau **30 ngày**.",
          why: "Lần backup đầu chạy sau một chu kỳ, không chạy ngay; tên backup là `<tên schedule>-<timestamp>`. Bộ dọn backup hết hạn mặc định chạy mỗi giờ (https://velero.io/docs/main/how-velero-works/).",
        },
        {
          t: "**Backup hook** chạy lệnh trong container trước và sau khi chụp, ví dụ `fsfreeze` để tạm chặn ghi lúc chụp.",
          why: "Khai bằng annotation `pre.hook.backup.velero.io/command` và `post.hook.backup.velero.io/command` trên pod. Timeout mặc định 30 giây, `on-error` mặc định `Fail` (https://velero.io/docs/main/backup-hooks/).",
        },
      ],
    },
    {
      title: "Restore sang cluster khác",
      intro: "Các bước theo tài liệu migration của Velero; bước sau cần bước trước xong.",
      flow: true,
      points: [
        {
          t: "**Backup ở cluster nguồn** — cài Velero trỏ vào một bucket, chạy backup theo schedule.",
          why: "Velero khuyên dùng scheduled backup cho migration, để luôn có bản gần nhất (https://velero.io/docs/main/migration-case/).",
        },
        {
          t: "**Cài Velero ở cluster đích** — trỏ vào cùng bucket và region, đặt location `ReadOnly`.",
          why: "`--access-mode=ReadOnly` chặn tạo hoặc xoá backup trong bucket lúc đang restore (https://velero.io/docs/main/migration-case/).",
        },
        {
          t: "**Chờ đồng bộ** — Velero đọc bucket và tạo lại object Backup ở cluster đích.",
          why: "Chu kỳ đồng bộ mặc định một phút, đổi bằng `--backup-sync-period`; kiểm bằng `velero backup describe` (https://velero.io/docs/main/migration-case/).",
        },
        {
          t: "**Restore** — chạy `velero restore create --from-backup`, đổi namespace bằng `--namespace-mappings` nếu cần.",
          why: "Velero restore theo thứ tự mặc định, bắt đầu từ CRD và namespace (https://velero.io/docs/main/restore-reference/). Với PV, Velero sửa luôn namespace của claim khi đổi namespace.",
        },
        {
          t: "**Kiểm kết quả** — xem `velero restore describe`, chạy restore hook, kiểm app đọc được dữ liệu.",
          why: "Exec hook của restore mặc định `on-error: Continue`: lỗi chỉ ghi log, restore vẫn chạy tiếp. Đặt `Fail` thì các hook còn lại dừng và restore thành `PartiallyFailed`. `velero restore describe` cho số `HooksFailed` (https://velero.io/docs/main/restore-hooks/).",
        },
      ],
    },
    {
      title: "Bẫy khi restore",
      points: [
        {
          t: "**Restore không ghi đè**: resource đã có ở cluster đích bị bỏ qua, trừ khi đặt `--existing-resource-policy=update`.",
          why: "Mặc định là `none`; `update` chỉ cố gắng hết mức, không bảo đảm. ServiceAccount là ngoại lệ, Velero gộp field của nó (https://velero.io/docs/main/restore-reference/).",
        },
        {
          t: "**Không restore sang Kubernetes cũ hơn** cluster nguồn; API đã đổi thì sửa resource trước khi chuyển.",
          why: "Tài liệu migration ghi rõ không hỗ trợ restore vào cluster chạy version cũ hơn bản backup (https://velero.io/docs/main/migration-case/).",
        },
        {
          t: "**Field sinh tự động bị bỏ**: `status` bị xoá, NodePort tự cấp bị bỏ trừ khi có `--preserve-nodeports`.",
          why: "Controller ở cluster đích sẽ tự tính lại `status`; NodePort cấp mới có thể khác cổng cũ mà client ngoài đang gọi (https://velero.io/docs/main/restore-reference/).",
        },
        {
          t: "**Restore thử định kỳ** vào cluster hay namespace riêng, không chờ tới lúc có sự cố.",
          why: "Lỗi như version API, snapshot khác region hay thiếu CRD chỉ lộ ra lúc restore. Cách bấm giờ và ghi kết quả một lần diễn tập xem DR Drill & Backup Restore Test.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi backup Kubernetes thì tách hai lớp: manifest dựng lại từ Git, còn dữ liệu volume và Secret tạo tay cần backup.",
  ],
  cards: [
    [
      "Velero backup resource và volume ở đâu?",
      "Resource thành file nén trong object storage. Volume thành snapshot của nhà cung cấp, hoặc dữ liệu chép ra object storage qua File System Backup hay data mover.",
    ],
    [
      "Cần chuyển app từ cluster AWS sang cluster ở nhà cung cấp khác. Snapshot EBS có dùng được không?",
      "Không. Velero không chuyển snapshot giữa nhà cung cấp; dùng File System Backup hoặc CSI Snapshot Data Movement để chép dữ liệu ra object storage.",
    ],
    [
      "Restore xong mà Deployment vẫn là bản cũ ở cluster đích. Vì sao?",
      "Restore mặc định bỏ qua resource đã tồn tại. Xoá trước hoặc đặt `--existing-resource-policy=update`.",
    ],
  ],
});
