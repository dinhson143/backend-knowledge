BK.problem({
  id: "job-scheduler",
  level: 2,
  title: "Distributed Job Scheduler",
  hi: "job-scheduler",
  summary: "Hàng triệu job hẹn giờ và lặp theo cron chạy đúng giờ, ít nhất một lần, không chạy trùng, có retry, ưu tiên và theo dõi trạng thái.",
  topics: ["job-scheduling", "queue", "dist-lock", "idempotency", "durable-execution", "db-locking", "sharding"],
  fr: [
    "Tạo job chạy một lần vào thời điểm định trước hoặc lặp theo biểu thức cron kèm time zone",
    "Worker chạy job đúng giờ, retry khi lỗi theo chính sách của job",
    "Job có mức ưu tiên; job ưu tiên cao không bị job thường chặn",
    "Tạm dừng, tiếp tục, huỷ job; chạy lại thủ công một lần chạy đã lỗi",
    "Xem trạng thái và lịch sử từng lần chạy (chờ, đang chạy, xong, lỗi)",
  ],
  nfr: [
    {
      t: "Lần chạy bắt đầu trong vài giây sau giờ hẹn, kể cả lúc đỉnh đầu giờ",
      why: "Cron của người dùng dồn về phút 0 và giờ 0, nên tải không đều mà đến thành từng đợt. Độ trễ dispatch (lúc bắt đầu trừ giờ hẹn) là SLO chính.",
    },
    {
      t: "At-least-once: không lần chạy nào bị mất dù scheduler hay worker chết",
      why: "Lần chạy được ghi bền trước khi tới giờ, nên mọi thành phần chết chỉ làm trễ. Mất một lần chạy (sao lưu, đối soát, gửi hoá đơn) thường khó phát hiện hơn chạy trễ.",
    },
    {
      t: "Không chạy trùng: hiệu ứng của mỗi lần chạy xảy ra một lần",
      why: "Queue có thể giao một message hai lần, và lease (quyền giữ lần chạy có thời hạn) có thể bị thu hồi khi worker cũ vẫn đang chạy. Vì vậy chặn ở hai lớp: claim có điều kiện trong DB và idempotency key truyền tới dịch vụ đích. Giao đúng một lần qua mạng không đảm bảo được, chỉ làm hiệu ứng xảy ra một lần được.",
    },
    {
      t: "Mở rộng ngang theo số job; một scheduler hay worker chết không dừng hệ thống",
      why: "Chia lần chạy theo shard để nhiều scheduler quét song song mà không giẫm nhau, và worker không giữ trạng thái nên thêm bớt tự do.",
    },
  ],
  capacity: "Giả định 10 triệu job đang hoạt động, trung bình 10 lần chạy/ngày: 100.000.000 / 86.400 s ≈ 1.160 lần chạy/s, đỉnh đầu giờ ×10 ≈ 12.000/s. Mỗi lần chạy ~4 lần ghi (tạo, QUEUED, RUNNING, kết thúc) nên DB nhận ~4.600 ghi/s trung bình và ~48.000/s lúc đỉnh. Bản ghi lần chạy ~500 B: 100 triệu × 500 B = 50 GB/ngày, giữ 30 ngày ≈ 1,5 TB. Job chạy trung bình 10 s thì có ~1.160 × 10 ≈ 11.600 job chạy đồng thời.",
  entities: ["Job (id, cron, time_zone, priority, retry_policy, status)", "Execution (job_id, scheduled_at, status, attempt, lease_owner, lease_until)", "ExecutionLog (thời điểm, kết quả, lỗi)"],
  api: [
    "POST /jobs { cron | run_at, time_zone, priority, retry_policy, payload } → 201 { jobId }",
    "PATCH /jobs/{id} { status: PAUSED | ACTIVE } và DELETE /jobs/{id}",
    "GET /jobs/{id}/executions?status=FAILED&cursor=… → danh sách lần chạy",
    "POST /executions/{id}/retry → 202 (chạy lại thủ công)",
  ],
  hldWhy: [
    "**Jobs DB** lưu định nghĩa job và từng lần chạy, partition theo thời gian và chia shard theo `job_id`.",
    "**Scheduler** quét lần chạy tới hạn trong vài phút tới bằng `SKIP LOCKED`, chuyển QUEUED rồi đẩy vào queue có hẹn giờ.",
    "**Queue** tách theo priority và giữ message tới đúng giờ, để worker chỉ cần lấy việc đã tới hạn.",
    "**Worker** claim lần chạy bằng một lần ghi có điều kiện, giữ lease bằng heartbeat, gọi dịch vụ đích với idempotency key.",
    "**Watchdog** trả lần chạy có lease hết hạn hoặc kẹt ở QUEUED về hàng đợi, để worker hay scheduler chết chỉ làm trễ.",
  ],
  hld: {
    id: "hld-job-scheduler",
    title: "HLD — Distributed Job Scheduler",
    h: 400,
    scenario: "Lần chạy ghi bền trong DB; scheduler đẩy việc sắp tới hạn vào queue; worker claim, chạy và chốt trạng thái.",
    context: "Mỗi lần chạy là một dòng có trạng thái và `attempt`. Để ý ô Jobs DB: mọi chuyển trạng thái đều là ghi có điều kiện, nên message trùng hay worker cũ tỉnh lại đều bị từ chối.",
    nodes: [
      { id: "client", x: 70, y: 70, label: "Client" },
      { id: "api", x: 270, y: 70, label: "Job API", w: 140 },
      { id: "db", x: 500, y: 70, label: "Jobs DB", s: "jobs · executions", w: 150 },
      { id: "sched", x: 270, y: 210, label: "Scheduler", s: "quét 5 phút tới", w: 140 },
      { id: "queue", x: 500, y: 210, label: "Queue", s: "high · normal · low", w: 150 },
      { id: "worker", x: 730, y: 210, label: "Worker" },
      { id: "watch", x: 500, y: 330, label: "Watchdog", s: "lease hết hạn", w: 150 },
      { id: "target", x: 730, y: 330, label: "Dịch vụ đích" },
    ],
    links: [
      ["client", "api"],
      ["api", "db"],
      ["sched", "db"],
      ["sched", "queue"],
      ["queue", "worker"],
      ["worker", "db"],
      ["worker", "target"],
      ["watch", "db"],
    ],
    variants: [
      {
        name: "Một lần chạy đúng giờ",
        steps: [
          {
            note: "Tạo job: ghi **job và lần chạy đầu tiên** cùng một transaction.",
            msgs: [
              ["client", "api", "POST /jobs cron */5"],
              ["api", "db", "INSERT job + exec 10:05", "ok"],
              ["api", "client", "201", "ok"],
            ],
            set: { db: "exec 10:05 SCHEDULED" },
            detail: "Chỉ tạo lần chạy kế tiếp, không sinh trước cả năm. Unique `(job_id, scheduled_at)` chặn hai nơi cùng tạo một lần chạy.",
          },
          {
            note: "Scheduler lấy việc tới hạn trong 5 phút tới bằng **`SKIP LOCKED`**.",
            msgs: [
              ["sched", "db", "SELECT … FOR UPDATE SKIP LOCKED"],
              ["db", "sched", "exec 10:05"],
              ["sched", "db", "QUEUED + INSERT exec 10:10", "ok"],
              ["sched", "queue", "send, delay tới 10:05", "ok"],
            ],
            set: { db: "10:05 QUEUED · 10:10 SCHEDULED" },
            detail: "Dòng đang bị scheduler khác khoá thì bị bỏ qua thay vì chờ, nên nhiều scheduler quét cùng bảng không giẫm nhau. Message timer của SQS giữ message ẩn tối đa 15 phút.",
          },
          {
            note: "Worker nhận message đúng giờ và **claim** bằng ghi có điều kiện.",
            msgs: [
              ["queue", "worker", "exec 10:05 (lúc 10:05)"],
              ["worker", "db", "RUNNING nếu đang QUEUED, attempt=1", "ok"],
            ],
            set: { db: "10:05 RUNNING a1", worker: "lease 60 s" },
            lesson: "Claim là một câu UPDATE có điều kiện: chỉ một worker thắng, không cần lock ngoài.",
            detail: "Cập nhật trả 0 dòng nghĩa là lần chạy đã có người lấy, worker bỏ message. `lease_until` cho watchdog biết khi nào worker được coi là chết.",
          },
          {
            note: "Gọi dịch vụ đích kèm **idempotency key**, rồi chốt nếu `attempt` còn khớp.",
            msgs: [
              ["worker", "target", "call, key=exec-10:05"],
              ["target", "worker", "200", "ok"],
              ["worker", "db", "SUCCEEDED nếu attempt=1", "ok"],
              ["worker", "queue", "delete message", "ok"],
            ],
            set: { db: "10:05 SUCCEEDED", worker: "rảnh" },
            detail: "Key gắn với lần chạy (job và giờ hẹn), không gắn với attempt, nên lần retry gửi cùng key và dịch vụ đích trả lại kết quả cũ.",
          },
        ],
      },
      {
        name: "Worker chết, message giao lại",
        steps: [
          {
            note: "Worker **chết** khi đang chạy; lần chạy kẹt ở RUNNING.",
            msgs: [
              ["worker", "target", "call, key=exec-10:05", "err"],
            ],
            set: { db: "10:05 RUNNING a1", worker: "down" },
            bad: ["worker"],
            detail: "Không ai biết dịch vụ đích đã nhận lệnh hay chưa. Heartbeat ngừng nên `lease_until` sẽ trôi qua.",
          },
          {
            note: "Watchdog thấy **lease hết hạn**, hẹn lại theo backoff.",
            msgs: [
              ["watch", "db", "RUNNING và lease_until < now"],
              ["watch", "db", "SCHEDULED, chạy lại 10:05:30", "warn"],
            ],
            set: { db: "10:05 SCHEDULED a1" },
            detail: "Backoff kèm jitter để nhiều lần chạy lỗi cùng lúc không quay lại cùng giây. Hết số attempt cho phép thì chuyển FAILED và báo động.",
          },
          {
            note: "Message cũ được **giao lại**: claim trả 0 dòng nên worker bỏ qua.",
            msgs: [
              ["queue", "worker", "exec 10:05 (giao lại)", "warn"],
              ["worker", "db", "RUNNING nếu đang QUEUED"],
              ["db", "worker", "0 dòng: bỏ", "ok"],
            ],
            set: { worker: "worker mới" },
            good: ["worker"],
            lesson: "Queue giao trùng là bình thường; điều kiện trên trạng thái biến nó thành vô hại.",
            detail: "Worker chết chưa xoá message, nên hết visibility timeout SQS giao lại nó. Standard queue là at-least-once nên kể cả khi không ai chết, một message vẫn có thể tới hai lần (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html).",
          },
          {
            note: "Lần thử 2 chạy; dịch vụ đích thấy **key cũ** nên không làm lại.",
            msgs: [
              ["sched", "queue", "exec 10:05 attempt 2"],
              ["queue", "worker", "exec 10:05"],
              ["worker", "db", "RUNNING, attempt=2", "ok"],
              ["worker", "target", "call, key=exec-10:05"],
              ["target", "worker", "200 (kết quả cũ)", "ok"],
            ],
            set: { db: "10:05 RUNNING a2" },
            detail: "Scheduler chuyển dòng sang QUEUED trước khi gửi, nên claim lần này thắng. Nếu lần thử 1 đã chạm dịch vụ đích, idempotency key chặn hiệu ứng lặp; nếu chưa, lần thử 2 chạy thật.",
          },
          {
            note: "Worker cũ chậm chốt `attempt=1` bị **từ chối** (fencing).",
            msgs: [
              ["worker", "db", "SUCCEEDED nếu attempt=2", "ok"],
              ["worker", "db", "SUCCEEDED nếu attempt=1 (worker cũ)", "err"],
            ],
            set: { db: "10:05 SUCCEEDED" },
            lesson: "`attempt` là fencing token: ghi của chủ cũ không đè lên chủ mới.",
            detail: "Worker bị GC pause dài vẫn tưởng mình giữ lease. Mọi lần ghi kèm điều kiện `attempt` nên trạng thái chỉ đi theo lần thử mới nhất.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Hàng triệu job, làm sao chạy đúng giờ kể cả lúc đầu giờ?",
      bad: "Cron trên mỗi máy, hoặc quét toàn bảng mỗi giây.",
      good: "Index `(status, scheduled_at)`, nhiều scheduler quét bằng `SKIP LOCKED`.",
      great: "Quét trước vài phút vào queue có hẹn giờ, chia shard, partition theo thời gian, jitter cho lịch tròn giờ.",
      why: {
        bad: "Cron trên mỗi máy chạy trùng và mất khi máy chết. Quét toàn bảng 1,5 TB mỗi giây làm DB bận chỉ để tìm vài nghìn dòng tới hạn.",
        good: "Index cho truy vấn tới hạn rẻ; `SKIP LOCKED` bỏ qua dòng scheduler khác đang khoá nên nhiều consumer dùng bảng như queue được (https://www.postgresql.org/docs/current/sql-select.html). Nhưng quét từng giây thì độ chính xác phụ thuộc chu kỳ quét và đỉnh đầu giờ dồn vào một primary.",
        great: "Scheduler đẩy trước việc của 5 phút tới với message timer, SQS giữ ẩn tối đa 15 phút rồi mới giao, và chỉ standard queue có timer từng message, FIFO thì không (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-message-timers.html). Shard theo `job_id` chia ~48.000 ghi/s lúc đỉnh cho nhiều primary; partition bảng theo ngày để xoá lịch sử bằng drop partition. Jitter (độ lệch ngẫu nhiên) tuỳ chọn rải các lịch `0 * * * *` ra vài giây để đỉnh đầu giờ thấp hơn.",
      },
    },
    {
      q: "Worker chết hoặc message giao lại, làm sao không chạy trùng?",
      bad: "Tin queue giao đúng một lần, hoặc khoá Redis có TTL.",
      good: "Claim bằng `UPDATE … WHERE status='QUEUED'` kèm lease.",
      great: "Lease có heartbeat, `attempt` làm fencing token, idempotency key theo lần chạy tới dịch vụ đích.",
      why: {
        bad: "SQS là at-least-once nên không đảm bảo một message không tới hai lần (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html). Khoá TTL không có fencing thì worker bị GC pause vẫn ghi sau khi khoá đã sang người khác. Xem Distributed Lock.",
        good: "Ghi có điều kiện chỉ cho một worker thắng và lease cho phép thu hồi việc của worker chết. Nhưng worker cũ tỉnh lại vẫn có thể chốt đè, và hiệu ứng ở dịch vụ đích vẫn có thể lặp.",
        great: "Lần claim sau khi thu hồi tăng `attempt`; mọi ghi trạng thái đều kèm `attempt` nên ghi của chủ cũ trả 0 dòng. Key `(job_id, scheduled_at)` không đổi giữa các lần thử nên dịch vụ đích bỏ hiệu ứng lặp. Xem Idempotency.",
      },
    },
    {
      q: "Job lỗi thì retry thế nào mà không thành bão?",
      bad: "Retry ngay, không giới hạn số lần.",
      good: "Exponential backoff và số lần thử tối đa.",
      great: "Backoff có jitter, phân loại lỗi, FAILED kèm báo động và chạy lại thủ công, timeout theo job.",
      why: {
        bad: "Dịch vụ đích đang quá tải nhận thêm cả nghìn lần thử cùng lúc, và job lỗi vĩnh viễn chiếm worker mãi.",
        good: "Backoff giãn khoảng cách giữa các lần thử nên dịch vụ đích có thời gian hồi phục, và giới hạn số lần thì job hỏng hẳn không chiếm worker mãi. Nhưng các lần chạy lỗi cùng lúc có cùng lịch backoff nên vẫn quay lại cùng giây.",
        great: "Jitter thêm độ ngẫu nhiên vào backoff để rải các lần thử ra theo thời gian (https://builder.aws.com/content/3EumjoZascWd1oZiEgL8ORlv3qE/timeouts-retries-and-backoff-with-jitter). Lỗi không retry được (payload sai, 4xx) chuyển FAILED ngay; hết số lần thì giữ lại để người vận hành xem và chạy lại. Retry là hẹn lại `scheduled_at` trong DB nên đi qua cùng đường dispatch, không có vòng retry riêng.",
      },
    },
    {
      q: "Scheduler chết một giờ, hoặc lần trước chưa xong mà tới giờ lần sau?",
      bad: "Tính giờ kế tiếp theo giờ máy chủ, lỡ thì bỏ hoặc chạy bù tất cả.",
      good: "Lưu time zone theo job, tính `scheduled_at` ra UTC, chỉ tạo lần kế tiếp.",
      great: "Chính sách rõ cho từng job: cửa sổ chạy bù và overlap policy (skip, buffer một lần, cho chồng).",
      why: {
        bad: "Đổi máy hay đổi time zone máy chủ làm lịch lệch. Chạy bù 60 lần chạy lỡ cùng lúc dồn tải vào dịch vụ đích, còn bỏ hết thì mất việc quan trọng.",
        good: "Lịch không còn phụ thuộc máy chủ: \"9 giờ sáng\" của job luôn tính theo time zone của job, còn `scheduled_at` lưu UTC nên index và so sánh đơn giản. Kubernetes CronJob cũng cho đặt `.spec.timeZone`; không đặt thì dùng time zone của kube-controller-manager (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). Nhưng ứng viên chưa nói lần lỡ và lần chạy chồng lên nhau xử lý thế nào.",
        great: "Temporal Schedule có catchup window (lần lỡ trễ quá khoảng này thì bỏ, không chạy bù) mặc định một năm, và overlap policy (lần trước chưa xong thì lần sau làm gì) mặc định Skip (https://docs.temporal.io/schedule). CronJob quá 100 lần lỡ thì ghi cảnh báo và chỉ chạy lần gần nhất (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). Cho mỗi job chọn rõ thay vì một mặc định ngầm.",
      },
    },
  ],
  sims: ["queue", "redlock", "idem-retry", "retry-storm", "durable-replay"],
  tiers: [
    {
      title: "Một scheduler, một DB, chạy đúng giờ",
      angle: "Thiết kế tối thiểu chạy đúng cho vài nghìn job, chưa lo tải và lỗi.",
      points: [
        {
          t: "Mỗi lần chạy là một dòng có trạng thái: SCHEDULED, QUEUED, RUNNING, SUCCEEDED, FAILED.",
          why: "Trạng thái bền trong DB nên khởi động lại scheduler vẫn biết việc nào chưa chạy. Lịch sử lần chạy cũng là thứ người dùng cần xem.",
        },
        {
          t: "Job lặp chỉ sinh lần chạy kế tiếp; unique `(job_id, scheduled_at)` chặn tạo trùng.",
          why: "Sinh trước cả năm làm bảng phình và khó sửa khi người dùng đổi cron. Unique để hai lần tính cùng một giờ chỉ tạo một dòng.",
        },
        "Scheduler quét lần chạy tới hạn mỗi giây và giao cho worker qua queue.",
      ],
    },
    {
      title: "Hàng triệu job và đỉnh đầu giờ",
      angle: "Tải tăng nghìn lần và dồn vào phút 0, nên một primary và vòng quét từng giây không đủ.",
      points: [
        {
          t: "Nhiều scheduler quét song song bằng `SKIP LOCKED`, chia shard theo `job_id`.",
          why: "Dòng đang bị khoá thì bị bỏ qua nên scheduler không chờ nhau. Shard chia ~48.000 ghi/s lúc đỉnh cho nhiều primary. Xem Sharding & Partitioning.",
        },
        {
          t: "Quét trước 5 phút và đẩy vào queue có hẹn giờ thay vì đợi đúng giây.",
          why: "Độ chính xác không còn phụ thuộc chu kỳ quét, và đỉnh đầu giờ được chuẩn bị trước vài phút. Message timer của SQS giới hạn 15 phút nên cửa sổ quét phải nhỏ hơn.",
        },
        {
          t: "Queue tách theo priority, worker lấy theo trọng số để việc thường không chết đói.",
          why: "Một queue chung thì việc cao bị kẹt sau đống việc thấp. Ưu tiên tuyệt đối thì việc thấp không bao giờ tới lượt khi tải cao.",
        },
        "Bảng lần chạy partition theo ngày; index `(status, scheduled_at)` chỉ phủ phần đang hoạt động.",
      ],
    },
    {
      title: "Scheduler, worker hay queue chết giữa chừng",
      angle: "Giờ hỏi lần chạy đi đâu khi một bước hỏng, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "Worker claim bằng ghi có điều kiện, giữ lease bằng heartbeat; watchdog thu hồi lease hết hạn.",
          why: "Worker chết không ai báo, nên chỉ thời hạn lease mới phát hiện được. Heartbeat để job dài không bị thu hồi oan.",
        },
        {
          t: "`attempt` làm fencing token cho mọi lần ghi trạng thái.",
          why: "Worker cũ bị GC pause tỉnh lại sẽ chốt sai nếu không có điều kiện này. Xem Distributed Lock.",
        },
        {
          t: "Dòng kẹt ở QUEUED quá lâu được đẩy lại vào queue.",
          why: "Scheduler có thể chết sau khi ghi QUEUED mà trước khi gửi message. Gửi lại an toàn vì claim chặn trùng.",
        },
        {
          t: "Idempotency key theo lần chạy truyền tới dịch vụ đích.",
          why: "Claim chỉ chặn trùng trong hệ thống của mình; worker chết sau khi gọi đích thì lần thử sau vẫn gọi lại. Xem Idempotency.",
        },
      ],
    },
    {
      title: "Nhiều tenant, không ai làm nghẽn ai",
      angle: "Từ \"đúng và bền\" sang \"công bằng, an toàn và nhìn thấy được\".",
      points: [
        {
          t: "Quota theo tenant: số job, số lần chạy mỗi phút, số worker đồng thời.",
          why: "Một tenant tạo triệu lần chạy cùng giờ sẽ chiếm hết worker. Quota chặn ở API khi tạo và ở dispatch khi chạy.",
        },
        {
          t: "Payload chỉ chứa tham chiếu tới secret, worker lấy secret lúc chạy.",
          why: "Bảng lần chạy được đọc bởi UI, log và người vận hành; secret trong payload sẽ lộ qua các đường đó.",
        },
        {
          t: "Metric chính: độ trễ dispatch, tuổi việc cũ nhất trong queue, tỉ lệ FAILED, số lease bị thu hồi.",
          why: "Độ trễ dispatch là SLO người dùng cảm thấy. Lease bị thu hồi tăng đột ngột báo worker chết hàng loạt hoặc timeout đặt sai.",
        },
        "Pause theo job hoặc theo tenant là công tắc khẩn cấp khi job gây hại cho hệ thống khác.",
      ],
    },
    {
      title: "Giữ lịch sử rẻ, đổi cách chạy an toàn",
      angle: "Hệ thống đã chạy lâu: chi phí theo lịch sử và số worker tăng, và job ngày càng nhiều bước.",
      points: [
        {
          t: "Xoá lịch sử cũ bằng drop partition theo ngày thay vì `DELETE`.",
          why: "Drop hoặc detach partition nhanh hơn nhiều so với xoá từng dòng và tránh chi phí `VACUUM` (https://www.postgresql.org/docs/current/ddl-partitioning.html).",
        },
        {
          t: "Autoscale worker theo tuổi việc cũ nhất trong queue, không theo CPU.",
          why: "Worker chờ I/O dịch vụ đích có CPU thấp nhưng queue vẫn đầy. Tuổi việc phản ánh đúng độ trễ người dùng thấy.",
        },
        {
          t: "Job nhiều bước chuyển sang durable execution thay vì tự ghép retry giữa các bước.",
          why: "Scheduler chỉ nên khởi động lần chạy; trạng thái từng bước, retry và chờ dài là việc của engine như Temporal. Xem Durable Execution.",
        },
      ],
    },
  ],
});
