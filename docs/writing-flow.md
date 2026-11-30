# Viết section dạng flow (D610–D615, D650–D651)

Dành cho agent viết nội dung. Đọc cùng `docs/writing-slim.md` (D660: dòng chính cô đọng và tự đủ nghĩa, chi tiết ở "Vì sao"). Ví dụ trong tài liệu này lấy từ `kafka.js`, `cap.js`, `replication.js`: các bản đó còn dài và đang chờ cô đọng lại theo D660, nên chỉ dùng làm ví dụ về cấu trúc.

Chủ dự án chọn kiểu "dòng chảy có số": mỗi ý là một node trên đường dọc, có tiêu đề, thân đủ câu và "Vì sao" ngay trong node. Mục tiêu là người học hiểu **từng bước làm gì và vì sao**, không phải nhớ từ khoá.

## 1. Chọn dạng cho từng section

| Nội dung | Dùng | Ví dụ |
|---|---|---|
| Quy trình có thứ tự thật: đường ghi, đường đọc, vòng đời, failover, commit | `points` + `flow: true` | Kafka "Đường ghi", replication "Failover" |
| Ý độc lập, không có thứ tự: nguyên lý, ngoại lệ, câu hỏi hay bị hỏi | `points` không có `flow` (danh sách thường, D652; hiện còn rail chấm) | Kafka "Vì sao Kafka nhanh" |
| Các bước có nhiều thuộc tính mỗi bước (cột 1 là tên bước, cột sau là Ai làm, Ghi gì) | `table` + `as: "flow"` + `flow: true` | Upload blob, TLS handshake (D651: không dùng cho bảng khái niệm hay so sánh) |
| Bảng định nghĩa khái niệm, bảng so sánh | `table` mặc định | Kafka "Mô hình tư duy", CAP "Các mức consistency" (D651: hai bảng này đang dùng `as: "flow"`, cần đổi lại) |
| So sánh thật sự: nhiều đối tượng, nhiều tham số cùng cột | `table` mặc định (bảng D595) | Kafka "acks", "Kafka hay lựa chọn khác?" |

Quy tắc chọn `flow: true`: nếu đảo thứ tự hai node mà nghĩa đổi thì là flow. Nếu chỉ là danh sách điều cần biết thì không. Đừng đánh số cho ý không có thứ tự, vì số ngụ ý thứ tự. Rebalance, lag, fan-out của consumer group là vận hành chứ không phải bước, nên Kafka tách chúng ra section riêng không có `flow`.

Một section flow cần ≥ 2 bước (`check.mjs` báo lỗi). Quá 7 bước thì tách thành hai section (giới hạn `points` ≤ 7 là lỗi).

## Chọn bảng hay flow (D650, D651)

Phản hồi của chủ dự án: flow chỉ hợp với kiến thức cần **nối tiếp**; bảng hợp kiến thức dạng **liệt kê**. Mỗi section thuộc đúng một trong bốn layout dưới đây. Hỏi một câu: **"Bước sau có phụ thuộc bước trước không?"**

| Layout | Khi nào | Dữ liệu | Cách thử |
|---|---|---|---|
| **Flow** | Các ý có thứ tự, nhân quả, vòng đời hoặc luồng xử lý: đường ghi, đường đọc, request đi qua các tầng, failover, algorithm từng bước, lifecycle, quy trình | `points` + `flow: true`; hoặc `table` + `as: "flow"` + `flow: true` khi mỗi bước có nhiều thuộc tính (cột Ai làm, Ghi gì) | Đảo hai ý mà nghĩa đổi, hoặc bỏ một ý mà ý sau hỏng |
| **Bảng** | Các ý ngang hàng để tra cứu: danh sách khái niệm hoặc term, tham số, cheat sheet, ma trận, liệt kê loại | `table` mặc định | Người học đọc một dòng rồi bỏ qua dòng khác mà vẫn hiểu |
| **Bảng so sánh** | Chọn giữa A, B, C theo cùng tiêu chí: cột là phương án, hoặc có cột Ưu, Nhược, Chọn khi | `table` mặc định (sau này thêm `compare: true`, D600 kiểu F) | Câu hỏi của người học là "chọn cái nào" |
| **Danh sách** | Các ý ngang hàng nhưng không có chung tiêu chí để đặt vào cột: nguyên lý, bẫy, ngoại lệ, câu hay bị hỏi | `points` không có `flow` (hiển thị danh sách thường, không rail: D652) | Mỗi ý đứng một mình, không so được với ý kia |

