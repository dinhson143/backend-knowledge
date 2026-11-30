# Viết gọn: luật cho nội dung (nhánh slim/direct-voice)

Mục tiêu: người học nắm ý chính trong 30 giây, đọc lâu không mệt. Văn phong theo `~/.claude/skills/direct-voice/SKILL.md`: câu đầu là ý chính, câu chủ động, không từ đệm ("việc", "sự", "một cách", "nhằm"), không dạo đầu.

Mẫu chuẩn: `content/topics/sd/caching.js` trên nhánh này. Bản cũ để so: `git show main:content/topics/sd/caching.js`.

## Nguyên tắc (D590): đủ nghĩa trước, gọn sau

Gọn là cách viết, không phải mục tiêu đếm từ. Người học phải hiểu ô mà không đoán. Ngưỡng dưới đây là **trần cảnh báo**, không phải chỉ tiêu: ô 6 từ đã đủ nghĩa thì giữ, ô cần 18 từ để nói đủ thì viết 18.

1. **Một ý một câu, câu đủ chủ vị.** Ô bảng, ý, `why` đều là câu hoàn chỉnh (hoặc cụm danh từ tự đọc hiểu được như tên khái niệm). Không để mảnh câu như "Giống tên bảng", "Tệ hơn 1 node".
2. **Giữ điều kiện, con số, vế "vì sao/khi nào".** Cắt chữ đệm trước; không cắt điều kiện làm câu đúng ("chỉ với `acks=all`", "từ 3.3", "khi đa số replica lưu").
3. **Thuật ngữ lần đầu trong topic có giải nghĩa ngắn** ngay tại ô hoặc ý đầu tiên dùng nó.
4. **Không tách một mạch lập luận thành nhiều ý vụn.** Nếu hai ý nối bằng "nên/vì/nhưng", viết chung một ý.
5. **Giữ giới hạn số lượng** (số ý/topic, tips, cards): chặn nội dung phình, không chặn độ đầy đủ của từng ý.

## Giới hạn theo trường (cảnh báo, trừ mục có ghi "lỗi")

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
| Problem `hldWhy` | ≤ 4 câu |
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
