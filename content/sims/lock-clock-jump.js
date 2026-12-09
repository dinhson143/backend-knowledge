BK.sim({
  id: "lock-clock-jump",
  title: "Lock hết hạn sớm vì đồng hồ nhảy",
  topics: ["dist-lock", "time-ordering"],
  scenario: "Redlock trên 5 node Redis, TTL 30s; đồng hồ của một node nhảy tới trước nên node đó xoá lock sớm.",
  context: "Client A và B dùng **Redlock**: lock chỉ hợp lệ khi lấy được đa số (3/5) node Redis, mỗi key có **TTL 30s**. Theo dõi dòng trạng thái dưới mỗi node: ai đang giữ key ở node đó.",
  h: 260,
  nodes: [
    { id: "A", x: 160, y: 50, label: "Client A" },
    { id: "B", x: 640, y: 50, label: "Client B" },
    { id: "R1", x: 90, y: 170, w: 120, label: "Redis R1", s: "trống" },
    { id: "R2", x: 245, y: 170, w: 120, label: "Redis R2", s: "trống" },
    { id: "R3", x: 400, y: 170, w: 120, label: "Redis R3", s: "trống" },
    { id: "R4", x: 555, y: 170, w: 120, label: "Redis R4", s: "trống" },
    { id: "R5", x: 710, y: 170, w: 120, label: "Redis R5", s: "trống" },
  ],
  variants: [
    {
      name: "Đồng hồ R3 nhảy tới",
      steps: [
        {
          note: "A lấy lock trên R1, R2, R3; R4 và R5 không tới được vì mạng.",
          msgs: [
            { par: [["A", "R1", "SET NX PX 30000"], ["A", "R2", "SET NX PX 30000"], ["A", "R3", "SET NX PX 30000"]] },
            { par: [["R1", "A", "OK", "ok"], ["R2", "A", "OK", "ok"], ["R3", "A", "OK", "ok"]] },
          ],
          set: { R1: "A · TTL 30s", R2: "A · TTL 30s", R3: "A · TTL 30s", R4: "A không tới được", R5: "A không tới được" },
          detail: "Redlock gửi `SET lock <giá trị ngẫu nhiên> NX PX 30000` song song tới cả 5 node. 3 node trả `OK`, đủ đa số N/2+1 = 3. Kịch bản này lấy từ phân tích của Kleppmann (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html).",
        },
        {
          note: "A có đa số 3/5 nên tin mình **giữ lock** khoảng 30s.",
          set: { A: "giữ lock · còn ~30s" },
          good: ["A"],
          detail: "Client đo thời gian từ lúc bắt đầu tới khi đủ đa số; validity = TTL trừ thời gian đã tốn, trừ thêm vài ms bù clock drift. Thuật toán giả định đồng hồ mọi process chạy **gần cùng tốc độ**, sai số nhỏ so với TTL (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/).",
        },
        {
          note: "Đồng hồ hệ thống của R3 **nhảy tới 40s** (NTP chỉnh giờ hoặc admin đổi giờ tay).",
          set: { R3: "giờ +40s" },
          bad: ["R3"],
          detail: "Đồng hồ hệ thống có thể nhảy tới hoặc lùi vài phút: NTP step khi lệch server NTP quá nhiều, hoặc admin chỉnh giờ tay (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html). Giả định \"đồng hồ chạy cùng tốc độ\" của Redlock bị phá ở đây.",
        },
        {
          note: "R3 thấy key đã quá hạn nên **xoá lock của A**, sớm hơn 30s.",
          set: { R3: "trống (hết hạn sớm)" },
          bad: ["R3"],
          detail: "Redis lưu hạn của key dưới dạng **Unix timestamp tuyệt đối** (ms), và instance đang chạy luôn so với đồng hồ máy: đặt TTL 1000s rồi chỉnh giờ máy tới 2000s thì key hết hạn ngay (https://redis.io/docs/latest/commands/expire/). Redis không dùng monotonic clock cho TTL (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/).",
        },
        {
          note: "B lấy lock trên R3, R4, R5 và cũng được **đa số 3/5**.",
          msgs: [
            { par: [["B", "R3", "SET NX PX 30000"], ["B", "R4", "SET NX PX 30000"], ["B", "R5", "SET NX PX 30000"]] },
            { par: [["R3", "B", "OK", "ok"], ["R4", "B", "OK", "ok"], ["R5", "B", "OK", "ok"]] },
          ],
          set: { R3: "B · TTL 30s", R4: "B · TTL 30s", R5: "B · TTL 30s", B: "giữ lock · còn ~30s" },
          detail: "R1 và R2 vẫn giữ key của A nên `SET NX` của B ở đó thất bại, nhưng R3, R4, R5 đủ đa số. Mỗi node làm đúng phần của mình; lỗi nằm ở chỗ R3 vừa thuộc đa số của A vừa thuộc đa số của B.",
        },
        {
          note: "A và B **cùng tin** mình giữ lock.",
          set: { A: "tưởng còn lock", B: "tưởng còn lock" },
          bad: ["A", "B"],
          lesson: "Redlock dựa vào đồng hồ: một node nhảy giờ là đủ để hai client cùng giữ lock.",
          detail: "Hai client cùng vào critical section, ghi chồng lên nhau. Kleppmann kết luận Redlock giả định nguy hiểm về thời gian và đồng hồ, vi phạm an toàn khi giả định đó sai, và khuyên dùng fencing token cho mọi truy cập tài nguyên (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html).",
        },
      ],
    },
    {
      name: "Giữ đồng hồ không nhảy",
      steps: [
        {
          note: "A lấy lock trên R1, R2, R3; R4 và R5 không tới được vì mạng.",
          msgs: [
            { par: [["A", "R1", "SET NX PX 30000"], ["A", "R2", "SET NX PX 30000"], ["A", "R3", "SET NX PX 30000"]] },
            { par: [["R1", "A", "OK", "ok"], ["R2", "A", "OK", "ok"], ["R3", "A", "OK", "ok"]] },
          ],
          set: { R1: "A · TTL 30s", R2: "A · TTL 30s", R3: "A · TTL 30s", R4: "A không tới được", R5: "A không tới được" },
          detail: "Giống hệt variant trước: 3/5 node trả `OK`, đủ đa số.",
        },
        {
          note: "A có đa số 3/5 nên giữ lock khoảng 30s.",
          set: { A: "giữ lock · còn ~30s" },
          good: ["A"],
          detail: "Validity = TTL trừ thời gian lấy lock, trừ vài ms bù clock drift (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/).",
        },
        {
          note: "Đồng hồ R3 **không nhảy**: NTP cấu hình đúng, admin không được đổi giờ tay.",
          set: { R3: "A · giờ ổn định" },
          good: ["R3"],
          detail: "Redis docs nêu cách giảm rủi ro: không cho admin tự đặt giờ server và cấu hình NTP đúng (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/). Đồng hồ có thể lệch vài ms, nằm trong phần bù drift, nên key ở R3 sống đủ 30s.",
        },
        {
          note: "B chỉ lấy được R4, R5 vì R3 vẫn còn key của A: **2/5, không đủ đa số**.",
          msgs: [
            { par: [["B", "R3", "SET NX PX 30000"], ["B", "R4", "SET NX PX 30000"], ["B", "R5", "SET NX PX 30000"]] },
            { par: [["R3", "B", "nil (đã có key)", "err"], ["R4", "B", "OK", "ok"], ["R5", "B", "OK", "ok"]] },
          ],
          set: { R4: "B · TTL 30s", R5: "B · TTL 30s", B: "chỉ 2/5" },
          good: ["R3"],
          detail: "`SET NX` thất bại khi key đã có. Trong lúc đa số key của A còn sống, không client nào lấy được N/2+1 node.",
        },
        {
          note: "B **thả** R4, R5 và thử lại sau một khoảng ngẫu nhiên.",
          msgs: [{ par: [["B", "R4", "unlock"], ["B", "R5", "unlock"]] }],
          set: { R4: "trống", R5: "trống", B: "chờ rồi thử lại" },
          good: ["A", "B"],
          lesson: "Giữ đồng hồ không nhảy chỉ giảm rủi ro; dữ liệu cần đúng vẫn phải có fencing token.",
          detail: "Không đủ đa số thì client mở khoá mọi node rồi thử lại sau một độ trễ ngẫu nhiên (https://redis.io/docs/latest/develop/clients/patterns/distributed-locks/). Nhưng Redis docs vẫn nói dù đã chặn đổi giờ tay và cấu hình NTP đúng, sự cố này vẫn có thể xảy ra; với nhu cầu đúng đắn, docs khuyên dùng fencing token.",
        },
      ],
    },
  ],
});
