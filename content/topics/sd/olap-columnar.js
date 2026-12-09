BK.topic({
  id: "olap-columnar",
  track: "sd",
  section: "sd-tech",
  title: "OLAP, Column Store & Warehouse",
  goal: "Tách analytics khỏi OLTP, giải thích vì sao column store quét và đếm nhanh",
  needs: ["indexing"],
  tldr: {
    t: "**OLTP** đọc ghi vài dòng theo key; **OLAP** quét hàng triệu dòng để tổng hợp. Column store lưu từng cột liền nhau: query chỉ đọc cột cần, nén rất tốt.",
    why: "Đĩa đọc theo block; row store kéo cả dòng dù query chỉ cần hai cột. Giá trị cùng cột giống nhau nên nén được nhiều.",
  },
  diagrams: [
    {
      src: "content/svg/olap-columnar-row-vs-column.svg",
      caption: "Cùng một bảng lưu theo dòng và theo cột: query tổng hợp chỉ đọc hai cột ở column store.",
      source: "https://clickhouse.com/docs/intro",
    },
  ],
  story: {
    problem: "Dashboard chạy `GROUP BY` trên bảng đơn hàng của DB chính, quét cả bảng và làm chậm luồng đặt hàng.",
    idea: "Chép dữ liệu sang kho cột chuyên cho analytics, tổng hợp sẵn ở đó, để DB chính chỉ lo transaction.",
    tradeoff: "Dữ liệu analytics trễ vài giây tới vài giờ; column store không hợp sửa từng dòng thường xuyên.",
  },
  table: {
    head: ["", "OLTP (row store)", "OLAP (column store)"],
    rows: [
      ["Query điển hình", "Lấy, sửa một đơn hàng", "Doanh thu theo ngày, theo vùng"],
      ["Mỗi query chạm", "Vài dòng, mọi cột", "Hàng triệu dòng, vài cột"],
      {
        cells: ["Lưu", "Cả dòng liền nhau", "Từng cột liền nhau"],
        why: "Lưu theo cột thì query chỉ đọc cột nó cần, bỏ qua I/O cho cột không dùng (https://clickhouse.com/docs/intro).",
      },
      ["Ghi", "Nhiều lần ghi nhỏ, transaction", "Nạp theo lô lớn"],
      ["Ví dụ", "PostgreSQL, MySQL", "ClickHouse, BigQuery, Redshift"],
    ],
  },
  points: [
    {
      t: "**Đọc ít byte hơn** — `SUM(amount) GROUP BY day` trên bảng 50 cột chỉ đọc 2 cột.",
      why: "Row store phải đọc cả block chứa dòng, kéo theo 48 cột thừa.",
    },
    {
      t: "**Nén cột** — giá trị cùng kiểu, sắp theo `ORDER BY` của bảng, giống nhau đứng cạnh nhau nên nén tốt.",
      why: "Ít byte trên đĩa thì đọc nhanh hơn. ClickHouse nêu ba yếu tố chính quyết định độ nén: khoá sắp xếp, kiểu dữ liệu và codec; codec Delta hợp timestamp tăng đều (https://clickhouse.com/docs/data-compression/compression-in-clickhouse).",
    },
    {
      t: "**Xử lý theo lô** — engine chạy phép tính trên cả khối giá trị một cột thay vì từng dòng.",
      why: "Vòng lặp trên mảng cùng kiểu tận dụng CPU cache và lệnh vector tốt hơn nhảy giữa các dòng.",
    },
    {
      t: "**Pre-aggregation** — incremental materialized view tổng hợp lúc insert, query đọc bảng kết quả nhỏ.",
      why: "Dời chi phí tính từ lúc query sang lúc ghi; hợp với dashboard chạy lặp cùng một câu (https://clickhouse.com/docs/materialized-view/incremental-materialized-view).",
    },
    {
      t: "**Không hợp sửa từng dòng** — ClickHouse update/delete bằng mutation qua `ALTER TABLE`.",
      why: "Một dòng nằm rải trên nhiều file cột đã nén, nên sửa một dòng chạm tới nhiều file. Sửa thường xuyên thì docs gợi ý lightweight update/delete hoặc deduplication (https://clickhouse.com/docs/guides/developer/mutations).",
    },
  ],
  sections: [
    {
      title: "Đưa dữ liệu sang kho analytics",
      table: {
        head: ["Cách", "Trễ", "Dùng khi"],
        rows: [
          ["Batch ETL hằng đêm", "Giờ tới ngày", "Báo cáo tài chính, kế toán"],
          {
            cells: ["CDC qua Kafka", "Giây tới phút", "Dashboard gần realtime"],
            why: "Đọc WAL của DB chính nên không thêm query nặng vào DB chính; xem Outbox & CDC.",
          },
          ["Ghi event thẳng vào kho", "Giây", "Click, view, log không cần ở OLTP"],
        ],
      },
      points: [
        {
          t: "**Read replica không phải warehouse** — replica vẫn là row store, query nặng vẫn quét chậm và làm tăng replication lag.",
          why: "Replica chỉ dời tải đọc khỏi primary, không đổi cách lưu.",
        },
        "**Ad click aggregator**: event vào Kafka, stream processor đếm theo phút, kết quả và event thô vào column store để dashboard query.",
      ],
    },
  ],
  tips: [
    "Thấy yêu cầu dashboard, báo cáo, “top theo ngày” thì vẽ ngay một kho analytics tách khỏi DB chính, nối bằng CDC hoặc stream.",
    "Nói rõ độ trễ chấp nhận được của số liệu; con số tiền thật vẫn đọc từ OLTP.",
  ],
  cards: [
    [
      "Vì sao column store đếm nhanh?",
      "Chỉ đọc cột cần, cột nén tốt nên ít byte, engine tính theo lô trên từng cột.",
    ],
    [
      "Dashboard query thẳng DB chính gây gì?",
      "Query quét lớn tranh CPU, I/O và cache với transaction, làm chậm luồng chính.",
    ],
    [
      "Đã có warehouse, vì sao số dư, ngân sách vẫn đọc từ OLTP?",
      "Warehouse trễ giây tới giờ; quyết định giao dịch cần giá trị đúng tại lúc ghi nên đọc từ nơi ghi.",
    ],
  ],
});
