// Khối code (D13): khối IsolatedAsyncioTestCase đã chạy bằng `python -I` trên CPython 3.14.6, 4 test qua trong
// khoảng 0,15 s. Khối pytest-asyncio đã chạy với pytest 9.2.0, pytest-asyncio 1.5.0: 1 test qua.
// Ranh giới: fixture, parametrize, patch đúng chỗ ở py-pytest; TaskGroup, timeout() ở py-asyncio.
BK.topic({
  id: "py-async-testing",
  track: "py",
  section: "py-tooling",
  title: "Testing asyncio Code",
  goal: "Viết test cho code asyncio bằng pytest-asyncio, AsyncMock và timeout để test không treo",
  needs: ["py-pytest", "py-asyncio"],
  tldr: {
    t: "Test `async def` cần runner tạo event loop: **pytest-asyncio** hoặc `IsolatedAsyncioTestCase` của stdlib. Giả coroutine bằng **`AsyncMock`**. Bọc test bằng **`asyncio.timeout`** để treo thì đỏ thay vì kẹt CI.",
    why: "pytest-asyncio cấp một event loop cho mỗi collector, mặc định mỗi test một loop (https://pytest-asyncio.readthedocs.io/en/stable/concepts.html). `IsolatedAsyncioTestCase` có từ 3.8, tạo loop mới cho từng test và huỷ mọi task còn lại khi test xong (https://docs.python.org/3/library/unittest.html).",
  },
  story: {
    problem: "Test gọi client giả quên cấu hình, coroutine chờ mãi; job CI kẹt tới khi runner tự huỷ sau hàng giờ.",
    idea: "Mock trả awaitable có kiểm soát, code nhận timeout làm tham số, và mỗi test có hạn chót riêng.",
    tradeoff: "Hạn chót quá sát làm test chập chờn trên máy CI chậm; quá rộng thì phát hiện treo muộn.",
  },
  diagrams: [
    {
      src: "content/svg/py-async-testing-timeout-layers.svg",
      caption: "Ba lớp chặn test treo: timeout trong code, asyncio.timeout quanh thân test, pytest-timeout ngoài event loop cho cả code blocking.",
      source: "https://docs.python.org/3/library/asyncio-task.html#timeouts",
    },
  ],
  table: {
    head: ["Thiết lập pytest-asyncio", "Tác dụng", "Mặc định"],
    rows: [
      {
        cells: ["`asyncio_mode = \"strict\"`", "Chỉ nhận test có mark `asyncio` và fixture `@pytest_asyncio.fixture`", "Là mode mặc định"],
        why: "Test và fixture không đánh dấu được để lại cho plugin khác, nên strict sống chung được với plugin async khác (https://pytest-asyncio.readthedocs.io/en/stable/concepts.html).",
      },
      {
        cells: ["`asyncio_mode = \"auto\"`", "Tự gắn mark cho mọi test async, nhận mọi fixture async", "Phải bật trong config"],
        why: "Auto nhận cả fixture async không có decorator nào (https://pytest-asyncio.readthedocs.io/en/stable/concepts.html). Hợp khi project chỉ dùng asyncio.",
      },
      {
        cells: ["`@pytest.mark.asyncio(loop_scope=\"module\")`", "Các test trong file chạy chung một event loop", "`function`: mỗi test một loop"],
        why: "`loop_scope` có từ 0.24.0 và thay tham số `scope` đã deprecated (https://pytest-asyncio.readthedocs.io/en/stable/reference/changelog.html). Docs khuyên các test cạnh nhau dùng cùng loop scope (https://pytest-asyncio.readthedocs.io/en/stable/concepts.html).",
      },
      {
        cells: ["`asyncio_default_fixture_loop_scope`", "Loop scope cho fixture async không khai riêng", "Bằng scope của fixture"],
        why: "Giá trị: `function`, `class`, `module`, `package`, `session`, `fixture-scope`; bản sau sẽ đổi mặc định thành `function` (https://pytest-asyncio.readthedocs.io/en/stable/reference/configuration.html). Để trống thì bản 1.5.0 in `PytestDeprecationWarning` lúc khởi động.",
      },
      {
        cells: ["Fixture `event_loop`", "Đã bị xoá ở 1.0.0; chọn loop dùng chung bằng `loop_scope`", "Không còn"],
        why: "Changelog 1.0.0 ghi xoá fixture `event_loop` đã deprecated (https://pytest-asyncio.readthedocs.io/en/stable/reference/changelog.html). Code cũ override fixture này để dùng chung loop sẽ không chạy trên bản mới.",
      },
    ],
  },
  sections: [
    {
      title: "Dependency treo bị cắt ở lớp nào",
      intro: "Bốn bước theo các số trên sơ đồ, từ trong ra ngoài; lớp trong cắt được thì lớp ngoài không phải ra tay.",
      flow: true,
      points: [
        {
          t: "**Giả dependency treo** — `client.fetch.side_effect = hang`, với `hang` chờ một `asyncio.Event` không bao giờ set.",
          why: "`side_effect` là hàm async thì `AsyncMock` trả kết quả của hàm đó, nên await không bao giờ xong (https://docs.python.org/3/library/unittest.mock.html).",
        },
        {
          t: "**Lớp code cắt trước** — `get_profile(..., timeout=0.05)` hết hạn, bắt `TimeoutError`, trả `None`.",
          why: "Timeout là tham số nên test kiểm nhánh timeout trong vài chục ms thay vì chờ giá trị thật. `asyncio.timeout` có từ 3.11 (https://docs.python.org/3/library/asyncio-task.html).",
        },
        {
          t: "**Thân test cắt tiếp** — code quên timeout thì `async with asyncio.timeout(2)` huỷ task, test đỏ với `TimeoutError`.",
          why: "Huỷ chỉ xảy ra ở `await`, nên lớp này cắt được coroutine chờ I/O nhưng không cắt được lời gọi blocking (https://docs.python.org/3/library/asyncio-task.html).",
        },
        {
          t: "**Code blocking thì pytest-timeout cắt** — lớp ngoài event loop, tính cho từng test.",
          why: "Method `signal` cần SIGALRM (chỉ Unix) và chỉ làm đỏ test đó; method `thread` giết cả process, teardown không chạy (https://pypi.org/project/pytest-timeout/).",
        },
      ],
    },
    {
      title: "AsyncMock: called khác awaited",
      points: [
        {
          t: "**Gọi `AsyncMock` chỉ tạo awaitable**: `called` thành `True` ngay, còn `assert_awaited*` chỉ qua khi code thật sự `await`.",
          why: "Docs tách hai việc: `assert_awaited()` cần từ khoá `await`, không chỉ lời gọi (https://docs.python.org/3/library/unittest.mock.html). Dùng `assert_awaited_once_with` thì bắt được lỗi quên `await` trong code.",
        },
        {
          t: "**`side_effect` quyết định kết quả await**: exception thì ném, iterable thì trả lần lượt, hàm async thì trả kết quả của hàm đó.",
          why: "Iterable hết phần tử thì ném `StopAsyncIteration`; không có `side_effect` thì trả `return_value` (https://docs.python.org/3/library/unittest.mock.html). Hàm async chờ mãi là cách giả một dependency bị treo.",
        },
        {
          t: "**`patch` tự dùng `AsyncMock` cho hàm async** từ 3.8; `Mock(spec=Class)` biến method async của class thành `AsyncMock`.",
          why: "Method đồng bộ của spec thành `Mock` hoặc `MagicMock` theo loại mock cha (https://docs.python.org/3/library/unittest.mock.html). Patch đúng chỗ tra cứu tên: xem Testing with pytest.",
        },
      ],
    },
    {
      title: "Ba lớp chặn test treo",
      table: {
        head: ["Lớp", "Cách làm", "Khi hết hạn"],
        rows: [
          {
            cells: ["Code thật", "Nhận `timeout` làm tham số; test truyền 0,05 s", "Nhánh timeout chạy trong vài chục ms"],
            why: "Giá trị mặc định 1 s hay 30 s làm test nhánh timeout chậm theo; tham số hoá cho test kiểm nhánh đó mà không chờ (suy luận). `asyncio.timeout` có từ 3.11 (https://docs.python.org/3/library/asyncio-task.html).",
          },
          {
            cells: ["Thân test","Bọc thân test bằng `async with asyncio.timeout(2)`", "Test đỏ với `TimeoutError`, test khác vẫn chạy"],
            why: "Hết hạn thì task bị huỷ và `TimeoutError` ra khỏi khối (https://docs.python.org/3/library/asyncio-task.html). Chỉ huỷ được ở `await`; hàm blocking thì không, xem asyncio Pitfalls & Debug Mode.",
          },
          {
            cells: ["Lưới ngoài loop", "pytest-timeout: `--timeout=300` hoặc `@pytest.mark.timeout(60)`, tính cho từng test", "`signal`: chỉ test đó đỏ; `thread`: giết cả process"],
            why: "Lớp này bắt cả code blocking mà `asyncio.timeout` không cắt được. Method `signal` cần SIGALRM; không có thì dùng `thread`, teardown không chạy (https://pypi.org/project/pytest-timeout/). SIGALRM chỉ có trên Unix nên Windows dùng `thread` (https://docs.python.org/3/library/signal.html). Hạn cho cả lần chạy là `--session-timeout`.",
          },
        ],
      },
    },
    {
      title: "Test bằng stdlib: IsolatedAsyncioTestCase",
      code: {
        lang: "python",
        lines: [
          "import asyncio",
          "import unittest",
          "from unittest.mock import AsyncMock",
          "",
          ["async def get_profile(client, user_id, timeout=1.0):", "Timeout là tham số để test truyền giá trị nhỏ."],
          "    try:",
          "        async with asyncio.timeout(timeout):",
          "            return await client.fetch(user_id)",
          "    except (ConnectionError, TimeoutError):",
          "        return None",
          "",
          ["async def hang(*args):", "Giả dependency không bao giờ trả lời."],
          "    await asyncio.Event().wait()",
          "",
          ["class ProfileTest(unittest.IsolatedAsyncioTestCase):", "Mỗi test một event loop mới."],
          "    async def test_ok(self):",
          "        client = AsyncMock()",
          "        client.fetch.return_value = {\"id\": 7}",
          "        self.assertEqual(await get_profile(client, 7), {\"id\": 7})",
          ["        client.fetch.assert_awaited_once_with(7)", "Đỏ nếu code quên `await`."],
          "",
          "    async def test_error(self):",
          "        client = AsyncMock()",
          ["        client.fetch.side_effect = ConnectionError(\"reset\")", "Ném lúc await."],
          "        self.assertIsNone(await get_profile(client, 7))",
          "",
          "    async def test_hang_is_cut(self):",
          "        client = AsyncMock()",
          "        client.fetch.side_effect = hang",
          ["        async with asyncio.timeout(2):", "Hạn chót của cả test."],
          "            self.assertIsNone(await get_profile(client, 7, timeout=0.05))",
          "",
          "    async def test_called_not_awaited(self):",
          "        m = AsyncMock()",
          "        coro = m(1)",
          ["        m.assert_called_once_with(1)", "Qua: đã gọi."],
          ["        self.assertEqual(m.await_count, 0)", "Chưa await lần nào."],
          ["        coro.close()", "Tránh cảnh báo coroutine chưa await."],
          "",
          "if __name__ == \"__main__\":",
          ["    unittest.main(verbosity=2)", "`Ran 4 tests` rồi `OK`."],
        ],
      },
    },
    {
      title: "Cùng ý với pytest-asyncio",
      code: {
        lang: "python",
        lines: [
          "# pyproject.toml, [tool.pytest.ini_options]:",
          "#   asyncio_mode = \"strict\"",
          ["#   asyncio_default_fixture_loop_scope = \"function\"", "Khai rõ để khỏi cảnh báo deprecation."],
          "import asyncio",
          "import pytest",
          "import pytest_asyncio",
          "from unittest.mock import AsyncMock",
          "",
          ["from user_profile import get_profile, hang", "Hai hàm của khối trên, đặt trong `user_profile.py`."],
          "",
          ["@pytest_asyncio.fixture", "Strict mode: fixture async phải dùng decorator này."],
          "async def client():",
          "    c = AsyncMock()",
          "    yield c",
          ["    await c.aclose()", "Teardown async sau `yield`."],
          "",
          ["@pytest.mark.asyncio", "Mặc định `loop_scope=\"function\"`."],
          "async def test_hang_is_cut(client):",
          "    client.fetch.side_effect = hang",
          "    async with asyncio.timeout(2):",
          "        assert await get_profile(client, 7, timeout=0.05) is None",
        ],
      },
    },
  ],
  points: [
    {
      t: "**Test chậm thì bật `asyncio_debug = true`**: debug mode log callback chạy quá 100 ms và chỉ chỗ tạo coroutine chưa await.",
      why: "Tuỳ chọn này bật asyncio debug mode cho loop mặc định của test và fixture, tắt sẵn (https://pytest-asyncio.readthedocs.io/en/stable/reference/configuration.html, https://docs.python.org/3/library/asyncio-dev.html). Chi tiết debug mode: xem asyncio Pitfalls & Debug Mode.",
    },
  ],
  tips: [
    "Được hỏi test code async thế nào: runner cấp loop, `AsyncMock` với `assert_awaited_once_with`, timeout là tham số, mỗi test có hạn chót.",
  ],
  cards: [
    ["Gọi `AsyncMock()` mà không await thì `assert_awaited()` ra sao?", "Ném `AssertionError`: mock đã được gọi nhưng chưa được await."],
    ["Mode mặc định của pytest-asyncio và hệ quả?", "`strict`: test async thiếu `@pytest.mark.asyncio`, fixture thiếu `@pytest_asyncio.fixture` thì plugin không nhận."],
    ["Vì sao nên truyền timeout vào hàm thay vì để hằng số?", "Test nhánh timeout chạy trong vài chục ms thay vì chờ đủ giá trị thật."],
  ],
});
