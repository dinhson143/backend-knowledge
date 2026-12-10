BK.topic({
  id: "query-federation",
  track: "sd",
  section: "sd-tech",
  title: "Federated query & pushdown: Trino",
  goal: "Quyết định truy vấn tại chỗ qua nhiều nguồn hay chép về một kho, dựa trên pushdown",
  needs: ["olap-columnar", "data-lakehouse"],
  tldr: {
    t: "**Federated query** chạy một câu SQL trên nhiều nguồn mà không chép dữ liệu về một kho. **Pushdown** giao phần lọc, chọn cột, tổng hợp cho nguồn tự chạy, để ít dòng đi qua mạng.",
    why: "Engine như Trino không phải database đa dụng: dữ liệu vẫn nằm ở PostgreSQL, MySQL hay file Parquet trên S3, Trino đọc qua connector lúc query (https://trino.io/docs/current/overview/use-cases.html). Byte truyền từ nguồn về engine thường là nút cổ chai, nên phần nào nguồn tự làm được thì đường truyền nhẹ đi bấy nhiêu.",
  },
  story: {
    problem: "Analyst cần doanh thu theo hạng khách: `orders` nằm trong Iceberg trên S3, `customers` nằm ở PostgreSQL của team CRM.",
    idea: "Trino đọc cả hai nguồn tại chỗ qua connector, đẩy filter xuống từng nguồn, rồi tự join phần còn lại.",
    tradeoff: "Mỗi query lại đọc nguồn: chậm hơn bảng đã nạp sẵn, và có thể đè tải lên database đang phục vụ khách.",
  },
  diagrams: [
    {
      src: "content/svg/query-federation-pushdown.svg",
      caption: "Trino join `orders` trên Iceberg với `customers` trên PostgreSQL: nguồn tự chạy filter, dynamic filter cắt bớt phần đọc, worker join và tổng hợp phần còn lại.",
      source: "https://trino.io/docs/current/optimizer/pushdown.html",
    },
  ],
  sections: [
    {
      title: "Một query federated đi qua Trino",
      intro: "Sáu bước từ câu SQL tới kết quả. Bước 2 quyết định phần nào chạy ở nguồn; bước 5 cắt bớt phần phải đọc từ bảng lớn.",
      flow: true,
      points: [
        {
          t: "**Gửi SQL tới coordinator** — tên bảng có dạng `catalog.schema.table`, ví dụ `iceberg.sales.orders` join `pg.crm.customers`.",
          why: "Catalog là bộ cấu hình trỏ tới một nguồn qua một connector, giống driver của database. Coordinator parse câu lệnh, lập plan và điều phối worker (https://trino.io/docs/current/overview/concepts.html).",
        },
        {
          t: "**Hỏi connector đẩy được gì** — planner giao filter, cột, aggregate, limit cho connector nào nhận.",
          why: "Phần connector nhận sẽ chạy ở nguồn; phần không nhận thì Trino tự làm sau khi kéo dữ liệu về. Mức hỗ trợ khác nhau theo connector: PostgreSQL nhận join, limit, top-N và các hàm như `count`, `sum`, `avg` (https://trino.io/docs/current/connector/postgresql.html).",
        },
        {
          t: "**Chia split cho worker** — coordinator lấy danh sách split từ connector rồi giao cho các task trên worker.",
          why: "Split là một phần của tập dữ liệu, ví dụ một nhóm file Parquet; nhiều split thì nhiều worker đọc song song. Plan chia thành stage, và exchange chuyển dữ liệu giữa các stage qua mạng (https://trino.io/docs/current/overview/concepts.html).",
        },
        {
          t: "**Nguồn chạy phần được đẩy** — PostgreSQL tự chạy `WHERE tier = 'gold'` và chỉ trả các dòng khớp.",
          why: "Pushdown có hai lợi ích: dùng sức xử lý và index của nguồn, và giảm lượng dữ liệu đi qua mạng. Không đẩy được thì Trino kéo cả bảng về rồi mới lọc, nên cùng câu SQL có thể chậm hơn nhiều bậc.",
        },
        {
          t: "**Dynamic filter cho bảng lớn** — tập `customer_id` của khách gold được dùng để lọc khi quét `orders`.",
          why: "Trino thu giá trị key ở phía build của join (bảng nhỏ), đẩy vào scan ở phía probe (bảng lớn) và gửi cho coordinator dùng khi liệt kê split. Quá ngưỡng số giá trị thì chỉ giữ min, max. Tính năng bật mặc định, áp cho inner join, right join và semi-join `IN` (https://trino.io/docs/current/admin/dynamic-filtering.html).",
        },
        {
          t: "**Join, tổng hợp phần còn lại** — worker join hai nguồn, tính `SUM`, coordinator trả kết quả cho client.",
          why: "Join giữa hai catalog luôn chạy trong Trino, vì join pushdown chỉ áp khi hai bảng cùng catalog (https://trino.io/docs/current/optimizer/pushdown.html). Dữ liệu nguồn không được chép sang kho riêng, nên lần query sau lại đọc nguồn.",
        },
      ],
    },
    {
      title: "Các loại pushdown và cách nhận ra trong EXPLAIN",
      intro: "Quy tắc chung: phép nào còn hiện thành operator trong plan thì Trino tự làm; phép đã đẩy thì nằm trong `TableScan`.",
      table: {
        head: ["Loại", "Đẩy gì xuống nguồn", "Dấu hiệu đã đẩy"],
        rows: [
          {
            cells: ["Predicate", "Điều kiện `WHERE` lọc dòng.", "Plan không còn `ScanFilterProject` cho điều kiện đó."],
            why: "Filter là pushdown có lợi nhất vì cắt số dòng ngay tại nguồn (https://trino.io/docs/current/optimizer/pushdown.html).",
          },
          ["Projection", "Chỉ các cột mà query dùng.", "`TableScan` chỉ liệt kê các cột cần."],
          {
            cells: ["Aggregation", "`GROUP BY` với hàm connector hỗ trợ.", "Không còn `Aggregate`; hàm nằm trong `TableScan`."],
            why: "Không đẩy được khi query có `ROLLUP`, `CUBE`, `GROUPING SETS`, có biểu thức trong hàm như `sum(a * b)`, có ép kiểu, hoặc aggregate kèm `ORDER BY` hay `FILTER` (https://trino.io/docs/current/optimizer/pushdown.html).",
          },
          {
            cells: ["Join", "Join giữa hai bảng cùng catalog.", "Không còn `Join`; `TableScan` chứa câu join đã sinh."],
            why: "Mọi điều kiện join phải đẩy được. Join đẩy xuống có thể trả nhiều dòng hơn hai input cộng lại, nên PostgreSQL connector mặc định `join-pushdown.strategy=AUTOMATIC`: chỉ đẩy khi ước lượng theo statistics thấy có lợi (https://trino.io/docs/current/connector/postgresql.html).",
          },
          {
            cells: ["Limit, top-N", "`LIMIT`, hoặc `ORDER BY` kèm `LIMIT`.", "`TableScan` có `limit=`; plan không còn `TopN`."],
            why: "Top-N là pushdown riêng, khác limit: nguồn phải sắp xếp rồi mới cắt. Không đẩy được thì plan có `TopNPartial` ở từng worker và `TopN` ở stage cuối (https://trino.io/docs/current/optimizer/pushdown.html).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: đọc plan của query hai nguồn",
      code: {
        lang: "sql",
        lines: [
          "EXPLAIN",
          "SELECT c.tier, sum(o.amount) AS revenue",
          ["FROM iceberg.sales.orders o", "Bảng lớn trên S3: phía probe, nhận dynamic filter."],
          ["JOIN pg.crm.customers c ON o.customer_id = c.id", "Khác catalog: join chạy trong Trino."],
          ["WHERE c.tier = 'gold'", "So bằng trên VARCHAR: PostgreSQL connector đẩy được."],
          ["  AND o.order_date >= DATE '2026-11-01'", "Manifest của Iceberg lưu min, max của từng cột cho mỗi file; khi lập plan, file nào có khoảng ngày nằm ngoài điều kiện thì bị bỏ, không cần đọc (https://iceberg.apache.org/spec/)."],
          ["GROUP BY c.tier;", "Aggregate sau join: chạy trong Trino."],
        ],
      },
    },
    {
      title: "Truy vấn tại chỗ hay chép về kho",
      intro: "Hai cách trả lời cùng câu hỏi phân tích. Federation đổi tốc độ lấy độ tươi và ít pipeline; chép về kho làm ngược lại.",
      table: {
        head: ["Tiêu chí", "Federation (Trino, BigQuery EXTERNAL_QUERY)", "Chép về kho (ETL, ELT)"],
        rows: [
          ["Độ tươi", "Thấy dữ liệu nguồn ngay lúc query.", "Trễ theo lịch nạp, ví dụ mỗi giờ."],
          {
            cells: ["Query lặp lại", "Chậm hơn: mỗi lần chờ nguồn chạy rồi truyền dữ liệu.", "Nhanh: đọc storage dạng cột đã tối ưu."],
            why: "BigQuery ghi rõ federated query có thể chậm hơn query trên BigQuery storage, vì phải chờ nguồn chạy rồi chuyển dữ liệu, và nguồn có thể không hợp cho query phân tích nặng (https://docs.cloud.google.com/bigquery/docs/federated-queries-intro).",
          },
          ["Tải lên nguồn", "Mỗi query đọc thẳng nguồn, kể cả database production.", "Nguồn chỉ bị đọc khi job nạp chạy."],
          ["Công sức dựng", "Thêm một catalog hay connection là query được.", "Phải dựng pipeline, schema đích và lịch chạy."],
          {
            cells: ["Quyền truy cập", "Nguồn giữ quyền; người dùng chỉ đọc qua connection.", "Có thêm bản sao, phải quản quyền ở kho."],
            why: "BigQuery gửi câu lệnh viết bằng SQL của chính nguồn qua `EXTERNAL_QUERY` nhưng không bảo đảm câu đó chỉ đọc, nên user của connection chỉ nên có quyền đọc ở nguồn. Một query dùng tối đa 10 connection khác nhau (https://docs.cloud.google.com/bigquery/docs/federated-queries-intro).",
          },
        ],
      },
      points: [
        {
          t: "**Chọn federation** khi khám phá ad hoc, nguồn ít được query, cần dữ liệu tươi, hoặc chủ nguồn muốn giữ quyền chặt.",
          why: "Chạy thử bằng federation cho biết query có đủ nhanh và có ai dùng thật không, trước khi tốn công dựng pipeline. Nguồn vẫn là nơi duy nhất giữ dữ liệu, nên không có bản sao cũ để lệch.",
        },
        {
          t: "**Chép về kho** khi dashboard chạy liên tục, join nặng lặp lại mỗi ngày, hoặc nguồn là OLTP đang phục vụ khách.",
          why: "Query lặp lại trả cùng chi phí đọc nguồn mỗi lần; nạp một lần vào lakehouse hay warehouse rồi đọc nhiều lần rẻ hơn. Xem OLAP, Column Store & Warehouse và Data Lake & Lakehouse: table format.",
        },
        {
          t: "**Dùng Trino làm bước nạp** — `INSERT INTO iceberg... SELECT ... FROM pg...` chạy lúc nguồn rảnh; báo cáo đọc bản trên S3.",
          why: "Database production chỉ bị đọc một lần mỗi đêm thay vì mỗi lần analyst mở dashboard. `INSERT INTO ... SELECT` là cú pháp chuẩn của Trino (https://trino.io/docs/current/sql/insert.html), và Iceberg connector hỗ trợ ghi (https://trino.io/docs/current/connector/iceberg.html). Phần `SELECT` đọc được catalog khác như mọi query federation. Vì vậy khi query thử đã ổn, muốn biến nó thành job nạp chỉ cần thêm `INSERT INTO` ở đầu. Blog của Trino có ví dụ nạp từ PostgreSQL sang ClickHouse theo đúng cách này (https://trino.io/blog/2022/06/08/building-a-modern-data-stack-for-qaz-ai.html).",
        },
      ],
    },
    {
      title: "Bẫy khi vận hành",
      points: [
        {
          t: "**Federation không bảo vệ OLTP** — query nặng qua Trino vẫn quét thẳng database đang phục vụ khách.",
          why: "Trino không giữ bản sao của nguồn, nên mỗi lần chạy lại gửi query xuống PostgreSQL hay MySQL. Trỏ catalog vào read replica, hoặc chép dữ liệu về lake, nếu query phân tích chạy thường xuyên.",
        },
        {
          t: "**Lọc khoảng chuỗi không đẩy được** — PostgreSQL connector chỉ đẩy so bằng và so khác trên `CHAR`, `VARCHAR`.",
          why: "Connector chỉ đẩy khi chắc kết quả không đổi. Thứ tự chuỗi phụ thuộc collation của PostgreSQL, nên filter `name > 'M'` mặc định do Trino tự lọc sau khi kéo dữ liệu về. Có cờ thử nghiệm `postgresql.experimental.enable-string-pushdown-with-collate` (https://trino.io/docs/current/connector/postgresql.html).",
        },
        {
          t: "**Join pushdown cần statistics** — với chiến lược `AUTOMATIC`, bảng nguồn thiếu statistics thì join không được đẩy.",
          why: "Không có số dòng ước lượng thì optimizer không biết join ở nguồn có làm kết quả phình ra không, nên chọn cách an toàn. Chiến lược `EAGER` đẩy mọi lúc nhưng tài liệu chỉ khuyên dùng để thử và gỡ lỗi (https://trino.io/docs/current/connector/postgresql.html).",
        },
        {
          t: "**Passthrough `system.query` không được kiểm tra** — câu SQL native gửi nguyên xuống nguồn, chỉ nên dùng để đọc.",
          why: "Hàm này đẩy toàn bộ câu lệnh xuống PostgreSQL, dùng được cú pháp riêng của nguồn khi pushdown thường không đủ. Trino không kiểm tra câu đó và không giữ thứ tự kết quả (https://trino.io/docs/current/connector/postgresql.html).",
        },
      ],
    },
  ],
  tips: [
    "Dữ liệu rải nhiều hệ thì nói rõ: federation để khám phá, pipeline vào lakehouse cho dashboard chạy thường xuyên.",
    "Nói phần nào chạy ở nguồn và kiểm bằng `EXPLAIN`; join giữa hai catalog luôn chạy trong engine.",
  ],
  cards: [
    [
      "Pushdown giúp federated query nhanh hơn nhờ đâu?",
      "Nguồn tự lọc, chọn cột, tổng hợp, nên ít dòng đi qua mạng và engine làm ít việc hơn.",
    ],
    [
      "Làm sao biết filter đã được đẩy xuống nguồn trong Trino?",
      "Chạy `EXPLAIN`: plan không còn `ScanFilterProject` cho điều kiện đó, điều kiện nằm trong `TableScan`.",
    ],
    [
      "Vì sao trỏ Trino thẳng vào MySQL production cho dashboard là ý tồi?",
      "Trino không lưu dữ liệu, nên mỗi lần dashboard chạy lại quét MySQL. Hãy chép về lake theo lịch.",
    ],
  ],
});
