BK.sim({
  id: "redis-cluster",
  title: "Redis Cluster: hash slot và failover",
  topics: ["redis"],
  scenario: "Cluster 3 master chia 16,384 slot; Master B có một replica.",
  context: "Mỗi master giữ một dải trong **16,384 hash slot** (`CRC16(key) mod 16384`); client cache bảng slot, gửi sai thì nhận `MOVED`, và replication **bất đồng bộ** nên failover có thể mất write đã ack. Theo dõi chữ dưới Client (slot), Master B và Replica B′ (ai giữ key nào).",
  h: 340,
  nodes: [
    { id: "client", x: 100, y: 170, label: "Client" },
    { id: "m1", x: 390, y: 60, label: "Master A", s: "slot 0–5460" },
    { id: "m2", x: 390, y: 170, label: "Master B", s: "slot 5461–10922" },
    { id: "m3", x: 390, y: 280, label: "Master C", s: "slot 10923–16383" },
    { id: "r2", x: 670, y: 170, label: "Replica B′", s: "bản sao của B" },
  ],
  links: [["m2", "r2"]],
  variants: [
    {
      name: "Định tuyến theo slot",
      steps: [
        {
          note: "Client cần `GET user:42`: `CRC16(\"user:42\") mod 16384`, giả sử ra **8,155**, thuộc Master B.",
          set: { client: "slot 8155 → B" },
          detail: "Slot 8,155 nằm trong dải 5461–10922 của Master B. Client tự tính nên cluster không cần proxy và mỗi lệnh chỉ một hop.",
        },
        {
          note: "Client dùng bảng slot cũ, gửi nhầm tới Master A và nhận **MOVED**.",
          msgs: [["client", "m1", "GET user:42"], ["m1", "client", "MOVED 8155 → B", "warn"]],
          detail: "Bảng slot đã cũ (slot vừa đổi chủ khi resharding hoặc failover) và A không proxy giúp, chỉ trả `MOVED 8155 <ip:port của B>`. Nghĩa là \"slot đổi chủ vĩnh viễn, cập nhật bảng\", tốn thêm một round-trip.",
        },
        {
          note: "Client cập nhật bảng slot và gửi đúng node.",
          msgs: [["client", "m2", "GET user:42"], ["m2", "client", "\"Son\"", "ok"]],
          detail: "Client làm mới bảng qua `CLUSTER SHARDS`/`CLUSTER SLOTS`, nên topology đổi mà không phải cấu hình lại client. Đang di chuyển slot thì node trả `ASK`: chuyển hướng một lần, không cập nhật bảng.",
        },
        {
          note: "Lệnh nhiều key phải cùng slot, nên **hash tag** `{user42}` ép mọi key của user42 vào một slot.",
          msgs: [["client", "m2", "MGET {user42}:cart {user42}:profile"], ["m2", "client", "2 values", "ok"]],
          lesson: "Smart client cache bảng slot để đi thẳng đúng node; MOVED giúp tự sửa khi topology đổi.",
          detail: "`MGET`, `MULTI`, Lua chạm key khác slot bị lỗi `CROSSSLOT`; key có `{...}` chỉ hash phần trong ngoặc nên `{user42}:cart` và `{user42}:profile` cùng nằm trên Master B. Lạm dụng (cả hệ thống dùng `{app}`) dồn mọi key vào một slot, thành **hot shard**.",
        },
      ],
    },
    {
      name: "Failover mất write",
      steps: [
        {
          note: "Client ghi vào Master B; B ack ngay rồi mới **replicate bất đồng bộ**.",
          msgs: [["client", "m2", "SET lock:7 A NX"], ["m2", "client", "OK", "ok"]],
          set: { m2: "lock:7 = A" },
          detail: "`SET lock:7 A NX` được trả `OK` ngay sau khi ghi vào bộ nhớ, rồi mới gửi sang B′. Client A bắt đầu làm việc trong vùng găng.",
        },
        {
          note: "B chết trước khi kịp gửi sang replica.",
          msgs: [["m2", "r2", "replicate ✗", "err"]],
          set: { m2: "💥 down" },
          bad: ["m2"],
          detail: "B chết trong khe hở vài ms, write đã ack chỉ còn trong bộ nhớ máy chết. Kể cả bật AOF, B cũng không quay lại kịp vì cluster sẽ thay bằng replica.",
        },
        {
          note: "Replica được promote thành master — **không có** `lock:7`.",
          set: { r2: "Master mới · không có lock:7" },
          detail: "Sau `cluster-node-timeout` (mặc định 15s), các master đánh dấu B là FAIL và giao dải 5461–10922 cho B′. `WAIT 1 timeout` giảm rủi ro nhưng Redis vẫn không đảm bảo strong consistency.",
        },
        {
          note: "Client khác lấy được cùng lock, nên hai bên cùng nghĩ mình giữ lock.",
          msgs: [["client", "r2", "SET lock:7 B NX"], ["r2", "client", "OK", "err"]],
          bad: ["r2"],
          lesson: "Replication bất đồng bộ làm failover có thể mất write đã ack, nên lock cần fencing token và dữ liệu quan trọng cần nơi lưu bền khác.",
          detail: "Cả hai `SET NX` đều thành công đúng nghĩa nên lỗi im lặng: hai bên cùng xử lý một đơn, cùng trừ kho. Phòng tránh: tài nguyên đích kiểm **fencing token** tăng dần, lấy từ hệ đồng thuận chứ không từ chính Redis này (failover cũng làm mất token, xem bài Distributed Lock), và dữ liệu không được mất phải nằm ở hệ replication đồng bộ/quorum (PostgreSQL, etcd).",
        },
      ],
    },
  ],
});
