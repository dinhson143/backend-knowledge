BK.topic({
  id: "semantic-metrics-layer",
  track: "sd",
  section: "sd-tech",
  title: "Semantic layer: một định nghĩa metric",
  goal: "Định nghĩa metric một lần để mọi dashboard và API trả cùng một con số",
  needs: ["olap-columnar", "data-quality-contracts"],
  tldr: {
    t: "**Semantic layer** (còn gọi metrics layer) giữ định nghĩa metric ở một chỗ có version. Client hỏi \"metric nào, cắt theo chiều nào\"; lớp này **sinh SQL** rồi đẩy xuống warehouse chạy.",
    why: "Dữ liệu đúng chưa đủ: hai người viết hai câu SQL khác nhau trên cùng bảng vẫn ra hai con số. dbt mô tả lợi ích chính là đưa định nghĩa metric ra khỏi tầng BI về tầng modeling, nên đổi định nghĩa một lần thì mọi nơi gọi metric đó đều đổi theo (https://docs.getdbt.com/docs/use-dbt-semantic-layer/dbt-sl).",
  },
  story: {
    problem: "Dashboard Tài chính và Growth cùng ghi \"doanh thu tháng\" nhưng lệch nhau, vì một bên trừ đơn hoàn còn bên kia không.",
    idea: "Viết công thức metric một lần trong file có review; dashboard, notebook và API gọi metric theo tên.",
    tradeoff: "Thêm một lớp phải vận hành; metric mới phải qua review, và câu hỏi nằm ngoài mô hình vẫn cần SQL viết tay.",
  },
  diagrams: [
    {
      src: "content/svg/semantic-metrics-layer-flow.svg",
      caption: "Một request metric đi qua semantic layer: định nghĩa trong Git, client hỏi theo tên, lớp này chọn đường join, sinh SQL đẩy xuống warehouse, dùng cache rồi trả cùng một con số cho mọi client.",
      source: "https://docs.getdbt.com/docs/build/about-metricflow",
    },
  ],
  sections: [
    {
      title: "Một request metric đi qua semantic layer",
      intro: "Sáu bước từ lúc khai báo metric tới lúc dashboard nhận số. Ví dụ dùng dbt Semantic Layer với engine MetricFlow.",
      flow: true,
      points: [
        {
          t: "**Khai báo semantic model** — gắn entity, dimension và metric vào model dbt bằng YAML trong Git.",
          why: "Entity là khoá join (`order_id` primary, `customer_id` foreign); dimension là chiều để cắt số như ngày, quốc gia; metric là công thức tổng hợp như `sum(order_total)`. MetricFlow dùng các khai báo này dựng một semantic graph nối các bảng theo quan hệ dữ liệu, khác DAG của dbt vốn nối theo phụ thuộc giữa các bước (https://docs.getdbt.com/docs/build/about-metricflow).",
        },
        {
          t: "**Client hỏi theo tên** — gửi metric, chiều group by và filter, không gửi SQL.",
          why: "Ví dụ `dbt sl query --metrics average_purchase_price --group-by metric_time,user_id__type` (https://docs.getdbt.com/docs/build/join-logic). BI tool, notebook hay app gọi qua JDBC API, GraphQL API hoặc Python SDK (https://docs.getdbt.com/docs/dbt-cloud-apis/sl-api-overview). Client không biết bảng nào chứa cột nào, nên không thể tự viết sai công thức.",
        },
        {
          t: "**Chọn đường join** — engine nối các bảng qua entity và từ chối join làm nhân dòng.",
          why: "Fan-out là khi một dòng bảng này khớp nhiều dòng bảng kia, làm `sum` bị cộng lặp. MetricFlow cho join foreign → primary (left join) nhưng cấm primary → foreign và foreign → foreign; đường join tối đa hai bước nhảy (https://docs.getdbt.com/docs/build/join-logic). Viết SQL tay thì không có ai chặn lỗi này.",
        },
        {
          t: "**Sinh SQL, đẩy xuống warehouse** — câu SQL chạy trên warehouse, semantic layer không tự giữ dữ liệu.",
          why: "Cách này gọi là query pushdown: phần tính nặng nằm ở warehouse cột (xem OLAP, Column Store & Warehouse). Looker làm tương tự: SQL generator dịch query của người dùng từ mô hình LookML thành SQL rồi database chạy (https://docs.cloud.google.com/looker/docs/what-is-lookml).",
        },
        {
          t: "**Dùng cache** — request trùng dùng cache của warehouse; query quan trọng được tính trước thành bảng.",
          why: "Cùng request thì MetricFlow sinh cùng SQL, nên trúng result cache của warehouse; trên Snowflake cache này giữ 24 giờ cho mỗi user. Declarative caching dựng bảng từ saved query trong schema `dbt_sl_cache` và tự huỷ khi model upstream có dữ liệu mới hơn bảng cache (https://docs.getdbt.com/docs/use-dbt-semantic-layer/sl-cache).",
        },
        {
          t: "**Mọi client nhận cùng con số** — đổi định nghĩa một lần thì mọi nơi gọi metric đổi theo.",
          why: "Vì mọi client đi qua cùng một định nghĩa và cùng logic sinh SQL. Ngược lại, công thức chép vào từng dashboard sẽ trôi dần: sửa chỗ này, quên chỗ kia (https://docs.getdbt.com/docs/use-dbt-semantic-layer/dbt-sl).",
        },
      ],
    },
    {
      title: "Năm loại metric trong MetricFlow",
      table: {
        head: ["Loại", "Tính gì", "Ví dụ"],
        rows: [
          {
            cells: ["Simple", "Tổng hợp một biểu thức cột trong một semantic model.", "`sum(order_total)`, `count_distinct(user_id)`."],
            why: "Simple là viên gạch: các loại còn lại ghép từ simple metric (https://docs.getdbt.com/docs/build/about-metricflow).",
          },
          {
            cells: ["Ratio", "Chia hai metric, mỗi metric tính riêng rồi mới chia.", "Doanh thu trên mỗi khách hàng."],
            why: "Khi tử và mẫu nằm ở hai semantic model, MetricFlow tính mỗi bên trong một subquery, join theo dimension chung rồi chia, có `nullif` chặn chia cho 0. Tử hoặc mẫu được gắn `filter` riêng (https://docs.getdbt.com/docs/build/ratio).",
          },
          {
            cells: ["Cumulative", "Cộng dồn một metric trong một cửa sổ thời gian.", "Người dùng hoạt động 7 ngày gần nhất."],
            why: "Cửa sổ tính trên trục `metric_time`; dimension thời gian có thể gộp từ ngày lên tuần, tháng (https://docs.getdbt.com/docs/build/about-metricflow).",
          },
          {
            cells: ["Derived", "Biểu thức tính trên các metric khác.", "Lợi nhuận = doanh thu trừ chi phí."],
            why: "Derived cho phép tái dùng metric đã duyệt thay vì viết lại công thức con (https://docs.getdbt.com/docs/build/about-metricflow).",
          },
          {
            cells: ["Conversion", "Đếm entity có event gốc rồi có event chuyển đổi trong một khoảng.", "Tỉ lệ đăng ký rồi mua trong 7 ngày."],
            why: "Loại này cần biết hai event thuộc cùng entity và khoảng thời gian giữa chúng, nên khó viết đúng bằng SQL tay (https://docs.getdbt.com/docs/build/about-metricflow).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: khai báo metric (dbt YAML)",
      code: {
        lang: "yaml",
        lines: [
          ["models:", "Rút gọn từ ví dụ Revenue trong docs MetricFlow (dbt v1.12+)."],
          "  - name: orders",
          "    semantic_model:",
          "      enabled: true",
          "      agg_time_dimension: metric_time",
          "      columns:",
          "        - name: order_id",
          ["          entity: { type: primary, name: order_id }", "Khoá chính: mỗi dòng một đơn."],
          "        - name: customer_id",
          ["          entity: { type: foreign, name: customer }", "Khoá join sang bảng customers."],
          "        - name: ordered_at",
          "          granularity: day",
          "          dimension: { type: time }",
          "        - name: order_total",
          "          metrics:",
          "            - name: order_total",
          "              type: simple",
          ["              agg: sum", "Công thức nằm ở đây, không nằm trong dashboard."],
          "              expr: order_total",
        ],
      },
    },
    {
      title: "Đặt định nghĩa metric ở đâu",
      table: {
        head: ["Cách", "Được", "Mất", "Chọn khi"],
        rows: [
          {
            cells: ["SQL trong từng dashboard", "Nhanh, không cần thêm hệ thống.", "Công thức chép nhiều nơi, số lệch dần.", "Một team, vài dashboard, metric ít đổi."],
            why: "Công thức chỉ nằm trong đầu người viết và trong từng file báo cáo. Khi người viết rời team, không ai biết vì sao hai con số khác nhau.",
          },
          {
            cells: ["Bảng tổng hợp sẵn (mart)", "Đọc nhanh, BI nào cũng dùng được.", "Mỗi tổ hợp chiều cần một bảng.", "Chiều phân tích cố định, ít đổi."],
            why: "Bảng `revenue_by_month_country` không trả lời được \"theo kênh bán\" nếu lúc build không có chiều đó; thêm chiều là thêm bảng hoặc thêm cột, số bảng tăng theo tổ hợp.",
          },
          {
            cells: ["Semantic layer", "Một định nghĩa, cắt theo chiều tuỳ ý lúc hỏi.", "Thêm lớp vận hành, hỏi ngoài mô hình phải viết SQL.", "Nhiều tool, nhiều team cùng đọc một metric."],
            why: "SQL được sinh lúc hỏi nên không cần build trước mọi tổ hợp chiều. Đổi lại, mọi metric phải được mô hình hoá trước; dbt Semantic Layer và LookML đều theo nguyên tắc DRY (https://docs.cloud.google.com/looker/docs/what-is-lookml).",
          },
        ],
      },
    },
    {
      title: "Cần nhớ",
      points: [
        {
          t: "**Định nghĩa khác công thức**: \"khách hàng là ai\" phải thống nhất trước khi tính \"tỉ lệ khách rời bỏ\".",
          why: "Định nghĩa dữ liệu là nghĩa của một khái niệm trong cả công ty; công thức metric dựa trên định nghĩa đó. Nếu chỉ thống nhất công thức mà mỗi team hiểu \"khách hàng\" khác nhau thì số vẫn lệch. Ghi cả hai vào catalog và semantic layer thay vì để trong đầu người cũ.",
        },
        {
          t: "**Không lấy trung bình tỉ lệ**: tính tử và mẫu ở mức tổng rồi mới chia.",
          why: "Ví dụ minh hoạ: lấy trung bình cộng tỉ lệ chuyển đổi của 30 ngày thì ngày chỉ có 10 lượt truy cập cũng nặng ngang ngày có 10.000 lượt. Con số tháng vì thế bị kéo lệch. Trong SQL mẫu của docs, ratio metric gom tử và mẫu riêng theo chiều được hỏi (ví dụ `metric_time`) rồi mới chia (https://docs.getdbt.com/docs/build/ratio). Suy ra từ cách tính đó: hỏi theo tháng thì tử và mẫu được cộng cả tháng rồi chia, không phải lấy trung bình các tỉ lệ ngày.",
        },
        {
          t: "**Không sửa dữ liệu hỏng**: semantic layer chỉ bảo đảm mọi nơi tính giống nhau.",
          why: "Bảng nguồn thiếu partition thì mọi dashboard cùng sai giống nhau. Vẫn cần check freshness, volume và contract ở pipeline (xem Data Quality & Data Contract).",
        },
        {
          t: "**Đổi định nghĩa metric là breaking change** cho mọi dashboard đang dùng nó.",
          why: "Lợi ích \"đổi một chỗ, đổi mọi nơi\" cũng là rủi ro: số lịch sử trên báo cáo đã gửi sẽ khác. Cách làm hay gặp trong vận hành (kinh nghiệm thực tế, không phải quy định của dbt): đưa thay đổi qua review, ghi changelog, hoặc tạo metric tên mới thay vì sửa ngầm metric cũ.",
        },
        {
          t: "**Cache bỏ qua phân quyền**: kiểm lại row-level security khi bật cache.",
          why: "dbt ghi rõ dữ liệu lấy từ bảng cache không mang security context của bảng gốc lúc truy vấn. Bảng cache được tạo bằng credential deploy, nên phải cấp quyền đọc schema cache có chủ đích (https://docs.getdbt.com/docs/use-dbt-semantic-layer/sl-cache).",
        },
        {
          t: "**Không cần khi** chỉ có một BI tool, một team và vài metric ổn định.",
          why: "Mô hình nội bộ của chính BI tool đã đủ làm một nguồn định nghĩa. Semantic layer đáng tiền vận hành khi cùng metric được đọc từ nhiều tool: dashboard, notebook, app nội bộ, AI agent qua MCP server (https://docs.getdbt.com/docs/use-dbt-semantic-layer/dbt-sl).",
        },
      ],
    },
  ],
  tips: [
    "Gặp \"hai dashboard ra hai số\", đề xuất semantic layer kèm review metric; nói rõ nó không thay check chất lượng dữ liệu.",
    "Nhắc fan-out: join bảng đơn với bảng dòng hàng rồi `sum` tiền đơn sẽ cộng lặp; semantic layer chặn join kiểu này.",
  ],
  cards: [
    ["Semantic layer có lưu dữ liệu không?", "Không. Nó giữ định nghĩa, sinh SQL và đẩy xuống warehouse chạy; chỉ bảng cache tuỳ chọn nằm trong warehouse."],
    ["Fan-out join là gì và MetricFlow chặn thế nào?", "Một dòng khớp nhiều dòng nên `sum` bị cộng lặp. MetricFlow chỉ cho join tới entity primary hoặc unique, cấm join tới entity foreign."],
    ["Khi nào bảng tổng hợp sẵn tốt hơn semantic layer?", "Khi chiều phân tích cố định, ít tool đọc, và cần một bảng đơn giản mà BI nào cũng dùng được."],
  ],
});
