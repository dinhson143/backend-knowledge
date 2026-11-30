# Review UI/UX — vòng 2

Nhánh `backlog/integrate` (`2e6be74`), 2026-11-30. Chỉ đọc repo, không sửa.

**Cách xem.** Dùng `python -m http.server 8790` và Edge headless điều khiển qua DevTools Protocol (script `cdp.mjs` trong scratchpad). Kích thước: `Emulation.setDeviceMetricsOverride` ở 1300, 900 và 390 (mobile=true). Theme: `Emulation.setEmulatedMedia prefers-color-scheme` light/dark, tức nhánh `@media (prefers-color-scheme: dark)` của `styles.css`; nút ◐ (`data-theme`) dùng cùng bộ token nên không chụp riêng. Thao tác thật: Tab bằng `Input.dispatchKeyEvent`, rê chuột bằng `Input.dispatchMouseEvent`, bấm nút sim, mở drawer.

**Route đã xem.** `#/`, `#/learn`, các topic `caching`, `pattern-multi-step`, `wf-fan-out-fan-in`, `dsa-two-pointers`, `kafka`, `indexing`, bài `#/p/bitly`, các sim `saga`, `cap`, `container-stack`, `tdd-codewalk`, `kafka-group`, `arch-dependency`, và `#/sims`, `#/problems`, `#/glossary`, `#/search/kafka`.

