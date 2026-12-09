# Product review trước đợt phát hành kiến thức mới

Nhánh `backlog/integrate` (HEAD `2e6be74`), ngày 2026-11-30. Chỉ đọc, không sửa repo (`git status` sạch).
`node scripts/check.mjs`: **128 topic · 13 problem · 57 sim, không lỗi.**

Mức: **P0** phải sửa trước phát hành · **P1** nên sửa · **P2** làm khi rảnh.
Nhiều mục dưới đây đụng một quyết định đã có. Những chỗ đó ghi "sửa Dn, cần duyệt" và không coi là bug.

---

## 0. Phần đã ổn (để khỏi kiểm lại)

- Cả 128 topic đều có `goal`, `story`, `cards`. Không topic nào mồ côi khỏi `ROADMAP`. Không `needs` nào trỏ id không tồn tại.
- Đợt 2 trong `product-learning-flow.md` §8.2 đã viết đủ 42 topic. 20 P0 của `tree-expansion.md` cũng đã có đủ.
- `title`, `goal` khớp §7.3, trừ 3 chỗ đã ghi quyết định: D132, D141 và "context switch" theo D104.
- Giới hạn cấu trúc của writing-slim đều đạt: không topic nào quá 7 `points`, quá 2 `tips` hay quá 3 `cards`. Không có ký tự cấm trong văn bản. Các ký tự ✓ ★ 💥 chỉ nằm trong trạng thái node của sim, đó là chỗ được phép.
- Q28 đã làm (D82): `eks` chỉ giữ phần riêng của AWS và trỏ sang `k8s-core`. Q19 cũng đã làm: sim `container-stack` có thêm ECS Managed Instances.
- Ranh giới D172 giữa `rate-limiting` (khái niệm) và problem `rate-limiter` (limiter phân tán) được giữ đúng.

---

## 1. Lộ trình (giai đoạn, chặng, needs)

### 1.1 [P0] Goal của giai đoạn `svc` hứa nội dung chưa có
- **Vị trí:** `content/roadmap.js:43`.
- **Vấn đề:** goal ghi "tách được service theo nghiệp vụ … và giữ dữ liệu nhất quán giữa các service". Thực tế giai đoạn chỉ có chặng `svc.comm` với 3 topic. Các chặng `svc.split` và `svc.data` (D111, D170) chưa có topic nào. Người học đọc goal ở trang chủ sẽ chờ phần không tồn tại.
- **Đề xuất:** tạm rút goal về phần đang có, ví dụ "Học xong bạn chọn được cách các service gọi nhau (sync hay async), cho chúng tìm thấy nhau và đặt API Gateway/BFF đúng chỗ." Khi viết xong `service-decomposition` và `event-driven-architecture`/`cqrs` thì trả lại goal của §2.5.

### 1.2 [P1] Chặng `s3.workflow` dài 8 topic, thứ tự làm người học đọc khái niệm trước khi được dạy (sửa D221, cần duyệt)
- **Vị trí:** `content/roadmap.js:41`.
- **Vấn đề:**
  - **Durable execution được dùng trước khi dạy.** `durable-execution` đứng cuối chặng, nhưng các topic trước đã dùng khái niệm của nó:
    - `wf-chain` (bảng T2) ghi "Kết quả ghi vào event history";
    - `wf-branch-wait` dạy durable timer và replay theo signal ("Signal nằm trong history nên replay vẫn thấy…");
    - `pattern-multi-step:96` và `wf-dag` đều ghi "xem Durable Execution".
  - **Outbox đứng sau phần cần nó.** `outbox-cdc` là nền cho saga kiểu choreography (phát event tin cậy) nhưng lại đứng sau `wf-dag`.
  - **Giai đoạn s3 quá dài.** Chặng có 8 topic, chặng dài nhất ở lộ trình chính; các chặng SD khác có 1–5. Cả giai đoạn s3 vì vậy có 16 topic. Hai topic `wf-map-batch` và `wf-dag` thiên về data/batch engineering (Distributed Map, `ResultWriter`, Airflow `data_interval_start`), không phải câu hỏi cốt lõi của vòng backend.
- **Đề xuất:**
  - `s3.workflow` = `outbox-cdc`, `pattern-multi-step`, `wf-chain`, `wf-fan-out-fan-in`, `durable-execution`, `wf-branch-wait`.
  - Thêm chặng `optional` mới `s3.workflow-deep` "Đào sâu: Batch & Pipeline" = `wf-map-batch`, `wf-dag`. Chặng này đặt cuối s3 nên D29 tự xử lý khối "Hết giai đoạn".
  - `durable-execution.needs`: `["queue","idempotency"]` → `["pattern-multi-step","idempotency"]` (`durable-execution.js:7`).
  - `wf-branch-wait.needs`: `["wf-chain"]` → `["wf-chain","durable-execution"]` (`wf-branch-wait.js:7`).
  - Ghi một D mới thay phần thứ tự của D221.

