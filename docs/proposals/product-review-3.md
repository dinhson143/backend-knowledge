# Product review 3: khôi phục nghĩa bị cắt bởi writing-slim

Nhánh `pd/review3`, cơ sở `backlog/polish`. Quyết định: D590–D592 trong `docs/decisions.md`. Luật mới: `docs/writing-slim.md`.

## 1. Vấn đề

Chủ dự án: "Nội dung kiến thức cốt lõi bị cắt ngắn để khớp với UI bảng, thành ra ngữ nghĩa không chuẩn, bị khó hiểu."

Đúng. Luật writing-slim đặt trần cứng (ô bảng ≤ 8 từ, ý ≤ 25, tldr ≤ 30, `why` ≤ 2 câu) và các lượt slim (`dff1540` #8, D430, D560–D562, slim/a-b-c) cắt cho vừa trần. Đo trên 251 topic, so `72ca162` (trước slim) với `backlog/polish`:

| Chỉ số | Trước | Sau |
|---|---|---|
| Độ dài ô bảng trung bình (từ) | 5–16 tuỳ topic | 3–7 |
| Ô bảng ≤ 3 từ | chưa đo | 39% trên 4.448 ô chữ |
| Ý (`points`) trung bình, topic nặng | 37–57 từ | 18–24 |
| tldr, topic nặng | 60–130 từ | 22–30 |
| Problem `deep.why` (tổng 3 mức) | 300–400 từ | 190–240 (giảm ~40%) |
| Problem `hldWhy` | 86–115 từ | 41–63 (giảm ~50%) |
| Số `why` (bảng + ý) toàn site | 2.837 | 2.592 |

Slim đúng khi bỏ chữ đệm, sai khi coi số từ là mục tiêu. Mục tiêu cũ của người học ("nắm ý chính trong 30 giây") ổn ở tldr nhưng không được áp cho ô bảng và `why`, là chỗ chứa nghĩa.

## 2. Phân loại lỗi

Mỗi lỗi kèm ví dụ thật (trước từ `72ca162`, sau từ `backlog/polish`).

**(a) Ô quá cụt, không thành câu, thiếu chủ vị hoặc điều kiện**
- `kafka`, bảng khái niệm, Topic: "Kênh logic theo loại event (`orders`)" / "Giống tên bảng". Người học không biết "giống tên bảng" so với cái gì, ở khía cạnh nào.
- `kafka`, Controller (KRaft): "Production từ 3.3; 4.0 bỏ ZooKeeper". Thiếu chủ ngữ: KRaft production-ready từ 3.3, còn 4.0 chỉ chạy KRaft.
- `consensus`, bảng số node, 2 node: "Tệ hơn 1 node". Trước: "Tệ hơn 1 node: hai máy, không chịu thêm lỗi nào". Mất lý do.
- `k8s-operations`, readinessProbe: "Nhận request được chưa". Mất ví dụ (đã warm up, còn connection tới DB) làm ô không phân biệt được với liveness.

**(b) Mất vế "vì sao / khi nào"**
- `kafka`, acks=0: "Mất khi có lỗi; chỉ hợp metrics". Trước: "Mất message khi có lỗi bất kỳ; chỉ hợp metrics không quan trọng". "Chỉ hợp metrics" nghe như luật, không phải hệ quả.
- `async-concurrency-models`, thread-per-request: "Mỗi việc chờ chiếm một thread". Trước nói tiếp: "stack + context switch; số thread giới hạn số kết nối đồng thời". Mất đúng lý do vì sao mô hình này yếu.
- Problem `bitly`, `deep[0].why.great`: bản sau bỏ "Base62 của counter chắc chắn duy nhất", chính là kết luận của mức great. Toàn bộ 13 problem mất 40% chữ ở `deep.why` (xem mục Problem).

**(c) Mất con số hoặc điều kiện làm sai nghĩa**
- `replication`, Kafka: "Commit khi **mọi** replica ISR có; cần `acks=all`". Trước: `min.insync.replicas` chỉ có tác dụng với `acks=all`. Sau câu rút gọn người học hiểu "cần `acks=all` để commit", sai.
- `replication`, Redis: "`WAIT` **không** cho strong consistency". Mất vế "chờ n replica nhận ghi" nên không hiểu `WAIT` làm gì.
- `os-memory-layout`, Data/BSS: "Biến global và `static`". Mất phân biệt data (có giá trị khởi tạo) và bss (khởi tạo 0), vốn là lý do có hai vùng.
- `conc-memory-model`, Java: "Đọc cũ, đảo lệnh; `long`/`double` có thể xé". Mất "không `volatile`" nên đọc thành mọi `long` đều bị xé.
- `os-virtual-memory`, Page table nhiều cấp: "Linux ≤ 5 cấp: PGD, P4D, PUD, PMD, PTE". Mất "kiến trúc không dùng cấp nào thì cấp đó bị gộp".

**(d) Thuật ngữ thiếu giải nghĩa lần đầu**
- `kafka`: "Replica / ISR" còn "ISR = replica đang theo kịp leader" nhưng bỏ vế "Bản sao partition trên broker khác", nên replica không được định nghĩa.
- `k8s-operations`: tldr gọn thành "liveness quá gắt, thiếu readiness" mất cụm "liveness probe làm kubelet restart pod đang bận".
- `code-architecture`: "Core gọi qua **port**; **adapter** cài đặt port" bỏ "port = interface", người chưa biết hexagonal không hiểu.

**(e) Ý bị tách vụn hoặc nén đến mất mạch**
- `dev-methods`, TDD: "Unit test đỏ, code tối thiểu, refactor" thay cho một câu kể vòng Red-Green-Refactor có thứ tự và mục đích.
- `beh-star-stories`, mẫu câu chuyện: "Đặt hàng p99 1,8 s, thỉnh thoảng timeout" thay cho đoạn kể bối cảnh đầy đủ (team 5 người, API đặt hàng, thêm gửi email ngay trong request). Bài mẫu STAR mất đúng chất "mẫu".
- `code-interview-communication`: "Thử hash map, heap; xin xác nhận" thay cho quy trình 4 bước có điều kiện.

## 3. Nguyên tắc mới (D590)

Chi tiết trong `docs/writing-slim.md`. Tóm tắt:

1. Đủ nghĩa trước, gọn sau. Trần là cảnh báo, không phải chỉ tiêu.
2. Một ý một câu, câu đủ chủ vị. Ô bảng là câu hoàn chỉnh ngắn (hoặc tên khái niệm tự đọc hiểu), cho phép tới 20 từ và 2 câu khi cần.
3. Giữ điều kiện, con số, vế "vì sao/khi nào". Cắt chữ đệm, không cắt điều kiện.
4. Thuật ngữ lần đầu có giải nghĩa ngay tại chỗ.
5. Không vụn hoá: hai ý nối bằng "nên/vì/nhưng" thành một ý.
6. Giữ giới hạn số lượng (ý ≤ 7, tips ≤ 2, cards ≤ 3, là lỗi): chặn phình topic, không chặn độ đầy đủ từng ý.

Ngưỡng cũ → mới (đều là cảnh báo trừ ba giới hạn số lượng):

| Trường | Cũ | Mới |
|---|---|---|
| Ô bảng | 8 từ | 20 từ, ≤ 2 câu |
| Ý (`points[].t`) | 25 từ | 40 từ, ≤ 2 câu |
| `tldr.t` | 30 từ | 45 từ (vẫn ≤ 3 câu) |
| `why` | 2 câu, 25 từ/câu | 3 câu, 30 từ/câu |
| `story.*` | 22 từ | 30 từ |
| Đáp án card | 25 từ | 40 từ |
| Tip | 1 câu | 2 câu |
| Sim `context`, `detail` | 2 câu | 3 câu |
| `hldWhy` | 2 câu | 4 câu |
| `nfr.why`, `deep.why.*` | 2 câu | 3 câu |
| Cụm đậm | 2 | 3 |
| Mới: ô cụt | không có | cảnh báo ô 1–3 từ ở cột mô tả (378 ô hiện tại) |

Với thay đổi này số cảnh báo "vượt trần" gần như về 0 (chỉ còn 32 mục dài hơn 2 câu), vì luật cũ vi phạm cố ý bởi các lượt slim. Cảnh báo giờ chỉ ra ô cụt và ô quá dài thật sự. Ô code không cần ngoại lệ D430 nữa.

## 4. Danh sách khôi phục

Xếp bằng heuristic `scripts` tạm (không commit): số ô mà bản trước dài hơn bản sau ≥ 6 từ và ≥ 2 lần ("cut"), cộng số ô chữ ≤ 3 từ ("tel"). Hạng: P0 = cut ≥ 8 hoặc tel ≥ 28; P1 = cut ≥ 4 hoặc tel ≥ 15; P2 = cut ≥ 2 hoặc tel ≥ 10. Heuristic chỉ gợi ý: danh sách "tel" cao nhưng thuần tra cứu (độ phức tạp, so sánh công nghệ) có thể không cần sửa; agent khôi phục quyết định sau khi đọc.

Tổng: **P0 = 16 topic, P1 = 28, P2 = 58** (102 trên 251). 149 topic còn lại ổn. Thêm một việc riêng: **13 problem** (`deep.why` và `hldWhy` giảm 40–50%).

### P0 (16): làm trước

Cần khôi phục ô bảng, ý, tldr/`why`. Trong ngoặc: ví dụ thêm.

| Topic | Lỗi chính | Ví dụ trước → sau |
|---|---|---|
| `kafka` | a, b, c, d | "Mỗi partition chỉ 1 consumer trong group (consumer group cổ điển); group khác đọc độc lập" → "1 partition 1 consumer; group khác đọc riêng". acks=all: "Bền nhất; ít ISR quá thì producer bị từ chối ghi. Chuẩn: replication.factor=3" → "Bền nhất; chuẩn RF=3" (mất cơ chế từ chối ghi). |
| `redis` | a, b | Pub/Sub: "Fan-out realtime giữa các server — **không lưu**, offline là mất" → "Fan-out realtime, **không lưu**". volatile-lru: "Chỉ đuổi key có TTL; không còn key có TTL thì báo lỗi như noeviction" → "Chỉ đuổi key TTL; hết thì báo lỗi". 39/73 ô ≤ 3 từ. |
| `k8s-core` | a | 31/57 ô ≤ 3 từ; đọc lại từng bảng, viết ô thành câu đủ chủ vị. |
| `dev-methods` | a, c, e | TDD "Chậm lúc đầu; test gắn chặt implementation thì dễ vỡ khi refactor; khó áp cho UI hay code đang khám phá" → "Chậm đầu; test bám implementation dễ vỡ" (mất UI/code khám phá). BDD: "Kịch bản `Given / When / Then` viết cùng PO, QA bằng ngôn ngữ nghiệp vụ" → "...cùng PO, QA". tldr 65 → 28 từ. |
| `code-architecture` | a, c, d | Layered: "Business phụ thuộc DB/ORM nên khó test thuần; thêm một tính năng phải chạm mọi tầng; dễ thành service 'mỏng'" → "Business dính ORM, khó test thuần". Hexagonal: "nói chuyện với bên ngoài qua **port** (interface)..." → "Core gọi qua **port**..." |
| `system-architecture` | a, b | Monolith: "Code dễ rối khi lớn; scale phải nhân cả khối; một lỗi (memory leak) kéo sập tất cả; nhiều team deploy chung dễ tắc" → "Scale cả khối; một lỗi sập tất cả". Modular monolith: "Một deployable nhưng chia module có API nội bộ rõ, mỗi module sở hữu schema riêng" → "Một deployable, module có API và schema riêng". |
| `beh-project-deep-dive` | a, b | "Bất đồng về kỹ thuật hoặc ưu tiên, giải quyết bằng dữ liệu hay thử nghiệm" → "Bất đồng kỹ thuật giải bằng dữ liệu". "Tải cao điểm là bao nhiêu?" · "Nếu hệ thống chết một giờ thì sao?" → chỉ còn một câu hỏi. tldr 78 → 30. |
| `os-virtual-memory` | a, c | "Đơn vị ánh xạ, thường 4 KB. Địa chỉ ảo = số trang ảo + offset trong trang" → "Đơn vị ánh xạ, thường 4 KB". Page table: "...+ các bit (valid/present, quyền đọc ghi thực thi, dirty, accessed)" → "Trang ảo sang khung + bit present, quyền, dirty". |
| `code-interview-communication` | a, e | "Nhắc lại đề bằng lời của mình; hỏi input (kích thước, giá trị âm, trùng, rỗng, đã sắp xếp?), output...; tự đưa 1–2 ví dụ và xin xác nhận" → "Nhắc lại đề, hỏi input/output, chốt ví dụ". Bước brute force → "Nói cách thẳng nhất và độ phức tạp" (mất "kể cả khi biết là chậm"). |
| `beh-common-questions` | a, b | Xung đột: "**Xung đột / bất đồng** — với đồng nghiệp, manager, team khác" → "**Xung đột / bất đồng**". "Bất đồng có tôn trọng, dựa trên dữ liệu; cam kết khi đã chốt" → "Tôn trọng, dựa dữ liệu, rồi cam kết". Điểm tệ: "Kể người kia sai hoàn toàn; chuyện cá nhân không liên quan công việc" bị cắt nửa sau. |
| `beh-star-stories` | a, e | "Trách nhiệm hoặc mục tiêu **của bạn**, ràng buộc (thời hạn, nguồn lực)" → "Trách nhiệm **của bạn**, ràng buộc". Action: "...**vì sao** chọn cách đó, đã cân nhắc gì khác" → "...**vì sao**, đã loại gì" (nghĩa đổi). Mẫu câu chuyện bảng S/T/A/R bị rút thành mảnh. |
| `async-concurrency-models` | b, c | Ví dụ ở §2 (b). Event loop: "...không có race bên trong một callback (chỉ một cái chạy tại một thời điểm)" → "Một thread nhiều kết nối, callback không race". tldr 110 → 30. |
| `py-threading-multiprocessing` | a, c | "`queue.Queue` đã thread-safe; dừng worker bằng sentinel hoặc `Event`, không dựa vào daemon thread" → "Dừng bằng sentinel hoặc `Event`, tránh daemon". ProcessPool: "...hàm và tham số phải pickle được; không chạy trong REPL" → "...phải pickle" (mất "không chạy trong REPL"). |
| `code-error-handling` | b | Checked exception: "Chữ ký hàm không nói ném gì; dễ bắt quá rộng hoặc quên bắt" → "Chữ ký không nói ném gì". Go: "Lặp `if err != nil` nhiều; dễ trả lỗi mất ngữ cảnh nếu không wrap" → "Lặp `if err != nil` nhiều". |
| `thr-io-vs-cpu-bound` | c | "CPU thấp, thời gian thực ≫ thời gian CPU; thread phần lớn ở trạng thái chờ" → "CPU thấp, thời gian thực ≫ CPU". "`ProcessPoolExecutor` cỡ số core, hoặc thư viện C nhả GIL (NumPy…)" → bỏ vế NumPy. |
| `ood-state-machine` | a | 38/50 ô ≤ 3 từ. Không có bản trước so sánh được (topic mới): đọc từng bảng, viết lại ô thành câu. |

### P1 (28)

`os-memory-layout`, `code-language-choice`, `tech-cheatsheet`, `db-isolation-anomalies`, `patterns-gof`, `conc-memory-model`, `ecs-vs-eks`, `thr-thread-vs-process`, `thr-green-threads`, `dsa-sorting`, `net-http-semantics`, `core-db`, `container-basics`, `dsa-two-pointers`, `os-context-switch`, `net-tcp-deep`, `resilience`, `dsa-dp`, `os-process-lifecycle`, `async-callback-promise-await`, `mc-machine-coding-round`, `sec-crypto-primitives`, `deployment-safety`, `k8s-operations`, `hw-numbers-float`, `py-iterators-generators`, `net-tls`, `py-asyncio`.

Ví dụ: `py-asyncio` gather "Lỗi đầu tiên được ném ra ngay nhưng **các việc khác vẫn chạy**; `return_exceptions=True` trả lỗi như kết quả" → "Lỗi ném ngay nhưng **việc khác vẫn chạy**" (mất `return_exceptions`). `conc-memory-model` Go: "Send trên channel → receive tương ứng hoàn tất; `Unlock` lần n → `Lock` lần m > n trả về; ..." → "Send → receive, `Unlock` → `Lock`, `once.Do`, atomic" (liệt kê tên API, không còn là quy tắc). `k8s-operations` StatefulSet: "`volumeClaimTemplates` tạo một PVC cho mỗi pod; pod `db-1` được tạo lại vẫn gắn đúng PVC cũ" → "`volumeClaimTemplates`: PVC mỗi pod, tạo lại giữ PVC". `dsa-sorting`, `core-db`, `net-http-semantics` có nhiều ô ngắn vì là bảng tra cứu: duyệt trước, chỉ sửa ô thật sự không thành câu.

### P2 (58)

`patterns`, `eks`, `ecs`, `py-wsgi-asgi`, `dsa-graphs`, `wf-map-batch`, `api-gateway-bff`, `postgresql`, `ds`, `io-buffering-fsync`, `conc-livelock-starvation`, `async-event-loop`, `code-clean-naming`, `pattern-proximity`, `pattern-scaling-reads`, `wf-dag`, `dsa-heap-topk`, `replication`, `pattern-multi-step`, `wf-chain`, `dynamodb`, `olap-columnar`, `dsa-trie`, `async-coroutine`, `async-cancellation-timeout`, `sec-threat-modeling`, `code-testing-fundamentals`, `py-builtin-types-complexity`, `pattern-realtime`, `id-generation`, `nosql-data-modeling`, `beh-interview-process`, `image-delivery`, `dsa-recursion`, `dsa-linked-list`, `algo`, `pattern-contention`, `sync-vs-async-comm`, `lld-problems-list`, `dsa-arrays-hashing`, `py-abc-protocols`, `durable-execution`, `rate-limiting`, `net-url-to-page`, `thr-thread-pool`, `io-blocking-models`, `py-object-model`, `py-memory-gc`, `conc-race-condition`, `conc-atomic-cas`, `consensus`, `async-blocking-in-loop`, `code-debugging`, `py-data-model`, `thr-gil`, `async-backpressure`, `py-decorators`, `db-query-tuning`.

Lưu ý: `replication` và `consensus` có ít ô cụt hơn nhưng ô cụt nằm ở chỗ nặng nghĩa (xem §2c), nên nên làm sớm trong P2 (hoặc nâng P1). Các topic `pattern-*`, `wf-*`, `py-*` thuộc P2 chủ yếu vì "tel", được viết theo luật cũ ngay từ đầu nên không có bản trước để so; đọc lại từng ô.

### Problem (13)

Cả 13 problem (`bitly`, `ticketmaster`, `dropbox`, `whatsapp`, `uber`, `news-feed`, `rate-limiter`, `ad-click`, `top-k`, `web-crawler`, `yelp`, `google-docs`, `payment`): `deep[k].why.bad/good/great` mất 30–45% chữ, `hldWhy` mất ~50%. `nfr` còn nguyên. Ví dụ `bitly`:

- `deep[0].why.bad` trước: "Cắt ký tự đầu cho ra code trùng hàng loạt, vì nhiều URL chung prefix (ví dụ `https://www.`). Random không kiểm tra thì dính birthday paradox: không gian 62^7 ≈ 3.5T với 1B code → xác suất có ít nhất một cặp trùng gần như 100%." Sau: "Nhiều URL chung prefix (`https://www.`) nên cắt đầu trùng hàng loạt. Random 1B code trong 62^7 ≈ 3.5T thì gần như chắc chắn có cặp trùng (birthday paradox)." Hầu như giữ nghĩa, chấp nhận được.
- `deep[0].why.great` trước: "Base62 của counter chắc chắn duy nhất, không cần kiểm tra DB, vì `INCR` của Redis atomic — mỗi số chỉ cấp một lần." Sau: "`INCR` atomic nên mỗi số chỉ cấp một lần, không cần hỏi DB; ..." Mất "base62 của counter chắc chắn duy nhất" là chính kết luận của mức great.
- `hldWhy` mất khoảng nửa: đọc từng bài, khôi phục các câu "vì sao chọn thành phần này" đã bị gộp.

## 5. Chỉ dẫn cho agent khôi phục

1. Đọc `docs/writing-slim.md` mới. Chạy `node scripts/check.mjs --slim | grep <topic>` để thấy ô cụt của topic.
2. Lấy bản trước slim: `git show 72ca162:content/topics/<track>/<id>.js` (trước `dff1540`); với topic mới hơn dùng `git show 3855561:...` (trước slim/a-b-c). Đối chiếu từng bảng và `points`.
3. Với mỗi ô: viết lại thành câu đủ nghĩa, thường 8–18 từ. Không chép nguyên bản cũ nếu dài trên 25 từ: tách thành hai ô, đưa vế "vì sao" sang `why`, hoặc để một câu thôi.
4. Thứ tự ưu tiên khi chọn giữ gì: (1) điều kiện và con số làm câu đúng; (2) vế vì sao/khi nào; (3) định nghĩa thuật ngữ lần đầu; (4) ví dụ tối thiểu; (5) chữ đệm thì bỏ.
5. Không thêm sự thật mới. Nếu bản cũ không có mà cần giải thích, lấy từ nguồn chính thức đã ghi URL trong content.
6. Không đổi `id`, `needs`, `diagrams[].src`, số cột và số dòng; không động vào ý có prefix `"! "`.
7. Mỗi topic một commit nhỏ: "Khôi phục nghĩa: `<id>`". Sau mỗi commit chạy `node scripts/check.mjs` (không lỗi; số cảnh báo "ô cụt" của topic phải giảm).
8. Với bảng tra cứu thuần (độ phức tạp, so sánh công nghệ theo thuộc tính), ô ngắn đúng nghĩa thì giữ; chỉ sửa khi người đọc không tự hiểu được.
9. Ghi vào `docs/decisions.md` khi xong mỗi hạng (D-số tiếp theo, tăng dần).

## 6. Đề xuất cho UI (agent UX)

Nội dung dài hơn không được phép bị chặn bởi UI. Việc UX nên làm, theo thứ tự:

1. **Bảng nhiều cột chữ**: cột mô tả có `min-width` ~ 18ch và không `nowrap`; ô wrap tự nhiên, `line-height` ≥ 1.55, đệm ô ≥ 10px dọc. Ô dài 20 từ phải đọc thoải mái ở 14–15px.
2. **Cột đầu (tên khái niệm) cố định rộng** (~ 14–18ch), đậm, để mắt đọc ngang: tên → mô tả.
3. **Mobile**: bảng ≥ 4 cột chuyển sang dạng thẻ xếp dọc (mỗi dòng một thẻ: tên là tiêu đề, mỗi cột là cặp nhãn–giá trị), thay vì cuộn ngang một dải ô 3 từ. Bảng 2–3 cột giữ nguyên.
4. **Ô giải thích**: dòng "Vì sao" (D572) vẫn ẩn mặc định, nhưng khi mở nằm ngay dưới dòng, thụt lề, không đẩy lệch cột. Cân nhắc đổi mặc định bật cho topic P0 sau khi khôi phục (`whyOn()`), vì "vì sao" là phần nghĩa chứ không phải trang trí.
5. **Bảng dài (≥ 12 dòng)**: giữ dòng tiêu đề dính (`position: sticky`) và vạch ngăn dòng nhạt thay vì nền xen kẽ đậm.
6. Không rút nội dung để vừa UI. Nếu một bảng quá chật, đổi bố cục (thẻ, tách bảng), không đổi chữ.
