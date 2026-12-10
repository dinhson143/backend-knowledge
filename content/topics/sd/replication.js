BK.topic({
  id: "replication",
  track: "sd",
  section: "sd-core",
  title: "Replication & Failover",
  goal: "Chọn leader–follower, multi-leader hay quorum và xử lý replica lag",
  needs: ["core-db"],
  tldr: {
    t: "Replication giữ nhiều bản sao để **fault tolerance** và **scale đọc**. Đồng bộ: an toàn, ghi chậm. Bất đồng bộ (mặc định PostgreSQL): nhanh, failover dễ mất commit cuối.",
    why: "Fault tolerance là chịu được lỗi máy. Mọi đánh đổi đến từ một câu hỏi: leader trả \"ok\" **trước** hay **sau** khi bản sao có thay đổi. Trả trước thì leader chết đúng lúc đó là mất.",
  },
  story: {
    problem: "Một DB là SPOF: máy hỏng thì dừng, ổ hỏng thì mất, đọc tăng 10 lần thì không gánh nổi.",
    idea: "Leader nhận ghi, gửi log thay đổi (WAL, binlog) cho follower áp lại; leader chết thì đưa follower lên.",
    tradeoff: "Bản sao bất đồng bộ luôn trễ, failover có thể sinh **hai leader**, nhiều nơi ghi thì phải giải xung đột.",
  },
  diagrams: [
    {
      src: "content/svg/replication-three-models.svg",
      caption: "Single-leader trễ ở standby, multi-leader sinh xung đột, leaderless N=3 W=2 R=2 luôn giao nhau một node.",
      source: "https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html",
    },
  ],
  sections: [
    {
      title: "Ba mô hình replication",
      intro: "Ba mô hình khác nhau ở một điểm: ai được nhận ghi.",
      table: {
        head: ["Mô hình", "Ai nhận ghi", "Hợp khi", "Cái giá"],
        rows: [
          {
            cells: [
              "Single-leader (primary–replica)",
              "Một leader nhận mọi ghi; follower chỉ đọc.",
              "Mặc định của PostgreSQL, MySQL; đa số bài system design.",
              "Ghi giới hạn ở một máy; failover có độ trễ và rủi ro.",
            ],
            why: "Một leader thì mọi ghi có một thứ tự duy nhất, follower chỉ cần áp log theo thứ tự đó nên không bao giờ xung đột. Muốn scale ghi thì phải shard, không phải thêm replica. Biến thể xếp replica thành chuỗi: xem Chain Replication & CRAQ.",
          },
          {
            cells: [
              "Multi-leader",
              "Nhiều leader, thường mỗi region một.",
              "Ghi nhiều region với latency thấp, app offline-first.",
              "Hai nơi sửa cùng bản ghi thì xung đột, phải giải.",
            ],
            why: "Hai leader có thể nhận hai thay đổi trái nhau cho cùng một dòng trước khi thấy nhau, và không có thứ tự chung để biết cái nào \"sau\". PostgreSQL logical replication vẫn áp `UPDATE` đụng dòng vừa bị nơi khác sửa và chỉ ghi log `update_origin_differs`. Trùng unique key thì replication dừng tới khi sửa tay (https://www.postgresql.org/docs/current/logical-replication-conflicts.html).",
          },
          {
            cells: [
              "Leaderless (kiểu Dynamo)",
              "Client ghi vào nhiều node cùng lúc.",
              "Cần luôn ghi được, chịu node chết (Dynamo, Cassandra).",
              "Đọc phải hỏi nhiều node; xung đột giải bằng version hoặc LWW.",
            ],
            why: "Không có leader nên không có failover: node chết thì client ghi vào node khác. Bài viết về Dynamo mô tả mục tiêu thiết kế \"always writeable\" và đẩy việc giải xung đột sang lúc đọc (https://www.allthingsdistributed.com/2007/10/amazons_dynamo.html).",
          },
        ],
      },
    },
    {
      title: "Leader gửi gì cho follower: ba định dạng log",
      intro: "Cùng là single-leader, log replication có thể chứa câu lệnh, byte trên đĩa hoặc thay đổi theo dòng.",
      table: {
        head: ["Định dạng", "Log chứa gì", "Được gì", "Mất gì"],
        rows: [
          {
            cells: [
              "Statement-based",
              "Câu SQL leader đã chạy; follower chạy lại câu đó.",
              "Log nhỏ: một câu có thể sửa hàng nghìn dòng.",
              "Câu không tất định cho kết quả khác nhau trên mỗi replica.",
            ],
            why: "Không tất định nghĩa là kết quả phụ thuộc lúc chạy hay máy chạy: `RAND()`, `UUID()`, hoặc `UPDATE … LIMIT` không có thứ tự dòng rõ ràng. MySQL gắn cờ \"unsafe\" cho các câu này; ở chế độ `MIXED` nó tự ghi chúng theo dòng, còn mặc định là row-based (https://dev.mysql.com/doc/refman/8.4/en/replication-rbr-safe-unsafe.html, https://dev.mysql.com/doc/refman/8.4/en/replication-formats.html).",
          },
          {
            cells: [
              "WAL vật lý (physical)",
              "Chính WAL dùng để chống crash: byte nào đổi ở block nào.",
              "Follower chỉ áp byte, không chạy lại SQL nên nhanh và tất định.",
              "Gắn chặt định dạng lưu trữ nên khó chạy hai phiên bản khác nhau.",
            ],
            why: "PostgreSQL streaming replication là kiểu này: nó sao chép theo địa chỉ block và từng byte. Follower phải hiểu đúng định dạng trên đĩa của leader, nên muốn nhân bản giữa hai major version khác nhau thì PostgreSQL chỉ ra logical replication (https://www.postgresql.org/docs/current/logical-replication.html).",
          },
          {
            cells: [
              "Logical (row-based)",
              "Mỗi dòng bị thêm, sửa, xoá kèm giá trị mới và khoá định danh dòng.",
              "Tách khỏi storage engine nên chạy được giữa các phiên bản.",
              "Ghi nhiều dòng thì log lớn, tốn băng thông hơn statement.",
            ],
            why: "Dòng được nhận diện bằng replica identity, thường là primary key. PostgreSQL logical replication liệt kê việc nhân bản giữa hai major version hoặc hai hệ điều hành là mục đích chính (https://www.postgresql.org/docs/current/logical-replication.html). Log dạng dòng cũng dễ cho hệ thống ngoài đọc, nên nó là nền của change data capture (CDC).",
          },
        ],
      },
    },
    {
      title: "Đồng bộ hay bất đồng bộ trong PostgreSQL",
      points: [
        {
          t: "**Mặc định là bất đồng bộ** — streaming replication trả \"ok\" trước khi standby có thay đổi.",
          why: "Bất đồng bộ không làm chậm ghi và standby chết không chặn primary. Độ trễ thường dưới 1 giây nếu standby theo kịp (https://www.postgresql.org/docs/current/warm-standby.html); primary chết trong khoảng trễ đó thì commit chưa sang standby mất khi failover.",
        },
        {
          t: "**Bật đồng bộ** — đặt `synchronous_standby_names` để primary chờ standby xác nhận.",
          why: "Cấu hình này chọn standby nào là đồng bộ; primary chỉ trả \"ok\" cho commit sau khi standby đó xác nhận theo mức `synchronous_commit` ở dưới.",
        },
        {
          t: "**`synchronous_commit` chọn mức chờ** — khi có standby đồng bộ, chọn `remote_write`, `on` (mặc định) hay `remote_apply`.",
          why: "`remote_write` chờ standby ghi vào file system (chưa chắc tới đĩa): sống sót khi process standby chết, không khi OS standby sập. `on` chờ standby flush xuống đĩa, chỉ mất dữ liệu khi primary lẫn mọi standby đồng bộ cùng hỏng ổ. `remote_apply` chờ standby áp xong để query trên standby thấy ngay, đổi lại commit chậm hơn nhiều. Tham số đặt được theo từng transaction, nên chỉ giao dịch tiền cần chạy đồng bộ (https://www.postgresql.org/docs/current/runtime-config-wal.html).",
        },
      ],
    },
    {
      title: "Replica lag và session guarantees",
      intro: "Session guarantee là bảo đảm cho từng phiên đọc ghi của một client, không cho cả hệ thống. Replica lag làm vỡ mỗi bảo đảm theo một kiểu riêng.",
      points: [
        {
          t: "**Chỉ luồng chịu được lag mới đọc replica**; luồng ghi và đọc-trước-khi-ghi luôn ở leader.",
          why: "Cách tách writer pool và reader pool ở tầng ứng dụng, và chặn ghi nhầm bằng read-only transaction: xem Scaling Reads.",
        },
      ],
      table: {
        head: ["Bảo đảm", "Đòi gì", "Lag làm vỡ thế nào", "Cách giữ khi đọc replica"],
        rows: [
          {
            cells: [
              "Read-your-writes",
              "Phiên đọc thấy mọi lần ghi trước đó của chính nó.",
              "User sửa profile xong, reload rơi vào replica chưa áp nên thấy bản cũ.",
              "Đọc leader vài giây sau khi ghi, hoặc chờ replica áp tới LSN lần ghi.",
            ],
            why: "Mỗi replica áp log tới một vị trí khác nhau tại cùng thời điểm, nên đọc ở đâu thì thấy trạng thái tại vị trí đó. Lỗi chỉ xuất hiện khi đọc ngay sau ghi hoặc khi lag tăng lúc tải cao, nên rất khó tái hiện khi test. Route về leader theo thời gian là đoán: lag vượt ngưỡng thì lỗi quay lại. So vị trí log (LSN, vị trí trong WAL) chắc hơn, như ở mục Chữa read-your-writes bằng LSN.",
          },
          {
            cells: [
              "Monotonic reads",
              "Lần đọc sau không thấy trạng thái cũ hơn lần đọc trước.",
              "Hai lần đọc rơi vào hai replica trễ khác nhau, dữ liệu như quay ngược.",
              "Gắn mỗi user vào một replica cố định, chọn theo hash của user id.",
            ],
            why: "Monotonic reads đòi đọc sau không được thấy trạng thái cũ hơn đọc trước (https://jepsen.io/consistency/models/monotonic-reads). Một replica chỉ áp log tiến lên, không lùi, nên các lần đọc của cùng một user trên replica đó không đi lùi. Replica đó chết thì user chuyển sang replica khác và có thể lùi một lần.",
          },
          {
            cells: [
              "Consistent prefix",
              "Người đọc thấy chuỗi ghi theo đúng thứ tự đã xảy ra, không nhảy cóc.",
              "Câu trả lời hiện trước câu hỏi do hai partition trễ khác nhau.",
              "Ghi các bản ghi có quan hệ nhân quả vào cùng một partition.",
            ],
            why: "Consistent prefix đòi người đọc thấy một đoạn đầu liên tục của chuỗi ghi theo đúng thứ tự (https://www.microsoft.com/en-us/research/publication/replicated-data-consistency-explained-through-baseball/). Lỗi hay gặp khi câu hỏi và câu trả lời nằm ở hai partition, mỗi partition sao chép độc lập và trễ khác nhau. Trong một partition log được áp đúng thứ tự, nên gom về một partition là đủ.",
          },
          {
            cells: [
              "Writes-follow-reads",
              "Lần ghi dựa trên dữ liệu đã đọc phải hiện ra sau dữ liệu đó.",
              "Câu trả lời ghi ở leader khác, có nơi thấy nó trước bài gốc.",
              "Single-leader tự có; multi-leader phải gửi kèm phụ thuộc theo lần ghi.",
            ],
            why: "Terry và cộng sự đặt ra bảo đảm này trong dự án Bayou: lần ghi phải được lan truyền sau các lần đọc mà nó phụ thuộc (https://www.cs.utexas.edu/users/dahlin/Classes/GradOS/papers/SessionGuaranteesPDIS.pdf), và Jepsen gọi nó là session causality (https://jepsen.io/consistency/models/writes-follow-reads). Khác consistent prefix ở chỗ phụ thuộc đến từ những gì phiên đã đọc, không phải từ thứ tự hai lần ghi. Single-leader tự có vì replica chỉ nhận dữ liệu từ leader, nên leader đã có mọi thứ replica có và log xếp lần ghi mới sau chúng. Với multi-leader hay leaderless, nơi nhận lần ghi có thể chưa có bài gốc. Khi đó lần ghi mang theo phụ thuộc (ví dụ version vector, mỗi leader một bộ đếm), nơi nhận chờ đủ rồi mới áp.",
          },
        ],
      },
    },
    {
      title: "Chữa read-your-writes bằng LSN (PostgreSQL 19)",
      intro: "Nhớ vị trí log của lần ghi rồi bắt standby chờ tới đó, thay vì đoán thời gian. PostgreSQL 19 có sẵn cách này.",
      flow: true,
      points: [
        {
          t: "**Ghi và commit trên primary** — user ghi, transaction commit trên primary như bình thường.",
          why: "Mọi ghi vẫn đi qua leader, nên có đúng một vị trí log (LSN) đánh dấu lần ghi này.",
        },
        {
          t: "**Lấy LSN của lần ghi** — chạy `pg_current_wal_insert_lsn()` trên primary sau commit, trả LSN cho phía đọc.",
          why: "LSN là vị trí trong WAL, nên nó là mốc tuyệt đối: standby nào đã áp tới LSN này thì có mọi thay đổi trước đó, kể cả lần ghi của user.",
        },
        {
          t: "**Chờ standby áp tới LSN** — trước khi đọc, chạy `WAIT FOR LSN '…'` trên standby.",
          why: "Lệnh này chặn tới khi standby đã áp xong LSN, nên lần đọc ngay sau không thể thấy trạng thái cũ hơn lần ghi. Chắc chắn hơn route theo thời gian vì không phụ thuộc lag lúc đó là bao nhiêu (https://www.postgresql.org/docs/current/warm-standby.html, mục Read-Your-Writes Consistency).",
        },
        {
          t: "**Đọc trên standby** — lúc này đọc từ standby cho kết quả có lần ghi của user.",
          why: "Người khác không cần chờ, vẫn đọc replica bình thường; chỉ luồng cần read-your-writes mới trả giá chờ LSN.",
        },
      ],
    },
    {
      title: "Failover",
      intro: "Failover là ba việc nối tiếp khi leader chết. PostgreSQL không tự làm: cần công cụ ngoài.",
      flow: true,
      points: [
        {
          t: "**Phát hiện leader chết** — thường bằng timeout heartbeat.",
          why: "Timeout ngắn thì một lần GC pause hay mạng chập chờn cũng gây failover không cần thiết; timeout dài thì downtime dài.",
        },
        {
          t: "**Chọn follower mới** — thường là follower có log mới nhất.",
          why: "Với replication bất đồng bộ, follower mới có thể thiếu vài commit cuối: các commit đó mất, hoặc xung đột khi leader cũ quay lại. Chọn follower có log mới nhất giảm lượng mất nhưng không loại bỏ nó.",
        },
        {
          t: "**Chuyển client sang leader mới** — đổi địa chỉ ghi để client gửi ghi tới leader mới.",
          why: "Nếu leader cũ chưa chết hẳn mà client cũ vẫn ghi vào nó, hệ thống có hai leader cùng lúc (split brain). Cách chặn tình huống này nằm ở mục ngay sau.",
        },
      ],
    },
    {
      title: "Split brain",
      points: [
        {
          t: "**Hai leader cùng nhận ghi** — leader cũ chỉ bị cô lập, chưa chết, nên vẫn nhận ghi khi leader mới đã lên.",
          why: "Hai lịch sử ghi khác nhau ra đời song song, và không có cách gộp tự động.",
        },
        {
          t: "**STONITH** (Shoot The Other Node In The Head) — buộc leader cũ ngừng hẳn trước khi leader mới nhận ghi.",
          why: "Không thể chờ leader cũ tự biết mình bị thay, vì nó đang bị cô lập và không trả lời lệnh; cách thường dùng là cắt điện, hoặc chặn mạng và storage (https://clusterlabs.org/projects/pacemaker/doc/2.1/Pacemaker_Explained/html/fencing.html). Thiếu bước này thì hai bên cùng tưởng mình là primary và mất dữ liệu (https://www.postgresql.org/docs/current/warm-standby-failover.html).",
        },
        {
          t: "**Cách chặn** — tước quyền ghi của leader cũ, hoặc chỉ cho leader được đa số node công nhận ghi.",
          why: "Tước quyền có thể là rút IP hoặc fencing token: số do dịch vụ consensus tăng mỗi lần cấp quyền. Storage nhớ số lớn nhất đã thấy và từ chối ghi mang số nhỏ hơn (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html). Cách đa số đúng vì hai phía của một network partition không thể cùng có đa số. Xem Distributed Lock.",
        },
      ],
    },
    {
      title: "Failover tự động với Patroni",
      intro: "Patroni là công cụ ngoài làm failover cho PostgreSQL. Quyền làm primary là một leader key có TTL trong DCS.",
      flow: true,
      points: [
        {
          t: "**Primary gia hạn leader key** — mỗi vòng lặp, primary cập nhật leader key trong DCS để giữ quyền ghi.",
          why: "DCS (distributed configuration store) là kho cấu hình dùng consensus như etcd, Consul, ZooKeeper hoặc Kubernetes, chạy 3 hoặc 5 node để tự chịu lỗi. Mặc định vòng lặp chạy mỗi 10 giây (`loop_wait`) và key sống 30 giây (`ttl`) (https://patroni.readthedocs.io/en/latest/dynamic_configuration.html).",
        },
        {
          t: "**Gia hạn lỗi thì tự demote** — primary mất kết nối DCS tự chuyển Postgres về read-only trước khi key hết hạn.",
          why: "Patroni chỉ cho node chạy Postgres làm primary khi nó cập nhật được leader key. Hạ cấp trước lúc key hết hạn bảo đảm leader cũ ngừng ghi trước khi ai đó nhận key, nên không có hai primary (https://patroni.readthedocs.io/en/latest/dcs_failsafe_mode.html). Nếu chính Patroni treo vì lỗi, hết bộ nhớ hay máy quá tải thì không ai demote Postgres. Watchdog của Linux là lớp fencing cuối: Patroni ngừng gửi keepalive thì watchdog reset cả máy. Mặc định Patroni đặt watchdog hết hạn sớm hơn leader key 5 giây, nên máy bị reset trước khi replica khác kịp giành key (https://patroni.readthedocs.io/en/latest/watchdog.html).",
        },
        {
          t: "**Key hết hạn sau `ttl`** — các replica khoẻ tranh nhau giành leader key trong DCS.",
          why: "DCS chỉ cho một node tạo key thành công, nên consensus của DCS thay cho việc các node Postgres tự bầu nhau. Replica trễ quá `maximum_lag_on_failover` byte bị loại để failover không làm mất quá nhiều commit (https://github.com/patroni/patroni/blob/master/docs/README.rst).",
        },
        {
          t: "**Node giành được key promote** — replica đó thành primary, các replica còn lại chuyển sang replicate từ nó.",
          why: "Patroni yêu cầu giữ `loop_wait + 2 * retry_timeout <= ttl` để primary kịp tự demote trước khi key hết hạn. Lỗi DCS ngắn hơn `retry_timeout` không gây demote.",
        },
        {
          t: "**Primary cũ quay lại làm replica** — Patroni chạy `pg_rewind` để bỏ phần lịch sử lệch rồi cho nó theo primary mới.",
          why: "Với các file dữ liệu sẵn có, `pg_rewind` chỉ chép những block đã đổi kể từ chỗ lịch sử WAL của hai node tách nhau, nên nhanh hơn dựng replica từ base backup mới (https://www.postgresql.org/docs/current/app-pgrewind.html). Nó cần cluster bật data checksums hoặc `wal_log_hints = on`. Rewind lỗi thì `remove_data_directory_on_rewind_failure` cho Patroni xoá data directory và dựng lại replica (https://patroni.readthedocs.io/en/latest/yaml_configuration.html). Các commit chỉ primary cũ có bị bỏ đi: đó chính là dữ liệu mất của failover bất đồng bộ.",
        },
      ],
    },
    {
      title: "Quorum khi không có leader",
      points: [
        {
          t: "**Quorum R + W > N** — mỗi key có N bản sao; ghi cần W node xác nhận, đọc hỏi R node.",
          why: "R + W > N nghĩa là tập node đọc và tập node ghi luôn giao nhau ít nhất một node, nên lần đọc chạm ít nhất một bản có ghi mới nhất.",
        },
        {
          t: "**Sloppy quorum** — Dynamo ghi vào N node khoẻ đầu tiên, không nhất thiết N node \"đúng\".",
          why: "Danh sách ưu tiên của key có thể gồm node đang hỏng, nên Dynamo bỏ qua chúng để luôn ghi được. Các node ghi tạm có thể không nằm trong tập R node mà lần đọc sau hỏi, nên đọc vẫn có thể thấy bản cũ cho tới khi handoff xong.",
        },
        {
          t: "**Hinted handoff** — node thay thế giữ bản ghi kèm gợi ý về node gốc, rồi trả lại khi node gốc sống lại.",
          why: "Xem Anti-entropy & read repair cho cách replica lệch hội tụ khi hint không đủ.",
        },
      ],
    },
    {
      title: "Giải xung đột khi nhiều nơi cùng ghi",
      points: [
        {
          t: "**LWW** (last-writer-wins) — giữ bản có timestamp lớn hơn.",
          why: "LWW gọn nhưng âm thầm bỏ ghi: hai lần ghi đồng thời không có cái nào thật sự \"sau\", timestamp chỉ chọn theo đồng hồ từng máy (vốn lệch nhau).",
        },
        {
          t: "**Vector clock** — phát hiện hai phiên bản ghi đồng thời và trả cả hai cho app gộp.",
          why: "Vector clock là danh sách cặp (node, bộ đếm) nên biết hai bản có quan hệ trước–sau hay đồng thời; đổi lại đẩy việc gộp sang app. Ví dụ là giỏ hàng của Dynamo.",
        },
        {
          t: "**CRDT** — kiểu dữ liệu tự gộp được mà không cần chọn bản thắng.",
          why: "Mọi bản sao áp các thay đổi theo thứ tự bất kỳ vẫn hội tụ về cùng một giá trị, nên không cần app can thiệp.",
        },
      ],
    },
    {
      title: "Replication không thay backup",
      points: [
        {
          t: "**Thay đổi sai cũng được replicate** — lệnh `DELETE` nhầm hay migration hỏng đến mọi bản sao trong vài trăm mili giây.",
          why: "Replication bảo vệ khỏi hỏng máy chứ không khỏi hỏng dữ liệu. Muốn quay về trạng thái trước sự cố cần backup kèm WAL archive (point-in-time recovery).",
        },
      ],
    },
  ],
  table2Title: "Các công nghệ đã học replicate thế nào",
  table2: {
    head: ["Công nghệ", "Cách replicate", "Điều cần nhớ"],
    rows: [
      {
        cells: [
          "PostgreSQL",
          "Single-leader, streaming WAL, mặc định bất đồng bộ.",
          "`synchronous_commit` chọn mức chờ; failover cần công cụ ngoài.",
        ],
        why: "Standby có thể nhận query đọc (hot standby), nên replica vừa làm bản sao vừa scale đọc.",
      },
      {
        cells: [
          "Kafka",
          "Một leader mỗi partition cùng tập ISR.",
          "Commit khi mọi replica trong ISR đã có; `min.insync.replicas` chỉ tác dụng với `acks=all`.",
        ],
        why: "Kafka không dùng quorum đa số: đa số cần 2f+1 bản để chịu f lỗi, còn ISR chỉ cần f+1 bản. Đổi lại, một replica chậm trong ISR làm chậm commit. Khi mọi replica chết, Kafka mặc định chờ một replica trong ISR quay lại thay vì bầu replica lệch (`unclean.leader.election.enable`). Đó là chọn consistency hơn availability (https://kafka.apache.org/44/design/design/#replication).",
      },
      {
        cells: [
          "Redis",
          "Master–replica bất đồng bộ.",
          "`WAIT n timeout` chờ n replica nhận ghi, nhưng không cho strong consistency.",
        ],
        why: "Tài liệu `WAIT` nói rõ: failover qua Sentinel hay Cluster chỉ cố gắng chọn replica tốt nhất, nên vẫn có thể mất một ghi đã được replicate đồng bộ tới nhiều replica (https://redis.io/docs/latest/commands/wait/).",
      },
      {
        cells: [
          "Cassandra (kế thừa Dynamo)",
          "N bản sao theo consistent hashing; mọi replica nhận ghi cho key nó giữ.",
          "Chọn `ONE`, `QUORUM` hay `ALL` mỗi thao tác; xung đột giải bằng LWW.",
        ],
        why: "Ghi luôn được gửi tới **mọi** replica; consistency level chỉ quyết định coordinator chờ bao nhiêu phản hồi. Tập đọc và tập ghi giao nhau thì mọi ghi đã xác nhận đều thấy được ở lần đọc sau. Mỗi thay đổi mang timestamp và bản mới nhất thắng, nên đúng đắn phụ thuộc đồng hồ các máy được đồng bộ (https://cassandra.apache.org/doc/latest/cassandra/architecture/dynamo.html).",
      },
    ],
  },
  tips: [
    {
      t: "Vẽ \"Primary + 2 Read Replica\" thì nói: đồng bộ hay không, failover mất bao nhiêu dữ liệu, luồng read-your-writes đọc ở đâu.",
      why: "Replica không miễn phí: nó đổi độ trễ ghi hoặc độ tươi của dữ liệu, và interviewer sẽ hỏi tiếp đúng ba câu này.",
    },
    {
      t: "Hệ lớn dùng cả hai: replication cho **fault tolerance và scale đọc**, sharding cho **scale ghi và dung lượng**.",
      why: "Thêm replica không giúp ghi vì mọi ghi vẫn qua một leader. Nhầm hai thứ này là lỗi phổ biến khi interviewer hỏi \"ghi tăng 10 lần thì sao\".",
    },
  ],
  cards: [
    [
      "Bất đồng bộ và leader chết: dữ liệu nào mất?",
      "Commit đã ack nhưng chưa sang follower lên làm leader. Giảm bằng ít nhất một standby đồng bộ.",
    ],
    [
      "Split brain là gì, chặn thế nào?",
      "Leader cũ bị cô lập vẫn nhận ghi. Chặn bằng STONITH/fencing hoặc chỉ leader có đa số công nhận được ghi.",
    ],
    [
      "Có replica ở 3 AZ rồi, cần backup không?",
      "Có. Xoá nhầm hay migration hỏng cũng được replicate. Backup + WAL archive mới quay về trước sự cố.",
    ],
  ],
  related: ["cap", "split-brain", "kafka-acks", "redis-cluster", "redlock"],
});
