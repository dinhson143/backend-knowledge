# Bản đồ layout: bảng hay flow cho từng section (D650–D653)

Tiêu chí: `docs/writing-flow.md` mục 'Chọn bảng hay flow'. Phân loại bằng cách đọc cấu trúc từng topic (tên section, nhãn cột, tiêu đề từng ý) rồi gán tay; chỉ có phần 'bảng so sánh hay bảng thường' dùng quy tắc theo nhãn cột. Dữ liệu máy đọc: `docs/proposals/layout-map.json` (`{topicId: [{section, part, current, layout, change}]}`; khoá `p/<id>` cho 13 problem).

Layout: **flow** (rail số, có thứ tự), **bảng** (tra cứu, ý ngang hàng nhiều thuộc tính), **bảng-so-sánh** (cột là phương án hoặc cột Ưu/Nhược; hiện render như bảng, chờ `compare:true`), **danh sách** (ý ngang hàng không so sánh được, không rail), code (giữ nguyên).

## Thống kê

251 topic, 706 section có nội dung chữ (không tính 186 section code). Một section vừa có points vừa có bảng tính hai lần.

Layout đề xuất:

| Layout | Số section |
|---|---|
| danh sách | 339 |
| bảng | 198 |
| bảng-so-sánh | 133 |
| flow | 33 |
| bỏ | 3 |

Cách render hiện tại:

| Hiện tại | Số section |
|---|---|
| rail-chấm | 367 |
| bảng | 331 |
| flow | 5 |
| flow-bảng | 3 |

Section đang dùng SAI kiểu: **394** trên 706 (56%).

| Loại sai | Số section | Cách sửa |
|---|---|---|
| A. luồng đang là bảng | 24 | dữ liệu: thêm `as:"flow"` + `flow:true` (nếu ở cấp topic thì chuyển vào `sections`) |
| B. luồng đang là rail chấm | 4 | dữ liệu: thêm `flow:true` |
| C. liệt kê/so sánh đang là flow-bảng | 3 | dữ liệu: bỏ `as:"flow"` |
| D. liệt kê khái niệm đang là rail chấm | 21 | dữ liệu: chuyển `points` thành `table` |
| E. danh sách ngang hàng đang là rail chấm | 339 | renderer: đổi mặc định, không sửa dữ liệu |
| F. points rỗng | 3 | dữ liệu: xoá `points: []` |

Ưu tiên theo topic: P0 = 30 topic (luồng thật bị đặt thành bảng/rail chấm, hoặc flow dùng sai cho liệt kê), P1 = 20 (liệt kê khái niệm cần chuyển points thành bảng), P2 = 201 (chỉ cần renderer đổi mặc định hoặc xoá points rỗng), — = 0 (đã đúng).

Ghi chú: loại E chiếm gần hết số sai nhưng sửa một lần ở renderer (mục cuối). Việc đáng làm theo dữ liệu là loại A, B, C (P0) và D (P1).

## Quy ước cột

Số đầu mỗi section là chỉ số trong topic (theo thứ tự render: points cấp topic, bảng cấp topic, bảng phụ, rồi `sections`). `(ý)` là `points`, `(bảng)` là `table`. Chữ `đang X` chỉ hiện khi layout đề xuất khác cách render hiện tại. Ưu tiên P0/P1/P2 theo mức dùng sai kiểu hiện tại.

