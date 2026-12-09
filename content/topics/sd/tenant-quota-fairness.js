BK.topic({
  id: "tenant-quota-fairness",
  track: "sd",
  section: "sd-core",
  title: "Noisy Neighbor & Tenant Quota",
  goal: "Đặt quota theo tenant, chia worker công bằng giữa tenant và trả lỗi quota đúng loại",
  needs: ["multi-tenant-isolation", "rate-limiting"],
  tldr: {
    t: "**Noisy neighbor** là một tenant chiếm tài nguyên chung làm tenant khác chậm. Chặn bằng **quota theo tenant** cho rate, concurrency, storage; **fair queuing** cho job nền; đo usage theo tenant.",
    why: "AWS đặt quota theo từng khách để khi một khách tăng đột biến, chỉ phần vượt kế hoạch bị từ chối, còn khách khác giữ hiệu năng ổn định (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems). Rate limit chung cho cả hệ thống không phân biệt ai đang gây tải.",
  },
  story: {
    problem: "Một tenant import một triệu dòng; queue, worker và database chung bị chiếm, mọi tenant khác chậm theo.",
    idea: "Đặt quota theo tenant ở từng tài nguyên nghẽn, chia worker xoay vòng giữa tenant, đo usage theo tenant.",
    tradeoff: "Thêm state đếm phân tán, quota sai thì chặn nhầm khách tốt, và phải vận hành quy trình nâng quota.",
  },
  diagrams: [
    {
      src: "content/svg/tenant-quota-fairness-flow.svg",
      caption: "Sáu bước một request qua quota theo tenant; bên dưới là queue FIFO chung bị backlog của tenant A chiếm, so với queue theo tenant mà worker lấy xoay vòng.",
      source: "https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems",
    },
  ],
  table: {
    head: ["Loại quota", "Giới hạn gì", "Hết thì hồi khi nào"],
    rows: [
      {
        cells: ["Rate", "Số request của tenant trong một khoảng thời gian.", "Tự hồi khi bucket nạp lại token."],
        why: "Đây là rate limiting với key là tenant. Xem Rate Limiting. RFC 6585 định nghĩa 429 cho trường hợp gửi quá nhiều request trong một khoảng thời gian (https://www.rfc-editor.org/rfc/rfc6585#section-4).",
      },
      {
        cells: ["Concurrency", "Số request hoặc job của tenant đang chạy cùng lúc.", "Hồi ngay khi một request của tenant chạy xong."],
        why: "Stripe dùng concurrent requests limiter cho endpoint tốn CPU, ví dụ chỉ 20 request đang chạy cùng lúc (https://stripe.com/blog/rate-limiters). GitHub giới hạn không quá 100 request đồng thời (https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Rate thấp vẫn chiếm hết worker nếu mỗi request chạy lâu.",
      },
      {
        cells: ["Count và storage", "Số đối tượng hoặc dung lượng tenant đang giữ.", "Không tự hồi; tenant phải xoá bớt hoặc nâng gói."],
        why: "Kubernetes ResourceQuota giới hạn số object theo loại API và tổng tài nguyên mà object trong một namespace dùng (https://kubernetes.io/docs/concepts/policy/resource-quotas/). Đây là suy luận: namespace đóng vai tenant.",
      },
      {
        cells: ["Cost", "Tổng đơn vị chi phí, request nặng trừ nhiều đơn vị.", "Như rate: trừ vào bucket, hồi khi bucket nạp lại."],
        why: "AWS cho request đắt trừ nhiều hơn request rẻ: đọc dòng 1 KB khác hẳn kết quả 1 MB (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems). Xem Rate Limiting.",
      },
    ],
  },
  sections: [
    {
      title: "Một request qua quota theo tenant",
      intro: "Sáu bước cho một request API. Bước sau dùng tenant và slot mà bước trước đã xác định.",
      flow: true,
      points: [
        {
          t: "**Xác định tenant** — Lấy tenant từ token đã xác thực, không từ header client tự gửi.",
          why: "Quota theo tenant chỉ đúng khi key không giả được: client đổi header là sang được quota của tenant khác. Xem Cô lập multi-tenant.",
        },
        {
          t: "**Kiểm rate của tenant** — Bucket theo key tenant hết token thì trả `429` kèm `Retry-After`.",
          why: "Đây là suy luận: kiểm rate trước vì chỉ tốn đọc và trừ một counter. RFC 6585 cho phép 429 kèm `Retry-After` để báo client chờ bao lâu (https://www.rfc-editor.org/rfc/rfc6585#section-4).",
        },
        {
          t: "**Giữ một slot concurrency** — Tenant hết slot thì từ chối ngay, không xếp hàng vô hạn.",
          why: "Hàng chờ không giới hạn chỉ dời quá tải sang bộ nhớ và latency. Trong Kubernetes API Priority and Fairness, kiểu `Reject` trả 429 ngay khi vượt concurrency (https://kubernetes.io/docs/concepts/cluster-administration/flow-control/).",
        },
        {
          t: "**Trừ trước chi phí rẻ nhất** — Chưa biết request tốn bao nhiêu thì trừ mức thấp nhất có thể.",
          why: "Chi phí thật như số dòng quét hay số byte trả về chỉ biết sau khi chạy. Trừ mức rẻ nhất trước để không từ chối nhầm request nhẹ (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems).",
        },
        {
          t: "**Chạy rồi đối soát** — Trừ phần chi phí thật còn thiếu; quota của tenant được phép âm.",
          why: "Theo AWS, service trừ chi phí thật sau khi gọi xong, kể cả khi quota bị đẩy xuống âm. Quota âm làm các request sau của chính tenant đó bị chặn tới khi nạp lại, nên tenant nặng tự trả phần vượt.",
        },
        {
          t: "**Trả slot và ghi usage** — Trả slot trong `finally`, ghi tenant, chi phí và throttle key vào log.",
          why: "Quên trả slot khi request lỗi làm tenant mất dần concurrency tới khi bị chặn hẳn. AWS ghi throttle key và limit vào log mỗi request để đo limiter chặn đúng hay nhầm (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems).",
        },
      ],
    },
    {
      title: "Fair queuing cho job nền",
      intro: "Job nền dùng chung queue và worker. Tenant đẩy backlog lớn chiếm worker tới khi backlog cạn, nên cách chia worker quyết định tenant khác chờ bao lâu.",
      table: {
        head: ["Cách chia", "Tenant ồn ảnh hưởng tenant khác", "Tận dụng worker", "Chọn khi"],
        rows: [
          {
            cells: ["Một queue FIFO chung", "Mọi job của tenant khác chờ sau backlog của nó.", "Cao", "Ít tenant, tải đều."],
            why: "SQS gọi thời gian message nằm trong queue là dwell time: tenant gửi nhiều hơn khả năng xử lý tạo backlog làm tăng dwell time của mọi tenant (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html).",
          },
          {
            cells: ["Queue và worker riêng mỗi tenant", "Gần như không ảnh hưởng.", "Thấp; worker rảnh không giúp tenant khác.", "Vài tenant lớn cần SLA riêng."],
            why: "Đây là silo ở tầng worker. AWS SaaS Lens khuyên chỉ silo ở tầng đang là bottleneck, không silo cả stack (https://wa.aws.amazon.com/saas.question.PERF_1.en.html).",
          },
          {
            cells: ["Queue theo tenant, worker lấy xoay vòng", "Chỉ làm chậm job của chính nó.", "Cao; tenant ồn dùng phần worker rảnh.", "Nhiều tenant chung một nhóm worker."],
            why: "Đây là ý của fair queuing: các flow độc lập đều tiến triển khi tổng tải vượt công suất (https://kubernetes.io/docs/concepts/cluster-administration/flow-control/). SQS fair queues làm việc này tự động khi producer đặt `MessageGroupId` là tenant trên standard queue, consumer không phải sửa.",
          },
          {
            cells: ["Shuffle sharding queue", "Chỉ lấp các queue trong nhóm queue của nó.", "Cao", "Quá nhiều tenant để mỗi tenant một queue."],
            why: "Kubernetes gán mỗi flow vào một nhóm `handSize` queue trong `queues` queue; một flow giữ tối đa `handSize * queueLengthLimit` request chờ. `queues` bằng 1 là tắt fair queuing (https://kubernetes.io/docs/concepts/cluster-administration/flow-control/). Xem Cell-based & Static Stability.",
          },
        ],
      },
    },
    {
      title: "Bẫy khi chia worker cho tenant",
      points: [
        {
          t: "**Giới hạn job đang chạy của mỗi tenant** ở worker, không chỉ giới hạn job được đẩy vào.",
          why: "SQS nhận ra tenant ồn khi nó có số message in-flight lớn bất thường so với tenant khác, rồi ưu tiên trả message của tenant còn lại (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html). Job dài của một tenant giữ worker lâu dù số job ít.",
        },
        {
          t: "**Không chặn tenant ồn khi worker còn rảnh**; fair queuing chỉ đổi thứ tự lúc tranh chấp.",
          why: "SQS fair queues không giới hạn tốc độ tiêu thụ theo tenant: còn worker rảnh và không còn message khác thì vẫn trả message của tenant ồn. Muốn giới hạn cứng theo hợp đồng thì thêm quota concurrency riêng.",
        },
        {
          t: "**Autoscale không thay được fairness** khi một tenant đổ backlog đột ngột.",
          why: "Theo SQS, scale worker để hấp thụ mọi đợt tăng là không thực tế ở throughput cao, và trong lúc chờ worker mới chạy thì backlog đã hình thành.",
        },
      ],
    },
    {
      title: "Trả lỗi quota: 429, 403 hay 503",
      intro: "Không chuẩn nào quy định mã riêng cho quota. Quy ước hay dùng: chờ là hết thì 429, chờ không giúp thì lỗi không retry.",
      table: {
        head: ["Tình huống", "Mã hay dùng", "Client nên làm"],
        rows: [
          {
            cells: ["Vượt rate hoặc concurrency của tenant", "`429` kèm `Retry-After`", "Chờ đúng thời gian rồi thử lại."],
            why: "Response 429 nên giải thích tình trạng và có thể kèm `Retry-After` (https://www.rfc-editor.org/rfc/rfc6585#section-4). AWS trả 429 cho vượt rate; vài service cũ trả 503 để giữ tương thích (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems).",
          },
          {
            cells: ["Hết quota count hoặc storage", "Kubernetes `403`; Google `429` với `RESOURCE_EXHAUSTED`", "Không tự retry; xoá bớt hoặc nâng gói."],
            why: "ResourceQuota từ chối bằng 403 kèm thông điệp nêu ràng buộc bị vi phạm (https://kubernetes.io/docs/concepts/policy/resource-quotas/). Google ánh xạ `RESOURCE_EXHAUSTED`, kể cả hết quota theo user, sang 429 (https://github.com/googleapis/googleapis/blob/master/google/rpc/code.proto). Google không có mã riêng cho quota không tự hồi, nên body phải nói rõ loại quota.",
          },
          {
            cells: ["Gói của tenant không có tính năng", "`403`", "Không retry; đổi gói."],
            why: "RFC 9110: với 403, client không nên tự động lặp lại request với cùng credential (https://www.rfc-editor.org/rfc/rfc9110#section-15.5.4).",
          },
          {
            cells: ["Cả hệ thống quá tải, không do tenant nào", "`503`", "Retry có backoff và jitter."],
            why: "Stripe trả 503 khi load shedder từ chối request không quan trọng để giữ phần công suất dành cho request quan trọng (https://stripe.com/blog/rate-limiters). Trả 429 ở đây làm tenant tưởng chính mình vượt quota.",
          },
        ],
      },
    },
    {
      title: "Body của lỗi quota",
      points: [
        {
          t: "**Body nêu rõ quota nào hết**, limit, usage hiện tại và khi nào hồi, ở dạng máy đọc được.",
          why: "Client cần biết retry có ích hay không mà không phải đoán từ mã. Google bắt mọi lỗi có `ErrorInfo` với `reason` dạng UPPER_SNAKE_CASE (https://google.aip.dev/193).",
        },
        {
          t: "**Client của bạn phải xử lý cả 403 lẫn 429** như tín hiệu quota khi gọi API bên ngoài.",
          why: "GitHub trả 403 hoặc 429 khi vượt rate limit, rồi dặn chờ theo `retry-after` hoặc `x-ratelimit-reset`, không có thì chờ ít nhất một phút (https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Chỉ bắt 429 thì 403 bị coi là lỗi quyền và không bao giờ thử lại.",
        },
      ],
    },
    {
      title: "Đo usage theo tenant",
      points: [
        {
          t: "**Ghi tenant vào log và trace mỗi request** để tính usage và tìm tenant ồn.",
          why: "AWS SaaS Lens khuyên đo hoạt động theo tenant và đối chiếu với tải để nhận ra noisy neighbor (https://wa.aws.amazon.com/saas.question.PERF_1.en.html). Không có tenant trong dữ liệu đo thì chỉ thấy hệ thống chậm, không biết ai gây ra.",
        },
        {
          t: "**Không dùng `tenant_id` làm label metric** khi số tenant không có trần; dùng label tier.",
          why: "Prometheus: mỗi tổ hợp label là một time series mới, nên không đặt label có quá nhiều giá trị như user ID (https://prometheus.io/docs/practices/naming/). Tenant cụ thể tra từ log; AWS dùng Heavy Hitters và Top Talkers để đếm khóa nhiều giá trị trong bộ nhớ có trần.",
        },
        {
          t: "**Theo dõi riêng nhóm tenant yên lặng**, vì metric tổng che mất họ.",
          why: "SQS fair queues có metric như `ApproximateNumberOfMessagesVisibleInQuietGroups`: backlog toàn queue tăng vì một tenant ồn trong khi backlog của tenant yên lặng vẫn thấp (https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-fair-queues.html).",
        },
        {
          t: "**Cho tenant thấy usage so với quota** và đặt cảnh báo trước khi chạm trần.",
          why: "AWS muốn khách dễ thấy mình còn cách limit bao xa và đặt alarm được; DynamoDB đẩy metric này lên CloudWatch (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems). Tenant bị chặn bất ngờ sẽ mở ticket hỗ trợ thay vì tự giảm tải.",
        },
      ],
    },
  ],
  points: [
    {
      t: "**Quota mặc định cho mọi tenant**, nâng theo yêu cầu khi tenant cần thêm.",
      why: "AWS cho mỗi caller một quota mặc định; khách gần chạm limit hoặc sắp tăng tải thì xin nâng (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems). Không có trần mặc định thì tenant mới nào cũng chiếm được toàn bộ công suất.",
    },
    {
      t: "**Chia công suất theo tỉ lệ cho từng tier**, phần tier không dùng cho tier khác mượn.",
      why: "SaaS Lens yêu cầu tier thấp không làm chậm tier cao (https://wa.aws.amazon.com/saas.question.PERF_1.en.html). Kubernetes chia tổng concurrency cho các priority level theo tỉ lệ share, và level đang rảnh cho level bận mượn phần thừa (https://kubernetes.io/docs/concepts/cluster-administration/flow-control/).",
    },
    {
      t: "**Tách tenant lớn ở tầng nghẽn**: queue, nhóm worker hoặc reserved concurrency riêng, không tách cả stack.",
      why: "SaaS Lens khuyên chỉ silo ở tầng là bottleneck, ví dụ dùng reserved concurrency của Lambda cho tier cao (https://wa.aws.amazon.com/saas.question.PERF_1.en.html). Xem Cell-based & Static Stability.",
    },
    {
      t: "**Chia quota cho số server** chỉ đúng khi traffic của tenant rải đều các server.",
      why: "Mỗi server giữ quota bằng tổng chia N thì không cần gọi kho đếm chung, nhưng AWS nói rõ cách này giả định request phân bố đều (https://builder.aws.com/content/3Eupj3d2bo4fEvlzYbICMZNhQ3B/fairness-in-multi-tenant-systems). Suy ra: load balancer dính phiên dồn một tenant vào một server thì tenant bị chặn sớm.",
    },
    {
      t: "**Usage plan của API Gateway là best effort**, không dùng làm chặn chi phí hay chặn truy cập.",
      why: "AWS ghi rõ throttling và quota của usage plan không phải giới hạn cứng, client đôi khi vượt được (https://docs.aws.amazon.com/apigateway/latest/developerguide/api-gateway-api-usage-plans.html). Quota gắn với tiền hoặc hợp đồng cần đếm lại phía service.",
    },
  ],
  tips: [
    "Bài multi-tenant: nêu ba loại quota (rate, concurrency, storage), mỗi loại áp ở đâu, và hết thì trả mã gì.",
    "Khi có job nền, nói fair queuing: queue theo tenant, worker lấy xoay vòng, giới hạn job đang chạy mỗi tenant.",
  ],
  cards: [
    [
      "Tenant A đẩy một triệu job, job của tenant B chờ hai giờ. Sửa thế nào?",
      "Chia queue theo tenant, worker lấy xoay vòng và giới hạn job đang chạy mỗi tenant. A chỉ làm chậm chính nó.",
    ],
    [
      "Hết quota dung lượng mà trả 429 kèm `Retry-After` thì sai ở đâu?",
      "Chờ không làm dung lượng hồi lại, nên client retry vô ích. Trả lỗi không retry, body nêu quota và cách nâng.",
    ],
    [
      "Vì sao không gắn `tenant_id` làm label metric Prometheus?",
      "Mỗi giá trị label tạo một time series mới, số tenant không có trần thì series bùng nổ. Dùng label tier, tra tenant từ log.",
    ],
  ],
  related: ["token-bucket", "queue", "tenant-guard"],
});
