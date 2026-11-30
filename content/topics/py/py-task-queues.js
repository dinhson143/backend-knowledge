// Khối code (D13) chỉ compile bằng `python -I -m py_compile` trên CPython 3.14.6: máy viết bài không cài Celery và
// luật đợt 3 cấm cài gói (D211, D391). Tên cài đặt và mặc định theo docs Celery 5.x (docs.celeryq.dev/en/stable).
// Ranh giới: khối chain, fan-out/fan-in, map, saga ở mức hệ thống nằm ở pattern-multi-step và wf-*; bài này chỉ có code canvas.
BK.topic({
  id: "py-task-queues",
  track: "py",
  section: "py-backend",
  title: "Celery & Background Tasks",
  goal: "Viết Celery task chịu được worker chết bằng acks_late, retry, idempotency",
  needs: ["idempotency"],
  tldr: {
    t: "Web gửi message vào broker, worker lấy ra chạy. Mặc định worker ack **trước** khi chạy, chết giữa chừng là mất task. `acks_late` ack sau, nên task phải **idempotent**.",
    why: "Với `acks_late`, crash giữa task làm task chạy lại; docs yêu cầu task idempotent (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
  },
  story: {
    problem: "Email gửi bằng `BackgroundTasks` của FastAPI; deploy restart process và mất hàng trăm email chưa gửi.",
    idea: "Đưa việc vào broker bền; worker riêng chạy, retry khi lỗi, ack sau khi xong.",
    tradeoff: "Thêm broker và worker phải vận hành, và mỗi task có thể chạy hơn một lần.",
  },
  table: {
    head: ["Cài đặt", "Mặc định", "Hệ quả"],
    rows: [
      {
        cells: ["`task_acks_late`", "Tắt: ack trước khi chạy", "Worker chết giữa chừng thì mất task"],
        why: "Bật thì message được ack sau khi task chạy xong (https://docs.celeryq.dev/en/stable/userguide/configuration.html).",
      },
      {
        cells: ["`task_reject_on_worker_lost`", "Tắt", "Process bị kill vẫn bị ack"],
        why: "Bật thì message được đưa lại queue, nhưng task luôn làm process chết sẽ lặp vô hạn (https://docs.celeryq.dev/en/stable/userguide/configuration.html).",
      },
      {
        cells: ["`worker_prefetch_multiplier`", "4", "Task dài nên đặt 1"],
        why: "Với task dài và `acks_late`, worker khởi động trước có thể giữ gấp 4 phần của mình (https://docs.celeryq.dev/en/stable/userguide/configuration.html).",
      },
      {
        cells: ["`visibility_timeout` (Redis, SQS)", "1 giờ với Redis", "Chưa ack quá hạn thì giao lại"],
        why: "Task ETA hoặc countdown xa hơn timeout có thể bị giao lại nhiều lần (https://docs.celeryq.dev/en/stable/getting-started/backends-and-brokers/redis.html).",
      },
      {
        cells: ["`max_retries`", "3", "`None` là retry mãi"],
        why: "`retry_backoff` tăng khoảng chờ theo cấp số nhân từ 1 giây, trần `retry_backoff_max` 10 phút (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
      },
    ],
  },
  points: [
    {
      t: "**Truyền id, không truyền object ORM**: object bị serialize lúc gửi, tới lúc chạy đã cũ. Task đọc lại từ DB.",
      why: "Docs Celery khuyên không truyền model instance làm tham số (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
    },
    {
      t: "**Gửi task sau commit**: `delay_on_commit()` (Celery 5.4+) hoặc `transaction.on_commit` (xem Django ORM & Request Lifecycle).",
      why: "Gửi trong transaction thì worker có thể chạy trước khi dòng được commit và không tìm thấy nó (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
    },
    {
      t: "Time limit: soft limit ném `SoftTimeLimitExceeded` để task tự dọn; hard limit giết process con.",
      why: "Hard limit là lưới an toàn; I/O nên có timeout riêng (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
    },
    "Không cần kết quả thì `ignore_result=True`: lưu kết quả tốn thời gian và tài nguyên (https://docs.celeryq.dev/en/stable/userguide/tasks.html).",
    "**Không chờ task khác bên trong task** (`.get()`); ghép bằng canvas. Lý do ở mức hệ thống xem Bản đồ Multi-step Processes (https://docs.celeryq.dev/en/stable/userguide/canvas.html).",
    {
      t: "Theo dõi: `celery -A proj inspect active`, `reserved`, `scheduled`; Flower cho giao diện web; `task_track_started` để thấy trạng thái đang chạy.",
      why: "Mặc định task chỉ có pending rồi xong; task dài cần trạng thái started (https://docs.celeryq.dev/en/stable/userguide/configuration.html).",
    },
  ],
  sections: [
    {
      title: "Task chịu được worker chết",
      code: {
        lang: "python",
        lines: [
          "from celery import Celery",
          "",
          "app = Celery(\"shop\", broker=\"redis://localhost:6379/0\",",
          ["             backend=\"redis://localhost:6379/1\")", "Result backend cần cho chord."],
          "app.conf.update(",
          ["    task_acks_late=True,", "Ack sau khi chạy xong."],
          ["    task_reject_on_worker_lost=True,", "Process bị kill thì requeue."],
          ["    worker_prefetch_multiplier=1,", "Task dài: mỗi process giữ một message."],
          ["    broker_transport_options={\"visibility_timeout\": 3600},", "Lớn hơn thời gian chạy và countdown dài nhất."],
          ")",
          "",
          "@app.task(bind=True, autoretry_for=(ConnectionError,), retry_backoff=True,",
          "          max_retries=5, ignore_result=True)",
          ["def send_receipt(self, order_id):", "Nhận id, không nhận object."],
          ["    order = Order.objects.get(pk=order_id)", "Đọc dữ liệu mới nhất."],
          ["    if order.receipt_sent_at:", "Chạy lại sau khi đã gửi thì dừng."],
          "        return",
          ["    mailer.send(order.email, idempotency_key=f\"receipt-{order_id}\")", "Chết sau dòng này: lần chạy lại gửi cùng key, bên mail bỏ bản trùng."],
          "    Order.objects.filter(pk=order_id).update(receipt_sent_at=now())",
          "",
          ["# trong view: send_receipt.delay_on_commit(order.pk)", "Chỉ gửi khi transaction commit."],
        ],
      },
    },
    {
      title: "Canvas: chain, group, chord, errback",
      code: {
        lang: "python",
        lines: [
          "from celery import chain, chord, group",
          "",
          ["chain(fetch.s(url), parse.s(), store.s()).delay()", "Kết quả bước trước thành tham số đầu của bước sau. Mặt hệ thống: Chain & Pipeline."],
          ["chain(resize.si(img_id), notify.si(user_id)).delay()", "`.si()` bất biến: bỏ qua kết quả bước trước."],
          "",
          ["group(thumbnail.s(img_id, size) for size in (64, 256, 1024)).delay()", "Fan-out: chạy song song, không gộp."],
          "",
          ["chord(count_words.s(part) for part in parts)(merge_counts.s())", "`merge_counts` nhận list kết quả; một task lỗi thì kết quả callback thành failure với `ChordError`. Mặt hệ thống: Fan-out/Fan-in & Scatter-Gather."],
          "",
          "@app.task",
          ["def on_charge_failed(request, exc, traceback):", "Worker gọi thẳng hàm errback, không qua queue."],
          "    refund.delay(request.args[0])",
          "",
          "charge.apply_async((order_id,), link_error=on_charge_failed.s())",
        ],
      },
    },
  ],
  diagrams: [
    {
      src: "content/svg/py-task-queues.svg",
      caption: "Mặc định worker ack trước khi chạy nên chết giữa chừng là mất task; `task_acks_late` ack sau nên message được giao lại và task phải idempotent.",
      source: "https://docs.celeryq.dev/en/stable/userguide/configuration.html",
    },
  ],
  tips: [
    {
      t: "Worker chết giữa task: mặc định mất vì đã ack, bật `acks_late` thì chạy lại.",
      why: "Chạy lại nghĩa là task có thể được giao hơn một lần, nên task phải idempotent và visibility timeout phải đủ dài.",
    },
    "Được hỏi `BackgroundTasks` của FastAPI hay Celery: việc mất được và ngắn thì `BackgroundTasks`; cần retry, sống qua restart thì Celery.",
  ],
  cards: [
    ["Worker chết giữa task thì task có chạy lại không?", "Mặc định không, vì đã ack trước khi chạy. Với `acks_late` (và `task_reject_on_worker_lost` khi process bị kill) thì có."],
    ["Vì sao task phải idempotent?", "`acks_late`, retry và visibility timeout đều có thể giao một task hơn một lần."],
    ["Truyền object ORM vào task gây gì?", "Object bị serialize lúc gửi nên dữ liệu cũ khi chạy. Truyền id rồi đọc lại trong task."],
  ],
});
