BK.topic({
  id: "code-mocking-styles",
  track: "code",
  section: "code-testing",
  title: "Classicist vs Mockist: Mock vừa đủ",
  goal: "Chọn state testing hay interaction testing và nhận ra test đang mock quá tay",
  needs: ["code-testing-fundamentals"],
  tldr: {
    t: "**Classicist** dùng object thật, chỉ thay phụ thuộc khó dùng, rồi kiểm state. **Mockist** mock mọi collaborator có hành vi, rồi kiểm **lời gọi**. Mặc định kiểm state; chỉ mock ở biên hệ thống.",
    why: "Fowler tách hai trường phái theo chỗ dùng test double: classicist dùng đồ thật khi có thể, mockist luôn mock object có hành vi đáng kể (https://martinfowler.com/articles/mocksArentStubs.html). Google ưu tiên đồ thật, rồi fake, cuối cùng mới tới stub và interaction testing (https://abseil.io/resources/swe-book/html/ch13.html). Năm loại test double (dummy, fake, stub, spy, mock): xem Kiểm thử căn bản.",
  },
  story: {
    problem: "Refactor một hàm mà hành vi không đổi, ba mươi test vẫn đỏ vì assert đúng chuỗi lời gọi cũ.",
    idea: "Test kiểm kết quả quan sát được; mock chỉ thay thứ chậm, không deterministic hoặc không thuộc mình.",
    tradeoff: "Dùng đồ thật thì một bug có thể làm đỏ nhiều test, và dựng dữ liệu tốn công hơn.",
  },
  diagrams: [
    {
      src: "content/svg/code-mocking-styles-refactor.svg",
      caption: "Refactor place_order sang remove_many: test classicist kiểm tồn kho nên PASS trước và sau, test mockist kiểm lời gọi remove nên FAIL dù hành vi không đổi.",
      source: "https://martinfowler.com/articles/mocksArentStubs.html",
    },
  ],
  table: {
    head: ["Tiêu chí", "Classicist (Detroit)", "Mockist (London)"],
    rows: [
      {
        cells: ["Collaborator trong test", "Object thật; test double khi đồ thật khó dùng", "Mock cho mọi object có hành vi đáng kể"],
        why: "Fowler ghi classical đôi khi được gọi là kiểu \"Detroit\", mockist là kiểu \"London\" (https://martinfowler.com/articles/mocksArentStubs.html). Nhiều người theo mockist không thích cách gọi ngụ ý hai trường phái tách biệt.",
      },
      {
        cells: ["Kiểm gì", "State verification: giá trị trả về, state sau khi chạy", "Behavior verification: SUT gọi đúng collaborator với đúng đối số"],
        why: "Mock luôn kiểm theo behavior; stub dùng được cho cả hai kiểu (https://martinfowler.com/articles/mocksArentStubs.html). Interaction test chỉ chứng minh hàm được gọi, không chứng minh hàm đó làm đúng (https://abseil.io/resources/swe-book/html/ch13.html).",
      },
      {
        cells: ["Khi refactor", "Đổi cách gọi bên trong mà kết quả giữ nguyên thì test vẫn xanh", "Đổi cách gọi collaborator thường làm test đỏ"],
        why: "Mockist test kiểm lời gọi đi ra nên gắn với cài đặt; classicist test chỉ quan tâm state cuối (https://martinfowler.com/articles/mocksArentStubs.html). Ví dụ Python bên dưới cho thấy đúng hiện tượng này.",
      },
      {
        cells: ["Khi có bug", "Bug ở object dùng chung làm đỏ cả test của các object gọi nó", "Chỉ test của đúng object có bug đỏ"],
        why: "Fowler gọi đây là ripple of failures; mockist coi đó là chi phí debug lớn, classicist cho rằng nguyên nhân thường dễ thấy (https://martinfowler.com/articles/mocksArentStubs.html).",
      },
      {
        cells: ["Thứ tự phát triển", "Middle-out: domain object trước, rồi lên trên", "Outside-in: test từ biên, mock tầng kế, đi dần vào trong"],
        why: "Mockist dùng mock để thiết kế interface của tầng kế tiếp trước khi viết nó (https://martinfowler.com/articles/mocksArentStubs.html). Fowler tự nhận là classicist.",
      },
    ],
  },
  sections: [
    {
      title: "Khi nào interaction testing là đúng",
      intro: "Kiểm state là mặc định. Kiểm lời gọi hợp trong vài trường hợp cụ thể dưới đây.",
      table: {
        head: ["Tình huống", "Vì sao không kiểm state được", "Ví dụ"],
        rows: [
          {
            cells: ["Side effect ra ngoài hệ thống", "Kết quả nằm ở hệ ngoài, không đọc lại được trong test", "Gửi email, gọi payment gateway, publish event"],
            why: "Google khuyên dùng interaction testing chủ yếu cho hàm thay đổi state như gửi email, lưu record; bỏ qua với hàm chỉ đọc như lấy user (https://abseil.io/resources/swe-book/html/ch13.html).",
          },
          {
            cells: ["Số lần hoặc thứ tự gọi là yêu cầu", "Kết quả giống nhau dù gọi một hay mười lần", "Cache phải giảm số lần gọi DB"],
            why: "Google dùng đúng ví dụ cache: muốn chứng minh cache làm giảm lời gọi DB thì phải đếm lời gọi (https://abseil.io/resources/swe-book/html/ch13.html).",
          },
          {
            cells: ["Không dùng được đồ thật hoặc fake", "Đồ thật chậm, không deterministic, không có fake", "API bên thứ ba không có sandbox"],
            why: "Ba tiêu chí của Google để thay đồ thật: thời gian chạy, tính deterministic, độ khó dựng phụ thuộc (https://abseil.io/resources/swe-book/html/ch13.html). Kèm thêm test phạm vi lớn hơn kiểm state để bù.",
          },
        ],
      },
    },
    {
      title: "Dấu hiệu mock quá tay",
      points: [
        {
          t: "**Change-detector test** — đổi code mà hành vi giữ nguyên, test vẫn đỏ.",
          why: "Google gọi test fail với mọi thay đổi production là change-detector test (https://abseil.io/resources/swe-book/html/ch13.html). Nguyên nhân thường là overspecification: assert cả lời gọi và đối số không liên quan tới hành vi đang test.",
        },
        {
          t: "**Mock type không thuộc mình** như client SDK, ORM; bọc nó bằng wrapper rồi integration test wrapper.",
          why: "Wiki của Mockito ghi \"Don't mock a type you don't own\" và khuyên tạo wrapper quanh thư viện ngoài (https://github.com/mockito/mockito/wiki/How-to-write-good-tests). Mock của SDK chỉ phản ánh điều mình đoán về SDK, nên SDK đổi hành vi thì test vẫn xanh.",
        },
        {
          t: "**Mock value object** như `Money`, `Address`, `datetime`; tạo object thật thay vào.",
          why: "Mockito ghi \"Don't mock value objects\"; khó dựng fixture là dấu hiệu code cần refactor (https://github.com/mockito/mockito/wiki/How-to-write-good-tests). Value object không có phụ thuộc chậm nên dùng thật không tốn gì.",
        },
        {
          t: "**Setup mock dài hơn assert** — người đọc không còn thấy test đang kiểm hành vi nào.",
          why: "Stub quá nhiều làm test khó đọc, giòn vì lộ cài đặt, và kém hiệu quả vì không biết stub có khớp đồ thật (https://abseil.io/resources/swe-book/html/ch13.html). Google khuyên chỉ stub vài hàm cần để đưa SUT vào đúng state.",
        },
        {
          t: "**Mock mọi thứ** tới mức test chỉ còn chạy code của mock.",
          why: "Mockito gọi đây là anti-pattern: mock hết thì không còn kiểm code production (https://github.com/mockito/mockito/wiki/How-to-write-good-tests). Google từng dùng mocking framework rộng rãi và thấy test cần bảo trì liên tục mà hiếm khi bắt được bug (https://abseil.io/resources/swe-book/html/ch13.html).",
        },
      ],
    },
    {
      title: "Ví dụ Python: refactor làm đỏ test mockist",
      intro: "`place_order` vốn gọi `remove` cho từng món; sau refactor nó gọi `remove_many`. Hành vi giữ nguyên.",
      code: {
        lang: "python",
        lines: [
          "from unittest.mock import create_autospec",
          "",
          "class Inventory:",
          "    def __init__(self):",
          "        self.stock = {\"pen\": 5}",
          "    def remove(self, sku, qty):",
          "        self.stock[sku] -= qty",
          "    def remove_many(self, items):",
          "        for sku, qty in items:",
          "            self.remove(sku, qty)",
          "",
          "def place_order(inv, items):",
          ["    inv.remove_many(items)", "Bản cũ: `for sku, qty in items: inv.remove(sku, qty)`."],
          "",
          "def test_classicist():",
          ["    inv = Inventory()", "Object thật, vì nó nhanh và deterministic."],
          "    place_order(inv, [(\"pen\", 2)])",
          ["    assert inv.stock[\"pen\"] == 3", "Kiểm state: PASS cả trước và sau refactor."],
          "",
          "def test_mockist():",
          ["    inv = create_autospec(Inventory, instance=True)", "Mock có spec, đã là cách dùng mock cẩn thận."],
          "    place_order(inv, [(\"pen\", 2)])",
          ["    inv.remove.assert_called_once_with(\"pen\", 2)", "Kiểm lời gọi: FAIL sau refactor, vì giờ chỉ có `remove_many` được gọi."],
          "",
          "for t in (test_classicist, test_mockist):",
          "    try:",
          "        t()",
          "        print(t.__name__, \"PASS\")",
          "    except AssertionError:",
          ["        print(t.__name__, \"FAIL\")", "In: test_classicist PASS, test_mockist FAIL."],
        ],
      },
    },
  ],
  tips: [
    "Phỏng vấn được hỏi \"mock cái gì\": trả lời mock ở biên như email, payment, clock; giữ thật domain và value object.",
    "Review test có nhiều `assert_called_with`: hỏi hành vi nào người dùng thấy được, rồi assert vào đó.",
  ],
  cards: [
    ["Classicist và mockist khác nhau ở điểm nào?", "Classicist dùng object thật và kiểm state; mockist mock collaborator có hành vi và kiểm lời gọi."],
    ["Change-detector test là gì?", "Test đỏ với mọi thay đổi code dù hành vi không đổi, thường do assert quá nhiều lời gọi."],
    ["Khi nào nên kiểm lời gọi thay vì state?", "Side effect ra hệ ngoài, số lần gọi là yêu cầu như cache, hoặc không có đồ thật hay fake."],
  ],
});
