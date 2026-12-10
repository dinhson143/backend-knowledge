BK.sim({
  id: "stampede",
  title: "Cache stampede và single flight",
  topics: ["caching", "cache-warming-refresh", "async-sync-primitives"],
  scenario: "Key `feed:hot` đang phục vụ 50k req/s thì hết TTL; DB sẽ ra sao?",
  context: "Hot key hết hạn làm hàng loạt request cùng miss và cùng rebuild từ DB, gọi là **cache stampede**. Theo dõi CPU dưới Database và số request chờ dưới App Servers; variant 2 dùng **single flight** gom các miss thành một query.",
  nodes: [
    { id: "clients", x: 90, y: 150, label: "1,000 clients" },
    { id: "app", x: 320, y: 150, label: "App Servers" },
    { id: "cache", x: 590, y: 65, label: "Cache", s: "feed:hot ✓" },
    { id: "db", x: 590, y: 225, label: "Database", s: "CPU 20%" },
  ],
  variants: [
    {
      name: "Không bảo vệ",
      steps: [
        {
          note: "Bình thường: mọi request đọc từ cache.",
          msgs: [["clients", "app", "GET /feed"], ["app", "cache", "GET feed:hot"], ["cache", "app", "HIT", "ok"]],
          detail: "Cache phục vụ 50k req/s, mỗi lần đọc chỉ mất vài trăm micro-giây, nên DB chỉ ở CPU 20%. DB **không được tính cỡ** cho tải đọc thật mà dựa hoàn toàn vào cache.",
        },
        {
          note: "TTL hết hạn đúng giờ cao điểm.",
          set: { cache: "feed:hot ✗ expired" },
          bad: ["cache"],
          detail: "Hết hạn là đúng thiết kế, không có lỗi. Nguy hiểm ở chỗ key biến mất **tức thì** khi lưu lượng vẫn 50k req/s.",
        },
        {
          note: "1,000 request cùng MISS một lúc.",
          msgs: [
            ["clients", "app", "GET ×1000"],
            ["app", "cache", "GET ×1000"],
            ["cache", "app", "MISS ×1000", "err"],
          ],
          detail: "Các miss xảy ra trong vài chục ms sau khi key hết hạn. Mỗi request tự đọc DB theo cache-aside, không biết request khác cũng đang làm y hệt.",
        },
        {
          note: "Tất cả cùng query DB để rebuild, gọi là **thundering herd**.",
          msgs: [
            {
              par: [
                ["app", "db", "SELECT", "err"],
                ["app", "db", "SELECT", "err"],
                ["app", "db", "SELECT ×1000", "err"],
              ],
            },
          ],
          set: { db: "CPU 100% 🔥" },
          bad: ["db"],
          lesson: "Một hot key hết hạn giữa giờ cao điểm làm mọi request cùng rebuild từ DB, và DB chỉ được tính cỡ cho phần tải lọt qua cache sẽ quá tải.",
          detail: "1,000 query nặng giống hệt nhau làm DB lên **CPU 100%**, pool cạn, latency từ ms lên giây, và request mới tiếp tục miss dồn thêm query. DB sập kéo theo **mọi tính năng** dùng chung DB, trong khi chỉ cần một query.",
        },
      ],
    },
    {
      name: "Single flight + jitter",
      steps: [
        {
          note: "Bình thường: mọi request đọc từ cache.",
          msgs: [["clients", "app", "GET /feed"], ["app", "cache", "GET feed:hot"], ["cache", "app", "HIT", "ok"]],
          detail: "Giống variant trước: mọi request hit cache, DB ở CPU 20%.",
        },
        {
          note: "TTL hết hạn đúng giờ cao điểm.",
          set: { cache: "feed:hot ✗ expired" },
          bad: ["cache"],
          detail: "Single flight không ngăn key hết hạn, chỉ đổi cách app phản ứng với miss.",
        },
        {
          note: "**Single flight**: 1,000 request MISS nhưng chỉ leader rebuild, 999 request còn lại chờ kết quả.",
          msgs: [["clients", "app", "GET ×1000"], ["cache", "app", "MISS", "err"]],
          set: { app: "1 leader · 999 chờ" },
          detail: "Request đầu giữ một promise trong map theo key (như `singleflight` của Go), 999 request sau chỉ chờ promise đó. Map nằm trong từng process, muốn một leader cho cả cluster thì dùng lock phân tán `SET lock:feed:hot NX EX 5`.",
        },
        {
          note: "Chỉ **1 query mỗi app server** xuống DB (đúng 1 nếu dùng lock phân tán).",
          msgs: [["app", "db", "SELECT (×1)"], ["db", "app", "rows", "ok"]],
          set: { db: "CPU 22% ✓" },
          good: ["db"],
          detail: "CPU DB chỉ nhích lên 22%. Cái giá: 999 request chờ thêm một query (ví dụ 50–200ms), nên cần timeout để leader treo không kẹt follower mãi.",
        },
        {
          note: "Leader ghi lại cache với TTL có **jitter** rồi trả kết quả cho cả 1,000 request.",
          msgs: [["app", "cache", "SET EX 60±10s", "ok"], ["app", "clients", "200 ×1000", "ok"]],
          set: { cache: "feed:hot ✓", app: "đã trả 1000" },
          lesson: "Gom các miss cùng key thành một query (single flight, còn gọi là request coalescing) và cộng jitter vào TTL thì hot key hết hạn chỉ tạo một query xuống DB.",
          detail: "Jitter (ngẫu nhiên 50–70s) giữ các key nạp cùng lúc không cùng hết hạn lần sau. Với một hot key, tốt hơn nữa là **refresh sớm** hoặc **stale-while-revalidate** để không ai phải chờ.",
        },
      ],
    },
  ],
});
