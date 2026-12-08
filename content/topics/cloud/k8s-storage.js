BK.topic({
  id: "k8s-storage",
  track: "cloud",
  section: "cloud-k8s",
  title: "Kubernetes Storage: PV, PVC, CSI",
  goal: "Cấp volume bền cho pod bằng PVC và StorageClass, chọn đúng access mode và reclaim policy",
  needs: ["k8s-operations"],
  tldr: {
    t: "Pod xin dung lượng bằng **PVC**; **StorageClass** nhờ **CSI driver** tạo ổ thật và một PV (PersistentVolume) bind 1-1 với PVC. Volume sống tách khỏi pod nên pod chết dữ liệu vẫn còn.",
    why: "Binding PVC với PV là ánh xạ một-một qua `claimRef`, và claim không tìm được volume khớp thì nằm chờ mãi (https://kubernetes.io/docs/concepts/storage/persistent-volumes/). Không có PV sẵn thì cluster cấp PV động theo StorageClass mà PVC chỉ định.",
  },
  story: {
    problem: "Database chạy trong pod ghi vào filesystem của container; pod bị thay là mất sạch dữ liệu.",
    idea: "Tách “xin dung lượng” (PVC của dev) khỏi “ổ thật nằm đâu” (PV, StorageClass, CSI driver của admin).",
    tradeoff: "Ổ thật có giới hạn riêng: ổ block gắn một zone, một node; xoá sai PVC có thể xoá luôn ổ.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-storage-provisioning.svg",
      caption: "Dynamic provisioning với WaitForFirstConsumer: PVC chờ pod, scheduler chọn node, CSI driver tạo ổ cùng zone và PV, kubelet attach rồi mount.",
      source: "https://kubernetes.io/docs/concepts/storage/storage-classes/",
    },
  ],
  sections: [
    {
      title: "Các object storage",
      table: {
        head: ["Object", "Ai tạo", "Làm gì"],
        rows: [
          {
            cells: ["Volume `emptyDir`", "Khai trong pod spec", "Chỗ trống tạm, xoá khi pod rời node."],
            why: "`emptyDir` được tạo khi pod được gán vào node và bị xoá khi pod bị gỡ khỏi node đó (https://kubernetes.io/docs/concepts/storage/volumes/). Hợp cho file tạm, cache, không hợp cho dữ liệu cần giữ.",
          },
          {
            cells: ["PersistentVolume (PV)", "Admin hoặc provisioner", "Đại diện một ổ thật; thuộc cả cluster, không thuộc namespace."],
          },
          {
            cells: ["PersistentVolumeClaim (PVC)", "Dev, trong namespace", "Xin dung lượng và access mode, rồi bind với một PV."],
            why: "Pod chỉ trỏ tới PVC theo tên, nên manifest của app không cần biết ổ là EBS, NFS hay ổ của vendor nào.",
          },
          {
            cells: ["StorageClass", "Admin", "Khuôn cấp PV động: provisioner, reclaim policy, binding mode."],
            why: "Trường `provisioner` là bắt buộc và quyết định plugin nào tạo PV; `parameters` là tham số riêng của từng provisioner (https://kubernetes.io/docs/concepts/storage/storage-classes/).",
          },
          {
            cells: ["CSI driver", "Vendor, cài như add-on", "Plugin ngoài code Kubernetes, tạo và gắn ổ thật."],
            why: "CSI (Container Storage Interface) là chuẩn để orchestrator nói chuyện với mọi hệ storage. Trước đây plugin storage nằm “in-tree”, thêm hệ storage mới phải sửa code lõi Kubernetes (https://kubernetes.io/docs/concepts/storage/volumes/).",
          },
        ],
      },
    },
    {
      title: "Từ PVC tới volume trong pod",
      intro: "Năm bước của dynamic provisioning khi StorageClass dùng `WaitForFirstConsumer`, kiểu nên dùng cho ổ gắn theo zone.",
      flow: true,
      points: [
        {
          t: "**Tạo PVC** — ghi `storageClassName`, dung lượng và access mode; bỏ trống class thì dùng StorageClass mặc định.",
          why: "Class mặc định mang annotation `storageclass.kubernetes.io/is-default-class: \"true\"`; có nhiều class mặc định thì PVC nhận class tạo gần nhất (https://kubernetes.io/docs/concepts/storage/storage-classes/). Ghi `storageClassName: \"\"` là tắt dynamic provisioning cho PVC đó.",
        },
        {
          t: "**Chờ pod đầu tiên** — PVC ở `Pending` cho tới khi có pod dùng nó.",
          why: "Mặc định `volumeBindingMode` là `Immediate`: tạo ổ ngay khi có PVC, chưa biết pod sẽ lên node nào. Ổ chỉ truy cập được từ một zone thì pod có thể không xếp được (https://kubernetes.io/docs/concepts/storage/storage-classes/).",
        },
        {
          t: "**Scheduler chọn node** — xét requests, node selector, affinity, taint của pod như bình thường.",
          why: "Với `WaitForFirstConsumer`, PV được chọn hoặc tạo theo topology mà ràng buộc xếp lịch của pod cho phép, nên ổ nằm cùng zone với node.",
        },
        {
          t: "**CSI driver tạo ổ và PV** — PV mới bind với PVC, cả hai chuyển sang `Bound`.",
          why: "PV có bốn phase: `Available` (chưa bind), `Bound`, `Released` (PVC đã xoá, ổ chưa thu hồi), `Failed` (thu hồi tự động lỗi) (https://kubernetes.io/docs/concepts/storage/persistent-volumes/).",
        },
        {
          t: "**Kubelet gắn volume** — ổ được attach vào node rồi mount vào container theo `volumeMounts`.",
          why: "`volumeMode` mặc định là `Filesystem`: volume được mount thành thư mục. Đặt `Block` thì container nhận raw block device, không có filesystem.",
        },
      ],
    },
    {
      title: "Access mode",
      intro: "Access mode quyết định volume được mount từ bao nhiêu node hay pod; ổ thật chỉ hỗ trợ một số mode.",
      table: {
        head: ["Mode", "Mount được từ", "Lưu ý"],
        rows: [
          {
            cells: ["ReadWriteOnce (RWO)", "Một node, đọc ghi", "Nhiều pod cùng node vẫn cùng ghi được."],
            why: "RWO giới hạn theo node, không theo pod (https://kubernetes.io/docs/concepts/storage/persistent-volumes/#access-modes). Hai replica rơi vào cùng node có thể cùng ghi một ổ.",
          },
          {
            cells: ["ReadOnlyMany (ROX)", "Nhiều node, chỉ đọc", "Không bảo đảm ổ thật là chỉ đọc."],
            why: "Access mode dùng để ghép PVC với PV và giới hạn chỗ mount, nhưng **không** chặn ghi sau khi đã mount. PV khai ROX vẫn có thể ghi được.",
          },
          {
            cells: ["ReadWriteMany (RWX)", "Nhiều node, đọc ghi", "Cần storage mạng hỗ trợ, ví dụ NFS."],
            why: "Mỗi loại volume chỉ hỗ trợ một số access mode; NFS là ví dụ hỗ trợ nhiều client đọc ghi. Bảng plugin và mode hỗ trợ nằm ở https://kubernetes.io/docs/concepts/storage/persistent-volumes/#access-modes.",
          },
          {
            cells: ["ReadWriteOncePod (RWOP)", "Đúng một pod trong cả cluster", "Chỉ cho volume CSI; stable từ 1.29."],
            why: "Đây là mode duy nhất thật sự ràng buộc volume: chỉ một pod mount được. Cần sidecar CSI đủ mới, ví dụ csi-provisioner từ v3.0.0.",
          },
        ],
      },
    },
    {
      title: "Reclaim policy: xoá PVC thì ổ ra sao",
      table: {
        head: ["Policy", "Xoá PVC thì", "Dùng khi"],
        rows: [
          {
            cells: ["`Delete`", "Xoá cả PV lẫn ổ thật bên ngoài.", "Dữ liệu tạm, môi trường dev."],
            why: "PV cấp động thừa hưởng `reclaimPolicy` của StorageClass, và StorageClass không ghi trường này thì mặc định là `Delete` (https://kubernetes.io/docs/concepts/storage/storage-classes/).",
          },
          {
            cells: ["`Retain`", "PV thành `Released`, ổ thật và dữ liệu còn nguyên.", "Dữ liệu production cần giữ."],
            why: "PV `Released` không bind cho claim khác vì dữ liệu cũ còn trên ổ. Admin xoá PV, dọn hoặc giữ ổ, rồi tạo PV mới trỏ vào ổ nếu muốn dùng lại (https://kubernetes.io/docs/concepts/storage/persistent-volumes/#retain).",
          },
          {
            cells: ["`Recycle`", "Xoá sạch file rồi cho claim khác dùng lại.", "Không dùng; đã deprecated."],
            why: "Chỉ `nfs` và `hostPath` hỗ trợ. Cách thay thế được khuyên là dynamic provisioning.",
          },
        ],
      },
    },
    {
      title: "Vòng đời volume trong vận hành",
      points: [
        {
          t: "**Đang dùng thì không xoá được**: xoá PVC mà pod còn dùng thì PVC nằm `Terminating` tới khi pod thôi dùng.",
          why: "Finalizer `kubernetes.io/pvc-protection` giữ PVC lại, và `kubernetes.io/pv-protection` giữ PV đang bind (https://kubernetes.io/docs/concepts/storage/persistent-volumes/#storage-object-in-use-protection). Xem CRD & Operator Pattern.",
        },
        {
          t: "**Mở rộng PVC** bằng cách tăng `resources.requests.storage`, chỉ khi StorageClass có `allowVolumeExpansion: true`.",
          why: "Tính năng stable từ 1.24; chỉ tăng được, Kubernetes không hỗ trợ thu nhỏ PVC (https://kubernetes.io/docs/concepts/storage/persistent-volumes/#expanding-persistent-volumes-claims). Filesystem được mở rộng xong thì pod đang chạy thấy dung lượng mới.",
        },
        {
          t: "**StatefulSet** tạo một PVC cho mỗi pod từ `volumeClaimTemplates`; scale down hay xoá StatefulSet mặc định giữ PVC.",
          why: "Trường `persistentVolumeClaimRetentionPolicy` có `whenDeleted` và `whenScaled`, mỗi trường `Retain` (mặc định) hoặc `Delete`; stable từ 1.32 (https://kubernetes.io/docs/concepts/workloads/controllers/statefulset/#persistentvolumeclaim-retention). Xem Chạy ổn định trên Kubernetes.",
        },
        {
          t: "**VolumeSnapshot** chụp PVC tại một thời điểm; khôi phục bằng PVC mới có `dataSource` trỏ vào snapshot.",
          why: "VolumeSnapshot, VolumeSnapshotContent, VolumeSnapshotClass là CRD, không thuộc API lõi; chỉ chạy với CSI driver hỗ trợ và cần snapshot controller do bản phân phối cài (https://kubernetes.io/docs/concepts/storage/volume-snapshots/).",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Database trên Kubernetes thì nêu ba lựa chọn: StorageClass `WaitForFirstConsumer`, reclaim `Retain`, và backup ra ngoài cluster.",
      why: "Ổ block gắn một zone, nên node chết mà zone đó hết node thì pod nằm `Pending`. Xem EKS chuyên sâu. Snapshot cùng hệ storage không thay cho backup ở nơi khác.",
    },
    "PVC `Pending` thì chạy `kubectl describe pvc`: thiếu StorageClass, đang chờ pod đầu tiên, hoặc CSI driver lỗi.",
  ],
  cards: [
    ["RWO có ngăn hai pod cùng ghi một volume không?", "Không hẳn. RWO giới hạn theo node, hai pod cùng node vẫn ghi được. Cần đúng một pod thì dùng ReadWriteOncePod."],
    ["Vì sao ổ theo zone nên dùng `WaitForFirstConsumer`?", "`Immediate` tạo ổ khi chưa biết pod lên node nào, ổ có thể khác zone với node nên pod không xếp được."],
    ["Xoá PVC của database thì dữ liệu có mất không?", "Tuỳ reclaim policy. PV cấp động mặc định `Delete` nên ổ bị xoá; `Retain` giữ ổ, PV chuyển `Released`."],
  ],
});