### 1.3 [P1] `needs` bị bỏ khi viết nhưng chưa thay, nên topic thành gốc cây
- **Vị trí:** `dsa-trees`, `dsa-two-pointers`, `dsa-dp`, `dsa-design-ds`, `conc-classic-problems`, `io-blocking-models`.
- **Vấn đề:**
  - So với §7.3, đã bỏ `dsa-recursion`, `dsa-arrays-hashing`, `dsa-linked-list`, `conc-producer-consumer`, `os-file-descriptors` vì các topic này chưa có (D131, D190).
  - Riêng `dsa-trees` và `dsa-two-pointers` bị bỏ mà **không có D nào ghi lại**.
  - Hậu quả là 4 topic DSA không có "Cần nắm trước", trông như bài mở đầu dù đứng sau `ds`/`algo`.
- **Đề xuất:** dùng tiên quyết tạm có sẵn, rồi thay lại khi có topic gốc:
  - `dsa-trees` → `["ds"]`;
  - `dsa-two-pointers` → `["algo"]`;
  - `dsa-dp` → `["algo"]`;
  - `dsa-design-ds` → `["ds"]`;
  - `io-blocking-models` → `["thr-thread-vs-process"]`.

  Ghi bổ sung vào D190 hai drop chưa có ghi chép.

### 1.4 [P2] Nhánh `ops` kéo theo `arch`
- **Vị trí:** `observability`, `deployment-safety`, `image-delivery` cùng có `needs` `system-architecture`, nằm ở nhánh `arch` (đứng sau `ops` và `cloud` trong sidebar).
- **Vấn đề:** cross-branch được phép. Nhưng người học mở nhánh Vận hành thì gặp tiên quyết ở nhánh xếp sau. Giai đoạn chính `svc` (nói về microservices) lại không trỏ tới `system-architecture`.
- **Đề xuất:** chọn một trong hai:
  - dời giai đoạn `arch` lên ngay sau `code` trong `ROADMAP`;
  - hoặc thêm `system-architecture` vào `needs` của `sync-vs-async-comm` (thay `api-design`, vốn đã có qua `queue`). Phương án này làm `svc` có lối vào tự nhiên.

### 1.5 [P2] Thứ tự `cap` và `replication`
- **Vị trí:** `roadmap.js:33`, `cap.js:7` (`needs: ["sharding"]`), `replication.js:7`.
- **Vấn đề:** CAP là hệ quả của replication khi có partition. `cap` cần `sharding` là liên kết yếu.
- **Đề xuất:** đổi thứ tự thành `replication`, `cap`, `multi-region`:
  - `replication.needs` = `["core-db"]`;
  - `cap.needs` = `["replication"]`.

  Thứ tự này lệch §7.3, cần duyệt.

### 1.6 [P2] Nhãn còn ký tự bị D220 bỏ
- **Vị trí:**
  - `topics/arch/code-architecture.js:5` "Kiến trúc code: Layered → Clean";
  - stage `dsa` "Coding · DSA" (`roadmap.js`);
  - sim `cache-aside` "miss → hit → invalidate";
  - sim `container-decide` "Trả lời 7 câu → ECS hay EKS".
- **Đề xuất:**
  - "Kiến trúc code: Layered đến Clean" (hoặc "Code Architecture");
  - "Coding & DSA";
  - "Cache-aside: miss, hit, invalidate";
  - "7 câu hỏi chọn ECS hay EKS".

  Thêm một luật vào `check.mjs` để cấm `→ › ∥ ·` trong `title`.

### 1.7 [P2] `needs` thừa vì đã suy được qua tiên quyết khác
18 chỗ. Không vi phạm luật, nhưng trái chữ "tiên quyết trực tiếp" của `_TEMPLATE.js`. Ví dụ: `auth` có `networking` (đã có qua `api-design`), `pattern-multi-step` có `queue` (đã có qua `idempotency`), `sync-vs-async-comm` có `api-design` và `queue`. Làm gộp khi đụng các file đó.

---

## 2. Trùng lặp và mâu thuẫn

### 2.1 [P0] EKS scale "3 lớp" hay "2 lớp"
- **Vị trí:**
  - `topics/cloud/eks.js:6` (goal "scale 3 lớp") và `eks.js:126` (mục "Scaling 3 lớp": HPA/KEDA, VPA, node);
  - `sims/eks-flow.js:3` (title "scale 2 lớp"), dòng 6 và 89;
  - `topics/cloud/k8s-operations.js:198` ("Autoscaling có hai lớp").
- **Vấn đề:** hai topic và một sim nói ngược nhau ngay trong cùng nhánh.
- **Đề xuất:** thống nhất "2 lớp: pod (HPA/KEDA) và node (Karpenter/CA)". VPA là chỉnh kích thước pod, không phải một lớp scale. Sửa goal của `eks` thành "… và scale pod lẫn node". Đổi tiêu đề mục thành "Scaling: pod và node", ghi VPA thành một ý phụ.

