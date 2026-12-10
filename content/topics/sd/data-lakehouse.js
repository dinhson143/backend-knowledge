BK.topic({
  id: "data-lakehouse",
  track: "sd",
  section: "sd-tech",
  title: "Data Lake & Lakehouse: table format",
  goal: "Biến file Parquet trên object store thành bảng có commit nguyên tử, compaction và catalog",
  needs: ["data-pipelines", "olap-columnar"],
  tldr: {
    t: "**Lakehouse** giữ dữ liệu là file mở (Parquet) trên object store, thêm **table format** (Iceberg, Delta Lake) làm lớp metadata có transaction. **Catalog** giữ con trỏ tới phiên bản hiện tại.",
    why: "Bài báo CIDR 2021 định nghĩa lakehouse là hệ quản lý dữ liệu trên storage rẻ, đọc trực tiếp được, nhưng có ACID, versioning, index, caching như warehouse. Ý tưởng chính là một lớp metadata có transaction quyết định object nào thuộc phiên bản nào của bảng (https://www.cidrdb.org/cidr2021/papers/cidr2021_paper17.pdf).",
  },
  story: {
    problem: "Job ghi dở 40 file Parquet rồi chết; query cùng lúc đọc được nửa dữ liệu mới, và không ai biết file nào là rác.",
    idea: "Bảng là danh sách file do metadata quyết định; commit là đổi một con trỏ, nên reader thấy cả phiên bản hoặc không thấy gì.",
    tradeoff: "Phải chạy bảo trì: gộp file nhỏ, xoá snapshot cũ và file mồ côi, nếu không metadata và chi phí đọc phình dần.",
  },
  diagrams: [
    {
      src: "content/svg/data-lakehouse-iceberg-commit.svg",
      caption: "Một commit Iceberg ghi data file, manifest, manifest list và metadata file mới, rồi catalog đổi nguyên tử con trỏ từ v2 sang v3 nên reader không bao giờ thấy commit dở.",
      source: "https://iceberg.apache.org/spec/",
    },
  ],
  sections: [
    {
      title: "Một commit Iceberg",
      intro: "Năm bước từ file dữ liệu mới tới phiên bản bảng mới. Bốn bước đầu chỉ ghi file mới; bước cuối là chỗ duy nhất cần nguyên tử.",
      flow: true,
      points: [
        {
          t: "**Ghi data file** — writer ghi file Parquet mới, chưa reader nào thấy chúng.",
          why: "File chưa được metadata nào trỏ tới thì không thuộc bảng, nên ghi dở hay ghi lỗi không làm reader thấy dữ liệu nửa vời. File ghi lỗi để lại thành file mồ côi, dọn sau (https://iceberg.apache.org/docs/latest/maintenance/).",
        },
        {
          t: "**Ghi manifest** — liệt kê data file mới kèm partition và thống kê cột.",
          why: "Manifest giữ đường dẫn từng data file cùng metrics mỗi cột, gồm cận dưới và cận trên (`lower_bounds`, `upper_bounds`; bản nháp v4, chưa được cộng đồng thông qua, gom vào `content_stats`). Nhờ đó planner bỏ được file không khớp điều kiện mà không mở file (https://iceberg.apache.org/spec/).",
        },
        {
          t: "**Ghi snapshot** — manifest list gom mọi manifest tạo thành trạng thái bảng tại một thời điểm.",
          why: "Spec v1 tới v3 lưu các manifest của một snapshot trong manifest list; v4, còn đang soạn và chưa được thông qua, thay bằng một root manifest. Đọc một snapshot cần O(1) lời gọi thay vì liệt kê O(n) thư mục (https://iceberg.apache.org/spec/, https://iceberg.apache.org/docs/latest/reliability/).",
        },
        {
          t: "**Ghi metadata file mới** — chứa schema, partition spec và danh sách snapshot, trỏ tới snapshot mới.",
          why: "Metadata file là gốc của cây: từ nó tới manifest list, manifest rồi data file. Mỗi commit tạo một metadata file mới; `write.metadata.previous-versions-max` mặc định giữ 100 bản cũ (https://iceberg.apache.org/docs/latest/configuration/).",
        },
        {
          t: "**Đổi con trỏ nguyên tử** — catalog đổi metadata hiện tại từ bản cũ sang bản mới; thua thì làm lại.",
          why: "Commit thay đường dẫn metadata hiện tại bằng một thao tác nguyên tử. Nếu writer khác đã commit trước, writer thua dựng lại cây metadata trên trạng thái mới rồi thử lại; `commit.retry.num-retries` mặc định 4 (https://iceberg.apache.org/docs/latest/reliability/, https://iceberg.apache.org/docs/latest/configuration/).",
        },
      ],
    },
    {
      title: "Lake, warehouse và lakehouse",
      table: {
        head: ["Kiểu", "Dữ liệu nằm ở", "Transaction", "Ai đọc được"],
        rows: [
          {
            cells: ["Data lake", "File mở như Parquet, ORC trên HDFS hoặc object store.", "Không có; bảng là một thư mục.", "Mọi engine đọc được file."],
            why: "Bài báo CIDR 2021 gọi data lake là kiến trúc schema-on-read: lưu mọi thứ rẻ nhưng đẩy chất lượng dữ liệu và quản trị về phía sau (https://www.cidrdb.org/cidr2021/papers/cidr2021_paper17.pdf).",
          },
          {
            cells: ["Warehouse", "Định dạng riêng của hệ thống.", "Có ACID, schema chặt.", "Chủ yếu qua SQL của chính warehouse."],
            why: "Warehouse quản lý cả lưu trữ lẫn tối ưu truy vấn nên nhanh và nhất quán, đổi lại dữ liệu bị khoá trong một hệ. Xem OLAP, Column Store & Warehouse.",
          },
          {
            cells: ["Lakehouse", "File mở trên object store, cộng metadata của table format.", "Có, qua commit metadata.", "Nhiều engine cùng đọc một bảng."],
            why: "Delta Lake và Apache Iceberg là hai hệ bài báo nêu tên đã thêm tính năng quản lý theo cách này (https://www.cidrdb.org/cidr2021/papers/cidr2021_paper17.pdf). Engine chỉ cần hiểu table format, không cần đi qua một server trung tâm để đọc byte.",
          },
        ],
      },
    },
    {
      title: "Update và delete: copy-on-write hay merge-on-read",
      table: {
        head: ["Cách", "Ghi khi sửa dòng", "Đọc", "Hợp khi"],
        rows: [
          {
            cells: ["Copy-on-write", "Viết lại cả data file chứa dòng bị sửa.", "Nhanh, chỉ đọc data file.", "Đọc nhiều, sửa thưa theo lô."],
            why: "Iceberg mặc định `write.delete.mode`, `write.update.mode`, `write.merge.mode` là `copy-on-write` (https://iceberg.apache.org/docs/latest/configuration/). Sửa một dòng trong file 512 MB vẫn phải viết lại cả file đó.",
          },
          {
            cells: ["Merge-on-read", "Ghi delete file hoặc deletion vector nhỏ đánh dấu dòng bị xoá.", "Chậm hơn, phải áp delete lúc đọc.", "Sửa thường xuyên, ví dụ upsert từ CDC."],
            why: "Spec v3 dùng deletion vector, bitmap vị trí dòng bị xoá của một data file; v2 có position delete và equality delete (https://iceberg.apache.org/spec/). Delta Lake có deletion vector tương tự (https://github.com/delta-io/delta/blob/master/PROTOCOL.md). Delete tích luỹ thì compaction gộp lại vào data file.",
          },
        ],
      },
    },
    {
      title: "Partition layout",
      table: {
        head: ["Cách", "Cách làm", "Rủi ro"],
        rows: [
          {
            cells: ["Kiểu Hive", "Thư mục theo giá trị cột, ví dụ `event_date=2026-12-06/`.", "Query quên lọc cột partition thì quét cả bảng."],
            why: "Iceberg nêu hai lỗi của Hive: query phải lọc thêm `event_date` ngoài `event_time`, và ghi sai định dạng như `2018-12-01` thay vì `20181201` cho kết quả sai mà không báo lỗi (https://iceberg.apache.org/docs/latest/partitioning/).",
          },
          {
            cells: ["Hidden partitioning", "Khai transform trên cột gốc, ví dụ `day(event_time)`; table format tự tính giá trị.", "Phải chọn transform đúng cỡ dữ liệu."],
            why: "Transform có `identity`, `bucket[N]`, `truncate[W]`, `year`, `month`, `day`, `hour` (https://iceberg.apache.org/spec/). Người ghi và người đọc không thấy cột partition, và partition spec đổi được theo thời gian mà không phải migrate tốn kém (https://iceberg.apache.org/docs/latest/partitioning/).",
          },
          {
            cells: ["Partition quá mịn", "Ví dụ theo giờ và theo user cùng lúc.", "Mỗi partition chỉ vài file nhỏ."],
            why: "Đây là suy luận từ cơ chế: mỗi lần ghi tạo ít nhất một file cho mỗi partition nó chạm, nên partition càng mịn thì file càng nhỏ. File nhỏ tăng metadata và chi phí mở file khi đọc (https://iceberg.apache.org/docs/latest/maintenance/).",
          },
        ],
      },
    },
    {
      title: "Bảo trì bảng",
      table: {
        head: ["Việc", "Làm gì", "Mặc định đáng nhớ"],
        rows: [
          {
            cells: ["Compaction", "Gộp file nhỏ thành file lớn hơn.", "Iceberg nhắm file 512 MB."],
            why: "File nhỏ làm phình metadata và tăng số file phải mở khi đọc; `rewriteDataFiles` gộp chúng lại (https://iceberg.apache.org/docs/latest/maintenance/). `write.target-file-size-bytes` mặc định 536870912 (https://iceberg.apache.org/docs/latest/configuration/). Delta Lake có `OPTIMIZE`; riêng auto compaction mặc định nhắm file 128 MB (https://docs.delta.io/optimizations-oss/).",
          },
          {
            cells: ["Expire snapshot", "Xoá snapshot cũ và data file chỉ chúng dùng.", "Iceberg: snapshot quá 5 ngày, giữ tối thiểu 1."],
            why: "Expire giữ metadata nhỏ và xoá data file không còn cần; đổi lại không time travel về snapshot đã xoá được (https://iceberg.apache.org/docs/latest/maintenance/). `history.expire.max-snapshot-age-ms` mặc định 432000000 (https://iceberg.apache.org/docs/latest/configuration/).",
          },
          {
            cells: ["Xoá file mồ côi", "Xoá file không metadata nào trỏ tới.", "Chỉ xoá file cũ hơn 3 ngày."],
            why: "Job lỗi để lại file không thuộc bảng. Đặt ngưỡng tuổi quá ngắn có thể xoá file của commit đang chạy và làm hỏng bảng (https://iceberg.apache.org/docs/latest/maintenance/).",
          },
          {
            cells: ["Rewrite manifest", "Gom lại data file vào manifest theo kiểu query.", "Chạy khi kiểu ghi khác kiểu đọc."],
            why: "Manifest tự gộp theo thứ tự ghi; nếu ghi theo giờ mà query lọc theo cột khác, gom lại giúp planner bỏ được nhiều manifest hơn (https://iceberg.apache.org/docs/latest/maintenance/).",
          },
        ],
      },
    },
    {
      title: "Catalog và Delta log",
      points: [
        {
          t: "**Catalog** ánh xạ tên bảng tới metadata hiện tại và là nơi thực hiện phép đổi con trỏ nguyên tử.",
          why: "Nhiệm vụ quan trọng nhất của catalog là theo dõi metadata hiện tại của bảng (https://iceberg.apache.org/terms/). Với metastore, phép đổi là check-and-put trên con trỏ lưu trong metastore hoặc database (https://iceberg.apache.org/spec/). Iceberg trên Spark cấu hình catalog bằng `spark.sql.catalog.<name>.type`, nhận `hive`, `hadoop`, `rest`, `glue`, `jdbc` hoặc `nessie` (https://iceberg.apache.org/docs/latest/spark-configuration/). Catalog đứng giữa nên mọi engine đọc và ghi cùng một bảng cần trỏ tới cùng catalog đó.",
        },
        {
          t: "**Delta Lake** ghi mỗi commit thành một file JSON đánh số trong `_delta_log/`; checkpoint Parquet tóm tắt log.",
          why: "File log đặt tên theo version kế tiếp, đệm số 0 đủ 20 chữ số; writer không bao giờ được ghi đè log entry đã có và nên dùng thao tác nguyên tử của filesystem. Checkpoint cho reader dựng snapshot mà không đọc lại cả log (https://github.com/delta-io/delta/blob/master/PROTOCOL.md).",
        },
        {
          t: "**Time travel** chỉ đọc được snapshot còn giữ; expire hay hết retention là mất đường quay lại.",
          why: "Đọc snapshot cũ chỉ được khi snapshot và data file của nó chưa bị expire; Iceberg đã expire snapshot thì không quay về đó được nữa. Delta mặc định giữ lịch sử 30 ngày và data file đã xoá logic 1 tuần (https://docs.delta.io/table-properties/).",
        },
      ],
    },
    {
      title: "Khi lake tập trung thành nút cổ chai",
      intro: "Table format sửa lỗi kỹ thuật của data lake, nhưng không sửa cách tổ chức: một team trung tâm vẫn ôm mọi nguồn và mọi người dùng.",
      points: [
        {
          t: "**Team dữ liệu trung tâm** thành hàng đợi khi số nguồn và số người dùng dữ liệu cùng tăng.",
          why: "Mỗi nguồn mới phải được team trung tâm nạp và chuẩn hoá, mỗi nhu cầu phân tích mới lại cần thêm phép biến đổi, nên mọi yêu cầu xếp chung một backlog. Team này đứng xa cả nơi sinh dữ liệu lẫn nơi dùng nó, nên thiếu hiểu biết nghiệp vụ và phải vá chất lượng ở cuối pipeline thay vì tại nguồn (https://martinfowler.com/articles/data-monolith-to-mesh.html).",
        },
        {
          t: "**Chia pipeline theo chức năng kỹ thuật** (nạp, làm sạch, phục vụ) khiến một thay đổi nghiệp vụ chạm mọi tầng.",
          why: "Cách chia này cắt ngang hướng thay đổi: thêm một chỉ số cho một domain buộc sửa cả tầng nạp, tầng xử lý lẫn tầng phục vụ. Vì vậy đơn vị nhỏ nhất phải đổi là cả nền tảng. Mô hình tập trung vẫn ổn với tổ chức có ít domain và ít nhu cầu dùng. Khi domain nhiều và phức tạp, Data Mesh chuyển quyền sở hữu dữ liệu về từng domain, còn lake chỉ là một node trong mesh (https://martinfowler.com/articles/data-monolith-to-mesh.html). Xem Data Mesh: bốn nguyên tắc.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"data lake khác lakehouse gì\": trả lời bằng lớp metadata có commit nguyên tử, không bằng tên sản phẩm.",
    "Nhắc file nhỏ và bảo trì: compaction, expire snapshot, xoá file mồ côi là việc phải lên lịch.",
  ],
  cards: [
    ["Vì sao reader của Iceberg không thấy dữ liệu ghi dở?", "Data file mới chỉ thuộc bảng khi catalog đổi con trỏ sang metadata mới, một thao tác nguyên tử."],
    ["Hai writer commit cùng lúc vào một bảng Iceberg thì sao?", "Một bên đổi con trỏ thành công; bên kia thấy base đã cũ, dựng lại metadata trên phiên bản mới rồi thử lại."],
    ["Vì sao bảng lakehouse cần compaction?", "Ghi stream hoặc partition quá mịn tạo nhiều file nhỏ; mỗi file tốn metadata và chi phí mở khi đọc."],
  ],
});
