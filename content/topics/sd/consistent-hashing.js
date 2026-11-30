BK.topic({
  id: "consistent-hashing",
  track: "sd",
  section: "sd-core",
  title: "Consistent Hashing",
  goal: "Thêm/bớt node mà chỉ dời khoảng 1/N số key",
  needs: ["sharding"],
  tldr: {
    t: "Đặt server và key lên **hash ring**; key thuộc server đầu tiên theo chiều kim đồng hồ. Thêm/bớt server chỉ dời ~1/N key. Production cần **virtual node** + replication.",
    why: "Vị trí key trên ring không phụ thuộc số server, nên server mới chỉ lấy đoạn ngay trước nó. Vài server vật lý thì các đoạn rất lệch.",
  },
  story: {
    problem: "Với `hash(key) % N`, N từ 4 lên 5 làm ~80% key đổi server, cache miss hàng loạt.",
    idea: "Thêm hay bớt một server chỉ ảnh hưởng đoạn vòng giữa nó và server liền trước.",
    tradeoff: "Routing phức tạp hơn modulo, cần vnode và replication, và vẫn không giải được hot key.",
  },
  points: [
    {
      t: "**Mục tiêu** — khi số server đổi, dời ít dữ liệu nhất.",
      why: "Dời dữ liệu tốn băng thông; với cache, key đổi chỗ là miss. Consistent hashing đưa chi phí từ gần 100% xuống ~1/N.",
    },
    {
      t: "**Virtual nodes** — mỗi server thành nhiều điểm trên ring. Cassandra mặc định `num_tokens: 16` kèm thuật toán cấp token cân bằng (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html).",
      why: "Với 3 server, một server có thể ôm 50% ring. Nhiều đoạn nhỏ rải khắp ring thì tổng tiến về 1/N, và server chết thì tải rải ra nhiều nơi.",
    },
    {
      t: "**Replication** — key ở server đầu tiên, nhân bản sang RF−1 server **vật lý khác** kế tiếp (bỏ qua vnode cùng máy).",
      why: "Mọi node tự tính được bản sao nằm đâu. Chủ chết thì server kế tiếp đã có bản sao, phục vụ ngay.",
    },
    {
      t: "**Dời dữ liệu thực tế** — cache: server mới rỗng, warm up từ DB. DB kiểu Dynamo (Cassandra, Riak): chép nền, không gián đoạn đọc/ghi.",
      why: "Ring chỉ nói key thuộc ai, dữ liệu vẫn phải chép qua mạng. DynamoDB (dịch vụ) không cho thấy ring.",
    },
    {
      t: "**Hot key** — ring chia đều **số key**, không chia đều traffic. Sửa: key salting (`hotkey#0..N`) hoặc local cache.",
      why: "Key nhận 1M request/s vẫn chỉ có một chủ. Salting rải nó ra N+1 vị trí trên ring.",
    },
  ],
  cards: [
    [
      "Vì sao cần virtual nodes?",
      "Server vật lý trên ring nằm lệch, server ôm đoạn lớn bị quá tải. Vnode rải mỗi server thành nhiều điểm; server chết thì tải chia nhiều nơi.",
    ],
    [
      "Consistent hashing có giải được hot key không?",
      "Không. Nó cân bằng số key, không cân bằng traffic. Cần key salting, replicate hot key, local cache.",
    ],
    [
      "Thêm 1 server vào ring N server, bao nhiêu key bị dời?",
      "Khoảng K/(N+1) key, so với gần như toàn bộ khi dùng `hash % N`.",
    ],
  ],
});
