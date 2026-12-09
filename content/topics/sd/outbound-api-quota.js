BK.topic({
  id: "outbound-api-quota",
  track: "sd",
  section: "sd-patterns",
  title: "Outbound Throttling cho API Ngoài",
  goal: "Gọi API bên thứ ba có quota từ nhiều instance mà không bị 429 dồn dập hay bị khoá key",
  needs: ["rate-limiting", "resilience"],
  tldr: {
    t: "Quota của API ngoài tính theo **API key**, không theo instance. Mọi instance xin token từ **một bucket dùng chung**, chờ thay vì gửi bừa; gặp 429 thì **cả fleet dừng** tới `Retry-After`.",
    why: "Mỗi instance tự đếm thì hạn mức thật nhân theo số instance, và instance chưa thấy 429 vẫn gửi tiếp. GitHub cảnh báo gửi tiếp khi đang bị rate limit có thể khiến integration bị cấm (https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api).",
  },
  story: {
    problem: "Mười worker cùng gọi một API giới hạn 100 request mỗi phút; mỗi worker tự nghĩ còn quota, 429 dồn dập rồi key bị khoá.",
    idea: "Đặt quota vào một chỗ chung: worker xin token trước khi gọi, và một 429 bất kỳ dừng cả nhóm.",
    tradeoff: "Mỗi lời gọi thêm một round-trip tới kho chung; kho chung chết thì phải chọn dừng hẳn hay chạy hạn mức cục bộ.",
  },
  diagrams: [
    {
      src: "content/svg/outbound-api-quota-shared-bucket.svg",
      caption: "Mười worker cùng một API key xin token ở Redis dùng chung trước khi gọi provider; một 429 đặt `paused_until` để cả fleet dừng, khớp sáu bước của mục bucket dùng chung.",
      source: "https://www.rfc-editor.org/rfc/rfc6585#section-4",
    },
  ],
  sections: [
    {
      title: "Đọc tín hiệu của provider",
      intro: "Provider báo quota qua status và header. Mỗi tín hiệu đòi một phản ứng khác nhau.",
      table: {
        head: ["Tín hiệu", "Nghĩa", "Phản ứng"],
        rows: [
          {
            cells: ["`429` kèm `Retry-After`", "Provider nói rõ bao lâu nữa mới được gửi.", "Cả fleet dừng đúng khoảng đó rồi mới gửi lại."],
            why: "`Retry-After` là số giây hoặc một HTTP-date (https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3). GitHub yêu cầu không retry trước số giây trong header này.",
          },
          {
            cells: ["Header còn lại bằng 0", "Quota của cửa sổ hiện tại đã hết.", "Chờ tới thời điểm reset mà header báo."],
            why: "GitHub trả `x-ratelimit-remaining: 0` và `x-ratelimit-reset` là epoch giây UTC; không được retry trước thời điểm đó. Tên header khác nhau giữa provider, nên đọc tài liệu của từng bên.",
          },
          {
            cells: ["`429` hoặc `403` không có header", "Bị rate limit nhưng provider không nói chờ bao lâu.", "Chờ một khoảng an toàn, rồi backoff tăng dần."],
            why: "GitHub dặn chờ ít nhất một phút khi không có header, rồi tăng thời gian chờ theo cấp số nhân và báo lỗi sau một số lần thử. Một số provider trả `403` cho quota, nên đừng coi mọi `403` là lỗi quyền.",
          },
          {
            cells: ["Lỗi quota ngày hoặc tháng", "Hạn mức dài hạn đã hết, retry vô ích.", "Dừng job, báo động, chờ chu kỳ mới."],
            why: "Retry với backoff chỉ có ích khi quota hồi trong vài giây hoặc vài phút. Quota ngày hết thì retry chỉ tốn request và log.",
          },
        ],
      },
    },
    {
      title: "Một lời gọi qua bucket dùng chung",
      intro: "Sáu bước trong client wrapper. Bucket và cờ tạm dừng nằm ở kho chung như Redis, nên mọi instance thấy cùng một trạng thái.",
      flow: true,
      points: [
        {
          t: "**Kiểm cờ tạm dừng** — key `paused_until` còn hạn thì chờ, không gửi.",
          why: "Cờ này do instance đầu tiên gặp 429 đặt. Không có nó thì mỗi instance phải tự ăn một 429 mới biết cần dừng.",
        },
        {
          t: "**Xin token** — script nạp và trừ token nguyên tử, thiếu thì trả số giây phải chờ.",
          why: "Redis chạy cả Lua script như một khối nguyên tử, chặn mọi lệnh khác trong lúc chạy (https://redis.io/docs/latest/develop/programmability/eval-intro/). Hai instance đọc rồi trừ bằng hai lệnh rời sẽ cùng thấy còn một token. Thuật toán bucket: xem Rate Limiting.",
        },
        {
          t: "**Chờ hoặc từ bỏ** — job nền ngủ đủ thời gian; request của người dùng quá hạn chờ thì báo lỗi sớm.",
          why: "Khác với rate limiter phía server, client throttle thường chờ chứ không từ chối, vì việc vẫn phải làm. Nhưng request đồng bộ có deadline, chờ quá deadline thì trả lỗi rõ còn hơn treo.",
        },
        {
          t: "**Gọi provider** — có timeout, và idempotency key nếu API hỗ trợ.",
          why: "Timeout khi provider đã nhận request có thể khiến lần retry tạo thao tác thứ hai. Xem Idempotency.",
        },
        {
          t: "**Gặp 429 thì dừng cả fleet** — đặt `paused_until` theo `Retry-After` và xoá token còn lại.",
          why: "Lấy giá trị lớn nhất khi nhiều instance cùng đặt, để một 429 muộn với thời gian ngắn hơn không mở cửa sớm.",
        },
        {
          t: "**Đồng bộ theo header** — hạ số token về mức provider báo còn lại.",
          why: "Bucket của bạn chỉ là ước lượng. Key có thể đang được tool khác dùng chung, nên header của provider mới là số thật.",
        },
      ],
    },
    {
      title: "Bucket dùng chung có cờ tạm dừng (Python)",
      intro: "Dict `shared` đóng vai Redis; bản thật đặt thân `acquire` vào một Lua script. Thời gian truyền vào để chạy lại được.",
      code: {
        lang: "python",
        lines: [
          "class SharedQuota:",
          "    def __init__(self, store, rate, capacity):",
          "        self.s, self.rate, self.capacity = store, rate, capacity",
          ["        self.s.setdefault(\"tokens\", capacity)", "Mọi instance trỏ vào cùng `store`, nên chỉ instance đầu tiên khởi tạo."],
          "        self.s.setdefault(\"last\", 0.0)",
          "        self.s.setdefault(\"paused_until\", 0.0)",
          "",
          "    def acquire(self, now):",
          "        if now < self.s[\"paused_until\"]:",
          ["            return self.s[\"paused_until\"] - now", "Đang tạm dừng: trả số giây còn phải chờ."],
          "        elapsed = now - self.s[\"last\"]",
          "        self.s[\"tokens\"] = min(self.capacity, self.s[\"tokens\"] + elapsed * self.rate)",
          "        self.s[\"last\"] = now",
          "        if self.s[\"tokens\"] >= 1:",
          "            self.s[\"tokens\"] -= 1",
          ["            return 0.0", "0 nghĩa là gửi ngay."],
          "        return (1 - self.s[\"tokens\"]) / self.rate",
          "",
          "    def on_429(self, now, retry_after):",
          ["        self.s[\"paused_until\"] = max(self.s[\"paused_until\"], now + retry_after)", "Giữ hạn muộn nhất."],
          "        self.s[\"tokens\"] = 0",
          ["        self.s[\"last\"] = self.s[\"paused_until\"]", "Hết dừng thì bucket nạp lại từ rỗng, không xả burst ngay."],
          "",
          "shared = {}",
          "a = SharedQuota(shared, rate=2, capacity=2)",
          "b = SharedQuota(shared, rate=2, capacity=2)",
          ["print(a.acquire(0.0), b.acquire(0.0), a.acquire(0.0))", "0.0 0.0 0.5: hai instance chia chung 2 token."],
          "b.on_429(0.1, retry_after=5)",
          ["print(a.acquire(1.0))", "4.1: `a` chưa từng thấy 429 nhưng vẫn dừng."],
          ["print(b.acquire(5.1), b.acquire(5.6))", "0.5 0.0: sau khi dừng, token nạp lại từ đầu."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Retry quota SDK là cục bộ** — mỗi SDK client có ngân sách riêng, không chia sẻ giữa process.",
      why: "AWS SDK ghi rõ token budget của retry thường gắn với một SDK client, không chia sẻ giữa process hay host (https://docs.aws.amazon.com/sdkref/latest/guide/feature-retry-behavior.html). Với boto3, hành vi retry mới này thành mặc định từ botocore 1.44.0 (10/11/2026); bản cũ hơn phải đặt `AWS_NEW_RETRIES_2026=true` (https://github.com/boto/boto3/discussions/4789). SDK khác xem tracking issue trên trang AWS. Retry budget cục bộ vẫn cần, nhưng không thay được bucket dùng chung. Xem Timeout, Retry & Circuit Breaker.",
    },
    {
      t: "**Adaptive mode của AWS SDK** — chỉ hợp khi client gọi một tài nguyên, vì nó làm chậm mọi request của client.",
      why: "Adaptive mode thêm rate limiter phía client, có thể hoãn cả request đầu tiên khi thấy throttling. Client gọi nhiều tài nguyên hoặc phục vụ nhiều tenant thì bị throttle ở một chỗ cũng chậm ở mọi chỗ, nên AWS không khuyên dùng làm mặc định.",
    },
    {
      t: "**Giới hạn cả số request đang chạy**, không chỉ số request mỗi giây.",
      why: "GitHub cho tối đa 100 request đồng thời, dùng chung giữa REST và GraphQL. Một worker pool có kích thước cố định đọc từ queue là cách đơn giản nhất để giữ trần này.",
    },
    {
      t: "**Chia quota theo mức ưu tiên** — giữ phần cho request người dùng, job nền chỉ dùng phần còn lại.",
      why: "Một job đồng bộ dữ liệu lớn có thể tiêu hết quota của key trong vài phút. Hai bucket, hoặc một bucket có ngưỡng dự trữ cho job nền, giữ cho thao tác người dùng vẫn chạy.",
    },
    {
      t: "**Đặt hạn mức thấp hơn quota provider công bố** khi key được dùng chung với tool khác.",
      why: "Đây là khuyến nghị thực hành, không phải số của provider. Bucket chỉ đếm request đi qua nó; request từ script, môi trường khác hay dashboard cũng trừ vào cùng quota.",
    },
    {
      t: "**Kho chung chết thì chọn trước**: dừng gọi, hoặc chạy với hạn mức cục bộ bằng quota chia số instance.",
      why: "Chia quota cho số instance chỉ đúng khi số instance cố định và tải rải đều. Autoscale thêm instance thì hạn mức tổng vượt quota, nên cần chặn thêm bằng backoff khi gặp 429.",
    },
  ],
  tips: [
    "Đề có gọi API ngoài có quota thì vẽ một client wrapper dùng chung: bucket chung, cờ tạm dừng, queue cho việc nền.",
    "Phân biệt hai phía: Rate Limiting bảo vệ API của bạn; outbound throttling giữ bạn trong quota của người khác.",
  ],
  cards: [
    [
      "Mười instance, mỗi instance tự giới hạn 100 request mỗi phút cho API quota 100. Sai ở đâu?",
      "Tổng tải lên tới 1.000 mỗi phút. Quota thuộc API key, nên phải đếm ở một bucket dùng chung.",
    ],
    [
      "Một instance nhận 429 kèm `Retry-After: 30`. Các instance khác nên làm gì?",
      "Dừng cùng lúc tới hết 30 giây, nhờ cờ `paused_until` ở kho chung, thay vì mỗi instance tự ăn một 429.",
    ],
    [
      "Vì sao client throttle thường chờ thay vì từ chối như rate limiter phía server?",
      "Việc vẫn phải làm, chỉ cần dời lại. Riêng request có deadline thì chờ quá hạn phải trả lỗi.",
    ],
  ],
  related: ["token-bucket", "retry-storm"],
});
