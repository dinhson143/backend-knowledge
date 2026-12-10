// Kiểm tra toàn bộ nội dung. Chạy: node scripts/check.mjs  (thoát 1 khi có lỗi)
// Nạp đúng những gì index.html nạp: content/manifest.js rồi các file nó chèn (trừ app.js), trong vm với window = global.
// Luật lấy từ docs/content-system.md §4. Phát hiện loại lỗi mới → thêm một kiểm tra ở đây.
import { readFileSync, readdirSync } from "node:fs";
import vm from "node:vm";
import { NONE } from "./visual-none.mjs";

const root = new URL("..", import.meta.url);
const read = (f) => readFileSync(new URL(f, root), "utf8");

const errors = [];
const at = (file, path, msg) => errors.push(`${file}:${path} → ${msg}`);

// ── Nạp, ghi nhớ global nào / mục BK nào do file nào định nghĩa ──
const ctx = vm.createContext({});
ctx.window = ctx;
const queue = [];
ctx.document = { createElement: () => ({}), head: { appendChild: (s) => queue.push(s.src) } };
const fileOf = {}, bkFile = new Map(), loaded = [];
const LISTS = ["tracks", "sections", "topics", "problems", "sims"];
function load(f) {
  loaded.push(f);
  if (f === "app.js") return;
  const before = new Set(Object.keys(ctx));
  const lens = ctx.BK ? LISTS.map((k) => ctx.BK[k].length) : LISTS.map(() => 0);
  let src;
  try { src = read(f); } catch { return at(f, "", "file trong danh sách nạp không tồn tại"); }
  try { vm.runInContext(src, ctx, { filename: f }); } catch (e) { at(f, "", e.message); }
  Object.keys(ctx).filter((k) => !before.has(k)).forEach((k) => (fileOf[k] = f));
  if (ctx.BK) LISTS.forEach((k, i) => ctx.BK[k].slice(lens[i]).forEach((x) => bkFile.set(x, f)));
}
for (const m of read("index.html").matchAll(/<script src="([^"]+)"/g)) load(m[1]);
while (queue.length) load(queue.shift());
const W = ctx;
if (!W.BK) { console.error("index.html phải nạp content/manifest.js"); process.exit(1); }
const BK = W.BK;
const fileIn = (x) => bkFile.get(x) || "?";

// Một ý: chuỗi hoặc { t, why }; dòng bảng: mảng ô hoặc { cells, why }
const txt = (p) => (typeof p === "string" ? p : p && p.t);
const cellsOf = (r) => (Array.isArray(r) ? r : r && r.cells);

// ── Index (registry đã báo trùng id trong cùng loại; ở đây bắt trùng giữa sim và hld) ──
const index = (list) => Object.fromEntries(list.map((x) => [x.id, x]));
const tracks = index(BK.tracks), sections = index(BK.sections), topics = index(BK.topics), problems = index(BK.problems);
const sims = {}, whereOf = {};
BK.topics.forEach((t) => (whereOf[t.id] = fileIn(t)));
// Topic và sim được trùng id (77 cặp): whereOf[id] chỉ giữ file topic/problem; lỗi của sim truyền chính object sim (loc bên dưới)
BK.sims.forEach((s) => { sims[s.id] = s; if (!whereOf[s.id]) whereOf[s.id] = fileIn(s); });
BK.problems.forEach((p) => {
  whereOf[p.id] = fileIn(p);
  if (!p.hld) return at(fileIn(p), p.id, "thiếu hld");
  if (sims[p.hld.id]) at(fileIn(p), `${p.id}.hld`, `trùng sim id "${p.hld.id}"`);
  sims[p.hld.id] = p.hld; whereOf[p.hld.id] = fileIn(p);
});
const loc = (x) => (x && typeof x === "object" ? bkFile.get(x) || whereOf[x.id] : whereOf[x]) || "?";
const E = (id, path, msg) => at(loc(id), path, msg);

