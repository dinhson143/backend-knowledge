BK.topic({
  id: "data-modeling",
  track: "sd",
  section: "sd-core",
  title: "Data Modeling",
  goal: "Đi từ requirements tới bảng, khoá chính và shard key",
  needs: ["delivery", "api-design"],
  tldr: {
    t: "6 bước: loại DB → cột theo FR → PK/FK → index theo access pattern → denormalize? → sharding và **shard key**?",
    why: "Đi từ quyết định khó đổi nhất tới tối ưu cục bộ, vì bước sau dựa vào bước trước. Denormalize và sharding chỉ làm khi con số tải đòi hỏi.",
  },
  story: {
    problem: "Schema sai rất đắt: hàng tỷ dòng thì migration mất nhiều ngày, shard key sai thì gần như chuyển lại toàn bộ.",
    idea: "Thiết kế ngược từ cách dùng: FR quyết định cột, access pattern quyết định index, query chính quyết định shard key.",
    tradeoff: "Shard theo `user_id` thì query theo `event_id` phải hỏi mọi shard; denormalize thì ghi phải đồng bộ nhiều bản.",
  },
  points: [
    {
      t: "**1 · Chọn loại DB** — Relational, Document, Key-Value, Graph. Relational có schema cố định, FK, ACID.",
      why: "Relational cho JOIN, document cho object đọc trọn, key-value cho tra theo key, graph cho quan hệ nhiều bước. Chọn lệch thì phải tự làm lại phần thiếu trong code.",
    },
    "**2 · Liệt kê cột** theo FR. FR “xem sự kiện theo thành phố” buộc `events` có `city`.",
    {
      t: "**3 · Primary key & foreign key** cho từng quan hệ.",
      why: "FK chặn booking trỏ tới event đã xoá. Quan hệ N–N thì cần bảng trung gian.",
    },
    {
      t: "**4 · Index** theo query thực tế (`WHERE user_id = ? ORDER BY created_at`), không index mọi cột.",
      why: "Index chỉ giúp query lọc đúng các cột đó, và mỗi index làm chậm mọi lần ghi.",
    },
    {
      t: "**5 · Denormalize?** — chép `venue_name` vào `events` để bỏ JOIN, khi đọc nhiều hơn ghi hàng trăm lần.",
      why: "Venue đổi tên thì phải sửa mọi bản sao, nên chỉ làm khi đọc là bottleneck.",
    },
    {
      t: "**6 · Sharding?** — khi dữ liệu hoặc tải ghi vượt một máy. Shard key khớp query chính.",
      why: "Shard `bookings` theo `user_id` thì “booking của tôi” chạm một shard, còn “booking của event X” phải scatter-gather.",
    },
    {
      t: "+ Mặc định **PostgreSQL**; chỉ đổi sang NoSQL khi nêu được lý do: write cực cao, schema linh hoạt, key-value đơn giản.",
      why: "PostgreSQL có ACID, JOIN, JSONB và một node chịu tải khá lớn. Interviewer muốn nghe con số hoặc pattern buộc phải đổi.",
    },
  ],
  diagrams: [
    {
      src: "content/svg/data-modeling-denormalize.svg",
      caption: "Chuẩn hoá: đổi tên sửa một dòng nhưng đọc phải JOIN; denormalize: đọc một bảng nhưng đổi tên phải sửa mọi bản sao.",
      source: "https://learn.microsoft.com/en-us/previous-versions/troubleshoot/microsoft-365/microsoft-365-apps/access/database-normalization-description",
    },
  ],
  cards: [
    [
      "6 bước Data Modeling?",
      "1) Loại DB 2) Cột theo FR 3) PK/FK 4) Index 5) Denormalize? 6) Sharding? + shard key theo access pattern chính.",
    ],
    [
      "Khi nào denormalize?",
      "Khi đường đọc nóng cần tránh JOIN đắt (feed, dashboard), chấp nhận ghi trùng và giữ đồng bộ.",
    ],
  ],
});
