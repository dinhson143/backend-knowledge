// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows) trong venv có fastapi 0.165.2,
// starlette 1.10.0, httpx 0.29.0. TestClient in thêm StarletteDeprecationWarning về httpx ra stderr; output dưới đây là stdout.
// Ranh giới: handshake, frame, close code, proxy ở net-websocket; chọn SSE hay WebSocket, fan-out giữa server ở pattern-realtime;
// gateway nhiều kết nối ở realtime-gateway-scale. Topic này chỉ giữ phần riêng của ASGI/FastAPI.
BK.topic({
  id: "py-websocket-sse",
  track: "py",
  section: "py-backend",
  title: "WebSocket & SSE trong FastAPI",
  goal: "Viết endpoint WebSocket và SSE, xử lý disconnect và broadcast qua nhiều worker",
  needs: ["py-fastapi", "net-websocket"],
  tldr: {
    t: "Endpoint WebSocket gọi **`accept()`**, lặp `receive_text()` rồi `send_text()`, và bắt **`WebSocketDisconnect`** khi client rời. SSE dùng `EventSourceResponse` với generator. Danh sách kết nối trong RAM chỉ đúng với **một process**.",
    why: "`receive_text()` ném `WebSocketDisconnect` khi kết nối đóng (https://fastapi.tiangolo.com/advanced/websockets/). `EventSourceResponse` có từ FastAPI 0.135.0 (https://fastapi.tiangolo.com/tutorial/server-sent-events/). Mỗi worker Uvicorn là một process riêng, nên kết nối ở worker A không thấy tin phát ở worker B (https://uvicorn.dev/settings/).",
  },
  story: {
    problem: "Chat chạy đúng ở máy dev; lên production với `--workers 4`, mỗi người chỉ thấy tin của người cùng worker.",
    idea: "Mỗi worker giữ kết nối của mình và nghe chung một kênh Redis Pub/Sub, nhận tin nào thì gửi cho kết nối cục bộ.",
    tradeoff: "Thêm Redis vào đường đi của mọi tin, và Pub/Sub mất tin khi worker rớt kết nối Redis.",
  },
  diagrams: [
    {
      src: "content/svg/py-websocket-sse-lifecycle.svg",
      caption: "Server ASGI chuyển handshake, message và disconnect thành event; endpoint `accept()`, lặp receive và send, bắt `WebSocketDisconnect`, dọn trong `finally`.",
      source: "https://asgi.readthedocs.io/en/latest/specs/www.html",
    },
    {
      src: "content/svg/py-websocket-sse-broadcast.svg",
      caption: "Mỗi worker chỉ thấy kết nối của mình; publish qua Redis Pub/Sub để mọi worker gửi tin cho kết nối cục bộ.",
      source: "https://fastapi.tiangolo.com/advanced/websockets/",
    },
  ],
  sections: [
    {
      title: "Vòng đời một kết nối WebSocket",
      intro: "Trong ASGI, server và app trao nhau event qua `receive()` và `send()`. FastAPI bọc các event đó thành method của `WebSocket`.",
      flow: true,
      points: [
        {
          t: "**Nhận `websocket.connect`** — server báo client đang handshake; app chọn chấp nhận hay từ chối.",
          why: "Event này đến khi client mở kết nối và handshake sắp xong (https://asgi.readthedocs.io/en/latest/specs/www.html). Dependency, `Header`, `Cookie`, `Query` chạy ở bước này như với endpoint HTTP (https://fastapi.tiangolo.com/advanced/websockets/).",
        },
        {
          t: "**Gọi `accept()` hoặc từ chối** — đóng trước khi accept thì server trả HTTP 403.",
          why: "ASGI quy định server phải từ chối handshake bằng 403 khi app gửi `websocket.close` trước `websocket.accept`; trình duyệt có thể chỉ thấy 1006 (https://asgi.readthedocs.io/en/latest/specs/www.html). FastAPI cho raise `WebSocketException(code=status.WS_1008_POLICY_VIOLATION)` từ dependency thay vì `HTTPException`.",
        },
        {
          t: "**Lặp receive rồi send** — mỗi `await receive_text()` chờ một message, nhường event loop cho kết nối khác.",
          why: "Một kết nối là một coroutine trên event loop, nên lời gọi blocking trong vòng lặp làm đứng mọi kết nối của worker đó. Xem asyncio Pitfalls & Debug Mode.",
        },
        {
          t: "**Bắt `WebSocketDisconnect`** — client rời thì lần `receive` kế tiếp ném lỗi này, kèm `code`.",
          why: "Server chuyển việc mất kết nối thành event `websocket.disconnect` có `code`; client không gửi code thì server đặt 1005 (https://asgi.readthedocs.io/en/latest/specs/www.html). `iter_text()` thì tự thoát vòng lặp khi gặp disconnect (https://starlette.dev/websockets/).",
        },
        {
          t: "**Dọn dẹp trong `finally`** — gỡ kết nối khỏi danh sách phòng, huỷ task phụ, đóng resource.",
          why: "Từ ASGI 2.4, `send()` lên kết nối đã đóng ném một lớp con của `OSError`; server cũ không bảo đảm (https://asgi.readthedocs.io/en/latest/specs/www.html). Không gỡ kết nối chết thì lần broadcast sau sẽ ném lỗi đó.",
        },
      ],
    },
    {
      title: "API cần nhớ",
      table: {
        head: ["API", "Làm gì", "Cần nhớ"],
        rows: [
          ["`await ws.accept()`", "Hoàn tất handshake, có thể chọn subprotocol.", "Chưa accept thì chưa gửi nhận được message."],
          ["`receive_text()`, `receive_json()`", "Chờ một message từ client.", "Ném `WebSocketDisconnect` khi client rời."],
          {
            cells: ["`async for m in ws.iter_text()`", "Duyệt message tới khi client rời.", "Thoát êm, không ném `WebSocketDisconnect`."],
            why: "Starlette: khi `WebSocketDisconnect` được raise, iterator sẽ thoát (https://starlette.dev/websockets/). Cần biết close code thì dùng `receive_text()` trong `try`.",
          },
          ["`send_text()`, `send_json()`", "Gửi một message xuống client.", "Gửi lên kết nối đã đóng thì ném exception."],
          {
            cells: ["`await ws.close(code=1000)`", "Chủ động đóng kết nối kèm mã.", "Mặc định code 1000, reason `None`."],
            why: "Chữ ký `close(code=1000, reason=None)` (https://starlette.dev/websockets/). Mã đóng hay gặp: xem WebSocket: handshake, frame, ping.",
          },
          {
            cells: ["`uvicorn --ws-max-size`", "Trần cỡ một message nhận vào.", "Mặc định 16 MiB, lớn hơn nhiều mức OWASP gợi ý."],
            why: "Uvicorn mặc định `--ws-max-size` 16777216 byte, `--ws-ping-interval` và `--ws-ping-timeout` 20 giây (https://uvicorn.dev/settings/). OWASP gợi ý trần thường 64 KB hoặc nhỏ hơn (https://cheatsheetseries.owasp.org/cheatsheets/WebSocket_Security_Cheat_Sheet.html).",
          },
        ],
      },
    },
    {
      title: "Broadcast khi chạy nhiều worker",
      points: [
        {
          t: "**`ConnectionManager` trong RAM** chỉ thấy kết nối của process đang chạy nó.",
          why: "Docs FastAPI nói ví dụ này chỉ chạy đúng khi có một process và gợi ý `encode/broadcaster` dựa trên Redis hoặc PostgreSQL (https://fastapi.tiangolo.com/advanced/websockets/). `--workers N` chạy N process, mặc định lấy `WEB_CONCURRENCY` hoặc 1 (https://uvicorn.dev/settings/).",
        },
        {
          t: "**Mỗi worker subscribe một kênh chung** rồi gửi tin nhận được cho kết nối cục bộ của nó.",
          why: "Redis Pub/Sub giao tin at-most-once: subscriber đang rớt mạng thì mất tin vĩnh viễn; cần bắt kịp thì dùng Redis Streams (https://redis.io/docs/latest/develop/pubsub/). Fan-out giữa server và bắt kịp sau reconnect: xem Realtime Updates.",
        },
        {
          t: "**Bọc `send` của từng peer trong `try`** để một kết nối chết không dừng cả vòng broadcast.",
          why: "`send()` lên kết nối đã đóng ném exception (https://asgi.readthedocs.io/en/latest/specs/www.html). Vòng `for peer in peers: await peer.send_text(...)` không bắt lỗi sẽ dừng ở peer chết và làm chết luôn handler của người gửi.",
        },
        {
          t: "**Client chậm cần hàng đợi riêng có giới hạn** để không kéo chậm người khác.",
          why: "Suy luận: `await send_text()` tuần tự trong một vòng lặp nghĩa là peer nhận chậm làm chậm mọi peer sau nó. Mẫu thường dùng là mỗi kết nối một `asyncio.Queue(maxsize)` và một task gửi; queue đầy thì đóng kết nối đó. Xem Realtime Gateway Ở Quy Mô Lớn.",
        },
      ],
    },
    {
      title: "SSE với EventSourceResponse",
      intro: "SSE là response HTTP `text/event-stream` để server đẩy một chiều. FastAPI lo định dạng, header và ping.",
      table: {
        head: ["Việc", "FastAPI làm gì", "Bạn phải tự làm"],
        rows: [
          {
            cells: ["Định dạng event", "`ServerSentEvent` có `data`, `event`, `id`, `retry`, `comment`.", "Chọn `id` tăng dần để resume được."],
            why: "`data` luôn được encode JSON, `raw_data` gửi nguyên văn, hai trường không dùng cùng lúc (https://fastapi.tiangolo.com/tutorial/server-sent-events/). Dòng trống kết thúc một event (https://html.spec.whatwg.org/multipage/server-sent-events.html).",
          },
          {
            cells: ["Giữ kết nối sống", "Gửi comment `ping` sau 15 giây không có event.", "Không cần tự viết heartbeat."],
            why: "Docs FastAPI ghi khoảng 15 giây (https://fastapi.tiangolo.com/tutorial/server-sent-events/). Spec HTML cũng gợi ý một dòng comment khoảng mỗi 15 giây cho proxy cũ (https://html.spec.whatwg.org/multipage/server-sent-events.html).",
          },
          {
            cells: ["Chống cache và buffer", "Đặt `Cache-Control: no-cache` và `X-Accel-Buffering: no`.", "Kiểm proxy khác ngoài Nginx cũng không buffer."],
            why: "FastAPI tự đặt hai header này: `no-cache` chặn cache, `X-Accel-Buffering: no` tắt buffer của proxy như Nginx (https://fastapi.tiangolo.com/tutorial/server-sent-events/). Proxy giữ buffer thì client nhận event dồn cục thay vì từng cái một.",
          },
          {
            cells: ["Resume sau reconnect", "Không tự phát lại event cũ.", "Đọc header `Last-Event-ID` rồi phát tiếp từ đó."],
            why: "Trình duyệt gửi `Last-Event-ID` khi reconnect (https://html.spec.whatwg.org/multipage/server-sent-events.html). FastAPI để app đọc nó bằng `Header()` (https://fastapi.tiangolo.com/tutorial/server-sent-events/). Trả 204 thì trình duyệt ngừng reconnect.",
          },
        ],
      },
    },
    {
      title: "Ví dụ: phòng chat, xác thực bằng message đầu, broadcast",
      code: {
        lang: "python",
        lines: [
          "from fastapi import FastAPI, WebSocket, WebSocketDisconnect, status",
          "from fastapi.testclient import TestClient",
          "",
          "app = FastAPI()",
          ["rooms: dict[str, set[WebSocket]] = {}", "Chỉ đúng với một process."],
          "",
          "@app.websocket(\"/ws/{room}\")",
          "async def chat(ws: WebSocket, room: str):",
          "    await ws.accept()",
          ["    if await ws.receive_text() != \"token-ok\":", "Token ở message đầu, không ở query string."],
          "        await ws.close(code=status.WS_1008_POLICY_VIOLATION)",
          "        return",
          "    peers = rooms.setdefault(room, set())",
          "    peers.add(ws)",
          "    try:",
          "        while True:",
          "            text = await ws.receive_text()",
          ["            for peer in list(peers):", "Duyệt bản sao: vòng lặp có thể gỡ peer khỏi `peers`."],
          "                try:",
          "                    await peer.send_text(f\"{room}: {text}\")",
          ["                except Exception:", "Peer đã đóng: gỡ nó và gửi tiếp cho người khác, handler của người gửi không chết theo."],
          "                    peers.discard(peer)",
          "    except WebSocketDisconnect as exc:",
          "        print(\"rời phòng, code\", exc.code)",
          "    finally:",
          "        peers.discard(ws)",
          "",
          "client = TestClient(app)",
          "with client.websocket_connect(\"/ws/a\") as a, client.websocket_connect(\"/ws/a\") as b:",
          "    a.send_text(\"token-ok\")",
          "    b.send_text(\"token-ok\")",
          "    a.send_text(\"hi\")",
          ["    print(a.receive_text(), \"|\", b.receive_text())", "→ `a: hi | a: hi`, rồi hai dòng `rời phòng, code 1000`."],
          "",
          "with client.websocket_connect(\"/ws/a\") as c:",
          "    c.send_text(\"sai\")",
          "    try:",
          "        c.receive_text()",
          "    except WebSocketDisconnect as exc:",
          ["        print(\"bị đóng, code\", exc.code)", "→ `bị đóng, code 1008`."],
        ],
      },
    },
    {
      title: "Ví dụ: SSE tiến độ job, resume bằng Last-Event-ID",
      code: {
        lang: "python",
        lines: [
          "from collections.abc import AsyncIterable",
          "from typing import Annotated",
          "from fastapi import FastAPI, Header",
          "from fastapi.sse import EventSourceResponse, ServerSentEvent",
          "from fastapi.testclient import TestClient",
          "",
          "app = FastAPI()",
          "JOBS = [\"queued\", \"running\", \"done\"]",
          "",
          "@app.get(\"/jobs/1/events\", response_class=EventSourceResponse)",
          "async def job_events(",
          "    last_event_id: Annotated[int | None, Header()] = None,",
          ") -> AsyncIterable[ServerSentEvent]:",
          ["    start = 0 if last_event_id is None else last_event_id + 1", "Phát tiếp sau event cuối client đã nhận."],
          "    for i in range(start, len(JOBS)):",
          "        yield ServerSentEvent(data={\"state\": JOBS[i]}, event=\"progress\", id=str(i))",
          "",
          "client = TestClient(app)",
          "with client.stream(\"GET\", \"/jobs/1/events\", headers={\"Last-Event-ID\": \"0\"}) as r:",
          ["    print(r.headers[\"content-type\"], r.headers[\"cache-control\"])", "→ `text/event-stream; charset=utf-8 no-cache`."],
          ["    print(r.read().decode())", "→ hai event `running` (id 1) và `done` (id 2), mỗi event kết bằng dòng trống."],
        ],
      },
    },
  ],
  tips: [
    "Bị hỏi \"scale chat FastAPI ra nhiều worker\": nói danh sách kết nối là cục bộ, rồi thêm Pub/Sub giữa các worker.",
    "Chỉ cần server đẩy xuống thì chọn SSE: chạy trên HTTP thường và trình duyệt tự reconnect.",
  ],
  cards: [
    ["Vì sao `ConnectionManager` trong RAM hỏng khi chạy `--workers 4`?", "Mỗi worker là process riêng có danh sách riêng; tin phát ở worker này không tới kết nối ở worker khác."],
    ["Đóng WebSocket trước `accept()` thì client nhận gì?", "Server từ chối handshake bằng HTTP 403; trình duyệt có thể chỉ báo close code 1006."],
    ["`receive_text()` và `iter_text()` khác gì khi client rời?", "`receive_text()` ném `WebSocketDisconnect` kèm code; `iter_text()` thoát vòng lặp êm, không ném."],
  ],
});
