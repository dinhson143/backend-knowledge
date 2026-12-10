# Bảng thuật ngữ chuẩn

Nguồn chuẩn cho mọi người và agent viết nội dung: mỗi khái niệm kỹ thuật có **một key term**. Key term là từ mà người phỏng vấn sẽ nói và người học sẽ gõ vào ô tìm kiếm, thường là tiếng Anh. Tiếng Việt dùng để **giải nghĩa** key term, không thay nó.

Quyết định liên quan: D25 (tiêu đề giữ thuật ngữ ngành tiếng Anh), D100–D109 trong `docs/decisions.md`. `scripts/check.mjs` đọc cột "Không dùng trong nhãn" của bảng §3 và báo lỗi khi một nhãn điều hướng dùng cụm đó (D106).

## 1. Key term đặt ở đâu

| Chỗ | Viết thế nào | Ví dụ |
|---|---|---|
| Nhãn điều hướng: `title` của giai đoạn, chặng, topic, problem, sim | Key term. Tiếng Việt chỉ cho phần nối ("hay", "chuyên sâu", "căn bản", "là gì?") và cho nhãn thuộc §2 | "Async & Coordination", "CAP & Consistency Models" |
| `goal` (giai đoạn, topic) | Câu tiếng Việt bắt đầu bằng động từ; khái niệm kỹ thuật viết bằng key term | "Chọn consistency hay availability cho từng phần dữ liệu khi có network partition" |
| `tldr` hoặc lần đầu khái niệm xuất hiện trong một topic | Key term, kèm giải nghĩa tiếng Việt **một lần** | "**Async processing** (xử lý bất đồng bộ): request trả lời ngay, việc chậm chạy sau" |
| Phần còn lại của nội dung | Key term. Được dùng từ ở cột "Giải nghĩa" khi nó chỉ có đúng một nghĩa trong câu (xem §4) | "fan-out chạy bất đồng bộ qua Kafka" vẫn được |
| Mô tả trong `glossary.js` | Tiếng Việt tự do; đây là chỗ giải nghĩa | — |

## 2. Khi nào giữ tiếng Việt trong nhãn

Giữ tiếng Việt khi nhãn **không phải tên một khái niệm kỹ thuật**, hoặc khi từ tiếng Việt đã là thuật ngữ chuẩn mà ai học CS ở Việt Nam cũng biết và chỉ có một nghĩa:

1. **Hoạt động, điều hướng, giao diện**: Lộ trình, Luyện bài, Mô phỏng, Khung trả lời, Luyện đề LLD, Vòng coding, Câu chuyện của bạn, Chọn công nghệ, Trên AWS, Kể sâu về dự án, Đào sâu.
2. **Câu hỏi hoặc so sánh để chọn**: "SQL hay NoSQL?", "ECS hay EKS?", "Thread hay Process?", "Container là gì?", "Gõ URL thì chuyện gì xảy ra".
3. **Tên môn học CS chuẩn tiếng Việt**: Cấu trúc dữ liệu, Thuật toán, Độ phức tạp, Hệ điều hành, Mạng máy tính, Kiến trúc máy tính, Bảo mật, Mật mã, Đệ quy, Kiểm thử. Thêm vào danh sách này phải ghi một dòng D (Kiến trúc máy tính, Bảo mật, Mật mã: D180).
4. **Từ thường ngày ghép với key term**: căn bản, chuyên sâu, kinh điển, hay gặp, trong thực tế, ở mức code.
5. **Nhãn mô tả không dịch từ một thuật ngữ nào**: Nền móng, Scale dữ liệu, Lưu trữ chuyên dụng, Kỹ năng viết code, Vận hành production.

Còn lại, nếu nhãn tiếng Việt là **bản dịch** của một thuật ngữ mà phỏng vấn dùng bằng tiếng Anh ("Nhất quán & sao chép", "Tranh chấp tài nguyên", "Quan sát hệ thống"), thay bằng key term. Không chắc thì hỏi: người học nghe interviewer nói từ nào, và gõ từ nào vào Google?

### Cách viết

- **Hoa/thường trong nhãn**: tiêu đề giai đoạn, chặng, topic viết hoa chữ đầu mỗi từ của key term, như Hello Interview và tài liệu chính thức ("Consistent Hashing", "Circuit Breaker", "Isolation Level"). Tiêu đề sim và tên variant là câu mô tả kịch bản: chỉ viết hoa chữ đầu câu, key term bên trong viết như trong câu ("Retry storm và circuit breaker"). Phần sau dấu `:` là danh sách ví dụ, giữ chữ thường như trong câu ("Process: fork, exec, zombie", "Observability: log, metric, trace"). Từ viết tắt viết hoa (CAP, SQL, DLQ). Tên sản phẩm viết như hãng viết (Kafka, PostgreSQL, gRPC, etcd).
- **Trong câu**: chữ thường, trừ viết tắt và tên sản phẩm ("replication lag", "circuit breaker", "Kafka").
- **Gạch nối**: theo cột "Cách viết chuẩn". Tính từ ghép trong tài liệu gốc có gạch nối thì giữ (at-least-once, write-through, cache-aside, read-your-writes, fan-out, multi-leader, full-text, thread-safe). Từ đã thành một từ thì viết liền (backpressure, realtime, failover, timeout).
- **Không dịch trong `code`**: tên lệnh, tham số, header giữ nguyên văn.

## 3. Bảng thuật ngữ

Cột "Không dùng trong nhãn" là cụm `check.mjs` chặn trong `title` (so không phân biệt hoa/thường, theo nguyên cụm từ). Trong câu, các cụm đó vẫn được dùng để giải nghĩa nếu §4 không cấm. Chỉ ghi cụm từ hai chữ trở lên để luật không bắt nhầm.

