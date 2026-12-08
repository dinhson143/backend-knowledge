# Handoff phase p16 (xoá file này trước khi mở PR lên main)

Trạng thái 2026-12-07, session trước dừng theo yêu cầu user.

## Đã xong
- p15 đã merge lên main (PR #36, ceb1f55a), 636 topic.
- Nhánh `phase/p16` (từ main) đã gộp 7 nhánh đã review: rv17/lld (D3000), beh (D3001), code (D3002), csos (D3003), ops (D3004), s1 (D3005), s2 (D3006). 657 topic · 49 problem · 97 sim, `node scripts/check.mjs --slim` sạch.

## Còn lại
1. Nhánh `w16/sec` (base phase/p15, đã push) có 3 topic mới, CHƯA review: `field-level-encryption`, `dast-pentest-bug-bounty`, `data-classification-dlp` (+ D2970–D2973, câu trỏ trong secrets-management, privacy-engineering). Check sạch trên nhánh đó. Writer có thể còn dở một việc nhỏ: kiểm tra câu "Xem <title>." trỏ đúng title.
2. Review fact nhánh đó: `git checkout -B rv17/sec w16/sec`, rà theo brief dưới, ghi đúng một dòng D3007 vào docs/decisions.md.
3. Gộp vào phase/p16: `git merge --no-ff rv17/sec`. Conflict thường ở `content/manifest.js`, `content/roadmap.js`, `docs/decisions.md`: giữ cả hai bên, decisions.md giữ CRLF và thứ tự D tăng dần.
4. Kiểm cuối: `node scripts/check.mjs --slim` sạch; không có tên công ty/nội bộ (site công khai); tác giả mọi commit mới là KhoaDauTay; docs/decisions.md không có dòng LF trần.
5. Xoá file handoff này, push `phase/p16`, mở PR lên main, merge (`gh pr merge N --merge`).
6. Tag local (KHÔNG push): `git fetch; git tag -a v5 origin/main -m "v5: PR #N phase p16 — <số topic> topic · 49 problem · 97 sim"`.

## Brief reviewer fact (rv17)
- Với mọi claim có số, mặc định, tên tham số/API/RFC, hành vi cụ thể và mọi URL: đối chiếu tài liệu chính thức. Sai thì sửa thẳng, URL chết thì thay URL đúng, không xác nhận được thì làm mềm hoặc bỏ.
- Cắt câu loãng: why chỉ nhắc lại dòng chính, ý lặp giữa points/tips/cards. Không nêu giá. Không Wikipedia. Không tên công ty/sản phẩm nội bộ.
- Giữ D660: dòng chính cô đọng; why ≤ 5 câu, mỗi câu ≤ 35 từ. Không đổi id. Trỏ topic khác bằng tên ("Xem <title>.").
- Commit nhỏ, tiếng Việt đủ dấu, thuật ngữ backend giữ tiếng Anh.

## Việc tuỳ chọn
- D2900 trong decisions.md ghi "tới 12", topic arch-service-based giờ ghi "khoảng 6 tới 12": có thể chỉnh cho khớp.
- Glossary RSS còn xung đột nghĩa (Resident Set Size vs Receive Side Scaling).
## Bổ sung nội dung (user yêu cầu 2026-12-08)
So với hai bài đọc ngoài (Connection Pooling cho System Design; so sánh RabbitMQ, Kafka, BullMQ, SQS, SNS), site còn thiếu:
- Topic Connection Pool (`cs/io-connection-pool`): thêm cách tính cỡ pool theo Little's Law (số request mỗi giây × thời gian giữ connection), và RDS Proxy như lựa chọn pooler managed trên AWS. Nguồn: docs PgBouncer, AWS RDS Proxy, HikariCP pool sizing.
- BullMQ chưa có: job queue trên Redis (retry, delay, priority, rate limit). Có thể thêm vào topic Message Queue, hoặc thành topic mới. Nguồn: docs.bullmq.io.
- Chưa có bảng gộp so sánh RabbitMQ, Kafka, BullMQ, SQS, SNS ở một chỗ: cách lưu, cách phân phối, replay, thứ tự, khi nào chọn. Đặt trong topic Message Queue, trỏ sang các topic chuyên sâu bằng "Xem <title>.".
Làm theo quy trình writer → reviewer fact như trên, ghi D-number mới.
