# Rà cách viết toàn bộ nội dung (rv19, 2026-12-09)

Phản hồi của chủ dự án: "cách viết bắt đầu rối loạn". Một lượt rà 798 file (660 topic, 49 problem, 138 sim, chia 12 nhóm)
theo `docs/writing-slim.md`, `docs/writing-flow.md`, `docs/terminology.md`. Không đổi id, title, code, fact; file đã rõ thì để nguyên.

## Kết quả

- 383/798 file có sửa.
- Kiểu sửa hay gặp: bỏ ý lặp giữa danh sách và section flow (fact chỉ có ở chỗ bỏ được chuyển sang chỗ giữ); đưa URL, số phụ, lý do từ dòng chính xuống "Vì sao";
  rút caption sơ đồ về một câu; câu rối, mảnh câu, từ đệm "việc"; `→` dùng thay "nên/thì"; thứ tự section flow → bảng → danh sách;
  trỏ chéo bằng id thô (`xem \`id\``, 53 chỗ thay tự động bằng tiêu đề bài).
- Cụm đánh dấu suy luận ("Suy luận:", "Suy ra:") được giữ (D1101, D1125); đã so số lần xuất hiện từng file với `main`, không mất cụm nào.
- Kiểm tra mới trong `check.mjs`: `xem \`id\`` và "Vì sao" mở đầu bằng "Nguồn: URL." là lỗi.
- `scripts/e2e.mjs`: mở mọi trang và chạy mọi sim trong Chrome headless.

## Chưa làm

- ~~Bảng `as: "flow"` dưới 4 cột~~: xong ở p21 (25 bảng, D3050).
- ~~Vài topic đặt bảng cấp topic trước flow~~: renderer đặt bảng sau flow đầu tiên (p22, D3060).
- ~~49 problem chưa đọc nội dung~~: xong ở p21, xem mục cuối.

## Kết quả kiểm fact (p20, 2026-12-09)

35 chi tiết nghi sai đã đối chiếu với trang chính thức (mỗi mục mở trang nguồn, không dựa trí nhớ):

- **Đúng, giữ nguyên hoặc chỉ thêm/thay URL (22):** Redis `DELEX IFEQ` 8.4, stream `CLAIM`/`XNACK`/`XACKDEL`, PostgreSQL 19 cảnh báo XID ở 100 triệu,
  BullMQ trên PostgreSQL, RabbitMQ prefetch 100–300 và trần 2.000, quorum queue delay từ 4.4, Kafka share group 4.2, SCP sẵn từ 10/7/2026,
  EBS gp3/io2 multi-AZ, DynamoDB 4 lần/24 giờ, Lambda durable 1 năm và 5.400 giây, botocore 1.44.0, cache số nguyên -5 tới 1024 (3.15),
  GC 3.14.5, free-threading 1–8%, URL threadsafety, Nginx 1.29.7, ext4 `data=journal` 1/2028, RFC 9989/9990, RateLimit draft -12,
  batch processor deprecated, `iptables` ở Kubernetes 1.37.
- **Sai, đã sửa theo nguồn (6):** HPA `ceil(4 × 85/60)` ra 6 pod chứ không phải 8 (`eks-flow`); ECS Managed Instances có phí quản lý theo instance;
  Route 53 accelerated recovery phải bật trước cho từng public hosted zone (ngày 26/11/2025); DST mùa thu ở Mỹ lùi 02:00 về 01:00 (NIST);
  FCM TTL mặc định và tối đa đều 28 ngày; part S3 lấy theo giới hạn chính thức 5 MiB–5 GiB.
- **Viết lại cho nhất quán (6):** bảng 9 bài LLD khớp trang lời giải; MVS của Go; tiêu đề ví dụ graph-db; `ThreadLocal` theo JEP 444;
  AsyncAPI Multi Format Schema; URL Azure tactical DDD thống nhất.
