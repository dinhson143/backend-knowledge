BK.problem({
  id: "chatgpt",
  level: 3,
  title: "Ứng dụng chat với LLM (ChatGPT)",
  hi: "chatgpt",
  summary: "Backend sản phẩm chat với LLM: lưu hội thoại, stream token về client, chia GPU khan hiếm theo quota từng user, nối lại được khi rớt mạng.",
  topics: ["llm-app-architecture", "ml-serving", "pattern-realtime", "rate-limiting", "tenant-quota-fairness", "redis", "cassandra"],
  fr: [
    "User gửi tin nhắn trong một hội thoại và nhận câu trả lời của model",
    "Câu trả lời hiện dần từng token, không chờ sinh xong",
    "User xem lại danh sách hội thoại cũ và hỏi tiếp với ngữ cảnh trước đó",
    "Rớt mạng hoặc tải lại trang thì câu trả lời đang sinh tiếp tục hiện, không mất",
    "User bấm dừng thì model ngừng sinh",
    "Mỗi user có hạn mức theo gói; gói trả phí được ưu tiên khi GPU bận",
  ],
  nfr: [
    {
      t: "Token đầu tiên hiện trong khoảng **1–2 giây** (time to first token, p95)",
      why: "User thấy chữ chạy thì chịu chờ cả câu trả lời dài. TTFT gồm thời gian xếp hàng chờ GPU và thời gian prefill (model đọc cả prompt trước khi sinh token đầu), nên hàng đợi phải ngắn và prompt không phình vô hạn.",
    },
    {
      t: "GPU là tài nguyên đắt và khan hiếm: giữ GPU luôn bận nhưng không quá tải",
      why: "Không thể scale GPU tức thì như pod CPU, nên hệ thống phải xếp hàng, ưu tiên và từ chối có kiểm soát. Throughput một GPU phụ thuộc số chuỗi chạy cùng batch và bộ nhớ KV cache còn trống (KV cache là phần bộ nhớ GPU giữ trạng thái attention của các token đã đọc).",
    },
    {
      t: "Câu trả lời đã bắt đầu thì không mất khi client rớt kết nối",
      why: "Một câu trả lời dài tốn GPU hàng chục giây; sinh lại từ đầu vừa tốn vừa ra nội dung khác. Nên vòng đời lượt sinh phải tách khỏi vòng đời kết nối HTTP.",
    },
    {
      t: "Một user không chiếm được phần GPU của người khác",
      why: "Một request dài có thể tốn gấp trăm lần request ngắn, nên đếm theo request không công bằng. Hạn mức tính theo token và số lượt chạy song song mỗi user. Xem Noisy Neighbor & Tenant Quota.",
    },
    {
      t: "Hội thoại đã lưu thì bền và chỉ chủ sở hữu đọc được",
      why: "Lịch sử chat chứa dữ liệu cá nhân và là ngữ cảnh cho lượt sau. Mất tin nhắn giữa hội thoại làm câu trả lời tiếp theo sai ngữ cảnh.",
    },
  ],
  capacity: "Giả định 50 triệu DAU, mỗi user 10 lượt hỏi/ngày = 500 triệu lượt/ngày ≈ 5.800/s, peak ×3 ≈ 17.000/s. Mỗi câu trả lời ~500 token, sinh 50 token/s mỗi chuỗi nên kéo dài ~10 s: peak có 17.000 × 10 = 170.000 lượt sinh chạy đồng thời. Giả định một replica model chạy 100 chuỗi cùng batch thì cần ~1.700 replica GPU lúc peak. Lưu trữ: mỗi lượt ~0,5 KB câu hỏi + 2 KB câu trả lời = 2,5 KB, 500 triệu × 2,5 KB ≈ 1,25 TB/ngày. Ngữ cảnh trung bình 4.000 token mỗi lượt nên prefill ~68 triệu token/s lúc peak nếu không có prefix cache.",
  entities: ["Conversation (conversation_id, user_id, title, summary, updated_at)", "Message (conversation_id, seq, role, content, status, token_count)", "Run (run_id, message_id, status, model, worker_id)", "UsageLedger (user_id, window, input_tokens, output_tokens)", "Plan (tier, token_quota, max_concurrent_runs, priority)"],
  api: [
    "POST /conversations → { conversation_id }",
    "POST /conversations/{id}/messages { text, client_msg_id } → 202 { message_id, run_id }",
    "GET /runs/{run_id}/events (SSE, header Last-Event-ID) → event: token, done, error",
    "POST /runs/{run_id}/cancel → 202",
    "GET /conversations?cursor=… và GET /conversations/{id}/messages?before={seq}&limit=50",
  ],
  hldWhy: [
    "**Chat API** kiểm quota, lưu tin nhắn user cùng một Message rỗng trạng thái `streaming`, rồi đẩy Run vào Inference Router và trả ngay `run_id`.",
    "**Inference Router** giữ hàng đợi theo gói, chỉ giao Run cho replica GPU còn chỗ trong batch, ưu tiên replica vừa xử lý cùng hội thoại để trúng prefix cache.",
    "**GPU Worker** chạy engine có continuous batching và ghi token theo cụm vào **Redis Stream** `run:{id}`, không ghi thẳng vào socket của client.",
    "**SSE Gateway** đọc Redis Stream từ `Last-Event-ID`, nên client nối lại vào gateway nào cũng tiếp tục đúng chỗ.",
    "**Message DB** (Cassandra, partition key `conversation_id`, clustering key `seq`) lưu bản cuối của câu trả lời khi Run kết thúc.",
  ],
  hld: {
    id: "hld-chatgpt",
    title: "HLD — Ứng dụng chat với LLM",
    h: 380,
    scenario: "Tin nhắn đi Chat API → Inference Router → GPU Worker, còn token đi qua Redis Stream và SSE Gateway về client, bản cuối vào Message DB.",
    context: "GPU Worker không biết client là ai: nó chỉ ghi token vào Redis Stream của Run. Để ý client rớt mạng giữa chừng mà GPU vẫn sinh tiếp, và quota bị trừ theo token chứ không theo request.",
    nodes: [
      { id: "client", x: 80, y: 190, label: "Client" },
      { id: "api", x: 250, y: 70, label: "Chat API" },
      { id: "quota", x: 250, y: 190, label: "Redis Quota", s: "token theo user" },
      { id: "db", x: 250, y: 310, label: "Message DB", s: "key conversation_id" },
      { id: "router", x: 440, y: 70, label: "Inference Router", s: "hàng đợi theo gói" },
      { id: "gpu", x: 640, y: 70, label: "GPU Worker", s: "continuous batching" },
      { id: "stream", x: 640, y: 190, label: "Redis Stream", s: "run:{id}" },
      { id: "gw", x: 440, y: 310, label: "SSE Gateway" },
    ],
    links: [
      ["client", "api"],
      ["api", "quota"],
      ["api", "db"],
      ["api", "router"],
      ["router", "gpu"],
      ["gpu", "stream"],
      ["gpu", "db"],
      ["stream", "gw"],
      ["gw", "client"],
    ],
    variants: [
      {
        name: "Gửi tin và stream câu trả lời",
        steps: [
          {
            note: "Client gửi tin nhắn kèm `client_msg_id` để retry không tạo hai lượt sinh.",
            msgs: [["client", "api", "POST /conversations/c1/messages"]],
            detail: "Timeout mạng làm client gửi lại; Chat API thấy `client_msg_id` đã có thì trả lại `run_id` cũ. Một lượt sinh trùng là lãng phí hàng chục giây GPU.",
          },
          {
            note: "Chat API kiểm hạn mức token và số Run đang chạy của user trong Redis.",
            msgs: [["api", "quota", "giữ chỗ 4.500 token, running < 2?"], ["quota", "api", "còn hạn mức", "ok"]],
            set: { quota: "u7: còn 95.500 token" },
            detail: "Giữ chỗ bằng số token input cộng ước lượng output, rồi trả lại phần thừa khi Run xong. Hai kiểm tra chạy trong một Lua script để không có race giữa hai request song song.",
          },
          {
            note: "Lưu tin nhắn user và một Message trợ lý rỗng, rồi đẩy Run vào hàng đợi của gói.",
            msgs: [["api", "db", "INSERT seq 41 user, seq 42 streaming"], ["api", "router", "enqueue run r9 (gói Plus)"], ["api", "client", "202 { run_id: r9 }", "ok"]],
            set: { db: "c1: seq 42 streaming", router: "Plus: 1 chờ" },
            detail: "Message trợ lý tạo trước giữ chỗ `seq` 42, nên tải lại trang vẫn thấy câu trả lời đang sinh ở đúng vị trí.",
          },
          {
            note: "Router giao Run cho replica còn chỗ trong batch, ưu tiên replica vừa phục vụ hội thoại c1.",
            msgs: [["router", "gpu", "r9 → replica 17"]],
            set: { gpu: "replica 17: 83/100 chuỗi" },
            detail: "Replica vừa xử lý lượt trước của c1 còn giữ KV cache của phần lịch sử chung, nên prefill nhanh hơn nhiều. Replica đầy thì chọn replica khác, chấp nhận mất prefix cache.",
          },
          {
            note: "GPU Worker sinh token và ghi theo cụm ~50 ms vào Redis Stream của Run.",
            msgs: [["gpu", "stream", "XADD run:r9 token \"Chào\""], ["gpu", "stream", "XADD run:r9 token \" bạn\""]],
            set: { stream: "run:r9: 2 entry" },
            detail: "Gom vài token mỗi entry giảm số lệnh Redis mà người đọc không nhận ra. Worker không giữ socket của client nên không phụ thuộc vào kết nối của họ.",
          },
          {
            note: "Client mở SSE; gateway chặn đọc Redis Stream và đẩy từng entry thành event có `id`.",
            msgs: [["client", "gw", "GET /runs/r9/events"], ["gw", "stream", "XREAD BLOCK 5000 STREAMS run:r9 0"], ["gw", "client", "id: 1733-0 data: Chào", "ok"]],
            good: ["client"],
            detail: "Proxy phía trước phải tắt buffering cho đường SSE, nếu không token nằm trong buffer của proxy và tới client thành từng cục.",
          },
          {
            note: "Hết câu trả lời: worker ghi event `done`, lưu bản cuối vào Message DB và báo số token thật.",
            msgs: [["gpu", "stream", "XADD run:r9 done"], ["gpu", "db", "UPDATE seq 42 = completed"], ["gw", "client", "event: done", "ok"]],
            set: { db: "c1: seq 42 completed", stream: "run:r9 EXPIRE 1h" },
            lesson: "Lượt sinh chạy trên GPU, token nằm ở Redis Stream, client chỉ là người đọc: ba vòng đời tách nhau.",
            detail: "Quota được trừ theo số token thật, phần giữ chỗ thừa được trả lại. Stream giữ thêm một khoảng ngắn để client nối lại muộn vẫn đọc được.",
          },
        ],
      },
      {
        name: "Rớt mạng rồi nối lại",
        steps: [
          {
            note: "Wi-Fi rớt giữa câu trả lời; GPU Worker không biết và vẫn sinh tiếp vào stream.",
            msgs: [["gpu", "stream", "XADD run:r9 token …"]],
            bad: ["client"],
            set: { stream: "run:r9: 120 entry" },
            detail: "Client rớt mạng không phải là lệnh dừng. Chỉ POST `/cancel` mới dừng Run, nên nối lại vẫn có đủ câu trả lời.",
          },
          {
            note: "Trình duyệt tự nối lại, có thể vào gateway khác, gửi header `Last-Event-ID`.",
            msgs: [["client", "gw", "GET /runs/r9/events, Last-Event-ID: 1733-57"]],
            detail: "EventSource nhớ `id` của event cuối đã nhận và gửi lại khi reconnect. Gateway không giữ trạng thái nên gateway nào cũng phục vụ được.",
          },
          {
            note: "Gateway đọc tiếp từ id cuối: gửi bù phần lỡ rồi chặn chờ token mới.",
            msgs: [["gw", "stream", "XREAD BLOCK 5000 STREAMS run:r9 1733-57"], ["stream", "gw", "63 entry", "ok"], ["gw", "client", "gửi bù 63 event", "ok"]],
            good: ["client"],
            lesson: "Id của Redis Stream làm `Last-Event-ID`, nên nối lại là đọc tiếp, không sinh lại.",
            detail: "XREAD trả các entry có id lớn hơn id truyền vào, nên không trùng không sót. Stream đã hết hạn (Run xong lâu rồi) thì client đọc bản cuối từ Message DB.",
          },
        ],
      },
      {
        name: "GPU bận và hết quota",
        steps: [
          {
            note: "User gói miễn phí gửi tin khi mọi replica đang đầy batch.",
            msgs: [["client", "api", "POST /conversations/c5/messages"], ["api", "router", "enqueue (gói Free)"]],
            set: { router: "Free: 9.000 chờ, Plus: 40 chờ" },
            detail: "Router lấy từ hàng đợi trả phí nhiều hơn theo trọng số, nhưng vẫn chừa một phần cho gói miễn phí để không đói hẳn.",
          },
          {
            note: "Hàng đợi Free vượt ngưỡng thời gian chờ ước tính nên router từ chối sớm.",
            msgs: [["router", "api", "từ chối: chờ ước tính 40 s", "err"], ["api", "client", "429 Retry-After: 30", "err"]],
            bad: ["client"],
            detail: "Từ chối sớm tốt hơn nhận rồi để user chờ một phút: request chờ quá lâu thường bị user huỷ và gửi lại, nhân đôi tải. Có thể chuyển sang model nhỏ hơn thay vì từ chối.",
          },
          {
            note: "User khác đã dùng hết hạn mức token trong cửa sổ: bị chặn trước khi chạm GPU.",
            msgs: [["client", "api", "POST …"], ["api", "quota", "giữ chỗ 6.000 token"], ["quota", "api", "còn 0", "err"], ["api", "client", "429 hết hạn mức, mở lại sau 2 giờ", "err"]],
            set: { quota: "u9: 0 token" },
            lesson: "Kiểm quota và độ dài hàng đợi trước GPU: GPU chỉ nhận việc nó sẽ làm xong.",
            detail: "Kiểm tra trong Redis tốn dưới một mili giây, còn một lượt sinh tốn hàng chục giây GPU. Thông báo nói rõ khi nào mở lại để user không bấm gửi liên tục.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Stream token thế nào để rớt mạng vẫn xem tiếp được?",
      bad: "POST chờ model sinh xong rồi trả cả câu trả lời.",
      good: "Gateway mở stream tới model và proxy từng token qua SSE trên cùng kết nối.",
      great: "Worker ghi token vào Redis Stream theo Run; gateway đọc lại theo `Last-Event-ID`.",
      why: {
        bad: "User nhìn màn hình trống 10–30 giây, vượt xa mục tiêu token đầu trong 1–2 giây. Câu trả lời sinh lâu hơn 60 s bị nginx cắt, vì `proxy_read_timeout` mặc định 60 s tính giữa hai lần đọc mà upstream không gửi byte nào (https://nginx.org/en/docs/http/ngx_http_proxy_module.html).",
        good: "Token đầu hiện ngay, nhưng vòng đời lượt sinh gắn với một kết nối TCP. Rớt mạng hay deploy gateway là mất phần còn lại; nginx còn phải tắt `proxy_buffering` hoặc nhận header `X-Accel-Buffering: no` (https://nginx.org/en/docs/http/ngx_http_proxy_module.html).",
        great: "SSE cho trình duyệt tự nối lại và gửi `Last-Event-ID` (https://html.spec.whatwg.org/multipage/server-sent-events.html). Gateway gọi `XREAD BLOCK` từ id đó, nhận đúng các entry sau nó (https://redis.io/docs/latest/commands/xread/). Gateway không trạng thái, deploy chỉ làm client nối lại.",
      },
    },
    {
      q: "Chia GPU cho 170.000 lượt sinh đồng thời thế nào?",
      bad: "Load balancer round-robin request HTTP tới các pod GPU.",
      good: "Hàng đợi chung, mỗi replica dùng engine có continuous batching và tự lấy việc khi còn chỗ.",
      great: "Router biết chỗ trống KV cache từng replica, hàng đợi ưu tiên theo gói, ưu tiên cùng replica cho cùng hội thoại và từ chối sớm khi chờ quá lâu.",
      why: {
        bad: "Round-robin không biết replica nào đang đầy bộ nhớ: request dài và ngắn trộn ngẫu nhiên, replica đầy thì request xếp hàng mù bên trong. Xem Model Serving & Feature Store.",
        good: "vLLM gộp request mới vào batch đang chạy (continuous batching) và quản lý KV cache theo khối bằng PagedAttention (https://docs.vllm.ai/en/latest/). Nhưng khi KV cache không đủ, engine tạm dừng request và tính lại sau, làm tăng độ trễ (https://docs.vllm.ai/en/latest/configuration/optimization.html).",
        great: "Router chỉ giao khi replica còn chỗ nên ít bị preempt, và thời gian chờ nằm ở hàng đợi đo được, giữ được mục tiêu token đầu 1–2 giây. Replica giữ prefix cache theo hash các khối token, nên lượt mới của cùng hội thoại dùng lại KV của phần lịch sử chung (https://docs.vllm.ai/en/latest/design/prefix_caching.html). Hàng đợi vượt ngưỡng thì trả 429 hoặc đổi model nhỏ.",
      },
    },
    {
      q: "Hạn mức theo user tính bằng gì để công bằng?",
      bad: "Đếm số request mỗi ngày.",
      good: "Token bucket theo số request mỗi phút trong Redis.",
      great: "Hạn mức theo token input và output, giữ chỗ lúc nhận rồi quyết toán khi xong, kèm giới hạn số Run song song mỗi user.",
      why: {
        bad: "Một câu hỏi kèm tài liệu dài 100.000 token và một câu \"cảm ơn\" bị tính như nhau. User nặng chiếm phần lớn GPU mà vẫn trong hạn mức.",
        good: "Token bucket chặn bùng nổ và nạp lại liên tục thay vì reset theo mốc cố định. Nhưng vẫn đếm request chứ không đếm công việc GPU thật. Xem Rate Limiting.",
        great: "API của nhà cung cấp model cũng giới hạn theo request, token input và token output mỗi phút bằng token bucket, và trả 429, thường kèm `retry-after` (https://platform.claude.com/docs/en/api/rate-limits). Output chỉ biết khi sinh xong, nên giữ chỗ theo ước lượng rồi trả phần thừa. Giới hạn Run song song chặn một user mở 50 tab.",
      },
    },
    {
      q: "Hội thoại dài dần thì ghép ngữ cảnh thế nào mà không đốt GPU?",
      bad: "Gửi toàn bộ lịch sử ở mỗi lượt.",
      good: "Cửa sổ trượt: chỉ gửi N token gần nhất.",
      great: "Bản tóm tắt phần cũ cộng các lượt gần nhất, giữ phần đầu prompt ổn định để trúng prefix cache.",
      why: {
        bad: "Chi phí prefill tăng theo độ dài lịch sử ở mọi lượt, và tới lúc vượt context window của model thì request lỗi hẳn.",
        good: "Chi phí mỗi lượt có trần, nhưng model quên sạch điều user nói ở đầu hội thoại, như tên dự án hay ràng buộc đã chốt.",
        great: "Tóm tắt chạy nền khi lịch sử vượt ngưỡng và lưu vào `Conversation.summary`. Prefix cache chỉ dùng lại các khối token đầy giống hệt từ đầu, nên system prompt và tóm tắt đặt trước, lượt mới đặt cuối (https://docs.vllm.ai/en/latest/design/prefix_caching.html). Xem LLM Apps: RAG & Serving.",
      },
    },
  ],
  sims: ["token-bucket", "realtime", "long-task"],
  tiers: [
    {
      title: "Chat được và nhớ lịch sử",
      angle: "Một API server gọi model và stream thẳng về client, đủ cho vài trăm user.",
      points: [
        {
          t: "API server gọi model với stream bật và chuyển tiếp từng token qua SSE.",
          why: "SSE là response HTTP kéo dài, chỉ đi một chiều từ server, hợp với stream token. Xem Realtime Updates.",
        },
        "Bảng Conversation và Message trong một DB quan hệ, Message sắp theo `seq` trong hội thoại.",
        {
          t: "Mỗi lượt ghép system prompt, lịch sử và câu hỏi mới thành prompt gửi model.",
          why: "Model không nhớ gì giữa hai request; mọi ngữ cảnh phải gửi lại ở mỗi lượt. Xem LLM Apps: RAG & Serving.",
        },
      ],
    },
    {
      title: "GPU khan hiếm, xếp hàng có kiểm soát",
      angle: "Nút thắt chuyển từ API sang GPU: phải xếp hàng, gộp batch và giới hạn ngữ cảnh.",
      points: [
        {
          t: "Tách Inference Router giữ hàng đợi, chỉ giao việc cho replica còn chỗ trong batch.",
          why: "GPU không scale tức thì như pod CPU. Hàng đợi trước GPU biến quá tải thành thời gian chờ đo được, thay vì request trong replica bị preempt liên tục.",
        },
        {
          t: "Engine phục vụ dùng continuous batching và PagedAttention để chạy nhiều chuỗi trên một GPU.",
          why: "Request mới vào batch ngay khi có chuỗi khác xong, không chờ cả batch (https://docs.vllm.ai/en/latest/). Xem Model Serving & Feature Store.",
        },
        "Cùng hội thoại ưu tiên về cùng replica để trúng prefix cache của phần lịch sử.",
        "Ngữ cảnh có trần token; phần cũ được tóm tắt nền thay vì gửi nguyên văn.",
        "Message DB chuyển sang Cassandra, partition key `conversation_id`, để ghi scale ngang theo số hội thoại.",
      ],
    },
    {
      title: "Rớt mạng, deploy, GPU chết giữa câu",
      angle: "Giờ hỏi câu trả lời đang sinh có sống sót khi một thành phần chết, không hỏi nhanh hay chậm.",
      points: [
        {
          t: "Client rớt mạng không dừng Run; chỉ lệnh `/cancel` mới dừng sinh.",
          why: "Wi-Fi rớt hay gateway restart chỉ làm client nối lại vào Redis Stream đang được ghi. Cancel mới báo worker bỏ chuỗi khỏi batch để trả chỗ GPU.",
        },
        {
          t: "Deploy gateway: ngừng nhận kết nối mới, chờ một khoảng rồi đóng, client tự nối sang pod khác.",
          why: "Kubernetes gửi SIGTERM rồi chờ `terminationGracePeriodSeconds`, mặc định 30 s, trước khi kill (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/#pod-termination). Xem Graceful shutdown: drain traffic.",
        },
        {
          t: "Replica GPU chết thì Run đánh dấu lỗi, client nhận event `error` và nút \"Sinh lại\".",
          why: "Không thể sinh tiếp từ giữa câu, vì KV cache của Run nằm trong bộ nhớ GPU đã mất. Router không tự retry âm thầm để tránh hai câu trả lời khác nhau cùng hiện.",
        },
        "Run kẹt ở `streaming` quá hạn được job quét chuyển sang lỗi và trả lại quota đã giữ.",
      ],
    },
    {
      title: "Quota theo token và đo đúng chỉ số",
      angle: "Từ \"chạy đúng\" sang \"không ai lạm dụng GPU và biết khi nào user chờ lâu\".",
      points: [
        {
          t: "Hạn mức token theo gói có cửa sổ, và báo rõ khi nào mở lại.",
          why: "User biết lúc nào dùng tiếp thì không bấm gửi liên tục, nên tải giả không dồn vào API. Xem Noisy Neighbor & Tenant Quota.",
        },
        {
          t: "Hàng đợi ưu tiên có trọng số: gói trả phí đi trước, gói miễn phí vẫn có phần tối thiểu.",
          why: "Ưu tiên tuyệt đối làm hàng đợi miễn phí đói hẳn lúc cao điểm. Trọng số giữ cam kết với gói trả phí mà gói miễn phí vẫn chạy chậm thay vì chết.",
        },
        {
          t: "Đo TTFT, thời gian giữa hai token, độ sâu hàng đợi theo gói và tỉ lệ preempt.",
          why: "Latency cả request vô nghĩa khi câu trả lời dài ngắn khác nhau. TTFT tăng mà thời gian giữa token ổn thì nút thắt ở hàng đợi, ngược lại thì ở GPU.",
        },
        "Hội thoại chỉ chủ sở hữu đọc được, mã hoá lúc lưu, và xoá hội thoại xoá cả bản tóm tắt.",
      ],
    },
    {
      title: "Giảm GPU cho mỗi câu trả lời",
      angle: "Hệ thống đã ổn: câu hỏi giờ là phục vụ thêm user với cùng số GPU.",
      points: [
        {
          t: "Chọn model theo gói và độ khó: câu ngắn hay gói miễn phí lúc cao điểm dùng model nhỏ.",
          why: "Model nhỏ tốn ít bộ nhớ hơn nên một GPU chạy được nhiều chuỗi hơn. Cái giá là chất lượng thấp hơn, nên phải đo bằng eval trước khi đổi.",
        },
        {
          t: "Autoscale replica theo độ sâu hàng đợi và KV cache đang dùng, không theo CPU.",
          why: "GPU có thể bận 100% mà CPU pod gần như rảnh, nên CPU không phản ánh tải. Replica GPU khởi động chậm vì tải trọng số model, nên scale sớm theo xu hướng hàng đợi.",
        },
        {
          t: "Tách prefill và decode ra hai nhóm GPU khi prompt dài chiếm phần lớn công việc.",
          why: "Prefill nặng tính toán, decode nặng băng thông bộ nhớ. vLLM V1 bật sẵn chunked prefill: chia prefill dài thành khúc và ưu tiên decode, nhưng prefill vẫn chiếm phần batch (https://docs.vllm.ai/en/latest/configuration/optimization.html). Tách hai nhóm GPU thì mỗi nhóm scale theo đúng loại tải của nó; vLLM hỗ trợ disaggregated prefill (https://docs.vllm.ai/en/latest/).",
        },
        "Tác vụ không cần trả lời ngay (tóm tắt nền, đặt tiêu đề hội thoại) chạy lúc thấp điểm với ưu tiên thấp nhất.",
      ],
    },
  ],
});
