BK.topic({
  id: "node-image-patching",
  track: "sd",
  section: "sd-core",
  title: "Patch OS & Node Image cho fleet",
  goal: "Vá OS cho cả fleet bằng image mới và thay node theo đợt thay vì sửa máy đang chạy",
  needs: ["supply-chain-security", "k8s-upgrade"],
  tldr: {
    t: "Vá OS theo kiểu **immutable**: build **image mới** đã vá, test, rồi **thay node theo đợt** thay vì `apt upgrade` trên máy đang chạy. Rollback là quay về image cũ.",
    why: "Immutable server là máy đã deploy thì không sửa, chỉ thay bằng instance mới; bản vá áp vào base image chứ không áp vào máy đang chạy (https://martinfowler.com/bliki/ImmutableServer.html). Máy sửa tay lâu ngày lệch cấu hình nhau (configuration drift), nên vá tại chỗ cho ra fleet mà không ai biết chính xác từng máy đang chạy gì.",
  },
  story: {
    problem: "CVE kernel ra, đội SSH vá từng máy; nửa fleet lỡ reboot, nửa kia lệch phiên bản không ai biết.",
    idea: "Bake image đã vá trong pipeline, test, rồi thay node theo đợt có checkpoint và tự rollback.",
    tradeoff: "Mỗi bản vá là một lần rollout cả fleet, cần pipeline image, capacity dư và workload chịu được node bị thay.",
  },
  diagrams: [
    {
      src: "content/svg/node-image-patching-refresh.svg",
      caption: "Một vòng patch node image: bake và test image, ghim version bằng commit, thay node theo đợt có checkpoint, tự rollback khi alarm kêu.",
      source: "https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-overview.html",
    },
  ],
  sections: [
    {
      title: "Một vòng patch image",
      flow: true,
      points: [
        {
          t: "**Theo dõi bản vá** của OS và base image, triage CVE theo mức bị khai thác.",
          why: "EKS chỉ người dùng tới Amazon Linux security center để theo dõi sự kiện bảo mật và gói bị ảnh hưởng, có RSS để đăng ký (https://docs.aws.amazon.com/eks/latest/userguide/eks-optimized-ami.html). Không phải CVE nào cũng cần thay fleet ngay. Xem Software Supply Chain Security.",
        },
        {
          t: "**Bake image** trong pipeline: base image mới, cài thành phần, validate rồi test trên instance thật.",
          why: "EC2 Image Builder chạy recipe theo lịch, build rồi validate, tạo image, sau đó khởi chạy instance từ image đó để chạy test component. Nó chỉ phân phối image khi mọi test đã đạt (https://docs.aws.amazon.com/imagebuilder/latest/userguide/what-is-image-builder.html).",
        },
        {
          t: "**Ghim version image** vào launch template hay node group, đổi version bằng commit.",
          why: "EKS công bố AMI khuyến nghị qua SSM parameter `/aws/service/eks/optimized-ami/<version>/<ami-type>/recommended/image_id` (https://docs.aws.amazon.com/eks/latest/userguide/retrieve-ami-id.html). Đọc giá trị đó rồi ghi thành ID cố định, vì rollback của instance refresh không chạy được với `$Latest` hay alias SSM.",
        },
        {
          t: "**Thay node theo đợt** — tạo node mới, drain node cũ, dừng ở checkpoint để kiểm.",
          why: "Instance refresh dùng `CheckpointPercentages` và `CheckpointDelay` để dừng giữa các đợt (https://docs.aws.amazon.com/autoscaling/ec2/userguide/enable-checkpoints-console-cli.html). EKS managed node group tạo node mới, cordon rồi drain node cũ; PDB quá chặt làm bước drain thất bại. Xem Nâng version cluster Kubernetes.",
        },
        {
          t: "**Tự rollback** khi alarm kêu hoặc node mới không khoẻ.",
          why: "Bật `AutoRollback` thì instance refresh lỗi hoặc alarm vào `ALARM` sẽ thay lại các instance đã deploy bằng cấu hình cũ; tối đa 10 alarm. Rollback chỉ có khi refresh còn đang chạy (https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-rollback.html).",
        },
      ],
    },
    {
      title: "Vá tại chỗ hay thay node",
      table: {
        head: ["Cách", "Làm gì", "Hợp khi", "Rủi ro"],
        rows: [
          {
            cells: ["Vá tại chỗ và reboot có điều phối", "Máy tự cài bản vá, kured reboot lần lượt từng node", "Không đổi được image, máy có state lâu dài", "Fleet lệch cấu hình, khó biết node chạy gì"],
            why: "kured là DaemonSet: thấy file `/var/run/reboot-required` thì giữ lock bằng annotation trên DaemonSet, cordon, drain, reboot rồi uncordon. Mặc định kiểm mỗi `1h0m0s`, `--concurrency` là 1 (https://kured.dev/docs/configuration/).",
          },
          {
            cells: ["Immutable, thay node theo đợt", "Build image mới, thay toàn bộ node bằng node mới", "Node stateless, có autoscaling group hay node group", "Cần capacity dư và workload chịu được drain"],
            why: "Đây là cách của instance refresh, EKS managed node group và GKE surge upgrade. Mỗi node mới khởi động từ cùng một image đã test, nên fleet không lệch nhau (https://martinfowler.com/bliki/ImmutableServer.html).",
          },
          {
            cells: ["OS image A/B, cập nhật nguyên khối", "Ghi image mới vào partition còn lại rồi reboot sang", "Muốn cập nhật trên node đang có mà vẫn nguyên khối", "Vẫn reboot từng node, cần operator điều phối"],
            why: "Bottlerocket không có package manager: tải nguyên image vào bộ partition không dùng, đổi partition table rồi reboot. Boot lỗi thì tự quay về bộ cũ; root filesystem bất biến, kiểm bằng dm-verity (https://github.com/bottlerocket-os/bottlerocket).",
          },
        ],
      },
    },
    {
      title: "Tham số thay node theo đợt",
      table: {
        head: ["Nền tảng", "Tham số", "Mặc định và ý nghĩa"],
        rows: [
          {
            cells: ["EC2 Auto Scaling instance refresh", "`MinHealthyPercentage`, `MaxHealthyPercentage`", "90% và 100% khi không có instance maintenance policy."],
            why: "Min 90, max 100 nghĩa là thay 10% capacity mỗi lần. Đặt cả hai là 100 thì launch trước, terminate sau, thay từng instance một (https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-overview.html). Auto rollback, checkpoint và alarm mặc định đều tắt (https://docs.aws.amazon.com/autoscaling/ec2/userguide/understand-instance-refresh-default-values.html).",
          },
          {
            cells: ["EKS managed node group", "`updateConfig` `maxUnavailable`", "Mặc định 1 node, tối đa 100 node."],
            why: "Mỗi node mới phải join cluster trong 15 phút, nếu không thì upgrade timeout. Pod không rời node trong 15 phút thì lỗi `PodEvictionFailure`, trừ khi dùng cờ force (https://docs.aws.amazon.com/eks/latest/userguide/managed-node-update-behavior.html).",
          },
          {
            cells: ["GKE surge upgrade", "`maxSurge`, `maxUnavailable` theo zone", "1 và 0: thêm một node mới trước rồi mới bỏ node cũ."],
            why: "Số node nâng cùng lúc bằng tổng hai giá trị. Surge không rollback được node pool đã nâng xong (https://docs.cloud.google.com/kubernetes-engine/docs/concepts/node-pool-upgrade-strategies).",
          },
          {
            cells: ["GKE blue-green upgrade", "`NODE_POOL_SOAK_DURATION`", "1 giờ: giữ pool cũ để rollback nhanh."],
            why: "GKE tạo pool xanh trước, cordon và drain pool cũ theo đợt, chờ soak rồi mới xoá pool cũ. Trong lúc nâng, node pool dùng gấp đôi tài nguyên; tổng soak tối đa 7 ngày (https://docs.cloud.google.com/kubernetes-engine/docs/concepts/node-pool-upgrade-strategies).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi thay node",
      points: [
        {
          t: "**PDB quá chặt** hoặc pod chịu mọi taint làm drain kẹt và rollout dừng giữa chừng.",
          why: "EKS liệt kê hai nguyên nhân của `PodEvictionFailure`: PDB quá chặt hay nhiều PDB cùng trỏ một pod, và Deployment tolerate mọi taint nên node không bao giờ trống (https://docs.aws.amazon.com/eks/latest/userguide/managed-node-update-behavior.html).",
        },
        {
          t: "**Thiếu capacity khi surge**: zone hết loại instance hay chạm quota thì không tạo được node mới.",
          why: "EKS báo `NodeCreationFailure` khi zone thiếu capacity hoặc tài khoản chạm giới hạn instance, và khuyên khai báo nhiều loại instance cho node group (https://docs.aws.amazon.com/eks/latest/userguide/managed-node-update-behavior.html).",
        },
        {
          t: "**Skip matching bỏ sót bản vá** cài qua user data, vì nó chỉ so launch template và AMI.",
          why: "AWS nói skip matching không thấy thay đổi code do script user data kéo về, nên khuyên tắt nó khi cập nhật bằng user data (https://docs.aws.amazon.com/autoscaling/ec2/userguide/instance-refresh-overview.html). Bake bản vá vào image thì tránh được bẫy này.",
        },
        {
          t: "**Group quá nhỏ** với kiểu terminate rồi launch có thể tắt hết capacity.",
          why: "AWS cảnh báo group chỉ có một instance mà vẫn giữ lựa chọn mặc định \"Violate min healthy percentage\" thì instance refresh có thể gây outage (https://docs.aws.amazon.com/autoscaling/ec2/userguide/start-instance-refresh.html). Chọn launch trước terminate sau cho group nhỏ.",
        },
      ],
    },
    {
      title: "Instance refresh có checkpoint và tự rollback",
      intro: "File `config.json` cho `aws autoscaling start-instance-refresh --cli-input-json file://config.json`; ghép từ các ví dụ trong tài liệu EC2 Auto Scaling.",
      code: {
        lang: "json",
        lines: [
          "{",
          "  \"AutoScalingGroupName\": \"my-asg\",",
          "  \"DesiredConfiguration\": {",
          "    \"LaunchTemplate\": {",
          "      \"LaunchTemplateName\": \"my-launch-template\",",
          ["      \"Version\": \"2\"", "version số cụ thể chứa AMI mới; `$Latest` thì không rollback được"],
          "    }",
          "  },",
          "  \"Preferences\": {",
          "    \"InstanceWarmup\": 60,",
          ["    \"MinHealthyPercentage\": 90,", "thay 10% mỗi lần"],
          ["    \"CheckpointPercentages\": [20, 100],", "dừng sau 20% để kiểm"],
          ["    \"CheckpointDelay\": 600,", "chờ 10 phút ở checkpoint"],
          "    \"AutoRollback\": true,",
          ["    \"AlarmSpecification\": { \"Alarms\": [\"my-alarm\"] }", "alarm vào ALARM thì rollback"],
          "  }",
          "}",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi vá CVE kernel cho 500 node thì trả lời: bake image, ghim version, thay node theo đợt có checkpoint và rollback.",
      why: "Câu \"SSH vào chạy apt upgrade\" lộ ra không có cách biết node nào đã vá, không có điểm dừng khi bản vá hỏng, và phải reboot thủ công.",
    },
  ],
  cards: [
    [
      "Vì sao không vá trực tiếp trên máy đang chạy?",
      "Máy sửa tay lâu ngày lệch cấu hình nhau và không rollback được. Image mới đã test cho mọi node giống nhau, rollback là quay về image cũ.",
    ],
    [
      "Instance refresh với min healthy 90%, max 100% thay node thế nào?",
      "Mỗi đợt thay 10% capacity, chờ node mới khoẻ và hết warmup rồi mới thay đợt kế.",
    ],
    [
      "Drain node bị kẹt khi thay node group, nghi gì trước?",
      "PodDisruptionBudget quá chặt hoặc pod tolerate mọi taint, làm pod không rời được node.",
    ],
  ],
});