// ── File đúng chỗ, đủ trường, track/section khớp ──
BK.sections.forEach((s) => { if (!tracks[s.track]) at(fileIn(s), s.id, `track "${s.track}" không tồn tại`); });
BK.topics.forEach((tp) => {
  const f = fileIn(tp), want = `content/topics/${tp.track}/${tp.id}.js`;
  if (f !== want) at(f, tp.id, `topic phải nằm ở ${want}`);
  if (!tracks[tp.track]) at(f, tp.id, `track "${tp.track}" không tồn tại`);
  const sec = sections[tp.section];
  if (!sec) at(f, tp.id, `section "${tp.section}" không tồn tại`);
  else if (sec.track !== tp.track) at(f, tp.id, `section "${tp.section}" thuộc track "${sec.track}", không phải "${tp.track}"`);
  if (!tp.title || !txt(tp.tldr)) at(f, tp.id, "thiếu title hoặc tldr");
});
BK.problems.forEach((p) => { const want = `content/problems/${p.id}.js`; if (fileIn(p) !== want) at(fileIn(p), p.id, `problem phải nằm ở ${want}`); });
BK.sims.forEach((s) => { const want = `content/sims/${s.id}.js`; if (fileIn(s) !== want) at(fileIn(s), s.id, `sim phải nằm ở ${want}`); });
// File sim trong danh sách nạp phải khai báo đúng một sim (bắt stub quên điền)
loaded.filter((f) => f.startsWith("content/sims/")).forEach((f) => { const n = BK.sims.filter((s) => fileIn(s) === f).length; if (n !== 1) at(f, "", `file sim phải gọi BK.sim đúng một lần (đang có ${n})`); });
// Dạng { t, why } / { cells, why }
const shapeP = (id, path, p) => { if (typeof p !== "string" && (typeof p?.t !== "string" || (p.why != null && typeof p.why !== "string") || (p.note != null && typeof p.note !== "string"))) E(id, path, "ý phải là chuỗi hoặc { t, why, note }"); };
const shapeT = (id, path, t) => t && t.rows.forEach((r, i) => { if (!Array.isArray(cellsOf(r))) E(id, `${path}.rows[${i}]`, "dòng phải là mảng hoặc { cells, why }"); });
// Section (D610): intro = chuỗi; flow = true chỉ với points/table và cần ≥ 2 node; as = "flow" chỉ với table có ≥ 2 cột
const shapeS = (id, path, s) => {
  if (s.intro != null && (typeof s.intro !== "string" || !s.intro.trim())) E(id, `${path}.intro`, "intro phải là chuỗi không rỗng");
  if (s.flow != null && s.flow !== true) E(id, `${path}.flow`, "flow chỉ nhận true");
  if (s.as != null && s.as !== "flow") E(id, `${path}.as`, 'as chỉ nhận "flow"');
  if (s.as === "flow" && !(s.table && s.table.head.length >= 4)) E(id, `${path}.as`, 'as: "flow" cần table có ≥ 4 cột (cột 1 là tên); ít hơn thì dùng points + flow: true (writing-flow quy tắc 5)');
  if (s.flow && !s.points && s.as !== "flow") E(id, `${path}.flow`, 'flow: true cần points hoặc table với as: "flow"');
  if (s.flow && (s.points?.length ?? s.table?.rows.length) < 2) E(id, `${path}.flow`, "flow cần ≥ 2 bước");
  if (s.as === "flow" && s.table) s.table.rows.forEach((r, i) => { if (typeof cellsOf(r)[0] !== "string") E(id, `${path}.table.rows[${i}]`, "ô tên khái niệm phải là chuỗi"); });
};
BK.topics.forEach((t) => {
  shapeP(t.id, "tldr", t.tldr);
  ["points", "tips"].forEach((k) => (t[k] || []).forEach((p, i) => shapeP(t.id, `${k}[${i}]`, p)));
  ["table", "table2"].forEach((k) => shapeT(t.id, k, t[k]));
  (t.sections || []).forEach((s, si) => { (s.points || []).forEach((p, i) => shapeP(t.id, `sections[${si}].points[${i}]`, p)); shapeT(t.id, `sections[${si}].table`, s.table); shapeS(t.id, `sections[${si}]`, s); });
});
BK.problems.forEach((p) => p.nfr.forEach((x, i) => shapeP(p.id, `nfr[${i}]`, x)));

// ── Tham chiếu ──
const ref = (map, id, owner, path, what) => { if (!map[id]) E(owner, path, `${what} "${id}" không tồn tại`); };
// ROADMAP: giai đoạn có `parts` (chặng, id "<giai đoạn>.<tên>") hoặc `topics`, không cả hai (D20, D44)
const inRoadmap = new Map(), partIds = new Set(), RM = fileOf.ROADMAP;
W.ROADMAP.forEach((st) => {
  if (st.parts && st.topics) at(RM, st.id, "giai đoạn có cả parts lẫn topics");
  (st.parts || [{ id: st.id, topics: st.topics || [] }]).forEach((p) => {
    if (st.parts) {
      if (partIds.has(p.id)) at(RM, p.id, "trùng id chặng");
      partIds.add(p.id);
      if (!p.id?.startsWith(`${st.id}.`)) at(RM, p.id, `id chặng phải có dạng "${st.id}.<tên>"`);
      if (!p.topics?.length) at(RM, p.id, "chặng rỗng — chỉ thêm chặng cùng topic đầu tiên của nó");
    }
    (p.topics || []).forEach((id) => {
      if (inRoadmap.has(id)) at(RM, p.id, `topic "${id}" nằm ở hai chỗ`);
      inRoadmap.set(id, st);
      if (!topics[id]) at(RM, p.id, `topic "${id}" không tồn tại`);
    });
  });
});
Object.keys(topics).filter((id) => !inRoadmap.has(id)).forEach((id) => E(id, id, "topic không có trong ROADMAP (rơi vào \"Khác\")"));
// title ≤ 40 (sidebar, chip), goal ≤ 90 và khác title; needs ≤ 3, trỏ topic có thật, không vòng,
// và đứng trước khi cùng lộ trình chính hoặc cùng một nhánh (xuyên nhánh chỉ để hiển thị)
const rmOrder = [...inRoadmap.keys()];
const groupKey = (id) => { const st = inRoadmap.get(id); return st && (st.parallel ? st.id : "main"); };
Object.values(topics).forEach((t) => {
  if (t.title && t.title.length > 40) E(t.id, `${t.id}.title`, `${t.title.length} ký tự > 40`);
  if (t.goal != null && (typeof t.goal !== "string" || t.goal.length > 90 || t.goal === t.title)) E(t.id, `${t.id}.goal`, "goal phải là chuỗi ≤ 90 ký tự, khác title");
  const needs = t.needs || [];
  if (needs.length > 3) E(t.id, `${t.id}.needs`, "tối đa 3 tiên quyết trực tiếp");
  needs.forEach((id) => {
    if (!topics[id]) return E(t.id, `${t.id}.needs`, `topic "${id}" không tồn tại`);
    if (groupKey(id) === groupKey(t.id) && rmOrder.indexOf(id) > rmOrder.indexOf(t.id)) E(t.id, `${t.id}.needs`, `"${id}" đứng sau "${t.id}" trong ROADMAP`);
  });
});
const needState = {}; // 1 = đang duyệt, 2 = xong
const visit = (id, path) => {
  if (needState[id] === 1) return E(id, `${id}.needs`, `vòng tiên quyết: ${[...path, id].join(" → ")}`);
  if (needState[id] || !topics[id]) return;
  needState[id] = 1;
  (topics[id].needs || []).forEach((n) => visit(n, [...path, id]));
  needState[id] = 2;
};
Object.keys(topics).forEach((id) => visit(id, []));
Object.values(topics).forEach((t) => (t.related || []).forEach((sid) => ref(sims, sid, t.id, `${t.id}.related`, "sim")));
BK.sims.forEach((s) => s.topics.forEach((id) => ref(topics, id, s, `${s.id}.topics`, "topic")));
Object.values(problems).forEach((p) => {
  p.topics.forEach((id) => ref(topics, id, p.id, `${p.id}.topics`, "topic"));
  (p.sims || []).forEach((sid) => ref(sims, sid, p.id, `${p.id}.sims`, "sim"));
});

