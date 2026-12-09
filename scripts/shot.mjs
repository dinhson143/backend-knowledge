// Chụp màn hình trang của site bằng Chrome headless, để review UI. Không cần cài gì thêm.
// Chạy: node scripts/shot.mjs <thư mục ảnh> "<hash>|<rộng>|<theme>|<tên>|<cả trang 0/1>|<js chạy trước khi chụp>" ...
//   ví dụ: node scripts/shot.mjs out "#/t/kafka|1440|light|kafka|1" "#/sims|390|dark|sims-m|0"
// Mỗi job: <rộng> < 600 thì giả lập mobile; theme là light hoặc dark; cả trang = 1 thì chụp tới 6000px.
// Phần js (tuỳ chọn, được chứa dấu |) chạy sau khi trang vẽ xong, ví dụ cuộn tới một mục hoặc mở một khối gập.
// Git Bash trên Windows: đặt MSYS_NO_PATHCONV=1, nếu không "#/t/x" bị đổi thành đường dẫn ổ đĩa.
// CHROME=<đường dẫn> nếu Chrome không ở chỗ mặc định.
import { createServer } from "node:http";
import { readFile, writeFile, mkdir, mkdtemp, rm } from "node:fs/promises";
import { existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, extname, normalize, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [outArg, ...jobs] = process.argv.slice(2);
if (!outArg || !jobs.length) { console.error('Cách dùng: node scripts/shot.mjs <thư mục ảnh> "<hash>|<rộng>|<theme>|<tên>|<0/1>|<js>" ...'); process.exit(2); }
const out = resolve(outArg);
await mkdir(out, { recursive: true });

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
const prof = await mkdtemp(join(tmpdir(), "bk-shot-"));
const chrome = spawn(chromePath, ["--headless=new", "--remote-debugging-port=0", "--window-size=1300,900", `--user-data-dir=${prof}`, "--no-first-run", "--hide-scrollbars", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
const wsUrl = await new Promise((ok, bad) => { let buf = ""; chrome.stderr.on("data", (d) => { buf += d; const m = buf.match(/DevTools listening on (ws:\/\/\S+)/); if (m) ok(m[1]); }); setTimeout(() => bad(new Error("Chrome không mở cổng debug")), 20000); });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// CDP tối giản (giống scripts/e2e.mjs)
const ws = new WebSocket(wsUrl); await new Promise((r) => (ws.onopen = r));
let seq = 0; const pend = new Map();
ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); } };
const send = (method, params = {}, sessionId) => new Promise((r) => { const id = ++seq; pend.set(id, r); ws.send(JSON.stringify({ id, method, params, sessionId })); });
const { result: { targetId } } = await send("Target.createTarget", { url: "about:blank" });
const { result: { sessionId } } = await send("Target.attachToTarget", { targetId, flatten: true });
const S = (m, p) => send(m, p, sessionId);
await S("Page.enable"); await S("Runtime.enable");

for (const job of jobs) {
  const parts = job.split("|");
  const [hash, w, theme = "light", name, full = "0"] = parts;
  const js = parts.slice(5).join("|");
  const width = +w || 1440;
  await S("Emulation.setDeviceMetricsOverride", { width, height: width < 600 ? 844 : 900, deviceScaleFactor: 1, mobile: width < 600 });
  // Theme lưu ở localStorage dạng JSON (ip.theme); đặt trước rồi mới mở trang
  await S("Page.navigate", { url: base });
  await sleep(500);
  await S("Runtime.evaluate", { expression: `localStorage.setItem("ip.theme", ${JSON.stringify(JSON.stringify(theme))})` });
  await S("Page.navigate", { url: `${base}?r=${Date.now()}${hash}` });
  await sleep(1500);
  if (js) { await S("Runtime.evaluate", { expression: js, awaitPromise: true }); await sleep(500); }
  let clip;
  if (full === "1") {
    const r = await S("Runtime.evaluate", { expression: "Math.min(document.documentElement.scrollHeight, 6000)", returnByValue: true });
    clip = { x: 0, y: 0, width, height: r.result.result.value, scale: 1 };
  }
  const shot = await S("Page.captureScreenshot", { format: "png", captureBeyondViewport: full === "1", ...(clip ? { clip } : {}) });
  const file = join(out, `${name || hash.replace(/\W+/g, "_")}.png`);
  await writeFile(file, Buffer.from(shot.result.data, "base64"));
  const h1 = await S("Runtime.evaluate", { expression: "(document.querySelector('h1') || {}).textContent || ''", returnByValue: true });
  console.log(`${file}  (${hash}, ${width}px, ${theme}): ${h1.result.result.value}`);
}
ws.close(); chrome.kill(); server.close(); await sleep(300); await rm(prof, { recursive: true, force: true }).catch(() => {});
