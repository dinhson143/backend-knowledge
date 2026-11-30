# Kế hoạch sơ đồ SVG tĩnh

Đi qua mọi topic và problem, hỏi: có cấu trúc nào người học hiểu nhanh hơn hẳn nhờ một hình tĩnh, mà sim hiện có chưa thể hiện? Quy ước vẽ: D11 và cuối `content/_TEMPLATE.js`.

## Đã vẽ (theo thứ tự ưu tiên)

| # | Topic / problem | File | Sơ đồ | Vì sao cần | Nguồn |
|---|---|---|---|---|---|
| 1 | `networking` | `networking-layers-tcp.svg` | Gói tin bọc 3 header (IP, TCP, HTTP) + ai đọc tới đâu (router, L4 LB, L7 LB); TCP 3-way handshake với seq/ack | Bảng 3 tầng chỉ là chữ; sim `lb` cho thấy routing chứ không cho thấy vì sao L4 không đọc được URL; handshake = 1 RTT chưa có hình | https://www.rfc-editor.org/rfc/rfc9293.html |
| 2 | `indexing` | `indexing-btree.svg` | B-Tree: root → leaf page, leaf nối nhau, range scan đi xuống một lần rồi quét ngang | Chưa có sim nào; "vì sao B-Tree làm được range còn hash thì không" cần thấy thứ tự ở leaf | https://www.postgresql.org/docs/current/btree.html |
| 3 | `indexing` | `indexing-composite-index.svg` | Index `(Ho, Ten)` sắp theo Ho rồi Ten; 3 query: khối liền / một dòng / rải rác | Leftmost prefix là quy tắc hay bị hỏi, nhìn thứ tự là hiểu ngay | https://dev.mysql.com/doc/refman/8.4/en/multiple-column-indexes.html |
| 4 | `sharding` | `sharding-range-vs-hash.svg` | Range-based vs hash-based: query khoảng, hot spot khi key tăng dần, scatter-gather | Sim `hash-ring` chỉ nói consistent hashing, không so range với hash | https://www.mongodb.com/docs/manual/sharding/ |
| 5 | `cap` | `cap-pacelc.svg` | Cây PACELC: có partition → A/C, không partition → L/C, ví dụ hệ thống theo bài báo gốc | Sim `cap` chỉ có nhánh partition (CP/AP); nhánh "Else" chưa có hình | https://www.cs.umd.edu/~abadi/papers/abadi-pacelc.pdf |
| 6 | `caching` | `caching-tiers.svg` | 4 chỗ đặt cache trên đường request (client, CDN, in-process mỗi instance, Redis dùng chung) → DB | Sim `cache-aside`, `cache-write`, `stampede` đều chỉ có app + cache + DB, không có client/CDN | https://aws.amazon.com/caching/ |
| 7 | `bigo` | `bigo-growth.svg` | Đường tăng trưởng O(1)…O(n²) + số phép tính khi n = 10⁵ so với ~10⁸/giây | Sim `binary-search` chỉ có log n; bảng chưa cho thấy độ dốc | (không cần — toán) |
| 8 | `bigdata-ds` | `bigdata-ds-bloom-filter.svg` | Bloom filter 12 bit, k = 3: thêm 2 phần tử, 1 query âm chắc chắn, 1 false positive | Bảng chỉ nói "có false positive, không false negative"; hình cho thấy vì sao | https://redis.io/docs/latest/develop/data-types/probabilistic/bloom-filter/ |
| 9 | `lb-gateway-cdn` | `lb-gateway-cdn-request-path.svg` | Đường đi: DNS → CDN edge (hit/miss → origin) cho static; API Gateway → LB → instance cho API | Ba thành phần hay bị nhầm vị trí; sim `lb` chỉ có LB | https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/HowCloudFrontWorks.html |
| 10 | `streams` | `streams-event-sourcing.svg` | Event store append-only, state = fold, snapshot, projection ra read model | Topic chưa có sim nào; fold + snapshot dễ hiểu bằng hình | https://learn.microsoft.com/en-us/azure/architecture/patterns/event-sourcing |
| 11 | problem `uber` | `uber-geohash.svg` | Geohash: bit kinh/vĩ độ xen kẽ, prefix chung = ô lớn chung; GEOSEARCH quét 1+8 ô rồi lọc theo bán kính | HLD sim chỉ có hộp "Redis GEO"; cơ chế tìm gần chưa có hình | https://redis.io/docs/latest/commands/geoadd/ |
| 12 | `core-db` | `core-db-btree-vs-lsm.svg` | B-Tree sửa page tại chỗ vs LSM-Tree: memtable + commit log → flush tuần tự ra SSTable → compaction; đường đọc qua Bloom filter | Bảng của topic chỉ có một câu về LSM; đánh đổi ghi/đọc thấy ngay trên hình | https://cassandra.apache.org/doc/latest/cassandra/architecture/storage-engine.html |
| 13 | `bigdata-ds` | `bigdata-ds-count-min-sketch.svg` | 3 × 8 bộ đếm, ví dụ A/B/C và phần tử D chưa thấy bị đếm dư | "Chỉ đếm dư" cần thấy va chạm mới hiểu | https://redis.io/docs/latest/develop/data-types/probabilistic/count-min-sketch/ |
| 14 | `data-modeling` | `data-modeling-denormalize.svg` | venues/events chuẩn hoá vs chép `venue_name`; đọc JOIN vs đổi tên sửa 1 + N dòng | Bước 5 của topic dùng đúng ví dụ `venue_name` | https://learn.microsoft.com/en-us/previous-versions/troubleshoot/microsoft-365/microsoft-365-apps/access/database-normalization-description (bài lưu trữ) |
| 15 | `ds` | `ds-heap-array.svg` | Min-heap dạng cây ↔ mảng, con ở 2i+1/2i+2 | Bảng nói "cây nhị phân lưu trong mảng" mà chưa có hình | https://docs.python.org/3/library/heapq.html |
| 16 | `eks` | `eks-control-data-plane.svg` | Control plane (≥2 API server, 3 etcd trên 3 AZ) vs data plane (node group, Karpenter/Auto Mode, Fargate) | `eks-flow` chỉ có một hộp "control plane" | https://docs.aws.amazon.com/eks/latest/userguide/eks-architecture.html |
| 17 | `container-basics` | `container-basics-vm-vs-container.svg` | VM: hypervisor, mỗi VM guest OS + kernel; container: một kernel host, mỗi container một bộ namespace + cgroup | Bảng so sánh chỉ là chữ; `container-stack` nói ai quản lý lớp nào trên AWS, không nói kernel | https://docs.docker.com/get-started/docker-concepts/the-basics/what-is-a-container/, https://man7.org/linux/man-pages/man7/namespaces.7.html |
| 18 | `container-basics` | `container-basics-image-layers.svg` | Layer chỉ đọc dùng chung (digest), layer ghi được của từng container, copy-up khi ghi lần đầu | "Copy-on-write" và "xoá container mất dữ liệu" cần thấy hai lớp | https://docs.docker.com/engine/storage/drivers/, OCI image-spec `layer.md`, `descriptor.md` |
| 19 | `dockerfile` | `dockerfile-multi-stage.svg` | Stage build có gì, chỉ `node_modules` + `dist/` `COPY --from=build` sang stage distroless, `USER 10001:10001` | Sim `docker-build-cache` nói cache, không nói stage | https://docs.docker.com/build/building/multi-stage/, https://docs.docker.com/build/building/best-practices/, https://github.com/GoogleContainerTools/distroless |
| 20 | `k8s-core` | `k8s-core-components.svg` | Control plane + node; luồng trạng thái qua kube-apiserver (chỉ nó chạm etcd), CRI; luồng traffic theo luật mạng do kube-proxy cài | `eks-control-data-plane.svg` là góc nhìn AWS; `k8s-reconcile` không có kube-proxy/CRI | https://kubernetes.io/docs/concepts/overview/components/, …/architecture/cri/, …/reference/networking/virtual-ips/ |
| 21 | `k8s-core` | `k8s-core-deployment-service-gateway.svg` | Deployment → ReplicaSet v1/v2 giữa rolling update → pod; Service chọn theo label (cả v1, v2), EndpointSlice: chỉ endpoint ready nhận traffic; HTTPRoute `parentRefs`/`backendRefs` | Quan hệ sở hữu vs chọn theo label vs tham chiếu hay bị trộn | https://kubernetes.io/docs/concepts/workloads/controllers/deployment/, …/services-networking/service/, …/endpoint-slices/, …/gateway/ |
| 22 | `net-tls` | `net-tls-13-handshake.svg` | TLS 1.3 bắt tay đầy đủ: ClientHello + `key_share`, ServerHello, các tin `{…}` mã hoá bằng khoá handshake, phần mTLS (CertificateRequest, chứng chỉ client), 1 RTT | Bảng 5 bước chỉ là chữ; `net-url-to-page-rtt.svg` đếm RTT, không nói tin nào được mã hoá | https://www.rfc-editor.org/rfc/rfc8446#section-2 |
| 23 | `net-tcp-deep` | `net-tcp-close-time-wait.svg` | Đóng kết nối: FIN/ACK hai chiều với seq/ack như hình 12 của RFC, trạng thái mỗi bên, TIME-WAIT 2×MSL (Linux 60 giây), CLOSE-WAIT chờ app | `networking-layers-tcp.svg` chỉ có bắt tay; TIME_WAIT và CLOSE_WAIT là câu hỏi hay gặp nhất của topic | https://www.rfc-editor.org/rfc/rfc9293#section-3.6, `TCP_TIMEWAIT_LEN` trong `include/net/tcp.h` của Linux |
| 24 | `thr-thread-pool` | `thr-thread-pool-execute.svg` | Bốn bước của `execute()`: dưới core tạo thread, đủ core vào queue, queue đầy tạo tới max, vẫn đầy thì 4 rejection policy; queue không giới hạn làm bước 2 luôn thành công | Thứ tự "queue trước, max sau" là chỗ hay hiểu sai; topic chưa có sim | https://docs.oracle.com/en/java/javase/21/docs/api/java.base/java/util/concurrent/ThreadPoolExecutor.html |
| 25 | `async-event-loop` | `async-event-loop-node-phases.svg` | Chọn Node.js: 6 phase, poll chờ epoll/kqueue/IOCP và nhận kết quả worker pool (fs, `dns.lookup`, crypto, zlib), nextTick rồi microtask sau mỗi thao tác (CommonJS), luật poll chờ bao lâu | Bảng "một vòng" chỉ có 3 dòng chữ; phase và vì sao `setImmediate` trước `setTimeout` trong callback I/O cần thấy thứ tự | https://nodejs.org/en/learn/asynchronous-work/event-loop-timers-and-nexttick, https://nodejs.org/en/learn/asynchronous-work/dont-block-the-event-loop, https://nodejs.org/api/process.html |
| 26 | `io-blocking-models` | `io-blocking-models-timeline.svg` | 4 mô hình trên trục thời gian với hai pha (chờ dữ liệu, chép): thread ngủ, hỏi lại `EAGAIN`, ngủ trong `epoll_wait` cho nhiều fd, async để kernel làm cả hai pha; ghi chú signal-driven | Bảng 4 dòng nói "ai chờ pha nào" bằng chữ; trục thời gian cho thấy ngay chỗ thread bị giữ | https://man7.org/linux/man-pages/man7/io_uring.7.html, https://man7.org/linux/man-pages/man7/epoll.7.html |
| 27 | `hw-numbers-float` | `hw-numbers-float-ieee754.svg` | 64 bit của `0.1` (dấu, 11 bit mũ, 52 bit phần lẻ, tính bằng `struct.pack`), giá trị thật `3602879701896397 / 2**55`; trên 2⁵³ khoảng cách giữa hai double là 2 | "53 bit significand" và `MAX_SAFE_INTEGER` là chữ; nhìn bit thấy vì sao 0.1 bị làm tròn | https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number, https://docs.python.org/3/tutorial/floatingpoint.html |
| 28 | `py-memory-gc` | `py-memory-gc-refcount-generations.svg` | Refcount 2 → 1 → 0 giải phóng ngay; vòng `x.peer`/`y.peer` giữ rc = 1 chờ GC; 3 thế hệ, `threshold0`/`threshold1`, chỉ container được theo dõi; ngưỡng ghi "đo trên 3.14.6" và mốc 3.14.5 (D202) | Ví dụ code của topic in kết quả; hình cho thấy vì sao vòng không về 0 | https://docs.python.org/3/library/gc.html |
| 29 | `dsa-sliding-window` | `dsa-sliding-window-steps.svg` | 8 khung của `longest_unique("abcabcbb")` (sinh bằng chính template của topic): cửa sổ, ô vừa bị bỏ, vị trí right, best | Template co giãn khó hình dung "left chỉ tiến" nếu chỉ đọc code; hình cho thấy vì sao vòng `while` lồng vẫn O(n) | (không cần — thuật toán, trace chạy từ code của topic) |
| 30 | `dsa-trees` | `dsa-trees-bfs-vs-dfs.svg` | Cùng cây 7 node: thứ tự thăm BFS theo tầng (queue từng vòng `while`) và DFS preorder, thứ tự xong postorder của `max_depth`, bộ nhớ một tầng so với chiều cao | Hai template của topic là code; thứ tự thăm và bộ nhớ khác nhau thấy ngay trên hình. Đặt ở `dsa-trees` vì `dsa-graphs` dựa trên nó (`needs`) | (không cần — thuật toán, theo template của topic) |
| 31 | `py-wsgi-asgi` | `py-wsgi-asgi-workers.svg` | Bên trong một worker: Gunicorn `sync` (1 request, phần còn lại xếp hàng), `gthread` (mỗi request một thread), Uvicorn (coroutine `await` nhả loop; blocking chặn cả worker); nhân process để dùng nhiều core | Bảng worker model là chữ; câu chuyện "request 5 ms chờ 3 giây" của topic cần thấy chỗ bị giữ | https://gunicorn.org/design/, https://asgi.readthedocs.io/en/latest/specs/main.html, https://peps.python.org/pep-3333/ |
| 32 | `wf-fan-out-fan-in` | sim `fan-out-join` | 5 nhánh rồi join; variant Wait for all (nhánh D treo, join treo tới timeout), Time out (gộp 4/5, bỏ câu muộn theo correlation id), First best | Bảng điều kiện xong chỉ là chữ; chưa sim nào có join | https://www.enterpriseintegrationpatterns.com/patterns/messaging/Aggregator.html |
| 33 | `wf-map-batch` | `wf-map-batch-distributed-map.svg` | 1.130 phần tử → 12 batch (`MaxItemsPerBatch` 100), 4 slot (`MaxConcurrency`), `ResultWriter` ra `SUCCEEDED`/`FAILED`/`PENDING`, ngưỡng lỗi 8,8% so 10% và 5% | Năm núm chỉnh trong bảng tác động lên nhau; cần thấy cùng lúc | https://docs.aws.amazon.com/step-functions/latest/dg/state-map-distributed.html, …/input-output-itembatcher.html, …/input-output-resultwriter.html |
| 34 | `wf-branch-wait` | `wf-branch-wait-callback.svg` | `.waitForTaskToken` + `HeartbeatSeconds`; ba ngả: `SendTaskSuccess` → `Choice`, `SendTaskFailure` → `Catch`, hết giờ → `States.Timeout` → leo thang | `long-task`, `durable-replay` không có callback token hay nhánh timeout | https://docs.aws.amazon.com/step-functions/latest/dg/connect-to-resource.html, …/concepts-error-handling.html, …/state-choice.html |
| 35 | `wf-chain` | `wf-chain-pipeline.svg` | 4 tầng + queue giữa các tầng, Resize 3 instance, claim check trỏ blob store, Q2 phình trước tầng chậm, DLQ | Sim `queue` chỉ một tầng; chưa có hình claim check | https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters, …/claim-check |
| 36 | `db-isolation-anomalies` | `db-isolation-anomalies-matrix.svg` | 4 level × dirty read, non-repeatable, phantom, write skew (serialization anomaly), lost update, theo PostgreSQL | Bảng của topic chỉ có 4 cột chuẩn; lost update nằm ở bảng khác; sim `isolation` đi từng ca, không cho thấy cả ma trận (D261) | https://www.postgresql.org/docs/current/transaction-iso.html |
| 37 | `consensus`, `replication` | sim `split-brain` | Primary–standby failover theo timeout sinh hai primary cùng bán; Raft 5 node chia 2/3, phía thiểu số không commit, nối mạng thì theo leader term mới | Sim `cap` chỉ 2 node, không có quorum; `redlock` nói fencing, không nói bầu leader (D262) | https://www.postgresql.org/docs/current/warm-standby-failover.html, https://etcd.io/docs/v3.5/op-guide/failures/ |
| 38 | `id-generation` | `id-generation-snowflake-bits.svg` | 1 bit dư + 41 bit timestamp + 10 bit machine id + 12 bit sequence; ba id cùng mili giây | Bảng ghi số bit bằng chữ; bố cục cho thấy vì sao id gần tăng dần | https://github.com/twitter-archive/snowflake/tree/snowflake-2010 |
| 39 | `auth` | `auth-oauth-code-pkce.svg` | Sequence 4 bên: tạo verifier/challenge, `/authorize` mang challenge, code về qua trình duyệt, `/token` kèm verifier, kẻ chặn code nhận `invalid_grant` | Topic tả PKCE bằng một câu; luồng nhiều bước dễ nhầm | https://www.rfc-editor.org/rfc/rfc7636, https://www.rfc-editor.org/rfc/rfc6749 |
| 40 | `deployment-safety` | `deployment-safety-blue-green-canary.svg` | Blue/green (router 100%/0%, rollback đảo router) cạnh canary (95/5, stage tăng dần, so với đối chứng); cùng một DB nên expand/contract | Bảng so sánh chỉ là chữ; chưa sim deploy nào | https://docs.aws.amazon.com/whitepapers/latest/blue-green-deployments/introduction.html, https://sre.google/workbook/canarying-releases/ |
| — | problem `web-crawler` | dùng lại `bigdata-ds-bloom-filter.svg` | Bảng "URL đã thấy" | Deep dive của bài nói đúng cơ chế này | Redis Bloom filter docs |
| — | problem `top-k` | dùng lại `bigdata-ds-count-min-sketch.svg` | CMS + heap khi chấp nhận sai số | Deep dive nêu đúng phương án này | Redis Count-min sketch docs |

