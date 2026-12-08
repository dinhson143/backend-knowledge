BK.topic({
  id: "k8s-multi-cluster",
  track: "cloud",
  section: "cloud-k8s",
  title: "Multi-cluster & ApplicationSet",
  goal: "Quyết định khi nào tách nhiều cluster và deploy cho cả fleet bằng ApplicationSet",
  needs: ["gitops"],
  tldr: {
    t: "Tách **nhiều cluster** khi cần giới hạn sự cố, cách ly tenant, chạy nhiều region hoặc vượt quy mô. Argo CD **ApplicationSet** sinh một Application cho mỗi cluster trong **fleet** (tập cluster cùng quản lý).",
    why: "Hướng dẫn EKS nói một cluster lớn giảm tải vận hành, nhưng phải đánh đổi ở multi-region, cách ly tenant và nâng cấp cluster (https://docs.aws.amazon.com/eks/latest/best-practices/scalability.html). Nhiều cluster thì phải tự động hoá, nếu không mỗi cluster lệch một kiểu.",
  },
  story: {
    problem: "Hai mươi cluster, mỗi cluster một Application viết tay; thêm cluster mới là chép YAML và quên sửa một chỗ.",
    idea: "Khai báo một template và một generator; controller sinh Application cho từng cluster khớp label.",
    tradeoff: "Một lỗi trong template lan ra mọi cluster cùng lúc nếu không rollout theo nhóm.",
  },
  diagrams: [
    {
      src: "content/svg/k8s-multi-cluster-applicationset.svg",
      caption: "Argo CD trung tâm sinh một Application cho mỗi cluster khớp label, rồi sync ra fleet theo từng wave của RollingSync.",
      source: "https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Progressive-Syncs/",
    },
  ],
  sections: [
    {
      title: "Một thay đổi lan ra fleet",
      flow: true,
      points: [
        {
          t: "**Đăng ký cluster** là một Secret mang label `argocd.argoproj.io/secret-type: cluster`, cộng label `env` và `wave`.",
          why: "Label trên Secret là thứ generator và step đọc để chọn nhóm; thiếu label thì cluster không được sinh app hoặc rơi vào sai đợt (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators-Cluster/).",
        },
        {
          t: "**Cluster generator** lọc Secret theo `selector`, trả tham số `name`, `server` và label của từng cluster.",
          why: "Mỗi bộ tham số tương ứng một cluster, nên thêm cluster có đúng label là đủ, không sửa YAML nào khác (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators-Cluster/).",
        },
        {
          t: "**Template sinh Application** cho mỗi bộ tham số.",
          why: "Một template cho cả fleet nên không có bản chép tay để quên sửa; đổi lại, lỗi trong template cũng sinh ra ở mọi Application cùng lúc.",
        },
        {
          t: "**RollingSync chạy step đầu**: controller sync các app có `wave=1` bằng credential trong Secret cluster.",
          why: "RollingSync tắt auto-sync của app sinh ra và tự kích sync theo step, `maxUpdate` giới hạn số app cùng lúc (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Progressive-Syncs/).",
        },
        {
          t: "**Nhóm trước Healthy** thì step sau mới chạy.",
          why: "Nếu wave đầu không Healthy thì các wave sau không được cập nhật, nên lỗi dừng ở số ít cluster thay vì cả fleet (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Progressive-Syncs/).",
        },
      ],
    },
    {
      title: "Một cluster hay nhiều cluster",
      intro: "Theo bảng so sánh centralized và de-centralized cluster trong EKS Best Practices.",
      table: {
        head: ["Tiêu chí", "Một cluster dùng chung", "Mỗi workload một cluster"],
        rows: [
          {
            cells: ["Vận hành", "Quản một cluster dễ hơn.", "Bắt buộc có tự động hoá cho nhiều cluster."],
            why: "AWS ghi cần tự động hoá quản lý cluster hiệu quả để giảm gánh vận hành của nhiều cluster EKS (https://docs.aws.amazon.com/eks/latest/best-practices/multi-account-strategy.html).",
          },
          {
            cells: ["Khi cluster hỏng", "Mọi workload trên đó cùng bị ảnh hưởng.", "Chỉ workload của cluster đó bị ảnh hưởng."],
            why: "Đây là cách giới hạn blast radius giống cell architecture, chỉ ở cấp cluster. Xem Cell-based & Static Stability.",
          },
          {
            cells: ["Cách ly", "Namespace, workload vẫn chung CPU và memory của node.", "Cách ly compute mạnh hơn, không chung node."],
            why: "Namespace chỉ cho soft multi-tenancy; muốn cách ly chặt hơn thì tách cluster (https://docs.aws.amazon.com/eks/latest/best-practices/multi-account-strategy.html).",
          },
          {
            cells: ["Quota và quy mô", "Có thể chạm quota Kubernetes và AWS của một account.", "Mỗi workload có quota riêng."],
            why: "Kubernetes được thiết kế cho tối đa 5.000 node, 150.000 pod và 110 pod mỗi node (https://kubernetes.io/docs/setup/best-practices/cluster-large/). EKS khuyên lên kế hoạch khi vượt 300 node hoặc 5.000 pod (https://docs.aws.amazon.com/eks/latest/best-practices/scalability.html).",
          },
          {
            cells: ["Mạng và quyền", "Một VPC, đường đi đơn giản; nhiều role RBAC phải tách.", "Phải nối mạng giữa các VPC; quyền đơn giản hơn."],
          },
        ],
      },
    },
    {
      title: "ApplicationSet sinh Application cho fleet",
      intro: "ApplicationSet là template cộng generator; generator trả về bộ tham số, mỗi bộ thành một Application.",
      table: {
        head: ["Generator", "Lấy tham số từ", "Dùng khi"],
        rows: [
          {
            cells: ["List", "Danh sách cặp key/value viết sẵn.", "Vài cluster cố định."],
          },
          {
            cells: ["Cluster", "Các cluster đã đăng ký với Argo CD, lọc bằng label.", "Thêm cluster mới là tự có app."],
            why: "Cluster đăng ký là Secret có label `argocd.argoproj.io/secret-type: cluster`; tham số gồm `name`, `server` và label của Secret (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators-Cluster/). Cluster nội bộ `in-cluster` không có Secret nên bị selector bỏ qua.",
          },
          {
            cells: ["Git", "File hoặc thư mục trong repo config.", "Mỗi thư mục là một app hay một cluster."],
          },
          {
            cells: ["Matrix", "Tích hai generator.", "Mọi app trên mọi cluster."],
            why: "Matrix kết hợp tham số của hai generator con; Merge thì gộp tham số, generator sau ghi đè giá trị của generator gốc (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators/).",
          },
        ],
      },
      points: [
        {
          t: "**Argo CD trung tâm giữ credential** của mọi cluster nó quản lý, trong Secret ở namespace của Argo CD.",
          why: "Secret cluster chứa `name`, `server` và `config` gồm thông tin xác thực và TLS; với EKS thì `awsAuthConfig` trỏ tới role (https://argo-cd.readthedocs.io/en/stable/operator-manual/declarative-setup/). Suy ra: lộ cluster trung tâm là lộ quyền deploy vào cả fleet, nên siết nó như cluster production.",
        },
        {
          t: "**Quá nhiều cluster cho một controller** thì shard application controller theo cluster.",
          why: "Tăng replica của StatefulSet `argocd-application-controller` và đặt `ARGOCD_CONTROLLER_REPLICAS` cùng số; có thể ghim cluster vào shard bằng field `shard` trong Secret (https://argo-cd.readthedocs.io/en/stable/operator-manual/high_availability/).",
        },
      ],
    },
    {
      title: "Rollout an toàn ra nhiều cluster",
      points: [
        {
          t: "**Progressive Syncs** cập nhật Application theo nhóm label; nhóm trước Healthy thì nhóm sau mới chạy.",
          why: "Đặt `strategy.type: RollingSync` với các `steps` chọn app bằng `matchExpressions`; `maxUpdate` giới hạn số app cập nhật cùng lúc. Tính năng Beta từ v3.3.0 và tắt mặc định (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Progressive-Syncs/).",
        },
        {
          t: "**RollingSync tắt auto-sync** của mọi Application được sinh; app không khớp step nào phải sync tay.",
          why: "Controller tự kích sync theo từng step như khi bấm sync trên UI, nên sync window vẫn áp dụng (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Progressive-Syncs/).",
        },
        {
          t: "**Gắn label theo vòng rollout** cho Secret cluster, ví dụ `env` và `wave`, để generator và step chọn đúng nhóm.",
          why: "Cluster generator đưa label của Secret thành tham số `metadata.labels.<key>` và lọc được bằng `selector` (https://argo-cd.readthedocs.io/en/stable/operator-manual/applicationset/Generators-Cluster/).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi “có nên tách cluster” thì nêu lý do cụ thể: blast radius, cách ly tenant, region, hay giới hạn quy mô.",
  ],
  cards: [
    [
      "Khi nào nên tách nhiều cluster thay vì thêm namespace?",
      "Khi cần giới hạn sự cố theo cluster, cách ly compute chặt hơn namespace, chạy nhiều region, hoặc sắp chạm giới hạn quy mô và quota.",
    ],
    [
      "Thêm cluster mới mà không phải viết Application nào. Làm thế nào?",
      "Dùng ApplicationSet với Cluster generator lọc theo label; đăng ký cluster có label đó là controller tự sinh Application.",
    ],
    [
      "Template ApplicationSet có lỗi thì sao, chặn thế nào?",
      "Lỗi lan ra mọi Application cùng lúc. Bật Progressive Syncs để rollout theo nhóm label, nhóm trước Healthy mới tới nhóm sau.",
    ],
  ],
});
