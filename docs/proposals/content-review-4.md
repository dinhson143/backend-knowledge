# Content review 4: dòng chính cho catch-up, chi tiết ở "Vì sao"

Nhánh `pd/content5`, cơ sở `main` (c1f43ea). Quyết định: D660–D663 trong `docs/decisions.md`. Luật rút gọn: `docs/writing-slim.md` (mục "Dòng chính cho catch-up"). Lượt này chỉ đổi luật, `scripts/check.mjs` và tài liệu; không viết lại nội dung topic.

## 0. Hướng mới và điều nó thay

Chủ dự án: site tập trung đưa kiến thức nhanh để ôn tập; dòng "Vì sao" mới viết chi tiết; dòng chính phải giúp catch-up; có chỗ lan man. Vấn đề không phải thiếu chữ. Vấn đề là ô bị cụt, ý không đứng được một mình (phải nhìn qua lại) và không cô đọng.

Hai yêu cầu cần hoà giải:

1. Dòng chính **cô lập**: đọc một mình vẫn đủ chủ–vị và điều kiện chính (không "Giống tên bảng", không "xem bảng dưới").
2. Dòng chính **cô đọng**: ngắn, một ý, bỏ chữ thừa. Cơ chế, điều kiện phụ, ngoại lệ, số liệu phụ, ví dụ dài xuống "Vì sao".

Hệ quả cho quyết định cũ: D590 (nới trần dòng chính) và phần "chi tiết hơn, không cắt chữ" của D610–D615/D612 không còn áp cho dòng chính. D590 vẫn đúng ở một điểm: đủ nghĩa trước, gọn sau. Kế hoạch khôi phục chữ cũ vào dòng chính (D592) dừng; chữ khôi phục chỉ vào "Vì sao".

## 1. Công thức dòng chính cho catch-up

Mục tiêu đọc lại trong vài giây: người ôn quét tiêu đề và câu đầu, dừng ở "Vì sao" khi cần hiểu sâu.

### 1.1 Mười luật

1. **Kết luận hoặc định nghĩa trước.** Câu đầu của ý là điều cần nhớ. Không dẫn dắt ("Đây là...", "Trước hết...", "Như đã nói...").
2. **Một ý một câu.** Câu đủ chủ–vị. Hai ý thì tách hai node, đừng nối bằng `;`.
3. **Động từ rõ.** "Gom message thành batch" tốt hơn "Batch và nén". Tiêu đề node là danh từ hoặc cụm động từ ngắn, không phải một câu.
4. **Một cụm đậm cho ý chính.** Thuật ngữ in đậm lần đầu, mỗi ý tối đa một cụm cho ý chính (tối đa 3 cho cả ý theo D590 vẫn là trần cảnh báo cứng).
5. **Cô lập.** Không trỏ sang ô hoặc mục khác ("ở trên", "bảng dưới", "mục kế"), không đánh số kiểu "Dấu hiệu 2" (nghĩa phụ thuộc hàng xóm), không mảnh câu.
6. **Dòng chính không chứa lý do.** Mệnh đề "vì", "nên", "do đó" là "Vì sao". Giữ lại điều kiện quyết định nghĩa của câu ("chỉ với `acks=all`", "từ Kafka 3").
7. **Không ví dụ dài, không ngoại lệ, không số liệu phụ, không URL dài trong dòng chính.** Ví dụ ngắn một cụm danh từ thì được. URL nguồn đặt ở "Vì sao".
8. **Thuật ngữ lần đầu**: giải nghĩa bằng một cụm ngắn trong ngoặc. Giải nghĩa dài (hai vế, cơ chế) thì xuống "Vì sao" hoặc glossary.
9. **Không lặp**: một sự thật có đúng một dòng chính trong topic. Chỗ khác chỉ trỏ vào "Vì sao" của chỗ đó nếu cần.
10. **Không có gì để thêm thì bỏ `why`** (D590). Dòng chính ≥ 15 từ mà `why` dưới 10 từ là dấu hiệu `why` mỏng.

### 1.2 Độ dài mục tiêu theo loại (cảnh báo "catch-up", D660/D661)

