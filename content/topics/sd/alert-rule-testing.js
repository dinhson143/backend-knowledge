BK.topic({
  id: "alert-rule-testing",
  track: "sd",
  section: "sd-core",
  title: "Test alert và recording rule như code",
  goal: "Viết unit test cho rule bằng promtool, kiểm routing Alertmanager và chặn rule hỏng ở CI",
  needs: ["prometheus-at-scale", "slo-alerting"],
  tldr: {
    t: "Rule alert là code: viết **unit test** bằng `promtool test rules` trên series giả, kiểm cả lúc **phải bắn** lẫn lúc **phải im**. CI chạy test, lint và kiểm routing trước khi merge.",
    why: "`promtool check rules` chỉ bắt cú pháp: xem Scale Prometheus: remote write và HA. Unit test chạy rule trên dữ liệu dựng sẵn rồi so alert và giá trị với kỳ vọng (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/). Alert sai im lặng không ai thấy cho tới khi có sự cố.",
  },
  story: {
    problem: "Một PR đổi label của recording rule, alert phía sau thành biểu thức rỗng và im lặng ba tháng.",
    idea: "Dựng series giả, khẳng định alert nào bắn ở phút nào, rồi chạy cùng lint và kiểm routing trong mỗi PR.",
    tradeoff: "Test chỉ chứng minh logic trên dữ liệu giả; metric thật đổi tên ở nguồn thì cần kiểm với Prometheus đang chạy.",
  },
  diagrams: [
    {
      src: "content/svg/alert-rule-testing-ci.svg",
      caption: "Bốn lớp kiểm rule trong CI: lint, unit test, kiểm routing và hỏi Prometheus thật; mỗi lớp bắt một loại lỗi riêng.",
      source: "https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/",
    },
  ],
  sections: [
    {
      title: "Bốn lớp kiểm rule",
      table: {
        head: ["Lớp", "Công cụ", "Bắt được"],
        rows: [
          {
            cells: ["Cú pháp", "`promtool check rules --lint-fatal`", "YAML hay PromQL sai, rule trùng lặp."],
            why: "`--lint` mặc định `duplicate-rules`; `--lint-fatal` làm lỗi lint thoát mã 3 để CI dừng (https://prometheus.io/docs/prometheus/latest/command-line/promtool/).",
          },
          {
            cells: ["Logic", "`promtool test rules`", "Alert bắn sai lúc, sai label, annotation render sai."],
            why: "Test khai series đầu vào, thời điểm đánh giá và alert kỳ vọng kèm label, annotation (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/). `--run` chỉ chạy test group khớp regex, `--diff` in khác biệt giữa kỳ vọng và kết quả (https://prometheus.io/docs/prometheus/latest/command-line/promtool/).",
          },
          {
            cells: ["Routing", "`amtool config routes test --verify.receivers`", "Alert đúng mà tới nhầm receiver."],
            why: "amtool nhận bộ label của một alert, in các receiver khớp; có `--verify.receivers` thì lệch là thoát mã 1 (https://github.com/prometheus/alertmanager).",
          },
          {
            cells: ["Series thật", "pint chạy với Prometheus thật", "Rule dùng series đã đổi tên hoặc không còn."],
            why: "pint là linter cho rule Prometheus; phần lớn check cần một Prometheus đang chạy. `pint ci` chỉ kiểm rule đổi trên nhánh so với nhánh cha và thoát mã 1 khi có lỗi mức `Bug` trở lên (https://cloudflare.github.io/pint/).",
          },
        ],
      },
    },
    {
      title: "File test gồm gì",
      table: {
        head: ["Trường hoặc ký hiệu", "Nghĩa"],
        rows: [
          {
            cells: ["`rule_files`, `evaluation_interval`", "File rule cần nạp và chu kỳ đánh giá, mặc định `1m`."],
            why: "Chỉ file test được truyền cho lệnh; file rule nạp qua `rule_files`, hỗ trợ glob (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/).",
          },
          {
            cells: ["`input_series` với `a+bxn`", "Giá trị bắt đầu `a`, thêm `n` mẫu, mỗi mẫu tăng `b`."],
            why: "`-2+4x3` cho `-2 2 6 10`; `axn` là `a+0xn`; `_` là một lần scrape thiếu mẫu, `stale` là stale marker (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/).",
          },
          {
            cells: ["`alert_rule_test`", "Ở `eval_time`, alert `alertname` phải bắn đúng danh sách `exp_alerts`."],
            why: "Mỗi alert kỳ vọng có `exp_labels` và `exp_annotations`. Nhiều rule dùng chung tên thì phải liệt kê hợp của mọi alert đang bắn với tên đó (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/).",
          },
          {
            cells: ["`exp_alerts: []`", "Khẳng định alert không bắn ở thời điểm đó."],
            why: "Đây là cách test nhánh im: lúc còn trong `for`, lúc lỗi dưới ngưỡng (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/).",
          },
          {
            cells: ["`promql_expr_test`", "Biểu thức PromQL ở `eval_time` phải trả đúng `exp_samples`."],
            why: "Dùng để test recording rule: truy vấn series đã ghi và so label, giá trị (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: rule cần test",
      code: {
        lang: "yaml",
        lines: [
          ["# rules.yml", "file rule thật, deploy lên Prometheus"],
          "groups:",
          "  - name: api",
          "    rules:",
          "      - record: job:http_errors:ratio_rate5m",
          "        expr: |",
          "          sum without (instance, code) (rate(http_requests_total{code=~\"5..\"}[5m]))",
          "          /",
          ["          sum without (instance, code) (rate(http_requests_total[5m]))", "bỏ cả `code` để hai vế khớp label"],
          "      - alert: HighErrorRatio",
          "        expr: job:http_errors:ratio_rate5m > 0.05",
          "        for: 5m",
          "        labels:",
          "          severity: page",
          "        annotations:",
          "          summary: \"{{ $labels.job }} lỗi {{ $value | humanizePercentage }}\"",
        ],
      },
    },
    {
      title: "Ví dụ: file test",
      code: {
        lang: "yaml",
        lines: [
          ["# rules_test.yml", "chạy: promtool test rules rules_test.yml"],
          "rule_files:",
          "  - rules.yml",
          "evaluation_interval: 1m",
          "tests:",
          "  - interval: 1m",
          "    input_series:",
          ["      - series: 'http_requests_total{job=\"api\", instance=\"a\", code=\"200\"}'", "45 request/phút"],
          "        values: '0+45x20'",
          ["      - series: 'http_requests_total{job=\"api\", instance=\"a\", code=\"500\"}'", "15 lỗi/phút, tỉ lệ 25%"],
          "        values: '0+15x20'",
          "    promql_expr_test:",
          "      - expr: job:http_errors:ratio_rate5m",
          "        eval_time: 10m",
          "        exp_samples:",
          "          - labels: 'job:http_errors:ratio_rate5m{job=\"api\"}'",
          "            value: 0.25",
          "    alert_rule_test:",
          ["      - eval_time: 4m", "còn pending trong `for: 5m`"],
          "        alertname: HighErrorRatio",
          "        exp_alerts: []",
          ["      - eval_time: 15m", "đã firing"],
          "        alertname: HighErrorRatio",
          "        exp_alerts:",
          "          - exp_labels:",
          "              severity: page",
          "              job: api",
          "            exp_annotations:",
          "              summary: \"api lỗi 25%\"",
        ],
      },
    },
    {
      title: "Đưa vào CI",
      intro: "Mỗi PR sửa rule chạy các bước từ rẻ tới đắt; bước nào lỗi thì dừng.",
      flow: true,
      points: [
        {
          t: "**Kiểm cú pháp và lint** — `promtool check rules --lint-fatal` trên mọi file rule.",
          why: "Bước này chạy trong vài giây và chặn file không nạp được, vì Prometheus kiểm rule nghiêm theo mặc định (https://prometheus.io/docs/prometheus/latest/command-line/promtool/).",
        },
        {
          t: "**Chạy unit test** — `promtool test rules` trên các file `*_test.yml`.",
          why: "Lệnh nhận nhiều file test một lúc (https://prometheus.io/docs/prometheus/latest/configuration/unit_testing_rules/). Quy ước gợi ý: mỗi alert mới phải có ít nhất một case bắn và một case im.",
        },
        {
          t: "**Kiểm routing** — `amtool config routes test` cho bộ label của alert quan trọng.",
          why: "Đổi cây route của Alertmanager có thể đẩy alert page sang kênh không ai trực; `--verify.receivers` biến việc này thành bước pass hoặc fail (https://github.com/prometheus/alertmanager).",
        },
        {
          t: "**Kiểm với Prometheus thật** — `pint ci` xem series trong rule còn tồn tại.",
          why: "Unit test dùng series tự khai nên vẫn xanh khi exporter đổi tên metric. Check `promql/series` của pint truy vấn Prometheus và báo selector không còn trả series; `pint ci` chặn PR vì lỗi này (https://cloudflare.github.io/pint/checks/promql/series.html). `pint watch` kiểm định kỳ sau khi deploy (https://cloudflare.github.io/pint/).",
        },
      ],
    },
    {
      title: "Bẫy khi viết test",
      points: [
        {
          t: "**Pending không phải firing** — `eval_time` phải qua hết `for` thì alert mới vào `exp_alerts`.",
          why: "Alert có `for` ở trạng thái pending cho tới khi điều kiện giữ đủ lâu; không có `for` thì active ngay lần đánh giá đầu (https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/).",
        },
        {
          t: "**Tính cả `keep_firing_for`** khi test thời điểm alert phải tắt.",
          why: "Clause này giữ alert firing thêm một khoảng sau lần cuối điều kiện đúng, để chống flapping (https://prometheus.io/docs/prometheus/latest/configuration/alerting_rules/). Test tắt quá sớm sẽ thấy alert vẫn bắn.",
        },
        {
          t: "**Hai vế tỉ lệ cùng label** — gộp tử và mẫu theo cùng bộ label trước khi chia.",
          why: "Phép chia ghép series theo label giống nhau. Hai vế cùng giữ `code` thì series `code=\"500\"` chỉ ghép với chính nó và tỉ lệ luôn ra 1. Chỉ tử số giữ `code` thì không series nào khớp và kết quả rỗng; `promql_expr_test` bắt được cả hai lỗi.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi sao biết alert còn đúng: unit test trên series giả có case bắn, case im, thêm routing test và lint ở CI.",
    "Nhắc giới hạn của unit test: metric đổi tên ở nguồn thì cần kiểm với Prometheus thật.",
  ],
  cards: [
    [
      "`exp_alerts: []` khẳng định điều gì?",
      "Ở `eval_time` đó không có alert nào với tên đã cho đang firing; dùng để test nhánh im như lúc còn trong `for`.",
    ],
    [
      "Vì sao unit test rule xanh mà alert thật vẫn có thể im?",
      "Test dùng series tự khai; exporter đổi tên metric thì biểu thức thật trả rỗng. Cần kiểm với Prometheus đang chạy, như pint.",
    ],
    [
      "`amtool config routes test --verify.receivers` bắt lỗi gì?",
      "Alert có bộ label cho trước được route tới receiver khác kỳ vọng; lệch thì lệnh thoát mã 1 và CI dừng.",
    ],
  ],
});