Cây quyết định:

```text
Các ý có thứ tự, nhân quả hoặc vòng đời?
├─ Có  → FLOW (points flow:true; nhiều thuộc tính mỗi bước thì table as:"flow")
└─ Không → Các ý có chung vài tiêu chí để đặt thành cột?
          ├─ Có, người học tra một mục        → BẢNG
          ├─ Có, người học chọn giữa các mục  → BẢNG SO SÁNH
          └─ Không                            → DANH SÁCH
```

Ví dụ đúng (lấy từ topic thật):

| Section | Layout | Vì sao |
|---|---|---|
| Kafka "Đường ghi: producer → broker" | Flow | Chọn partition, gom batch, leader append, follower kéo, ack: mỗi bước cần bước trước |
| Replication "Failover" | Flow | Phát hiện leader chết, chọn follower mới, chuyển client: đảo thứ tự là sai |
| Kafka "acks" (0, 1, all) | Bảng so sánh | Ba lựa chọn đặt cạnh nhau theo "ack khi" và "rủi ro"; sắp theo độ bền không làm nó thành bước |
| Redis "Persistence" (RDB, AOF, RDB + AOF, không bật) | Bảng so sánh | Bốn cách chọn theo đánh đổi |
| Kafka "Vì sao Kafka nhanh" | Danh sách | Bốn lý do độc lập, không so cột được |
| Redis "TTL & eviction" (bảng `maxmemory-policy`) | Bảng | Tra cứu chính sách nào làm gì |

Ví dụ sai (cần sửa, xem `docs/proposals/layout-map.md`):

| Section | Đang là | Nên là | Vì sao |
|---|---|---|---|
| Kafka "Mô hình tư duy" (Broker, Topic, Partition, Offset) | Bảng `as: "flow"` | Bảng | Liệt kê khái niệm; người học không đi từ Broker sang Topic như đi qua bước |
| CAP "Các mức consistency" (Strong, Causal, Read-your-writes, Eventual) | Bảng `as: "flow"` | Bảng so sánh | Các mức là lựa chọn so sánh, số bước gây hiểu nhầm là phải đi qua cả bốn |
| Replication "Ba mô hình replication" | Bảng `as: "flow"` | Bảng so sánh | Single-leader, multi-leader, leaderless là ba phương án |
| Delivery "Bước / Mục tiêu / Thời gian" (1. Requirements → 6) | Bảng thường | Flow | Khung phỏng vấn đi theo thứ tự |
| Net "URL tới trang" (1. Phân tích URL, 2. DNS, 3. TCP, 4. TLS…) | Bảng thường | Flow | Chuỗi bước 1–8, mỗi bước có "tốn gì" |
| Data modeling (points "1 · Chọn loại DB … 6 · Sharding?") | Rail chấm | Flow | Đã đánh số thứ tự trong chữ nhưng hiển thị như ý rời |
| Core DB ACID (Atomicity, Consistency, Isolation, Durability) | Rail chấm | Bảng | Bốn khái niệm ngang hàng dạng "Tên — nghĩa" |
| "Bài LeetCode tiêu biểu" của mọi topic DSA | Rail chấm | Danh sách | Danh sách bài tham khảo, không có thứ tự |

Bẫy thường gặp:

