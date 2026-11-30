# Viết gọn: luật cho nội dung (nhánh slim/direct-voice)

Mục tiêu: người học nắm ý chính trong 30 giây, đọc lâu không mệt. Văn phong theo `~/.claude/skills/direct-voice/SKILL.md`: câu đầu là ý chính, câu chủ động, không từ đệm ("việc", "sự", "một cách", "nhằm"), không dạo đầu.

Mẫu chuẩn: `content/topics/sd/caching.js` trên nhánh này. Bản cũ để so: `git show main:content/topics/sd/caching.js`.

## Giới hạn theo trường

| Trường | Giới hạn |
|---|---|
| `tldr.t` | ≤ 30 từ, tối đa 3 câu |
| `tldr.why`, `why` của bảng/ý | ≤ 2 câu, mỗi câu ≤ 25 từ. Bỏ hẳn `why` nếu lý do hiển nhiên (chuyển ý thành chuỗi) |
| `story.problem/idea/tradeoff` | 1 câu mỗi trường, ≤ 22 từ |
| Ô bảng | ≤ 8 từ. Giữ số cột và số dòng trừ khi dòng trùng ý |
| `points` | ≤ 7 ý; `t` ≤ 25 từ. Gộp ý trùng |
| `sections` (kafka, redis…) | mỗi section giữ khung, áp cùng giới hạn cho phần chữ |
| `tips` | ≤ 2, mỗi cái 1 câu |
| `cards` | ≤ 3; câu hỏi 1 dòng, đáp án ≤ 25 từ |
| `diagrams[].caption` | 1 câu |
| Problem `nfr`, `hldWhy`, `deep.why.bad/good/great` | mỗi mục ≤ 2 câu |
| Sim `context` | ≤ 2 câu: tình huống + cần để ý gì |
| Sim `scenario`, `note` | 1 câu |
| Sim `detail` | ≤ 2 câu, giữ con số quan trọng |
| Sim `lesson` | 1 câu |

## Ký tự
- Không emoji, không ★ ✓ ✗ ⚠ ✔ trong văn bản (trạng thái node trong sim được giữ).
- `→` chỉ cho luồng thật, tối đa 1 chuỗi mỗi câu. Không `「」`, không chuỗi “A · B · C”.
- Dấu gạch dài `—` tối đa 1 lần mỗi câu; ưu tiên dấu chấm hoặc dấu hai chấm.
- `**bold**` chỉ cho từ khoá quyết định, tối đa 2 chỗ mỗi ý.

## Không được đổi
- `id`, `track`, `section`, `title`, `goal`, `needs`, `topics`, `diagrams[].src`, `source`, `nodes`, `msgs`, khung `steps`/`variants` (số lượng và thứ tự bước của sim giữ nguyên vì engine dựa vào index).
- Tiền tố `"+ "` / `"! "` của ý được giữ lại.
- Khối code (`code`) giữ nguyên; chỉ được rút chú thích dòng.
- Không thêm sự thật mới. Chỉ cắt hoặc nói lại. Con số giữ đúng. Ý còn giữ mà có URL nguồn thì giữ URL.

## Kiểm tra
`node scripts/check.mjs` phải sạch sau mỗi lượt sửa.
