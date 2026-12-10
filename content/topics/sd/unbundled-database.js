BK.topic({
  id: "unbundled-database",
  track: "sd",
  section: "sd-core",
  title: "Unbundling: DB thành dòng dữ liệu",
  goal: "Thiết kế hệ quanh log và dữ liệu dẫn xuất thay vì ghi đôi vào nhiều kho",
  needs: ["outbox-cdc", "event-sourcing", "cqrs"],
  tldr: {
    t: "**Unbundling** (tháo rời database): coi search index, cache, warehouse là **dữ liệu dẫn xuất**, như index trong DB. Một log có thứ tự là đường ghi chung; mỗi kho là consumer áp lại log đó.",
    why: "Trong một DB, engine tự giữ index khớp với bảng; khi dữ liệu nằm ở nhiều hệ khác nhau thì log và consumer làm việc đó thay engine (https://martin.kleppmann.com/2015/03/04/turning-the-database-inside-out.html). Log có thể là nguồn sự thật, hoặc là luồng CDC đọc từ DB chính như ở bài Outbox & CDC.",
  },
  story: {
    problem: "App ghi PostgreSQL, Elasticsearch rồi xoá cache; hai request song song tới các kho theo thứ tự khác nhau nên ba kho lệch mãi.",
    idea: "Đưa mọi thay đổi vào một log có thứ tự; mỗi kho là view dẫn xuất áp log đó, như index trong DB.",
    tradeoff: "Kho dẫn xuất trễ và không có isolation giữa chúng; thêm log, consumer và việc dựng lại view phải vận hành.",
  },
  diagrams: [
    {
      src: "content/svg/unbundled-database-log-views.svg",
      caption: "App ghi một lần vào event log; mỗi consumer áp log theo cùng thứ tự vào kho riêng và lưu offset, còn client đọc kho dẫn xuất nên có thể thấy dữ liệu trễ.",
      source: "https://martin.kleppmann.com/papers/olep-cacm.pdf",
    },
  ],
  table: {
    head: ["Trong một database", "Khi tháo rời", "Ai giữ đồng bộ"],
    rows: [
      {
        cells: ["Secondary index", "Search index trong Elasticsearch.", "Consumer đọc log rồi ghi vào index."],
        why: "Index là dữ liệu thừa tính máy móc từ bảng gốc, nên DB cập nhật nó trong cùng transaction. Tách index sang hệ khác thì phải có thành phần khác lo việc cập nhật, và consumer của log là thành phần đó.",
      },
      {
        cells: ["Materialized view", "Read model hoặc cache dựng sẵn.", "Stream processor tính lại khi có event mới."],
        why: "Materialized view là bản tính sẵn kết quả truy vấn; nó hoàn toàn bỏ đi được vì dựng lại được từ nguồn (https://learn.microsoft.com/en-us/azure/architecture/patterns/materialized-view). Cache dựng sẵn từ log không có cache miss hay cold start, đổi lại tốn chỗ cho cả những key ít ai đọc.",
      },
      {
        cells: ["Replication log", "Topic Kafka hoặc luồng CDC.", "Broker giữ thứ tự trong từng partition."],
        why: "Replica giống leader vì áp cùng log theo cùng thứ tự; kho dẫn xuất dùng lại đúng nguyên lý này. Log chỉ hứa thứ tự trong một partition, không có thứ tự giữa các partition (https://martin.kleppmann.com/papers/olep-cacm.pdf).",
      },
      {
        cells: ["`CREATE INDEX` trên bảng có sẵn", "Consumer mới đọc lại từ snapshot hoặc đầu log.", "Consumer tự bắt kịp rồi chạy tiếp."],
        why: "DB tạo index bằng cách quét một snapshot nhất quán rồi áp các ghi xảy ra sau snapshot. Debezium làm y như vậy: lần đầu chụp snapshot nhất quán, rồi đọc WAL từ đúng vị trí đã chụp nên không sót thay đổi (https://debezium.io/documentation/reference/stable/connectors/postgresql.html).",
      },
      {
        cells: ["Transaction giữ mọi index khớp nhau", "Log cộng consumer ghi idempotent.", "Không có isolation khi đọc nhiều kho cùng lúc."],
        why: "Log đảm bảo mọi kho cuối cùng áp đủ và đúng thứ tự, nhưng không đảm bảo hai kho đã áp tới cùng một vị trí khi bạn đọc. Chi tiết ở ý \"Không có isolation giữa các kho\" bên dưới.",
      },
    ],
  },
  sections: [
    {
      title: "Đường ghi qua log",
      intro: "Hai biến thể dùng chung đường này: app append thẳng vào log, hoặc app ghi DB rồi CDC đẩy thay đổi ra log.",
      flow: true,
      points: [
        {
          t: "**Ghi một lần vào log** — app append event mang id duy nhất vào partition chọn theo key.",
          why: "Append một event là nguyên tử: mọi consumer cùng thấy event đó hoặc cùng không thấy. Key quyết định những event nào được xếp hàng chung, vì thứ tự chỉ có trong partition (https://martin.kleppmann.com/papers/olep-cacm.pdf). Với biến thể CDC, bước này là commit DB, CDC đọc WAL rồi ghi ra log.",
        },
        {
          t: "**Log lưu bền và đánh số** — broker replicate event lên vài node và gán offset tăng dần.",
          why: "Offset tăng dần cho phép consumer nói \"tôi đã đọc tới đâu\" và đọc tiếp từ đó. Log được replicate nên một node chết không làm mất event. Log có thể xoá đoạn cũ theo retention hoặc compaction.",
        },
        {
          t: "**Mỗi kho áp cùng thứ tự** — consumer của DB, search, cache đọc độc lập rồi ghi vào kho của mình.",
          why: "Ghi đôi từ app có thể để DB áp update A rồi B, còn search áp B rồi A, nên giá trị cuối khác nhau mãi. Qua log, mọi kho thấy cùng thứ tự nên hội tụ về cùng giá trị. Đây là nguyên lý state machine replication: cùng trạng thái đầu, cùng chuỗi lệnh deterministic thì cùng kết quả.",
        },
        {
          t: "**Lưu offset, ghi idempotent** — consumer checkpoint offset đã xử lý; crash thì đọc lại từ checkpoint.",
          why: "Event nằm giữa checkpoint cuối và lúc crash sẽ được áp lần hai, nên mỗi lần ghi phải idempotent, ví dụ upsert theo id kèm version. Flink có exactly-once bên trong framework, nhưng khi ghi ra kho ngoài như search index thì vẫn là at-least-once (https://martin.kleppmann.com/papers/olep-cacm.pdf).",
        },
        {
          t: "**Client đọc kho dẫn xuất** — đọc nhanh vì dữ liệu đã đúng hình dạng, nhưng có thể trễ so với log.",
          why: "Không có giới hạn trên cho thời gian từ lúc append tới lúc mọi consumer áp xong. Consumer chậm hay chết thì log giữ event chờ nó, producer và consumer khác vẫn chạy, nên lỗi bị khoanh trong một kho. Cách UI xử lý độ trễ nằm ở CQRS & Read Model.",
        },
      ],
    },
    {
      title: "Kiểm tra ràng buộc không cần 2PC",
      intro: "Ví dụ chuyển tiền trong bài OLEP: mỗi tài khoản một log, và quyết định chỉ phụ thuộc số dư tài khoản nguồn.",
      flow: true,
      points: [
        {
          t: "**Ghi yêu cầu vào log nguồn** — app append `PaymentRequested` có id duy nhất vào log của tài khoản nguồn.",
          why: "Event này chỉ là ý định, chưa có nghĩa là tiền đã chuyển. Id của nó đi theo mọi event sinh ra sau đó để truy vết và để bên nhận bỏ bản trùng (https://martin.kleppmann.com/papers/olep-cacm.pdf).",
        },
        {
          t: "**Executor một luồng quyết định** — executor của tài khoản đọc log tuần tự, kiểm số dư rồi duyệt hoặc từ chối.",
          why: "Đọc tuần tự trên một luồng nghĩa là mọi yêu cầu của cùng tài khoản đã xếp hàng, nên không có hai lần rút song song cùng thấy số dư cũ. Logic phải deterministic để khi chạy lại cho ra đúng quyết định cũ.",
        },
        {
          t: "**Phát event sang log khác** — duyệt thì ghi tiền ra vào log nguồn và tiền vào vào log đích, kèm id gốc.",
          why: "Tài khoản đích chỉ tăng số dư nên luôn nhận được; vì thế chỉ cần xếp hàng với log nguồn. Có phí thì phát thêm một cặp event vào log nguồn và log tài khoản phí.",
        },
        {
          t: "**Bên nhận bỏ bản trùng** — executor của tài khoản đích áp tiền vào và bỏ qua id gốc đã thấy.",
          why: "Executor nguồn crash rồi chạy lại có thể phát trùng event; vì logic deterministic nên quyết định y hệt lần trước. Bên nhận chỉ cần dedupe theo id gốc là đủ.",
        },
        {
          t: "**Báo kết quả cho user** — request handler subscribe log nguồn và trả trạng thái khi thấy event kết quả.",
          why: "Đây là cách đọc sau ghi qua log, thay vì đọc kho dẫn xuất có thể còn trễ. Nếu quyết định cần nhiều tài khoản thì tách thành nhiều chặng, mỗi chặng xếp hàng với một log, nên không partition nào phải chờ partition khác.",
        },
      ],
    },
    {
      title: "Chọn cách giữ nhiều kho khớp nhau",
      table: {
        head: ["Cách", "Nguồn sự thật", "Một kho chết thì", "Chọn khi"],
        rows: [
          {
            cells: ["App ghi đôi", "Không có; mỗi kho tự giữ bản của nó.", "Kho đó thiếu ghi và lệch mãi.", "Không nên dùng cho dữ liệu quan trọng."],
            why: "Hai lỗi: crash giữa hai lần ghi (bảng ở Outbox & CDC), và hai update song song tới hai kho theo thứ tự khác nhau.",
          },
          {
            cells: ["2PC qua XA", "Transaction phân tán qua các kho.", "Cả transaction abort hoặc bị treo.", "Mọi kho hỗ trợ XA và cần nguyên tử ngay."],
            why: "XA (chuẩn 2PC cho hệ của nhiều hãng) chặn khi app chết lúc prepare, không phát hiện deadlock, và đa số search index không hỗ trợ (https://martin.kleppmann.com/papers/olep-cacm.pdf). Một bên chết là cả giao dịch dừng, nên lỗi lan rộng.",
          },
          {
            cells: ["DB là nguồn, CDC ra log", "Bảng trong DB chính.", "View của kho đó trễ, không mất.", "Đã có OLTP DB, cần thêm search, cache, warehouse."],
            why: "App giữ nguyên transaction và ràng buộc của DB; CDC biến WAL thành log cho các kho khác. Xem Outbox & CDC.",
          },
          {
            cells: ["Log là nguồn (OLEP)", "Event log.", "View của kho đó trễ, không mất.", "Nhiều kho dẫn xuất, cần audit và dựng lại view."],
            why: "OLEP (online event processing) đặt log ở tầng mô hình lập trình của app. The New York Times giữ toàn bộ nội dung chữ đã đăng từ năm 1851 trong một partition Kafka duy nhất, và search, các trang cache, hệ cá nhân hoá đều đọc log đó (https://martin.kleppmann.com/papers/olep-cacm.pdf).",
          },
        ],
      },
    },
    {
      title: "Điều cần biết khi tháo rời",
      points: [
        {
          t: "**Federated và unbundled** — federated thống nhất đường đọc qua một giao diện truy vấn; unbundled thống nhất đường ghi qua log.",
          why: "PostgreSQL foreign data wrapper cho query một foreign table như bảng thường, nhưng bảng đó không lưu dữ liệu tại chỗ, mỗi lần đọc đều hỏi nguồn ngoài (https://www.postgresql.org/docs/current/ddl-foreign-data.html). Cách này không trả lời câu hỏi ghi vào ba kho sao cho khớp; unbundling giải đúng câu đó.",
        },
        {
          t: "**Không có isolation giữa các kho** — đọc hai kho do hai consumer cập nhật có thể thấy trạng thái lệch nhau.",
          why: "Ví dụ chuyển tiền: đọc thấy tài khoản nguồn đã trừ nhưng đích chưa cộng. Trong ACID đây là chuyện isolation chứ không phải atomicity; DB ở mức read committed cũng gặp. Hiện OLEP không có isolation cho đọc gửi thẳng vào kho (https://martin.kleppmann.com/papers/olep-cacm.pdf).",
        },
        {
          t: "**Log compaction giữ bản mới nhất** — topic `cleanup.policy=compact` giữ ít nhất giá trị cuối của mỗi key.",
          why: "Nhờ vậy consumer mới vẫn dựng được view đầy đủ mà không cần giữ mọi event mãi mãi; message có key và value null là tombstone để xoá key (https://kafka.apache.org/44/design/design/#log-compaction). Đổi lại mất lịch sử trung gian, nên view cần toàn bộ lịch sử phải đọc từ topic giữ đủ retention.",
        },
        {
          t: "**Dựng view mới bằng replay** — consumer mới chạy song song view cũ, bắt kịp rồi mới đổi đường đọc.",
          why: "Đây là bản tháo rời của `CREATE INDEX`, thay cho migration dừng cả hệ. Các bước dựng lại an toàn nằm ở Event Sourcing chuyên sâu; chạy song song và so kết quả nằm ở Replay & Backfill Stream Pipeline.",
        },
        {
          t: "**Không hợp khi** một database đã đủ cho mọi truy vấn, hoặc nghiệp vụ cần đọc ngay sau ghi trên mọi kho.",
          why: "Mỗi hệ thêm vào có đường học, cấu hình và lỗi vận hành riêng. Unbundling đáng giá khi không sản phẩm nào đáp ứng hết, ví dụ cần cả full-text search nâng cao lẫn phân tích kiểu cột mà PostgreSQL chỉ làm được ở mức cơ bản.",
        },
      ],
    },
  ],
  tips: [
    "Phải giữ DB, search và cache khớp nhau thì nói: một log có thứ tự, mỗi kho là consumer idempotent, chấp nhận trễ.",
    "Nêu luôn cái giá: không có isolation giữa các kho, nên màn hình cần số chính xác phải đọc từ một kho.",
  ],
  cards: [
    [
      "Ngoài crash giữa hai lần ghi, ghi đôi còn hỏng thế nào?",
      "Hai update song song có thể tới hai kho theo thứ tự khác nhau, nên giá trị cuối ở mỗi kho khác nhau mãi.",
    ],
    [
      "Vì sao không dùng XA giữa PostgreSQL và Elasticsearch?",
      "Đa số search index không hỗ trợ XA; XA còn chặn khi app chết lúc prepare, và một kho chết làm cả giao dịch dừng.",
    ],
    [
      "Giữ số dư không âm mà không có transaction phân tán thế nào?",
      "Mỗi tài khoản một log; một executor đọc tuần tự, kiểm số dư rồi phát event sang log khác; bên nhận dedupe theo id.",
    ],
  ],
  related: ["outbox"],
});
