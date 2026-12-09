// Ranh giới: bẫy snapshot (cập nhật hàng loạt, che giá trị động bằng matcher) ở code-advanced-testing; seam ở
// code-testable-design; quy trình refactor ở code-refactoring. Topic này nói cách khoá hành vi code legacy trước khi sửa.
BK.topic({
  id: "code-characterization-tests",
  track: "code",
  section: "code-testing",
  title: "Characterization & Approval Test",
  goal: "Khoá hành vi code legacy bằng characterization và approval test trước khi refactor",
  needs: ["code-testing-fundamentals", "code-advanced-testing"],
  tldr: {
    t: "**Characterization test** ghi lại hành vi **hiện tại** của code, kể cả chỗ có vẻ sai, để biết ngay khi refactor làm đổi hành vi. **Approval test** làm vậy cho output lớn.",
    why: "Feathers: characterization test ghi hành vi thật của hệ thống, không phải hành vi bạn mong có (https://michaelfeathers.silvrback.com/characterization-testing). ApprovalTests so kết quả với một golden master và mở diff tool khi khác (https://github.com/approvals/ApprovalTests.Python).",
  },
  story: {
    problem: "Phải sửa hàm tính phí ship 300 dòng không có test; không ai biết hết nó trả gì cho từng input.",
    idea: "Gọi hàm với nhiều input, chụp output hiện tại làm đáp án, rồi refactor trong khi các test đó phải xanh.",
    tradeoff: "Test khoá luôn bug đang có, và đỏ mỗi khi bạn cố ý đổi hành vi nên phải duyệt lại đáp án.",
  },
  diagrams: [
    {
      src: "content/svg/code-characterization-tests-steps.svg",
      caption: "Năm bước khoá hành vi hàm legacy shipping_fee, từ kỳ vọng giả bằng 0 tới giá trị thật 22500, kèm cách approval test so file received với file approved.",
      source: "https://michaelfeathers.silvrback.com/characterization-testing",
    },
  ],
  sections: [
    {
      title: "Viết một characterization test",
      flow: true,
      points: [
        {
          t: "**Đưa code vào test**: gọi được hàm từ test, cắt phụ thuộc chậm qua seam.",
          why: "Feathers coi đây là bước khó nhất: cắt phụ thuộc đủ để chạy được đoạn code trong test harness (https://michaelfeathers.silvrback.com/characterization-testing). Hàm gọi thẳng DB hay HTTP thì tách phụ thuộc qua tham số hay interface trước. Xem Viết code dễ test.",
        },
        {
          t: "**Viết kỳ vọng giả**: assert với giá trị biết chắc sai, như `0` hoặc `\"x\"`.",
          why: "Feathers gọi bước này là dummy expectation value; test lúc này có thể mang tên tạm (https://michaelfeathers.silvrback.com/characterization-testing).",
        },
        {
          t: "**Đọc giá trị thật từ lỗi**: thông báo fail cho biết code thực sự trả gì.",
          why: "Mục tiêu là học code đang làm gì, không phán nó đúng hay sai, nên không cần đoán trước kết quả.",
        },
        {
          t: "**Chốt giá trị và đặt tên**: dán giá trị thật vào assert, tên test tả điều code đang làm.",
          why: "Feathers đổi tên test cho khớp hành vi thật vừa thấy. Tên tả hành vi hiện tại, không tả hành vi mong muốn, để người sau không tưởng đó là spec.",
        },
        {
          t: "**Lặp với input khác**: thêm input cho từng nhánh mà lần refactor sắp đụng tới.",
          why: "Đây là cách làm site đề xuất: chỉ cần phủ vùng sắp sửa, không cần phủ cả file. Branch coverage cho biết nhánh nào chưa có input nào chạy qua; xem Test Coverage: line, branch & diff.",
        },
      ],
    },
    {
      title: "Approval test: các thành phần",
      intro: "Thư viện ApprovalTests (Python: `pip install approvaltests`) lưu output thành file, so lần chạy sau với file đã duyệt.",
      table: {
        head: ["Thành phần", "Làm gì"],
        rows: [
          {
            cells: ["`verify(result)`", "So kết quả của test với file approved của chính test đó."],
            why: "README của ApprovalTests.Python: approvals so kết quả test với golden master (https://github.com/approvals/ApprovalTests.Python).",
          },
          {
            cells: ["File approved", "Đáp án đã duyệt, commit cùng code test."],
            why: "Tên file theo dạng `<file test>.<tên test>.approved.txt` (https://github.com/approvals/ApprovalTests.Python/blob/main/docs/how_to/scrub_dates.md). Lần đầu chưa có file approved nên test luôn đỏ (https://github.com/approvals/ApprovalTests.Documentation/blob/main/explanations/approval_testing.md). README của ApprovalTests.Swift: file approved phải vào source control, file received đổi mỗi lần chạy nên ignore (https://github.com/approvals/ApprovalTests.Swift).",
          },
          {
            cells: ["File received", "Output của lần chạy này, đem so với file approved."],
            why: "Approve nghĩa là chép file received sang file approved, làm trên file system hoặc ngay trong diff tool (https://github.com/approvals/ApprovalTests.Documentation/blob/main/explanations/approval_testing.md).",
          },
          {
            cells: ["Reporter", "Mở diff tool khi received khác approved."],
            why: "Mặc định ApprovalTests mở diff tool cho thấy nhận được gì và đã duyệt gì (https://github.com/approvals/ApprovalTests.Python).",
          },
          {
            cells: ["Scrubber", "Thay giá trị đổi mỗi lần chạy, như giờ, bằng token cố định."],
            why: "`Options().with_scrubber(DateScrubber.get_scrubber_for(\"00:00:00\"))` biến `created at 03:14:15` thành `created at <date0>` (https://github.com/approvals/ApprovalTests.Python/blob/main/docs/how_to/scrub_dates.md).",
          },
          {
            cells: ["`verify_all_combinations`", "Chạy hàm trên mọi tổ hợp input, ghi mỗi tổ hợp một dòng."],
            why: "Hai danh sách 2 và 3 giá trị cho 6 dòng dạng `args: (...) => kết quả` trong một file approved (https://github.com/approvals/ApprovalTests.Python/blob/main/docs/how_to/test_combinations_of_inputs.md).",
          },
        ],
      },
    },
    {
      title: "Ví dụ Python: khoá hành vi hàm tính phí",
      code: {
        lang: "python",
        lines: [
          ["def shipping_fee(weight_kg, country):", "Code legacy, chưa ai dám sửa."],
          "    if country == \"VN\":",
          "        fee = 15000 + max(0, weight_kg - 1) * 5000",
          "    else:",
          "        fee = 200000",
          "    if weight_kg > 20:",
          "        fee = fee * 2",
          "    return int(fee)",
          "",
          ["def test_x():", "Bước kỳ vọng giả: đỏ và cho thấy giá trị thật là 22500; xoá sau khi chốt."],
          "    assert shipping_fee(2.5, \"VN\") == 0",
          "",
          "def test_vn_charges_5000_per_kg_after_first_kg():",
          "    assert shipping_fee(2.5, \"VN\") == 22500",
          "",
          ["def test_lowercase_vn_is_charged_as_international():", "Có vẻ là bug, nhưng đang là hành vi thật: giữ test, hỏi nghiệp vụ."],
          "    assert shipping_fee(1, \"vn\") == 200000",
          "",
          "def test_over_20kg_doubles_fee():",
          "    assert shipping_fee(21, \"VN\") == 230000",
        ],
      },
    },
    {
      title: "Cùng việc bằng ApprovalTests (chưa chạy)",
      code: {
        lang: "python",
        lines: [
          ["from approvaltests.combination_approvals import verify_all_combinations", "Chữ ký hàm theo mã nguồn approvaltests/combination_approvals.py."],
          "",
          "def test_shipping_fee_all_combinations():",
          "    verify_all_combinations(",
          "        shipping_fee,",
          ["        [[-1, 0.5, 1, 2.5, 21], [\"VN\", \"vn\", \"US\"]],", "15 tổ hợp; cân nặng âm và `vn` thường là input dễ lộ hành vi lạ."],
          "    )",
          ["# Lần đầu đỏ; đọc file received, ví dụ dòng: args: (21, 'vn') => 400000", "Giá trị này lấy từ chạy hàm `shipping_fee` bằng Python, không qua thư viện."],
          "# Đúng là hành vi hiện tại thì chép received sang approved và commit.",
        ],
      },
    },
  ],
  points: [
    {
      t: "**Khoá cả hành vi lạ**: chưa chắc là bug thì giữ test, ghi chú và hỏi người hiểu nghiệp vụ.",
      why: "Feathers: hành vi lạ chưa chắc là bug vì đúng sai tuỳ ngữ cảnh, và người dùng có thể đang dựa vào nó như tính năng (https://michaelfeathers.silvrback.com/characterization-testing).",
    },
    {
      t: "**Sửa bug ở commit riêng**: refactor giữ test xanh; đổi hành vi thì đổi test cùng commit đó.",
      why: "Commit refactor mà test đổi đáp án nghĩa là hành vi đã đổi ngoài ý muốn. Diff của file approved cho reviewer thấy đúng dòng output nào thay đổi. Xem Refactoring & Code Smell.",
    },
    {
      t: "**Đọc diff trước khi approve**: chép received sang approved mà không đọc là chụp luôn bug mới.",
      why: "Quy trình của ApprovalTests: thay đổi mong muốn thì approve, không mong muốn thì sửa code rồi chạy lại (https://github.com/approvals/ApprovalTests.Documentation/blob/main/explanations/approval_testing.md). Bẫy này giống snapshot; xem Property, Mutation & Snapshot Test.",
    },
    {
      t: "**Che giá trị không tất định**: giờ hiện tại, UUID, thứ tự duyệt `set` phải được che trước khi chụp.",
      why: "Không che thì test đỏ mỗi lần chạy dù code không đổi. Scrubber thay chúng bằng token cố định. Gốc hơn là truyền đồng hồ và nguồn id vào hàm; xem Viết code dễ test.",
    },
    {
      t: "**Coi đây là giàn giáo tạm**: hiểu luật rồi thì thay dần bằng unit test có tên theo luật nghiệp vụ.",
      why: "Characterization test chỉ nói output khác lần trước, không nói output nào đúng. Đây là nhận định của site, không phải trích nguồn: test có tên theo luật dễ đọc và dễ sửa hơn bảng output dài.",
    },
  ],
  tips: [
    "Hỏi cách sửa code legacy không có test: kể chụp hành vi hiện tại, tìm seam, refactor nhỏ, sửa bug ở commit riêng.",
  ],
  cards: [
    ["Characterization test khác unit test thường ở đâu?", "Nó ghi hành vi code đang có, kể cả bug, không kiểm hành vi mong muốn; mục tiêu là phát hiện thay đổi khi refactor."],
    ["Lần chạy đầu của approval test vì sao luôn đỏ?", "Chưa có file approved để so. Đọc file received, đúng thì chép sang approved."],
    ["Characterization test lộ ra hành vi có vẻ sai thì làm gì?", "Giữ test, ghi chú, hỏi nghiệp vụ; nếu đúng là bug thì sửa ở commit riêng cùng với đổi test."],
  ],
});
