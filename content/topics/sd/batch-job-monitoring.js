BK.topic({
  id: "batch-job-monitoring",
  track: "sd",
  section: "sd-core",
  title: "Monitoring cron job và batch job",
  goal: "Bắt job lỗi, chạy trễ hoặc không chạy bằng mốc thành công cuối và dead man's switch",
  needs: ["observability", "slo-alerting"],
  tldr: {
    t: "Job lỗi thì còn thấy; job **không chạy** thì im lặng. Job ghi **mốc thành công cuối**, alert khi `time()` trừ mốc đó vượt khoảng đủ cho **hai lần chạy**.",
    why: "Docs Prometheus khuyên page khi batch job chưa thành công đủ gần đây, ngưỡng ít nhất bằng hai lần chạy trọn (https://prometheus.io/docs/practices/alerting/). Job 4 giờ một lần, chạy mất 1 giờ thì ngưỡng 10 giờ là hợp lý. Một mốc duy nhất bắt được cả job lỗi, job treo lẫn job không được lên lịch.",
  },
  story: {
    problem: "CronJob backup bị suspend từ ba tuần trước, không có lỗi nào được ghi, và chỉ lộ ra khi cần restore.",
    idea: "Alert trên tuổi của lần thành công cuối thay vì trên lỗi, vì job không chạy thì không sinh ra lỗi để bắt.",
    tradeoff: "Phát hiện chậm tới mức ngưỡng; job chạy dày phải tách thành daemon, và Pushgateway thêm một thành phần phải canh.",
  },
  diagrams: [
    {
      src: "content/svg/batch-job-monitoring-heartbeat.svg",
      caption: "Heartbeat bằng mốc thành công: job đẩy giờ xong việc lên Pushgateway, Prometheus scrape về, alert khi mốc cũ quá hai chu kỳ.",
      source: "https://prometheus.io/docs/practices/pushing/",
    },
  ],
  sections: [
    {
      title: "Các kiểu job hỏng",
      table: {
        head: ["Kiểu hỏng", "Ví dụ", "Bắt bằng"],
        rows: [
          {
            cells: ["Không chạy", "Scheduler chết, CronJob bị suspend, lỡ hạn bắt đầu.", "Mốc thành công cuối cũ dần."],
            why: "Không có lần chạy thì không có log lỗi hay metric lỗi nào được sinh ra. Chỉ một tín hiệu được làm mới khi job thành công mới lộ ra sự vắng mặt.",
          },
          {
            cells: ["Chạy và lỗi", "Exit khác 0 sau khi hết lượt retry.", "Mốc thành công cuối không đổi."],
            why: "Docs gọi lần thành công cuối là metric chính của batch job (https://prometheus.io/docs/practices/instrumentation/). Lỗi một lần không cần người can thiệp; không chịu được một lần hỏng thì chạy job dày hơn (https://prometheus.io/docs/practices/alerting/).",
          },
          {
            cells: ["Chạy quá lâu", "Treo ở một chặng, chiếm chỗ lần chạy sau.", "Thời gian chạy từng chặng và tổng."],
            why: "Docs khuyên ghi thời gian từng chặng chính và tổng thời gian chạy dưới dạng gauge (https://prometheus.io/docs/practices/instrumentation/). Với `concurrencyPolicy: Forbid`, lần treo làm các lần sau bị bỏ.",
          },
          {
            cells: ["Chạy xanh mà sai", "Xử lý 0 bản ghi vì nguồn rỗng.", "Đếm bản ghi vào, ra theo từng chặng."],
            why: "Với xử lý offline, docs khuyên đếm item vào, đang xử lý, đã gửi ra và lần cuối xử lý được gì (https://prometheus.io/docs/practices/instrumentation/). Đặt SLO freshness cho dữ liệu: xem Queue Monitoring & Consumer Lag SLO.",
          },
        ],
      },
    },
    {
      title: "Heartbeat bằng mốc thành công",
      intro: "Job ngắn hơn chu kỳ scrape nên tự đẩy kết quả, rồi alert đọc tuổi của kết quả đó.",
      flow: true,
      points: [
        {
          t: "**Ghi mốc chỉ khi xong việc** — gauge `<job>_last_success_timestamp_seconds` giữ giờ Unix.",
          why: "Đẩy mốc ở bước cuối, sau khi mọi chặng thành công. Đẩy ở đầu job thì lần chạy lỗi giữa chừng vẫn trông như thành công.",
        },
        {
          t: "**Đẩy lên Pushgateway** theo grouping key có `job`, không gắn instance hay pod.",
          why: "Pushgateway hợp lệ gần như chỉ để giữ kết quả của batch job cấp service, loại không gắn với máy nào (https://prometheus.io/docs/practices/pushing/). `PUT` thay toàn bộ metric của group, `POST` chỉ thay metric cùng tên (https://github.com/prometheus/pushgateway).",
        },
        {
          t: "**Prometheus scrape Pushgateway** với `honor_labels: true`.",
          why: "Không có cờ này, label `job` và `instance` của metric được đẩy bị đổi thành `exported_job`, `exported_instance` (https://github.com/prometheus/pushgateway). Pushgateway từ chối mẫu có timestamp, nên giờ thành công phải nằm trong giá trị của gauge.",
        },
        {
          t: "**Alert theo tuổi của mốc** — `time()` trừ mốc vượt ngưỡng ít nhất bằng hai lần chạy.",
          why: "`time()` trả thời điểm đánh giá biểu thức, tính bằng giây từ 1970 (https://prometheus.io/docs/prometheus/latest/querying/functions/). Ngưỡng một chu kỳ sẽ page mỗi khi một lần chạy chậm vài phút.",
        },
        {
          t: "**Thêm `absent()` cho job mới** — series chưa từng có thì biểu thức tuổi không trả gì.",
          why: "`absent()` trả 1 khi vector đầu vào rỗng (https://prometheus.io/docs/prometheus/latest/querying/functions/). Vì vậy alert tuổi mốc không bao giờ bắn cho job chưa lần nào thành công.",
        },
      ],
    },
    {
      title: "Ví dụ: job đẩy mốc",
      code: {
        lang: "bash",
        lines: [
          "#!/bin/bash",
          ["set -e", "lệnh nào lỗi thì thoát, không đẩy mốc"],
          "/usr/local/bin/backup.sh",
          ["cat <<EOF | curl --fail --data-binary @- http://pushgateway:9091/metrics/job/backup", "POST theo grouping key job=backup"],
          "# TYPE backup_last_success_timestamp_seconds gauge",
          "backup_last_success_timestamp_seconds $(date +%s)",
          "# TYPE backup_duration_seconds gauge",
          ["backup_duration_seconds $SECONDS", "số giây từ lúc script bắt đầu"],
          "EOF",
        ],
      },
    },
    {
      title: "Ví dụ: rule alert",
      code: {
        lang: "yaml",
        lines: [
          "groups:",
          "  - name: batch",
          "    rules:",
          ["      - alert: BackupNotSucceeded", "job 4 giờ một lần, chạy mất 1 giờ"],
          "        expr: time() - backup_last_success_timestamp_seconds{job=\"backup\"} > 10 * 3600",
          "        labels:",
          "          severity: page",
          "        annotations:",
          "          summary: \"Backup chưa thành công trong 10 giờ\"",
          ["      - alert: BackupMetricMissing", "chưa từng có mốc nào"],
          "        expr: absent(backup_last_success_timestamp_seconds{job=\"backup\"})",
          "        for: 1h",
          "        labels:",
          "          severity: ticket",
        ],
      },
    },
    {
      title: "Bẫy của Pushgateway",
      points: [
        {
          t: "**Pushgateway không bao giờ quên series** — job đã gỡ vẫn hiện mốc cũ tới khi bị xoá.",
          why: "Series chỉ mất khi có người gọi API xoá (https://prometheus.io/docs/practices/pushing/). Hệ quả suy ra: `absent()` không bắn cho job đã gỡ, còn alert tuổi mốc bắn mãi, nên gỡ job thì gửi `DELETE` cho group.",
        },
        {
          t: "**Không gắn instance vào grouping key** — mỗi pod mới tạo một group không ai dọn.",
          why: "Docs khuyên batch job cấp service bỏ label máy hay instance để đỡ phải dọn metric cũ (https://prometheus.io/docs/practices/pushing/). Pod name đổi sau mỗi lần chạy nên số group tăng mãi.",
        },
        {
          t: "**Pushgateway là cache, không phải aggregator** — hai lần đẩy cùng group ghi đè nhau.",
          why: "README ghi rõ nó không phải aggregator hay distributed counter; cần đếm phân tán thì dùng statsd exporter (https://github.com/prometheus/pushgateway). Counter đẩy từ nhiều worker không được cộng dồn.",
        },
        {
          t: "**Pushgateway là điểm chết mới** — mất `up` theo target, phải canh chính Pushgateway.",
          why: "Một Pushgateway gom nhiều job vừa là single point of failure vừa có thể thành nút thắt, và mất health check tự động qua metric `up` sinh ra ở mỗi lần scrape (https://prometheus.io/docs/practices/pushing/). Docs khuyên alert cả cho Prometheus, Alertmanager và Pushgateway (https://prometheus.io/docs/practices/alerting/).",
        },
        {
          t: "**Không phải job nào cũng đẩy** — job theo máy dùng textfile collector, job chạy dày thành daemon.",
          why: "Job gắn với một máy ghi kết quả qua textfile collector của Node Exporter (https://prometheus.io/docs/practices/pushing/). Job chạy dày hơn khoảng 15 phút một lần nên cân nhắc chuyển thành daemon để scrape thẳng (https://prometheus.io/docs/practices/instrumentation/).",
        },
      ],
    },
    {
      title: "Kubernetes CronJob ảnh hưởng gì",
      table: {
        head: ["Trường hoặc hành vi", "Mặc định", "Ảnh hưởng tới monitoring"],
        rows: [
          {
            cells: ["`startingDeadlineSeconds`", "Không có hạn.", "Lỡ hạn thì bỏ lần đó và tính là Job thất bại."],
            why: "Hạn tính bằng giây sau giờ lịch; các lần sau vẫn được lên lịch (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/).",
          },
          {
            cells: ["`concurrencyPolicy`", "`Allow`", "`Forbid` bỏ lần mới khi lần cũ chưa xong."],
            why: "`Replace` thay lần đang chạy bằng lần mới; policy chỉ áp cho Job của cùng một CronJob (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). Lần treo dưới `Forbid` làm mốc thành công cũ dần, nên alert tuổi mốc vẫn bắt được.",
          },
          {
            cells: ["Lỡ quá 100 lịch", "Ngưỡng 100 lần.", "Chỉ chạy lần gần nhất, ghi event `TooManyMissedTimes`."],
            why: "Các lần lỡ trước đó không bao giờ được chạy bù (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). Job cần chạy bù từng kỳ phải tự kiểm kỳ nào còn thiếu.",
          },
          {
            cells: ["Lịch sử Job", "Giữ 3 Job thành công, 1 Job lỗi.", "Đừng đếm Job cũ để biết job có chạy."],
            why: "Hai giới hạn là `successfulJobsHistoryLimit` và `failedJobsHistoryLimit` (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/). kube-state-metrics có sẵn `kube_cronjob_status_last_successful_time` và `kube_cronjob_next_schedule_time` (https://github.com/kubernetes/kube-state-metrics/blob/main/docs/metrics/workload/cronjob-metrics.md).",
          },
          {
            cells: ["Số Job mỗi lịch", "Xấp xỉ một.", "Có thể sinh hai Job hoặc không Job nào."],
            why: "Kubernetes cố tránh nhưng không chặn hẳn hai trường hợp này, nên Job phải idempotent (https://kubernetes.io/docs/concepts/workloads/controllers/cron-jobs/).",
          },
        ],
      },
    },
    {
      title: "Canh chính hệ thống alert",
      points: [
        {
          t: "**Watchdog canh đường alert** — alert luôn bắn làm dead man's switch; ngừng tới thì hệ bên ngoài báo.",
          why: "Runbook của prometheus-operator mô tả Watchdog luôn active để chứng minh cả đường alert còn chạy; hệ bên ngoài báo khi nó ngừng tới (https://runbooks.prometheus-operator.dev/runbooks/general/watchdog/). Nó canh Prometheus và Alertmanager, không canh từng job.",
        },
        {
          t: "**Probe đầu cuối thắng alert lẻ** — kiểm alert đi trọn từ Pushgateway tới email.",
          why: "Docs ví dụ một blackbox test đi Pushgateway, Prometheus, Alertmanager rồi email tốt hơn alert riêng cho từng thành phần (https://prometheus.io/docs/practices/alerting/). Probe từ ngoài: xem Synthetic monitoring & black-box probe.",
        },
      ],
    },
  ],
  tips: [
    "Bị hỏi cron job im lặng: alert trên tuổi lần thành công cuối, ngưỡng hai lần chạy, thêm `absent()` cho job mới.",
    "Nói rõ Pushgateway chỉ cho batch job cấp service và nêu hai bẫy: không quên series, mất `up`.",
  ],
  cards: [
    [
      "Vì sao alert trên lỗi không bắt được job không chạy?",
      "Job không chạy thì không sinh lỗi nào; chỉ tín hiệu được làm mới khi thành công, như mốc thành công cuối, mới lộ ra sự vắng mặt.",
    ],
    [
      "Job chạy 4 giờ một lần, mất 1 giờ; ngưỡng alert bao nhiêu?",
      "Khoảng 10 giờ, đủ cho hai lần chạy trọn, để một lần lỗi đơn lẻ không page ai.",
    ],
    [
      "Vì sao không gắn tên pod vào grouping key khi đẩy lên Pushgateway?",
      "Pushgateway không quên series; mỗi pod tạo group mới tồn tại mãi, nên mốc cũ và rác tích lại.",
    ],
  ],
});
