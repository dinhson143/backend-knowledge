# Nghiên cứu UI: package mã nguồn mở dùng được không cần build

Ngày: 2026-11-30. Nhánh `research/ui`. Chỉ nghiên cứu, không đổi `app.js`, `styles.css`, nội dung.
Số liệu lấy lúc nghiên cứu từ: GitHub API (`api.github.com/repos/<owner>/<repo>` và `/releases/latest`: sao, giấy phép, ngày push, release cuối, cờ archived), npm registry (`registry.npmjs.org/<pkg>/latest`: phiên bản), jsDelivr (tải đúng file rồi gzip -9 để đo KB nén), trang giấy phép chính thức, và dữ liệu Baseline của gói `web-features` 3.48.0 (https://cdn.jsdelivr.net/npm/web-features/data.json, do W3C WebDX CG duy trì; MDN hiển thị cùng dữ liệu). Ô ghi "?" nghĩa là chưa đo/chưa đọc được từ nguồn chính thức.

## 1. Kết luận ngắn

- Dự án đã có hệ token riêng (D597, D613), chủ đề sáng/tối, flow rail, thẻ, bảng, `<details>` (9 chỗ trong `app.js`). Không có thư viện nào thay được những thứ đó mà không phải viết lại CSS: các framework "classless" (Pico, Simple, Water, Sakura) áp style lên thẻ HTML trần và sẽ đụng `styles.css` 63 KB hiện có.
- Hai ứng viên đáng tin nhất đều đã "đóng băng" hoặc thay chủ: **Pico CSS đã archived** (v2.1.1 là bản cuối, https://github.com/picocss/pico) và **Shoelace đã sunset, archived 2026-05-14**, người kế nhiệm là Web Awesome (https://github.com/shoelace-style/shoelace). Chọn chúng là mua nợ bảo trì.
- Khuyến nghị: **hướng (a)**, giữ vanilla và mượn ý tưởng/token, cộng **một việc vendor nhỏ nhất**: bộ icon SVG tự host (chọn ~20 icon từ Lucide, ISC) thay ký tự Unicode làm nút. Không thêm framework CSS.

## 2. Bảng khảo sát (21 mục)

Cột "file://": chạy khi mở `index.html` trực tiếp, không build, không CDN lúc chạy (vendor file vào repo). Cột "nén" là gzip -9 của file đo được.

| Package | Giấy phép | Nén (KB) | file:// | Tối | Bảo trì (release cuối / sao) | Ghi chú |
|---|---|---|---|---|---|---|
| Pico CSS 2.1.1 | MIT | 11,3 (pico.min.css) | Có | Có (`color-scheme`) | v2.1.1 2025-03-15 / 16,8k, **archived** | Classless, đụng toàn bộ thẻ. Loại. |
| Open Props 1.7.23 | MIT | 7,5 (open-props.min.css) | Có | Có (file `*.dark` riêng) | repo push 2026-10-11; release GitHub cuối v1.6.0 2023-09 (npm đã 1.7.23) / 5,6k | Chỉ biến CSS. Mượn giá trị, không cần nạp. |
| Water.css 2 | MIT | 3,5 | Có | Có (chưa kiểm) | push cuối 2024-02-11 / 8,7k, không release GitHub | Classless, lâu không đổi. Loại. |
| Simple.css 2.3.7 | MIT | 2,7 | Có | Có | 2025-05-29 / 5,0k | Classless, gọn. Dùng cho trang mới, không hợp trang đã có CSS riêng. |
| Sakura 1.5.1 | MIT | 1,3 | Có | Có (bản `-dark`) | 2025-06-24 / 4,4k | Chỉ typography cơ bản, không có component. |
| Radix Colors 3.0.0 | MIT | 0,35 mỗi thang (vd `blue.css`) | Có (CSS thuần) | Có (`*-dark.css`) | repo push 2025-12-17 / 1,8k | 12 bước có nghĩa, xem mục 4. Mượn cấu trúc. |
| Modern Normalize 3.0.1 | MIT | 1,3 | Có | n/a | v3.0.1 2024-09-05 / 7,4k | Reset. `styles.css` đã có reset riêng; bỏ qua. |
| Utopia (utopia.fyi) | trang không ghi giấy phép | 0 (sinh `clamp()` rồi dán) | Có | n/a | Clearleft hỗ trợ | Công cụ sinh biến `--step-*`, không phải package. https://utopia.fyi/type/ |
| Every Layout | ? (bản sách thương mại, repo không đọc được) | ? | n/a | n/a | ? | Chỉ lấy ý tưởng (Stack, Sidebar). Không vendor. |
| Shoelace 2.20.1 | MIT | autoloader 0,7 + từng component (không đo) | Khó: ES module + autoload qua `import()`; `file://` chặn module cùng nguồn trên Chrome | Có | **archived 2026-05-14**, sunset / 13,8k | Loại. |
| Web Awesome 3.15.0 (npm `@awesome.me/webawesome`) | MIT (bản free); có bản Pro trả phí | ? | Khó (web components dạng ES module) | Có | repo 1,4k sao theo trang README; npm 3.15.0 | Kế nhiệm Shoelace, nặng cho site tĩnh 1 trang. Loại. https://github.com/shoelace-style/webawesome |
| Material Web 2.5.0 | Apache-2.0 | ? (cần bundler vì import bare specifier) | Không (thiết kế để bundle) | Có | 2026-07-15 / 11,5k | Loại, cần build. |
| GitHub Primer CSS 22.3.3 | MIT | primer.css 153,6 (1,06 MB thô); `primitives.css` (chỉ token) 1,7 | Có | Có | v22.3.0 2026-06-17 / 13,1k | Cả bản đầy đủ quá nặng. Chỉ `primitives.css` là hợp nếu muốn token. |
| USWDS 3.14.0 | Hỗn hợp: CC0 phần lớn, Apache-2.0 (icon Material, Roboto Mono), OFL (font) | 59 (uswds.min.css 515 KB thô) | Có | Không có chủ đề tối chính thức | v3.14.0 2026-08-18 / 7,3k | Nặng, phong cách chính phủ Mỹ. Loại. Giấy phép: https://github.com/uswds/uswds/blob/develop/LICENSE.md |
| GOV.UK Frontend 6.6.0 | MIT | 15,7 CSS | Có (JS thêm nếu dùng accordion/tab) | Không (chỉ chủ đề sáng) | v6.6.0 2026-10-15 / 1,5k | A11y rất tốt, nhưng mất chủ đề tối; kiểu thị giác riêng. Dùng làm tài liệu tham khảo a11y, không vendor. |
| Carbon (IBM) 11.121.0 | Apache-2.0 | ? | Không dễ (Sass/React chính, web components cần bundle) | Có (4 chủ đề) | 2026-11-18 / 9,7k | Loại, cần build. |
| Bootstrap 5.3.9 | MIT | CSS 30,1 + JS bundle 23,2 | Có | Có (`data-bs-theme`) | 2026-11-11 / 175k | Chạy được nhưng class `.row`, `.card`, `.accordion`... trùng tên với `styles.css`; tăng ~54 KB. Loại. |
| daisyUI 5.8.3 | MIT | 65,4 (`daisyui.css` 1,18 MB thô) | Cần Tailwind để cắt gọt | Có | 2026-11-26 / 43k | Dựa Tailwind. Loại. |
| Tailwind Play CDN | MIT | ~ (JIT chạy trên trình duyệt) | Cần CDN lúc chạy | Có | n/a | **Không phù hợp**: nạp script từ CDN lúc chạy (vi phạm ràng buộc); chưa đọc trang chính thức để xác nhận khuyến cáo production. https://tailwindcss.com/docs/installation/play-cdn |
| Oat (knadh) 1.1.0 | MIT | ~10 tổng CSS+JS (theo README) | Có (không framework, không build) | ? README không nhắc | v1.1.0 2026-11-01 / 5,7k | Mới, ít người dùng, nhiều component thẻ ngữ nghĩa + vài web component. Theo dõi, chưa dùng. https://github.com/knadh/oat |
| Lucide 1.84.0 (`lucide-static`) | ISC + MIT cho icon gốc Feather (giữ thông báo bản quyền) | `sprite.svg` 101,7 cho toàn bộ ~1700 icon | Có (`<svg><use href="icons.svg#x">` cùng nguồn qua `file://` thường bị chặn trên Chrome; nên inline SVG) | Dùng `currentColor` | 2026-11-29 / 26k | Chọn lọc 20 icon: ~5 KB. https://lucide.dev/license |
| Tabler Icons 3.54.0 | MIT | sprite 252 (2,0 MB thô) | như trên | `currentColor` | 2026-11-29 / 22,9k | Cùng cách dùng, bộ lớn hơn. Dự phòng. |
| Phosphor core 2.0.8 | MIT | ? | như trên | `currentColor` | v2.0.8 2024-02-01 (repo push 2026-01) / 413 sao ở `core` | Release lâu, ít cập nhật. |
| Heroicons 2.2.0 | MIT | ? | như trên | `currentColor` | v2.2.0 2024-11-18 / 23,9k | Bộ nhỏ (~300), ổn định, ít đổi. |

Lưu ý quan trọng cho mọi `<use href="file.svg#id">`: trên `file://`, Chrome coi mỗi file là nguồn riêng nên SVG ngoài thường không nạp. Cách chắc chắn là nhúng sprite vào `index.html` (hoặc một `<svg hidden>` do `content/manifest.js` chèn) rồi `<use href="#i-check">`. (Đây là hành vi trình duyệt mình biết; chưa tìm trang chính thức để trích, cần thử trên máy trước khi chốt.)

## 3. HTML/CSS native nên dùng thay JS hay thư viện

Baseline lấy từ `web-features` 3.48.0. "Widely" = Baseline high (đã ≥ 30 tháng trên mọi trình duyệt chính); "Newly" = Baseline low (mọi trình duyệt chính đã có, chưa đủ 30 tháng).

| Kỹ thuật | Baseline | Bản tối thiểu (Chrome / Firefox / Safari) | Hợp dự án này? |
|---|---|---|---|
| Container queries | Widely (từ 2023-02) | 105 / 110 / 16 | Có. Thẻ so sánh, rail trong cột hẹp: đổi bố cục theo bề rộng ô thay vì theo màn hình, bớt `@media` 640px. |
| `:has()` | Widely (từ 2023-12) | 105 / 121 / 15.4 | Có. Tô hàng bảng/thẻ khi chứa checkbox đã tích, bỏ class JS gắn tay. |
| `@layer` | Widely (2022-03) | 99 / 97 / 15.4 | Có, giá trị cao nhất: bọc `reset, tokens, base, components, utilities` để giảm `!important` và tranh chấp thứ tự, kể cả khi sau này vendor icon CSS. |
| CSS nesting | Widely (2023-12) | 120 / 117 / 17.2 | Có thể. `styles.css` 848 dòng; nesting giảm lặp tiền tố `.panel .x`. Không bắt buộc. |
| `color-mix()` | Widely (2023-05) | 111 / 113 / 16.2 | Có. Sinh `--accent-soft`, trạng thái hover từ một màu gốc, đỡ khai báo cặp sáng/tối bằng tay. |
| `light-dark()` | Widely (2024-05) | 123 / 120 / 17.5 | Có. Rút 3 khối biến sáng/tối (dòng 52, 57 và `@media`) về một khai báo `--bg: light-dark(#f7f7f5, #141414)`; vẫn cần `color-scheme` theo `data-theme`. |
| `text-wrap: balance` | Widely (2024-05) | 114 / 121 / 17.5 | Có cho tiêu đề. |
| `text-wrap: pretty` | **Chưa Baseline** (Firefox chưa hỗ trợ; Chrome 117, Safari 26) | 117 / không / 26 | Đã dùng 1 chỗ trong `styles.css`; an toàn vì chỉ là gợi ý, trình duyệt không hỗ trợ thì bỏ qua. |
| `<details name>` (accordion độc quyền) | Newly (2024-09) | 120 / 130 / 17.2 | Có. Chỉ mở một mục: bỏ JS đóng các mục khác nếu `app.js` đang có. |
| Popover API (`popover`) | Newly (2025-01) | 116 / 125 / 17 (iOS 18.3) | Có, cho tooltip thuật ngữ (glossary): bấm/tab hiện được, Esc đóng, không cần thư viện. Hover thuần vẫn cần JS nhỏ hoặc `interestfor` (chưa có dữ liệu Baseline). |
| `<dialog>` | Widely (2022-03) | 37 / 98 / 15.4 | Có cho drawer sidebar mobile/hộp tìm kiếm: focus trap và Esc có sẵn. |
| `field-sizing: content` | Newly (2026-06) | 123 / 152 / 26.2 | Chưa cần: dự án không có textarea tự co. |
| View Transitions (cùng tài liệu) | Newly (2025-10) | 111 / 144 / 18 | Có thể: chuyển trang giữa các route `#/t/<id>` bằng `document.startViewTransition`. Thêm `prefers-reduced-motion`. Ưu tiên thấp. |
| Cross-document view transitions | Chưa Baseline (Firefox không) | 126 / không / 18.2 | Không dùng (SPA hash). |
| Anchor positioning | Chưa Baseline | 157 / không / 27 | Chưa. Tooltip định vị bằng JS nhỏ hoặc `popover` căn giữa. |
| Subgrid | Widely (2023-09) | 117 / 71 / 16 | Có thể cho căn hàng thẻ so sánh. |
| `scrollbar-color` | Newly (2025-12) | 121 / 64 / 26.2 | Có, tuỳ chọn, đồng bộ thanh cuộn với chủ đề tối. |

Nguồn từng dòng: cùng tệp dữ liệu `web-features` (khoá `container-queries`, `has`, `cascade-layers`, `color-mix`, `light-dark`, `text-wrap-pretty`, `text-wrap-balance`, `details-name`, `popover`, `dialog`, `field-sizing`, `view-transitions`, `cross-document-view-transitions`, `anchor-positioning`, `subgrid`, `scrollbar-color`, `nesting`).

## 4. Hướng (a): giữ vanilla, mượn token và ý tưởng

Cái đáng mượn từ nguồn đã đọc:

- **Radix Colors**: quy ước 12 bước có nghĩa (https://www.radix-ui.com/colors/docs/palette-composition/understanding-the-scale): 1 nền app, 2 nền nhẹ (thẻ, code, sidebar), 3-5 nền thành phần (thường/hover/đang chọn), 6-8 viền (nhẹ/tương tác/focus), 9-10 nền đặc, 11 chữ nhạt, 12 chữ đậm. Radix đảm bảo bước 11 đạt APCA Lc 60 và bước 12 Lc 90 trên bước 2 cùng thang, nhưng trang không cam kết WCAG, nên **vẫn phải đo lại tương phản WCAG** bằng `check` riêng.
- **Open Props**: tên và nhịp của thang cỡ chữ/khoảng cách/bóng đổ (`--size-*`, `--font-size-*`, `--shadow-*`).
- **Utopia**: một thang chữ lỏng bằng `clamp()` thay vì hai cỡ (desktop 18px, mobile 17px).

Đề xuất token (giữ tên cũ trong `styles.css`, chỉ thêm tên mới; cặp sáng/tối là giá trị đang có):

| Token | Sáng | Tối | Dùng cho | Ghi chú |
|---|---|---|---|---|
| `--bg` | `#f7f7f5` | `#141414` | nền app | giữ (≈ Radix 1) |
| `--surface` | `#ffffff` | `#1c1c1c` | thẻ, panel | giữ (≈ 2) |
| `--surface-2` | `#f0efeb` | `#262626` | code, ô phụ | giữ (≈ 3) |
| `--border` | `#e3e1db` | `#2f2f2d` | viền trang trí | giữ (≈ 6) |
| `--border-strong` | `#8d8b85` | `#6e6d68` | viền ô nhập (≥ 3:1) | giữ (≈ 7-8) |
| `--accent` | `#2d62e0` | `#7aa2ff` | liên kết, bước | giữ (≈ 9) |
| `--accent-soft` | `#e6edfc` | `#1e2a45` | nền chọn | đề xuất sinh bằng `color-mix(in oklab, var(--accent) 12%, var(--surface))` |
| `--text` / `--text-2` / `--muted` | `#24231f` / `#4a4944` / `#6b6a66` | `#ececea` / `#c9c8c3` / `#9b9a95` | chữ chính / phụ / nhãn | giữ (≈ 12 / 11 / nhãn) |
| `--added`, `--fix`, `--err` | `#0f7a55`, `#9a4708`, `#b02e2e` | `#5fd3a3`, `#f2b25c`, `#ff7b7b` | trạng thái | giữ; các `*-soft` cũng sinh bằng `color-mix` |

Type scale đề xuất (hiện đang rải 11,5 / 13 / 15 / 16 / 17 / 18 px bằng số cứng): đặt biến theo tỷ lệ ~1,125 (tăng nhỏ vì đây là site đọc dài).

| Token | Giá trị | Dùng cho |
|---|---|---|
| `--step--1` | 13px | nhãn, chú thích (sàn: không nhỏ hơn 13px) |
| `--step-0` | 15px | chữ phụ, bảng, sidebar |
| `--step-1` | 16px | ô bảng, "Vì sao" |
| `--step-2` | 18px | thân bài (D220) |
| `--step-3` | 20px | tiêu đề mục h3 |
| `--step-4` | 24px | h2 |
| `--step-5` | 30px | h1 |

Spacing (hiện padding rải tự do): bậc 4px `--sp-1: 4px, --sp-2: 8px, --sp-3: 12px, --sp-4: 16px, --sp-5: 24px, --sp-6: 32px, --sp-7: 48px`; bán kính `--radius: 10px` (giữ), nhỏ 6px, tròn 999px. Các giá trị này là đề xuất của báo cáo, không phải số lấy từ thư viện; kiểm bằng `styles.css` trước khi thay hàng loạt.

Chi phí hướng (a): ước tính 6-10 giờ (token + `@layer` + `light-dark()` + `color-mix` thay khối biến lặp, không đổi giao diện), rủi ro thấp, không thêm KB.

## 5. Hướng (b): vendor 1-2 thư viện nhỏ

| Gợi ý | Việc vendor | Đặt ở | Nạp thế nào | Chi phí ước tính |
|---|---|---|---|---|
| Icon Lucide chọn lọc | Chép SVG của ~20 icon cần (search, menu, sun, moon, check, chevron, copy, external-link...) + `LICENSE` (ISC/MIT, bắt buộc giữ) | `content/svg/icons/` hoặc sprite chèn inline qua `app.js` | `<svg><use href="#i-check"/></svg>` với sprite nhúng trong `index.html` | 3-5 giờ; +5 KB; rủi ro thấp |
| Open Props subset | Không vendor file; chỉ chép vài biến vào token (mục 4) | `styles.css` đầu file | không | 1 giờ |
| Simple.css hoặc Oat | Không khuyến nghị: trùng thẻ/class | | | |

Rủi ro chung: (1) icon qua `file://` (xem lưu ý mục 2), (2) cập nhật thủ công, ghi phiên bản trong `docs/decisions.md`, (3) hai bộ stroke khác nhau trong một trang nếu trộn thư viện icon, chỉ chọn một.

## 6. Hướng (c): chuyển hẳn sang design system

Ứng viên khả dĩ không build: Bootstrap 5.3 (54 KB nén, CSS+JS), GOV.UK Frontend (không có tối), USWDS (59 KB nén, không có tối chính thức). Các lựa chọn còn lại cần build (Material Web, Carbon, daisyUI) hoặc đã ngừng (Pico, Shoelace). Mất: flow rail (D610), thẻ bảng 640px (D596), token AA tự đo (D597), toàn bộ `styles.css` 848 dòng viết lại; sim SVG phải kiểm lại cỡ chữ (D91). Ước tính 60-100 giờ kèm kiểm thử thủ công 251 topic. Không khuyến nghị.

## 7. So sánh ba hướng

| | (a) mượn token | (b) + icon vendor | (c) design system |
|---|---|---|---|
| Thêm KB nén | 0 | ~5 | 54-60 |
| Giờ ước tính (của báo cáo, chưa đo) | 6-10 | 9-15 | 60-100 |
| Rủi ro xung đột `styles.css` | Không | Thấp | Cao |
| Khoá phụ thuộc | Không | Thấp (SVG) | Cao |
| Giữ chủ đề tối + AA đang có | Có | Có | Phải làm lại |

## 8. Khuyến nghị và việc tiếp theo cho agent UX

Chọn **(a), thêm (b) icon khi thật sự cần thay ký tự nút**. Thứ tự:

1. Bọc `styles.css` trong `@layer reset, tokens, base, components, states;` (không đổi giao diện; so ảnh chụp trước/sau ở 390px và 1280px, sáng/tối).
2. Gom ba khối biến sáng/tối (dòng 52-60, 176-178, 241-243) thành `light-dark()`; giữ `data-theme` bằng `color-scheme: light`/`dark` trên `:root`.
3. Thay `*-soft` bằng `color-mix(in oklab, ...)`; đo lại tương phản AA từng cặp bằng script (thêm kiểm tra vào `scripts/check.mjs` nếu đọc được CSS).
4. Đặt thang cỡ chữ và spacing ở mục 4, thay số cứng dần, mỗi commit một nhóm.
5. Thay JS accordion (nếu có) bằng `<details name>`; tooltip glossary dùng `popover`; drawer sidebar mobile dùng `<dialog>`; giữ `text-wrap: pretty/balance` cho thân bài/tiêu đề.
6. Container queries cho thẻ so sánh (kiểu F của D600) và flow rail.
7. Nếu cần icon: thử nhúng sprite Lucide chọn lọc trên Chrome `file://` trước, ghi giấy phép vào `docs/decisions.md`.

Không làm: Tailwind Play CDN, Bootstrap, framework classless, web components (Shoelace/Web Awesome/Carbon/Material Web).