## Track `sd` (91 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `delivery` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: khung 6 bước phỏng vấn, đi theo thứ tự | P0 |
| `networking` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: giao thức và khái niệm mạng cùng loại dạng 'Tên — nghĩa' | P1 |
| `api-design` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `data-modeling` | 0. Kiến thức cốt lõi (ý) → **flow** (đang rail-chấm) | Kiến thức cốt lõi: các bước 1 tới 6 của quy trình mô hình hoá dữ liệu | P0 |
| `indexing` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `caching` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | Kiến thức cốt lõi: cache-aside, eviction, stampede, hot key là khái niệm ngang hàng | P1 |
| `sharding` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | Kiến thức cốt lõi: partitioning ngang/dọc, thách thức là khái niệm ngang hàng | P1 |
| `consistent-hashing` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: mục tiêu, virtual nodes, replication là khái niệm ngang hàng | P1 |
| `cap` | 0. Khi mạng đứt thì chuyện gì xảy ra (ý) → **flow**<br>1. Nguyên lý và mở rộng của CAP (ý) → **danh sách** (đang rail-chấm)<br>2. Các mức consistency (bảng) → **bảng-so-sánh** (đang flow-bảng) | Các mức consistency: các mức consistency là các lựa chọn so sánh theo đảm bảo và ví dụ, không phải bước | P0 |
| `numbers` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `core-db` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Isolation levels (bảng) → **bảng-so-sánh** | Kiến thức cốt lõi: bốn chữ ACID là bốn khái niệm ngang hàng | P1 |
| `blob` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: durability, scalability, security là thuộc tính ngang hàng | P1 |
| `pattern-blobs` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: xin upload, cấp URL, gửi byte, báo xong: đường upload | P0 |
| `search` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: inverted index, tokenization, stemming, fuzzy là thuật ngữ ngang hàng | P1 |
| `pattern-proximity` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Điểm tĩnh hay điểm di chuyển (bảng) → **bảng-so-sánh** | — | P2 |
| `queue` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: usage, ordering, retry, DLQ, backpressure là khái niệm ngang hàng | P1 |
| `streams` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: khái niệm stream ngang hàng (khác queue, compaction, event sourcing) | P1 |
| `dist-lock` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dist-cache` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: write strategy, invalidation, eviction là khái niệm ngang hàng | P1 |
| `lb-gateway-cdn` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: các loại LB và thuật toán là liệt kê loại | P1 |
| `patterns` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: tên pattern ngang hàng, mỗi cái một định nghĩa | P1 |
| `kafka` | 0. Mô hình tư duy (bảng) → **bảng** (đang flow-bảng)<br>1. Đường ghi: producer → broker (ý) → **flow**<br>2. Đường ghi: producer → broker (bảng) → **bảng-so-sánh**<br>3. Đường đọc: consumer group (ý) → **flow**<br>4. Vận hành consumer group (ý) → **danh sách** (đang rail-chấm)<br>5. Delivery semantics (bảng) → **bảng-so-sánh**<br>6. Lưu trữ: retention và compaction (ý) → **danh sách** (đang rail-chấm)<br>7. Vì sao Kafka nhanh (ý) → **danh sách** (đang rail-chấm)<br>8. Câu hỏi hay bị hỏi sâu (ý) → **danh sách** (đang rail-chấm)<br>9. Kafka hay lựa chọn khác? (bảng) → **bảng-so-sánh** | Mô hình tư duy: định nghĩa các khái niệm Broker, Topic, Partition, Offset: liệt kê, không nối tiếp; đường đi đã có ở 'Đường ghi/Đường đọc' | P0 |
| `apache-flink` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `redis` | 0. Cấu trúc dữ liệu → bài toán (bảng) → **bảng**<br>1. Vì sao nhanh và atomic (ý) → **danh sách** (đang rail-chấm)<br>2. Pattern hay dùng trong phỏng vấn (bảng) → **bảng-so-sánh**<br>3. TTL & eviction (ý) → **danh sách** (đang rail-chấm)<br>4. TTL & eviction (bảng) → **bảng-so-sánh**<br>5. Persistence (bảng) → **bảng-so-sánh**<br>6. High availability & scale (ý) → **danh sách** (đang rail-chấm)<br>7. Câu hỏi hay bị hỏi sâu (ý) → **danh sách** (đang rail-chấm)<br>8. Redis hay lựa chọn khác? (ý) → **danh sách** (đang rail-chấm)<br>9. Redis hay lựa chọn khác? (bảng) → **bảng-so-sánh** | — | P2 |
| `tech-cheatsheet` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `bigdata-ds` | 0. Kiến thức cốt lõi (ý) → **bỏ** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | Kiến thức cốt lõi: xoá points rỗng | P2 |
| `replication` | 0. Các công nghệ đã học replicate thế (bảng) → **bảng**<br>1. Ba mô hình replication (bảng) → **bảng-so-sánh** (đang flow-bảng)<br>2. Đồng bộ hay bất đồng bộ trong Post (ý) → **danh sách** (đang rail-chấm)<br>3. Replica lag làm đọc sai (ý) → **danh sách** (đang rail-chấm)<br>4. Chữa read-your-writes bằng LSN (Po (ý) → **flow**<br>5. Failover (ý) → **flow**<br>6. Split brain (ý) → **danh sách** (đang rail-chấm)<br>7. Quorum và xung đột khi nhiều nơi c (ý) → **danh sách** (đang rail-chấm)<br>8. Replication không thay backup (ý) → **danh sách** (đang rail-chấm) | Ba mô hình replication: ba mô hình replication so sánh theo ai nhận ghi, hợp khi, cái giá | P0 |
| `resilience` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `idempotency` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `pattern-multi-step` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Orchestration hay choreography (bảng) → **bảng-so-sánh** | — | P2 |
| `pattern-scaling-reads` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn tầng theo dữ liệu (bảng) → **bảng** | — | P2 |
| `pattern-scaling-writes` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn theo dạng tải ghi (bảng) → **bảng** | — | P2 |
| `pattern-realtime` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn kênh (bảng) → **bảng** | — | P2 |
| `pattern-long-tasks` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Báo trạng thái cho client (bảng) → **bảng-so-sánh** | Kiến thức cốt lõi: nhận việc, queue, worker, báo trạng thái: đường đi của một job | P0 |
| `wf-chain` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Cùng ý, khác tên (bảng) → **bảng** | — | P2 |
| `wf-fan-out-fan-in` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Cùng ý, khác tên (bảng) → **bảng** | — | P2 |
| `wf-map-batch` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Cùng ý, khác tên (bảng) → **bảng** | — | P2 |
| `wf-branch-wait` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chờ bằng gì (bảng) → **bảng-so-sánh** | — | P2 |
| `wf-dag` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. DAG pipeline hay workflow nghiệp v (bảng) → **bảng-so-sánh** | — | P2 |
| `outbox-cdc` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `durable-execution` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Các lựa chọn (bảng) → **bảng** | — | P2 |
| `job-scheduling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `temporal` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `observability` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Mỗi số 9 cho phép bao nhiêu thời g (bảng) → **bảng**<br>3. Log ở mức code (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `incident-response` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `db-isolation-anomalies` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Anomaly nào, chặn bằng gì (bảng) → **bảng-so-sánh** | — | P2 |
| `auth` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn luồng OAuth 2.0 / OIDC theo l (bảng) → **bảng**<br>3. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `authz-models` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `db-query-tuning` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Quy trình sửa một truy vấn chậm (ý) → **flow** (đang rail-chấm) | Quy trình sửa một truy vấn chậm: 5 bước sửa truy vấn chậm đã đánh số; Quy trình sửa một truy vấn c: thêm flow:true | P0 |
| `db-join-algorithms` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: so plan và kiểm tra thống k (code) → **code** | — | P2 |
| `id-generation` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `multi-region` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `db-locking` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `consensus` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Consensus dùng ở đâu (bảng) → **bảng** | — | P2 |
| `zookeeper-etcd` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `pattern-contention` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn cái nào (bảng) → **bảng** | — | P2 |
| `vector-search` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `graph-db` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: cùng một ý, hai ngôn ngữ (code) → **code**<br>3. Duyệt đồ thị bằng SQL, có chặn vòn (code) → **code** | — | P2 |
| `deployment-safety` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `sync-vs-async-comm` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn theo từng bước của một luồng  (bảng) → **bảng**<br>3. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `service-discovery` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Client-side discovery tối giản (Py (code) → **code**<br>3. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `rate-limiting` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Token bucket và sliding window cou (code) → **code**<br>3. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `api-gateway-bff` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. API composition có timeout và resp (code) → **code**<br>3. Gateway, load balancer, service me (bảng) → **bảng**<br>4. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `service-decomposition` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `strangler-fig` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: bốn giai đoạn chuyển hệ cũ sang mới theo thứ tự | P0 |
| `service-mesh` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `event-driven-architecture` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `cqrs` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `contract-testing` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: bốn bước Pact nối tiếp (consumer test, đẩy pact, verify, can-i-deploy) | P0 |
| `twelve-factor-config` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `ml-basics-for-swe` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: precision và recall đổi the (code) → **code** | — | P2 |
| `ml-serving` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: micro-batcher bằng asyncio  (code) → **code** | — | P2 |
| `llm-app-architecture` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Stream SSE trông thế nào (ý) → **danh sách** (đang rail-chấm)<br>3. Stream SSE trông thế nào (code) → **code** | Kiến thức cốt lõi: chunk, embed, retrieve, augment: pipeline RAG | P0 |
| `secrets-management` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: vòng đời secret: tạo, cấp, xoay, thu hồi | P0 |
| `db-sql-handwriting` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: ba câu hay gặp (code) → **code** | — | P2 |
| `storage-engines` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `db-mvcc` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: đọc không chờ ghi (PostgreS (code) → **code** | — | P2 |
| `nosql-data-modeling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: đơn hàng của user, mới nhất (bảng) → **bảng**<br>3. Partition key nào gây hot partitio (bảng) → **bảng** | — | P2 |
| `postgresql` | 0. MVCC và VACUUM (ý) → **danh sách** (đang rail-chấm)<br>1. Kiểm tra bảng phình và wraparound (code) → **code**<br>2. Chọn loại index (ý) → **danh sách** (đang rail-chấm)<br>3. Chọn loại index (bảng) → **bảng-so-sánh**<br>4. Replication và giới hạn scale (ý) → **danh sách** (đang rail-chấm)<br>5. Replication và giới hạn scale (bảng) → **bảng-so-sánh** | — | P2 |
| `dist-failure-models` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `linearizability` | 0. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>1. Linearizable khác serializable (ý) → **danh sách** (đang rail-chấm)<br>2. Làm read-your-writes khi đọc từ re (ý) → **danh sách** (đang rail-chấm)<br>3. Vì sao linearizable chậm và cái gì (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `crdt-conflict-resolution` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `gossip-failure-detection` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `dynamodb` | 0. Mô hình dữ liệu và giới hạn (ý) → **danh sách** (đang rail-chấm)<br>1. Mô hình dữ liệu và giới hạn (bảng) → **bảng**<br>2. GSI hay LSI (ý) → **danh sách** (đang rail-chấm)<br>3. GSI hay LSI (bảng) → **bảng-so-sánh**<br>4. Query một GSI, điểm cao nhất trước (code) → **code**<br>5. Capacity, hot partition, transacti (ý) → **danh sách** (đang rail-chấm)<br>6. Khi nào không chọn DynamoDB (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `cassandra` | 0. Ring, replication, consistency lev (ý) → **danh sách** (đang rail-chấm)<br>1. Ring, replication, consistency lev (bảng) → **bảng-so-sánh**<br>2. Đường ghi, đường đọc, sửa lệch (ý) → **danh sách** (đang rail-chấm)<br>3. Thiết kế bảng theo query (ý) → **danh sách** (đang rail-chấm)<br>4. Ví dụ CQL: tin nhắn của một cuộc c (code) → **code**<br>5. Tombstone (ý) → **danh sách** (đang rail-chấm) | Đường ghi, đường đọc, sửa lệch: đường ghi và đường đọc mỗi cái là một ý; nếu viết lại nên tách flow cho đường ghi | P2 |
| `distributed-transactions` | 0. 2PC chạy thế nào (ý) → **danh sách** (đang rail-chấm)<br>1. 2PC chạy thế nào (bảng) → **flow** (đang bảng)<br>2. 2PC trong PostgreSQL (ý) → **danh sách** (đang rail-chấm)<br>3. 2PC trong PostgreSQL (code) → **code**<br>4. Spanner: 2PC trên nhóm Paxos và Tr (ý) → **danh sách** (đang rail-chấm)<br>5. Giữa các service: saga thay 2PC (ý) → **danh sách** (đang rail-chấm)<br>6. Giữa các service: saga thay 2PC (bảng) → **bảng-so-sánh** | 2PC chạy thế nào: 2PC có hai pha nối tiếp (prepare rồi commit) | P0 |
| `olap-columnar` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Đưa dữ liệu sang kho analytics (ý) → **danh sách** (đang rail-chấm)<br>3. Đưa dữ liệu sang kho analytics (bảng) → **bảng-so-sánh** | — | P2 |
| `time-series-db` | 0. Prometheus lưu thế nào (ý) → **danh sách** (đang rail-chấm)<br>1. High cardinality (ý) → **danh sách** (đang rail-chấm)<br>2. Giữ dữ liệu 1 năm mà không phình (bảng) → **bảng-so-sánh**<br>3. Vì sao không lưu metric vào Postgr (bảng) → **bảng-so-sánh** | Prometheus lưu thế nào: đường lưu mẫu (memory, WAL, khối 2 giờ) có thứ tự nhưng chung với retention: tách khi viết lại | P2 |
| `elasticsearch` | 0. Shard, replica, đường ghi và đọc (ý) → **danh sách** (đang rail-chấm)<br>1. Refresh: vì sao ghi xong chưa tìm  (ý) → **danh sách** (đang rail-chấm)<br>2. Mapping và relevance (ý) → **danh sách** (đang rail-chấm)<br>3. Chọn số shard (bảng) → **bảng**<br>4. Đồng bộ DB với ES (ý) → **danh sách** (đang rail-chấm)<br>5. Đồng bộ DB với ES (bảng) → **bảng-so-sánh** | Shard, replica, đường ghi và đọc: đường ghi và đọc là hai ý, chưa đủ bước để thành flow | P2 |
| `batch-processing` | 0. MapReduce (ý) → **flow** (đang rail-chấm)<br>1. Spark: transformation, action, shu (ý) → **danh sách** (đang rail-chấm)<br>2. Ví dụ PySpark: đếm lượt xem theo v (code) → **code**<br>3. Data skew (ý) → **danh sách** (đang rail-chấm)<br>4. Batch hay stream (ý) → **danh sách** (đang rail-chấm)<br>5. Batch hay stream (bảng) → **bảng-so-sánh** | MapReduce: Map rồi Shuffle rồi Reduce; Combiner là tối ưu, nên tách thành ý riêng | P0 |
| `data-pipelines` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |

## Track `arch` (3 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `code-architecture` | 0. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>1. Hexagonal, Onion, Clean khác nhau  (ý) → **bảng** (đang rail-chấm)<br>2. Cấu trúc thư mục ví dụ (bảng) → **bảng**<br>3. Chọn thế nào (ý) → **danh sách** (đang rail-chấm) | Hexagonal, Onion, Clean khác nhau ở đâu?: Hexagonal, Onion, Clean là ba đối tượng so sánh theo cùng tiêu chí; Hexagonal, Onion, Clean khác: chuyển points thành table (Khái niệm | Là gì) | P1 |
| `system-architecture` | 0. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>1. Những điều hay bị hỏi (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dev-methods` | 0. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>1. Chúng kết hợp với nhau thế nào (ý) → **danh sách** (đang rail-chấm)<br>2. DDD: các khái niệm cần biết (bảng) → **bảng**<br>3. Không phải phương pháp code nhưng  (ý) → **bảng** (đang rail-chấm) | Không phải phương pháp code nhưng hay bị hỏi: Agile, XP, Pair, Trunk-based là liệt kê thuật ngữ; Không phải phương pháp code : chuyển points thành table (Khái niệm | Là gì) | P1 |

## Track `beh` (6 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `beh-star-stories` | 0. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>1. Chọn câu chuyện nào (ý) → **danh sách** (đang rail-chấm)<br>2. Ngân hàng câu chuyện: một bảng ché (ý) → **danh sách** (đang rail-chấm)<br>3. Ngân hàng câu chuyện: một bảng ché (bảng) → **bảng**<br>4. Ví dụ mẫu ngắn (bảng) → **bảng**<br>5. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | Kiến thức cốt lõi: S, T, A, R là thứ tự kể | P0 |
| `beh-common-questions` | 0. Kiến thức cốt lõi (bảng) → **bảng**<br>1. Ba câu trả lời mẫu (rút gọn) (bảng) → **bảng**<br>2. Câu hỏi đào sâu nên chuẩn bị sẵn (ý) → **danh sách** (đang rail-chấm)<br>3. Không có câu chuyện phù hợp thì sa (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `beh-project-deep-dive` | 0. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>1. Các con số nên thuộc về hệ thống c (ý) → **bảng** (đang rail-chấm)<br>2. Ví dụ khung: chuyển gửi thông báo  (bảng) → **bảng**<br>3. Khi bị hỏi tới chỗ bạn không biết (ý) → **danh sách** (đang rail-chấm)<br>4. Bảo mật thông tin (ý) → **danh sách** (đang rail-chấm) | Kiến thức cốt lõi: thứ tự kể một dự án (bối cảnh, kiến trúc, vai trò, quyết định); Các con số nên thuộc về hệ thống của bạn: bốn nhóm con số (tải, dữ liệu, chất lượng, con người) ngang hàng; Các con số nên thuộc về hệ t: chuyển points thành table (Khái niệm | Là gì) | P0 |
| `beh-interview-process` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Cấp độ đổi kỳ vọng thế nào (bảng) → **bảng** | — | P2 |
| `beh-self-intro` | 0. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>1. Ví dụ khung 2 phút của một kỹ sư b (ý) → **flow** (đang rail-chấm)<br>2. Câu hỏi ngược cho interviewer (ý) → **danh sách** (đang rail-chấm) | Kiến thức cốt lõi: khung giới thiệu 2 phút nói theo thứ tự; Ví dụ khung 2 phút của một kỹ sư backend: ví dụ 2 phút nói theo thứ tự nền tảng, điểm nổi bật, vì sao hợp; Ví dụ khung 2 phút của một k: thêm flow:true | P0 |
| `beh-senior-signals` | 0. Kiến thức cốt lõi (bảng) → **bảng**<br>1. Bốn loại chuyện cần có (ý) → **bảng** (đang rail-chấm)<br>2. Câu luyện (site tự soạn) (ý) → **danh sách** (đang rail-chấm) | Bốn loại chuyện cần có: bốn loại chuyện (scope, ảnh hưởng, mentoring, quyết định) ngang hàng | P1 |

## Track `cloud` (8 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `container-basics` | 0. Container và VM (bảng) → **bảng-so-sánh**<br>1. Namespace: process thấy gì (bảng) → **bảng**<br>2. Cgroup: dùng được bao nhiêu (ý) → **danh sách** (đang rail-chấm)<br>3. Image, layer và container layer (ý) → **danh sách** (đang rail-chấm)<br>4. Chuẩn OCI và ai chạy container (ý) → **danh sách** (đang rail-chấm)<br>5. Bảo mật ở mức cần nói trong phỏng  (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dockerfile` | 0. Dockerfile mẫu, từng dòng (code) → **code**<br>1. File .dockerignore đi kèm (ý) → **danh sách** (đang rail-chấm)<br>2. Những lỗi hay gặp và cách sửa (bảng) → **bảng**<br>3. HEALTHCHECK và tín hiệu dừng (ý) → **danh sách** (đang rail-chấm)<br>4. Quy trình build lại và cache (bảng) → **bảng** | — | P2 |
| `k8s-core` | 0. Kiến trúc: control plane và node (bảng) → **bảng**<br>1. Reconcile loop: khai báo thay vì r (ý) → **danh sách** (đang rail-chấm)<br>2. Pod: đơn vị chạy nhỏ nhất (ý) → **danh sách** (đang rail-chấm)<br>3. Deployment → ReplicaSet → Pod (ý) → **danh sách** (đang rail-chấm)<br>4. Service: địa chỉ ổn định cho một n (bảng) → **bảng-so-sánh**<br>5. Ingress hay Gateway API (bảng) → **bảng-so-sánh**<br>6. ConfigMap và Secret (ý) → **danh sách** (đang rail-chấm)<br>7. Namespace và RBAC (ý) → **danh sách** (đang rail-chấm)<br>8. Các workload khác (bảng) → **bảng** | Reconcile loop: khai báo thay vì ra lệnh: reconcile là vòng lặp; hiện mỗi ý là một khía cạnh, giữ danh sách | P2 |
| `ecs` | 0. Khái niệm cốt lõi (bảng) → **bảng**<br>1. Fargate hay EC2? (bảng) → **bảng-so-sánh**<br>2. Networking, deploy, scaling (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `eks` | 0. Kiến trúc: control plane và data p (bảng) → **bảng**<br>1. Object Kubernetes: phần riêng trên (ý) → **danh sách** (đang rail-chấm)<br>2. Object Kubernetes: phần riêng trên (bảng) → **bảng**<br>3. Networking & phân quyền (ý) → **danh sách** (đang rail-chấm)<br>4. Scaling 2 lớp: pod và node (ý) → **danh sách** (đang rail-chấm)<br>5. Cái giá vận hành (ý) → **danh sách** (đang rail-chấm)<br>6. Câu hỏi hay bị hỏi sâu (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `ecs-vs-eks` | 0. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>1. Tình huống → lựa chọn (bảng) → **bảng**<br>2. Trả lời trong phỏng vấn (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `k8s-operations` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Manifest mẫu: Deployment + HPA + P (code) → **code**<br>3. StatefulSet: khi mỗi pod có danh t (bảng) → **bảng**<br>4. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `image-delivery` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Pipeline tối giản (shell, chạy tro (code) → **code**<br>3. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | Kiến thức cốt lõi: build, tag, push, scan: pipeline giao image | P0 |

## Track `code` (15 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `code-interview-communication` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Câu nói mẫu theo tình huống (bảng) → **bảng**<br>3. Checklist trước khi nói "xong" (ý) → **danh sách** (đang rail-chấm) | Kiến thức cốt lõi: nhịp 4 bước của một bài code | P0 |
| `code-language-choice` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. 8 cấu trúc phải thuộc, theo ngôn n (bảng) → **bảng-so-sánh** | — | P2 |
| `code-clean-naming` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Trước và sau khi tách (bảng) → **bảng** | — | P2 |
| `code-error-handling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ Python: từ nuốt lỗi tới xử l (bảng) → **bảng** | — | P2 |
| `code-defensive-validation` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: parse ở biên thành k (code) → **code** | — | P2 |
| `code-immutability` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ Python: aliasing bug và cách (code) → **code** | — | P2 |
| `code-fp-vs-oop` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: kế thừa sang composi (code) → **code** | — | P2 |
| `code-api-design-code` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: đổi chữ ký mà không  (code) → **code** | — | P2 |
| `code-testing-fundamentals` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Test double: năm loại (bảng) → **bảng-so-sánh**<br>3. Ví dụ Python: fake thay vì mock (code) → **code** | — | P2 |
| `code-testable-design` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: từ phụ thuộc cứng sa (code) → **code** | — | P2 |
| `code-debugging` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Bẫy hay gặp (ý) → **danh sách** (đang rail-chấm) | Kiến thức cốt lõi: đọc lỗi, tái hiện, thu hẹp, giả thuyết: quy trình debug | P0 |
| `code-refactoring` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: Extract Function có  (code) → **code** | — | P2 |
| `code-review` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `code-complexity-perf` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: đo trước, đổi cấu tr (code) → **code** | — | P2 |
| `code-secure-coding` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ Python: SQL injection và các (code) → **code** | — | P2 |

## Track `cs` (63 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `net-url-to-page` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: từ nhập URL tới vẽ trang là chuỗi bước 1–8 | P0 |
| `os-process-lifecycle` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Trên Linux và trong các ngôn ngữ (bảng) → **bảng** | Kiến thức cốt lõi: fork, execve, waitpid, exit là vòng đời process | P0 |
| `thr-thread-vs-process` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Mỗi ngôn ngữ chọn gì (bảng) → **bảng** | — | P2 |
| `os-context-switch` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Giảm context switch trong thực tế (bảng) → **bảng** | — | P2 |
| `os-memory-layout` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Mỗi ngôn ngữ đặt dữ liệu ở đâu (bảng) → **bảng** | — | P2 |
| `os-virtual-memory` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Tác động thực tế lên backend (bảng) → **bảng** | — | P2 |
| `os-syscall-kernel-mode` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Đo: ghi từng byte có và không có b (ý) → **danh sách** (đang rail-chấm)<br>3. Đo: ghi từng byte có và không có b (code) → **code** | Kiến thức cốt lõi: một syscall đi qua wrapper, vào kernel, đổi ngữ cảnh, làm việc, quay về | P0 |
| `os-scheduling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn công cụ theo triệu chứng (bảng) → **bảng** | — | P2 |
| `code-memory-gc` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Refcount và vòng tham chiếu, chạy  (ý) → **danh sách** (đang rail-chấm)<br>3. Refcount và vòng tham chiếu, chạy  (code) → **code** | — | P2 |
| `thr-io-vs-cpu-bound` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn công cụ theo tải (Python) (bảng) → **bảng-so-sánh** | — | P2 |
| `thr-thread-pool` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Python: pool có backpressure (code) → **code** | — | P2 |
| `io-connection-pool` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: pool tối giản bằng queue, t (code) → **code** | — | P2 |
| `thr-green-threads` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. So sánh nhanh khi phỏng vấn (bảng) → **bảng** | — | P2 |
| `thr-goroutine-channel` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Pipeline có fan-out, fan-in và huỷ (code) → **code** | — | P2 |
| `os-file-descriptors` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Chẩn đoán "too many open files" (code) → **code** | — | P2 |
| `io-blocking-models` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Một event loop tối giản bằng `sele (code) → **code** | — | P2 |
| `io-epoll-kqueue` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Vòng lặp edge-triggered (C, Linux) (code) → **code** | — | P2 |
| `io-reactor-proactor` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Reactor tối giản với Python `selec (code) → **code** | — | P2 |
| `io-buffering-fsync` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Database chọn mức bền thế nào (bảng) → **bảng-so-sánh**<br>3. Ghi file an toàn khi mất điện (code) → **code** | Kiến thức cốt lõi: đường ghi từ buffer thư viện qua page cache xuống đĩa | P0 |
| `os-ipc` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: pipe và shared memory bằng  (code) → **code** | — | P2 |
| `os-signals-shutdown` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Python: dừng gọn một worker asynci (code) → **code** | Kiến thức cốt lõi: ý đầu là chuỗi dừng pod (preStop, TERM, grace, KILL): tách thành section flow riêng khi viết lại | P2 |
| `conc-race-condition` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Python: sai và sửa (bảng) → **bảng** | — | P2 |
| `conc-livelock-starvation` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `conc-atomic-cas` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Chọn công cụ (bảng) → **bảng** | — | P2 |
| `conc-memory-model` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Python: publish dữ liệu bằng `thre (code) → **code**<br>3. Bạn cần gì → dùng gì (bảng) → **bảng-so-sánh** | — | P2 |
| `conc-monitor-rwlock` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Lock striping: N lock cho một map  (code) → **code** | — | P2 |
| `conc-thread-safe-collections` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Python: đếm theo key có lock, duyệ (code) → **code** | — | P2 |
| `conc-producer-consumer` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Bounded blocking queue: một lock,  (code) → **code**<br>3. Producer có timeout, dừng bằng `Qu (code) → **code** | — | P2 |
| `conc-parallelism-amdahl` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Tính trần tăng tốc (code) → **code** | — | P2 |
| `conc-classic-problems` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. In theo lượt: N thread luân phiên  (code) → **code**<br>3. Producer–consumer với `queue.Queue (code) → **code**<br>4. Bounded blocking queue tự viết: mộ (code) → **code**<br>5. Readers–writers lock (ưu tiên writ (code) → **code**<br>6. Dining philosophers: lock ordering (code) → **code**<br>7. Rate limiter thread-safe (token bu (code) → **code**<br>8. Bài LeetCode tiêu biểu (mục Concur (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `conc-testing-debugging` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Stress test lộ check-then-act, kèm (code) → **code** | — | P2 |
| `async-concurrency-models` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Chọn mô hình cho một service (bảng) → **bảng** | — | P2 |
| `async-event-loop` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Event loop trong các runtime (ý) → **danh sách** (đang rail-chấm)<br>3. Event loop trong các runtime (bảng) → **bảng** | Kiến thức cốt lõi: một vòng event loop: chờ I/O, đưa vào ready queue, chạy | P0 |
| `async-callback-promise-await` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Cùng một việc, ba cách viết (Pytho (bảng) → **bảng** | — | P2 |
| `async-microtask-queue` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Đoán thứ tự (chạy bằng `node file. (code) → **code** | — | P2 |
| `async-coroutine` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Coroutine trong các ngôn ngữ (ý) → **danh sách** (đang rail-chấm)<br>3. Coroutine trong các ngôn ngữ (bảng) → **bảng** | — | P2 |
| `async-future-combinators` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Python: `gather` để việc khác chạy (code) → **code** | — | P2 |
| `async-error-handling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Python: fire-and-forget có chủ và  (code) → **code** | — | P2 |
| `async-cancellation-timeout` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ba mẫu hay dùng (bảng) → **bảng-so-sánh** | — | P2 |
| `async-structured-concurrency` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Python: một con lỗi, anh em bị huỷ (code) → **code** | — | P2 |
| `async-backpressure` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Dấu hiệu thiếu backpressure (bảng) → **bảng** | — | P2 |
| `async-blocking-in-loop` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: đo độ trễ của loop khi chặn (code) → **code**<br>3. Ví dụ: chia nhỏ vòng lặp trong Nod (code) → **code** | — | P2 |
| `async-sync-primitives` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Python: race qua `await`, sửa bằng (code) → **code** | — | P2 |
| `conc-actor-model` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Python asyncio: actor với mailbox  (code) → **code** | — | P2 |
| `net-tcp-deep` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ước lượng: một kết nối đi nhanh tớ (ý) → **danh sách** (đang rail-chấm)<br>3. Ví dụ: tuỳ chọn socket hay dùng (P (code) → **code** | — | P2 |
| `net-http-versions` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ảnh hưởng tới thiết kế backend (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `net-tls` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Ví dụ: context TLS phía client và  (code) → **code** | Kiến thức cốt lõi: bắt tay TLS 1.3 là chuỗi tin nhắn đánh số | P0 |
| `hw-numbers-float` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: float, Decimal và integer t (code) → **code** | — | P2 |
| `net-dns-deep` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: tra cứu bằng dig (code) → **code** | — | P2 |
| `net-sockets` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: xem các giới hạn trên Linux (code) → **code** | — | P2 |
| `net-http-semantics` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Cache-Control hay dùng (bảng) → **bảng** | — | P2 |
| `net-cors-cookies` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `hw-text-encoding` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: đếm và chuẩn hoá trong Pyth (code) → **code** | — | P2 |
| `pl-compile-vs-interpret` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: một dòng Python đi qua AST  (code) → **code** | — | P2 |
| `pl-parsing-ast` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: calculator bằng recursive d (code) → **code** | — | P2 |
| `sec-crypto-primitives` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: thư viện chuẩn Python (hash (code) → **code**<br>3. Ví dụ: AEAD và chữ ký bằng thư việ (code) → **code** | — | P2 |
| `sec-web-attacks` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: chặn SSRF tới địa chỉ không (code) → **code** | — | P2 |
| `hw-cpu-execution` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: mô phỏng bộ đoán nhánh (Pyt (code) → **code** | — | P2 |
| `pl-regex-automata` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: đếm bước backtracking và mô (code) → **code** | — | P2 |
| `pl-linking-loading` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: đọc tag của wheel và hậu tố (code) → **code** | — | P2 |
| `sec-threat-modeling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `net-ip-subnet-nat` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: chia VPC /16 thành subnet / (code) → **code** | — | P2 |
| `tools-unix-shell` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: top IP trong access log (ba (code) → **code** | — | P2 |

## Track `dsa` (20 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `bigo` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `dsa-recursion` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: đệ quy chia đôi (lũy thừ (code) → **code**<br>3. Template: đổi đệ quy sang vòng lặp (code) → **code**<br>4. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>5. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `ds` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: danh sách cấu trúc dữ liệu, mỗi cái một mô tả | P1 |
| `dsa-arrays-hashing` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: tra phần bù (Two Sum) (code) → **code**<br>3. Template: nhóm theo key (Group Ana (code) → **code**<br>4. Template: tập đã gặp (Longest Cons (code) → **code**<br>5. Độ phức tạp (bảng) → **bảng**<br>6. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>7. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-linked-list` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: node, đảo list, ghép hai (code) → **code**<br>3. Template: xoá node thứ n từ cuối ( (code) → **code**<br>4. Độ phức tạp (bảng) → **bảng**<br>5. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>6. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-stack-monotonic` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: stack cho ngoặc lồng nha (code) → **code**<br>3. Template: monotonic stack giảm dần (code) → **code**<br>4. Template: monotonic stack tăng dần (code) → **code**<br>5. Độ phức tạp (bảng) → **bảng**<br>6. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>7. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-heap-topk` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: top-K bằng min-heap cỡ k (code) → **code**<br>3. Template: K-way merge (trộn k link (code) → **code**<br>4. Template: median của luồng số bằng (code) → **code**<br>5. Độ phức tạp (bảng) → **bảng**<br>6. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>7. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `algo` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: danh sách thuật toán, mỗi cái một mô tả | P1 |
| `dsa-trees` | 0. Kiến thức cốt lõi (bảng) → **bảng**<br>1. Template: DFS đệ quy (chiều cao) (code) → **code**<br>2. Template: BFS theo tầng (code) → **code**<br>3. Template: kiểm tra BST bằng khoảng (code) → **code**<br>4. Template: LCA của binary tree (code) → **code**<br>5. Template: inorder lặp (nhỏ thứ k t (code) → **code**<br>6. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>7. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-trie` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: trie với insert, search, (code) → **code**<br>3. Độ phức tạp (L = độ dài từ, N = tổ (bảng) → **bảng**<br>4. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>5. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-two-pointers` | 0. Kiến thức cốt lõi (bảng) → **bảng**<br>1. Template: hai đầu đi vào (tổng hai (code) → **code**<br>2. Template: 3-sum (cố định một số +  (code) → **code**<br>3. Template: nhanh–chậm (phát hiện cy (code) → **code**<br>4. Template: đọc–ghi tại chỗ (xoá trù (code) → **code**<br>5. Độ phức tạp (bảng) → **bảng**<br>6. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>7. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-sliding-window` | 0. Kiến thức cốt lõi (bảng) → **bảng**<br>1. Template: co giãn — đoạn dài nhất  (code) → **code**<br>2. Template: co giãn — đoạn ngắn nhất (code) → **code**<br>3. Template: cố định k — max của mỗi  (code) → **code**<br>4. Độ phức tạp (bảng) → **bảng**<br>5. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>6. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-sorting` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: sort nhiều key, ổn định, (code) → **code**<br>3. Template: merge sort (ổn định, O(n (code) → **code**<br>4. Template: counting sort cho miền n (code) → **code**<br>5. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>6. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-binary-search-answer` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: chỉ số đầu tiên thoả điề (code) → **code**<br>3. Template: cực tiểu hoá giá trị lớn (code) → **code**<br>4. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>5. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-intervals` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: gộp khoảng (code) → **code**<br>3. Template: số phòng họp tối thiểu b (code) → **code**<br>4. Template: bỏ ít khoảng nhất (greed (code) → **code**<br>5. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>6. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-backtracking` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: tập con và hoán vị (chọn (code) → **code**<br>3. Template: tổ hợp có tổng, cắt nhán (code) → **code**<br>4. Template: tập con khi input có trù (code) → **code**<br>5. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>6. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-graphs` | 0. Kiến thức cốt lõi (bảng) → **bảng**<br>1. Template: BFS trên grid (đếm đảo) (code) → **code**<br>2. Template: topological sort (Kahn)  (code) → **code**<br>3. Template: union-find (cạnh thừa tạ (code) → **code**<br>4. Template: Dijkstra với heapq (code) → **code**<br>5. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>6. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-dp` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: memoization và tabulatio (code) → **code**<br>3. Template: unbounded knapsack (Coin (code) → **code**<br>4. Template: 0/1 knapsack (Partition  (code) → **code**<br>5. Template: 2D trên hai chuỗi (LCS v (code) → **code**<br>6. Template: LIS — O(n²) DP và O(n lo (code) → **code**<br>7. Độ phức tạp (bảng) → **bảng**<br>8. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>9. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `dsa-design-ds` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Template: LRU cache bằng `OrderedD (code) → **code**<br>3. Template: LRU cache tự viết (dict  (code) → **code**<br>4. Template: min stack (code) → **code**<br>5. Template: hit counter (cửa sổ 300  (code) → **code**<br>6. Template: LFU cache O(1) (code) → **code**<br>7. Template: insert / delete / get ra (code) → **code**<br>8. Bài LeetCode tiêu biểu (ý) → **danh sách** (đang rail-chấm)<br>9. Lỗi hay gặp (ý) → **danh sách** (đang rail-chấm) | — | P2 |
| `math-probability` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: xác suất trùng và reservoir (code) → **code** | — | P2 |

## Track `lld` (10 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `lld-delivery` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng) | Kiến thức cốt lõi: Requirements, Entities, Class Design, Implementation theo thứ tự | P0 |
| `oop-pillars` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | Kiến thức cốt lõi: bốn trụ cột OOP ngang hàng | P1 |
| `ood-uml-diagrams` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Sequence diagram (ý) → **danh sách** (đang rail-chấm)<br>3. Viết bằng chữ khi phỏng vấn online (ý) → **danh sách** (đang rail-chấm)<br>4. Viết bằng chữ khi phỏng vấn online (code) → **code**<br>5. Mermaid sequence diagram (ý) → **danh sách** (đang rail-chấm)<br>6. Mermaid sequence diagram (code) → **code** | — | P2 |
| `solid` | 0. Kiến thức cốt lõi (ý) → **bỏ** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: xoá points rỗng | P2 |
| `principles-other` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm) | Kiến thức cốt lõi: KISS, YAGNI, DRY, SoC là nguyên tắc ngang hàng | P1 |
| `patterns-gof` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `ood-state-machine` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Thang máy: cùng cách, thêm guard (bảng) → **bảng**<br>3. Code: bảng chuyển trạng thái trong (ý) → **danh sách** (đang rail-chấm)<br>4. Code: bảng chuyển trạng thái trong (code) → **code**<br>5. Chặn chuyển sai khi nhiều request  (ý) → **danh sách** (đang rail-chấm)<br>6. Chặn chuyển sai khi nhiều request  (code) → **code**<br>7. Bảng chuyển hay State pattern (bảng) → **bảng-so-sánh** | — | P2 |
| `concurrency` | 0. Kiến thức cốt lõi (ý) → **bảng** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: các nhóm mối quan tâm và điều kiện deadlock là liệt kê khái niệm | P1 |
| `lld-problems-list` | 0. Kiến thức cốt lõi (ý) → **bỏ** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | Kiến thức cốt lõi: xoá points rỗng | P2 |
| `mc-machine-coding-round` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Khung mẫu chạy được: Parking Lot r (code) → **code**<br>3. Khi interviewer đổi đề (bảng) → **bảng** | Kiến thức cốt lõi: khung giờ theo giai đoạn nối tiếp | P0 |

## Track `py` (35 topic)

| id | Section → layout đề xuất | Lý do và ghi chú sửa dữ liệu | Ưu tiên |
|---|---|---|---|
| `py-object-model` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Bảng mutable / immutable hay gặp (bảng) → **bảng** | — | P2 |
| `py-builtin-types-complexity` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Chọn cấu trúc theo câu hỏi (bảng) → **bảng-so-sánh** | — | P2 |
| `py-data-model` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |
| `py-scope-closures` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `py-iterators-generators` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. itertools và built-in lazy hay dùn (bảng) → **bảng-so-sánh** | — | P2 |
| `py-decorators` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Decorator đo thời gian (code) → **code**<br>2. functools.cache và lru_cache (bảng) → **bảng-so-sánh** | — | P2 |
| `py-context-managers` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. @contextmanager cho transaction (code) → **code** | — | P2 |
| `py-exceptions` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. raise from, from None, except* (code) → **code** | — | P2 |
| `py-pitfalls` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh** | — | P2 |
| `py-coding-stdlib` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Top-K, max-heap, BFS và bisect (code) → **code** | — | P2 |
| `py-idioms` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. match, walrus, zip strict (code) → **code** | — | P2 |
| `py-classes-mro` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Kim cương, super() và class attrib (code) → **code** | — | P2 |
| `py-descriptors-properties` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. Descriptor kiểm giá trị, property, (code) → **code** | Kiến thức cốt lõi: thứ tự tra cứu thuộc tính obj.x (bước 1, 2, 3, 4) | P0 |
| `py-dataclasses` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. dataclass, NamedTuple, TypedDict (code) → **code** | — | P2 |
| `py-abc-protocols` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. ABC, Protocol và Mapping (code) → **code** | — | P2 |
| `py-typing` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Hint không kiểm, generic, annotati (code) → **code** | — | P2 |
| `py-memory-gc` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Refcount giải phóng ngay, vòng tha (code) → **code**<br>3. Cache không giữ object sống: WeakV (code) → **code**<br>4. Tìm chỗ phình bộ nhớ: so hai snaps (code) → **code** | — | P2 |
| `py-cpython-execution` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **flow** (đang bảng)<br>2. dis, specialize, .pyc và JIT (code) → **code** | Kiến thức cốt lõi: parse, compile, cache, eval: pipeline thực thi | P0 |
| `py-import-system` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Import vòng: import a chạy, from . (code) → **code**<br>3. Lazy import (3.15, chưa chạy trên  (code) → **code** | — | P2 |
| `thr-gil` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Đo GIL: CPU-bound với thread, proc (code) → **code** | — | P2 |
| `py-threading-multiprocessing` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Start method: process con được tạo (bảng) → **bảng-so-sánh**<br>3. Producer–consumer bằng threading v (code) → **code**<br>4. ProcessPoolExecutor với start meth (code) → **code** | — | P2 |
| `py-asyncio` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. await tuần tự, Task đồng thời (code) → **code**<br>3. gather với TaskGroup khi một việc  (code) → **code**<br>4. Giới hạn 3 request đồng thời, mỗi  (code) → **code** | — | P2 |
| `py-asyncio-pitfalls` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Debug mode bắt lời gọi blocking (code) → **code**<br>3. Task lỗi không ai await (code) → **code**<br>4. Huỷ to_thread không dừng thread (code) → **code** | — | P2 |
| `py-packaging-env` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Tạo venv và kiểm tra đang ở trong  (code) → **code**<br>3. pyproject.toml của một service (code) → **code**<br>4. Script một file có khai báo depend (code) → **code** | — | P2 |
| `py-pytest` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Fixture: setup, teardown, fixture  (ý) → **danh sách** (đang rail-chấm)<br>3. Fixture: setup, teardown, fixture  (code) → **code**<br>4. parametrize: một test, nhiều bộ dữ (ý) → **danh sách** (đang rail-chấm)<br>5. parametrize: một test, nhiều bộ dữ (code) → **code**<br>6. Patch đúng chỗ: tên được tra cứu ở (ý) → **danh sách** (đang rail-chấm)<br>7. Patch đúng chỗ: tên được tra cứu ở (code) → **code**<br>8. unittest.mock: những gì hay dùng (ý) → **danh sách** (đang rail-chấm)<br>9. unittest.mock: những gì hay dùng (code) → **code** | — | P2 |
| `py-profiling` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. timeit: x in list với x in set (code) → **code**<br>3. cProfile: tìm hàm tự tốn thời gian (code) → **code**<br>4. tracemalloc: dòng nào cấp phát nhi (code) → **code** | — | P2 |
| `py-performance` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Cùng một phép tính, bốn cách viết (code) → **code** | — | P2 |
| `py-wsgi-asgi` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Worker model: một request đang chờ (bảng) → **bảng-so-sánh**<br>3. WSGI app tối giản (chỉ stdlib) (code) → **code**<br>4. ASGI app tối giản (ý) → **danh sách** (đang rail-chấm)<br>5. ASGI app tối giản (code) → **code**<br>6. Một lệnh blocking chặn cả worker A (code) → **code** | — | P2 |
| `py-fastapi` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Lifespan, Depends có yield, Pydant (ý) → **danh sách** (đang rail-chấm)<br>3. Lifespan, Depends có yield, Pydant (code) → **code**<br>4. Pydantic v2: validate, chuẩn hoá,  (ý) → **danh sách** (đang rail-chấm)<br>5. Pydantic v2: validate, chuẩn hoá,  (code) → **code**<br>6. Test: TestClient và dependency_ove (ý) → **danh sách** (đang rail-chấm)<br>7. Test: TestClient và dependency_ove (code) → **code** | — | P2 |
| `py-django` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Transaction trong Django (bảng) → **bảng-so-sánh**<br>3. N+1 và cách sửa (code) → **code**<br>4. atomic lồng nhau, khoá dòng và on_ (code) → **code**<br>5. Middleware đo thời gian request (code) → **code** | — | P2 |
| `py-sqlalchemy` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Connection pool (QueuePool) (bảng) → **bảng**<br>3. Session theo request, pool cấu hìn (code) → **code**<br>4. AsyncSession: nạp trước, không laz (code) → **code** | — | P2 |
| `py-task-queues` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Task chịu được worker chết (code) → **code**<br>3. Canvas: chain, group, chord, errba (code) → **code** | — | P2 |
| `py-metaprogramming` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng**<br>2. Ví dụ: model khai báo cột bằng cla (code) → **code** | — | P2 |
| `py-subinterpreters` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng-so-sánh**<br>2. Ví dụ: interpreter phụ, Queue và p (code) → **code** | — | P2 |
| `py-code-quality` | 0. Kiến thức cốt lõi (ý) → **danh sách** (đang rail-chấm)<br>1. Kiến thức cốt lõi (bảng) → **bảng** | — | P2 |

## Problem (13 bài)

Cả 13 problem dùng cùng một khung, đã đúng kiểu; không cần sửa. Chi tiết theo khoá `p/<id>` trong JSON.

| Phần | Layout | Lý do |
|---|---|---|
| Functional | danh sách | ý ngang hàng, không so sánh |
| Non-functional (có Vì sao) | danh sách | mỗi NFR một ý có Vì sao |
| Ước lượng nhanh | danh sách | một đoạn chữ, không phải bảng |
| Core Entities | danh sách | chip liệt kê thực thể |
| API | code | khối endpoint |
| High-Level Design (sim) | flow | luồng request đi qua các node, đúng kiểu flow |
| Deep Dives (bad/good/great) | bảng-so-sánh | ba mức đáp án so sánh theo cùng câu hỏi; accordion hiện tại chấp nhận được |

Bài: `bitly`, `ticketmaster`, `dropbox`, `whatsapp`, `uber`, `news-feed`, `rate-limiter`, `ad-click`, `top-k`, `web-crawler`, `yelp`, `google-docs`, `payment`. Ưu tiên: — (đúng).
## Đề xuất cho renderer (agent UX làm sau; không sửa `app.js` trong lượt này)

1. **`points` không có `flow` là danh sách thường, không rail.** Hiện mọi `points` render thành rail chấm tròn (D610): 339 section ngang hàng đang bị trình bày như một đường nối tiếp. Đề xuất: `<ul class="list">` với dấu đầu dòng nhỏ hoặc vạch trái mảnh, giữ tiêu đề đậm đầu ý, `why` và `note` ngay dưới ý, không đường nối, không số. Rail (`.rail`, đường dọc, chấm 28px) chỉ cho `flow: true` và `as: "flow"`. Đây là một thay đổi CSS/HTML một lần, không sửa dữ liệu, và là việc có lợi nhất trong bản đồ này.
2. **Đánh dấu layout bằng cờ có sẵn, suy ra từ dạng dữ liệu.** Có `flow: true` hoặc `as: "flow"` thì flow; có `table` thì bảng; còn lại là danh sách. Không thêm cờ cho "bảng" hay "danh sách". Chỉ thêm một cờ mới: `compare: true` trên `table` cho bảng so sánh (D600 kiểu F, cột đầu cố định, so cột); hiện 133 section thuộc nhóm này và render như bảng thường nên chưa ảnh hưởng. Cờ này tuỳ chọn.
3. **Không cần field `layout` tường minh trong schema.** Ba cờ `flow`, `as`, `compare` cùng dạng dữ liệu đủ phân biệt bốn layout; thêm `layout` tạo hai nguồn sự thật có thể mâu thuẫn (ví dụ `layout: "bảng"` mà vẫn `flow: true`). `docs/proposals/layout-map.json` là bản đồ để agent sửa dữ liệu, không phải schema.
4. **Thêm kiểm tra vào `check.mjs` (cảnh báo, không phải lỗi)** để bắt loại sai mới:
   - `points` có ≥ 3 ý bắt đầu bằng `^\d+ ?[·.]` mà không `flow: true`;
   - `table` có cột đầu bắt đầu bằng `^\d+\.` hoặc nhãn cột đầu là Bước, Giai đoạn, Chặng, Pha, Nhịp mà không `as: "flow"`;
   - `as: "flow"` mà nhãn cột đầu là Khái niệm, Cách, Kiểu, Mô hình, Mức (liệt kê hoặc so sánh);
   - `points: []` rỗng (hiện có ở `solid`, `lld-problems-list`, `bigdata-ds`).
5. **Bảng cấp topic (`table`, `table2`) chưa chuyển flow được (D614).** 23 bảng bước và 1 `points` (data-modeling) ở cấp topic trong bản đồ này (ghi "chuyển vào sections") phải dời vào `sections` mới thêm được `as: "flow"`. Hoặc cho phép topic có `tableAs: "flow"` và `tableFlow: true`; khuyến nghị dời vào `sections` vì không thêm trường mới.
6. **Thứ tự làm.** (a) renderer đổi mặc định `points` (xử lý loại E, 339 section); (b) P0 dữ liệu: 3 bảng `as: "flow"` sai ở kafka, cap, replication và 28 bảng/points là luồng thật; (c) P1: chuyển 21 `points` thành bảng khái niệm; (d) `compare: true` khi có kiểu F.