**Kiểm tra tự động.**
- Không route nào tràn ngang cả trang ở 390px (`scrollWidth == innerWidth`).
- `node scripts/check.mjs` không báo lỗi.
- Console chỉ có lỗi 404 `favicon.ico` và một `URIError` (phát hiện #12).

Ảnh chụp đã xoá khi dọn dẹp theo yêu cầu. Tên ảnh ghi lại để đối chiếu nếu cần chụp lại bằng cùng script.

Mức độ: **P0** = chặn dùng; **P1** = khó dùng rõ rệt, hoặc trượt a11y ở thành phần chính; **P2** = đánh bóng, hoặc lỗi nhỏ.

Không có P0.

## Phát hiện

### P1

**1. Sim trên mobile: một nửa sơ đồ nằm ngoài khung, không có dấu hiệu phải kéo**
- Route: mọi sim dạng flow, ở 390px, cả hai theme. Ví dụ `#/sim/saga`, sim trong `#/t/caching`, HLD của `#/p/bitly`.
- `.sim-svg { min-width: 560px }` trong `.sim-stage { overflow-x: auto }`, mà khung chỉ rộng ~330px. Kết quả:
  - Saga: thấy "Order Svc", "Payment Svc" và nửa "Saga Orchestrator"; "Inventory Svc" bị khuất. Bước 3 ghi "Saga Orchestrator → Inventory Svc" nhưng mũi tên chạy ra ngoài khung.
  - HLD Bitly: "Write Se…", "Read Se…" bị cắt; Redis và Postgres khuất hẳn.
  - Nhãn node chỉ còn ~8–9px.
- Mục 17 của review cũ để "có chủ ý (D11)". Nhưng ở sim (khác ảnh tĩnh), người học phải theo dõi gói tin giữa các node, nên node khuất làm hỏng bài học.
- Ảnh: `saga-390`, `i-sim-run-390`, `bitly-390`, `caching-390`.
- Đề xuất, chọn một trong ba:
  - (a) Ở `@media (max-width: 480px)` bỏ `min-width` của `.sim-svg` để SVG co theo viewBox, đồng thời tăng `.sn-t` / `.sm-l` (khoảng 18px trong toạ độ viewBox) để nhãn vẫn đọc được.
  - (b) Giữ cuộn, nhưng thêm bóng mép như `.table-wrap` (cùng kỹ thuật `background-attachment: local`) và một dòng "Kéo ngang để xem đủ sơ đồ".
  - (c) Engine tự `scrollLeft` tới node đang `hl` ở mỗi bước, trong `mountFlow`.
- Nên làm (a) kèm (c).

**2. Sim trên mobile: nút điều khiển bị đẩy xuống mỗi lần bấm bước**
- Route: `#/sim/saga` ở 390px.
- `.sim-note`, `.sim-detail`, `.sim-lesson` và `ol.sim-log` nằm giữa sơ đồ và `.sim-ctrl`. Sau 3 bước, khối "Chuyện gì xảy ra" cùng log đẩy hàng ◀ ▶ xuống dưới mép màn hình. Muốn bấm bước tiếp phải cuộn, và khi cuộn thì sơ đồ trôi khỏi tầm nhìn.
- Ảnh: `i-sim-run-390`.
- Đề xuất, trong `mountFlow` (`engine/diagrams.js`, template dòng ~73–88):
  - Đặt `.sim-ctrl` ngay dưới `.sim-stage`, trước `.sim-note`;
  - hoặc ở ≤860px cho `.sim-ctrl { position: sticky; bottom: 0; background: var(--surface); }`.

**3. Không có link "Bỏ qua tới nội dung"; focus mất khi đổi trang**
- Route: mọi trang, desktop.
- Phải Tab **152 lần** mới tới phần tử đầu tiên trong `main` của `#/t/caching`: 5 tab, ô tìm, ◐, ô lọc, rồi cây sidebar.
- Sau khi bấm một link sidebar, `document.activeElement` là `BODY`. Lý do: `setNav` ghi lại `sidebar.innerHTML`, nên link vừa bấm bị huỷ. Trình đọc màn hình không biết trang đã đổi, người dùng bàn phím quay về đầu tài liệu.
- Bằng chứng: kết quả đo `i-a11y-caching` (focusables 221, beforeMain 152) và `i-route-focus` (active = BODY).
- Đề xuất:
  - `index.html`: thêm `<a class="skip" href="#main">Bỏ qua tới nội dung</a>` làm phần tử đầu `body`, kèm CSS `.skip` theo kiểu sr-only nhưng hiện khi `:focus`. Router coi mọi đổi hash là đổi trang, nên link này cần `onclick` gọi `main.focus()` và `preventDefault`.
  - `main` thêm `tabindex="-1"`.
  - Trong `route()` (`app.js`), sau `render()`: nếu lần điều hướng này không phải lần tải đầu thì gọi `main.querySelector("h1")?.focus()` (h1 có `tabindex="-1"`) hoặc `main.focus({preventScroll: true})`.

**4. Mỗi từ viết tắt là một điểm dừng Tab, và trình đọc màn hình không nghe được nghĩa**
- Route: mọi topic. Ví dụ `#/t/caching` có **31** `abbr[tabindex=0]` trong `main`.
- Mục "Gửi Product" của review cũ vẫn mở.
- `#gtip` không có `role="tooltip"`, `abbr` không có `aria-describedby` hay `title`, nên trình đọc màn hình chỉ đọc "DB".
- Ảnh: `k-tab155-1300` (focus đang nằm trên abbr "DB" giữa thân bài), `h-tip-1300(-dark)`, `h-tip-390`.
- Đề xuất, trong `glossify()`:
  - chỉ lần xuất hiện đầu tiên của mỗi từ trên trang có `tabindex="0"`. Biến `glSeen` đã có sẵn và đang bỏ không, dùng lại được;
  - `#gtip` thêm `role="tooltip"`;
  - trong `showTip()` đặt `el.setAttribute("aria-describedby", "gtip")`, gỡ đi ở `hideTip`.

**5. Tìm kiếm toàn site không bỏ dấu**
- `#/search/bo nho` cho **0 kết quả**, trong khi `#/search/bộ nhớ` cho 32. Ô lọc sidebar thì đã bỏ dấu (`fold()`), nên hai ô tìm cư xử khác nhau. Gõ không dấu trên điện thoại rất phổ biến.
- Bằng chứng: `i-search-nodiacritic` và `i-search-diacritic`.
- Đề xuất: trong `viewSearch`, so khớp bằng `fold(s).includes(fold(q))` (hàm `fold` đã có). `hl()` vẫn tô sáng trên chuỗi gốc; nếu muốn tô đúng khi người dùng gõ không dấu thì tìm vị trí trên chuỗi đã fold, vì độ dài fold bằng chuỗi NFC với hầu hết chữ Việt.

**6. Bảng nhiều cột ở 390px: cột bị bóp, chữ mỗi dòng một từ**
- Route: `#/t/caching` (bảng 4 cột "Cách ghi"), `#/t/dsa-two-pointers`, `#/glossary` ở 390px.
- Bảng co vào 356px thay vì cuộn: "Cache chết trước khi flush là mất dữ liệu" thành 6 dòng mỗi dòng một từ, "Write-Through" bị ngắt ở gạch nối. Bốn bảng khác thì cuộn ngang (`kafka` 445/356, `glossary` 434/356, `multi-step` 442/356), nhưng cuộn không phải vấn đề chính ở đây.
- Ảnh: `c_caching-390_3300`, `c_glossary-390_0`.
- Đề xuất, chọn một:
  - Ở ≤480px cho `td { min-width: 7.5em }` (bảng sẽ cuộn với cột dễ đọc, bóng mép đã có);
  - hoặc chuyển bảng ≥3 cột sang dạng thẻ: `table()` trong `app.js` gắn `data-label` từ `t.head` vào từng `td`, rồi CSS `@media (max-width:480px){ .table-wrap tr{display:block} td{display:grid;grid-template-columns:7em 1fr} td::before{content:attr(data-label)} thead{display:none} }`.
- Cách đầu ít rủi ro hơn.

**7. 861–1000px: cột nội dung quá hẹp, ảnh sơ đồ phải cuộn ngang**
- Route: `#/t/kafka`, `#/t/caching` ở 900px.
- Sidebar cố định 300px, `main` còn ~600px, panel chỉ ~520px. Hậu quả:
  - `.story` 3 cột, mỗi cột ~150px (~15 ký tự/dòng);
  - `.diagram img { min-width: 560px }` lớn hơn khung, nên ảnh SVG cũng phải cuộn ngang trên màn desktop.
- Ảnh: `c_kafka-900-dark_0`, `caching-900-dark`.
- Đề xuất:
  - `.layout { grid-template-columns: clamp(240px, 24vw, 300px) minmax(0,1fr) }`;
  - `.story { grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)) }`, thay luật cố định 3 cột và bỏ media 860 cho `.story`;
  - đổi ngưỡng `min-width` của `.diagram img` thành `min(560px, 100%)` ở >860px.

**8. Bài luyện: nút "Đánh dấu đã luyện xong" thiếu `aria-pressed`**
- Route: `#/p/bitly`.
- Topic có `aria-pressed` (`nextCard`), bài luyện thì không: `viewProblem`, `.topic-actions`. Trình đọc màn hình chỉ thấy đổi nhãn, không biết trạng thái bật/tắt.
- Đề xuất: thêm `aria-pressed="${done.has(key)}"` cho `#doneBtn` trong `viewProblem`.

### P2

**9. Ảnh SVG tĩnh trong dark mode: mảng trắng chói**
- Route: `#/t/indexing`, `#/t/caching`, `#/t/kafka`, theme tối.
- Theo D11 có chủ ý, nhưng trên nền `#141414` là khối trắng lớn nhất trang.
- Ảnh: `i-indexing-dark`, `t-caching-1300-dark`.
- Đề xuất, không phải sửa từng SVG: trong dark (cả hai selector token) đặt `.diagram img { filter: brightness(.88) contrast(1.05); }`, hoặc thêm khung `background: var(--surface-2); padding: 8px` để giảm tương phản biên.

**10. Bảng ma trận trong sim tự vẽ: viền màu "rò" từ class trạng thái**
- Route: `#/sim/arch-dependency` (1300px), `#/sim/container-stack` (390px).
- `td.ar-good/.ar-mid/.ar-bad` và `td.st-y/.st-s/.st-a` ăn luật `border-color` vốn viết cho hộp `.ar-v` / `.st-layer`. Đường kẻ dưới các hàng thành xanh, cam, đỏ lộn xộn.
- Ảnh: `i-arch-1300`, `i-stack-390`.
- Đề xuất: scope lại thành `.ar-v.ar-good`, `.ar-v.ar-mid`, `.ar-v.ar-bad` (styles.css dòng ~594–596) và `.st-layer.st-y/.st-s/.st-a` (dòng ~498–500), để `td` chỉ đổi `color`.

**11. ECS/EKS stack ở 390px: chữ lớp dính vào nhãn bên phải**
- Ví dụ "Add-on (CNI, ingress, DNS, autoscaler)AWS" không có khoảng cách.
- Ảnh: `i-stack-390`.
- Đề xuất: `.st-layer { gap: 10px }`, `.st-layer b { flex: none }`.

**12. `#/search/50%` ném `URIError`, trang không đổi**
- `decodeURIComponent` trong `render()` ném lỗi, nên `main` giữ nội dung trang trước.
- Bằng chứng: log `i-search-bad`.
- Đề xuất: `let h; try { h = decodeURIComponent(...) } catch { h = location.hash.slice(1) }`.

**13. Ô tìm vẫn giữ từ khoá sau khi rời trang tìm kiếm**
- Sau khi tìm "bộ nhớ" rồi mở một kết quả, ô tìm ở topbar vẫn ghi "bộ nhớ" trên mọi trang sau.
- Ngoài ra, xoá hết chữ trong ô thì nhảy về `#/` (trang chủ), dù người dùng đang đọc dở.
- Ảnh: `i-indexing-dark`, `i-dd-open-390`, `c_kafka-900-dark_0`.
- Đề xuất:
  - trong `setNav`, nếu `mode !== null` (không phải trang tìm kiếm) thì `$("#search").value = ""`;
  - ở handler `input`, khi ô rỗng thì `history.back()` nếu đang ở `#/search/…`, thay vì về `#/`.

**14. Xếp hạng tìm kiếm: thuật ngữ chen trước chủ đề chính; đoạn trích chỉ có một từ**
- Route: `#/search/kafka`.
- Topic "Message Queue" đứng sau 8 mục thuật ngữ. Các kết quả "Numbers to Know", "Replication & Failover" có đoạn trích chỉ là "Kafka", vì khớp đúng một ô bảng.
- Ảnh: `c_search-1300_0`.
- Đề xuất:
  - cùng hạng thì xếp theo loại: Chủ đề > Bài > Mô phỏng > Thuật ngữ, thêm khoá phụ trong `.sort`;
  - đoạn trích dưới ~20 ký tự thì ghép thêm tiêu đề hàng (ô đầu) của dòng bảng;
  - cân nhắc nút lọc theo loại.

**15. Số tiến độ sidebar và trang chủ lệch nhau ở giai đoạn có bài luyện**
- Giai đoạn 6 hiện "0/1" ở sidebar (`sideKnowledge` chỉ đếm topic) nhưng "0/14" ở trang chủ (`stageKeys` đếm cả 13 bài).
- Ảnh: `home-1300`, `i-sim-run-1300-dark`.
- Đề xuất: dùng `stageKeys(s)` trong `block()` của `sideKnowledge`, hoặc ghi rõ "1 chủ đề · 13 bài".

**16. Drawer mobile không có nút đóng bên trong**
- Route: 390px, ☰.
- Khi mở, drawer che nút ☰. Cách đóng duy nhất là chạm nền mờ ở dải ~70px bên phải, hoặc Esc (không có trên điện thoại).
- Ảnh: `i-drawer-390`.
- Đề xuất: thêm nút "Đóng" (×, `aria-label="Đóng mục lục"`) ở đầu `.sb-modes`; dòng 352 `setNav` là nơi chèn.

**17. Ô nhập 15px gây zoom tự động trên iOS Safari**
- Áp dụng cho `#search`, `.sb-filter input`, `.sim-ctrl select` (14px).
- iOS phóng to khi focus vào ô có chữ <16px, rồi không thu lại.
- Đề xuất: trong `@media (max-width: 860px)` đặt `font-size: 16px` cho ba selector trên.

**18. Khối code ở mobile: số chú thích ở cuối dòng dài bị khuất; nút "Copy" chưa Việt hoá và không báo cho trình đọc màn hình**
- Route: `#/t/dsa-two-pointers` ở 390px.
- Số ③ của template 3-sum nằm ngoài khung cuộn, không có bóng mép báo còn chữ.
- Ảnh: `c_dsa390d`, `c_dsa_code`.
- Đề xuất:
  - dùng chung bóng mép của `.table-wrap` cho `.code-block pre`;
  - nhãn "Sao chép" / "Đã chép";
  - thêm `<span class="sr-only" aria-live="polite">` trong `.code-head` để đọc "Đã chép";
  - thêm fallback khi `navigator.clipboard` không có: hiện "Bôi đen để chép" thay vì im lặng (handler copy cuối `app.js`).

**19. Sim tự vẽ: ô bấm được nhưng không dùng được bằng bàn phím**
- `th[data-o]`, `td[data-o|data-s]` (`.st-matrix`, `.ar-matrix`) và `span.cw-dot[data-i]` có `cursor: pointer` và nhận click, nhưng không focus được.
- Hiện có nút chip/◀▶ làm cùng việc, nên không chặn dùng.
- Đề xuất: bọc nội dung trong `<button>`, hoặc bỏ `cursor: pointer` để không hứa tương tác.

**20. Nhãn Entities của bài luyện trông như nút đang bật**
- `#/p/bitly` dùng `<span class="chip on">` (cùng kiểu chip filter đang chọn) cho Original URL / Short URL / User.
- Đề xuất: dùng `.tag` hoặc `.chip` không có `on`.

**21. Thanh tiến độ 0% gần như vô hình**
- Áp dụng cho `.bar`, `.sb-prog` (`--surface-2` trên `--surface` hoặc `--bg`, ~1.1:1).
- Người mới (0/128) thấy hai vạch nhạt mà không rõ là thanh.
- Đề xuất: `.bar, .sb-prog { background: var(--border) }`, hoặc viền `--border-strong` 1px.

**22. Hiệu năng tải: 191 thẻ script, ~2 MB nội dung, nạp tuần tự trước khi app vẽ**
- `content/manifest.js` chèn 191 script với `async = false`, nên `app.js` chỉ chạy sau khi tải xong tất cả. Trên GitHub Pages (HTTP/2) chấp nhận được, nhưng trên 3G trang trắng vài giây.
- Không vi phạm "không build", nên chỉ ghi nhận.
- Đề xuất nhẹ:
  - thêm khung chờ trong `#main` của `index.html` (ví dụ "Đang tải…"), để không trắng trang;
  - thêm `<link rel="preload">` cho 2 font Noto Sans vietnamese 400/600;
  - dài hạn: một script gộp sinh bởi `scripts/` (vẫn không cần package.json).

**23. Các lỗi nhỏ khác**
- `favicon.ico` 404 ở mọi trang. Thêm `<link rel="icon" href="data:,">` hoặc một SVG nhỏ.
- `<h2 class="sb-group">` trong sidebar đứng trước `h1` của trang trong thứ tự tài liệu. Cây heading cho trình đọc màn hình bắt đầu bằng "Lộ trình chính" thay vì tiêu đề bài. Nên đổi thành `<p class="sb-group">`, hoặc giữ h2 nhưng sau `main`.
- Code chết trong `app.js`: hàm `abbrBox()` không còn ai gọi (D220 đã bỏ hộp viết tắt). `glSeen` chỉ được gán, không dùng (trừ khi áp dụng #4).
- `CLAUDE.md` mục Layout vẫn ghi "fonts/ … Be Vietnam Pro" trong khi D220 đã đổi sang Noto Sans.
- `.qa summary::after` "Xem đáp án" chỉ 12px. Pseudo-content này cũng được đọc như một phần câu hỏi. Nên tăng lên 13–14px và đổi thành `<span aria-hidden="true">`.
- Nút một chạm "Đã nắm, sang bài tiếp" không nêu tên bài kế; pager ngay dưới có tên. Có thể ghép: "Đã nắm, sang: Distributed Cache".

## Điểm đã tốt (không cần sửa)

- **Chữ và khoảng cách:** thân 18px / 1.75, dòng tối đa 68ch; 390px đọc thoải mái (`c_caching-390_0`).
- **Tương phản:** token đạt AA ở cả hai theme. Tự tính: `--muted` trên `--bg` ~5.1:1 (sáng) / ~6.5:1 (tối); accent trên accent-soft ~4.6:1.
- **Topbar:** một hàng dính đúng D28 ở 390px; ở 900px đủ chỗ cho 5 tab và ô tìm.
- **Sidebar (D90):** ✓ kèm chữ ẩn, `aria-current`, thanh tiến độ, lọc bỏ dấu, giữ trạng thái mở và cuộn; mục đang xem tự cuộn vào khung (`i-drawer-390`).
- **Focus:** vòng `:focus-visible` rõ ở cả hai theme (`k-tab155-1300-dark`).
- **Tooltip:** có viền ở theme tối, tự lật trên/dưới, không tràn mép ở 390px (`h-tip-390`).
- **`[n]` và "Nguồn tham khảo":** gọn, có `aria-label` "Nguồn n: domain"; danh sách 2 cột ở desktop, 1 cột ở mobile.
- **Khối code D13:** thụt lề thật, số chú thích bằng `::after` không bị copy theo, danh sách chú thích dễ đọc.
- **Không có lỗi JS** trên 15 route × 3 bề rộng × 2 theme (ngoài #12). `document.title` đúng theo từng trang.

## Đối chiếu review cũ

### `docs/proposals/ux-review.md`

| Mục | Trạng thái hiện tại |
|---|---|
| 1–3 (tương phản, `--on-accent`, `--border-strong`) | Đã xử lý, giữ nguyên |
| 4 (topbar 861–1200) | Đã xử lý: ở 900px vừa một hàng |
| 5 (topbar mobile) | Thay bằng D28 (một hàng dính), đã xử lý |
| 6 (ARIA topbar) | Đã xử lý: có `aria-label`, `aria-current` |
| 7 (drawer: Tab, Esc, `aria-expanded`) | Đã xử lý. **Còn thiếu nút đóng trong drawer** (#16) |
| 8 (`:focus-visible`) | Đã xử lý |
| 9 (giữ vị trí khi đánh dấu) | Đã xử lý (`keepPlace`). **Mới:** focus mất khi đổi trang (#3) |
| 10 (sim a11y) | Đã xử lý (`aria-live`, `aria-label`, `aria-pressed`) |
| 11–14 | Đã xử lý |
| 15 (tooltip tối, Esc) | Đã xử lý. **Còn:** thiếu `role="tooltip"` / `aria-describedby` (#4) |
| 16 (dòng dài, cỡ chữ) | Đã xử lý (D41 → D220: 18px, 68ch) |
| **17 (sim/sơ đồ 375px cuộn ngang, chữ 8–9px)** | **Còn tồn**, nâng lên P1 cho sim (#1). Ảnh tĩnh vẫn chấp nhận được |
| 18–21 | Đã xử lý |

**Mục "Gửi Product":**

| Mục | Trạng thái hiện tại |
|---|---|
| Back khi gõ tìm kiếm | Đã xử lý (`location.replace`) |
| **Mỗi từ viết tắt là một điểm dừng Tab** | **Còn tồn**: 31 điểm dừng ở `#/t/caching` (#4) |
| Tab "Kiến thức" chuyển hướng | Đã dùng `location.replace` |
| Sidebar trang Mô phỏng/Thuật ngữ | Đã gập theo A7 |
| Nút đánh dấu chỉ ở cuối trang | Còn như cũ. Chấp nhận theo A4, không ghi thành lỗi |
| Topbar mobile | Đã xử lý (D28) |
| Trang chủ mobile | Đã xử lý (A6): thẻ Tiếp tục lên đầu |
| Trùng 9 bài giữa GĐ4 cũ và GĐ5 | Đã hết sau khi gộp giai đoạn (GĐ6 "Ghép pattern & luyện đề") |
| Khối "Hết giai đoạn" rơi vào topic Đào sâu | Đã xử lý (`nextCard` dùng `req`, D29) |

**Mục "Chưa kiểm tra được":** bảng rộng ở 375px nay đã kiểm (#6). Trình đọc màn hình thật và thiết bị cảm ứng thật vẫn chưa kiểm.

### `docs/proposals/ux-sidebar.md`

| Vấn đề | Trạng thái hiện tại |
|---|---|
| 1 Tiêu đề in hoa khó đọc | Đã xử lý (13px chữ thường) |
| 2 Phân cấp yếu | Đã xử lý (thụt lề, đường dẫn hướng) |
| 3 Tiến độ chỉ là số | Đã có thanh. Thanh 0% gần vô hình (#21) |
| 4 Trạng thái chỉ bằng màu | Đã xử lý (✓ kèm `sr-only`) |
| 5 Mất trạng thái khi đổi trang | Đã xử lý (`sb.open`, `sb.filter`, `sb.scroll`). **Mới:** mất focus (#3) |
| 6 Không lọc được | Đã xử lý (bỏ dấu, live region, Esc) |
| Tiến độ sidebar khớp trang chủ | **Lệch** ở giai đoạn có bài luyện (#15) |

## Thứ tự sửa đề xuất

1. **#1 + #2 Sim mobile:** SVG co theo khung kèm nhãn to hơn, cuộn tới node đang sáng; nút điều khiển lên trên hoặc dính đáy. Một commit trong `engine/diagrams.js` + `styles.css`.
2. **#3 Skip link + trả focus khi đổi route** (`index.html`, `route()`).
3. **#4 Abbr:** chỉ lần đầu focus được, kèm `role="tooltip"` + `aria-describedby` (`glossify`, `showTip`).
4. **#5 Tìm kiếm bỏ dấu** (`viewSearch` dùng `fold`), làm cùng **#12** (`URIError`) và **#13** (ô tìm giữ chữ).
5. **#6 Bảng mobile** (`td { min-width: 7.5em }` ở ≤480px).
6. **#7 Bố cục 861–1000px** (sidebar co giãn, `.story` auto-fit, `.diagram img` min-width).
7. **#8 `aria-pressed`** cho nút ở trang bài luyện. Một dòng.
8. **#10 + #11** Viền rò và khoảng cách trong sim stack/arch. CSS thuần.
9. **#15–#18** Tiến độ sidebar, nút đóng drawer, ô nhập 16px trên mobile, khối code (bóng mép, "Sao chép", `aria-live`).
10. **#9, #14, #19–#23** Đánh bóng: ảnh trong dark mode, xếp hạng tìm kiếm, favicon, khung chờ khi tải, dọn code chết, sửa `CLAUDE.md`.
