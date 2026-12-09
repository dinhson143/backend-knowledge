BK.topic({
  id: "async-sync-primitives",
  track: "cs",
  section: "cs-async",
  title: "Lock trong code async",
  goal: "Biết code async single-thread vẫn có race và khi nào cần asyncio.Lock",
  needs: ["conc-race-condition", "async-event-loop"],
  tldr: {
    t: "Event loop single-thread không có data race, nhưng **vẫn có race condition**: check-then-act **vắt qua một `await`** thì task khác chen vào giữa. Đoạn không có `await` thì tự atomic.",
    why: "Task chỉ nhường quyền ở `await` (https://docs.python.org/3/library/asyncio-dev.html). Giữa hai điểm `await` không ai chen được; qua `await` thì ai cũng chen được.",
  },
  story: {
    problem: "Cache miss: 100 request cùng thấy key vắng, cùng `await` gọi DB, DB nhận 100 query giống nhau.",
    idea: "Bảo vệ đoạn có `await` bằng `asyncio.Lock`, hoặc cho mọi request cùng chờ một Future chung.",
    tradeoff: "Lock async giữ qua I/O nên các task khác xếp hàng; giữ lâu là tự tạo nút cổ chai.",
  },
  diagrams: [
    {
      src: "content/svg/async-sync-primitives-single-flight.svg",
      caption: "Hai task cùng thấy cache miss trước `await` nên DB nhận hai query, còn single-flight cho task sau chờ chung Future của task đầu.",
      source: "https://docs.python.org/3/library/asyncio-sync.html",
    },
  ],
  table: {
    head: ["Primitive", "Dùng khi", "Python asyncio", "JavaScript"],
    rows: [
      {
        cells: ["Lock", "Đoạn check-then-act có `await` giữa", "`asyncio.Lock`", "Không có sẵn; tự xây bằng chuỗi Promise"],
        why: "Check-then-act có `await` ở giữa thì task khác chen vào được, nên cần lock bao cả đoạn. `asyncio.Lock` công bằng: task chờ trước được vào trước (https://docs.python.org/3/library/asyncio-sync.html).",
      },
      {
        cells: ["Semaphore", "Giới hạn số việc đồng thời", "`Semaphore`, `BoundedSemaphore`", "Pool N worker"],
        why: "`BoundedSemaphore` ném `ValueError` khi `release` nhiều hơn `acquire`, bắt được lỗi trả thừa (https://docs.python.org/3/library/asyncio-sync.html).",
      },
      {
        cells: ["Event", "Báo một lần cho nhiều task chờ", "`asyncio.Event`", "Một Promise dùng chung"],
        why: "`set()` đánh thức mọi task đang chờ; `wait()` trả về ngay nếu cờ đã bật (https://docs.python.org/3/library/asyncio-sync.html).",
      },
      {
        cells: ["Condition", "Chờ điều kiện trên trạng thái chung", "`asyncio.Condition` + `wait_for`", "Không có sẵn"],
        why: "`wait()` có thể trả về giả, nên phải kiểm lại trạng thái hoặc dùng `wait_for(predicate)` (https://docs.python.org/3/library/asyncio-sync.html).",
      },
      {
        cells: ["Lock giữa tab, worker", "Nhiều tab cùng origin dùng chung tài nguyên", "Không áp dụng", "Web Locks API `navigator.locks`"],
        why: "Mode `shared` cho nhiều holder cùng lúc, `exclusive` cho một: chính là readers–writers (https://developer.mozilla.org/en-US/docs/Web/API/Web_Locks_API).",
      },
    ],
  },
  points: [
    {
      t: "**Hỏi: giữa lúc đọc và lúc ghi có `await` không?** Không có thì không cần lock; có thì cần lock hoặc đổi thiết kế.",
      why: "`if k not in d: d[k] = v` không `await` ở giữa là an toàn trong asyncio; thêm `await load()` vào giữa là race.",
    },
    {
      t: "**`asyncio.Lock` không thread-safe**; `threading.Lock` trong coroutine thì chặn cả event loop.",
      why: "Primitive của asyncio chỉ dùng giữa các task trên một loop; giữa OS thread dùng `threading` (https://docs.python.org/3/library/asyncio-sync.html).",
    },
    {
      t: "**Primitive asyncio không có tham số `timeout`.** Bọc bằng `asyncio.timeout()` hoặc `wait_for(lock.acquire(), 1)`.",
      why: "Các method của primitive asyncio không nhận tham số `timeout`; tài liệu chỉ dẫn dùng `asyncio.wait_for()` (https://docs.python.org/3/library/asyncio-sync.html). Không có timeout thì một task giữ lock mãi kéo theo mọi task khác.",
    },
    {
      t: "**Chống cache stampede trong process: single-flight.** Request đầu tạo Future cho key, request sau `await` cùng Future đó.",
      why: "Một query DB thay vì một trăm; khác stampede nhiều server ở `caching` vì đây chỉ trong một process.",
    },
    {
      t: "**Không giữ lock qua lời gọi chậm không cần thiết.** Lấy dữ liệu, nhả lock, rồi mới gọi mạng nếu có thể.",
      why: "Giữ lock qua I/O biến các task đồng thời thành tuần tự.",
    },
    {
      t: "**Nhiều process hay nhiều server thì lock trong RAM vô nghĩa.** Dùng ràng buộc DB, `UPDATE … WHERE`, hoặc distributed lock.",
      why: "Mỗi worker Uvicorn là một process với event loop riêng; `asyncio.Lock` không thấy nhau (`dist-lock`).",
    },
  ],
  sections: [
    {
      title: "Single-flight trong một process",
      flow: true,
      points: [
        {
          t: "**Task đầu thấy miss**, tạo Future cho key và ghi vào bảng in-flight.",
          why: "Kiểm bảng rồi tạo Future không có `await` ở giữa, nên trên một event loop không task nào chen vào được. Đây là đoạn tự atomic.",
        },
        {
          t: "**Task sau thấy Future** đang có cho key, `await` chính Future đó.",
          why: "Không cần lock: Future vừa là cờ \"đang tải\" vừa là chỗ nhận kết quả. 100 request cùng key chỉ tạo một Future.",
        },
        {
          t: "**Chỉ task đầu gọi DB**; chờ DB có `await` nhưng các task khác đã có chỗ chờ riêng.",
          why: "Không có bước này thì mỗi task tự `await query`, và check-then-act vắt qua `await` cho mọi task cùng thấy miss.",
        },
        {
          t: "**DB trả kết quả**: `set_result` đánh thức mọi task chờ, rồi xoá Future khỏi bảng.",
          why: "Lỗi thì `set_exception` để mọi task cùng nhận lỗi, và vẫn xoá Future để lần sau thử lại. Primitive asyncio không thread-safe, chỉ dùng trong một loop (https://docs.python.org/3/library/asyncio-sync.html).",
        },
      ],
    },
    {
      title: "Python: race qua `await`, sửa bằng Lock, và single-flight",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "",
          "class Account:",
          "    def __init__(self):",
          "        self.balance, self.lock = 100, asyncio.Lock()",
          "",
          "    async def withdraw_racy(self, amount):",
          "        if self.balance >= amount:",
          ["            await asyncio.sleep(0.01)", "Gọi cổng thanh toán: task khác chen vào đây."],
          "            self.balance -= amount",
          "",
          "    async def withdraw_safe(self, amount):",
          ["        async with self.lock:", "Kiểm và trừ thành một bước, kể cả có `await` ở giữa."],
          "            if self.balance >= amount:",
          "                await asyncio.sleep(0.01)",
          "                self.balance -= amount",
          "",
          "db_calls = 0",
          "inflight = {}",
          "",
          "async def load(key):",
          "    global db_calls",
          "    db_calls += 1",
          "    await asyncio.sleep(0.02)",
          "    return key.upper()",
          "",
          "async def get(key):",
          ["    if key not in inflight:", "Không có `await` giữa kiểm và gán: an toàn không cần lock."],
          "        inflight[key] = asyncio.ensure_future(load(key))",
          ["    return await inflight[key]", "Mọi request cùng chờ một Future. Bản thật cần xoá key khi xong hoặc khi lỗi."],
          "",
          "async def main():",
          "    a = Account()",
          "    await asyncio.gather(*(a.withdraw_racy(80) for _ in range(2)))",
          ["    assert a.balance == -60, a.balance", "Hai task cùng thấy 100, cùng trừ 80."],
          "    b = Account()",
          "    await asyncio.gather(*(b.withdraw_safe(80) for _ in range(2)))",
          "    assert b.balance == 20",
          "    got = await asyncio.gather(*(get(\"k\") for _ in range(100)))",
          "    assert got == [\"K\"] * 100 and db_calls == 1",
          "    print(\"ok\", a.balance, b.balance, db_calls)",
          "",
          "asyncio.run(main())",
        ],
      },
    },
  ],
  tips: [
    {
      t: "Hỏi \"Node.js single-thread thì có race không?\": không data race, nhưng có race condition qua `await`.",
      why: "Kèm ví dụ trừ tiền: hai request cùng đọc số dư trước khi một bên kịp ghi lại.",
    },
    "Review code async thì khoanh mọi `await` nằm giữa một lần đọc và một lần ghi trạng thái chung.",
  ],
  related: ["stampede"],
  cards: [
    ["Code async single-thread có race condition không?", "Có, khi check-then-act vắt qua một `await`; task khác chạy trong lúc chờ và đổi trạng thái."],
    ["Khi nào không cần `asyncio.Lock`?", "Khi giữa đọc và ghi trạng thái chung không có `await`: đoạn đó không bị chen."],
    ["Dùng `threading.Lock` trong coroutine có sao không?", "Nếu phải chờ lock thì chặn cả event loop, mọi task khác đứng yên."],
  ],
});
