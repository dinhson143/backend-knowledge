BK.topic({
  id: "time-series-db",
  track: "sd",
  section: "sd-tech",
  title: "Time-Series Database",
  goal: "Lưu metric theo thời gian: chọn retention, tổng hợp trước và tránh high cardinality",
  needs: ["olap-columnar", "sharding"],
  tldr: {
    t: "**Time-series database (TSDB)** lưu chuỗi (timestamp, giá trị) theo từng series. Ghi append theo thời gian, nén mạnh, xoá theo khối cũ. Kẻ thù số một là **high cardinality**.",
    why: "Mỗi tổ hợp label là một series riêng, có entry index và dữ liệu riêng. Số series bùng nổ thì index và dung lượng bùng theo.",
  },
  diagrams: [
    {
      src: "content/svg/time-series-db-cardinality.svg",
      caption: "Mỗi label nhân số series lên: 500.000 series từ bốn label, thêm user_id thì bùng nổ.",
      source: "https://prometheus.io/docs/practices/naming/",
    },
  ],
  story: {
    problem: "Ghi metric mỗi 10 giây vào bảng PostgreSQL: bảng lên hàng tỷ dòng, index phình, xoá dữ liệu cũ sinh dead tuple.",
    idea: "Gom mẫu theo series và khối thời gian, nén liền nhau, hết hạn thì bỏ nguyên khối.",
    tradeoff: "Query ngoài kiểu “series theo khoảng thời gian” yếu; sửa và xoá lẻ gần như không có.",
  },
  sections: [
    {
      title: "Prometheus lưu thế nào",
      points: [
        {
          t: "Mẫu mới nằm trong memory, có **WAL** để phát lại sau khi restart.",
          why: "Ghi từng mẫu ra file nén ngay thì quá chậm; WAL giữ độ bền trong lúc gom (https://prometheus.io/docs/prometheus/latest/storage/).",
        },
        {
          t: "Mẫu gom thành **khối 2 giờ**, mỗi khối có chunk, metadata và index; compaction nền gộp khối nhỏ thành khối lớn.",
          why: "Khối lớn nhất giới hạn ở 10% retention hoặc 31 ngày, lấy số nhỏ hơn.",
        },
        {
          t: "**Retention** mặc định 15 ngày; hết hạn thì xoá cả khối.",
          why: "Bỏ một thư mục khối rẻ hơn nhiều so với DELETE từng dòng trong bảng SQL (https://prometheus.io/docs/prometheus/latest/storage/).",
        },
        {
          t: "**Retention theo dung lượng** (`--storage.tsdb.retention.size`) xoá khối cũ nhất trước khi tổng dung lượng vượt ngưỡng.",
          why: "WAL và chunk đang m-map cũng tính vào tổng nhưng chỉ khối đã lưu mới bị xoá. Docs khuyên đặt ngưỡng tối đa 80–85% đĩa để còn chỗ cho compaction (https://prometheus.io/docs/prometheus/latest/storage/).",
        },
        {
          t: "Trung bình **1–2 byte mỗi mẫu**, nên dung lượng ≈ retention × số mẫu mỗi giây × byte mỗi mẫu.",
          why: "Nhờ nén mẫu liên tiếp của cùng series. Timestamp cách đều hợp mã hoá delta, chỉ lưu hiệu số (https://clickhouse.com/docs/data-compression/compression-in-clickhouse).",
        },
        {
          t: "**Local storage không clustered, không replicated** — coi như database một node. Lưu dài hạn dùng remote write sang hệ khác.",
          why: "Mất đĩa của node là mất dữ liệu trên đó; độ bền và scale phụ thuộc hệ nhận remote write.",
        },
      ],
    },
    {
      title: "High cardinality",
      points: [
        {
          t: "**Mỗi tổ hợp label là một series mới**, nên không dùng label có rất nhiều giá trị như user ID, email.",
          why: "Tài liệu của Prometheus khuyên rõ như vậy (https://prometheus.io/docs/practices/naming/). Label `user_id` với 10 triệu user nhân số series lên 10 triệu lần cho mỗi metric.",
        },
        {
          t: "**Ước lượng**: số series = tích số giá trị các label. 5 method × 50 route × 20 status × 100 pod = 500.000 series.",
          why: "Thêm một label 10 giá trị là nhân số series lên 10, không phải cộng thêm 10.",
        },
        "**Dữ liệu theo user** (lịch sử từng request, trace) để ở log hoặc trace store, không ở metric.",
      ],
    },
    {
      title: "Giữ dữ liệu 1 năm mà không phình",
      table: {
        head: ["Cách", "Làm gì", "Đổi lại"],
        rows: [
          {
            cells: ["Recording rule", "Tính sẵn query hay dùng thành series mới", "Thêm series, phải biết trước query"],
            why: "Query đọc kết quả tính sẵn thường nhanh hơn nhiều, hợp với dashboard chạy lặp (https://prometheus.io/docs/prometheus/latest/configuration/recording_rules/).",
          },
          ["Downsampling", "Dữ liệu cũ giữ theo phút hoặc giờ", "Mất chi tiết của dữ liệu cũ"],
          ["Retention theo tầng", "Thô 15 ngày, tổng hợp 1 năm", "Hai nơi lưu, hai cấu hình"],
          ["Bỏ label thừa", "Gộp hoặc xoá label ít dùng", "Mất chiều phân tích đó"],
        ],
      },
    },
    {
      title: "Vì sao không lưu metric vào PostgreSQL thường",
      table: {
        head: ["", "Bảng PostgreSQL", "TSDB"],
        rows: [
          ["Mỗi mẫu", "Một dòng, có header và index", "Vài byte trong chunk nén"],
          ["Xoá dữ liệu cũ", "DELETE, sinh dead tuple", "Bỏ nguyên khối"],
          ["Query điển hình", "Phải tự viết theo khoảng", "Có sẵn rate, khoảng, tổng hợp"],
          {
            cells: ["Khi nào vẫn ổn", "Ít series, cần join", "Hàng triệu mẫu mỗi giây"],
            why: "Partition theo thời gian và `DROP` partition cũ giúp PostgreSQL chịu được tải vừa phải.",
          },
        ],
      },
    },
  ],
  tips: [
    "Bài Metrics Monitoring: nói ngay cardinality ước lượng, retention và tầng lưu dài hạn.",
    "Bị hỏi “gắn user_id vào metric được không” thì trả lời không và chỉ sang log hoặc trace.",
  ],
  cards: [
    [
      "High cardinality làm TSDB chết thế nào?",
      "Mỗi tổ hợp label là một series riêng; label như user ID nhân số series lên hàng triệu, index và dung lượng phình theo.",
    ],
    [
      "Giữ dữ liệu 1 năm mà không phình?",
      "Retention ngắn cho dữ liệu thô, downsampling hoặc recording rule cho dữ liệu cũ, lưu dài hạn qua remote write.",
    ],
    [
      "Vì sao không lưu metric vào PostgreSQL thường?",
      "Mỗi mẫu một dòng tốn chỗ và index; xoá dữ liệu cũ sinh dead tuple. TSDB nén theo chunk và bỏ cả khối.",
    ],
  ],
});
