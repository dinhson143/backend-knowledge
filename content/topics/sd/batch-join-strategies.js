BK.topic({
  id: "batch-join-strategies",
  track: "sd",
  section: "sd-tech",
  title: "Join trong batch: shuffle hay broadcast",
  goal: "Chọn sort-merge, broadcast hay bucket join và gom sự kiện theo phiên",
  needs: ["batch-processing", "db-join-algorithms"],
  tldr: {
    t: "Batch join ghép **toàn bộ** hai tập, không tra index. Hai bảng lớn thì **shuffle** cả hai rồi sort-merge; một bảng nhỏ thì **broadcast** nó; bảng đã chia sẵn theo khoá thì bỏ được shuffle.",
    why: "Join trong batch nghĩa là ghép mọi cặp khớp khoá của cả tập, nên quét hết và đưa các dòng cùng khoá về một máy rẻ hơn gọi mạng cho từng dòng. Cái giá chính là shuffle: ghi đĩa, serialize và gửi qua mạng. Ba chiến lược khác nhau ở chỗ dời bên nào và dời bao nhiêu.",
  },
  story: {
    problem: "Job đêm ghép 3 TB click với người dùng bằng cách gọi API user cho từng click; job chạy cả ngày, DB quá tải.",
    idea: "Chép snapshot bảng người dùng lên cùng kho dữ liệu, rồi đưa click và user cùng `user_id` về một máy để ghép tại chỗ.",
    tradeoff: "Hai bảng lớn phải shuffle cả hai; muốn bỏ shuffle thì bảng phải nhỏ, hoặc phải chia sẵn theo đúng khoá join.",
  },
  diagrams: [
    {
      src: "content/svg/batch-join-strategies-shuffle-broadcast.svg",
      caption: "Sort-merge join shuffle cả click và user theo user_id rồi ghép trên từng máy; broadcast join gửi bảng country nhỏ tới mọi máy nên bảng click không phải dời.",
      source: "https://spark.apache.org/docs/latest/sql-performance-tuning.html",
    },
  ],
  sections: [
    {
      title: "Sort-merge join qua shuffle",
      intro: "Cách mặc định khi cả hai bảng đều lớn. Bốn bước nối tiếp; bước ghép chỉ đúng khi ba bước trước đã đưa đủ dòng cùng khoá về một chỗ.",
      flow: true,
      points: [
        {
          t: "**Rút khoá join** — mỗi task đọc một phần bảng, sinh cặp `(user_id, dòng)` cho cả click lẫn user.",
          why: "Hai bảng là hai input riêng nhưng phải dùng cùng một khoá và cùng một hàm hash. Nếu bảng user ra khoá kiểu chuỗi còn click ra kiểu số thì các dòng khớp sẽ rơi vào partition khác nhau và join ra thiếu.",
        },
        {
          t: "**Shuffle cả hai bên** — gửi mỗi dòng tới partition `hash(user_id) % N`.",
          why: "Đây là bước tốn nhất: cả 3 TB click lẫn bảng user đều đi qua đĩa và mạng. Cơ chế shuffle và vì sao nó đắt nằm ở topic MapReduce & Spark; ở đây chỉ cần nhớ join hai bảng lớn thì cả hai bên đều bị dời.",
        },
        {
          t: "**Sort trong từng partition** — sắp dòng của mỗi bên theo `user_id`.",
          why: "Có thứ tự thì bước sau chỉ cần quét tuần tự, không phải giữ cả partition trong memory như hash join. Có thể sắp thêm để dòng user đứng trước các click của cùng người (kỹ thuật secondary sort), nên lúc ghép chỉ giữ một dòng user trong memory.",
        },
        {
          t: "**Ghép** — quét song song hai danh sách đã sắp, xuất mọi cặp cùng `user_id`.",
          why: "Đây chính là merge join của database (xem Join Algorithms & Query Optimizer), chỉ khác là chạy độc lập trên từng partition. Output ra theo partition và thứ tự của khoá join, nên job sau group theo `user_id` có thể không cần shuffle lại.",
        },
      ],
    },
    {
      title: "Chọn chiến lược join",
      intro: "Spark chọn chiến lược theo kích thước ước lượng và bố cục dữ liệu; bảng này giúp bạn biết khi nào nên can thiệp.",
      table: {
        head: ["Chiến lược", "Cần gì", "Tránh được gì", "Đừng dùng khi"],
        rows: [
          {
            cells: ["Sort-merge (shuffle)", "Không giả định gì về hai bảng.", "Không cần bảng nào vừa memory.", "Một bên đủ nhỏ để broadcast."],
            why: "Không đòi hỏi gì ở input nên đây là lựa chọn an toàn cho hai bảng lớn. Hint `MERGE` (alias `SHUFFLE_MERGE`, `MERGEJOIN`) gợi ý Spark dùng nó (https://spark.apache.org/docs/latest/sql-ref-syntax-qry-select-hints.html).",
          },
          {
            cells: ["Broadcast hash", "Một bảng vừa memory của mỗi executor.", "Bảng lớn không phải shuffle.", "Bảng nhỏ to dần theo thời gian."],
            why: "Mỗi task của bảng lớn nạp trọn bảng nhỏ vào hash table rồi tra tại chỗ. Hint `BROADCAST` (alias `BROADCASTJOIN`, `MAPJOIN`) ép broadcast bất kể `spark.sql.autoBroadcastJoinThreshold`, nên bảng to lên mà hint vẫn còn thì job có thể hết memory (https://spark.apache.org/docs/latest/sql-ref-syntax-qry-select-hints.html).",
          },
          {
            cells: ["Shuffle hash", "Từng partition của bên nhỏ hơn vừa memory.", "Bỏ bước sort sau shuffle.", "Partition bị skew, hash table tràn memory."],
            why: "Vẫn shuffle cả hai bên nhưng mỗi partition dựng hash table từ bên nhỏ thay vì sort. Hint là `SHUFFLE_HASH`; AQE tự đổi sort-merge sang shuffle hash khi mọi partition sau shuffle nhỏ hơn `spark.sql.adaptive.maxShuffledHashJoinLocalMapThreshold`, mặc định 0 tức là tắt (https://spark.apache.org/docs/latest/sql-performance-tuning.html).",
          },
          {
            cells: ["Bucket / storage-partitioned", "Hai bảng đã chia sẵn theo đúng khoá join.", "Bỏ shuffle ở lúc join.", "Khoá join đổi, hoặc bảng không phải bảng lưu bền."],
            why: "Spark gọi storage partition join là cách tận dụng bố cục lưu trữ sẵn có để bỏ pha shuffle; nó tổng quát hoá bucket join vốn chỉ dùng cho bảng đã bucket. Khi áp dụng được, plan không còn node `Exchange` trước join (https://spark.apache.org/docs/latest/sql-performance-tuning.html).",
          },
        ],
      },
    },
    {
      title: "Hint, AQE và bucket trong Spark",
      points: [
        {
          t: "**Hint chỉ là gợi ý** — Spark có thể bỏ qua nếu chiến lược không hỗ trợ kiểu join đó.",
          why: "Khi hai bên có hint khác nhau, Spark ưu tiên `BROADCAST`, rồi `MERGE`, rồi `SHUFFLE_HASH`, rồi `SHUFFLE_REPLICATE_NL`; hint thua bị bỏ kèm cảnh báo. Trước Spark 3.0 chỉ có hint `BROADCAST` (https://spark.apache.org/docs/latest/sql-ref-syntax-qry-select-hints.html).",
        },
        {
          t: "**AQE đổi plan lúc chạy** — sort-merge thành broadcast khi kích thước thật của một bên đủ nhỏ.",
          why: "Ước lượng lúc lập plan có thể sai, ví dụ sau một filter mạnh. AQE (bật mặc định từ Spark 3.2.0) đo kích thước thật sau shuffle và đổi sang broadcast hash join nếu một bên nhỏ hơn `spark.sql.adaptive.autoBroadcastJoinThreshold`, mặc định bằng ngưỡng broadcast thường (https://spark.apache.org/docs/latest/sql-performance-tuning.html).",
        },
        {
          t: "**Bucket là đầu tư trước** — ghi bảng bằng `bucketBy` để join về sau không phải shuffle.",
          why: "`bucketBy` chia dữ liệu vào một số bucket cố định theo cột, dùng được cả khi cột có vô số giá trị, nhưng chỉ áp cho bảng lưu bền ghi bằng `saveAsTable` (https://spark.apache.org/docs/latest/sql-data-sources-load-save-functions.html). Đáng làm khi cùng một khoá được join lặp lại nhiều lần; join một lần thì shuffle lúc ghi chẳng tiết kiệm gì.",
        },
        {
          t: "**Hot key trong join** — một `user_id` chiếm phần lớn dòng làm một task chạy mãi.",
          why: "Skew, AQE skew join và salting đã nói ở MapReduce & Spark. Riêng với join, Pig có skewed join: lấy mẫu bên bị lệch để chia hot key cho nhiều reducer, còn bên kia được stream tới các reducer đó. Tài liệu Pig nói cách này giúp job chạy xong, dù chậm, thay vì lỗi (https://pig.apache.org/docs/latest/perf.html).",
        },
      ],
    },
    {
      title: "Gom sự kiện theo phiên (sessionization)",
      intro: "Gom phiên là group by trên cùng cơ chế shuffle: đưa mọi sự kiện của một người về một chỗ rồi cắt theo khoảng lặng.",
      flow: true,
      points: [
        {
          t: "**Chọn khoá nhóm** — `user_id` hoặc session cookie, vì sự kiện một người nằm rải trên log nhiều server.",
          why: "Mỗi web server ghi log riêng nên click của một người bị chia ra nhiều file. Dùng khoá này cho shuffle thì mọi sự kiện của người đó về cùng partition, còn người khác nhau được chia đều cho các máy.",
        },
        {
          t: "**Sắp theo thời gian** — trong mỗi khoá, xếp sự kiện theo `event_time`.",
          why: "Cắt phiên cần so từng sự kiện với sự kiện ngay trước, nên phải có thứ tự. Dùng thời gian xảy ra chứ không phải thời gian ghi log, vì log từ nhiều server tới trễ khác nhau.",
        },
        {
          t: "**Cắt phiên theo khoảng lặng** — nghỉ lâu hơn gap thì mở phiên mới.",
          why: "Spark có hàm `session_window` (từ 3.2.0): phiên kéo dài tới thời điểm sự kiện cuối cộng gap, gap là chuỗi như `30 minutes` hoặc một cột tính gap riêng cho từng dòng. Output là struct có `start` và `end` (https://spark.apache.org/docs/latest/api/python/reference/pyspark.sql/api/pyspark.sql.functions.session_window.html).",
        },
        {
          t: "**Tổng hợp mỗi phiên** — đếm trang, thời lượng, có mua hay không, rồi ghi bảng kết quả.",
          why: "Bảng phiên là input cho A/B test hay phễu chuyển đổi: so tỉ lệ mua giữa người thấy giao diện cũ và mới. Phiên dài bất thường của bot hay crawler là hot key, nên lọc bot trước bước này.",
        },
      ],
    },
    {
      title: "Ví dụ Spark SQL",
      code: {
        lang: "sql",
        lines: [
          ["SELECT /*+ BROADCAST(c) */ o.*, c.name", "Bảng country nhỏ: gửi tới mọi executor"],
          "FROM orders o JOIN countries c ON o.country_code = c.code;",
          "",
          ["SELECT /*+ MERGE(k) */ k.*, u.age", "Hai bảng lớn: shuffle cả hai theo user_id"],
          "FROM clicks k JOIN users u ON k.user_id = u.id;",
          "",
          ["SELECT user_id, session_window(event_time, '30 minutes') AS s, count(*) AS views", "Gom phiên: nghỉ quá 30 phút là phiên mới"],
          "FROM clicks GROUP BY user_id, session_window(event_time, '30 minutes');",
        ],
      },
    },
  ],
  tips: [
    "Nói kích thước từng bảng trước, rồi mới chọn chiến lược: một bảng vừa memory thì broadcast, hai bảng lớn thì shuffle.",
    "Bảng được join lặp lại theo cùng khoá thì đề xuất bucket hoặc partition theo khoá đó lúc ghi.",
  ],
  cards: [
    [
      "Vì sao batch job không gọi DB để tra từng dòng khi join?",
      "Throughput bị giới hạn bởi round-trip mạng, DB dễ quá tải, và kết quả không lặp lại được vì DB đổi trong lúc job chạy.",
    ],
    [
      "Hint `BROADCAST` khác ngưỡng `autoBroadcastJoinThreshold` thế nào?",
      "Ngưỡng là quy tắc tự động theo kích thước; hint ép broadcast bất kể ngưỡng, nên bảng to dần mà còn hint thì dễ hết memory.",
    ],
    [
      "Gom sự kiện theo phiên cần những bước nào?",
      "Shuffle theo `user_id`, sắp theo thời gian sự kiện, cắt phiên khi nghỉ quá gap, rồi tổng hợp từng phiên.",
    ],
  ],
});
