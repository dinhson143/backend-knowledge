BK.sim({
  id: "cache-write",
  title: "3 chiến lược ghi cache",
  topics: ["caching", "dist-cache"],
  scenario: "Admin đổi giá sản phẩm từ 80 thành 99; so sánh latency và rủi ro của từng chiến lược.",
  context: "Ba variant khác nhau ở chỗ lần ghi đi vào đâu trước và app trả `200` **khi nào**. Theo dõi trạng thái dưới Cache và Database xem lúc nào lệch và bên nào sai, cùng latency trên mũi tên trả về (30ms và 2ms).",
  nodes: [
    { id: "client", x: 90, y: 150, label: "Admin" },
    { id: "app", x: 300, y: 150, label: "App Server" },
    { id: "cache", x: 570, y: 65, label: "Cache", s: "price=80" },
    { id: "db", x: 570, y: 225, label: "Database", s: "price=80" },
  ],
  variants: [
    {
      name: "Write-Through",
      steps: [
        {
          note: "Admin gửi giá mới.",
          msgs: [["client", "app", "PUT price=99"]],
          detail: "Cache và DB vẫn `price=80`; chiến lược ghi quyết định thứ tự bước tiếp theo.",
        },
        {
          note: "App ghi vào cache, cache ghi **đồng bộ** xuống DB.",
          msgs: [["app", "cache", "SET price=99"], ["cache", "db", "write price=99"]],
          set: { cache: "price=99", db: "price=99" },
          detail: "Lớp cache ghi DB trước rồi mới cập nhật bản của nó, nên DB lỗi thì cache không giữ giá trị chưa lưu; DAX làm theo thứ tự này (https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html). Với Redis thường, chính app ghi DB rồi ghi cache liên tiếp.",
        },
        {
          note: "App chỉ trả lời khi DB đã xác nhận: dữ liệu nhất quán, đổi lại ghi chậm hơn.",
          msgs: [["db", "cache", "ack", "ok"], ["cache", "app", "ack", "ok"], ["app", "client", "200 · 30ms", "ok"]],
          good: ["cache", "db"],
          lesson: "Write-Through giữ cache luôn khớp DB, đổi lại latency ghi bằng cache cộng DB.",
          detail: "Admin nhận `200` sau ~30ms, lúc cả cache và DB đều có 99. Ghi DB lỗi thì phải báo lỗi và gỡ khỏi cache; ngoài ra dữ liệu ít ai đọc cũng chiếm RAM cache.",
        },
      ],
    },
    {
      name: "Write-Around",
      steps: [
        {
          note: "Admin gửi giá mới.",
          msgs: [["client", "app", "PUT price=99"]],
          detail: "Cache và DB vẫn cùng giữ 80.",
        },
        {
          note: "Ghi thẳng DB, bỏ qua cache.",
          msgs: [["app", "db", "UPDATE price=99"]],
          set: { db: "price=99" },
          detail: "DB là 99 nhưng cache vẫn 80, và **cache là bên sai**. Dừng ở đây thì khách đọc giá 80 tới khi key hết TTL.",
        },
        {
          note: "Cache còn giá cũ nên phải **DEL** key (hoặc chờ TTL ngắn hết hạn).",
          msgs: [["app", "cache", "DEL price", "warn"], ["app", "client", "200 · ~25ms", "ok"]],
          set: { cache: "(trống)" },
          detail: "Không chủ động xoá thì chỉ còn TTL ngắn và chấp nhận giá cũ tới khi hết hạn. Latency ghi bằng ghi DB cộng một lệnh `DEL` rẻ.",
        },
        {
          note: "Lần đọc tới MISS và nạp giá 99 từ DB.",
          msgs: [
            ["client", "app", "GET price"],
            ["app", "cache", "GET"],
            ["cache", "app", "MISS", "err"],
            ["app", "db", "SELECT"],
            ["db", "app", "99", "ok"],
            ["app", "cache", "SET 99", "ok"],
          ],
          set: { cache: "price=99" },
          lesson: "Write-Around hợp dữ liệu ghi nhiều đọc ít, trả giá bằng miss lần đầu.",
          detail: "Lần đọc đầu sau mỗi lần ghi luôn tốn một round-trip DB, đúng luồng cache-aside. Hợp log, bản ghi lịch sử vì không tốn RAM cho thứ không ai đọc.",
        },
      ],
    },
    {
      name: "Write-Back",
      steps: [
        {
          note: "Admin gửi giá mới.",
          msgs: [["client", "app", "PUT price=99"]],
          detail: "Cache và DB vẫn cùng giữ 80.",
        },
        {
          note: "Ghi vào cache rồi trả lời **ngay**.",
          msgs: [
            ["app", "cache", "SET price=99"],
            ["cache", "app", "ok", "ok"],
            ["app", "client", "200 · 2ms", "ok"],
          ],
          set: { cache: "price=99 (dirty)" },
          detail: "App trả `200` sau ~2ms, **không chờ DB**. Cache đánh dấu entry **dirty**: đã đổi nhưng chưa ghi xuống nơi lưu bền.",
        },
        {
          note: "DB vẫn giữ giá cũ, chờ process nền flush sau vài giây.",
          set: { db: "price=80 (cũ)" },
          detail: "Trong cửa sổ chờ flush, bản 99 duy nhất nằm trong RAM cache; ai đọc thẳng DB đều thấy 80. Flush gom theo lô nên nhiều lần ghi cùng key thành một lần ghi DB, lý do write-back cho throughput ghi rất cao.",
        },
        {
          note: "Cache node sập **trước khi flush**, giá 99 mất vĩnh viễn.",
          msgs: [["cache", "db", "flush ✗", "err"]],
          set: { cache: "💥 crash" },
          bad: ["cache", "db"],
          lesson: "Write-Back nhanh nhất nhưng có cửa sổ mất dữ liệu, chỉ dùng cho dữ liệu chịu mất được (counter, metrics) hoặc cache có persistence.",
          detail: "**Mất dữ liệu im lặng**: admin đã nhận `200`, không log lỗi nào, cache khởi động lại nạp 80 từ DB và tiếp tục bán giá cũ. Chỉ dùng khi chịu mất được hoặc cache có persistence/replication (AOF, WAL).",
        },
      ],
    },
  ],
});
