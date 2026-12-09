BK.topic({
  id: "horizontal-scaling",
  track: "sd",
  section: "sd-core",
  title: "Horizontal Scaling & Stateless Service",
  goal: "Chọn scale up hay scale out và đưa state ra khỏi app server để thêm máy tự do",
  needs: ["lb-gateway-cdn", "numbers"],
  tldr: {
    t: "**Scale up** (vertical) là thay máy to hơn; **scale out** (horizontal) là thêm máy sau load balancer. Scale out chỉ dễ khi app server **stateless**: state cần giữ nằm ở database, cache, blob store.",
    why: "Twelve-Factor yêu cầu process stateless và share-nothing; dữ liệu cần giữ phải nằm ở backing service có state, thường là database (https://12factor.net/processes). Khi đó request nào tới instance nào cũng được, nên thêm, bớt hay thay instance không làm mất gì.",
  },
  story: {
    problem: "Một app server đầy CPU; thêm máy thứ hai thì user mất đăng nhập vì session nằm trong RAM máy đầu.",
    idea: "Giữ app server stateless, đẩy session, file, job vào store dùng chung, rồi thêm máy sau load balancer.",
    tradeoff: "Mỗi request thêm một lần gọi mạng tới store state, và store đó thành nút cổ chai kế tiếp.",
  },
  diagrams: [
    {
      src: "content/svg/horizontal-scaling-stateless.svg",
      caption: "App server stateless sau load balancer, state ở Redis, S3 và database; vòng autoscaling bốn bước thêm instance qua health check và drain instance trước khi tắt.",
      source: "https://12factor.net/processes",
    },
  ],
  table: {
    head: ["Tiêu chí", "Scale up (vertical)", "Scale out (horizontal)"],
    rows: [
      {
        cells: ["Cách làm", "Đổi sang máy nhiều CPU, RAM hơn.", "Thêm instance giống hệt sau load balancer."],
      },
      {
        cells: ["Sửa code", "Không cần sửa code.", "App phải stateless, hoặc state phải chia được."],
        why: "Đây là suy luận từ định nghĩa: máy to hơn vẫn là một process một bộ nhớ, còn nhiều máy thì không thấy RAM của nhau.",
      },
      {
        cells: ["Trần", "Có trần cứng: máy lớn nhất của nhà cung cấp.", "Gần như không trần ở tầng app; trần chuyển xuống database."],
        why: "Thêm app server nhân số kết nối tới database, nên trần chuyển xuống tầng có state. Phép tính instance × shard × pool: xem Sharding & Partitioning; khi nào máy to vẫn đúng: xem Khi nào Scale Up vẫn là đáp án.",
      },
      {
        cells: ["Khi hỏng", "Một máy là SPOF: máy chết thì dịch vụ ngừng.", "Một instance chết thì load balancer bỏ nó, phần còn lại gánh."],
        why: "ALB gửi request tới target khoẻ theo health check; khi không đủ target khoẻ, nó fail open và gửi tới mọi target (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#modify-target-group-health-settings). Xem LB Health Check & Outlier Detection.",
      },
      {
        cells: ["Chọn khi", "Database một node, tải còn vừa một máy.", "Tầng app, worker, mọi thứ stateless."],
      },
    ],
  },
  sections: [
    {
      title: "State nằm ở đâu khi app stateless",
      table: {
        head: ["Loại state", "Đừng giữ ở", "Đưa ra"],
        rows: [
          {
            cells: ["Session đăng nhập", "RAM của một instance.", "Redis hoặc Memcached có TTL, hoặc token tự chứa."],
            why: "Twelve-Factor gợi ý session state hợp với datastore có hết hạn như Memcached hoặc Redis (https://12factor.net/processes). Token tự chứa như JWT bỏ hẳn session store nhưng khó thu hồi trước khi hết hạn. Xem Authentication & Authorization.",
          },
          {
            cells: ["File user tải lên", "Đĩa cục bộ của instance.", "Blob store như S3, client tải qua presigned URL."],
            why: "Twelve-Factor coi đĩa cục bộ chỉ là cache ngắn hạn, không giả định nó còn ở request sau (https://12factor.net/processes). Instance khác cũng không đọc được file đó. Xem Blob Storage.",
          },
          {
            cells: ["Cache dữ liệu", "Chỉ L1 trong process, không có cách xoá chung.", "Cache dùng chung, L1 chỉ giữ TTL ngắn."],
            why: "Mỗi instance có L1 riêng nên dữ liệu lệch nhau sau khi ghi. Xem Distributed Cache.",
          },
          {
            cells: ["Job định kỳ", "Cron trong mỗi instance.", "Scheduler riêng, hoặc lock để chỉ một instance chạy."],
            why: "Hệ quả trực tiếp: N instance cùng chạy cron thì job chạy N lần. Xem Job Scheduling & Delayed Jobs.",
          },
          {
            cells: ["Kết nối dài (WebSocket)", "Không bỏ được: kết nối gắn với một instance.", "Gateway giữ kết nối, state của phiên ở pub/sub hoặc store."],
            why: "ALB coi WebSocket là sticky sẵn: target trả `101` lúc upgrade sẽ giữ cả kết nối (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions). Xem Realtime Gateway Ở Quy Mô Lớn.",
          },
        ],
      },
    },
    {
      title: "Sticky session: lối tắt có giá",
      points: [
        {
          t: "**Sticky session** (session affinity) gắn một user vào một target cố định bằng cookie của load balancer.",
          why: "ALB có hai kiểu: cookie do load balancer sinh (`AWSALB`) và cookie do app đặt tên; thời hạn stickiness của cả hai đặt từ 1 giây tới 7 ngày (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions). Khi đã sticky, request sau bỏ qua thuật toán routing.",
        },
        {
          t: "**Target chết, session mất** — load balancer chuyển user sang target khác; session trong RAM máy cũ mất theo.",
          why: "Cookie trỏ tới target đã deregister hoặc unhealthy thì ALB chọn target mới và ghi lại cookie (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions). Sticky chỉ giảm số lần đổi máy, không thay được store dùng chung.",
        },
        {
          t: "**Thêm máy, tải vẫn lệch** — user cũ vẫn dính máy cũ nên máy mới nhận ít request.",
          why: "Tài liệu ALB nói tăng nhiều target khi đang sticky có thể phân tải không đều, và hướng dẫn rút ngắn thời hạn stickiness để cân lại (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#sticky-sessions).",
        },
        {
          t: "**Twelve-Factor cấm sticky session** — không dùng và không dựa vào nó để giữ state.",
          why: "Nguyên văn: sticky session vi phạm twelve-factor, không bao giờ nên dùng hoặc dựa vào (https://12factor.net/processes). Xem Twelve-Factor & Externalized Config.",
        },
      ],
    },
    {
      title: "Autoscaling: thêm bớt máy theo tải",
      intro: "Vòng lặp autoscaling đi bốn bước; bước sau dùng số đo của bước trước.",
      flow: true,
      points: [
        {
          t: "**Đo metric** — lấy CPU, request mỗi giây hoặc độ dài queue trên mỗi instance.",
          why: "Kubernetes HPA chạy vòng lặp định kỳ, mặc định 15 giây, đặt bằng `--horizontal-pod-autoscaler-sync-period` (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). Suy luận: worker đọc queue thì độ dài queue phản ánh tải sát hơn CPU.",
        },
        {
          t: "**Tính số instance cần** — tỉ lệ metric hiện tại trên metric mục tiêu, nhân số instance đang có.",
          why: "Metric gấp đôi mục tiêu thì số instance gấp đôi (https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/). Xem Chạy ổn định trên Kubernetes cho công thức HPA và các ngưỡng chống dao động.",
        },
        {
          t: "**Khởi động và vào load balancer** — instance mới chỉ nhận traffic sau khi qua health check.",
          why: "Suy luận: instance mới cần thời gian boot và làm nóng cache, nên autoscaling khó đỡ đột biến ngắn hơn thời gian đó. ALB có slow start để tăng dần phần request cho target mới (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#slow-start-mode).",
        },
        {
          t: "**Rút bớt có drain** — ngừng gửi request mới, chờ request đang chạy xong rồi mới tắt.",
          why: "ALB mặc định chờ 300 giây ở trạng thái `draining` trước khi hoàn tất deregister (https://docs.aws.amazon.com/elasticloadbalancing/latest/application/edit-target-group-attributes.html#deregistration-delay). Xem Graceful shutdown: drain traffic.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**App trước, database sau** — scale out tầng app trước; database có state nên scale khó nhất.",
      why: "Thêm app server rẻ và đảo ngược được; database thì cần replica cho đọc và shard cho ghi. Xem Scaling Reads, Sharding & Partitioning và Scale Cube: trục X, Y, Z.",
    },
    {
      t: "**Instance chết bất cứ lúc nào** — thiết kế để mất một instance không mất dữ liệu.",
      why: "Autoscaling, deploy và lỗi phần cứng đều huỷ instance, nên Twelve-Factor coi bộ nhớ và đĩa của process chỉ là cache ngắn hạn cho một thao tác (https://12factor.net/processes).",
    },
  ],
  tips: [
    "Vẽ app server thì nói ngay: stateless, N instance sau load balancer, session ở Redis, file ở blob store.",
    "Bị hỏi \"thêm máy có đủ không\" thì chỉ ra nút cổ chai kế tiếp: database và số kết nối tới nó.",
  ],
  cards: [
    ["Vì sao app server phải stateless mới scale out dễ?", "Request nào tới instance nào cũng được, nên thêm, bớt, thay instance không làm mất session hay file."],
    ["Sticky session hỏng ở đâu?", "Target chết thì session trong RAM mất; thêm máy không chia lại tải ngay vì user cũ vẫn dính máy cũ."],
    ["Thêm app server mãi có scale được không?", "Không: tầng app scale gần tuyến tính, nhưng database và số kết nối tới nó thành nút cổ chai kế tiếp."],
  ],
});
