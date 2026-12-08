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
| p17 | arch, cloud, ops | 113 | đang làm |
| p17 | cs | 81 | đang làm |
| sau | code, lld, dsa, py | 154 | chưa |
| sau | beh (phần lớn dự kiến `none`) | 33 | chưa |

## Loại `none` đã quyết

| Topic | Lý do |
|---|---|
| `delivery` | Meta phỏng vấn; đã có bảng flow 6 bước |
| `tech-cheatsheet` | Bảng tra, mỗi dòng độc lập |
| `problem-families` | Bảng tra họ đề |
| `deep-dive-tradeoffs` | Cách trình bày; flow sẵn có đủ |
| `sd-interview-rubric` | Rubric bốn trục, đã là bảng |
| `sd-practice-method` | Vòng luyện đề; flow sẵn có đủ |

## Sim thêm trong p17

Mới: `temporal-flow`, `swim-probe`, `webrtc-call`, `live-migration`, `chandy-lamport`, `tus-resume`, `es-expected-version`,
`kafka-txn-fence`, `inbox-dedup`, `zk-lock`, `flink-checkpoint`.
Gắn thêm topic vào sim có sẵn: `replica-lag` (follower-reads), `hash-ring` (partition-rebalancing), `stampede` (cache-warming-refresh),
`token-bucket` (tenant-quota-fairness), `retry-storm` (metastable-failures), `redlock` (lease-work-distribution), `kafka-group` (kafka-consumer-autoscaling).

## Đề xuất sim chưa làm

`distributed-file-system` (GFS ghi chunk, secondary lỗi), `svc-to-svc-auth` (token exchange), `search-distributed-query` (shard timeout → kết quả thiếu),
`llm-inference-serving` (continuous batching), `data-lakehouse` (hai writer commit Iceberg), `redis-streams-consumer-groups` (XAUTOCLAIM, dead letter),
`webhook-delivery` (endpoint chết, queue riêng mỗi endpoint).
