BK.topic({
  id: "data-quality-contracts",
  track: "sd",
  section: "sd-tech",
  title: "Data Quality & Data Contract",
  goal: "Chặn dữ liệu hỏng trong pipeline bằng check schema, freshness, volume và data contract",
  needs: ["data-pipelines", "schema-evolution-compat"],
  tldr: {
    t: "**Data quality check** kiểm dữ liệu sau mỗi bước: schema, freshness, volume, null rate, giá trị hợp lệ. **Data contract** là file thoả thuận giữa producer và consumer: schema, quy tắc chất lượng, SLA, owner.",
    why: "Job chạy xanh chỉ chứng minh code không lỗi, không chứng minh dữ liệu đúng. Trong dbt, mỗi data test là một câu `select` tìm dòng vi phạm; trả về 0 dòng là qua (https://docs.getdbt.com/docs/build/data-tests).",
  },
  story: {
    problem: "Team nguồn đổi `amount` từ đồng sang nghìn đồng; job vẫn xanh, dashboard doanh thu sai cả tuần mới có người thấy.",
    idea: "Kiểm dữ liệu ở mỗi ranh giới và ghi kỳ vọng thành contract có version mà producer phải giữ.",
    tradeoff: "Tốn thêm thời gian chạy và phải chỉnh ngưỡng; ngưỡng quá chặt làm pipeline dừng vì nhiễu.",
  },
  diagrams: [
    {
      src: "content/svg/data-quality-contracts-dbt-build.svg",
      caption: "Bốn chỗ đặt check trong một lần dbt build: kiểm source, build với contract, test bảng vừa build, rồi chặn downstream khi có lỗi mức error.",
      source: "https://docs.getdbt.com/reference/commands/build",
    },
  ],
  sections: [
    {
      title: "Check chạy ở đâu trong một lần build",
      intro: "Bốn bước của một lần build có kiểm tra. Đảo thứ tự thì consumer có thể đọc dữ liệu chưa kiểm.",
      flow: true,
      points: [
        {
          t: "**Kiểm đầu vào** — check freshness và volume của source trước khi biến đổi.",
          why: "Biến đổi trên dữ liệu cũ hoặc thiếu vẫn tốn compute và cho ra bảng sai trông như đúng. Dừng ở đây rẻ hơn dọn bảng đích sau đó.",
        },
        {
          t: "**Build model** — ghi kết quả; schema được kiểm ngay lúc build nếu có contract.",
          why: "Với contract enforced, dbt đưa tên cột, kiểu và constraint vào câu DDL gửi xuống data platform. Constraint nào được enforce thật tuỳ platform; trên nhiều platform `primary_key`, `foreign_key`, `unique` khai được nhưng chỉ là metadata (https://docs.getdbt.com/docs/mesh/govern/model-contracts).",
        },
        {
          t: "**Kiểm đầu ra** — chạy test null, unique, accepted values trên bảng vừa build.",
          why: "`dbt build` chạy theo thứ tự DAG: test chạy khi model của nó build xong. Test của model upstream fail thì mọi model downstream bị SKIP, nên lỗi không lan tiếp (https://docs.getdbt.com/reference/commands/build).",
        },
        {
          t: "**Chặn hoặc báo** — lỗi mức `error` dừng nhánh downstream; mức `warn` vẫn chạy và báo.",
          why: "dbt `severity` mặc định là `error`; `error_if` và `warn_if` mặc định `!=0` (https://docs.getdbt.com/reference/resource-configs/severity). GX có `severity` là `critical`, `warning`, `info`, mặc định `critical` (https://docs.greatexpectations.io/docs/core/define_expectations/create_an_expectation). Checkpoint chạy Action như gửi Slack khi có Expectation fail (https://docs.greatexpectations.io/docs/core/trigger_actions_based_on_results/create_a_checkpoint_with_actions).",
        },
      ],
    },
    {
      title: "Sáu loại check",
      table: {
        head: ["Loại", "Hỏi gì", "Công cụ ví dụ"],
        rows: [
          {
            cells: ["Schema", "Cột và kiểu dữ liệu có đúng như đã khai báo?", "dbt model contract với `contract.enforced: true`."],
            why: "Khi enforced, dbt chạy preflight check: câu query của model phải trả về đúng tên cột và kiểu đã khai, không phụ thuộc thứ tự cột. Contract phải liệt kê mọi cột cùng `data_type` (https://docs.getdbt.com/docs/mesh/govern/model-contracts).",
          },
          {
            cells: ["Freshness", "Bản ghi mới nhất cũ bao lâu so với ngưỡng?", "dbt `warn_after`, `error_after`, `loaded_at_field`."],
            why: "Có `loaded_at_field` thì dbt chạy `select max(...)`; không có thì dùng metadata của warehouse khi được. Tài liệu dbt v2.0 khuyên `dbt freshness`, kiểm cả source và model; `dbt source freshness` là lệnh cũ, chỉ kiểm source (https://docs.getdbt.com/reference/resource-properties/freshness). Xem Queue Monitoring & Consumer Lag SLO.",
          },
          {
            cells: ["Volume", "Số dòng có nằm trong khoảng thường thấy?", "Great Expectations `ExpectTableRowCountToBeBetween`."],
            why: "Job đọc thiếu một partition vẫn ra đúng schema và không có null; chỉ đếm dòng mới thấy hụt. Tên Expectation lấy từ gallery của Great Expectations (https://greatexpectations.io/expectations/expect_table_row_count_to_be_between).",
          },
          {
            cells: ["Null rate", "Tỉ lệ null của một cột có vượt ngưỡng?", "dbt `not_null`; GX `ExpectColumnValuesToNotBeNull` với `mostly`."],
            why: "`not_null` của dbt fail khi có một dòng null. `mostly` của GX cho phép một phần dòng sai: tỉ lệ dòng đạt ít nhất bằng `mostly` thì Expectation trả về thành công (https://docs.greatexpectations.io/docs/core/define_expectations/create_an_expectation).",
          },
          {
            cells: ["Giá trị hợp lệ", "Giá trị thuộc tập cho phép, khoá không trùng, khoá ngoại tồn tại?", "dbt `unique`, `accepted_values`, `relationships`."],
            why: "dbt có sẵn bốn generic test: `unique`, `not_null`, `accepted_values`, `relationships`. `relationships` kiểm mỗi `customer_id` có trong bảng customers, tức referential integrity (https://docs.getdbt.com/docs/build/data-tests).",
          },
          {
            cells: ["Phân bố", "Trung bình, min, max, phân vị của cột có nằm trong khoảng thường thấy?", "GX `ExpectColumnValuesToBeBetween`, `ExpectColumnMeanToBeBetween`."],
            why: "Loại check này bắt được dữ liệu sai dù vẫn đúng schema. Ví dụ cột `amount` đổi từ đồng sang nghìn đồng: không null, đúng kiểu, nhưng trung bình giảm cả nghìn lần. GX gom các check này vào nhóm distribution (phân bố): đặt khoảng cho từng giá trị, hoặc cho min, max, mean, median và quantile (phân vị; p95 là mốc có 95% giá trị nằm dưới). Nhóm này còn có `ExpectColumnKLDivergenceToBeLessThan`, so phân bố của cột với một phân bố tham chiếu. Vì phân bố thay đổi dần theo xu hướng và mùa vụ, GX khuyên lấy dữ liệu lịch sử làm mốc rồi cập nhật mốc định kỳ (https://docs.greatexpectations.io/docs/reference/learn/data_quality_use_cases/distribution).",
          },
        ],
      },
    },
    {
      title: "Data contract theo ODCS",
      intro: "Open Data Contract Standard mô tả contract bằng YAML. Các phần chính:",
      table: {
        head: ["Phần", "Ghi gì"],
        rows: [
          {
            cells: ["Fundamentals", "Version của contract, trạng thái, domain, mục đích dùng."],
            why: "Ví dụ trong spec: `apiVersion: v3.2.0`, `kind: DataContract`, `version: 1.1.0`, `status: active`. `apiVersion` là version của chuẩn, `version` là version của chính contract (https://bitol-io.github.io/open-data-contract-standard/latest/fundamentals/).",
          },
          {
            cells: ["Schema", "Bảng hoặc object, các thuộc tính và kiểu dữ liệu."],
            why: "Spec có ví dụ cho bảng, cột, partition, schema Kafka và schema registry. Contract được viết để không phụ thuộc platform (https://bitol-io.github.io/open-data-contract-standard/latest/).",
          },
          {
            cells: ["Data quality", "Quy tắc chất lượng: mô tả chữ, metric có sẵn, SQL hoặc công cụ riêng."],
            why: "Bốn kiểu: Text cho người đọc; Library với metric như `rowCount`, `nullValues`, `invalidValues`; SQL trả về một giá trị để so; Custom cho Soda, Great Expectations, dbt tests (https://bitol-io.github.io/open-data-contract-standard/latest/data-quality/).",
          },
          {
            cells: ["SLA", "Cam kết đo được như độ trễ dữ liệu, tần suất cập nhật."],
            why: "Spec khuyên dùng `latency` thay cho freshness, cùng `frequency` và `timeToDetect`. `driver` ghi mức quan trọng: `regulatory`, `analytics` hoặc `operational` (https://bitol-io.github.io/open-data-contract-standard/latest/service-level-agreement/).",
          },
          {
            cells: ["Team, roles, support", "Thành viên và vai trò như owner, quyền truy cập, kênh hỗ trợ."],
            why: "Team ghi thành viên và vai trò, ví dụ owner, data steward (https://bitol-io.github.io/open-data-contract-standard/latest/team/). Roles ghi các vai trò truy cập dataset và người duyệt (https://bitol-io.github.io/open-data-contract-standard/latest/roles/). ODCS thuộc LF AI & Data Foundation, giấy phép Apache 2.0, bản hiện hành v3.2.0 (https://bitol-io.github.io/open-data-contract-standard/latest/home/).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: kiểm một batch theo contract (Python 3)",
      code: {
        lang: "python",
        lines: [
          "from datetime import datetime, timedelta, timezone",
          "",
          ["CONTRACT = {", "Bản rút gọn của contract: schema, volume, null rate, freshness, khoảng cho phép của trung bình."],
          "    \"columns\": {\"order_id\": int, \"amount\": int, \"loaded_at\": datetime},",
          "    \"min_rows\": 3,",
          "    \"max_null_rate\": {\"amount\": 0.2},",
          "    \"max_age\": timedelta(hours=12),",
          "    \"mean_range\": {\"amount\": (50, 500)},",
          "}",
          "",
          "def check(rows, now):",
          "    errs = []",
          "    cols = CONTRACT[\"columns\"]",
          "    for r in rows:",
          "        bad = [c for c, t in cols.items() if r.get(c) is not None and not isinstance(r[c], t)]",
          ["        if set(r) != set(cols) or bad:", "Thiếu, thừa cột hoặc sai kiểu."],
          "            errs.append(\"schema\")",
          "            break",
          "    if len(rows) < CONTRACT[\"min_rows\"]:",
          "        errs.append(\"volume\")",
          "    for col, limit in CONTRACT[\"max_null_rate\"].items():",
          "        rate = sum(r.get(col) is None for r in rows) / max(len(rows), 1)",
          "        if rate > limit:",
          "            errs.append(\"null:\" + col)",
          "    for col, (lo, hi) in CONTRACT[\"mean_range\"].items():",
          "        vals = [r[col] for r in rows if isinstance(r.get(col), int)]",
          ["        if vals and not lo <= sum(vals) / len(vals) <= hi:", "Trung bình nằm ngoài khoảng thường thấy."],
          "            errs.append(\"mean:\" + col)",
          "    newest = max((r[\"loaded_at\"] for r in rows), default=None)",
          "    if newest is None or now - newest > CONTRACT[\"max_age\"]:",
          "        errs.append(\"freshness\")",
          "    return errs",
          "",
          "now = datetime(2026, 12, 7, 9, 0, tzinfo=timezone.utc)",
          "t = now - timedelta(hours=1)",
          "good = [{\"order_id\": i, \"amount\": 100, \"loaded_at\": t} for i in range(4)]",
          ["print(check(good, now))", "[]"],
          "",
          "late = [dict(r, loaded_at=now - timedelta(days=2)) for r in good]",
          "late[0][\"amount\"] = None",
          "late[1][\"amount\"] = None",
          ["print(check(late, now))", "['null:amount', 'freshness']: null 50% và dữ liệu cũ 2 ngày."],
          "",
          "typo = [dict(r, amount=\"100\") for r in good]",
          ["print(check(typo, now))", "['schema']: `amount` thành chuỗi."],
          "",
          "kvnd = [dict(r, amount=r[\"amount\"] // 1000) for r in good]",
          ["print(check(kvnd, now))", "['mean:amount']: đúng schema, không null, nhưng trung bình giảm từ 100 xuống 0."],
          "assert check(good, now) == [] and check(good[:2], now) == [\"volume\"]",
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Data contract khác contract testing**: một bên cam kết về dữ liệu trong bảng, một bên về request và response giữa service.",
          why: "Contract testing kiểm hai service nói chuyện khớp nhau qua API hoặc message. Data contract kiểm dataset mà nhiều team downstream cùng đọc. Xem Contract Testing.",
        },
        {
          t: "**Contract của dbt chỉ gồm schema**; ODCS gộp cả quy tắc chất lượng và SLA.",
          why: "dbt giải thích: như API, cấu trúc response là contract, còn chất lượng và uptime quan trọng nhưng không thuộc contract. Đổi contract không tương thích ngược là breaking change, cần tăng major version (https://docs.getdbt.com/docs/mesh/govern/model-contracts).",
        },
        {
          t: "**Phát hiện breaking change** khi so với trạng thái project trước: xoá cột, đổi kiểu, xoá constraint.",
          why: "dbt so với trạng thái project trước. Model có version thì báo lỗi, model không version chỉ cảnh báo. Xoá, đổi tên hay tắt model có contract cũng tính là breaking từ dbt v1.9 (https://docs.getdbt.com/docs/mesh/govern/model-contracts). Xem Tương thích schema & dataflow.",
        },
        {
          t: "**Freshness đo dữ liệu**: job xanh mà nguồn ngừng gửi thì bảng vẫn cũ.",
          why: "Canh job bằng heartbeat cho biết job có chạy; check freshness trên cột thời gian cho biết dữ liệu có mới. Cần cả hai. Xem Monitoring cron job và batch job.",
        },
        {
          t: "**Ngưỡng theo dữ liệu thật**: null rate và volume cần khoảng cho phép, không phải bằng 0.",
          why: "Cột tuỳ chọn luôn có null; volume dao động theo ngày trong tuần. Ngưỡng 0 làm pipeline dừng vì nhiễu, rồi người vận hành tắt luôn check.",
        },
        {
          t: "**Contract là lời hứa của data product**; domain nguồn sở hữu và giữ lời hứa đó, không phải team data trung tâm.",
          why: "Data Mesh đẩy trách nhiệm chất lượng về nơi sinh dữ liệu: domain nguồn tự làm sạch, khử trùng lặp và kiểm toàn vẹn trước khi chia sẻ (https://martinfowler.com/articles/data-monolith-to-mesh.html). Mỗi data product tự công bố SLO (service level objective, mục tiêu đo được) về độ đúng của dữ liệu. Ví dụ cùng luồng play event có bản gần real-time nhưng có thể thiếu hoặc trùng, và bản chậm hơn nhưng chính xác hơn. Owner của data product đo chất lượng và mức hài lòng của người dùng (https://martinfowler.com/articles/data-mesh-principles.html).",
        },
      ],
    },
  ],
  tips: [
    "Kể sáu loại check rồi chỉ chỗ đặt: kiểm source trước khi biến đổi, kiểm output trước khi consumer đọc.",
    "Phân biệt rõ: schema registry chặn message sai schema; data contract thêm chất lượng, SLA và owner.",
  ],
  cards: [
    ["Data test của dbt chạy thế nào?", "Mỗi test là câu `select` tìm dòng vi phạm; 0 dòng là qua. Có sẵn `unique`, `not_null`, `accepted_values`, `relationships`."],
    ["Job chạy xanh nhưng dữ liệu hôm nay không đổi. Check nào bắt được?", "Freshness: so `max(loaded_at)` với ngưỡng `warn_after`, `error_after`. Job monitoring không thấy vì job vẫn thành công."],
    ["Data contract theo ODCS gồm những phần chính nào?", "Fundamentals, schema, data quality, SLA, team và support; viết bằng YAML, có version riêng."],
  ],
});
