// E2E: mở mọi trang của site trong Chrome headless và chạy mọi sim tới bước cuối. Không cần cài gì thêm.
// Chạy: node scripts/e2e.mjs        (CHROME=<đường dẫn> nếu Chrome không ở chỗ mặc định; thoát 1 khi có lỗi)
// Kiểm: lỗi JS / console.error; #main có nội dung; ảnh trong trang tải được; mỗi khung sim vẽ ra SVG;
// mỗi variant của sim flow bấm "Bước sau" tới đúng bước cuối; link nội bộ #/t, #/p, #/sim trỏ tới id có thật;
// a11y tối thiểu: alt, tên nút/link, id trùng, một h1, heading không nhảy bậc, nhãn ô nhập;
// sim flow: ở mọi bước, chữ không đè nhau (nhãn mũi tên, khung node, chữ dưới node).
// node scripts/e2e.mjs <sim-id>... chỉ chạy các sim đó.
import { createServer } from "node:http";
import { readFile, readdir, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, extname, normalize } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css", ".svg": "image/svg+xml", ".woff2": "font/woff2", ".png": "image/png", ".json": "application/json" };
const server = createServer(async (req, res) => {
  const p = normalize(decodeURIComponent(new URL(req.url, "http://x").pathname)).replace(/^[\\/]+/, "") || "index.html";
  try { const b = await readFile(join(root, p)); res.writeHead(200, { "content-type": TYPES[extname(p)] || "application/octet-stream", "cache-control": "no-store" }); res.end(b); }
  catch { res.writeHead(404); res.end(); }
});
await new Promise((r) => server.listen(0, "127.0.0.1", r));
const base = `http://127.0.0.1:${server.address().port}/index.html`;

