# Review UI/UX vòng 3: bố cục dày, khó đọc

Nhánh `ux/layout3` (từ `backlog/wave4-int`), 2026-11-30. Chủ dự án nêu: "bố cục, text nhiều, san sát nhau, bắt đầu khó đọc".

**Cách xem.** `python -m http.server 8831`, Edge headless `--screenshot`, cỡ 1280 và 390 (Edge headless không hạ cửa sổ dưới ~500px nên ảnh mobile bị cắt mép phải, chỉ để xem nhịp dọc, không để kiểm tràn ngang). Theme: ảnh chụp ra tối theo hệ thống máy; token sáng không đổi. Route: `#/`, `#/learn`, `#/t/cap`, `#/t/pattern-multi-step`, `#/t/kafka`, `#/t/db-mvcc`, `#/p/bitly`, `#/sim/saga`, `#/search/kafka`. Ảnh trước ở `before/`, sau ở `after/` trong thư mục scratchpad của phiên (xem báo cáo cuối).

## Phát hiện

### P0
Không có.

### P1

1. **Sim chặn nội dung chính.** `#/t/kafka`: tldr, "Vì sao cần biết", ảnh, rồi 2 sim ~700px mỗi cái, "Kiến thức cốt lõi" bắt đầu ở ~1900px. Sửa: D570.
2. **"Vì sao" xen khắp.** `#/t/db-mvcc`, `#/t/pattern-multi-step`: mỗi ý hoặc hàng bảng có một dòng "Vì sao" ngay sau, nên 5 ý thành 10 khối chữ nhỏ cùng trọng lượng. Trên mobile mỗi hàng bảng cao gấp đôi. Sửa: D572.
3. **Nhịp dọc quá sát.** `h2` 20px chỉ cách khối trước 32px, `h3` 17px; panel đệm 18px, ý trong danh sách cách 9px. Mọi trang topic. Sửa: D571.

### P2

4. **Bảng thứ hai (`table2`) lộ sẵn.** Sửa: D573.
5. **Không có mục lục** cho trang dài (kafka ~9 màn hình). Sửa: D574.
6. **Sidebar chật** khi mở giai đoạn có nhiều chặng (giai đoạn 3 có 20 mục liền). Sửa: D575.
7. **Bài luyện, hai cột Requirements lệch cao.** Cột Functional để trống ~300px khi Non-functional kèm "Vì sao". Sửa: D575 (cùng D572).
8. **Mobile 390px: tiêu đề dài bị cắt?** h1 như "Bản đồ Multi-step Processes" bị cắt trong ảnh chụp, nhưng đó là do cửa sổ headless ≥500px (xem ghi chú trên). Cần kiểm lại trên máy thật.

## Chưa làm, chủ dự án quyết

> **Cập nhật 2026-12-09 (p24, D3070):** đã làm: gập sim từ sim thứ hai, dựng khi mở; trang chủ có khối lối tắt; tìm kiếm lọc theo loại; thư viện mô phỏng có ô lọc và nhảy giai đoạn. "Vì sao" mặc định hiện đã quyết ở D593.

- Mặc định ẩn "Vì sao" là thay đổi lớn về cách học (D572); có thể đổi thành mặc định hiện và chỉ giữ nút.
- Các sim dài (kafka có 3) vẫn nặng; có thể gập sim thành `<details>` đóng sẵn.
- Trang chủ, tìm kiếm, sim: chỉ hưởng nhịp chung, chưa thiết kế riêng.
