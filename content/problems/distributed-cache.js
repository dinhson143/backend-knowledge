BK.problem({
  id: "distributed-cache",
  level: 2,
  title: "Distributed Cache tự xây (kiểu Redis)",
  hi: "distributed-cache",
  summary: "Tự xây cụm cache key-value trong RAM: get/set/TTL, LRU khi đầy, chia key bằng consistent hashing, replica thay node chết và chịu được hot key.",
  topics: ["dist-cache", "caching", "consistent-hashing", "redis", "replication", "zookeeper-etcd", "gossip-failure-detection"],
  fr: [
    "`GET`, `SET`, `DEL` theo key; value là chuỗi byte",
    "Đặt TTL cho từng key; key hết hạn không bao giờ được trả về",
    "Khi RAM chạm giới hạn, loại key theo LRU thay vì từ chối ghi",
    "Thêm hoặc bớt node mà ứng dụng không phải đổi code",
  ],
  nfr: [
    {
      t: "p99 dưới 10 ms cho `GET` và `SET` trong cùng data center",
      why: "Cache nằm trên đường request của ứng dụng, chậm hơn DB thì vô nghĩa. Nên client gọi thẳng node giữ key, không qua proxy, và mọi thao tác trong node là O(1).",
    },
    {
      t: "Availability hơn consistency: đọc được dữ liệu cũ vài trăm ms vẫn chấp nhận",
      why: "Cache chỉ là bản sao, DB mới là nguồn sự thật. Chọn replication bất đồng bộ để ghi nhanh, đổi lại có thể mất vài write cuối khi node chết.",
    },
    {
      t: "Mở rộng tới ~1 TB và peak 100.000 request/s, thêm node chỉ dời một phần nhỏ key",
      why: "Dời gần hết key mỗi lần thêm node nghĩa là miss hàng loạt và DB nhận toàn bộ tải. Đây là lý do dùng consistent hashing thay cho `hash % N`.",
    },
    {
      t: "Một node chết hoặc một hot key không làm sập DB phía sau",
      why: "Miss dồn về DB là cách cache sự cố lan sang cả hệ thống. Replica thay node chết trong vài giây, hot key được chia tải trước khi chạm trần một node.",
    },
  ],
  capacity: "Giả định 1 TB dữ liệu, value trung bình 1 KB, tức ~1 tỷ key. Mỗi node 64 GB RAM nhưng `maxmemory` chỉ 48 GB, chừa 25% cho buffer replication và phân mảnh bộ nhớ: 1 TB / 48 GB ≈ 21, làm tròn lên 24 primary để có ~14% dư, cộng 24 replica thành 48 node. Đề cho peak 100.000 request/s; thiết kế dư ×3 cho tăng trưởng = 300.000/s, chia 24 primary ≈ 12.500/s mỗi node; giả định mỗi node chịu an toàn 50.000 ops/s nên RAM quyết định số node, không phải throughput. Một hot key chiếm 15% tải đó = 45.000/s dồn vào đúng một node, cộng tải sẵn có thành ~57.500/s, vượt trần 50.000.",
  entities: [
    "Entry (key, value, expireAt, con trỏ LRU prev/next)",
    "Node (id, địa chỉ, vai trò primary/replica, vnode token)",
    "RingConfig (epoch, token → node, primary → replica)",
    "Routing table trong client lib (bản sao RingConfig theo epoch)",
  ],
  api: [
    "GET key → value | nil",
    "SET key value [EX giây] → OK",
    "DEL key → 0 | 1",
    "Lỗi `WRONG_EPOCH {epoch}` khi client gửi tới node không còn giữ key, client tải lại ring",
    "Admin: POST /cluster/nodes { addr } và DELETE /cluster/nodes/{id} → epoch mới",
  ],
  hldWhy: [
    "**Client lib** giữ bản sao ring và tự hash key để gọi thẳng node giữ key, không tốn thêm một hop qua proxy.",
    "**Node** là một process giữ hashmap cộng danh sách LRU trong RAM, xử lý `GET`/`SET`/TTL đều O(1).",
    "**Replica** nhận luồng ghi bất đồng bộ từ primary để thay primary khi nó chết.",
    "**Config (etcd)** lưu ring kèm `epoch` tăng dần và lease của từng primary, client và node watch để thấy ngay khi ring đổi.",
    "**Controller** health check node từ nhiều điểm, chờ lease của primary hết hạn rồi mới promote replica và ghi epoch mới.",
  ],
  hld: {
    id: "hld-distributed-cache",
    title: "HLD — Distributed Cache tự xây",
    h: 460,
    scenario: "Client lib hash key trên ring để gọi thẳng node; controller thay primary chết bằng replica và tăng epoch.",
    context: "Theo dõi ô Config: mỗi lần topology đổi, `epoch` tăng và client chỉ tin ring có epoch mới nhất. DB nguồn chỉ bị chạm khi miss.",
    nodes: [
      { id: "app", x: 100, y: 170, label: "App + client lib", s: "ring epoch 7", w: 150 },
      { id: "db", x: 100, y: 350, label: "DB nguồn" },
      { id: "cfg", x: 400, y: 60, label: "Config (etcd)", s: "epoch 7", w: 140 },
      { id: "ctl", x: 650, y: 60, label: "Controller", s: "health check", w: 140 },
      { id: "n1", x: 400, y: 170, label: "Node A", s: "primary", w: 140 },
      { id: "n2", x: 400, y: 350, label: "Node B", s: "primary", w: 140 },
      { id: "r1", x: 650, y: 260, label: "Replica A'", s: "replica", w: 140 },
      { id: "r2", x: 650, y: 420, label: "Replica B'", s: "replica", w: 140 },
    ],
    links: [
      ["app", "cfg"],
      ["app", "n1"],
      ["app", "n2"],
      ["app", "db"],
      ["app", "r1"],
      ["n1", "r1"],
      ["n2", "r2"],
      ["ctl", "cfg"],
      ["ctl", "n1"],
      ["ctl", "r1"],
    ],
    variants: [
      {
        name: "GET, SET và miss",
        steps: [
          {
            note: "Client lib **watch ring** từ config, rồi tự định tuyến mọi request.",
            msgs: [
              ["app", "cfg", "watch ring"],
              ["cfg", "app", "epoch 7 · token → node", "ok"],
            ],
            detail: "Không có proxy nên không thêm hop và không có điểm nghẽn chung. Đổi lại mọi client phải dùng cùng hàm hash và cùng ring.",
          },
          {
            note: "`GET user:42`: hash key ra token, token rơi vào **Node A**, hit.",
            msgs: [
              ["app", "n1", "GET user:42"],
              ["n1", "app", "value", "ok"],
            ],
            lesson: "Một lần hash và một round-trip: latency cache gần bằng latency mạng.",
            detail: "Trong node, hashmap tìm entry O(1); entry được chuyển lên đầu danh sách LRU. Entry đã quá `expireAt` bị xoá ngay lúc đọc và trả nil.",
          },
          {
            note: "Miss: ứng dụng đọc DB rồi **SET kèm TTL** vào node giữ key.",
            msgs: [
              ["app", "n2", "GET product:9"],
              ["n2", "app", "nil", "warn"],
              ["app", "db", "SELECT product 9"],
              ["db", "app", "row", "ok"],
              ["app", "n2", "SET product:9 EX 300", "ok"],
            ],
            detail: "Cache không tự gọi DB: cache-aside giữ cache đơn giản và không biết schema. TTL giới hạn thời gian dữ liệu cũ còn sống nếu bỏ sót invalidate (xem Caching).",
          },
          {
            note: "Primary trả OK trước, rồi **đẩy bất đồng bộ** sang replica.",
            msgs: [
              ["n2", "r2", "luồng ghi · offset 1042"],
            ],
            set: { r2: "offset 1042" },
            lesson: "Replication bất đồng bộ giữ latency ghi thấp, đổi lại có cửa sổ mất write.",
            detail: "Replica áp dụng lệnh theo thứ tự offset. Khi đứt kết nối ngắn, replica xin tiếp từ offset cuối thay vì chép lại toàn bộ.",
          },
        ],
      },
      {
        name: "Node A chết",
        steps: [
          {
            note: "Node A ngừng trả lời; client **timeout ngắn** rồi coi là miss.",
            msgs: [
              ["app", "n1", "GET user:42", "err"],
              ["ctl", "n1", "health check", "err"],
            ],
            set: { n1: "không trả lời" },
            bad: ["n1"],
            detail: "Timeout cỡ vài chục ms để request không treo theo node chết. Miss tạm thời đi xuống DB, nên cần giới hạn số request đồng thời xuống DB.",
          },
          {
            note: "Controller xác nhận từ nhiều điểm, **promote** Replica A' và tăng epoch.",
            msgs: [
              ["ctl", "r1", "PROMOTE"],
              ["ctl", "cfg", "epoch 8: A' là primary", "ok"],
            ],
            set: { r1: "primary", cfg: "epoch 8" },
            good: ["r1"],
            detail: "Một lần check hỏng có thể chỉ là mạng chập chờn, nên đòi nhiều lần từ nhiều điểm. Controller còn chờ lease etcd của A hết hạn: A không gia hạn được lease thì đã tự ngừng nhận ghi.",
          },
          {
            note: "Client thấy **epoch 8** qua watch và gửi key của A sang A'.",
            msgs: [
              ["cfg", "app", "epoch 8"],
              ["app", "r1", "GET user:42"],
              ["r1", "app", "value", "ok"],
            ],
            set: { app: "ring epoch 8" },
            lesson: "Write chưa kịp sang replica thì mất; với cache, đó chỉ là thêm vài miss.",
            detail: "Cửa sổ mất write bằng độ trễ replication lúc A chết. Ứng dụng nào không chịu được mất write thì không nên dùng cache làm nơi lưu duy nhất.",
          },
          {
            note: "Node A sống lại với **epoch 7 cũ**: bị từ chối ghi, quay về làm replica.",
            msgs: [
              ["n1", "cfg", "đọc ring"],
              ["cfg", "n1", "epoch 8: bạn là replica", "warn"],
              ["r1", "n1", "đồng bộ lại toàn bộ"],
            ],
            set: { n1: "replica" },
            detail: "Lease lo trường hợp A còn sống nhưng bị cô lập; epoch lo trường hợp A quay lại sau đó. Dữ liệu cũ của A bị bỏ, chép lại từ A'.",
          },
        ],
      },
      {
        name: "Hot key",
        steps: [
          {
            note: "`product:1` nhận **45.000 request/s**, dồn hết vào Node A.",
            msgs: [
              ["app", "n1", "GET product:1 ×45k/s", "warn"],
            ],
            set: { n1: "CPU 100%" },
            bad: ["n1"],
            detail: "Thêm node không giúp gì vì một key luôn nằm trên đúng một node. Các key khác trên Node A cũng chậm theo.",
          },
          {
            note: "Client lib giữ **L1 trong RAM** cho key nóng với TTL 1 giây.",
            msgs: [
              ["app", "n1", "GET product:1 (1 lần/s mỗi instance)", "ok"],
            ],
            set: { n1: "CPU 30%", app: "L1: product:1" },
            good: ["n1"],
            lesson: "Hot key đọc nhiều: phục vụ từ RAM của ứng dụng, chấp nhận cũ tối đa 1 giây.",
            detail: "Với 200 instance ứng dụng, Node A chỉ còn nhận ~200 request/s cho key này. Key nào nóng do client tự đếm tần suất trong cửa sổ ngắn.",
          },
          {
            note: "Đọc phân tán thêm sang **replica** khi L1 chưa đủ.",
            msgs: [
              ["app", "r1", "GET product:1"],
              ["r1", "app", "value (có thể trễ)", "ok"],
            ],
            detail: "Replica có thể trễ vài ms đến vài trăm ms so với primary, hợp với NFR chấp nhận đọc dữ liệu cũ vài trăm ms. Hot key ghi nhiều thì cần cách khác: tách thành nhiều key con.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Chia key cho các node thế nào để thêm node không làm miss hàng loạt?",
      bad: "`hash(key) % N`.",
      good: "Consistent hashing: node và key cùng nằm trên một hash ring.",
      great: "Ring có vnode, cấu hình có epoch trong etcd, dời key dần theo từng dải.",
      why: {
        bad: "Đổi N từ 24 lên 25 thì gần như mọi key đổi node, tức gần như toàn bộ cache miss cùng lúc. DB nhận toàn bộ tải đọc và có thể sập.",
        good: "Thêm node chỉ dời key của một đoạn vòng. Nhưng mỗi node chỉ một điểm thì các đoạn dài ngắn lệch nhau, và node mới chỉ lấy tải từ đúng một hàng xóm.",
        great: "Nhiều token mỗi node làm dữ liệu chia đều, node mới nhận từng phần nhỏ từ nhiều node (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html). Epoch giúp client nhận ra ring đã cũ và tải lại. Redis Cluster chọn cách khác: 16384 hash slot cố định gán cho node, dời theo slot (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/).",
      },
    },
    {
      q: "Trong một node, TTL và LRU làm sao vẫn O(1)?",
      bad: "Quét toàn bộ key định kỳ để xoá key hết hạn và tìm key cũ nhất.",
      good: "Hashmap cộng danh sách liên kết đôi cho LRU; kiểm TTL lúc đọc.",
      great: "Hết hạn lười cộng quét mẫu ngẫu nhiên; LRU xấp xỉ bằng lấy mẫu để tiết kiệm RAM.",
      why: {
        bad: "Mỗi primary giữ khoảng 40 triệu key (1 tỷ key chia 24 node), nên mỗi vòng quét toàn bộ chặn hoặc tranh CPU với request thật. p99 vượt xa mục tiêu 10 ms ngay trong lúc quét.",
        good: "Đọc, ghi và loại key cuối danh sách đều O(1). Nhưng key hết hạn mà không ai đọc thì nằm mãi trong RAM, và hai con trỏ mỗi key tốn bộ nhớ.",
        great: "Redis xoá key khi bị đọc lúc đã hết hạn, và định kỳ thử ngẫu nhiên vài key có TTL để dọn key không ai đọc (https://redis.io/docs/latest/commands/expire/). LRU của Redis lấy mẫu vài key (`maxmemory-samples` mặc định 5) rồi loại key lâu chưa dùng nhất, vì LRU chính xác tốn thêm bộ nhớ (https://redis.io/docs/latest/develop/reference/eviction/).",
      },
    },
    {
      q: "Primary chết thì ai thay, và làm sao tránh hai primary?",
      bad: "Client tự chuyển sang node khác khi gọi lỗi.",
      good: "Replica bất đồng bộ, health check thấy primary chết thì promote.",
      great: "Primary giữ lease, tự ngừng ghi khi mất lease; controller promote sau khi lease hết hạn, kèm epoch mới.",
      why: {
        bad: "Mỗi client tự quyết theo góc nhìn riêng, nên client đứt mạng có thể ghi sang node sai và hai nơi cùng nhận ghi cho một key.",
        good: "Đúng hướng, nhưng primary bị cô lập mạng vẫn sống và vẫn nhận ghi từ client cùng phía, nên có lúc hai primary. Xem Gossip & Failure Detection.",
        great: "Lease etcd hết hạn khi không nhận keepalive trong TTL (https://etcd.io/docs/v3.5/learning/api/), nên primary bị cô lập tự ngừng ghi trước khi replica được promote, còn epoch chặn node cũ quay lại nhận ghi. Redis Cluster đạt cùng mục tiêu mà không cần etcd: đa số primary phải đánh dấu node là FAIL mới failover, và phía thiểu số ngừng nhận ghi sau `NODE_TIMEOUT` (https://redis.io/docs/latest/operate/oss_and_stack/reference/cluster-spec/). Vẫn còn cửa sổ mất write vì replication bất đồng bộ (`WAIT` chỉ giảm rủi ro, https://redis.io/docs/latest/commands/wait/) và vì node bị pause quá TTL vẫn tưởng mình giữ lease (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html); cache chấp nhận được vì DB mới là nguồn đúng.",
      },
    },
    {
      q: "Một key nhận 45.000 request/s, node giữ nó quá tải?",
      bad: "Thêm node vào cụm.",
      good: "Cho phép đọc hot key từ replica.",
      great: "Phát hiện hot key, cache L1 phía client có invalidation, tách key con khi ghi nhiều.",
      why: {
        bad: "Một key luôn hash về đúng một node, nên thêm node chỉ giúp các key khác. Node đó vẫn nhận 45.000 request/s.",
        good: "Mỗi replica gánh một phần tải đọc, nhưng tải chỉ giảm theo số bản sao: một replica thì mỗi node vẫn nhận ~22.500 request/s cho riêng key này. Dữ liệu đọc từ replica cũng có thể trễ so với primary.",
        great: "L1 trong RAM ứng dụng với TTL 1 giây đưa tải của key này từ 45.000 xuống ~200 request/s khi có 200 instance; Redis 6 hỗ trợ tracking để server gửi invalidation khi key đổi (https://redis.io/docs/latest/develop/reference/client-side-caching/). Hot key ghi nhiều, như bộ đếm, tách thành `key#0..key#7` trên các node khác nhau rồi cộng khi đọc. Xem Distributed Cache.",
      },
    },
  ],
  sims: ["hash-ring", "redis-cluster", "cache-aside", "stampede"],
  tiers: [
    {
      title: "Một node: hashmap, TTL, LRU",
      angle: "Chạy đúng trên một máy trước khi nghĩ tới phân tán.",
      points: [
        {
          t: "Hashmap giữ entry, danh sách liên kết đôi giữ thứ tự LRU.",
          why: "Đọc thì chuyển entry lên đầu, đầy thì bỏ entry ở cuối, đều O(1). Đây cũng là bài LRU Cache kinh điển trong vòng coding.",
        },
        {
          t: "Mỗi entry lưu `expireAt` tuyệt đối; đọc thấy quá hạn thì xoá và trả nil.",
          why: "Lưu thời điểm tuyệt đối thay vì số giây còn lại nên không phải cập nhật theo thời gian. Key không ai đọc cần thêm một vòng dọn nền.",
        },
        {
          t: "Đặt `maxmemory` thấp hơn RAM máy và chọn rõ: loại key hay từ chối ghi.",
          why: "Cache thuần thì loại theo LRU; nếu chọn không loại, Redis trả lỗi cho lệnh ghi khi đầy (xem Redis chuyên sâu). Chừa RAM cho buffer replication và phân mảnh.",
        },
      ],
    },
    {
      title: "Nhiều node chia nhau 1 TB",
      angle: "Một máy không đủ RAM: chia key ra 24 primary mà không thêm hop.",
      points: [
        {
          t: "Consistent hashing có vnode; client lib tự định tuyến theo ring.",
          why: "Thêm node chỉ dời một phần nhỏ key nên hit ratio không rơi đột ngột (xem Consistent Hashing). Định tuyến ở client giữ một round-trip mỗi request.",
        },
        {
          t: "Ring kèm `epoch` lưu trong etcd; client và node watch để cập nhật.",
          why: "Node nhận request với epoch cũ trả `WRONG_EPOCH` để client tải lại ring thay vì đọc nhầm node (xem ZooKeeper & etcd).",
        },
        {
          t: "Giữ kết nối lâu và pipeline nhiều lệnh trên một kết nối.",
          why: "Ở mức vài ms, chi phí mở kết nối TCP và chờ từng round-trip chiếm phần lớn latency. Pipeline gửi nhiều lệnh rồi đọc trả lời một lần, tiết kiệm cả RTT lẫn syscall (https://redis.io/docs/latest/develop/using-commands/pipelining/).",
        },
      ],
    },
    {
      title: "Node chết vẫn không dồn tải về DB",
      angle: "Hỏi điều gì xảy ra khi node, mạng hay cả vùng ring hỏng, thay vì khi mọi thứ chạy tốt.",
      points: [
        {
          t: "Mỗi primary có replica ở zone khác; controller promote khi xác nhận chết.",
          why: "Replica khác zone thì một zone mất điện không mất cả primary lẫn replica. Controller chạy nhiều bản, chỉ bản giữ lease mới được quyết định failover (xem Replication & Failover).",
        },
        {
          t: "Timeout client ngắn và giới hạn số request đồng thời xuống DB khi miss.",
          why: "Node chết biến 1/24 key thành miss cùng lúc. Gộp các miss cùng key thành một truy vấn và chặn trần đồng thời để DB không sập theo (xem mô phỏng Cache stampede và single flight).",
        },
        {
          t: "etcd mất đa số: đọc vẫn chạy theo ring cuối cùng, ghi bị từ chối tới khi etcd hồi phục.",
          why: "Primary không gia hạn được lease nên tự ngừng ghi, tránh hai primary cùng nhận ghi trong lúc không ai điều phối. Với cache, ghi lỗi chỉ là thêm miss vì ứng dụng vẫn đọc được DB. etcd chạy 3 hoặc 5 bản trải trên nhiều zone để mất một zone vẫn còn đa số.",
        },
      ],
    },
    {
      title: "Ai được đọc, và đo gì",
      angle: "Từ \"chạy đúng\" sang \"không bị lạm dụng và biết khi nào sắp hỏng\".",
      points: [
        {
          t: "TLS giữa client và node; mỗi service một credential, chỉ truy cập prefix key của mình.",
          why: "Cache dùng chung giữ session, token, dữ liệu cá nhân. Redis ACL giới hạn lệnh và mẫu key theo user (https://redis.io/docs/latest/operate/oss_and_stack/management/security/acl/). Mẫu key không chặn lệnh toàn keyspace như `FLUSHALL`, nên phải bỏ riêng các lệnh đó.",
        },
        {
          t: "Giới hạn kích thước value và chặn lệnh quét toàn bộ trên cụm production.",
          why: "Một value lớn chặn luồng xử lý của node trong lúc ghi đọc, và lệnh quét mọi key làm node đứng hình. Chặn ở client lib rẻ hơn dọn sự cố.",
        },
        {
          t: "Metric theo node: hit ratio, eviction/s, RAM, p99 latency, top key nóng.",
          why: "Eviction tăng trong khi hit ratio giảm nghĩa là thiếu RAM. Top key nóng lấy mẫu ở client để báo trước khi một node chạm trần.",
        },
      ],
    },
    {
      title: "Thêm node, nâng cấp mà cache vẫn nóng",
      angle: "Hệ thống đã chạy: thay đổi topology và chi phí RAM phải làm khi đang có tải.",
      points: [
        {
          t: "Dời key theo từng dải: đọc thử node mới, miss thì đọc node cũ, xong mới chuyển epoch.",
          why: "Node mới vào ring rỗng thì toàn bộ dải của nó miss cùng lúc. Đọc kép trong thời gian chuyển giữ hit ratio, đổi lại thêm một round-trip khi miss.",
        },
        {
          t: "Nâng cấp cuốn chiếu: replica trước, rồi failover chủ động sang replica đã nâng cấp.",
          why: "Primary dừng nhận ghi, replica bắt kịp offset rồi mới đổi vai, nên không mất write như khi node chết đột ngột. Redis Cluster làm đúng trình tự này với `CLUSTER FAILOVER` (https://redis.io/docs/latest/commands/cluster-failover/).",
        },
        {
          t: "Chọn số RAM theo đường cong hit ratio, không theo kích thước toàn bộ dữ liệu.",
          why: "Truy cập cache thường lệch: phần nhỏ key nhận phần lớn truy cập. Đo hit ratio khi giảm `maxmemory` dần trên một phần cụm để biết điểm thêm RAM không còn đáng.",
        },
      ],
    },
  ],
});