const chromePath = process.env.CHROME || [
  "C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium", "/usr/bin/chromium-browser",
].find(existsSync);
if (!chromePath) { console.error("Không tìm thấy Chrome; đặt biến CHROME"); process.exit(2); }
const prof = await mkdtemp(join(tmpdir(), "bk-e2e-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", "--window-size=1300,900", `--user-data-dir=${prof}`, "--no-first-run", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, bad) => { let buf = ""; chrome.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); }); setTimeout(() => bad(new Error("Chrome không mở cổng debug")), 20000); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// CDP tối giản
const ws = new WebSocket(wsUrl); await new Promise((r) => (ws.onopen = r));
let seq = 0; const pend = new Map(); const listeners = [];
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } else listeners.forEach((f) => f(m)); };
const send = (method, params = {}, sessionId) => new Promise((r) => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
const ev = async (expr) => { const r = await S("Runtime.evaluate", { expression: expr, awaitPromise: true, returnByValue: true }); if (r.result?.exceptionDetails) throw new Error(r.result.exceptionDetails.exception?.description || r.result.exceptionDetails.text); return r.result?.result?.value; };

const errors = []; let where = "boot";
listeners.push((m) => {
  if (m.sessionId !== sessionId) return;
  if (m.method === "Runtime.exceptionThrown") errors.push(`${where} → JS: ${m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text}`);
  if (m.method === "Runtime.consoleAPICalled" && m.params.type === "error") errors.push(`${where} → console.error: ${m.params.args.map((a) => a.value ?? a.description).join(" ")}`);
  if (m.method === "Log.entryAdded" && m.params.entry.level === "error" && !/favicon\.ico$/.test(m.params.entry.url || "")) errors.push(`${where} → ${m.params.entry.source}: ${m.params.entry.text} ${m.params.entry.url || ""}`);
});
await S("Runtime.enable"); await S("Log.enable"); await S("Page.enable");
// Giảm chuyển động: sim vẽ mũi tên và nhãn ngay, không đợi gói tin bay, để kiểm chữ đè ở từng bước
await S("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
await S("Page.navigate", { url: base });
for (let k = 0; k < 100 && !(await ev("!!(window.BK && document.querySelector('#main') && document.querySelector('#main').children.length)").catch(() => false)); k++) await sleep(100);

const ids = await ev(`({ t: BK.topics.map(t=>t.id), p: BK.problems.map(p=>p.id), s: BK.sims.map(s=>s.id) })`);
const known = { t: new Set(ids.t), p: new Set(ids.p), sim: new Set(ids.s) };

// Kiểm một trang sau khi đổi hash: #main có nội dung, ảnh tải xong, khung sim có SVG, link nội bộ đúng id
const checkPage = async (hash) => {
  where = hash;
  await ev(`location.hash = ${JSON.stringify(hash)}`);
  const r = await ev(`(async () => {
    const sl = (ms) => new Promise((r) => setTimeout(r, ms));
    const main = document.querySelector("#main");
    // Ảnh sơ đồ dùng loading="lazy": ép tải ngay để kiểm cả ảnh dưới màn hình
    main.querySelectorAll('img[loading="lazy"]').forEach((i) => (i.loading = "eager"));
    // Sim gập (details.sim-fold) chỉ dựng khi mở: mở hết để kiểm khung sim
    main.querySelectorAll("details.sim-fold").forEach((d) => (d.open = true));
    for (let k = 0; k < 60; k++) { const im = [...main.querySelectorAll("img")]; if (im.every((i) => i.complete)) break; await sl(50); }
    await sl(30);
    return {
      text: main.innerText.trim().length,
      badImg: [...main.querySelectorAll("img")].filter((i) => !i.naturalWidth).map((i) => i.getAttribute("src")),
      emptySim: [...main.querySelectorAll(".sim-box")].filter((b) => !b.querySelector("svg, .sim-stage *, table, button")).map((b) => b.id),
      links: [...main.querySelectorAll('a[href^="#/"]')].map((a) => a.getAttribute("href")),
      // A11y tối thiểu (D3080): ảnh có alt, nút và link có tên, id không trùng, đúng một h1, heading không nhảy bậc, ô nhập có nhãn
      a11y: (() => {
        const q = (s) => [...document.querySelectorAll(s)];
        const named = (e) => !!(e.textContent.trim() || e.getAttribute("aria-label") || e.getAttribute("aria-labelledby") || e.getAttribute("title") || e.querySelector("img[alt]:not([alt=''])"));
        const ids = {}; q("[id]").forEach((e) => (ids[e.id] = (ids[e.id] || 0) + 1));
        const hs = q("main h1, main h2, main h3, main h4, main h5, main h6").map((h) => +h.tagName[1]);
        return [
          ...q("img:not([alt])").map((e) => "ảnh thiếu alt: " + e.getAttribute("src")),
          ...q("button").filter((e) => !named(e)).map((e) => "nút không có tên: " + e.outerHTML.slice(0, 80)),
          ...q("a[href]").filter((e) => !named(e)).map((e) => "link không có tên: " + e.getAttribute("href")),
          ...Object.keys(ids).filter((k) => ids[k] > 1).map((k) => "id trùng: " + k),
          ...(q("h1").length === 1 ? [] : ["số h1 = " + q("h1").length]),
          ...hs.flatMap((h, i) => (i && h - hs[i - 1] > 1 ? ["heading nhảy bậc h" + hs[i - 1] + " → h" + h] : [])),
          ...q("input:not([type=hidden]), select, textarea").filter((e) => !e.getAttribute("aria-label") && !e.labels.length).map((e) => "ô nhập thiếu nhãn: " + (e.id || e.name || e.type)),
        ];
      })(),
    };
  })()`);
  if (r.text < 20) errors.push(`${hash} → #main gần như trống`);
  r.badImg.forEach((s) => errors.push(`${hash} → ảnh không tải được: ${s}`));
  r.emptySim.forEach((s) => errors.push(`${hash} → khung sim trống: ${s}`));
  r.a11y.forEach((s) => errors.push(`${hash} → a11y: ${s}`));
  for (const h of r.links) { const m = h.match(/^#\/(t|p|sim)\/([^/?#]+)/); if (m && !known[m[1]].has(decodeURIComponent(m[2]))) errors.push(`${hash} → link tới id không tồn tại: ${h}`); }
};

const t0 = Date.now();
// node scripts/e2e.mjs <sim-id> ...  → chỉ chạy các sim đó (để sửa nhanh một sim)
const only = process.argv.slice(2);
if (only.length) { ids.t = []; ids.p = []; ids.s = ids.s.filter((id) => only.includes(id)); }
else {
  for (const h of ["#/", "#/sims", "#/problems", "#/glossary", "#/search/kafka"]) await checkPage(h);
  for (const id of ids.t) await checkPage(`#/t/${id}`);
  for (const id of ids.p) await checkPage(`#/p/${id}`);
}

// Mỗi sim: trang riêng, mỗi variant bấm "Bước sau" tới cuối (chỉ sim flow có nút data-a="next" và .sim-step)
let stepped = 0;
for (const id of ids.s) {
  await checkPage(`#/sim/${id}`);
  const res = await ev(`(async () => {
    const sl = (ms) => new Promise((r) => setTimeout(r, ms));
    const box = document.getElementById("sim-${id}"); const sim = BK.sims.find((s) => s.id === "${id}");
    if (!box) return { skip: true };
    // Sim kiểu riêng (custom): không có bước chuẩn; bấm lần lượt từng nút trong khung, sau mỗi lần kiểm chữ SVG đè chữ hoặc tràn khung
    if (sim.custom) {
      const out = [], seen = new Set();
      const check = (when) => {
        box.querySelectorAll("svg").forEach((svg) => {
          const fr = svg.getBoundingClientRect(); if (!fr.width) return;
          const T = [...svg.querySelectorAll("text")].filter((t) => t.textContent.trim()).map((t) => ({ s: t.textContent.trim().slice(0, 40), r: t.getBoundingClientRect(), col: t.getAttribute("x") + "|" + getComputedStyle(t).textAnchor + "|" + getComputedStyle(t).fontSize })).filter((x) => x.r.width);
          const hit = (a, b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 3 && Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > (a.col === b.col ? Math.max(3, 0.35 * Math.min(a.r.height, b.r.height)) : 3);
          for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (hit(T[i], T[j])) { const m = "chữ “" + T[i].s + "” đè chữ “" + T[j].s + "”"; if (!seen.has(m)) { seen.add(m); out.push(when + ": " + m); } }
          T.forEach((x) => { if (x.r.left < fr.left - 2 || x.r.right > fr.right + 2 || x.r.top < fr.top - 2 || x.r.bottom > fr.bottom + 2) { const m = "chữ “" + x.s + "” tràn khung"; if (!seen.has(m)) { seen.add(m); out.push(when + ": " + m); } } });
        });
      };
      check("lúc đầu");
      const btns = [...box.querySelectorAll("button, [role=button]")].slice(0, 40);
      for (let k = 0; k < btns.length; k++) { if (!btns[k].isConnected) continue; const name = (btns[k].getAttribute("aria-label") || btns[k].textContent).trim().slice(0, 20); btns[k].click(); await sl(60); check("sau nút “" + name + "”"); }
      return { out, v: 0 };
    }
    const variants = sim.variants || [{ steps: sim.steps }]; const out = [];
    for (let v = 0; v < variants.length; v++) {
      const chip = box.querySelectorAll(".sim-variants .chip")[v]; if (chip) { chip.click(); await sl(30); }
      const n = variants[v].steps.length;
      for (let k = 0; k < n; k++) {
        box.querySelector('[data-a="next"]').click(); await sl(15);
        // Chữ đè nhau ở bước này: nhãn mũi tên với nhau, nhãn với khung node, chữ dưới node với khung node khác
        const R = (e) => e.getBoundingClientRect();
        const hit = (a, b) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3;
        const labels = [...box.querySelectorAll(".sim-svg .sm-l:not(.sm-numt)")].filter((e) => e.textContent.trim()).map((e) => ({ t: e.textContent.trim(), r: R(e) }));
        const rects = [...box.querySelectorAll(".sim-svg .sn")].map((g) => ({ t: g.querySelector(".sn-t").textContent, r: R(g.querySelector("rect")) }));
        const subs = [...box.querySelectorAll(".sim-svg .sn")].map((g) => ({ t: g.querySelector(".sn-t").textContent, s: g.querySelector(".sn-s") })).filter((x) => x.s.textContent.trim()).map((x) => ({ t: x.t, r: R(x.s) }));
        const found = [];
        labels.forEach((a, i) => labels.slice(i + 1).forEach((b) => hit(a.r, b.r) && found.push("nhãn “" + a.t + "” đè nhãn “" + b.t + "”")));
        labels.forEach((a) => rects.forEach((b) => hit(a.r, b.r) && found.push("nhãn “" + a.t + "” đè node " + b.t)));
        subs.forEach((a) => rects.forEach((b) => a.t !== b.t && hit(a.r, b.r) && found.push("chữ dưới " + a.t + " đè node " + b.t)));
        subs.forEach((a) => labels.forEach((b) => hit(a.r, b.r) && found.push("chữ dưới " + a.t + " đè nhãn “" + b.t + "”")));
        found.forEach((f) => out.push("variant " + v + " bước " + (k + 1) + ": " + f));
      }
      await sl(30);
      const step = box.querySelector(".sim-step")?.textContent.trim();
      if (step !== n + " / " + n) out.push("variant " + v + ": dừng ở " + step + ", cần " + n + " / " + n);
    }
    return { out, v: variants.length };
  })()`);
  if (!res.skip) { stepped += res.v; res.out.forEach((o) => errors.push(`#/sim/${id} → ${o}`)); }
}

// Sơ đồ SVG tĩnh: mở từng file, chữ không đè chữ (lệch > 3px cả hai chiều) và không tràn khỏi khung viewBox.
// node scripts/e2e.mjs ten-file.svg ... chỉ kiểm các file đó.
const allSvg = (await readdir(join(root, "content/svg"))).filter((f) => f.endsWith(".svg"));
const svgList = only.length ? allSvg.filter((f) => only.includes(f)) : allSvg;
for (const f of svgList) {
  where = `content/svg/${f}`;
  await S("Page.navigate", { url: base.replace("index.html", `content/svg/${f}`) });
  for (let k = 0; k < 50 && (await ev("document.readyState").catch(() => "")) !== "complete"; k++) await sleep(50);
  const found = await ev(`(() => {
    const svg = document.documentElement, box = svg.getBoundingClientRect();
    const T = [...document.querySelectorAll("text")].filter((t) => t.textContent.trim() && t.getAttribute("visibility") !== "hidden")
      .map((t) => ({ s: t.textContent.trim().slice(0, 40), r: t.getBoundingClientRect(), col: t.getAttribute("x") + "|" + getComputedStyle(t).textAnchor + "|" + getComputedStyle(t).fontSize })).filter((x) => x.r.width && x.r.height);
    const out = [];
    // Hộp chữ gồm cả khoảng trên/dưới dòng: hai dòng của cùng một khối (cùng x, cùng căn lề, cùng cỡ chữ) chồng vài px là bình thường,
    // chỉ báo khi chồng > 35% chiều cao. Chữ khác khối (vd số bước đè nhãn) báo ngay khi chồng > 3px.
    const hit = (a, b) => Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left) > 3 &&
      Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top) > (a.col === b.col ? Math.max(3, 0.35 * Math.min(a.r.height, b.r.height)) : 3);
    for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) if (hit(T[i], T[j])) out.push("chữ “" + T[i].s + "” đè chữ “" + T[j].s + "”");
    T.forEach((x) => { if (x.r.left < box.left - 2 || x.r.right > box.right + 2 || x.r.top < box.top - 2 || x.r.bottom > box.bottom + 2) out.push("chữ “" + x.s + "” tràn khỏi khung"); });
    return out;
  })()`).catch((e) => ["không đọc được: " + e.message]);
  found.forEach((m) => errors.push(`${where} → ${m}`));
}

console.log(`e2e: ${5 + ids.t.length + ids.p.length + ids.s.length} trang, ${stepped} variant sim, ${svgList.length} SVG, ${((Date.now() - t0) / 1000).toFixed(0)} giây`);
ws.close(); chrome.kill(); server.close(); await sleep(300); await rm(prof, { recursive: true, force: true }).catch(() => {});
if (errors.length) { console.error(errors.join("\n") + `\n\n✗ ${errors.length} lỗi`); process.exit(1); }
console.log("✓ không có lỗi");