### 2.2 [P1] `eks` còn giữ phần nay đã có nhà ở `k8s-operations`
- **Vị trí:** `eks.js`, mục "Object Kubernetes: phần riêng trên AWS" (dòng HPA), "Scaling 3 lớp" và "Câu hỏi hay bị hỏi sâu" (Pod Pending, noisy neighbor, requests/limits).
- **Vấn đề:** D82 giữ HPA ở `eks` vì "`k8s-operations` chưa viết". Nay topic đó đã có công thức HPA, requests/limits và probe.
- **Đề xuất:**
  - bỏ dòng HPA trong bảng object;
  - rút "Scaling" về phần riêng của AWS (KEDA với SQS, Karpenter/Auto Mode, Fargate không có node);
  - Pod Pending và noisy neighbor chỉ giữ nguyên nhân riêng AWS (hết IP subnet do VPC CNI) và trỏ sang "Chạy ổn định trên Kubernetes".

  Ghi vào D82 là phần "giữ HPA" hết hiệu lực.

### 2.3 [P1] Saga lặp ở 5 chỗ; `patterns` chưa thành trang tổng hợp (D22, D113)
- **Vị trí:**
  - `pattern-multi-step` (nhà chính theo D113/D221);
  - `durable-execution` (dòng "Saga choreography", ý "Saga trên workflow" — được phép theo D113);
  - `patterns.js` (ý "+ Saga choreography/Orchestration", dòng bảng "Multi-Step Processes");
  - `system-architecture` (ý "Transaction xuyên service");
  - sim `saga`.
- **Vấn đề:** bảng orchestration/choreography xuất hiện ở 3 topic. `patterns` vẫn dạy lại optimistic/pessimistic lock (đã có ở `db-locking`) và read replica (đã có ở `replication`) thay vì là bản đồ trỏ đi.
- **Đề xuất:**
  - xoá ý saga trong `patterns` và đổi ô "Giải pháp" của dòng Multi-Step thành "Saga, workflow engine: xem Multi-step Processes";
  - `system-architecture` giữ một câu và trỏ `pattern-multi-step`;
  - `patterns.needs` = `["dist-lock","pattern-multi-step","caching"]` để chip "Cần nắm trước" dẫn sang bài mới.

### 2.4 [P1] `pattern-multi-step` và `wf-fan-out-fan-in` lặp nhau, và nói lệch về Celery `map`
- **Vị trí:** ý thứ 5 và 6 của `pattern-multi-step` ("Fan-in tốn", "Nhánh song song lỗi"); dòng Map trong bảng và card 1.
- **Vấn đề:**
  - Hai ý trên lặp gần nguyên văn phần "Nhánh lỗi" và "Join đếm thế nào" của `wf-fan-out-fan-in`.
  - Bảng của `pattern-multi-step` xếp Celery `map, starmap, chunks` ngang hàng `Map` của Step Functions. Card nói map có "số nhánh theo dữ liệu". Trong khi đó `wf-map-batch` (đúng theo docs Celery) ghi `map` "gửi **một** message và chạy tuần tự".
- **Đề xuất:**
  - chuyển hai ý sang `wf-fan-out-fan-in` (hoặc xoá vì bên đó đã có);
  - ô Celery của dòng Map ghi "`chunks` (song song theo nhóm); `map` chạy tuần tự trong một task";
  - dùng chỗ trống cho ý chọn orchestration hay choreography.

### 2.5 [P1] `concurrency` dạy lại chuyện của `conc-race-condition` và của SD
- **Vị trí:** `topics/lld/concurrency.js`:
  - `story` (dòng 12) cùng câu chuyện "ghế A5 bán hai lần" với `conc-race-condition`;
  - ý 1 định nghĩa lại race condition;
  - ý 6–7 nói distributed lock, Kafka, idempotency (bài SD).
- **Đề xuất:**
  - `story` đổi sang deadlock (hai thread giữ chéo lock);
  - ý 1 rút thành "Correctness: xem Race Condition";
  - bỏ ý "+ Idempotency" và rút ý "Multi-server" thành một câu trỏ sang `dist-lock` và `idempotency`;
  - sim `redlock` đổi `topics` từ `["dist-lock","concurrency"]` thành `["dist-lock","consensus"]`, vì lock phân tán không thuộc bài thread.

### 2.6 [P2] Các chồng lấn nhỏ, đã có ranh giới, chỉ cần một câu trỏ
- **`lb-gateway-cdn` và `api-gateway-bff`:** cả hai liệt kê việc của API Gateway (routing, auth, rate limit). `lb-gateway-cdn` nên giữ một câu và thêm "BFF, API composition: xem API Gateway, BFF & API Composition".
- **202 Accepted cùng status endpoint:** có ở `patterns` (card), `sync-vs-async-comm`, `wf-branch-wait`, sim `long-task`. Nên để nhà chính ở `wf-branch-wait` (Asynchronous Request-Reply), các bài khác một câu.
- **Backpressure:** có ở `queue`, `wf-chain`, `async-backpressure`, mỗi bài một góc nhìn. Ổn, chỉ cần `queue` trỏ sang `async-backpressure` ở mức code.