| Loại | Mục tiêu | Trần cảnh báo |
|---|---|---|
| Tiêu đề node (phần đậm trước " — " hoặc ":") | 2–4 từ | 6 từ |
| Thân ý (sau tiêu đề) | 10–18 từ, 1 câu | 22 từ |
| Ý không có tiêu đề | 12–20 từ | 25 từ |
| Ô bảng (từ cột 2) | 5–10 từ | 15 từ |
| `tldr.t` | 22–30 từ, ≤ 2 câu | 35 từ |
| Tip | 15–20 từ | 24 từ |
| `section.intro` | 1 câu | 30 từ |
| Đáp án card | 15–25 từ | 30 từ |
| `story.*` | 1 câu | 25 từ |
| "Vì sao" | 2–4 câu | 5 câu, mỗi câu ≤ 35 từ |

Ngưỡng chỉ là trần cảnh báo. Ô 6 từ đủ nghĩa thì giữ; cô lập thắng cô đọng khi hai thứ xung đột (câu 6 từ mà phải nhìn ô khác mới hiểu thì viết 12 từ). Tính từ theo `check.mjs`: bỏ URL và `**`, đoạn `code` tính 1 từ.

### 1.3 Cái gì ở dòng chính, cái gì ở "Vì sao"

| Dòng chính | "Vì sao" |
|---|---|
| Kết luận, định nghĩa, tên khái niệm | Cơ chế: nó chạy thế nào |
| Điều kiện quyết định nghĩa ("chỉ với `acks=all`") | Điều kiện phụ, giới hạn, phiên bản |
| Một con số định danh (`hash(key) % N`) | Số liệu phụ, tham số, ngưỡng mặc định |
| Thuật ngữ in đậm kèm giải nghĩa ngắn | Hệ quả và ngoại lệ |
| | Ví dụ dài, so sánh với phương án khác, URL nguồn |

### 1.4 Cấu trúc "Vì sao"

Thứ tự: **cơ chế → điều kiện → hệ quả hoặc ngoại lệ → số liệu**.

- Câu đầu: cơ chế, một câu, không nhắc lại nguyên văn dòng chính ("X xảy ra vì Y").
- Câu sau: khi nào đúng (điều kiện), và nếu không có Y thì Z (hệ quả/ngoại lệ).
- Cuối: số liệu, tham số, URL.
- Lược lặp: chữ nào đã có ở dòng chính thì bỏ khỏi `why`. Nếu `why` sau khi bỏ lặp còn dưới một câu thì bỏ `why`.
- "Vì sao" được phép dài (≤ 5 câu), nhưng mỗi câu vẫn một ý.

### 1.5 Cơ sở (nguồn đã đọc)

