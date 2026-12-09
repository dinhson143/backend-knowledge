# Bổ sung sơ đồ và mô phỏng cho topic chỉ có chữ (p17)

Người dùng phản hồi (2026-12-08): nhiều bài trong lộ trình chỉ có chữ, ví dụ Temporal Deep Dive không cho thấy kiến trúc.
Yêu cầu: bài cơ chế phải có hình và được giải thích **từng bước**, không chỉ text.

Đo: `node scripts/visual-gaps.mjs` liệt kê topic trong lộ trình chưa có `diagrams` và chưa có sim nào trỏ tới.
Lúc bắt đầu: **515 / 660** topic.

## Chuẩn cho một topic "có hình"

- Sơ đồ SVG theo D11, style như `content/svg/temporal-architecture.svg`: mũi tên chính đánh số, chú giải từng bước ở đáy hình.
- Topic cơ chế có thêm section `flow: true` đi theo đúng các bước đánh số trong hình.
- Cơ chế nhiều máy, có nhánh lỗi: thêm sim (`content/sims/<id>.js`, `topics` chứa id topic).
- Fact trong hình lấy từ nội dung đã có nguồn của topic hoặc tài liệu chính thức; URL ở `source`.
- Loại `none` (không cần hình): bảng tra, meta phỏng vấn; ghi lý do ở bảng dưới.

## Đợt

| Đợt | Phạm vi | Số topic thiếu | Trạng thái |
|---|---|---|---|
| p17 | Thí điểm `temporal` (sơ đồ kiến trúc + sim `temporal-flow` + mục kiến trúc) | 1 | xong |
| p17 | Giai đoạn s1–s5 và svc (System Design): 127 topic có sơ đồ mới, 6 `none`, 11 sim mới, 7 sim có sẵn gắn thêm topic | 133 | xong |
| p17 | arch, cloud, ops: 113 topic có sơ đồ | 113 | xong |
| p17 | cs: 81 topic có sơ đồ | 81 | xong |
| p17 | code, py, lld, dsa: 153 topic có sơ đồ, 2 `none` | 155 | xong |
| p17 | beh: 10 topic có sơ đồ, 23 `none` | 33 | xong |

Kết thúc p17: `node scripts/visual-gaps.mjs` báo **0** topic thiếu; 31 topic `none` ghi lý do trong `scripts/visual-none.mjs`; `check.mjs` báo lỗi topic mới thiếu hình.

Phạm vi: scan chỉ xét topic **chưa có cả** sơ đồ lẫn sim. 145 topic đã có hình trước p17 không được đánh giá lại.

## Loại `none` đã quyết

Danh sách đầy đủ kèm lý do nằm trong `scripts/visual-none.mjs`. Nhóm SD:

| Topic | Lý do |
|---|---|
| `delivery` | Meta phỏng vấn; đã có bảng flow 6 bước |
| `tech-cheatsheet` | Bảng tra, mỗi dòng độc lập |
| `problem-families` | Bảng tra họ đề |
| `deep-dive-tradeoffs` | Cách trình bày; flow sẵn có đủ |
| `sd-interview-rubric` | Rubric bốn trục, đã là bảng |
| `sd-practice-method` | Vòng luyện đề; flow sẵn có đủ |

## Sim thêm trong p17

Mới (15): `temporal-flow`, `swim-probe`, `webrtc-call`, `live-migration`, `chandy-lamport`, `tus-resume`, `es-expected-version`,
`kafka-txn-fence`, `inbox-dedup`, `zk-lock`, `flink-checkpoint`, `pod-shutdown`, `k8s-admission`, `pipe-deadlock`, `asyncio-taskgroup`.
Gắn thêm topic vào sim có sẵn: `replica-lag` (follower-reads), `hash-ring` (partition-rebalancing), `stampede` (cache-warming-refresh),
`token-bucket` (tenant-quota-fairness, lld-rate-limiter), `retry-storm` (metastable-failures, tail-latency), `redlock` (lease-work-distribution), `kafka-group` (kafka-consumer-autoscaling),
`k8s-reconcile` (k8s-operators), `eks-flow` (k8s-ingress-gateway), `seat` (lld-movie-booking), `observer` (patterns-behavioral), `kafka-delivery` (lld-pubsub),
`pod-shutdown` (os-signals-shutdown), `ctx-switch` (thr-green-threads), `fork-exec` (os-memory-overcommit), `deadlock` (conc-livelock-starvation), `queue` (async-backpressure),
`stampede` (async-sync-primitives), `asyncio-taskgroup` (async-cancellation-timeout).

## Sim thêm trong p18

26 sim cho các đề xuất của p17, mỗi sim 2–3 variant (đường đúng và nhánh lỗi), đều chạy hết mọi variant trong Chrome headless không lỗi:
`gfs-write`, `search-scatter-gather`, `llm-continuous-batching`, `iceberg-commit`, `redis-xautoclaim`, `webhook-queues`, `jwks-rotation`,
`canary-abort`, `spot-checkpoint`, `tail-sampling`, `iam-eval`, `k8s-service-path`, `asg-lifecycle`, `token-exchange`, `passkey-phishing`,
`pmtud-blackhole`, `request-smuggling`, `quic-migration`, `grpc-deadline`, `git-rebase-lease`, `atm-withdraw`, `scheduler-condvar`,
`async-logger`, `locker-expiry`, `ws-broadcast`, `process-pool-pickle`.

Còn mở: code mẫu của `py-websocket-sse` gửi cho từng peer mà không bắt lỗi (sim `ws-broadcast` dùng đúng chỗ này làm nhánh lỗi);
code mẫu của `lld-logging-service` gọi `q.put` khi đang giữ lock (nghi chặn `close()` khi `block=True` và queue đầy, chưa chạy thử).