### 2.7 Số liệu: không thấy lệch đáng kể
Đã so các con số sau giữa các bài, đều khớp:
- replica lag: "dưới 1 giây", "vài ms đến vài giây", ví dụ 2 giây;
- giới hạn Step Functions: 1 năm, 5 phút, 256 KiB, 25.000 entry;
- write-through: một định nghĩa (Q5 đã làm);
- hot key: thống nhất key salting `key#0..N` (Q6 đã làm);
- context switch: chỉ có ở `os-context-switch`.

Mâu thuẫn duy nhất tìm được là 2.1.

---

## 3. Lỗ hổng so với kế hoạch

### 3.1 [P0 quyết định / P1 viết] D22 mới làm 1 trên 8 topic pattern; 9/13 bài vẫn chờ tới GĐ6
- **Vị trí:** `product-learning-flow.md` §3.2 (bảng 8 id), D22. `content/problems/*.js:7` có 9 bài chứa `patterns`.
- **Vấn đề:**
  - Mới có `pattern-multi-step`. Còn thiếu 7 topic: `pattern-scaling-reads`, `pattern-scaling-writes`, `pattern-realtime`, `pattern-long-tasks`, `pattern-contention`, `pattern-blobs`, `pattern-proximity`.
  - D22 đặt mốc "sau khi xong điều hướng và goal/needs", mốc đó đã qua lâu. Cổ chai "9/13 bài chỉ đủ nền ở GĐ6" vẫn y nguyên, kể cả Yelp (mức Khởi động).
- **Đề xuất:**
  - **P0 (quyết định, không viết):**
    - ghi vào decisions là đợt này làm hay hoãn D22;
    - bỏ `patterns` khỏi `payment.topics` và thay bằng `pattern-multi-step`, vì pattern duy nhất payment dùng là multi-step. Payment khi đó mở ở GĐ3 thay vì GĐ6. Việc này đổi "đủ nền" và chặng kiểm tra (D43), nên cần người dùng duyệt như D74.
  - **P1 (viết):** viết theo thứ tự gỡ cổ chai nhiều bài nhất:
    1. `pattern-contention` (ticketmaster, uber);
    2. `pattern-realtime` (whatsapp, google-docs);
    3. `pattern-proximity` (yelp, uber);
    4. `pattern-scaling-reads` và `pattern-scaling-writes` (news-feed, ad-click);
    5. `pattern-blobs` (dropbox);
    6. `pattern-long-tasks`.

    Mỗi topic viết xong thì đổi `problem.topics` từ `patterns` sang pattern cụ thể. Các sim `seat`, `realtime`, `presigned`, `long-task`, `replica-lag` lúc đó thêm id pattern mới vào `topics`.

### 3.2 [P0] Chặng workflow không có mô phỏng nhúng và không có bài luyện nào trỏ tới
- **Vị trí:** `sims/saga.js:4` (`topics: ["patterns"]`). Không problem nào có `pattern-multi-step` hay `wf-*` trong `topics`.
- **Vấn đề:**
  - 6 topic mới (`pattern-multi-step`, `wf-*`) không có mục "Hình dung": không sim nào có id của chúng trong `topics`, cũng không có SVG.
  - Các topic này cũng không có "Dùng trong bài". Chặng vừa phát hành chỉ có chữ.
  - Sim `saga` lại chỉ nhúng ở `patterns` (GĐ6).
- **Đề xuất:** sửa rẻ trước phát hành:
  - `saga.topics` = `["patterns","pattern-multi-step"]`;
  - `long-task.topics` thêm `"wf-branch-wait"` (202 cùng status endpoint là đúng nội dung "Asynchronous Request-Reply");
  - `durable-replay.topics` thêm `"wf-branch-wait"` (durable timer, replay);
  - `payment.topics` như 3.1;
  - `ad-click.topics` thêm `"wf-dag"` nếu deep dive "đối soát" là batch job theo lịch (đọc lại trước khi thêm).

  Thêm `topics` của problem phải duyệt theo D74; thêm `topics` của sim thì không đổi gating.

### 3.3 [P1] Q29 (D31 hoãn tới "giai đoạn 2") vẫn mở phần lớn
Đã phân loại 24 ý trong `content-gaps.md` A2 và A4:

- **Đã có ở topic mới, chỉ cần một câu trỏ, không viết lại:**
  - HTTP/2 multiplexing → `net-http-versions`;
  - TLS 1.3 1-RTT → `net-tls`;
  - ETag/`If-Match` → `db-locking`, `conc-atomic-cas`;
  - `202 Accepted` → `sync-vs-async-comm`, `wf-branch-wait`;
  - quorum R + W > N → `replication`;
  - số consumer ≤ partition, log compaction, consumer lag → `kafka`;
  - `Condition.wait()` trong `while` → `conc-classic-problems`;
  - `noeviction` → `redis`;
  - cache penetration và Bloom filter → `bigdata-ds`.
