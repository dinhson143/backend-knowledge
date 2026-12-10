BK.topic({
  id: "job-scheduling",
  track: "sd",
  section: "sd-patterns",
  title: "Job Scheduling & Delayed Jobs",
  goal: "Chạy việc theo lịch hoặc hẹn giờ trên nhiều máy mà không chạy trùng, không sót",
  needs: ["queue", "dist-lock"],
  tldr: {
    t: "Lịch chạy cần **một nơi quyết định** việc nào tới hạn, trạng thái bền cho từng lần chạy, và job idempotent vì scheduler vẫn có thể chạy trùng hoặc sót.",
    why: "Không scheduler nào loại hẳn trùng và sót; K8s CronJob tự nói \"two Jobs might be created, or no Job might be created\" (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). Cách làm job idempotent: xem Idempotency.",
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
    {
      title: "Batch song song và retry đúng cách trên Kubernetes Job",
      intro: "CronJob chỉ quyết định khi nào tạo Job; còn chia việc và retry thế nào là việc của chính Job (https://kubernetes.io/docs/concepts/workloads/controllers/job/).",
      points: [
        {
          t: "**Indexed Job** chia batch thành các phần cố định (shard): mỗi pod nhận chỉ số qua biến `JOB_COMPLETION_INDEX` rồi làm phần việc của nó.",
          why: "Bật bằng `completionMode: Indexed`; chỉ số chạy từ 0 tới `completions - 1`. Job chỉ xong khi mỗi chỉ số có một pod thành công, nên không cần queue để phát việc đã biết trước. Dù hiếm, đôi khi có hơn một pod chạy cùng một chỉ số (node hỏng, kubelet khởi động lại, pod bị evict, tức bị đẩy khỏi node). Chỉ pod thành công đầu tiên được tính, nên mỗi shard phải ghi kết quả idempotent, giống các bước chạy lại ở trên.",
        },
        {
          t: "**`backoffLimitPerIndex`** đếm số lần lỗi riêng cho từng chỉ số, nên một shard lỗi liên tục không kéo các shard còn lại dừng theo.",
          why: "Mặc định, mọi pod lỗi đều được tính chung vào `backoffLimit` (mặc định 6) của cả Job. Pod lỗi được tạo lại sau khoảng chờ tăng dần 10s, 20s, 40s…, tối đa mười phút. Với giới hạn theo chỉ số, shard dùng hết lượt retry bị ghi vào `status.failedIndexes`, nhờ đó biết đúng phần nào cần chạy lại. Job vẫn bị đánh dấu Failed nếu còn chỉ số lỗi, và `maxFailedIndexes` dừng cả Job sớm khi số shard hỏng vượt ngưỡng.",
        },
        {
          t: "**`podFailurePolicy`** tách lỗi vĩnh viễn khỏi lỗi tạm: `FailJob` theo exit code dừng cả Job ngay, `Ignore` không tính pod bị gián đoạn vào `backoffLimit`.",
          why: "Khi exit code (mã thoát của container) cho thấy lỗi logic hoặc dữ liệu sai, retry thêm sáu lần chỉ tốn tài nguyên; `FailJob` dừng luôn các pod còn chạy. Điều kiện `DisruptionTarget` gắn cho pod bị preemption (nhường chỗ cho pod ưu tiên cao hơn) hoặc bị evict, ví dụ khi node bị drain trước lúc máy Spot bị thu hồi. Luật `Ignore` cho điều kiện này tạo pod thay thế mà không trừ lượt retry. Các luật được xét theo thứ tự và chỉ luật khớp đầu tiên được áp dụng, và pod template phải đặt `restartPolicy: Never`. Khi dùng cùng giới hạn theo chỉ số, có thêm action `FailIndex` để đánh dấu lỗi riêng một shard mà không retry tiếp.",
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
    "Trả lời \"cron trên 3 instance\" bằng hai ý: chỉ một nơi tạo lần chạy (hoặc lease, xem Consensus & Leader Election) và job idempotent.",
  ],
  cards: [
    ["Cron trên 3 instance chạy 3 lần: sửa thế nào?", "Để một nơi duy nhất tạo lần chạy, hoặc dùng lease; cộng thêm job idempotent phòng khi vẫn trùng."],
    ["Job chạy dở thì máy chết?", "Bản ghi còn ở trạng thái running và quá hạn; supervisor phát hiện rồi cho chạy lại, nên bước phải idempotent."],
    ["`startingDeadlineSeconds` để làm gì?", "Cho phép tạo Job muộn tới bấy nhiêu giây sau lịch; quá hạn thì bỏ lần đó và lên lịch lần sau."],
  ],
  related: ["queue", "redlock"],
});