- **Sắp theo mức độ không phải thứ tự thực hiện.** `acks` 0, 1, all hay các mức isolation sắp từ yếu tới mạnh nhưng người học chọn một, không đi qua tất cả. Đó là bảng so sánh.
- **Có số trong chữ không đồng nghĩa có thứ tự.** "Ba loại bước", "Bốn nguyên tắc" là đếm, không phải trình tự. Chỉ số của bước thật mới thành node đánh số.
- **Một mạch "nên, vì, nhưng" không phải nhiều bước.** Giữ chung một ý (writing-slim, nguyên tắc 4).
- **Section dài có cả hai.** Xem quy tắc lai dưới đây.

Quy tắc lai (một topic có cả hai):

1. **Tách section theo bản chất**, mỗi section một layout. Không trộn bước và liệt kê vào cùng một rail. Kafka là mẫu: "Đường ghi" và "Đường đọc" là flow; "Vận hành consumer group" và "Vì sao Kafka nhanh" là danh sách; "acks" và "Delivery semantics" là bảng so sánh.
2. **Một section có `points` và `table` cùng lúc** (như "Đường ghi" của Kafka: flow phía trên, bảng acks phía dưới) thì `flow` chỉ áp cho `points`; bảng đi kèm vẫn là bảng. Chỉ làm vậy khi bảng giải thích một bước của flow.
3. **Thứ tự trong topic:** flow trước (cơ chế), rồi bảng so sánh (chọn cái nào), rồi danh sách (bẫy, câu hay hỏi), để người học hiểu cơ chế trước khi chọn.
4. **Bảng cấp topic (`table`, `table2`) không có tuỳ chọn flow** (D614). Nếu nội dung đó là các bước thì chuyển nó vào `sections` rồi thêm `as: "flow"`.
5. **Mỗi bước có ≥ 4 thuộc tính** thì dùng `table` + `as: "flow"`; ít hơn thì dùng `points` + `flow: true` và để thuộc tính vào thân.
6. **Một nửa là thứ tự, một nửa là lựa chọn** (ví dụ "Chọn partition" rồi "acks nào") thì flow chỉ giữ các bước chung; lựa chọn tách thành bảng so sánh riêng ngay sau flow.

## 2. Cấu trúc

```js
{
  title: "Đường ghi: producer → broker",
  intro: "Một message đi từ producer tới lúc được ack qua sáu bước. Ba bước đầu quyết định thứ tự và throughput; ba bước sau quyết định độ bền.",
  flow: true,
  points: [
    {
      t: "**Chọn partition** — có key thì `hash(key) % N`; không key thì producer dùng sticky partitioner. Chọn key chính là chọn đơn vị được giữ thứ tự.",
      why: "Key quyết định những message nào xếp hàng chung, vì thứ tự chỉ có trong partition: …",
      note: "Tuỳ chọn: một lưu ý ngắn, hiện dưới thân và trên Vì sao.",
    },
  ],
}
```

- `intro`: một đoạn (1–2 câu) trước rail. Nói rail này kể chuyện gì và có bao nhiêu bước, hoặc vì sao một số thứ nằm ở mục khác. Không lặp lại tiêu đề section.
- Node = `t` + `why` + `note?`. `t` có dạng `**Tiêu đề** — thân`. Phần in đậm đầu ý thành tiêu đề node (dấu tách là " — " hoặc ":"), phần sau là thân. Tiêu đề là danh từ hoặc cụm động từ ngắn ("Chọn partition", "Chờ standby áp tới LSN"). Ý chỉ là chuỗi không có " — " thì vẫn render, nhưng không có tiêu đề: chỉ dùng cho ý một câu.
- Thân một câu (tối đa hai), câu đủ chủ vị, giữ điều kiện chính; tham số phụ và số liệu phụ xuống `why`.
- Bảng `as: "flow"`: `head` ≥ 2 cột; `cells[0]` là tên khái niệm (chuỗi, thành tiêu đề), các cột còn lại thành dòng có nhãn là `head[i]`. Vì nhãn là tên cột, đặt tên cột như câu hỏi người học hỏi ("Là gì", "Cần nhớ", "Đảm bảo", "Ví dụ dùng"). `why` đi kèm hàng như cũ. Mỗi ô là một câu hoặc cụm danh từ đọc hiểu được, kết bằng dấu chấm.
- `flow: true` đi với `as: "flow"` (bảng các bước có số). `as: "flow"` không dùng cho bảng khái niệm hay bảng so sánh (D651).

