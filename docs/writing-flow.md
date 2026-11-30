# Viết section dạng flow (D610–D615)

Dành cho agent viết nội dung. Đọc cùng `docs/writing-slim.md` (đã nới ở D590: đủ nghĩa trước, gọn sau). Ví dụ lấy từ `content/topics/sd/kafka.js`, `cap.js`, `replication.js` (bản đã viết lại).

Chủ dự án chọn kiểu "dòng chảy có số": mỗi ý là một node trên đường dọc, có tiêu đề, thân đủ câu và "Vì sao" ngay trong node. Mục tiêu là người học hiểu **từng bước làm gì và vì sao**, không phải nhớ từ khoá.

## 1. Chọn dạng cho từng section

| Nội dung | Dùng | Ví dụ |
|---|---|---|
| Quy trình có thứ tự thật: đường ghi, đường đọc, vòng đời, failover, commit | `points` + `flow: true` | Kafka "Đường ghi", replication "Failover" |
| Ý độc lập, không có thứ tự: nguyên lý, ngoại lệ, câu hỏi hay bị hỏi | `points` không có `flow` (chấm tròn) | Kafka "Vì sao Kafka nhanh" |
| Bảng định nghĩa khái niệm (cột 1 là tên, các cột sau mô tả) | `table` + `as: "flow"` | Kafka "Mô hình tư duy", CAP "Các mức consistency" |
| So sánh thật sự: nhiều đối tượng, nhiều tham số cùng cột | `table` mặc định (bảng D595) | Kafka "acks", "Kafka hay lựa chọn khác?" |

Quy tắc chọn `flow: true`: nếu đảo thứ tự hai node mà nghĩa đổi thì là flow. Nếu chỉ là danh sách điều cần biết thì không. Đừng đánh số cho ý không có thứ tự, vì số ngụ ý thứ tự. Rebalance, lag, fan-out của consumer group là vận hành chứ không phải bước, nên Kafka tách chúng ra section riêng không có `flow`.

Một section flow cần ≥ 2 bước (`check.mjs` báo lỗi). Quá 7 bước thì tách thành hai section (giới hạn `points` ≤ 7 là lỗi).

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
- Thân 1–3 câu, câu đủ chủ vị, giữ điều kiện, tên tham số và con số.
- Bảng `as: "flow"`: `head` ≥ 2 cột; `cells[0]` là tên khái niệm (chuỗi, thành tiêu đề), các cột còn lại thành dòng có nhãn là `head[i]`. Vì nhãn là tên cột, đặt tên cột như câu hỏi người học hỏi ("Là gì", "Cần nhớ", "Đảm bảo", "Ví dụ dùng"). `why` đi kèm hàng như cũ. Mỗi ô là một câu hoặc cụm danh từ đọc hiểu được, kết bằng dấu chấm.
- `flow: true` đi với `as: "flow"` cũng được (bảng các bước có số).

## 3. Độ dài đủ ý

Các ngưỡng từ (ý 40, ô 20, why 30 từ mỗi câu, ...) chỉ là **cảnh báo** (D590). Viết đủ ý trước; cảnh báo vượt ngưỡng chấp nhận được khi mỗi chữ còn gánh nghĩa. Số lượng vẫn là lỗi: `points` ≤ 7, `tips` ≤ 2, `cards` ≤ 3. Cần thêm ý thì tách section, không nhồi vào một danh sách.

## 4. Viết "Vì sao"

"Vì sao" trả lời "nếu bỏ ý này thì hỏng gì?" bằng **cơ chế, điều kiện, hệ quả**. Công thức: "X xảy ra vì Y; nếu không có Y thì Z".

Tốt (Kafka, node "Gửi kèm producer ID và sequence"):

> Broker nhớ sequence cuối của mỗi producer trên mỗi partition và bỏ qua batch có sequence đã thấy thay vì ghi lần hai. Cơ chế này chỉ chống trùng trong một partition và một phiên producer: restart producer mà không có `transactional.id` thì nhận ID mới.

Không tốt: "Giúp hệ thống hiệu quả hơn." (không có cơ chế), hoặc nhắc lại nguyên ý ở thân bằng chữ khác. Nếu lý do hiển nhiên thì bỏ `why` (node vẫn đẹp); đừng viết cho đủ chỗ. `why` được bật/tắt bằng nút "Giải thích Vì sao" (D593), nên thân phải đứng một mình được.

## 5. Khôi phục chữ từ bản cũ

Bản slim đã cắt nhiều chữ. Trước khi viết, lấy bản cũ:

```bash
git log -p -- content/topics/<track>/<id>.js
git show 72ca162:content/topics/<track>/<id>.js   # trước slim
git show 3855561:content/topics/<track>/<id>.js   # slim nhưng chưa nới D590
```

Quy trình: (1) đọc bản hiện tại và bản `72ca162`; (2) liệt kê mọi fact, số, tham số, URL của cả hai; (3) viết lại thành node, giữ hết danh sách đó; (4) kiểm lại từng URL nguồn còn trong nội dung; (5) fact chỉ có ở bản cũ mà vẫn đúng thì đưa lại, fact không có nguồn chính thức thì không thêm mới. Có thể WebFetch docs chính thức để kiểm trước khi giữ một con số. Bỏ giọng "→" dày đặc và 「」 của bản cũ, nhưng giữ nghĩa.

## 6. Việc cấm

- Cắt chữ cho vừa ngưỡng cảnh báo. Ngưỡng không phải chỉ tiêu.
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
