BK.topic({
  id: "code-advanced-testing",
  track: "code",
  section: "code-testing",
  title: "Property, Mutation & Snapshot Test",
  goal: "Dùng property test, mutation test, snapshot và test data builder đúng chỗ",
  needs: ["code-testing-fundamentals"],
  tldr: {
    t: "**Property-based test** kiểm invariant trên input máy sinh; **mutation testing** cấy bug để đo test có bắt không. Snapshot khoá output lớn, còn **test data builder** cho test chỉ ghi field nó cần.",
    why: "Coverage chỉ đo dòng nào đã chạy, không đo test có phát hiện lỗi hay không (https://pitest.org/). Example test chỉ thử input người viết nghĩ ra, nên bỏ sót biên mà người viết không nghĩ tới. Bốn kỹ thuật này bù đúng hai chỗ hổng đó: input chưa nghĩ tới và assert quá yếu.",
  },
  story: {
    problem: "Coverage 90% nhưng bug `>` thay `>=` vẫn lọt, vì không test nào assert ở đúng giá trị biên.",
    idea: "Để máy sinh input kiểm invariant, cấy bug nhỏ để đo sức bắt lỗi, dựng dữ liệu test bằng builder.",
    tradeoff: "Property khó nghĩ, mutation chạy chậm, snapshot dễ thành thói quen bấm cập nhật mà không đọc diff.",
  },
  diagrams: [
    {
      src: "content/svg/code-advanced-testing-mutation-run.svg",
      caption: "Một lần chạy mutation testing trên free_ship(total): hai trong ba mutant sống sót vì thiếu test ở biên 500, thêm một test thì giết hết.",
      source: "https://pitest.org/quickstart/basic_concepts/",
    },
  ],
  table: {
    head: ["Kỹ thuật", "Trả lời câu hỏi", "Hợp với", "Bẫy chính"],
    rows: [
      {
        cells: ["Property-based test", "Có input nào làm invariant sai không?", "Parser, serialize, tính tiền, cấu trúc dữ liệu", "Property chép lại công thức của code."],
        why: "Hypothesis sinh input theo strategy, gặp lỗi thì shrink về ví dụ nhỏ nhất (https://hypothesis.readthedocs.io/en/latest/reference/api.html). Property lặp lại đúng công thức của code thì sai cùng chỗ với code, nên không bắt được gì.",
      },
      {
        cells: ["Mutation testing", "Test có bắt được một bug nhỏ không?", "Logic lõi sau khi coverage đã cao", "Chạy chậm, có mutant không thể giết."],
        why: "Mỗi mutant là một bản code bị sửa nhỏ, phải chạy lại các test phủ nó, nên chi phí nhân theo số mutant (https://pitest.org/quickstart/basic_concepts/).",
      },
      {
        cells: ["Snapshot hoặc golden test", "Output lớn có đổi ngoài ý muốn không?", "Response JSON, HTML, file báo cáo sinh ra", "Cập nhật hàng loạt mà không đọc diff."],
        why: "Snapshot lưu output đã duyệt rồi so lần chạy sau với nó; lệch thì hoặc là bug, hoặc snapshot cần cập nhật (https://jestjs.io/docs/snapshot-testing).",
      },
      {
        cells: ["Test data builder hoặc factory", "Test này phụ thuộc field nào?", "Entity nhiều field và ràng buộc", "Test ngầm dựa vào giá trị mặc định."],
        why: "Builder có default hợp lệ cho mọi field, test chỉ ghi đè field liên quan (https://abseil.io/resources/swe-book/html/ch12.html). Test cần một giá trị cụ thể thì phải ghi rõ, kể cả khi trùng default.",
      },
    ],
  },
  sections: [
    {
      title: "Property-based: chọn invariant",
      intro: "Phần khó nhất là nêu được tính chất đúng với mọi input. Năm mẫu dưới đây phủ phần lớn code backend.",
      table: {
        head: ["Mẫu", "Assert", "Ví dụ backend"],
        rows: [
          {
            cells: ["Round-trip", "`decode(encode(x)) == x`", "Serialize event, mã hoá cursor phân trang."],
            why: "Hypothesis xếp round-trip đầu danh sách property nên tìm, vì dễ viết mà mạnh (https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html).",
          },
          {
            cells: ["Oracle", "Bản tối ưu trả giống bản chậm mà hiển nhiên đúng", "Hàm tính phí có cache so với hàm tính thẳng."],
            why: "Bản chậm đóng vai đáp án, nên property không phải chép công thức (https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html). Ghostwriter có sẵn `equivalent()` cho mẫu này (https://hypothesis.readthedocs.io/en/latest/reference/integrations.html).",
          },
          {
            cells: ["Bảo toàn", "Tổng trước bằng tổng sau", "Chuyển tiền, chia hoá đơn, phân bổ tồn kho."],
            why: "Tài liệu Hypothesis dùng đúng ví dụ giao dịch tài chính luôn cân và không mất tiền (https://hypothesis.readthedocs.io/en/latest/tutorial/introduction.html). Chia 100 cho 3 phần là chỗ làm tròn hay làm mất một đơn vị.",
          },
          {
            cells: ["Idempotent", "`f(f(x)) == f(x)`", "Chuẩn hoá email, số điện thoại, đường dẫn."],
            why: "Ghostwriter `idempotent()` sinh đúng test này: gọi hàm trên chính output của nó, kết quả không đổi (https://hypothesis.readthedocs.io/en/latest/reference/integrations.html).",
          },
          {
            cells: ["Không crash", "Input hợp lệ chỉ ném exception đã khai báo", "Parser query string, validator request."],
            why: "Ghostwriter `fuzz()` kiểm đúng điều này (https://hypothesis.readthedocs.io/en/latest/reference/integrations.html). Exception lạ như `KeyError` từ input hợp lệ thường thành lỗi 500 trên production. Chạy dài với coverage dẫn đường: xem Coverage-guided Fuzz Testing.",
          },
        ],
      },
    },
    {
      title: "Property-based: vận hành với Hypothesis",
      points: [
        {
          t: "**Shrinking** — gặp lỗi, Hypothesis thu input về ví dụ nhỏ nhất vẫn làm test đỏ rồi mới báo.",
          why: "Ví dụ hỏng được lưu ở `.hypothesis/examples` và chạy lại đầu tiên ở lần sau (https://hypothesis.readthedocs.io/en/latest/reference/api.html).",
        },
        {
          t: "**Ghim bug đã gặp bằng `@example`** để mọi máy, kể cả CI, luôn chạy lại đúng input đó.",
          why: "Input trong `@example` chạy trước phần sinh ngẫu nhiên, không tính vào `max_examples` và không bị shrink (https://hypothesis.readthedocs.io/en/latest/reference/api.html). Profile `ci` đặt `database=None`, nên không có `@example` thì CI có thể không bao giờ gặp lại input đó.",
        },
        {
          t: "**Profile `ci` trên CI** — Hypothesis tự bật `derandomize=True`, `deadline=None` và không dùng example database.",
          why: "Hypothesis nhận CI qua biến môi trường như `CI` rồi dùng profile này (https://hypothesis.readthedocs.io/en/latest/reference/api.html). Ở máy dev, mặc định là 100 ví dụ mỗi test và deadline 200 ms mỗi ví dụ (https://hypothesis.readthedocs.io/en/latest/reference/api.html). Derandomize làm CI chạy cùng bộ input cho tới khi code test đổi, nên CI ổn định nhưng tìm được ít bug mới hơn.",
        },
        {
          t: "**Stateful test** sinh chuỗi thao tác: `RuleBasedStateMachine` với `@rule` cho thao tác, `@invariant` kiểm sau mỗi bước.",
          why: "Hợp với cache, hàng đợi, state machine đơn hàng: bug nằm ở thứ tự thao tác chứ không ở một input (https://hypothesis.readthedocs.io/en/latest/stateful.html). Khi đỏ, Hypothesis in ra một chương trình ngắn tái hiện lỗi, chép được thành test thường.",
        },
        {
          t: "**Không chép công thức của code vào property**; dùng oracle, invariant hoặc ví dụ cụ thể thay vào.",
          why: "Assert `fee == total * rate` khi code cũng tính `total * rate` thì rate sai ở code cũng sai y hệt ở test, nên test vẫn xanh. Oracle và bảo toàn tránh được vì chúng không lặp lại cách tính.",
        },
      ],
    },
    {
      title: "Mutation testing: một lần chạy",
      intro: "Coverage nói dòng nào đã chạy; mutation testing nói test có đỏ khi dòng đó sai. Một lần chạy đi qua năm bước.",
      flow: true,
      points: [
        {
          t: "**Đo coverage** — tool ghi test nào chạy qua dòng nào để chỉ chạy các test liên quan.",
          why: "PIT chạy line coverage trước rồi chọn test cho từng mutant theo kết quả đó (https://pitest.org/quickstart/basic_concepts/). Mutant trên dòng không test nào chạy qua được đánh dấu No coverage, không cần chạy.",
        },
        {
          t: "**Sinh mutant** — sửa nhỏ từng chỗ: `<` thành `<=`, số cộng 1, `break` thành `continue`.",
          why: "mutmut chủ ý chọn thay đổi nhỏ nhất có thể, như danh sách trên (https://mutmut.readthedocs.io/en/latest/). Bug thật trong logic nghiệp vụ thường cũng nhỏ cỡ đó: lệch biên, sai dấu so sánh.",
        },
        {
          t: "**Chạy test với từng mutant** — có test đỏ là mutant bị giết; tất cả xanh là mutant sống sót.",
          why: "Stryker tính timeout là đã phát hiện, vì mutant gây vòng lặp vô hạn (https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/). Mutant gây lỗi compile hoặc runtime error bị loại khỏi điểm.",
        },
        {
          t: "**Tính mutation score** — số mutant bị phát hiện chia cho số mutant hợp lệ.",
          why: "Stryker: phát hiện gồm killed và timeout; không phát hiện gồm survived và no coverage (https://stryker-mutator.io/docs/mutation-testing-elements/mutant-states-and-metrics/). Không có ngưỡng chung; xem survivor trên code mới quan trọng hơn con số tổng.",
        },
        {
          t: "**Xử lý survivor** — viết test giết nó, hoặc xác nhận đó là equivalent mutant rồi bỏ qua.",
          why: "Equivalent mutant hành xử giống code gốc, hoặc chỉ khác ở chỗ ngoài phạm vi test như dòng log; PIT mặc định không mutate lời gọi logging (https://pitest.org/quickstart/basic_concepts/). Mutant đổi `>` thành `>=` sống sót thường là thiếu test biên, không phải equivalent. mutmut cho bỏ qua dòng bằng `# pragma: no mutate` (https://mutmut.readthedocs.io/en/latest/).",
        },
      ],
    },
    {
      title: "Mutation testing: dùng thế nào cho đỡ đắt",
      points: [
        {
          t: "**Chỉ mutate code thay đổi** trong pull request, không chạy cả codebase mỗi lần.",
          why: "Google chỉ mutate code đổi trong code review và giới hạn số mutant mỗi dòng (https://research.google/pubs/practical-mutation-testing-at-scale-a-view-from-google/). Họ bỏ dòng không có statement coverage và dòng ít giá trị gọi là arid line (https://research.google/pubs/state-of-mutation-testing-at-google/).",
        },
        {
          t: "**Đọc survivor trong code review** như một comment gợi ý test còn thiếu.",
          why: "Hệ thống của Google hiện kết quả mutation ngay trong code review, cho người viết và người review mọi thay đổi (https://research.google/pubs/state-of-mutation-testing-at-google/).",
        },
        {
          t: "**mutmut chạy tăng dần**: `mutmut run` lần sau chỉ chạy lại mutant trong hàm có source đổi; `mutmut browse` để xem survivor.",
          why: "Kết quả lưu trong thư mục `mutants/`; dừng giữa chừng thì lần sau chạy tiếp từ chỗ dừng (https://mutmut.readthedocs.io/en/latest/). Giới hạn phạm vi bằng `mutmut run \"my_module*\"`.",
        },
      ],
    },
    {
      title: "Snapshot và golden test: bẫy hay gặp",
      points: [
        {
          t: "**Snapshot là code** — commit cùng thay đổi và review diff của nó trong pull request.",
          why: "Jest yêu cầu commit snapshot và review trong code review (https://jestjs.io/docs/snapshot-testing). syrupy lưu snapshot ở thư mục `__snapshots__` cạnh file test, cũng phải commit (https://github.com/syrupy-project/syrupy).",
        },
        {
          t: "**Đọc diff trước khi cập nhật** — test đỏ vì bug thì sửa bug trước, rồi mới ghi lại snapshot.",
          why: "Ghi lại khi đang có bug là chụp luôn hành vi sai thành đáp án (https://jestjs.io/docs/snapshot-testing). Lệnh cập nhật: `jest -u`, `pytest --snapshot-update` với syrupy; Jest chỉ ghi lại test khớp `--testNamePattern`; syrupy dùng `-m syrupy_snapshot` để chỉ chạy test có dùng snapshot.",
        },
        {
          t: "**Che field động** như id, thời gian, UUID trước khi so, hoặc tiêm đồng hồ giả.",
          why: "Jest có property matcher như `expect.any(Date)` (https://jestjs.io/docs/snapshot-testing). syrupy có `path_type` thay giá trị bằng kiểu, `exclude=props(\"id\")` bỏ field (https://github.com/syrupy-project/syrupy). Không che thì snapshot đỏ mỗi lần chạy và nhóm quen bấm cập nhật.",
        },
        {
          t: "**Giữ snapshot nhỏ và có tên mô tả**; snapshot nghìn dòng không ai review thật.",
          why: "Jest khuyên snapshot ngắn, tập trung và có `no-large-snapshots` của `eslint-plugin-jest` để chặn (https://jestjs.io/docs/snapshot-testing). Với response API, chụp phần hợp đồng thay vì cả payload.",
        },
        {
          t: "**Snapshot không thay assert hành vi chính**; luật nghiệp vụ quan trọng vẫn cần assert riêng có tên.",
          why: "Jest ghi rõ snapshot không thay unit test (https://jestjs.io/docs/snapshot-testing). Snapshot chỉ nói output khác lần trước, không nói output nào đúng.",
        },
      ],
    },
    {
      title: "Dữ liệu test: fixture, Object Mother, builder",
      table: {
        head: ["Cách", "Test đọc thấy gì", "Khi đổi model"],
        rows: [
          {
            cells: ["Fixture khổng lồ (JSON, SQL seed dùng chung)", "Không thấy field nào quyết định kết quả", "Sửa seed làm đỏ test không liên quan"],
            why: "Hằng dùng chung như `ACCOUNT_1` giấu lý do chọn giá trị đó; Google khuyên tránh (https://abseil.io/resources/swe-book/html/ch12.html).",
          },
          {
            cells: ["Object Mother: `CustomerMother.new_hire()`", "Thấy tên tình huống, không thấy giá trị", "Nhiều test dựa vào dữ liệu chuẩn nên khó đổi"],
            why: "Martin Fowler ghi nhược điểm chính là coupling: nhiều test phụ thuộc đúng dữ liệu trong mother (https://martinfowler.com/bliki/ObjectMother.html).",
          },
          {
            cells: ["Builder hoặc factory có default", "Chỉ thấy field test ghi đè", "Thêm field chỉ cần thêm default"],
            why: "Google khuyên helper dựng dữ liệu với default hợp lý, test chỉ truyền giá trị nó quan tâm (https://abseil.io/resources/swe-book/html/ch12.html). Thiếu named parameter thì dùng builder object.",
          },
        ],
      },
    },
    {
      title: "Ví dụ Python: factory_boy",
      code: {
        lang: "python",
        lines: [
          ["import factory", "factory_boy: https://factoryboy.readthedocs.io/en/stable/introduction.html"],
          "",
          "class OrderFactory(factory.django.DjangoModelFactory):",
          "    class Meta:",
          ["        model = Order", "Model Django; `create()` gọi `Order.objects.create()` (https://factoryboy.readthedocs.io/en/stable/orms.html)."],
          ["    id = factory.Sequence(lambda n: f\"o{n}\")", "Mỗi object một id khác nhau."],
          ["    status = \"PAID\"", "Default hợp lệ: đơn đã thanh toán."],
          "    total = 100_000",
          ["    customer = factory.SubFactory(CustomerFactory)", "Object liên quan cũng có default."],
          "",
          "def test_refund_rejects_unpaid_order():",
          ["    order = OrderFactory.build(status=\"PENDING\")", "Chỉ ghi field quyết định kết quả; `build` không lưu DB."],
          "    with pytest.raises(NotRefundable):",
          "        refund(order)",
        ],
      },
      points: [
        {
          t: "**Unit test dùng `build`** — `create` dựng object rồi lưu vào database, chỉ dùng khi test cần DB.",
          why: "Factory con kế thừa strategy của factory cha, nên `create` một order cũng lưu customer qua `SubFactory` (https://factoryboy.readthedocs.io/en/stable/introduction.html). Lưu DB là việc của factory cho ORM như `DjangoModelFactory`; `factory.Factory` gốc không tự biết lưu vào đâu (https://factoryboy.readthedocs.io/en/stable/reference.html). Unit test gọi `create` là đã thành integration test chậm.",
        },
        {
          t: "**Ghi rõ giá trị test dựa vào**, kể cả khi trùng default của factory.",
          why: "Default có thể đổi mai sau; test dựa ngầm vào nó sẽ đỏ hoặc xanh sai mà không ai hiểu vì sao (https://abseil.io/resources/swe-book/html/ch12.html). Google gọi cách viết này là DAMP: rõ nghĩa hơn là bớt lặp.",
        },
      ],
    },
  ],
  tips: [
    {
      t: "Hỏi \"coverage bao nhiêu là đủ\": trả lời coverage chỉ đo dòng đã chạy, rồi nhắc mutation testing đo test có bắt lỗi.",
      why: "PIT nói thẳng coverage chỉ chỉ ra code chắc chắn chưa được test (https://pitest.org/). Kể thêm cách Google chỉ mutate diff trong code review cho thấy bạn biết chi phí.",
    },
    "Gặp hàm encode, parse, chuẩn hoá hay chia tiền: nghĩ ngay tới round-trip, idempotent, bảo toàn trước khi viết example test.",
  ],
  cards: [
    [
      "Coverage 100% có nghĩa test tốt không?",
      "Không. Coverage chỉ nói dòng đã chạy; test không assert gì vẫn đạt 100%. Mutation testing đo test có đỏ khi code sai.",
    ],
    [
      "Hypothesis tìm ra bug trên máy dev, vì sao CI có thể không gặp lại?",
      "Ví dụ hỏng lưu ở `.hypothesis/examples` trên máy đó; profile `ci` tắt example database. Ghim bằng `@example`.",
    ],
    [
      "Vì sao builder có default tốt hơn fixture JSON dùng chung?",
      "Test chỉ ghi field quyết định kết quả nên đọc là hiểu; đổi model chỉ sửa default, không làm đỏ test không liên quan.",
    ],
  ],
  related: ["tdd-codewalk"],
});
