BK.topic({
  id: "rate-limiting",
  track: "sd",
  section: "sd-core",
  title: "Rate Limiting",
  goal: "Chọn thuật toán, chỗ đặt rate limiter và trả 429 kèm Retry-After đúng cách",
  needs: ["api-design", "lb-gateway-cdn"],
  tldr: {
    t: "Đếm request theo **key** (user, API key, IP, endpoint), phần vượt trả **`429`** kèm `Retry-After`. Bốn thuật toán: fixed window, sliding window log, sliding window counter, token/leaky bucket.",
    why: "Một client lỗi vòng lặp hay retry storm chiếm hết tài nguyên của người khác. RFC 6585 định nghĩa 429 nhưng không quy định cách đếm (https://www.rfc-editor.org/rfc/rfc6585#section-4).",
  },
  story: {
    problem: "API chịu 2.000 request/giây, một script lỗi gọi 5.000/giây làm mọi người chậm và retry dồn thêm.",
    idea: "Đặt hạn mức mỗi key, đếm ở cửa vào trước backend, trả 429 kèm thời gian nên chờ.",
    tradeoff: "Đếm chính xác trên nhiều instance cần Redis dùng chung, thêm round-trip; đếm cục bộ thì hạn mức nhân theo số instance.",
  },
  diagrams: [
    {
      src: "content/svg/rate-limiting-fixed-vs-sliding-window.svg",
      caption: "Fixed window hạn 10 mỗi 10 giây để lọt 20 request trong 2 giây ở ranh giới, còn sliding window counter ước lượng 42 × 0.75 + 18 = 49.5 chỉ bằng hai bộ đếm.",
      source: "https://blog.cloudflare.com/counting-things-a-lot-of-different-things/",
    },
  ],
  table: {
    head: ["Thuật toán", "Trạng thái mỗi key", "Burst", "Dùng khi"],
    rows: [
      {
        cells: ["Fixed window counter", "1 số đếm (`INCR` + `EXPIRE`)", "Lọt tới **2× hạn mức** ở ranh giới", "Hạn mức thô, cần rẻ nhất"],
        why: "Reset cứng đầu cửa sổ: hạn \"10 mỗi 10 giây\" lọt 20 request trong 2 giây (10 ở giây 9, 10 ở giây 11) (https://redis.io/tutorials/howtos/ratelimiting/).",
      },
      {
        cells: ["Sliding window log", "Timestamp **mọi** request (sorted set)", "Không burst ở ranh giới", "Cần chính xác, lưu lượng thấp"],
        why: "`ZREMRANGEBYSCORE` xoá cũ rồi `ZCARD` đếm. Bộ nhớ O(n): 10.000 request/giờ là 10.000 phần tử mỗi key.",
      },
      {
        cells: ["Sliding window counter", "2 số: cửa sổ trước và hiện tại", "Mượt ranh giới, sai số nhỏ", "Mặc định tốt cho API"],
        why: "Cloudflare: hạn mức 50/phút, phút trước 42, 15 giây vào phút này có 18, ước lượng 42 × 0.75 + 18 = 49.5. Sai chỉ 0.003% trên 400 triệu request (https://blog.cloudflare.com/counting-things-a-lot-of-different-things/).",
      },
      {
        cells: ["Token bucket", "2 số: `tokens`, `last_refill`", "Burst tới **dung lượng bucket**", "Chịu burst ngắn, giữ trung bình"],
        why: "Token nạp đều tới tối đa dung lượng, mỗi request lấy một. Envoy dùng token bucket cho local rate limit, mặc định trả 429 (https://www.envoyproxy.io/docs/envoy/latest/configuration/http/http_filters/local_rate_limit_filter).",
      },
      {
        cells: ["Leaky bucket", "Mức nước, hoặc slot trống kế tiếp", "Không burst, ra đều", "Bảo vệ phụ thuộc không chịu burst"],
        why: "**Policing** từ chối khi đầy, **shaping** giữ request chờ lượt. NGINX `limit_req` trì hoãn request vượt tới khi dư quá `burst` thì từ chối (https://nginx.org/en/docs/http/ngx_http_limit_req_module.html).",
      },
    ],
  },
  points: [
    {
      t: "**Key theo nghiệp vụ** — user hoặc API key khi đã xác thực, IP khi ẩn danh, endpoint cho API đắt.",
      why: "API đắt như search, login, OTP; dùng nhiều tầng và thêm trần chung. Chỉ dùng IP thì người sau cùng NAT bị chặn oan; chỉ dùng user thì trang login không được bảo vệ (https://www.rfc-editor.org/rfc/rfc6585#section-4).",
    },
    {
      t: "**Đếm theo chi phí** khi request nặng nhẹ khác nhau: export CSV tính 50 đơn vị, `GET` tính 1.",
      why: "Bản nháp IETF RateLimit cho khai báo đơn vị quota (`qu`) và chi phí (`c`) vì lý do này (https://datatracker.ietf.org/doc/draft-ietf-httpapi-ratelimit-headers/).",
    },
    {
      t: "**Trả `429` kèm `Retry-After`** — giá trị là số giây hoặc HTTP-date; response 429 không được cache.",
      why: "Ví dụ `Retry-After: 6`. Theo RFC 6585 và RFC 9110 (https://www.rfc-editor.org/rfc/rfc9110#section-10.2.3). Thiếu `Retry-After` thì client đoán, đoán sai là retry dồn ngay.",
    },
    {
      t: "**NGINX `limit_req` mặc định trả `503`**, không phải 429. Đặt `limit_req_status 429;`.",
      why: "503 nghĩa là server quá tải, nên client và LB có thể retry chỗ khác hoặc báo động nhầm.",
    },
    {
      t: "**Header hạn mức chưa có chuẩn** — `X-RateLimit-*` chỉ là quy ước; IETF đang soạn `RateLimit` (chưa thành RFC).",
      why: "`X-RateLimit-Limit/Remaining/Reset` là quy ước. IETF soạn `RateLimit-Policy` và `RateLimit` (bản nháp -12, 11/2026). Redis ghi rõ không có chuẩn duy nhất. Phỏng vấn thì nói \"đang được chuẩn hoá\", đừng khẳng định một định dạng.",
    },
    {
      t: "**Limiter ở edge/API Gateway** chặn sớm; limiter trong service giữ hạn mức nghiệp vụ. Envoy đặt được local bucket trước global rate limit (Redis).",
      why: "Local hấp thụ burst nên limiter toàn cục đỡ tải (https://www.envoyproxy.io/docs/envoy/latest/intro/arch_overview/other_features/global_rate_limiting). Local của Envoy áp theo từng process, hạn mức thật nhân theo số proxy.",
    },
    {
      t: "**Client cũng tôn trọng hạn mức** — đọc `Retry-After`, retry có giới hạn với backoff và jitter.",
      why: "Chạy batch thì client tự giãn nhịp. Gửi 10.000 bản ghi vào dịch vụ nhận 2.000 mỗi lần kiểu \"gửi hết, retry phần lỗi\" thì tổng cộng gửi 30.000 (https://learn.microsoft.com/en-us/azure/architecture/patterns/rate-limiting-pattern).",
    },
  ],
  sections: [
    {
      title: "Token bucket và sliding window counter (Python, một process)",
      code: {
        lang: "python",
        lines: [
          "class TokenBucket:",
          "    def __init__(self, capacity, rate):",
          ["        self.capacity, self.rate = capacity, rate", "`capacity` = burst tối đa; `rate` = token nạp mỗi giây = tốc độ trung bình."],
          "        self.tokens, self.last = capacity, 0.0",
          "",
          "    def allow(self, now):",
          ["        self.tokens = min(self.capacity, self.tokens + (now - self.last) * self.rate)", "Nạp \"lười\": không cần timer, chỉ tính token theo thời gian đã trôi khi có request."],
          "        self.last = now",
          "        if self.tokens >= 1:",
          "            self.tokens -= 1",
          "            return True, 0.0",
          ["        return False, (1 - self.tokens) / self.rate", "Số giây tới khi đủ 1 token: chính là giá trị cho `Retry-After` (làm tròn lên)."],
          "",
          "class SlidingWindowCounter:",
          "    def __init__(self, limit, window):",
          "        self.limit, self.window = limit, window",
          "        self.counts = {}",
          "",
          "    def allow(self, now):",
          "        cur = int(now // self.window)",
          "        elapsed = (now % self.window) / self.window",
          ["        est = self.counts.get(cur - 1, 0) * (1 - elapsed) + self.counts.get(cur, 0)", "Cửa sổ trước được tính theo phần còn nằm trong cửa sổ trượt."],
          "        if est >= self.limit:",
          ["            return False", "Bị chặn thì không tăng số đếm, để request bị từ chối không làm hạn mức tệ thêm."],
          "        self.counts[cur] = self.counts.get(cur, 0) + 1",
          "        return True",
          "",
          "tb = TokenBucket(capacity=10, rate=1)",
          "burst = [tb.allow(0.0)[0] for _ in range(12)]",
          ["print(burst.count(True))", "10: bucket đầy cho qua đúng 10 request liền, 2 request sau bị chặn."],
          ["print(tb.allow(0.5))", "(False, 0.5): mới nạp được nửa token, còn chờ 0.5 giây."],
          "print(tb.allow(1.0))",
          "",
          "sw = SlidingWindowCounter(limit=50, window=60)",
          ["sw.counts = {0: 42, 1: 18}", "Ví dụ của Cloudflare: phút trước 42, phút này 18."],
          ["print(sw.allow(75.0))", "15 giây vào phút thứ hai: 42 × 0.75 + 18 = 49.5 < 50 → True."],
          ["print(sw.allow(75.0))", "42 × 0.75 + 19 = 50.5 → False."],
        ],
      },
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "Đếm cục bộ ở mỗi instance rồi tưởng hạn mức là toàn cục.",
          why: "Round-robin qua 20 instance là 20 lần hạn mức. Dùng trạng thái chung, hoặc chia hạn mức cho số instance.",
        },
        {
          t: "Đọc rồi ghi số đếm bằng hai lệnh Redis riêng (`GET` rồi `SET`).",
          why: "Hai gateway cùng thấy còn 1 và cùng cho qua. Gói vào Lua script vì Redis chạy script nguyên tử (https://redis.io/tutorials/howtos/ratelimiting/).",
        },
        "Chỉ giới hạn theo IP với API đã đăng nhập: chặn nhầm cả NAT, kẻ nhiều IP vẫn vượt. Đếm theo user hoặc API key.",
        {
          t: "Trả 429 không có `Retry-After`, hoặc `Retry-After` cố định không theo thuật toán.",
          why: "Token bucket tính được chính xác thời gian tới token kế tiếp, fixed window tính được thời gian tới cửa sổ sau.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"chọn thuật toán nào\" thì so theo ba trục: **bộ nhớ mỗi key**, độ chính xác ở ranh giới, có cho burst không.",
    "Đề rate limiter phân tán: nói state ở đâu, cập nhật atomic, Redis lỗi thì fail-open hay fail-closed.",
  ],
  cards: [
    [
      "Fixed window cho lọt bao nhiêu trong trường hợp xấu nhất?",
      "Gần 2× hạn mức: đủ hạn mức ở cuối cửa sổ này và đủ ở đầu cửa sổ sau.",
    ],
    [
      "Token bucket khác leaky bucket ở đâu?",
      "Token bucket cho burst bằng token đã tích. Leaky bucket ra đều: policing từ chối phần vượt, shaping giữ lại chờ lượt.",
    ],
    [
      "Limit theo user trên 20 gateway thì đếm ở đâu?",
      "Ở Redis dùng chung với Lua script atomic, có thể kèm local bucket phía trước. Đếm cục bộ thì user được 20 lần hạn mức.",
    ],
  ],
  related: ["retry-storm"],
});
