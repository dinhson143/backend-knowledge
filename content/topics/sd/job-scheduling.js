BK.topic({
  id: "job-scheduling",
  track: "sd",
  section: "sd-patterns",
  title: "Job Scheduling & Delayed Jobs",
  goal: "Chạy việc theo lịch hoặc hẹn giờ trên nhiều máy mà không chạy trùng, không sót",
  needs: ["queue", "dist-lock"],
  tldr: {
    t: "Lịch chạy cần **một nơi quyết định** việc nào tới hạn, trạng thái bền cho từng lần chạy, và job idempotent vì scheduler vẫn có thể chạy trùng hoặc sót.",
    why: "Không scheduler nào loại hẳn trùng và sót; K8s CronJob tự nói \"two Jobs might be created, or no Job might be created\".",
  },
  story: {
    problem: "Cron cài trên ba instance thì job chạy ba lần mỗi đêm; chỉ giữ một instance thì nó chết là hết chạy.",
    idea: "Tách ba vai: scheduler ghi trạng thái từng bước, agent chạy việc, supervisor quét việc quá hạn rồi cho chạy lại.",
    tradeoff: "Chạy lại an toàn đòi hỏi job idempotent, và supervisor cộng kho trạng thái là thêm phần phải vận hành.",
  },
  diagrams: [
    {
      src: "content/svg/job-scheduling-supervisor.svg",
      caption: "Scheduler chiếm lần chạy bằng `LockedBy` và `complete-by`, agent gọi dịch vụ ngoài, supervisor thấy bước quá hạn thì cho chạy lại, nên job phải idempotent.",
      source: "https://learn.microsoft.com/en-us/azure/architecture/patterns/scheduler-agent-supervisor",
    },
  ],
  table: {
    head: ["Tình huống", "Cách xử lý", "Giá phải trả"],
    rows: [
      {
        cells: ["Cron nhiều instance chạy trùng", "Một nơi duy nhất tạo lần chạy", "Điểm đơn lẻ cần HA"],
        why: "`concurrencyPolicy` chỉ áp dụng cho các Job của cùng một CronJob; nhiều CronJob thì luôn được chạy đồng thời (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/).",
      },
      {
        cells: ["Lỡ giờ chạy", "`startingDeadlineSeconds`", "Quá hạn thì bỏ lần đó"],
        why: "Quá hạn thì CronJob bỏ lần đó nhưng vẫn lên lịch lần sau; quá 100 lần lỡ thì chỉ chạy lần lỡ gần nhất.",
      },
      {
        cells: ["Worker chết giữa chừng", "Supervisor quét lần chạy quá hạn", "Có thể chạy lại bước đã chạy dở"],
        why: "Bản ghi vẫn là \"running\" nhưng `complete-by` đã quá; supervisor yêu cầu chạy lại (https://learn.microsoft.com/en-us/azure/architecture/patterns/scheduler-agent-supervisor).",
      },
    ],
  },
  sections: [
    {
      title: "Một lần chạy theo Scheduler Agent Supervisor",
      flow: true,
      points: [
        {
          t: "**Chiếm lần chạy** — scheduler đặt `LockedBy` và hạn `complete-by` trong một cập nhật có điều kiện.",
          why: "Hai scheduler cùng thấy job tới giờ thì chỉ một lần ghi có điều kiện thành công, nên không chạy trùng. Trạng thái nằm trong kho bền nên scheduler khởi động lại vẫn tiếp tục được.",
        },
        {
          t: "**Giao bước cho agent** — scheduler không tự gọi dịch vụ ngoài.",
          why: "Tách việc gọi ngoài khỏi scheduler để một dịch vụ chậm không giữ scheduler. Scheduler chỉ ghi trạng thái và gửi bước đi.",
        },
        {
          t: "**Agent gọi dịch vụ ngoài** — lỗi tạm thì retry, nhưng chỉ trong hạn `complete-by`.",
          why: "Agent là phần duy nhất chạm dịch vụ ngoài (https://learn.microsoft.com/en-us/azure/architecture/patterns/scheduler-agent-supervisor). Retry quá hạn thì đụng với lần chạy lại do supervisor kích hoạt.",
        },
        {
          t: "**Ghi kết quả có điều kiện** — cập nhật chỉ thành công khi `LockedBy` vẫn là lần chạy này.",
          why: "Lần chạy đã quá hạn có thể vẫn đang chạy khi lần thay thế bắt đầu. Kiểm `LockedBy` khiến lần cũ không đè được kết quả của lần mới.",
        },
        {
          t: "**Supervisor bắt việc quá hạn** — bước vẫn `running` mà quá `complete-by` thì yêu cầu chạy lại.",
          why: "Worker chết giữa chừng không tự báo lỗi, chỉ để lại bản ghi treo. Chạy lại nghĩa là một bước có thể chạy hai lần, nên job phải idempotent.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Concurrency policy** của CronJob có ba mức: `Allow` (mặc định), `Forbid` (bỏ lần mới nếu lần cũ chưa xong), `Replace` (thay lần đang chạy).",
      why: "Đặt `Forbid` khi hai lần chạy chồng nhau gây hỏng dữ liệu.",
    },
    {
      t: "**CronJob chạy xấp xỉ một lần**: mỗi lịch tạo khoảng một Job, nên Job phải **idempotent**.",
      why: "Có lúc CronJob tạo hai Job, có lúc không tạo; Kubernetes tự nhận không loại trừ hoàn toàn hai tình huống này. Cách làm idempotent: xem `idempotency`.",
    },
    {
      t: "**Scheduler Agent Supervisor** gồm scheduler (sắp bước, ghi trạng thái và hạn `complete-by`), agent (gọi dịch vụ ngoài, retry trong hạn), supervisor (quét bước trễ).",
      why: "Trạng thái bước nằm trong kho bền nên khởi động lại scheduler vẫn tiếp tục được việc dở.",
    },
    {
      t: "**Chiếm lần chạy có điều kiện**: một lần ghi có điều kiện đặt `LockedBy`, nên không lấy trùng.",
      why: "Scheduler đặt `LockedBy` và trạng thái trong cùng một cập nhật có điều kiện. Mỗi cập nhật tiếp theo cũng kiểm `LockedBy` còn khớp, để lần chạy đã quá hạn không đè lên lần thay thế.",
    },
    {
      t: "**Supervisor quét có giới hạn** khi kho trạng thái lớn: cửa sổ `complete-by`, số kết quả tối đa, continuation token.",
      why: "Quét không giới hạn trên kho lớn tạo tải cho chính kho trạng thái. Tần suất quét là đánh đổi giữa độ trễ phát hiện và tải.",
    },
    {
      t: "**Retry nhiều tầng nhân nhau**: agent, runtime, thư viện client và supervisor đều có retry riêng nên số lần gọi bị nhân lên.",
      why: "Pattern khuyên scheduler giữ ngân sách retry end-to-end và tắt retry ở tầng khác; thêm admission control để backlog không phình vô hạn.",
    },
    {
      t: "**Delayed job**: SQS hoãn message tối đa 15 phút; hẹn xa hơn thì dùng scheduler bền, như one-time schedule `at(...)` của EventBridge Scheduler.",
      why: "Delay queue chỉ ẩn message tới khi hết hạn (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-delay-queues.html). EventBridge Scheduler gọi target với độ chính xác 60 giây, và one-time schedule đã chạy vẫn tính vào quota tới khi xoá (https://docs.aws.amazon.com/scheduler/latest/UserGuide/schedule-types.html). Tự giữ hàng triệu timer: xem Timing Wheel & Delay Queue.",
    },
  ],
  tips: [
    "Trả lời \"cron trên 3 instance\" bằng hai ý: chỉ một nơi tạo lần chạy (hoặc lease, xem `consensus`) và job idempotent.",
  ],
  cards: [
    ["Cron trên 3 instance chạy 3 lần: sửa thế nào?", "Để một nơi duy nhất tạo lần chạy, hoặc dùng lease; cộng thêm job idempotent phòng khi vẫn trùng."],
    ["Job chạy dở thì máy chết?", "Bản ghi còn ở trạng thái running và quá hạn; supervisor phát hiện rồi cho chạy lại, nên bước phải idempotent."],
    ["`startingDeadlineSeconds` để làm gì?", "Cho phép tạo Job muộn tới bấy nhiêu giây sau lịch; quá hạn thì bỏ lần đó và lên lịch lần sau."],
  ],
  related: ["queue", "redlock"],
});
