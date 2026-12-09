// Liệt kê topic trong lộ trình chưa có sơ đồ (diagrams) và chưa có sim nào trỏ tới. Chạy: node scripts/visual-gaps.mjs .
import { readFileSync } from "node:fs";
import vm from "node:vm";
import { NONE } from "./visual-none.mjs";
const root = process.argv[2] || ".";
const read = (f) => readFileSync(root + "/" + f, "utf8");
const ctx = vm.createContext({}); ctx.window = ctx; const queue = [];
ctx.document = { createElement: () => ({}), head: { appendChild: (s) => queue.push(s.src) } };
const load = (f) => { if (f === "app.js") return; vm.runInContext(read(f), ctx, { filename: f }); };
for (const m of read("index.html").matchAll(/<script src="([^"]+)"/g)) load(m[1]);
while (queue.length) load(queue.shift());
const BK = ctx.BK;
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
