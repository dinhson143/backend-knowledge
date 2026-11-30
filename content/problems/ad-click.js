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
      why: "Peak gấp nhiều lần trung bình (campaign, giờ cao điểm). Kafka làm buffer giữa ingest và xử lý, partition để scale ngang.",
    },
    {
      t: "Query < 1s",
      why: "Advertiser xem dashboard tương tác, chậm là khó chịu. Chỉ query bảng đã pre-aggregate trong OLAP columnar, không quét raw.",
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
  capacity: "~864M click/ngày → raw event phải vào log bền vững; query chạy trên bảng đã aggregate.",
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
            detail: "Spark sửa 1532 thành 1540 (8 click đến trễ): **Lambda architecture** thu nhỏ. Hoá đơn dựa trên số đã đối soát.",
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
        great: "Key salting rải click của ad hot ra N partition cho N consumer. Flink cộng các count con, vẫn đúng vì phép đếm có tính cộng.",
      },
    },
    {
      q: "Không mất và không đếm trùng?",
      bad: "Đếm trong RAM của app server.",
      good: "Kafka retention và Flink checkpoint cho exactly-once trong pipeline.",
      great: "Dedupe theo `impressionId` đã ký ở Click Processor, đối soát batch từ raw S3.",
      why: {
        bad: "Counter nằm trong RAM nên crash là mất số chưa flush. Nhiều server cũng không đếm nhất quán chung được.",
        good: "Checkpoint lưu state + offset nên crash không mất hay trùng trong pipeline, nếu sink ghi idempotent. Nhưng click trùng từ nguồn (bấm hai lần, bot, retry) đã thành hai event nên vẫn bị đếm.",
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
        great: "Columnar chỉ đọc cột cần và nén mạnh nên scan aggregate nhanh hơn nhiều lần. Rollup giờ/ngày giảm 60–1440 lần số row cho query khoảng dài.",
      },
    },
  ],
  sims: ["kafka-delivery", "idem-retry"],
});
