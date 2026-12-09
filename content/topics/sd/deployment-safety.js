BK.topic({
  id: "deployment-safety",
  track: "sd",
  section: "sd-core",
  title: "Zero-downtime Deployment",
  goal: "Deploy không downtime: expand/contract, feature flag, rollback",
  needs: ["system-architecture", "ecs"],
  tldr: {
    t: "Hai nửa. Hạ tầng: **rolling**, blue/green, canary, tắt instance gọn. Dữ liệu: bản cũ và mới chạy cùng lúc, nên schema, API phải tương thích; đổi phá vỡ thì **expand/contract**.",
    why: "Mọi cách deploy không downtime đều có lúc hai bản cùng phục vụ, rollback lại mở ra lần nữa. Code cũ crash vì cột bị đổi tên là lỗi xảy ra dù hạ tầng đúng hết.",
  },
  story: {
    problem: "Đổi tên cột `phone` thành `phone_number` một lần: pod cũ còn sống `SELECT phone` và trả 500, rollback cũng không cứu được.",
    idea: "Tách deploy khỏi release bằng feature flag, đổi schema theo expand → migrate → contract, canary trước rồi tự rollback.",
    tradeoff: "Một lần đổi tên cột thành 3–4 lần deploy cách nhau nhiều ngày, và flag là nợ kỹ thuật nếu không dọn.",
  },
  diagrams: [
    {
      src: "content/svg/deployment-safety-blue-green-canary.svg",
      caption: "Blue/green đổi toàn bộ traffic một lần và rollback bằng đảo router; canary đưa phần nhỏ traffic sang v2, so với đối chứng rồi tăng dần.",
      source: "https://docs.aws.amazon.com/whitepapers/latest/blue-green-deployments/introduction.html",
    },
    {
      src: "content/svg/deployment-safety-expand-contract.svg",
      caption: "Expand/contract khi đổi tên cột: năm lần deploy riêng, bước nào cũng rollback được về bước trước.",
      source: "https://martinfowler.com/bliki/ParallelChange.html",
    },
  ],
  table: {
    head: ["Chiến lược", "Cách làm", "Rollback", "Giá phải trả"],
    rows: [
      {
        cells: ["Rolling", "Thay dần; Kubernetes mặc định `maxSurge`/`maxUnavailable` 25%", "`kubectl rollout undo`, vài phút", "Hai phiên bản cùng chạy"],
        why: "Giữ 10 ReplicaSet cũ (`revisionHistoryLimit`), báo thất bại sau `progressDeadlineSeconds` 600 (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/). Chi tiết ở `k8s-core`.",
      },
      {
        cells: ["Blue/green", "Dựng môi trường mới cạnh cũ, chuyển router", "Chuyển router về blue, gần tức thì", "Gấp đôi tài nguyên; cần schema tương thích"],
        why: "Blue vẫn chạy nguyên nên rollback chỉ là đảo router (https://sre.google/workbook/canarying-releases/). Hai môi trường cùng ghi một DB.",
      },
      {
        cells: ["Canary", "Phần nhỏ traffic, so đối chứng, tăng dần", "Rút canary; ít user bị ảnh hưởng", "Cần metric theo phiên bản, đủ traffic"],
        why: "Thiệt hại tỉ lệ với phần traffic tiếp xúc. So SLI giữa canary và đối chứng, đừng so trước–sau vì thời gian gây nhiễu. Cách chọn metric và đọc kết quả: xem Canary analysis và progressive delivery.",
      },
      {
        cells: ["Recreate", "Tắt hết bản cũ rồi bật bản mới", "Deploy lại bản cũ", "Có downtime"],
        why: "Dùng khi hai phiên bản tuyệt đối không được chạy cùng lúc, ví dụ đổi định dạng file trên volume chung.",
      },
    ],
  },
  points: [
    {
      t: "**Rút instance trước khi tắt** — `preStop` ngủ vài giây cho LB rút pod, rồi app drain có deadline trong `terminationGracePeriodSeconds`.",
      why: "Kubernetes rút endpoint song song với lúc tắt pod, nên vài giây đầu vẫn có request tới (https://kubernetes.io/docs/concepts/workloads/pods/pod-termination/). Dòng thời gian, ngân sách grace, keep-alive, GOAWAY: xem Graceful shutdown: drain traffic. App bắt `SIGTERM` thế nào: xem Signal & Graceful Shutdown.",
    },
    {
      t: "**Readiness probe** quyết định khi nào pod nhận traffic, nên ready phải nghĩa là phục vụ được thật.",
      why: "Rolling update chỉ thay tiếp đợt pod kế khi pod mới đã ready. Luôn trả OK thì pod chưa khởi động xong đã nhận traffic. Kiểm sâu cả DB chính thì DB chậm là mọi pod cùng not-ready. Health check chỉ kiểm `/` trả 200 thì bản mới lỗi cấu hình DB vẫn bị coi là khoẻ; canary theo dõi tỉ lệ lỗi thật mới bắt được lỗi này. Xem Warm-up & Cold Start khi Deploy.",
    },
    {
      t: "**Expand/contract** — expand thêm cái mới cạnh cái cũ, migrate chuyển dần, contract xoá cái cũ.",
      why: "Còn gọi là parallel change (https://martinfowler.com/bliki/ParallelChange.html). Đổi tên cột: (1) thêm cột, ghi cả hai; (2) backfill; (3) đọc cột mới; (4) thôi ghi cột cũ; (5) xoá cột cũ. Mỗi bước rollback được.",
    },
    {
      t: "**Migration lớn có thể khoá bảng** — phần lớn dạng `ALTER TABLE` lấy `ACCESS EXCLUSIVE`; tạo index thì dùng `CREATE INDEX CONCURRENTLY`.",
      why: "`DEFAULT` volatile như `clock_timestamp()` còn viết lại cả bảng (https://www.postgresql.org/docs/current/sql-altertable.html). Khoá này chặn cả `SELECT` (https://www.postgresql.org/docs/current/explicit-locking.html), còn `CREATE INDEX CONCURRENTLY` tránh chặn ghi (https://www.postgresql.org/docs/current/sql-createindex.html). Ràng buộc thì `NOT VALID` rồi `VALIDATE`; đặt `lock_timeout` ngắn vì mặc định chờ vô hạn.",
    },
    {
      t: "**Feature flag tách deploy khỏi release** — tắt ngay khi có sự cố, không cần deploy lại.",
      why: "Tắt flag mất vài giây, deploy lại mất vài phút. Bốn loại flag (https://martinfowler.com/articles/feature-toggles.html), hạn gỡ flag và cách đánh giá flag an toàn được bàn trong bài Feature flag trong vận hành.",
    },
    {
      t: "**API, message tương thích hai chiều** — thêm trường tuỳ chọn thì được; xoá, đổi kiểu, đổi nghĩa thì không. Consumer bỏ qua trường lạ.",
      why: "Message trong Kafka sống lâu hơn lần deploy. Protobuf không đổi số hiệu trường, trường đã xoá phải `reserved` (https://protobuf.dev/programming-guides/proto3/).",
    },
    {
      t: "**Rollback luôn khả thi** — giữ artifact cũ, migration cùng code mới chỉ thêm, canary vượt ngưỡng thì tự rollback.",
      why: "Xoá cột cùng lần với code mới thì code cũ hết chạy được, nên contract luôn là lần deploy riêng, đi cuối. ECS deployment circuit breaker có tuỳ chọn tự rollback (https://docs.aws.amazon.com/AmazonECS/latest/developerguide/deployment-circuit-breaker.html); Kubernetes chỉ báo Deployment kẹt sau `progressDeadlineSeconds`, không tự rollback (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/).",
    },
  ],
  sections: [
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Chạy migration lúc khởi động mọi pod.",
          why: "N pod cùng chạy migration, tranh khoá. Chạy như một job riêng trước rollout.",
        },
        {
          t: "Backfill hàng triệu dòng bằng một `UPDATE`.",
          why: "Transaction khổng lồ giữ khoá, sinh WAL lớn làm replica trễ. Backfill theo lô vài nghìn dòng.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Trả lời hai nửa: hạ tầng (rolling/canary, readiness, graceful shutdown) và **tương thích** (expand/contract, API hai chiều, feature flag).",
      why: "Phần lớn ứng viên chỉ nói nửa hạ tầng, trong khi deploy thật hỏng ở nửa tương thích.",
    },
  ],
  cards: [
    [
      "Vì sao đổi tên cột không làm trong một lần deploy?",
      "Bản cũ và mới cùng chạy khi rolling, rollback. Phải thêm cột, ghi cả hai, backfill, đọc cột mới, thôi ghi, xoá cột cũ.",
    ],
    [
      "Blue/green và canary khác nhau thế nào?",
      "Blue/green chuyển toàn bộ traffic một lần, rollback bằng chuyển lại. Canary đưa bản mới tới phần nhỏ traffic, so metric rồi tăng dần.",
    ],
    [
      "Readiness probe nên kiểm sâu tới DB chính không?",
      "Thường không: DB chậm làm mọi pod cùng not-ready, rút hết traffic. Readiness kiểm pod tự phục vụ được; lỗi phụ thuộc xử lý bằng timeout, circuit breaker.",
    ],
  ],
});
