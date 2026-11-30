// Khối code theo D13; ba khối đã chạy trên CPython 3.14.6 (wsgiref; httpx 0.28 ASGITransport) (D211).
// Khái niệm event loop, I/O-bound/CPU-bound, thread pool, graceful shutdown: các bài CS được link, không viết lại.
BK.topic({
  id: "py-wsgi-asgi",
  track: "py",
  section: "py-backend",
  title: "WSGI, ASGI & Worker Models",
  goal: "Chọn WSGI hay ASGI và tính số process, thread, event loop cho app server Python",
  needs: ["py-asyncio", "py-threading-multiprocessing"],
  tldr: {
    t: "**WSGI**: mỗi request giữ một thread tới khi xong, đồng thời = process × thread. **ASGI**: coroutine trên **event loop**, giữ nghìn kết nối chờ I/O và WebSocket. Gunicorn cho WSGI, Uvicorn cho ASGI.",
    why: "WSGI app là callable trả iterable bytes (https://peps.python.org/pep-3333/). ASGI ra đời vì WebSocket không theo mẫu request/response (https://asgi.readthedocs.io/en/latest/specs/main.html).",
  },
  story: {
    problem: "4 worker `sync` cùng chờ API đối tác 3 giây, request trang chủ 5 ms phải xếp hàng 3 giây dù CPU rảnh.",
    idea: "Việc chờ I/O cần thêm chỗ chờ (thread, greenlet, event loop); việc nặng CPU mới cần thêm process.",
    tradeoff: "ASGI chỉ lợi khi cả đường đi async; một lệnh blocking chặn **mọi** request của worker.",
  },
  table: {
    head: ["", "WSGI (PEP 3333)", "ASGI (spec 3.0)"],
    rows: [
      ["App là gì", "`app(environ, start_response)` trả iterable bytes", "Coroutine `app(scope, receive, send)`"],
      { cells: ["Một kết nối được giữ bởi", "Một thread (hoặc greenlet) suốt request", "Một coroutine, nhả loop khi `await`"], why: "WSGI không có `await` nên thread chờ luôn khi app chờ I/O (https://peps.python.org/pep-3333/). ASGI `await` nhả event loop (https://asgi.readthedocs.io/en/latest/specs/main.html)." },
      ["Giao thức", "HTTP request/response", "HTTP, HTTP/2, WebSocket, `lifespan`"],
      ["Server hay gặp", "Gunicorn, uWSGI, mod_wsgi", "Uvicorn, Hypercorn, Daphne; Gunicorn với worker ASGI"],
      ["Framework", "Flask, Django (chế độ WSGI)", "FastAPI, Starlette, Django (chế độ ASGI)"],
    ],
  },
  table2Title: "Worker model: một request đang chờ I/O chiếm gì?",
  table2: {
    head: ["Cấu hình", "Request đồng thời mỗi worker", "Hợp cho", "Lưu ý"],
    rows: [
      { cells: ["Gunicorn `sync` (mặc định)", "1", "Request ngắn, có proxy đệm phía trước", "Client chậm giữ cả worker"], why: "Proxy đệm (nginx, HAProxy) nhận trọn request từ client chậm rồi mới chuyển (https://gunicorn.org/design/)." },
      { cells: ["Gunicorn `gthread` (`--threads N`)", "N thread", "App WSGI có I/O vừa phải", "Code phải thread-safe"], why: "`threads` > 1 với worker sync thì tự chuyển sang `gthread` (https://gunicorn.org/reference/settings/)." },
      { cells: ["Gunicorn `gevent`", "Hàng nghìn greenlet", "App WSGI cũ, long-polling", "Có thư viện cần vá (`psycogreen`)"], why: "Greenlet xử lý nghìn kết nối, hỗ trợ keep-alive, WebSocket (https://gunicorn.org/design/)." },
      { cells: ["Uvicorn (`--workers N`) hoặc Gunicorn + worker Uvicorn", "Hàng nghìn coroutine trên một loop", "App ASGI, I/O-bound, WebSocket", "Một lệnh blocking chặn cả worker"], why: "`--workers` mặc định lấy `WEB_CONCURRENCY`, không có thì 1 (https://uvicorn.dev/settings/). Gunicorn dùng `-k uvicorn_worker.UvicornWorker`; `uvicorn.workers` đã deprecated (https://uvicorn.dev/deployment/, https://pypi.org/project/uvicorn-worker/)." },
    ],
  },
  sections: [
    {
      title: "WSGI app tối giản (chỉ stdlib)",
      code: {
        lang: "python",
        lines: [
          "from wsgiref.simple_server import make_server",
          "",
          ["def app(environ, start_response):", "Gọi một lần mỗi request, trong thread của server."],
          ["    body = f\"hello {environ['PATH_INFO']}\".encode()", "`environ` là `dict` kiểu CGI."],
          "    start_response(\"200 OK\", [(\"Content-Type\", \"text/plain\"),",
          "                              (\"Content-Length\", str(len(body)))])",
          ["    return [body]", "Iterable bytes, không phải `str`; có `close()` thì server phải gọi."],
          "",
          "if __name__ == \"__main__\":",
          "    with make_server(\"\", 8000, app) as httpd:",
          ["        httpd.serve_forever()", "Chỉ để học. Production: `gunicorn module:app`."],
        ],
      },
    },
    {
      title: "ASGI app tối giản",
      code: {
        lang: "python",
        lines: [
          ["async def app(scope, receive, send):", "`scope` mô tả kết nối; `receive`/`send` trao đổi event."],
          ["    assert scope[\"type\"] == \"http\"", "App nhận cả `http`, `websocket`, `lifespan`."],
          ["    await receive()", "Event `http.request` chứa body."],
          "    body = f\"hello {scope['path']}\".encode()",
          ["    await send({\"type\": \"http.response.start\", \"status\": 200,", "Mọi event là `dict` có khoá `type`."],
          "                \"headers\": [(b\"content-type\", b\"text/plain\")]})",
          "    await send({\"type\": \"http.response.body\", \"body\": body})",
          "",
          "# chạy: uvicorn main:app --workers 4",
        ],
      },
      points: [
        {
          t: "**Lifespan chạy một lần mỗi process** — 4 worker thì startup chạy 4 lần, có 4 pool.",
          why: "Mỗi event loop có lifespan riêng (https://asgi.readthedocs.io/en/latest/specs/lifespan.html). Pool 20, 4 worker, 10 pod là 800 connection.",
        },
        {
          t: "**Startup lỗi phải gửi `lifespan.startup.failed`** — nếu chỉ ném exception, server **vẫn chạy tiếp**.",
          why: "Spec quy định vậy (https://asgi.readthedocs.io/en/latest/specs/lifespan.html); Uvicorn `--lifespan auto` chỉ log (https://uvicorn.dev/settings/). Starlette và FastAPI tự gửi `startup.failed` khi lifespan ném lỗi.",
        },
      ],
    },
    {
      title: "Một lệnh blocking chặn cả worker ASGI",
      code: {
        lang: "python",
        lines: [
          "import asyncio, time",
          "import httpx",
          "",
          "async def blocking(scope, receive, send):",
          ["    time.sleep(0.5)", "Chặn thread của event loop 0,5 s."],
          "    await send({\"type\": \"http.response.start\", \"status\": 200, \"headers\": []})",
          "    await send({\"type\": \"http.response.body\", \"body\": b\"ok\"})",
          "",
          "async def nonblocking(scope, receive, send):",
          ["    await asyncio.sleep(0.5)", "Nhả loop trong lúc chờ."],
          "    await send({\"type\": \"http.response.start\", \"status\": 200, \"headers\": []})",
          "    await send({\"type\": \"http.response.body\", \"body\": b\"ok\"})",
          "",
          "async def measure(app):",
          "    transport = httpx.ASGITransport(app=app)",
          "    async with httpx.AsyncClient(transport=transport, base_url=\"http://t\") as c:",
          "        start = time.perf_counter()",
          ["        await asyncio.gather(*(c.get(\"/\") for _ in range(4)))", "4 request đồng thời, một loop."],
          "        return round(time.perf_counter() - start, 1)",
          "",
          ["print(asyncio.run(measure(blocking)))", "→ `2.0`: chạy lần lượt."],
          ["print(asyncio.run(measure(nonblocking)))", "→ `0.5`: chờ cùng lúc."],
        ],
      },
    },
  ],
  points: [
    {
      t: "**Bao nhiêu worker?** — Gunicorn gợi ý bắt đầu `(2 × số core) + 1` rồi chỉnh theo đo; 4–12 worker thường đủ cho tải lớn.",
      why: "Docs không giải thích công thức (https://gunicorn.org/design/). Quá nhiều worker thì tranh CPU và mỗi process tốn RAM một bản app.",
    },
    {
      t: "**Kubernetes: một process mỗi container**, scale bằng replica thay vì `--workers`.",
      why: "Docs FastAPI khuyên vậy (https://fastapi.tiangolo.com/deployment/server-workers/). Orchestrator đã lo restart, health check và phân tải.",
    },
    {
      t: "**Worker treo bị giết** — im lặng quá `timeout` (30 giây) thì bị restart; khi deploy có `graceful_timeout` (30 giây) để làm xong request.",
      why: "Hai thiết lập ở https://gunicorn.org/reference/settings/. Việc dài đưa ra job queue, đừng tăng `timeout` vô hạn.",
    },
    {
      t: "**`max_requests` và `preload_app`** — restart worker sau N request để chặn rò chậm; nạp app trước fork để tiết kiệm RAM nhờ copy-on-write.",
      why: "https://gunicorn.org/reference/settings/. Connection DB và thread nền phải tạo sau fork, vì `fork` chỉ chép thread đang gọi.",
    },
    "**CPU-bound trong ASGI** — tính nặng trong `async def` chặn loop như `time.sleep`; đẩy sang `ProcessPoolExecutor` hoặc job queue, thread pool không cứu được vì GIL.",
    "**WSGI không có WebSocket chuẩn** — một lời gọi trả một response; dùng ASGI hoặc service riêng. `gevent` hỗ trợ nhưng ngoài chuẩn (https://asgi.readthedocs.io/en/latest/specs/main.html).",
  ],
  diagrams: [
    {
      src: "content/svg/py-wsgi-asgi-workers.svg",
      caption: "Worker WSGI giữ một thread cho mỗi request đang chờ I/O; worker ASGI giữ hàng nghìn coroutine trên một event loop nhưng một lệnh blocking chặn cả worker.",
      source: "https://gunicorn.org/design/",
    },
  ],
  tips: [
    "Câu \"bao nhiêu worker\": `(2 × core) + 1` chỉ là điểm bắt đầu; chỉnh theo CPU, p99, hàng chờ, RAM, và hỏi lại app I/O-bound hay CPU-bound.",
    "Tính connection DB phải nhân đủ: replica × worker × pool mỗi worker, so với `max_connections` của PostgreSQL.",
  ],
  cards: [
    ["Gunicorn nên chạy bao nhiêu worker?", "Bắt đầu `(2 × core) + 1`, chỉnh theo đo; trên Kubernetes thường 1 process mỗi container."],
    ["Một worker ASGI bị CPU-bound thì sao?", "Event loop bị chặn, mọi request của worker đứng chờ. Đẩy sang process pool hoặc job queue."],
    ["Lifespan startup chạy mấy lần khi có 4 worker?", "4 lần, mỗi process một pool riêng."],
  ],
});
