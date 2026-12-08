BK.topic({
  id: "k8s-secrets-delivery",
  track: "cloud",
  section: "cloud-k8s",
  title: "Kubernetes Secrets: ESO & CSI Driver",
  goal: "Đưa secret từ secret store vào pod và xoay vòng mà không phải restart tay",
  needs: ["k8s-security", "secrets-management"],
  tldr: {
    t: "Secret gốc nằm ở **secret store** ngoài cluster. **External Secrets Operator** chép nó thành Kubernetes Secret; **Secrets Store CSI Driver** mount thẳng thành file. Xoay vòng không restart chỉ được khi app đọc file.",
    why: "Kubernetes Secret mặc định lưu không mã hoá trong etcd (https://kubernetes.io/docs/concepts/configuration/secret/). Hai công cụ giữ bản gốc ở store có audit và xoay vòng. Nguyên tắc cấp và xoay secret nói chung xem Secrets & Key Management.",
  },
  story: {
    problem: "Mật khẩu DB nằm trong Secret YAML commit lên Git, đổi một lần phải sửa tay ở mọi cluster.",
    idea: "Git chỉ giữ tham chiếu tới secret; controller trong cluster lấy giá trị thật từ store bằng danh tính của nó.",
    tradeoff: "Thêm một controller phải vận hành; xoay vòng vẫn cần app đọc lại file hoặc một rolling restart.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-secrets-delivery-eso-csi.svg",
      caption: "Hai đường đưa secret vào pod: ESO chép từ store thành Kubernetes Secret theo chu kỳ, CSI Driver lấy qua provider lúc pod khởi động và mount thành file.",
      source: "https://secrets-store-csi-driver.sigs.k8s.io/concepts",
    },
  ],
  sections: [
    {
      title: "External Secrets Operator: từ store tới Secret",
      flow: true,
      points: [
        {
          t: "**`ExternalSecret`** khai báo lấy key nào từ store và ghi thành Secret tên gì.",
          why: "Git chỉ giữ tham chiếu này, không giữ giá trị; `SecretStore` theo namespace hoặc `ClusterSecretStore` cho biết store nào và dùng danh tính nào (https://external-secrets.io/latest/introduction/overview/).",
        },
        {
          t: "**Controller đọc store** bằng danh tính của nó theo `refreshInterval`, rồi ghi Kubernetes Secret.",
          why: "Đọc lại theo chu kỳ nên giá trị mới trong store tới cluster mà không ai sửa YAML; Secret nằm trong etcd nên vẫn phải bật encryption at rest (https://external-secrets.io/latest/api/externalsecret/).",
        },
        {
          t: "**Pod dùng Secret** qua env hoặc volume; chỉ volume không `subPath` mới nhận giá trị mới khi đang chạy.",
          why: "Kubelet cập nhật file của volume Secret sau một khoảng trễ, còn env chỉ đọc lúc container khởi động nên phải restart (https://kubernetes.io/docs/concepts/configuration/secret/).",
        },
      ],
    },
    {
      title: "Secrets Store CSI Driver: mount lúc pod khởi động",
      flow: true,
      points: [
        {
          t: "**Pod khởi động**: kubelet gọi CSI Driver để dựng volume khai trong pod.",
          why: "Secret đi theo đường volume nên không cần object Secret trong etcd; pod không khởi động thì không có secret (https://secrets-store-csi-driver.sigs.k8s.io/concepts).",
        },
        {
          t: "**Driver gọi provider qua gRPC** theo `SecretProviderClass`; provider lấy secret từ store.",
          why: "Mỗi store có provider riêng, nên driver không cần biết API của từng store (https://secrets-store-csi-driver.sigs.k8s.io/concepts).",
        },
        {
          t: "**Secret mount thành file** `tmpfs` trên Linux; app đọc file.",
          why: "`tmpfs` nằm trong RAM nên secret không xuống đĩa của node; tự xoay vòng là tính năng alpha, tắt mặc định (https://secrets-store-csi-driver.sigs.k8s.io/topics/secret-auto-rotation).",
        },
      ],
    },
    {
      title: "Ba cách đưa secret vào pod",
      table: {
        head: ["Cách", "Secret nằm ở đâu trong cluster", "Hợp khi"],
        rows: [
          {
            cells: ["Kubernetes Secret viết tay", "Object Secret trong etcd.", "Cluster nhỏ, chưa có secret store."],
            why: "Phải bật encryption at rest cho etcd; API server không có `--encryption-provider-config` thì Secret lưu dạng rõ. Bật xong vẫn phải ghi lại mọi Secret cũ để chúng được mã hoá (https://kubernetes.io/docs/tasks/administer-cluster/encrypt-data/).",
          },
          {
            cells: ["**External Secrets Operator** (ESO)", "Kubernetes Secret do controller tạo và cập nhật.", "App đã quen đọc Secret qua env var hoặc volume."],
            why: "Resource `ExternalSecret` khai báo lấy key nào từ store và ghi thành Secret nào; controller đọc lại store theo `refreshInterval` (https://external-secrets.io/latest/api/externalsecret/). `SecretStore` theo namespace, `ClusterSecretStore` dùng chung mọi namespace (https://external-secrets.io/latest/introduction/overview/).",
          },
          {
            cells: ["**Secrets Store CSI Driver**", "File trên volume `tmpfs` của pod; không cần object Secret.", "Không muốn bản sao secret nằm trong etcd."],
            why: "Khi pod khởi động, driver gọi provider qua gRPC để lấy secret theo `SecretProviderClass`, rồi mount dạng `tmpfs` trên Linux; trên Windows secret được ghi xuống filesystem của node (https://secrets-store-csi-driver.sigs.k8s.io/concepts). CSI (Container Storage Interface) là chuẩn plugin volume. Đồng bộ ngược thành Kubernetes Secret là tính năng alpha tuỳ chọn (https://secrets-store-csi-driver.sigs.k8s.io/introduction).",
          },
        ],
      },
    },
    {
      title: "Secret mới tới tay app thế nào",
      intro: "Cách app đọc secret quyết định xoay vòng có cần restart hay không.",
      table: {
        head: ["App đọc qua", "Đổi secret thì", "Cần làm thêm"],
        rows: [
          {
            cells: ["Volume từ Kubernetes Secret", "Kubelet cập nhật file sau một khoảng trễ.", "App phải theo dõi file và nạp lại."],
            why: "Kubelet giữ cache và mặc định dùng chiến lược `Watch`; trễ tối đa bằng kubelet sync period cộng trễ lan truyền cache (https://kubernetes.io/docs/concepts/configuration/secret/).",
          },
          {
            cells: ["Volume mount bằng `subPath`", "File không bao giờ được cập nhật.", "Bỏ `subPath`, hoặc restart pod."],
            why: "Tài liệu Kubernetes ghi rõ container mount Secret bằng `subPath` không nhận cập nhật tự động (https://kubernetes.io/docs/concepts/configuration/secret/).",
          },
          {
            cells: ["Biến môi trường", "Process đang chạy vẫn giữ giá trị cũ.", "Rolling restart pod."],
            why: "Tài liệu CSI Driver ghi pod phải restart mới nhận secret mới qua env var, và gợi ý công cụ như Reloader để rolling restart khi Secret đổi (https://secrets-store-csi-driver.sigs.k8s.io/topics/secret-auto-rotation).",
          },
          {
            cells: ["Volume của CSI Driver", "Chỉ đổi khi bật auto rotation.", "Bật `--enable-secret-rotation`; app theo dõi file."],
            why: "Rotation là tính năng alpha, tắt mặc định. Driver lấy lại secret khi kubelet gọi republish volume; `--rotation-poll-interval` (mặc định `2m`) là khoảng tối thiểu giữa hai lần xoay (https://secrets-store-csi-driver.sigs.k8s.io/topics/secret-auto-rotation).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Quyền tạo Pod lộ Secret**: ai tạo được Deployment trong namespace là mount được mọi Secret ở đó.",
          why: "Tài liệu Kubernetes nêu cả quyền gián tiếp như tạo Deployment (https://kubernetes.io/docs/concepts/configuration/secret/). Quyền `list` hoặc `watch` Secret cũng đọc được mọi Secret trong namespace. Vì vậy tách namespace theo nhóm quyền, và chỉ cấp quyền trên Secret cho đúng ServiceAccount cần.",
        },
        {
          t: "**ESO `creationPolicy` mặc định `Owner`**: xoá `ExternalSecret` là xoá luôn Secret, pod đang dùng sẽ hỏng ở lần khởi động sau.",
          why: "`Owner` gắn ownerReference vào Secret nên Secret bị xoá theo; muốn giữ thì dùng `Orphan` (https://external-secrets.io/latest/api/externalsecret/).",
        },
        {
          t: "**Đổi Secret không tự tạo rollout**: Deployment chỉ rollout khi pod template đổi.",
          why: "Helm làm được bằng annotation chứa `sha256sum` của template config: config đổi thì annotation đổi, pod template đổi theo (https://helm.sh/docs/howto/charts_tips_and_tricks/). Annotation chỉ băm nội dung Helm render, nên giá trị ESO cập nhật sau đó không làm nó đổi.",
        },
        {
          t: "**Secret `immutable: true`** chặn sửa nhầm và giảm tải API server; đổi giá trị thì tạo Secret tên mới.",
          why: "Kubelet không phải watch Secret immutable; Kubernetes nói lợi ích tải rõ khi có hàng chục nghìn lượt mount Secret vào Pod (https://kubernetes.io/docs/concepts/configuration/secret/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi secret trên Kubernetes thì nói: bản gốc ở store nào, vào pod bằng ESO hay CSI, xoay vòng ra sao.",
  ],
  cards: [
    [
      "ESO và Secrets Store CSI Driver khác nhau chỗ nào?",
      "ESO tạo Kubernetes Secret trong etcd và cập nhật theo chu kỳ. CSI Driver mount secret thành file (`tmpfs` trên Linux) lúc pod khởi động, không cần object Secret.",
    ],
    [
      "Đã xoay mật khẩu trong store mà app vẫn dùng mật khẩu cũ. Vì sao?",
      "App đọc qua env var, mount bằng `subPath`, hoặc đọc file một lần lúc khởi động. Cần app nạp lại file hoặc rolling restart.",
    ],
    [
      "Vì sao cấp quyền tạo Deployment cũng là cấp quyền đọc Secret?",
      "Pod tạo ra mount được mọi Secret trong namespace của nó, nên đọc được giá trị mà không cần quyền `get` Secret.",
    ],
  ],
});
