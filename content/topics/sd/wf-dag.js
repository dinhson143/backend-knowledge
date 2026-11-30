BK.topic({
  id: "wf-dag",
  track: "sd",
  section: "sd-patterns",
  title: "DAG & lập lịch pipeline",
  goal: "Thiết kế pipeline dạng DAG chạy lại an toàn và biết khi nào cần workflow engine",
  needs: ["wf-fan-out-fan-in"],
  tldr: {
    t: "Pipeline là **DAG**: task là đỉnh, phụ thuộc là cạnh, không có vòng. Scheduler chạy task khi upstream đạt **trigger rule**. Mỗi task idempotent, ghi đúng partition của nó.",
    why: "Không vòng nên luôn có thứ tự chạy và biết task nào song song được. Task có thể bị retry hay backfill bất cứ lúc nào, nên chạy lại phải cho cùng kết quả.",
  },
  story: {
    problem: "Báo cáo cần ba nguồn nạp xong mới tổng hợp; cron đặt giờ lệch nhau thì nguồn trễ là báo cáo sai.",
    idea: "Khai báo phụ thuộc thành đồ thị; scheduler chỉ chạy task khi upstream xong, theo từng khoảng dữ liệu.",
    tradeoff: "DAG hợp batch có đầu có cuối; luồng nghiệp vụ chờ người, chờ nhiều ngày theo từng đơn thì gượng.",
  },
  diagrams: [
    {
      src: "content/svg/wf-dag-trigger-rules.svg",
      caption: "Trong một DAG báo cáo, trigger rule quyết định task chạy, bị skip hay chạy dù upstream lỗi: all_success mặc định, none_failed_min_one_success cho join sau branch, all_done cho dọn dẹp, one_failed cho báo lỗi.",
      source: "https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dags.html",
    },
  ],
  table: {
    head: ["Khái niệm", "Là gì", "Airflow", "Sai thường gặp"],
    rows: [
      {
        cells: ["Dependency", "Cạnh từ upstream tới downstream", "`>>`, `chain`", "Nối thừa làm mất song song"],
        why: "DAG lo thứ tự chạy, retry, timeout; không quan tâm bên trong task làm gì (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dags.html).",
      },
      {
        cells: ["Trigger rule", "Điều kiện chạy theo trạng thái upstream", "Mặc định `all_success`", "Task join sau branch bị skip"],
        why: "Skip lan qua `all_success`, nên join sau branch đặt `none_failed_min_one_success` (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dags.html).",
      },
      {
        cells: ["Data interval", "Khoảng dữ liệu một lần chạy xử lý", "`data_interval_start`, logical date", "Dùng `now()` trong task"],
        why: "Với run theo lịch, logical date là đầu khoảng dữ liệu, không phải lúc chạy. Best practices cấm `now()` cho phần tính toán chính (https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html).",
      },
      {
        cells: ["Catchup, backfill", "Chạy bù các khoảng đã lỡ", "`catchup` mặc định tắt", "Task không idempotent nhân đôi dữ liệu"],
        why: "`scheduler.catchup_by_default` là `False`; backfill chạy lại một dải ngày cũ (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/dag-run.html).",
      },
      {
        cells: ["XCom", "Truyền metadata nhỏ giữa các task", "Mặc định lưu trong metadata DB", "Đẩy dataframe qua XCom"],
        why: "XCom chỉ dành cho dữ liệu nhỏ; giá trị lớn dùng object storage backend (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/xcoms.html).",
      },
      {
        cells: ["Sensor, deferrable", "Task chờ điều kiện bên ngoài", "`poke`, `reschedule`, deferrable", "Sensor poke chiếm slot hàng giờ"],
        why: "Deferrable trả slot và giao việc chờ cho triggerer; mỗi triggerer mặc định chạy 1000 trigger (https://airflow.apache.org/docs/apache-airflow/stable/authoring-and-scheduling/deferring.html).",
      },
    ],
  },
  points: [
    {
      t: "**Task như transaction** — không để kết quả dở, chạy lại cho cùng kết quả; dùng UPSERT, không INSERT khi re-run (https://airflow.apache.org/docs/apache-airflow/stable/best-practices.html).",
      why: "Airflow retry task lỗi, người vận hành clear task để chạy lại. INSERT chạy hai lần sinh dòng trùng.",
    },
    {
      t: "**Đọc và ghi đúng partition** của khoảng dữ liệu, dùng `data_interval_start` làm partition; không đọc dữ liệu mới nhất.",
      why: "Upstream đổi giữa hai lần chạy thì đọc bản mới nhất cho kết quả khác. Ghi đè đúng partition thì backfill chạy lại bao nhiêu lần cũng vậy.",
    },
    {
      t: "**Dữ liệu lớn ở storage, XCom chỉ chở đường dẫn** — không lưu file ở filesystem local vì task sau thường chạy máy khác.",
      why: "XCom mặc định nằm trong metadata DB; giá trị lớn hoặc nhiều XCom làm DB gặp vấn đề.",
    },
    {
      t: "**Branch và join** — `@task.branch` trả id task đi tiếp, nhánh còn lại bị skip; task join đặt `none_failed_min_one_success`.",
      why: "Skip lan qua `all_success`, nên join để mặc định sẽ bị skip theo nhánh không được chọn.",
    },
    {
      t: "**Trigger rule cho dọn dẹp và báo lỗi** — `all_done` chạy dù upstream lỗi, hợp task dọn tài nguyên; `one_failed` chạy ngay khi một upstream lỗi.",
      why: "`one_failed` không chờ các upstream còn lại xong, nên báo động sớm.",
    },
    {
      t: "**Chờ bên ngoài** — sensor `poke` giữ slot suốt lúc chờ, `reschedule` trả slot giữa các lần kiểm tra (https://airflow.apache.org/docs/apache-airflow/stable/core-concepts/sensors.html).",
      why: "Sensor có `timeout` tính từ lần chạy đầu. Đặt `soft_fail=True` thì hết giờ thành `SKIPPED` thay vì `FAILED`.",
    },
    {
      t: "**DAG hay workflow engine** — Airflow hợp workflow có đầu có cuối, chạy theo lịch (https://airflow.apache.org/docs/apache-airflow/stable/index.html); luồng theo từng đơn, chờ người thì dùng durable execution.",
      why: "Mỗi DAG Run gắn với một khoảng dữ liệu. Workflow nghiệp vụ cần một execution cho mỗi đơn, kèm signal và timer bền (xem Durable Execution).",
    },
  ],
  table2Title: "DAG pipeline hay workflow nghiệp vụ",
  table2: {
    head: ["", "DAG pipeline (Airflow)", "Workflow engine (Temporal, Step Functions)"],
    rows: [
      ["Một lần chạy là", "Một khoảng dữ liệu (DAG Run)", "Một đơn, một yêu cầu"],
      ["Kích hoạt", "Lịch cron, sự kiện hoặc bấm tay", "API, event, signal"],
      ["Chờ lâu", "Sensor, deferrable", "Timer bền, callback, signal"],
      ["Dữ liệu giữa các bước", "Ở storage; XCom chở metadata", "Input/output trong history, có giới hạn"],
      ["Lỗi giữa chừng", "Retry, clear task, chạy lại partition", "Retry, catch, compensation"],
    ],
  },
  tips: [
    "Vẽ DAG kèm trigger rule của mọi task join và partition mà mỗi task ghi.",
    "Được hỏi chạy lại tháng trước: backfill, task idempotent ghi đè partition, giới hạn số run chạy song song.",
  ],
  cards: [
    ["Vì sao DAG không được có vòng?", "Có vòng thì task chờ chính nó, không có thứ tự chạy. Không vòng thì scheduler luôn tìm được task sẵn sàng."],
    ["Task join sau branch bị skip, sửa sao?", "Skip lan qua `all_success`. Đặt trigger rule của join là `none_failed_min_one_success`."],
    ["Truyền dataframe lớn giữa hai task thế nào?", "Ghi vào object storage theo partition, đẩy đường dẫn qua XCom. XCom mặc định nằm trong metadata DB, chỉ cho dữ liệu nhỏ."],
  ],
});
