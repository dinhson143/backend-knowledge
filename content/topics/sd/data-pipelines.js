BK.topic({
  id: "data-pipelines",
  track: "sd",
  section: "sd-tech",
  title: "ETL/ELT & Data Pipeline",
  goal: "Dựng pipeline dữ liệu chạy lại được: orchestration, backfill idempotent, Parquet, Iceberg",
  needs: ["batch-processing", "idempotency"],
  tldr: {
    t: "**Data pipeline** là chuỗi bước đọc, biến đổi, ghi dữ liệu. Orchestrator (Airflow) lo thứ tự, retry; mỗi bước phải **idempotent** để chạy lại hay backfill không trùng dữ liệu.",
    why: "Retry và backfill là chuyện thường ngày; bước không idempotent biến mỗi lần chạy lại thành dữ liệu trùng.",
  },
  story: {
    problem: "Job tổng hợp doanh thu hôm qua chạy lỗi, bạn chạy lại và bảng có hai dòng cho mỗi đơn.",
    idea: "Mỗi lần chạy ghi đè đúng partition của khoảng thời gian của nó, thay vì chèn thêm.",
    tradeoff: "Phải thiết kế partition và key ghi đè từ đầu; lưu trữ dạng cột cần công cụ đọc hiểu định dạng.",
  },
  diagrams: [
    {
      src: "content/svg/data-pipelines-idempotent-run.svg",
      caption: "Một lần chạy daily trong Airflow: run phụ trách một khoảng dữ liệu đã đóng, task chỉ đọc trong khoảng đó và ghi đè đúng partition, nên chạy lại hay backfill không nhân đôi dòng.",
      source: "https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html",
    },
  ],
  table: {
    head: ["Lớp", "Công nghệ", "Việc nó lo"],
    rows: [
      {
        cells: ["Orchestration", "Airflow", "Thứ tự, lịch, retry, backfill"],
        why: "Workflow là Dag gồm task có phụ thuộc; scheduler kích hoạt, executor chạy, trạng thái nằm trong metadata database (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/overview.html).",
      },
      {
        cells: ["Định dạng file", "Parquet", "Lưu theo cột, nén, mã hoá từng cột"],
        why: "File chia thành row group, mỗi cột một column chunk; metadata cuối file giữ vị trí chunk nên reader chỉ đọc cột cần (https://parquet.apache.org/docs/file-format/). Nén và mã hoá chọn riêng cho từng cột (https://parquet.apache.org/docs/overview/motivation/).",
      },
      {
        cells: ["Định dạng bảng", "Iceberg", "Schema evolution, partition ẩn, time travel"],
        why: "Iceberg cho đổi tên và sắp lại cột không viết lại bảng, tự sinh giá trị partition, đọc theo snapshot và hỗ trợ SQL merge, update, delete (https://iceberg.apache.org/). Cách commit, compaction và partition chạy bên trong được giải thích ở Data Lake & Lakehouse: table format.",
      },
    ],
  },
  points: [
    {
      t: "**ETL** biến đổi trước khi nạp vào kho; **ELT** nạp dữ liệu thô rồi biến đổi trong kho.",
      why: "Lịch, retry và yêu cầu idempotency của hai kiểu như nhau; khác nhau ở chỗ biến đổi chạy ở đâu.",
    },
    {
      t: "**XCom chỉ cho dữ liệu nhỏ** — dữ liệu lớn ghi ra kho ngoài, task chỉ truyền đường dẫn.",
      why: "XCom lưu ở metadata database và chỉ dành cho thông điệp nhỏ giữa các task (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/xcoms.html).",
    },
  ],
  sections: [
    {
      title: "Một lần chạy daily, chạy lại không trùng",
      flow: true,
      points: [
        {
          t: "**Scheduler tạo run** cho một data interval (khoảng dữ liệu mà run phụ trách) sau khi khoảng đó đã đóng.",
          why: "Run ngày 07/12 xử lý khoảng [06/12, 07/12), tức dữ liệu đã đủ, không phải dữ liệu đang tới (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dag-run.html).",
        },
        {
          t: "**Task chỉ đọc dữ liệu trong khoảng** từ `data_interval_start` tới `data_interval_end`.",
          why: "Lọc theo khoảng của run thì chạy lại bao nhiêu lần cũng đọc cùng tập dữ liệu. Dùng `datetime.now()` thì mỗi lần chạy lại ra kết quả khác; Airflow khuyên không bao giờ đọc \"dữ liệu mới nhất\" trong task (https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html).",
        },
        {
          t: "**Load ghi đè đúng partition** của khoảng, như một giao dịch.",
          why: "Airflow khuyên coi task như giao dịch database: UPSERT hoặc ghi đè partition thay vì INSERT thêm, lấy `data_interval_start` làm khoá (https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html). Iceberg commit theo snapshot nên reader không thấy partition ghi dở (https://iceberg.apache.org/).",
        },
        {
          t: "**Retry hay backfill** chạy lại cùng khoảng và cho cùng kết quả.",
          why: "Backfill chạy lại Dag cho mọi khoảng trong một dải ngày quá khứ; **catchup** (mặc định tắt từ Airflow 3) tự chạy các khoảng bị lỡ (https://airflow.apache.org/docs/apache-airflow/3.0.0/release_notes.html). Nhờ ba bước trên, bảng không có dòng trùng sau khi chạy lại.",
        },
      ],
    },
    {
      title: "Đưa dữ liệu vào pipeline",
      intro: "Trước bước biến đổi, dữ liệu phải tới được pipeline. Ba câu hỏi: bên nào chủ động, chốt batch theo gì, tự viết connector hay dùng dịch vụ.",
      table: {
        head: ["Kiểu", "Ai chủ động", "Hợp khi"],
        rows: [
          {
            cells: ["Push", "Nguồn tự gửi dữ liệu sang đích.", "Nguồn không muốn mở quyền đọc trực tiếp vào hệ thống của mình."],
            why: "Producer gọi API ghi, ví dụ `PutRecord` vào Amazon Data Firehose (https://docs.aws.amazon.com/firehose/latest/APIReference/API_PutRecord.html), hoặc nguồn tự export file rồi đặt vào object storage. Nguồn quyết định xuất gì và lúc nào, nên đích phải luôn sẵn sàng nhận.",
          },
          {
            cells: ["Pull", "Đích tự đọc dữ liệu từ nguồn.", "Đích muốn tự quyết lịch đọc và lượng đọc mỗi lần."],
            why: "Source connector của Airbyte là ví dụ: nó đọc dữ liệu từ nguồn theo lịch của connection, có thể theo giờ, theo ngày hoặc chạy tay (https://docs.airbyte.com/platform/using-airbyte/core-concepts/). Đọc khối lớn từ database production gây tải, nên chạy giờ thấp điểm hoặc đọc từ read replica.",
          },
          {
            cells: ["Poll", "Đích kiểm tra định kỳ xem nguồn có gì mới, có thì pull.", "Nguồn không tự báo khi có dữ liệu mới."],
            why: "Sensor của Airflow là một dạng poll: task chờ một điều kiện bên ngoài, kiểm tra lại sau mỗi `poke_interval` giây cho tới khi điều kiện đúng (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/sensors.html). Khoảng poll ngắn thì dữ liệu tới sớm hơn nhưng tốn thêm lượt gọi vào nguồn.",
          },
        ],
      },
      points: [
        {
          t: "**Ngưỡng chốt batch** — batch đóng khi hết một khoảng thời gian, hoặc khi gom đủ số byte hay số sự kiện.",
          why: "Batch theo thời gian, như chạy mỗi đêm, hợp với báo cáo ngày. Batch theo kích thước hợp khi cắt luồng streaming thành các file rời để lưu vào data lake. Amazon Data Firehose kết hợp cả hai: điều kiện nào đạt trước thì giao dữ liệu, mặc định 5 MiB hoặc 300 giây (https://docs.aws.amazon.com/firehose/latest/dev/create-configure-backup.html, https://docs.aws.amazon.com/firehose/latest/APIReference/API_BufferingHints.html).",
        },
        {
          t: "**Ưu tiên managed connector** — nguồn phổ biến như SaaS hay database thường đã có connector dựng sẵn; chỉ tự viết cho nguồn chưa được hỗ trợ.",
          why: "Connector là thành phần đọc dữ liệu từ nguồn hoặc ghi vào đích; dịch vụ lo lịch sync, lưu checkpoint tiến độ và tự chạy lại sync lỗi (https://docs.airbyte.com/platform/using-airbyte/core-concepts/). Mỗi stream chọn kiểu đọc full refresh hay incremental, kiểu ghi overwrite, append hay append deduped (https://docs.airbyte.com/platform/using-airbyte/core-concepts/sync-modes). Tự viết connector thì tự gánh lịch, retry và theo dõi lỗi.",
        },
      ],
    },
  ],
  tips: [
    "Xong phần chạy lại, nói tiếp cách chặn dữ liệu hỏng giữa các bước: check schema, freshness, volume. Xem Data Quality & Data Contract.",
  ],
  cards: [
    ["Chạy lại pipeline hôm qua mà không nhân đôi dữ liệu?", "Task idempotent: ghi đè đúng partition của khoảng (hoặc UPSERT), khoá theo `data_interval_start`."],
    ["Vì sao Parquet đọc nhanh hơn định dạng theo dòng?", "Mỗi cột là một column chunk có nén riêng; metadata chỉ vị trí nên chỉ đọc các cột cần."],
    ["Vì sao không truyền dataframe lớn qua XCom?", "XCom lưu ở metadata database và chỉ dành cho thông điệp nhỏ. Ghi dữ liệu ra kho ngoài, chỉ truyền đường dẫn."],
  ],
});
