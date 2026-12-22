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
  sections: [
    {
      title: "Khái niệm cốt lõi",
      table: {
        head: ["Khái niệm", "Là gì"],
        rows: [
          {
            cells: ["Mục tiêu", "Khi số server đổi, dời ít dữ liệu nhất."],
            why: "Dời dữ liệu tốn băng thông; với cache, key đổi chỗ là miss. Consistent hashing đưa chi phí từ gần 100% xuống ~1/N.",
          },
          {
            cells: ["Virtual nodes", "Mỗi server thành nhiều điểm trên ring để cân tải."],
            why: "Với 3 server, một server có thể ôm 50% ring. Nhiều đoạn nhỏ rải khắp ring thì tổng tiến về 1/N, và server chết thì tải rải ra nhiều nơi. Cassandra mặc định `num_tokens: 16` kèm thuật toán cấp token cân bằng (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html).",
          },
          {
            cells: ["Replication", "Key nhân bản sang RF−1 server vật lý khác kế tiếp trên ring."],
            why: "Bỏ qua vnode nằm cùng máy. Mọi node tự tính được bản sao nằm đâu, nên chủ chết thì server kế tiếp đã có bản sao, phục vụ ngay.",
          },
          {
            cells: ["Dời dữ liệu thực tế", "Ring chỉ nói key thuộc ai; dữ liệu vẫn phải chép qua mạng."],
            why: "Cache: server mới rỗng, warm up từ DB. DB kiểu Dynamo (Cassandra, Riak): chép nền, không gián đoạn đọc/ghi. DynamoDB (dịch vụ) không cho thấy ring.",
          },
          {
            cells: ["Hot key", "Ring chia đều số key, không chia đều traffic."],
            why: "Key nhận 1M request/s vẫn chỉ có một chủ. Ghi nóng thì tách key thành `hotkey#0..N` nằm ở nhiều vị trí trên ring, đọc phải gộp lại; đọc nóng thì dùng local cache. Xem Hot Key & Data Skew.",
          },
          {
            cells: ["Bounded loads", "Mỗi server có trần tải; đầy thì key đi tiếp sang server kế."],
            why: "Trần bằng tải trung bình nhân (1+ε). Ring chia đều số key nhưng tải thật vẫn lệch. Trần này giữ mọi server gần mức trung bình, đổi lại một số key rời chủ quen. ε nhỏ thì đều hơn, ε lớn thì ít dời hơn. HAProxy và Google Cloud Pub/Sub đã dùng cách này (https://research.google/blog/consistent-hashing-with-bounded-loads/).",
          },
          {
            cells: [
              "Rendezvous hashing (HRW)",
              "Không cần ring: key thuộc server có `hash(key, server)` cao nhất.",
            ],
            why: "HRW (Highest Random Weight) cũng chỉ dời khoảng 1/N key khi thêm hay bớt một server, nhưng mỗi lần tra phải tính hash cho cả N server, nên tốn xấp xỉ N lần phép `hash % N` (https://www.rfc-editor.org/rfc/rfc2991.html). Bù lại, HRW không cần vnode hay cấu trúc ring, và muốn có RF bản sao thì chỉ cần lấy RF server có điểm cao nhất. HRW hợp khi có ít server, hoặc khi key đã được gom vào một số partition cố định nên chỉ phải tính cho từng partition. Còn khi có hàng nghìn server và phải tra cho từng key, ring rẻ hơn vì chỉ cần binary search O(log N). Apache Ignite mặc định chia 1024 partition và gán chúng cho node bằng rendezvous hashing, nên khi một node vào hay rời cluster, chỉ node đó nhận thêm hoặc trả lại partition (https://ignite.apache.org/docs/latest/data-modeling/data-partitioning).",
          },
        ],
      },
    },
  ],
  cards: [
    [
      "Vì sao cần virtual nodes?",
      "Server nằm lệch trên ring, server ôm đoạn lớn quá tải. Vnode rải mỗi server thành nhiều điểm; server chết thì tải chia đều.",
    ],
    [
      "Consistent hashing có giải được hot key không?",
      "Không. Nó cân bằng số key, không cân bằng traffic. Đọc nóng cần local cache, ghi nóng cần tách key.",
    ],
    [
      "Thêm 1 server vào ring N server, bao nhiêu key bị dời?",
      "Khoảng K/(N+1) key, so với gần như toàn bộ khi dùng `hash % N`.",
    ],
  ],
});
