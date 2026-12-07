BK.topic({
  id: "data-pipelines",
  track: "sd",
  section: "sd-tech",
  title: "ETL/ELT & Data Pipeline",
  goal: "Dựng pipeline dữ liệu chạy lại được: orchestration, backfill idempotent, Parquet, Iceberg",
  needs: ["batch-processing", "idempotency"],
  tldr: {
    t: "Data pipeline là chuỗi bước đọc, biến đổi, ghi dữ liệu. Orchestrator (Airflow) lo thứ tự, retry; mỗi bước phải **idempotent** để chạy lại hay backfill không trùng dữ liệu.",
    why: "Retry và backfill là chuyện thường ngày; bước không idempotent biến mỗi lần chạy lại thành dữ liệu trùng.",
  },
  story: {
    problem: "Job tổng hợp doanh thu hôm qua chạy lỗi, bạn chạy lại và bảng có hai dòng cho mỗi đơn.",
    idea: "Mỗi lần chạy ghi đè đúng phân vùng của khoảng thời gian của nó, thay vì chèn thêm.",
    tradeoff: "Phải thiết kế phân vùng và khoá ghi đè từ đầu; lưu trữ dạng cột cần công cụ đọc hiểu định dạng.",
  },
  table: {
    head: ["Lớp", "Công nghệ", "Việc nó lo"],
    rows: [
      {
        cells: ["Orchestration", "Airflow", "Thứ tự, lịch, retry, backfill"],
        why: "Workflow là Dag gồm task có phụ thuộc; scheduler kích hoạt, executor chạy, trạng thái nằm trong metadata database (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/overview.html).",
      },
      {
        cells: ["Định dạng file", "Parquet", "Lưu theo cột, nén, mã hoá từng cột"],
        why: "Nén và mã hoá chọn được riêng cho từng cột (https://parquet.apache.org/docs/overview/motivation/).",
      },
      {
        cells: ["Định dạng bảng", "Iceberg", "Schema evolution, partition ẩn, time travel"],
        why: "Iceberg cho đổi tên và sắp lại cột không viết lại bảng, tự sinh giá trị partition và đọc theo snapshot (https://iceberg.apache.org/).",
      },
    ],
  },
  points: [
    {
      t: "**ETL** biến đổi trước khi nạp vào kho; **ELT** nạp dữ liệu thô rồi biến đổi trong kho.",
      why: "Lịch, retry và yêu cầu idempotency của hai kiểu như nhau; khác nhau ở chỗ biến đổi chạy ở đâu.",
    },
    {
      t: "**Data interval và logical date**: mỗi lần chạy phụ trách một khoảng dữ liệu, thường chạy sau khi khoảng đó kết thúc.",
      why: "Chạy hôm nay xử lý dữ liệu của khoảng đã đóng, không phải dữ liệu đang tới (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dag-run.html).",
    },
    {
      t: "**Backfill** chạy lại Dag cho mọi khoảng trong một dải ngày quá khứ.",
      why: "**Catchup** (mặc định tắt từ Airflow 3) tự chạy các khoảng bị lỡ. Cả hai chỉ an toàn khi task idempotent, vì chạy lại một khoảng đã xử lý mà ghi thêm thì nhân đôi dữ liệu.",
    },
    {
      t: "**Task idempotent**: chạy lại cho cùng kết quả.",
      why: "Dùng UPSERT thay INSERT, ghi đè phân vùng của khoảng, lấy `data_interval_start` làm khoá. Airflow khuyên coi task như giao dịch database và không bao giờ đọc \"dữ liệu mới nhất\" trong task (https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html).",
    },
    {
      t: "**Không tính theo `datetime.now()`** trong task.",
      why: "Chạy lại sẽ cho giá trị khác nên mất idempotency; dùng khoảng dữ liệu của lần chạy. Dữ liệu lớn ghi ra kho ngoài và chỉ truyền đường dẫn qua XCom, vì XCom chỉ dành cho thông điệp nhỏ giữa các task (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/xcoms.html).",
    },
    {
      t: "**Parquet** chia file thành row group, mỗi cột một column chunk.",
      why: "Metadata cuối file giữ vị trí các chunk để reader chỉ đọc cột cần. Đó là lý do truy vấn vài cột trên bảng nhiều cột đọc ít byte hơn định dạng theo dòng (https://parquet.apache.org/docs/file-format/).",
    },
    {
      t: "**Iceberg** là table format: SQL merge, update, delete, time travel, rollback, compaction.",
      why: "Time travel đọc một snapshot; rollback về trạng thái tốt; compaction gộp file nhỏ. Hidden partitioning cho query lọc theo cột gốc mà không cần thêm điều kiện partition (https://iceberg.apache.org/). Xem Data Lake & Lakehouse: table format.",
    },
  ],
  tips: [
    "Trả lời \"chạy lại pipeline hôm qua\" bằng ghi đè phân vùng theo khoảng thời gian của lần chạy, không bằng INSERT.",
    "Nói thêm cách chặn dữ liệu hỏng giữa các bước: check schema, freshness, volume. Xem Data Quality & Data Contract.",
  ],
  cards: [
    ["Chạy lại pipeline hôm qua mà không nhân đôi dữ liệu?", "Task idempotent: ghi đè đúng phân vùng của khoảng (hoặc UPSERT), khoá theo `data_interval_start`."],
    ["Vì sao Parquet đọc nhanh hơn định dạng theo dòng?", "Mỗi cột là một column chunk có nén riêng; metadata chỉ vị trí nên chỉ đọc các cột cần."],
    ["Vì sao không truyền dataframe lớn qua XCom?", "XCom lưu ở metadata database và chỉ dành cho thông điệp nhỏ. Ghi dữ liệu ra kho ngoài, chỉ truyền đường dẫn."],
  ],
});
