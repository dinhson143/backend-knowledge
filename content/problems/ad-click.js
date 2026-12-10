BK.problem({
  id: "ad-click",
  level: 3,
  title: "Ad Click Aggregator",
  hi: "ad-click-aggregator",
  summary: "Ghi nhận hàng chục nghìn click/giây không mất, không đếm trùng; advertiser xem số theo phút.",
  topics: ["kafka", "streams", "queue", "pattern-scaling-writes", "idempotency"],
  fr: ["User click quảng cáo → redirect tới trang advertiser", "Advertiser xem số click theo phút / giờ / ngày"],
  nfr: [
    {
      t: "10k click/s trung bình, peak cao hơn nhiều",
      why: "Peak gấp nhiều lần trung bình khi campaign lớn chạy hoặc vào giờ cao điểm. Kafka làm vùng đệm giữa ingest và xử lý, nên Flink tụt lại vài phút cũng không làm chậm redirect; thêm partition để scale ngang.",
    },
    {
      t: "Query < 1s",
      why: "Dashboard là màn hình tương tác: advertiser đổi khoảng thời gian rồi chờ biểu đồ. Muốn dưới 1s thì chỉ query bảng đã gộp sẵn trong OLAP columnar, không bao giờ quét raw.",
    },
    {
      t: "**Không mất click, không đếm trùng** (liên quan tiền)",
      why: "Mất click là thất thu, đếm trùng là tính tiền sai. Cần log bền, exactly-once trong Flink, dedupe theo id và đối soát batch.",
    },
    {
      t: "Số liệu gần realtime (trễ vài phút)",
      why: "Advertiser chỉ cần chỉnh campaign theo xu hướng, trễ vài phút được. Nhờ đó aggregate theo cửa sổ phút thay vì cập nhật counter từng click.",
    },
  ],
  capacity: "10k × 86,400 s ≈ 864M click/ngày → raw event phải vào log bền vững; query chạy trên bảng đã aggregate.",
  entities: ["Ad", "Click event", "Aggregated metric (ad, minute, count)"],
  api: ["GET /click?adId&impressionId → 302 advertiser URL", "GET /ads/{id}/metrics?from&to&granularity"],
  hldWhy: [
    "Click Processor chỉ ghi vào **Kafka** rồi redirect.",
    "Kafka là log bền nên không mất click.",
    "Flink aggregate theo phút, còn S3 raw cùng Spark dùng để đối soát batch.",
    "**OLAP DB** (ClickHouse) trả lời dưới 1s vì columnar chỉ đọc cột cần và nén tốt.",
  ],
  hld: {
    id: "hld-ad-click",
    title: "HLD — Ad Click Aggregator",
    h: 360,
    scenario: "Click vào Kafka, Flink đếm theo phút ghi OLAP, Spark đối soát từ raw trên S3.",
    context: "Click Processor chặn trùng, ghi event vào Kafka và redirect ngay; Flink đếm theo phút vào OLAP, Spark đếm lại từ S3 để sửa số. Để ý con số `ad7 10:01` đổi từ 1532 thành 1540 sau đối soát.",
    nodes: [
      { id: "browser", x: 80, y: 80, label: "Browser" },
      { id: "adv", x: 80, y: 280, label: "Advertiser", s: "dashboard" },
      { id: "click", x: 280, y: 80, label: "Click Processor", w: 150 },
      { id: "query", x: 280, y: 280, label: "Query Service" },
      { id: "kafka", x: 490, y: 80, label: "Kafka" },
      { id: "flink", x: 700, y: 80, label: "Flink" },
      { id: "s3", x: 490, y: 180, label: "S3 raw + Spark", w: 150 },
      { id: "olap", x: 700, y: 280, label: "OLAP DB", s: "ClickHouse" },
    ],
    links: [
      ["browser", "click"],
      ["adv", "query"],
      ["click", "kafka"],
      ["kafka", "flink"],
      ["kafka", "s3"],
      ["flink", "olap"],
      ["query", "olap"],
      ["s3", "olap"],
    ],
    variants: [
      {
        name: "Ghi nhận click",
        steps: [
          {
            note: "User bấm quảng cáo; request kèm `impressionId` đã ký.",
            msgs: [["browser", "click", "GET /click?ad=7&imp=x9"]],
            detail: "x9 được **ký** (HMAC) lúc quảng cáo hiển thị nên kẻ gian không bịa được. Mỗi impression tính tối đa một click, chống spam và tính tiền đúng.",
          },
          {
            note: "Kiểm tra trùng impressionId rồi ghi event vào **Kafka** (partition theo adId).",
            msgs: [["click", "kafka", "ClickEvent ad7", "ok"]],
            set: { kafka: "partition 3: ad7" },
            detail: "Dedupe bằng `SET NX` có TTL trong Redis; ghi Kafka lỗi thì phải xoá key, không thì retry bị coi là trùng. Key = adId đưa mọi click của ad7 vào partition 3, nhưng ad cực hot gây **hot partition**, giải bằng hậu tố ngẫu nhiên.",
          },
          {
            note: "Trả **302** sang trang advertiser ngay, không chờ xử lý số liệu.",
            msgs: [["click", "browser", "302 advertiser.com", "ok"]],
            detail: "Trả 302 ngay sau khi Kafka ack; redirect chậm thì user bỏ đi. Mọi xử lý số liệu chạy bất đồng bộ phía sau.",
          },
          {
            note: "Flink đếm theo **tumbling window 1 phút** cho từng ad, flush vào OLAP.",
            msgs: [["kafka", "flink", "stream"], ["flink", "olap", "ad7 · 10:01 · 1532", "ok"]],
            set: { flink: "window 10:01", olap: "ad7 10:01 = 1532" },
            lesson: "Raw event vào log bền, aggregate bằng stream, query trên bảng đã gộp.",
            detail: "Cửa sổ đóng theo **event time** và watermark nên click đến muộn vài giây vẫn vào đúng phút. Checkpoint chống đếm trùng trong state, còn sink phải ghi idempotent (upsert theo `ad · phút`) hoặc commit theo transaction (https://nightlies.apache.org/flink/flink-docs-stable/docs/connectors/datastream/overview/).",
          },
        ],
      },
      {
        name: "Advertiser xem số",
        steps: [
          {
            note: "Dashboard hỏi click theo phút trong 24h.",
            msgs: [
              ["adv", "query", "GET /ads/7/metrics"],
              ["query", "olap", "SUM GROUP BY minute"],
              ["olap", "query", "1440 rows", "ok"],
              ["query", "adv", "chart", "ok"],
            ],
            lesson: "Query < 1s dù hàng tỷ click raw, vì chỉ chạy trên dữ liệu đã aggregate.",
            detail: "Query chỉ quét **1440 dòng** (24 × 60) của ad7, ClickHouse lưu cột và sắp theo (adId, minute). Xem theo giờ/ngày thì cộng tiếp hoặc giữ bảng rollup.",
          },
        ],
      },
      {
        name: "Đối soát",
        steps: [
          {
            note: "Kafka đồng thời đổ raw event xuống S3.",
            msgs: [["kafka", "s3", "raw events"]],
            set: { s3: "raw: 864M click/ngày" },
            detail: "Một consumer group khác (Kafka Connect S3 sink) đổ ~**864M click/ngày** xuống S3, độc lập với Flink. S3 rẻ và bền nên là **nguồn sự thật** khi tranh chấp với advertiser.",
          },
          {
            note: "Batch job (Spark) mỗi giờ đếm lại từ raw, so với số Flink đã ghi.",
            set: { s3: "recount 10:00–11:00" },
            msgs: [["s3", "olap", "so sánh", "warn"]],
            detail: "Batch không bị giới hạn bởi watermark hay state trong RAM. Stream lệch vì event đến **muộn hơn watermark**, bug, hoặc restart xử lý trùng/thiếu.",
          },
          {
            note: "Lệch (event đến trễ, lỗi stream) thì ghi đè số đúng.",
            msgs: [["s3", "olap", "fix ad7 10:01 = 1540", "ok"]],
            set: { olap: "ad7 10:01 = 1540 ✓" },
            lesson: "Stream cho tốc độ, batch cho độ chính xác, không lệch tiền với advertiser.",
            detail: "Spark sửa 1532 thành 1540 (8 click đến trễ): **Lambda architecture** thu nhỏ, hoá đơn dựa trên số đã đối soát. Xem Lambda Architecture: batch + speed.",
          },
        ],
      },
    ],
  },
  deep: [
    {
      q: "Scale 10k+ click/s, có ad cực hot?",
      bad: "Ghi thẳng mỗi click vào DB.",
      good: "Kafka partition theo `adId`.",
      great: "Partition theo `adId`, thêm key salting (`adId#0..N`) cho ad hot, Flink gộp lại.",
      why: {
        bad: "Mỗi click là một transaction, 10k write/s trung bình làm DB nghẽn. DB chậm thì redirect chậm theo.",
        good: "Kafka hấp thụ write tốt, partition theo `adId` cho Flink đếm mỗi ad một chỗ. Nhưng ad cực hot dồn vào một partition, consumer đó thành bottleneck.",
        great: "Key salting rải click của ad hot ra N partition cho N consumer, nên một ad không còn giới hạn bởi tốc độ của một consumer. Flink cộng các count con và kết quả vẫn đúng vì phép đếm cộng dồn được. Xem Hot Key & Data Skew.",
      },
    },
    {
      q: "Không mất và không đếm trùng?",
      bad: "Đếm trong RAM của app server.",
      good: "Kafka retention và Flink checkpoint cho exactly-once trong pipeline.",
      great: "Dedupe theo `impressionId` đã ký ở Click Processor, đối soát batch từ raw S3.",
      why: {
        bad: "Counter nằm trong RAM nên crash là mất số chưa flush. Nhiều server cũng không đếm nhất quán chung được.",
        good: "Checkpoint (ảnh chụp định kỳ state và offset Kafka) cho phép khôi phục đúng chỗ, nên crash không mất hay trùng trong pipeline, nếu sink ghi idempotent. Nhưng click trùng từ nguồn (bấm hai lần, bot, retry) đã thành hai event nên vẫn bị đếm.",
        great: "Dedupe `impressionId` (`SET NX` có TTL) trước Kafka loại click lặp và id giả, vì server ký id lúc hiển thị. Batch reconciliation trên S3 là lớp kiểm tra thứ hai cho dữ liệu tiền.",
      },
    },
    {
      q: "Query nhanh trên dữ liệu khổng lồ?",
      bad: "COUNT(*) trên bảng raw.",
      good: "Pre-aggregate theo phút.",
      great: "OLAP columnar (ClickHouse, Druid) với rollup giờ/ngày, chỉ query bảng đã gộp.",
      why: {
        bad: "`COUNT(*)` trên vài tháng raw là quét hàng chục tỷ row (~864M mỗi ngày), mất phút tới giờ.",
        good: "Gộp theo (ad, phút) giảm số row rất nhiều. Nhưng query 30 ngày vẫn cộng 43,200 bucket mỗi ad, và row-store đọc cả row dù cần một cột.",
        great: "Columnar chỉ đọc cột cần và nén mạnh nên scan aggregate nhanh hơn nhiều lần. Rollup giờ/ngày giảm 60–1440 lần số row, nên query 30 ngày chỉ còn 720 hoặc 30 dòng mỗi ad và vẫn dưới 1s. Xem OLAP, Column Store & Warehouse.",
      },
    },
  ],
  sims: ["kafka-delivery", "idem-retry"],
  tiers: [
    {
      title: "Click vào log, số vào bảng",
      angle: "Thiết kế tối thiểu: ghi nhận click nhanh, advertiser đọc số đã gộp.",
      points: [
        "Click Processor ghi event vào Kafka rồi trả 302 ngay, không chờ đếm.",
        {
          t: "Một job đếm theo (ad, phút) ghi vào bảng OLAP; dashboard chỉ query bảng này.",
          why: "Query không bao giờ quét raw. Bảng gộp theo phút chỉ có 1440 dòng mỗi ad mỗi ngày.",
        },
        "Mỗi click mang `impressionId` ký HMAC để click không bịa được và mỗi impression tính một lần.",
      ],
    },
    {
      title: "Peak gấp 10 và ad cực hot",
      angle: "Từ đúng sang nhanh: ingest và aggregate phải scale theo partition và theo tải lệch.",
      points: [
        {
          t: "Chọn số partition Kafka từ peak mong muốn, vì consumer song song tối đa bằng số partition.",
          why: "Tăng partition sau này đổi ánh xạ key sang partition nên thứ tự theo key bị xáo. Để dư partition từ đầu rẻ hơn migrate.",
        },
        "Gộp hai tầng cho ad hot: đếm cục bộ trên từng partition con, rồi cộng ở tầng sau.",
        {
          t: "Ghi OLAP theo lô lớn, không ghi từng dòng; đo consumer lag để tự scale.",
          why: "ClickHouse tạo một part mỗi lần insert, nên docs khuyên lô tối thiểu 1,000 dòng và tốt nhất 10,000 đến 100,000 dòng (https://clickhouse.com/docs/concepts/features/operations/insert/bulkinserts). Lag tăng liên tục nghĩa là cần thêm consumer.",
        },
      ],
    },
    {
      title: "Restart, event muộn, sink trùng",
      angle: "Từ nhanh sang bền: số vẫn đúng khi stream restart hoặc event đến sai thứ tự.",
      points: [
        {
          t: "Producer dùng `acks=all` và idempotent producer để retry không tạo bản ghi trùng.",
          why: "`enable.idempotence` mặc định bật từ Kafka 3.0.1, 3.1.1 và 3.2.0 khi không có cấu hình xung đột; bản 3.0.0 và 3.1.0 có lỗi khiến mặc định này không áp dụng. Idempotence cần `acks=all`, và retry do timeout mạng khi đó không ghi trùng vào log (https://kafka.apache.org/32/getting-started/upgrade/).",
        },
        {
          t: "Event muộn: đặt allowed lateness cho window, phần muộn hơn nữa đi side output để batch sửa.",
          why: "Mặc định allowed lateness bằng 0 và event muộn bị bỏ. Window bắn lại khi có event muộn nên sink phải ghi đè theo khoá (ad, phút), không cộng dồn (https://nightlies.apache.org/flink/flink-docs-stable/docs/dev/datastream/operators/windows/). Xem Windowing & Stream Join.",
        },
        {
          t: "Bảng OLAP dùng khoá (ad, phút) và đọc bằng `FINAL` hoặc `argMax` khi cần số khử trùng.",
          why: "ReplacingMergeTree chỉ khử trùng khi merge nền, thời điểm không đoán trước, nên truy vấn thường vẫn có thể thấy dòng trùng (https://clickhouse.com/docs/reference/engines/table-engines/mergetree-family/replacingmergetree).",
        },
      ],
    },
    {
      title: "Click giả và dữ liệu cá nhân",
      angle: "Từ bền sang an toàn: kẻ gian bơm click, còn dữ liệu click chứa thông tin người dùng.",
      points: [
        {
          t: "Gắn cờ click không hợp lệ (bot, trùng IP dồn dập) ở luồng riêng, giữ raw và loại khỏi số tính tiền.",
          why: "Không xoá raw để còn bằng chứng khi advertiser tranh chấp. Quy tắc lọc đổi theo thời gian nên áp lại được lên raw khi rule mới ra.",
        },
        "HMAC của `impressionId` có thời hạn và khoá xoay vòng; click quá hạn hoặc sai chữ ký bị từ chối.",
        {
          t: "Giới hạn tốc độ click theo IP và theo ad ở Click Processor trước khi ghi Kafka.",
          why: "Click rác bị chặn trước Kafka thì không chiếm partition, không vào Flink và không phải đối soát lại. Rate limit chỉ chặn được kiểu bơm thô; bot rải nhiều IP vẫn cần luồng gắn cờ phía sau.",
        },
        "IP và user agent là dữ liệu cá nhân: hash hoặc cắt bớt, và áp thời hạn lưu cho raw.",
        "Cảnh báo khi độ trễ OLAP so với Kafka vượt ngưỡng hoặc số đối soát lệch quá tỉ lệ cho phép.",
      ],
    },
    {
      title: "Raw phình và thêm chiều phân tích",
      angle: "Từ an toàn sang tiến hoá: dữ liệu tích luỹ nhiều năm, schema và chiều số liệu tăng dần.",
      points: [
        {
          t: "S3 raw chuyển dần sang lớp lưu trữ rẻ hơn bằng lifecycle rule, giữ đủ lâu cho đối soát.",
          why: "Lifecycle chuyển object sang S3 Glacier sau số ngày cấu hình. Lớp Glacier có thời gian lưu tối thiểu nên đừng chuyển dữ liệu còn cần đối soát thường xuyên (https://docs.aws.amazon.com/AmazonS3/latest/userguide/how-to-set-lifecycle-configuration-intro.html).",
        },
        {
          t: "Bảng phút chỉ giữ ít tuần nhờ TTL; bảng giờ và ngày giữ lâu hơn.",
          why: "TTL của ClickHouse xoá dòng hết hạn trong merge nền. Docs khuyên partition theo cùng mốc ngày hoặc tháng dùng trong TTL để bỏ cả partition (https://clickhouse.com/docs/concepts/features/operations/delete/ttl).",
        },
        {
          t: "Event có trường phiên bản; thêm trường mới theo kiểu tương thích để consumer cũ vẫn đọc được.",
          why: "Producer và consumer deploy lệch nhau nên schema phải đọc được cả hai chiều. Thiếu bước này, một trường mới có thể làm consumer cũ lỗi và dừng cả pipeline.",
        },
        "Thêm chiều (quốc gia, thiết bị) làm số dòng nhân theo tích cardinality, nên chỉ rollup chiều advertiser thực sự dùng.",
      ],
    },
  ],
});
