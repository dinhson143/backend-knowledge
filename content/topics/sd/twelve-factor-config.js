BK.topic({
  id: "twelve-factor-config",
  track: "sd",
  section: "sd-core",
  title: "Twelve-Factor & Externalized Config",
  goal: "Tách cấu hình khỏi code và dựng service stateless, log ra stdout, dùng chassis",
  needs: ["container-basics", "system-architecture"],
  tldr: {
    t: "**Externalized configuration**: cùng một build chạy ở mọi môi trường vì cấu hình (địa chỉ database, khoá) đọc từ bên ngoài. Process **stateless**, log ra **stdout**, nền tảng lo phần còn lại.",
    why: "Config đổi theo từng lần deploy còn code thì không (https://12factor.net/config); trộn hai thứ buộc phải build lại cho từng môi trường.",
  },
  story: {
    problem: "Mỗi môi trường một bản build vì địa chỉ database nằm trong code, và thông tin đăng nhập bị commit vào repo.",
    idea: "Config nằm ngoài code; app đọc khi khởi động từ môi trường chạy nó.",
    tradeoff: "Phải kiểm tra config cung cấp khớp với app mong đợi, và đổi config đôi khi cần khởi động lại.",
  },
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
      t: "**Config là thứ khác nhau giữa các lần deploy**: địa chỉ database, thông tin dịch vụ ngoài, hostname. Wiring nội bộ không đổi giữa các lần deploy thì để trong code.",
      why: "Phép thử: có thể mở mã nguồn ngay bây giờ mà không lộ thông tin đăng nhập không?",
    },
    {
      t: "**Không gom config thành môi trường có tên** (development, staging, production): mỗi deploy mới thêm tổ hợp, gây bùng nổ.",
      why: "Nên dùng biến độc lập, quản lý riêng cho từng lần deploy.",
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
      t: "**Externalized configuration** là pattern: app đọc toàn bộ config, kể cả khoá database, từ nguồn ngoài như biến môi trường khi khởi động.",
      why: "Nhờ đó chạy nhiều môi trường mà không sửa hay biên dịch lại; điều phải kiểm là config cung cấp khớp mong đợi (https://microservices.io/patterns/externalized-configuration.html).",
    },
    {
      t: "**Microservice chassis** là framework nền cho service mới: build logic dùng lại, cùng config, log, health check, metric, tracing, bảo mật, discovery, circuit breaker.",
      why: "Thiếu chassis thì dựng một service mới mất nhiều ngày; chassis cập nhật một lần rồi mỗi service nhận (https://microservices.io/patterns/microservice-chassis.html).",
    },
    "**Chassis phải có cho từng ngôn ngữ hoặc framework**, và việc này cản trở dùng ngôn ngữ mới. Service Template là mã mẫu copy ra, thay thế hoặc đặt trên chassis.",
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
