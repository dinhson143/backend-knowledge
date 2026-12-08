// Khối code theo D13. Khối Pydantic đã chạy (Pydantic 2.13, CPython 3.14.6); khối FastAPI chỉ compile vì
// máy viết bài không cài FastAPI; hành vi `async def` vs `def` đã đo lại trên Starlette 1.3 (nền của FastAPI) (D211).
// API theo FastAPI hiện tại: lifespan thay on_event (deprecated), Annotated + Depends, Pydantic v2.
BK.topic({
  id: "py-fastapi",
  track: "py",
  section: "py-backend",
  title: "FastAPI in Depth",
  goal: "Chọn async def hay def, dùng Depends, lifespan và biết giới hạn của BackgroundTasks",
  needs: ["py-wsgi-asgi", "py-decorators"],
  tldr: {
    t: "**`async def`** chạy trên event loop, cấm blocking; **`def`** chạy trong threadpool 40 thread. `Depends` cache trong một request, `lifespan` mở resource theo app, `BackgroundTasks` mất khi process chết.",
    why: "Endpoint `def` chạy trong threadpool rồi được await (https://fastapi.tiangolo.com/async/); pool mặc định 40 token (https://starlette.dev/threadpool/). Background task chạy trong process web (https://fastapi.tiangolo.com/tutorial/background-tasks/).",
  },
  story: {
    problem: "Đổi endpoint sang `async def` nhưng giữ driver PostgreSQL đồng bộ, p99 tăng vọt và `/health` fail theo.",
    idea: "Thư viện đồng bộ thì khai báo `def`; việc bắt buộc xảy ra đưa vào job queue bền.",
    tradeoff: "Threadpool chỉ 40 chỗ; async hoàn toàn cần driver async; job queue cần broker và worker.",
  },
  diagrams: [
    {
      src: "content/svg/py-fastapi-request-lifecycle.svg",
      caption: "Lifespan mở resource một lần; Depends cache theo request; async def chạy trên loop, def trong threadpool 40 token; teardown và BackgroundTasks chạy sau response.",
      source: "https://fastapi.tiangolo.com/async/",
    },
  ],
  table: {
    head: ["Endpoint khai báo", "Bên trong gọi", "Chuyện gì xảy ra"],
    rows: [
      ["`async def`", "`await` thư viện async (asyncpg, `httpx.AsyncClient`)", "Đúng: loop phục vụ request khác khi chờ"],
      { cells: ["`async def`", "Thư viện đồng bộ (`requests`, psycopg2, `time.sleep`)", "**Sai**: chặn loop, mọi request đứng chờ"], why: "Đo trên Starlette 1.3: 4 request vào `async def` có `time.sleep(0.5)` mất 2,0 s; khai báo `def` mất 0,5 s (https://fastapi.tiangolo.com/async/)." },
      ["`def`", "Thư viện đồng bộ", "Đúng: chạy trong threadpool, giới hạn số thread"],
      ["`def`", "Hàm `async`", "Không `await` được; giữ `async def`"],
      { cells: ["`async def`", "Tính toán nặng CPU", "Chặn loop; đẩy sang process pool"], why: "Threadpool không giúp CPU-bound vì GIL; xem WSGI, ASGI & Worker Models." },
    ],
  },
  sections: [
    {
      title: "Một request đi qua worker FastAPI",
      intro: "Năm bước theo các số trên sơ đồ; bước 1 chạy một lần mỗi process, các bước sau lặp lại cho từng request.",
      flow: true,
      points: [
        {
          t: "**Lifespan mở resource** — pool DB, httpx client tạo trước khi nhận request; phần sau `yield` đóng chúng khi app tắt.",
          why: "Lifespan chạy một lần mỗi process và chỉ cho app chính; `@app.on_event` đã deprecated (https://fastapi.tiangolo.com/advanced/events/).",
        },
        {
          t: "**Giải `Depends`** — mỗi dependency chạy một lần trong request, kết quả dùng chung cho mọi chỗ xin nó.",
          why: "Kết quả được cache cho các dependant trong cùng request (https://fastapi.tiangolo.com/tutorial/dependencies/sub-dependencies/), nên ba dependency cùng xin `get_conn` dùng chung một connection.",
        },
        {
          t: "**Chạy endpoint** — `async def` chạy trên event loop; `def` chạy trong threadpool 40 token.",
          why: "Lời gọi blocking trong `async def` chặn mọi request của worker; `def` thì mỗi lời gọi giữ một token tới khi xong (https://fastapi.tiangolo.com/async/, https://starlette.dev/threadpool/).",
        },
        {
          t: "**Gửi response** — rồi teardown phần sau `yield` của dependency, mặc định sau khi response đã gửi.",
          why: "0.106.0 từng chạy teardown trước khi gửi để không giữ resource, nhưng `StreamingResponse` mất session đang dùng; 0.118.0 đổi lại. Muốn dọn trước khi gửi thì dùng `scope=\"function\"` (từ 0.121.0) (https://fastapi.tiangolo.com/advanced/advanced-dependencies/). Dependency bắt exception mà không `raise` lại thì client nhận 500 và server không có log.",
        },
        {
          t: "**BackgroundTasks chạy sau response** — trong cùng process web, không retry, không lưu bền.",
          why: "Restart hay deploy giữa chừng là mất việc; việc bắt buộc phải xảy ra thì đưa vào job queue có broker giữ job tới khi worker xác nhận (https://fastapi.tiangolo.com/tutorial/background-tasks/).",
        },
      ],
    },
    {
      title: "Lifespan, Depends có yield, Pydantic model",
      code: {
        lang: "python",
        lines: [
          "from contextlib import asynccontextmanager",
          "from typing import Annotated",
          "from fastapi import Depends, FastAPI, HTTPException",
          "from pydantic import BaseModel",
          "",
          "@asynccontextmanager",
          "async def lifespan(app: FastAPI):",
          ["    app.state.pool = await create_pool(DB_URL)", "Trước `yield`: một lần mỗi process, trước request đầu."],
          "    yield",
          ["    await app.state.pool.close()", "Sau `yield`: khi server tắt."],
          "",
          ["app = FastAPI(lifespan=lifespan)", "Có `lifespan` thì `on_event(\"startup\")` không chạy nữa."],
          "",
          "async def get_conn():",
          ["    async with app.state.pool.acquire() as conn:", "Mỗi request mượn một connection."],
          ["        yield conn", "Mặc định code sau `yield` chạy sau khi gửi response."],
          "",
          "class OrderIn(BaseModel):",
          "    sku: str",
          "    qty: int",
          "",
          "class OrderOut(BaseModel):",
          "    id: int",
          "    sku: str",
          "",
          ["@app.post(\"/orders\", response_model=OrderOut)", "Trường ngoài `OrderOut` không ra client."],
          "async def create_order(",
          ["    order: OrderIn,", "Body sai kiểu thì trả lỗi, handler không chạy."],
          "    conn: Annotated[object, Depends(get_conn)],",
          "):",
          "    if order.qty > 100:",
          "        raise HTTPException(status_code=400, detail=\"qty quá lớn\")",
          "    row = await conn.fetchrow(INSERT_SQL, order.sku, order.qty)",
          "    return dict(row)",
        ],
      },
      points: [
        {
          t: "**`Depends` nhận hàm, không gọi hàm** — `Depends(get_conn)`, không `Depends(get_conn())`.",
          why: "FastAPI gọi dependency mỗi request và gán kết quả vào tham số (https://fastapi.tiangolo.com/tutorial/dependencies/). `Annotated` được khuyên dùng từ 0.95.0.",
        },
        {
          t: "**Cache trong một request** — `get_current_user` dùng ở nhiều chỗ chỉ chạy một lần mỗi request; `use_cache=False` để chạy lại. Không cache giữa request.",
          why: "Kết quả cache cho các dependant trong request (https://fastapi.tiangolo.com/tutorial/dependencies/sub-dependencies/). Nhờ vậy ba dependency dùng chung **một** connection.",
        },
        {
          t: "**Dependency có `yield`** — teardown mặc định chạy **sau khi gửi response**; `scope=\"function\"` (0.121.0) chạy trước. Bắt exception thì phải `raise` lại.",
          why: "0.106.0 và 0.118.0 từng đổi qua lại vì `StreamingResponse` (https://fastapi.tiangolo.com/advanced/advanced-dependencies/). Nuốt lỗi thì client nhận 500 mà server không có log (https://fastapi.tiangolo.com/tutorial/dependencies/dependencies-with-yield/).",
        },
        {
          t: "**Lifespan một lần mỗi process**, chỉ cho app chính; `@app.on_event` đã deprecated và không chạy khi có `lifespan` (https://fastapi.tiangolo.com/advanced/events/).",
          why: "Client HTTP dùng chung cho mọi request cũng mở ở đây: xem HTTP Client: httpx, Pool & Timeout.",
        },
      ],
    },
    {
      title: "Pydantic v2: validate, chuẩn hoá, báo lỗi",
      code: {
        lang: "python",
        lines: [
          "from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator",
          "",
          "class OrderIn(BaseModel):",
          ["    model_config = ConfigDict(extra=\"forbid\")", "v2 thay `class Config`; `forbid`: trường lạ là lỗi."],
          "    sku: str = Field(min_length=1)",
          "    qty: int = Field(gt=0)",
          "    coupon: str | None = None",
          "",
          ["    @field_validator(\"sku\")", "Thay `@validator`; mặc định chạy sau khi kiểm kiểu."],
          "    @classmethod",
          "    def upper_sku(cls, v: str) -> str:",
          "        return v.upper()",
          "",
          ["o = OrderIn.model_validate({\"sku\": \"ab-1\", \"qty\": \"3\"})", "Thay `parse_obj`; lax mode đổi `\"3\"` thành `3`."],
          ["print(o.model_dump())", "→ `{'sku': 'AB-1', 'qty': 3, 'coupon': None}`."],
          "",
          "try:",
          "    OrderIn.model_validate({\"sku\": \"\", \"qty\": 0, \"price\": 1})",
          "except ValidationError as e:",
          ["    print([(x[\"loc\"], x[\"type\"]) for x in e.errors()])", "→ `string_too_short`, `greater_than`, `extra_forbidden`."],
        ],
      },
      points: [
        {
          t: "**Lax mode mặc định** — `\"3\"` thành `3`. `strict=True` thì báo `int_type`.",
          why: "https://pydantic.dev/docs/validation/latest/concepts/strict_mode/. Nhờ lax mode, `?page=2` thành `int` mà không cần code. Strict mode và validator mode: xem Pydantic v2: Validators & Serialization.",
        },
        "**Đổi tên v1 → v2** — `model_validate`, `model_dump`, `model_dump_json`, `field_validator`, `model_validator`, `model_config`, `from_attributes` (https://pydantic.dev/docs/validation/latest/get-started/migration/).",
      ],
    },
    {
      title: "Test: TestClient và dependency_overrides",
      code: {
        lang: "python",
        lines: [
          "from fastapi.testclient import TestClient",
          "from app.main import app, get_conn",
          "",
          "class FakeConn:",
          "    async def fetchrow(self, sql, sku, qty):",
          "        return {\"id\": 1, \"sku\": sku}",
          "",
          "async def fake_conn():",
          "    yield FakeConn()",
          "",
          ["def test_create_order():", "Test `def` thường; `TestClient` tự chạy app async."],
          ["    app.dependency_overrides[get_conn] = fake_conn", "Khoá là dependency gốc."],
          ["    with TestClient(app) as client:", "Có `with` thì lifespan chạy, `create_pool` thật vẫn được gọi. Không cần DB thì bỏ `with`."],
          "        r = client.post(\"/orders\", json={\"sku\": \"a\", \"qty\": 1})",
          "    assert r.status_code == 200",
          "    assert r.json() == {\"id\": 1, \"sku\": \"a\"}",
          ["    app.dependency_overrides = {}", "Xoá override; đặt trong fixture thì chắc hơn."],
        ],
      },
      points: [
        {
          t: "**`dependency_overrides` thay cho `patch`**, không sợ patch sai chỗ.",
          why: "Khoá là dependency gốc nên không phụ thuộc chỗ import (https://fastapi.tiangolo.com/advanced/testing-dependencies/). Lifespan chỉ chạy khi dùng `with TestClient(app)` (https://fastapi.tiangolo.com/advanced/testing-events/); `httpx.AsyncClient` với `ASGITransport` thì không chạy lifespan (https://fastapi.tiangolo.com/advanced/async-tests/).",
        },
      ],
    },
  ],
  points: [
    {
      t: "**`BackgroundTasks`** — chạy sau response, cùng process web. Không retry, không lưu bền: restart hay deploy giữa chừng là mất.",
      why: "Docs khuyên việc nặng dùng Celery (https://fastapi.tiangolo.com/tutorial/background-tasks/). Broker của job queue giữ job tới khi worker xác nhận.",
    },
    {
      t: "**Threadpool 40 token** dùng chung cho endpoint, dependency và background task `def`.",
      why: "Mỗi lời gọi `def` chiếm một token cho tới khi xong, nên DB chậm có thể chiếm hết 40 token và request mới phải xếp hàng. Tăng được qua `total_tokens` nhưng tốn RAM (https://starlette.dev/threadpool/, https://anyio.readthedocs.io/en/stable/threads.html).",
    },
    {
      t: "**Hàm tự gọi không vào threadpool**: `def` blocking gọi trong `async def` vẫn chặn loop.",
      why: "Chỉ endpoint và dependency do FastAPI gọi mới được đẩy vào threadpool. Hàm tiện ích bạn gọi tay thì chạy ngay trên loop, nên bọc bằng `asyncio.to_thread` (https://fastapi.tiangolo.com/async/).",
    },
    "**`response_model` lọc output** — `password` không có trong `UserOut` thì không ra client; chặn rò dữ liệu nhạy cảm (https://fastapi.tiangolo.com/tutorial/response-model/).",
    "**WebSocket và SSE** có endpoint riêng (`@app.websocket`, `EventSourceResponse`). Xem WebSocket & SSE trong FastAPI.",
  ],
  tips: [
    "Câu background task mất khi restart: job queue bền có retry, task idempotent; đi cùng thay đổi DB thì dùng outbox.",
  ],
  cards: [
    ["Endpoint `async def` gọi driver DB đồng bộ thì sao?", "Chặn event loop, mọi request của worker chờ. Khai báo `def`, dùng driver async, hoặc `asyncio.to_thread`."],
    ["`Depends` cache thế nào?", "Trong một request, cùng dependency chạy một lần (trừ `use_cache=False`); không cache giữa request."],
    ["Background task mất khi restart, dùng gì thay?", "Job queue bền (Celery, RQ, SQS) có retry, task idempotent; cần nhất quán DB thì dùng outbox."],
  ],
  related: ["long-task"],
});