<!-- terminology:start -->
| Key term | Cách viết chuẩn | Giải nghĩa tiếng Việt | Không dùng trong nhãn | Topic id chính |
|---|---|---|---|---|
| **Khung & ước lượng** | | | | |
| Numbers to Know | Numbers to Know; ước lượng nhanh gọi là back-of-the-envelope estimation | các con số latency, throughput, dung lượng cần thuộc để ước lượng tải | "Con số cần nhớ" | `numbers` |
| Capacity Estimation | capacity estimation | ước lượng QPS, dung lượng, băng thông từ DAU | "Ước lượng dung lượng", "tính toán sơ bộ" | `numbers`, `delivery` |
| Functional / Non-functional Requirements | FR, NFR (glossary) | yêu cầu chức năng / phi chức năng | — | `delivery` |
| **Giao tiếp & cửa vào** | | | | |
| Networking | Networking | mạng ở mức cần cho System Design: tầng, giao thức, DNS | — | `networking` |
| API Design | API Design; REST, GraphQL, gRPC | thiết kế API | — | `api-design` |
| Pagination | pagination; cursor-based, offset-based | phân trang kết quả API | "Phân trang" | `api-design` |
| Load Balancer / Load Balancing | load balancer (thiết bị), load balancing (việc); L4, L7 | chia request cho nhiều server | "Cân bằng tải" | `lb-gateway-cdn` |
| API Gateway | API Gateway | cửa vào duy nhất: auth, rate limit, routing | "Cổng API" | `lb-gateway-cdn`, `api-gateway-bff` |
| CDN | CDN (glossary) | mạng máy chủ biên cache nội dung gần user | "Mạng phân phối nội dung" | `lb-gateway-cdn` |
| Authentication / Authorization | authentication (authn), authorization (authz) | xác thực (là ai) / phân quyền (được làm gì) | "Xác thực & phân quyền" | `auth` |
| RBAC / ABAC / ReBAC | RBAC (vai trò), ABAC (thuộc tính), ReBAC (quan hệ); relation tuple, userset | phân quyền theo vai trò / thuộc tính / quan hệ giữa user và đối tượng | — | `authz-models` |
| Rate Limiting | rate limiting (việc), rate limiter (thành phần); token bucket, leaky bucket, fixed window, sliding window | giới hạn số request mỗi khoảng thời gian | "Giới hạn tốc độ", "Giới hạn tần suất" | `rate-limiting`, `rate-limiter` (problem) |
| Sync / Async Communication | sync (synchronous), async (asynchronous) communication; request/response, messaging, command, event | service gọi nhau rồi chờ response / gửi message qua broker rồi đi tiếp | "Giao tiếp đồng bộ", "Giao tiếp bất đồng bộ" | `sync-vs-async-comm` |
| Service Discovery | service discovery; service registry, client-side / server-side discovery, self-registration, third-party registration | tìm địa chỉ các instance đang sống của một service | "Khám phá dịch vụ", "Phát hiện dịch vụ" | `service-discovery` |
| BFF / API Composition | Backend for Frontend (BFF), API composition, gateway aggregation, gateway offloading | backend riêng cho từng loại client; gom kết quả của nhiều service thành một response | "Tổng hợp API", "Hậu phương cho giao diện" | `api-gateway-bff` |
| **Database** | | | | |
| Data Modeling | Data Modeling | đi từ requirement tới bảng, khoá, quan hệ | "Mô hình hoá dữ liệu", "Mô hình dữ liệu" | `data-modeling` |
| Database Indexing | index (số nhiều: indexes); B-Tree, composite index | cấu trúc phụ giúp tìm dòng không phải quét cả bảng | "Chỉ mục", "Lập chỉ mục" | `indexing` |
| Transaction | transaction; ACID | nhóm thao tác chạy trọn hoặc không chạy gì | "Giao dịch" (khi nói về DB) | `db-isolation-anomalies` |
| Isolation Level | isolation level; Read Committed, Repeatable Read, Serializable | transaction thấy gì từ transaction chạy đồng thời | "Mức cô lập" | `db-isolation-anomalies` |
| Database Locking | optimistic lock, pessimistic lock; `SELECT … FOR UPDATE` | khoá dòng trong một database | "Khoá lạc quan", "Khoá bi quan" | `db-locking` |
| Query Tuning | query plan, `EXPLAIN` | đọc kế hoạch thực thi và sửa truy vấn chậm | "Tối ưu truy vấn" | `db-query-tuning` |
| Join Algorithms | nested loop, hash join, merge join; query optimizer | ba cách nối hai bảng; optimizer chọn plan theo chi phí ước lượng | — | `db-join-algorithms` |
| **Scale dữ liệu** | | | | |
| Caching | caching (việc), cache (nơi lưu); cache-aside, write-through, write-around, write-back | giữ bản sao dữ liệu hay đọc ở chỗ nhanh hơn | "Bộ nhớ đệm", "Bộ đệm" | `caching` |
| Cache Stampede | cache stampede; single flight | nhiều request cùng miss một key và cùng đập vào DB | "Dồn cache" | `caching` |
| Hot Key | hot key (hai từ); key salting (`key#0..N`) để rải một key nóng | một key nhận tải vượt xa key khác | "Khoá nóng" | `caching`, `consistent-hashing` |
| Distributed Cache | Distributed Cache | lớp cache dùng chung cho nhiều instance | "Cache phân tán" | `dist-cache` |
| Sharding / Partitioning | sharding (chia ra nhiều máy), partitioning (chia trong một máy); shard key, partition key | chia dữ liệu thành nhiều phần | "Phân mảnh dữ liệu", "Phân vùng dữ liệu", "Chia dữ liệu ra nhiều máy" | `sharding` |
| Consistent Hashing | consistent hashing; hash ring, virtual node | hash ring để thêm/bớt node chỉ dời khoảng 1/N key | "Băm nhất quán" | `consistent-hashing` |
| Hash | hash (động từ và danh từ), hash function | biến key thành số để chọn chỗ | "Hàm băm" (trong nhãn) | `consistent-hashing` |
| Replication | replication; leader–follower, multi-leader, leaderless, quorum | giữ nhiều bản sao dữ liệu trên nhiều máy | "Sao chép dữ liệu", "Nhân bản dữ liệu", "Nhất quán & sao chép" | `replication` |
| Replication Lag | replication lag; read-your-writes | độ trễ của replica so với leader | "Độ trễ sao chép" | `replication` |
| Failover | failover (một từ); split brain | chuyển leader sang máy khác khi leader chết | "Chuyển đổi dự phòng" | `replication` |
| Consistency | consistency; strong consistency, eventual consistency | các bản sao trả cùng một dữ liệu tới mức nào | "Tính nhất quán", "Mô hình nhất quán", "Nhất quán mạnh", "Nhất quán cuối cùng" | `cap` |
| Availability | availability; HA (glossary) | hệ vẫn trả lời khi một phần hỏng | "Tính sẵn sàng" | `cap` |
| Network Partition | network partition | mạng giữa các node bị đứt, hai phía không thấy nhau | "Phân vùng mạng", "Mạng chia cắt" | `cap` |
| CAP / PACELC | CAP, PACELC (glossary) | khi partition phải chọn C hay A; khi không partition chọn latency hay C | "Định lý CAP" | `cap` |
| Fault Tolerance | fault tolerance | hệ chạy tiếp khi một thành phần hỏng | "Khả năng chịu lỗi" | `replication` |
| Multi-region | multi-region; RPO, RTO | chạy hệ thống trên nhiều region | "Đa vùng" | `multi-region` |
| Distributed ID Generation | Snowflake, UUIDv7 | sinh id duy nhất không cần điểm trung tâm | "Sinh ID phân tán" | `id-generation` |
| Hot Partition / Write Sharding | hot partition; write sharding, key salting (`key#0..N`) | một partition nhận quá nhiều ghi; chia nhỏ key bằng hậu tố để rải tải | "Phân vùng nóng", "Chia nhỏ ghi" | `pattern-scaling-writes`, `dynamodb` |
| Cache Penetration / Negative Caching | cache penetration; negative caching | request key không tồn tại luôn xuyên qua cache; negative caching lưu cả kết quả "không có" | "Xuyên thủng cache", "Cache phủ định" | `caching` |
| Linearizability / Consistency Model | linearizability; consistency model | mô hình mạnh nhất: mọi thao tác như xảy ra tức thì theo một thứ tự toàn cục | "Tuyến tính hoá" | `linearizability` |
| Resharding | resharding | đổi số shard hoặc cách chia, kèm di chuyển dữ liệu | "Chia lại shard" | `sharding` |
| Bottleneck | bottleneck (một từ) | thành phần chậm nhất, giới hạn thông lượng cả hệ | "Nút cổ chai", "Nút thắt" | `pattern-scaling-writes` |
| Failure Model | crash-stop, crash-recovery, Byzantine; synchronous, partially synchronous, asynchronous; failure detector | giả định về cách node, mạng và thời gian hỏng | "Mô hình lỗi" | `dist-failure-models` |
| Gossip / SWIM | gossip, SWIM; ping-req, suspicion | node trao đổi trạng thái với vài node ngẫu nhiên; SWIM dò ping gián tiếp và nghi ngờ trước khi kết luận hỏng | "Giao thức tin đồn" | `gossip-failure-detection` |
| CRDT | CRDT; LWW, version vector, tombstone | kiểu dữ liệu tự gộp ghi đồng thời về cùng một trạng thái | — | `crdt-conflict-resolution` |
| **Async & Coordination** | | | | |
| Async Processing | async (tính từ); asynchronous processing | request trả lời ngay, việc chậm chạy sau qua queue/worker | "Bất đồng bộ", "Xử lý bất đồng bộ" | `queue` |
| Message Queue | message queue, queue; producer, consumer, DLQ | hàng đợi message giữa producer và consumer | "Hàng đợi", "Hàng đợi tin nhắn" | `queue` |
| Backpressure | backpressure (một từ, theo Node.js và Reactor) | bên nhận báo bên gửi chậm lại khi quá tải | "Áp lực ngược", "Back-pressure" | `queue` |
| Event Streaming / Stream | stream, event stream, log; consumer group, offset | log sự kiện bền, nhiều consumer đọc lại được | "Luồng sự kiện", "Dòng sự kiện" | `streams`, `kafka` |
| Event Sourcing | event sourcing | lưu chuỗi sự kiện thay cho trạng thái hiện tại | "Nguồn sự kiện" | `streams` |
| Stream Processing | stream processing; window, watermark | tính toán liên tục trên luồng sự kiện | "Xử lý luồng", "Xử lý dòng" | `stream-processing` (sắp viết) |
| Delivery Semantics | at-most-once, at-least-once, exactly-once | message được giao tối đa / ít nhất / đúng một lần | "Giao ít nhất một lần", "Đúng một lần" | `kafka`, `idempotency` |
| Fan-out | fan-out (gạch nối); fan-out on write, fan-out on read | phát một event tới nhiều nơi nhận | "Phân phát" | `streams` |
| Resilience | resilience; timeout, retry, exponential backoff, jitter, circuit breaker | gọi qua mạng mà lỗi không lan dây chuyền | "Gọi nhau an toàn", "Khả năng phục hồi" | `resilience` |
| Retry Storm | retry storm | retry ở nhiều tầng nhân tải lên phụ thuộc đang yếu | "Retry nhân tải", "Bão retry" | `resilience` |
| Circuit Breaker | circuit breaker; closed, open, half-open | ngắt lời gọi tới phụ thuộc đang chết | "Cầu dao", "Ngắt mạch" | `resilience` |
| Idempotency | idempotency (danh từ), idempotent (tính từ); idempotency key | làm lại nhiều lần cho cùng kết quả như một lần | "Luỹ đẳng", "Lũy đẳng", "Tính bất biến khi lặp" | `idempotency` |
| Contention | contention | nhiều bên cùng tranh một tài nguyên | "Tranh chấp tài nguyên", "Tranh chấp" | `dist-lock` |
| Distributed Lock | distributed lock; TTL, lease, fencing token, Redlock | khoá tài nguyên xuyên nhiều máy | "Khoá phân tán", "Khóa phân tán" | `dist-lock` |
| Consensus / Leader Election | consensus, leader election; Raft, quorum | các node thống nhất một giá trị hoặc một leader | "Đồng thuận", "Bầu leader", "Bầu chọn leader" | `consensus` |
| Multi-step Processes | workflow; saga, orchestration, choreography, compensation | quy trình nhiều bước qua nhiều service | "Quy trình nhiều bước", "Điều phối dịch vụ" | `pattern-multi-step`, `durable-execution` |
| Saga | saga; compensating transaction, pivot transaction, semantic lock | chuỗi transaction cục bộ, lỗi thì chạy bước bù | "Giao dịch bù", "Giao dịch dài" | `pattern-multi-step` |
| Chain / Pipeline | chain, pipeline; pipes and filters | các bước nối tiếp, output bước trước là input bước sau | "Đường ống", "Chuỗi tác vụ" | `wf-chain` |
| Fan-in / Scatter-Gather | fan-in, scatter-gather; join, barrier, aggregator, completeness condition, correlation id, quorum (N trên M); chord (Celery) | gom kết quả của nhiều nhánh song song về một chỗ | "Gom kết quả", "Phân tán - thu thập" | `wf-fan-out-fan-in` |
| Map / Batch | map, batch, chunk; splitter, aggregator; inline map, distributed map, child workflow, tolerated failure threshold (Step Functions) | chạy cùng các bước cho từng phần tử của một danh sách | "Xử lý theo lô", "Ánh xạ" | `wf-map-batch` |
| Choice / Wait / Callback | choice, wait, callback; task token, human-in-the-loop | rẽ nhánh theo dữ liệu, chờ thời gian hoặc chờ tín hiệu từ ngoài | "Rẽ nhánh", "Gọi lại" | `wf-branch-wait` |
| DAG | DAG; task dependency, scheduler, backfill | quy trình là đồ thị phụ thuộc không có vòng | "Đồ thị có hướng không chu trình" | `wf-dag` |
| Claim Check | claim check | lưu payload lớn vào blob store, message chỉ mang tham chiếu tới nó | "Phiếu gửi đồ", "Kiểm tra yêu cầu" | `wf-chain` |
| Asynchronous Request-Reply | Asynchronous Request-Reply; `202 Accepted`, `Location`, status endpoint, `Retry-After` | API nhận việc, trả 202 kèm địa chỉ trạng thái; client poll tới khi xong | "Yêu cầu phản hồi bất đồng bộ", "Hỏi đáp bất đồng bộ" | `wf-branch-wait`, `sync-vs-async-comm` |
| Routing Slip / Process Manager | Routing Slip, Process Manager (Enterprise Integration Patterns) | danh sách bước đi kèm message từ đầu / thành phần giữ trạng thái và quyết định bước kế theo kết quả | "Phiếu định tuyến", "Trình quản lý tiến trình", "Quản lý quy trình" | `wf-branch-wait` |
| Trigger Rule / Data Interval / Backfill | trigger rule (`all_success`, `all_done`, `none_failed_min_one_success`); data interval; catchup, backfill (Airflow) | điều kiện upstream để task chạy / khoảng dữ liệu một lần chạy phụ trách / chạy lại một dải ngày cũ | "Quy tắc kích hoạt", "Khoảng dữ liệu", "Chạy bù", "Điền ngược" | `wf-dag` |
| Sensor / Deferrable | sensor (`poke`, `reschedule`); deferrable operator, triggerer (Airflow) | task chờ điều kiện bên ngoài; bản deferrable trả slot và giao việc chờ cho triggerer | "Bộ cảm biến", "Toán tử trì hoãn" | `wf-dag` |
| Transactional Outbox / CDC | outbox, CDC (glossary); dual write | ghi DB và phát event trong cùng một transaction | "Hộp thư đi" | `outbox-cdc` |
| Durable Execution | Durable Execution; event history, replay | quy trình nhiều bước sống qua crash nhờ ghi lại lịch sử | "Thực thi bền" | `durable-execution` |
| Visibility Timeout | visibility timeout | thời gian tin bị ẩn sau khi consumer nhận; hết hạn mà chưa ack thì tin hiện lại | "Thời gian ẩn tin" | `queue` |
| Realtime Updates | realtime updates; polling, SSE, WebSocket | đẩy thay đổi tới client ngay khi xảy ra | "Cập nhật thời gian thực" | `pattern-realtime` |
| Long-Running Tasks | long-running tasks | việc chạy quá lâu để làm trong một request | "Tác vụ chạy lâu" | `pattern-long-tasks` |
| Two-phase Commit | two-phase commit; 2PC, prepare, commit | coordinator hỏi mọi bên "sẵn sàng chưa" rồi mới commit | "Cam kết hai pha" | `distributed-transactions` |
| Log Compaction | log compaction | Kafka chỉ giữ bản ghi mới nhất cho mỗi key | "Nén log" | `kafka`, `streams` |
| ZooKeeper / etcd | ZooKeeper, etcd; watch, lease, ephemeral node, znode | kho key-value nhỏ, nhất quán cho điều phối: leader election, lock, registry | — | `zookeeper-etcd` |
| Job Scheduling | job scheduling; CronJob, delayed job, scheduler–agent–supervisor | chạy việc theo lịch hoặc hẹn giờ trên nhiều máy, không trùng không sót | "Lập lịch công việc" | `job-scheduling` |
| Temporal | Temporal; workflow, activity, Event History, replay | nền tảng durable execution: workflow deterministic, activity có retry | — | `temporal` |
| Apache Flink | Flink; checkpoint, savepoint, watermark, state backend | xử lý luồng có state, khôi phục từ checkpoint | — | `apache-flink` |
| **Lưu trữ chuyên dụng** | | | | |
| Blob Storage | blob storage, object storage; presigned URL, multipart upload | kho file lớn ngoài database | "Kho đối tượng" | `blob` |
| Full-text Search | full-text search; inverted index | tìm kiếm theo từ trong văn bản | "Tìm kiếm toàn văn" | `search` |
| Probabilistic Data Structures | Bloom filter, Count-Min Sketch, HyperLogLog | cấu trúc đổi một ít sai số lấy bộ nhớ rất nhỏ | "Cấu trúc dữ liệu xác suất" | `bigdata-ds` |
| Vector Search | vector search; embedding, ANN | tìm theo độ tương đồng | "Tìm kiếm vector" | `vector-search` |
| Bloom Filter | Bloom filter | cấu trúc xác suất trả lời "chắc chắn không có" hoặc "có thể có" | "Bộ lọc Bloom" | `bigdata-ds` |
| Column Store / OLAP | column store; OLAP, OLTP | lưu theo cột để quét và tổng hợp nhanh | "Lưu trữ cột", "Kho dữ liệu cột" | `olap-columnar` |
| Time-series Database / Cardinality | time-series database; cardinality | DB tối ưu cho điểm dữ liệu theo thời gian; cardinality là số chuỗi khác nhau | "Cơ sở dữ liệu chuỗi thời gian" | `time-series-db` |
| Tombstone | tombstone | dấu xoá ghi thay cho việc xoá thật, dọn ở compaction | "Dấu xoá" | `cassandra`, `storage-engines` |
| Data Skew / Shuffle | data skew; shuffle | dữ liệu dồn lệch vào vài partition; shuffle là chuyển dữ liệu giữa các node | — | `batch-processing` |
| Global Secondary Index | global secondary index; GSI | index phụ trải trên mọi partition, có key riêng | "Chỉ mục phụ toàn cục" | `dynamodb` |
| RAG / LLM Serving | RAG; LLM serving | RAG: truy xuất tài liệu rồi đưa vào prompt; serving là chạy model cho request | "Sinh tăng cường truy xuất" | `llm-app-architecture` |
| Graph Database | graph database; node, relationship, Cypher | lưu quan hệ như dữ liệu hạng nhất, truy vấn theo mẫu đồ thị | "Cơ sở dữ liệu đồ thị" | `graph-db` |
| Data Pipeline | ETL, ELT; backfill, Parquet, Iceberg | chuỗi bước đọc, biến đổi, ghi dữ liệu theo lịch, chạy lại được | "Đường ống dữ liệu" | `data-pipelines` |
| ML Basics | overfitting, generalization, precision, recall, data leakage, training, inference | quá khớp tập train; precision: báo dương thì đúng bao nhiêu; recall: bắt được bao nhiêu dương thật | "Quá khớp", "Độ chính xác dương" | `ml-basics-for-swe` |
| Model Serving / Feature Store | model serving, dynamic batching, feature store, training-serving skew | phục vụ model theo batch hoặc online; feature store giữ feature nhất quán giữa train và serve | "Kho đặc trưng", "Phục vụ mô hình" | `ml-serving` |
| **Vận hành** | | | | |
| Observability | observability; log, metric, trace; SLI, SLO, SLA | đo và lần theo hệ thống đang chạy | "Quan sát hệ thống", "Khả năng quan sát", "Giám sát hệ thống" | `observability` |
| Zero-downtime Deployment | zero-downtime deployment; rolling, blue/green, canary, feature flag | deploy mà không ngừng phục vụ | "Triển khai an toàn", "Triển khai không gián đoạn" | `deployment-safety` |
| Probe / Health Check | liveness, readiness, startup probe; health check | kubelet hỏi container còn sống không, sẵn sàng nhận traffic chưa | "Kiểm tra sức khoẻ", "Kiểm tra sức khỏe" | `k8s-operations` |
| Requests / Limits | resource requests, limits; QoS class (Guaranteed, Burstable, BestEffort) | CPU/RAM xin để scheduler xếp pod / trần cứng kernel áp | "Yêu cầu tài nguyên", "Giới hạn tài nguyên" | `k8s-operations` |
| Autoscaling | autoscaling; HPA, VPA (glossary) | tự thêm bớt pod hay node theo tải | "Tự động co giãn", "Tự động mở rộng" | `k8s-operations` |
| Image Digest / Tag | digest (`sha256:…`), tag, container registry; image index | định danh image theo nội dung (không đổi) / tên dễ đọc trỏ tới một digest (đổi được) | "Mã băm image", "Kho image" | `image-delivery` |
| Supply Chain Security | SBOM, provenance, image signing, vulnerability scanning | biết image chứa gì, build từ đâu, ai ký | "Chuỗi cung ứng phần mềm", "Danh mục phần mềm" | `image-delivery` |
| Service Mesh / Sidecar | service mesh; sidecar | sidecar proxy cạnh mỗi service xử lý mTLS, retry, routing | "Lưới dịch vụ" | `service-mesh` |
| Contract Testing | contract testing | kiểm consumer và provider khớp hợp đồng API mà không dựng cả hệ thống | — | `contract-testing` |
| Secrets Management / Envelope Encryption | secrets management; envelope encryption | cất, xoay vòng bí mật; envelope: khoá dữ liệu được mã hoá bằng khoá chủ | "Quản lý bí mật" | `secrets-management` |
| Incident Response / Postmortem | incident command; blameless postmortem | vai trò khi có sự cố, giảm thiểu trước sửa gốc, rút bài học không đổ lỗi | "Xử lý sự cố" | `incident-response` |
| Twelve-Factor / Externalized Config | twelve-factor; externalized configuration; microservice chassis | cấu hình ngoài code, process stateless, log ra stdout, khung nền cho service mới | "Cấu hình ngoài" | `twelve-factor-config` |
| **Nền tảng CS** | | | | |
| Process | process; PID, fork, exec | chương trình đang chạy, có không gian địa chỉ riêng | "Tiến trình" | `os-process-lifecycle` |
| Thread | thread; single-thread, multi-thread | luồng thực thi trong một process, dùng chung bộ nhớ | "Đa luồng", "Đơn luồng", "Luồng thực thi" | `thr-thread-vs-process` |
| Context Switch | context switch | kernel lưu trạng thái task này, nạp task khác | "Chuyển ngữ cảnh" | `os-context-switch` |
| Memory | memory; stack, heap | bộ nhớ của process | "Bộ nhớ" | `os-memory-layout` |
| Virtual Memory / Paging | virtual memory, paging, page fault, TLB | mỗi process thấy không gian địa chỉ ảo riêng | "Bộ nhớ ảo", "Phân trang" | `os-virtual-memory` |
| Address Translation | address translation | MMU đổi địa chỉ ảo ra địa chỉ vật lý | "Dịch địa chỉ ảo", "Dịch địa chỉ" | `os-virtual-memory` |
| Garbage Collection | garbage collection, GC (glossary) | runtime tự dọn bộ nhớ không còn dùng | "Thu gom rác" | `code-memory-gc` |
| Concurrency | concurrency; race condition, deadlock | nhiều việc tiến triển xen kẽ, không nhất thiết cùng lúc | "Xử lý đồng thời", "Lập trình đồng thời", "Tương tranh" | `concurrency` |
| Parallelism | parallelism | nhiều việc chạy cùng lúc thật trên nhiều core | "Xử lý song song", "Song song" | `conc-parallelism-amdahl` |
| Async Programming | async/await, event loop, coroutine, Promise | viết code không chặn thread khi chờ I/O | "Lập trình bất đồng bộ", "Bất đồng bộ" | `async-event-loop` |
| Event Loop | event loop; task queue, microtask | vòng lặp trên một thread: chờ I/O sẵn sàng rồi chạy lần lượt từng callback/task | "Vòng lặp sự kiện" | `async-event-loop` |
| Coroutine | coroutine; suspend, resume; goroutine, virtual thread (họ hàng) | hàm tạm dừng được ở điểm `await` rồi chạy tiếp, không giữ thread khi chờ | "Đồng thủ tục", "Hàm cộng tác" | `async-coroutine` |
| Cancellation / Timeout / Deadline | cancellation, timeout (khoảng thời gian), deadline (mốc thời gian) | huỷ việc đang chạy; giới hạn thời gian chờ và truyền nó xuống các lời gọi con | "Hạn chót", "Thời hạn chờ" | `async-cancellation-timeout` |
| Deadlock | deadlock; lock ordering | các bên chờ nhau vòng tròn, không ai chạy tiếp | "Bế tắc", "Khoá chết" | `concurrency` |
| Thread-safe | thread-safe (gạch nối) | dùng từ nhiều thread mà không sai | "An toàn luồng" | `concurrency` |
| I/O-bound / CPU-bound | I/O-bound, CPU-bound (gạch nối) | việc chủ yếu chờ I/O / việc chủ yếu tính toán trên CPU | "Nặng I/O", "Nặng CPU" | `thr-io-vs-cpu-bound` |
| Thread Pool | thread pool; worker, task queue, rejection policy | nhóm thread dựng sẵn, lấy task từ queue để chạy | "Nhóm luồng", "Bể luồng" | `thr-thread-pool` |
| Green Thread / Virtual Thread | green thread, goroutine, virtual thread, platform thread; M:N scheduling, carrier thread, pinning | thread do runtime quản lý, nhiều cái chạy trên ít OS thread | "Luồng xanh", "Luồng ảo" | `thr-green-threads` |
| Blocking / Non-blocking I/O | blocking I/O, non-blocking I/O, I/O multiplexing, async I/O; readiness, completion | lời gọi I/O chờ hay trả về ngay; một thread chờ nhiều fd cùng lúc | "I/O chặn", "Ghép kênh I/O", "Đa hợp I/O" | `io-blocking-models` |
| Signal | signal; SIGTERM, SIGKILL, SIGINT; signal handler | thông báo kernel gửi tới process vào thời điểm bất kỳ | "Tín hiệu hệ điều hành" | `os-signals-shutdown` |
| Graceful Shutdown | graceful shutdown; drain | dừng app sau khi làm xong việc đang dở, không rớt request | "Tắt nhẹ nhàng", "Dừng an toàn" | `os-signals-shutdown` |
| Race Condition / Data Race | race condition, data race; check-then-act, read-modify-write, TOCTOU (glossary) | kết quả phụ thuộc thứ tự chạy / hai truy cập cùng ô nhớ không đồng bộ, ít nhất một ghi | "Điều kiện tranh chấp", "Tranh chấp dữ liệu" | `conc-race-condition` |
| Livelock / Starvation | livelock, starvation, fairness, priority inversion | vẫn chạy mà không tiến / chờ mãi không tới lượt | "Khoá sống", "Chết đói", "Đảo ngược ưu tiên" | `conc-livelock-starvation` |
| Atomic / CAS | atomic, compare-and-swap, CAS (glossary), lock-free; ABA | thao tác không bị chen ngang; chỉ ghi khi giá trị còn như lúc đọc | "So sánh và hoán đổi", "Không khoá" | `conc-atomic-cas` |
| Memory Model / Happens-before | memory model, happens-before, visibility, reordering, `volatile`, DRF-SC; release/acquire | luật ngôn ngữ nói một lần đọc được thấy lần ghi nào; quan hệ "chắc chắn thấy" giữa hai hành động | "Mô hình bộ nhớ", "Xảy ra trước" | `conc-memory-model` |
| Flow Control / Congestion Control | flow control, congestion control; receive window, congestion window (cwnd), slow start; TIME_WAIT (gạch dưới, như trong `ss`/`netstat`) | bên nhận báo còn chứa được bao nhiêu / bên gửi tự giới hạn để không làm tắc mạng | "Điều khiển luồng", "Kiểm soát luồng", "Kiểm soát tắc nghẽn", "Điều khiển tắc nghẽn" | `net-tcp-deep` |
| Multiplexing / Head-of-line Blocking | multiplexing, stream; head-of-line blocking (HOL); HTTP/2, HTTP/3, QUIC | nhiều request dùng chung một kết nối / việc đứng đầu hàng chặn mọi việc phía sau | "Ghép kênh", "Đa hợp", "Chặn đầu hàng", "Nghẽn đầu hàng" | `net-http-versions` |
| TLS / mTLS | TLS, mTLS (glossary); handshake, certificate chain, CA, trust store | mã hoá và xác thực kết nối; mTLS: hai bên cùng đưa chứng chỉ | "Xác thực hai chiều", "Xác thực lẫn nhau", "Bảo mật tầng giao vận" | `net-tls` |
| Integer Overflow / Floating Point | integer overflow, two's complement; floating point, IEEE 754, float, double; Decimal | số nguyên tràn khi vượt số bit / số thực nhị phân gần đúng / số thập phân chính xác | "Tràn số nguyên", "Bù hai", "Dấu phẩy động", "Số thực dấu phẩy động", "Số chấm động" | `hw-numbers-float` |
| MAC / Encryption / Digital Signature | MAC, HMAC; symmetric, asymmetric encryption; AEAD; digital signature; password hashing (Argon2id, scrypt, bcrypt) | mã xác thực bằng khoá chung / mã hoá để giấu nội dung / chữ ký bằng private key, kiểm bằng public key | "Mã xác thực thông điệp", "Mã hoá đối xứng", "Mã hoá bất đối xứng", "Chữ ký số", "Chữ ký điện tử", "Băm mật khẩu" | `sec-crypto-primitives` |
| System Call / Kernel Mode | system call; kernel mode, user mode | lời gọi để chương trình nhờ kernel làm việc chỉ kernel được làm | "Lời gọi hệ thống", "Chế độ nhân" | `os-syscall-kernel-mode` |
| Scheduler / Preemption | scheduler; preemption, time slice | phần của OS chọn thread nào chạy tiếp, và việc ngắt thread đang chạy | "Bộ lập lịch", "Chiếm quyền" | `os-scheduling` |
| Stop-the-world | stop-the-world | GC dừng mọi thread của app để dọn bộ nhớ | "Dừng toàn bộ ứng dụng" | `code-memory-gc` |
| File Descriptor | file descriptor; fd (chỉ trong code) | số nguyên mà process dùng để mở file, socket, pipe | "Bộ mô tả tệp", "Mô tả tập tin" | `os-file-descriptors` |
| epoll / kqueue | epoll, kqueue (viết thường) | API của kernel để chờ nhiều file descriptor cùng lúc | "Đa hợp I/O" | `io-epoll-kqueue` |
| Reactor / Proactor | Reactor, Proactor | reactor báo "sẵn sàng đọc/ghi"; proactor báo "đã làm xong" | "Mẫu phản ứng" | `io-reactor-proactor` |
| fsync / Page Cache | fsync; page cache | page cache là bộ đệm của kernel; fsync ép dữ liệu xuống đĩa | "Bộ nhớ đệm trang" | `io-buffering-fsync` |
| Connection Pool | connection pool | tập kết nối mở sẵn để dùng lại | "Hồ kết nối", "Bể kết nối" | `io-connection-pool` |
| Channel (Go) | channel | ống gửi nhận giá trị giữa các goroutine | "Kênh truyền" | `thr-goroutine-channel` |
| IPC | IPC; pipe, shared memory | các cách để hai process trao đổi dữ liệu | "Giao tiếp liên tiến trình" | `os-ipc` |
| Monitor / RW Lock / Spinlock | monitor, RW lock, spinlock | monitor = lock + condition variable; RW lock tách đọc/ghi; spinlock chờ bằng vòng lặp | "Khoá đọc ghi", "Khoá quay" | `conc-monitor-rwlock` |
| Producer–Consumer | Producer–Consumer (gạch ngang dài) | bên sinh việc và bên xử lý nối nhau qua một buffer có giới hạn | "Sản xuất tiêu thụ", "Nhà sản xuất" | `conc-producer-consumer` |
| Microtask / Macrotask | microtask, macrotask | hai hàng đợi của event loop JavaScript; microtask chạy hết trước macrotask kế | "Tác vụ vi mô" | `async-microtask-queue` |
| Structured Concurrency | structured concurrency | task con không sống lâu hơn scope tạo ra nó | "Đồng thời có cấu trúc" | `async-structured-concurrency` |
| Actor / mailbox | actor, mailbox | mỗi actor giữ state riêng và chỉ nhận message qua mailbox | "Mô hình diễn viên" | `conc-actor-model` |
| Future Combinator | future combinator; all, race, any | hàm gộp nhiều future thành một | "Bộ kết hợp future" | `async-future-combinators` |
| Unhandled Rejection | unhandled rejection | Promise bị reject mà không ai bắt | "Từ chối chưa xử lý" | `async-error-handling` |
| DNS / TTL | DNS; TTL | hệ thống đổi tên miền thành IP; TTL là thời gian được cache kết quả | "Hệ thống tên miền" | `net-dns-deep` |
| Ephemeral Port | ephemeral port | port tạm kernel cấp cho phía client của mỗi kết nối | "Cổng tạm thời" | `net-sockets` |
| HTTP Semantics | HTTP semantics; method, status code, idempotent | ý nghĩa của method, status code và header, độc lập phiên bản HTTP | "Ngữ nghĩa HTTP" | `net-http-semantics` |
| CORS / Preflight / CSRF | CORS, preflight, CSRF | CORS: trình duyệt cho phép gọi khác origin; preflight là request OPTIONS dò trước; CSRF là lừa trình duyệt gửi request kèm cookie | "Chia sẻ tài nguyên khác nguồn", "Giả mạo yêu cầu" | `net-cors-cookies` |
| Unicode / Code Point / Normalization | Unicode, code point, normalization (NFC, NFD) | bảng mã chung; mỗi ký tự có một code point; normalization đưa các cách viết tương đương về một dạng | "Điểm mã", "Chuẩn hoá Unicode" | `hw-text-encoding` |
| Lexer / Parser / AST | lexer, parser, AST | lexer cắt chữ thành token, parser dựng cây cú pháp (AST) | "Phân tích từ vựng", "Cây cú pháp trừu tượng" | `pl-parsing-ast` |
| JIT / Bytecode | JIT; bytecode | bytecode là mã trung gian cho VM; JIT biên dịch sang mã máy lúc chạy | "Biên dịch đúng lúc", "Mã byte" | `pl-compile-vs-interpret`, `py-cpython-execution` |
| IDOR / SSRF / XSS | IDOR, SSRF, XSS | ba lỗ hổng web: đổi id xem dữ liệu người khác, ép server gọi URL nội bộ, chèn script vào trang | "Tấn công chèn script", "Giả mạo yêu cầu phía máy chủ" | `sec-web-attacks` |
| Storage Engine / LSM-Tree / Compaction | storage engine; LSM-tree, compaction | phần của DB quyết định cách ghi dữ liệu xuống đĩa; LSM gom ghi rồi compaction gộp file | "Động cơ lưu trữ", "Công cụ lưu trữ" | `storage-engines` |
| MVCC / Snapshot / VACUUM | MVCC, snapshot, VACUUM | mỗi transaction đọc một snapshot; VACUUM dọn phiên bản dòng cũ trong Postgres | "Kiểm soát đồng thời đa phiên bản" | `db-mvcc` |
| Branch Prediction / SIMD | pipeline; branch prediction, branch misprediction; SIMD | CPU đoán hướng `if` để giữ pipeline đầy; SIMD là một lệnh cho nhiều phần tử | "Dự đoán nhánh" | `hw-cpu-execution` |
| Catastrophic Backtracking / ReDoS | catastrophic backtracking, evil regex, automaton; ReDoS (glossary) | regex backtracking thử mọi đường trên input xấu nên chạy theo hàm mũ | "Quay lui thảm hoạ" | `pl-regex-automata` |
| Static / Dynamic Linking | linker, loader; static link, dynamic link, shared library, ABI | nối object file thành file chạy; thư viện chép vào file chạy hoặc nạp lúc chạy | "Liên kết tĩnh", "Liên kết động" | `pl-linking-loading` |
| Threat Modeling / STRIDE | threat modeling; STRIDE, trust boundary, data flow diagram | liệt kê mối đe doạ lúc thiết kế theo sáu loại STRIDE | "Mô hình hoá mối đe doạ" | `sec-threat-modeling` |
| CIDR / Subnet | CIDR (glossary), prefix, subnet; NAT (glossary), NAPT | prefix `/n` là số bit mạng; subnet chia mạng nhỏ hơn; NAT dịch IP private ra public | "Mạng con", "Dịch địa chỉ mạng" | `net-ip-subnet-nat` |
| Unix Shell Pipeline | pipe, redirect, stdin, stdout; grep, sed, awk, xargs | pipe nối stdout của lệnh này vào stdin của lệnh kia; redirect đổi nơi đọc ghi | "Đường ống lệnh" | `tools-unix-shell` |
| **LLD & kiến trúc** | | | | |
| Design Principles | SOLID, KISS, DRY, YAGNI, SoC, LoD | nguyên tắc giữ code dễ đổi | "Nguyên tắc thiết kế", "Giữ thiết kế đơn giản" | `solid`, `principles-other` |
| Design Patterns | Design Patterns (GoF); Creational, Structural, Behavioral | lời giải lặp lại cho vấn đề thiết kế class | "Mẫu thiết kế" | `patterns-gof` |
| Event-driven Architecture | event-driven | service giao tiếp bằng event | "Kiến trúc hướng sự kiện" | `event-driven-architecture` |
| Clean Code | clean code | code dễ đọc, dễ đổi | "Code sạch" | (chặng sắp có) |
| Error Handling | error handling | xử lý lỗi | "Xử lý lỗi" | `code-error-handling` |
| Test Double | test double; dummy, stub, spy, mock, fake | object thay phụ thuộc thật trong test | "Đối tượng thay thế", "Bản sao kiểm thử" | `code-testing-fundamentals`, `py-pytest` |
| Test Pyramid | test pyramid; unit, integration, end-to-end (e2e) test | nhiều unit test nhanh ở đáy, ít e2e chậm ở đỉnh | "Kim tự tháp kiểm thử", "Tháp kiểm thử" | `code-testing-fundamentals` |
| Debugging | debugging, debug; reproduce, bisect (`git bisect`), root cause | tái hiện, thu hẹp rồi tìm nguyên nhân gốc của bug | "Gỡ lỗi", "Sửa lỗi" | `code-debugging` |
| Machine Coding | machine coding round | vòng phỏng vấn viết code LLD chạy được trong thời gian giới hạn | "Lập trình máy" | `mc-machine-coding-round` |
| Service Decomposition / Bounded Context | service decomposition; bounded context | tách hệ thống thành service theo ranh giới nghiệp vụ | "Ngữ cảnh giới hạn" | `service-decomposition` |
| Strangler Fig / Anti-Corruption Layer | strangler fig; anti-corruption layer | thay hệ cũ từng phần; lớp dịch giữa mô hình cũ và mới | "Lớp chống tha hoá" | `strangler-fig` |
| CQRS / Read Model | CQRS; read model | tách đường ghi và đường đọc; read model là bản dựng sẵn cho đọc | "Mô hình đọc" | `cqrs` |
| Value Object | value object | đối tượng bất biến, so sánh bằng giá trị | "Đối tượng giá trị" | `code-immutability` |
| Code Smell | code smell | dấu hiệu code có thể có vấn đề thiết kế | "Mùi code" | `code-refactoring` |
| Refactoring | refactoring | đổi cấu trúc code mà không đổi hành vi | "Tái cấu trúc code" | `code-refactoring` |
| Code Review | code review | người khác đọc thay đổi trước khi merge | "Rà soát code", "Đánh giá code" | `code-review` |
| Input Validation | input validation | kiểm tra dữ liệu vào ở biên hệ thống | "Xác thực đầu vào", "Kiểm tra đầu vào" | `code-defensive-validation` |
| SQL Injection | SQL injection | input người dùng bị hiểu thành câu SQL; chặn bằng parameterized query | "Tiêm SQL" | `code-secure-coding` |
| Pure Function | pure function | cùng input luôn cùng output, không side effect | "Hàm thuần khiết" | `code-fp-vs-oop` |
| Parallel Change / Expand-Contract | parallel change; expand-contract | thêm cái mới cạnh cái cũ, chuyển dần, rồi mới bỏ cái cũ | "Thay đổi song song" | `deployment-safety`, `code-api-design-code` |
| Semantic Versioning | semantic versioning; SemVer | MAJOR.MINOR.PATCH: MAJOR báo thay đổi không tương thích | "Phiên bản ngữ nghĩa" | `code-api-design-code` |
| State Machine | state machine | tập trạng thái và các chuyển trạng thái hợp lệ | "Máy trạng thái" | `ood-state-machine` |
| Class Diagram / Sequence Diagram | class diagram, sequence diagram | UML: class diagram vẽ cấu trúc, sequence diagram vẽ thứ tự gọi | "Sơ đồ lớp", "Sơ đồ tuần tự" | `ood-uml-diagrams` |
| Composition / Aggregation | composition; aggregation | has-a: composition thì con chết theo cha, aggregation thì không | "Hợp thành", "Kết tập" | `ood-uml-diagrams` |
| **DSA** | | | | |
| Dynamic Programming | dynamic programming, DP (glossary); memoization, tabulation, state, transition | chia bài thành subproblem chồng nhau, lưu kết quả để không tính lại | "Quy hoạch động" | `dsa-dp` |
| Two Pointers | two pointers; opposite ends, fast–slow pointers | hai chỉ số cùng duyệt mảng hoặc danh sách để bỏ vòng lặp lồng | "Kỹ thuật hai con trỏ" | `dsa-two-pointers` |
| Sliding Window | sliding window; fixed-size, variable-size window | đoạn liên tiếp co giãn hai đầu, cập nhật kết quả khi trượt thay vì tính lại | — | `dsa-sliding-window` |
| Recursion / Base Case | recursion; base case | hàm tự gọi lại chính nó; base case là điểm dừng | "Trường hợp cơ sở" | `dsa-recursion` |
| Hash Map / Hash Set | hash map, hash set | tra cứu và kiểm tra tồn tại trung bình O(1) | "Bảng băm" | `dsa-arrays-hashing` |
| Monotonic Stack | monotonic stack | stack giữ thứ tự tăng hoặc giảm để tìm phần tử lớn/nhỏ kế tiếp | "Ngăn xếp đơn điệu" | `dsa-stack-monotonic` |
| Heap / Priority Queue / Top-K | heap, priority queue, top-K | lấy phần tử lớn/nhỏ nhất trong O(log n) | "Hàng đợi ưu tiên", "Đống ưu tiên" | `dsa-heap-topk` |
| Trie | trie (prefix tree) | cây theo ký tự để tra tiền tố | "Cây tiền tố" | `dsa-trie` |
| Stable Sort | stable sort | sắp xếp giữ nguyên thứ tự của các phần tử bằng nhau | "Sắp xếp ổn định" | `dsa-sorting` |
| Binary Search | binary search | chia đôi khoảng tìm; dùng được cả cho bài tìm đáp án | "Tìm kiếm nhị phân" | `dsa-binary-search-answer` |
| Sweep Line | sweep line | quét điểm đầu/cuối của khoảng theo thứ tự | "Quét đường thẳng" | `dsa-intervals` |
| Backtracking | backtracking | thử từng lựa chọn, sai thì quay lại | "Quay lui" | `dsa-backtracking` |
| Interval | interval | đoạn [start, end]; bài gộp, chèn, đếm chồng lấp | "Bài khoảng" | `dsa-intervals` |
| Birthday Paradox / Reservoir Sampling | birthday paradox, birthday principle; linearity of expectation; reservoir sampling | va chạm tới sớm cỡ căn bậc hai không gian; lấy mẫu đều k phần tử từ luồng | "Nghịch lý ngày sinh", "Lấy mẫu hồ chứa" | `math-probability` |
| **Python** | | | | |
| Mutability | mutable, immutable; identity, aliasing | object sửa được tại chỗ hay không; nhiều tên cùng trỏ một object | "Tính khả biến", "Tính bất biến" | `py-object-model` |
| Data Model / Dunder Method | data model, special method, dunder method (`__eq__`, `__hash__`…) | method hai gạch dưới mà interpreter gọi ngầm cho `len()`, `==`, `for`… | "Phương thức đặc biệt", "Phương thức ma thuật" | `py-data-model` |
| Closure / Late Binding | closure, free variable, late binding; LEGB | hàm con nhớ biến của hàm ngoài; biến được đọc lúc gọi, không lúc tạo | "Bao đóng", "Ràng buộc muộn" | `py-scope-closures` |
| Iterator / Generator | iterator, iterable, generator, `yield`, generator expression | đối tượng trả từng phần tử khi được hỏi; hàm có `yield` tạm dừng và chạy tiếp | "Bộ lặp", "Hàm sinh", "Trình sinh" | `py-iterators-generators` |
| Decorator | decorator (Python, PEP 318) | hàm nhận một hàm và trả hàm thay thế, viết bằng `@` | "Hàm trang trí", "Bộ trang trí" | `py-decorators` |
| Context Manager | context manager, `with`; `__enter__`/`__exit__` | object lo việc mở/đóng resource quanh một khối code | "Trình quản lý ngữ cảnh", "Quản lý ngữ cảnh" | `py-context-managers` |
| Reference Counting | reference counting, refcount; cyclic GC, weak reference (`weakref`) | mỗi object đếm số tham chiếu tới nó, về 0 thì được giải phóng; GC riêng dọn vòng tham chiếu | "Đếm tham chiếu", "Tham chiếu yếu" | `py-memory-gc` |
| GIL / Free-threading | GIL (glossary), free-threading, free-threaded build; `PYTHON_GIL` | khoá của CPython cho một thread chạy bytecode tại một thời điểm; bản build tắt khoá đó | "Khoá thông dịch toàn cục", "Phân luồng tự do" | `thr-gil` |
| Fixture | fixture (pytest); scope, `conftest.py`, yield fixture | hàm chuẩn bị và dọn dẹp dữ liệu/resource cho test, được tiêm vào test theo tên tham số | "Đồ gá kiểm thử", "Dữ liệu cố định" | `py-pytest` |
| Mock / Patch | mock, `patch`, autospec, `monkeypatch` | object giả ghi lại lời gọi; thay tạm một tên bằng object giả trong lúc test | "Đối tượng giả", "Vá tạm thời" | `py-pytest` |
| WSGI / ASGI | WSGI, ASGI (glossary); app server, worker; Gunicorn, Uvicorn | giao diện giữa web server và app Python: đồng bộ (WSGI) / async (ASGI) | "Giao diện cổng máy chủ" | `py-wsgi-asgi` |
| Worker Model | worker, worker process; `sync`, `gthread`, `gevent`, Uvicorn worker | cách app server chia request cho process, thread, event loop | "Mô hình tiến trình" | `py-wsgi-asgi` |
| Dependency Injection | dependency injection, DI (glossary); `Depends` (FastAPI) | framework tự tạo và truyền phụ thuộc vào hàm thay vì hàm tự tạo | "Tiêm phụ thuộc", "Tiêm phụ thuộc vào" | `py-fastapi` |
| Lifespan | lifespan (ASGI, FastAPI); startup, shutdown | code chạy một lần khi app khởi động và khi tắt, mỗi process một lần | "Vòng đời ứng dụng" | `py-wsgi-asgi`, `py-fastapi` |
| Exception / EAFP / ExceptionGroup | exception; EAFP, LBYL, ExceptionGroup | EAFP: cứ làm rồi bắt lỗi; LBYL: kiểm tra trước; ExceptionGroup gom nhiều lỗi | "Nhóm ngoại lệ" | `py-exceptions` |
| MRO | MRO | thứ tự Python tìm method qua các class cha (C3) | "Thứ tự phân giải method" | `py-classes-mro` |
| Descriptor | descriptor; `__get__`, `__set__` | đối tượng điều khiển việc đọc/ghi attribute; nền của property | "Bộ mô tả" | `py-descriptors-properties` |
| Duck Typing / ABC / Protocol | duck typing; ABC, Protocol | không cần kế thừa: có đúng method là dùng được | "Kiểu vịt" | `py-abc-protocols` |
| Type Hint | type hint | chú thích kiểu, mypy kiểm tĩnh, runtime không ép | "Gợi ý kiểu" | `py-typing` |
| Specializing Interpreter | specializing adaptive interpreter | CPython 3.11+ thay bytecode bằng bản chuyên theo kiểu hay gặp | "Trình thông dịch chuyên biệt" | `py-cpython-execution` |
| Unit of Work / Identity Map | unit of work; identity map | gom thay đổi để flush một lần; một dòng chỉ có một object trong session | "Đơn vị công việc" | `py-sqlalchemy` |
| N+1 Query | N+1 query | 1 query lấy danh sách rồi N query lấy phần liên quan | "Truy vấn N+1" | `py-django`, `db-query-tuning` |
| Lock File | lock file | file ghim đúng phiên bản mọi dependency để build lặp lại được | "Tệp khoá" | `py-packaging-env` |
| Virtual Environment | virtual environment; venv | thư mục cài package riêng cho từng project | "Môi trường ảo" | `py-packaging-env` |
| Late Ack (`acks_late`) | late ack; `acks_late` | Celery ack sau khi chạy xong nên task chạy lại nếu worker chết, kéo theo phải idempotent | "Xác nhận muộn" | `py-task-queues` |
| Deterministic / Sampling Profiler | deterministic profiler, sampling profiler | deterministic ghi mọi lời gọi; sampling lấy mẫu stack định kỳ | "Trình lấy mẫu" | `py-profiling` |
| Packaging | packaging; wheel, `pyproject.toml`, virtual environment | build và phân phối package Python, quản lý dependency | "Đóng gói & kiểm thử", "Đóng gói Python" | `py-packaging-env` |
| Key (mật mã, sort) | key (symmetric key, private key; sort key); `key=` trong Python | bí mật dùng để mã hoá/ký / giá trị để so sánh khi sort | "Khoá mật mã", "Khoá sắp xếp" | `sec-crypto-primitives`, `dsa-sorting` |
| Lazy Import | lazy import | hoãn import tới lúc dùng để giảm thời gian khởi động | "Nhập lười" | `py-import-system` |
| Vectorization | vectorization | một phép tính trên cả mảng thay cho vòng lặp Python | "Vector hoá" | `py-performance` |
| Metaclass | metaclass; `__init_subclass__`, `__set_name__` | class của class; hook tạo class nhẹ hơn metaclass | "Siêu lớp" | `py-metaprogramming` |
| Subinterpreter | subinterpreter; `concurrent.interpreters`, `InterpreterPoolExecutor` | nhiều interpreter trong một process, cô lập như process, GIL riêng | "Trình thông dịch con" | `py-subinterpreters` |
| Linter / Formatter / Type Checker | linter, formatter, type checker; ruff, mypy, pre-commit | công cụ tự động bắt lỗi, chuẩn hoá kiểu chữ, kiểm kiểu trước khi merge | "Trình kiểm tra mã" | `py-code-quality` |
<!-- terminology:end -->

