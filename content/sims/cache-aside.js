BK.sim({
  id: "cache-aside",
  title: "Cache-aside: miss, hit, invalidate",
  topics: ["caching", "dist-cache", "pattern-scaling-reads"],
  scenario: "User mở trang profile nhiều lần rồi đổi tên: theo dõi lúc nào request chạm DB.",
  context: "Cache-aside đặt logic cache trong app: app hỏi Redis, miss thì đọc PostgreSQL rồi tự ghi lại cache. Theo dõi trạng thái dưới Redis và request nào có mũi tên chạm PostgreSQL, đó là request đắt.",
  nodes: [
    { id: "client", x: 90, y: 150, label: "Client" },
    { id: "app", x: 310, y: 150, label: "App Server" },
    { id: "cache", x: 580, y: 65, label: "Redis Cache", s: "trống" },
    { id: "db", x: 580, y: 225, label: "PostgreSQL", s: "users: 1M rows" },
  ],
  steps: [
    {
      note: "User mở profile `GET /users/42`, app hỏi cache trước.",
      msgs: [["client", "app", "GET /users/42"], ["app", "cache", "GET user:42"]],
      detail: "Một round-trip Redis trong mạng nội bộ tốn khoảng 0.5–1ms. Key theo quy ước `<entity>:<id>` để mọi request đọc cùng user trúng cùng một key.",
    },
    {
      note: "Cache **MISS**, app tự đọc DB.",
      msgs: [["cache", "app", "MISS", "err"], ["app", "db", "SELECT … id=42"]],
      bad: ["cache"],
      detail: "Redis trả `nil` và không tự đi lấy dữ liệu (khác read-through), nên app tự query PostgreSQL. Miss là bình thường ở lần đọc đầu hoặc sau khi key hết TTL, chỉ là đường chậm.",
    },
    {
      note: "App ghi row từ DB vào cache kèm **TTL** để lần sau khỏi chạm DB.",
      msgs: [["db", "app", "row 42", "ok"], ["app", "cache", "SET user:42 EX 300", "ok"]],
      set: { cache: "user:42 ✓ TTL 300s" },
      detail: "`SET user:42 <json> EX 300` để Redis tự xoá key sau 5 phút (https://redis.io/docs/latest/commands/set/). TTL là lưới an toàn: code quên xoá cache thì dữ liệu cũ cũng chỉ sống tối đa 5 phút.",
    },
    {
      note: "Trả về client: request đầu mất ~25ms vì tốn một round-trip DB.",
      msgs: [["app", "client", "200 · 25ms", "ok"]],
      detail: "Phần lớn 25ms nằm ở query DB. Mọi request sau trong 300 giây không phải trả giá này nữa.",
    },
    {
      note: "Request thứ hai trong TTL: cache **HIT**, DB không bị chạm.",
      msgs: [
        ["client", "app", "GET /users/42"],
        ["app", "cache", "GET user:42"],
        ["cache", "app", "HIT", "ok"],
        ["app", "client", "200 · 2ms", "ok"],
      ],
      good: ["cache"],
      detail: "Hit tổng ~2ms, nhanh hơn ~12 lần, và không chạm PostgreSQL. Profile được đọc 1000 lần trong 5 phút thì DB chỉ chịu 1 query.",
    },
    {
      note: "User đổi tên: app **UPDATE DB rồi DEL key**, lần đọc tới miss và nạp bản mới.",
      msgs: [
        ["client", "app", "PATCH name"],
        ["app", "db", "UPDATE users"],
        ["app", "cache", "DEL user:42", "warn"],
      ],
      set: { cache: "trống", db: "name mới ✓" },
      lesson: "Đọc cache, miss thì đọc DB rồi ghi cache với TTL; ghi DB xong thì xoá cache, TTL là chốt chặn cuối cho dữ liệu cũ.",
      detail: "Xoá chứ không `SET` vì hai request ghi đồng thời có thể ghi cache ngược thứ tự commit, để tên sai tới hết TTL. Vẫn còn race nhỏ (đọc bản cũ trước UPDATE, `SET` sau DEL), nên cần TTL hoặc delayed double delete sau vài trăm ms.",
    },
  ],
});
