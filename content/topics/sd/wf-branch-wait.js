BK.topic({
  id: "wf-branch-wait",
  track: "sd",
  section: "sd-patterns",
  title: "Choice, Wait & Callback",
  goal: "Thiết kế rẽ nhánh, chờ thời gian và chờ tín hiệu ngoài, mỗi lần chờ có timeout",
  needs: ["wf-chain"],
  tldr: {
    t: "Ba khối điều khiển luồng: choice rẽ theo dữ liệu, wait chờ tới mốc giờ, callback chờ hệ thống ngoài hoặc người duyệt. Mọi chờ phải có **timeout**.",
    why: "Engine giữ trạng thái chờ bền nên không worker nào bị chiếm trong lúc chờ. Chờ không timeout thì quy trình kẹt mãi khi bên kia không trả lời.",
  },
  story: {
    problem: "Đơn hoàn tiền lớn cần quản lý duyệt; worker đứng chờ thì chiếm slot, cron quét bảng thì trễ.",
    idea: "Engine gửi task token cho người duyệt rồi ngủ; ai gọi lại kèm token thì quy trình rẽ theo kết quả.",
    tradeoff: "Phải lo token lộ hoặc mất, callback đến sau timeout, và nhánh hết giờ cũng cần test như nhánh chính.",
  },
  diagrams: [
    {
      src: "content/svg/wf-branch-wait-callback.svg",
      caption: "Task gửi token cho người duyệt rồi chờ; success rẽ qua Choice, failure và hết giờ mỗi ngả có Catch riêng.",
      source: "https://docs.aws.amazon.com/step-functions/latest/dg/connect-to-resource.html",
    },
  ],
  table: {
    head: ["Khối", "Dùng khi", "Step Functions", "Temporal / EIP"],
    rows: [
      {
        cells: ["Choice", "Nhánh phụ thuộc dữ liệu đầu vào", "`Choice` + `Default`", "`if` trong workflow; Content-Based Router"],
        why: "Không rule nào khớp và thiếu `Default` thì execution lỗi (https://docs.aws.amazon.com/step-functions/latest/dg/state-choice.html). Router theo nội dung dễ thành chỗ sửa liên tục (https://www.enterpriseintegrationpatterns.com/patterns/messaging/ContentBasedRouter.html).",
      },
      {
        cells: ["Routing slip", "Lộ trình biết trước, khác nhau theo message", "Không có khối riêng", "Routing Slip, Process Manager"],
        why: "Routing Slip định danh sách bước từ đầu, tuyến tính (https://www.enterpriseintegrationpatterns.com/patterns/messaging/RoutingTable.html). Rẽ theo kết quả trung gian thì cần Process Manager giữ trạng thái tập trung (https://www.enterpriseintegrationpatterns.com/patterns/messaging/ProcessManager.html).",
      },
      {
        cells: ["Wait", "Chờ một khoảng hoặc tới mốc giờ", "`Wait`: `Seconds` hoặc `Timestamp`", "Durable timer"],
        why: "Standard chờ tối đa 1 năm, Express 5 phút (https://docs.aws.amazon.com/step-functions/latest/dg/state-wait.html). Worker Temporal không tốn thêm tài nguyên khi chờ timer (https://docs.temporal.io/workflow-execution/timers-delays).",
      },
      {
        cells: ["Callback", "Chờ hệ thống ngoài hoặc người duyệt", "`.waitForTaskToken` + `SendTaskSuccess`/`Failure`", "Signal + wait condition"],
        why: "Engine đặt token vào message; bên ngoài gọi lại kèm token thì task xong. Express Workflows không hỗ trợ callback (https://docs.aws.amazon.com/step-functions/latest/dg/connect-to-resource.html).",
      },
      {
        cells: ["Poll trạng thái", "Bên kia chỉ có API hỏi trạng thái", "`.sync` (engine tự poll)", "Vòng activity + timer"],
        why: "`.sync` theo dõi job bằng event và poll API, tiêu quota của bạn (https://docs.aws.amazon.com/step-functions/latest/dg/connect-to-resource.html).",
      },
    ],
  },
  points: [
    {
      t: "**Timeout trên mọi chờ** — callback mặc định chờ tới quota 1 năm; đặt `HeartbeatSeconds` thì quá hạn task lỗi `States.Timeout` (https://docs.aws.amazon.com/step-functions/latest/dg/connect-to-resource.html).",
      why: "Người duyệt nghỉ phép hoặc service ngoài mất message thì token không quay về. Không timeout thì execution treo tới hết quota.",
    },
    {
      t: "**Hết giờ là một nhánh** — `Catch` bắt `States.Timeout` rồi chuyển sang state leo thang, tự từ chối hoặc chạy bước bù (https://docs.aws.amazon.com/step-functions/latest/dg/concepts-error-handling.html).",
      why: "`States.TaskFailed` khớp mọi lỗi trừ `States.Timeout`, nên phải bắt timeout riêng. Hành động khi hết giờ do nghiệp vụ chọn, ví dụ chuyển cấp trên duyệt.",
    },
    {
      t: "**Heartbeat cho việc dài** — bên ngoài gọi `SendTaskHeartbeat` định kỳ để giữ task sống; ngừng gửi quá `HeartbeatSeconds` thì task lỗi.",
      why: "Chỉ có timeout tổng dài thì phát hiện bên kia chết rất muộn. Heartbeat ngắn báo chết sớm mà vẫn cho việc chạy lâu.",
    },
    {
      t: "**Token gắn với một lần chờ** — task callback timeout thì engine sinh token ngẫu nhiên mới; token chỉ nhận từ principal cùng tài khoản AWS.",
      why: "Hệ thống ngoài lưu token theo từng lần chờ, không theo mã đơn. Token đủ để kết thúc task, nên đừng ghi nó vào log.",
    },
    {
      t: "**Temporal: signal + wait condition** — signal là message async, ghi thành event `WorkflowExecutionSignaled`; wait condition nhận timeout tuỳ chọn (https://docs.temporal.io/develop/python/workflows/message-passing).",
      why: "Signal nằm trong history nên replay vẫn thấy người đã duyệt. **Signal-With-Start** gửi signal và khởi động workflow nếu chưa chạy (https://docs.temporal.io/sending-messages).",
    },
    {
      t: "**Asynchronous Request-Reply** — API trả **202** kèm `Location` tới status endpoint và `Retry-After`; xong thì status trả 303 sang kết quả (https://learn.microsoft.com/en-us/azure/architecture/patterns/asynchronous-request-reply).",
      why: "303 buộc client dùng GET; 302 có thể khiến client gửi lại POST. Nhận `Idempotency-Key` ở request đầu để retry không tạo việc thứ hai.",
    },
    {
      t: "**Polling hay callback** — poll đơn giản nhưng trễ một chu kỳ và tốn request; callback tức thời nhưng bên nhận phải mở endpoint.",
      why: "Client sau firewall hoặc trình duyệt không nhận webhook thì poll là đường còn lại. Có kênh thông báo như webhook, WebSocket thì không cần poll.",
    },
  ],
  table2Title: "Chờ bằng gì",
  table2: {
    head: ["Cách chờ", "Giữ tài nguyên khi chờ", "Đau ở đâu"],
    rows: [
      ["Worker `sleep` trong task", "Giữ slot worker suốt thời gian chờ", "Deploy hoặc crash là mất chờ"],
      ["Cron quét bảng trạng thái", "Không, nhưng quét định kỳ", "Trễ một chu kỳ, khôi phục tự viết"],
      {
        cells: ["Durable timer, `Wait` state", "Không; engine giữ trạng thái chờ", "Thêm engine phải vận hành"],
        why: "Timer Temporal được lưu bền; worker sập lúc hết giờ thì workflow đi tiếp khi worker sống lại (https://docs.temporal.io/workflow-execution/timers-delays).",
      },
      ["Callback token, signal", "Không; chờ tới khi có tín hiệu", "Phải có timeout và quản lý token"],
    ],
  },
  tips: [
    "Vẽ mỗi wait trên sơ đồ kèm ba thứ: chờ cái gì, tối đa bao lâu, hết giờ đi nhánh nào.",
    "Được hỏi duyệt thủ công: nói task token hoặc signal, timeout leo thang, và trạng thái `PENDING_APPROVAL` cho UI đọc.",
  ],
  cards: [
    ["Vì sao không để worker `sleep` 3 ngày?", "Sleep giữ slot worker và mất khi deploy hay crash. Durable timer lưu trong engine, worker không tốn tài nguyên khi chờ."],
    ["Callback không bao giờ về thì sao?", "Không timeout thì task chờ tới quota 1 năm. Đặt `HeartbeatSeconds`, bắt `States.Timeout` rồi leo thang hoặc chạy bước bù."],
    ["Khi nào dùng 202 + status endpoint?", "Client không nhận được callback, như trình duyệt hoặc sau firewall. Trả 202 kèm `Location`, client poll theo `Retry-After`."],
  ],
  related: ["long-task", "durable-replay", "saga"],
});