- **Đã làm tại chỗ:**
  - `whatsapp`: presence/ack timeout, inbox theo device;
  - `uber`: shard theo thành phố, geohash;
  - `patterns-gof`: Adapter, Composite, Chain of Responsibility;
  - `dev-methods`: value object;
  - `yelp`: BitmapAnd.
- **Chưa có ở đâu trên site** (nên làm, mỗi topic một commit):
  - `dist-lock`: nhả lock bằng compare-and-delete (Lua) và gia hạn lease. Đây là câu hỏi kinh điển của Ticketmaster; xem thêm 3.5.
  - `cap`: linearizability khác serializability. Cả site không có chữ "linearizab", dù `consensus` cần nó.
  - `blob`: S3 strong read-after-write (từ 12/2020).
  - `queue`: SQS visibility timeout (hiện chỉ có trong sim và `web-crawler`), lag là tín hiệu scale, Claim Check (D113 hẹn đưa vào `queue`; hiện chỉ có ở `wf-chain`).
  - `sharding`: global secondary index, quy trình resharding.
  - `caching`: race giữa delete và đọc stale, cùng một câu trỏ sang penetration ở `bigdata-ds`.
  - `dist-cache`: LRU/LFU của Redis là xấp xỉ.
  - `system-architecture`: Strangler Fig. `dev-methods`: Anti-Corruption Layer. Hai ý này cũng là `strangler-fig` P1 của `tree-expansion`, nên chọn một: viết topic, hoặc thêm một ý trỏ tới.
  - `code-architecture`: gốc của Hexagonal (Cockburn), Onion (Palermo), Clean (Martin).
  - `solid`: SRP theo "một actor".
  - problem `rate-limiter`: lấy giờ bằng lệnh `TIME` của Redis.
  - problem `dropbox`: server tự tính hash khi dedupe.
  - problem `web-crawler`: DNS cache, chuẩn hoá URL trước Bloom filter.
  - problem `news-feed`: bỏ fan-out cho user không hoạt động, backfill khi follow mới.
  - problem `google-docs`: fencing/lease khi đổi server chủ doc, dedupe theo `(clientId, seq)`.
- **A0 còn mở:**
  - **Cập nhật 2026-12-09:** Q25 xong (p23); Q26, Q27 không làm (D555); sim `split-brain` đã có (D260).
  - Q26: nhãn "Admin" vẫn còn trong `sims/cache-write.js`.
  - Q27: "Powersort" chưa có trong `bigo`.
  - Q25 (chữ trong engine): chưa kiểm.
  - Sim split brain (D74 hoãn sang đợt 2): chưa có.

### 3.4 [P1] 16 topic không có URL nguồn nào
- **Vị trí:** `patterns`, `dev-methods`, `dist-cache`, `delivery`, `dist-lock`, `lld-delivery`, `code-architecture`, `numbers`, `tech-cheatsheet`, `lld-problems-list`, `algo`, `queue`, `oop-pillars`, `solid`, `patterns-gof`, `bigo`.
- **Vấn đề:** vi phạm luật "Facts come from official docs; put the URL" trong `CLAUDE.md`. Đáng lo nhất là các bài có số liệu hoặc hành vi cụ thể ở lộ trình chính: `numbers`, `queue`, `dist-lock`, `dist-cache`, `tech-cheatsheet`.
- **Đề xuất:** ưu tiên 5 bài SD trên. `numbers` cần thêm câu ghi rõ đây là bậc độ lớn: chính `diagrams-plan.md` ghi bộ số RAM/SSD/mạng "không có nguồn chính thức hiện hành". Các bài LLD/DSA còn lại để P2.

### 3.5 [P1] Topic lộ trình chính mỏng hơn hẳn mặt bằng
- **Vị trí:**
  - `dist-cache` (khoảng 1,7 KB, 1 card);
  - `dist-lock` (khoảng 2 KB, 2 card, không URL);
  - `numbers` (khoảng 2,1 KB, 6 dòng bảng);
  - `queue` (khoảng 2,6 KB).

  Topic viết mới thường dài 5–10 KB.
- **Vấn đề:**
  - `dist-lock` là tiên quyết của `consensus` và dùng trong 2 bài luyện, nhưng thiếu nhả lock an toàn, gia hạn lease, lock bằng etcd/ZooKeeper. Bài cũng không nói Redis không tự sinh fencing token.
  - `tldr` của `numbers` (`numbers.js:8`) là ghi chú nguồn gốc ("Không có trên Miro, bổ sung vì Hello Interview…"), không phải điều người học cần nhớ.
- **Đề xuất:**
  - Viết lại `tldr` của `numbers`: "Thuộc bậc độ lớn: 1 ngày ≈ 10⁵ giây, Redis ~100k ops/s, Postgres ~10k TPS; chia tải cho năng lực một node để biết có cần shard."
  - Thêm một ví dụ capacity estimation.
  - Mở rộng `dist-lock` theo các ý Q29 ở 3.3.