// ── Sim dạng flow: node id có thật, kind hợp lệ ──
const KINDS = new Set(["req", "ok", "err", "warn"]);
const variantsOf = (s) => s.variants || [{ name: null, steps: s.steps || [] }];
for (const s of Object.values(sims)) {
  if (s.custom) continue;
  variantsOf(s).forEach((v, vi) => {
    const ids = new Set((v.nodes || s.nodes || []).map((n) => n.id));
    // Node nằm trong khung 800 × h (D1278): engine vẽ node quanh tâm (x, y), rộng w (mặc định 136), cao 48
    (v.nodes || s.nodes || []).forEach((n) => {
      const hw = (n.w || 136) / 2, H = s.h || 300;
      if (n.x - hw < 0 || n.x + hw > 800 || n.y - 24 < 0 || n.y + 24 > H) E(s, `${s.id}.v${vi}.nodes.${n.id}`, `node tràn khung 800×${H} (x ${n.x}±${hw}, y ${n.y}±24)`);
    });
    const node = (id, path) => { if (!ids.has(id)) E(s, `${s.id}.v${vi}.${path}`, `node "${id}" không tồn tại`); };
    (v.links || s.links || []).forEach(([a, b], k) => { node(a, `links[${k}]`); node(b, `links[${k}]`); });
    (v.steps || []).forEach((st, k) => {
      const msg = (m) => {
        if (m.par) return m.par.forEach(msg);
        node(m[0], `steps[${k}].msgs`); node(m[1], `steps[${k}].msgs`);
        if (m[3] && !KINDS.has(m[3])) E(s, `${s.id}.v${vi}.steps[${k}].msgs`, `kind "${m[3]}" không hợp lệ`);
      };
      (st.msgs || []).forEach(msg);
      Object.keys(st.set || {}).forEach((id) => node(id, `steps[${k}].set`));
      [...(st.bad || []), ...(st.good || [])].forEach((id) => node(id, `steps[${k}].bad/good`));
      [...(st.cut || []), ...(st.uncut || [])].forEach(([a, b]) => { node(a, `steps[${k}].cut`); node(b, `steps[${k}].cut`); });
    });
  });
}

