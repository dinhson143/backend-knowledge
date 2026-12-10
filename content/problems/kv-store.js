BK.problem({
  id: "kv-store",
  level: 3,
  title: "Distributed Key-Value Store",
  summary: "Kho key-value bền trên đĩa kiểu Dynamo: chia key bằng vnode, chép N replica, chọn R/W theo request, vẫn nhận ghi khi node chết và tự sửa replica lệch.",
  topics: ["consistent-hashing", "replication", "cap", "anti-entropy-repair", "gossip-failure-detection", "storage-engines", "crdt-conflict-resolution", "cassandra"],
  fr: [
    "`PUT`, `GET`, `DELETE` theo key; value là blob nhỏ, không có truy vấn theo range hay index phụ",
    "Mỗi request chọn consistency level: chờ 1, đa số hay tất cả replica",
    "Ghi vẫn được nhận khi một node chết hoặc mạng chập chờn",
    "Thêm hoặc bớt node khi đang chạy, dữ liệu tự chia lại",
    "Replica lệch nhau tự hội tụ về cùng một giá trị",
  ],
  nfr: [
    {
      t: "Ghi đã ack không mất khi một node mất hẳn đĩa",
      why: "Khác cache, kho này là nguồn sự thật nên không có DB phía sau để nạp lại. Độ bền đến từ W bản ghi trên các máy khác nhau, không từ một đĩa.",
    },
    {
      t: "Một node hay cả một rack chết, đọc ghi ở mức `QUORUM` vẫn thành công",
      why: "Ba replica ở ba rack nên mất một rack vẫn còn hai trên ba. Cần ghi được cả khi mất đa số thì chọn mức thấp hơn hoặc sloppy quorum như Dynamo, vốn đặt mục tiêu \"always writeable\" và chấp nhận đọc bản cũ (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Xem CAP & Consistency Models.",
    },
    {
      t: "p99.9 dưới vài trăm ms cho cả đọc và ghi",
      why: "SLA điển hình của dịch vụ dùng Dynamo là 99.9% request đọc và ghi xong trong 300 ms (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Latency mỗi request bằng replica chậm nhất trong R hoặc W, nên đuôi phân phối mới là thứ cần đo.",
    },
    {
      t: "Mở rộng ngang tới hàng trăm node; thêm node chỉ dời phần dữ liệu tương ứng",
      why: "Dời dữ liệu là đọc đĩa và chép qua mạng trên node đang phục vụ, nên càng ít càng tốt. Đây là lý do dùng consistent hashing có vnode.",
    },
  ],
  capacity: "Giả định 100 TB dữ liệu logic, value trung bình 1 KB, tức ~100 tỷ key. N=3 nên 300 TB trên đĩa; giả định mỗi node chỉ lấp 2 TB để chừa chỗ cho compaction, cần ~150 node. Giả định đỉnh 1 triệu request/s, 70% đọc: 300.000 ghi/s × 3 replica = 900.000 lần ghi replica/s, 700.000 đọc/s × R=2 = 1,4 triệu lần đọc replica/s. Chia 150 node ≈ 15.000 thao tác/s mỗi node; ghi là append tuần tự nên đĩa chịu được, đọc nhờ Bloom filter và cache.",
  entities: [
    "Cell (key, value, timestamp, tombstone?)",
    "Node (id, tokens, rack, datacenter, trạng thái gossip)",
    "Hint (node đích, mutation, thời điểm tạo)",
    "Merkle tree (token range, hash từng lá)",
  ],
  api: [
    "PUT /kv/{key}?cl=QUORUM body=value → 200 { timestamp }",
    "GET /kv/{key}?cl=QUORUM → 200 { value, timestamp } | 404",
    "DELETE /kv/{key}?cl=QUORUM → 200 (ghi tombstone)",
    "Lỗi `UNAVAILABLE` khi không đủ replica sống để đạt consistency level đã chọn",
    "Admin: thêm node (bootstrap), rút node (decommission), chạy repair theo token range",
  ],
  hldWhy: [
    "**Coordinator** là node bất kỳ nhận request, hash key ra token và tìm preference list N node; không có node chủ.",
    "**Ring** chia token cho node theo vnode, đặt N replica ở các rack khác nhau; mọi node biết ring nhờ gossip nên gửi thẳng tới replica.",
    "**Node** ghi commit log rồi memtable, flush ra SSTable bất biến và compaction nền; đây là LSM, không sửa tại chỗ.",
    "**Hint** do coordinator giữ cho replica đang chết, phát lại khi replica sống lại trong cửa sổ cho phép.",
    "**Repair** chạy nền so Merkle tree giữa các replica của cùng token range, chỉ chép phần lệch.",
  ],
  hld: {
    id: "hld-kv-store",
    title: "HLD — Distributed Key-Value Store",
    h: 400,
    scenario: "Coordinator gửi ghi tới ba replica và trả lời khi đủ W; replica lệch được sửa bằng read repair, hint và Merkle tree.",
    context: "N=3, R=2, W=2, giải xung đột bằng timestamp lớn nhất thắng (LWW). Theo dõi dòng trạng thái của Node A, B, C: chúng lệch nhau ở đâu và được sửa lúc nào.",
    nodes: [
      { id: "client", x: 80, y: 70, label: "Client" },
      { id: "coord", x: 280, y: 180, label: "Coordinator", s: "node bất kỳ", w: 150 },
      { id: "a", x: 530, y: 70, label: "Node A", s: "replica 1 · rack 1", w: 160 },
      { id: "b", x: 530, y: 180, label: "Node B", s: "replica 2 · rack 2", w: 160 },
      { id: "c", x: 530, y: 290, label: "Node C", s: "replica 3 · rack 3", w: 160 },
      { id: "repair", x: 720, y: 180, label: "Repair nền", s: "Merkle tree", w: 140 },
    ],
    links: [
      ["client", "coord"],
      ["coord", "a"],
      ["coord", "b"],
      ["coord", "c"],
      ["a", "b"],
      ["repair", "a"],
      ["repair", "b"],
      ["repair", "c"],
    ],
    variants: [
      {
        name: "Ghi và đọc quorum",
        steps: [
          {
            note: "Coordinator hash key, tìm **preference list** A, B, C trên ring.",
            msgs: [
              ["client", "coord", "PUT cart:42 cl=QUORUM"],
            ],
            set: { coord: "token → A, B, C" },
            detail: "Mọi node có bản sao ring nhờ gossip, nên node nhận request tự tính được ba replica mà không hỏi ai. Ba replica nằm ở ba rack để mất một rack vẫn còn hai bản.",
          },
          {
            note: "Gửi ghi tới **cả ba** replica, trả lời client khi đủ **W=2** ack.",
            msgs: [
              { par: [["coord", "a", "write ts=100"], ["coord", "b", "write ts=100"], ["coord", "c", "write ts=100"]] },
              ["a", "coord", "ack", "ok"],
              ["b", "coord", "ack", "ok"],
              ["coord", "client", "200", "ok"],
            ],
            set: { a: "v2 ts=100", b: "v2 ts=100", c: "v1 ts=90 (chậm)" },
            detail: "Mỗi replica append commit log rồi ghi memtable trước khi ack. C chưa ghi kịp nhưng client không phải chờ nó.",
          },
          {
            note: "Đọc chờ **R=2** replica; C trả bản cũ, A trả bản mới.",
            msgs: [
              ["client", "coord", "GET cart:42 cl=QUORUM"],
              { par: [["coord", "a", "read"], ["coord", "c", "read"]] },
              ["a", "coord", "v2 ts=100", "ok"],
              ["c", "coord", "v1 ts=90", "warn"],
              ["coord", "client", "v2", "ok"],
            ],
            lesson: "R + W > N nên tập đọc luôn chạm ít nhất một replica đã có bản mới.",
            detail: "Hai replica đã ghi và hai replica được đọc chung nhau ít nhất một node. Coordinator chọn timestamp lớn hơn.",
          },
          {
            note: "Coordinator thấy C cũ và **read repair**: ghi v2 vào C.",
            msgs: [
              ["coord", "c", "write v2 ts=100", "warn"],
              ["c", "coord", "ack", "ok"],
            ],
            set: { c: "v2 ts=100" },
            good: ["c"],
            detail: "Read repair chỉ sửa replica có mặt trong lần đọc. Key không ai đọc thì phải chờ repair nền.",
          },
        ],
      },
      {
        name: "Node chết: hint rồi repair",
        steps: [
          {
            note: "A **chết**; ghi vẫn thành công nhờ B và C đủ W=2.",
            msgs: [
              ["client", "coord", "PUT cart:42 cl=QUORUM"],
              { par: [["coord", "b", "write ts=200"], ["coord", "c", "write ts=200"], ["coord", "a", "write ts=200", "err"]] },
              ["b", "coord", "ack", "ok"],
              ["c", "coord", "ack", "ok"],
              ["coord", "client", "200", "ok"],
            ],
            set: { a: "v2 ts=100 (down)", b: "v3 ts=200", c: "v3 ts=200" },
            bad: ["a"],
            detail: "Mức QUORUM chỉ cần hai trên ba replica, nên một node chết không làm ghi thất bại. Hai node chết thì coordinator trả `UNAVAILABLE`.",
          },
          {
            note: "Coordinator giữ **hint** cho A thay vì bỏ lần ghi đó.",
            set: { coord: "hint → A: v3 ts=200" },
            detail: "Cassandra chỉ tạo hint trong `max_hint_window`, mặc định 3 giờ kể từ lúc node đích chết. Hint là best-effort, không thay được repair.",
          },
          {
            note: "A sống lại trong 3 giờ; coordinator **phát lại hint**.",
            msgs: [
              ["coord", "a", "replay hint v3", "warn"],
              ["a", "coord", "ack", "ok"],
            ],
            set: { a: "v3 ts=200", coord: "hết hint" },
            good: ["a"],
            detail: "Gossip báo A đã lên lại, coordinator gửi các mutation đã giữ. Hint nằm trên đĩa coordinator, nên coordinator mất hẳn trước khi phát thì hint mất theo.",
          },
          {
            note: "Một key khác lỡ cả hint; repair nền so **Merkle tree** của cùng token range.",
            msgs: [
              { par: [["repair", "a", "root hash?"], ["repair", "b", "root hash?"]] },
              ["a", "repair", "h=7f…", "warn"],
              ["b", "repair", "h=3c…", "warn"],
              ["repair", "a", "đi xuống nhánh lệch"],
            ],
            set: { repair: "range (t1, t2] lệch 1 lá" },
            detail: "Hai gốc khác nhau nên đi xuống các con, chỉ tiếp tục ở nhánh có hash khác tới khi gặp lá. Phần lớn range giống nhau không phải gửi qua mạng.",
          },
          {
            note: "Chỉ **key lệch** được chép từ B sang A.",
            msgs: [
              ["b", "a", "stream user:7 ts=310", "ok"],
            ],
            set: { repair: "range khớp" },
            good: ["a"],
            lesson: "Hint và read repair là cơ hội; chỉ repair nền bảo đảm mọi key hội tụ.",
            detail: "Repair phải chạy trong mỗi chu kỳ `gc_grace_seconds`, nếu không replica lỡ lệnh xoá sẽ làm dữ liệu đã xoá sống lại.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Đặt N replica của mỗi key ở đâu để mất một node hay một rack không mất dữ liệu?",
      bad: "Một token mỗi node, chép sang N-1 node kế tiếp trên ring.",
      good: "Vnode; preference list bỏ qua token thuộc cùng máy vật lý.",
      great: "Replica rải theo rack và datacenter, cấp token cân bằng theo RF, dời dữ liệu nền ưu tiên thấp.",
      why: {
        bad: "Vị trí ngẫu nhiên một điểm mỗi node làm dữ liệu và tải chia lệch, và node mới chỉ lấy dữ liệu từ hàng xóm ngay cạnh trên ring (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Xem Consistent Hashing.",
        good: "Với vnode, N vị trí kế tiếp có thể thuộc ít hơn N máy, nên Dynamo dựng preference list bằng cách bỏ qua vị trí để chỉ còn máy khác nhau (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Nhưng ba máy cùng rack vẫn chết cùng lúc khi rack mất điện.",
        great: "`NetworkTopologyStrategy` chọn replica ở rack khác nhau trong mỗi datacenter, và docs Cassandra nói mọi production nên dùng nó (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). `num_tokens` mặc định 16 và `allocate_tokens_for_local_replication_factor` mặc định 3 (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html). Bootstrap ở Dynamo từng mất gần một ngày mùa cao điểm vì node bàn giao quét dữ liệu ở ưu tiên thấp nhất, nên Dynamo chuyển sang Q partition bằng nhau (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf).",
      },
    },
    {
      q: "Chọn N, R, W thế nào, và khi replica chết thì ghi có còn được nhận?",
      bad: "W = N để chắc chắn, hoặc R = W = 1 cho nhanh.",
      good: "N=3, R=2, W=2 để R + W > N.",
      great: "Chọn theo request; sloppy quorum với hinted handoff khi cần luôn ghi được, biết rõ nó phá vỡ giao nhau.",
      why: {
        bad: "W = N thì một replica chết là mọi ghi vào key đó lỗi. R = W = 1 thì tập đọc và tập ghi có thể không chung node nào, nên đọc thấy bản cũ.",
        good: "R + W > N cho hệ giống quorum, và (3,2,2) là cấu hình phổ biến của Dynamo (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Cassandra gọi đó là `QUORUM`: đa số n/2 + 1 replica (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). Nhưng hai trên ba replica chết thì key mất quorum.",
        great: "Dynamo đọc ghi trên N node khoẻ đầu tiên của preference list, node thay thế giữ bản kèm hint và trả lại khi node gốc sống lại, nên ghi không bị từ chối dù replica gốc chết (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Suy luận từ đó: lúc có node thay thế, tập đọc và tập ghi có thể không chung node nào, nên R + W > N không còn bảo đảm đọc bản mới. Cassandra ghi rằng ghi luôn gửi tới mọi replica, và chỉ mức `ANY` mới cho phép một hint đã lưu thay cho replica trả lời (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
      },
    },
    {
      q: "Replica lệch nhau sau khi node chết hay ghi thiếu, phát hiện và sửa thế nào?",
      bad: "Tin rằng ghi luôn tới đủ ba replica, hoặc định kỳ chép lại toàn bộ dữ liệu.",
      good: "Hinted handoff lúc ghi và read repair lúc đọc.",
      great: "Thêm repair nền so Merkle tree theo token range, chạy xong trong mỗi chu kỳ `gc_grace_seconds`.",
      why: {
        bad: "Ghi chỉ chờ W=2 nên replica thứ ba có thể lỡ mà không ai biết. Chép lại 2 TB mỗi node qua mạng mỗi đêm thì repair chiếm hết đĩa và mạng.",
        good: "Hint phát lại lần ghi lỡ khi node chết ngắn; Cassandra giữ hint tối đa `max_hint_window` 3 giờ và nói hint là best-effort (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html). Read repair sửa replica cũ trong lần đọc (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Key không ai đọc và node chết quá 3 giờ vẫn lệch.",
        great: "Hai replica đổi hash gốc của cùng range rồi chỉ đi xuống nhánh khác nhau, giảm cả dữ liệu truyền lẫn số lần đọc đĩa (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Cassandra chạy repair bằng nodetool, mặc định incremental, và với gc grace mặc định 10 ngày thì nên repair mỗi node ít nhất 7 ngày một lần (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/repair.html). Xem Anti-entropy & read repair.",
      },
    },
    {
      q: "Trong mỗi node, lưu thế nào để ghi nhanh mà không mất khi crash?",
      bad: "Sửa tại chỗ trong file theo key, hoặc giữ trong RAM rồi snapshot định kỳ.",
      good: "Append commit log, ghi memtable, flush ra SSTable bất biến (LSM).",
      great: "Bloom filter mỗi SSTable, compaction chọn theo tải, và hiểu `commitlog_sync` để biết ack nghĩa là gì.",
      why: {
        bad: "Ghi ngẫu nhiên lên đĩa chậm, và crash giữa lúc sửa có thể làm hỏng file. RAM cộng snapshot mất mọi ghi sau snapshot cuối.",
        good: "Cassandra append commit log rồi ghi memtable đã sắp xếp; memtable đầy thì flush thành SSTable bất biến, và commit log phục hồi dữ liệu khi tắt bất ngờ (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html). Đổi lại, đọc phải gộp memtable với nhiều SSTable. Xem Storage Engine: B-Tree, LSM, WAL.",
        great: "Mỗi SSTable có Bloom filter của partition key nên đọc bỏ qua file không chứa key (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html). Compaction mặc định là size-tiered, còn leveled hợp tải đọc nhiều hoặc cập nhật, xoá nhiều (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html). `commitlog_sync` mặc định `periodic` với chu kỳ 10000 ms, ghi có thể được ack ngay trước khi fsync, nên độ bền dựa vào W replica trên máy khác nhau (https://cassandra.apache.org/doc/latest/cassandra/managing/configuration/cass_yaml_file.html).",
      },
    },
  ],
  sims: ["hash-ring", "cap", "split-brain"],
  tiers: [
    {
      title: "Một node: commit log, memtable, SSTable",
      angle: "Lưu bền và đọc đúng trên một máy trước khi chia ra nhiều máy.",
      points: [
        {
          t: "Ghi append vào commit log rồi vào memtable; memtable đầy thì flush thành SSTable bất biến.",
          why: "Append tuần tự rẻ hơn sửa tại chỗ, và commit log phát lại được khi crash (https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html). Xem Storage Engine: B-Tree, LSM, WAL.",
        },
        {
          t: "Mỗi cell mang timestamp; đọc gộp memtable và các SSTable, timestamp lớn nhất thắng.",
          why: "Cassandra gắn timestamp cho mọi mutation, kể cả lệnh xoá, và giải xung đột theo last-write-wins (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
        },
        {
          t: "Xoá là ghi tombstone, compaction mới dọn sau `gc_grace_seconds`.",
          why: "SSTable bất biến nên không xoá tại chỗ được. Tombstone phải sống đủ lâu để mọi replica thấy nó, nếu không bản cũ ở replica khác sẽ sống lại.",
        },
      ],
    },
    {
      title: "150 node chia nhau 300 TB",
      angle: "Một máy không đủ đĩa và IOPS: chia token range cho nhiều node mà không có node chủ.",
      points: [
        {
          t: "Consistent hashing có vnode; mỗi key có preference list N máy vật lý khác nhau.",
          why: "Node chết thì tải của nó rải đều sang nhiều node, node mới nhận một phần từ mỗi node (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Xem Consistent Hashing.",
        },
        {
          t: "Mọi node biết ring qua gossip nên gửi thẳng tới replica, không qua hop định tuyến.",
          why: "Dynamo gọi mình là zero-hop DHT vì định tuyến nhiều hop làm tăng latency ở percentile cao (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Seed node giúp các node mới gia nhập không tạo ra hai ring tách biệt.",
        },
        {
          t: "Bloom filter và compaction giữ số SSTable mỗi lần đọc phải chạm ở mức nhỏ.",
          why: "Mỗi lần flush sinh thêm một SSTable, nên không compaction thì số file tăng mãi và mỗi lần đọc phải gộp ngày càng nhiều file. Bloom filter bỏ qua file không chứa key, còn compaction gộp file lại; chiến lược mặc định là size-tiered (STCS), leveled (LCS) hợp tải đọc nhiều hoặc cập nhật, xoá nhiều (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/compaction/overview.html).",
        },
      ],
    },
    {
      title: "Node, rack hay mạng hỏng vẫn đọc ghi được",
      angle: "Hỏi lần ghi đi đâu khi một replica không trả lời, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "N=3, R=2, W=2 mặc định; request nào cần nhanh hơn thì chọn mức thấp hơn.",
          why: "R + W > N cho tập đọc chạm ít nhất một replica đã ghi (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Đọc `ONE` nhanh hơn nhưng có thể thấy bản cũ.",
        },
        {
          t: "Replica rải ba rack; mất một rack vẫn còn đa số.",
          why: "`NetworkTopologyStrategy` chọn replica ở rack khác nhau trong datacenter (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
        },
        {
          t: "Hint cho replica chết ngắn, read repair lúc đọc, Merkle repair nền cho phần còn sót.",
          why: "Hint chỉ giữ trong 3 giờ và là best-effort; node chết lâu hơn chỉ hội tụ nhờ repair (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/hints.html). Xem Anti-entropy & read repair.",
        },
        {
          t: "Phát hiện node chết bằng phi accrual qua gossip, không bằng một ngưỡng timeout cố định.",
          why: "Mỗi node Cassandra chạy một biến thể Phi Accrual Failure Detector (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). Xem Gossip & Failure Detection.",
        },
      ],
    },
    {
      title: "Repair đúng hạn, đồng hồ đúng giờ",
      angle: "Hệ thống chạy được rồi; giờ là những lỗi vận hành âm thầm làm hỏng dữ liệu.",
      points: [
        {
          t: "Lập lịch repair để mỗi node xong ít nhất 7 ngày một lần khi gc grace là 10 ngày.",
          why: "Repair do người vận hành chạy qua nodetool, không tự động (https://cassandra.apache.org/doc/latest/cassandra/managing/operating/repair.html). Lỡ hạn thì replica thiếu tombstone làm dữ liệu đã xoá sống lại.",
        },
        {
          t: "Đồng bộ đồng hồ mọi node và client sinh timestamp, theo dõi độ lệch.",
          why: "Suy luận từ LWW: ghi mang timestamp từ đồng hồ chạy nhanh sẽ thắng mọi ghi thật sự đến sau nó. Cần giữ đúng nhân quả thì dùng vector clock hoặc CRDT. Xem Conflict Resolution & CRDT.",
        },
        {
          t: "Chỉ cho node trong cụm nói chuyện với nhau; client đi qua xác thực và mã hoá.",
          why: "Dynamo giả định mọi node nằm trong một miền quản trị và đều đáng tin, và không đặt mục tiêu bảo mật (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf). Suy luận: giao thức nội bộ không xác thực thì máy lạ vào được mạng là ghi được dữ liệu.",
        },
        {
          t: "Metric chính: p99.9 đọc ghi, số hint đang chờ, tuổi lần repair cuối, đĩa trống cho compaction.",
          why: "Hint tăng báo replica chết hoặc chậm. Đĩa đầy thì compaction không chạy, số SSTable tăng và đọc chậm dần.",
        },
      ],
    },
    {
      title: "Thêm node, thêm datacenter, giữ chi phí",
      angle: "Dữ liệu tăng đều: mở rộng mà không làm chậm request đang chạy.",
      points: [
        {
          t: "Bootstrap node mới bằng cách stream token range ở ưu tiên thấp.",
          why: "Node bàn giao phải quét đĩa để lấy dữ liệu; Dynamo chạy việc này ở ưu tiên thấp nhất để không ảnh hưởng khách, đổi lại từng mất gần một ngày mùa cao điểm (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf).",
        },
        {
          t: "Nhiều datacenter: replica ở mỗi DC, request thường dùng `LOCAL_QUORUM`.",
          why: "`LOCAL_QUORUM` chỉ chờ đa số replica trong DC của coordinator, nên không trả latency liên vùng (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
        },
        {
          t: "Giữ value nhỏ; blob lớn để ở object storage, kho chỉ giữ con trỏ.",
          why: "Suy luận: value lớn làm memtable đầy nhanh hơn và mỗi lần compaction chép lại toàn bộ byte của nó. Dynamo cũng chọn engine lưu theo cỡ object, vì BDB hợp object cỡ vài chục KB (https://www.allthingsdistributed.com/files/amazon-dynamo-sosp2007.pdf).",
        },
      ],
    },
  ],
});