## 4. Từ tiếng Việt nhiều nghĩa: không dùng cho khái niệm kỹ thuật

Những từ dưới đây có hai nghĩa trở lên. Dùng chúng cho khái niệm kỹ thuật làm người đọc phải đoán, nên trong **mọi** văn bản (không chỉ nhãn) viết key term:

`scripts/check.mjs` báo lỗi các từ có nghĩa được giữ là "(không dùng)" và "đa luồng", "đơn luồng" ở mọi chỗ trong `content/` (trừ trong `code` và URL, D3160). Các từ còn lại phụ thuộc ngữ cảnh nên chưa tự kiểm.

| Từ | Nghĩa được giữ | Nghĩa phải viết bằng key term |
|---|---|---|
| luồng | dòng chảy, luồng xử lý ("luồng chính của bài") | thread ("đa luồng" → "multi-thread", "đơn luồng" → "single-thread") |
| tiến trình | (không dùng) | process |
| song song | parallel: chạy cùng lúc thật (upload song song nhiều chunk, nhiều consumer đọc song song) | concurrent: hai request/transaction cùng chạm một dữ liệu → "đồng thời" |
| phân vùng | (không dùng) | partition (dữ liệu), network partition (mạng) |
| phân mảnh | fragmentation của heap ("phân mảnh bộ nhớ") | sharding |
| băm | (không dùng) | hash |
| giao dịch | giao dịch tiền ("lịch sử từng giao dịch" trong `payment`) | transaction của database |
| đồng thuận | (không dùng) | consensus |
| hàng đợi | phép so sánh đời thường ("như hàng đợi") | queue khi nói về thành phần hệ thống |
| khoá | lock khi đã rõ ngữ cảnh ("giữ khoá", "khoá dòng"); "khoá chính", "khoá ngoại" (tên chuẩn của PK, FK) | key của cache/Redis/partition → viết "key". *Chưa rà hết khoảng 100 chỗ "khoá" hiện có; sửa dần khi đụng tới topic.* |
| chịu lỗi | chịu lỗi chính tả trong fuzzy search | fault tolerance: lần đầu viết "chịu lỗi (fault tolerance)" |
| phân trang | (không dùng trong nhãn) | pagination (API) hoặc paging (bộ nhớ) |

## 5. Thêm thuật ngữ mới

1. Tìm key term trong tài liệu chính thức hoặc Hello Interview; ghi đúng cách viết của nguồn.
2. Thêm một dòng vào bảng §3, trong nhóm phù hợp. Cột "Không dùng trong nhãn" chỉ ghi cụm hai chữ trở lên, trong ngoặc kép thẳng `"…"`.
3. Là viết tắt thì thêm vào `content/glossary.js` (mỗi viết tắt một lần).
4. Chạy `node scripts/check.mjs`.