- **Không xác nhận được bằng nguồn chính thức, đã bỏ (1 mục, 3 chi tiết):** BOD 26-04 hạn 3 ngày kèm forensic triage, "BOD 22-01 bị thu hồi",
  mốc tính hạn (cisa.gov trả 403; chỉ có nguồn thứ cấp). Giữ phần bản tin chính thức CISA xác nhận.

Danh sách gốc lúc rà:

- sims/eks-flow.js: note "replicas 4 → 8" mâu thuẫn detail ceil(4×85/60)=6
- sims/container-stack.js cost.ecs-mi: ECS Managed Instances có thể có phí quản lý ngoài EC2 (cần đối chiếu)
- sims/presigned.js: part 50–100MB vs ~680MB (sim rút 3 part) dễ gây hiểu nhầm
- topics/lld/lld-problems-list.js: lệch với trang chi tiết (Elevator State/SCAN vs LOOK; Logging Singleton+Chain; tên getSize/size, AccessCode/AccessToken, held_until/expires_at, Move; Inventory transaction vs reserve)
- topics/cloud/aws-shared-responsibility.js: "Từ 12/2025 Route 53 control plane dự phòng ở us-west-2" không có URL
- topics/cloud/aws-multi-account.js: "Organization tạo bằng console sau 10/7/2026 có sẵn SCP" cần kiểm
- topics/arch/arch-ddd-tactical.js: hai URL Azure tactical DDD khác nhau
- topics/sd/email-deliverability.js: RFC 9989 (5/2026) thay 7489/9091, RFC 9990 — cần kiểm
- topics/sd/dist-lock.js: `DELEX … IFEQ` (Redis 8.4) — cần kiểm
- topics/sd/dynamodb.js: đổi sang on-demand tối đa 4 lần/24h — cần kiểm
- topics/sd/dependency-management.js: MVS "thấp nhất thoả" vs "cao nhất trong yêu cầu tối thiểu" — viết lại cho thống nhất
- topics/sd/graph-db.js: section "Ví dụ: cùng một ý, hai ngôn ngữ" chỉ có Cypher, SQL ở section khác
- topics/code/code-time-zones.js tip 2 why: Los_Angeles mùa thu "02:59 về 02:00" — đúng là 01:59→01:00?
- topics/cs/conc-race-condition.js, conc-thread-safe-collections.js: URL docs.python.org/3/builtins/threadsafety.html nghi không tồn tại
- topics/sd/postgresql.js: "PostgreSQL 19: còn 100 triệu XID thì cảnh báo" (trước là ~40 triệu) — cần kiểm
- topics/sd/outbound-api-quota.js: botocore 1.44.0 (10/11/2026), AWS_NEW_RETRIES_2026 — cần kiểm
- topics/sd/otel-collector-ops.js: batch processor deprecated từ 2026-11-24 — cần kiểm
- topics/cloud/ec2-foundations.js: "volume multi-AZ của gp3 và io2" — nghi sai, kiểm ebs-volume-types
- topics/cs/net-websocket.js: "proxy_http_version 1.1 cần với Nginx trước 1.29.7" — kiểm changelog
- topics/cs/os-filesystem.js: "data=journal deprecated, bỏ 1/2028" — kiểm ext4 docs
- topics/cs/thr-green-threads.js: câu ThreadLocal dễ hiểu nhầm — kiểm JEP 444
- topics/sd/command-delivery-ack.js: FCM TTL "mặc định 4 tuần, tối đa 28 ngày" thừa/nhầm, không URL
- topics/sd/asyncapi-event-contracts.js: "schema không phải JSON phải nhúng dạng chuỗi" không nguồn
- topics/py/thr-gil.js: "1–8% (HOWTO docs 3.15)" kiểm phiên bản
- topics/sd/compute-choice.js: Lambda durable functions 1 năm, Managed Instances 5.400 giây — kiểm
- topics/py/py-object-model.js: "bản mới nhất ghi -5 tới 1024" cache số nguyên nhỏ — kiểm c-api/long
- topics/py/py-memory-gc.js: "3.14.0–3.14.4 GC incremental; từ 3.14.5 quay về GC thế hệ" — kiểm What's New/changelog
- topics/sd/service-discovery.js: iptables mặc định ở K8s 1.37, bản sau nftables — kiểm
- topics/sd/redis-streams-consumer-groups.js: XREADGROUP CLAIM 8.4, XNACK 8.8, XACKDEL 8.2 — kiểm
- topics/sd/queue.js: BullMQ chạy trên PostgreSQL? — kiểm
- topics/sd/rate-limiting.js: RateLimit header draft -12 (11/2026) — kiểm
- topics/sd/rabbitmq.js: prefetch 100–300, tối đa 2.000 quorum queue không URL
- topics/sd/timing-wheel-delay-queue.js: quorum queue delay sẵn từ RabbitMQ 4.4 — kiểm
- topics/sd/vuln-management.js: CISA BOD 26-04, BOD 22-01 thu hồi, Project Zero 60 ngày từ 2/2/2027 — kiểm
- problems/distributed-queue.js: share group production-ready từ Kafka 4.2 — kiểm
- ~~41 problem: phần why/detail chưa được đọc nội dung~~ (p21)