- Nielsen Norman Group, "How Users Read on the Web" (https://www.nngroup.com/articles/how-users-read-on-the-web/): 79% người dùng thử luôn quét trang, 16% đọc từng chữ. Kỹ thuật được khuyên: nhấn từ khoá, tiêu đề phụ, danh sách, mỗi đoạn một ý, kết luận đứng trước, giảm khoảng một nửa số chữ. Đo được: văn bản súc tích +58% usability, bố cục dễ quét +47%, ngôn ngữ khách quan +27%, cả ba +124%. Ứng với luật 1, 2, 4.
- Nielsen Norman Group, "Progressive Disclosure" (https://www.nngroup.com/articles/progressive-disclosure/): hiện tính năng cốt lõi trước, đặt phần chuyên sâu ở lớp thứ hai mở khi cần; tối đa hai cấp; cái nằm ở màn đầu báo hiệu cái quan trọng. Ứng với dòng chính là lớp một, "Vì sao" là lớp hai (nút D593).
- Digital.gov, "Plain language" và "Writing for understanding" (https://digital.gov/guides/plain-language, https://digital.gov/guides/plain-language/writing): plain language là nội dung rõ và dễ hiểu; đặc điểm gồm đoạn ngắn và từ ngắn. Trang không nêu số cụ thể về độ dài câu, nên ngưỡng ở mục 1.2 là ngưỡng của dự án, không trích từ nguồn này.
- Wikipedia, "Spaced repetition" (https://en.wikipedia.org/wiki/Spaced_repetition): ôn lặp ngắt quãng, thường bằng flashcard, hiệu quả; kết hợp với testing effect cải thiện trí nhớ dài hạn (khoảng cách tăng dần so với đều là điều còn tranh luận). Ứng với cards ngắn và nút Ôn tập (E, D600 chưa làm). Nguồn thứ cấp, chỉ dùng làm bối cảnh.

Chunking theo kiểu "7±2" của Miller không được đọc lại trong lượt này nên không trích; giới hạn `points ≤ 7` giữ theo D426.

## 2. Thống kê (251 topic, 13 problem)

Đo bằng script scratchpad (không commit) rồi tự đọc mẫu. Số cảnh báo lấy từ `node scripts/check.mjs --slim` sau thay đổi D661/D662.

### 2.1 Dòng chính

| Loại | Tổng | Trung vị (từ) | Vượt trần catch-up |
|---|---|---|---|
| Tiêu đề node (phần đậm đầu ý) | 951 | 3 | 81 (8,5%) |
| Thân ý / ý không tiêu đề | 1.836 | 17 | 45 (2,5%) |
| Ô bảng cột mô tả | 3.570 | 5 | 5 |
| `tldr.t` | 251 | 29 | 1 |
| Tip | 410 | 20 | 42 (10%) |
| `section.intro` | 9 | 29 | 3 |
| Card (đáp án), `story.*` | 736, 753 | 17, 18 | 0 |

Tổng 177 cảnh báo "dòng chính dài". 135 topic có ít nhất một cảnh báo catch-up; 25 topic từ 3 cảnh báo trở lên.

Đọc số này đúng: 248 topic chưa viết lại **đã ngắn** (ý trung vị 17 từ, không ý nào quá 25 từ). Lan man cục bộ, không phải khắp site.

Mật độ lan man:

- Ba topic mẫu `kafka`, `replication`, `cap` chiếm 27/259 cảnh báo catch-up (10%) trong khi là 1,2% số topic; thân ý trung vị 21 từ, `why` trung vị 42 từ.
- 81 tiêu đề node vượt 6 từ: phần đậm đầu ý là cả một câu ("**Config là thứ khác nhau giữa các lần deploy**:"), không phải nhãn.
- Tip 42/410 dài (kịch bản trả lời nhồi 3–4 bước).
- Phân loại dạng lan man theo regex trên 1.836 ý: 412 ý có ngoặc dài ≥ 35 ký tự; 305 ý có ≥ 3 dấu `,` hoặc `;` (nhiều mệnh đề); 79 ý và 18 tip có "vì/nên/do đó" ngay ở dòng chính; 46 ý là danh sách `: a, b, c, d` nhét trong một câu.
- Lặp ý với tldr hoặc giữa hai ý: gần như không (độ trùng 3-gram ≥ 0,4 với tldr: 0 ý). Lặp xảy ra theo kiểu khác, trong topic viết dài: cùng một sự thật xuất hiện ở bảng, node, "Vì sao" (xem ví dụ Kafka "mỗi partition một consumer", 6 chỗ).
- Mở đầu dẫn dắt vô ích: 1 ý ("Việc dài trả 202...", `api-design`), cộng 9 `intro` (3 vượt trần, đều ở `kafka`, `cap`).
- Mảnh câu, tự đủ nghĩa: 27 ô cụt (D591), 2 thân ý dưới 3 từ (`py-data-model`, `py-iterators-generators`), 5 ý trỏ chéo ("bên dưới", "mục kế": `eks`, `dsa-intervals`, `dsa-design-ds`, `conc-classic-problems`, `ood-uml-diagrams`).

### 2.2 "Vì sao"

| Chỉ số | Số |
|---|---|
| Ý (`points`) toàn site | 1.836; 436 không có `why` |
| Ý có `why` | 1.400; trung vị 18 từ ở topic cũ, 42 từ ở ba topic mẫu |
| Ý ≥ 20 từ không có `why` | 103 / 567 |
| Ý có `why` < 10 từ | 60 (4 chỉ là URL) |
| Cảnh báo "Vì sao mỏng" (dòng chính ≥ 15 từ, `why` < 10 từ) | 75: 55 ý, 14 hàng bảng, 6 tldr |
| Ý ≥ 15 từ mà không có `why` hoặc `why` < 10 từ | 339 ý (ở topic cũ) + 81 hàng bảng; theo ngưỡng ≥ 20 từ thì 126 topic có ít nhất một ý |

Ở topic cũ, "Vì sao" chưa phải nơi chứa chi tiết: trung vị 18 từ, tức gần bằng dòng chính; nhiều `why` chỉ trích điều kiện hoặc URL. Đây là mặt kia của vấn đề: dòng chính chứa cơ chế ("Replica trễ vài ms đến vài giây, nên...") trong khi `why` rỗng. Chiều xử lý là chuyển xuống, không phải thêm.

Problem: `hldWhy` 43–64 từ nhưng là một mạch `;`/"vì" nối 3 thành phần; `deep[*].great` hay nhồi 3 ý và lặp với `why.great` (ví dụ 19, 20 dưới đây). `nfr` ổn (không có nfr nào > 25 từ).

## 3. Hai mươi ví dụ trước/sau

"Trước" trích đúng chữ trong repo. "Sau" là đề xuất cho đợt viết lại; chữ chuyển xuống "Vì sao" không mất fact (fact đã có sẵn ở `why` hoặc được thêm vào đó, giữ URL).

**1. `content/topics/sd/cap.js`, `tldr.t` (51 từ, 4 cụm đậm).**
Trước: "Khi có **network partition** (mạng giữa các node bị đứt; luôn phải chấp nhận P), chọn **Consistency** (trả dữ liệu mới nhất) hoặc **Availability** (node nào còn sống cũng trả lời). Mặc định chọn **A**; chọn C cho chỗ sai dữ liệu là mất tiền: đặt vé, tồn kho, thanh toán."
Sau: "Khi mạng đứt (**network partition**), hệ chọn **C** (trả dữ liệu mới nhất) hoặc **A** (luôn trả lời). Mặc định chọn A; chỉ chọn C ở chỗ sai dữ liệu là mất tiền." Ví dụ (đặt vé, tồn kho, thanh toán) và "luôn phải chấp nhận P" ở `tldr.why`, đã có sẵn.

**2. `content/topics/sd/cap.js`, `sections[0].intro` (43 từ, dẫn dắt).**
Trước: "Hệ phân tán giữ nhiều bản sao dữ liệu trên nhiều máy. CAP chỉ nói về một khoảnh khắc: lúc mạng giữa các bản sao bị đứt. Bốn bước dưới đây là cách khoảnh khắc đó diễn ra, và chỗ bạn phải chọn."
Sau: "CAP chỉ xét lúc mạng giữa các bản sao bị đứt. Bốn bước sau là diễn biến đó."

**3. `content/topics/sd/replication.js`, `sections[5].points[0]` (thân 60 từ: cơ chế + thuật ngữ + URL).**
Trước: "**Hai leader cùng nhận ghi** — leader cũ chưa chết hẳn (chỉ bị cô lập) và vẫn nhận ghi trong khi leader mới đã lên. Tài liệu PostgreSQL gọi cơ chế báo cho leader cũ biết nó không còn là leader là **STONITH** (Shoot The Other Node In The Head), và cảnh báo hai bên cùng tưởng mình là primary sẽ dẫn tới mất dữ liệu (https://www.postgresql.org/docs/current/warm-standby-failover.html)."
Sau: "**Hai leader cùng nhận ghi** — leader cũ chỉ bị cô lập, chưa chết, nên vẫn nhận ghi khi leader mới đã lên." STONITH, cảnh báo của PostgreSQL và URL sang `why`.

**4. `content/topics/sd/replication.js`, `sections[1].points[1]` (37 từ, ba giá trị tham số trong một câu).**
Trước: "**`synchronous_commit` chọn mức chờ** — khi có standby đồng bộ: `remote_write` chờ standby ghi vào file system (chưa chắc tới đĩa); `on` (mặc định) chờ standby flush xuống đĩa; `remote_apply` chờ standby áp xong, để query trên standby thấy được thay đổi (https://www.postgresql.org/docs/current/runtime-config-wal.html)."
Sau: "**`synchronous_commit` chọn mức chờ** — khi có standby đồng bộ, chọn `remote_write`, `on` (mặc định) hay `remote_apply`." Nghĩa từng mức và URL ở `why`, đã có sẵn mô tả từng mức.

**5. `content/topics/sd/replication.js`, `sections[2].points[0]` (43 từ, hai lỗi + thuật ngữ + URL trong một node).**
Trước: "**Hai lỗi do lag** — user sửa xong reload không thấy thay đổi (vi phạm **read-your-writes**); hai lần đọc liên tiếp rơi vào hai replica trễ khác nhau làm dữ liệu "quay ngược" (vi phạm **monotonic reads**: đọc sau không được thấy trạng thái cũ hơn đọc trước, https://jepsen.io/consistency/models/monotonic-reads)."
Sau: tách hai node. "**Read-your-writes bị vi phạm** — user sửa xong, reload vẫn thấy bản cũ." và "**Monotonic reads bị vi phạm** — hai lần đọc liên tiếp, lần sau thấy bản cũ hơn lần trước." URL Jepsen ở `why`.

**6. `content/topics/sd/replication.js`, `sections[6].points[1]` (43 từ, ba kỹ thuật nối bằng `;`).**
Trước: "**Giải xung đột** — **LWW** (last-writer-wins, giữ bản có timestamp lớn hơn) gọn nhưng âm thầm bỏ ghi; **vector clock** phát hiện hai phiên bản ghi đồng thời và trả cả hai cho app gộp (giỏ hàng của Dynamo); **CRDT** là kiểu dữ liệu tự gộp được."
Sau: ba node cùng section dạng chấm tròn: "**LWW** — giữ bản có timestamp lớn hơn." / "**Vector clock** — phát hiện ghi đồng thời và trả cả hai bản cho app gộp." / "**CRDT** — kiểu dữ liệu tự gộp mà không cần chọn bản thắng." (section vẫn ≤ 7 ý.) Ví dụ giỏ hàng Dynamo, việc LWW bỏ ghi: `why`.

**7. `content/topics/sd/kafka.js`, `sections[3].points[0]` (37 từ, 4 mệnh đề, hai giao thức).**
Trước: "**Rebalance** — khi consumer vào, ra hoặc chết (mất heartbeat), group chia lại partition. Với protocol cũ (eager), xử lý tạm dừng trong lúc đó; cooperative rebalancing và protocol mới KIP-848 (Kafka 4.0) chỉ dời những partition cần dời."
Sau: "**Rebalance** — khi consumer vào, ra hoặc chết, group chia lại partition." Eager so với cooperative và KIP-848 chuyển hẳn xuống `why` (đã mô tả eager là stop-the-world).

**8. `content/topics/sd/kafka.js`, `sections[1].points[1]` (lý do ở dòng chính, tham số).**
Trước: "**Gom batch và nén** — producer gom message theo `linger.ms` và `batch.size`, rồi nén bằng lz4 hoặc zstd trước khi gửi, nên throughput cao."
Sau: "**Gom batch và nén** — producer gom message thành batch rồi nén trước khi gửi." `linger.ms`, `batch.size`, lz4/zstd và "nên throughput cao" ở `why`.

**9. `content/topics/sd/kafka.js`, `sections[1].table.rows[2][2]` (ô acks, hai câu, chuẩn vận hành).**
Trước: "Bền nhất; nếu ISR quá ít thì producer bị từ chối ghi. Chuẩn là replication.factor=3."
Sau: "Bền nhất; ISR quá ít thì producer bị từ chối ghi." Chuẩn `replication.factor=3` đã có trong `why` của hàng.

**10. `content/topics/sd/kafka.js`, `sections[0].table.rows[5][2]` (ô trùng ý với R2, "Đường đọc[0]").**
Trước: "Mỗi partition chỉ có một consumer trong group (consumer group cổ điển); các group khác đọc độc lập."
Sau: "Mỗi partition chỉ một consumer trong group đọc." Phần "consumer group cổ điển" và "group khác đọc độc lập" ở `why`. Cùng sự thật này lặp ở ô Partition (R2), `why` của R2, `why` của R5, node "Vào group và nhận partition" (cả thân lẫn `why`): giữ một dòng chính (R5), các chỗ còn lại bỏ hoặc chỉ ở `why` một lần.

**11. `content/topics/sd/kafka.js`, `sections[0].intro` (35 từ, dẫn dắt).**
Trước: "Tám khái niệm dưới đây là bộ từ vựng của mọi câu trả lời về Kafka. Đọc từ vật lý (broker) tới logic (topic, partition), rồi tới cách đọc và cách giữ bền dữ liệu."
Sau: bỏ `intro` (tiêu đề section "Mô hình tư duy" và thứ tự bảng đã đủ), hoặc "Tám khái niệm, từ broker tới topic, partition và cách giữ bền."

**12. `content/topics/sd/caching.js`, `points` (không có `why`; cách sửa nhét trong dòng chính).**
Trước: "**Hot key** — một key nằm trên một node, thêm node không giúp. Sửa: key salting (`key#0..N`), mỗi bản nằm một node."
Sau: "**Hot key** — một key chỉ nằm trên một node nên thêm node không giúp." `why`: "Sửa bằng key salting (`key#0..N`): mỗi bản của key nằm một node, nên tải được chia ra."

**13. `content/topics/sd/patterns.js`, `points` (hệ quả ở dòng chính, `why` rỗng).**
Trước: "**Read replicas** — ghi vào primary, đọc từ replica. Replica trễ vài ms đến vài giây, nên đọc ngay sau ghi có thể thấy bản cũ."
Sau: "**Read replicas** — ghi vào primary, đọc từ replica." `why`: "Replica trễ vài ms đến vài giây, nên đọc ngay sau ghi có thể thấy bản cũ."

**14. `content/topics/sd/sharding.js`, `points` (liệt kê vấn đề + ba cách sửa).**
Trước: "**Challenges** — hot spot, cross-shard operations, giữ consistency. Giải hot spot: dynamic splitting, key salting (`user_id#0..N`), cô lập hot key sang máy riêng."
Sau: "**Challenges** — hot spot, thao tác chéo shard, giữ consistency." `why`: ba cách giải hot spot. Cô lập: dòng chính chỉ gọi tên vấn đề, đủ để nhớ.

**15. `content/topics/sd/api-design.js`, `points` (bốn ý rời trong một câu).**
Trước: "**Security** — API key cho máy gọi máy; JWT trong **HttpOnly cookie** + SameSite cho web; RBAC phân quyền; rate limit theo user, IP, endpoint."
Sau: tách "**Xác thực** — API key cho máy gọi máy, JWT trong HttpOnly cookie cho web." và "**Phân quyền và giới hạn** — RBAC, rate limit theo user, IP, endpoint." (kiểm giới hạn points ≤ 7 của section).

**16. `content/topics/sd/service-decomposition.js`, `points` (tiêu đề đánh số, không cô lập; câu thứ hai lặp kết luận).**
Trước: "**Dấu hiệu tách sai 2**: hai service gọi nhau liên tục (chatty) cho một thao tác. Hai phần đó có thể thuộc cùng một service."
Sau: "**Hai service gọi nhau liên tục** — dấu hiệu tách sai: một thao tác cần nhiều lời gọi giữa chúng." "Có thể thuộc cùng một service" xuống `why`.

**17. `content/topics/sd/wf-chain.js`, `points[1]` (lý do + URL ở dòng chính).**
Trước (thân): "queue chỉ đỡ đợt tăng ngắn; việc vào nhanh hơn tầng sau xử lý thì queue phình mãi, nên bắt producer chậm lại (https://learn.microsoft.com/en-us/azure/architecture/patterns/pipes-and-filters)."
Sau: "Việc vào nhanh hơn tầng sau xử lý thì phải bắt producer chậm lại." `why`: queue chỉ đỡ đợt tăng ngắn, nếu không thì phình mãi; giữ URL.

**18. `content/topics/py/py-performance.js`, `tips[0]` (28 từ, 5 bước).**
Trước: "Được hỏi vòng lặp 10⁸ phép tính: nói profile, đổi thuật toán, vectorize bằng NumPy, cuối cùng mới Cython hoặc Rust, và chia process nếu cần nhiều core."
Sau: "Hỏi vòng lặp 10⁸ phép: nói theo thứ tự profile, đổi thuật toán, NumPy, rồi mới Cython hoặc Rust."

**19. `content/problems/bitly.js`, `deep[0].great` (3 ý, lặp với `why.great`).**
Trước: "Counter Redis `INCR` + base62, xin trước dải 1,000 số; Redis bật persistence + replica. Cần mã khó đoán thì xáo counter (bijective encode)."
Sau: "Counter Redis `INCR` + base62, xin trước dải số." Dải 1.000, persistence và xáo counter ở `why.great` (đã có dải 1.000 và persistence; thêm "xáo counter khi cần mã khó đoán").

**20. `content/problems/news-feed.js`, `deep[0].great` (4 ý nối bằng `;`).**
Trước: "Hybrid: fan-out on write cho user thường, on read cho celebrity; bỏ qua follower không hoạt động, backfill khi follow mới; cache ~vài trăm id."
Sau: "Hybrid: fan-out on write cho user thường, on read cho celebrity." Ba ý còn lại đã nằm trong `why.great`.

Kiểu lỗi phổ biến nhất qua 20 ví dụ: cơ chế/điều kiện nhồi vào dòng chính (3, 4, 7, 8, 17), liệt kê nhiều ý một câu (5, 6, 14, 15, 20), lý do ở dòng chính (8, 13, 17), tiêu đề không phải nhãn hoặc không cô lập (16), `intro` dẫn dắt (2, 11), trùng giữa dòng chính và `why` (19, 20).

## 4. Danh sách ưu tiên viết lại

Tiêu chí: số cảnh báo catch-up và "Vì sao mỏng" (check.mjs), cộng đọc tay. Không viết lại hàng loạt: sửa theo từng topic, mỗi topic một commit. Mỗi lượt giữ mọi fact và URL.

### P0 (3 topic mẫu, mất cô đọng nhiều nhất)

- `kafka` (11 cảnh báo): thân node dài (rebalance, batch, partition count), ô bảng kèm điều kiện phụ, `intro` dẫn dắt, "mỗi partition một consumer" lặp 6 chỗ, hai ô có tham chiếu chéo ("Bảng ngay dưới" trong `why`).
- `replication` (10): node STONITH/synchronous_commit/quorum/LWW nhồi nhiều ý và URL vào thân; tiêu đề `**Quorum R + W > N** (leaderless)` quá dài; tip 32 từ.
- `cap` (6): `tldr.t` 51 từ, `intro` 43 từ, nhiều `why` dài hơn cần (đã ≤ 5 câu nhưng có câu 43 từ).

Cách xử lý (đề xuất, không làm trong lượt này): ba topic đã đủ chi tiết nên **không khôi phục thêm chữ**. Việc cần làm: (1) cô đọng dòng chính theo mục 1, chuyển phần dài xuống `why` đã có sẵn chỗ (đa số `why` đã nhắc cùng ý, nên chủ yếu là xoá chữ ở dòng chính và bổ sung nhẹ vào `why`); (2) tách node nhồi nhiều ý thành các node ngắn trong giới hạn 7 ý/section; (3) bỏ `intro` không thêm thông tin; (4) bỏ câu trong `why` chỉ nhắc lại dòng chính; (5) mỗi sự thật một dòng chính, các chỗ còn lại chỉ ở `why`; (6) giữ `flow: true` đúng chỗ có thứ tự thật. Sau đó `check.mjs` sạch cảnh báo catch-up cho ba topic.

### P1 (3–5 cảnh báo, hoặc nhiều `why` mỏng)

- `py-typing` (5), `hw-numbers-float` (5): ô và ý nhồi số, ví dụ; tldr/`why` mỏng.
- `event-driven-architecture` (4), `cqrs` (3), `multi-region` (3), `crdt-conflict-resolution` (3), `data-pipelines` (3), `ml-serving` (3): thân ý có lý do + ví dụ trong một câu; tip dài.
- `py-performance` (4), `py-cpython-execution` (4), `thr-io-vs-cpu-bound` (4), `py-scope-closures`, `py-pytest`, `py-iterators-generators`, `py-fastapi` (3 mỗi topic): tiêu đề là cả câu, tip nhiều bước.
- `dsa-design-ds` (3), `os-scheduling` (3), `os-file-descriptors`, `io-buffering-fsync`, `io-blocking-models`, `async-future-combinators`, `code-defensive-validation` (3): ý liệt kê nhiều mệnh đề; ý trỏ chéo ở `dsa-design-ds`.
- Cụm "Vì sao mỏng": `pl-linking-loading`, `py-classes-mro`, `py-descriptors-properties`, `py-dataclasses`, `py-typing`, `py-code-quality` (tldr có `why` 7–9 từ). `ml-basics-for-swe`, `dsa-stack-monotonic`, `dsa-intervals`, `thr-goroutine-channel`, `pl-regex-automata`, `code-interview-communication`, `code-complexity-perf`, `py-pytest` (3 ý mỗi topic dòng chính ≥ 20 từ, `why` rỗng/mỏng).

### P2 (1–2 cảnh báo; chủ yếu tiêu đề dài và tip dài)

Khoảng 110 topic còn lại có ít nhất một cảnh báo (tiêu đề node là câu, một tip > 24 từ, một ý lẫn lý do). Làm gộp theo track khi có người rảnh; không cần rà thủ công vì `check.mjs --slim | grep catch-up` liệt kê đúng dòng.

### Problem

Cả 13 problem: `hldWhy` viết thành 2–3 câu ngắn thay cho một mạch `;` + "vì"; `deep[*].great` giữ một ý chính, ba ý phụ dồn vào `why.great` (đã có phần lớn). P1.

### Việc về công cụ (đã làm ở lượt này)

- `check.mjs`: cảnh báo catch-up (D661), tự đủ nghĩa và "Vì sao mỏng" (D662); trần `why` 5 câu, 35 từ mỗi câu (D660). Lỗi (points > 7, tips > 2, cards > 3) không đổi.
- (2026-12-09: rv19 đã đọc tay toàn bộ 798 file một lượt và gộp ý lặp, D3040.) - Chưa làm: kiểm trùng ý giữa các section (cần so từ gần nghĩa; đo bằng 3-gram không bắt được kiểu trùng của `kafka`).

## 5. Mẫu chỉ dẫn cho agent viết lại (dán vào brief)

```text
Bạn cô đọng dòng chính của một topic theo D660 (docs/writing-slim.md, docs/proposals/content-review-4.md).
Mục tiêu: người ôn tập quét dòng chính trong vài giây; chi tiết nằm ở "Vì sao".
KHÔNG khôi phục chữ cũ vào dòng chính. KHÔNG thêm fact mới (không có nguồn chính thức thì không thêm). Giữ mọi fact, số, URL: chuyển xuống "Vì sao", không xoá.

Với mỗi ý (tiêu đề node + thân), ô bảng, tldr, tip, card:
1. Câu đầu là kết luận hoặc định nghĩa. Một ý một câu, câu đủ chủ-vị-điều kiện chính.
2. Cô lập: đọc một mình hiểu được. Không "ở trên/bảng dưới/mục kế", không đánh số kiểu "dấu hiệu 2", không mảnh câu ("Giống tên bảng").
3. Cô đọng, trần cảnh báo: tiêu đề node 6 từ; thân 22; ô bảng 15; tldr 35; tip 24; intro 30; card 30; story 25.
4. Chuyển xuống "Vì sao": mệnh đề "vì/nên/do đó", cơ chế, tham số và giá trị mặc định, ví dụ dài, ngoại lệ, số liệu phụ, URL. Dòng chính chỉ giữ điều kiện quyết định nghĩa ("chỉ với acks=all").
5. Một ý một node: ý nối bằng ";" hoặc ba kỹ thuật trong một câu thì tách (giữ số ý mỗi list <= 7, tips <= 2, cards <= 3).
6. Một sự thật một dòng chính trong topic. Bỏ intro nếu chỉ dẫn dắt. Một cụm đậm cho ý chính.
7. "Vì sao": cơ chế, rồi điều kiện, rồi hệ quả hoặc ngoại lệ, rồi số liệu. <= 5 câu, mỗi câu <= 35 từ. Không nhắc lại nguyên văn dòng chính. Không có gì để thêm thì bỏ why.
8. Không đổi id, track, section, title, goal, needs, related, diagrams[].src, nodes, msgs. Giữ tiền tố "+ " và "! ". Giữ code. Tiếng Việt đủ dấu, thuật ngữ giữ theo docs/terminology.md.

Quy trình: đọc topic -> liệt kê fact/số/URL -> viết lại -> đối chiếu danh sách fact (không mất cái nào, chỗ nào chuyển xuống why thì ghi rõ) -> `node scripts/check.mjs --slim | grep <id>` phải hết cảnh báo catch-up (nếu còn, chỉ chấp nhận khi cắt thêm sẽ cụt nghĩa) -> `node scripts/check.mjs` không lỗi. Một topic một commit.
```

## 6. Rủi ro

- Ép dòng chính quá ngắn sinh lại ô cụt (D591). Cô lập thắng cô đọng; ngưỡng chỉ là cảnh báo.
- Cảnh báo tiêu đề > 6 từ có nhiễu (tiêu đề dạng câu đầy đủ như "Config là thứ khác nhau giữa các lần deploy" có khi chấp nhận được). Xem từng dòng trước khi sửa.
- Tự đủ nghĩa kiểm bằng từ khoá và độ dài, không hiểu ngữ nghĩa; ô như "Mất khi có lỗi" vẫn lọt. Review tay vẫn cần.
- Thuật toán đo thân ý tách tại " — " hoặc ":" sau cụm đậm đầu ý, giống `app.js`. Ý có cụm đậm lồng hay tiêu đề chứa dấu `—` (như quorum ở `replication`) bị tách lệch; xem là cảnh báo gần đúng.