## Đã xem, không vẽ (sim đã thể hiện)

| Topic | Sim đã có |
|---|---|
| `code-architecture` (Layered/Hexagonal/Onion/Clean/Vertical Slice) | `arch-dependency` vẽ từng kiến trúc và hướng phụ thuộc |
| `system-architecture` | `sys-arch-impact` |
| `ecs`, `ecs-vs-eks` (và `eks` ngoài sơ đồ #16) | `container-stack` (ai quản lý lớp nào), `ecs-flow`, `eks-flow`, `container-decide` |
| `consistent-hashing` | `hash-ring` (tương tác) |
| `rate-limiting` | `token-bucket` (tương tác) |
| `kafka`, `redis` | đã có SVG + nhiều sim |
| `queue`, `dist-lock`, `concurrency`, `core-db` (isolation; ma trận đầy đủ ở #26), `api-design` (rate limit, N+1), `search` (inverted index), `blob` (presigned), `patterns` | `queue`, `redlock`, `deadlock`, `isolation`, `token-bucket`, `n-plus-one`, `inverted-index`, `presigned`, `saga`/`seat`/`long-task`/`realtime`/`replica-lag` |
| `patterns-gof` | `observer`, `vending` |
| `dev-methods` | `tdd-codewalk` |
| Problem còn lại | HLD sim của từng bài đã vẽ thành phần; không có cấu trúc dữ liệu riêng nào cần hình ngoài các mục trên |

## Đã xem, không cần hình (nội dung là danh sách/khung, hình không thêm gì)

| Topic | Lý do |
|---|---|
| `delivery`, `lld-delivery`, `lld-problems-list`, `tech-cheatsheet` | Khung trả lời và danh sách; bảng đã đủ |
| `oop-pillars`, `solid`, `principles-other` | Nguyên tắc thiết kế; ví dụ code giải thích tốt hơn hình |
| `algo` | Nhận dạng pattern từ đề; sim `binary-search` đã có cho phần có thể vẽ |
| `dist-cache` | Topic tự trỏ về `caching`; sơ đồ 4 tầng cache + `redis-cluster-slots` đã phủ |
| `api-design`, `search` | `token-bucket`, `n-plus-one`, `inverted-index` đã phủ phần cơ chế |
| `code-testing-fundamentals` | Test pyramid là tam giác ba tầng; bảng đã có tốc độ, độ ổn định và tỉ lệ 80/15/5, hình không thêm cơ chế |
| `conc-memory-model` | Ví dụ reorder của JLS là hai dòng code mỗi thread, đã viết đủ trong bài; hình chỉ chép lại |
| `dsa-two-pointers` | Hai con trỏ cùng chiều đã thấy ở `dsa-sliding-window-steps.svg`; hai con trỏ đối đầu chỉ là hai mũi tên |
| `dsa-graphs` | Thứ tự BFS/DFS vẽ ở `dsa-trees` (tiên quyết của bài); phần còn lại (topo, union-find, Dijkstra) là template code |
| `py-asyncio` | Vòng lặp event loop đã vẽ ở `async-event-loop`, worker ASGI ở `py-wsgi-asgi` |

## Không vẽ

| Topic | Lý do |
|---|---|
| `numbers` (thang latency) | Không có nguồn chính thức hiện hành cho bộ số RAM/SSD/mạng: nguồn gốc là slide của Jeff Dean (2009), trước thời SSD phổ biến, và các bản "cập nhật" là blog cá nhân. Vẽ thang log từ số không có nguồn sẽ trái luật "facts từ tài liệu chính thức". Bảng của topic đã ghi bậc độ lớn. |
