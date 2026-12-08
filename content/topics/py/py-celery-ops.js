// Khối code (D13): khối Python chỉ compile bằng `python -I -m py_compile` (máy viết bài không cài Celery, D391).
// Khối lệnh worker là shell, không chạy. Tên cài đặt và mặc định theo docs Celery stable (5.7) tại docs.celeryq.dev.
// Ranh giới: acks_late, prefetch, visibility timeout, idempotency, retry, canvas nằm ở py-task-queues; bài này là
// phần vận hành: chia queue, rate limit, priority, tái tạo process con, dừng worker khi deploy, beat.
// Chi tiết shutdown riêng của Celery chỉ giảng ở đây; nguyên tắc chung cho mọi consumer ở graceful-shutdown-workers.
BK.topic({
  id: "py-celery-ops",
  track: "py",
  section: "py-backend",
  title: "Vận hành Celery worker",
  goal: "Chia queue theo loại task, giới hạn rate và dừng worker khi deploy mà không mất task",
  needs: ["py-task-queues", "os-signals-shutdown"],
  tldr: {
    t: "Task chậm, task gấp và task bị rate limit đi **queue riêng, worker riêng**. `rate_limit` chỉ tính **trên mỗi worker**. Deploy gửi `SIGTERM`: worker chạy nốt task, quá grace period thì bị kill.",
    why: "Docs Celery khuyên hai nhóm worker cấu hình riêng cho task dài và task ngắn (https://docs.celeryq.dev/en/stable/userguide/optimizing.html). Rate limit là per worker instance, không phải global (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
  },
  story: {
    problem: "Một queue chung: task xuất báo cáo 10 phút chiếm hết process, email đặt lại mật khẩu chờ nửa giờ.",
    idea: "Route theo thời gian chạy và độ gấp, mỗi queue có worker, concurrency và giới hạn riêng.",
    tradeoff: "Nhiều deployment worker phải theo dõi; queue ít việc vẫn giữ process chạy không.",
  },
  diagrams: [
    {
      src: "content/svg/py-celery-ops-queue-routing.svg",
      caption: "Ba task đi ba queue, mỗi queue có deployment worker riêng; queue crm chỉ một worker vì rate limit tính trên từng worker.",
      source: "https://docs.celeryq.dev/en/stable/userguide/routing.html",
    },
    {
      src: "content/svg/py-celery-ops-shutdown-timeline.svg",
      caption: "Deploy một pod worker đang chạy task 5 phút: SIGTERM, hết 30 giây thì SIGKILL, message chưa ack quay lại queue và task chạy lại từ đầu.",
      source: "https://docs.celeryq.dev/en/stable/userguide/workers.html",
    },
  ],
  table: {
    head: ["Cài đặt", "Mặc định", "Đặt khi nào"],
    rows: [
      {
        cells: ["`task_routes` + `celery worker -Q`", "Mọi task vào queue `celery`", "Luôn tách task dài khỏi task gấp"],
        why: "Không có `-Q` thì worker nghe mọi queue trong `task_queues` (https://docs.celeryq.dev/en/stable/userguide/workers.html). `task_create_missing_queues` bật mặc định nên route tới queue chưa khai báo vẫn chạy (https://docs.celeryq.dev/en/stable/userguide/routing.html).",
      },
      {
        cells: ["`--concurrency`", "Số CPU của máy", "Luôn đặt rõ khi chạy trong container"],
        why: "Mặc định lấy số CPU của máy; docs nói trong container có CPU limit, số CPU của host vượt quá phần worker được dùng. Từ 5.7, `--concurrency=auto` tính theo cgroup CPU quota, chỉ Linux và pool prefork (https://docs.celeryq.dev/en/stable/userguide/workers.html).",
      },
      {
        cells: ["`rate_limit=\"100/m\"`", "Không giới hạn", "Gọi API bên ngoài có quota"],
        why: "Đơn vị `/s`, `/m`, `/h`; task vẫn chạy, chỉ bị dãn thời điểm bắt đầu (https://docs.celeryq.dev/en/stable/userguide/tasks.html). Ba worker cùng nghe queue thì tổng gấp ba.",
      },
      {
        cells: ["`worker_max_tasks_per_child`", "Không giới hạn", "Task rò rỉ bộ nhớ hoặc giữ tài nguyên"],
        why: "Process con chạy đủ số task thì được thay bằng process mới; chỉ áp dụng pool prefork (https://docs.celeryq.dev/en/stable/userguide/workers.html).",
      },
      {
        cells: ["`worker_max_memory_per_child`", "Không giới hạn", "Bộ nhớ process con tăng dần qua từng task"],
        why: "Đơn vị **kilobyte** (1024 byte) resident memory. Task làm vượt ngưỡng vẫn chạy xong, process bị thay sau đó (https://docs.celeryq.dev/en/stable/userguide/configuration.html).",
      },
      {
        cells: ["`worker_soft_shutdown_timeout`", "0: tắt", "Muốn cold shutdown có vài giây dọn dẹp"],
        why: "Có từ 5.5: trước cold shutdown, worker cho task đang chạy thêm số giây này, hết hạn thì huỷ task. Không có task đang chạy thì bỏ qua, trừ khi bật `worker_enable_soft_shutdown_on_idle` (https://docs.celeryq.dev/en/stable/userguide/configuration.html).",
      },
    ],
  },
  sections: [
    {
      title: "Route task và chạy worker theo queue",
      code: {
        lang: "python",
        lines: [
          "app.conf.update(",
          "    task_routes={",
          ["        \"shop.tasks.send_password_reset\": {\"queue\": \"urgent\"},", "Task người dùng đang chờ."],
          ["        \"shop.tasks.export_report\": {\"queue\": \"slow\"},", "Chạy hàng phút."],
          ["        \"shop.tasks.sync_to_crm\": {\"queue\": \"crm\"},", "API ngoài có quota."],
          "    },",
          ["    worker_max_memory_per_child=300_000,", "Kilobyte: khoảng 300 MB mỗi process con."],
          ")",
          "",
          ["@app.task(rate_limit=\"5/s\", acks_late=True)", "5 task mỗi giây trên **mỗi** worker nghe queue `crm`."],
          "def sync_to_crm(customer_id):",
          "    ...",
          "",
          ["# celery -A shop worker -Q urgent -c 8 -n urgent@%h", "Nhiều process, task ngắn."],
          ["# celery -A shop worker -Q slow -c 2 --prefetch-multiplier=1 -n slow@%h", "Task dài: mỗi process giữ một message."],
          ["# celery -A shop worker -Q crm -c 1 -n crm@%h", "Chạy đúng 1 bản: rate limit lúc đó mới là tổng."],
        ],
      },
    },
    {
      title: "Dừng worker khi deploy",
      intro: "Rolling update trên Kubernetes đi qua các bước sau với từng pod worker.",
      flow: true,
      points: [
        {
          t: "**Kubelet gửi SIGTERM**: worker vào warm shutdown, ngừng nhận task mới và chạy nốt task đang chạy.",
          why: "`TERM` kích hoạt warm shutdown; các `TERM` tiếp theo bị bỏ qua, còn `QUIT` chuyển sang cold shutdown và huỷ task đang chạy (https://docs.celeryq.dev/en/stable/userguide/workers.html).",
        },
        {
          t: "**Hết grace period thì SIGKILL**: mặc định 30 giây, task dài hơn bị cắt giữa chừng.",
          why: "Kubelet gửi KILL cho process còn sống khi hết hạn (https://kubernetes.io/docs/concepts/workloads/pods/pod-lifecycle/). Đặt `terminationGracePeriodSeconds` lớn hơn task dài nhất của queue đó.",
        },
        {
          t: "**Message chưa ack được giao lại**: RabbitMQ requeue ngay khi connection đóng; Redis, SQS chờ hết visibility timeout.",
          why: "Trên Redis, message bị `SIGKILL` cắt chỉ quay lại sau `visibility_timeout`, mặc định 1 giờ; dừng gọn thì worker cố requeue ngay (https://docs.celeryq.dev/en/stable/getting-started/backends-and-brokers/redis.html). RabbitMQ requeue khi connection đóng (https://www.rabbitmq.com/docs/confirms). Nguyên tắc chung cho mọi broker: xem Graceful shutdown: worker & consumer.",
        },
        {
          t: "**Task chạy lại từ đầu**: worker mới nhận message; task phải idempotent và chia nhỏ để kịp trong grace period.",
          why: "Chỉ đúng khi bật `acks_late`; mặc định message đã ack trước khi chạy nên task bị cắt là mất (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**`SIGTERM` có hạn chờ**: đặt `REMAP_SIGTERM=SIGQUIT` cùng `worker_soft_shutdown_timeout` nhỏ hơn grace của pod.",
      why: "`REMAP_SIGTERM=SIGQUIT` cho `TERM` đi đường cold shutdown, và soft shutdown chạy ngay trước cold (https://docs.celeryq.dev/en/stable/userguide/workers.html). Release notes 5.5 nêu cách ghép này cho container, và cho Redis, SQS: worker kịp requeue task chưa xong thay vì chờ visibility timeout (https://docs.celeryq.dev/en/stable/history/whatsnew-5.5.html).",
    },
    {
      t: "**Rate limit cần giới hạn tổng** thì cho task vào queue riêng, chỉ một worker nghe queue đó.",
      why: "Docs: muốn global rate limit thì phải giới hạn qua một queue (https://docs.celeryq.dev/en/stable/userguide/tasks.html). Vì limit tính trên từng worker, N worker nghe queue đó cho N lần rate. Task chờ rate limit vẫn chiếm chỗ prefetch, chặn task khác trên cùng worker.",
    },
    {
      t: "**Priority ngược chiều theo broker**: RabbitMQ số lớn ưu tiên hơn, Redis số 0 ưu tiên nhất.",
      why: "RabbitMQ cần queue có `x-max-priority`. Redis cần `queue_order_strategy: \"priority\"` và mặc định gộp 10 mức thành 4 queue con (https://docs.celeryq.dev/en/stable/userguide/routing.html). Prefetch làm task gửi cùng lúc chạy sai thứ tự; docs khuyên prefetch multiplier 1.",
    },
    {
      t: "Queue riêng thường đáng tin hơn priority: task gấp có process riêng, không phải chờ task dài đang chạy.",
      why: "Priority chỉ sắp thứ tự trong broker, không cắt ngang task đang chạy; docs gọi priority trên Redis là xấp xỉ (https://docs.celeryq.dev/en/stable/userguide/routing.html).",
    },
    {
      t: "**Chỉ chạy một Celery beat** cho mỗi lịch; không dùng `worker -B` khi có nhiều worker.",
      why: "Hai scheduler cùng chạy thì mỗi task định kỳ được gửi hai lần (https://docs.celeryq.dev/en/stable/userguide/periodic-tasks.html). Trên Kubernetes dùng strategy `Recreate`: mọi pod cũ bị dừng trước khi tạo pod mới; `RollingUpdate` mặc định cho tạo thêm pod trước (https://kubernetes.io/docs/concepts/workloads/controllers/deployment/).",
    },
    {
      t: "**Pool prefork** là mặc định cho task CPU; task chủ yếu chờ I/O mới cân nhắc gevent hoặc eventlet.",
      why: "Pool greenlet cho concurrency cao với I/O nhưng mất một số tính năng như soft time limit (https://docs.celeryq.dev/en/stable/userguide/concurrency/index.html).",
    },
    {
      t: "Đặt `task_time_limit` và `task_soft_time_limit`: mặc định **không có** time limit.",
      why: "Task treo vì gọi mạng không timeout giữ process mãi (https://docs.celeryq.dev/en/stable/userguide/configuration.html). Docs nói worker treo thường do task treo trên network (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
    },
  ],
  tips: [
    "Được hỏi task gấp bị chậm: nói chia queue theo thời gian chạy, worker riêng cho từng queue, trước khi nói tăng concurrency.",
  ],
  cards: [
    ["Đặt `rate_limit=\"10/s\"`, chạy 4 worker. Tổng tối đa bao nhiêu?", "Khoảng 40 task mỗi giây, vì rate limit tính trên từng worker. Muốn 10 tổng thì một worker nghe queue riêng."],
    ["Worker nhận SIGTERM khi đang chạy task 5 phút trên Kubernetes mặc định thì sao?", "Warm shutdown chờ task, nhưng sau 30 giây bị SIGKILL. Với `acks_late`, message được giao lại và task chạy lại từ đầu."],
    ["Vì sao không chạy hai Celery beat để dự phòng?", "Cả hai đều gửi task định kỳ nên mỗi lịch chạy hai lần."],
  ],
  related: ["queue"],
});