### 3.6 [P2] Các tài liệu kế hoạch chưa cập nhật theo dữ liệu
- `product-learning-flow.md` §7.2: chặng Multi-step Processes vẫn chỉ ghi `outbox-cdc`, `durable-execution` (chưa có các `wf-*` của D221). Bảng §3.2 chưa đánh dấu `pattern-multi-step` đã làm.
- `diagrams-plan.md` mới phủ đợt 1. 19 topic lộ trình chính không có hình hay sim nào:
  - `delivery`, `numbers`, `auth`, `db-query-tuning`, `id-generation`, `multi-region`;
  - `db-locking`, `consensus`, 6 topic workflow, 3 topic `svc`;
  - `vector-search`, `tech-cheatsheet`.

  Nên thêm một vòng "Diagram" cho đợt 2. Ưu tiên SVG cho fan-out/fan-in (join, điều kiện xong), saga có pivot, Raft leader election, và sơ đồ RPO/RTO của multi-region.

---

## 4. Tuân thủ writing-slim

### 4.1 Cách đo
- Script đọc dữ liệu đã nạp (giống `check.mjs`). Trước khi đếm từ, script bỏ URL (cùng regex với phần tách nguồn), bỏ `**`, `` ` `` và dấu `—` đứng riêng.
- Ô bảng chỉ chứa code được bỏ qua.
- Đếm `→` chỉ dùng làm gợi ý, phải đọc tay mới kết luận.

Mẫu 15 topic được đọc tay: `pattern-multi-step`, 5 topic `wf-*`, `durable-execution`, `outbox-cdc`, `replication`, `multi-region`, `idempotency`, `rate-limiting`, `sync-vs-async-comm`, `k8s-operations`, `conc-livelock-starvation`.

### 4.2 Kết quả mẫu
| Topic | Kết quả | Mức |
|---|---|---|
| `wf-chain`, `wf-fan-out-fan-in`, `wf-map-batch`, `wf-dag` | Đạt | — |
| `wf-branch-wait` | `tldr` có 4 chỗ **đậm** (giới hạn 2) | P2 |
| `pattern-multi-step` | `tldr` 3 chỗ đậm; ý 2 có 3 chỗ đậm; ý 6 dài 30 từ | P2 |
| `replication` | `tldr` 31 từ; 4 ý từ 29 đến 35 từ (giới hạn 25); 2 ý có 3–4 chỗ đậm; tip 2 có 2 câu | P1 |
| `multi-region` | `tldr` 36 từ; ý 1 dài 32 từ, ý 3 dài 33 từ; 3 ý quá 2 chỗ đậm | P1 |
| `idempotency` | 4 ý từ 29 đến 32 từ; đáp án card 1 dài 27 từ; tip 1 là danh sách viết thành chuỗi 5 mũi tên (không phải luồng thật) | P1 |
| `k8s-operations` | `tldr` 6 chỗ đậm; ý 2 dài 34 từ; 3 ô bảng tới 12 từ | P1 |
| `conc-livelock-starvation` | `tldr` 37 từ và 4 chỗ đậm; tip 2 có 2 câu | P1 |
| `durable-execution` | `tldr` 32 từ; `story.problem` 31 từ (giới hạn 22) | P1 |
| `rate-limiting` | ý 1 dài 33 từ; một câu `why` dài 29 từ | P2 |
| `sync-vs-async-comm` | ý 3 dài 35 từ | P2 |
| `outbox-cdc` | 2 chỗ quá 2 cụm đậm | P2 |

Không có từ đệm ("một cách", "nhằm"). "việc" và "sự kiện" trong mẫu đều là danh từ thật, không phải từ đệm.

### 4.3 [P1] Toàn site: vượt giới hạn có hệ thống, nhất là các bài đợt 2
- **Vấn đề:**
  - Chỉ 16/128 topic đạt hết.
  - 203 chỗ vượt giới hạn từ, trong đó 60 chỗ từ 31 từ trở lên.
  - 83 ý quá 2 cụm đậm, 71 bảng có ô quá 8 từ.
  - 25 trường `story` quá 22 từ.
  - 20 `tldr` quá 30 từ; 3 `tldr` có 4 câu (`observability`, `auth`, `indexing`).
  - 3 câu `why` dài 3 câu (`patterns` ×2, `dist-cache`).
  - Nặng nhất: `replication`, `observability`, `multi-region`, `idempotency`, `k8s-operations`, `id-generation`, `db-locking`, `beh-star-stories`, `conc-atomic-cas`, `py-pitfalls`.
- **Đề xuất:**
  - Một lượt "slim lần 2" cho 10 bài nặng nhất, rồi tới các bài có `tldr` quá 30 từ:
    - `async-event-loop` (41 từ), `os-virtual-memory` (38), `conc-livelock-starvation` (37), `eks` (37), `py-iterators-generators` (37), `multi-region` (36), `ecs-vs-eks` (36);
    - các bài 31–34 từ còn lại.
  - Đưa giới hạn vào `check.mjs` theo đúng luật "lỗi mới thì thêm kiểm tra":
    - Báo lỗi ngay khi `points` > 7, `tips` > 2, `cards` > 3, hoặc có `→ › ∥ ·` trong `title`. Hiện cả site đã đạt mấy luật này nên bật được ngay.
    - Chỉ cảnh báo, chưa chặn, khi `tldr` > 30 từ hoặc ý > 25 từ, cho tới khi lượt slim 2 xong.

---

## 5. Điều hướng: trang chủ, bài luyện, mô phỏng

### 5.1 [P1] `problem.sims` không có sim mới của đợt 1
- **Vị trí:** `problems/payment.js:209`, `ticketmaster.js:227`, `ad-click.js:163`, `news-feed.js:194`, `yelp.js:158`, `uber.js:209`, `top-k.js:171`.
- **Vấn đề:**
  - D74 đã thêm topic `idempotency`, `outbox-cdc`, `durable-execution`, `db-isolation-anomalies` vào problem, nhưng chưa thêm sim tương ứng.
  - `top-k`, `ad-click` (Kafka) lại trỏ sim `queue`. Sim này nói về retry/DLQ của SQS, gần như không liên quan.
- **Đề xuất:** (`problem.sims` không ảnh hưởng gating, nên không cần duyệt như D74)
  - payment `["saga","idem-retry","outbox","durable-replay"]`;
  - ticketmaster thêm `"isolation"`, `"idem-retry"`;
  - ad-click `["kafka-delivery","idem-retry"]`;
  - top-k `["kafka-group"]`;
  - news-feed, yelp thêm `"outbox"`;
  - uber thêm `"durable-replay"`.

### 5.2 [P1] Problem nên trỏ thêm topic đợt 2 (mỗi dòng cần duyệt vì đổi "đủ nền" theo D43)
- `bitly`: `+ id-generation` (deep dive 1 là counter + base62, đúng nội dung `id-generation`).
- `ticketmaster`: `+ db-locking` (deep dive giữ ghế so `SELECT FOR UPDATE` với Redis).
- `web-crawler`: `+ rate-limiting` (politeness theo domain), `+ resilience`.
- `rate-limiter`: `+ resilience` (fail-open khi Redis lỗi).
- `payment`: `+ pattern-multi-step` (3.1). Có thể thêm `hw-numbers-float` vì `tree-expansion` coi "lưu tiền bằng kiểu gì" là câu của mọi bài payment; topic này ở nhánh song song nên không đổi chặng kiểm tra.
- Không đề xuất đổi tên id nào.

### 5.3 [P2] `related` trỏ sim lạc đề hoặc lặp
- **Hiện hai lần trên cùng trang:** `app.js` không lọc `related` theo sim đã nhúng. 5 topic có sim vừa nhúng ở "Hình dung" vừa lặp ở "Mô phỏng liên quan": `dockerfile` (`docker-build-cache`), `k8s-core` (`k8s-reconcile`), `os-process-lifecycle` (`fork-exec`), `os-context-switch` (`ctx-switch`), `os-virtual-memory` (`addr-translate`). Bỏ các id này khỏi `related`.
- **Lạc đề:**
  - `container-basics.related` = `container-stack` (sim ai quản lý lớp nào trên ECS/EKS): bỏ, hoặc thay bằng `docker-build-cache`.
  - `wf-fan-out-fan-in.related` có `saga` (compensation, không phải join): bỏ.
  - `api-gateway-bff.related` chỉ có `lb`: thêm `n-plus-one` (API composition cùng DataLoader).
  - `wf-dag.related` rỗng: chấp nhận được cho tới khi có hình.
- **Thiếu nhúng:** sim `seat` chỉ nhúng ở `patterns`. Thêm `"db-locking"` và `"conc-race-condition"` vào `seat.topics` (hai topic này đang có nó trong `related`), sau đó bỏ khỏi `related` để khỏi lặp.

### 5.4 [P2] Bảng "Nguồn & phạm vi" ở trang chủ đã cũ
- **Vị trí:** `content/roadmap.js`, mảng `MIRO_GAPS`, `HI_GAPS` (render ở `app.js:424–427`).
- **Vấn đề:**
  - `MIRO_GAPS`:
    - dòng "Security" ghi "auth/rate limit đã gom vào API Design", trong khi nay đã có topic `auth` và `rate-limiting`;
    - "Distributed Lock có nội dung ở nhánh Concurrency", trong khi nay là `dist-lock` ở s3;
    - DSA "chỉ có tên, chưa có khi nào dùng", trong khi nay đã có `dsa-trees`, `dsa-graphs`, `dsa-dp`.
  - `HI_GAPS`:
    - "kiểm tra ngày 2026-11-01";
    - "Technology Deep Dives" chưa ghi rằng CDC và Temporal đã có một phần (`outbox-cdc`, `durable-execution`);
    - dòng "Common Patterns" chưa nói việc tách pattern.
- **Đề xuất:** cập nhật 4 dòng trên và ngày kiểm tra. Không có con số đếm viết cứng nào trong `app.js` hay `index.html`.

---

## 6. Danh sách sửa theo thứ tự ưu tiên

**P0: trước phát hành (đều nhỏ, phần lớn là sửa một dòng dữ liệu)**
1. Thống nhất EKS "2 lớp scale": `eks.js:6`, `eks.js:126`, cùng `eks-flow.js` và `k8s-operations.js:198` (2.1).
2. Rút goal giai đoạn `svc` về phần đang có (`roadmap.js:43`) (1.1).
3. Nối chặng workflow với sim: `saga.topics` + `pattern-multi-step`; `long-task.topics` và `durable-replay.topics` + `wf-branch-wait` (3.2).
4. Quyết D22: ghi D mới (làm trong đợt này hay hoãn). Xin duyệt việc thay `patterns` bằng `pattern-multi-step` trong `payment.topics` (3.1).

**P1: nên làm trong đợt dọn này**
5. Sắp lại `s3.workflow`, tách "Đào sâu: Batch & Pipeline", sửa `needs` của `durable-execution` và `wf-branch-wait` (1.2, cần duyệt).
6. Gỡ `eks` phần trùng với `k8s-operations`, ghi chú vào D82 (2.2).
7. Biến `patterns` thành bản đồ thật: bỏ saga, lock, replica viết lại; `needs` trỏ `pattern-multi-step` (2.3).
8. Dọn lặp giữa `pattern-multi-step` và `wf-fan-out-fan-in`, sửa ô Celery `map` (2.4).
9. Dọn `concurrency` (story, ý trùng, ý SD) và `topics` của sim `redlock` (2.5).
10. Điền `needs` tạm cho 4 topic DSA và `io-blocking-models`; ghi bổ sung drop vào D190 (1.3).
11. `problem.sims` cho sim đợt 1 (5.1). `problem.topics` thêm `id-generation`, `db-locking`, `rate-limiting`, `resilience` (5.2, cần duyệt).
12. Q29: viết các ý "chưa có ở đâu", bắt đầu từ `dist-lock`, `cap` (linearizability), `queue`, `blob`, `sharding` (3.3); làm dày `dist-lock`, `numbers` (3.5).
13. URL nguồn cho `numbers`, `queue`, `dist-lock`, `dist-cache`, `tech-cheatsheet` (3.4).
14. Lượt slim 2 cho 10 topic nặng nhất và các `tldr` quá 30 từ. Thêm luật cấu trúc vào `check.mjs` (4.3).
15. Viết 7 topic pattern còn lại theo thứ tự ở 3.1, mỗi bài kèm đổi `problem.topics`.

**P2**
16. Ký tự trong nhãn và luật check (1.6). Dọn `related` lặp hoặc lạc đề, `seat.topics` (5.3).
17. Cập nhật `MIRO_GAPS`/`HI_GAPS` (5.4), §7.2 và §3.2 của `product-learning-flow.md`, vòng Diagram cho đợt 2 (3.6).
18. Quyết thứ tự `ops`/`arch` hoặc `needs` của `svc` (1.4); thứ tự `cap`/`replication` (1.5); dọn `needs` thừa (1.7).
19. Đặt nhà chính cho 202 Accepted và API Gateway, các bài khác chỉ trỏ (2.6). Q26 (nhãn "Admin"), Q27 (Powersort), sim split brain.

---

## Phụ lục: số vi phạm writing-slim theo topic (cao nhất trước)

replication 11 · observability 10 · multi-region 10 · idempotency 9 · k8s-operations 9 · id-generation 8 · db-locking 8 · beh-star-stories 8 · conc-atomic-cas 8 · py-pitfalls 8 · redis 7 · resilience 7 · outbox-cdc 7 · k8s-core 7 · os-virtual-memory 7 · patterns 6 · vector-search 6 · mc-machine-coding-round 6 · beh-project-deep-dive 6 · container-basics 6 · ecs-vs-eks 6 · conc-livelock-starvation 6 · async-event-loop 6 · async-callback-promise-await 6 · async-cancellation-timeout 6 · py-object-model 6 · thr-gil 6 · durable-execution 5 · auth 5 · deployment-safety 5.

Mỗi lần vượt giới hạn tính một: từ, câu, số cụm đậm, ô bảng. Topic đạt hết (16): `sharding`, `blob`, `search`, `queue`, `bigdata-ds`, `wf-chain`, `wf-fan-out-fan-in`, `wf-map-batch`, `wf-dag`, `oop-pillars`, `solid`, `principles-other`, `patterns-gof`, `bigo`, `dsa-dp`, `code-clean-naming`.
