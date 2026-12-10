BK.topic({
  id: "aws-service-quotas",
  track: "cloud",
  section: "cloud-aws",
  title: "Service Quotas và throttling trên AWS",
  goal: "Dự đoán, theo dõi và xin tăng quota AWS trước khi hệ thống scale đụng trần",
  needs: ["aws-multi-account", "resilience"],
  tldr: {
    t: "AWS đặt **quota** cho từng account: trần số tài nguyên như vCPU và trần **tốc độ gọi API**. Vượt trần thì request bị từ chối; quota phải theo dõi và xin tăng trước.",
    why: "AWS định nghĩa quota là giá trị tối đa cho tài nguyên, thao tác và mục trong account; mỗi service tự đặt giá trị mặc định. Quota adjustable (thường gọi là soft limit) thì xin tăng được; quota không adjustable (hard limit) thì không (https://docs.aws.amazon.com/servicequotas/latest/userguide/intro.html). Quota thuộc account hoặc thuộc region tuỳ từng loại, nên tăng ở region chính không làm region DR tăng theo.",
  },
  story: {
    problem: "Ngày sale, Auto Scaling muốn thêm 40 instance nhưng account chỉ còn quota cho 5, còn KMS throttle hàng loạt request decrypt.",
    idea: "Coi quota như capacity: lập danh sách trước, đặt alarm theo phần trăm sử dụng, xin tăng sớm và giảm số lần gọi API.",
    tradeoff: "Phải duy trì danh sách quota cho từng account và region; xin tăng lớn cần Support duyệt và có thể bị từ chối.",
  },
  diagrams: [
    {
      src: "content/svg/aws-service-quotas.svg",
      caption: "Một lời gọi RunInstances đi qua token bucket tốc độ API, rồi quota vCPU của account trong region; lỗi throttling được SDK retry có backoff, còn usage được CloudWatch so với quota để báo động và xin tăng.",
      source: "https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-throttling.html",
    },
  ],
  sections: [
    {
      title: "Một lời gọi API đi qua hai lớp giới hạn",
      intro: "Sáu bước trong sơ đồ: tốc độ gọi và số tài nguyên là hai trần độc lập; vòng ngoài là theo dõi usage và xin tăng quota.",
      flow: true,
      points: [
        {
          t: "**Gửi request tới endpoint region** — SDK gọi API như `RunInstances` bằng credential của một account, tới endpoint của một region.",
          why: "EC2 throttle request theo từng account trong từng region, dù request tới từ ứng dụng, CLI hay console (https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-throttling.html). Nhiều team chung một account thì chung luôn bucket này, đó là một lý do tách account trong bài Multi-account AWS với Organizations.",
        },
        {
          t: "**Trừ token tốc độ API** — mỗi request lấy một token; bucket rỗng thì EC2 trả `RequestLimitExceeded`.",
          why: "Bucket có sức chứa tối đa (burst) và tốc độ nạp lại mỗi giây (sustained). Nhóm Describe thường có 100 token, nạp 20 mỗi giây; `RunInstances` chỉ 5 token, nạp 2 mỗi giây (https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-throttling.html). Mỗi API có bucket riêng, nên Describe bị throttle không chặn API khác. Thuật toán token bucket nói kỹ ở bài Rate Limiting.",
        },
        {
          t: "**Kiểm quota tài nguyên** — vCPU đang chạy cộng vCPU mới vượt quota thì EC2 trả `VcpuLimitExceeded`.",
          why: "Quota On-Demand tính bằng tổng vCPU theo nhóm họ instance trong mỗi region; instance đã stop không tính, Capacity Reservation chưa dùng vẫn tính (https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/ec2-on-demand-instances.html). Đừng nhầm với `InsufficientInstanceCapacity`: lỗi này nghĩa là AWS tạm không đủ capacity cho request, không liên quan quota của bạn; cách xử lý là giảm số instance, chờ, hoặc thử instance type khác (https://docs.aws.amazon.com/AWSEC2/latest/APIReference/errors-overview.html).",
        },
        {
          t: "**SDK phân loại lỗi và retry** — lỗi throttling được chờ backoff có jitter rồi gửi lại, nếu còn lượt và còn retry quota.",
          why: "SDK coi `ThrottlingException`, `RequestLimitExceeded`, `TooManyRequestsException` là lỗi throttling; lỗi như `AccessDeniedException` trả về ngay. Mặc định SDK gọi tối đa 3 lần, tức 2 lần retry. Trang nguồn mô tả hành vi retry mới, hiện phải bật bằng `AWS_NEW_RETRIES_2026=true` (https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html). Retry chỉ cứu đợt vượt ngắn; tải vượt kéo dài vẫn lỗi.",
        },
        {
          t: "**So usage với quota** — CloudWatch ghi usage vào namespace `AWS/Usage`; alarm khi `m1/SERVICE_QUOTA(m1)*100` vượt 80.",
          why: "Hàm `SERVICE_QUOTA()` trong metric math lấy giá trị quota tương ứng với metric usage, nên đồ thị và alarm so trực tiếp được phần trăm sử dụng (https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch-Quotas-Visualize-Alarms.html). Chỉ một số service đẩy usage metric gắn với Service Quotas, nên quota khác phải tự đo.",
        },
        {
          t: "**Xin tăng quota** — gửi yêu cầu qua Service Quotas; được duyệt thì giá trị mới thành applied quota (quota đang áp dụng cho account).",
          why: "Tăng nhỏ thường được duyệt tự động; tăng lớn chuyển cho Support xem xét, không được ưu tiên và có thể bị từ chối hoặc duyệt một phần (https://docs.aws.amazon.com/servicequotas/latest/userguide/request-quota-increase.html). Global quota chỉ xin tăng được từ US East (N. Virginia) (https://docs.aws.amazon.com/servicequotas/latest/userguide/intro.html).",
        },
      ],
    },
    {
      title: "Quota tài nguyên và quota tốc độ API",
      intro: "Hai loại trần hỏng theo hai kiểu khác nhau: hết tài nguyên làm scale out đứng lại, còn hết tốc độ làm request lỗi rải rác.",
      table: {
        head: ["Quota", "Mặc định và phạm vi", "Cần nhớ"],
        rows: [
          {
            cells: ["vCPU On-Demand Standard (A, C, D, H, I, M, R, T, Z)", "5 vCPU mỗi region, điều chỉnh được.", "Mọi họ instance trong nhóm dùng chung một quota vCPU."],
            why: "Quota 256 vCPU cho phép 32 `m5.2xlarge` hoặc 16 `c5.4xlarge`, miễn tổng vCPU không vượt. Spot có quota vCPU riêng theo cùng cách chia nhóm. EC2 tự tăng quota dần theo mức dùng, nhưng vẫn cho xin tăng khi định launch nhiều hơn quota hiện tại (https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-instance-quotas.html).",
          },
          {
            cells: ["Lambda concurrency", "1.000 mỗi region, chung cho mọi function.", "Đi kèm trần request mỗi giây bằng 10 lần concurrency."],
            why: "Function chạy 50 ms ở 20.000 request/giây chỉ cần concurrency 1.000 nhưng vẫn bị throttle vì trần 10.000 request/giây (https://docs.aws.amazon.com/lambda/latest/dg/lambda-concurrency.html). Reserved và provisioned concurrency nói kỹ ở bài AWS Lambda & Serverless.",
          },
          {
            cells: ["KMS cryptographic operations (symmetric)", "Chung cho mọi key symmetric trong account và region.", "Lời gọi KMS mà service AWS làm thay bạn cũng tính."],
            why: "Giá trị khác nhau theo region, ví dụ 10.000 hoặc 100.000 request/giây. Mỗi lần upload hay download object SSE-KMS, S3 gọi `GenerateDataKey` hoặc `Decrypt` thay bạn và trừ vào quota này. AWS owned key không tính; request cross-account trừ vào account gọi chứ không phải account sở hữu key (https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html).",
          },
          {
            cells: ["Secrets Manager `GetSecretValue`", "10.000 request/giây mỗi region.", "Không điều chỉnh được, nên cách duy nhất là gọi ít đi."],
            why: "Quota tính riêng từng region và trừ vào account của identity gọi, kể cả khi secret thuộc account khác (https://docs.aws.amazon.com/secretsmanager/latest/userguide/reference_limits.html). AWS khuyên cache secret phía client để nhanh hơn và gọi ít hơn (https://docs.aws.amazon.com/secretsmanager/latest/userguide/retrieving-secrets-python.html).",
          },
          {
            cells: ["EC2 `RunInstances`", "Request bucket 5, nạp 2/giây; resource bucket 1.000 instance, nạp 2/giây.", "Launch được 1.000 instance ngay, sau đó chỉ 2 instance mỗi giây."],
            why: "Resource bucket trừ theo số instance trong request, độc lập với số request. EC2 có thể tạm nâng tốc độ nạp tới 10 lần khi AZ còn dư capacity, nhưng không bảo đảm, nên thiết kế theo mức chuẩn (https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-throttling.html).",
          },
        ],
      },
    },
    {
      title: "Chọn retry mode của SDK",
      intro: "Retry mode đặt bằng `retry_mode` trong `~/.aws/config` hoặc biến `AWS_RETRY_MODE`; số lần gọi tối đa đặt bằng `max_attempts`.",
      table: {
        head: ["Mode", "Làm gì", "Chọn khi"],
        rows: [
          {
            cells: ["standard", "Backoff có jitter, thêm retry quota để ngừng retry khi lỗi lan rộng.", "Mặc định cho mọi workload."],
            why: "Retry quota là token bucket phía client: mỗi lần retry trừ token, request thành công trả lại token, hết token thì trả lỗi ngay thay vì retry. Nó không bao giờ làm chậm request đầu tiên (https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html). Các con số chi tiết trên trang đó (500 token, chờ cơ sở 1.000 ms cho throttling) chỉ áp dụng khi bật `AWS_NEW_RETRIES_2026=true`.",
          },
          {
            cells: ["adaptive", "Như standard, thêm rate limiter phía client tự giảm tốc khi bị throttle.", "Một client gọi một resource, throttle thường xuyên, chịu được trễ."],
            why: "Rate limiter áp cho cả SDK client, nên throttle ở một resource làm chậm mọi request khác của client đó, kể cả request đầu tiên. Vì vậy AWS không khuyên dùng adaptive làm mặc định chung (https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html).",
          },
          {
            cells: ["legacy", "Hành vi riêng của từng SDK, không có retry quota chuẩn.", "Chỉ để tương thích ngược."],
            why: "Không có retry quota thì client tiếp tục retry hết tốc độ khi service đang lỗi, giữ thread và kết nối, làm service hồi phục chậm hơn. Legacy chỉ có ở Java, Python, Ruby, PHP, C++ và CLI (https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html).",
          },
        ],
      },
    },
    {
      title: "Vận hành quota",
      points: [
        {
          t: "**Rà quota trước sự kiện lớn** — tính vCPU, concurrency, request KMS ở đỉnh tải rồi so với applied quota.",
          why: "Tăng lớn cần Support duyệt và mất thời gian, nên xin sát ngày sale là trễ (https://docs.aws.amazon.com/servicequotas/latest/userguide/request-quota-increase.html). Với API throttling của EC2, AWS khuyên mỗi lần xin tối đa gấp ba mức hiện tại và ưu tiên tăng tốc độ nạp trước (https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-throttling.html).",
        },
        {
          t: "**Kiểm quota ở region DR** — quota tính theo region, nên region dự phòng thường vẫn ở mức mặc định.",
          why: "Failover sang region có 5 vCPU mặc định thì Auto Scaling không dựng nổi capacity cần thiết (https://docs.aws.amazon.com/ec2/latest/instancetypes/ec2-instance-quotas.html). Đưa bước so quota vào kịch bản ở bài DR Drill & Backup Restore Test.",
        },
        {
          t: "**Quota request template** — khi tạo account mới trong Organizations, template tự gửi yêu cầu tăng cho tối đa 10 quota.",
          why: "Template chỉ chạy khi organization bật all features, chỉ cho account tạo mới, và không hỗ trợ opt-in region (region phải bật thủ công). Sửa template không cập nhật account đã có (https://docs.aws.amazon.com/servicequotas/latest/userguide/organization-templates.html).",
        },
        {
          t: "**Giảm lời gọi KMS** — dùng lại data key bằng data key caching, bật S3 Bucket Key cho bucket SSE-KMS.",
          why: "Data key caching của AWS Encryption SDK dùng lại data key thay vì gọi `GenerateDataKey` mỗi lần (https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html). S3 Bucket Key giữ một key cấp bucket ngắn hạn để tạo data key, nên S3 ít gọi KMS hơn (https://docs.aws.amazon.com/AmazonS3/latest/userguide/bucket-key.html). Cơ chế data key ở bài Secrets & Key Management.",
        },
        {
          t: "**Gọi Describe có pagination hoặc filter** — gọi Describe mà không pagination, không filter theo ID thì bị trừ vào bucket token nhỏ hơn.",
          why: "`DescribeInstances` không pagination, không filter dùng bucket 50 token nạp 10 mỗi giây; theo một instance ID thì dùng bucket 500 token nạp 500 mỗi giây (https://docs.aws.amazon.com/ec2/latest/devguide/ec2-api-throttling.html). Script quét toàn bộ instance mỗi phút là thủ phạm hay gặp.",
        },
        {
          t: "**Đừng nhầm với API bên ngoài** — bài này nói về trần do chính AWS đặt, không phải rate limit của bên thứ ba.",
          why: "Quota API bên thứ ba theo API key và lỗi 429 nằm ở bài Outbound Throttling cho API Ngoài. Retry budget và circuit breaker nói chung nằm ở bài Timeout, Retry & Circuit Breaker.",
        },
      ],
    },
  ],
  tips: [
    "Khi được hỏi “scale out bị kẹt”, hãy tách ba nguyên nhân: hết quota vCPU, bị throttle API, hay AWS tạm thiếu capacity.",
    {
      t: "Khi nói về KMS, nhớ nhắc rằng quota dùng chung cho cả account và region, kể cả lời gọi S3 làm thay bạn.",
      why: "Nhiều team chỉ đếm request của code mình rồi bất ngờ khi upload S3 SSE-KMS làm throttle decrypt (https://docs.aws.amazon.com/kms/latest/developerguide/requests-per-second.html).",
    },
  ],
  cards: [
    ["`VcpuLimitExceeded` và `InsufficientInstanceCapacity` khác nhau thế nào?", "Lỗi đầu là quota vCPU của account đã đầy, phải xin tăng. Lỗi sau là AWS tạm thiếu capacity: giảm số instance, chờ, hoặc đổi instance type."],
    ["Vì sao standard mode có retry quota?", "Khi lỗi lan rộng, client ngừng retry và trả lỗi ngay, giải phóng thread và giảm tải cho service đang hồi phục."],
    ["Region DR cần chuẩn bị gì về quota?", "Xin tăng trước các quota cần cho tải failover, vì quota tính theo region và region mới thường ở mức mặc định."],
  ],
});
