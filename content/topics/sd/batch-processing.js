BK.topic({
  id: "batch-processing",
  track: "sd",
  section: "sd-tech",
  title: "MapReduce & Spark",
  goal: "Giải thích map, shuffle, reduce, xử lý data skew và chọn batch hay stream",
  needs: ["sharding", "blob"],
  tldr: {
    t: "**Batch processing** chạy job trên cả tập dữ liệu đã có: map song song, **shuffle** gom theo key qua mạng, reduce tổng hợp. Spark nối các bước thành DAG.",
    why: "Dữ liệu không vừa một máy nên chia theo partition cho nhiều máy. Bước cần gom theo key thì buộc phải dời dữ liệu giữa các máy.",
  },
  diagrams: [
    {
      src: "content/svg/batch-processing-shuffle-skew.svg",
      caption: "Bốn bước map, combiner, shuffle, reduce; key A chiếm nửa dữ liệu nên một reducer gánh gần hết job.",
      source: "https://research.google/pubs/mapreduce-simplified-data-processing-on-large-clusters/",
    },
  ],
  story: {
    problem: "Đếm lượt xem từng video trên 10 TB log trong S3; một máy đọc tuần tự mất nhiều ngày.",
    idea: "Chia file cho hàng trăm máy đếm song song, rồi gom số đếm theo video về đúng một máy để cộng.",
    tradeoff: "Kết quả trễ theo chu kỳ job; shuffle tốn mạng và đĩa; một key quá lớn làm cả job chờ.",
  },
  sections: [
    {
      title: "MapReduce",
      flow: true,
      points: [
        {
          t: "**Map** — nhận một cặp key/value, sinh các cặp key/value trung gian.",
          why: "Người viết chỉ viết hai hàm map và reduce; runtime lo chia input, lên lịch trên các máy, xử lý máy chết và truyền dữ liệu giữa máy (https://research.google/pubs/mapreduce-simplified-data-processing-on-large-clusters/).",
        },
        {
          t: "**Combiner** (tuỳ chọn) — cộng sơ bộ ngay ở máy map, trước khi shuffle.",
          why: "Phép cộng có tính kết hợp nên cộng trước một phần vẫn đúng. Đếm từ: gửi `(video, 1000)` thay vì 1000 lần `(video, 1)`, nên lượng dữ liệu qua mạng giảm mạnh.",
        },
        {
          t: "**Shuffle** — gửi mỗi cặp trung gian tới reducer phụ trách `hash(key) % R`.",
          why: "Mọi value của một key phải về cùng một reducer thì mới cộng đúng.",
        },
        {
          t: "**Reduce** — gộp mọi value của cùng một key trung gian thành kết quả.",
          why: "Reducer chỉ chạy khi shuffle đã đưa đủ value của key về máy nó.",
        },
      ],
    },
    {
      title: "Spark: transformation, action, shuffle",
      points: [
        {
          t: "**Transformation lazy** — `map`, `filter` chỉ ghi lại kế hoạch; **action** như `count`, `collect`, `save` mới chạy job.",
          why: "Biết cả chuỗi bước trước khi chạy thì Spark gộp các bước không cần shuffle vào cùng một stage (https://spark.apache.org/docs/latest/rdd-programming-guide.html).",
        },
        {
          t: "**Shuffle** đắt vì có disk I/O, serialize dữ liệu và network I/O. `groupByKey`, `reduceByKey`, `join`, `repartition` gây shuffle.",
          why: "Mỗi shuffle cắt DAG thành stage mới; stage sau chờ stage trước ghi xong output.",
        },
        {
          t: "Dùng `reduceByKey` thay `groupByKey` để cộng sơ bộ trước shuffle.",
          why: "`groupByKey` gửi mọi value qua mạng rồi mới gộp; `reduceByKey` gộp trong từng partition trước, giống combiner.",
        },
        {
          t: "**Lineage** — partition mất thì Spark tính lại từ chuỗi transformation tạo ra nó; `cache()` giữ kết quả trong memory để dùng lại.",
          why: "Fault tolerance không cần chép dữ liệu trung gian, vì luôn dựng lại được từ input.",
        },
        {
          t: "**Broadcast join** — bảng nhỏ hơn `spark.sql.autoBroadcastJoinThreshold` (mặc định 10 MB) được gửi tới mọi máy, bảng lớn không phải shuffle.",
          why: "Mỗi máy join phần bảng lớn của mình với bản sao bảng nhỏ ngay tại chỗ (https://spark.apache.org/docs/latest/sql-performance-tuning.html).",
        },
      ],
    },
    {
      title: "Ví dụ PySpark: đếm lượt xem theo video",
      code: {
        lang: "python",
        lines: [
          "from pyspark.sql import SparkSession",
          "",
          "spark = SparkSession.builder.appName(\"views\").getOrCreate()",
          ["lines = spark.sparkContext.textFile(\"s3a://logs/2026-11-30/*\")", "Lazy: chưa đọc gì."],
          ["pairs = lines.map(lambda l: (l.split(\"\\t\")[1], 1))", "Map: (video_id, 1). Narrow, không shuffle."],
          ["counts = pairs.reduceByKey(lambda a, b: a + b)", "Shuffle theo video_id, đã cộng sơ bộ trong từng partition."],
          ["counts.saveAsTextFile(\"s3a://reports/views/2026-11-30\")", "Action: lúc này job mới chạy."],
        ],
      },
    },
    {
      title: "Data skew",
      points: [
        {
          t: "**Skew** — một key chiếm 50% dữ liệu thì một task xử lý nửa job, mọi task khác xong rồi ngồi chờ nó.",
          why: "Shuffle gửi mọi bản ghi của một key về một partition, nên thêm máy không chia nhỏ được key đó.",
        },
        {
          t: "**AQE** (bật mặc định từ Spark 3.2) tự tách partition bị skew trong sort-merge join thành nhiều task nhỏ.",
          why: "Partition bị coi là skew khi lớn hơn 5 lần trung vị và lớn hơn 256 MB (giá trị mặc định).",
        },
        {
          t: "**Salting** — thêm hậu tố ngẫu nhiên `key#0..9` để chia hot key, tổng hợp hai lần: theo key có salt, rồi theo key gốc.",
          why: "Cùng ý với write sharding của hot key: rải một key ra nhiều partition, trả giá bằng một bước gộp thêm.",
        },
        "**Tách riêng hot key** — xử lý nó bằng broadcast hay đường riêng, phần còn lại chạy bình thường.",
      ],
    },
    {
      title: "Batch hay stream",
      table: {
        head: ["", "Batch", "Stream"],
        rows: [
          ["Input", "Tập dữ liệu có hạn, đã có", "Event liên tục, không có điểm cuối"],
          ["Độ trễ kết quả", "Phút tới giờ, theo chu kỳ", "Giây hoặc thấp hơn"],
          ["Chạy lại", "Dễ: chạy lại job trên input", "Khó: cần replay log, quản lý state"],
          ["Dùng khi", "Báo cáo, backfill, train model", "Cảnh báo, dashboard realtime, fraud"],
        ],
      },
      points: [
        "Nhiều hệ chạy cả hai: stream cho số gần đúng ngay, batch hằng đêm tính lại số chính xác từ dữ liệu thô.",
      ],
    },
  ],
  tips: [
    "Thấy “xử lý lại toàn bộ log”, “báo cáo hằng ngày”, “backfill” thì đề xuất batch job đọc S3, ghi ra kho analytics.",
    "Nói luôn key của shuffle và rủi ro skew của key đó.",
  ],
  cards: [
    [
      "Shuffle tốn ở đâu?",
      "Ghi dữ liệu trung gian ra đĩa, serialize, gửi qua mạng tới máy phụ trách key, rồi đọc lại.",
    ],
    [
      "Một key chiếm 50% dữ liệu thì job chậm thế nào?",
      "Một task gánh nửa job, các task khác chờ. Sửa bằng AQE skew join, salting hoặc tách hot key.",
    ],
    [
      "Spark mất một partition giữa job thì làm gì?",
      "Tính lại partition đó từ lineage (chuỗi transformation từ input), không cần chép dữ liệu trung gian sang máy khác.",
    ],
  ],
});