## p21: dọn việc tồn (2026-12-09)

- Code mẫu: `py-websocket-sse` bọc `send` từng peer trong `try` và gỡ peer chết; `lld-logging-service` không còn chờ queue khi giữ lock (`append` dùng `put_nowait`, chế độ chặn nhả lock rồi mới chờ; `close()` đặt sentinel ngoài lock). Đã chạy lại code và thử 4 thread ghi vào queue 5 chỗ rồi `close()` giữa chừng: không treo.
- 25 bảng `as: "flow"` 3 cột thành `points` + `flow: true`; `check.mjs` báo lỗi bảng flow dưới 4 cột (D3050).
- Đọc cả 49 problem (`hldWhy`, `nfr`, deep, tiers, sim `note`/`detail`/`lesson`). Sửa nhỏ ở khoảng 35 file: chỗ mâu thuẫn giữa deep, tiers và sim (news-feed cursor, top-k bucket hết hạn, uber kênh gửi offer, multi-tenant-auth thứ tự kiểm, calendar-booking chặn trùng chỉ ở DB), phép tính sai chiều (load-test-platform, device-command-sync), bad/good/great không tăng dần (bulk-import-pipeline), claim tuyệt đối thành có điều kiện, số không nguồn đánh dấu ước lượng, emoji và ✓ trong nhãn sim, số kiểu Anh thành kiểu Việt.
- Kiểm thêm theo nguồn: Unleash stickiness 0–100 (đúng); FCM backoff tối thiểu 1 phút khi vượt tốc độ gửi (thêm URL ErrorCode); Cassandra batch có điều kiện chỉ trong một partition (tinder: outbox cùng partition `pairKey`); `Crawl-delay` không có trong RFC 9309; WhatsApp không dedup media theo hash khi có E2EE (Suy luận).
- `check.mjs` bắt thêm trỏ chéo dạng `topic|bài|problem \`id\`` và `sim \`id\``; 13 chỗ đã đổi sang tiêu đề.

Mục còn mở ở p21 đã xử lý ở p22:
- dropbox: thống nhất mô hình mỗi chunk là object riêng theo hash (upload, resume, deep dive, tier); multipart chỉ còn là phương án so sánh.
- robinhood: bảng Execution chỉ nhận report fill; ExecID là 0 với ExecType=I (OnixS FIX 4.4 tag 17).
- tenant-global-search: thay câu mơ hồ về planner bằng lý do cụ thể (xếp hạng chung vẫn phải sort cả tập gộp).
- load-test-platform: trang SRE chỉ nói trung bình che đuôi; ý fan-out đánh dấu Suy luận. metrics-monitoring: URL Mimir hash-ring đúng trang ("committed to Kafka").
- post-search số ứng viên khớp sim (100); online-judge "tổng ~2 s CPU"; calendar-booking great còn 3 câu; bitly đánh dấu Suy luận.
- ✓ và 💥 trong trạng thái sim: giữ (D3060).
