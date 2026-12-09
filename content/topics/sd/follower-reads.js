BK.topic({
  id: "follower-reads",
  track: "sd",
  section: "sd-core",
  title: "Follower Read & Bounded Staleness",
  goal: "Đọc từ replica gần mà vẫn nói được dữ liệu cũ tối đa bao lâu",
  needs: ["replication", "cap"],
  tldr: {
    t: "**Follower read** đọc ở replica gần thay vì leader. Phải chọn rõ mức đảm bảo: linearizable qua read index, **exact staleness** tại một thời điểm, hay **bounded staleness** không cũ quá giới hạn.",
    why: "Đọc replica bất kỳ mà không kèm giới hạn thì chỉ là eventual: lag tăng bao nhiêu, dữ liệu cũ bấy nhiêu. Database có follower read cho replica biết nó đã đủ mới tới thời điểm nào, nên câu \"cũ tối đa 10 giây\" thành cam kết chứ không phải hy vọng. Đọc bản mới nhất vẫn được, nhưng follower phải hỏi leader trước.",
  },
  story: {
    problem: "User ở Singapore đọc dữ liệu có leader ở Mỹ, mỗi lần đọc tốn một vòng xuyên đại dương.",
    idea: "Đọc ở replica cùng vùng, và để database bảo đảm bản đọc không cũ quá một giới hạn đã khai.",
    tradeoff: "Dữ liệu cũ đi vài giây, và chỉ một số kiểu query được phép đọc theo cách này.",
  },
  diagrams: [
    {
      src: "content/svg/follower-reads-bounded.svg",
      caption: "Bounded staleness read trong CockroachDB: leaseholder ở Mỹ gửi closed timestamp xuống follower ở Singapore, câu đọc with_max_staleness được replica gần trả lời ngay.",
      source: "https://docs.cockroachlabs.com/docs/stable/follower-reads",
    },
  ],
  table: {
    head: ["Mức đảm bảo", "Đọc thấy", "Replica cần gì", "Gặp ở"],
    rows: [
      {
        cells: ["Linearizable, đọc ở leader", "Bản commit mới nhất.", "Không dùng follower.", "Đọc strong của CockroachDB, chỉ ở leaseholder."],
        why: "Tài liệu CockroachDB xếp `SELECT` strong vào loại chỉ đọc từ leaseholder; follower read chuyển nó sang replica gần nhất (https://docs.cockroachlabs.com/docs/stable/follower-reads). Leaseholder ở vùng khác thì mỗi lần đọc tốn một vòng xa.",
      },
      {
        cells: ["Linearizable ở follower", "Bản commit mới nhất.", "Hỏi leader một read index an toàn, áp log tới đó rồi mới đọc.", "Thư viện raft của etcd; etcd mặc định linearizable."],
        why: "Leader xác nhận với quorum mà không ghi vào Raft log; follower xin leader một read index an toàn trước khi trả lời. Biến thể dùng lease bỏ bước hỏi quorum nhưng dựa vào đồng hồ của mọi máy (https://github.com/etcd-io/raft). Vẫn tốn một vòng tới leader; etcd nói request linearizable chậm hơn vì phải qua Raft (https://etcd.io/docs/v3.6/learning/api_guarantees/).",
      },
      {
        cells: ["Exact staleness", "Dữ liệu đúng như tại một thời điểm trong quá khứ.", "Đã nhận đủ mọi ghi tới thời điểm đó.", "CockroachDB `follower_read_timestamp()`, Spanner exact staleness."],
        why: "CockroachDB khuyên exact staleness khi chịu được dữ liệu cũ ít nhất 4,2 giây và cần nhiều câu đọc trong một transaction (https://docs.cockroachlabs.com/docs/stable/follower-reads). Mọi replica đọc cùng một thời điểm nên kết quả nhất quán với nhau.",
      },
      {
        cells: ["Bounded staleness", "Bản mới nhất replica gần phục vụ được, không cũ hơn giới hạn.", "Thời điểm đã đủ mới của nó nằm trong giới hạn.", "CockroachDB `with_max_staleness`, Spanner, Cosmos DB."],
        why: "CockroachDB chọn thời điểm ít cũ nhất mà replica gần phục vụ được mà không chặn; `with_max_staleness(INTERVAL)` tương đương `with_min_timestamp(now() - INTERVAL)` (https://docs.cockroachlabs.com/docs/stable/follower-reads).",
      },
      {
        cells: ["Không giới hạn", "Có thể cũ tuỳ lag.", "Không cần gì.", "etcd `serializable`, MongoDB đọc secondary không đặt giới hạn."],
        why: "Read `serializable` của etcd có thể thấy dữ liệu cũ so với quorum nhưng không trả giá consensus (https://etcd.io/docs/v3.6/learning/api_guarantees/). MongoDB mặc định không xét lag của secondary khi chọn nơi đọc (https://www.mongodb.com/docs/manual/core/read-preference-staleness/).",
      },
    ],
  },
  sections: [
    {
      title: "Một bounded staleness read trong CockroachDB",
      flow: true,
      points: [
        {
          t: "**Leader đóng thời điểm** — leaseholder liên tục hứa không nhận ghi nào ở hoặc trước một closed timestamp.",
          why: "Closed timestamp đi sau giờ hiện tại một khoảng mục tiêu, thường vài giây, và được gửi kèm các Raft command tới follower (https://docs.cockroachlabs.com/docs/stable/architecture/transaction-layer).",
        },
        {
          t: "**Client khai giới hạn** — câu đọc gắn `AS OF SYSTEM TIME with_max_staleness('10s')`.",
          why: "Chỉ áp cho transaction một câu lệnh, chỉ đọc, đọc một dòng và không cần index join (https://docs.cockroachlabs.com/docs/stable/follower-reads). Follower read không dùng được trong transaction đọc ghi.",
        },
        {
          t: "**Gateway chọn replica gần** — request tới node gần nhất có bản sao của dữ liệu, leader hay follower đều được.",
          why: "Lợi ích nằm ở chỗ này: replica cùng vùng trả lời, request không phải đi tới leaseholder ở vùng khác (https://docs.cockroachlabs.com/docs/stable/follower-reads).",
        },
        {
          t: "**Replica kiểm closed timestamp** — thời điểm đọc không mới hơn closed timestamp thì replica trả lời ngay.",
          why: "Không có ghi mới nào xuất hiện ở hoặc trước closed timestamp, nên replica chắc chắn đã có đủ dữ liệu cho thời điểm đó. Với bounded staleness, database chọn thời điểm mới nhất mà replica phục vụ được trong giới hạn.",
        },
        {
          t: "**Không đủ mới** — thêm `nearest_only` thì câu đọc báo lỗi thay vì đi xa.",
          why: "Tài liệu nói `nearest_only` làm câu đọc lỗi nếu replica gần không phục vụ được (https://docs.cockroachlabs.com/docs/stable/follower-reads). Dùng nó khi latency quan trọng hơn việc có kết quả.",
        },
      ],
    },
    {
      title: "Giới hạn staleness ở các hệ khác",
      table: {
        head: ["Hệ", "Cách khai giới hạn", "Lưu ý"],
        rows: [
          {
            cells: ["Spanner", "Bounded staleness hoặc exact staleness cho read-only.", "Bounded chỉ dùng cho single-use read-only transaction."],
            why: "Bounded staleness cho phép đọc ở replica gần nhất mà không chặn; tài liệu khuyên staleness tối thiểu 10 giây mới thấy lợi (https://docs.cloud.google.com/spanner/docs/timestamp-bounds).",
          },
          {
            cells: ["MongoDB", "`maxStalenessSeconds` trong read preference, tối thiểu 90 giây.", "Lag là ước lượng thô từ lần ghi cuối của mỗi member."],
            why: "Client so lần ghi cuối của secondary với primary và ngừng đọc secondary có lag ước lượng vượt giới hạn. Kiểm tra thưa nên client không ép được giới hạn dưới 90 giây (https://www.mongodb.com/docs/manual/core/read-preference-staleness/).",
          },
          {
            cells: ["Cosmos DB", "Bounded staleness theo K phiên bản hoặc T giây, cái nào tới trước.", "Lag vượt giới hạn thì ghi của partition đó bị throttle."],
            why: "Giới hạn chỉ kiểm giữa các region. Tối thiểu 10 ghi hoặc 5 giây với một region, 100.000 ghi hoặc 300 giây với nhiều region (https://learn.microsoft.com/en-us/azure/cosmos-db/consistency-levels).",
          },
        ],
      },
    },
    {
      title: "Bẫy khi dùng follower read",
      points: [
        {
          t: "**Bounded staleness không cho read-your-writes** — user vừa ghi vẫn có thể đọc thấy bản cũ trong giới hạn.",
          why: "Giới hạn áp cho mọi người đọc, không biết ai vừa ghi gì. Luồng cần thấy ghi của chính mình đọc leader hoặc chờ replica bắt kịp vị trí log: xem Replication & Failover.",
        },
        {
          t: "**Giới hạn ngắn hơn độ trễ đóng thời điểm** thì follower không phục vụ được, câu đọc phải tới leaseholder.",
          why: "Replica chỉ phục vụ được thời điểm đã đóng, mà thời điểm đóng đi sau giờ hiện tại vài giây. CockroachDB nói đọc exact staleness chưa đủ cũ thì phải tới leaseholder; cả CockroachDB lẫn Spanner đều khuyên một độ cũ tối thiểu, con số ở các bảng trên.",
        },
        {
          t: "**Dùng cho đọc chịu được cũ** — trang danh mục, báo cáo, dashboard; không dùng để kiểm tra trước khi ghi.",
          why: "Đọc cũ rồi ghi dựa trên nó gây lost update, ví dụ kiểm số dư hay tồn kho trên replica. Định nghĩa các mức consistency: xem Linearizability & Consistency Models.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ replica đọc ở vùng khác thì nói dữ liệu cũ tối đa bao lâu và cơ chế nào bảo đảm con số đó.",
    "Phân biệt rõ: lag là số đo, bounded staleness là cam kết mà database thực thi.",
  ],
  cards: [
    [
      "Follower biết mình đủ mới để phục vụ một thời điểm bằng cách nào?",
      "Leader gửi closed timestamp: hứa không nhận ghi ở hoặc trước thời điểm đó. Đọc tại thời điểm không mới hơn nó thì follower trả lời được.",
    ],
    [
      "Exact staleness và bounded staleness khác nhau thế nào?",
      "Exact đọc đúng một thời điểm cố định trong quá khứ. Bounded để database chọn thời điểm mới nhất phục vụ được, miễn không cũ quá giới hạn.",
    ],
    [
      "Vì sao MongoDB không cho `maxStalenessSeconds` dưới 90 giây?",
      "Client ước lượng lag bằng các lần kiểm tra thưa nên con số thô, không đủ chính xác để ép giới hạn nhỏ hơn.",
    ],
  ],
});
