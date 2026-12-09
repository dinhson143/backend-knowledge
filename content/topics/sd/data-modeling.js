BK.topic({
  id: "data-modeling",
  track: "sd",
  section: "sd-core",
  title: "Data Modeling",
  goal: "Đi từ requirements tới bảng, khoá chính và shard key",
  needs: ["delivery", "api-design"],
  tldr: {
    t: "**Data modeling** đi qua 6 bước: chọn loại DB, liệt kê cột theo FR, đặt PK/FK, index theo access pattern, cân nhắc denormalize, rồi sharding và **shard key**.",
    why: "Đi từ quyết định khó đổi nhất tới tối ưu cục bộ, vì bước sau dựa vào bước trước. Denormalize và sharding chỉ làm khi con số tải đòi hỏi.",
  },
  story: {
    problem: "Schema sai rất đắt: hàng tỷ dòng thì migration mất nhiều ngày, shard key sai thì gần như chuyển lại toàn bộ.",
    idea: "Thiết kế ngược từ cách dùng: FR quyết định cột, access pattern quyết định index, query chính quyết định shard key.",
    tradeoff: "Shard theo `user_id` thì query theo `event_id` phải hỏi mọi shard; denormalize thì ghi phải đồng bộ nhiều bản.",
  },
  sections: [
    {
      title: "6 bước mô hình hoá",
      intro: "Sáu bước nối tiếp, từ quyết định khó đổi nhất tới tối ưu cục bộ.",
      flow: true,
      points: [
        {
          t: "**Chọn loại DB** — relational, document, key-value hoặc graph theo cách dùng dữ liệu.",
          why: "Relational cho JOIN, schema cố định, FK và ACID; document cho object đọc trọn; key-value cho tra theo key; graph cho quan hệ nhiều bước. Chọn lệch thì phải tự làm lại phần thiếu trong code.",
        },
        {
          t: "**Liệt kê cột** — mỗi functional requirement buộc bảng phải có cột tương ứng.",
          why: "FR “xem sự kiện theo thành phố” buộc `events` có `city`.",
        },
        {
          t: "**Chọn PK và FK** — mỗi bảng có primary key, mỗi quan hệ có foreign key.",
          why: "FK chặn booking trỏ tới event đã xoá. Quan hệ N–N thì cần bảng trung gian.",
        },
        {
          t: "**Chọn index** — đặt theo query thực tế, không index mọi cột.",
          why: "Ví dụ `WHERE user_id = ? ORDER BY created_at`. Index chỉ giúp query lọc đúng các cột đó, và mỗi index làm chậm mọi lần ghi.",
        },
        {
          t: "**Cân nhắc denormalize** — chép dữ liệu sang bảng đọc để bỏ JOIN, khi đọc nhiều hơn ghi rất nhiều.",
          why: "Ví dụ chép `venue_name` vào `events`. Venue đổi tên thì phải sửa mọi bản sao, nên chỉ làm khi đọc là bottleneck.",
        },
        {
          t: "**Cân nhắc sharding** — chia dữ liệu khi một máy không chứa nổi dữ liệu hoặc tải ghi.",
          why: "Shard key phải khớp query chính. Shard `bookings` theo `user_id` thì “booking của tôi” chạm một shard, còn “booking của event X” phải scatter-gather.",
        },
      ],
    },
    {
      title: "Chọn DB mặc định",
      points: [
        {
          t: "+ Mặc định **PostgreSQL**; chỉ đổi sang NoSQL khi nêu được lý do cụ thể.",
          why: "Lý do hợp lệ: write cực cao, schema linh hoạt, key-value đơn giản. PostgreSQL có ACID, JOIN, JSONB và một node chịu tải khá lớn. Interviewer muốn nghe con số hoặc pattern buộc phải đổi.",
        },
      ],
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
      "Shard key chọn theo gì, chọn sai trả giá gì?",
      "Theo query chính để nó chạm một shard. Query theo khoá khác phải scatter-gather mọi shard, và đổi shard key gần như phải chuyển lại toàn bộ dữ liệu.",
    ],
    [
      "Khi nào denormalize?",
      "Khi đường đọc nóng cần tránh JOIN đắt (feed, dashboard), chấp nhận ghi trùng và giữ đồng bộ.",
    ],
  ],
});
