BK.topic({
  id: "hexagonal-testing",
  track: "arch",
  section: "arch-main",
  title: "Test theo kiến trúc Hexagonal",
  goal: "Đặt test đúng tầng: use case với fake, adapter với hạ tầng thật",
  needs: ["code-architecture", "code-testing-fundamentals"],
  tldr: {
    t: "Test **use case** qua driving port, thay driven adapter bằng **fake**. Mỗi **adapter** có integration test hẹp với hạ tầng thật. Fake và adapter thật chạy chung một bộ test.",
    why: "Cockburn đặt mục tiêu Hexagonal là chạy ứng dụng hoàn toàn cô lập, test chỉ là một driving adapter nữa (https://alistair.cockburn.us/hexagonal-architecture). Fake không được kiểm sẽ lệch dần khỏi cài đặt thật (https://abseil.io/resources/swe-book/html/ch13.html).",
  },
  story: {
    problem: "Test use case mock từng lời gọi repository; đổi một query là đỏ 40 test, còn SQL sai thì không test nào bắt.",
    idea: "Use case test bằng fake in-memory, SQL test trên DB thật trong container, một bộ test chung giữ fake trung thực.",
    tradeoff: "Phải viết và bảo trì fake, cộng thời gian dựng container trong CI.",
  },
  diagrams: [
    {
      src: "content/svg/hexagonal-testing-test-map.svg",
      caption: "Mỗi loại test đặt vào đúng một cạnh của hexagon: domain test thuần, use case qua driving port với fake, adapter với DB thật, một bộ test chung cho fake và adapter.",
      source: "https://alistair.cockburn.us/hexagonal-architecture",
    },
  ],
  table: {
    head: ["Tầng", "Chạy thật", "Thay bằng double", "Bắt lỗi gì"],
    rows: [
      {
        cells: ["Domain", "Toàn bộ code domain", "Không cần", "Luật nghiệp vụ, bất biến của entity."],
        why: "Domain không import hạ tầng nên test là unit test thuần, chạy mili giây.",
      },
      {
        cells: ["Use case", "Domain và use case", "Driven port bằng fake", "Luồng nghiệp vụ, nhánh lỗi, event phát ra."],
        why: "Cockburn gọi in-memory database là vật thay cho actor phía driven. Google ưu tiên fake hơn stub và mock vì fake hành xử như đồ thật (https://abseil.io/resources/swe-book/html/ch13.html).",
      },
      {
        cells: ["Driven adapter", "Adapter và DB, broker thật", "Không thay hạ tầng", "SQL sai, mapping cột sai, thiếu migration."],
        why: "Fowler gọi đây là narrow integration test: chỉ phần code nói chuyện với hệ ngoài (https://martinfowler.com/bliki/IntegrationTest.html). Testcontainers dựng đúng loại DB như production thay cho mock hay DB in-memory (https://testcontainers.com/guides/testing-spring-boot-rest-api-using-testcontainers/).",
      },
      {
        cells: ["Driving adapter", "Controller hoặc consumer và framework", "Use case bằng stub hoặc fake", "Map request, status code, validate input."],
        why: "Luật nghiệp vụ đã có test ở tầng use case, nên ở đây chỉ kiểm phần dịch giữa giao thức và use case.",
      },
      {
        cells: ["Ghép toàn bộ", "Composition root, DB thật", "Dịch vụ ngoài bằng double", "Wiring sai, thiếu config."],
        why: "Chỉ giữ vài test cho luồng chính vì test rộng chậm và dễ flaky. Xem Kiểm thử căn bản.",
      },
    ],
  },
  sections: [
    {
      title: "Một bộ test cho fake và adapter thật",
      intro: "Fixture có `params` chạy mỗi test hai lần: một lần với fake, một lần với Postgres trong container.",
      code: {
        lang: "python",
        lines: [
          "import pytest",
          "",
          ["@pytest.fixture(params=[\"memory\", \"postgres\"])", "Mỗi giá trị `params` chạy lại mọi test dùng fixture (https://docs.pytest.org/en/stable/how-to/fixtures.html)."],
          "def repo(request):",
          "    if request.param == \"memory\":",
          "        return InMemoryOrderRepository()",
          ["    conn = request.getfixturevalue(\"pg_conn\")", "`pg_conn` là fixture mở kết nối tới Postgres trong Testcontainers; chỉ dựng khi cần."],
          "    return PostgresOrderRepository(conn)",
          "",
          "def test_get_returns_saved_order(repo):",
          "    repo.save(Order(id=\"o1\", total=100))",
          "    assert repo.get(\"o1\").total == 100",
          "",
          ["def test_get_missing_returns_none(repo):", "Hành vi biên phải giống nhau: fake trả `None` thì bản thật cũng vậy."],
          "    assert repo.get(\"nope\") is None",
        ],
      },
    },
    {
      title: "Điểm cần nhớ",
      points: [
        {
          t: "**Test use case qua driving port**, không gọi lần lượt từng class bên trong.",
          why: "Test bám hành vi của use case nên tách hay gộp class bên trong không làm đỏ. Cockburn cho test harness đứng cùng port với GUI, gọi ứng dụng như người dùng thật.",
        },
        {
          t: "**Fake nằm cạnh adapter thật**, cùng người sở hữu, cùng bộ test.",
          why: "Google giao fake cho team sở hữu cài đặt thật và yêu cầu fake có test riêng, chạy cùng bộ test API với bản thật (https://abseil.io/resources/swe-book/html/ch13.html).",
        },
        {
          t: "**Hai nghĩa của contract test**: kiểm fake khớp bản thật, khác Pact kiểm hai service khớp nhau.",
          why: "Fowler và sách Google dùng tên này cho việc kiểm test double trung thực (https://martinfowler.com/bliki/ContractTest.html). Kiểu consumer-driven giữa service xem Contract Testing.",
        },
        {
          t: "**Dịch vụ ngoài** (payment, email): adapter test với double qua mạng, kèm kiểm định kỳ với sandbox thật.",
          why: "Fowler nêu Mountebank là double qua mạng cho narrow integration test (https://martinfowler.com/bliki/IntegrationTest.html). Ông gợi ý chạy contract test với dịch vụ thật khoảng mỗi ngày, lỗi thì mở việc sửa chứ không nhất thiết chặn build (https://martinfowler.com/bliki/ContractTest.html).",
        },
        {
          t: "**Không thay Postgres bằng DB in-memory** như H2 trong test adapter; dùng đúng loại DB như production.",
          why: "Hai DB khác nhau về cú pháp và hành vi SQL, nên test có thể xanh mà production lỗi. Testcontainers dựng DB thật trong container dùng một lần (https://testcontainers.com/guides/testing-spring-boot-rest-api-using-testcontainers/).",
        },
        {
          t: "**Module test** dựng riêng một module: Spring Modulith `@ApplicationModuleTest`, mặc định `STANDALONE`.",
          why: "`DIRECT_DEPENDENCIES` thêm module phụ thuộc trực tiếp, `ALL_DEPENDENCIES` thêm cả cây. Bean tham chiếu sang module không được dựng thì tài liệu khuyên mock, thường tốt hơn nới phạm vi (https://docs.spring.io/spring-modulith/reference/testing.html).",
        },
      ],
    },
  ],
  tips: [
    "Phỏng vấn: vẽ hexagon rồi chỉ từng loại test vào đúng cạnh của nó.",
    "Đổi tên một method repository mà đỏ hàng chục test use case là dấu hiệu đang mock thay vì dùng fake.",
  ],
  cards: [
    [
      "Use case test thay gì bằng double, giữ gì thật?",
      "Giữ thật domain và use case; thay driven port như repository, payment, email bằng fake.",
    ],
    [
      "Làm sao biết fake in-memory vẫn đúng như adapter thật?",
      "Chạy cùng một bộ test qua port cho cả fake và adapter thật, ví dụ fixture `params` trong pytest.",
    ],
    [
      "Test repository nên chạy với DB nào?",
      "Đúng loại DB của production trong container, như Testcontainers; không dùng DB in-memory thay Postgres.",
    ],
  ],
  related: ["arch-dependency", "tdd-codewalk"],
});
