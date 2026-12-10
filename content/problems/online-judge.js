BK.problem({
  id: "online-judge",
  level: 2,
  hi: "leetcode",
  title: "Online judge kiểu LeetCode",
  summary: "Thí sinh nộp code, hệ thống chạy trong sandbox cô lập với giới hạn thời gian và bộ nhớ, trả verdict và cập nhật bảng xếp hạng contest gần thời gian thực.",
  topics: ["container-basics", "queue", "pattern-long-tasks", "redis", "idempotency", "k8s-security"],
  fr: [
    "Xem đề, viết code và nộp bài bằng nhiều ngôn ngữ",
    "Chấm bài trên bộ test ẩn, trả verdict (kết quả chấm): AC đúng, WA sai đáp án, TLE quá thời gian, MLE quá bộ nhớ, RE lỗi khi chạy, CE lỗi biên dịch",
    "Xem trạng thái và lịch sử các lần nộp của mình",
    "Tham gia contest có giờ bắt đầu, giờ kết thúc và bảng xếp hạng",
    "Bảng xếp hạng cập nhật trong vài giây sau mỗi verdict",
  ],
  nfr: [
    {
      t: "Code của thí sinh không thoát được sandbox, không đọc được test ẩn và không chạm mạng",
      why: "Mọi submission là code không tin cậy chạy trên máy của mình. Một lần thoát sandbox là lộ test, lộ code người khác hoặc chiếm máy chấm.",
    },
    {
      t: "Verdict công bằng: cùng code cho cùng kết quả TLE hay AC giữa các lần chấm",
      why: "Thời gian chạy dao động theo máy và theo hàng xóm cùng máy. Đo CPU time trên máy chấm đồng nhất thì sai lệch nhỏ hơn đo wall time.",
    },
    {
      t: "Chịu đỉnh nộp bài cuối contest; verdict trong vài giây ở p95",
      why: "Thí sinh dồn nộp ở những phút cuối nên tải đỉnh ước ~1.100 submission/s, gấp ba trung bình. Hàng đợi hấp thụ đỉnh, worker tự scale theo độ sâu hàng đợi và tuổi job cũ nhất.",
    },
    {
      t: "Không mất submission; chấm lại không làm sai bảng xếp hạng",
      why: "Worker có thể chết giữa lúc chấm nên job phải được giao lại. Ghi verdict idempotent theo submissionId để lần chấm thứ hai không cộng điểm hai lần.",
    },
  ],
  capacity: "Giả định contest 100.000 thí sinh trong 90 phút, mỗi người nộp 20 lần: 2.000.000 submission / 5.400 s ≈ 370/s, đỉnh cuối giờ ×3 ≈ 1.100/s. Mỗi submission chạy 50 test tốn tổng ~2 s CPU nên đỉnh cần ~2.200 core bận, cộng dư 30% ≈ 2.900 core. Code 2 KB × 2.000.000 ≈ 4 GB mỗi contest. Bảng xếp hạng: 100.000 người poll mỗi 10 s ≈ 10.000 lượt đọc/s, phần lớn đọc cùng trang đầu nên cache được.",
  entities: ["Problem (giới hạn thời gian, bộ nhớ)", "TestCase (lưu ở blob)", "Submission (id, code, ngôn ngữ, trạng thái, verdict)", "Contest", "ContestScore (userId, số bài, penalty)"],
  api: [
    "POST /problems/{id}/submissions { language, code, contestId? } → 202 { submissionId }",
    "GET /submissions/{id} → { status: QUEUED | RUNNING | DONE, verdict?, runtimeMs?, memoryKb? }",
    "GET /contests/{id}/leaderboard?page=1 → [{ rank, user, solved, penalty }]",
    "GET /contests/{id}/leaderboard/me → { rank, solved, penalty }",
  ],
  hldWhy: [
    "**Submission API** chỉ lưu submission rồi trả 202, vì chấm mất vài giây và không nên giữ request mở.",
    "**Hàng đợi chấm** tách theo ngôn ngữ để mỗi nhóm worker giữ sẵn image và runtime của một ngôn ngữ.",
    "**Judge worker** tải test ẩn về cache cục bộ và chạy từng test trong **sandbox** dùng một lần, có giới hạn CPU, bộ nhớ, số process và không có mạng.",
    "**Submissions DB** là nguồn sự thật của verdict; client poll trạng thái theo submissionId.",
    "**Redis sorted set** giữ bảng xếp hạng contest, dựng lại được từ DB khi mất.",
  ],
  hld: {
    id: "hld-online-judge",
    title: "HLD — Online judge",
    h: 400,
    scenario: "Thí sinh nộp code; job đi qua hàng đợi tới judge worker, chạy trong sandbox rồi cập nhật verdict và bảng xếp hạng.",
    context: "Đường nộp bài và đường chấm tách nhau bằng hàng đợi. Để ý ô Submissions DB đổi QUEUED → RUNNING → AC và ô Leaderboard đổi sau verdict.",
    nodes: [
      { id: "user", x: 70, y: 70, label: "Thí sinh" },
      { id: "api", x: 280, y: 70, label: "Submission API", w: 150 },
      { id: "db", x: 520, y: 70, label: "Submissions DB", s: "trống", w: 150 },
      { id: "q", x: 280, y: 210, label: "Hàng đợi chấm", s: "theo ngôn ngữ", w: 150 },
      { id: "worker", x: 280, y: 340, label: "Judge worker", w: 150 },
      { id: "sandbox", x: 520, y: 340, label: "Sandbox", s: "không mạng", w: 150 },
      { id: "tests", x: 70, y: 340, label: "Test store", s: "blob" },
      { id: "lb", x: 720, y: 210, label: "Leaderboard", s: "sorted set", w: 130 },
    ],
    links: [
      ["user", "api"],
      ["api", "db"],
      ["api", "q"],
      ["q", "worker"],
      ["tests", "worker"],
      ["worker", "sandbox"],
      ["worker", "db"],
      ["worker", "lb"],
      ["user", "lb"],
    ],
    variants: [
      {
        name: "Nộp bài tới verdict",
        steps: [
          {
            note: "Nộp bài: API **lưu submission, đẩy job, trả 202** ngay.",
            msgs: [
              ["user", "api", "POST submission (python)"],
              ["api", "db", "INSERT s-42 QUEUED", "ok"],
              ["api", "q", "job s-42 → queue python"],
              ["api", "user", "202 { s-42 }", "ok"],
            ],
            set: { db: "s-42 QUEUED" },
            lesson: "Tác vụ dài vài giây đi qua hàng đợi; request chỉ chờ phần ghi nhận.",
            detail: "Ghi DB trước rồi mới đẩy job, nên job nào cũng có bản ghi để tra. Job chỉ mang submissionId, code đọc từ DB hoặc blob. Xem Long-Running Tasks.",
          },
          {
            note: "Worker nhận job, **lấy test từ cache cục bộ**, tạo sandbox mới.",
            msgs: [
              ["q", "worker", "job s-42"],
              ["tests", "worker", "test bài 1 (cache theo version)", "ok"],
              ["worker", "db", "s-42 RUNNING", "ok"],
            ],
            set: { db: "s-42 RUNNING" },
            detail: "Test ẩn có version; worker chỉ tải lại khi version đổi nên không kéo blob cho mỗi submission. Message vẫn thuộc worker này tới khi bị xoá hoặc hết visibility timeout.",
          },
          {
            note: "Chạy từng test trong sandbox với **giới hạn CPU, bộ nhớ, số process**.",
            msgs: [
              ["worker", "sandbox", "run test 1..50, tổng ~2 s CPU, 256 MB"],
              ["sandbox", "worker", "50/50 khớp, 180 ms, 31 MB", "ok"],
            ],
            set: { sandbox: "đã huỷ" },
            detail: "Sandbox chỉ đọc code và input, không có mạng, filesystem chỉ đọc, chạy bằng user không phải root. Chấm xong thì huỷ để lần sau không thấy dấu vết lần trước.",
          },
          {
            note: "Ghi verdict **có điều kiện**, rồi cập nhật bảng xếp hạng.",
            msgs: [
              ["worker", "db", "s-42 AC nếu chưa DONE", "ok"],
              ["worker", "lb", "ZADD contest-7 score(user)", "ok"],
              ["worker", "q", "xoá message", "ok"],
            ],
            set: { db: "s-42 AC", lb: "user-9 hạng 120" },
            lesson: "Verdict ghi một lần theo submissionId; bảng xếp hạng chỉ đổi khi AC đầu tiên của bài đó.",
            detail: "Xoá message sau khi đã ghi DB, nên worker chết giữa hai bước chỉ gây chấm lại, không mất verdict.",
          },
          {
            note: "Client **poll** trạng thái và hạng của mình.",
            msgs: [
              ["user", "api", "GET s-42"],
              ["api", "user", "AC, 180 ms", "ok"],
              ["user", "lb", "ZREVRANK contest-7 user-9"],
              ["lb", "user", "hạng 120", "ok"],
            ],
            detail: "Trang đầu bảng xếp hạng cache 1–2 giây vì 100.000 người đọc cùng một trang. Hạng của mình đọc riêng bằng ZREVRANK, O(log N).",
          },
        ],
      },
      {
        name: "Code độc và worker chết",
        steps: [
          {
            note: "Vòng lặp vô hạn: hết **giới hạn CPU** thì bị kill, verdict TLE.",
            msgs: [
              ["worker", "sandbox", "run test 3"],
              ["sandbox", "worker", "vượt 2 s CPU → kill", "warn"],
            ],
            set: { sandbox: "TLE" },
            bad: ["sandbox"],
            detail: "Đặt thêm giới hạn wall time gấp vài lần CPU time để bắt code ngủ hoặc chờ I/O mãi. Chỉ dựa vào wall time thì máy bận làm code đúng bị TLE oan.",
          },
          {
            note: "Fork bomb và cấp phát vô hạn bị **cgroup** chặn trong sandbox.",
            msgs: [
              ["sandbox", "sandbox", "fork() thất bại ở pids.max", "err"],
              ["sandbox", "worker", "memory.max → OOM kill → MLE", "warn"],
            ],
            set: { sandbox: "MLE" },
            bad: ["sandbox"],
            detail: "Giới hạn nằm ở kernel nên process không tự gỡ được. Worker đọc bộ đếm `oom_kill` của cgroup để báo MLE thay vì RE.",
          },
          {
            note: "Code gọi mạng hoặc đọc file ngoài: **không có đường ra**.",
            msgs: [
              ["sandbox", "tests", "đọc test ẩn / gọi mạng", "err"],
            ],
            bad: ["sandbox"],
            detail: "Sandbox không có network interface ngoài loopback và không mount thư mục test; chỉ input của test đang chạy được đưa vào qua stdin.",
          },
          {
            note: "Worker chết giữa chừng: job **hiện lại sau visibility timeout**.",
            msgs: [
              ["worker", "db", "crash, s-43 kẹt RUNNING", "err"],
              ["q", "worker", "job s-43 (lần 2)", "warn"],
              ["worker", "db", "s-43 WA nếu chưa DONE", "ok"],
            ],
            set: { worker: "worker mới", db: "s-43 WA" },
            bad: ["worker"],
            lesson: "Giao lại là bình thường; ghi verdict có điều kiện nên chấm hai lần vẫn chỉ tính một.",
            detail: "Job quá số lần giao tối đa thì vào DLQ và submission báo lỗi hệ thống để thí sinh nộp lại, thay vì kẹt RUNNING mãi.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Chạy code người lạ thế nào cho an toàn?",
      bad: "Chạy trực tiếp bằng process trên máy worker.",
      good: "Mỗi submission một container có giới hạn tài nguyên.",
      great: "Sandbox dùng một lần với kernel riêng hoặc user-space kernel, không mạng, chỉ đọc, seccomp, không root.",
      why: {
        bad: "Process thấy filesystem, mạng và các process khác của worker. Code chỉ cần đọc thư mục test hoặc gọi ra ngoài là lộ đáp án.",
        good: "Container cô lập bằng namespace và cgroup nhưng vẫn chung kernel với host. Lỗ hổng kernel cho phép thoát container, nên với code thù địch đây chưa đủ. Xem Container là gì?",
        great: "gVisor chặn syscall và đóng vai guest kernel chạy ở userspace, nên syscall của code không đi thẳng tới kernel host (https://gvisor.dev/docs/). Thêm `--network none`, `--read-only`, `--pids-limit` và seccomp profile, tức danh sách syscall được phép gọi (https://docs.docker.com/reference/cli/docker/container/run/); seccomp chỉ lọc syscall, tự nó không phải sandbox (https://docs.kernel.org/userspace-api/seccomp_filter.html).",
      },
    },
    {
      q: "Đo TLE và MLE sao cho đúng và công bằng?",
      bad: "Đo thời gian cả request từ lúc nhận job.",
      good: "Timeout wall time và giới hạn bộ nhớ của container.",
      great: "Giới hạn CPU time cho từng test, wall time làm chốt chặn, đọc sự kiện OOM của cgroup để phân biệt MLE.",
      why: {
        bad: "Thời gian kéo image, tải test và khởi động runtime bị tính cho thí sinh. Máy bận hơn thì cùng code thành TLE.",
        good: "Wall time vẫn đổi theo tải của máy, và container bị OOM kill chỉ thấy exit code nên dễ báo nhầm thành RE.",
        great: "`cpu.stat` đếm `usage_usec` để đo CPU time, `memory.max` gọi OOM killer khi chạm trần, `memory.events` đếm `oom_kill` (https://docs.kernel.org/admin-guide/cgroup-v2.html). Máy chấm cùng cấu hình và mỗi sandbox giữ core riêng để số đo ổn định.",
      },
    },
    {
      q: "Đỉnh nộp bài cuối contest thì sao?",
      bad: "API chấm đồng bộ và giữ request tới khi xong.",
      good: "Hàng đợi chung và một nhóm worker cố định.",
      great: "Hàng đợi theo ngôn ngữ, autoscale theo độ sâu và tuổi job, giới hạn số bài đang chờ mỗi người, chấm idempotent.",
      why: {
        bad: "Mỗi request giữ kết nối vài giây; đỉnh 1.100 submission/s làm cạn thread và timeout lan sang cả đường xem đề.",
        good: "Không mất job nhưng worker cố định thì đỉnh thành hàng chờ dài, và một ngôn ngữ chậm chặn ngôn ngữ khác.",
        great: "Scale theo tuổi job cũ nhất phản ánh độ trễ thật hơn số job. SQS giao lại message chưa xoá sau visibility timeout, mặc định 30 giây và gia hạn được (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-visibility-timeout.html), nên verdict phải ghi có điều kiện. Xem Message Queue.",
      },
    },
    {
      q: "Bảng xếp hạng 100.000 người cập nhật gần thời gian thực thế nào?",
      bad: "Mỗi lần xem chạy `ORDER BY` trên bảng submission.",
      good: "Tính lại bảng định kỳ và cache kết quả.",
      great: "Redis sorted set với score ghép số bài và penalty, cập nhật khi có AC đầu tiên, dựng lại được từ DB.",
      why: {
        bad: "10.000 lượt đọc/s mà mỗi lượt gom và sắp xếp hàng triệu submission thì DB sập đúng lúc contest căng nhất.",
        good: "Rẻ cho DB nhưng hạng trễ tới cả chu kỳ tính, và mỗi chu kỳ vẫn quét toàn bộ.",
        great: "ZADD và ZREVRANK là O(log N) (https://redis.io/docs/latest/develop/data-types/sorted-sets/). Score ghép kiểu `solved × 10^9 − penalty` để một lần sắp xếp đúng cả hai tiêu chí; cùng score thì Redis so member theo thứ tự từ điển. Xem YouTube Top K.",
      },
    },
  ],
  sims: ["long-task", "queue", "idem-retry", "redis-atomic"],
  tiers: [
    {
      title: "Nộp bài và nhận verdict",
      angle: "Thiết kế tối thiểu chấm đúng cho vài người dùng, chưa lo tải.",
      points: [
        {
          t: "API lưu submission, trả 202 rồi đẩy job vào hàng đợi.",
          why: "Ghi DB trước rồi mới đẩy job, nên hàng đợi hay worker hỏng thì submission vẫn có bản ghi để tra và chấm lại. Client poll theo submissionId. Xem Long-Running Tasks.",
        },
        {
          t: "Worker chạy từng test trong container có giới hạn CPU và bộ nhớ.",
          why: "Giới hạn đặt ở cgroup nên process không tự gỡ được, và verdict TLE hay MLE suy ra từ giới hạn nào bị chạm.",
        },
        "So output với đáp án theo quy tắc của bài (bỏ khoảng trắng cuối, sai số số thực).",
      ],
    },
    {
      title: "Chịu đỉnh cuối contest",
      angle: "Tải dồn vào vài phút cuối và bảng xếp hạng bị đọc liên tục.",
      points: [
        {
          t: "Hàng đợi theo ngôn ngữ, worker autoscale theo tuổi job cũ nhất.",
          why: "Mỗi nhóm worker giữ sẵn image một ngôn ngữ nên khởi động nhanh. Tuổi job cho biết thí sinh đang chờ bao lâu, sát với trải nghiệm hơn độ sâu hàng đợi.",
        },
        {
          t: "Giữ sẵn một pool sandbox ấm và cache test theo version trên worker.",
          why: "Khởi tạo sandbox và tải test là phần cố định của mỗi lần chấm; làm trước thì thời gian chấm chủ yếu là chạy code.",
        },
        {
          t: "Bảng xếp hạng trong Redis sorted set, trang đầu cache vài giây.",
          why: "Cập nhật và tra hạng đều O(log N); trang đầu giống nhau cho mọi người nên cache được.",
        },
        "Giới hạn số submission đang chờ của mỗi người để một người không chiếm hàng đợi.",
      ],
    },
    {
      title: "Worker chết, chấm lại không sai điểm",
      angle: "Giờ hỏi chuyện gì xảy ra khi worker, Redis hay hàng đợi hỏng giữa lúc chấm.",
      points: [
        {
          t: "Job chưa xoá được giao lại sau visibility timeout; quá số lần thì vào DLQ.",
          why: "Worker gia hạn timeout khi chấm lâu để không bị giao trùng sớm. DLQ giữ job lỗi lặp lại để xem, thay vì chấm vô hạn.",
        },
        {
          t: "Ghi verdict có điều kiện theo submissionId, chỉ khi chưa DONE.",
          why: "Chấm hai lần vẫn chỉ một verdict có hiệu lực, và bảng xếp hạng chỉ cộng ở AC đầu tiên của mỗi bài. Xem Idempotency.",
        },
        {
          t: "Redis mất thì dựng lại bảng xếp hạng từ verdict trong DB.",
          why: "DB là nguồn sự thật nên Redis chỉ là bản tính sẵn; mất nó làm bảng chậm vài phút chứ không sai.",
        },
      ],
    },
    {
      title: "Code thù địch và gian lận",
      angle: "Từ \"chấm đúng\" sang \"không bị lợi dụng và quan sát được\".",
      points: [
        {
          t: "Sandbox có kernel tách khỏi host, không mạng, filesystem chỉ đọc, user không phải root.",
          why: "Container thường chung kernel với host nên lỗ hổng kernel là đường thoát. gVisor chạy một kernel ở userspace chặn syscall trước khi tới host (https://gvisor.dev/docs/); microVM cho mỗi sandbox một kernel riêng.",
        },
        {
          t: "Test ẩn không bao giờ mount vào sandbox; chỉ input của test đang chạy đi qua stdin.",
          why: "Code đọc được thư mục test là lộ toàn bộ đáp án. Output cũng phải cắt theo kích thước tối đa để không làm đầy đĩa worker.",
        },
        "Rate limit nộp bài theo người và kiểm tra code giống nhau sau contest.",
        {
          t: "Metric: tuổi job, tỉ lệ từng verdict theo ngôn ngữ, số lần chấm lại, sandbox bị kill vì vi phạm.",
          why: "Tỉ lệ TLE của một ngôn ngữ tăng đột ngột thường là máy chấm chậm đi chứ không phải thí sinh viết tệ hơn.",
        },
      ],
    },
    {
      title: "Thêm ngôn ngữ và chấm lại hàng loạt",
      angle: "Hệ thống đã chạy: đổi test, đổi máy chấm và chi phí máy chạy phải kiểm soát được.",
      points: [
        {
          t: "Mỗi ngôn ngữ là một image có version kèm hệ số thời gian riêng.",
          why: "Ngôn ngữ thông dịch chậm hơn biên dịch nhiều lần trên cùng thuật toán; hệ số giữ giới hạn công bằng mà không phải sửa từng bài.",
        },
        {
          t: "Sửa test thì chấm lại hàng loạt bằng hàng đợi ưu tiên thấp.",
          why: "Chấm lại dùng cùng đường idempotent nên an toàn, và ưu tiên thấp để không tranh worker với contest đang chạy.",
        },
        {
          t: "Đổi cấu hình máy chấm thì chạy song song và so verdict trước khi chuyển.",
          why: "Máy mới nhanh hay chậm hơn làm lệch TLE; so trên các submission cũ cho thấy độ lệch trước khi thí sinh chịu ảnh hưởng.",
        },
        {
          t: "Ngoài contest thu nhỏ pool worker, dùng capacity rẻ có thể bị thu hồi.",
          why: "Job chấm ngắn và chấm lại được, nên worker mất giữa chừng chỉ làm job quay lại hàng đợi.",
        },
      ],
    },
  ],
});
