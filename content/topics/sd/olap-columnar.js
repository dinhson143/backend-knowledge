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
      ["Lưu", "Cả dòng liền nhau", "Từng cột liền nhau"],
      ["Ghi", "Nhiều lần ghi nhỏ, transaction", "Nạp theo lô lớn"],
      ["Ví dụ", "PostgreSQL, MySQL", "ClickHouse, BigQuery, Redshift"],
    ],
  },
  points: [
    {
      t: "**Đọc ít byte hơn** — `SUM(amount) GROUP BY day` trên bảng 50 cột chỉ đọc 2 cột.",
      why: "Column store bỏ qua I/O cho cột query không dùng (https://clickhouse.com/docs/intro); row store phải đọc cả block chứa dòng, kéo theo 48 cột thừa.",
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
        {
          t: "**HTAP** — một database giữ row store cho transaction kèm bản sao dạng cột cho analytics; optimizer chọn đọc bản nào cho từng query.",
          why: "HTAP (hybrid transactional/analytical processing) bỏ được job ETL và warehouse riêng. TiDB chép dữ liệu bất đồng bộ sang TiFlash (engine lưu dạng cột của TiDB) theo vai Raft learner, tức thành viên nhận log nhưng không bỏ phiếu. Dù chép bất đồng bộ, mỗi lần đọc TiFlash đều chờ bản sao bắt kịp nên vẫn đọc được dữ liệu mới nhất (https://docs.pingcap.com/tidb/stable/tiflash-overview). SQL Server thêm một nonclustered columnstore index (index phụ lưu bản sao dữ liệu dạng cột) lên bảng row store, và engine tự cập nhật index này mỗi khi OLTP ghi (https://learn.microsoft.com/en-us/sql/relational-databases/indexes/get-started-with-columnstore-for-real-time-operational-analytics). AlloyDB giữ các cột được chọn ở dạng cột trong bộ nhớ, mặc định dùng 30% RAM của instance (https://docs.cloud.google.com/alloydb/docs/columnar-engine/about).",
        },
        {
          t: "**Giới hạn của HTAP** — chỉ hợp với một nguồn dữ liệu; mỗi lần ghi tốn thêm, và query phân tích vẫn tranh tài nguyên với OLTP.",
          why: "Microsoft ghi rõ cách này không thay được warehouse khi cần gộp dữ liệu từ nhiều nguồn, hay khi cần cube (dữ liệu tổng hợp sẵn) để query thật nhanh (https://learn.microsoft.com/en-us/sql/relational-databases/indexes/get-started-with-columnstore-for-real-time-operational-analytics). Mỗi lần OLTP ghi phải cập nhật thêm columnstore; sửa hay xoá dòng đã nén chỉ đánh dấu xoá, phải `REORGANIZE` hoặc rebuild index mới gỡ thật. Query phân tích nặng vẫn tốn CPU, I/O và bộ nhớ của chính máy chạy OLTP, nên Microsoft khuyên đẩy chúng sang readable secondary (bản sao chỉ đọc trong cụm Always On). Ở AlloyDB, sửa dòng thường xuyên làm dữ liệu cột của các dòng đó mất hiệu lực cho tới lần refresh kế tiếp. Mỗi phần của query (như scan hay join) chỉ chạy trên bản cột khi mọi cột phần đó dùng đã nằm trong column store (https://docs.cloud.google.com/alloydb/docs/columnar-engine/about).",
        },
        "**Ad click aggregator**: event vào Kafka, stream processor đếm theo phút, kết quả và event thô vào column store để dashboard query.",
      ],
    },
    {
      title: "Đường ghi: gom lô, ghi part, merge nền",
      intro: "Cột đã nén không sửa tại chỗ được, nên column store ghi giống LSM-tree: gom lô, ghi khối mới, rồi gộp dần ở nền.",
      flow: true,
      points: [
        {
          t: "**Gom insert thành lô** — client gửi lô lớn, hoặc bật async insert để server gom trong bộ nhớ.",
          why: "Mỗi lần insert tạo ít nhất một part mới, nên nhiều insert nhỏ sinh quá nhiều part, query chậm và có thể gặp lỗi \"too many parts\". ClickHouse gợi ý gửi khoảng 20.000 dòng mỗi lần; dữ liệu async còn nằm trong buffer thì chưa query được (https://clickhouse.com/docs/optimize/asynchronous-inserts).",
        },
        {
          t: "**Ghi part bất biến** — server sắp lô theo khoá sắp xếp, tách từng cột, nén, rồi ghi thành một part mới.",
          why: "Part là một khối dữ liệu không bao giờ bị sửa sau khi ghi (https://clickhouse.com/docs/parts). Dòng được nhận ra nhờ vị trí trong mỗi file cột, nên chèn một dòng vào giữa file đã nén sẽ buộc viết lại mọi file cột.",
        },
        {
          t: "**Merge ở nền** — job nền gộp part nhỏ thành part lớn; part cũ bị đánh dấu không hoạt động rồi xoá.",
          why: "Cách này giống compaction của LSM-tree: ghi tuần tự file mới thay vì sửa file cũ, và càng ít part thì query càng mở ít file. Part thuộc hai partition khác nhau không bao giờ được gộp với nhau (https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree).",
        },
      ],
    },
    {
      title: "Bỏ qua dữ liệu không cần đọc",
      intro: "Đọc ít cột chưa đủ: kho analytics còn bỏ qua cả khối dòng nhờ thứ tự sắp xếp, partition và metadata của từng khối.",
      points: [
        {
          t: "**Khoá sắp xếp theo filter** — sắp cả dòng theo cột hay lọc nhất, ví dụ ngày trước, sản phẩm sau.",
          why: "Mọi file cột phải giữ cùng thứ tự dòng, nên phải sắp theo cả dòng chứ không sắp từng cột riêng. Primary index của ClickHouse là index thưa: mỗi mục trỏ tới một granule 8192 dòng, nên index nhỏ, nằm vừa bộ nhớ và giúp bỏ qua granule ngoài khoảng lọc (https://clickhouse.com/docs/engines/table-engines/mergetree-family/mergetree). Cột đầu khoá có dãy giá trị lặp dài nên nén mạnh nhất; cột càng xa trong khoá càng lộn xộn.",
        },
        {
          t: "**Partition pruning** — chia bảng theo ngày; query lọc trên cột partition chỉ quét partition khớp điều kiện.",
          why: "BigQuery quét partition khớp filter và bỏ qua phần còn lại, nên giảm số byte đọc và chi phí (https://docs.cloud.google.com/bigquery/docs/partitioned-tables). Snowflake tự chia bảng thành micro-partition 50 tới 500 MB chưa nén và lưu khoảng giá trị từng cột để loại khối không cần đọc (https://docs.snowflake.com/en/user-guide/tables-clustering-micropartitions). Partition quá mịn lại sinh quá nhiều part nhỏ.",
        },
        {
          t: "**Bitmap cho cột ít giá trị** — mỗi giá trị riêng một bitmap, bit thứ k bật khi dòng k mang giá trị đó.",
          why: "Filter `IN` thành phép OR giữa các bitmap, điều kiện trên hai cột thành phép AND, chạy rất nhanh vì mọi cột giữ cùng thứ tự dòng. Bitmap thưa được nén, Druid mặc định dùng Roaring (https://druid.apache.org/docs/latest/design/segments). Parquet dùng dictionary encoding và RLE (run-length encoding: lưu giá trị kèm số lần lặp liên tiếp) cho giá trị lặp (https://parquet.apache.org/docs/file-format/data-pages/encodings/).",
        },
      ],
    },
    {
      title: "Tổng hợp sẵn: cube và độ mịn",
      intro: "Tổng hợp sẵn đổi độ linh hoạt lấy tốc độ, nên cần chọn đúng chiều và độ mịn thời gian cho câu hỏi của dashboard.",
      points: [
        {
          t: "**Data cube** — bảng tổng hợp sẵn theo mọi tổ hợp chiều, ví dụ doanh thu theo ngày, sản phẩm và cửa hàng.",
          why: "Câu hỏi nằm trên các chiều đã chọn chỉ cần đọc ô tổng; ClickHouse `GROUP BY ... WITH CUBE` tính tổng phụ cho mọi tổ hợp khoá (https://clickhouse.com/docs/sql-reference/statements/select/group-by). Câu hỏi theo thuộc tính không phải chiều, như tỷ lệ doanh thu từ hàng giá cao, không trả lời được từ cube, nên kho vẫn giữ dữ liệu thô.",
        },
        {
          t: "**Chọn độ mịn của view** — lưu bucket theo giờ, rồi cuộn lên ngày, tuần từ bucket giờ thay vì từ event thô.",
          why: "Rollup gộp các dòng trùng chiều và trùng mốc thời gian sau khi cắt, giảm lưu trữ nhưng mất khả năng xem từng event và mọi chi tiết mịn hơn mốc đã chọn (https://druid.apache.org/docs/latest/ingestion/rollup). Tổng và số đếm cộng dồn được; đếm khách duy nhất thì phải lưu trạng thái gộp được, như `uniqState` rồi `uniqMerge` (https://clickhouse.com/docs/sql-reference/aggregate-functions/combinators).",
        },
        {
          t: "**Ghép bucket thô và mịn** — query khoảng dài lấy bucket ngày cho phần giữa, bucket giờ cho hai đầu lẻ.",
          why: "Một năm có 8760 bucket giờ nhưng chỉ 365 bucket ngày, nên lưu nhiều độ mịn giảm số giá trị phải đọc và gộp. Lợi ích lớn nhất khi giá trị đắt để gộp, như trạng thái đếm khách duy nhất; số đếm nhỏ lưu liền nhau thì đọc thẳng bucket giờ có thể đã đủ rẻ.",
        },
      ],
    },
    {
      title: "Kho analytics trên cloud",
      points: [
        {
          t: "**Tách compute khỏi storage** — dữ liệu nằm ở object storage; mỗi nhóm dùng cụm compute riêng đọc chung dữ liệu đó.",
          why: "Snowflake tách storage và compute; mỗi virtual warehouse là một cụm compute độc lập, không ảnh hưởng hiệu năng của warehouse khác (https://docs.snowflake.com/en/user-guide/intro-key-concepts). Nhờ vậy ETL nặng và dashboard không tranh tài nguyên, và compute bật tắt theo tải. Đổi lại, dữ liệu không nằm sát máy tính toán, nên pruning và cache càng quan trọng.",
        },
        {
          t: "**Zero-copy clone** — tạo bản sao bảng gần như tức thì mà không chép dữ liệu; hai bảng tách nhau từ lúc clone.",
          why: "Clone chưa tốn thêm storage cho tới khi có thay đổi, và sửa bên này không hiện ở bên kia (https://docs.snowflake.com/en/sql-reference/sql/create-clone); hợp để dựng môi trường test từ dữ liệu thật. Shallow clone của Delta Lake chỉ trỏ vào file của bảng gốc, nên `VACUUM` xoá file gốc sẽ làm clone đọc lỗi; deep clone chép cả dữ liệu nên độc lập (https://docs.databricks.com/aws/en/delta/clone).",
        },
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
