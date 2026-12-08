// Khối code theo D13. Khối unittest.mock đã chạy từng câu lệnh trên CPython 3.14.6 (khớp chú thích); khối
// "patch đúng chỗ" kiểm bằng hai module dựng tay riêng; các khối dùng pytest chỉ được
// compile (`python -I -m py_compile`) vì máy viết bài không cài pytest (D211).
// Khái niệm test pyramid, test double: bài `code-testing-fundamentals`. Bài này chỉ dạy API pytest/mock.
BK.topic({
  id: "py-pytest",
  track: "py",
  section: "py-tooling",
  title: "Testing with pytest",
  goal: "Viết test pytest có fixture, parametrize và patch đúng chỗ bằng unittest.mock",
  needs: ["code-testing-fundamentals", "py-decorators"],
  tldr: {
    t: "**Fixture** tiêm theo tên tham số: `yield` tách setup và teardown. `parametrize` chạy một test nhiều bộ dữ liệu. **Patch tên ở chỗ tra cứu**, không phải chỗ định nghĩa.",
    why: "pytest rewrite `assert` để in giá trị từng vế khi sai (https://docs.pytest.org/en/stable/how-to/assert.html). `from a import f` chép tên vào module của bạn, nên patch `a.f` không đụng bản chép (https://docs.python.org/3/library/unittest.mock.html#where-to-patch).",
  },
  story: {
    problem: "`@patch(\"payments.gateway.charge\")` vẫn gọi thật sang sandbox, vì `service.py` viết `from payments.gateway import charge`.",
    idea: "Patch `payments.service.charge`, tên mà code thật sự gọi; fixture có state để scope `function`.",
    tradeoff: "Scope rộng nhanh nhưng test dính nhau; mock nhiều nhanh nhưng có thể xanh khi hệ thật hỏng.",
  },
  diagrams: [
    {
      src: "content/svg/py-pytest-fixture-lifecycle.svg",
      caption: "db_engine scope session sống cả lần chạy; db scope function mở transaction trước mỗi test và rollback sau đó; teardown ngược thứ tự setup.",
      source: "https://docs.pytest.org/en/stable/how-to/fixtures.html",
    },
    {
      src: "content/svg/py-pytest-patch-where.svg",
      caption: "from import tạo tên charge riêng trong service: patch gateway.charge không đụng tới tên đó, phải patch service.charge.",
      source: "https://docs.python.org/3/library/unittest.mock.html#where-to-patch",
    },
  ],
  table: {
    head: ["Scope", "Fixture bị huỷ khi", "Hợp cho"],
    rows: [
      { cells: ["`function` (mặc định)", "Test dùng nó kết thúc", "Object có state: repo giả, client"], why: "Mỗi test nhận bản mới nên không phụ thuộc thứ tự chạy (https://docs.pytest.org/en/stable/how-to/fixtures.html)." },
      ["`class`", "Test cuối trong class xong", "Dữ liệu chỉ đọc cho một nhóm test"],
      ["`module`", "Test cuối trong file xong", "Kết nối service chạy sẵn, nạp một lần"],
      ["`package`", "Test cuối trong package xong", "Tài nguyên cho một thư mục test"],
      { cells: ["`session`", "Hết lần chạy pytest", "Rất đắt, không đổi: container PostgreSQL"], why: "Test A sửa object session thì test B thấy bản đã sửa (https://docs.pytest.org/en/stable/how-to/fixtures.html). Trả thứ chỉ đọc, hoặc rollback quanh từng test." },
    ],
  },
  sections: [
    {
      title: "Vòng đời fixture qua hai test",
      intro: "Năm bước theo các số trên sơ đồ, với `db` scope function xin `db_engine` scope session.",
      flow: true,
      points: [
        {
          t: "**Setup fixture scope rộng một lần** — test đầu tiên cần `db_engine` thì nó chạy tới `yield`.",
          why: "Fixture `session` chỉ bị huỷ khi hết lần chạy pytest, nên mọi test sau dùng lại cùng engine (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
        },
        {
          t: "**Setup db cho từng test** — `db` mở connection, `begin()`, rồi `yield conn` cho test.",
          why: "Scope `function` tạo bản mới cho mỗi test, nên kết quả không phụ thuộc thứ tự chạy (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
        },
        {
          t: "**Teardown sau test** — phần sau `yield` của `db` chạy: `rollback()` rồi `close()`.",
          why: "Rollback xoá mọi thứ test vừa ghi mà không cần dựng lại DB, nên dùng chung engine đắt vẫn an toàn.",
        },
        {
          t: "**Test sau nhận fixture mới** — `db` mới, transaction mới, cùng `db_engine`.",
          why: "Trong một test, hai fixture cùng xin `db` nhận cùng một object; giữa hai test thì không (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
        },
        {
          t: "**Hết lần chạy, teardown scope rộng** — `engine.dispose()` chạy sau cùng, ngược thứ tự setup.",
          why: "Teardown chạy ngược thứ tự setup, nên connection đóng trước engine (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
        },
      ],
    },
    {
      title: "Fixture: setup, teardown, fixture gọi fixture",
      code: {
        lang: "python",
        lines: [
          "# conftest.py: fixture ở đây dùng được cho mọi file test trong thư mục này",
          "import pytest",
          "",
          "@pytest.fixture(scope=\"session\")",
          ["def db_engine():", "Đắt nên dùng chung cả lần chạy."],
          "    engine = create_engine(TEST_DB_URL)",
          ["    yield engine", "Test nhận giá trị `yield`; phía sau là teardown."],
          "    engine.dispose()",
          "",
          "@pytest.fixture",
          ["def db(db_engine):", "Xin fixture khác bằng tên tham số; scope hẹp dùng được scope rộng, không ngược lại."],
          "    conn = db_engine.connect()",
          "    tx = conn.begin()",
          "    yield conn",
          ["    tx.rollback()", "Rollback nên test sau thấy DB sạch."],
          "    conn.close()",
          "",
          "def test_signup_saves_user(db):",
          "    UserRepo(db).save(User(email=\"a@x.io\"))",
          "    assert UserRepo(db).get(\"a@x.io\").email == \"a@x.io\"",
        ],
      },
      points: [
        "**Teardown ngược thứ tự setup** — `db` rollback trước, `db_engine.dispose()` sau, nên connection đóng trước engine (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
        {
          t: "**Fixture lỗi trước `yield` thì teardown của nó không chạy**, nhưng fixture đã setup trước đó vẫn được dọn.",
          why: "https://docs.pytest.org/en/stable/how-to/fixtures.html. Mỗi fixture chỉ nên mở một resource, không thì resource thứ nhất bị rò.",
        },
        "**Fixture chạy một lần mỗi test**: hai fixture cùng xin `db` nhận cùng object, nên dùng chung transaction (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
        "**`autouse=True`** cho việc phải có ở mọi test (reset cache, chặn mạng), đừng dùng để giấu phụ thuộc nghiệp vụ (https://docs.pytest.org/en/stable/how-to/fixtures.html).",
      ],
    },
    {
      title: "parametrize: một test, nhiều bộ dữ liệu",
      code: {
        lang: "python",
        lines: [
          "import pytest",
          "",
          "@pytest.mark.parametrize(",
          ["    \"total, expected_fee\",", "Tên tham số trong một chuỗi, cách bằng dấu phẩy."],
          "    [",
          "        (0, 30_000),",
          ["        (499_999, 30_000),", "Biên ngay dưới ngưỡng."],
          "        (500_000, 0),",
          ["        pytest.param(-1, None, marks=pytest.mark.xfail(reason=\"chưa validate\")),", "Gắn mark cho riêng một bộ."],
          "    ],",
          ")",
          "def test_shipping_fee(total, expected_fee):",
          "    assert shipping_fee(total) == expected_fee",
        ],
      },
      points: [
        "**Mỗi bộ là một test riêng**, id như `test_shipping_fee[499999-30000]`; một bộ đỏ không che bộ khác như vòng `for` (https://docs.pytest.org/en/stable/how-to/parametrize.html).",
        "**Chồng hai `parametrize`** cho mọi tổ hợp: `x` ∈ {0, 1}, `y` ∈ {2, 3} thành 4 test. Chỉ chồng khi các chiều độc lập (https://docs.pytest.org/en/stable/how-to/parametrize.html).",
        "**Giá trị parametrize không được copy** — test sửa `list`/`dict` thì test sau thấy bản đã sửa; tạo dữ liệu trong test hoặc fixture (https://docs.pytest.org/en/stable/how-to/parametrize.html).",
      ],
    },
    {
      title: "Patch đúng chỗ: tên được tra cứu ở đâu",
      code: {
        lang: "python",
        lines: [
          "# payments/gateway.py",
          "#     def charge(user_id, amount): ...   (gọi HTTP thật)",
          "# payments/service.py",
          ["#     from payments.gateway import charge", "Tạo tên `charge` **mới** trong `payments.service`."],
          "#     def checkout(user_id, amount): return charge(user_id, amount)",
          "from unittest.mock import patch",
          "",
          ["@patch(\"payments.gateway.charge\")", "SAI: `service` vẫn giữ tên trỏ tới hàm thật."],
          "def test_checkout_wrong(mock_charge): ...",
          "",
          ["@patch(\"payments.service.charge\", autospec=True)", "ĐÚNG: tên `checkout` tra lúc chạy; `autospec` giữ chữ ký."],
          ["def test_checkout(mock_charge):", "Mock được truyền vào làm tham số."],
          "    mock_charge.return_value = {\"status\": \"ok\"}",
          "    assert checkout(7, 100)[\"status\"] == \"ok\"",
          "    mock_charge.assert_called_once_with(7, 100)",
        ],
      },
      points: [
        "**`import payments.gateway` rồi gọi `payments.gateway.charge`** thì patch `payments.gateway.charge` là đúng, vì tên tra trên `gateway` mỗi lần gọi (https://docs.python.org/3/library/unittest.mock.html#where-to-patch).",
        {
          t: "**`monkeypatch`** làm cùng việc cho attribute, `dict`, biến môi trường: `setattr`, `setenv`; tự hoàn tác khi test kết thúc.",
          why: "Patch tham chiếu code của bạn dùng, đừng patch builtin như `open` vì có thể làm hỏng pytest (https://docs.pytest.org/en/stable/how-to/monkeypatch.html).",
        },
      ],
    },
    {
      title: "unittest.mock: những gì hay dùng",
      code: {
        lang: "python",
        lines: [
          "from unittest.mock import AsyncMock, Mock, create_autospec",
          "",
          "def charge(user_id, amount): ...",
          "",
          "m = create_autospec(charge)",
          ["m(1)", "`TypeError: missing a required argument: 'amount'`."],
          "",
          ["plain = Mock()", "Mock trơn tự tạo thuộc tính khi truy cập."],
          ["plain.chrage(1)", "Gõ sai tên vẫn chạy: test xanh sai."],
          ["plain.asert_called()", "Tên bắt đầu bằng `assert`, `assret`, `asert` thì ném `AttributeError`."],
          "",
          ["flaky = Mock(side_effect=[TimeoutError(\"t\"), 200])", "Mỗi lần gọi lấy phần tử kế; exception thì ném."],
          "# flaky() lần 1 ném TimeoutError, lần 2 trả 200: test logic retry",
          "",
          ["fetch = AsyncMock(return_value={\"id\": 1})", "`await fetch()` ra `{'id': 1}`."],
        ],
      },
      points: [
        {
          t: "**`autospec=True`** — mock có đúng attribute và chữ ký của object thật; dùng mặc định khi patch code của bạn.",
          why: "Không có spec thì đổi tham số hàm thật, test vẫn xanh (https://docs.python.org/3/library/unittest.mock.html).",
        },
        {
          t: "**`assert_called_once_with`** kiểm đúng một lần; `assert_called_with` chỉ kiểm **lần gọi cuối**.",
          why: "`assert_called_with` chỉ nhìn lần gọi cuối nên dùng nó để kiểm \"gọi đúng một lần\" là sai. `assert_any_call` kiểm hàm đã từng được gọi với tham số đó (https://docs.python.org/3/library/unittest.mock.html).",
        },
        {
          t: "**Async**: test `async def` cần plugin pytest-asyncio hoặc `@pytest.mark.anyio`.",
          why: "Thiếu plugin thì pytest báo lỗi thay vì chạy coroutine (https://docs.pytest.org/en/stable/deprecations.html, https://pytest-asyncio.readthedocs.io/en/stable/). `patch` tự dùng `AsyncMock` cho hàm async từ 3.8 (https://docs.python.org/3/library/unittest.mock.html). Mode, loop scope và chặn test treo: xem Testing asyncio Code.",
        },
      ],
    },
  ],
  points: [
    "**`pytest.raises(ValueError, match=\"amount\")`** — `match` là regex chạy `re.search`, ký tự đặc biệt phải escape (https://docs.pytest.org/en/stable/how-to/assert.html).",
    "**`pytest.approx`** so số thực: `0.1 + 0.2 == pytest.approx(0.3)`, dùng được cho list, dict (https://docs.pytest.org/en/stable/how-to/assert.html).",
    "**Fixture có sẵn** — `tmp_path` (thư mục tạm riêng mỗi test), `tmp_path_factory`, `capsys`, `monkeypatch` (https://docs.pytest.org/en/stable/how-to/tmp_path.html, https://docs.pytest.org/en/stable/how-to/capture-stdout-stderr.html).",
    "**`unittest.TestCase`** chạy được nhưng không dùng được fixture qua tham số, `parametrize`, custom hook (https://docs.pytest.org/en/stable/how-to/unittest.html).",
    "**Đo coverage** bằng plugin pytest-cov: `pytest --cov --cov-branch`. Xem Coverage: coverage.py & pytest-cov.",
  ],
  tips: [
    {
      t: "Câu \"test `datetime.now()`\": tốt nhất truyền đồng hồ vào; không thì patch `report.datetime`, không patch `datetime.datetime.now`.",
      why: "`patch(\"datetime.datetime.now\")` ném `TypeError: cannot set 'now' attribute of immutable type 'datetime.datetime'` (CPython 3.14).",
    },
    "Câu \"scope `session` khi nào\": thứ rất đắt và chỉ đọc; rủi ro test dính nhau, bù bằng rollback từng test.",
  ],
  cards: [
    ["`service.py` viết `from requests import get`. Patch `requests.get` thì sao?", "Không tác dụng: `service` giữ tên `get` riêng trỏ tới hàm thật. Phải patch `service.get`."],
    ["Fixture scope `session` dùng khi nào, rủi ro gì?", "Thứ đắt và chỉ đọc. Rủi ro: test sửa object chung làm kết quả phụ thuộc thứ tự; bù bằng rollback."],
    ["Vì sao nên dùng `autospec=True`?", "Mock trơn nhận mọi tên và chữ ký nên xanh khi hàm thật đã đổi; autospec gọi sai thì `TypeError`."],
  ],
});
