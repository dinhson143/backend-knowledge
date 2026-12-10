// Kiểm link ngoài trong content/: mở từng URL (GET, theo redirect) và báo link chết. Chạy tay, không chạy trong CI
// (cần mạng, phụ thuộc site ngoài). Chạy: node scripts/links.mjs [--json out.json]
// Chết: 404, 410, không phân giải được tên miền. Không chắc: 401/403/429/5xx, timeout (site chặn bot hoặc lỗi tạm) — mở tay mới biết.
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const walk = (d) => readdirSync(d).flatMap((f) => { const p = join(d, f); return statSync(p).isDirectory() ? walk(p) : [p]; });
const files = walk("content").filter((f) => /\.(js|svg)$/.test(f));
const where = new Map();
for (const f of files) readFileSync(f, "utf8").split(/\r?\n/).forEach((l, i) => {
  // Cùng regex với app.js (CITE_URL): host phải có dấu chấm, ngoặc cân bằng được giữ trong URL. Bỏ đoạn trong `code` (URL ví dụ).
  const text = l.replace(/`[^`]*`/g, " ");
  for (const m of text.matchAll(/https?:\/\/[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?(?:[^\s()<>"'`\\]|\([^\s()]*\))*/gi)) {
    const u = m[0].replace(/[.,;:]+$/, "");
    if (/^https?:\/\/(127\.|10\.|169\.254\.|192\.168\.|localhost|([^/]*\.)?example\.(com|org|net)|[^/]*\.(example|invalid|internal|local|test)\b)/i.test(u) || u.includes("${")) continue;
    if (!where.has(u)) where.set(u, []);
    where.get(u).push(`${f.replace(/\\/g, "/")}:${i + 1}`);
  }
});
const urls = [...where.keys()];
console.log(`${urls.length} URL trong ${files.length} file`);

const check = async (u) => {
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const r = await fetch(u.split("#")[0], { redirect: "follow", signal: AbortSignal.timeout(20000), headers: { "user-agent": "Mozilla/5.0 (link check)", accept: "text/html,*/*" } });
      r.body?.cancel().catch(() => {});
      if (r.status === 429 || r.status >= 500) { await new Promise((ok) => setTimeout(ok, 2000)); if (attempt === 0) continue; }
      return { u, status: r.status };
    } catch (e) {
      const code = e.cause?.code || e.name;
      if (code === "ENOTFOUND") return { u, status: "ENOTFOUND" };
      if (attempt === 1) return { u, status: code };
    }
  }
};
const out = []; let next = 0;
await Promise.all(Array.from({ length: 16 }, async () => { while (next < urls.length) { const u = urls[next++]; out.push(await check(u)); } }));

const dead = out.filter((x) => x.status === 404 || x.status === 410 || x.status === "ENOTFOUND");
const unsure = out.filter((x) => !dead.includes(x) && !(typeof x.status === "number" && x.status < 400));
for (const x of dead) console.log(`CHẾT ${x.status} ${x.u}\n    ${where.get(x.u).join(", ")}`);
console.log(`\n${out.length} URL: ${dead.length} chết, ${unsure.length} không chắc (401/403/429/5xx/timeout)`);
const i = process.argv.indexOf("--json");
if (i > 0) writeFileSync(process.argv[i + 1], JSON.stringify({ dead: dead.map((x) => ({ ...x, at: where.get(x.u) })), unsure: unsure.map((x) => ({ ...x, at: where.get(x.u) })) }, null, 1));
process.exit(dead.length ? 1 : 0);