## 3. Dòng chính cô đọng và cô lập (D660)

Site phục vụ ôn tập nhanh. Dòng chính (tiêu đề node, thân ý, ô bảng) ngắn, một ý một câu, và **tự đọc hiểu một mình**: đủ chủ ngữ, vị ngữ và điều kiện chính, không cần nhìn ô khác. Trần cảnh báo và mười luật viết nằm ở `docs/writing-slim.md`. Chi tiết (cơ chế, điều kiện phụ, ngoại lệ, số liệu phụ, URL) xuống "Vì sao". Không làm dòng chính dài hơn để cho rõ: viết lại thành câu ngắn đủ nghĩa.

## 4. Viết "Vì sao"

"Vì sao" trả lời "nếu bỏ ý này thì hỏng gì?" bằng **cơ chế, điều kiện, hệ quả**. Công thức: "X xảy ra vì Y; nếu không có Y thì Z".

Tốt (Kafka, node "Gửi kèm producer ID và sequence"):

> Broker nhớ sequence cuối của mỗi producer trên mỗi partition và bỏ qua batch có sequence đã thấy thay vì ghi lần hai. Cơ chế này chỉ chống trùng trong một partition và một phiên producer: restart producer mà không có `transactional.id` thì nhận ID mới.

Không tốt: "Giúp hệ thống hiệu quả hơn." (không có cơ chế), hoặc nhắc lại nguyên ý ở thân bằng chữ khác. Nếu lý do hiển nhiên thì bỏ `why` (node vẫn đẹp); đừng viết cho đủ chỗ. `why` được bật/tắt bằng nút "Giải thích Vì sao" (D593), nên thân phải đứng một mình được.

## 5. Dùng bản cũ chỉ để kiểm fact

Khi viết lại một topic, có thể xem bản trước để chắc không mất fact:

```bash
git log -p -- content/topics/<track>/<id>.js
git show 72ca162:content/topics/<track>/<id>.js   # trước slim
```

Quy trình: (1) liệt kê fact, số, tham số, URL của bản cũ và bản hiện tại; (2) viết lại dòng chính ngắn và tự đủ nghĩa, đưa chi tiết xuống "Vì sao"; (3) đối chiếu danh sách để không mất fact. **Không** chép lại câu dài của bản cũ vào dòng chính (D660).

## 6. Việc cấm

- Làm dòng chính dài hơn để cho rõ, hoặc cắt giữa câu cho vừa trần: viết lại thành câu ngắn đủ nghĩa, chi tiết xuống `why` (D660).
- Bỏ fact, số liệu, điều kiện ("từ Kafka 3", "chỉ với `acks=all`", "khi đa số replica lưu") hoặc URL nguồn khi viết lại.
- Thêm fact không có nguồn chính thức; ghi giá tiền.
- Mảnh câu trong ô bảng ("Giống tên bảng") và ô cụt 1–3 từ ở cột mô tả.
- Đánh `flow: true` cho ý không có thứ tự, hoặc tách một bước thật thành hai node vụn.
- Tách một mạch "nên/vì/nhưng" thành nhiều node.
- Đổi `id`, `track`, `section`, `title`, `goal`, `needs`, `diagrams[].src`, `related` của topic.
- Thuật ngữ tiếng Anh không giữ nguyên theo `docs/terminology.md` (D480); chữ không dấu.
- Quên `node scripts/check.mjs` sau mỗi lần sửa. Commit nhỏ, mỗi topic một commit.

## 7. Kiểm tra trước khi xong

1. `node scripts/check.mjs` sạch lỗi (cảnh báo độ dài chấp nhận được; xem `--slim`).
2. Mở topic trong trình duyệt ở 1280px và 390px: node không tràn ngang, số đúng thứ tự, "Vì sao" hiện.
3. So lại danh sách fact ở bước 5 mục 5: không mất gì.
