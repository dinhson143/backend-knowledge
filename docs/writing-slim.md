# Viết gọn: luật cho nội dung (nhánh slim/direct-voice)

Mục tiêu: người học nắm ý chính trong 30 giây, đọc lâu không mệt. Văn phong theo `~/.claude/skills/direct-voice/SKILL.md`: câu đầu là ý chính, câu chủ động, không từ đệm ("việc", "sự", "một cách", "nhằm"), không dạo đầu.

Nguyên tắc: đủ nghĩa trước, gọn sau; khi nghi ngờ, so với bản trước lượt slim bằng `git log -p -- <file>`.

## Nguyên tắc (D590): đủ nghĩa trước, gọn sau

Gọn là cách viết, không phải mục tiêu đếm từ. Người học phải hiểu ô mà không đoán. Ngưỡng dưới đây là **trần cảnh báo**, không phải chỉ tiêu: ô 6 từ đã đủ nghĩa thì giữ, ô cần 18 từ để nói đủ thì viết 18.

1. **Một ý một câu, câu đủ chủ vị.** Ô bảng, ý, `why` đều là câu hoàn chỉnh (hoặc cụm danh từ tự đọc hiểu được như tên khái niệm). Không để mảnh câu như "Giống tên bảng", "Tệ hơn 1 node".
2. **Giữ điều kiện, con số, vế "vì sao/khi nào".** Cắt chữ đệm trước; không cắt điều kiện làm câu đúng ("chỉ với `acks=all`", "từ 3.3", "khi đa số replica lưu").
3. **Thuật ngữ lần đầu trong topic có giải nghĩa ngắn** ngay tại ô hoặc ý đầu tiên dùng nó.
4. **Không tách một mạch lập luận thành nhiều ý vụn.** Nếu hai ý nối bằng "nên/vì/nhưng", viết chung một ý.
5. **Giữ giới hạn số lượng** (số ý/topic, tips, cards): chặn nội dung phình, không chặn độ đầy đủ của từng ý.

## Dòng chính cho catch-up, chi tiết ở "Vì sao" (D660)

Site phục vụ **ôn tập nhanh**. Dòng chính (tiêu đề node, thân ý, ô bảng, tldr, tip, card) phải **cô lập** và **cô đọng**; mọi chi tiết thuộc "Vì sao". Phần này ghi đè D590 ở chỗ trần độ dài dòng chính (không nới) và ghi đè phần "chi tiết hơn" của D612: chi tiết nằm ở "Vì sao", không ở dòng chính. Báo cáo và công thức đầy đủ: `docs/proposals/content-review-4.md`.

1. **Cô lập**: đọc một mình vẫn đủ chủ–vị và điều kiện chính. Không "như trên", "bảng dưới", "mục kế"; không mảnh câu ("Giống tên bảng"). Giữ D590 (đủ nghĩa trước).
2. **Cô đọng**: một ý một câu, câu đầu là kết luận hoặc định nghĩa, động từ rõ, tối đa một cụm đậm cho ý chính.
3. **Dòng chính chứa**: kết luận/định nghĩa, tên tham số hay điều kiện quyết định nghĩa ("chỉ với `acks=all`"). **Không chứa**: lý do ("vì", "nên"), cơ chế, ví dụ, ngoại lệ, số liệu phụ, URL nguồn dài.
4. **"Vì sao" viết theo thứ tự**: cơ chế, điều kiện, hệ quả hoặc ngoại lệ, số liệu. Không nhắc lại nguyên văn dòng chính. Bỏ `why` nếu không có gì để thêm.

Trần dòng chính (cảnh báo "catch-up", thay các trần từ của D590 cho dòng chính): tiêu đề node ≤ 6 từ; thân ý ≤ 22 từ (ý không tiêu đề ≤ 25); ô bảng ≤ 15 từ; `tldr.t` ≤ 35 từ; tip ≤ 24 từ; `intro` ≤ 30 từ; đáp án card ≤ 30 từ; `story.*` ≤ 25 từ. Cảnh báo "tự đủ nghĩa": thân dưới 3 từ, hoặc dòng chính trỏ sang mục/ô khác. Cảnh báo "Vì sao mỏng": dòng chính ≥ 15 từ mà `why` < 10 từ.

Trần của "Vì sao" riêng và lỏng hơn: ≤ 5 câu, mỗi câu ≤ 35 từ.

## Giới hạn theo trường (cảnh báo, trừ mục có ghi "lỗi")

Các trần từ của dòng chính trong bảng này (tldr 45, ý 40, ô 20, card 40, story 30) đã được thay bằng trần catch-up ở trên; `why` theo D660 là ≤ 5 câu, 35 từ mỗi câu.

| Trường | Trần |
|---|---|
| `tldr.t` | ≤ 45 từ, ≤ 3 câu |
| `tldr.why`, `why` của bảng/ý | ≤ 3 câu, mỗi câu ≤ 30 từ. Bỏ `why` nếu lý do hiển nhiên |
| `story.problem/idea/tradeoff` | 1 câu mỗi trường, ≤ 30 từ |
| Ô bảng | ≤ 20 từ, ≤ 2 câu. Ô 1–3 từ ở cột mô tả (không phải mã, số, có/không) bị cảnh báo "ô cụt" |
| `points` | ≤ 7 ý (lỗi); `t` ≤ 40 từ, ≤ 2 câu |
| `sections` | giữ khung, áp cùng trần cho phần chữ |
| `tips` | ≤ 2 (lỗi), mỗi cái ≤ 2 câu |
| `cards` | ≤ 3 (lỗi); câu hỏi 1 dòng, đáp án ≤ 40 từ |
| `diagrams[].caption` | 1 câu |
| Problem `nfr`, `deep.why.bad/good/great` | ≤ 3 câu mỗi mục (`nfr` ≤ 2 câu cho phần `t`) |
| Problem `hldWhy` | chuỗi ≤ 4 câu, hoặc mảng ≤ 5 ý, mỗi ý 1 câu (hiện thành danh sách, D820) |
| Sim `context`, `detail` | ≤ 3 câu |
| Sim `scenario`, `note`, `lesson` | 1 câu |
| Cụm đậm | ≤ 3 mỗi ý hoặc tldr |

Trước D590 các trần là ô 8, ý 25, tldr 30, why 2 câu/25 từ; xem `docs/proposals/product-review-3.md` vì sao đổi.

## Ký tự
- Không emoji, không ★ ✓ ✗ ⚠ ✔ trong văn bản (trạng thái node trong sim được giữ).
- `→` chỉ cho luồng thật, tối đa 1 chuỗi mỗi câu. Không `「」`, không chuỗi “A · B · C”.
- Dấu gạch dài `—` tối đa 1 lần mỗi câu; ưu tiên dấu chấm hoặc dấu hai chấm.
- `**bold**` chỉ cho từ khoá quyết định, tối đa 3 chỗ mỗi ý.

## Không được đổi
- `id`, `track`, `section`, `title`, `goal`, `needs`, `topics`, `diagrams[].src`, `source`, `nodes`, `msgs`, khung `steps`/`variants` (số lượng và thứ tự bước của sim giữ nguyên vì engine dựa vào index).
- Tiền tố `"+ "` / `"! "` của ý được giữ lại.
- Khối code (`code`) giữ nguyên; chỉ được rút chú thích dòng.
- Không thêm sự thật mới (khi khôi phục: lấy lại từ bản trước slim hoặc nguồn chính thức, không bịa). Con số giữ đúng. Ý còn giữ mà có URL nguồn thì giữ URL.

## Kiểm tra
`node scripts/check.mjs` phải sạch sau mỗi lượt sửa.
