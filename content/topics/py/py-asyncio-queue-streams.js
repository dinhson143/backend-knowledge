// Khối code (D13) đã chạy bằng `python -I -X utf8` trên CPython 3.14.6 (Windows), chỉ dùng stdlib; output lấy từ lần chạy đó.
// Ranh giới: mẫu producer–consumer với thread và lock ở conc-producer-consumer; bounded queue + N worker, semaphore
// ở async-backpressure. Bài này chỉ dạy phần riêng của asyncio: Queue không timeout, không thread-safe,
// shutdown 3.13, và streams (open_connection, start_server, drain, limit, EOF).
BK.topic({
  id: "py-asyncio-queue-streams",
  track: "py",
  section: "py-concurrency",
  title: "asyncio Queue & Streams",
  goal: "Viết server TCP bằng asyncio streams, đẩy việc qua Queue có giới hạn và tắt êm",
  needs: ["py-asyncio", "async-backpressure"],
  tldr: {
    t: "`asyncio.Queue(maxsize)` nối coroutine sinh việc và worker: đầy thì `await put()` chờ. **Streams** (`start_server`, `open_connection`) cho cặp `StreamReader`/`StreamWriter`; mỗi `write()` đi kèm `await drain()`. Từ 3.13, `Queue.shutdown()` dừng worker không cần sentinel.",
    why: "`maxsize <= 0` là vô hạn; Queue không có tham số `timeout`, cần thì bọc bằng `asyncio.wait_for()` (https://docs.python.org/3/library/asyncio-queue.html). `drain()` chặn khi buffer ghi vượt high watermark, nên peer đọc chậm sẽ làm bên ghi chậm theo (https://docs.python.org/3/library/asyncio-stream.html).",
  },
  story: {
    problem: "Server nhận log qua TCP, mỗi dòng ghi DB ngay trong handler; DB chậm thì mọi kết nối cùng treo.",
    idea: "Handler chỉ đọc dòng rồi `put` vào Queue có giới hạn; vài worker ghi DB; tắt thì `join()` rồi `shutdown()`.",
    tradeoff: "Queue nằm trong RAM của một process: crash là mất việc đang chờ; cần bền thì dùng broker.",
  },
  diagrams: [
    {
      src: "content/svg/py-asyncio-queue-streams-server.svg",
      caption: "Handler đọc dòng từ StreamReader và put vào Queue maxsize=2 cho ba worker; Queue đầy thì handler ngừng đọc socket, tắt êm bằng join() rồi shutdown().",
      source: "https://docs.python.org/3/library/asyncio-queue.html",
    },
  ],
  table: {
    head: ["Thao tác", "Queue đầy hoặc rỗng", "Sau `shutdown()`"],
    rows: [
      {
        cells: ["`await put(x)`", "Đầy thì chờ tới khi có chỗ", "Ném `QueueShutDown`, kể cả task đang chờ"],
        why: "Task đang bị chặn ở `put()` được đánh thức và nhận `QueueShutDown` (https://docs.python.org/3/library/asyncio-queue.html). Chọn `maxsize` và số worker: xem Backpressure trong code.",
      },
      ["`put_nowait(x)`", "Đầy thì ném `QueueFull`", "Ném `QueueShutDown`"],
      {
        cells: ["`await get()`", "Rỗng thì chờ", "Lấy nốt phần còn lại, hết thì ném `QueueShutDown`"],
        why: "Với `immediate=True`, queue bị xả rỗng ngay, `get()` đang chờ nhận `QueueShutDown` và bộ đếm việc chưa xong giảm theo số phần tử bị xả (https://docs.python.org/3/library/asyncio-queue.html).",
      },
      {
        cells: ["`await join()`", "Chờ tới khi mọi phần tử có `task_done()`", "Mở khi đếm về 0"],
        why: "Mỗi `put` tăng bộ đếm, mỗi `task_done()` giảm; gọi `task_done()` thừa ném `ValueError` (https://docs.python.org/3/library/asyncio-queue.html). `immediate=True` có thể mở `join()` dù việc chưa làm.",
      },
    ],
  },
  points: [
    {
      t: "**`asyncio.Queue` không thread-safe**: chỉ dùng giữa coroutine trong cùng event loop.",
      why: "Tài liệu ghi rõ class này không thread-safe (https://docs.python.org/3/library/asyncio-queue.html). Giữa các thread thì dùng `queue.Queue`. Xem Producer–Consumer.",
    },
    {
      t: "**`write()` không chờ; `await drain()` mới là chỗ chịu backpressure** từ socket.",
      why: "`write()` ghi ngay nếu được, không thì đẩy vào buffer nội bộ. `drain()` chờ buffer xuống low watermark khi đã vượt high watermark (https://docs.python.org/3/library/asyncio-stream.html). Dưới high watermark nó trả về ngay mà không nhường event loop.",
    },
    {
      t: "**`readline()` trả `b\"\"` khi peer đóng**: vòng đọc dừng ở chuỗi rỗng, không phải ở exception.",
      why: "EOF mà buffer rỗng thì trả `bytes` rỗng; EOF giữa dòng thì trả phần đã đọc (https://docs.python.org/3/library/asyncio-stream.html). `readexactly(n)` thì ném `IncompleteReadError`, phần đã đọc nằm ở `.partial`.",
    },
    {
      t: "**`limit` mặc định 64 KiB** chặn một dòng dài vô hạn chiếm hết RAM.",
      why: "`readuntil()` vượt limit ném `LimitOverrunError` và giữ dữ liệu trong buffer (https://docs.python.org/3/library/asyncio-stream.html). Chạy thử với `start_server(..., limit=16)`: dòng 40 byte làm `readline()` ném `ValueError`.",
    },
    {
      t: "**Đóng kết nối bằng `close()` rồi `await wait_closed()`** để dữ liệu còn trong buffer được gửi hết.",
      why: "`wait_closed()` chờ tới khi connection bên dưới đóng xong, đảm bảo đã flush trước khi thoát (https://docs.python.org/3/library/asyncio-stream.html).",
    },
    {
      t: "**Thứ tự tắt êm**: ngừng nhận việc mới, `await q.join()`, rồi `q.shutdown()` cho worker thoát.",
      why: "`shutdown()` mặc định `immediate=False` cho worker lấy nốt phần còn lại; `QueueShutDown` chỉ ném khi queue đã rỗng, nên worker thoát vòng `get()` gọn (https://docs.python.org/3/library/asyncio-queue.html). Trước 3.13 phải dùng sentinel, hoặc `task.cancel()` từng worker sau `join()` như ví dụ trong docs.",
    },
  ],
  sections: [
    {
      title: "Một dòng đi qua server",
      flow: true,
      points: [
        {
          t: "**Client ghi rồi drain** — `write()` không chờ; `await drain()` chờ khi buffer ghi vượt high watermark.",
          why: "`drain()` chờ buffer xuống low watermark (https://docs.python.org/3/library/asyncio-stream.html). Dưới high watermark nó trả về ngay.",
        },
        {
          t: "**Handler đọc từng dòng** — `readline()` trả `b\"\"` khi client đóng chiều ghi, vòng đọc dừng ở đó.",
          why: "EOF mà buffer rỗng thì trả `bytes` rỗng (https://docs.python.org/3/library/asyncio-stream.html). `limit` mặc định 64 KiB chặn dòng dài vô hạn.",
        },
        {
          t: "**Put vào Queue có giới hạn** — Queue đầy thì `await q.put()` chờ, handler ngừng đọc socket.",
          why: "Client gửi nhanh bị chậm lại theo tốc độ worker: đó là backpressure (https://docs.python.org/3/library/asyncio-queue.html). Queue không giới hạn thì RAM tăng thay vì client chậm lại.",
        },
        {
          t: "**Trả lời client** — handler ghi `ok` rồi `await drain()` sau mỗi dòng.",
          why: "`drain()` là chỗ handler chịu backpressure khi client đọc chậm (https://docs.python.org/3/library/asyncio-stream.html).",
        },
        {
          t: "**Worker lấy việc và báo xong** — `await q.get()`, xử lý, rồi `task_done()` trong `finally`.",
          why: "Mỗi `put` tăng bộ đếm, mỗi `task_done()` giảm; đặt trong `finally` để `join()` không chờ mãi khi xử lý lỗi (https://docs.python.org/3/library/asyncio-queue.html).",
        },
        {
          t: "**Tắt êm** — ngừng nhận kết nối, `await q.join()`, rồi `q.shutdown()` cho worker nhận `QueueShutDown`.",
          why: "`shutdown()` mặc định cho worker lấy nốt phần còn lại; `QueueShutDown` chỉ ném khi queue đã rỗng (https://docs.python.org/3/library/asyncio-queue.html). Có từ 3.13.",
        },
      ],
    },
    {
      title: "Server TCP đẩy dòng vào Queue, ba worker xử lý",
      intro: "Handler đọc từng dòng và `put` vào queue `maxsize=2`. Hai client gửi tổng 10 dòng; tắt server, chờ `join()`, rồi `shutdown()` để worker thoát.",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "from functools import partial",
          "",
          "async def worker(q, results):",
          "    while True:",
          "        try:",
          "            line = await q.get()",
          ["        except asyncio.QueueShutDown:", "3.13+: queue đã shutdown và rỗng thì thoát."],
          "            return",
          "        try:",
          "            await asyncio.sleep(0.01)",
          "            results.append(line.upper())",
          "        finally:",
          ["            q.task_done()", "Trong `finally` để `join()` không chờ mãi khi xử lý lỗi."],
          "",
          "async def handle(q, reader, writer):",
          ["    while line := await reader.readline():", "`b\"\"` khi client đóng chiều ghi: thoát vòng."],
          ["        await q.put(line.decode().strip())", "Queue đầy thì handler chờ, ngừng đọc socket."],
          "        writer.write(b\"ok\\n\")",
          "        await writer.drain()",
          "    writer.close()",
          "    await writer.wait_closed()",
          "",
          "async def client(port, n):",
          "    reader, writer = await asyncio.open_connection(\"127.0.0.1\", port)",
          "    for i in range(n):",
          "        writer.write(f\"msg-{i}\\n\".encode())",
          "        await writer.drain()",
          "        assert await reader.readline() == b\"ok\\n\"",
          ["    writer.write_eof()", "Báo server hết dữ liệu, server `readline()` nhận `b\"\"`."],
          "    assert await reader.read() == b\"\"",
          "    writer.close()",
          "    await writer.wait_closed()",
          "",
          "async def main():",
          ["    q = asyncio.Queue(maxsize=2)", "Có giới hạn: đầy thì `put` chờ."],
          "    results = []",
          ["    server = await asyncio.start_server(partial(handle, q), \"127.0.0.1\", 0)", "Cổng 0: hệ điều hành chọn cổng trống."],
          "    port = server.sockets[0].getsockname()[1]",
          "    async with asyncio.TaskGroup() as tg:",
          "        for _ in range(3):",
          "            tg.create_task(worker(q, results))",
          ["        async with server:", "Ra khỏi khối thì server đóng, ngừng nhận kết nối."],
          "            await asyncio.gather(client(port, 5), client(port, 5))",
          ["        await q.join()", "Chờ mọi dòng có `task_done()`."],
          ["        q.shutdown()", "Worker đang chờ `get()` nhận `QueueShutDown`, TaskGroup kết thúc."],
          ["    print(len(results), sorted(results)[:3])", "→ `10 ['MSG-0', 'MSG-0', 'MSG-1']`."],
          "    try:",
          "        q.put_nowait(\"late\")",
          "    except asyncio.QueueShutDown:",
          ["        print(\"QueueShutDown\")", "→ `QueueShutDown`: queue đã shutdown không nhận thêm."],
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    "Hỏi \"tắt worker asyncio thế nào?\": đáp ngừng nhận, `join()`, rồi `shutdown()` (3.13+), hoặc sentinel hay `cancel()`.",
  ],
  cards: [
    ["Chờ `get()` tối đa 1 giây trên `asyncio.Queue` viết thế nào?", "`await asyncio.wait_for(q.get(), 1)`; Queue của asyncio không có tham số `timeout`."],
    ["Vì sao gọi `await writer.drain()` sau `write()`?", "`write()` chỉ đẩy vào buffer; `drain()` chờ khi buffer vượt high watermark, nên peer chậm làm bên ghi chậm theo."],
    ["Sau `q.shutdown()` mặc định, `get()` còn lấy được phần tử không?", "Được, lấy nốt phần còn lại; queue rỗng rồi thì `get()` ném `QueueShutDown`."],
  ],
});
