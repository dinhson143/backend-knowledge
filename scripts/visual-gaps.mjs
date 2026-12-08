// Liệt kê topic trong lộ trình chưa có sơ đồ (diagrams) và chưa có sim nào trỏ tới. Chạy: node scripts/visual-gaps.mjs .
import { readFileSync } from "node:fs";
import vm from "node:vm";
const root = process.argv[2] || ".";
const read = (f) => readFileSync(root + "/" + f, "utf8");
const ctx = vm.createContext({}); ctx.window = ctx; const queue = [];
ctx.document = { createElement: () => ({}), head: { appendChild: (s) => queue.push(s.src) } };
const load = (f) => { if (f === "app.js") return; vm.runInContext(read(f), ctx, { filename: f }); };
for (const m of read("index.html").matchAll(/<script src="([^"]+)"/g)) load(m[1]);
while (queue.length) load(queue.shift());
const BK = ctx.BK;
// Topic không cần hình (docs/visual-gaps.md): id → lý do. Thêm vào đây thay vì vẽ cho có.
const NONE = {
  "delivery": "Meta phỏng vấn; đã có bảng flow 6 bước",
  "tech-cheatsheet": "Bảng tra, mỗi dòng độc lập",
  "problem-families": "Bảng tra họ đề",
  "deep-dive-tradeoffs": "Cách trình bày; flow sẵn có đủ",
  "sd-interview-rubric": "Rubric bốn trục, đã là bảng",
  "sd-practice-method": "Vòng luyện đề; flow sẵn có đủ",
  "beh-common-questions": "Bảng tra nhóm câu hỏi và tín hiệu",
  "beh-new-grad-stories": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-cross-functional": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-lead-without-title": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-mentoring": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-feedback-growth": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-company-values": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-motivation-questions": "Đã có flow tuyến tính; hình chỉ lặp lại chữ",
  "beh-ai-questions": "Bảng và flow, không có quan hệ cần hình",
  "beh-answer-mistakes": "Hai bảng tra lỗi và cách sửa",
  "beh-recruiter-screen": "Bảng ngắn, hình không giúp",
  "beh-self-intro": "Bảng 3 phần đã có flow và ví dụ",
  "beh-mock-practice": "Bảng lịch luyện đã đủ",
  "beh-english-interview": "Khung câu và từ nối dạng bảng",
  "beh-em-round": "Bảng và flow, hình không thêm gì",
  "beh-hiring-manager": "Bảng so sánh và flow thẳng",
  "beh-online-followup": "Checklist và bảng sự cố",
  "beh-failure-stories": "Flow thẳng, không nhánh",
  "beh-ownership-ambiguity": "Flow thẳng, không nhánh",
  "beh-leaving-gaps": "Khung ba câu và bảng tình huống",
  "beh-pressure-oncall": "Bảng câu hỏi và flow kể chuyện",
  "beh-incident-stories": "Trùng hình incident-response-roles",
  "beh-perseverance": "Trùng hình prod-troubleshooting-loop",
  "code-language-choice": "Bảng tra ngôn ngữ × cấu trúc dữ liệu",
  "lld-problems-list": "Bảng tra 9 bài LLD; bài chính có hình riêng",
};
const simTopics = new Set(); BK.sims.forEach(s => s.topics.forEach(t => simTopics.add(t)));
const byId = Object.fromEntries(BK.topics.map(t => [t.id, t]));
let total=0, none=0, skipped=0; const out=[];
for (const st of ctx.ROADMAP) for (const p of st.parts) for (const id of p.topics) {
  total++; const t = byId[id]; if (!t) continue;
  const d = (t.diagrams||[]).length, s = simTopics.has(id), rel=(t.related||[]).length;
  const flows = (t.sections||[]).filter(x=>x.flow||x.as==="flow").length;
  if (!d && !s && NONE[id]) { skipped++; continue; }
  if (NONE[id]) console.error(`${id}: đã có hình, bỏ khỏi NONE`);
  if (!d && !s) { none++; out.push(`${p.id}\t${t.track}\t${id}\trel=${rel}\tflow=${flows}\t${t.title}`); }
}
console.log("roadmap topics", total, "· không cần hình (NONE)", skipped, "· còn thiếu", none);
if (none) process.exitCode = 1;
console.log(out.join("\n"));
