BK.problem({
  id: "uber",
  level: 3,
  title: "Ride Sharing (Uber)",
  hi: "uber",
  summary: "Ghi vị trí cực nhiều, tìm tài xế gần nhất, và không bao giờ gửi một tài xế cho hai chuyến cùng lúc.",
  topics: ["redis", "pattern-proximity", "pattern-realtime", "pattern-contention", "dist-lock", "caching", "durable-execution"],
  fr: ["Rider xem giá ước tính", "Rider đặt xe", "Ghép với tài xế gần nhất", "Tài xế nhận/từ chối và dẫn đường"],
  nfr: [
    {
      t: "Ghép xe < 1 phút",
      why: "Rider chờ lâu sẽ huỷ và chuyển app khác. Cần geo index in-memory và vòng mời có timeout ngắn.",
    },
    {
      t: "**Strong consistency**: một tài xế không nhận hai chuyến",
      why: "Tài xế nhận hai chuyến thì một rider bị bỏ rơi. Lock theo tài xế chặn hai chuyến cùng mời một người, còn conditional update khi nhận chặn gán trùng nếu lock đã hết hạn.",
    },
    {
      t: "Chịu peak (2M tài xế gửi vị trí mỗi 5s ≈ 400k write/s)",
      why: "400k write/s vượt khả năng ghi của DB quan hệ. Vị trí nằm trong Redis GEO, mất khi lỗi cũng được vì 5s sau tài xế gửi lại.",
    },
    {
      t: "High availability",
      why: "Không đặt được xe là mất doanh thu ngay. Queue bền cho ride request, replica cho Redis và DB, service stateless.",
    },
  ],
  capacity: "400k location update/s là con số quyết định thiết kế: không ghi vào DB quan hệ.",
  entities: ["Rider", "Driver", "Fare", "Ride", "Location"],
  api: [
    "POST /fare { pickup, destination } → Fare",
    "POST /rides { fareId } → Ride",
    "POST /drivers/location { lat, lng }",
    "PATCH /rides/{id} { accept | decline }",
  ],
  hldWhy: [
    "Location Service ghi **Redis GEO**, vì ~400k write/s vượt sức DB quan hệ.",
    "**Matching** tách riêng, vì vòng ghép kéo dài vài giây và scale theo lượng đặt xe.",
    "**Redis Lock** chặn nhiều instance Matching cùng chọn một tài xế.",
    "**Ride DB** dùng Postgres, vì trạng thái chuyến cần transaction.",
  ],
  hld: {
    id: "hld-uber",
    title: "HLD — Ride Sharing",
    h: 380,
    scenario: "Vị trí ghi vào Redis GEO; Matching tìm tài xế gần nhất và khoá tài xế bằng TTL lock.",
    context: "Redis GEO trả \"tài xế trong 2km\" rất nhanh, Ride DB giữ vòng đời chuyến, lock có TTL để mỗi tài xế chỉ nhận một offer. Để ý số tài xế trong Redis GEO, trạng thái `ride#7` và lock đang giữ ai.",
    nodes: [
      { id: "rider", x: 80, y: 80, label: "Rider app" },
      { id: "driver", x: 80, y: 300, label: "Driver app" },
      { id: "gw", x: 260, y: 190, label: "API Gateway" },
      { id: "ride", x: 460, y: 70, label: "Ride Service" },
      { id: "match", x: 460, y: 190, label: "Matching Service", w: 150 },
      { id: "loc", x: 460, y: 310, label: "Location Service", w: 150 },
      { id: "ridedb", x: 680, y: 70, label: "Ride DB", s: "Postgres" },
      { id: "lock", x: 680, y: 190, label: "Redis Lock" },
      { id: "geo", x: 680, y: 310, label: "Redis GEO", s: "drivers: 0" },
    ],
    links: [
      ["rider", "gw"],
      ["driver", "gw"],
      ["gw", "ride"],
      ["gw", "loc"],
      ["ride", "ridedb"],
      ["ride", "match"],
      ["match", "lock"],
      ["match", "geo"],
      ["loc", "geo"],
    ],
    variants: [
      {
        name: "Tài xế gửi vị trí",
        steps: [
          {
            note: "Tài xế gửi GPS **mỗi 5 giây**, tổng ~400k update/s.",
            msgs: [["driver", "gw", "POST /drivers/location"], ["gw", "loc", "update(d42)"]],
            detail: "2M tài xế / 5s ≈ **400k update/giây**, thường qua WebSocket/gRPC stream để khỏi TLS handshake mỗi lần. Luồng ghi lớn nhất hệ thống, nhưng mỗi bản ghi nhỏ và chỉ có giá trị vài giây.",
          },
          {
            note: "Ghi vào **Redis GEO** (in-memory, geohash) thay vì DB quan hệ.",
            msgs: [["loc", "geo", "GEOADD d42", "ok"]],
            set: { geo: "drivers: 2M" },
            lesson: "Redis GEO hợp hơn Postgres: vị trí đổi liên tục, mất vài giây dữ liệu không sao.",
            detail: "Score là **geohash** 52-bit nên tìm theo bán kính thành quét dải score; Một primary Postgres khó chịu 400k UPDATE/s vì mỗi lần ghi đều sinh WAL, sửa index và để lại bản cũ cho vacuum. Ở 2M tài xế, shard theo ô H3 hoặc geohash thô (H3 cấp 7 ~5 km²) để thành phố nóng trải ra nhiều shard (https://h3geo.org/docs/core-library/restable/).",
          },
        ],
      },
      {
        name: "Đặt xe & ghép tài xế",
        steps: [
          {
            note: "Rider xem giá.",
            msgs: [
              ["rider", "gw", "POST /fare"],
              ["gw", "ride", "estimate"],
              ["ride", "ridedb", "INSERT fare"],
              ["ride", "rider", "giá ước tính · 15 phút", "ok"],
            ],
            detail: "Giá tính từ quãng đường, thời gian và surge. Fare lưu DB để giá đã báo được **khoá lại**, thường có hạn vài phút.",
          },
          {
            note: "Rider xác nhận: ride `REQUESTED`, gọi Matching.",
            msgs: [
              ["rider", "gw", "POST /rides"],
              ["gw", "ride", "createRide"],
              ["ride", "ridedb", "ride#7 REQUESTED"],
              ["ride", "match", "match(ride#7)"],
            ],
            set: { ridedb: "ride#7 REQUESTED" },
            detail: "Ghi DB trước để Matching crash thì chuyến vẫn còn và được ghép lại. Mỗi lần chuyển trạng thái là conditional update để không nhảy sai.",
          },
          {
            note: "Tìm tài xế trong bán kính 2km.",
            msgs: [["match", "geo", "GEOSEARCH 2km"], ["geo", "match", "[d42, d7, d13]", "ok"]],
            detail: "Vài ms vì chỉ chạm bộ nhớ; lọc tài xế đang rảnh, 2km trống thì mở rộng dần. Đường chim bay chỉ xấp xỉ, hệ thật xếp lại theo ETA.",
          },
          {
            note: "**Khoá tài xế** gần nhất 10s để không chuyến nào khác gửi offer cho d42.",
            msgs: [["match", "lock", "SET driver:d42 NX EX 10"], ["lock", "match", "OK", "ok"]],
            set: { lock: "d42 → ride#7" },
            detail: "Không khoá thì hai rider gần nhau cùng chọn d42; `NX` cho đúng một chuyến lấy lock, chuyến kia chuyển tài xế kế. TTL 10s là thời gian suy nghĩ và chống lock kẹt khi Matching chết.",
          },
          {
            note: "Gửi offer qua kết nối đang mở tới app tài xế; tài xế nhận.",
            msgs: [
              ["match", "driver", "offer ride#7", "warn"],
              ["driver", "gw", "PATCH accept"],
              ["gw", "ride", "accept"],
            ],
            detail: "Offer đi qua kết nối đang mở, push chỉ là dự phòng vì có thể trễ vài giây. Ride Service kiểm lock vẫn là `d42 → ride#7`, hết hạn thì từ chối lời nhận.",
          },
          {
            note: "Cập nhật ride, báo rider.",
            msgs: [["ride", "ridedb", "ride#7 ACCEPTED", "ok"], ["ride", "rider", "Tài xế đang tới", "ok"]],
            set: { ridedb: "ride#7 ACCEPTED (d42)" },
            good: ["ridedb"],
            lesson: "Proximity search + TTL lock: mỗi tài xế chỉ nhận một offer tại một thời điểm.",
            detail: "`WHERE status='REQUESTED'` nên hai lời nhận cùng lúc chỉ một thắng. Từ giờ trạng thái bận của tài xế nằm ở Ride DB, source of truth.",
          },
        ],
      },
      {
        name: "Tài xế không phản hồi",
        steps: [
          {
            note: "Matching gửi offer cho d42, lock giữ 10s.",
            set: { lock: "d42 → ride#7" },
            msgs: [["match", "driver", "offer → d42", "warn"]],
            detail: "Trong 10 giây không chuyến nào khác mời d42, còn rider phải chờ. TTL dài cho tài xế nghĩ lâu hơn nhưng rider chờ lâu hơn.",
          },
          {
            note: "10s không phản hồi, lock **tự hết hạn**.",
            set: { lock: "(hết hạn)" },
            bad: ["driver"],
            detail: "Không có TTL thì tài xế mất sóng bị khoá mãi. Matching cần timer riêng: sự kiện `expired` của Redis chỉ phát khi key bị xoá thật nên có thể trễ, và Pub/Sub mất tin khi client rớt kết nối (https://redis.io/docs/latest/develop/pubsub/keyspace-notifications/).",
          },
          {
            note: "Chuyển sang tài xế kế tiếp.",
            msgs: [
              ["match", "lock", "SET driver:d7 NX EX 10"],
              ["lock", "match", "OK", "ok"],
              ["match", "driver", "offer → d7", "warn"],
              ["driver", "gw", "accept (d7)", "ok"],
            ],
            set: { lock: "d7 → ride#7" },
            lesson: "Vòng offer, timeout, người kế tiếp nên chạy trong durable workflow (Temporal/queue) để không mất chuyến khi restart.",
            detail: "d42 bấm nhận muộn thì conditional update thấy `ride#7` đã `ACCEPTED` và từ chối. Vòng này có thể qua nhiều tài xế, mỗi người chờ tới 10 giây, nên chạy trong **durable workflow**: service restart thì tiếp tục đúng bước.",
          },
        ],
      },
    ],
  },
  diagrams: [
    {
      src: "content/svg/uber-geohash.svg",
      caption: "GEOSEARCH quét ô geohash chứa tâm cùng 8 ô kề, vì hai ô sát nhau có thể khác prefix.",
      source: "https://redis.io/docs/latest/commands/geoadd/",
    },
  ],
  deep: [
    {
      q: "Ghi 400k vị trí/giây?",
      bad: "UPDATE Postgres mỗi lần.",
      good: "PostGIS + batch ghi.",
      great: "Redis GEO in-memory, heartbeat key có TTL, adaptive interval.",
      why: {
        bad: "Ứng viên biến mỗi lần gửi vị trí thành một `UPDATE` vào Postgres. Mỗi `UPDATE` sinh WAL, sửa index và để lại bản cũ cho vacuum; ước lượng một primary chỉ chịu cỡ vài chục nghìn write/s, xa mức 400k/s. Dữ liệu chỉ sống 5 giây mà ghi bền xuống đĩa là phí.",
        good: "Gom nhiều vị trí vào một transaction giảm số lần commit, còn PostGIS (extension không gian của Postgres) cho spatial index để tìm theo bán kính. Nhưng hệ vẫn ghi đĩa và sửa index cho dữ liệu sống 5 giây, và vị trí trễ thêm đúng bằng khoảng chờ gom lô.",
        great: "Redis GEO là sorted set trong RAM với score là geohash, nên `GEOADD` và `GEOSEARCH` đều nhanh và không chạm đĩa; ước lượng một cluster Redis vài shard đủ chịu 400k write/s. Phần tử trong GEO set không tự hết hạn, nên tài xế mất tín hiệu được dọn nhờ heartbeat key có TTL cùng job `ZREM`. Adaptive interval giãn nhịp gửi khi tài xế đứng yên, cắt phần lớn write vô ích.",
      },
    },
    {
      q: "Không gửi một tài xế cho hai chuyến?",
      bad: "Kiểm tra trong code rồi gửi (race condition).",
      good: "Cột status trong DB + transaction.",
      great: "Redis lock theo driver (`SET NX EX 10`), xác nhận bằng conditional update.",
      why: {
        bad: "Ứng viên đọc trạng thái tài xế, thấy rảnh thì gửi offer. Hai instance Matching có thể cùng đọc thấy d42 rảnh trước khi ai kịp ghi, nên cùng mời: lỗi check-then-act, tức kiểm tra và hành động không nằm trong một thao tác atomic.",
        good: "Ứng viên đổi cột `status` của tài xế trong transaction, nên DB chặn được gán trùng. Nhưng vòng mời kéo dài tới 10 giây: giữ row lock suốt thời gian đó làm DB nghẽn khi nhiều chuyến ghép cùng lúc, còn nhả lock sớm thì lại race.",
        great: "`SET NX` atomic nên chỉ một instance giành được tài xế, còn `EX 10` tự nhả khi Matching chết hoặc tài xế im lặng. Khi nhận, Ride Service kiểm lock còn thuộc chuyến này rồi ghi `WHERE status='REQUESTED'`, nên lời nhận muộn bị từ chối. Lock vẫn có thể hết hạn giữa hai bước đó, nên DB giữ chốt cuối, ví dụ partial unique index cho mỗi tài xế một chuyến đang chạy (https://www.postgresql.org/docs/current/indexes-partial.html).",
      },
    },
    {
      q: "Không mất yêu cầu lúc peak?",
      bad: "Xử lý đồng bộ trong request.",
      good: "Autoscale Matching Service.",
      great: "Queue Kafka partition theo khu vực, workflow bền cho vòng ghép.",
      why: {
        bad: "Ứng viên chạy cả vòng ghép trong request HTTP của rider. Quá tải thì request timeout và rơi mất, còn instance crash giữa vòng ghép thì chuyến biến mất vì tiến độ chỉ nằm trong bộ nhớ.",
        good: "Ứng viên thêm instance khi tải tăng, nên chịu được tải tăng dần. Nhưng máy mới cần vài phút để lên trong khi peak lúc tan tầm hay trời mưa đến trong vài giây, và autoscale không cứu chuyến đang ghép dở khi instance chết.",
        great: "Kafka lưu request bền, partition theo khu vực, nên peak chỉ làm hàng đợi dài thêm chứ không mất chuyến. Workflow bền (Temporal) ghi lại từng bước của vòng ghép, worker chết thì worker khác chạy tiếp đúng bước. Xem Durable Execution.",
      },
    },
  ],
  sims: ["redlock", "durable-replay"],
  tiers: [
    {
      title: "Ghép một chuyến",
      angle: "Thiết kế tối thiểu: tìm tài xế gần và không gán trùng.",
      points: [
        "Vị trí tài xế ghi vào Redis GEO; Matching dùng `GEOSEARCH` lấy tài xế trong bán kính rồi mời lần lượt.",
        {
          t: "Trạng thái chuyến `REQUESTED` rồi `ACCEPTED` ghi ở Postgres, mỗi lần chuyển bằng conditional update.",
          why: "Hai lời nhận đến cùng lúc thì chỉ một bản ghi đổi được. Postgres là nguồn sự thật cho tài xế đang bận.",
        },
        "Offer có hạn vài giây; hết hạn thì mời tài xế kế.",
      ],
    },
    {
      title: "Thành phố đông, hàng trăm nghìn tài xế",
      angle: "Từ đúng sang nhanh: dữ liệu vị trí nóng theo vùng.",
      points: [
        {
          t: "Shard Redis GEO theo ô địa lý (H3 hoặc geohash thô), để thành phố đông trải ra nhiều node.",
          why: "Một sorted set chung cho mọi tài xế là một key nóng. Tìm tài xế gần biên ô thì phải truy vấn thêm các ô kề.",
        },
        "Xếp hạng ứng viên theo ETA đường thật, đường chim bay chỉ để lọc thô.",
        {
          t: "Ghép theo lô vài giây cho cả cụm thay vì tham lam từng chuyến.",
          why: "Chọn tài xế gần nhất cho chuyến đầu có thể làm chuyến sau thiệt. Gom lô vài giây cho phép tối ưu tổng thời gian chờ, đổi lại mỗi chuyến chờ thêm một chút.",
        },
      ],
    },
    {
      title: "Redis mất, Matching chết",
      angle: "Từ nhanh sang bền: dữ liệu vị trí và tiến độ ghép có thể biến mất.",
      points: [
        {
          t: "Redis GEO mất thì tự dựng lại từ heartbeat: vài giây sau tài xế đã gửi lại vị trí.",
          why: "Vị trí chỉ có giá trị vài giây nên không cần bền. Trong lúc dựng lại, ghép tạm bằng danh sách tài xế rảnh theo vùng từ lần cuối biết.",
        },
        {
          t: "Lời nhận (`accept`) idempotent theo `rideId` và `driverId`, vì app gửi lại khi mạng chập chờn.",
          why: "Gửi lại cùng lời nhận phải cho cùng kết quả. Nếu không, tài xế thấy lỗi dù chuyến đã gán đúng.",
        },
        "Mất mạng giữa chuyến: app tài xế lưu đệm vị trí và gửi bù khi có mạng để tính cước đúng.",
      ],
    },
    {
      title: "Vị trí là dữ liệu nhạy cảm",
      angle: "Từ bền sang an toàn: vị trí lộ hay giả đều gây hại, và vận hành cần thấy rõ.",
      points: [
        {
          t: "Rider chỉ thấy vị trí tài xế khi đã ghép, và vị trí đón làm tròn trước khi lộ.",
          why: "Vị trí chính xác của tài xế rảnh cho phép theo dõi người. Làm tròn và trễ nhẹ giảm rủi ro mà vẫn đủ để rider thấy xe đang tới.",
        },
        "Phát hiện GPS giả: vận tốc phi thực tế, nhảy toạ độ, và đối chiếu với tín hiệu mạng.",
        "Lịch sử vị trí giữ có thời hạn, truy cập có audit; chỉ chuyến đã kết thúc mới lưu tuyến đường.",
        "Số liệu vận hành: thời gian ghép p95, tỉ lệ tài xế bỏ offer, số chuyến không ghép được theo vùng.",
      ],
    },
    {
      title: "Giá theo cung cầu và chi phí",
      angle: "Từ an toàn sang tiến hoá: thêm sản phẩm mới trên cùng hạ tầng vị trí.",
      points: [
        {
          t: "Giá tăng giờ cao điểm tính theo ô: số yêu cầu chia số tài xế rảnh, làm mượt theo thời gian.",
          why: "Đổi giá theo từng giây gây giá nhảy loạn. Giá đã báo được khoá trong fare để rider không bị đổi giữa chừng.",
        },
        "Đi chung xe cần thêm bước ghép nhiều rider theo tuyến, dùng lại GEO và workflow hiện có.",
        "Chia hệ thống thành cell theo thành phố để sự cố một vùng không lan, và dữ liệu ở gần người dùng.",
        "Tuyến đường chi tiết ghi sample thưa vào kho lạnh; Redis chỉ giữ vị trí hiện tại.",
      ],
    },
  ],
});
