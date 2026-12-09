BK.topic({
  id: "data-lineage-catalog",
  track: "sd",
  section: "sd-tech",
  title: "Data Lineage & Catalog: OpenLineage",
  goal: "Thu lineage bằng OpenLineage và dùng nó đánh giá tác động trước khi đổi schema",
  needs: ["data-pipelines", "data-quality-contracts"],
  tldr: {
    t: "**Data lineage** là đồ thị: dataset nào do job nào tạo từ dataset nào. **OpenLineage** chuẩn hoá cách thu: mỗi lần chạy, job phát event gồm job, run, input, output. **Catalog** gom lineage, schema, owner.",
    why: "OpenLineage định nghĩa ba thực thể dataset, job, run với quy tắc đặt tên thống nhất, mở rộng bằng facet (https://openlineage.io/docs/). Backend không cần quét code: nó ghép các lần quan sát job từ nhiều công cụ thành một đồ thị (https://openlineage.io/docs/spec/object-model).",
  },
  story: {
    problem: "Bạn cần đổi kiểu cột `customer_id` nhưng không biết dashboard hay model nào đang đọc nó.",
    idea: "Mỗi job tự báo đã đọc và ghi dataset nào; ghép lại thành đồ thị rồi đi xuôi từ cột cần đổi.",
    tradeoff: "Đồ thị chỉ đủ khi mọi công cụ phát event; job không tích hợp để lại khoảng trống không ai thấy.",
  },
  diagrams: [
    {
      src: "content/svg/data-lineage-catalog-openlineage.svg",
      caption: "Job phát event OpenLineage cho mỗi lần chạy, Marquez ghép job và dataset thành đồ thị, rồi đi xuôi từ một cột để biết những gì bị ảnh hưởng khi đổi schema.",
      source: "https://openlineage.io/docs/spec/run-cycle",
    },
  ],
  sections: [
    {
      title: "Một batch run phát event thế nào",
      intro: "Bốn bước từ lúc job chạy tới khi lineage có trong backend.",
      flow: true,
      points: [
        {
          t: "**START** — job bắt đầu; event mang job, `runId` mới và input đã biết.",
          why: "Event của cùng một run được cộng dồn: input khai ở START, ở COMPLETE, hay cả hai đều được (https://openlineage.io/docs/spec/object-model).",
        },
        {
          t: "**RUNNING** — tuỳ chọn, bổ sung metadata khi job đang chạy.",
          why: "Spec có sáu trạng thái: START, RUNNING, COMPLETE, ABORT, FAIL, OTHER. OTHER gửi được bất cứ lúc nào trước trạng thái kết thúc, kể cả trước START (https://openlineage.io/docs/spec/run-cycle).",
        },
        {
          t: "**Kết thúc** — COMPLETE, FAIL hoặc ABORT, kèm output dataset và facet như schema.",
          why: "Ba trạng thái này là terminal: gửi rồi thì run đó không còn event nào. Job streaming chạy không dừng nên phát event định kỳ; START và COMPLETE chỉ xuất hiện khi job khởi động lại (https://openlineage.io/docs/spec/run-cycle).",
        },
        {
          t: "**Backend ghép đồ thị** — job nối với nhau qua dataset chung: output của job này là input của job kia.",
          why: "Marquez, bản cài đặt tham chiếu của OpenLineage, nhận event qua `POST /api/v1/lineage` và trả đồ thị qua `GET /api/v1/lineage?nodeId=...`. `depth` mặc định 20 (https://github.com/MarquezProject/marquez/blob/main/spec/openapi.yml).",
        },
      ],
    },
    {
      title: "Đánh giá tác động trước khi đổi schema",
      intro: "Bốn bước trả lời câu hỏi đổi cột này thì hỏng những gì.",
      flow: true,
      points: [
        {
          t: "**Chọn node** — dataset hoặc cột sắp đổi, viết theo đúng namespace và name.",
          why: "Marquez đặt node cột là `datasetField:<namespace>:<dataset>:<field>`, node dataset là `dataset:<namespace>:<dataset>` (https://github.com/MarquezProject/marquez/blob/main/spec/openapi.yml).",
        },
        {
          t: "**Đi xuôi đồ thị** — liệt kê mọi job và dataset downstream tới hết độ sâu.",
          why: "Marquez có `GET /api/v1/column-lineage` với `withDownstream=true` để lấy cả phía downstream của một cột (https://github.com/MarquezProject/marquez/blob/main/spec/openapi.yml). Lineage mức bảng chỉ cho biết bảng phụ thuộc; mức cột cho biết cột nào sinh ra cột nào.",
        },
        {
          t: "**Phân loại phụ thuộc** — DIRECT thì giá trị đổi theo; INDIRECT thì chỉ dùng để join, lọc, sắp.",
          why: "Facet `columnLineage` ghi `type` DIRECT với subtype IDENTITY, TRANSFORMATION, AGGREGATION; INDIRECT với JOIN, GROUP_BY, FILTER, SORT, WINDOW, CONDITIONAL. Trường `masking` báo giá trị đã bị che, như hash (https://openlineage.io/docs/spec/facets/dataset-facets/column_lineage_facet).",
        },
        {
          t: "**Báo owner rồi đổi** — tra owner trong catalog, thống nhất lịch, đổi theo version.",
          why: "Catalog giữ owner, mô tả và lineage cạnh nhau nên danh sách downstream thành danh sách người cần báo. Đổi không tương thích ngược thì dùng version mới theo data contract. Xem Data Quality & Data Contract.",
        },
      ],
    },
    {
      title: "Mô hình của OpenLineage",
      table: {
        head: ["Thực thể", "Là gì", "Định danh"],
        rows: [
          {
            cells: ["Job", "Quá trình đọc hoặc ghi dataset: task Airflow, model dbt, một query.", "Namespace cộng name, ví dụ `{dag_id}.{task_id}`."],
            why: "Cron chạy script Python thực hiện `CREATE TABLE x AS SELECT * FROM y` thì script là job (https://openlineage.io/docs/spec/object-model). Namespace của job thường đặt trong config của client; name duy nhất trong namespace (https://openlineage.io/docs/spec/naming).",
          },
          {
            cells: ["Run", "Một lần chạy của job tại một thời điểm.", "`runId` là UUID do client sinh, nên dùng UUIDv7."],
            why: "Client giữ cùng `runId` cho mọi event của một run. Facet `nominalTime` ghi giờ lịch dự kiến; facet `parent` nối run của task với run của DAG cha (https://openlineage.io/docs/spec/object-model).",
          },
          {
            cells: ["Dataset", "Bảng trong database, object trong bucket, hoặc thư mục.", "Namespace theo vị trí vật lý cộng name."],
            why: "Namespace và name gộp lại phải đủ để định danh dataset trong cả hệ sinh thái dữ liệu (https://openlineage.io/docs/spec/object-model). Spec cảnh báo với Snowflake: đổi định dạng account giữa chừng thì node lineage cũ và mới không nối được (https://openlineage.io/docs/spec/naming).",
          },
          {
            cells: ["Facet", "Mẩu metadata gắn vào job, run hoặc dataset.", "Tên facet như `schema`, `sql`, `columnLineage`."],
            why: "Spec viết bằng OpenAPI và cho thêm facet tự định nghĩa (https://openlineage.io/docs/). Metadata ít đổi như schema nằm ở dataset facet; số liệu đổi mỗi run nằm ở input facet hoặc output facet (https://openlineage.io/docs/spec/object-model).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: tìm downstream từ event (Python 3)",
      code: {
        lang: "python",
        lines: [
          "from collections import defaultdict, deque",
          "",
          ["events = [", "Rút gọn từ RunEvent COMPLETE: chỉ giữ job, inputs, outputs."],
          "    {\"job\": \"etl.load_orders\", \"inputs\": [\"pg.public.orders\"], \"outputs\": [\"lake.raw.orders\"]},",
          "    {\"job\": \"dbt.stg_orders\", \"inputs\": [\"lake.raw.orders\"], \"outputs\": [\"wh.stg.orders\"]},",
          "    {\"job\": \"dbt.fct_revenue\", \"inputs\": [\"wh.stg.orders\", \"wh.stg.fx\"], \"outputs\": [\"wh.mart.revenue\"]},",
          "    {\"job\": \"ml.churn_features\", \"inputs\": [\"wh.stg.orders\"], \"outputs\": [\"wh.ml.churn\"]},",
          "    {\"job\": \"dbt.stg_fx\", \"inputs\": [\"api.fx\"], \"outputs\": [\"wh.stg.fx\"]},",
          "]",
          "",
          ["readers = defaultdict(list)", "dataset -> các job đọc nó."],
          "for e in events:",
          "    for d in e[\"inputs\"]:",
          "        readers[d].append(e)",
          "",
          "def downstream(dataset):",
          "    seen, jobs, q = {dataset}, [], deque([dataset])",
          "    while q:",
          "        for e in readers[q.popleft()]:",
          "            jobs.append(e[\"job\"])",
          "            for out in e[\"outputs\"]:",
          ["                if out not in seen:", "Đồ thị có thể có nhánh gặp lại nhau."],
          "                    seen.add(out)",
          "                    q.append(out)",
          "    return sorted(set(jobs)), sorted(seen - {dataset})",
          "",
          "jobs, datasets = downstream(\"pg.public.orders\")",
          ["print(jobs)", "['dbt.fct_revenue', 'dbt.stg_orders', 'etl.load_orders', 'ml.churn_features']"],
          ["print(datasets)", "['lake.raw.orders', 'wh.mart.revenue', 'wh.ml.churn', 'wh.stg.orders']"],
          ["assert \"dbt.stg_fx\" not in downstream(\"pg.public.orders\")[0]", "Nhánh tỉ giá không phụ thuộc bảng orders."],
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Tên dataset phải thống nhất** giữa mọi công cụ; lệch một ký tự là đồ thị đứt.",
          why: "Backend nối job qua dataset trùng namespace và name. Spec có bảng quy tắc đặt tên cho từng loại kho, như Athena, Glue, Snowflake, để các integration sinh cùng một tên (https://openlineage.io/docs/spec/naming).",
        },
        {
          t: "**Runtime lineage chỉ thấy job đã chạy**; design lineage khai báo trước khi chạy.",
          why: "RunEvent phát lúc chạy. JobEvent và DatasetEvent mô tả metadata lúc thiết kế, như input và output đã khai hay schema, và không gắn với run nào (https://openlineage.io/docs/spec/object-model). Job chạy mỗi tháng một lần chỉ hiện trong runtime lineage sau lần chạy đầu.",
        },
        {
          t: "**Catalog** là chỗ tìm dataset: schema, owner, mô tả, lineage và tag ở cùng một nơi.",
          why: "DataHub nêu discovery, governance và column-level lineage là các tính năng chính (https://github.com/datahub-project/datahub). OpenMetadata dùng lineage để truy vết và phân tích tác động (https://docs.open-metadata.org/latest/how-to-guides/data-lineage).",
        },
        {
          t: "**Data mesh** biến catalog thành sổ đăng ký data product: mỗi product tự công bố metadata và có địa chỉ cố định.",
          why: "Data product là tập dữ liệu do team nghiệp vụ sở hữu và phục vụ như một sản phẩm. Data mesh đòi nó dễ tìm qua registry và có địa chỉ duy nhất theo quy ước chung (https://martinfowler.com/articles/data-monolith-to-mesh.html). Catalog kiểu cũ thường do team trung tâm ghi lại sau khi dữ liệu đã sinh ra; ở đây chính code của product trả schema, chỉ số quan sát và metadata qua API (https://martinfowler.com/articles/data-mesh-principles.html). Mục đăng ký nêu owner, nguồn gốc, lineage và dữ liệu mẫu để người dùng tự đánh giá. Địa chỉ phải giữ nguyên khi schema, partition hay định dạng phục vụ thay đổi, vì consumer truy cập bằng code.",
        },
        {
          t: "**Không nhầm với lineage của Spark** hay service catalog: cùng tên, khác việc.",
          why: "Lineage trong Spark là chuỗi transformation để tính lại partition bị mất, nằm trong một job. Xem MapReduce & Spark. Service catalog ghi owner và API của service, không phải của dataset. Xem Service Catalog & Golden Path.",
        },
      ],
    },
  ],
  tips: [
    "Hỏi \"đổi cột thì hỏng gì\": trả lời bằng lineage mức cột đi downstream, rồi tra owner trong catalog.",
  ],
  cards: [
    ["Ba thực thể chính của OpenLineage?", "Job (quá trình), Run (một lần chạy, có `runId`), Dataset (bảng, object, thư mục); facet gắn thêm metadata."],
    ["Vì sao đổi quy tắc đặt tên dataset làm hỏng lineage?", "Backend nối job qua dataset trùng namespace và name; tên mới tạo node mới không nối với node cũ."],
    ["INDIRECT trong column lineage nghĩa là gì?", "Cột input không sinh ra giá trị output nhưng ảnh hưởng nó: dùng để join, lọc, group by, sắp."],
  ],
});