// ── Văn bản hiển thị: markup inline, tiền tố points, chữ không dấu ──
const NO_DIACRITICS = /\b(khong|duoc|nguoi|nhieu|truoc|chung ta|tuong|thuc hien|du lieu|he thong)\b/i;
// Giá dịch vụ (luật: không ghi giá). Số tiền trong kịch bản ("charge $50") vẫn được; giá theo đơn vị thì không.
const PRICE = /\$\s?\d[\d.,]*\s*(\/|mỗi|per\b)|≈\s*\$\d/i;
// files/run = code; còn lại là id, toạ độ, đường dẫn
const CODE_KEYS = new Set(["files", "run", "id", "x", "y", "w", "h", "src"]);
// URL trong câu: app.js tách thành chú thích [n] (D92). Nạp đúng hàm splitCites của app.js để kiểm tra
// URL đọc được, là https, và câu còn lại không sót "()" hay dấu câu treo sau khi tách.
const citeSrc = read("app.js").match(/\/\/ ── cite:start[\s\S]*?\/\/ ── cite:end/);
const splitCites = citeSrc ? vm.runInNewContext(`${citeSrc[0]}\nsplitCites`) : null;
if (!splitCites) at("app.js", "", "không tìm thấy đoạn cite:start … cite:end (check.mjs dùng splitCites)");
function checkCites(file, path, prose) {
  if (!splitCites) return;
  const { text, urls } = splitCites(prose);
  urls.forEach((u) => {
    let ok = false;
    try { ok = new URL(u).protocol === "https:"; } catch {}
    if (!ok) at(file, path, `URL nguồn hỏng hoặc không phải https: "${u}"`);
  });
  if (!urls.length) return;
  const left = text.replace(/\u0001\d+\u0002/g, "[n]");
  const bad = left.match(/\(\s*\)|\(\s*[,;:·—–]|[,;:—–]\s*\)/);
  if (bad) at(file, path, `câu sau khi tách URL còn "${bad[0]}" — viết URL trong ngoặc "(https://…)" hoặc sau "—", xem content-system §6`);
}
function walk(file, v, path) {
  if (typeof v === "string") {
    if (path.endsWith(".source") && /^https:\/\/\S+$/.test(v)) return; // source của sơ đồ: kiểm tra ở mục SVG
    v.split(/`[^`]*`/).forEach((seg) => checkCites(file, path, seg)); // như app.js: tách từng đoạn ngoài `code`
    const ticks = (v.match(/`/g) || []).length;
    if (ticks % 2) return at(file, path, "backtick lẻ");
    const prose = v.replace(/`[^`]*`/g, "");
    if ((prose.match(/\*\*/g) || []).length % 2) at(file, path, "** lẻ");
    if (NO_DIACRITICS.test(prose)) at(file, path, `chữ không dấu: "${prose.match(NO_DIACRITICS)[0]}"`);
    if (PRICE.test(prose)) at(file, path, `có giá tiền "${prose.match(PRICE)[0]}" — không ghi giá, trỏ tới trang giá chính thức`);
    return;
  }
  if (Array.isArray(v)) return v.forEach((x, i) => walk(file, x, `${path}[${i}]`));
  if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) {
    if (CODE_KEYS.has(k)) continue;
    const sub = path ? `${path}.${k}` : k;
    if (k === "code" && x && !Array.isArray(x) && typeof x === "object") checkCode(file, sub, x);
    else walk(file, x, sub);
  }
}
// Khối code (D13): { lang?, lines: [chuỗi | [code, chú thích]] }. Code giữ nguyên (không kiểm markup);
// thụt lề bằng dấu cách thật, không NBSP/tab; chú thích là văn bản thường nên đi qua walk.
function checkCode(file, path, c) {
  if (!Array.isArray(c.lines) || !c.lines.length) return at(file, path, "code.lines phải là mảng không rỗng");
  if (c.lang != null && typeof c.lang !== "string") at(file, `${path}.lang`, "lang phải là chuỗi");
  c.lines.forEach((l, i) => {
    const [src, note, ...rest] = Array.isArray(l) ? l : [l];
    if (typeof src !== "string" || rest.length || (Array.isArray(l) && typeof note !== "string")) return at(file, `${path}.lines[${i}]`, "dòng phải là chuỗi hoặc [code, chú thích]");
    if (/[\u00a0\t]/.test(src)) at(file, `${path}.lines[${i}]`, "thụt lề bằng dấu cách, không dùng NBSP hay tab");
    if (/\n/.test(src)) at(file, `${path}.lines[${i}]`, "mỗi phần tử là một dòng code");
    if (note != null) walk(file, note, `${path}.lines[${i}][1]`);
  });
}
for (const g of Object.keys(fileOf)) if (g !== "BK") walk(fileOf[g], W[g], g);
for (const [x, f] of bkFile) walk(f, x, x.id);
const pointLists = (t) => [t.points, ...(t.sections || []).map((s) => s.points)].filter(Boolean);
Object.values(topics).forEach((t) => pointLists(t).flat().forEach((p) => {
  const s = txt(p) || "";
  if (/^[+!](?! )/.test(s)) E(t.id, `${t.id}.points`, `tiền tố sai (chỉ "+ " hoặc "! "): "${s.slice(0, 30)}"`);
}));

// ── Thuật ngữ: nhãn điều hướng không dùng cách dịch đã loại (docs/terminology.md §3, D106) ──
// Đọc cột 4 "Không dùng trong nhãn" của bảng giữa <!-- terminology:start/end -->; mỗi cụm trong "…".
// So nguyên cụm từ, không phân biệt hoa/thường (\b không hiểu chữ có dấu nên dùng \p{L}).
const TERMS = "docs/terminology.md";
const termTable = (() => { try { return read(TERMS); } catch { return ""; } })().match(/<!-- terminology:start -->([\s\S]*?)<!-- terminology:end -->/)?.[1] || "";
const norm = (s) => s.normalize("NFC").toLowerCase();
const banned = termTable.split("\n").filter((l) => l.startsWith("|")).flatMap((l) => {
  const c = l.split("|").slice(1, -1);
  if (c.length < 5) return [];
  const term = c[0].replace(/\*\*/g, "").trim();
  return [...c[3].matchAll(/"([^"]+)"/g)].map(([, p]) => [new RegExp(`(?<![\\p{L}\\p{N}])${norm(p).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\p{L}\\p{N}])`, "u"), p, term]);
});
if (!banned.length) at(TERMS, "", "không đọc được cụm nào ở cột \"Không dùng trong nhãn\" giữa <!-- terminology:start --> và <!-- terminology:end -->");
const label = (file, path, title) => {
  if (typeof title !== "string") return;
  if (/[→›∥·]/.test(title)) at(file, path, `nhãn "${title}" có ký tự bị D220 bỏ (→ › ∥ ·)`);
  for (const [re, p, term] of banned) if (re.test(norm(title))) at(file, path, `nhãn "${title}" dùng "${p}" — dùng key term "${term}" (docs/terminology.md)`);
};
W.ROADMAP.forEach((st) => { label(RM, `${st.id}.title`, st.title); (st.parts || []).forEach((p) => label(RM, `${p.id}.title`, p.title)); });
BK.tracks.forEach((x) => label(fileIn(x), `${x.id}.title`, x.title));
BK.sections.forEach((x) => label(fileIn(x), `${x.id}.title`, x.title));
BK.topics.forEach((x) => label(fileIn(x), `${x.id}.title`, x.title));
BK.problems.forEach((x) => label(fileIn(x), `${x.id}.title`, x.title));
Object.values(sims).forEach((s) => label(loc(s), `${s.id}.title`, s.title));

// ── Glossary: mỗi viết tắt một lần (mục sau ghi đè mục trước mà không báo) ──
const glSeen = new Set();
(W.GLOSSARY || []).forEach((g) => g.items.forEach(([k]) => {
  if (glSeen.has(k)) at(fileOf.GLOSSARY || "content/glossary.js", k, `viết tắt "${k}" khai báo hai lần`);
  glSeen.add(k);
}));

// ── content/: manifest khớp thư mục, kích thước file ──
const MAX = 40 * 1024;
const NOT_LOADED = new Set(["content/manifest.js", "content/_TEMPLATE.js"]);
const walkDir = (d) => readdirSync(new URL(d, root), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walkDir(`${d}${e.name}/`) : [`${d}${e.name}`]));
const onDisk = walkDir("content/");
const jsOnDisk = onDisk.filter((f) => f.endsWith(".js") && !NOT_LOADED.has(f));
const inManifest = new Set(loaded.filter((f) => f.startsWith("content/") && f !== "content/manifest.js"));
jsOnDisk.filter((f) => !inManifest.has(f)).forEach((f) => at(f, "", "file không có trong content/manifest.js"));
// Kích thước tính theo nội dung, bỏ \r: checkout trên Windows (CRLF) không được làm file vượt ngưỡng mà CI (LF) không thấy
const sizeOf = (f) => Buffer.byteLength(read(f).replace(/\r/g, ""));
jsOnDisk.forEach((f) => { const n = sizeOf(f); if (n > MAX) at(f, "", `${Math.round(n / 1024)} KB > 40 KB — nên tách`); });
// Sơ đồ SVG: diagrams: [{ src: "content/svg/<tên>.svg", caption, source? }] trên topic/problem
const svgOnDisk = onDisk.filter((f) => f.startsWith("content/svg/"));
const svgUsed = new Set();
[...BK.topics, ...BK.problems].forEach((x) => (x.diagrams || []).forEach((d, i) => {
  const path = `${x.id}.diagrams[${i}]`;
  if (!/^content\/svg\/[a-z0-9-]+\.svg$/.test(d.src || "")) return E(x.id, path, `src "${d.src}" phải có dạng content/svg/<tên-thường>.svg`);
  if (!svgOnDisk.includes(d.src)) E(x.id, path, `file "${d.src}" không tồn tại (so khớp cả hoa/thường)`);
  if (!d.caption) E(x.id, path, "thiếu caption (dùng làm alt của ảnh)");
  if (d.source && !/^https:\/\//.test(d.source)) E(x.id, path, "source phải là URL https");
  svgUsed.add(d.src);
}));
svgOnDisk.forEach((f) => {
  if (!f.endsWith(".svg")) return at(f, "", "content/svg/ chỉ chứa file .svg");
  if (!svgUsed.has(f)) at(f, "", "file SVG không được topic/problem nào tham chiếu");
  const s = read(f);
  // Thiếu xmlns thì <img> không hiển thị; thiếu nền thì chữ tối chìm trong theme tối (D11)
  if (!/<svg[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/.test(s)) at(f, "", 'thẻ <svg> thiếu xmlns="http://www.w3.org/2000/svg"');
  if (!/<svg[^>]*viewBox=/.test(s)) at(f, "", "thẻ <svg> thiếu viewBox");
  if (!/<rect[^>]*fill="#fff(fff)?"/i.test(s)) at(f, "", 'thiếu rect nền sáng (fill="#ffffff") — xem D11');
  // CSS của class thắng thuộc tính fill/stroke trên phần tử → màu riêng bị mất, phải dùng style="" (D50)
  const cls = {};
  for (const [, sel, body] of (s.match(/<style>([\s\S]*?)<\/style>/)?.[1] || "").matchAll(/([^{}]+)\{([^}]*)\}/g))
    for (const [, c] of sel.matchAll(/\.([\w-]+)/g)) body.split(";").forEach((p) => (cls[c] ||= new Set()).add(p.split(":")[0].trim()));
  for (const [tag] of s.matchAll(/<\w+\b[^>]*\bclass="[^"]+"[^>]*>/g)) {
    const set = tag.match(/class="([^"]+)"/)[1].split(/\s+/).flatMap((c) => [...(cls[c] || [])]);
    for (const a of ["fill", "stroke", "stroke-width"])
      if (set.includes(a) && new RegExp(`\\s${a}="`).test(tag)) at(f, "", `thuộc tính ${a}="…" bị CSS của class ghi đè, dùng style="${a}:…": ${tag.slice(0, 80)}`);
  }
  if (sizeOf(f) > MAX) at(f, "", "SVG > 40 KB");
});
// Ghi chú của người viết lọt vào nội dung (D991): bài phải sửa claim hoặc bỏ, không để lời nhắn cho chính mình
const NOTE = /chưa kiểm lại|kiểm lại trang|lấy từ trí nhớ|chưa đối chiếu|TODO|FIXME/i;
loaded.filter((f) => f.startsWith("content/") && f.endsWith(".js")).forEach((f) => {
  read(f).split(/\r?\n/).forEach((l, i) => { const m = l.match(NOTE); if (m) at(f, `dòng ${i + 1}`, `ghi chú người viết lọt vào nội dung: "${m[0]}"`); });
});
// `**` nằm trong code span làm inline() ghép nhầm chữ đậm (D1770): app.js tô đậm SAU khi đã bọc <code>
const strs = (v, out = []) => { if (typeof v === "string") out.push(v); else if (v && typeof v === "object") Object.values(v).forEach((x) => strs(x, out)); return out; };
[...BK.topics, ...BK.problems].forEach((t) => strs(t).forEach((s) => {
  const spans = [...s.matchAll(/`[^`]+`/g)].map((m) => [m.index, m.index + m[0].length]);
  const inCode = (p) => spans.some(([a, b]) => p > a && p < b - 1);
  for (const m of s.matchAll(/\*\*([^*]+)\*\*/g)) {
    if (inCode(m.index) || inCode(m.index + m[0].length - 2)) { at(fileIn(t), t.id, `"**" trong \`code\` bị ghép thành chữ đậm: "${s.slice(0, 50)}…"`); break; }
  }
}));
// Câu trỏ "Xem <title>." phải trỏ đúng title đang có (D1176): đổi title hay viết tắt tên làm người đọc không tìm được bài
const TITLES = [...BK.topics, ...BK.problems, ...BK.sims].map((x) => x.title).filter(Boolean);
loaded.filter((f) => f.startsWith("content/") && f.endsWith(".js") && !f.startsWith("content/glossary")).forEach((f) => {
  read(f).split(/\r?\n/).forEach((l, i) => {
    for (const m of l.matchAll(/(?:^|[."(]\s*|^\s*")Xem (?=\p{Lu})/gu)) {
      const rest = l.slice(m.index + m[0].length).replace(/\\"/g, '"');
      if (!TITLES.some((t) => rest.startsWith(t))) at(f, `dòng ${i + 1}`, `"Xem ${rest.slice(0, 40)}…" không khớp title nào`);
    }
  });
});
// Từ tiếng Việt nhiều nghĩa (docs/terminology.md §4, D3160): trong mọi văn bản viết key term thay cho các từ này.
// Bỏ qua đoạn trong `code` và URL. Thêm từ vào đây khi §4 ghi "(không dùng)".
const AMBIG = [["tiến trình", "process"], ["phân vùng", "partition / network partition"], ["băm", "hash"], ["đồng thuận", "consensus"], ["đa luồng", "multi-thread"], ["đơn luồng", "single-thread"]];
const ambigRe = new RegExp(`(?<!\\p{L})(${AMBIG.map(([w]) => w).join("|")})(?!\\p{L})`, "giu");
loaded.filter((f) => f.startsWith("content/") && f.endsWith(".js")).forEach((f) => {
  read(f).split(/\r?\n/).forEach((l, i) => {
    const text = l.replace(/`[^`]*`/g, " ").replace(/https?:\/\/\S+/g, " ");
    for (const m of text.matchAll(ambigRe)) at(f, `dòng ${i + 1}`, `"${m[1]}" nhiều nghĩa — viết "${AMBIG.find(([w]) => w === m[1].toLowerCase())[1]}" (docs/terminology.md §4)`);
  });
});
if (loaded.at(-1) !== "app.js") at("content/manifest.js", "FILES", "app.js phải là file nạp cuối cùng");

// ── Viết gọn (docs/writing-slim.md, D420, D590): số mục là lỗi; số từ / số câu chỉ cảnh báo, ngưỡng là trần chứ không phải mục tiêu ──
const warns = [];
const W_ = (id, path, msg) => warns.push([loc(id), `${path} → ${msg}`]);
const plain = (s) => (s || "").replace(/https?:\/\/[^\s)]+/g, "").replace(/\(\s*\)/g, "").replace(/`[^`]*`/g, "x").replace(/\*\*/g, "");
const words = (s) => plain(s).split(/\s+/).filter((w) => /[\p{L}\p{N}]/u.test(w)).length;
const sentences = (s) => plain(s).split(/[.!?](?:\s+|$)/).filter((x) => /[\p{L}\p{N}]/u.test(x)).length;
const maxW = (id, path, s, n) => { const k = words(s); if (k > n) W_(id, path, `${k} từ > ${n}`); };
const maxS = (id, path, s, n) => { const k = sentences(s); if (s && k > n) W_(id, path, `${k} câu > ${n}`); };
const maxSW = (id, path, s, n) => s && plain(s).split(/[.!?](?:\s+|$)/).forEach((x) => { const k = words(x); if (k > n) W_(id, path, `câu ${k} từ > ${n}`); });
const maxBold = (id, path, s) => { const k = ((s || "").replace(/`[^`]*`/g, "").match(/\*\*/g) || []).length / 2; if (k > 3) W_(id, path, `${k} cụm đậm > 3`); };
const whyOf = (p) => (p && typeof p === "object" ? p.why : null);
// Ô cụt (D592): cột mô tả (từ cột 2) chỉ 1–3 từ thuần chữ, không code/số, và không bắt đầu bằng chữ hoa (tên riêng/thuật ngữ như "Kafka", "Redis Cluster") → thường là mảnh câu, không tự đọc hiểu được
const stub = (c) => typeof c === "string" && !/^\p{Lu}/u.test(c.trim()) && !/^(Có|Không).?$/.test(c.trim()) && !/[`\d()/+=<>≤≥:]/.test(c) && !/\p{Lu}.*\p{Lu}/u.test(c.replace(/^\P{L}*\p{L}/u, "")) && words(c) <= 3 && words(c) >= 1;
// Catch-up (D660–D663): dòng chính ngắn để quét, "Vì sao" dài hơn được. Ngưỡng cảnh báo, không phải lỗi.
const WHY_S = 5, WHY_W = 35;
const REF = /(ngay dưới|bên dưới|ở dưới|dưới đây|ở trên|bên trên|như trên|mục kế|mục sau|mục trước|ở bước kế|bước kế tiếp|bảng trên|bảng dưới)/i;
const CATCH = { title: 6, body: 22, bare: 25, cell: 15, tldr: 35, tip: 24, intro: 30, card: 30, story: 25 };
const catchW = (id, path, s, n) => { const k = words(s); if (k > n) W_(id, path, `catch-up: dòng chính ${k} từ > ${n}, chuyển cơ chế/ví dụ xuống "Vì sao"`); };
const thinWhy = (id, path, main, wy) => { if (wy === undefined || wy === null) return; const m = words(main), k = words(wy); if (m >= 15 && k < 10) W_(id, path, `catch-up: "Vì sao" ${k} từ, mỏng so với dòng chính ${m} từ (viết cơ chế → điều kiện → hệ quả, hoặc bỏ why)`); };
// Ý có tiêu đề node ("**Tiêu đề** — thân" hoặc "**Tiêu đề**: thân") thì đo tiêu đề và thân riêng
const splitPoint = (s) => { const m = (s || "").match(/^(?:[+!] )?\*\*([^*]+)\*\*\s*(?:—|:)\s*([\s\S]*)$/); return m ? { title: m[1], body: m[2] } : { title: null, body: (s || "").replace(/^[+!] /, "") }; };
const slimTable = (id, path, tb) => tb && tb.rows.forEach((r, i) => {
  (cellsOf(r) || []).forEach((c, j) => {
    if (typeof c !== "string" || /^`[^`]*`$/.test(c.trim())) return;
    maxS(id, `${path}.rows[${i}][${j}]`, c, 2);
    if (j >= 1 && stub(c)) W_(id, `${path}.rows[${i}][${j}] "${c}"`, "ô cụt (≤ 3 từ, không phải mã/số): viết thành câu có vị ngữ");
  });
  maxS(id, `${path}.rows[${i}].why`, whyOf(r), WHY_S); maxSW(id, `${path}.rows[${i}].why`, whyOf(r), WHY_W);
  thinWhy(id, `${path}.rows[${i}]`, (cellsOf(r) || []).filter((c) => typeof c === "string").join(" "), whyOf(r));
  (cellsOf(r) || []).forEach((c, j) => j >= 1 && typeof c === "string" && catchW(id, `${path}.rows[${i}][${j}]`, c, CATCH.cell));
});
Object.values(topics).forEach((t) => {
  const id = t.id;
  pointLists(t).forEach((list) => { if (list.length > 7) E(id, `${id}.points`, `${list.length} ý > 7 (writing-slim): gộp ý trùng`); });
  if ((t.tips || []).length > 2) E(id, `${id}.tips`, `${t.tips.length} tip > 2 (writing-slim)`);
  if ((t.cards || []).length > 3) E(id, `${id}.cards`, `${t.cards.length} card > 3 (writing-slim)`);
  maxS(id, "tldr.t", txt(t.tldr), 3); maxS(id, "tldr.why", whyOf(t.tldr), WHY_S); maxSW(id, "tldr.why", whyOf(t.tldr), WHY_W); catchW(id, "tldr.t", txt(t.tldr), CATCH.tldr); thinWhy(id, "tldr", txt(t.tldr), whyOf(t.tldr)); maxBold(id, "tldr.t", txt(t.tldr));
  pointLists(t).flat().forEach((p, i) => { maxS(id, `points[${i}]`, txt(p), 2); maxS(id, `points[${i}].why`, whyOf(p), WHY_S); maxSW(id, `points[${i}].why`, whyOf(p), WHY_W); maxBold(id, `points[${i}]`, txt(p)); });
  (t.tips || []).forEach((p, i) => { maxS(id, `tips[${i}]`, txt(p), 2); maxS(id, `tips[${i}].why`, whyOf(p), WHY_S); catchW(id, `tips[${i}]`, txt(p), CATCH.tip); });
  (t.cards || []).forEach((c, i) => { catchW(id, `cards[${i}][1]`, c[1], CATCH.card); });
  ["problem", "idea", "tradeoff"].forEach((k) => t.story && catchW(id, `story.${k}`, t.story[k], CATCH.story));
  (t.sections || []).forEach((s, si) => s.intro && catchW(id, `sections[${si}].intro`, s.intro, CATCH.intro));
  // Dòng chính: cô đọng (tiêu đề ≤ 6 từ, thân ≤ 22 từ) và cô lập (không tham chiếu ô/mục khác, không cụt)
  pointLists(t).flat().forEach((p, i) => {
    const { title, body } = splitPoint(txt(p) || ""), at = `points[${i}] "${(title || body).slice(0, 24)}"`;
    if (title) { catchW(id, at + ".title", title, CATCH.title); catchW(id, at, body, CATCH.body); } else catchW(id, at, body, CATCH.bare);
    if (title && words(body) < 3) W_(id, at, "tự đủ nghĩa: thân dưới 3 từ, viết thành câu có vị ngữ");
    if (REF.test(plain(txt(p)))) W_(id, at, "tự đủ nghĩa: dòng chính trỏ sang mục/ô khác (\"bên dưới\", \"mục kế\"…), viết lại cho đứng một mình");
    thinWhy(id, at, txt(p), whyOf(p));
  });
  // D673: cảnh báo layout (flow chỉ cho bước nối tiếp; liệt kê/so sánh là danh sách hoặc bảng)
  const secs = t.sections || [];
  [["", t], ...secs.map((s, si) => [`sections[${si}].`, s])].forEach(([pre, s]) => {
    if (Array.isArray(s.points) && !s.points.length) W_(id, `${pre}points`, "layout: points rỗng, xoá");
    const nums = (s.points || []).filter((p) => /^\d+ ?[·.]/.test(txt(p) || "")).length;
    if (nums >= 3 && !s.flow) W_(id, `${pre}points`, "layout: ≥ 3 ý đánh số mà không có flow: true");
    const h0 = s.table && s.table.head && s.table.head[0] || "";
    if (s.table && s.as !== "flow" && (/^\d+\./.test(h0) || /^(Bước|Giai đoạn|Chặng|Pha|Nhịp)$/i.test(h0.trim()))) W_(id, `${pre}table`, "layout: cột đầu là bước/giai đoạn mà không có as: \"flow\"");
    if (s.table && s.as === "flow" && /^(Khái niệm|Cách|Kiểu|Mô hình|Mức)/i.test(h0.trim())) W_(id, `${pre}table`, "layout: as: \"flow\" trên bảng liệt kê/so sánh, bỏ as");
  });
  ["table", "table2"].forEach((k) => slimTable(id, k, t[k]));
  (t.sections || []).forEach((s, si) => slimTable(id, `sections[${si}].table`, s.table));
});
[...BK.topics, ...BK.problems].forEach((x) => (x.diagrams || []).forEach((d, i) => maxS(x.id, `diagrams[${i}].caption`, d.caption, 1)));
// Sim: context ≤ 2 câu; scenario, note, lesson 1 câu; detail ≤ 2 câu (cả hld trong problem)
Object.values(sims).forEach((s) => {
  maxS(s, "context", typeof s.context === "string" ? s.context : null, 3);
  maxS(s, "scenario", typeof s.scenario === "string" ? s.scenario : null, 1);
  variantsOf(s).forEach((v, vi) => (v.steps || []).forEach((st, k) => {
    ["note", "lesson"].forEach((f) => typeof st[f] === "string" && maxS(s, `v${vi}.steps[${k}].${f}`, st[f], 1));
    if (typeof st.detail === "string") maxS(s, `v${vi}.steps[${k}].detail`, st.detail, 3);
  }));
});
Object.values(problems).forEach((p) => {
  p.nfr.forEach((x, i) => { maxS(p.id, `nfr[${i}]`, txt(x), 2); maxS(p.id, `nfr[${i}].why`, whyOf(x), 3); });
  if (p.tiers) {
    const T = (m, msg) => at(fileIn(p), `${p.id}.${m}`, msg);
    if (!Array.isArray(p.tiers) || p.tiers.length !== 5) T("tiers", "phải có đúng 5 cấp");
    else p.tiers.forEach((t, k) => {
      if (!t.title || !t.angle) T(`tiers[${k}]`, "thiếu title hoặc angle");
      if (!Array.isArray(t.points) || t.points.length < 2 || t.points.length > 5) T(`tiers[${k}].points`, "cần 2–5 ý");
      else t.points.forEach((x, m) => { maxS(p.id, `tiers[${k}].points[${m}]`, txt(x), 2); maxS(p.id, `tiers[${k}].points[${m}].why`, whyOf(x), 5); });
    });
  }
  if (Array.isArray(p.hldWhy)) { if (p.hldWhy.length > 5) W_(p.id, "hldWhy", `${p.hldWhy.length} ý > 5`); p.hldWhy.forEach((x, i) => maxS(p.id, `hldWhy[${i}]`, x, 1)); } else maxS(p.id, "hldWhy", p.hldWhy, 4);
  (p.deep || []).forEach((d, i) => d.why && ["bad", "good", "great"].forEach((k) => maxS(p.id, `deep[${i}].why.${k}`, d.why[k], 3)));
});

// ── Trỏ chéo và nguồn (rv19): "xem `id`" phải dùng tiêu đề bài; "Vì sao" không mở đầu bằng "Nguồn: URL." ──
{
  const ids = new Set([...BK.topics, ...BK.problems].map((x) => x.id));
  const simIds = new Set(BK.sims.map((x) => x.id));
  const scan = (id, path, v) => {
    if (typeof v === "string") {
      for (const m of v.matchAll(/(?:[Xx]em |\b(?:topic|bài|problem) )`([a-z0-9-]+)`/g)) if (ids.has(m[1])) E(id, path, `"xem \`${m[1]}\`": dùng tiêu đề bài thay id`);
      for (const m of v.matchAll(/\bsim `([a-z0-9-]+)`/g)) if (simIds.has(m[1])) E(id, path, `"sim \`${m[1]}\`": dùng tên sim thay id`);
      if (/\.why$/.test(path) && /^Nguồn:\s*https?:\/\/\S+\.\s+\S/.test(v)) E(id, path, '"Vì sao" mở đầu bằng "Nguồn: URL."; đặt URL trong ngoặc cuối câu mang claim');
    } else if (Array.isArray(v)) v.forEach((x, i) => scan(id, `${path}[${i}]`, x));
    else if (v && typeof v === "object") for (const [k, x] of Object.entries(v)) if (k !== "code") scan(id, path ? `${path}.${k}` : k, x);
  };
  [...BK.topics, ...BK.problems, ...BK.sims].forEach((x) => scan(x, "", x));
}

// ── Hình (D3020): topic trong lộ trình phải có diagrams hoặc một sim trỏ tới, trừ topic ghi lý do trong scripts/visual-none.mjs ──
{
  const simTopics = new Set(BK.sims.flatMap((s) => s.topics));
  const inRoadmap = new Set((W.ROADMAP || []).flatMap((st) => st.parts.flatMap((p) => p.topics)));
  inRoadmap.forEach((id) => {
    const t = topics[id];
    if (!t) return;
    const has = (t.diagrams || []).length || simTopics.has(id);
    if (!has && !NONE[id]) E(id, `${id}.diagrams`, "topic chưa có sơ đồ hay sim: vẽ hình (docs/visual-gaps.md) hoặc ghi lý do trong scripts/visual-none.mjs");
    if (has && NONE[id]) E(id, id, "topic đã có hình nhưng vẫn nằm trong scripts/visual-none.mjs: xoá khỏi NONE");
  });
  Object.keys(NONE).forEach((id) => { if (!topics[id]) at("scripts/visual-none.mjs", id, "id không tồn tại"); });
}

// ── Kết quả ──
// Cảnh báo writing-slim không làm thoát 1. Mặc định in số cảnh báo theo file; --slim in từng dòng.
if (warns.length) {
  const byFile = {};
  warns.forEach(([f]) => (byFile[f] = (byFile[f] || 0) + 1));
  if (process.argv.includes("--slim")) console.log(warns.map(([f, m]) => `${f}:${m}`).join("\n"));
  else console.log(Object.entries(byFile).sort((a, b) => b[1] - a[1]).map(([f, n]) => `${n}\t${f}`).join("\n"));
  console.log(`⚠ ${warns.length} cảnh báo writing-slim ở ${Object.keys(byFile).length} file (chi tiết: node scripts/check.mjs --slim)\n`);
}
if (errors.length) {
  console.error(errors.join("\n"));
  console.error(`\n✗ ${errors.length} lỗi`);
  process.exit(1);
}
console.log(`✓ ${Object.keys(topics).length} topic · ${Object.keys(problems).length} problem · ${Object.keys(sims).length} sim — không có lỗi`);
