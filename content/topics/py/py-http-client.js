// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows) với httpx 0.28.1; server là
// asyncio.start_server trên 127.0.0.1 nên không cần mạng. Output in ra lấy từ lần chạy đó.
// Ranh giới: pool nói chung ở io-connection-pool; retry, backoff, circuit breaker ở resilience; không chặn loop ở async-blocking-in-loop.
BK.topic({
  id: "py-http-client",
  track: "py",
  section: "py-backend",
  title: "HTTP Client: httpx, Pool & Timeout",
  goal: "Gọi API ngoài bằng một httpx client dùng chung, có timeout, giới hạn pool và kiểm status",
  needs: ["py-asyncio", "io-connection-pool"],
  tldr: {
    t: "Tạo **một `AsyncClient` cho cả app** để dùng lại connection. Đặt **timeout** theo bốn loại, giới hạn pool bằng `Limits`, và tự gọi **`raise_for_status()`**: httpx không ném lỗi khi gặp 4xx, 5xx.",
    why: "Gọi `httpx.get()` ở top-level mở connection mới cho mỗi request; `Client` giữ connection pool và dùng lại TCP connection (https://www.python-httpx.org/advanced/clients/). Response 404 hay 503 vẫn trả về bình thường cho tới khi gọi `raise_for_status()` (https://www.python-httpx.org/quickstart/).",
  },
  story: {
    problem: "Mỗi request tạo `AsyncClient` mới; tải tăng thì mỗi lời gọi tốn thêm TCP và TLS handshake.",
    idea: "Tạo một client lúc app khởi động, đóng lúc tắt, mọi handler dùng chung pool đó.",
    tradeoff: "Client dùng chung cần cấu hình timeout và limits cẩn thận vì mọi lời gọi tranh cùng pool.",
  },
  diagrams: [
    {
      src: "content/svg/py-http-client-timeouts.svg",
      caption: "Một lời gọi đi qua pool, connect, write và đọc từng chunk, mỗi chỗ một loại timeout; 4xx, 5xx phải tự gọi raise_for_status.",
      source: "https://www.python-httpx.org/advanced/timeouts/",
    },
  ],
  table: {
    head: ["Timeout", "Chờ việc gì", "Hết giờ ném"],
    rows: [
      ["connect", "Mở được socket tới host.", "`ConnectTimeout`"],
      {
        cells: ["read", "Nhận được một chunk dữ liệu.", "`ReadTimeout`"],
        why: "Tính cho từng chunk, không cho cả response (https://www.python-httpx.org/advanced/timeouts/). Server nhỏ giọt từng chunk thì request kéo dài mãi; cần hạn tổng thì bọc bằng `asyncio.timeout()` (https://docs.python.org/3/library/asyncio-task.html).",
      },
      ["write", "Gửi được một chunk dữ liệu.", "`WriteTimeout`"],
      {
        cells: ["pool", "Lấy được connection từ pool.", "`PoolTimeout`"],
        why: "Pool đầy thì request xếp hàng chờ connection rảnh; `pool` giới hạn thời gian chờ đó (https://www.python-httpx.org/advanced/timeouts/).",
      },
    ],
  },
  points: [
    {
      t: "**Timeout mặc định 5 giây** cho mỗi loại; `timeout=None` tắt hẳn, chỉ dùng khi có hạn ở tầng khác.",
      why: "httpx ném `TimeoutException` sau 5 giây không có hoạt động mạng (https://www.python-httpx.org/advanced/timeouts/). `httpx.Timeout(2.0, read=0.2)` đặt chung 2 giây và riêng read 0,2 giây.",
    },
    {
      t: "**Pool mặc định**: tối đa 100 connection, 20 connection keep-alive, connection rảnh quá 5 giây bị đóng.",
      why: "Đổi bằng `httpx.Limits(max_connections=..., max_keepalive_connections=..., keepalive_expiry=...)` (https://www.python-httpx.org/advanced/resource-limits/). Bên gọi nhận nhiều request hơn số connection thì phần dư chờ ở pool, nên đặt `pool` timeout ngắn để lộ lỗi sớm.",
    },
    {
      t: "**Không tạo client mỗi request** — dùng một client theo scope hoặc một client toàn cục, mở bằng `async with` hoặc đóng bằng `aclose()`.",
      why: "Docs khuyên không tạo nhiều client để được lợi từ connection pooling (https://www.python-httpx.org/async/). Quy ước thực hành trong FastAPI: mở client ở `lifespan`, đóng khi app tắt. Xem FastAPI in Depth.",
    },
    {
      t: "**`retries` chỉ cho lỗi kết nối** — transport thử lại `ConnectError`, `ConnectTimeout`, không thử lại read timeout hay 503.",
      why: "`httpx.AsyncHTTPTransport(retries=2)` chỉ phủ lỗi lúc mở connection (https://www.python-httpx.org/advanced/transports/). Thử lại read hay 503 cần thư viện như tenacity, và chỉ an toàn với request idempotent. Xem Timeout, Retry & Circuit Breaker.",
    },
    {
      t: "**Không tự theo redirect**: muốn theo thì bật `follow_redirects=True`.",
      why: "Mặc định httpx không theo redirect với mọi method (https://www.python-httpx.org/quickstart/), nên gọi API trả 301 sẽ nhận đúng response 301.",
    },
    {
      t: "**Stream body lớn** bằng `client.stream()` và `aiter_bytes()`; tự gửi `stream=True` thì phải `aclose()` response.",
      why: "Không đóng response ở chế độ stream thủ công thì connection không trả về pool và có thể leak (https://www.python-httpx.org/async/).",
    },
  ],
  sections: [
    {
      title: "Một lời gọi đi qua pool và bốn loại timeout",
      intro: "Sáu bước theo các số trên sơ đồ; mỗi chỗ chờ có một loại timeout riêng.",
      flow: true,
      points: [
        {
          t: "**Xin connection từ pool** — đủ `max_connections` đang bận thì chờ; quá hạn `pool` thì `PoolTimeout`.",
          why: "Pool mặc định tối đa 100 connection (https://www.python-httpx.org/advanced/resource-limits/); `PoolTimeout` báo hiệu gọi đồng thời nhiều hơn pool chịu được.",
        },
        {
          t: "**Mở connection nếu cần** — không có connection keep-alive thì mở TCP, TLS; quá hạn `connect` thì `ConnectTimeout`.",
          why: "`AsyncHTTPTransport(retries=...)` chỉ thử lại lỗi ở bước này như `ConnectError`, `ConnectTimeout` (https://www.python-httpx.org/advanced/transports/).",
        },
        {
          t: "**Gửi request** — mỗi chunk gửi đi bị giới hạn bởi `write` timeout.",
          why: "Timeout mặc định 5 giây cho mỗi loại; `httpx.Timeout(2.0, read=0.2)` đặt chung và riêng từng loại (https://www.python-httpx.org/advanced/timeouts/).",
        },
        {
          t: "**Đọc response từng chunk** — `read` timeout tính cho từng chunk, không cho cả body.",
          why: "Server nhỏ giọt từng chunk thì request kéo dài mãi mà không lần nào quá `read`; cần hạn tổng thì bọc bằng `asyncio.timeout()` (https://www.python-httpx.org/advanced/timeouts/).",
        },
        {
          t: "**Trả connection về pool** — sau khi body đã đọc xong; pool giữ tối đa 20 connection keep-alive, rảnh quá 5 giây thì đóng.",
          why: "Dùng lại connection là lý do tạo một client cho cả app (https://www.python-httpx.org/advanced/resource-limits/). Suy luận: request không stream như `client.get()` đọc hết body trước khi trả response nên connection rảnh ngay. Stream tự mở mà không `aclose()` thì connection không về pool.",
        },
        {
          t: "**Kiểm status** — gọi `raise_for_status()`; httpx không tự ném lỗi với 4xx, 5xx.",
          why: "Response 404 hay 503 trả về bình thường cho tới khi gọi `raise_for_status()`, lúc đó mới có `HTTPStatusError` (https://www.python-httpx.org/quickstart/).",
        },
      ],
    },
    {
      title: "Một client, ba lỗi hay gặp: 503, read timeout, pool đầy",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "import httpx",
          "",
          ["async def handle(reader, writer):", "Server HTTP tối giản trên 127.0.0.1: `/slow` trả sau 0,5 s, `/down` trả 503."],
          "    line = await reader.readline()",
          "    await reader.readuntil(b\"\\r\\n\\r\\n\")",
          "    if b\"/slow\" in line:",
          "        await asyncio.sleep(0.5)",
          "    status = b\"503 Service Unavailable\" if b\"/down\" in line else b\"200 OK\"",
          "    writer.write(b\"HTTP/1.1 \" + status + b\"\\r\\nContent-Length: 2\\r\\n\\r\\nok\")",
          "    await writer.drain()",
          "    writer.close()",
          "",
          "async def main():",
          "    server = await asyncio.start_server(handle, \"127.0.0.1\", 0)",
          "    base = f\"http://127.0.0.1:{server.sockets[0].getsockname()[1]}\"",
          ["    timeout = httpx.Timeout(2.0, read=0.2, pool=0.1)", "Chung 2 s; read 0,2 s; chờ pool 0,1 s."],
          ["    limits = httpx.Limits(max_connections=1)", "Pool một connection để thấy `PoolTimeout`."],
          "    async with httpx.AsyncClient(base_url=base, timeout=timeout, limits=limits) as client:",
          "        r = await client.get(\"/down\")",
          ["        print(r.status_code)", "→ `503`: không có exception nào."],
          "        try:",
          "            r.raise_for_status()",
          "        except httpx.HTTPStatusError as e:",
          ["            print(\"HTTPStatusError\", e.response.status_code)", "→ `HTTPStatusError 503`."],
          "        try:",
          "            await client.get(\"/slow\")",
          "        except httpx.ReadTimeout:",
          ["            print(\"ReadTimeout\")", "→ `ReadTimeout`: server chậm 0,5 s, read chỉ chờ 0,2 s."],
          "        results = await asyncio.gather(",
          ["            client.get(\"/slow\", timeout=httpx.Timeout(2.0, pool=0.1)),", "Giữ connection duy nhất trong 0,5 s."],
          ["            client.get(\"/\"),", "Chờ pool quá 0,1 s."],
          "            return_exceptions=True,",
          "        )",
          ["        print([type(x).__name__ for x in results])", "→ `['Response', 'PoolTimeout']`."],
          "    server.close()",
          "    await server.wait_closed()",
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Khi được hỏi gọi service ngoài: nói client dùng chung, bốn loại timeout, giới hạn pool, kiểm status, và retry chỉ cho request idempotent.",
  ],
  cards: [
    ["httpx có ném exception khi response là 500 không?", "Không. Response trả về bình thường; phải gọi `raise_for_status()` để nhận `HTTPStatusError`."],
    ["Read timeout 5 giây có chặn được request kéo dài 1 phút không?", "Không chắc. Read timeout tính cho từng chunk; cần hạn tổng thì bọc bằng `asyncio.timeout()`."],
    ["`PoolTimeout` báo hiệu gì?", "Mọi connection trong pool đang bận và request chờ quá hạn `pool`: tăng `max_connections` hoặc giảm số lời gọi đồng thời."],
  ],
});
