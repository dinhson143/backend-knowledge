BK.topic({
  id: "twelve-factor-config",
  track: "sd",
  section: "sd-core",
  title: "Twelve-Factor & Externalized Config",
  goal: "Tách cấu hình khỏi code và dựng service stateless, log ra stdout, dùng chassis",
  needs: ["container-basics", "system-architecture"],
  tldr: {
    t: "**Externalized configuration**: cùng build chạy mọi môi trường vì cấu hình (địa chỉ database, khoá) đọc từ bên ngoài. Process stateless, log ra stdout, nền tảng lo phần còn lại.",
    why: "Config đổi theo từng lần deploy còn code thì không (https://12factor.net/config); trộn hai thứ buộc phải build lại cho từng môi trường. Microservices.io gọi đây là pattern Externalized configuration (https://microservices.io/patterns/externalized-configuration.html).",
  },
  story: {
    problem: "Mỗi môi trường một bản build vì địa chỉ database nằm trong code, và thông tin đăng nhập bị commit vào repo.",
    idea: "Config nằm ngoài code; app đọc khi khởi động từ môi trường chạy nó.",
    tradeoff: "Phải kiểm tra config cung cấp khớp với app mong đợi, và đổi config đôi khi cần khởi động lại.",
  },
  diagrams: [
    {
      src: "content/svg/twelve-factor-config-one-build.svg",
      caption: "Một image chạy ở staging và production: nền tảng gắn config riêng lúc chạy, process stateless giữ dữ liệu ở backing service và ghi log ra stdout.",
      source: "https://12factor.net/config",
    },
  ],
  table: {
    head: ["Cách đưa config vào", "Đổi được khi nào", "Ghi chú"],
    rows: [
      {
        cells: ["Biến môi trường", "Khi khởi động lại process", "Không bị commit nhầm, chạy mọi ngôn ngữ"],
        why: "Env var đổi giữa các lần deploy không cần sửa code và ít khi bị commit nhầm (https://12factor.net/config).",
      },
      {
        cells: ["ConfigMap gắn thành file", "Cập nhật dần, không khởi động lại", "Giới hạn 1 MiB, không mã hoá"],
        why: "Khoá được cập nhật dần khi ConfigMap trong volume đổi; ConfigMap không bảo mật nên secret dùng Secret (https://kubernetes.io/docs/concepts/configuration/configmap/).",
      },
      {
        cells: ["ConfigMap thành env var", "Phải khởi động lại pod", "Không tự cập nhật"],
        why: "ConfigMap dùng dạng biến môi trường không tự cập nhật và cần khởi động lại pod (cùng nguồn).",
      },
    ],
  },
  points: [
    {
      t: "**Config khác nhau giữa các deploy**: địa chỉ database, dịch vụ ngoài, hostname. Wiring nội bộ không đổi thì để trong code.",
      why: "Phép thử: có thể mở mã nguồn ngay bây giờ mà không lộ thông tin đăng nhập không?",
    },
    {
      t: "**Không gom config thành môi trường có tên** (development, staging, production): mỗi deploy mới thêm tổ hợp, gây bùng nổ.",
      why: "Mỗi biến là một núm độc lập, đặt riêng cho từng deploy, nên thêm môi trường mới không phải nhân bản cả bộ config (https://12factor.net/config).",
    },
    {
      t: "**Process stateless, share-nothing**: dữ liệu cần bền nằm trong backing service; bộ nhớ hoặc đĩa cục bộ chỉ là cache ngắn trong một giao dịch.",
      why: "Request sau có thể rơi vào process khác. Sticky session vi phạm nguyên tắc này; để session trong kho có hạn dùng như Redis (https://12factor.net/processes).",
    },
    {
      t: "**Log là luồng sự kiện ghi ra stdout**; app không tự lo định tuyến hay lưu trữ log.",
      why: "Môi trường chạy thu luồng đó và gửi tới đích như file, màn hình hoặc hệ thống lập chỉ mục (https://12factor.net/logs).",
    },
    {
      t: "**Microservice chassis** là framework nền cho service mới: build logic dùng lại, cùng config, log, health check, metric, tracing, bảo mật, discovery, circuit breaker.",
      why: "Thiếu chassis thì dựng một service mới mất nhiều ngày; chassis cập nhật một lần rồi mỗi service nhận (https://microservices.io/patterns/microservice-chassis.html). Dựng service mới từ template và ghi owner vào catalog: xem Service Catalog & Golden Path.",
    },
    "**Chassis riêng cho mỗi ngôn ngữ hoặc framework**, cản trở ngôn ngữ mới. Service Template: mã mẫu copy ra, thay thế hoặc đặt trên chassis.",
  ],
  sections: [
    {
      title: "Một bản build đi tới hai deploy",
      flow: true,
      points: [
        {
          t: "**Build một lần** thành một image, dùng nguyên cho mọi deploy.",
          why: "Config đổi theo từng lần deploy còn code thì không; config nằm trong code thì mỗi môi trường phải build lại (https://12factor.net/config).",
        },
        {
          t: "**Nền tảng gắn config** của từng deploy: biến môi trường hoặc ConfigMap.",
          why: "Mỗi biến là một núm đặt riêng cho từng deploy, nên thêm deploy mới không phải nhân bản cả bộ config (https://12factor.net/config). Secret dùng Secret, vì ConfigMap không mã hoá (https://kubernetes.io/docs/concepts/configuration/configmap/).",
        },
        {
          t: "**Process đọc config khi khởi động**; đổi env var thì phải khởi động lại.",
          why: "ConfigMap gắn thành file thì cập nhật dần không cần khởi động lại; dạng env var thì không tự cập nhật (https://kubernetes.io/docs/concepts/configuration/configmap/).",
        },
        {
          t: "**Trạng thái bền nằm ở backing service**, không ở bộ nhớ hay đĩa của process.",
          why: "Request sau có thể rơi vào process khác, nên session để trong kho như Redis thay vì sticky session (https://12factor.net/processes).",
        },
        {
          t: "**Log ghi ra stdout**, nền tảng thu và gửi tới nơi lưu.",
          why: "App không tự lo định tuyến hay lưu log; môi trường chạy gửi luồng đó tới file hoặc hệ thống lập chỉ mục (https://12factor.net/logs).",
        },
      ],
    },
  ],
  tips: [
    "Hỏi về secret thì tách ngay: config thường để biến môi trường hoặc ConfigMap, còn secret xem `secrets-management`.",
  ],
  cards: [
    ["Vì sao config để trong env var?", "Đổi theo từng lần deploy không cần sửa code, ít bị commit nhầm, hoạt động ở mọi ngôn ngữ và hệ điều hành."],
    ["Đổi config không cần deploy lại thế nào?", "ConfigMap gắn thành file được cập nhật dần; env var thì phải khởi động lại pod."],
    ["Microservice chassis giải bài gì?", "Dựng service mới nhanh: build, config, log, metric, health check dùng chung; cái giá là phải có cho từng ngôn ngữ."],
  ],
});
