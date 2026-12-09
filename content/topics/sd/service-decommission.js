BK.topic({
  id: "service-decommission",
  track: "sd",
  section: "sd-core",
  title: "Service Decommission",
  goal: "Gỡ một service mà không làm hỏng consumer sót lại hay để lại dữ liệu, quyền, DNS mồ côi",
  needs: ["api-errors-evolution", "distributed-tracing"],
  tldr: {
    t: "Gỡ service theo thứ tự: báo trước bằng `Sunset`, **tìm hết consumer** qua trace và log, chuyển họ đi, ngừng traffic, xoá DNS và route, dọn dữ liệu và hạ tầng, rồi **thu hồi quyền**.",
    why: "Tắt máy chủ là phần dễ nhất. Phần hay sót là consumer chạy theo tháng, bản sao dữ liệu, credential còn hiệu lực và bản ghi DNS trỏ vào tài nguyên đã xoá. Mỗi thứ là một sự cố hoặc lỗ hổng sau này.",
  },
  story: {
    problem: "Tắt service cũ xong, job đối soát cuối tháng của team khác hỏng; ba tháng sau subdomain cũ bị chiếm.",
    idea: "Coi gỡ service là một dự án có checklist: đo người dùng tới 0, rồi dọn từng loại tài nguyên đi kèm.",
    tradeoff: "Phải chạy song song service cũ thêm nhiều tuần và tốn công đo, trong khi không ai được khen vì gỡ service.",
  },
  diagrams: [
    {
      src: "content/svg/service-decommission-order.svg",
      caption: "Bảy bước gỡ một service: báo Sunset, tìm và chuyển hết consumer, ngừng traffic, xoá DNS trước tài nguyên, dọn dữ liệu, rồi mới thu hồi quyền.",
      source: "https://learn.microsoft.com/en-us/azure/security/fundamentals/subdomain-takeover",
    },
  ],
  table: {
    head: ["Nguồn tìm consumer", "Bắt được", "Hay bỏ sót"],
    rows: [
      {
        cells: ["Service graph từ trace", "Cặp client và server của từng request", "Request không được sample, client không gắn tracing"],
        why: "Service graph connector của OpenTelemetry Collector ghép client span với server span và sinh metric `traces_service_graph_request_total` có nhãn `client`, `server` (https://github.com/open-telemetry/opentelemetry-collector-contrib/blob/main/connector/servicegraphconnector/README.md). Trace không được sample thì không được xử lý hay export, nên consumer gọi hiếm có thể không xuất hiện (https://opentelemetry.io/docs/concepts/sampling/).",
      },
      {
        cells: ["Access log ở gateway, LB, mesh", "Mọi request kèm danh tính caller", "Caller dùng chung một credential"],
        why: "Log đầy đủ hơn trace vì không sample, nhưng chỉ chỉ ra ai gọi nếu mỗi caller có danh tính riêng. Danh tính workload qua mTLS hay token: xem Service-to-Service Authentication.",
      },
      {
        cells: ["Consumer group trên topic, queue", "Consumer đọc event service phát ra", "Consumer đã dừng nhưng sẽ chạy lại"],
        why: "Consumer async không gọi service nên không có trong service graph. Danh sách consumer group và offset cho biết ai còn đọc topic.",
      },
      {
        cells: ["Log truy cập cloud, IAM", "Ai còn dùng bucket, bảng, secret của service", "Truy cập dữ liệu không ghi vào loại log đang xem"],
        why: "IAM last accessed giữ thông tin service ít nhất 400 ngày, nhưng action last accessed không có cho data plane event; CloudTrail là nguồn chuẩn cho từng lệnh gọi (https://docs.aws.amazon.com/IAM/latest/UserGuide/access_policies_last-accessed.html).",
      },
    ],
  },
  points: [
    {
      t: "**`Sunset`** (RFC 8594) báo thời điểm resource dự kiến ngừng phản hồi; đó là gợi ý, không phải bảo đảm.",
      why: "RFC 8594 là Informational. Giá trị là HTTP-date; ngày đã qua nghĩa là resource có thể ngừng bất cứ lúc nào (https://www.rfc-editor.org/rfc/rfc8594.html). Header `Deprecation` đi trước: xem Lỗi API chuẩn & tiến hoá API.",
    },
    {
      t: "**Phạm vi của `Sunset`** mặc định là resource trả header đó, không phải cả API.",
      why: "Resource có thể tự định nghĩa phạm vi rộng hơn, nhưng client không biết quy ước đó sẽ chỉ hiểu cho resource đó. Link relation `sunset` trỏ tới trang chính sách gỡ bỏ và hướng chuyển đổi (https://www.rfc-editor.org/rfc/rfc8594.html).",
    },
    {
      t: "**Đo về 0 qua trọn một chu kỳ nghiệp vụ**, không chỉ một tuần.",
      why: "Job theo tháng, quý hay năm (đối soát, báo cáo thuế) chỉ gọi vài lần mỗi năm. Đây là suy luận: cửa sổ đo phải dài hơn chu kỳ của consumer hiếm nhất.",
    },
    {
      t: "**Gỡ ngược với lúc dựng**: consumer đi trước, rồi traffic, DNS và route, dữ liệu và hạ tầng, cuối cùng quyền.",
      why: "Mỗi bước sau chỉ an toàn khi bước trước đã xong. Xoá quyền trước khi consumer đi thì họ lỗi; xoá tài nguyên trước khi xoá DNS thì để lại DNS mồ côi.",
    },
  ],
  sections: [
    {
      title: "Các bước gỡ một service",
      flow: true,
      points: [
        {
          t: "**Công bố và gắn `Sunset`** — ghi ngày ngừng, hướng chuyển đổi, gắn header vào mọi response.",
          why: "Client đọc header tự động, còn người đọc cần trang chính sách qua link `sunset`. Sau ngày đó client có thể nhận 4xx, 3xx hoặc không tương tác được nữa (https://www.rfc-editor.org/rfc/rfc8594.html). Đổi lifecycle sang deprecated trong catalog để service mới không phụ thuộc thêm: xem Service Catalog & Golden Path.",
        },
        {
          t: "**Tìm hết consumer** — gộp service graph, access log, consumer group và log truy cập cloud.",
          why: "Mỗi nguồn bỏ sót một kiểu consumer khác nhau. Lập danh sách có team chủ cho từng consumer.",
        },
        {
          t: "**Chuyển consumer và đo về 0** — theo dõi request theo từng caller cho tới khi hết.",
          why: "Consumer chưa chuyển được thì lùi ngày Sunset hoặc hỗ trợ họ; tắt khi chưa về 0 là đẩy sự cố sang team khác.",
        },
        {
          t: "**Ngừng traffic, giữ đường lui** — trả `410 Gone` hoặc redirect, scale về 0 nhưng giữ artifact.",
          why: "`410` báo resource không còn ở origin và nhiều khả năng là vĩnh viễn; không chắc vĩnh viễn thì dùng `404` (https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.11). Giữ artifact và cấu hình một thời gian để bật lại nếu lộ consumer sót.",
        },
        {
          t: "**Gỡ lối vào trước tài nguyên** — xoá bản ghi DNS và route ở gateway trước khi xoá thứ chúng trỏ tới.",
          why: "Bản ghi CNAME trỏ vào tài nguyên đã xoá là dangling DNS; kẻ tấn công tạo lại tài nguyên cùng tên để chiếm subdomain. Azure khuyên đưa \"Remove DNS entry\" vào checklist gỡ service (https://learn.microsoft.com/en-us/azure/security/fundamentals/subdomain-takeover).",
        },
        {
          t: "**Dọn dữ liệu và hạ tầng** — giữ bản cần lưu theo retention, rồi xoá compute, bucket, topic, cron job, snapshot.",
          why: "Bản sao và job định kỳ là thứ hay sót nhất vì không nằm trong code của service. Thời hạn giữ dữ liệu cá nhân: xem Privacy Engineering & GDPR.",
        },
        {
          t: "**Thu hồi quyền, dọn catalog** — role, API key, secret, quyền người khác vào dữ liệu cũ; xoá alert, dashboard, mục catalog.",
          why: "Secrets Manager không xoá ngay mà khoá secret trong cửa sổ khôi phục tối thiểu bảy ngày; có thể đặt CloudWatch alarm báo ai còn truy cập (https://docs.aws.amazon.com/secretsmanager/latest/userguide/manage_delete-secret.html). Xem Secrets & Key Management.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Khi kể dự án migration, nói cả lúc gỡ hệ cũ: cách tìm consumer cuối cùng và những gì đã dọn.",
      why: "Nhiều migration dừng ở việc chạy hệ mới; gỡ được hệ cũ mới chứng minh migration xong.",
    },
  ],
  cards: [
    [
      "Vì sao trace không đủ để tìm hết consumer?",
      "Trace thường được sample và consumer async không gọi service, nên cần thêm access log, consumer group và log truy cập cloud.",
    ],
    [
      "Dangling DNS nguy hiểm thế nào?",
      "CNAME còn trỏ vào tài nguyên đã xoá; kẻ tấn công tạo lại tài nguyên cùng tên và nhận traffic của subdomain.",
    ],
    [
      "Header `Sunset` có bảo đảm resource tắt đúng ngày không?",
      "Không. Đó là gợi ý; ngày đã qua nghĩa là resource có thể ngừng phản hồi bất cứ lúc nào.",
    ],
  ],
});
