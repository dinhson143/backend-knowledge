BK.problem({
  id: "google-docs",
  level: 3,
  title: "Collaborative Editor (Google Docs)",
  hi: "google-docs",
  summary: "Nhiều người gõ cùng lúc trên một tài liệu, ai cũng thấy ngay và cuối cùng hội tụ cùng một nội dung.",
  topics: ["networking", "consistent-hashing", "pattern-realtime", "pattern-contention"],
  fr: [
    "Tạo tài liệu",
    "Nhiều người sửa đồng thời",
    "Thấy thay đổi của người khác realtime",
    "Thấy con trỏ / ai đang online",
  ],
  nfr: [
    {
      t: "Thay đổi hiện < 100ms",
      why: "Trễ trên 100ms đã thấy giật, mất cảm giác cộng tác. Vì vậy dùng WebSocket, giữ doc trong RAM của server, và client áp op lên bản local trước rồi mới đồng bộ (optimistic update).",
    },
    {
      t: "Mọi người **hội tụ** cùng nội dung (eventual consistency)",
      why: "Thiếu thuật toán hội tụ thì mỗi người thấy một nội dung khác. Vì vậy dùng OT (Operational Transformation: server dịch vị trí của op theo các op đồng thời) hoặc CRDT, để ai áp xong cùng tập op cũng có cùng doc.",
    },
    {
      t: "~100 người cùng sửa một doc",
      why: "Op của ~100 người gõ vừa sức một server, nên gom cả doc về một server để chạy OT tập trung là khả thi.",
    },
    {
      t: "Không mất edit",
      why: "Mất chữ đã gõ là lỗi nặng nhất của editor. Vì vậy server append op vào ops log trước khi ack, còn client giữ op chưa ack để gửi lại.",
    },
  ],
  capacity: "Hàng triệu doc nhưng mỗi doc ít người → bài toán là gom người của cùng doc về một chỗ.",
  entities: ["Document", "Edit (operation)", "Cursor", "User"],
  api: [
    "POST /docs → docId",
    "WS /docs/{id} → insert(pos, text, version) / delete(pos, version)",
    "WS ← op đã transform từ người khác, cursor updates",
  ],
  hldWhy: [
    "**LB** route theo `docId` để cả doc về một **Document Service**, vì OT cần một nơi duy nhất xếp thứ tự op.",
    "Doc nằm trong RAM nên transform dưới 100ms.",
    "Ops log dùng Cassandra vì op là luồng append rất nhiều.",
    "Snapshot giúp mở doc không phải replay từ đầu.",
  ],
  hld: {
    id: "hld-google-docs",
    title: "HLD — Collaborative Editor",
    h: 340,
    scenario: "Người cùng doc về cùng Document Service; server xếp thứ tự và transform op (OT).",
    context: "LB hash theo docId nên mọi người sửa một doc nối vào cùng Document Service, nơi áp **OT** và append op vào Ops log. Để ý nội dung và version (`v5`, `v6`, `v7`) dưới Document Service, và bản local dưới Alice/Bob.",
    nodes: [
      { id: "alice", x: 80, y: 80, label: "Alice", s: "\"ABC\"" },
      { id: "bob", x: 80, y: 270, label: "Bob", s: "\"ABC\"" },
      { id: "gw", x: 280, y: 175, label: "LB (theo docId)", w: 150 },
      { id: "ds", x: 490, y: 175, label: "Document Service", w: 160, s: "doc42 = \"ABC\" · v5" },
      { id: "ops", x: 700, y: 80, label: "Ops log", s: "Cassandra" },
      { id: "snap", x: 700, y: 270, label: "Snapshots", s: "—" },
    ],
    links: [["alice", "gw"], ["bob", "gw"], ["gw", "ds"], ["ds", "ops"], ["ds", "snap"]],
    variants: [
      {
        name: "Sửa đồng thời (OT)",
        steps: [
          {
            note: "Cả hai nối WebSocket; LB đưa mọi người của **cùng doc vào cùng server** (consistent hashing theo docId).",
            msgs: [{ par: [["alice", "gw", "WS doc42"], ["bob", "gw", "WS doc42"]] }, ["gw", "ds", "route doc42"]],
            detail: "Một server mỗi doc nghĩa là một nơi xếp thứ tự op, không cần lock phân tán. Thêm/bớt server chỉ chuyển một phần nhỏ doc.",
          },
          {
            note: "Cùng lúc trên v5: Alice chèn `X` ở vị trí 0, Bob xoá ký tự ở vị trí 2 (`C`).",
            msgs: [{ par: [["alice", "gw", "insert(0,X) @v5"], ["bob", "gw", "delete(2) @v5"]] }],
            set: { alice: "local: \"XABC\"", bob: "local: \"AB\"" },
            detail: "Client áp op **ngay trên bản local** để không thấy latency mạng, nên hai bản đã lệch. Mỗi op ghi rõ nó dựa trên **v5**.",
          },
          {
            note: "Op của Alice đến trước: áp dụng, ghi ops log, thành v6.",
            msgs: [["gw", "ds", "insert(0,X)"], ["ds", "ops", "append v6", "ok"]],
            set: { ds: "doc42 = \"XABC\" · v6" },
            detail: "Op dựa trên v5, đúng version hiện tại, nên áp nguyên trạng. Thứ tự đến server là thứ tự chính thức; server chỉ ack sau khi op ghi bền vào log.",
          },
          {
            note: "Op của Bob dựa trên v5 nên server **transform** nó qua op của Alice: vị trí 2 thành 3.",
            msgs: [["gw", "ds", "delete(2) @v5"], ["ds", "ops", "append v7: delete(3)", "ok"]],
            set: { ds: "doc42 = \"XAB\" · v7" },
            detail: "Áp nguyên `delete(2)` lên `\"XABC\"` sẽ xoá `B`, sai ý Bob. Alice chèn 1 ký tự ở vị trí 0 ≤ 2 nên vị trí dịch lên 1, `delete(3)` xoá đúng `C`.",
          },
          {
            note: "Server phát op đã transform cho người còn lại; cả hai hội tụ về `XAB`.",
            msgs: [{ par: [["ds", "alice", "delete(3)", "ok"], ["ds", "bob", "insert(0,X)", "ok"]] }],
            set: { alice: "\"XAB\" ✓", bob: "\"XAB\" ✓" },
            good: ["alice", "bob"],
            lesson: "OT: server xếp thứ tự op và chỉnh vị trí nên mọi client hội tụ.",
            detail: "Alice áp `delete(3)`, Bob áp `insert(0,X)` không cần đổi vì chèn ở 0 không bị phép xoá phía sau ảnh hưởng. Thực tế client cũng phải transform op đến với op local chưa ack.",
          },
        ],
      },
      {
        name: "Snapshot & mở doc",
        steps: [
          {
            note: "Ops log chỉ append nên doc lâu năm có hàng triệu op; định kỳ nén thành **snapshot**.",
            msgs: [["ds", "snap", "snapshot @v10000", "ok"]],
            set: { snap: "doc42 @v10000" },
            detail: "Replay hàng triệu op từ đầu rất chậm. Ops log giữ N ngày (ví dụ 30) cho lịch sử chi tiết, bản cũ hơn khôi phục từ snapshot theo version.",
          },
          {
            note: "Người mới mở doc: tải snapshot gần nhất + các op sau đó.",
            msgs: [
              ["bob", "gw", "open doc42"],
              ["gw", "ds", "load"],
              ["ds", "snap", "GET @v10000"],
              ["ds", "ops", "ops > v10000"],
              ["ds", "bob", "doc @v10042", "ok"],
            ],
            lesson: "Snapshot + replay đoạn op ngắn: mở doc nhanh mà vẫn giữ đủ lịch sử.",
            detail: "Server chỉ replay **42 op** thay vì 10.042. Doc đang mở sẵn thì đã nằm trong RAM, không cần tải lại.",
          },
        ],
      },
      {
        name: "Cursor & presence",
        steps: [
          {
            note: "Con trỏ đổi liên tục nhưng **không cần lưu bền**, chỉ giữ trong RAM của Document Service.",
            msgs: [["alice", "gw", "cursor @12"], ["gw", "ds", "cursor"]],
            set: { ds: "cursors: Alice@12" },
            detail: "Con trỏ đổi hàng chục lần mỗi giây và chỉ có giá trị tức thời. Ghi bền sẽ tốn gấp nhiều lần lượng ghi nội dung thật.",
          },
          {
            note: "Phát cho người khác cùng doc; mất kết nối thì xoá.",
            msgs: [["ds", "bob", "Alice @12", "ok"]],
            lesson: "Dữ liệu tạm (cursor, presence) để trong memory, tách khỏi luồng ghi bền.",
            detail: "WebSocket đóng hoặc mất heartbeat thì server xoá cursor và báo mọi người. Server chết thì cursor mất theo, client nối lại và gửi vị trí mới.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Xử lý nhiều người sửa cùng lúc?",
      bad: "Khoá cả doc, hoặc last-write-wins toàn bộ doc.",
      good: "Khoá theo đoạn văn.",
      great: "OT với server trung tâm xếp thứ tự; CRDT nếu cần offline hoặc không có server trung tâm.",
      why: {
        bad: "Khoá cả doc thì mỗi lúc chỉ một người gõ. Last-write-wins thì bản sau xoá sạch thay đổi của người kia.",
        good: "Nhiều người sửa được các đoạn khác nhau. Nhưng cùng đoạn vẫn chặn nhau, nối/tách đoạn làm ranh giới khoá đổi.",
        great: "OT biến đổi op theo op đồng thời nên không ai phải chờ khoá, giữ được độ trễ dưới 100ms mà các bản vẫn hội tụ. CRDT gắn id duy nhất cho từng ký tự nên hội tụ không cần server xếp thứ tự, hợp sửa offline. Xem Conflict Resolution & CRDT.",
      },
    },
    {
      q: "Scale hàng triệu doc?",
      bad: "Một server giữ mọi doc.",
      good: "Nhiều server + pub/sub chuyển op giữa các server.",
      great: "Consistent hashing `docId` tới server, ZooKeeper quản lý membership; đổi chủ bằng lease và fencing token.",
      why: {
        bad: "Một máy giới hạn RAM và kết nối, lại là single point of failure.",
        good: "Nhiều server chia được tải kết nối. Nhưng OT cần một thứ tự duy nhất mỗi doc, nên khi người cùng doc rơi vào nhiều server, mỗi op phải phối hợp thứ tự qua mạng, khó giữ dưới 100ms và dễ sai.",
        great: "Người cùng doc về cùng server nên OT xếp thứ tự tại một chỗ, còn hàng triệu doc chia đều cho nhiều server; ZooKeeper giữ membership để mọi bên thống nhất doc nào thuộc server nào. Khi đổi chủ, server mới cầm fencing token (zxid hoặc version znode) và ops log từ chối token cũ, nên server cũ bị pause không ghi chen được (https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html); client gửi lại op chưa ack thì server bỏ trùng theo `(clientId, seq)`. Xem Distributed Lock.",
      },
    },
    {
      q: "Lưu trữ thế nào?",
      bad: "Ghi đè cả doc mỗi lần gõ.",
      good: "Append ops log.",
      great: "Ops log (Cassandra, partition theo docId) + snapshot định kỳ + compaction.",
      why: {
        bad: "Mỗi phím gõ ghi lại cả doc vài MB, và mất lịch sử sửa.",
        good: "Mỗi thay đổi chỉ ghi vài byte và giữ được lịch sử. Nhưng doc lâu năm có hàng triệu op, mở doc phải replay tất cả từ đầu nên chậm.",
        great: "Mở doc chỉ load snapshot rồi replay vài op sau nó. Compaction chỉ xoá op đã nằm trong snapshot **và** cũ hơn N ngày, nên log không phình mà vẫn giữ lịch sử gần.",
      },
    },
  ],
  sims: ["realtime"],
  tiers: [
    {
      title: "Hai người sửa một doc",
      angle: "Thiết kế tối thiểu: một server giữ doc và xếp thứ tự mọi op.",
      points: [
        "Doc là chuỗi op có số version tăng dần; server là nơi duy nhất cấp version.",
        {
          t: "Client áp op lên bản local ngay, rồi gửi kèm version nền để server transform.",
          why: "Áp ngay giúp người gõ không thấy trễ mạng. Server dựa vào version nền để biết op cần dịch qua những op nào.",
        },
        "Mỗi op ghi vào ops log trước khi server ack và phát cho người khác.",
      ],
    },
    {
      title: "Doc nóng và người xem đông",
      angle: "Từ đúng sang nhanh: giới hạn nằm ở số người xem và tần suất cursor, không ở số người sửa.",
      points: [
        {
          t: "Tách người chỉ xem khỏi người sửa: viewer nhận bản phát chỉ đọc, không vào hàng đợi op.",
          why: "Một doc có thể có hàng nghìn người đọc nhưng chỉ vài chục người sửa. Phát op tới viewer là việc rẻ và tách được ra node riêng, khỏi tranh CPU với việc transform.",
        },
        "Gom cursor thành cập nhật định kỳ vài chục mili giây, mỗi người chỉ gửi vị trí mới nhất.",
        {
          t: "Gộp các ký tự gõ liền nhau thành một op trước khi gửi.",
          why: "Gõ nhanh sinh nhiều op nhỏ liên tiếp. Gộp giảm số message, số lần transform và số bản ghi ops log.",
        },
        "Doc không ai mở thì bị đuổi khỏi RAM, lần mở sau nạp lại từ snapshot cộng op mới.",
      ],
    },
    {
      title: "Server chết giữa phiên sửa",
      angle: "Từ nhanh sang bền: server giữ doc có thể chết hoặc đổi chủ lúc đang có op chưa ack.",
      points: [
        {
          t: "Client lưu op chưa ack, nối lại với `(clientId, last_acked_version)` rồi gửi lại.",
          why: "Server mới nạp doc từ snapshot và ops log, nên mọi op đã ack đều còn. Op chưa ack gửi lại và server bỏ trùng theo `(clientId, seq)`.",
        },
        {
          t: "Deploy server bằng cách drain: ngừng nhận doc mới, chuyển doc đang mở sang node khác rồi mới tắt.",
          why: "Mỗi lần restart ngắt toàn bộ kết nối WebSocket của node đó. Chuyển có kiểm soát tránh cả nghìn client cùng nối lại một lúc.",
        },
        "Client offline giữ op trong hàng đợi local; khi nối lại, server transform chúng qua các op đã xảy ra trong lúc đó.",
      ],
    },
    {
      title: "Quyền thay đổi giữa phiên",
      angle: "Từ bền sang an toàn: kết nối kéo dài hàng giờ nên quyền và đầu vào phải kiểm lại.",
      points: [
        {
          t: "Kiểm Origin khi bắt tay WebSocket và xác thực người dùng trước khi cho vào doc.",
          why: "RFC 6455 nói server nên kiểm Origin và trả 403 nếu không hợp lệ. Thiếu bước này, trang web lạ có thể mở WebSocket bằng cookie của người dùng (Cross-Site WebSocket Hijacking) (https://www.rfc-editor.org/rfc/rfc6455#section-10.2).",
        },
        "Kiểm quyền sửa trên từng op, và ngắt hoặc hạ xuống chỉ đọc ngay khi quyền bị thu hồi giữa phiên.",
        {
          t: "Kiểm hợp lệ op: vị trí trong phạm vi, kích thước giới hạn, tốc độ theo từng kết nối.",
          why: "Client có thể gửi op sai hoặc quá lớn để làm lỗi lúc transform hoặc làm đầy RAM. Từ chối sớm bảo vệ doc cho mọi người cùng sửa.",
        },
        "Giám sát p99 độ trễ op, số kết nối mỗi node và tỉ lệ op bị từ chối.",
      ],
    },
    {
      title: "Offline, rich text, chi phí RAM",
      angle: "Từ an toàn sang tiến hoá: nhu cầu offline và định dạng phong phú làm đổi mô hình dữ liệu.",
      points: [
        {
          t: "Khi cần sửa offline dài, chuyển sang CRDT ở tầng dữ liệu của doc, giữ nguyên lớp kết nối và ops log.",
          why: "CRDT hội tụ không cần server xếp thứ tự, nên hợp offline. Đổi lại mỗi ký tự giữ metadata, và Yjs vẫn giữ tombstone (bản ghi cho biết phần nào đã xoá) dù đã bỏ nội dung (https://github.com/yjs/yjs).",
        },
        {
          t: "Cursor và presence để ở kênh riêng, không vào lịch sử doc dù đổi mô hình dữ liệu.",
          why: "Yjs cũng tách awareness khỏi doc vì thông tin này không cần lưu qua các phiên (https://docs.yjs.dev/getting-started/adding-awareness).",
        },
        "Thêm loại op mới (định dạng, bảng, comment) bằng op có trường `type` và phiên bản để client cũ bỏ qua loại chưa biết.",
        "Cân RAM giữ doc nóng với tốc độ nạp lại: đo thời gian mở doc từ snapshot trước khi tăng thời gian giữ.",
      ],
    },
  ],
});
