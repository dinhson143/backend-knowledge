BK.topic({
  id: "alertmanager-routing",
  track: "sd",
  section: "sd-core",
  title: "Alertmanager: route, gom và leo thang",
  goal: "Định tuyến alert tới đúng người trực, gom nhóm và leo thang khi không ai nhận",
  needs: ["slo-alerting", "oncall-toil"],
  tldr: {
    t: "Alertmanager chọn người nhận bằng **cây route**, **gom nhóm** alert thành ít thông báo và chống gửi trùng giữa các instance. Leo thang khi không ai ack là việc của **công cụ trực**.",
    why: "Alertmanager nhận alert từ Prometheus, lo dedup, gom nhóm và route tới receiver (https://prometheus.io/docs/alerting/latest/alertmanager/). Nó không có khái niệm ack: không biết người trực đã nhận hay chưa, nên chuỗi primary, secondary, trưởng nhóm phải nằm ở công cụ như PagerDuty (https://docs.pagerduty.com/incident-management/schedules/escalation-policies). Ngưỡng alert và định nghĩa silence, inhibit: xem SLO & Alerting thực chiến.",
  },
  story: {
    problem: "Một switch hỏng làm 300 alert cùng bắn vào một kênh chung; ba người nhận page trùng và không ai biết ai đang xử lý.",
    idea: "Route theo label tới đúng đội, gom alert cùng sự cố thành một thông báo, để công cụ trực gọi người kế.",
    tradeoff: "Cây route hay `group_by` sai thì alert hoặc im lặng hoặc ồn; cluster HA chấp nhận gửi trùng khi mạng chia cắt.",
  },
  diagrams: [
    {
      src: "content/svg/alertmanager-routing-pipeline.svg",
      caption: "Bảy bước của một alert: gửi tới mọi instance, đi cây route, gom nhóm, lọc, chờ theo vị trí peer để dedup, gửi receiver, rồi PagerDuty leo thang khi không ai ack.",
      source: "https://prometheus.io/docs/alerting/latest/high_availability/",
    },
  ],
  sections: [
    {
      title: "Một alert đi qua Alertmanager",
      intro: "Sáu bước từ lúc Prometheus gửi alert tới lúc thông báo rời Alertmanager. Mỗi instance trong cluster chạy đủ sáu bước.",
      flow: true,
      points: [
        {
          t: "**Gửi tới mọi instance** — Prometheus khai đủ địa chỉ các Alertmanager và gửi mỗi alert tới tất cả.",
          why: "Tài liệu dặn không đặt load balancer giữa Prometheus và Alertmanager, vì cơ chế HA giả định mọi instance đều thấy mọi alert (https://prometheus.io/docs/alerting/latest/alertmanager/). Qua load balancer thì alert chỉ tới một instance; instance đó chết là alert mất, dù hai instance kia còn sống.",
        },
        {
          t: "**Đi cây route** — alert vào route gốc rồi xuống child đầu tiên khớp `matchers`; route dừng cuối cùng quyết định receiver.",
          why: "Route gốc phải khớp mọi alert. Mặc định `continue: false` nên alert dừng ở child khớp đầu; `continue: true` cho nó thử tiếp các route cùng cấp. Không child nào khớp thì alert xử lý theo cấu hình của node hiện tại (https://prometheus.io/docs/alerting/latest/configuration/). Receiver là một đích gửi có tên: PagerDuty, Slack, email, webhook.",
        },
        {
          t: "**Gom nhóm** — alert có cùng giá trị các label trong `group_by` vào một nhóm; nhóm mới chờ `group_wait` rồi gửi một thông báo.",
          why: "`group_wait` mặc định 30s để alert cùng sự cố kịp tới và đi chung. Sau đó `group_interval` (mặc định 5m) là nhịp kiểm tra nhóm: có alert mới thì gửi bản cập nhật. `group_by: ['...']` gom theo mọi label, tức là tắt gom nhóm (https://prometheus.io/docs/alerting/latest/configuration/).",
        },
        {
          t: "**Lọc bớt** — bỏ alert đang bị inhibit, nằm ngoài khung giờ của route, hoặc khớp một silence đang hiệu lực.",
          why: "Trong notifier, thứ tự là: chờ gossip ổn định, lọc inhibit, lọc time interval, lọc silence (https://prometheus.io/docs/alerting/latest/high_availability/). Silence được chép sang mọi peer, nên tạo silence ở một instance là tắt tiếng cả cluster.",
        },
        {
          t: "**Chờ theo vị trí, rồi dedup** — instance thứ n chờ n × 15s, rồi bỏ qua nếu notification log cho thấy peer khác đã gửi.",
          why: "Vị trí lấy từ tên peer xếp theo bảng chữ cái; 15s là mặc định của `--cluster.peer-timeout`. Notification log ghi thông báo nào đã gửi và được gossip sang mọi peer, nên peer đứng sau thường thấy bản ghi và im. Peer đứng đầu chết thì peer kế lên vị trí 0 và gửi (https://prometheus.io/docs/alerting/latest/high_availability/).",
        },
        {
          t: "**Gửi và nhắc lại** — gửi tới receiver, retry lỗi tạm thời, ghi log; nhóm còn firing thì gửi lại sau `repeat_interval`.",
          why: "`repeat_interval` mặc định 4h và chỉ được kiểm sau mỗi `group_interval`, nên đặt nó là bội của `group_interval`; không thì bị làm tròn lên bội kế tiếp (https://prometheus.io/docs/alerting/latest/configuration/). Đây là cách nhắc duy nhất của Alertmanager, và nó luôn gọi lại cùng receiver.",
        },
      ],
    },
    {
      title: "Các trường của một route",
      intro: "Mỗi route là một node của cây. Phần lớn trường không khai thì lấy từ route cha.",
      table: {
        head: ["Trường", "Làm gì", "Mặc định, kế thừa"],
        rows: [
          {
            cells: ["`matchers`", "Điều kiện trên label; alert phải thoả hết mới vào route.", "Route gốc phải khớp mọi alert."],
            why: "Mỗi matcher so một label bằng `=`, `!=`, `=~` hoặc `!~`, ví dụ `service=~\"mysql|cassandra\"`. Bốn toán tử mang cùng nghĩa như trong selector của PromQL (https://prometheus.io/docs/alerting/latest/configuration/).",
          },
          {
            cells: ["`receiver`", "Đích nhận thông báo cho alert dừng ở route này.", "Không khai thì lấy receiver của route cha."],
          },
          {
            cells: ["`group_by`", "Danh sách label dùng để gom alert thành nhóm.", "Không khai thì lấy của route cha."],
            why: "Gom theo `alertname, cluster` thì một cluster sập ra một thông báo; thêm `instance` thì mỗi máy một thông báo.",
          },
          {
            cells: ["`group_wait`, `group_interval`, `repeat_interval`", "Lúc gửi lần đầu, lúc gửi cập nhật và lúc gửi lại.", "30s, 5m, 4h; không khai thì lấy của cha."],
          },
          {
            cells: ["`continue`", "Cho alert thử tiếp các route cùng cấp sau khi đã khớp.", "Mặc định `false`: dừng ở route khớp đầu."],
          },
          {
            cells: ["`mute_time_intervals`, `active_time_intervals`", "Tắt route, hoặc chỉ bật route, trong khung giờ đã đặt tên.", "Không kế thừa từ route cha."],
            why: "Khung giờ khai ở `time_intervals` cấp cao nhất. Vì không kế thừa, route con cần khai lại nếu muốn cùng lịch (https://prometheus.io/docs/alerting/latest/configuration/).",
          },
        ],
      },
    },
    {
      title: "Ví dụ: cây route cho hai đội",
      intro: "Các trường `global.slack_api_url`, `route`, `inhibit_rules` và `receivers` theo đúng tên trong tài liệu cấu hình Alertmanager (https://prometheus.io/docs/alerting/latest/configuration/); tên receiver, label và URL là ví dụ minh hoạ.",
      code: {
        lang: "yaml",
        lines: [
          ["# alertmanager.yml", "kiểm bằng amtool trước khi deploy"],
          "global:",
          "  slack_api_url: 'https://hooks.slack.com/services/XXX'",
          "route:",
          ["  receiver: team-ticket", "alert không khớp child nào về đây"],
          "  group_by: [alertname, cluster]",
          "  group_wait: 30s",
          "  group_interval: 5m",
          ["  repeat_interval: 4h", "bội của group_interval"],
          "  routes:",
          "    - matchers:",
          "        - 'severity=\"page\"'",
          "      receiver: slack-audit",
          ["      continue: true", "ghi vào Slack rồi đi tiếp"],
          "    - matchers:",
          "        - 'severity=\"page\"'",
          ["        - 'team=\"db\"'", "route cụ thể đặt trước"],
          "      receiver: db-pagerduty",
          "    - matchers:",
          "        - 'severity=\"page\"'",
          "      receiver: app-pagerduty",
          "inhibit_rules:",
          "  - source_matchers:",
          "      - 'alertname=\"ClusterDown\"'",
          "    target_matchers:",
          "      - 'alertname=~\"HighLatency|HighErrorRate\"'",
          ["    equal: [cluster]", "chỉ tắt alert của cùng cluster"],
          "receivers:",
          "  - name: team-ticket",
          "    webhook_configs:",
          "      - url: 'http://ticket-bridge.internal/alert'",
          "  - name: slack-audit",
          "    slack_configs:",
          "      - channel: '#alerts'",
          ["        send_resolved: true", "Slack mặc định false"],
          "  - name: db-pagerduty",
          "    pagerduty_configs:",
          ["      - routing_key: '<khoá Events API v2 của service db>'", "escalation policy nằm ở PagerDuty"],
          "  - name: app-pagerduty",
          "    pagerduty_configs:",
          "      - routing_key: '<khoá Events API v2 của service app>'",
        ],
      },
    },
    {
      title: "Leo thang khi không ai ack",
      intro: "Alertmanager chỉ gửi tới receiver. Chuỗi gọi người nằm trong escalation policy của công cụ trực; dưới đây là cách PagerDuty chạy.",
      flow: true,
      points: [
        {
          t: "**Gọi level 1 ngay** — incident mới thông báo ngay cho target của rule đầu, thường là lịch trực primary.",
          why: "Escalation policy là danh sách rule có thứ tự, còn gọi là level; mỗi rule trỏ tới người hoặc lịch trực. Timeout của rule không làm trễ thông báo đầu tiên (https://docs.pagerduty.com/incident-management/schedules/escalation-policies).",
        },
        {
          t: "**Chờ ack trong timeout** — người nhận phải ack hoặc resolve trong escalation timeout, mặc định 30 phút.",
          why: "Ack nghĩa là \"tôi đang xử lý\": PagerDuty dừng leo thang và ngừng gửi thông báo, nhưng incident chưa được resolve. Timeout tối thiểu 1 phút khi level có một target, 3 phút khi có nhiều target (https://docs.pagerduty.com/incident-management/schedules/escalation-policies). Với alert cần xử lý ngay, đặt timeout theo thời gian phản hồi đội đã cam kết thay vì để mặc định.",
        },
        {
          t: "**Chuyển level kế** — quá timeout mà chưa ai ack thì gọi secondary, rồi tới trưởng nhóm.",
          why: "Policy được thiết kế để gọi một target mỗi lần cho tới khi có người ack, nên hai người không vô tình cùng xử lý mà không biết nhau. Một level chọn nhiều target thì tất cả được gọi cùng lúc (https://docs.pagerduty.com/incident-management/schedules/escalation-policies).",
        },
        {
          t: "**Lặp lại hoặc dừng** — hết level cuối, policy lặp lại tối đa 9 lần; ack ở bất kỳ lúc nào cũng dừng vòng.",
          why: "Sau vòng cuối, incident ở lại với người cuối cùng. Incident đã ack mà trigger lại thì lại chạy theo policy (https://docs.pagerduty.com/incident-management/schedules/escalation-policies).",
        },
      ],
    },
    {
      title: "Bẫy hay gặp",
      points: [
        {
          t: "**Quên `continue`** — route audit khớp `severity=\"page\"` đặt trước mà thiếu `continue: true` thì không page nào tới PagerDuty.",
          why: "Alert dừng ở child khớp đầu tiên, nên mọi route phía sau bị bỏ qua. Lỗi này chỉ lộ khi có sự cố thật; bắt nó ở CI bằng `amtool config routes test` (xem Test alert và recording rule như code).",
        },
        {
          t: "**`group_by` sai độ mịn** — gom quá thô thì một thông báo trộn nhiều sự cố; quá mịn thì 300 máy ra 300 page.",
          why: "Label trong `group_by` quyết định một thông báo chứa gì. Nên gom theo phạm vi sự cố người trực xử lý chung, như `alertname` và `cluster`; label riêng từng máy như `instance` để trong nội dung thông báo.",
        },
        {
          t: "**Inhibit thiếu `equal`** — không khai `equal` thì `ClusterDown` ở cluster A tắt cả alert của cluster B.",
          why: "Tài liệu chỉ nói inhibit cần source và target có cùng giá trị ở các label trong `equal`, và thiếu label được coi như label rỗng. Suy ra từ quy tắc đó: không khai `equal` thì chẳng còn label nào phải so, nên `ClusterDown` ở bất kỳ cluster nào cũng tắt target ở mọi cluster. Tài liệu cũng khuyên chọn matcher để không alert nào khớp cả hai vế (https://prometheus.io/docs/alerting/latest/configuration/).",
        },
        {
          t: "**Dùng `repeat_interval` thay leo thang** — gửi lại sau 4h vẫn gọi đúng người đang ngủ quên, không ai khác biết.",
          why: "Alertmanager không biết ai đã nhận nên không thể chuyển sang người kế. Leo thang theo người cần công cụ có ack và lịch trực.",
        },
        {
          t: "**Page trùng khi mạng chia cắt** — mỗi phía của cluster tự gửi; Alertmanager chọn trùng thay vì mất alert.",
          why: "Khi chia cắt, notification log không gossip được qua vùng bị cắt, nên mỗi phía nghĩ chưa ai gửi (https://prometheus.io/docs/alerting/latest/high_availability/). Thêm instance thì chịu được nhiều instance chết hơn nhưng cũng trùng nhiều hơn lúc chia cắt.",
        },
        {
          t: "**Dựng cây sâu quá sớm** — đội nhỏ, ít alert thì một route page và một route ticket là đủ.",
          why: "Mỗi tầng route thêm một chỗ có thể đẩy alert sang kênh không ai trực. Tách route theo đội chỉ khi đã có label `team` trên mọi alert và có người trực riêng cho từng đội.",
        },
      ],
    },
  ],
  tips: [
    "Vẽ cây route theo hai câu hỏi: đội nào sở hữu và mức nào đánh thức người; mọi alert cần label `team` và `severity`.",
    "Bị hỏi HA: chạy 2–3 instance, Prometheus gửi tới tất cả, dedup bằng notification log qua gossip, chia cắt thì chấp nhận trùng.",
  ],
  cards: [
    [
      "Ba Alertmanager cùng nhận một alert, vì sao người trực chỉ nhận một page?",
      "Instance thứ n chờ n × 15s; instance đầu gửi và ghi notification log, log gossip sang peer nên hai instance sau thấy và bỏ qua.",
    ],
    [
      "Thứ tự route quan trọng thế nào?",
      "Alert dừng ở child khớp đầu tiên nếu không có `continue: true`, nên route cụ thể phải đứng trước route chung.",
    ],
    [
      "Primary không ack page thì ai làm gì?",
      "Công cụ trực như PagerDuty: quá escalation timeout (mặc định 30 phút) thì gọi level kế. Alertmanager chỉ gửi lại cùng receiver sau `repeat_interval`.",
    ],
  ],
});
